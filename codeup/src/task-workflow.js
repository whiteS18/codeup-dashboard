import { constants as fsConstants } from 'node:fs'
import { copyFile, mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { defaultLegacyStateDir, ensureSessionProject, resolveWorkflowStateDir } from './agent-project.js'

const TASK_KINDS = new Set(['task-start', 'task-continue'])

// DSH 真源 REVIEW_DISPATCH_ACTION（spec/pieces.mjs）的稳定首尾特征，避免整段硬编码随文案微调失配。
const DSH_REVIEW_DISPATCH_RE = /派评动作（立即执行，严禁只「等待」）：[\s\S]*?评审期间你严禁改动评审分支，严禁自审自签。/
const DSH_REVIEWER_BLOCK_RE = /\n*【评审者提示词——原样转交[\s\S]*?- 交付建议：允许合入 test \/ 不允许/
const SLICE_VERIFY_CMD_RE = /(?:提交前跑通|跑通终审)\s*`typecheck\/lint\/test\/build`/g
const REVIEWER_SCOPE_LINE = '- 派工单：<派工单路径>    评审范围：单票任务分支'
const INTEGRATION_REVIEWER_SCOPE_LINE = '- 派工单：<派工单路径>    评审范围：整条 integration branch'

const ZCODE_SLICE_HANDOFF_ACTION = '切片完工交接动作（ZCode integration-slice 精简边界，覆盖其他测试与派评表述）：你是 integration 模式下的 slice 施工子代理，本切片只负责在当前 slice worktree 完成编码实现（可按需编写单测代码）与本地 commit，严禁在 slice 阶段跑测试/构建验证、严禁自行派评审子代理、严禁调用 codeup_review_submit 或 zcode.cjs -p 等任何 CLI/外部进程评审。全部测试、构建、Spec 追溯核查与独立只读质量评审均统一延后至所有切片合入 integration 分支后由主 Agent 一次性执行。完成本地 commit 后，仅向主 Agent 汇报「切片实现已完成，待合入 integration 统一测试与评审」，并在最终回复中附上改动摘要、修改文件清单、workflowId、sliceId、工作目录绝对路径、分支名与当前 HEAD，随后立即结束本轮。'

const ZCODE_ROOT_REVIEW_ACTION = '派评动作（ZCode 口径，立即执行）：终审验证通过并本地 commit 后，立即调用 ZCode 内置 Agent 工具以全新上下文派生一个只读评审子代理，把下方「评审者提示词」原样作为其输入（尖括号占位符按派工单实况填充，并附上「只在本上下文完成评审、禁止派生子代理或使用 zcode.cjs -p、只返回报告原文」的要求）；评审子代理返回四级结论报告后，你必须立即调用本插件 codeup_review_submit（对应 git-workflow-mcp 的 review_submit，workflowId 用派工单 ID，reportText 用评审报告原文）完成 HEAD/git status 一致性校验与派工单写回——严禁要求人工手动粘贴，严禁改用 zcode.cjs -p 等外部进程评审，也严禁用 CreateSession 新建根会话代替评审子代理；评审期间你严禁改动评审分支，严禁自审自签。'

const ZCODE_REVIEWER_INLINE_RULE = '- 评审上下文约束：你是由主 Agent / 根会话直接派生的只读评审子代理，本上下文没有 Agent 工具属正常——standards 与 spec 两轴视角由你在本上下文内依次检查，严禁再派生子代理，严禁运行 zcode.cjs -p 等外部评审进程，不调用 review_submit、不写报告文件，只在最终回复中返回四级结论报告原文。'
const REQUIRED_TEMPLATE_EXPORTS = [
  'DEFAULT_TASK_START_TEMPLATE',
  'DEFAULT_TASK_CONTINUE_TEMPLATE',
  'TASK_STATUS_TRANSITION_RULE',
  'buildTaskSkillPrompt',
  'buildStatusTransitionRule',
]
const moduleCache = new Map()
const templateCache = new Map()

function clean(value) {
  return typeof value === 'string' ? value.trim() : (value === null || value === undefined ? '' : String(value).trim())
}

export function extractBodyFromRendered(text) {
  const lines = String(text || '').split(/\r?\n/)
  if (!lines[0]?.startsWith('【v3 运行边界')) return String(text || '').trim()
  let idx = 1
  while (idx < lines.length && lines[idx].startsWith('- ')) idx += 1
  while (idx < lines.length && !lines[idx].trim()) idx += 1
  return lines.slice(idx).join('\n').trim()
}

export function isValidBranchName(value) {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed || trimmed === '.' || trimmed === '..' || trimmed === '@') return false
  if (trimmed.startsWith('-') || trimmed.endsWith('/') || trimmed.endsWith('.')) return false
  if (trimmed.startsWith('/') || /[\x00-\x20\x7f ~^:?*[\]\\]/.test(trimmed) || trimmed.includes('..') || trimmed.includes('@{')) {
    return false
  }
  if (trimmed.split('/').some(part => !part || part.startsWith('.') || part.endsWith('.lock'))) return false
  return true
}

function resolveGitWorkflowDir() {
  const explicit = clean(process.env.CODEUP_GIT_WORKFLOW_MCP_DIR)
  if (explicit) return path.resolve(explicit)
  return path.join(os.homedir(), 'project', 'git-workflow-mcp')
}

async function loadRuntimeModule(dir, relPath) {
  const fullPath = path.join(dir, relPath)
  const key = pathToFileURL(fullPath).href
  if (!moduleCache.has(key)) {
    moduleCache.set(key, import(key).catch((error) => {
      moduleCache.delete(key)
      throw new Error(`无法加载 git-workflow-mcp 模块 ${relPath}（${dir}）：${error?.message || '未知错误'}`)
    }))
  }
  return moduleCache.get(key)
}

async function loadModules(dir) {
  const [
    store,
    gates,
    cloneMod,
    cloneUtils,
    integrationRel,
    reviewVerify,
    richText,
    variantMeta,
  ] = await Promise.all([
    loadRuntimeModule(dir, 'workflow-store.mjs'),
    loadRuntimeModule(dir, 'workflow-prompt-gates.mjs'),
    loadRuntimeModule(dir, 'lib/clone.js'),
    loadRuntimeModule(dir, 'lib/clone-utils.js'),
    loadRuntimeModule(dir, 'lib/integration-relation.js'),
    loadRuntimeModule(dir, 'lib/review-verify.mjs'),
    loadRuntimeModule(dir, 'lib/rich-text.js'),
    loadRuntimeModule(dir, 'spec/variant-meta.mjs'),
  ])
  return { dir, store, gates, cloneMod, cloneUtils, integrationRel, reviewVerify, richText, variantMeta }
}

async function loadPromptTemplates(dir) {
  const sourcePath = path.join(dir, 'prompt-templates.mjs')
  let info
  try {
    info = await stat(sourcePath)
  } catch {
    throw new Error(`提示词模板真源不可用：${sourcePath} 不存在。已停止渲染，禁止回退到旧静态副本。`)
  }
  const cached = templateCache.get(sourcePath)
  if (cached && cached.mtimeMs === info.mtimeMs) return cached.mod
  const fileUrl = `${pathToFileURL(sourcePath).href}?mtime=${encodeURIComponent(String(info.mtimeMs))}`
  const mod = await import(fileUrl).catch((error) => {
    throw new Error(`加载提示词模板真源失败（${sourcePath}）：${error?.message || '未知错误'}`)
  })
  const missing = REQUIRED_TEMPLATE_EXPORTS.filter(name => !(name in mod))
  if (missing.length > 0) {
    throw new Error(`提示词模板真源缺少必要导出（${missing.join(', ')}）：${sourcePath}。已停止渲染。`)
  }
  templateCache.set(sourcePath, { mtimeMs: info.mtimeMs, mod })
  return mod
}

async function writeJsonAtomic(filePath, data) {
  await mkdir(path.dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  try {
    await writeFile(tmpPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
    try {
      await rename(tmpPath, filePath)
    } catch (error) {
      if (error?.code !== 'EPERM') throw error
      await writeFile(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
    }
  } finally {
    await unlink(tmpPath).catch(() => {})
  }
}

function assertPathInsideBaseDir(rawPath, baseDir, { mustExist = false, statImpl = stat } = {}) {
  const value = clean(rawPath)
  if (!value) return ''
  const normLocal = (p) => {
    const resolved = path.resolve(p)
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved
  }
  const rel = path.relative(normLocal(baseDir), normLocal(value))
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`无效的工作目录：${value} 必须位于项目基目录 ${path.resolve(baseDir)} 内。`)
  }
  return path.resolve(value)
}

async function ensureDirectoryExists(value) {
  if (!value) return
  const info = await stat(value).catch(() => null)
  if (!info?.isDirectory()) throw new Error(`工作目录不存在：${value}。请先准备工作区后再写入。`)
}

function defaultSerialBranch(serial) {
  const cleaned = String(serial || '').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')
  return cleaned ? `feat/${cleaned}` : ''
}

function computePredictedWorkspacePath({ baseDir, dirName, worktreeBranch, baseBranch, encodeWorktreePathSegment, isExpException, explicitPath, existingPath }) {
  if (clean(explicitPath)) return path.resolve(clean(explicitPath))
  const mainDir = dirName ? path.resolve(baseDir, ...String(dirName).split('/')) : ''
  if (!worktreeBranch || !dirName) return clean(existingPath) || mainDir
  const worktreeDir = path.join(baseDir, 'worktrees', encodeWorktreePathSegment(dirName), encodeWorktreePathSegment(worktreeBranch))
  if (isExpException({ targetDir: mainDir, baseDir, branch: baseBranch, worktreeBranch })) return mainDir
  if (worktreeDir.startsWith(`${path.resolve(baseDir)}${path.sep}`)) return worktreeDir
  return clean(existingPath) || mainDir
}

export function createTaskWorkflowService({ config, api, execFile, gitWorkflowDir, baseDir: baseDirOverride, sessionProjectDbPath, ensureSessionProjectFn = ensureSessionProject, legacyStateDir: legacyStateDirOverride } = {}) {
  const preparedLegacyDirs = new Set()
  async function runtimeContext() {
    const workflowConfig = await loadWorkflowConfigSafe()
    const baseDir = path.resolve(
      clean(baseDirOverride)
      || clean(process.env.CODEUP_PROJECT_BASE_DIR)
      || clean(workflowConfig.projectBaseDir)
      || path.join(os.homedir(), 'project'),
    )
    const dir = gitWorkflowDir ? path.resolve(gitWorkflowDir) : resolveGitWorkflowDir()
    const mods = await loadModules(dir)
    const templates = await loadPromptTemplates(dir)
    return { baseDir, workflowConfig, mods, templates }
  }

  async function loadWorkflowConfigSafe() {
    // loadConfig from workflow-store reads git-workflow-mcp/config.json (incl. autoPrompt overrides).
    try {
      const dir = gitWorkflowDir ? path.resolve(gitWorkflowDir) : resolveGitWorkflowDir()
      const store = await loadRuntimeModule(dir, 'workflow-store.mjs')
      return (await store.loadConfig()) || {}
    } catch {
      return {}
    }
  }

  async function resolveOrgId(args) {
    const direct = clean(args.organizationId) || clean(config.organizationId)
    if (direct) return direct
    if (typeof api.resolveContext === 'function') {
      const ctx = await api.resolveContext({ token: config.token })
      return clean(ctx?.selectedOrganizationId)
    }
    return ''
  }

  async function fetchDetail(args) {
    const workitemId = clean(args.workitemId)
    if (!workitemId) throw new Error('缺少工作项 ID（workitemId）。')
    const organizationId = await resolveOrgId(args)
    return api.detail({ token: config.token, organizationId, issueId: workitemId })
  }

  async function fetchRelatedRepositories(args, detail) {
    const organizationId = await resolveOrgId(args)
    const repositoryIds = Array.isArray(args.repositoryIds)
      ? [...new Set(args.repositoryIds.map(item => clean(item)).filter(Boolean))]
      : null
    if (Array.isArray(repositoryIds)) {
      const repositories = []
      let user = null
      for (const repoId of repositoryIds) {
        const res = await api.repository({ token: config.token, organizationId, repositoryId: repoId })
        if (res?.repository) {
          repositories.push(res.repository)
          if (!user && res.user) user = res.user
        }
      }
      return { user, repositories }
    }
    const result = await api.repositories({ token: config.token, organizationId, issueId: clean(detail?.id || args.workitemId) })
    return {
      user: result?.user || null,
      repositories: Array.isArray(result?.repositories) ? result.repositories : [],
    }
  }

  async function resolveIntegrationPreview({ args, detail, existing, baseDir, mods, mode, explicitBaseBranch, worktreeBranch }) {
    if (mode !== 'integration') return { integrationCtx: null, effectiveBaseBranch: explicitBaseBranch }
    const normalizeDescription = (raw, fmt) => mods.richText.normalizeRichDescription(raw, fmt).description
    const repoCache = []
    const firstPass = mods.integrationRel.resolveIntegrationRelation({
      issue: detail,
      detail,
      items: repoCache,
      existingOrder: existing,
      normalizeDescription,
    })
    const candidates = [...repoCache]
    const token = config.token
    const organizationId = clean(args.organizationId) || clean(config.organizationId)
    const spaceId = clean(detail?.space?.id)
    if (token && (firstPass.needsParentLookup || firstPass.needsChildrenLookup)) {
      const extra = []
      if (firstPass.needsParentLookup) {
        for (const ref of (firstPass.parentRefs || []).slice(0, 3)) {
          if (/^[A-Za-z]+-\d+$/.test(ref)) {
            const found = await api.detail({ token, organizationId, issueId: ref }).catch(() => null)
            if (found) extra.push(found)
          }
        }
      }
      candidates.push(...extra)
    }
    const existingParentOrder = firstPass.role === 'slice' && firstPass.parentTask?.id
      ? await mods.store.findWorkflowOrderByTaskId(firstPass.parentTask.id)
      : null
    const probeSlug = clean(args.featureSlug || existing?.integration?.featureSlug || existingParentOrder?.integration?.featureSlug || firstPass.featureSlug)
    const coordination = probeSlug ? await mods.store.loadIntegrationCoordination(probeSlug) : null
    const relation = mods.integrationRel.resolveIntegrationRelation({
      issue: detail,
      detail,
      items: candidates,
      existingOrder: existing,
      existingParentOrder,
      coordination,
      normalizeDescription,
    })
    const effectiveRole = clean(args.integrationRole || relation.role || 'slice').toLowerCase() === 'parent' ? 'parent' : 'slice'
    const effectiveSlug = clean(args.featureSlug || relation.featureSlug)
    const effectiveCoord = (effectiveSlug && effectiveSlug !== probeSlug
      ? await mods.store.loadIntegrationCoordination(effectiveSlug)
      : coordination) || null
    const effectiveIntBranch = clean(args.integrationBranch || effectiveCoord?.integrationBranch || relation.integrationBranch || (effectiveSlug ? `feat/${effectiveSlug}` : ''))
    const effectiveIntBase = clean(args.integrationBaseBranch || effectiveCoord?.integrationBaseBranch || relation.integrationBaseBranch || 'origin/master') || 'origin/master'
    const effectiveSliceId = effectiveRole === 'parent' ? '' : clean(args.sliceId || relation.sliceId)
    const coordSlice = effectiveRole === 'parent' ? null : (effectiveCoord?.slices || []).find(s => s.sliceId === effectiveSliceId) || null
    const effectiveSliceBranch = effectiveRole === 'parent'
      ? ''
      : clean(args.sliceBranch || worktreeBranch || coordSlice?.branch || relation.sliceBranch || mods.integrationRel.buildSliceBranchName(effectiveSlug, effectiveSliceId))
    const effectiveBlockedBy = effectiveRole === 'parent'
      ? []
      : (Array.isArray(args.blockedBy) ? args.blockedBy.map(v => clean(v)).filter(Boolean) : (coordSlice?.blockedBy?.length ? coordSlice.blockedBy : relation.blockedBy))
    const authorized = args.internalMergeAuthorized !== undefined
      ? Boolean(args.internalMergeAuthorized)
      : Boolean(effectiveCoord?.internalMergeAuthorization?.authorized ?? existing?.integration?.internalMergeAuthorized ?? false)
    const authScope = clean(args.internalMergeScope || effectiveCoord?.internalMergeAuthorization?.scope || existing?.integration?.internalMergeScope || (authorized ? '本 Spec 内部 slice 合入' : 'none'))
    const integrationCtx = {
      role: effectiveRole,
      featureSlug: effectiveSlug,
      integrationBranch: effectiveIntBranch,
      integrationBaseBranch: effectiveIntBase,
      sliceId: effectiveSliceId,
      sliceBranch: effectiveSliceBranch,
      triageRole: effectiveRole === 'parent' ? '' : clean(args.triageRole || coordSlice?.triageRole || relation.triageRole || 'ready-for-agent'),
      blockedBy: effectiveBlockedBy || [],
      frontier: Array.isArray(effectiveCoord?.frontier) ? effectiveCoord.frontier : [],
      mergedSlices: Array.isArray(effectiveCoord?.mergedSlices) ? effectiveCoord.mergedSlices : [],
      coordinationFile: effectiveSlug ? mods.store.coordinationPath(effectiveSlug) : '',
      internalMergeAuthorized: authorized,
      internalMergeScope: authScope,
      ...(effectiveRole === 'parent' ? { childSlices: relation.childSlices || [] } : {}),
      ...(effectiveRole === 'slice' && relation.parentTask ? {
        parentSerial: relation.parentTask.serialNumber || '',
        parentTitle: relation.parentTask.title || '',
        parentBusinessCode: relation.parentTask.businessCode || '',
      } : {}),
    }
    const baseBranch = explicitBaseBranch || (integrationCtx.role === 'parent' ? integrationCtx.integrationBaseBranch : integrationCtx.integrationBranch)
    return { integrationCtx, effectiveBaseBranch: baseBranch }
  }

  async function buildPromptContext(args, { forPrepare = false } = {}) {
    const ctx = await runtimeContext()
    const { baseDir, workflowConfig, mods } = ctx
    const detail = args.detail && typeof args.detail === 'object' && !args.freshDetail
      ? args.detail
      : await fetchDetail(args)
    const serial = detail?.serialNumber || detail?.id || clean(args.workitemId)
    const organizationId = await resolveOrgId({ organizationId: detail?.organizationId || args.organizationId })
    const rawKind = clean(args.kind)
    const inferredContinue = mods.integrationRel.inferTaskActionKind(detail) === 'continue'
    const kind = rawKind === 'task-auto'
      ? (inferredContinue ? 'task-continue' : 'task-start')
      : (TASK_KINDS.has(rawKind) ? rawKind : (inferredContinue ? 'task-continue' : 'task-start'))
    const targetObj = {
      id: detail?.id || clean(args.workitemId),
      serialNumber: serial,
      title: detail?.title || detail?.subject || '',
      webUrl: detail?.webUrl || detail?.url || '',
    }
    const workflowId = clean(args.workflowId) || mods.store.buildDefaultWorkflowId({ platform: 'codeup', kind, target: targetObj })
    const existing = await mods.store.loadWorkflowOrder(workflowId)
    const variant = mods.variantMeta.normalizeSpecVariant(clean(args.variant || existing?.variant || workflowConfig.specVariant || 'dsh'))
    const mode = clean(args.mode || existing?.mode || 'direct')

    const rawWorktreeArg = args.worktreeBranch
    const relatedBranch = clean(args.suggestedBranch) || clean(args.branch)
    const defaultWorktreeBranch = clean(existing?.workspace?.branch || relatedBranch || defaultSerialBranch(serial))
    let worktreeBranch = rawWorktreeArg !== undefined && rawWorktreeArg !== null
      ? clean(rawWorktreeArg)
      : defaultWorktreeBranch
    if (worktreeBranch && !isValidBranchName(worktreeBranch)) {
      throw new Error(`无效的任务分支名：${worktreeBranch}`)
    }

    const explicitBaseBranch = args.baseBranch !== undefined && args.baseBranch !== null
      ? clean(args.baseBranch)
      : clean(existing?.baseBranch || '')
    if (explicitBaseBranch && !isValidBranchName(explicitBaseBranch)) {
      throw new Error(`无效的基线分支名：${explicitBaseBranch}`)
    }

    const { integrationCtx, effectiveBaseBranch } = await resolveIntegrationPreview({
      args, detail, existing, baseDir, mods, mode,
      explicitBaseBranch,
      worktreeBranch,
    })
    let baseBranch = effectiveBaseBranch
      || clean(explicitBaseBranch)
      || clean(existing?.baseBranch)
      || (mode === 'direct' ? 'origin/master' : '')
      || 'origin/master'
    if (!isValidBranchName(baseBranch)) throw new Error(`无效的基线分支名：${baseBranch}`)

    if (mode === 'integration' && integrationCtx) {
      if (args.worktreeBranch === undefined || args.worktreeBranch === null) {
        worktreeBranch = integrationCtx.role === 'parent' ? integrationCtx.integrationBranch : integrationCtx.sliceBranch
      }
    }

    const explicitWorkspacePath = args.workspacePath !== undefined && args.workspacePath !== null
      ? clean(args.workspacePath)
      : ''
    const baseDirForRepos = baseDir
    let repositories = []
    let user = args.user || null
    if (forPrepare || !explicitWorkspacePath || Array.isArray(args.repositoryIds)) {
      const repoResult = await fetchRelatedRepositories(args, detail).catch((error) => {
        if (forPrepare) throw error
        return { user: null, repositories: [], error: error?.message || String(error) }
      })
      repositories = repoResult.repositories || []
      user = user || repoResult.user || null
    }
    const dirNameForPrediction = repositories[0]?.path || repositories[0]?.name || ''
    const existingWorkspacePath = clean(existing?.workspace?.path)
    const workspacePath = computePredictedWorkspacePath({
      baseDir: baseDirForRepos,
      dirName: dirNameForPrediction,
      worktreeBranch,
      baseBranch,
      encodeWorktreePathSegment: mods.cloneUtils.encodeWorktreePathSegment,
      isExpException: mods.cloneMod.isExpException,
      explicitPath: explicitWorkspacePath,
      existingPath: existingWorkspacePath,
    })
    if (explicitWorkspacePath) {
      assertPathInsideBaseDir(explicitWorkspacePath, baseDirForRepos)
      await ensureDirectoryExists(explicitWorkspacePath)
    }

    const expException = Boolean(args.expException || existing?.expException) || mods.cloneMod.isExpException({
      targetDir: workspacePath,
      baseDir: baseDirForRepos,
      branch: baseBranch,
      worktreeBranch,
    })
    const status = clean(args.status || existing?.status || '待派发') || '待派发'
    const orderFile = path.join(mods.store.getStateDir(), `${workflowId}.json`)

    return {
      ...ctx,
      organizationId,
      detail,
      serial,
      kind,
      actionKind: kind === 'task-continue' ? 'continue' : 'start',
      targetObj,
      workflowId,
      existing,
      variant,
      mode,
      baseBranch,
      worktreeBranch,
      workspacePath,
      expException,
      status,
      orderFile,
      integrationCtx,
      repositories,
      user,
    }
  }

  function renderBodyFromContext(c, customBody = '') {
    const cleaned = clean(customBody)
    if (cleaned) return extractBodyFromRendered(cleaned)
    return c.templates.buildTaskSkillPrompt({
      platform: 'codeup',
      issue: c.detail,
      detail: c.detail,
      actionKind: c.actionKind,
      autoPrompt: c.workflowConfig.autoPrompt,
      variant: c.variant,
    })
  }

  function applyZcodeReviewTopology(c, rawBody) {
    if (c.variant !== 'dsh') return rawBody
    const isSlice = c.mode === 'integration' && c.integrationCtx?.role === 'slice'
    const isParent = c.mode === 'integration' && c.integrationCtx?.role === 'parent'
    let body = DSH_REVIEW_DISPATCH_RE.test(rawBody)
      ? rawBody.replace(DSH_REVIEW_DISPATCH_RE, isSlice ? ZCODE_SLICE_HANDOFF_ACTION : ZCODE_ROOT_REVIEW_ACTION)
      : rawBody
    if (isSlice) {
      body = body
        .replace(SLICE_VERIFY_CMD_RE, '本切片只编码实现并本地 commit（测试与构建统一延后至 integration 分支执行）')
        .replace(DSH_REVIEWER_BLOCK_RE, '')
      return body
    }
    if (isParent && body.includes(REVIEWER_SCOPE_LINE)) {
      body = body.replace(REVIEWER_SCOPE_LINE, INTEGRATION_REVIEWER_SCOPE_LINE)
    }
    const scopeLine = isParent ? INTEGRATION_REVIEWER_SCOPE_LINE : REVIEWER_SCOPE_LINE
    if (body.includes(scopeLine) && !body.includes('评审上下文约束：')) {
      body = body.replace(scopeLine, `${scopeLine}\n${ZCODE_REVIEWER_INLINE_RULE}`)
    }
    return body
  }

  function buildZcodeBoundaryLines(c) {
    if (c.variant !== 'dsh') return []
    const lines = [
      '- ZCode 评审工具映射（外层强制，覆盖下文 subagent / review_submit 表述）：本环境派评审的「subagent 工具 / spawn 评审 subagent」一律指 ZCode 内置 Agent 工具；严禁用 zcode.cjs -p（或任何 CLI/外部进程）代替 Agent 派评审，严禁用 CreateSession 新建根会话代替评审子代理。评审子代理只返回四级报告原文，不自行调用 review_submit；review_submit 由施工根会话或主 Agent 使用本插件 codeup_review_submit 完成（workflowId 取对应任务派工单 ID，reportText 取报告原文）。',
      '- 评审子代理防套娃纪律：Agent 工具派生的子代理平台默认不再提供 Agent 工具，因此评审子代理必须在自身上下文内分别完成 standards 与 spec 两轴检查，不得再派生子代理或使用 zcode.cjs -p。',
    ]
    if (c.mode === 'integration' && c.integrationCtx?.role === 'parent') {
      lines.push(
        '- 主 Agent 切片派发口径（integration 总控）：按 frontier 对每个就绪切片，先调用本插件 codeup_workspace_prepare 与 codeup_prompt_render（不要用外部 git-workflow-mcp 同名工具，以免派工单写入不同目录；prompt_render 传 mode="integration"、integrationRole="slice"、workitemId、workspacePath（workspace_prepare 返回的绝对路径）以及对应分支/baseBranch 等参数，并核对返回的 workflowId、orderFile 与 workspacePath），再用 ZCode 内置 Agent 工具派生 slice 施工子代理，prompt 传入 renderedPrompt 全文（或令其先 Read 返回的 promptFile 全文并严格按其中工作目录施工）。',
        '- 主 Agent integration 统一测试与评审闭环（integration 总控强制拓扑）：slice 施工子代理只做编码实现与本地 commit（不跑单切片测试、不做单切片评审），完工后直接向主 Agent 汇报改动摘要、文件清单、workflowId/sliceId/分支/HEAD 并结束。主 Agent 收到返回后，只要已获内部 merge 授权，直接在 integration worktree 串行合入该 slice、更新协调记录与实现证据并推进下一批 frontier（中途不逐片跑测试、不逐片派评审）。待全部切片合入 integration 分支后，主 Agent 在 integration worktree 统一执行完整测试/构建验证（typecheck / lint / test / build）与 Spec 追溯核查（如有收口修复一并本地 commit），随后调用 ZCode 内置 Agent 工具另建唯一一个全新只读评审子代理对整条 integration branch 执行评审（禁止复用施工子代理、禁止 zcode.cjs -p），拿到四级报告后由主 Agent 对主任务派工单调用 codeup_review_submit 完成校验（会自动把「研发中/待派发」推进到「待质量评审」再校验）。若结论为 needs_changes（派工单转「整改中」），主 Agent 在 integration worktree 统一整改、重跑测试并本地 commit 后，重新派新的评审子代理复审并再次 codeup_review_submit，循环至 pass；pass_with_risks 须先向用户逐条列出风险并获人工确认。评审期间禁止改动 integration 分支。',
      )
    } else if (c.mode === 'integration' && c.integrationCtx?.role === 'slice') {
      lines.push(
        '- slice 精简施工与交还主 Agent（外层强制）：本切片处于 integration 模式，只做编码实现（可按需编写单测代码）与本地 commit，不在 slice 阶段跑测试/构建验证，不派评审子代理，不调用 codeup_review_submit 或 zcode.cjs -p；完工后严格按「切片完工交接动作」汇报改动摘要、文件清单、分支名与当前 HEAD 交还主 Agent 并结束，全部测试与质量评审统一在所有切片合入 integration 分支后执行。',
      )
    }
    return lines
  }

  function assembleGuardedPrompt(c, rawBody, { status = c.status, workspacePath = c.workspacePath } = {}) {
    const { gates } = c.mods
    const adaptedBody = applyZcodeReviewTopology(c, rawBody)
    const withBase = gates.injectBaseBranchIntoTaskPrompt(adaptedBody, c.baseBranch)
    const gated = gates.enforcePromptSafetyGates({
      rendered: withBase,
      kind: c.kind,
      statusTransitionRule: c.templates.buildStatusTransitionRule(c.variant),
      prActionMode: '',
      expException: Boolean(c.expException),
      variant: c.variant,
    })
    const baseBoundary = gates.buildRuntimeBoundaryBlock({
      workflowId: c.workflowId,
      orderFile: c.orderFile,
      status,
      mode: c.mode,
      baseBranch: c.baseBranch,
      worktreeBranch: c.worktreeBranch,
      workspacePath,
      integration: c.integrationCtx || null,
      expException: Boolean(c.expException),
      prActionMode: '',
      variant: c.variant,
    })
    const boundary = [...baseBoundary.split('\n'), ...buildZcodeBoundaryLines(c)].join('\n')
    const rendered = `${boundary}\n\n${gated}`
    return { boundary, body: gated, rendered }
  }

  async function buildOrderRecord(c, { status, workspacePath, results, rendered, promptFile }) {
    const now = new Date().toISOString()
    return {
      ...(c.existing || {}),
      workflowId: c.workflowId,
      platform: 'codeup',
      organizationId: c.organizationId,
      kind: c.kind,
      mode: c.mode,
      variant: c.variant,
      baseBranch: c.baseBranch,
      ...(c.integrationCtx ? { integration: c.integrationCtx } : {}),
      expException: Boolean(c.expException),
      target: c.targetObj,
      workspace: {
        ...(c.existing?.workspace || {}),
        ...(workspacePath ? { path: workspacePath } : {}),
        ...(c.worktreeBranch ? { branch: c.worktreeBranch } : {}),
        baseBranch: c.baseBranch,
        ...(Array.isArray(results) ? { repositories: results } : {}),
      },
      prompt: {
        kind: c.kind,
        rendered,
        renderedAt: now,
        ...(promptFile ? { file: promptFile } : {}),
      },
      status,
    }
  }

  async function mergeIntegrationCoordination(c, sliceStatusBranch) {
    if (c.mode !== 'integration' || !c.integrationCtx?.featureSlug) return null
    const { store } = c.mods
    const slug = c.integrationCtx.featureSlug
    const existing = await store.loadIntegrationCoordination(slug) || {}
    const sliceBranch = c.integrationCtx.sliceBranch || sliceStatusBranch || ''
    const slices = Array.isArray(existing.slices) ? existing.slices.map(s => ({ ...s })) : []
    if (c.integrationCtx.role === 'slice' && c.integrationCtx.sliceId) {
      const entry = {
        sliceId: c.integrationCtx.sliceId,
        branch: sliceBranch || c.integrationCtx.sliceBranch,
        triageRole: c.integrationCtx.triageRole || 'ready-for-agent',
        blockedBy: c.integrationCtx.blockedBy || [],
        mergedToIntegration: false,
      }
      const idx = slices.findIndex(s => s.sliceId === entry.sliceId)
      if (idx >= 0) slices[idx] = { ...slices[idx], ...entry, mergedToIntegration: Boolean(slices[idx].mergedToIntegration) }
      else slices.push(entry)
    }
    const mergedSlices = slices.filter(s => s.mergedToIntegration).map(s => s.sliceId)
    const mergedSet = new Set(mergedSlices)
    const frontier = slices
      .filter(s => !s.mergedToIntegration && (s.blockedBy || []).every(dep => mergedSet.has(dep)))
      .map(s => s.sliceId)
    const coordination = {
      ...existing,
      featureSlug: slug,
      integrationBranch: c.integrationCtx.integrationBranch || existing.integrationBranch,
      integrationBaseBranch: c.integrationCtx.integrationBaseBranch || existing.integrationBaseBranch || 'origin/master',
      slices,
      frontier,
      mergedSlices,
      internalMergeAuthorization: {
        ...(existing.internalMergeAuthorization || {}),
        authorized: Boolean(c.integrationCtx.internalMergeAuthorized),
        scope: c.integrationCtx.internalMergeScope || 'none',
      },
      updatedAt: new Date().toISOString(),
    }
    await writeJsonAtomic(store.coordinationPath(slug), coordination)
    return coordination
  }

  async function renderPreview(args = {}) {
    const c = await buildPromptContext(args)
    const rawBody = renderBodyFromContext(c)
    const { rendered } = assembleGuardedPrompt(c, rawBody)
    return {
      workflowId: c.workflowId,
      orderFile: c.orderFile,
      status: c.status,
      kind: c.kind,
      actionKind: c.actionKind,
      variant: c.variant,
      mode: c.mode,
      baseBranch: c.baseBranch,
      worktreeBranch: c.worktreeBranch,
      workspacePath: c.workspacePath,
      expException: c.expException,
      integration: c.integrationCtx,
      repositories: c.repositories.map((repo, index) => ({
        id: repo.id || repo.path || '',
        name: repo.name || repo.path || '',
        fullName: repo.fullName || repo.pathWithNamespace || repo.name || '',
        path: repo.path || '',
        defaultBranch: repo.defaultBranch || '',
        branch: repo.branch || '',
        selected: true,
        index,
      })),
      user: c.user,
      renderedPrompt: rendered,
    }
  }

  async function promptRender(args = {}) {
    const c = await buildPromptContext({ ...args, workspacePath: args.workspacePath ?? '' })
    const rawBody = renderBodyFromContext(c, args.customPrompt)
    const workspacePath = clean(args.workspacePath) ? c.workspacePath : (c.existing?.workspace?.path || '')
    const isNewOrPendingSlice = c.mode === 'integration' && c.integrationCtx?.role === 'slice'
      && (!c.existing || c.existing.status === '待派发')
    const nextStatus = args.status
      ? c.status
      : (isNewOrPendingSlice ? '研发中' : c.status)
    const { rendered } = assembleGuardedPrompt(c, rawBody, {
      status: nextStatus,
      workspacePath,
    })
    const promptFile = path.join(c.mods.store.getStateDir(), `${c.workflowId}.prompt.md`)
    await writeFileAtomicText(promptFile, `${rendered}\n`)
    const saved = await c.mods.store.saveWorkflowOrder(await buildOrderRecord(c, {
      status: nextStatus,
      workspacePath,
      rendered,
      promptFile,
    }))
    return {
      workflowId: saved.workflowId,
      orderFile: saved.filePath,
      promptFile,
      status: saved.order.status,
      kind: c.kind,
      variant: c.variant,
      mode: c.mode,
      baseBranch: c.baseBranch,
      worktreeBranch: c.worktreeBranch,
      integration: c.integrationCtx,
      renderedPrompt: rendered,
    }
  }

  async function writeFileAtomicText(filePath, content) {
    await mkdir(path.dirname(filePath), { recursive: true })
    await writeFile(filePath, content, 'utf8')
  }

  async function prepareDispatch(args = {}) {
    let targetProject = null
    let targetProjectError = ''
    if (args.ensureSessionProject !== false) {
      try {
        targetProject = await ensureSessionProjectFn({
          projectName: args.sessionProjectName,
          projectPath: args.sessionProjectPath,
          ...(sessionProjectDbPath ? { dbPath: sessionProjectDbPath } : {}),
        })
      } catch (error) {
        targetProjectError = error?.message || String(error)
      }
    }

    const c = await buildPromptContext({ ...args, forPrepare: true })
    const cloneService = c.mods.cloneMod.createCloneService({
      baseDir: c.baseDir,
      ...(execFile ? { execFile } : {}),
    })
    let results = []
    let workspacePath = c.workspacePath

    if (!args.skipWorkspace) {
      const reposToPrepare = c.repositories
      if (reposToPrepare.length === 0 && !c.existing?.workspace?.path) {
        throw new Error('该工作项没有可用的关联仓库。请在弹窗中勾选/填写仓库 ID，或勾选「仅生成派工单（暂不准备工作区）」。')
      }
      const prepared = reposToPrepare.length > 0
        ? await cloneService.cloneRepositories({
            repositories: reposToPrepare,
            username: clean(c.user?.username || c.user?.name),
            token: config.token,
            platform: 'codeup',
            branch: c.baseBranch,
            baseBranch: c.baseBranch,
            worktreeBranch: c.worktreeBranch,
            mode: c.mode,
            ...(c.integrationCtx ? { integration: c.integrationCtx } : {}),
          })
        : { results: [] }
      results = Array.isArray(prepared?.results) ? prepared.results : []
      const succeeded = results.filter(r => r && r.branchCheckedOut !== false && r.status !== 'failed' && r.targetDir)
      if (reposToPrepare.length > 0 && succeeded.length === 0) {
        const detailMsg = results.map(r => `${r.name || r.path || '未知仓库'}：${r.error || '准备失败'}`).join('；')
        throw new Error(`工作区准备失败：${detailMsg || '未知错误'}`)
      }
      if (succeeded.length > 0) {
        const first = c.mode === 'integration' && c.integrationCtx?.role === 'slice'
          ? (succeeded.find(r => r.branch === c.integrationCtx.sliceBranch) || succeeded[0])
          : succeeded[0]
        workspacePath = clean(first.targetDir) || workspacePath
      }
      const failedList = results.filter(r => r.status === 'failed' || r.branchCheckedOut === false)
      if (reposToPrepare.length > 0 && failedList.length > 0 && !args.allowPartialRepos) {
        const detailMsg = results.map(r => `${r.name || r.path || '未知仓库'}：${r.error || '准备失败'}`).join('；')
        throw new Error(`部分代码库工作区准备失败（可勾选「允许部分仓库失败继续派发」）：${detailMsg}`)
      }
    } else {
      workspacePath = clean(args.workspacePath) || clean(c.existing?.workspace?.path) || workspacePath
      if (workspacePath) await ensureDirectoryExists(workspacePath)
    }

    await mergeIntegrationCoordination(c, c.worktreeBranch)

    const nextStatus = args.status
      ? args.status
      : (c.existing ? (c.existing.status === '待派发' ? '研发中' : c.existing.status) : '研发中')
    const rawBody = renderBodyFromContext(c, args.customPrompt)
    const { rendered } = assembleGuardedPrompt(c, rawBody, { status: nextStatus, workspacePath })
    const promptFile = path.join(c.mods.store.getStateDir(), `${c.workflowId}.prompt.md`)
    await writeFileAtomicText(promptFile, `${rendered}\n`)

    // Persist initial order first when transitioning from 待派发 is guaranteed by buildOrderRecord's statusHistory merge.
    const saved = await c.mods.store.saveWorkflowOrder(await buildOrderRecord(c, {
      status: nextStatus,
      workspacePath,
      results,
      rendered,
      promptFile,
    }))

    const failedRepos = results.filter(r => r.status === 'failed' || r.branchCheckedOut === false).map(r => ({
      name: r.name || r.path || '',
      error: r.error || '准备失败',
    }))
    return {
      workflowId: saved.workflowId,
      orderFile: saved.filePath,
      promptFile,
      status: saved.order.status,
      kind: c.kind,
      variant: c.variant,
      mode: c.mode,
      baseBranch: c.baseBranch,
      worktreeBranch: c.worktreeBranch,
      workspacePath,
      expException: Boolean(c.expException),
      prompt: rendered,
      results,
      failedRepos,
      targetProject,
      targetProjectError,
    }
  }

  async function workspacePrepare(args = {}) {
    const ctx = await runtimeContext()
    const organizationId = await resolveOrgId(args)
    const repositoryId = clean(args.repositoryId)
    if (!repositoryId) throw new Error('缺少 repositoryId 参数。')
    const repoData = await api.repository({ token: config.token, organizationId, repositoryId })
    const repository = repoData?.repository
    if (!repository) throw new Error(`未找到仓库：${repositoryId}`)
    const baseBranchInput = clean(args.baseBranch || args.branch)
    const baseBranch = ctx.mods.cloneUtils.normalizeBaseBranch(baseBranchInput)
    const worktreeBranch = clean(args.worktreeBranch)
    if (worktreeBranch && !isValidBranchName(worktreeBranch)) throw new Error(`无效的 worktreeBranch 分支名：${worktreeBranch}`)
    if (baseBranchInput && (!baseBranch || !isValidBranchName(baseBranch))) throw new Error(`无效的 baseBranch 分支名：${baseBranchInput}`)
    let integrationArg = null
    if (clean(args.mode) === 'integration') {
      const featureSlug = clean(args.featureSlug)
      const sliceId = clean(args.sliceId)
      const sliceBranch = clean(args.sliceBranch || (args.integrationRole === 'parent' ? '' : worktreeBranch))
      integrationArg = {
        role: clean(args.integrationRole).toLowerCase() === 'parent' || (!sliceId && !sliceBranch) ? 'parent' : 'slice',
        featureSlug,
        integrationBranch: clean(args.integrationBranch || (featureSlug ? `feat/${featureSlug}` : worktreeBranch)),
        integrationBaseBranch: clean(args.integrationBaseBranch || baseBranch || 'origin/master') || 'origin/master',
        sliceId: sliceId,
        sliceBranch: sliceBranch,
      }
      if (integrationArg.role === 'parent') {
        integrationArg.sliceId = ''
        integrationArg.sliceBranch = ''
      }
    }
    const cloneService = ctx.mods.cloneMod.createCloneService({ baseDir: ctx.baseDir, ...(execFile ? { execFile } : {}) })
    const prepared = await cloneService.cloneRepositories({
      repositories: [repository],
      username: clean(repoData?.user?.username),
      token: config.token,
      platform: 'codeup',
      branch: worktreeBranch ? baseBranch : clean(args.branch || baseBranch),
      baseBranch,
      worktreeBranch,
      mode: clean(args.mode),
      ...(integrationArg ? { integration: integrationArg } : {}),
    })
    const first = (prepared.results || [])[0] || null
    return {
      repositoryId,
      repository: repository.fullName || repository.name || '',
      workspacePath: first?.targetDir || '',
      branch: first?.branch || worktreeBranch || args.branch || '',
      baseBranch,
      results: prepared.results || [],
    }
  }

  async function reviewSubmit(args = {}) {
    const ctx = await runtimeContext()
    const { store, cloneMod, reviewVerify } = ctx.mods
    const workflowId = clean(args.workflowId)
    const reportText = clean(args.reportText)
    if (!workflowId) throw new Error('review_submit 缺少 workflowId。')
    if (!reportText) throw new Error('review_submit 缺少 reportText（四级结论评审报告原文）。')
    let order = await store.loadWorkflowOrder(workflowId)
    if (!order) throw new Error(`派工单不存在：${workflowId}。`)
    // ZCode 切片闭环中施工子代理只本地 commit 并交还主 Agent；提交评审报告时若尚未流转
    // 「待质量评审」，按状态机允许路径自动补齐 待派发/研发中 -> 待质量评审，避免主 Agent 改 JSON。
    if (['待派发', '研发中'].includes(order.status || '')) {
      order = (await store.saveWorkflowOrder({ ...order, workflowId, status: '待质量评审' })).order
    }
    if (!['待质量评审', '整改中'].includes(order.status || '')) {
      throw new Error(`派工单当前状态为「${order.status || '未知'}」，只有「待质量评审」或「整改中」状态才能提交评审报告。`)
    }
    const reviewWorktree = order.review?.packet?.reviewWorktree || order.workspace?.path || ''
    const expectedBranch = order.review?.packet?.reviewBranch || order.workspace?.branch || ''
    const cloneService = cloneMod.createCloneService({ baseDir: ctx.baseDir, ...(execFile ? { execFile } : {}) })
    const currentHead = reviewWorktree ? await cloneService.getHeadCommit(reviewWorktree) : ''
    const verification = reviewVerify.verifyDualBotReviewReport({
      reportText,
      currentHead,
      expectedBranch,
    })
    if (!verification.valid) {
      return {
        accepted: false,
        verification,
        workflowId,
        status: order.status,
        message: verification.invalidated
          ? `评审报告校验未通过且作废：${verification.reason || '原因未知'}。必须重新评审后再次提交。`
          : `评审报告格式不完整：${verification.reason || '原因未知'}。补齐字段后重新提交。`,
      }
    }
    let baseOrder = order
    if (order.status === '整改中') {
      const resubmitted = await store.saveWorkflowOrder({ ...order, workflowId, status: '待质量评审' })
      baseOrder = resubmitted.order
    }
    const saved = await store.saveWorkflowOrder({
      ...baseOrder,
      workflowId,
      status: verification.nextStatus,
      review: {
        ...(order.review || {}),
        status: verification.nextStatus,
        lastReport: {
          ...verification,
          reportText,
          submittedVia: 'review_submit',
          verifiedAt: new Date().toISOString(),
        },
      },
    })
    return {
      accepted: true,
      verification,
      workflowId,
      status: saved.order.status,
      orderFile: saved.filePath,
      message: `评审报告已验收（结论：${verification.conclusion}），派工单已流转为「${verification.nextStatus}」。`
        + (verification.requiresOwnerRiskAck ? '结论为 pass_with_risks：汇报中必须逐条列出风险，请人工逐条确认后才可继续。' : ''),
    }
  }

  function pathsEqual(a, b) {
    const ra = path.resolve(a)
    const rb = path.resolve(b)
    return process.platform === 'win32' ? ra.toLowerCase() === rb.toLowerCase() : ra === rb
  }

  // workflow-store.mjs reads AGENT_WORKFLOW_DIR on every getStateDir() call. MCP stdio
  // requests are serialized by mcp-server.js, so scoping it per call is race-free and
  // keeps every store operation (orders, prompts, coordination) on one consistent dir.
  async function withWorkflowStateDir(fn, args) {
    const explicitDir = clean(process.env.AGENT_WORKFLOW_DIR) || clean(process.env.WORKFLOW_STATE_DIR)
    const stateDir = resolveWorkflowStateDir({ sessionProjectPath: args?.sessionProjectPath })
    if (!explicitDir) {
      await mkdir(stateDir, { recursive: true })
      if (!preparedLegacyDirs.has(stateDir)) {
        const legacyDir = path.resolve(legacyStateDirOverride || defaultLegacyStateDir())
        if (!pathsEqual(stateDir, legacyDir)) {
          const names = await readdir(legacyDir).catch(() => [])
          await Promise.all(names.map(async (name) => {
            if (!name.endsWith('.json') && !name.endsWith('.prompt.md')) return
            if (name.includes('.tmp')) return
            await copyFile(path.join(legacyDir, name), path.join(stateDir, name), fsConstants.COPYFILE_EXCL).catch((error) => {
              if (error?.code !== 'EEXIST') throw error
            })
          }))
        }
        preparedLegacyDirs.add(stateDir)
      }
    }

    const prev = process.env.AGENT_WORKFLOW_DIR
    process.env.AGENT_WORKFLOW_DIR = stateDir
    try {
      return await fn(args)
    } finally {
      if (prev === undefined) delete process.env.AGENT_WORKFLOW_DIR
      else process.env.AGENT_WORKFLOW_DIR = prev
    }
  }

  return {
    renderPreview: (args) => withWorkflowStateDir(renderPreview, args),
    promptRender: (args) => withWorkflowStateDir(promptRender, args),
    prepareDispatch: (args) => withWorkflowStateDir(prepareDispatch, args),
    workspacePrepare: (args) => withWorkflowStateDir(workspacePrepare, args),
    reviewSubmit: (args) => withWorkflowStateDir(reviewSubmit, args),
  }
}
