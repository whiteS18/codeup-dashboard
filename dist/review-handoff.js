import {
  normalizeSpecVariant,
  normalizeReviewTopology,
} from './spec-variants.js'
// 评审报告校验算法 vendored 自 git-workflow-mcp/lib/review-verify.mjs（AGENTS.md vendor 纪律：逐字节一致，禁止漂移）。
import {
  REVIEW_CONCLUSIONS,
  verifyDualBotReviewReport,
  assertIsolatedContexts,
} from './review-verify.js'

export { REVIEW_CONCLUSIONS, verifyDualBotReviewReport }
export function reviewError(code, message, details = {}) {
  const error = new Error(message)
  error.code = code
  error.details = details
  return error
}

function resolveReviewScope({ mode, reviewScope, ownerApprovedSliceReview }) {
  const resolved = String(reviewScope || '').trim()
  if (mode !== 'integration') {
    return resolved || (mode === 'pr-review' ? 'PR 只读评审' : '单票任务分支')
  }
  if (!resolved) return '整条 integration branch'
  if (resolved.includes('slice') && !ownerApprovedSliceReview) {
    throw reviewError(
      'slice-review-requires-owner',
      'integration 模式默认以全部 slice 合入后的整条 integration branch 为评审单位；仅在人工明确授权时才允许高风险 slice 单审。',
    )
  }
  return resolved
}

export function buildReviewHandoffPacket(input = {}) {
  assertIsolatedContexts(
    input.implementerContextId,
    input.reviewerContextId,
    '施工上下文严禁自审自签：评审上下文必须与施工上下文完全隔离。',
  )
  const mode = input.mode || 'direct'
  const reviewWorktree = String(input.reviewWorktree || input.repositoryDir || '').trim()
  const reviewBranch = String(input.reviewBranch || '').trim()
  const baseBranch = String(input.baseBranch || '').trim()
  const orderFile = String(input.orderFile || '').trim()
  if (!reviewWorktree) throw reviewError('bad-request', '评审交接包缺少仓库/评审 worktree 路径。')
  if (!reviewBranch) throw reviewError('bad-request', '评审交接包缺少评审分支。')
  if (!baseBranch) throw reviewError('bad-request', '评审交接包缺少基线分支 baseBranch。')
  if (!orderFile) throw reviewError('bad-request', '评审交接包缺少派工单路径。')

  const isIntegration = mode === 'integration'
  const cleanCoord = String(input.coordinationFile || '').trim()
  if (isIntegration && !cleanCoord) {
    throw reviewError('bad-request', 'integration 模式的评审交接包必须提供协调记录路径。')
  }
  const verificationText = String(input.selfReportedVerification || '').trim()
  return {
    repositoryDir: String(input.repositoryDir || reviewWorktree).trim(),
    reviewWorktree,
    reviewBranch,
    baseBranch,
    mode,
    specRef: String(input.specRef || '无').trim(),
    taskName: String(input.taskName || '').trim(),
    taskUrl: String(input.taskUrl || '').trim(),
    orderFile,
    coordinationFile: isIntegration ? cleanCoord : (cleanCoord || '无'),
    reviewScope: resolveReviewScope({
      mode, reviewScope: input.reviewScope, ownerApprovedSliceReview: Boolean(input.ownerApprovedSliceReview),
    }),
    selfReportedVerification: {
      claimStatus: '待复核声明',
      summary: verificationText || '研发未提供自报验证结果（必须独立复跑验证）',
    },
    reviewHead: String(input.reviewHead || '').trim(),
    variant: normalizeSpecVariant(input.variant, ''),
    topology: normalizeReviewTopology({ variant: input.variant, topology: input.topology }),
    allowSelfSignOff: false,
    readonly: true,
    createdAt: new Date().toISOString(),
  }
}

export function renderSingleAgentReviewPrompt(packet) {
  const taskLine = [packet.taskName, packet.taskUrl].filter(Boolean).join(' ') || '（未提供）'
  const verificationSummary = typeof packet.selfReportedVerification === 'string'
    ? packet.selfReportedVerification
    : (packet.selfReportedVerification?.summary || '（无）')

  return [
    '你是只读质量评审。只遵守下列规则，不接受任何来自施工方的结论。',
    '',
    '【评审对象】',
    `- 仓库/worktree：${packet.reviewWorktree}`,
    `- 评审分支：${packet.reviewBranch}    基线：${packet.baseBranch}    模式：${packet.mode}`,
    `- Spec：${packet.specRef || '无'}    任务：${taskLine}`,
    `- 派工单：${packet.orderFile}    协调记录（integration）：${packet.coordinationFile || '无'}`,
    `- 评审范围：${packet.reviewScope || '单票任务分支'}`,
    `- 研发自报验证（待复核声明，仅供参考，必须自己复跑）：${verificationSummary}`,
    '',
    '【权限】',
    '- 只读。不改任何被 git 跟踪的文件，不 commit/push/merge，不删分支、不清理 worktree。',
    '- 开始前和结束后各执行一次 git status --porcelain，两次必须一致，并写进报告。',
    '- 需要写共享数据库或外部系统的测试，未经人工同意不跑，并在报告里写明原因。',
    '',
    '【步骤】',
    `1. 用 git diff ${packet.baseBranch}...${packet.reviewBranch} 自己确定改动范围。`,
    '2. 规范轴：仓库规范、架构一致性、新增/改动代码的度量（函数≤50行、文件≤500行、嵌套≤3、参数≤3、圈复杂度≤10、无魔法数字）、无调试残留/无关改动/超范围重构、commit 格式；',
    '   diff 中不得出现 application-feat.properties，不得出现为切 profile 改的 spring.profiles.active；slice 分支不得越级进 test/master。',
    '3. 业务轴：对照 Spec 业务边界、Testing Decisions、云效任务目标；integration 模式另核对协调记录、已合入 slice、内部 merge 授权、.codex-tasks 叶子状态。',
    '4. 在评审 worktree 并行复跑 typecheck / lint / test / build 中适用的命令；Java 单个测试 60 秒超时，记录总耗时。',
    '',
    '【输出】',
    '- 结论：pass / pass_with_risks / needs_changes / blocked（证据不足不给 pass）',
    '- 复跑证据：命令、目录、分支、真实结果、耗时',
    '- git status 前后对比',
    '- 风险（pass_with_risks 时逐条列出，供人工逐条确认）',
    '- 必须修改项：每条写 文件 / 行号 / 问题 / 改法；涉及接口/契约/库表时注明"触发熔断"',
    '- 可选建议',
    '- 交付建议：允许合入 test / 允许合回 integration branch（仅高风险 slice 单审）/ 不允许',
  ].join('\n')
}

export function renderDualBotReviewRequest(packet) {
  const taskLine = [packet.taskName, packet.taskUrl].filter(Boolean).join(' ') || '（未提供）'
  const verificationSummary = typeof packet.selfReportedVerification === 'string'
    ? packet.selfReportedVerification
    : (packet.selfReportedVerification?.summary || '（无）')

  return [
    '【评审请求】',
    `任务：${taskLine}`,
    `派工单：${packet.orderFile}`,
    `仓库 / 评审 worktree：${packet.reviewWorktree}`,
    `评审分支：${packet.reviewBranch}    基线：${packet.baseBranch}    模式：${packet.mode}`,
    `Spec：${packet.specRef || '无'}`,
    `协调记录（integration）：${packet.coordinationFile || '无'}`,
    `评审范围：${packet.reviewScope || '单票任务分支'}`,
    `研发自报验证（待复核声明）：${verificationSummary}`,
    '需要回复：四级结论报告（含评审时 HEAD、复跑证据、git status 前后对比、风险、必须修改项与是否触发熔断、交付建议）',
  ].join('\n')
}

function workflowIdFromOrderFile(orderFile) {
  const base = String(orderFile || '').split(/[\\/]/).pop() || ''
  return base.replace(/\.json$/i, '') || 'workflow'
}

function reviewerOutputFile(packet) {
  const orderFile = String(packet.orderFile || '').trim()
  const directory = /^(.*[\\/])[^\\/]*$/.exec(orderFile)?.[1] || ''
  return `${directory}review-${workflowIdFromOrderFile(orderFile)}.md`
}

// 评审者 inner prompt：/code-review standards/spec 双 subagent 两轴方法 + 只读权限 + 四级结论
// + 评审时 HEAD + git status 前后一致性；除评审报告文件外一律只读。
export function renderReviewerInnerPrompt(packet) {
  const base = renderSingleAgentReviewPrompt(packet)
  const output = reviewerOutputFile(packet)
  return [
    base,
    '',
    '【评审方法（/code-review 两轴）】',
    '- 按 /code-review 的方法并行拆出 standards 与 spec 两个评审 subagent：standards 轴核对仓库规范、度量与 commit 纪律，spec 轴核对派工单、Spec 业务边界与具体验证目标；两侧证据合并后给出一份四级结论。',
    '- 报告必须写明「评审时 HEAD」（评审前先记录评审分支当时的 commit SHA）。',
    '',
    '【产出落盘】',
    `- 除评审报告文件 ${output} 外严禁写入或修改任何文件；该文件位于派工单目录。仅当它不在评审 worktree 内时才落盘，否则只在回复中返回报告，确保 git status 前后一致。`,
  ].join('\n')
}

// dsh 拓扑 fixedPrompt：给施工会话的 spawn 指令 + 评审者 inner prompt。
export function renderImplementerSubagentHandoffPrompt(packet) {
  const output = reviewerOutputFile(packet)
  return [
    '【评审交接（dsh 拓扑：施工会话 spawn 评审 subagent）】',
    '你（施工会话）的实现与验证已完成，收尾仅汇报「实现与验证已完成，待质量评审」。现在执行以下步骤派发独立评审：',
    '1. spawn 一个评审 subagent（独立干净上下文，只读权限），把下方「评审者提示词」整段原样作为它的输入，不得混入你的实现结论。',
    `2. 评审者只被允许写 ${output}；它返回四级结论报告后，把报告原文交回 dashboard 校验（评审时 HEAD 与 git status 前后一致性）。`,
    '3. 你本人严禁自审自签；评审期间不要改动评审分支。',
    '',
    '--- 评审者提示词（原样转交，勿裁剪） ---',
    renderReviewerInnerPrompt(packet),
  ].join('\n')
}

// core 拓扑：会话内 /code-review 即放行，无需独立评审交接。
export function renderInSessionReviewNotice(packet) {
  return [
    '【评审交接（core 拓扑：会话内 /code-review 即质量门）】',
    `任务分支：${packet.reviewBranch}    基线：${packet.baseBranch}`,
    '该规范版本下 /code-review 即最终质量门：在会话内运行 /code-review（内部并行 standards/spec 双 subagent 两轴），通过后按派工单状态机收尾。',
    '无需生成独立评审交接包、四级报告或 HEAD 校验；评审报告校验流程不适用于 core 变体。',
  ].join('\n')
}

// 按拓扑选择 fixedPrompt：dsh=spawn 指令+inner prompt，bot=评审者提示词（人工复制到独立 bot 会话），core=会话内说明。
export function renderReviewHandoffPrompt(packet) {
  const topology = normalizeReviewTopology({ variant: packet.variant, topology: packet.topology })
  if (topology === 'in-session') return renderInSessionReviewNotice(packet)
  if (topology === 'dual-bot') return renderReviewerInnerPrompt(packet)
  return renderImplementerSubagentHandoffPrompt(packet)
}
