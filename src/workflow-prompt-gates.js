import { normalizeSpecVariant } from './spec-variants.js'

export const PR_SAFETY_GATE = '安全门禁：严禁自行 merge、push、发布或关闭 PR——每次 merge、push、删分支、清理 worktree 或关闭 PR 均须取得人工当次确认。'
export const SELF_REVIEW_FORBIDDEN_GATE = '隔离铁律：施工上下文严禁自审自签；编码会话内自查不等于质量放行，收尾仅可汇报「实现与验证已完成，待质量评审」。'
export const CORE_REVIEW_GATE = '质量放行口径（core 变体）：/code-review 即最终质量门——会话内 /code-review 通过即可收尾，无独立评审、四级报告与 HEAD 校验要求。'
export const EXP_DOC_POLICY_GATE = 'exp 例外：本项目/分支属于 exp 实验范围，不纳入 worktree 管理，在原仓库安全路径施工；文档与 Handoff 仅留自身仓库（handoff/），严禁同步到 HdbsSteveRogers。'

// dsh/bot 为严格评审纪律（默认）；core 变体回退为 matt-pocock 原版 /code-review 即放行。
export function strictReviewForVariantGate(variant) {
  return normalizeSpecVariant(variant) !== 'core'
}

export function injectBaseBranchIntoTaskPrompt(text, baseBranch) {
  const source = String(text || '')
  const clean = String(baseBranch || '').trim()
  if (!source || !clean) return source
  const lines = source.split('\n')
  const existingIdx = lines.findIndex(line => /^\s*-\s*基线分支[：:]/.test(line))
  if (existingIdx >= 0) {
    lines[existingIdx] = `- 基线分支：${clean}`
    return lines.join('\n')
  }
  const headerIdx = lines.findIndex(line => /^\s*任务信息[：:]\s*$/.test(line))
  if (headerIdx < 0) return source
  let blockEnd = headerIdx + 1
  while (blockEnd < lines.length && /^\s*-\s+/.test(lines[blockEnd])) {
    blockEnd += 1
  }
  let insertIdx = blockEnd
  for (let i = headerIdx + 1; i < blockEnd; i += 1) {
    if (/^\s*-\s*链接[：:]/.test(lines[i])) {
      insertIdx = i
      break
    }
  }
  lines.splice(insertIdx, 0, `- 基线分支：${clean}`)
  return lines.join('\n')
}

function buildIntegrationBoundaryLines(integration) {
  const blockedText = Array.isArray(integration.blockedBy) && integration.blockedBy.length > 0
    ? integration.blockedBy.join(', ')
    : '无'
  const frontierText = Array.isArray(integration.frontier) && integration.frontier.length > 0
    ? integration.frontier.join(', ')
    : '待计算'
  const authText = integration.internalMergeAuthorized
    ? `已授权（${integration.internalMergeScope || '内部 integration merge'}；dashboard 不执行 merge，仅记录授权）`
    : '未授权（未获人工明确授权并写入派工单前，严禁执行任何 slice ↔ integration merge）'
  return [
    `- integration 分支：${integration.integrationBranch || '未指定'}    协调记录：${integration.coordinationFile || '待写入'}`,
    `- 当前 slice：${integration.sliceId || '未指定'}（triage：${integration.triageRole || 'ready-for-agent'}）    Blocked by：${blockedText}    frontier：${frontierText}`,
    `- 内部 merge 授权：${authText}`,
    '- 越级禁令：仅允许处理当前 frontier 内 ready-for-agent 的 slice；slice branch 严禁直接合入 test / master。',
  ]
}

export function buildRuntimeBoundaryBlock({
  workflowId = '',
  orderFile = '',
  status = '待派发',
  mode = 'direct',
  baseBranch = '',
  worktreeBranch = '',
  workspacePath = '',
  integration = null,
  expException = false,
  prActionMode = '',
  variant = '',
} = {}) {
  const specVariant = normalizeSpecVariant(variant)
  const lines = [
    '【v3 运行边界与派工约束（外层强制生效，自定义模板不可绕过）】',
    `- 规范变体：${specVariant}（本提示词仅供该环境使用，其他环境版本请各自另行生成）`,
    `- 派工单：${workflowId || '待分配'}（状态：${status || '待派发'}；路径：${orderFile || '待写入 .agent-workflows/'}；维护方：开发侧唯一维护）`,
    `- 施工模式：${mode || 'direct'}`,
    `- 基线分支：${baseBranch || 'origin/master'}${worktreeBranch ? `    任务分支：${worktreeBranch}` : ''}`,
    `- 工作目录：${workspacePath || '待确认后按 v3 门禁准备'}`,
  ]
  if (mode === 'integration' && integration && typeof integration === 'object') {
    lines.push(...buildIntegrationBoundaryLines(integration))
  }
  if (prActionMode === 'review' || mode === 'pr-review') {
    lines.push('- PR 模式：纯评审（默认只读）——严禁修改任何被 git 跟踪的文件，不 commit / push / merge，评审前后 git status --porcelain 必须一致。')
  } else if (prActionMode === 'modify' || mode === 'pr-modify') {
    lines.push('- PR 模式：需要修改代码——必须在独立 worktree 中施工（exp 例外除外），严禁直接在原主仓库修改代码，仅本地 commit、严禁 push / merge / 关闭 PR。')
  }
  if (expException) lines.push(`- ${EXP_DOC_POLICY_GATE}`)
  lines.push(`- ${strictReviewForVariantGate(specVariant) ? SELF_REVIEW_FORBIDDEN_GATE : CORE_REVIEW_GATE}`)
  return lines.join('\n')
}

export function enforcePromptSafetyGates({
  rendered,
  kind,
  statusTransitionRule,
  prActionMode = '',
  expException = false,
  variant = '',
}) {
  const strictReview = strictReviewForVariantGate(variant)
  const body = String(rendered || '').trim()
  const parts = [body]
  const isPr = kind === 'pr-handle'
  if (!isPr && statusTransitionRule && !body.includes(statusTransitionRule)) {
    parts.push(statusTransitionRule)
  }
  if (isPr && !body.includes('严禁自行 merge、push、发布或关闭 PR')) {
    parts.push(PR_SAFETY_GATE)
  }
  if (strictReview && !body.includes('实现与验证已完成，待质量评审') && prActionMode !== 'review') {
    parts.push(SELF_REVIEW_FORBIDDEN_GATE)
  }
  if (expException && !body.includes('HdbsSteveRogers')) {
    parts.push(EXP_DOC_POLICY_GATE)
  }
  return parts.filter(Boolean).join('\n\n')
}
