// Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    function PullRequestListItem({ t, pr, selected, cloning, onSelect, onStart }) {
      const stateBadge = prStateBadge(t, pr.state)
      const hasBranches = Boolean(pr.sourceBranch || pr.targetBranch)
      const canHandle = pr.state === 'open'

      return h('div', {
        role: 'button',
        tabIndex: 0,
        className: `${CN}__issueItem ${selected ? 'is-selected' : ''}`.trim(),
        'aria-current': selected ? 'true' : undefined,
        onClick: onSelect,
        onKeyDown: (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onSelect()
          }
        },
      },
      h('div', { className: `${CN}__issueTopRow` },
        h('div', { className: `${CN}__issueTitle`, title: pr.title || pr.id }, pr.title || pr.id),
        h('span', { className: `${CN}__issueSerial` }, pr.serialNumber || pr.id),
      ),
      h('div', { className: `${CN}__issueBottomRow` },
        h('div', { className: `${CN}__issueInfoCol` },
          h('div', { className: `${CN}__issueBadges` },
            h('span', { className: `${CN}__issueBadge ${stateBadge.className}`.trim() }, stateBadge.label),
            pr.draft && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeVerify` }, t('prDraft')),
            pr.hasConflict === true && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeTypeBug` }, t('prConflict')),
          ),
          hasBranches && h('div', { className: `${CN}__prBranches` },
            h('span', { className: `${CN}__prBranch` }, pr.sourceBranch || '—'),
            h('span', { className: `${CN}__prBranchArrow`, 'aria-hidden': true }, '→'),
            h('span', { className: `${CN}__prBranch` }, pr.targetBranch || '—'),
          ),
          h('div', { className: `${CN}__issueMeta` },
            h('span', null, shortRepoName(pr.repositoryName) || '—'),
            pr.author?.name && h('span', null, pr.author.name),
            h('span', null, formatDate(pr.gmtModified)),
          ),
        ),
        canHandle && h('button', {
          type: 'button',
          className: `${CN}__taskActionBtn ${CN}__taskActionStart`,
          'data-action': 'handle',
          disabled: Boolean(cloning),
          onClick: (event) => {
            event.stopPropagation()
            onSelect()
            onStart?.(pr)
          },
        }, t('actionHandle')),
      ))
    }

    function PrStartModal({
      t,
      platform,
      cloneState,
      onClose,
      onRetry,
      onPromptDraftChange,
      onPrActionModeChange,
      onConfirmSend,
      onSkipSend,
      modelCatalogState,
      sessionModel,
      onSessionModelChange,
    }) {
      const open = cloneState.status !== 'idle'
      if (!open) return null

      const pr = cloneState.pr || {}
      const prLabel = pr.serialNumber || pr.id || ''
      const title = prLabel ? `${t('prStartModalTitle')} · ${prLabel}` : t('prStartModalTitle')
      const results = Array.isArray(cloneState.results) ? cloneState.results : []
      const hasFailure = results.some(item => item.status === 'failed')
      const externalLink = prExternalLink(t, platform, pr, pr)
      const isPreparingPrompt = cloneState.status === 'preparing-prompt'
      const isConfirmPrompt = cloneState.status === 'confirm-prompt'
      const isSubmitting = Boolean(cloneState.submitting)
      const promptDraft = typeof cloneState.promptDraft === 'string' ? cloneState.promptDraft : ''

      const footer = isConfirmPrompt
        ? buildConfirmPromptFooter({ t, promptDraft, onClose, onSkipSend, onConfirmSend, submitting: isSubmitting })
        : isPreparingPrompt
          ? [
              h('button', {
                key: 'cancel',
                type: 'button',
                className: `${CN}__button`,
                onClick: onClose,
              }, t('cancel')),
            ]
          : [
              (cloneState.status === 'error' || (cloneState.status === 'done' && hasFailure)) && h('button', {
                key: 'retry',
                type: 'button',
                className: `${CN}__button`,
                onClick: onRetry,
              }, t('retry')),
              h('button', {
                key: 'close',
                type: 'button',
                className: `${CN}__button ${CN}__buttonPrimary`,
                onClick: onClose,
              }, t('close')),
            ].filter(Boolean)

      return h(DialogModal, {
        open: true,
        className: isConfirmPrompt ? `${CN}__cloneModalConfirm` : '',
        title,
        closeLabel: t('close'),
        onClose,
        footer,
      },
      h('div', { className: `${CN}__cloneModalBody` },
        pr.title && h('p', { className: `${CN}__cloneIssueTitle` }, pr.title),
        isPreparingPrompt && h('p', { className: `${CN}__status`, role: 'status' }, t('detailLoading')),
        cloneState.status === 'loading' && h('p', { className: `${CN}__status`, role: 'status' }, t('prStartLoading')),
        cloneState.status === 'opening-workspace' && h('p', { className: `${CN}__status`, role: 'status' }, t('cloneOpeningWorkspace')),
        cloneState.status === 'starting-agent' && h('p', { className: `${CN}__status`, role: 'status' }, t('cloneStartingAgent')),
        isConfirmPrompt && renderConfirmPromptSection({
          t,
          promptDraft,
          onPromptDraftChange,
          catalogState: modelCatalogState,
          sessionModel,
          onSessionModelChange,
          showPrActionMode: true,
          prActionMode: cloneState.prActionMode || 'review',
          onPrActionModeChange,
          workflowId: cloneState.workflowId || '',
          workflowStatus: cloneState.workflowStatus || '待派发',
          submitting: isSubmitting,
          submittingText: t('prStartLoading'),
          error: cloneState.error || '',
        }),
        cloneState.status === 'empty' && h('div', { className: `${CN}__cloneEmpty`, role: 'alert' },
          h('p', { className: `${CN}__warning` }, t('repoCloneNotFound')),
          externalLink && h('a', {
            className: `${CN}__openLink`,
            href: externalLink.href,
            target: '_blank',
            rel: 'noopener noreferrer',
          }, externalLink.label, h(ExternalIcon)),
        ),
        cloneState.status === 'error' && h('p', { className: `${CN}__error`, role: 'alert' }, cloneState.error),
        cloneState.status === 'done' && h('div', { className: `${CN}__cloneDone` },
          cloneState.baseDir && h('p', { className: `${CN}__hint` }, `${t('cloneTargetDir')}：${cloneState.baseDir}`),
          h('p', {
            className: hasFailure ? `${CN}__warning` : `${CN}__cloneSummary`,
            role: 'status',
          }, hasFailure ? t('clonePartialFailure') : t('cloneAllSuccess')),
          cloneState.error && h('p', { className: `${CN}__error`, role: 'alert' }, cloneState.error),
          h('ul', { className: `${CN}__cloneList` }, results.map((item, idx) => {
            const badge = cloneResultBadge(t, item)
            return h('li', { key: `${item.targetDir || item.name}-${idx}`, className: `${CN}__cloneItem` },
              h('div', { className: `${CN}__cloneItemTop` },
                h('span', { className: `${CN}__cloneRepoName` }, item.name || item.path),
                h('span', { className: `${CN}__issueBadge ${badge.className}`.trim() }, badge.label),
              ),
              item.targetDir && h('div', { className: `${CN}__clonePath` }, item.targetDir),
              item.error && h('div', { className: `${CN}__cloneItemError` }, item.error),
            )
          })),
        ),
      ))
    }

    function PullRequestDetailPane({ t, rpc, platform, accountId, organizationId, pr }) {
      const [state, setState] = React.useState({ status: 'loading', detail: null, error: '' })
      const [copiedLink, setCopiedLink] = React.useState('')
      const prId = pr?.id || ''

      React.useEffect(() => {
        if (!prId) {
          setState({ status: 'idle', detail: null, error: '' })
          return
        }
        const controller = new AbortController()
        setState({ status: 'loading', detail: null, error: '' })
        void callRpc(rpc, 'prDetail', {
          accountId,
          organizationId,
          pullRequestId: prId,
        }, controller.signal).then(detail => {
          setState({ status: 'ready', detail, error: '' })
        }).catch(error => {
          if (controller.signal.aborted) return
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : `${t('detailError')} ${error.message || ''}`.trim()
          setState({ status: 'error', detail: null, error: message })
        })
        return () => { controller.abort() }
      }, [rpc, accountId, organizationId, prId, t])

      if (!pr) {
        return h('div', { className: `${CN}__detailEmpty` }, t('selectPrPrompt'))
      }

      const detail = state.detail || pr
      const stateBadge = prStateBadge(t, detail.state)
      const externalLink = prExternalLink(t, platform, pr, detail)
      const linkAddress = externalLink?.href || ''
      const linkCopied = Boolean(linkAddress) && copiedLink === linkAddress
      const onCopyLink = () => {
        if (!linkAddress) return
        void copyText(linkAddress).then(() => {
          setCopiedLink(linkAddress)
          setTimeout(() => setCopiedLink(current => (current === linkAddress ? '' : current)), 1600)
        }).catch(() => {})
      }
      const labels = Array.isArray(detail.labels) ? detail.labels : []
      const diffStats = formatPrDiffStats(t, detail)
      const hasBranches = Boolean(detail.sourceBranch || detail.targetBranch)

      return h('div', { className: `${CN}__detailScroll` },
        h('div', { className: `${CN}__detailHeader` },
          h('div', { className: `${CN}__detailHeaderMeta` },
            h('span', { className: `${CN}__issueSerial` }, detail.serialNumber || pr.serialNumber || pr.id),
            h('span', { className: `${CN}__issueBadge ${stateBadge.className}`.trim() }, stateBadge.label),
            detail.draft && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeVerify` }, t('prDraft')),
            detail.hasConflict === true && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeTypeBug` }, t('prConflict')),
          ),
          h('div', { className: `${CN}__detailHeaderActions` },
            externalLink && h('a', {
              className: `${CN}__openLink`,
              href: externalLink.href,
              target: '_blank',
              rel: 'noopener noreferrer',
            }, externalLink.label, h(ExternalIcon)),
            h('button', {
              type: 'button',
              className: `${CN}__button`,
              'data-action': 'copy-pr-link',
              disabled: !linkAddress,
              onClick: onCopyLink,
            }, h(CopyIcon), linkCopied ? t('copied') : t('issueCopyLink')),
          ),
        ),
        h('h3', { className: `${CN}__detailTitle` }, detail.title || pr.title || pr.id),
        hasBranches && h('div', { className: `${CN}__prBranches ${CN}__prBranchesDetail` },
          h('span', { className: `${CN}__prBranch` }, detail.sourceBranch || '—'),
          h('span', { className: `${CN}__prBranchArrow`, 'aria-hidden': true }, '→'),
          h('span', { className: `${CN}__prBranch` }, detail.targetBranch || '—'),
        ),
        state.status === 'loading' && h('p', { className: `${CN}__status`, role: 'status' }, t('detailLoading')),
        state.status === 'error' && h('p', { className: `${CN}__error`, role: 'alert' }, state.error),
        h('div', { className: `${CN}__detailBody` },
          h('dl', { className: `${CN}__detailGrid` },
            h(DetailRow, { label: t('repository'), value: shortRepoName(detail.repositoryName || pr.repositoryName) }),
            h(DetailRow, { label: t('status'), value: stateBadge.label }),
            h(DetailRow, { label: t('prAuthor'), value: detail.author?.name }),
            h(DetailRow, { label: t('prReviewers'), value: displayNames(detail.reviewers) }),
            Array.isArray(detail.assignees) && detail.assignees.length > 0
              && h(DetailRow, { label: t('prAssignees'), value: displayNames(detail.assignees) }),
            labels.length > 0 && h(DetailRow, { label: t('labels'), value: displayNames(labels) }),
            diffStats && h(DetailRow, { label: t('prDiffStats'), value: diffStats }),
            typeof detail.commitsCount === 'number'
              && h(DetailRow, { label: t('prCommits'), value: String(detail.commitsCount) }),
            typeof detail.commentsCount === 'number'
              && h(DetailRow, { label: t('prComments'), value: String(detail.commentsCount) }),
            h(DetailRow, { label: t('createdAt'), value: formatDate(detail.gmtCreate) }),
            h(DetailRow, { label: t('updatedAt'), value: formatDate(detail.gmtModified) }),
            detail.mergedAt && h(DetailRow, { label: t('prMergedAt'), value: formatDate(detail.mergedAt) }),
          ),
          h('section', { className: `${CN}__descriptionSection`, 'aria-label': t('prDescription') },
            h('h4', null, t('prDescription')),
            h(MarkdownDescription, { t, detail }),
          ),
        ),
      )
    }

    function prConfirmActionMode(cloneState) {
      return cloneState.prActionMode === 'modify' ? 'modify' : 'review'
    }

    function prConfirmOrgId(pr, data, selectedOrganizationId) {
      return pr.organizationId || data?.selectedOrganizationId || selectedOrganizationId
    }

    function prConfirmBranches(detail, pr) {
      return {
        prBranch: detail?.sourceBranch || pr.sourceBranch || '',
        targetBranch: detail?.targetBranch || pr.targetBranch || '',
      }
    }

    function prConfirmModelSelection(modelCatalogState, sessionModel) {
      return resolveEffectiveModelSelection(
        modelCatalogState.status === 'ready' ? modelCatalogState.catalog : null,
        sessionModel,
      )
    }

    function buildPrConfirmSubmission({ cloneState, data, selectedOrganizationId, account, modelCatalogState, sessionModel }) {
      const pr = cloneState.pr
      const prActionMode = prConfirmActionMode(cloneState)
      return {
        pr,
        detail: cloneState.detail || null,
        prActionMode,
        workflowMode: prActionMode === 'modify' ? 'pr-modify' : 'pr-review',
        finalDraft: String(cloneState.promptDraft || '').trim(),
        workflowId: cloneState.workflowId || '',
        workflowStatus: cloneState.workflowStatus,
        promptSourcePath: cloneState.promptSourcePath || '',
        modelSelection: prConfirmModelSelection(modelCatalogState, sessionModel),
        accountId: account.id,
        platform: account.platform,
        orgId: prConfirmOrgId(pr, data, selectedOrganizationId),
        repoId: pr.repositoryId || pr.repositoryName || '',
        ...prConfirmBranches(cloneState.detail, pr),
      }
    }

    async function savePrDispatchOrder({ rpc, controller, submission }) {
      const prPreStatus = resolvePreDispatchStatus(submission.workflowStatus)
      const savedOrder = await callRpc(rpc, 'saveWorkflowOrder', {
        order: {
          ...(submission.workflowId ? { workflowId: submission.workflowId } : {}),
          mode: submission.workflowMode,
          status: prPreStatus,
          baseBranch: submission.targetBranch || 'origin/master',
          target: {
            kind: 'pr',
            platform: submission.platform,
            id: submission.pr.id,
            serialNumber: submission.pr.serialNumber || '',
            title: submission.detail?.title || submission.pr.title || '',
            url: submission.detail?.webUrl || submission.pr.webUrl || '',
          },
          workspace: { branch: submission.prBranch },
          prompt: {
            kind: 'pr-handle',
            rendered: submission.finalDraft,
            sourcePath: submission.promptSourcePath,
            confirmedAt: new Date().toISOString(),
          },
        },
        transitionReason: submission.prActionMode === 'modify' ? '人工确认 PR 修改代码派工单' : '人工确认 PR 纯评审派工单',
      }, controller.signal)
      return { savedOrder, prPreStatus }
    }

    async function cloneConfirmedPrRepo({ rpc, controller, submission, workflowId }) {
      return callRpc(rpc, 'cloneRepo', {
        accountId: submission.accountId,
        organizationId: submission.orgId,
        repositoryId: submission.repoId,
        branch: submission.prBranch,
        prActionMode: submission.prActionMode,
        ...(workflowId ? { workflowId } : {}),
      }, controller.signal)
    }

    function resumeConfirmedPrWorkspacePrompt({ finalizePrWorkspaceAndPrompt, controller, cloneState, submission, sendPrompt, promptText }) {
      void finalizePrWorkspaceAndPrompt({
        controller,
        pr: submission.pr,
        detail: submission.detail || null,
        baseDir: cloneState.baseDir || '',
        results: cloneState.results || [],
        workspaceId: cloneState.workspaceId,
        sendPrompt: Boolean(sendPrompt && promptText),
        promptText,
        modelSelection: submission.modelSelection,
      })
    }

    function showConfirmedPrCloneEmpty({ cloneControllerRef, controller, setCloneState, submission, result, resolvedWorkflowId }) {
      if (cloneControllerRef.current === controller) cloneControllerRef.current = null
      setCloneState({
        status: 'empty',
        pr: submission.pr,
        detail: submission.detail,
        prActionMode: submission.prActionMode,
        workflowId: resolvedWorkflowId,
        workflowStatus: '待派发',
        promptSourcePath: submission.promptSourcePath,
        baseDir: result?.baseDir || '',
        results: [],
        workspaceId: '',
        promptDraft: '',
        error: '',
        submitting: false,
      })
    }

    async function showConfirmedPrCloneFailure(params) {
      const { rpc, controller, t, cloneControllerRef, setCloneState, submission, result, results, failedRepos, resolvedWorkflowId } = params
      if (cloneControllerRef.current === controller) cloneControllerRef.current = null
      const failureMessage = failedRepos.map(item => String(item.error || '').trim()).filter(Boolean).join('\n')
        || t('clonePartialFailure')
      if (resolvedWorkflowId) {
        await callRpc(rpc, 'saveWorkflowOrder', {
          order: { workflowId: resolvedWorkflowId, mode: submission.workflowMode, status: '已阻塞' },
          transitionReason: `PR 环境准备阻塞：${failureMessage}`,
        }, controller.signal).catch(() => null)
      }
      setCloneState(previous => ({
        ...previous,
        status: 'confirm-prompt',
        submitting: false,
        workflowId: resolvedWorkflowId,
        workflowStatus: '已阻塞',
        baseDir: result?.baseDir || '',
        results,
        error: failureMessage,
      }))
    }

    async function openConfirmedPrWorkspaces({ workspaces, controller, readyRepos, baseDir = '' }) {
      if (controller.signal.aborted) return { aborted: true, primaryWorkspace: null }
      const primaryWorkspace = await openSharedSessionWorkspace(
        workspaces, baseDir, readyRepos[0]?.targetDir, controller.signal,
      )
      return { aborted: controller.signal.aborted, primaryWorkspace }
    }

    function activePrDispatchStatus(savedOrder, prPreStatus, prActionMode) {
      return resolveActiveDispatchStatus(
        savedOrder?.status || prPreStatus,
        prActionMode === 'modify' ? '研发中' : '待质量评审',
      )
    }

    function activePrDispatchWorkspace(readyRepos, prBranch) {
      return {
        path: readyRepos[0]?.targetDir || '',
        branch: readyRepos[0]?.branch || prBranch,
      }
    }

    function activePrDispatchReason(prActionMode) {
      return prActionMode === 'modify' ? 'PR 隔离修改会话已启动' : 'PR 只读评审会话已启动'
    }

    async function saveActivePrDispatchOrder({
      rpc,
      controller,
      submission,
      resolvedWorkflowId,
      savedOrder,
      prPreStatus,
      readyRepos,
      sendPrompt,
      promptText,
    }) {
      if (!sendPrompt || !promptText || !resolvedWorkflowId) return
      await callRpc(rpc, 'saveWorkflowOrder', {
        order: {
          workflowId: resolvedWorkflowId,
          mode: submission.workflowMode,
          status: activePrDispatchStatus(savedOrder, prPreStatus, submission.prActionMode),
          baseBranch: submission.targetBranch || 'origin/master',
          workspace: activePrDispatchWorkspace(readyRepos, submission.prBranch),
          prompt: {
            kind: 'pr-handle',
            rendered: submission.finalDraft,
            sourcePath: submission.promptSourcePath,
            confirmedAt: new Date().toISOString(),
          },
        },
        transitionReason: activePrDispatchReason(submission.prActionMode),
      }, controller.signal).catch(() => null)
    }

    async function showConfirmedPrWorkspaceFailure(params) {
      const { rpc, t, controller, cloneControllerRef, setCloneState, submission, result, results, promptText, resolvedWorkflowId, workspaceError } = params
      if (controller.signal.aborted) return
      if (cloneControllerRef.current === controller) cloneControllerRef.current = null
      const detailMsg = workspaceError instanceof Error ? workspaceError.message : String(workspaceError || '')
      await persistExistingWorkflowBlocked(
        rpc,
        resolvedWorkflowId,
        `PR 工作区或会话异常：${detailMsg}`,
      ).catch(() => null)
      setCloneState({
        status: 'done',
        pr: submission.pr,
        detail: submission.detail,
        prActionMode: submission.prActionMode,
        workflowId: resolvedWorkflowId,
        workflowStatus: '已阻塞',
        promptSourcePath: submission.promptSourcePath,
        baseDir: result?.baseDir || '',
        results,
        workspaceId: '',
        promptDraft: promptText,
        error: `${t('cloneWorkspaceError')} ${detailMsg}`.trim(),
        submitting: false,
      })
    }

    async function showConfirmedPrSubmissionFailure(params) {
      const { rpc, t, controller, cloneControllerRef, setCloneState, persistedWorkflowId, error } = params
      if (controller.signal.aborted) return
      if (cloneControllerRef.current === controller) cloneControllerRef.current = null
      const message = error?.code === 'host-not-loaded'
        ? t('hostNotLoaded')
        : (error.message || t('repoCloneError'))
      await persistExistingWorkflowBlocked(rpc, persistedWorkflowId, `PR 环境准备异常：${message}`).catch(() => null)
      setCloneState(previous => ({
        ...previous,
        status: 'confirm-prompt',
        submitting: false,
        workflowStatus: persistedWorkflowId ? '已阻塞' : previous.workflowStatus,
        error: message,
      }))
    }

    async function beginConfirmedPrSubmission({ rpc, controller, submission, progress }) {
      const { savedOrder, prPreStatus } = await savePrDispatchOrder({ rpc, controller, submission })
      if (controller.signal.aborted) return null
      const resolvedWorkflowId = savedOrder?.workflowId || submission.workflowId
      progress.workflowId = resolvedWorkflowId
      const result = await cloneConfirmedPrRepo({ rpc, controller, submission, workflowId: resolvedWorkflowId })
      if (controller.signal.aborted) return null
      return {
        savedOrder,
        prPreStatus,
        resolvedWorkflowId,
        result,
        results: Array.isArray(result?.results) ? result.results : [],
      }
    }

    async function runConfirmedPrWorktreeSession(params) {
      const { rpc, t, workspaces, finalizePrWorkspaceAndPrompt, controller, cloneControllerRef, setCloneState, submission, sendPrompt, promptText, resolvedWorkflowId, savedOrder, prPreStatus, result, results, readyRepos } = params
      setCloneState({
        status: 'opening-workspace',
        pr: submission.pr,
        detail: submission.detail,
        prActionMode: submission.prActionMode,
        workflowId: resolvedWorkflowId,
        workflowStatus: '待派发',
        promptSourcePath: submission.promptSourcePath,
        baseDir: result?.baseDir || '',
        results,
        workspaceId: '',
        promptDraft: promptText,
        error: '',
        submitting: false,
      })
      try {
        const opened = await openConfirmedPrWorkspaces({ workspaces, controller, readyRepos, baseDir: result?.baseDir || '' })
        if (opened.aborted) return
        await saveActivePrDispatchOrder({ rpc, controller, submission, resolvedWorkflowId, savedOrder, prPreStatus, readyRepos, sendPrompt, promptText })
        await finalizePrWorkspaceAndPrompt({
          controller,
          pr: submission.pr,
          detail: submission.detail || null,
          baseDir: result?.baseDir || '',
          results,
          workspaceId: opened.primaryWorkspace?.workspaceId || '',
          sendPrompt: Boolean(sendPrompt && promptText),
          promptText,
          modelSelection: submission.modelSelection,
        })
      } catch (workspaceError) {
        await showConfirmedPrWorkspaceFailure({ rpc, t, controller, cloneControllerRef, setCloneState, submission, result, results, promptText, resolvedWorkflowId, workspaceError })
      }
    }

    async function runConfirmedPrSubmission(params) {
      const { rpc, t, workspaces, finalizePrWorkspaceAndPrompt, controller, cloneControllerRef, setCloneState, submission, sendPrompt, promptText, progress } = params
      const begun = await beginConfirmedPrSubmission({ rpc, controller, submission, progress })
      if (!begun) return
      const { savedOrder, prPreStatus, resolvedWorkflowId, result, results } = begun
      if (result?.empty || results.length === 0) {
        showConfirmedPrCloneEmpty({ cloneControllerRef, controller, setCloneState, submission, result, resolvedWorkflowId })
        return
      }
      const readyRepos = results.filter(item => (item.status === 'cloned' || item.status === 'exists') && item.targetDir)
      const failedRepos = results.filter(item => item.status === 'failed')
      if (failedRepos.length > 0 || readyRepos.length === 0) {
        await showConfirmedPrCloneFailure({ rpc, controller, t, cloneControllerRef, setCloneState, submission, result, results, failedRepos, resolvedWorkflowId })
        return
      }
      await runConfirmedPrWorktreeSession({ rpc, t, workspaces, finalizePrWorkspaceAndPrompt, controller, cloneControllerRef, setCloneState, submission, sendPrompt, promptText, resolvedWorkflowId, savedOrder, prPreStatus, result, results, readyRepos })
    }

    function PullRequestWorkbench({ t, rpc, workspaces, uiWorkspace, sessionRemote, autoPrompt, account, accountTools }) {
      const [organizationId, setOrganizationId] = React.useState('')
      const [repositoryId, setRepositoryId] = React.useState('all')
      const [prState, setPrState] = React.useState('all')
      const [searchInput, setSearchInput] = React.useState('')
      const [searchQuery, setSearchQuery] = React.useState('')
      const [reload, setReload] = React.useState(0)
      const [selectedPrId, setSelectedPrId] = React.useState(null)
      const [state, setState] = React.useState({
        status: 'loading',
        data: null,
        error: '',
        loadingMore: false,
        loadMoreError: '',
      })
      const [cloneState, setCloneState] = React.useState({
        status: 'idle',
        pr: null,
        baseDir: '',
        results: [],
        error: '',
      })
      const [sessionModel, setSessionModel] = React.useState(null)
      const modelCatalogState = useSessionModelCatalog(sessionRemote, cloneState.status === 'confirm-prompt')
      const sentinelRef = React.useRef(null)
      const loadMoreControllerRef = React.useRef(null)
      const cloneControllerRef = React.useRef(null)
      const handingOffRef = React.useRef(false)
      const loadingMoreRef = React.useRef(false)
      const queryKeyRef = React.useRef('')
      const isGitHub = account.platform === 'github'
      const isSupportedPlatform = SUPPORTED_ISSUE_PLATFORMS.has(account.platform)
      const canLoad = isSupportedPlatform && Boolean(rpc)
      const canLaunchSkillSession = canLaunchSessionPrompt(sessionRemote, uiWorkspace)

      React.useEffect(() => {
        const trimmed = searchInput.trim()
        if (trimmed === searchQuery) return
        if (typeof setTimeout !== 'function') {
          setSearchQuery(trimmed)
          return
        }
        const timer = setTimeout(() => {
          setSearchQuery(trimmed)
        }, 300)
        return () => clearTimeout(timer)
      }, [searchInput, searchQuery])

      React.useEffect(() => {
        if (!canLoad) return
        const queryKey = `${account.id}\0${organizationId}\0${repositoryId}\0${prState}\0${searchQuery}\0${reload}`
        queryKeyRef.current = queryKey
        loadMoreControllerRef.current?.abort()
        loadMoreControllerRef.current = null
        loadingMoreRef.current = false
        const controller = new AbortController()
        setSelectedPrId(null)
        setState(previous => ({
          status: 'loading',
          data: previous.data,
          error: '',
          loadingMore: false,
          loadMoreError: '',
        }))
        void callRpc(rpc, 'listPrs', {
          accountId: account.id,
          organizationId,
          repositoryId,
          state: prState,
          search: searchQuery,
          page: 1,
          pageSize: WORKITEM_PAGE_SIZE,
        }, controller.signal).then(data => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          const loadedItems = data?.items ?? []
          setSelectedPrId(loadedItems[0]?.id ?? null)
          setState({ status: 'ready', data, error: '', loadingMore: false, loadMoreError: '' })
        }).catch(error => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error.message || t('prUnavailable'))
          setState(previous => ({
            status: 'error',
            data: previous.data,
            error: message,
            loadingMore: false,
            loadMoreError: '',
          }))
        })
        return () => {
          controller.abort()
          loadMoreControllerRef.current?.abort()
          loadMoreControllerRef.current = null
          loadingMoreRef.current = false
        }
      }, [rpc, account.id, account.platform, canLoad, organizationId, repositoryId, prState, searchQuery, reload, t])

      const data = state.data
      const loading = state.status === 'loading'
      const loadingMore = Boolean(state.loadingMore)
      const loadMoreError = state.loadMoreError || ''
      const organizations = data?.organizations ?? []
      const repositories = data?.repositories ?? []
      const items = data?.items ?? []
      const hasMore = Boolean(data?.hasMore && data?.nextPage)
      const selectedOrganizationId = organizationId || data?.selectedOrganizationId || (isGitHub ? 'all' : '')
      const selectedRepositoryId = repositoryId || data?.selectedRepositoryId || 'all'
      const activePr = items.find(item => item.id === selectedPrId) ?? items[0] ?? null
      const effectiveTotalCount = !hasMore
        ? items.length
        : (typeof data?.totalCount === 'number' ? data.totalCount : null)

      const loadMore = React.useCallback(() => {
        if (!canLoad || state.status !== 'ready' || loadingMoreRef.current) return
        const nextPage = state.data?.nextPage
        if (!state.data?.hasMore || !nextPage) return
        const queryKey = queryKeyRef.current
        loadingMoreRef.current = true
        loadMoreControllerRef.current?.abort()
        const controller = new AbortController()
        loadMoreControllerRef.current = controller
        setState(previous => ({ ...previous, loadingMore: true, loadMoreError: '' }))
        void callRpc(rpc, 'listPrs', {
          accountId: account.id,
          organizationId: selectedOrganizationId,
          repositoryId: selectedRepositoryId,
          state: prState,
          search: searchQuery,
          page: nextPage,
          pageSize: WORKITEM_PAGE_SIZE,
        }, controller.signal).then(nextData => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          loadingMoreRef.current = false
          if (loadMoreControllerRef.current === controller) loadMoreControllerRef.current = null
          const nextHasMore = Boolean(nextData?.hasMore && nextData?.nextPage)
          setState(previous => {
            const prevData = previous.data || {}
            const mergedItems = mergeRepoItems(prevData.items ?? [], nextData?.items ?? [])
            return {
              ...previous,
              loadingMore: false,
              loadMoreError: '',
              data: {
                ...prevData,
                ...nextData,
                organizations: nextData?.organizations?.length ? nextData.organizations : (prevData.organizations ?? []),
                repositories: nextData?.repositories?.length ? nextData.repositories : (prevData.repositories ?? []),
                items: mergedItems,
                totalCount: typeof nextData?.totalCount === 'number'
                  ? nextData.totalCount
                  : (!nextHasMore ? mergedItems.length : (prevData.totalCount ?? null)),
                hasMore: nextHasMore,
                nextPage: nextData?.nextPage ?? null,
                truncated: Boolean(prevData.truncated || nextData?.truncated),
              },
            }
          })
        }).catch(error => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          loadingMoreRef.current = false
          if (loadMoreControllerRef.current === controller) loadMoreControllerRef.current = null
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error.message || t('loadMorePrsError'))
          setState(previous => ({ ...previous, loadingMore: false, loadMoreError: message }))
        })
      }, [canLoad, state.status, state.data, rpc, account.id, selectedOrganizationId, selectedRepositoryId, prState, searchQuery, t])

      React.useEffect(() => {
        if (!hasMore || loading || loadingMore || loadMoreError) return
        const sentinel = sentinelRef.current
        if (!sentinel) return
        const scrollRoot = sentinel.closest?.(`.${CN}__listScroll`)
          ?? sentinel.closest?.(`.${CN}__page`)
          ?? null
        const useScrollRoot = Boolean(scrollRoot && scrollRoot.scrollHeight > scrollRoot.clientHeight)
        const checkPosition = () => {
          if (loadingMoreRef.current) return
          const rect = sentinel.getBoundingClientRect()
          const activeScrollRoot = scrollRoot && scrollRoot.scrollHeight > scrollRoot.clientHeight ? scrollRoot : null
          const viewportBottom = activeScrollRoot
            ? activeScrollRoot.getBoundingClientRect().bottom
            : (typeof window !== 'undefined' ? window.innerHeight : 0)
          if (rect.top <= viewportBottom + 160) {
            loadMore()
          }
        }

        let observer = null
        if (typeof IntersectionObserver === 'function') {
          observer = new IntersectionObserver((entries) => {
            if (entries.some(entry => entry.isIntersecting)) {
              loadMore()
            }
          }, {
            root: useScrollRoot ? scrollRoot : null,
            rootMargin: '160px 0px',
          })
          observer.observe(sentinel)
        }

        scrollRoot?.addEventListener('scroll', checkPosition, { passive: true })
        if (typeof window !== 'undefined') {
          window.addEventListener('scroll', checkPosition, { passive: true })
        }
        return () => {
          observer?.disconnect()
          scrollRoot?.removeEventListener('scroll', checkPosition)
          if (typeof window !== 'undefined') {
            window.removeEventListener('scroll', checkPosition)
          }
        }
      }, [hasMore, loading, loadingMore, loadMoreError, loadMore])

      const finalizePrWorkspaceAndPrompt = React.useCallback(async ({
        controller, pr, detail = null, baseDir, results, workspaceId, sendPrompt, promptText, modelSelection = null,
      }) => {
        const sessionTitle = dispatchSessionTitle({
          serialNumber: detail?.serialNumber || pr?.serialNumber || '',
          title: detail?.title || pr?.title || '',
          id: pr?.id || '',
        })
        const hasConnectAndOpen = Boolean(
          sendPrompt
          && workspaceId
          && canLaunchSkillSession
          && uiWorkspace
          && typeof uiWorkspace.connectWorkspace === 'function'
          && typeof uiWorkspace.openSession === 'function',
        )
        setCloneState({
          status: hasConnectAndOpen ? 'starting-agent' : 'opening-workspace',
          pr,
          baseDir,
          results,
          workspaceId,
          promptDraft: promptText,
          error: '',
        })
        try {
          if (hasConnectAndOpen) {
            const sessionId = await uiWorkspace.connectWorkspace(workspaceId)
            if (!sessionId) throw new Error('uiWorkspace.connectWorkspace returned no sessionId')
            if (controller.signal.aborted) return
            try {
              await launchTaskSkillSession(sessionRemote, uiWorkspace, {
                workspaceId,
                sessionId,
                prompt: promptText,
                modelSelection,
                title: sessionTitle,
              })
            } catch (skillError) {
              if (controller.signal.aborted) return
              if (cloneControllerRef.current === controller) cloneControllerRef.current = null
              const skillMsg = skillError instanceof Error ? skillError.message : String(skillError || '')
              setCloneState({
                status: 'done',
                pr,
                baseDir,
                results,
                error: `${t('skillKickoffError')} ${skillMsg}`.trim(),
              })
              return
            }
            if (controller.signal.aborted) return
            handingOffRef.current = true
            try {
              await uiWorkspace.openSession(sessionId)
            } finally {
              handingOffRef.current = false
            }
            if (controller.signal.aborted) return
            if (cloneControllerRef.current === controller) cloneControllerRef.current = null
            setCloneState({
              status: 'idle',
              pr: null,
              baseDir: '',
              results: [],
              error: '',
            })
            return
          }

          let openedSessionId = ''
          if (workspaceId) {
            // Opening a workspace closes this panel and unmounts this component;
            // keep the handoff controller alive so the follow-up prompt still sends.
            handingOffRef.current = true
            try {
              await uiWorkspace.openWorkspace(workspaceId, (sid) => {
                if (typeof sid === 'string' && sid) openedSessionId = sid
              })
            } finally {
              handingOffRef.current = false
            }
          }
          if (controller.signal.aborted) return
          if (!sendPrompt && modelSelection && openedSessionId && canSelectSessionModel(sessionRemote)) {
            // The user only opens the workspace, but the picked model should still
            // apply to the session it lands on. Best-effort: the workspace is open.
            try {
              remoteValue(await sessionRemote.selectModel({
                sessionId: openedSessionId,
                provider: modelSelection.provider,
                model: modelSelection.model,
                ...(modelSelection.reasoningEffort ? { reasoningEffort: modelSelection.reasoningEffort } : {}),
              }))
            } catch (_error) { /* Best-effort model selection after the workspace opened. */ }
          }
          if (sendPrompt && workspaceId) {
            if (!canLaunchSkillSession) {
              if (cloneControllerRef.current === controller) cloneControllerRef.current = null
              setCloneState({
                status: 'done',
                pr,
                baseDir,
                results,
                error: t('sessionUnavailable'),
              })
              return
            }
            setCloneState({
              status: 'starting-agent',
              pr,
              baseDir,
              results,
              error: '',
            })
            try {
              await launchTaskSkillSession(sessionRemote, uiWorkspace, {
                workspaceId,
                sessionId: openedSessionId,
                prompt: promptText,
                modelSelection,
                title: sessionTitle,
              })
            } catch (skillError) {
              if (controller.signal.aborted) return
              if (cloneControllerRef.current === controller) cloneControllerRef.current = null
              const skillMsg = skillError instanceof Error ? skillError.message : String(skillError || '')
              setCloneState({
                status: 'done',
                pr,
                baseDir,
                results,
                error: `${t('skillKickoffError')} ${skillMsg}`.trim(),
              })
              return
            }
          }
          if (controller.signal.aborted) return
          if (cloneControllerRef.current === controller) cloneControllerRef.current = null
          setCloneState({
            status: 'idle',
            pr: null,
            baseDir: '',
            results: [],
            error: '',
          })
        } catch (workspaceError) {
          if (controller.signal.aborted) return
          if (cloneControllerRef.current === controller) cloneControllerRef.current = null
          const detailMsg = workspaceError instanceof Error ? workspaceError.message : String(workspaceError || '')
          setCloneState({
            status: 'done',
            pr,
            baseDir,
            results,
            error: `${t('cloneWorkspaceError')} ${detailMsg}`.trim(),
          })
        }
      }, [canLaunchSkillSession, sessionRemote, uiWorkspace, t])

      const startHandlePr = React.useCallback((pr) => {
        if (!canLoad || !pr?.id) return
        const orgId = pr.organizationId || data?.selectedOrganizationId || selectedOrganizationId
        const repoId = pr.repositoryId || pr.repositoryName || ''
        const promptConfig = normalizeAutoPromptConfig(autoPrompt)
        const canOpenWorkspaceEnv = Boolean(
          workspaces
          && typeof workspaces.create === 'function'
          && uiWorkspace
          && typeof uiWorkspace.openWorkspace === 'function',
        )
        cloneControllerRef.current?.abort()
        const controller = new AbortController()
        cloneControllerRef.current = controller
        setSessionModel(null)
        if (!repoId) {
          setCloneState({
            status: 'empty',
            pr,
            detail: null,
            prActionMode: 'review',
            workflowId: '',
            workflowStatus: '待派发',
            promptSourcePath: '',
            baseDir: '',
            results: [],
            workspaceId: '',
            promptDraft: '',
            error: '',
            submitting: false,
          })
          return
        }

        // Confirm-first mode: fetch PR detail and render from live truth-source BEFORE
        // preparing any worktree so the owner can choose review vs modify mode safely.
        if (promptConfig.enabled && promptConfig.confirmBeforeSend && canLaunchSkillSession && canOpenWorkspaceEnv) {
          setCloneState({
            status: 'preparing-prompt',
            pr,
            detail: null,
            prActionMode: 'review',
            workflowId: '',
            workflowStatus: '待派发',
            promptSourcePath: '',
            baseDir: '',
            results: [],
            workspaceId: '',
            promptDraft: '',
            error: '',
            submitting: false,
          })
          void (async () => {
            const detail = await callRpc(rpc, 'prDetail', {
              accountId: account.id,
              organizationId: orgId,
              pullRequestId: pr.id,
            }, controller.signal).catch(() => null)
            if (controller.signal.aborted) return
            try {
              const rendered = await callRpc(rpc, 'renderPrompt', {
                accountId: account.id,
                platform: account.platform,
                kind: 'pr-handle',
                variant: 'dsh',
                mode: 'pr-review',
                prActionMode: 'review',
                baseBranch: detail?.targetBranch || pr.targetBranch || '',
                worktreeBranch: detail?.sourceBranch || pr.sourceBranch || '',
                pr,
                detail,
                autoPrompt: promptConfig,
                validateGate: false,
              }, controller.signal)
              if (controller.signal.aborted) return
              if (cloneControllerRef.current === controller) cloneControllerRef.current = null
              setCloneState({
                status: 'confirm-prompt',
                pr,
                detail,
                prActionMode: 'review',
                workflowId: rendered?.workflowId || '',
                workflowStatus: rendered?.status || '待派发',
                promptSourcePath: rendered?.sourcePath || '',
                baseDir: '',
                results: [],
                workspaceId: '',
                promptDraft: rendered?.rendered || rendered?.prompt || '',
                error: '',
                submitting: false,
              })
            } catch (renderError) {
              if (controller.signal.aborted) return
              if (cloneControllerRef.current === controller) cloneControllerRef.current = null
              const message = renderError?.code === 'host-not-loaded'
                ? t('hostNotLoaded')
                : (renderError?.message || t('workflowPromptSourceError'))
              setCloneState({
                status: 'error',
                pr,
                detail,
                prActionMode: 'review',
                workflowId: '',
                workflowStatus: '已阻塞',
                promptSourcePath: '',
                baseDir: '',
                results: [],
                workspaceId: '',
                promptDraft: '',
                error: message,
                submitting: false,
              })
            }
          })()
          return
        }

        setCloneState({
          status: 'loading',
          pr,
          detail: null,
          prActionMode: 'review',
          workflowId: '',
          workflowStatus: '待派发',
          promptSourcePath: '',
          baseDir: '',
          results: [],
          workspaceId: '',
          promptDraft: '',
          error: '',
          submitting: false,
        })
        void (async () => {
          const detail = await callRpc(rpc, 'prDetail', {
            accountId: account.id,
            organizationId: orgId,
            pullRequestId: pr.id,
          }, controller.signal).catch(() => null)
          if (controller.signal.aborted) return
          const prBranch = detail?.sourceBranch || pr.sourceBranch || ''
          const targetBranch = detail?.targetBranch || pr.targetBranch || ''
          let promptText = ''
          let workflowId = ''
          let promptSourcePath = ''
          if (promptConfig.enabled) {
            const rendered = await callRpc(rpc, 'renderPrompt', {
              accountId: account.id,
              platform: account.platform,
              kind: 'pr-handle',
                variant: 'dsh',
              mode: 'pr-review',
              prActionMode: 'review',
              baseBranch: targetBranch,
              worktreeBranch: prBranch,
              pr,
              detail,
              autoPrompt: promptConfig,
              validateGate: false,
            }, controller.signal)
            if (controller.signal.aborted) return
            promptText = String(rendered?.rendered || rendered?.prompt || '').trim()
            workflowId = rendered?.workflowId || ''
            promptSourcePath = rendered?.sourcePath || ''
            const prPreStatus = resolvePreDispatchStatus(rendered?.status)
            await callRpc(rpc, 'saveWorkflowOrder', {
              order: {
                workflowId,
                mode: 'pr-review',
                status: prPreStatus,
                baseBranch: targetBranch || 'origin/master',
                target: {
                  kind: 'pr',
                  platform: account.platform,
                  id: pr.id,
                  serialNumber: pr.serialNumber || '',
                  title: detail?.title || pr.title || '',
                  url: detail?.webUrl || pr.webUrl || '',
                },
                workspace: { branch: prBranch },
                prompt: {
                  kind: 'pr-handle',
                  rendered: promptText,
                  sourcePath: promptSourcePath,
                  confirmedAt: new Date().toISOString(),
                },
              },
              transitionReason: 'PR 处理派工单落盘',
            }, controller.signal)
            if (controller.signal.aborted) return
          }

          const result = await callRpc(rpc, 'cloneRepo', {
            accountId: account.id,
            organizationId: orgId,
            repositoryId: repoId,
            branch: prBranch,
            prActionMode: 'review',
            ...(workflowId ? { workflowId } : {}),
          }, controller.signal)
          if (controller.signal.aborted) return
          const results = Array.isArray(result?.results) ? result.results : []
          if (result?.empty || results.length === 0) {
            if (cloneControllerRef.current === controller) cloneControllerRef.current = null
            setCloneState({
              status: 'empty',
              pr,
              detail,
              prActionMode: 'review',
              workflowId,
              workflowStatus: '待派发',
              promptSourcePath,
              baseDir: result?.baseDir || '',
              results: [],
              workspaceId: '',
              promptDraft: '',
              error: '',
              submitting: false,
            })
            return
          }

          const readyRepos = results.filter(
            item => (item.status === 'cloned' || item.status === 'exists') && item.targetDir,
          )
          const hasFailure = results.some(item => item.status === 'failed')
          const canOpenWorkspace = Boolean(!hasFailure && readyRepos.length > 0 && canOpenWorkspaceEnv)

          if (canOpenWorkspace) {
            setCloneState({
              status: 'opening-workspace',
              pr,
              detail,
              prActionMode: 'review',
              workflowId,
              workflowStatus: '待派发',
              promptSourcePath,
              baseDir: result?.baseDir || '',
              results,
              workspaceId: '',
              promptDraft: promptText,
              error: '',
              submitting: false,
            })
            try {
              const primaryWorkspace = await openSharedSessionWorkspace(
                workspaces, result?.baseDir, readyRepos[0]?.targetDir, controller.signal,
              )
              if (controller.signal.aborted) return
              const shouldAutoPrompt = Boolean(primaryWorkspace?.workspaceId && promptConfig.enabled && promptText)
              if (shouldAutoPrompt && workflowId) {
                await callRpc(rpc, 'saveWorkflowOrder', {
                  order: {
                    workflowId,
                    mode: 'pr-review',
                    status: '待质量评审',
                    baseBranch: targetBranch || 'origin/master',
                    workspace: { path: readyRepos[0]?.targetDir || '', branch: readyRepos[0]?.branch || prBranch },
                    prompt: {
                      kind: 'pr-handle',
                      rendered: promptText,
                      sourcePath: promptSourcePath,
                      confirmedAt: new Date().toISOString(),
                    },
                  },
                  transitionReason: 'PR 纯评审会话已启动',
                }, controller.signal).catch(() => null)
              }
              await finalizePrWorkspaceAndPrompt({
                controller,
                pr,
                detail,
                baseDir: result?.baseDir || '',
                results,
                workspaceId: primaryWorkspace?.workspaceId || '',
                sendPrompt: shouldAutoPrompt,
                promptText,
                modelSelection: resolveEffectiveModelSelection(
                  modelCatalogState.status === 'ready' ? modelCatalogState.catalog : null,
                  sessionModel,
                ),
              })
              return
            } catch (workspaceError) {
              if (controller.signal.aborted) return
              if (cloneControllerRef.current === controller) cloneControllerRef.current = null
              const detailMsg = workspaceError instanceof Error ? workspaceError.message : String(workspaceError || '')
              await persistExistingWorkflowBlocked(
                rpc,
                workflowId,
                `PR 工作区或会话异常：${detailMsg}`,
              ).catch(() => null)
              setCloneState({
                status: 'done',
                pr,
                detail,
                prActionMode: 'review',
                workflowId,
                workflowStatus: '已阻塞',
                promptSourcePath,
                baseDir: result?.baseDir || '',
                results,
                workspaceId: '',
                promptDraft: '',
                error: `${t('cloneWorkspaceError')} ${detailMsg}`.trim(),
                submitting: false,
              })
              return
            }
          }

          if (cloneControllerRef.current === controller) cloneControllerRef.current = null
          setCloneState({
            status: 'done',
            pr,
            detail,
            prActionMode: 'review',
            workflowId,
            workflowStatus: hasFailure ? '已阻塞' : '待派发',
            promptSourcePath,
            baseDir: result?.baseDir || '',
            results,
            workspaceId: '',
            promptDraft: '',
            error: '',
            submitting: false,
          })
        })().catch(async (error) => {
          if (controller.signal.aborted) return
          if (cloneControllerRef.current === controller) cloneControllerRef.current = null
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error.message || t('repoCloneError'))
          await persistExistingWorkflowBlocked(rpc, workflowId, `PR 环境准备异常：${message}`).catch(() => null)
          setCloneState({
            status: 'error',
            pr,
            detail: null,
            prActionMode: 'review',
            workflowId: '',
            workflowStatus: '已阻塞',
            promptSourcePath: '',
            baseDir: '',
            results: [],
            workspaceId: '',
            promptDraft: '',
            error: message,
            submitting: false,
          })
        })
      }, [canLoad, canLaunchSkillSession, autoPrompt, finalizePrWorkspaceAndPrompt, modelCatalogState, sessionModel, data?.selectedOrganizationId, selectedOrganizationId, rpc, workspaces, uiWorkspace, account.id, account.platform, t])

      const submitConfirmedPrPrompt = React.useCallback((sendPrompt) => {
        if (cloneState.status !== 'confirm-prompt' || cloneState.submitting || !cloneState.pr?.id) return
        const submission = buildPrConfirmSubmission({
          cloneState,
          data,
          selectedOrganizationId,
          account,
          modelCatalogState,
          sessionModel,
        })
        const promptText = sendPrompt ? submission.finalDraft : ''
        cloneControllerRef.current?.abort()
        const controller = new AbortController()
        cloneControllerRef.current = controller

        if (cloneState.workspaceId) {
          resumeConfirmedPrWorkspacePrompt({ finalizePrWorkspaceAndPrompt, controller, cloneState, submission, sendPrompt, promptText })
          return
        }

        setCloneState(previous => (previous.status === 'confirm-prompt'
          ? { ...previous, submitting: true, error: '' }
          : previous))

        const progress = { workflowId: submission.workflowId }
        void runConfirmedPrSubmission({
          rpc,
          t,
          workspaces,
          finalizePrWorkspaceAndPrompt,
          controller,
          cloneControllerRef,
          setCloneState,
          submission,
          sendPrompt,
          promptText,
          progress,
        }).catch(error => showConfirmedPrSubmissionFailure({
          rpc,
          t,
          controller,
          cloneControllerRef,
          setCloneState,
          persistedWorkflowId: progress.workflowId,
          error,
        }))
      }, [cloneState, finalizePrWorkspaceAndPrompt, modelCatalogState, sessionModel, data?.selectedOrganizationId, selectedOrganizationId, rpc, workspaces, account.id, account.platform, t])

      const confirmSendPrPrompt = React.useCallback(() => {
        submitConfirmedPrPrompt(true)
      }, [submitConfirmedPrPrompt])

      const skipSendPrPrompt = React.useCallback(() => {
        submitConfirmedPrPrompt(false)
      }, [submitConfirmedPrPrompt])

      const updatePrActionMode = React.useCallback((nextMode) => {
        const normalized = nextMode === 'modify' ? 'modify' : 'review'
        if (cloneState.status !== 'confirm-prompt' || cloneState.submitting) return
        const snapshot = { ...cloneState, prActionMode: normalized, error: '' }
        setCloneState(snapshot)
        if (!snapshot.pr || !rpc) return
        const promptConfig = normalizeAutoPromptConfig(autoPrompt)
        const pr = snapshot.pr
        const detail = snapshot.detail || null
        void callRpc(rpc, 'renderPrompt', {
          accountId: account.id,
          platform: account.platform,
          kind: 'pr-handle',
                variant: 'dsh',
          mode: normalized === 'modify' ? 'pr-modify' : 'pr-review',
          prActionMode: normalized,
          baseBranch: detail?.targetBranch || pr.targetBranch || '',
          worktreeBranch: detail?.sourceBranch || pr.sourceBranch || '',
          pr,
          detail,
          autoPrompt: promptConfig,
          ...(snapshot.workflowId ? { workflowId: snapshot.workflowId } : {}),
          validateGate: false,
        }).then((rendered) => {
          setCloneState(previous => (previous.status === 'confirm-prompt' && !previous.submitting && previous.prActionMode === normalized
            ? {
                ...previous,
                promptDraft: rendered?.rendered || rendered?.prompt || previous.promptDraft,
                workflowId: rendered?.workflowId || previous.workflowId,
                promptSourcePath: rendered?.sourcePath || previous.promptSourcePath,
              }
            : previous))
        }).catch((err) => {
          setCloneState(previous => (previous.status === 'confirm-prompt' && !previous.submitting
            ? { ...previous, error: err?.message || t('workflowPromptSourceError') }
            : previous))
        })
      }, [cloneState, rpc, autoPrompt, account.id, account.platform, t])

      const updatePrPromptDraft = React.useCallback((nextText) => {
        setCloneState(previous => (previous.status === 'confirm-prompt' && !previous.submitting
          ? { ...previous, promptDraft: nextText }
          : previous))
      }, [])

      const closeCloneModal = React.useCallback(() => {
        handingOffRef.current = false
        cloneControllerRef.current?.abort()
        cloneControllerRef.current = null
        setSessionModel(null)
        setCloneState({
          status: 'idle',
          pr: null,
          detail: null,
          prActionMode: 'review',
          workflowId: '',
          workflowStatus: '待派发',
          promptSourcePath: '',
          baseDir: '',
          results: [],
          workspaceId: '',
          promptDraft: '',
          error: '',
          submitting: false,
        })
      }, [])

      React.useEffect(() => () => {
        if (!handingOffRef.current) {
          cloneControllerRef.current?.abort()
        }
        cloneControllerRef.current = null
      }, [])

      if (!isSupportedPlatform) {
        return h('section', { className: `${CN}__issues` },
          accountTools && h('div', { className: `${CN}__issueToolbar` },
            h('div', { className: `${CN}__issueToolbarLeft` }, accountTools),
          ),
          h('div', { className: `${CN}__issueUnsupported` },
            h('h2', null, t('unsupportedPrs')),
            h('p', null, t('unsupportedPrsDescription')),
          ),
        )
      }
      if (!rpc) {
        return h('section', { className: `${CN}__issues` },
          accountTools && h('div', { className: `${CN}__issueToolbar` },
            h('div', { className: `${CN}__issueToolbarLeft` }, accountTools),
          ),
          h('p', { className: `${CN}__error`, role: 'alert' }, t('prUnavailable')),
        )
      }

      const orgOptions = isGitHub
        ? [
            { value: 'all', label: t('allOwners') },
            ...organizations.map(item => ({ value: item.id, label: item.name })),
          ]
        : organizations.map(item => ({ value: item.id, label: item.name }))
      const repoOptions = [
        { value: 'all', label: t('allRepositories') },
        ...repositories.map(item => ({ value: item.id, label: shortRepoName(item.name) })),
      ]
      const stateOptions = [
        { value: 'all', label: t('prStateAll') },
        { value: 'open', label: t('prStateOpen') },
        { value: 'merged', label: t('prStateMerged') },
        { value: 'closed', label: t('prStateClosed') },
      ]
      const summaryText = formatTotalSummary(t, {
        loadedCount: items.length,
        hasMore,
        totalCount: effectiveTotalCount,
        countStatus: 'idle',
        countTruncated: Boolean(data?.truncated),
        unitLabel: t('prCount'),
      })

      return h('section', {
        className: `${CN}__issues`,
        'aria-label': isGitHub ? t('githubPrs') : t('prs'),
        'aria-busy': loading || loadingMore,
      },
      h('div', { className: `${CN}__issueToolbar` },
        h('div', { className: `${CN}__issueToolbarLeft` }, accountTools),
        h('div', { className: `${CN}__issueToolbarRight` },
          data && h(NativeSelect, {
            className: `${CN}__filterSelect`,
            value: selectedOrganizationId,
            options: orgOptions,
            disabled: loading || orgOptions.length === 0 || (isGitHub && organizations.length === 0),
            ariaLabel: isGitHub ? t('owner') : t('organization'),
            placeholder: isGitHub ? t('allOwners') : t('organization'),
            onChange: nextOrg => { setOrganizationId(nextOrg); setRepositoryId('all') },
          }),
          data && h(FilterableSelect, {
            className: `${CN}__filterSelect`,
            value: selectedRepositoryId,
            options: repoOptions,
            disabled: loading || repositories.length === 0,
            ariaLabel: t('repository'),
            placeholder: t('allRepositories'),
            searchPlaceholder: t('repoSearchPlaceholder'),
            emptyText: t('noRepos'),
            onChange: nextRepo => setRepositoryId(nextRepo),
          }),
          h(NativeSelect, {
            className: `${CN}__prStateSelect`,
            value: prState,
            options: stateOptions,
            disabled: loading,
            ariaLabel: t('prState'),
            onChange: nextState => setPrState(nextState),
          }),
          h('input', {
            type: 'search',
            className: `${CN}__searchInput`,
            value: searchInput,
            placeholder: t('prSearchPlaceholder'),
            'aria-label': t('prSearchPlaceholder'),
            onChange: event => setSearchInput(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                setSearchQuery(searchInput.trim())
              }
            },
          }),
          h('button', {
            type: 'button',
            className: `${CN}__button`,
            disabled: loading,
            onClick: () => setReload(value => value + 1),
          }, h(RefreshIcon), loading ? t('refreshing') : t('refresh')),
        ),
      ),
      loading && h('p', { className: `${CN}__status`, role: 'status' }, isGitHub ? t('githubPrsLoading') : t('prsLoading')),
      state.status === 'error' && h('div', { className: `${CN}__issueError`, role: 'alert' },
        h('p', { className: `${CN}__error` }, state.error),
        h('button', { type: 'button', className: `${CN}__button`, onClick: () => setReload(value => value + 1) }, t('retry')),
      ),
      !isGitHub && data && !loading && organizations.length === 0 && h('p', { className: `${CN}__status` }, t('noOrganizations')),
      data?.truncated && h('p', { className: `${CN}__warning`, role: 'status' }, t('prTruncated')),
      data && !loading && items.length === 0 && (isGitHub || organizations.length > 0) && h('div', { className: `${CN}__issueEmpty` },
        h('h3', null, t('noPrs')),
        h('p', null, isGitHub ? t('noGithubPrsDescription') : t('noPrsDescription')),
      ),
      items.length > 0 && h('div', { className: `${CN}__split` },
        h('div', { className: `${CN}__listPane` },
          h('div', { className: `${CN}__listHeader` },
            h('span', { className: `${CN}__issueSummary` }, summaryText),
          ),
          h('div', { className: `${CN}__listScroll` },
            items.map(pr =>
              h(PullRequestListItem, {
                key: pr.id,
                t,
                pr,
                selected: activePr?.id === pr.id,
                cloning: (cloneState.status === 'preparing-prompt'
                  || cloneState.status === 'loading'
                  || cloneState.status === 'opening-workspace'
                  || cloneState.status === 'starting-agent'
                  || Boolean(cloneState.submitting))
                  && cloneState.pr?.id === pr.id,
                onSelect: () => setSelectedPrId(pr.id),
                onStart: startHandlePr,
              })),
            !loading && hasMore && h('div', {
              ref: sentinelRef, className: `${CN}__loadMoreSentinel`, 'aria-hidden': true,
            }),
            !loading && loadingMore && h('p', {
              className: `${CN}__status ${CN}__loadMoreStatus`, role: 'status',
            }, t('loadingMorePrs')),
            !loading && !loadingMore && loadMoreError && h('div', {
              className: `${CN}__issueError ${CN}__loadMoreError`, role: 'alert',
            },
            h('p', { className: `${CN}__error` }, loadMoreError),
            h('button', { type: 'button', className: `${CN}__button`, onClick: loadMore }, t('retry'))),
            !loading && !loadingMore && !loadMoreError && hasMore && h('div', {
              className: `${CN}__loadMoreRow`,
            }, h('button', { type: 'button', className: `${CN}__button`, onClick: loadMore }, t('loadMore'))),
            !loading && !loadingMore && !loadMoreError && !hasMore && h('p', {
              className: `${CN}__loadMoreEnd`,
            }, t('noMorePrs')),
          ),
        ),
        h('div', { className: `${CN}__detailPane` },
          h(PullRequestDetailPane, {
            t,
            rpc,
            platform: account.platform,
            accountId: account.id,
            organizationId: activePr?.organizationId || data?.selectedOrganizationId || selectedOrganizationId,
            pr: activePr,
          }),
        ),
      ),
      h(PrStartModal, {
        t,
        platform: account.platform,
        cloneState,
        onClose: closeCloneModal,
        onRetry: () => startHandlePr(cloneState.pr),
        onPromptDraftChange: updatePrPromptDraft,
        onPrActionModeChange: updatePrActionMode,
        onConfirmSend: confirmSendPrPrompt,
        onSkipSend: skipSendPrPrompt,
        modelCatalogState,
        sessionModel,
        onSessionModelChange: setSessionModel,
      }))
    }
