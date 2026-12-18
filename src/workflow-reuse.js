import path from 'node:path'
import { isCommitShaRef, normalizeBaseBranch } from './clone-utils.js'

function reuseError(code, message, details = {}) {
  const error = new Error(message)
  error.code = code
  error.details = details
  return error
}

function normalizeBranchKey(branch) {
  return normalizeBaseBranch(String(branch || '').trim()).toLowerCase()
}

export function isAllowedSharedIntegrationReuse(existingOrder, input = {}) {
  if (!existingOrder || typeof existingOrder !== 'object') return false
  if (input.workflowId && existingOrder.workflowId === input.workflowId) return false
  const existingMode = existingOrder.mode || ''
  const inputMode = input.mode || ''
  if (existingMode !== 'integration' || inputMode !== 'integration') return false
  const prevInt = existingOrder.integration || null
  const nextInt = input.integration || null
  if (!prevInt?.featureSlug || !nextInt?.featureSlug) return false
  if (String(prevInt.featureSlug).trim() !== String(nextInt.featureSlug).trim()) return false
  const prevBranch = normalizeBranchKey(prevInt.integrationBranch)
  const nextBranch = normalizeBranchKey(nextInt.integrationBranch)
  if (!prevBranch || !nextBranch || prevBranch !== nextBranch) return false
  const prevSliceId = String(prevInt.sliceId || '').trim()
  const nextSliceId = String(nextInt.sliceId || '').trim()
  const prevIsParent = prevInt.role === 'parent' || !prevSliceId
  const nextIsParent = nextInt.role === 'parent' || !nextSliceId
  if (prevIsParent && nextIsParent) return false
  if (prevIsParent !== nextIsParent) return true
  if (prevSliceId === nextSliceId) return false
  const prevSliceBranch = normalizeBranchKey(prevInt.sliceBranch || existingOrder.workspace?.branch)
  const nextSliceBranch = normalizeBranchKey(nextInt.sliceBranch || input.worktreeBranch)
  if (prevSliceBranch && nextSliceBranch && prevSliceBranch === nextSliceBranch) return false
  if (existingOrder.workspace?.path && input.workspacePath && sameLocalPath(existingOrder.workspace.path, input.workspacePath)) {
    return false
  }
  return true
}

function sameLocalPath(left, right) {
  if (!left || !right) return false
  const a = path.resolve(left)
  const b = path.resolve(right)
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

function collectIntegrationMismatches(existingOrder, mode, integration) {
  if (mode !== 'integration' || !existingOrder.integration || !integration) return []
  const previous = existingOrder.integration
  const mismatches = []
  for (const field of ['featureSlug', 'integrationBranch', 'integrationBaseBranch', 'sliceId', 'sliceBranch']) {
    const before = String(previous[field] || '').trim()
    const after = String(integration[field] || '').trim()
    if (!before || !after) continue
    const changed = field.toLowerCase().includes('branch')
      ? normalizeBranchKey(before) !== normalizeBranchKey(after)
      : before !== after
    if (changed) mismatches.push(`integration ${field} 不一致（派工单：${before}，当前：${after}）`)
  }
  return mismatches
}

function collectIdentityMismatches(existingOrder, input, mismatches) {
  const orderTaskId = String(existingOrder.target?.id || '').trim()
  const orderSerial = String(existingOrder.target?.serialNumber || '').trim()
  const targetId = String(input.targetId || '').trim()
  const serialNumber = String(input.serialNumber || '').trim()
  if (targetId && orderTaskId && orderTaskId !== targetId) {
    mismatches.push(`任务 ID 不一致（派工单：${orderTaskId}，当前：${targetId}）`)
  } else if (input.workflowId && existingOrder.workflowId !== input.workflowId && (!targetId || !orderTaskId)) {
    mismatches.push(`派工单归属不一致（派工单：${existingOrder.workflowId}，当前：${input.workflowId}）`)
  }
  if (serialNumber && orderSerial && orderSerial !== serialNumber) {
    mismatches.push(`任务编号不一致（派工单：${orderSerial}，当前：${serialNumber}）`)
  }
}

function collectEnvironmentMismatches(existingOrder, input, mismatches) {
  if (input.mode && existingOrder.mode && existingOrder.mode !== input.mode) {
    mismatches.push(`施工模式不一致（派工单：${existingOrder.mode}，当前：${input.mode}）`)
  }
  // 已阻塞派工单是失败后的重试入口，允许人工修正基线分支，不当作复用参数漂移；
  // 存量派工单误记的提交 SHA 也无法与分支名做一致性核对。
  if (input.baseBranch && existingOrder.baseBranch && existingOrder.status !== '已阻塞'
    && !isCommitShaRef(existingOrder.baseBranch) && !isCommitShaRef(input.baseBranch)
    && normalizeBranchKey(existingOrder.baseBranch) !== normalizeBranchKey(input.baseBranch)) {
    mismatches.push(`基线分支不一致（派工单：${existingOrder.baseBranch}，当前：${input.baseBranch}）`)
  }
  const previousBranch = existingOrder.workspace?.branch
  if (input.worktreeBranch && previousBranch
    && normalizeBranchKey(previousBranch) !== normalizeBranchKey(input.worktreeBranch)) {
    mismatches.push(`任务分支不一致（派工单：${previousBranch}，当前：${input.worktreeBranch}）`)
  }
  const previousPath = existingOrder.workspace?.path
  if (input.workspacePath && previousPath && !sameLocalPath(previousPath, input.workspacePath)) {
    mismatches.push(`工作目录不一致（派工单：${previousPath}，当前：${input.workspacePath}）`)
  }
}

export function verifyOrderReuseConsistency(input = {}) {
  const existingOrder = input.existingOrder
  if (!existingOrder || typeof existingOrder !== 'object') return { ok: true, mismatches: [] }
  const mismatches = []
  collectIdentityMismatches(existingOrder, input, mismatches)
  collectEnvironmentMismatches(existingOrder, input, mismatches)
  mismatches.push(...collectIntegrationMismatches(
    existingOrder,
    input.mode || existingOrder.mode,
    input.integration,
  ))
  if (mismatches.length > 0) {
    throw reuseError(
      'workflow-reuse-mismatch',
      `已有分支/worktree 与派工单（${existingOrder.workflowId}）核对不一致，已停止复用：${mismatches.join('；')}。`,
      { workflowId: existingOrder.workflowId, mismatches },
    )
  }
  return { ok: true, mismatches: [] }
}

export function orderClaimsBranchOrPath(order, branch, targetDir, claim = {}) {
  const repos = Array.isArray(order?.workspace?.repositories) ? order.workspace.repositories : []
  const integration = order?.integration || {}
  const orderBranches = [
    order?.workspace?.branch, integration.integrationBranch, integration.sliceBranch,
    ...repos.map(item => item?.branch),
  ].filter(Boolean)
  const orderPaths = [
    order?.workspace?.path, order?.workspace?.integrationTargetDir,
    integration.integrationTargetDir, ...repos.map(item => item?.targetDir),
  ].filter(Boolean)
  const claimBranches = [branch, claim.integrationBranch, claim.integrationSliceBranch].filter(Boolean)
  const claimPaths = [targetDir, claim.integrationTargetDir].filter(Boolean)
  return claimBranches.some(item => orderBranches.some(candidate => normalizeBranchKey(candidate) === normalizeBranchKey(item)))
    || claimPaths.some(item => orderPaths.some(candidate => sameLocalPath(item, candidate)))
}
