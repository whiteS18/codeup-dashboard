// Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    async function persistExistingWorkflowBlocked(rpc, workflowId, reason) {
      if (!rpc || !workflowId) return null
      const existing = await callRpc(rpc, 'getWorkflowOrder', { workflowId })
      if (!existing?.order) return null
      return callRpc(rpc, 'saveWorkflowOrder', {
        order: { workflowId, status: '已阻塞', lastError: String(reason || '环境准备异常') },
        transitionReason: String(reason || '环境准备异常'),
      })
    }

    function remoteValue(result) {
      if (result && typeof result === 'object' && 'ok' in result) {
        if (result.ok === false) {
          throw new Error(result.error?.message || 'remote call failed')
        }
        return result.value
      }
      return result
    }

    function newSessionRequestId() {
      try {
        return crypto.randomUUID()
      } catch (_error) {
        return `req-${Date.now()}-${Math.random().toString(36).slice(2)}`
      }
    }

    const TASK_PROMPT_VARS = ['platform', 'title', 'serial', 'type', 'status', 'project', 'url', 'meta', 'description']
    const PR_PROMPT_VARS = ['platform', 'repo', 'title', 'serial', 'state', 'sourceBranch', 'targetBranch', 'branches', 'author', 'reviewers', 'url', 'meta', 'description']

    function resolvePreDispatchStatus(currentStatus) {
      if (currentStatus === '研发中' || currentStatus === '整改中') return currentStatus
      if (currentStatus === '待质量评审' || currentStatus === '待确认') return currentStatus
      return '待派发'
    }

    function resolveActiveDispatchStatus(currentStatus, fallbackStatus = '研发中') {
      if (currentStatus === '整改中') return '整改中'
      if (fallbackStatus === '研发中' && (currentStatus === '待质量评审' || currentStatus === '待确认')) {
        return '整改中'
      }
      return fallbackStatus
    }

    function buildDefaultSliceBranch(featureSlug, sliceId) {
      const slug = String(featureSlug || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
      const rawSlice = String(sliceId || '').trim()
      if (!slug || !rawSlice) return ''
      const numMatch = /^(?:s|slice[-_]?)(\d+)$/i.exec(rawSlice)
      if (numMatch) return `feat/${slug}-slice-${numMatch[1].padStart(2, '0')}`
      const cleanSlice = rawSlice.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
      return cleanSlice ? `feat/${slug}-slice-${cleanSlice}` : ''
    }

    function defaultIntegrationForm(seed = null) {
      const src = seed && typeof seed === 'object' ? seed : {}
      const blockedList = Array.isArray(src.blockedBy) ? src.blockedBy : []
      const mergedList = Array.isArray(src.mergedSlices) ? src.mergedSlices : []
      const rawRole = String(src.role || '').trim().toLowerCase()
      const role = rawRole === 'parent' ? 'parent' : (rawRole === 'slice' ? 'slice' : '')
      return {
        role,
        featureSlug: String(src.featureSlug || '').trim(),
        integrationBranch: String(src.integrationBranch || '').trim(),
        integrationBaseBranch: String(src.integrationBaseBranch || 'origin/master').trim() || 'origin/master',
        sliceId: String(src.sliceId || '').trim(),
        sliceBranch: String(src.sliceBranch || '').trim(),
        triageRole: String(src.triageRole || 'ready-for-agent').trim() || 'ready-for-agent',
        blockedByText: typeof src.blockedByText === 'string' ? src.blockedByText : blockedList.join(', '),
        mergedSlicesText: typeof src.mergedSlicesText === 'string' ? src.mergedSlicesText : mergedList.join(', '),
        frontierText: typeof src.frontierText === 'string'
          ? src.frontierText
          : (Array.isArray(src.frontier) ? src.frontier.join(', ') : ''),
        circuitBreakerText: typeof src.circuitBreakerText === 'string'
          ? src.circuitBreakerText
          : (src.circuitBreaker?.tripped ? `已触发：${src.circuitBreaker.reason || '硬熔断'}` : ''),
        internalMergeAuthorized: Boolean(src.internalMergeAuthorized ?? src.internalMergeAuthorization?.authorized),
        internalMergeScope: String(src.internalMergeScope || src.internalMergeAuthorization?.scope || '').trim(),
        parentSerial: String(src.parentSerial || src.parentTask?.serialNumber || '').trim(),
        parentTitle: String(src.parentTitle || src.parentTask?.title || '').trim(),
        parentBusinessCode: String(src.parentBusinessCode || src.parentTask?.businessCode || '').trim(),
        childSlices: Array.isArray(src.childSlices) ? src.childSlices : [],
        needsRemoteLookup: Boolean(src.needsRemoteLookup),
      }
    }

    // 仅在 blockedByText 为空时从描述预填；coordination 真源与人工编辑优先。
    function seedIntegrationFormFromDescription(form, { detail = null, issue = null, items = [] } = {}) {
      const clean = defaultIntegrationForm(form)
      if (clean.blockedByText.trim()) return clean
      const relation = resolveIntegrationRelation({
        issue,
        detail,
        items,
        normalizeDescription: (raw, fmt) => normalizeRichDescription(raw, fmt).description,
      })
      const refs = Array.isArray(relation.blockedBy) ? relation.blockedBy : []
      return refs.length ? { ...clean, blockedByText: refs.join(', ') } : clean
    }

    // 云效终态驱动派工单收尾：阶段3=已自测/待验证、4=已完成/已关闭 → 已完成；5=已取消 → 已取消。
    // 只尝试状态机允许的合法跳转，被拒绝时保持原状（例如研发中→已完成缺评审证据会被拦下）。
    const TERMINAL_TICKET_DONE_NAMES = new Set([
      '已自测', '已修复', '已验证', '已完成', '已关闭', '已解决',
      'fixed', 'resolved', 'verified', 'done', 'closed', 'completed',
    ])
    const TERMINAL_TICKET_CANCELED_NAMES = new Set(['已取消', 'canceled', 'cancelled', 'not planned'])

    function terminalTicketOrderStatus(detail, issue) {
      const source = detail && typeof detail === 'object' ? detail : {}
      const fallback = issue && typeof issue === 'object' ? issue : {}
      const stageId = String(source.statusStageId || fallback.statusStageId || '').trim()
      if (stageId === '5') return '已取消'
      if (stageId === '3' || stageId === '4') return '已完成'
      const name = String(
        source.status?.name || source.status?.displayName || source.statusName
        || fallback.status?.name || fallback.status?.displayName || fallback.statusName || '',
      ).trim().toLowerCase()
      if (TERMINAL_TICKET_CANCELED_NAMES.has(name)) return '已取消'
      if (TERMINAL_TICKET_DONE_NAMES.has(name)) return '已完成'
      return ''
    }

    async function reconcileOrderWithTerminalTicket(rpc, order, detail, issue, signal) {
      if (!order || order.status === '已完成' || order.status === '已取消') return order
      const target = terminalTicketOrderStatus(detail, issue)
      if (!target || target === order.status) return order
      try {
        const saved = await callRpc(rpc, 'saveWorkflowOrder', {
          order: { ...order, status: target },
          transitionReason: `云效工单已到终态，派工单自动收尾为「${target}」`,
        }, signal)
        return saved?.order || order
      } catch (_error) {
        return order
      }
    }

    function integrationFormFromCoordination(form, coordination) {
      const clean = defaultIntegrationForm(form)
      if (!coordination) {
        return defaultIntegrationForm({
          ...clean,
          mergedSlicesText: '',
          frontierText: '',
          circuitBreaker: null,
          circuitBreakerText: '',
        })
      }
      const isParent = clean.role === 'parent'
      const slice = !isParent ? (coordination.slices || []).find(item => item.sliceId === clean.sliceId) : null
      const slug = clean.featureSlug || coordination.featureSlug || ''
      return defaultIntegrationForm({
        ...clean,
        integrationBranch: coordination.integrationBranch || clean.integrationBranch,
        integrationBaseBranch: coordination.integrationBaseBranch || 'origin/master',
        sliceId: isParent ? '' : clean.sliceId,
        sliceBranch: isParent ? '' : (slice?.branch || clean.sliceBranch || buildDefaultSliceBranch(slug, clean.sliceId)),
        triageRole: isParent ? clean.triageRole : (slice?.triageRole || clean.triageRole),
        blockedByText: isParent ? '' : (slice ? (slice.blockedBy || []).join(', ') : clean.blockedByText),
        mergedSlicesText: (coordination.mergedSlices || []).join(', '),
        frontierText: (coordination.frontier || []).join(', '),
        circuitBreaker: coordination.circuitBreaker || null,
        circuitBreakerText: coordination.circuitBreaker?.tripped
          ? `已触发：${coordination.circuitBreaker.reason || '硬熔断'}`
          : '未触发',
        internalMergeAuthorization: coordination.internalMergeAuthorization || null,
        internalMergeAuthorized: Boolean(coordination.internalMergeAuthorization?.authorized),
        internalMergeScope: coordination.internalMergeAuthorization?.scope || '',
      })
    }

    function integrationFormFromRelation(form, relation, coordination = null, overwriteEmptyOnly = false) {
      const clean = defaultIntegrationForm(form)
      if (!relation || typeof relation !== 'object') return integrationFormFromCoordination(clean, coordination)
      const isParent = relation.role === 'parent'
      const featureSlug = overwriteEmptyOnly ? (clean.featureSlug || relation.featureSlug) : (relation.featureSlug || clean.featureSlug)
      const integrationBranch = overwriteEmptyOnly
        ? (clean.integrationBranch || relation.integrationBranch || (featureSlug ? `feat/${featureSlug}` : ''))
        : (relation.integrationBranch || (featureSlug ? `feat/${featureSlug}` : clean.integrationBranch))
      const sliceId = isParent ? '' : (overwriteEmptyOnly ? (clean.sliceId || relation.sliceId) : (relation.sliceId || clean.sliceId))
      const sliceBranch = isParent
        ? ''
        : (overwriteEmptyOnly
          ? (clean.sliceBranch || relation.sliceBranch || buildDefaultSliceBranch(featureSlug, sliceId))
          : (relation.sliceBranch || buildDefaultSliceBranch(featureSlug, sliceId) || clean.sliceBranch))
      const relationBlocked = Array.isArray(relation.blockedBy) ? relation.blockedBy.join(', ') : ''
      const merged = defaultIntegrationForm({
        ...clean,
        role: isParent ? 'parent' : 'slice',
        featureSlug,
        integrationBranch,
        integrationBaseBranch: relation.integrationBaseBranch || clean.integrationBaseBranch || 'origin/master',
        sliceId,
        sliceBranch,
        triageRole: isParent ? clean.triageRole : (clean.triageRole || relation.triageRole || 'ready-for-agent'),
        blockedByText: isParent ? '' : (clean.blockedByText.trim() || relationBlocked),
        parentSerial: relation.parentTask?.serialNumber || clean.parentSerial,
        parentTitle: relation.parentTask?.title || clean.parentTitle,
        parentBusinessCode: relation.parentTask?.businessCode || clean.parentBusinessCode,
        childSlices: Array.isArray(relation.childSlices) && relation.childSlices.length > 0 ? relation.childSlices : clean.childSlices,
        needsRemoteLookup: Boolean(relation.needsParentLookup || relation.needsChildrenLookup),
      })
      return integrationFormFromCoordination(merged, coordination)
    }

    function deriveTaskModeSnapshot(previous, nextMode, items = []) {
      if (previous.status !== 'confirm-prompt' || previous.submitting) return previous
      const mode = nextMode === 'integration' ? 'integration' : 'direct'
      let integration = defaultIntegrationForm(previous.integration)
      let baseBranch = previous.baseBranch
      if (mode === 'integration') {
        const relation = resolveIntegrationRelation({
          issue: previous.issue,
          detail: previous.detail,
          items,
          normalizeDescription: (raw, fmt) => normalizeRichDescription(raw, fmt).description,
        })
        const hadSlug = Boolean(integration.featureSlug)
        integration = integrationFormFromRelation(integration, relation, null, hadSlug)
        if (integration.role === 'parent') {
          if (baseBranch && baseBranch === integration.integrationBranch) baseBranch = ''
        } else {
          if (!integration.sliceBranch && integration.featureSlug && integration.sliceId) {
            integration = {
              ...integration,
              sliceBranch: buildDefaultSliceBranch(integration.featureSlug, integration.sliceId),
            }
          }
          if (!baseBranch) baseBranch = integration.integrationBranch
        }
      }
      return { ...previous, mode, baseBranch, integration, error: '' }
    }

    function taskPromptContextMatches(previous, snapshot) {
      if (previous.status !== 'confirm-prompt' || previous.submitting || previous.mode !== snapshot.mode) return false
      if (previous.issue?.id !== snapshot.issue?.id) return false
      return snapshot.mode !== 'integration'
        || previous.integration?.featureSlug === snapshot.integration?.featureSlug
    }

    function applyIntegrationTruth(previous, snapshot, expected = snapshot) {
      if (!taskPromptContextMatches(previous, expected)) return previous
      return { ...previous, integration: snapshot.integration, baseBranch: snapshot.baseBranch, error: '' }
    }

    function applyTaskPromptResult(previous, snapshot, rendered) {
      if (!taskPromptContextMatches(previous, snapshot)) return previous
      return {
        ...previous,
        integration: snapshot.integration,
        baseBranch: snapshot.baseBranch,
        promptDraft: rendered?.rendered || rendered?.prompt || previous.promptDraft,
        workflowId: rendered?.workflowId || previous.workflowId,
        promptSourcePath: rendered?.sourcePath || previous.promptSourcePath,
      }
    }

    function buildTaskPromptRequest(snapshot, account, autoPrompt) {
      const fallbackBranch = buildTaskWorktreeBranch(snapshot.issue)
      const integration = snapshot.mode === 'integration'
        ? buildIntegrationPayloadFromForm(snapshot.integration, fallbackBranch)
        : null
      const isParentIntegration = integration?.role === 'parent' && !integration?.sliceId
      const worktreeBranch = isParentIntegration
        ? (integration.integrationBranch || fallbackBranch)
        : (integration?.sliceBranch || fallbackBranch)
      return {
        accountId: account.id,
        platform: account.platform,
        kind: snapshot.actionKind === 'continue' ? 'task-continue' : 'task-start',
        mode: snapshot.mode,
        baseBranch: snapshot.baseBranch || '',
        worktreeBranch,
        issue: snapshot.issue,
        detail: snapshot.detail || null,
        variant: snapshot.dispatchVariant || snapshot.variant || 'dsh',
        autoPrompt: normalizeAutoPromptConfig(autoPrompt),
        ...(integration ? { integration } : {}),
        ...(snapshot.workflowId ? { workflowId: snapshot.workflowId } : {}),
        validateGate: false,
      }
    }

    function createTaskSubmission({ cloneState, sendPrompt, catalogState, sessionModel, organizationId, platform }) {
      const issue = cloneState.issue
      const actionKind = cloneState.actionKind
      const mode = cloneState.mode === 'integration' ? 'integration' : 'direct'
      const fallbackBranch = buildTaskWorktreeBranch(issue)
      const finalDraft = String(cloneState.promptDraft || '').trim()
      const integrationPayload = mode === 'integration'
        ? buildIntegrationPayloadFromForm(cloneState.integration, fallbackBranch)
        : null
      const isParentIntegration = integrationPayload?.role === 'parent' && !integrationPayload?.sliceId
      const worktreeBranch = isParentIntegration
        ? (integrationPayload.integrationBranch || fallbackBranch)
        : (integrationPayload?.sliceBranch || fallbackBranch)
      const validationError = mode === 'integration'
        ? validateIntegrationFormClient(cloneState.integration, worktreeBranch)
        : ''
      if (validationError) return { error: validationError }
      const baseBranch = String(cloneState.baseBranch || '').trim()
      const effectiveBaseBranch = mode === 'integration'
        ? (isParentIntegration ? (baseBranch || integrationPayload?.integrationBaseBranch || 'origin/master') : (integrationPayload?.integrationBranch || baseBranch))
        : baseBranch
      const detail = cloneState.detail || null
      return {
        issue,
        detail,
        sessionTitle: dispatchSessionTitle({
          serialNumber: detail?.serialNumber || issue.serialNumber || '',
          title: detail?.title || detail?.subject || issue.title || issue.subject || '',
          id: issue.id,
        }),
        actionKind,
        promptKind: actionKind === 'continue' ? 'task-continue' : 'task-start',
        mode,
        worktreeBranch,
        baseBranch,
        effectiveBaseBranch,
        recordedBaseBranch: effectiveBaseBranch || 'origin/master',
        finalDraft,
        promptText: sendPrompt ? finalDraft : '',
        sendPrompt: Boolean(sendPrompt),
        workflowId: cloneState.workflowId || '',
        promptSourcePath: cloneState.promptSourcePath || '',
        integration: cloneState.integration,
        integrationPayload,
        modelSelection: resolveEffectiveModelSelection(
          catalogState.status === 'ready' ? catalogState.catalog : null,
          sessionModel,
        ),
        organizationId,
        platform,
        preStatus: resolvePreDispatchStatus(cloneState.workflowStatus),
      }
    }

    function taskOrderInput(context) {
      const { issue, detail } = context
      return {
        ...(context.workflowId ? { workflowId: context.workflowId } : {}),
        mode: context.mode,
        status: context.preStatus,
        baseBranch: context.recordedBaseBranch,
        target: {
          kind: 'issue', platform: context.platform, id: issue.id,
          serialNumber: issue.serialNumber || '', title: issue.title || issue.subject || '',
          url: taskIssueUrl(context.platform, issue, detail),
        },
        workspace: { branch: context.worktreeBranch },
        prompt: {
          kind: context.promptKind, rendered: context.finalDraft,
          sourcePath: context.promptSourcePath, confirmedAt: new Date().toISOString(),
        },
        ...(context.integrationPayload ? { integration: context.integrationPayload } : {}),
      }
    }

    async function persistTaskSubmission(context, runtime) {
      const { controller, rpc } = runtime
      // 复用一致性核对必须先于任何 coordination / 派工单写入。失败时由
      // handleTaskSubmissionError 只对已存在工单落盘「已阻塞」，不新建工单。
      await callRpc(rpc, 'preflightTaskSubmission', {
        workflowId: context.workflowId,
        taskId: context.issue.id,
        serialNumber: context.issue.serialNumber || '',
        mode: context.mode,
        baseBranch: context.effectiveBaseBranch || '',
        worktreeBranch: context.worktreeBranch,
        ...(context.integrationPayload ? { integration: context.integrationPayload } : {}),
      }, controller.signal)
      if (controller.signal.aborted) return null
      const savedOrder = await callRpc(rpc, 'saveWorkflowOrder', {
        order: taskOrderInput(context),
        transitionReason: '人工确认派工单，准备施工环境',
      }, controller.signal)
      if (controller.signal.aborted) return null
      const resolvedWorkflowId = savedOrder?.workflowId || context.workflowId
      runtime.onPersisted(resolvedWorkflowId)
      if (context.integrationPayload) {
        const integration = context.integrationPayload
        await callRpc(rpc, 'saveIntegrationCoordination', {
          featureSlug: integration.featureSlug,
          integrationBranch: integration.integrationBranch,
          integrationBaseBranch: integration.integrationBaseBranch || 'origin/master',
          slices: integration.slices,
          internalMergeAuthorization: integration.internalMergeAuthorization,
        }, controller.signal)
        if (controller.signal.aborted) return null
      }
      const result = await callRpc(rpc, 'cloneRepos', {
        accountId: runtime.account.id,
        organizationId: context.organizationId,
        issueId: context.issue.id,
        worktreeBranch: context.worktreeBranch,
        mode: context.mode,
        ...(resolvedWorkflowId ? { workflowId: resolvedWorkflowId } : {}),
        ...(context.effectiveBaseBranch ? { baseBranch: context.effectiveBaseBranch } : {}),
        ...(context.integrationPayload ? { integration: context.integrationPayload } : {}),
      }, controller.signal)
      return controller.signal.aborted ? null : { savedOrder, resolvedWorkflowId, result }
    }

    function taskResultState(context, status, overrides = {}) {
      return {
        status,
        issue: context.issue,
        detail: context.detail,
        actionKind: context.actionKind,
        mode: context.mode,
        baseBranch: context.baseBranch,
        integration: context.integration,
        workflowId: context.resolvedWorkflowId || context.workflowId,
        workflowStatus: '待派发',
        promptSourcePath: context.promptSourcePath,
        baseDir: '',
        results: [],
        workspaceId: '',
        promptDraft: '',
        error: '',
        submitting: false,
        ...overrides,
      }
    }

    function taskFailureMessage(failedRepos, t) {
      const messages = failedRepos.map((item) => {
        const reason = String(item.error || '').trim()
        const label = item.name || item.path || ''
        return reason && failedRepos.length > 1 && label ? `${label}: ${reason}` : reason
      }).filter(Boolean)
      return messages.join('\n') || t('clonePartialFailure')
    }

    async function handleTaskFailure(context, runtime, persisted) {
      const { result, resolvedWorkflowId } = persisted
      const results = persisted.result.results
      const failedRepos = results.filter(item => item.status === 'failed')
      const message = taskFailureMessage(failedRepos, runtime.t)
      runtime.clearController()
      await persistExistingWorkflowBlocked(
        runtime.rpc,
        resolvedWorkflowId,
        `环境准备阻塞：${message}`,
      ).catch(() => null)
      runtime.setCloneState(previous => ({
        ...previous,
        ...taskResultState(context, 'confirm-prompt', {
          workflowId: resolvedWorkflowId,
          workflowStatus: '已阻塞',
          baseDir: result?.baseDir || '',
          results,
          error: message,
          promptDraft: previous.promptDraft,
        }),
      }))
    }

    async function markTaskActive(context, runtime, persisted) {
      const { readyRepos } = persisted
      if (!context.sendPrompt || !context.promptText || !persisted.resolvedWorkflowId) return
      const { savedOrder, resolvedWorkflowId } = persisted
      await callRpc(runtime.rpc, 'saveWorkflowOrder', {
        order: {
          workflowId: resolvedWorkflowId,
          mode: context.mode,
          status: resolveActiveDispatchStatus(savedOrder?.status || context.preStatus, '研发中'),
          baseBranch: readyRepos[0]?.baseBranch || context.recordedBaseBranch,
          workspace: {
            path: readyRepos[0]?.targetDir || '',
            branch: readyRepos[0]?.branch || context.worktreeBranch,
          },
          prompt: {
            kind: context.promptKind, rendered: context.finalDraft,
            sourcePath: context.promptSourcePath, confirmedAt: new Date().toISOString(),
          },
        },
        transitionReason: '环境就绪，已派发新会话进入研发中',
      }, runtime.controller.signal).catch(() => null)
    }

    async function openTaskWorkspaces(context, runtime, readyRepos, baseDir = '') {
      if (runtime.controller.signal.aborted) return undefined
      const opened = await openSharedSessionWorkspace(
        runtime.workspaces, baseDir, readyRepos[0]?.targetDir, runtime.controller.signal,
      )
      return runtime.controller.signal.aborted ? undefined : opened
    }

    async function openTaskSubmission(context, runtime, input) {
      const { persisted, readyRepos } = input
      const { result, resolvedWorkflowId } = persisted
      context.resolvedWorkflowId = resolvedWorkflowId
      runtime.setCloneState(taskResultState(context, 'opening-workspace', {
        baseDir: result?.baseDir || '', results: readyRepos, promptDraft: context.promptText,
      }))
      try {
        const primaryWorkspace = await openTaskWorkspaces(context, runtime, readyRepos, result?.baseDir || '')
        if (primaryWorkspace === undefined) return
        if (context.sendPrompt && !primaryWorkspace?.workspaceId) {
          throw new Error('未能创建或获取工作区（缺少 workspaceId）')
        }
        await markTaskActive(context, runtime, { ...persisted, readyRepos })
        await runtime.finalize({
          controller: runtime.controller,
          issue: context.issue,
          actionKind: context.actionKind,
          baseBranch: context.baseBranch,
          baseDir: result?.baseDir || '',
          results: persisted.result.results,
          workspaceId: primaryWorkspace?.workspaceId || '',
          sendPrompt: Boolean(context.sendPrompt && context.promptText),
          promptText: context.promptText,
          modelSelection: context.modelSelection,
          sessionTitle: context.sessionTitle,
        })
      } catch (error) {
        if (runtime.controller.signal.aborted) return
        runtime.clearController()
        const detail = error instanceof Error ? error.message : String(error || '')
        await persistExistingWorkflowBlocked(runtime.rpc, resolvedWorkflowId, `工作区或会话异常：${detail}`).catch(() => null)
        runtime.setCloneState(taskResultState(context, 'done', {
          workflowStatus: '已阻塞', baseDir: result?.baseDir || '', results: persisted.result.results,
          promptDraft: context.promptText, error: `${runtime.t('cloneWorkspaceError')} ${detail}`.trim(),
        }))
      }
    }

    async function executeTaskSubmission(context, runtime) {
      const persisted = await persistTaskSubmission(context, runtime)
      if (!persisted) return
      const { result, resolvedWorkflowId } = persisted
      const results = Array.isArray(result?.results) ? result.results : []
      context.resolvedWorkflowId = resolvedWorkflowId
      if (result?.empty || results.length === 0) {
        runtime.clearController()
        runtime.setCloneState(taskResultState(context, 'empty', {
          workflowId: resolvedWorkflowId, baseDir: result?.baseDir || '',
        }))
        return
      }
      const readyRepos = results.filter(
        item => (item.status === 'cloned' || item.status === 'exists') && item.targetDir,
      )
      if (results.some(item => item.status === 'failed') || readyRepos.length === 0) {
        await handleTaskFailure(context, runtime, { ...persisted, result: { ...result, results } })
        return
      }
      await openTaskSubmission(context, runtime, {
        persisted: { ...persisted, result: { ...result, results } },
        readyRepos,
      })
    }

    async function handleTaskSubmissionError(runtime, workflowId, error) {
      if (runtime.controller.signal.aborted) return
      runtime.clearController()
      const message = error?.code === 'host-not-loaded'
        ? runtime.t('hostNotLoaded')
        : (error.message || runtime.t('cloneError'))
      await persistExistingWorkflowBlocked(runtime.rpc, workflowId, `环境准备异常：${message}`).catch(() => null)
      runtime.setCloneState(previous => ({
        ...previous,
        status: 'confirm-prompt', submitting: false,
        workflowId: workflowId || previous.workflowId,
        workflowStatus: workflowId ? '已阻塞' : previous.workflowStatus,
        error: message,
      }))
    }

    function parseCsvTokens(text) {
      return [...new Set(String(text || '').split(/[,，\s]+/).map(item => item.trim()).filter(Boolean))]
    }

    function syncDerivedIntegrationBranches(previousIntegration, nextIntegration) {
      const prev = defaultIntegrationForm(previousIntegration)
      const next = defaultIntegrationForm(nextIntegration)
      const isParent = next.role === 'parent'
      const prevAutoInt = prev.featureSlug ? `feat/${prev.featureSlug}` : ''
      const prevAutoSlice = buildDefaultSliceBranch(prev.featureSlug, prev.sliceId)
      const nextAutoInt = next.featureSlug ? `feat/${next.featureSlug}` : ''
      const nextAutoSlice = buildDefaultSliceBranch(next.featureSlug, next.sliceId)
      const integrationBranch = next.integrationBranch === prev.integrationBranch
        && (!prev.integrationBranch || prev.integrationBranch === prevAutoInt)
        ? (nextAutoInt || next.integrationBranch)
        : next.integrationBranch
      const sliceBranch = isParent
        ? ''
        : (next.sliceBranch === prev.sliceBranch
        && (!prev.sliceBranch || prev.sliceBranch === prevAutoSlice)
        ? (nextAutoSlice || next.sliceBranch)
        : next.sliceBranch)
      return { ...next, integrationBranch, sliceBranch }
    }

    function buildIntegrationPayloadFromForm(form, fallbackBranch) {
      const clean = defaultIntegrationForm(form)
      const isParent = clean.role === 'parent'
      if (isParent) {
        return {
          role: 'parent',
          featureSlug: clean.featureSlug,
          integrationBranch: clean.integrationBranch,
          integrationBaseBranch: clean.integrationBaseBranch || 'origin/master',
          sliceId: '',
          sliceBranch: '',
          triageRole: '',
          blockedBy: [],
          slices: [],
          childSlices: Array.isArray(clean.childSlices) ? clean.childSlices : [],
          internalMergeAuthorized: clean.internalMergeAuthorized,
          internalMergeScope: clean.internalMergeScope || (clean.internalMergeAuthorized ? '本 Spec 内部 slice 合入' : 'none'),
          internalMergeAuthorization: {
            authorized: clean.internalMergeAuthorized,
            scope: clean.internalMergeScope || (clean.internalMergeAuthorized ? '本 Spec 内部 slice 合入' : 'none'),
            authorizedAt: clean.internalMergeAuthorized ? new Date().toISOString() : '',
            note: 'dashboard 不执行内部 merge，仅记录人工授权供 merger 使用',
          },
        }
      }
      const sliceBranch = clean.sliceBranch
        || buildDefaultSliceBranch(clean.featureSlug, clean.sliceId)
        || String(fallbackBranch || '').trim()
      const blockedBy = parseCsvTokens(clean.blockedByText)
      // 只提交用户明确编辑的切片。前置切片仅作为依赖引用出现，交给服务端
      // coordination 真源维护；不得在这里生成空 blockedBy 覆盖磁盘依赖图。
      const slices = clean.sliceId
        ? [{ sliceId: clean.sliceId, branch: sliceBranch, triageRole: clean.triageRole, blockedBy }]
        : []
      return {
        role: 'slice',
        featureSlug: clean.featureSlug,
        integrationBranch: clean.integrationBranch,
        integrationBaseBranch: clean.integrationBaseBranch || 'origin/master',
        sliceId: clean.sliceId,
        sliceBranch,
        triageRole: clean.triageRole,
        blockedBy,
        slices,
        ...(clean.parentSerial ? { parentSerial: clean.parentSerial } : {}),
        ...(clean.parentTitle ? { parentTitle: clean.parentTitle } : {}),
        ...(clean.parentBusinessCode ? { parentBusinessCode: clean.parentBusinessCode } : {}),
        internalMergeAuthorized: clean.internalMergeAuthorized,
        internalMergeScope: clean.internalMergeScope || (clean.internalMergeAuthorized ? '本 Spec 内部 slice 合入' : 'none'),
        internalMergeAuthorization: {
          authorized: clean.internalMergeAuthorized,
          scope: clean.internalMergeScope || (clean.internalMergeAuthorized ? '本 Spec 内部 slice 合入' : 'none'),
          authorizedAt: clean.internalMergeAuthorized ? new Date().toISOString() : '',
          note: 'dashboard 不执行内部 merge，仅记录人工授权供 merger 使用',
        },
      }
    }

    function validateIntegrationFormClient(form, sliceBranch) {
      const clean = defaultIntegrationForm(form)
      const effectiveSliceBranch = String(sliceBranch || clean.sliceBranch || '').trim()
      if (!clean.featureSlug) return 'integration 模式必须填写 Feature Slug。'
      if (!clean.integrationBranch) return 'integration 模式必须填写 Integration 分支。'
      if (['master', 'main', 'test', 'origin/master', 'origin/main', 'origin/test'].includes(clean.integrationBranch.toLowerCase())) {
        return `Integration 分支名称无效：${clean.integrationBranch}`
      }
      if (clean.role === 'parent') return ''
      if (!clean.sliceId) return 'integration 模式必须填写当前 Slice ID。'
      if (clean.triageRole !== 'ready-for-agent') {
        return `切片 ${clean.sliceId} 的 triage 状态为「${clean.triageRole}」，仅 ready-for-agent 切片允许开工。`
      }
      if (effectiveSliceBranch && ['master', 'main', 'test', 'origin/master', 'origin/main', 'origin/test'].includes(effectiveSliceBranch.toLowerCase())) {
        return `slice 分支禁止指向发布分支：${effectiveSliceBranch}`
      }
      if (effectiveSliceBranch && effectiveSliceBranch.toLowerCase() === clean.integrationBranch.toLowerCase()) {
        return `slice 分支（${effectiveSliceBranch}）不得与 integration 分支同名。`
      }
      const merged = new Set(parseCsvTokens(clean.mergedSlicesText))
      const waiting = parseCsvTokens(clean.blockedByText).filter(dep => !merged.has(dep))
      if (waiting.length > 0) {
        return `切片 ${clean.sliceId} 不在当前 frontier，仍有未合入的前置阻塞切片：${waiting.join(', ')}。`
      }
      return ''
    }
