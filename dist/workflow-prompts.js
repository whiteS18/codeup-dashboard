import { stat } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { defaultProjectBaseDir } from './clone.js'
import {
  normalizeSpecVariant,
  reviewTopologyForVariant,
} from './spec-variants.js'
import {
  DB_MCP_ENV_BOUNDARY_GATE,
  EXP_DOC_POLICY_GATE,
  PR_SAFETY_GATE,
  SELF_REVIEW_FORBIDDEN_GATE,
  buildRuntimeBoundaryBlock,
  enforcePromptSafetyGates,
  injectBaseBranchIntoTaskPrompt,
} from './workflow-prompt-gates.js'

export {
  DB_MCP_ENV_BOUNDARY_GATE,
  EXP_DOC_POLICY_GATE,
  PR_SAFETY_GATE,
  SELF_REVIEW_FORBIDDEN_GATE,
  buildRuntimeBoundaryBlock,
  enforcePromptSafetyGates,
  injectBaseBranchIntoTaskPrompt,
}

const REQUIRED_EXPORTS = [
  'DEFAULT_TASK_START_TEMPLATE',
  'DEFAULT_TASK_CONTINUE_TEMPLATE',
  'DEFAULT_PR_HANDLE_TEMPLATE',
  'TASK_STATUS_TRANSITION_RULE',
  'buildTaskSkillPrompt',
  'buildPrSkillPrompt',
]

const VALID_PROMPT_KINDS = new Set(['task-start', 'task-continue', 'pr-handle'])

function createPromptError(code, message, details = {}) {
  const error = new Error(message)
  error.code = code
  error.details = details
  return error
}

export function defaultPromptTemplatesPath(baseDir = defaultProjectBaseDir()) {
  return path.join(path.resolve(baseDir), 'git-workflow-mcp', 'prompt-templates.mjs')
}

export function resolvePromptTemplatesPath({ promptTemplatesPath = '', baseDir = defaultProjectBaseDir() } = {}) {
  const explicit = String(promptTemplatesPath || '').trim()
  if (explicit) return path.resolve(explicit)
  const envPath = String(
    process.env.DSH_PROMPT_TEMPLATES_PATH || process.env.GIT_WORKFLOW_PROMPT_TEMPLATES_PATH || '',
  ).trim()
  if (envPath) return path.resolve(envPath)
  return defaultPromptTemplatesPath(baseDir)
}

async function statTemplateFile(sourcePath) {
  let info
  try {
    info = await stat(sourcePath)
  } catch (error) {
    throw createPromptError(
      'prompt-source-unavailable',
      `无法读取提示词模板真源（${sourcePath}）：文件不存在或不可访问。已停止渲染，禁止回退到旧静态副本。`,
      { sourcePath, cause: error?.code || error?.message || '' },
    )
  }
  if (!info.isFile()) {
    throw createPromptError(
      'prompt-source-unavailable',
      `提示词模板真源路径不是有效文件（${sourcePath}）。已停止渲染，禁止回退到旧静态副本。`,
      { sourcePath },
    )
  }
  return info
}

export async function loadPromptTemplates(options = {}) {
  const sourcePath = resolvePromptTemplatesPath(options)
  const info = await statTemplateFile(sourcePath)
  let mod
  try {
    const fileUrl = `${pathToFileURL(sourcePath).href}?mtime=${encodeURIComponent(String(info.mtimeMs))}`
    mod = await import(fileUrl)
  } catch (error) {
    throw createPromptError(
      'prompt-source-unavailable',
      `加载提示词模板真源失败（${sourcePath}）：${error?.message || '未知错误'}。已停止渲染，禁止回退到旧静态副本。`,
      { sourcePath },
    )
  }
  const missing = REQUIRED_EXPORTS.filter(name => !(name in mod))
  if (missing.length > 0) {
    throw createPromptError(
      'prompt-source-unavailable',
      `提示词模板真源缺少必要导出（${missing.join(', ')}）：${sourcePath}。已停止渲染。`,
      { sourcePath, missing },
    )
  }
  return {
    sourcePath,
    mtimeMs: info.mtimeMs,
    taskStart: String(mod.DEFAULT_TASK_START_TEMPLATE),
    taskContinue: String(mod.DEFAULT_TASK_CONTINUE_TEMPLATE),
    prHandle: String(mod.DEFAULT_PR_HANDLE_TEMPLATE),
    statusTransitionRule: String(mod.TASK_STATUS_TRANSITION_RULE),
    buildTaskSkillPrompt: mod.buildTaskSkillPrompt,
    buildPrSkillPrompt: mod.buildPrSkillPrompt,
    composeSpec: typeof mod.composeSpec === 'function' ? mod.composeSpec : null,
    buildTaskSpecPieces: typeof mod.buildTaskSpecPieces === 'function' ? mod.buildTaskSpecPieces : null,
    renderTaskTemplate: typeof mod.renderTaskTemplate === 'function' ? mod.renderTaskTemplate : null,
    renderPrTemplate: typeof mod.renderPrTemplate === 'function' ? mod.renderPrTemplate : null,
    buildStatusTransitionRule: typeof mod.buildStatusTransitionRule === 'function' ? mod.buildStatusTransitionRule : null,
  }
}

function inferIssueWebUrl(platform, issue, detail) {
  const source = detail && typeof detail === 'object' ? detail : {}
  const fallback = issue && typeof issue === 'object' ? issue : {}
  const existing = source.webUrl || source.url || source.htmlUrl || source.detailUrl
    || fallback.webUrl || fallback.url || fallback.htmlUrl || fallback.detailUrl || ''
  if (existing) return existing
  if (platform === 'github') return ''
  const spaceId = source.space?.id || fallback.space?.id || ''
  const issueId = source.id || fallback.id || ''
  if (!spaceId || !issueId) return ''
  const rawCategory = String(source.categoryId || fallback.categoryId || source.workitemType?.name || fallback.workitemType?.name || '').toLowerCase()
  let categoryPath = 'task'
  if (rawCategory.includes('bug') || rawCategory.includes('缺陷')) categoryPath = 'bug'
  else if (rawCategory.includes('req') || rawCategory.includes('需求')) categoryPath = 'req'
  return `https://devops.aliyun.com/projex/project/${encodeURIComponent(spaceId)}/${categoryPath}/${encodeURIComponent(issueId)}`
}

function renderTruthSourceBody(truthSource, options) {
  const { kind, platform, issue, pr, detail, autoPrompt, baseBranch, explicitBaseBranch } = options
  if (kind === 'pr-handle') {
    return truthSource.buildPrSkillPrompt({ platform, pr, detail, autoPrompt, variant: options.variant || '' })
  }
  const inferredUrl = inferIssueWebUrl(platform, issue, detail)
  const enrichedIssue = issue && typeof issue === 'object' && inferredUrl && !issue.webUrl
    ? { ...issue, webUrl: inferredUrl }
    : issue
  let body = truthSource.buildTaskSkillPrompt({
    platform, issue: enrichedIssue, detail,
    actionKind: kind === 'task-continue' ? 'continue' : 'start',
    autoPrompt,
    variant: options.variant || '',
  })
  const metaBaseBranch = String(explicitBaseBranch || '').trim()
    || (baseBranch && baseBranch !== 'origin/master' ? baseBranch : '')
  if (metaBaseBranch) body = injectBaseBranchIntoTaskPrompt(body, metaBaseBranch)
  return body
}

function buildGuardedPromptResult(options, truthSource, rawBody) {
  const kind = options.kind || 'task-start'
  const mode = options.mode || (kind === 'pr-handle' ? 'pr-review' : 'direct')
  const statusTransitionRule = truthSource.buildStatusTransitionRule
    ? truthSource.buildStatusTransitionRule(options.variant)
    : truthSource.statusTransitionRule
  const guardedBody = enforcePromptSafetyGates({
    rendered: rawBody,
    kind,
    statusTransitionRule,
    prActionMode: options.prActionMode || '',
    expException: Boolean(options.expException),
    variant: options.variant || '',
  })
  const boundary = buildRuntimeBoundaryBlock({
    workflowId: options.workflowId || '',
    orderFile: options.orderFile || '',
    status: options.status || '待派发',
    mode,
    baseBranch: options.baseBranch || '',
    worktreeBranch: options.worktreeBranch || '',
    workspacePath: options.workspacePath || '',
    integration: options.integration || null,
    expException: Boolean(options.expException),
    prActionMode: options.prActionMode || '',
    variant: options.variant || '',
  })
  return {
    rendered: `${boundary}\n\n${guardedBody}`,
    body: guardedBody,
    boundary,
    sourcePath: truthSource.sourcePath,
    kind,
    variant: normalizeSpecVariant(options.variant),
    reviewTopology: reviewTopologyForVariant(options.variant),
    statusTransitionRule,
  }
}

export async function renderWorkflowPrompt(options = {}) {
  const variant = normalizeSpecVariant(options.variant)
  options = { ...options, variant }
  const kind = options.kind || 'task-start'
  if (!VALID_PROMPT_KINDS.has(kind)) {
    throw createPromptError('bad-request', `不支持的提示词类型：${kind}`)
  }
  const truthSource = await loadPromptTemplates({
    promptTemplatesPath: options.promptTemplatesPath || '',
    baseDir: options.baseDir || defaultProjectBaseDir(),
  })
  let rawBody = ''
  try {
    rawBody = renderTruthSourceBody(truthSource, { ...options, kind })
  } catch (error) {
    throw createPromptError(
      'prompt-render-failed',
      `提示词真源渲染失败：${error?.message || '未知错误'}。已停止派发，禁止回退到旧静态副本。`,
      { sourcePath: truthSource.sourcePath, kind },
    )
  }
  if (!String(rawBody || '').trim()) {
    throw createPromptError('prompt-render-failed', '提示词真源渲染结果为空，已停止派发。', {
      sourcePath: truthSource.sourcePath, kind,
    })
  }
  return buildGuardedPromptResult(options, truthSource, rawBody)
}
