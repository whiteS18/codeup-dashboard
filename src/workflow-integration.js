import { normalizeBaseBranch } from './clone.js'

export const FORBIDDEN_SLICE_BRANCHES = new Set([
  'master',
  'main',
  'test',
  'origin/master',
  'origin/main',
  'origin/test',
])

const CIRCUIT_BREAKER_FAILURE_THRESHOLD = 2

function integrationError(code, message, details = {}) {
  const error = new Error(message)
  error.code = code
  error.details = details
  return error
}

function normalizeBranchKey(branch) {
  return normalizeBaseBranch(String(branch || '').trim()).toLowerCase()
}

function normalizeSliceGraph(rawSlices) {
  if (!Array.isArray(rawSlices)) throw integrationError('invalid-integration-graph', 'integration slices 必须是数组。')
  const byId = new Map()
  for (const raw of rawSlices) {
    const sliceId = String(raw?.sliceId || '').trim()
    if (!sliceId) throw integrationError('invalid-integration-graph', '存在缺少 sliceId 的切片定义。')
    if (byId.has(sliceId)) throw integrationError('invalid-integration-graph', `重复的 sliceId：${sliceId}。`)
    if (raw.blockedBy !== undefined && !Array.isArray(raw.blockedBy)) {
      throw integrationError('invalid-integration-graph', `Slice ${sliceId} 的 blockedBy 必须是数组。`)
    }
    const blockedBy = Array.isArray(raw.blockedBy)
      ? [...new Set(raw.blockedBy.map(v => String(v || '').trim()).filter(Boolean))]
      : []
    byId.set(sliceId, { ...raw, sliceId, blockedBy })
  }
  return byId
}

function assertValidDependencies(byId) {
  for (const slice of byId.values()) {
    for (const dep of slice.blockedBy) {
      if (dep === slice.sliceId) {
        throw integrationError('invalid-integration-graph', `Slice ${slice.sliceId} 存在自依赖。`)
      }
      if (!byId.has(dep)) {
        throw integrationError('invalid-integration-graph', `Slice ${slice.sliceId} 依赖了未知前置切片：${dep}。`)
      }
    }
  }
}

function assertNoDependencyCycles(byId) {
  const visiting = new Set()
  const visited = new Set()
  function visit(id) {
    if (visited.has(id)) return
    if (visiting.has(id)) {
      throw integrationError('invalid-integration-graph', `Blocked by 任务图存在循环依赖（涉及 ${id}）。`)
    }
    visiting.add(id)
    for (const dep of byId.get(id).blockedBy) visit(dep)
    visiting.delete(id)
    visited.add(id)
  }
  for (const id of byId.keys()) visit(id)
}

export function computeFrontier(rawSlices = []) {
  const byId = normalizeSliceGraph(rawSlices)
  assertValidDependencies(byId)
  assertNoDependencyCycles(byId)
  const frontier = []
  const blocked = []
  const merged = []
  for (const slice of byId.values()) {
    if (slice.mergedToIntegration) {
      merged.push(slice.sliceId)
      continue
    }
    if (slice.status === '已取消' || slice.status === '已完成') continue
    const waitingOn = slice.blockedBy.filter(dep => !byId.get(dep).mergedToIntegration)
    if (waitingOn.length === 0) frontier.push(slice.sliceId)
    else blocked.push({ sliceId: slice.sliceId, waitingOn })
  }
  return { frontier, blocked, merged }
}

function assertCoordinationReady(coordination) {
  if (!coordination || typeof coordination !== 'object') {
    throw integrationError('integration-gate-blocked', 'integration 模式缺少协调记录，无法开工。')
  }
  const integrationBranch = String(coordination.integrationBranch || '').trim()
  if (!integrationBranch || FORBIDDEN_SLICE_BRANCHES.has(integrationBranch.toLowerCase())) {
    throw integrationError('integration-gate-blocked', `integration 分支名称无效：${integrationBranch || '空'}。`)
  }
  const breaker = coordination.circuitBreaker
  const failures = Number(breaker?.consecutiveFailures || 0)
  if (breaker?.tripped || failures >= CIRCUIT_BREAKER_FAILURE_THRESHOLD) {
    const reason = breaker?.reason || '连续两轮合入/验证未转绿或触发硬熔断'
    throw integrationError(
      'integration-circuit-breaker',
      `已触发 integration 硬熔断，禁止开启新 frontier slice：${reason}。请先报人工裁决。`,
      { featureSlug: coordination.featureSlug, reason },
    )
  }
  return integrationBranch
}

function assertSliceDispatchable({ coordination, frontier, blocked, sliceId, triageRole, integrationBranch }) {
  const cleanSliceId = String(sliceId || '').trim()
  const slice = (coordination.slices || []).find(item => item.sliceId === cleanSliceId)
  if (!slice) throw integrationError('integration-gate-blocked', `协调记录中找不到目标切片：${cleanSliceId || '未指定'}。`)
  if (slice.mergedToIntegration) {
    throw integrationError('integration-gate-blocked', `切片 ${cleanSliceId} 已合入 ${integrationBranch}，无需重复开工。`)
  }
  const effectiveRole = String(triageRole || slice.triageRole || '').trim()
  if (effectiveRole !== 'ready-for-agent') {
    throw integrationError(
      'integration-gate-blocked',
      `切片 ${cleanSliceId} 的 triage 状态为「${effectiveRole || '未标记'}」，仅 ready-for-agent 切片允许开工。`,
      { sliceId: cleanSliceId, triageRole: effectiveRole },
    )
  }
  if (!frontier.includes(cleanSliceId)) {
    const entry = blocked.find(item => item.sliceId === cleanSliceId)
    const waiting = entry?.waitingOn?.join(', ') || '前置依赖未合入'
    throw integrationError(
      'integration-gate-blocked',
      `切片 ${cleanSliceId} 不在当前 frontier，仍有未合入的前置阻塞切片：${waiting}。当前 frontier：${frontier.join(', ') || '无'}。`,
      { sliceId: cleanSliceId, waitingOn: entry?.waitingOn || [], frontier },
    )
  }
  return slice
}

function assertSliceBranches({ integrationBranch, sliceBranch, baseBranch }) {
  if (!sliceBranch || FORBIDDEN_SLICE_BRANCHES.has(sliceBranch.toLowerCase())) {
    throw integrationError('integration-gate-blocked', `slice 分支无效或禁止使用发布分支：${sliceBranch || '空'}。`)
  }
  if (normalizeBranchKey(sliceBranch) === normalizeBranchKey(integrationBranch)) {
    throw integrationError('integration-gate-blocked', `slice 分支（${sliceBranch}）不得与 integration 分支同名。`)
  }
  if (baseBranch && normalizeBranchKey(baseBranch) !== normalizeBranchKey(integrationBranch)) {
    throw integrationError(
      'integration-gate-blocked',
      `integration 模式下 slice 基线分支必须为 integration 分支 ${integrationBranch}，当前传入 ${baseBranch}。`,
      { expectedBaseBranch: integrationBranch, actualBaseBranch: baseBranch },
    )
  }
}

export function validateIntegrationDispatch({
  coordination,
  role = 'slice',
  sliceId,
  sliceBranch = '',
  triageRole = '',
  baseBranch = '',
} = {}) {
  const integrationBranch = assertCoordinationReady(coordination)
  const { frontier, blocked } = computeFrontier(coordination.slices || [])
  if (String(role || '').trim().toLowerCase() === 'parent') {
    return {
      ok: true,
      role: 'parent',
      frontier,
      slice: null,
      integrationBranch,
      sliceBranch: '',
      baseBranch: coordination.integrationBaseBranch || 'origin/master',
    }
  }
  const slice = assertSliceDispatchable({
    coordination, frontier, blocked, sliceId, triageRole, integrationBranch,
  })
  const effectiveSliceBranch = String(sliceBranch || slice.branch || '').trim()
  assertSliceBranches({ integrationBranch, sliceBranch: effectiveSliceBranch, baseBranch })
  return {
    ok: true,
    role: 'slice',
    frontier,
    slice,
    integrationBranch,
    sliceBranch: effectiveSliceBranch,
    baseBranch: integrationBranch,
  }
}
