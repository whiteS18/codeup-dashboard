import crypto from 'node:crypto'
import { constants } from 'node:fs'
import { copyFile, mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { defaultAgentHomeDir, defaultProjectBaseDir } from './clone.js'
import { assertValidStatusTransition, normalizeWorkflowStatus, normalizeWorkflowStatusLenient } from './workflow-status.js'
import { isAllowedSharedIntegrationReuse, orderClaimsBranchOrPath, verifyOrderReuseConsistency } from './workflow-reuse.js'

export const WORKFLOW_MODES = ['direct', 'integration', 'pr-review', 'pr-modify']
export const SINGLE_WRITER_OWNERSHIP = Object.freeze({
  maintainer: 'dev-side',
  writer: 'dsh-dev-dashboard',
  singleWriter: true,
  policy: '开发侧唯一维护 .agent-workflows/；评审侧与施工子会话只读派工单，防止双写冲突。',
})

const PROTECTED_MUTATION_STATUSES = new Set(['研发中', '待质量评审', '整改中', '待确认'])

function storeError(code, message, details = {}) {
  const error = new Error(message)
  error.code = code
  error.details = details
  return error
}

export function legacyWorkflowDir(baseDir = defaultProjectBaseDir()) {
  return path.join(path.resolve(baseDir), '.agent-workflows')
}

export function defaultWorkflowDir(baseDir = defaultProjectBaseDir()) {
  if (process.env.AGENT_WORKFLOW_DIR?.trim()) return path.resolve(process.env.AGENT_WORKFLOW_DIR.trim())
  const agentHome = defaultAgentHomeDir(baseDir)
  return path.join(agentHome || path.resolve(baseDir), '.agent-workflows')
}

async function migrateLegacyWorkflowFiles(legacyDir, resolvedDir) {
  if (!legacyDir) return
  const sourceDir = path.resolve(legacyDir)
  const targetDir = path.resolve(resolvedDir)
  if (sourceDir === targetDir) return
  let entries
  try {
    entries = await readdir(sourceDir, { withFileTypes: true })
  } catch (error) {
    if (error?.code === 'ENOENT') return
    throw error
  }
  const files = entries.filter(entry => entry.isFile() && !/\.tmp$/i.test(entry.name))
  if (files.length === 0) return
  await mkdir(targetDir, { recursive: true })
  for (const entry of files) {
    try {
      await copyFile(path.join(sourceDir, entry.name), path.join(targetDir, entry.name), constants.COPYFILE_EXCL)
    } catch (error) {
      if (error?.code === 'EEXIST') continue
      throw error
    }
  }
}

const WORKFLOW_ID_MAX_LENGTH = 120

export function sanitizeWorkflowId(value) {
  const cleaned = String(value || '').trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')
  if (!cleaned || cleaned === '.' || cleaned === '..') return `wf-${Date.now()}`
  if (cleaned.length <= WORKFLOW_ID_MAX_LENGTH) return cleaned
  // Overlong ids must not silently collide: readable head + hash of the full cleaned id.
  const digest = crypto.createHash('sha1').update(cleaned).digest('hex').slice(0, 8)
  const head = cleaned.slice(0, WORKFLOW_ID_MAX_LENGTH - digest.length - 1).replace(/-+$/g, '')
  return `${head}-${digest}`
}

const INTEGRATION_ARRAY_KEYS = ['blockedBy', 'frontier', 'mergedSlices', 'slices', 'blockedSlices']

function assertValidIntegrationGraph(integration) {
  if (integration === undefined || integration === null) return
  if (typeof integration !== 'object' || Array.isArray(integration)) {
    throw storeError('invalid-integration-graph', 'integration 必须是对象。')
  }
  for (const key of INTEGRATION_ARRAY_KEYS) {
    if (integration[key] !== undefined && !Array.isArray(integration[key])) {
      throw storeError('invalid-integration-graph', `integration.${key} 必须是数组。`)
    }
  }
}

export function buildDefaultWorkflowId({ platform = 'codeup', kind = 'task-start', target = {} } = {}) {
  const prefix = kind === 'pr-handle' ? `pr-${platform}` : String(platform || 'codeup')
  const stem = target?.serialNumber || target?.id || `item-${Date.now()}`
  return sanitizeWorkflowId(`${prefix}-${stem}`)
}

export async function writeJsonAtomic(filePath, data) {
  await mkdir(path.dirname(filePath), { recursive: true })
  const tmpName = `.${path.basename(filePath)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`
  const tmpPath = path.join(path.dirname(filePath), tmpName)
  try {
    await writeFile(tmpPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
    await rename(tmpPath, filePath)
  } catch (error) {
    await unlink(tmpPath).catch(() => {})
    throw error
  }
}

// 带外写入的脏单（手工编辑、旧流程直改 JSON 留下 v3 之外的状态）在读取时保留
// 原文并附 statusInvalid 标记：仪表盘降级展示而不是崩溃，修复由人工显式指定
// 合法状态后经严格写路径完成。
function normalizeOrderStatusOnRead(order) {
  if (!order || typeof order !== 'object' || !order.status) return order
  const lenient = normalizeWorkflowStatusLenient(order.status)
  order.status = lenient.status
  if (lenient.invalid) order.statusInvalid = lenient.invalid
  else delete order.statusInvalid
  return order
}

async function loadOrder(context, workflowId) {
  if (context.ensureMigrated) await context.ensureMigrated()
  if (!workflowId) return null
  try {
    const parsed = JSON.parse(await readFile(context.orderPath(workflowId), 'utf8'))
    return normalizeOrderStatusOnRead(parsed)
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}

async function listOrders(context) {
  if (context.ensureMigrated) await context.ensureMigrated()
  let entries
  try {
    entries = await readdir(context.resolvedDir)
  } catch (error) {
    if (error?.code === 'ENOENT') return []
    throw error
  }
  const orders = []
  for (const name of entries) {
    if (!name.endsWith('.json') || name.endsWith('-integration.json') || name.startsWith('last-')) continue
    try {
      const order = JSON.parse(await readFile(path.join(context.resolvedDir, name), 'utf8'))
      normalizeOrderStatusOnRead(order)
      if (order && typeof order === 'object') orders.push(order)
    } catch { /* Ignore corrupt/unrelated JSON while scanning. */ }
  }
  return orders
}

function reuseClaim(input) {
  return {
    integrationBranch: input.integrationBranch || '',
    integrationSliceBranch: input.integrationSliceBranch || '',
    integrationTargetDir: input.integrationTargetDir || '',
  }
}

async function findMatching(context, input = {}) {
  const { workflowId = '', branch = '', targetDir = '' } = input
  const all = await listOrders(context)
  return all.filter((order) => {
    if (order.status === '已取消') return false
    if (workflowId && order.workflowId === workflowId) return true
    return orderClaimsBranchOrPath(order, branch, targetDir, reuseClaim(input))
  })
}

async function findForTask(context, input = {}) {
  const { workflowId = '', taskId = '', branch = '', targetDir = '' } = input
  if (workflowId) {
    const direct = await loadOrder(context, workflowId)
    if (direct) return direct
  }
  const orders = await listOrders(context)
  return (taskId ? orders.find(order => order?.target?.id === taskId) : null)
    || orders.find(order => orderClaimsBranchOrPath(order, branch, targetDir, reuseClaim(input)))
    || null
}

function reuseInput(orderInput, existing, workflowId, mode) {
  return {
    workflowId,
    targetId: orderInput.target?.id || existing?.target?.id || '',
    serialNumber: orderInput.target?.serialNumber || existing?.target?.serialNumber || '',
    mode,
    baseBranch: orderInput.baseBranch || '',
    worktreeBranch: orderInput.workspace?.branch || existing?.workspace?.branch || '',
    workspacePath: orderInput.workspace?.path || existing?.workspace?.path || '',
    integration: orderInput.integration || null,
  }
}

async function assertOrderSaveGuards(context, { existing, workflowId, orderInput, mode, nextStatus }) {
  if (nextStatus === '已取消') return
  const check = reuseInput(orderInput, existing, workflowId, mode)
  const matched = await findMatching(context, {
    branch: check.worktreeBranch,
    targetDir: check.workspacePath,
    integrationBranch: check.integration?.integrationBranch || '',
    integrationSliceBranch: check.integration?.sliceBranch || '',
    integrationTargetDir: check.integration?.integrationTargetDir || '',
  })
  for (const other of matched) {
    if (other.workflowId !== workflowId && !isAllowedSharedIntegrationReuse(other, check)) {
      verifyOrderReuseConsistency({ ...check, existingOrder: other })
    }
  }
  const established = Boolean(existing?.workspace?.path || PROTECTED_MUTATION_STATUSES.has(existing?.status))
  if (existing && established) {
    verifyOrderReuseConsistency({
      ...reuseInput(orderInput, null, workflowId, orderInput.mode || ''),
      existingOrder: existing,
    })
  }
}

function assertRevision(existing, expectedRevision, workflowId) {
  if (expectedRevision === null || !existing) return
  if (Number(existing.revision || 0) === Number(expectedRevision)) return
  throw storeError(
    'workflow-conflict',
    `派工单 ${workflowId} 已被其他写入更新（期望 revision=${expectedRevision}，当前=${existing.revision}）。`,
    { workflowId, expectedRevision, actualRevision: existing.revision },
  )
}

function mergeOrder(existing, orderInput, { workflowId, mode, nextStatus, now, transitionReason }) {
  const history = Array.isArray(existing?.statusHistory) ? [...existing.statusHistory] : []
  if (!existing || existing.status !== nextStatus) {
    history.push({ from: existing?.status || '', to: nextStatus, at: now, reason: transitionReason || '' })
  }
  const blockedFromStatus = nextStatus === '已阻塞'
    ? (existing?.status && existing.status !== '已阻塞' ? existing.status : (existing?.blockedFromStatus || ''))
    : ''
  return {
    ...(existing || {}), ...orderInput,
    // 修复完成后清除读路径标记，避免 statusInvalid 脏数据被固化回磁盘
    statusInvalid: undefined,
    schemaVersion: 'dev-loop-v3', workflowId, mode, status: nextStatus, blockedFromStatus,
    statusHistory: history, ownership: { ...SINGLE_WRITER_OWNERSHIP },
    revision: Number(existing?.revision || 0) + 1,
    target: { ...(existing?.target || {}), ...(orderInput.target || {}) },
    workspace: { ...(existing?.workspace || {}), ...(orderInput.workspace || {}) },
    prompt: { ...(existing?.prompt || {}), ...(orderInput.prompt || {}) },
    createdAt: existing?.createdAt || now, updatedAt: now,
  }
}

async function saveOrder(context, orderInput, { expectedRevision = null, transitionReason = '' } = {}) {
  if (!orderInput || typeof orderInput !== 'object') throw storeError('bad-request', '派工单内容必须是对象。')
  assertValidIntegrationGraph(orderInput.integration)
  const requestedWorkflowId = String(orderInput.workflowId || '').trim()
  const workflowId = sanitizeWorkflowId(requestedWorkflowId || buildDefaultWorkflowId(orderInput))
  const existing = await loadOrder(context, workflowId)
  assertRevision(existing, expectedRevision, workflowId)
  const mode = orderInput.mode || existing?.mode || (orderInput.kind === 'pr-handle' ? 'pr-review' : 'direct')
  if (!WORKFLOW_MODES.includes(mode)) throw storeError('bad-request', `不支持的施工模式：${mode}。`)
  let nextStatus
  if (orderInput.status) {
    nextStatus = normalizeWorkflowStatus(orderInput.status)
  } else if (existing?.statusInvalid) {
    // 修复脏单必须显式指定合法目标状态；自动沿用非法旧值等于把脏数据合法化。
    throw storeError(
      'invalid-workflow-status',
      `派工单当前状态「${existing.statusInvalid.raw}」非法，必须显式指定合法 v3 状态完成修复。`,
      { rawStatus: existing.statusInvalid.raw, workflowId },
    )
  } else {
    nextStatus = existing?.status ? normalizeWorkflowStatus(existing.status) : '待派发'
  }
  assertValidStatusTransition(existing?.status || '', nextStatus, { existing, nextOrder: orderInput })
  await assertOrderSaveGuards(context, { existing, workflowId, orderInput, mode, nextStatus })
  const now = new Date().toISOString()
  const merged = mergeOrder(existing, orderInput, { workflowId, mode, nextStatus, now, transitionReason })
  // Surface sanitized-id adjustments instead of silently rewriting the requested id.
  if (requestedWorkflowId && requestedWorkflowId !== workflowId) {
    merged.requestedWorkflowId = requestedWorkflowId
  }
  const filePath = context.orderPath(workflowId)
  await writeJsonAtomic(filePath, merged)
  return { workflowId, filePath, order: merged }
}

export function createOrderStore({ baseDir = defaultProjectBaseDir(), workflowDir = '' } = {}) {
  const explicitDir = String(workflowDir || '').trim()
  const envOverride = String(process.env.AGENT_WORKFLOW_DIR || '').trim()
  const resolvedDir = explicitDir ? path.resolve(explicitDir) : defaultWorkflowDir(baseDir)
  const legacyDir = !explicitDir && !envOverride && resolvedDir !== legacyWorkflowDir(baseDir) ? legacyWorkflowDir(baseDir) : ''
  let migrationPromise = null
  const ensureMigrated = () => {
    if (!legacyDir) return Promise.resolve()
    if (!migrationPromise) {
      migrationPromise = migrateLegacyWorkflowFiles(legacyDir, resolvedDir).catch((error) => {
        migrationPromise = null
        throw error
      })
    }
    return migrationPromise
  }
  const context = {
    resolvedDir,
    ensureMigrated,
    orderPath: workflowId => path.join(resolvedDir, `${sanitizeWorkflowId(workflowId)}.json`),
  }
  return {
    getWorkflowDir: () => resolvedDir,
    ensureWorkflowMigration: ensureMigrated,
    orderPath: context.orderPath,
    loadWorkflowOrder: id => loadOrder(context, id),
    listWorkflowOrders: () => listOrders(context),
    findMatchingWorkflowOrders: input => findMatching(context, input),
    findWorkflowOrderForTask: input => findForTask(context, input),
    saveWorkflowOrder: (input, options) => saveOrder(context, input, options),
  }
}
