export const WORKFLOW_STATUSES = [
  '待派发', '研发中', '待质量评审', '整改中', '待确认', '已阻塞', '已完成', '已取消',
]

const ALLOWED_INITIAL_STATUSES = new Set(['待派发', '研发中', '待质量评审', '已阻塞'])
const VALID_PASS_CONCLUSIONS = new Set(['pass', 'pass_with_risks'])

const LEGACY_STATUS_MAP = {
  ready_to_dispatch: '待派发', pending: '待派发', queued: '待派发',
  in_progress: '研发中', developing: '研发中', running: '研发中', 开发中: '研发中',
  pending_review: '待质量评审', ready_for_review: '待质量评审', in_review: '待质量评审',
  needs_changes: '整改中', fixing: '整改中',
  pending_confirm: '待确认', waiting_owner: '待确认', 待主人确认: '待确认', 待人工确认: '待确认',
  blocked: '已阻塞', done: '已完成', completed: '已完成',
  cancelled: '已取消', canceled: '已取消',
}

const ALLOWED_TRANSITIONS = {
  待派发: new Set(['待派发', '研发中', '待质量评审', '已阻塞', '已取消']),
  研发中: new Set(['研发中', '待质量评审', '已阻塞', '已取消']),
  待质量评审: new Set(['待质量评审', '待确认', '整改中', '已阻塞', '已取消']),
  整改中: new Set(['整改中', '待质量评审', '已阻塞', '已取消']),
  待确认: new Set(['待确认', '已完成', '整改中', '已阻塞', '已取消']),
  已阻塞: new Set(['已阻塞', '待派发', '研发中', '待质量评审', '整改中', '已取消']),
  已完成: new Set(['已完成']),
  已取消: new Set(['已取消']),
}

function statusError(code, message, details = {}) {
  const error = new Error(message)
  error.code = code
  error.details = details
  return error
}

export function normalizeWorkflowStatus(rawStatus) {
  const text = String(rawStatus || '').trim()
  if (!text) return '待派发'
  if (WORKFLOW_STATUSES.includes(text)) return text
  const mapped = LEGACY_STATUS_MAP[text.toLowerCase()]
  if (mapped) return mapped
  throw statusError('invalid-workflow-status', `非法派工单状态：${text}。必须使用 v3 中文状态机。`, { rawStatus })
}

// 读路径宽容归一：带外写入的脏单（手工编辑、旧流程直改 JSON）不得让仪表盘
// 整个崩溃，必须保留原文并附标记，把修复决定权交给人工；写入路径仍走严格版。
export function normalizeWorkflowStatusLenient(rawStatus) {
  const raw = String(rawStatus ?? '')
  try {
    return { status: normalizeWorkflowStatus(raw), invalid: null }
  } catch (error) {
    if (error?.code !== 'invalid-workflow-status') throw error
    return { status: raw.trim(), invalid: { raw: raw.trim(), code: error.code } }
  }
}

function resolveBlockedFromStatus(existing) {
  if (existing?.blockedFromStatus) return normalizeWorkflowStatusLenient(existing.blockedFromStatus).status
  const history = Array.isArray(existing?.statusHistory) ? existing.statusHistory : []
  for (let idx = history.length - 1; idx >= 0; idx -= 1) {
    const from = String(history[idx]?.from || '').trim()
    if (!from || from === '已阻塞') continue
    const lenient = normalizeWorkflowStatusLenient(from)
    // 非法历史值（带外写入）跳过而不是炸掉恢复判定
    if (lenient.invalid) continue
    return lenient.status
  }
  return ''
}

function hasStatusEvidence(existing, status) {
  const history = Array.isArray(existing?.statusHistory) ? existing.statusHistory : []
  return history.some(entry => entry?.from === status || entry?.to === status)
}

function hasValidPassReport(order) {
  const report = order?.review?.lastReport
  return Boolean(report?.valid && VALID_PASS_CONCLUSIONS.has(report.conclusion))
}

function canRecoverBlockedToOwnerConfirm(existing) {
  const hasPassReport = hasValidPassReport(existing)
  const blockedFrom = resolveBlockedFromStatus(existing)
  return hasPassReport && hasStatusEvidence(existing, '待质量评审')
    && (blockedFrom === '待质量评审' || blockedFrom === '待确认')
}

function canRecoverBlockedStatus(existing, to) {
  if (to === '待派发') return true
  if (to === '待确认') return canRecoverBlockedToOwnerConfirm(existing)
  if (to === '整改中' && existing?.review?.lastReport?.valid
    && existing.review.lastReport.conclusion === 'needs_changes') return true
  return to === resolveBlockedFromStatus(existing) || hasStatusEvidence(existing, to)
}

function assertInitialStatus(to) {
  if (ALLOWED_INITIAL_STATUSES.has(to)) return to
  throw statusError(
    'invalid-status-transition',
    `新建派工单不允许直接进入状态「${to}」，禁止跳过质量评审。`,
    { from: '', to },
  )
}

export function assertValidStatusTransition(fromStatus, toStatus, context = {}) {
  const to = normalizeWorkflowStatus(toStatus)
  if (!String(fromStatus || '').trim()) return assertInitialStatus(to)
  const fromLenient = normalizeWorkflowStatusLenient(fromStatus)
  if (fromLenient.invalid) {
    // 修复通道：来源状态本身非法（带外写入的脏数据）时，状态机已经没有可守护的
    // 合法轨迹，允许显式合法目标把单子迁回 v3——目标仍走上面的严格归一，
    // 来源原文由 statusHistory 原样留证。合法来源的严格流转不受此影响。
    return to
  }
  const from = fromLenient.status
  if (from === '待质量评审' && to === '待确认'
    && !hasValidPassReport(context?.nextOrder) && !hasValidPassReport(context?.existing)) {
    throw statusError(
      'invalid-status-transition',
      '待质量评审进入待确认必须有有效的 pass / pass_with_risks 过审记录。',
      { from, to },
    )
  }
  if (from === '已阻塞' && to !== '已阻塞' && to !== '已取消') {
    if (canRecoverBlockedStatus(context?.existing, to)) return to
    throw statusError(
      'invalid-status-transition',
      `已阻塞派工单缺少恢复到「${to}」的历史证据；进入待确认还必须有有效过审记录。`,
      { from, to },
    )
  }
  const allowed = ALLOWED_TRANSITIONS[from]
  if (!allowed || !allowed.has(to)) {
    throw statusError('invalid-status-transition', `不允许的派工单状态流转：${from} → ${to}。`, { from, to })
  }
  return to
}
