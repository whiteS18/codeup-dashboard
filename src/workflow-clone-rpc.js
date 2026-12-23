import { normalizeBaseBranch } from './clone.js'
import { normalizeRichDescription } from './rich-text.js'
import { resolveIntegrationRelation } from './integration-relation.js'
import {
  buildIntegrationRecord,
  isAllowedSharedIntegrationReuse,
  scopeOrderToRepository,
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
  return async ({ branch: reusedBranch, targetDir, repositoryDir = '', repositoryPath = '' }) => {
    const isParentRole = mode === 'integration' && integration?.role === 'parent' && !integration?.sliceId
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
    const checkInput = {
      workflowId, targetId: taskId, serialNumber,
      mode: mode || '',
      baseBranch: mode === 'integration'
        ? (isParentRole ? (integration?.integrationBaseBranch || 'origin/master') : integration?.integrationBranch)
        : baseBranch,
      worktreeBranch: (isIntegrationMain && !isParentRole) ? '' : reusedBranch,
      workspacePath: (isIntegrationMain && !isParentRole) ? '' : targetDir,
      integration,
    }
    for (const matchedOrder of matched) {
      const existingOrder = scopeOrderToRepository(matchedOrder, { repositoryDir, repositoryPath })
      if (isAllowedSharedIntegrationReuse(existingOrder, { ...checkInput, mode: checkInput.mode || existingOrder.mode })) {
        continue
      }
      verifyOrderReuseConsistency({
        ...checkInput,
        existingOrder,
        mode: mode || existingOrder.mode,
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
  const isParent = String(integrationInput?.role || '').trim().toLowerCase() === 'parent'
    && !String(integrationInput?.sliceId || '').trim()
  let coordination = await workflowStore.loadIntegrationCoordination(featureSlug)
  let needsInitialSave = false
  if (!coordination && (isParent || (Array.isArray(integrationInput?.slices) && integrationInput.slices.length > 0))) {
    coordination = buildIntegrationRecord({ featureSlug, input: integrationInput, existing: null })
    needsInitialSave = true
  }
  const validated = validateIntegrationDispatch({
    coordination,
    role: isParent ? 'parent' : 'slice',
    sliceId: integrationInput?.sliceId,
    sliceBranch: integrationInput?.sliceBranch || worktreeBranch,
    triageRole: integrationInput?.triageRole,
    baseBranch: isParent ? (integrationInput?.integrationBaseBranch || 'origin/master') : (baseBranch || coordination?.integrationBranch || ''),
  })
  if (needsInitialSave) {
    const saved = await workflowStore.saveIntegrationCoordination({
      featureSlug,
      integrationBranch: integrationInput.integrationBranch || `feat/${featureSlug}`,
      integrationBaseBranch: integrationInput.integrationBaseBranch || 'origin/master',
      slices: Array.isArray(integrationInput.slices) ? integrationInput.slices : [],
      internalMergeAuthorization: integrationInput.internalMergeAuthorization,
    })
    coordination = saved.coordination
  }
  return {
    ...integrationInput,
    role: isParent ? 'parent' : 'slice',
    featureSlug,
    integrationBranch: validated.integrationBranch,
    integrationBaseBranch: coordination.integrationBaseBranch || 'origin/master',
    sliceId: isParent ? '' : validated.slice.sliceId,
    sliceBranch: isParent ? '' : validated.sliceBranch,
    frontier: validated.frontier,
    coordinationFile: workflowStore.coordinationPath(featureSlug),
  }
}

function dedupeCandidateItems(list) {
  const out = []
  const seen = new Set()
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const key = String(item.id || item.serialNumber || '').trim().toLowerCase()
    if (key && seen.has(key)) continue
    if (key) seen.add(key)
    out.push(item)
  }
  return out
}

async function fetchMissingRelatedItems({ api, token, platform, organizationId, issue, detail, relation, signal }) {
  const fetched = []
  const spaceId = String(detail?.space?.id || issue?.space?.id || detail?.project?.id || issue?.project?.id || '').trim()
  if (platform === 'codeup') {
    if (relation.needsParentLookup) {
      for (const ref of (relation.parentRefs || []).slice(0, 3)) {
        if (/^[A-Za-z]+-\d+$/.test(ref) && typeof api?.detail === 'function') {
          const found = await api.detail({ token, organizationId, issueId: ref, signal }).catch(() => null)
          if (found) fetched.push(found)
        } else if (spaceId && typeof api?.searchWorkitems === 'function') {
          const rows = await api.searchWorkitems({ token, organizationId, spaceId, subject: ref, perPage: 20, signal }).catch(() => [])
          fetched.push(...rows)
        }
      }
    }
    if ((relation.needsParentLookup || relation.needsChildrenLookup) && spaceId && relation.businessPrefix && typeof api?.searchWorkitems === 'function') {
      const rows = await api.searchWorkitems({ token, organizationId, spaceId, subject: relation.businessPrefix, perPage: 50, signal }).catch(() => [])
      fetched.push(...rows)
    }
    // Ensure matched parent has full description if search summary omitted it
    for (let i = 0; i < fetched.length; i += 1) {
      const row = fetched[i]
      if (row?.id && !row.description && typeof api?.detail === 'function') {
        const isParentRef = (relation.parentRefs || []).some(ref =>
          String(row.title || row.subject || '').toUpperCase().includes(ref.toUpperCase())
          || String(row.serialNumber || '').toUpperCase() === ref.toUpperCase(),
        )
        if (isParentRef) {
          const full = await api.detail({ token, organizationId, issueId: row.id, signal }).catch(() => null)
          if (full) fetched[i] = full
        }
      }
    }
  }
  return fetched
}

export async function handleResolveIntegrationContext({
  payload, api, token, platform, organizationId, workflowStore, signal,
}) {
  const issue = payload?.issue && typeof payload.issue === 'object' ? payload.issue : null
  const detail = payload?.detail && typeof payload.detail === 'object' ? payload.detail : null
  const candidateItems = Array.isArray(payload?.candidateItems) ? payload.candidateItems : []
  const normalizeDescription = (raw, fmt) => normalizeRichDescription(raw, fmt).description
  const existingOrder = issue?.id
    ? await workflowStore.findWorkflowOrderForTask({ taskId: issue.id }).catch(() => null)
    : null
  let relation = resolveIntegrationRelation({
    issue, detail, items: candidateItems, existingOrder, normalizeDescription,
  })
  let allCandidates = [...candidateItems]
  if (relation.needsParentLookup || relation.needsChildrenLookup) {
    const extra = await fetchMissingRelatedItems({
      api, token, platform, organizationId, issue, detail, relation, signal,
    })
    if (extra.length > 0) {
      allCandidates = dedupeCandidateItems([...candidateItems, ...extra])
      relation = resolveIntegrationRelation({
        issue, detail, items: allCandidates, existingOrder, normalizeDescription,
      })
    }
  }
  const existingParentOrder = relation.role === 'slice' && relation.parentTask?.id
    ? await workflowStore.findWorkflowOrderForTask({ taskId: relation.parentTask.id }).catch(() => null)
    : null
  const probeSlug = existingOrder?.integration?.featureSlug
    || existingParentOrder?.integration?.featureSlug
    || relation.featureSlug
    || ''
  const coordination = probeSlug
    ? await workflowStore.loadIntegrationCoordination(probeSlug).catch(() => null)
    : null
  relation = resolveIntegrationRelation({
    issue, detail, items: allCandidates, existingOrder, existingParentOrder, coordination, normalizeDescription,
  })
  const finalCoord = relation.featureSlug && relation.featureSlug !== probeSlug
    ? await workflowStore.loadIntegrationCoordination(relation.featureSlug).catch(() => null)
    : coordination
  return ok({
    relation: {
      ...relation,
      parentTask: relation.parentTask ? {
        id: relation.parentTask.id,
        serialNumber: relation.parentTask.serialNumber,
        title: relation.parentTask.title,
        businessCode: relation.parentTask.businessCode,
      } : null,
    },
    coordination: finalCoord,
    parentOrder: existingParentOrder,
  })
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
        repositoryDir: item.repositoryDir || '',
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
