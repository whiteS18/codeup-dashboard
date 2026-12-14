import { normalizeBaseBranch } from './clone.js'
import {
  buildIntegrationRecord,
  validateIntegrationDispatch,
  verifyOrderReuseConsistency,
} from './workflow-store.js'
import {
  buildReviewHandoffPacket,
  renderDualBotReviewRequest,
  renderInSessionReviewNotice,
  renderReviewHandoffPrompt,
  verifyDualBotReviewReport,
} from './review-handoff.js'
import {
  canSpawnReadonlyContextForTopology,
  normalizeReviewTopology,
  normalizeSpecVariant,
} from './spec-variants.js'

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

function resolveHandoffTargetFields(payload, existingOrder, workflowStore) {
  const mode = optionalString(payload.mode, 'mode', 30) || existingOrder?.mode || 'direct'
  const reviewWorktree = optionalString(payload.reviewWorktree, 'reviewWorktree', 500)
    || (mode === 'integration' ? existingOrder?.workspace?.integrationTargetDir : '')
    || existingOrder?.workspace?.path || ''
  const repositoryDir = optionalString(payload.repositoryDir, 'repositoryDir', 500)
    || existingOrder?.workspace?.repositoryDir || reviewWorktree
  const reviewBranch = optionalString(payload.reviewBranch, 'reviewBranch', 200)
    || (mode === 'integration' ? existingOrder?.integration?.integrationBranch : '')
    || existingOrder?.workspace?.branch || ''
  const baseBranch = optionalString(payload.baseBranch, 'baseBranch', 200)
    || (mode === 'integration' ? (existingOrder?.integration?.integrationBaseBranch || 'origin/master') : '')
    || normalizeBaseBranch(existingOrder?.baseBranch || '') || 'origin/master'
  const coordinationFile = optionalString(payload.coordinationFile, 'coordinationFile', 500)
    || (existingOrder?.integration?.featureSlug ? workflowStore.coordinationPath(existingOrder.integration.featureSlug) : '')
  return { mode, reviewWorktree, repositoryDir, reviewBranch, baseBranch, coordinationFile }
}

export async function handlePrepareReviewHandoff({ payload, workflowStore, cloneService, signal }) {
  const workflowId = requiredString(payload.workflowId, 'workflowId', 140)
  const existingOrder = await workflowStore.loadWorkflowOrder(workflowId)
  const orderFile = workflowStore.orderPath(workflowId)
  const target = resolveHandoffTargetFields(payload, existingOrder, workflowStore)
  let reviewHead = optionalString(payload.reviewHead, 'reviewHead', 80)
  if (!reviewHead && target.reviewWorktree && typeof cloneService?.getHeadCommit === 'function') {
    reviewHead = await cloneService.getHeadCommit(target.reviewWorktree, signal)
  }
  const packet = buildReviewHandoffPacket({
    ...target,
    specRef: optionalString(payload.specRef, 'specRef', 400) || existingOrder?.specRef || '',
    taskName: optionalString(payload.taskName, 'taskName', 300) || existingOrder?.target?.title || existingOrder?.target?.serialNumber || '',
    taskUrl: optionalString(payload.taskUrl, 'taskUrl', 600) || existingOrder?.target?.url || existingOrder?.target?.webUrl || '',
    orderFile,
    reviewScope: optionalString(payload.reviewScope, 'reviewScope', 200),
    ownerApprovedSliceReview: Boolean(payload.ownerApprovedSliceReview),
    selfReportedVerification: optionalString(payload.selfReportedVerification, 'selfReportedVerification', 4000),
    reviewHead,
    variant: normalizeSpecVariant(optionalString(payload.variant, 'variant', 20), ''),
    topology: normalizeReviewTopology({
      variant: optionalString(payload.variant, 'variant', 20),
      topology: optionalString(payload.topology, 'topology', 30),
    }),
    implementerContextId: optionalString(payload.implementerContextId, 'implementerContextId', 120),
    reviewerContextId: optionalString(payload.reviewerContextId, 'reviewerContextId', 120),
  })
  const saved = await workflowStore.saveWorkflowOrder({
    ...(existingOrder || {
      workflowId, mode: target.mode, baseBranch: target.baseBranch,
      target: { title: packet.taskName, url: packet.taskUrl },
      workspace: { path: target.reviewWorktree, repositoryDir: target.repositoryDir, branch: target.reviewBranch },
    }),
    workflowId, status: '待质量评审', specRef: packet.specRef,
    review: {
      ...(existingOrder?.review || {}),
      status: '待质量评审', topology: packet.topology, variant: packet.variant || '', expectedHead: packet.reviewHead,
      requestedAt: packet.createdAt, packet,
    },
  }, { transitionReason: '发起独立只读质量评审交接' })
  const topology = normalizeReviewTopology({ variant: packet.variant, topology: packet.topology })
  const fixedPrompt = renderReviewHandoffPrompt(packet)
  const inSessionNotice = topology === 'in-session' ? renderInSessionReviewNotice(packet) : ''
  return ok({
    workflowId: saved.workflowId, filePath: saved.filePath, order: saved.order, packet,
    fixedPrompt,
    inSessionNotice,
    dualBotRequest: renderDualBotReviewRequest(packet),
    status: '待质量评审',
    canSpawnReadonlyContext: canSpawnReadonlyContextForTopology(topology),
  })
}

export async function handleVerifyReviewReport({ payload, workflowStore, cloneService, signal }) {
  const workflowId = requiredString(payload.workflowId, 'workflowId', 140)
  const reportText = requiredString(payload.reportText, 'reportText', 40000)
  const existingOrder = await workflowStore.loadWorkflowOrder(workflowId)
  if (!existingOrder) {
    throw rpcError('workflow-not-found', `找不到派工单 ${workflowId}，无法校验评审报告。`)
  }
  const reviewWorktree = existingOrder.review?.packet?.reviewWorktree || existingOrder.workspace?.path || ''
  let currentHead = optionalString(payload.currentHead, 'currentHead', 80)
  if (!currentHead && reviewWorktree && typeof cloneService?.getHeadCommit === 'function') {
    currentHead = await cloneService.getHeadCommit(reviewWorktree, signal)
  }
  // Fail-closed: never fall back to stale cached existingOrder.review.expectedHead.
  const expectedBranch = optionalString(payload.expectedBranch, 'expectedBranch', 200)
    || existingOrder.review?.packet?.reviewBranch || existingOrder.workspace?.branch || ''
  const verification = verifyDualBotReviewReport({
    reportText, currentHead, expectedBranch,
    reviewerContextId: optionalString(payload.reviewerContextId, 'reviewerContextId', 120),
    implementerContextId: optionalString(payload.implementerContextId, 'implementerContextId', 120),
  })
  if (!verification.valid) {
    const savedInvalid = await workflowStore.saveWorkflowOrder({
      ...existingOrder, workflowId,
      review: { ...(existingOrder.review || {}), lastInvalidation: { ...verification, checkedAt: new Date().toISOString() } },
    }, { transitionReason: `评审报告校验未通过：${verification.code}` })
    return ok({ verification, order: savedInvalid.order, filePath: savedInvalid.filePath, circuitBreakerTripped: false })
  }
  const savedValid = await workflowStore.saveWorkflowOrder({
    ...existingOrder, workflowId, status: verification.nextStatus,
    review: { ...(existingOrder.review || {}), status: verification.nextStatus, lastReport: { ...verification, verifiedAt: new Date().toISOString() } },
  }, { transitionReason: `质量评审结论：${verification.conclusion}` })
  let circuitBreakerTripped = false
  if (verification.circuitBreakerTriggered && existingOrder.integration?.featureSlug) {
    await workflowStore.tripCircuitBreaker(
      existingOrder.integration.featureSlug,
      `质量评审触发熔断（${workflowId}：${verification.conclusion}）`,
    )
    circuitBreakerTripped = true
  }
  return ok({ verification, order: savedValid.order, filePath: savedValid.filePath, circuitBreakerTripped })
}

export function createReuseVerifier({
  workflowStore, workflowId = '', taskId = '', serialNumber = '', mode = '', baseBranch = '', integration = null,
}) {
  return async ({ branch: reusedBranch, targetDir }) => {
    const isIntegrationMain = Boolean(
      mode === 'integration' && integration
      && String(reusedBranch || '').trim().toLowerCase()
        === String(integration.integrationBranch || '').trim().toLowerCase(),
    )
    const matched = await workflowStore.findMatchingWorkflowOrders({
      workflowId,
      branch: reusedBranch,
      targetDir,
      integrationBranch: isIntegrationMain ? reusedBranch : '',
    })
    for (const existingOrder of matched) {
      verifyOrderReuseConsistency({
        existingOrder, workflowId, targetId: taskId, serialNumber,
        mode: mode || existingOrder.mode,
        baseBranch: mode === 'integration' ? integration?.integrationBranch : baseBranch,
        // integration 主 worktree 的 branch/dir 与派工单里的 slice worktree 不同，
        // 一致性由 integration 参数核对；跳过 workspace 字段避免误报。
        worktreeBranch: isIntegrationMain ? '' : reusedBranch,
        workspacePath: isIntegrationMain ? '' : targetDir,
        integration,
      })
    }
    return { ok: true }
  }
}

/**
 * Read-only reuse preflight for the confirm chain. Must run before any
 * coordination/order file is written so a mismatch leaves both untouched.
 */
export async function preflightWorkflowReuse(args) {
  const verifier = createReuseVerifier(args)
  const { mode = '', integration = null, worktreeBranch = '' } = args
  const checks = []
  if (mode === 'integration' && integration?.integrationBranch) {
    checks.push({ branch: integration.integrationBranch, targetDir: '' })
  }
  if (worktreeBranch) checks.push({ branch: worktreeBranch, targetDir: '' })
  for (const check of checks) await verifier(check)
  return { ok: true }
}

export async function resolveCloneIntegrationGate({ workflowStore, integrationInput, worktreeBranch, baseBranch }) {
  const featureSlug = String(integrationInput?.featureSlug || '').trim()
  if (!featureSlug) {
    throw rpcError('integration-gate-blocked', 'integration 模式必须提供 featureSlug 与协调记录。')
  }
  let coordination = await workflowStore.loadIntegrationCoordination(featureSlug)
  let needsInitialSave = false
  if (!coordination && Array.isArray(integrationInput?.slices) && integrationInput.slices.length > 0) {
    coordination = buildIntegrationRecord({ featureSlug, input: integrationInput, existing: null })
    needsInitialSave = true
  }
  const validated = validateIntegrationDispatch({
    coordination,
    sliceId: integrationInput?.sliceId,
    sliceBranch: integrationInput?.sliceBranch || worktreeBranch,
    triageRole: integrationInput?.triageRole,
    baseBranch: baseBranch || coordination?.integrationBranch || '',
  })
  if (needsInitialSave) {
    const saved = await workflowStore.saveIntegrationCoordination({
      featureSlug,
      integrationBranch: integrationInput.integrationBranch || `feat/${featureSlug}`,
      integrationBaseBranch: integrationInput.integrationBaseBranch || 'origin/master',
      slices: integrationInput.slices,
      internalMergeAuthorization: integrationInput.internalMergeAuthorization,
    })
    coordination = saved.coordination
  }
  return {
    ...integrationInput,
    featureSlug,
    integrationBranch: validated.integrationBranch,
    integrationBaseBranch: coordination.integrationBaseBranch || 'origin/master',
    sliceId: validated.slice.sliceId,
    sliceBranch: validated.sliceBranch,
    frontier: validated.frontier,
    coordinationFile: workflowStore.coordinationPath(featureSlug),
  }
}

export async function recordTaskCloneOutcome({ workflowStore, workflowId, mode, baseBranch, worktreeBranch, cloneResult }) {
  if (!workflowId) return
  const order = await workflowStore.loadWorkflowOrder(workflowId)
  if (!order) return
  const firstOk = cloneResult.results.find(item => item.status !== 'failed')
  const firstFail = cloneResult.results.find(item => item.status === 'failed')
  const nextPatch = firstFail
    ? { status: '已阻塞', lastError: firstFail.error }
    : { mode: mode || order.mode || 'direct', baseBranch: firstOk?.baseBranch || order.baseBranch || baseBranch || '', status: order.status, lastError: '' }
  await workflowStore.saveWorkflowOrder({
    ...order, ...nextPatch, workflowId,
    workspace: {
      ...(order.workspace || {}),
      ...(firstOk && !firstFail ? {
        path: firstOk.targetDir, repositoryDir: firstOk.repositoryDir || firstOk.targetDir,
        branch: firstOk.branch || worktreeBranch, worktree: Boolean(firstOk.worktree),
        expException: Boolean(firstOk.expException), docSyncPolicy: firstOk.docSyncPolicy || '',
        handoffDir: firstOk.handoffDir || '', integrationTargetDir: firstOk.integrationTargetDir || '',
      } : {}),
      repositories: cloneResult.results.map(item => ({
        name: item.name, path: item.path, targetDir: item.targetDir,
        branch: item.branch || '', baseBranch: item.baseBranch || '',
        status: item.status, worktree: Boolean(item.worktree),
        expException: Boolean(item.expException), error: item.error || '',
      })),
    },
  }, { transitionReason: firstFail ? `环境准备失败：${firstFail.error}` : '环境准备完成' })
}

export async function recordPrCloneOutcome({ workflowStore, workflowId, branch, cloneResult }) {
  if (!workflowId) return
  const order = await workflowStore.loadWorkflowOrder(workflowId)
  if (!order) return
  const first = cloneResult.results[0]
  const failed = first?.status === 'failed'
  await workflowStore.saveWorkflowOrder({
    ...order,
    workflowId,
    status: failed ? '已阻塞' : order.status,
    lastError: failed ? first.error : '',
    workspace: {
      ...(order.workspace || {}),
      ...(first && !failed ? {
        path: first.targetDir, repositoryDir: first.repositoryDir || first.targetDir,
        branch: first.branch || branch, worktree: Boolean(first.worktree),
        readonly: Boolean(first.readonly), reviewHead: first.reviewHead || '',
        expException: Boolean(first.expException),
      } : {}),
    },
  }, { transitionReason: failed ? `PR 环境准备失败：${first.error}` : 'PR 环境准备完成' })
}
