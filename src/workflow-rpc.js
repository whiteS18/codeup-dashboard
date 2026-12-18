import { stat } from 'node:fs/promises'
import path from 'node:path'
import { isExpException, normalizeBaseBranch } from './clone.js'
import { loadPromptTemplates, renderWorkflowPrompt } from './workflow-prompts.js'
import {
  buildDefaultWorkflowId,
  buildIntegrationRecord,
  validateIntegrationDispatch,
} from './workflow-store.js'
import {
  handlePrepareReviewHandoff,
  handleVerifyReviewReport,
  preflightWorkflowReuse,
} from './workflow-clone-rpc.js'

export const LOCAL_WORKFLOW_ENDPOINTS = new Set([
  'promptTemplates',
  'renderPrompt',
  'getWorkflowOrder',
  'preflightTaskSubmission',
  'saveWorkflowOrder',
  'getIntegrationCoordination',
  'saveIntegrationCoordination',
  'prepareReviewHandoff',
  'verifyReviewReport',
])

function ok(value) {
  return { ok: true, value }
}

function rpcError(code, message, details = {}) {
  const error = new Error(message)
  error.code = code
  error.details = details
  return error
}

function optionalString(value, name, maxLength = 200) {
  if (value === undefined || value === null || value === '') return ''
  if (typeof value !== 'string' || value.length > maxLength) {
    throw rpcError('bad-request', `请求参数 ${name} 无效。`)
  }
  return value
}

function requiredString(value, name, maxLength = 200) {
  const result = optionalString(value, name, maxLength)
  if (!result) throw rpcError('bad-request', `缺少请求参数 ${name}。`)
  return result
}

function requiredInteger(value, name, min, max) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw rpcError('bad-request', `请求参数 ${name} 无效。`)
  }
  return value
}

function optionalObject(value, name) {
  if (value === undefined || value === null) return null
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw rpcError('bad-request', `请求参数 ${name} 必须是对象。`)
  }
  return value
}

function buildPreviewIntegrationContext({ onDisk, coordination, integrationCtx, validated, coordinationFile }) {
  if (validated) {
    return {
      ...integrationCtx,
      integrationBranch: validated.integrationBranch,
      sliceBranch: validated.sliceBranch,
      frontier: validated.frontier,
      mergedSlices: coordination.mergedSlices || [],
      circuitBreaker: coordination.circuitBreaker || null,
      coordinationFile,
      internalMergeAuthorized: Boolean(
        onDisk ? onDisk.internalMergeAuthorization?.authorized
          : (integrationCtx?.internalMergeAuthorized ?? coordination.internalMergeAuthorization?.authorized),
      ),
      internalMergeScope: (onDisk ? onDisk.internalMergeAuthorization?.scope : '')
        || integrationCtx?.internalMergeScope
        || coordination.internalMergeAuthorization?.scope
        || 'none',
    }
  }
  const sourceCoord = onDisk || coordination
  return {
    ...integrationCtx,
    ...(sourceCoord ? {
      integrationBranch: sourceCoord.integrationBranch,
      frontier: sourceCoord.frontier || [],
      mergedSlices: sourceCoord.mergedSlices || [],
      circuitBreaker: sourceCoord.circuitBreaker || null,
    } : {}),
    coordinationFile,
  }
}

/**
 * Resolve integration context in strictly read-only mode for prompt preview.
 * Never persists any file under `.agent-workflows/`.
 */
async function resolveReadOnlyIntegrationPreview({
  workflowStore, integrationInput, worktreeBranch, baseBranch, validateGate,
}) {
  const integrationCtx = integrationInput ? { ...integrationInput } : null
  const featureSlug = String(integrationCtx?.featureSlug || '').trim()
  if (!featureSlug) return { integrationCtx, effectiveBaseBranch: baseBranch }
  const isParent = String(integrationCtx?.role || '').trim().toLowerCase() === 'parent'
    && !String(integrationCtx?.sliceId || '').trim()

  const onDisk = await workflowStore.loadIntegrationCoordination(featureSlug)
  const coordination = onDisk || (
    isParent || (Array.isArray(integrationCtx?.slices) && integrationCtx.slices.length > 0)
      ? buildIntegrationRecord({ featureSlug, input: integrationCtx, existing: null })
      : null
  )
  const coordinationFile = workflowStore.coordinationPath(featureSlug)
  const validated = validateGate && coordination
    ? validateIntegrationDispatch({
        coordination,
        role: isParent ? 'parent' : 'slice',
        sliceId: integrationCtx?.sliceId,
        sliceBranch: integrationCtx?.sliceBranch || worktreeBranch,
        triageRole: integrationCtx?.triageRole,
        baseBranch: isParent ? (integrationCtx?.integrationBaseBranch || 'origin/master') : (baseBranch || coordination.integrationBranch),
      })
    : null
  const nextContext = buildPreviewIntegrationContext({
    onDisk, coordination, integrationCtx, validated, coordinationFile,
  })
  const effectiveBaseBranch = isParent
    ? (baseBranch || integrationCtx?.integrationBaseBranch || (onDisk || coordination)?.integrationBaseBranch || 'origin/master')
    : (validated?.baseBranch
      || baseBranch
      || (onDisk || coordination)?.integrationBranch
      || integrationCtx?.integrationBranch
      || '')
  return { integrationCtx: nextContext, effectiveBaseBranch }
}

function parseRenderPromptArgs(payload, inferPlatform) {
  const kind = requiredString(payload.kind, 'kind', 40)
  const platform = inferPlatform(
    optionalString(payload.accountId, 'accountId', 100),
    optionalString(payload.platform, 'platform', 40),
  )
  const prActionMode = optionalString(payload.prActionMode, 'prActionMode', 20)
  const mode = optionalString(payload.mode, 'mode', 30)
    || (kind === 'pr-handle' ? (prActionMode === 'modify' ? 'pr-modify' : 'pr-review') : 'direct')
  const rawBaseBranch = optionalString(payload.baseBranch, 'baseBranch', 300).trim()
  const baseBranch = rawBaseBranch ? normalizeBaseBranch(rawBaseBranch) : ''
  if (rawBaseBranch && !baseBranch) throw rpcError('bad-request', `基线分支名称无效：${rawBaseBranch}`)
  const issue = optionalObject(payload.issue, 'issue')
  const pr = optionalObject(payload.pr, 'pr')
  return {
    kind, platform, prActionMode, mode, baseBranch, issue, pr,
    worktreeBranch: optionalString(payload.worktreeBranch, 'worktreeBranch', 200),
    detail: optionalObject(payload.detail, 'detail'),
    autoPrompt: optionalObject(payload.autoPrompt, 'autoPrompt'),
    integrationInput: optionalObject(payload.integration, 'integration'),
    workflowId: optionalString(payload.workflowId, 'workflowId', 140)
      || buildDefaultWorkflowId({ platform, kind, target: kind === 'pr-handle' ? (pr || {}) : (issue || {}) }),
  }
}

// v3 gate: an explicitly submitted workspacePath must be a real directory inside the project base dir.
async function assertWorkspacePathInsideBaseDir(rawPath, baseDir) {
  const normLocal = (p) => {
    const resolved = path.resolve(p)
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved
  }
  const rel = path.relative(normLocal(baseDir), normLocal(rawPath))
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw rpcError('bad-request', `无效的工作目录：${rawPath} 必须位于项目基目录 ${path.resolve(baseDir)} 内。`)
  }
  const info = await stat(path.resolve(rawPath)).catch(() => null)
  if (!info?.isDirectory()) {
    throw rpcError('bad-request', `工作目录不存在：${path.resolve(rawPath)}。请先准备工作区后再写入。`)
  }
}

async function handleRenderPrompt({ payload, workflowStore, inferPlatform, promptTemplatesPath, baseDir }) {
  const args = parseRenderPromptArgs(payload, inferPlatform)
  const orderFile = workflowStore.orderPath(args.workflowId)
  const existingOrder = await workflowStore.loadWorkflowOrder(args.workflowId)
  const status = optionalString(payload.status, 'status', 30) || existingOrder?.status || '待派发'

  let integrationCtx = args.integrationInput ? { ...args.integrationInput } : null
  let effectiveBaseBranch = args.baseBranch || (args.mode === 'direct' ? 'origin/master' : '')
  if (args.mode === 'integration') {
    const preview = await resolveReadOnlyIntegrationPreview({
      workflowStore, integrationInput: args.integrationInput,
      worktreeBranch: args.worktreeBranch, baseBranch: args.baseBranch,
      validateGate: payload.validateGate !== false,
    })
    integrationCtx = preview.integrationCtx
    if (preview.effectiveBaseBranch) effectiveBaseBranch = preview.effectiveBaseBranch
  }
  const rawWorkspacePath = optionalString(payload.workspacePath, 'workspacePath', 500)
  if (rawWorkspacePath) await assertWorkspacePathInsideBaseDir(rawWorkspacePath, baseDir)
  const workspacePath = rawWorkspacePath || existingOrder?.workspace?.path || ''
  const expException = Boolean(payload.expException) || isExpException({
    repoPath: optionalString(payload.repoPath, 'repoPath', 300),
    targetDir: workspacePath,
    baseDir,
    branch: effectiveBaseBranch,
    worktreeBranch: args.worktreeBranch,
  })
  const rendered = await renderWorkflowPrompt({
    kind: args.kind, platform: args.platform, issue: args.issue, pr: args.pr,
    detail: args.detail, autoPrompt: args.autoPrompt, mode: args.mode,
    variant: optionalString(payload.variant, 'variant', 20) || existingOrder?.variant || '',
    baseBranch: effectiveBaseBranch, explicitBaseBranch: args.baseBranch,
    worktreeBranch: args.worktreeBranch, workflowId: args.workflowId,
    orderFile, status, workspacePath, integration: integrationCtx, expException,
    prActionMode: args.prActionMode || (args.mode === 'pr-modify' ? 'modify' : args.mode === 'pr-review' ? 'review' : ''),
    promptTemplatesPath, baseDir,
  })
  return ok({
    ...rendered, workflowId: args.workflowId, orderFile, status,
    mode: args.mode, baseBranch: effectiveBaseBranch, integration: integrationCtx, expException,
  })
}

async function handleGetWorkflowOrder(payload, workflowStore) {
  const workflowId = optionalString(payload.workflowId, 'workflowId', 140)
  const order = await workflowStore.findWorkflowOrderForTask({
    workflowId,
    taskId: optionalString(payload.taskId, 'taskId', 200),
    branch: optionalString(payload.branch, 'branch', 200),
  })
  const resolvedSlug = optionalString(payload.featureSlug, 'featureSlug', 140)
    || order?.integration?.featureSlug || ''
  const coordination = resolvedSlug ? await workflowStore.loadIntegrationCoordination(resolvedSlug) : null
  return ok({
    order,
    filePath: order ? workflowStore.orderPath(order.workflowId) : (workflowId ? workflowStore.orderPath(workflowId) : ''),
    coordination,
    coordinationFile: resolvedSlug ? workflowStore.coordinationPath(resolvedSlug) : '',
  })
}

async function handlePreflightTaskSubmission(payload, workflowStore) {
  return ok(await preflightWorkflowReuse({
    workflowStore,
    workflowId: optionalString(payload.workflowId, 'workflowId', 140),
    taskId: optionalString(payload.taskId, 'taskId', 200),
    serialNumber: optionalString(payload.serialNumber, 'serialNumber', 120),
    mode: optionalString(payload.mode, 'mode', 30),
    baseBranch: normalizeBaseBranch(optionalString(payload.baseBranch, 'baseBranch', 300)) || '',
    worktreeBranch: optionalString(payload.worktreeBranch, 'worktreeBranch', 200),
    integration: optionalObject(payload.integration, 'integration'),
  }))
}

export function createWorkflowRpcHandlers({
  workflowStore, cloneService, inferPlatform, promptTemplatesPath, baseDir,
}) {
  return async function handleLocalWorkflowEndpoint(endpoint, payload, signal) {
    signal?.throwIfAborted()
    if (endpoint === 'promptTemplates') {
      const loaded = await loadPromptTemplates({ promptTemplatesPath, baseDir })
      return ok({
        sourcePath: loaded.sourcePath, mtimeMs: loaded.mtimeMs,
        taskStart: loaded.taskStart, taskContinue: loaded.taskContinue,
        prHandle: loaded.prHandle, statusTransitionRule: loaded.statusTransitionRule,
      })
    }
    if (endpoint === 'renderPrompt') {
      return handleRenderPrompt({ payload, workflowStore, inferPlatform, promptTemplatesPath, baseDir })
    }
    if (endpoint === 'getWorkflowOrder') return handleGetWorkflowOrder(payload, workflowStore)
    if (endpoint === 'preflightTaskSubmission') {
      return handlePreflightTaskSubmission(payload, workflowStore)
    }
    if (endpoint === 'saveWorkflowOrder') {
      const orderPayload = optionalObject(payload.order, 'order') || payload
      const expectedRevision = payload.expectedRevision === undefined || payload.expectedRevision === null
        ? null
        : requiredInteger(payload.expectedRevision, 'expectedRevision', 0, 1000000)
      return ok(await workflowStore.saveWorkflowOrder(orderPayload, {
        expectedRevision, transitionReason: optionalString(payload.transitionReason, 'transitionReason', 400),
      }))
    }
    if (endpoint === 'getIntegrationCoordination') {
      const featureSlug = requiredString(payload.featureSlug, 'featureSlug', 140)
      const coordination = await workflowStore.loadIntegrationCoordination(featureSlug)
      return ok({ featureSlug, filePath: workflowStore.coordinationPath(featureSlug), coordination })
    }
    if (endpoint === 'saveIntegrationCoordination') {
      return ok(await workflowStore.saveIntegrationCoordination(payload))
    }
    if (endpoint === 'prepareReviewHandoff') {
      return handlePrepareReviewHandoff({ payload, workflowStore, cloneService, signal })
    }
    if (endpoint === 'verifyReviewReport') {
      return handleVerifyReviewReport({ payload, workflowStore, cloneService, signal })
    }
    throw rpcError('bad-request', '不支持的工作台请求。')
  }
}
