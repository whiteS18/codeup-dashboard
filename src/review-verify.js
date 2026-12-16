// review-verify.mjs —— 独立只读质量评审报告校验算法（双 Bot / subagent 共用）。
// 本文件是 git-workflow-mcp 与 dev-dashboard 的共享 vendor 真源：
// 真源在 git-workflow-mcp/lib/review-verify.mjs，dashboard 侧按字节 vendored。
// 修改必须双边同步，禁止任一侧单独漂移（AGENTS.md vendor 纪律）。

const REVIEW_CONCLUSIONS = ['pass', 'pass_with_risks', 'needs_changes', 'blocked']

const SHA_HEX_PATTERN = /^[0-9a-fA-F]{7,40}$/
const CONSISTENT_STATUS_PREFIX = /^一致(?:\s|$|[（(：:，,。.;；\-—])/
const DIRTY_STATUS_PATTERN = /不一致|(?:^|[^无没未])(?:新增)?脏|存在未提交|有新增未提交|有新增改动|dirty/i

function reviewError(code, message, details = {}) {
  const error = new Error(message)
  error.code = code
  error.details = details
  return error
}

function assertIsolatedContexts(implementerContextId, reviewerContextId, message) {
  if (implementerContextId && reviewerContextId && implementerContextId === reviewerContextId) {
    throw reviewError('self-review-forbidden', message, { implementerContextId, reviewerContextId })
  }
}

function extractField(text, pattern) {
  const match = pattern.exec(String(text || ''))
  return match ? String(match[1] || '').trim() : ''
}

function parseReviewReportFields(text) {
  return {
    reviewedBranch: extractField(text, /评审分支[：:]\s*([^\s\r\n]+)/),
    reviewedHead: extractField(text, /评审时\s*HEAD[：:]\s*([0-9a-fA-F]{7,40})\b/),
    conclusionRaw: extractField(text, /结论[：:]\s*(pass_with_risks|needs_changes|pass|blocked)\b/i).toLowerCase(),
    gitStatusMatch: extractField(text, /git\s*status\s*前后[：:]\s*([^\r\n]+)/i),
    circuitBreakerRaw: extractField(text, /是否触发熔断[：:]\s*(是|否)/),
    deliveryAdvice: extractField(text, /交付建议[：:]\s*([^\r\n]+)/),
  }
}

function headsMatch(reviewedHead, currentHead) {
  if (!SHA_HEX_PATTERN.test(reviewedHead) || !SHA_HEX_PATTERN.test(currentHead)) return false
  const rev = reviewedHead.toLowerCase()
  const cur = currentHead.toLowerCase()
  return rev.length === cur.length ? rev === cur : (rev.length < cur.length && cur.startsWith(rev))
}

function validateGitStatusField(gitStatusMatch) {
  if (!gitStatusMatch) {
    return {
      valid: false, invalidated: true, code: 'review-status-missing',
      reason: '评审报告缺少「git status 前后」只读一致性核对结果，无法确认只读评审无副作用，本报告作废。',
    }
  }
  if (!CONSISTENT_STATUS_PREFIX.test(gitStatusMatch) || DIRTY_STATUS_PATTERN.test(gitStatusMatch)) {
    return {
      valid: false, invalidated: true, code: 'review-dirty-status',
      reason: `评审前后 git status --porcelain 异常（${gitStatusMatch}），不符合只读评审要求，本报告作废。`,
    }
  }
  return null
}

function validateReportConsistency(fields, { currentHead, expectedBranch }) {
  if (!fields.conclusionRaw || !REVIEW_CONCLUSIONS.includes(fields.conclusionRaw)) {
    return {
      valid: false, invalidated: false, code: 'review-report-invalid',
      reason: '评审报告缺少合法的四级结论（pass / pass_with_risks / needs_changes / blocked）。',
    }
  }
  if (!fields.reviewedBranch) {
    return {
      valid: false, invalidated: true, code: 'review-branch-missing',
      reason: '评审报告缺少「评审分支」，无法核对评审对象，本报告作废。',
      expectedBranch,
    }
  }
  if (expectedBranch && fields.reviewedBranch !== expectedBranch) {
    return {
      valid: false, invalidated: true, code: 'review-branch-mismatch',
      reason: `评审分支不一致（报告：${fields.reviewedBranch}，期望：${expectedBranch}），本报告作废。`,
      reviewedBranch: fields.reviewedBranch, expectedBranch,
    }
  }
  if (!fields.reviewedHead) {
    return {
      valid: false, invalidated: true, code: 'review-head-missing',
      reason: '评审报告缺少「评审时 HEAD」（需 7–40 位十六进制 SHA），无法校验评审期间分支是否被改动，本报告作废。',
    }
  }
  const cleanCurrentHead = String(currentHead || '').trim()
  if (!cleanCurrentHead || !SHA_HEX_PATTERN.test(cleanCurrentHead)) {
    return {
      valid: false, invalidated: true, code: 'current-head-missing',
      reason: '缺少当前评审分支真实 HEAD，无法执行双 Bot HEAD 校验，本报告作废。',
    }
  }
  if (!headsMatch(fields.reviewedHead, cleanCurrentHead)) {
    return {
      valid: false, invalidated: true, code: 'review-head-mismatch',
      reason: `评审时 HEAD（${fields.reviewedHead}）与当前分支 HEAD（${cleanCurrentHead}）不一致，说明评审期间分支被改过，本报告作废，必须重审。`,
      reviewedHead: fields.reviewedHead, currentHead: cleanCurrentHead,
    }
  }
  return validateGitStatusField(fields.gitStatusMatch)
}

export function verifyDualBotReviewReport({
  reportText = '',
  currentHead = '',
  expectedBranch = '',
  reviewerContextId = '',
  implementerContextId = '',
} = {}) {
  assertIsolatedContexts(
    implementerContextId,
    reviewerContextId,
    '施工上下文严禁自审自签，已拒绝该份评审报告。',
  )
  const text = String(reportText || '')
  const fields = parseReviewReportFields(text)
  const failure = validateReportConsistency(fields, { currentHead, expectedBranch })
  if (failure) return failure

  const nextStatus = fields.conclusionRaw === 'pass' || fields.conclusionRaw === 'pass_with_risks'
    ? '待确认'
    : fields.conclusionRaw === 'needs_changes'
      ? '整改中'
      : '已阻塞'
  const circuitBreakerTriggered = fields.circuitBreakerRaw === '是'
    || (fields.conclusionRaw === 'needs_changes' && /触发熔断/.test(text) && !/是否触发熔断[：:]\s*否/.test(text))

  return {
    valid: true,
    invalidated: false,
    conclusion: fields.conclusionRaw,
    nextStatus,
    reviewedHead: fields.reviewedHead,
    reviewedBranch: fields.reviewedBranch,
    gitStatusCheck: fields.gitStatusMatch,
    deliveryAdvice: fields.deliveryAdvice,
    circuitBreakerTriggered,
    requiresOwnerRiskAck: fields.conclusionRaw === 'pass_with_risks',
  }
}

export {
  REVIEW_CONCLUSIONS,
  parseReviewReportFields,
  validateReportConsistency,
  assertIsolatedContexts,
  headsMatch,
  validateGitStatusField,
}
