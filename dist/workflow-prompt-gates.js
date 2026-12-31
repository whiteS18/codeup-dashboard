import { normalizeSpecVariant } from './spec-variants.js'

export const PR_SAFETY_GATE = '安全门禁：严禁自行 merge、push、发布或关闭 PR——每次 merge、push、删分支、清理 worktree 或关闭 PR 均须取得人工当次确认。'
export const SELF_REVIEW_FORBIDDEN_GATE = '隔离铁律：施工上下文严禁自审自签；编码会话内自查不等于质量放行，收尾仅可汇报「实现与验证已完成，待质量评审」。'
export const CORE_REVIEW_GATE = '质量放行口径（core 变体）：/code-review 即最终质量门——会话内 /code-review 通过即可收尾，无独立评审、四级报告与 HEAD 校验要求。'
export const EXP_DOC_POLICY_GATE = 'exp 例外：本项目/分支属于 exp 实验范围，不纳入 worktree 管理，在原仓库安全路径施工；文档与 Handoff 仅留自身仓库（handoff/），严禁同步到 HdbsSteveRogers。'
export const DB_MCP_ENV_BOUNDARY_GATE = '环境红线：数据库 MCP（genai_toolbox_mysql / genai_toolbox_oracle 等）仅连测试环境，本机无生产库/生产服务器访问权；生产/线上问题严禁用数据库 MCP 查业务数据或探 Nacos/直连生产（仅可声明「测试库结构参考」后查结构，查生产数据须给只读 SELECT SQL 交人工执行）。'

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
  const isParent = String(integration.role || '').trim().toLowerCase() === 'parent' && !String(integration.sliceId || '').trim()
  const blockedText = Array.isArray(integration.blockedBy) && integration.blockedBy.length > 0
    ? integration.blockedBy.join(', ')
    : '无'
  const frontierText = Array.isArray(integration.frontier) && integration.frontier.length > 0
    ? integration.frontier.join(', ')
    : '待计算'
  const authText = integration.internalMergeAuthorized
    ? `已授权（${integration.internalMergeScope || '内部 integration merge'}；dashboard 不执行 merge，仅记录授权）`
    : '未授权（未获人工明确授权并写入派工单前，严禁执行任何 slice ↔ integration merge）'
  if (isParent) {
    const childSlices = Array.isArray(integration.childSlices) ? integration.childSlices : []
    const childrenSummary = childSlices.length > 0
      ? childSlices.map(s => `${s.sliceId}(${s.businessCode || s.serialNumber || s.title || '未命名'}${s.serialNumber ? `/${s.serialNumber}` : ''}${s.statusName ? `:${s.statusName}` : ''})`).join('、')
      : '暂未检出云效平级 Slice 子任务'
    return [
      '- 角色形态：主任务（Spec 总控编排）——严禁绑定 sliceId 或直接在 integration worktree 编写各切片业务代码；具体切片必须派发子代理在独立 slice worktree 完成。',
      `- integration 分支：${integration.integrationBranch || '未指定'}    协调记录：${integration.coordinationFile || '待写入'}`,
      `- 关联切片：${childrenSummary}    frontier：${frontierText}`,
      `- 内部 merge 授权：${authText}`,
      '- 本地切片核查与补单：进场后同步核查云效平级 Slice 子任务与仓库 Spec / .scratch/ 本地切片文档；若云效尚无子单但 .scratch/ 已有本地切片文档，直接基于本地切片文档生成建单方案经人工确认后平级创建云效 Slice 任务（无本地文档时走 /to-tickets 拆单并经人工确认建单），再开启子代理执行。',
      '- 子代理同源调度与状态流转：按 frontier 为每个就绪切片调用 git-workflow-mcp 的 workspace_prepare 与 prompt_render(mode="integration")（按该切片云效实时阶段区分：待处理 statusStageId=1 用 task-start，处理中 statusStageId=2 用 task-continue；自动反查主任务填充 Feature Slug 与 integration 分支），子代理开工时将该切片云效状态流转为「处理中/开发中」；各切片只完成编码实现与本地 commit 后直接交还主 Agent，不做单切片测试与单切片独立评审；已获内部 merge 授权时，主 Agent 直接在 integration worktree 串行合入并继续推进下一批 frontier 切片（中途不逐片跑测试、不逐片派评审、不打断人工）；全部切片合入 integration 分支后，统一在 integration worktree 执行完整测试/构建验证、Spec 追溯核查与唯一一次整条 integration 分支独立只读质量评审（并在主任务派工单提交 review_submit）；全部通过后统一停下，待人工确认后执行外部合并推送并将主任务与各切片流转为「已自测」。',
    ]
  }
  const parentLabel = [integration.parentBusinessCode, integration.parentSerial].filter(Boolean).join(' / ')
  return [
    `- integration 分支：${integration.integrationBranch || '未指定'}    协调记录：${integration.coordinationFile || '待写入'}`,
    ...(parentLabel ? [`- 归属主任务：${parentLabel}${integration.parentTitle ? `（${integration.parentTitle}）` : ''}`] : []),
    `- 当前 slice：${integration.sliceId || '未指定'}（triage：${integration.triageRole || 'ready-for-agent'}）    Blocked by：${blockedText}    frontier：${frontierText}`,
    `- 内部 merge 授权：${authText}`,
    '- 越级禁令：仅允许处理当前 frontier 内 ready-for-agent 的 slice；slice branch 严禁直接合入 test / master。',
    '- 精简验证与评审边界（外层强制，覆盖下文单票测试与派评要求）：本切片只负责在 slice worktree 完成编码实现（可按需编写单测代码）与本地 commit，不在 slice 阶段运行测试/构建验证，也不执行单切片评审或 review_submit；全部测试、构建、Spec 追溯核查与独立只读质量评审统一延后至全部切片合入 integration 分支后执行。完工后仅汇报「切片实现已完成，待合入 integration 统一测试与评审」、改动摘要、修改文件、分支名与当前 HEAD 交还主 Agent 即可结束。',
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
  lines.push(`- ${DB_MCP_ENV_BOUNDARY_GATE}`)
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
