// Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    function DetailRow({ label, value }) {
      return h('div', { className: `${CN}__detailRow` },
        h('dt', null, label),
        h('dd', null, value || '—'),
      )
    }

    const STANDARD_DETAIL_FIELD_LABELS = new Set(['负责人', '创建人', '参与人', '抄送', '工作项类型', '所属项目', '更新时间'])

    function detailFieldLabelText(field) {
      return String(field?.fieldName || field?.fieldLabel || field?.name || field?.fieldId || field?.id || '').trim()
    }

    function detailFieldDisplayValues(field) {
      const values = Array.isArray(field?.values) ? field.values : []
      const fromValues = values.map(item => (typeof item === 'string' ? item : (item?.displayValue || item?.identifier || ''))).filter(Boolean)
      if (fromValues.length > 0) return fromValues
      const fromDisplay = Array.isArray(field?.displayValues) ? field.displayValues.filter(Boolean) : []
      return fromDisplay.length > 0 ? fromDisplay : (field?.displayValue ? [String(field.displayValue)] : [])
    }

    function isPlannedStartField(field) {
      return String(field?.fieldId || field?.id || '').trim() === '79' || /计划开始/.test(detailFieldLabelText(field))
    }

    function isPlannedEndField(field) {
      return String(field?.fieldId || field?.id || '').trim() === '80' || /计划(完成|结束)/.test(detailFieldLabelText(field))
    }

    function formatPlannedDateText(text) {
      const value = String(text || '').trim()
      const match = value.match(/^(\d{4}-\d{2}-\d{2})(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$/)
      return match ? match[1] : value
    }

    function plannedDetailEntry(detail, matcher, fallbackLabel) {
      const fields = Array.isArray(detail?.customFieldValues) ? detail.customFieldValues : []
      const field = fields.find(candidate => candidate && matcher(candidate))
      const label = field ? (detailFieldLabelText(field) || fallbackLabel) : fallbackLabel
      const values = field ? detailFieldDisplayValues(field) : []
      return { label, value: values.length > 0 ? formatPlannedDateText(values.join('、')) : '—' }
    }

    function detailCustomFieldEntries(detail) {
      const fields = Array.isArray(detail?.customFieldValues) ? detail.customFieldValues : []
      return fields
        .map(field => {
          const label = detailFieldLabelText(field)
          if (!label || STANDARD_DETAIL_FIELD_LABELS.has(label) || isPlannedStartField(field) || isPlannedEndField(field)) return null
          const values = detailFieldDisplayValues(field)
          if (values.length === 0) return null
          return { label, value: values.join('、') }
        })
        .filter(Boolean)
    }

    function detailMetaRows(t, platform, detail, issue) {
      const statusName = detail?.status?.name || detail?.status?.displayName || detail?.statusName || issue?.statusName || '—'
      const labels = Array.isArray(detail?.labels) ? detail.labels : []
      const plannedStart = plannedDetailEntry(detail, isPlannedStartField, t('plannedStartLabel'))
      const plannedEnd = plannedDetailEntry(detail, isPlannedEndField, t('plannedEndLabel'))
      return [
        { label: platform === 'github' ? t('repository') : t('project'), value: detail?.space?.name || issue?.space?.name || '—' },
        { label: t('type'), value: detail?.workitemType?.name || detail?.categoryId || '—' },
        { label: t('status'), value: statusName },
        { label: t('assignedTo'), value: detail?.assignedTo?.name || '—' },
        { label: t('participants'), value: displayNames(detail?.participants || []) },
        { label: t('trackers'), value: displayNames(detail?.trackers || []) },
        { label: t('creator'), value: detail?.creator?.name || '—' },
        labels.length > 0 && { label: t('labels'), value: displayNames(labels) },
        { label: plannedStart.label, value: plannedStart.value },
        { label: plannedEnd.label, value: plannedEnd.value },
        { label: t('createdAt'), value: formatDate(detail?.gmtCreate) },
        { label: t('updatedAt'), value: formatDate(detail?.gmtModified) },
      ].filter(row => row && row.value !== undefined)
    }

    function IssueDetailPane({
      t, rpc, platform, accountId, organizationId, issue, onOpenReviewHandoff, onStartOrContinue, onWorkItemSaved, projects, defaultProjectId,
    }) {
      const [state, setState] = React.useState({ status: 'loading', detail: null, error: '' })
      const [copiedLink, setCopiedLink] = React.useState('')
      const [reloadKey, setReloadKey] = React.useState(0)
      const [relationsState, setRelationsState] = React.useState({ status: 'idle', records: [], repos: [], error: '' })
      const [editOpen, setEditOpen] = React.useState(false)
      const [notice, setNotice] = React.useState('')
      const [unlinkTarget, setUnlinkTarget] = React.useState(null)
      const [unlinkBusy, setUnlinkBusy] = React.useState(false)
      const issueId = issue?.id || ''

      React.useEffect(() => {
        if (!issueId) {
          setState({ status: 'idle', detail: null, error: '' })
          return
        }
        const controller = new AbortController()
        setState({ status: 'loading', detail: null, error: '' })
        void callRpc(rpc, 'detail', {
          accountId, organizationId, issueId,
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
      }, [rpc, accountId, organizationId, issueId, reloadKey, t])

      React.useEffect(() => {
        if (!issueId || platform !== 'codeup') {
          setRelationsState({ status: 'idle', records: [], repos: [], error: '' })
          return
        }
        const controller = new AbortController()
        setRelationsState(previous => ({ ...previous, status: 'loading', error: '' }))
        const base = { accountId, organizationId }
        void Promise.all([
          callRpc(rpc, 'listCodeRelations', { ...base, workitemId: issueId }, controller.signal),
          callRpc(rpc, 'getWorkItemRepositories', { ...base, issueId }, controller.signal).catch(() => null),
        ]).then(([relations, repoData]) => {
          if (controller.signal.aborted) return
          setRelationsState({
            status: 'ready',
            records: Array.isArray(relations?.records) ? relations.records : [],
            repos: Array.isArray(repoData?.repositories) ? repoData.repositories : [],
            error: '',
          })
        }).catch(error => {
          if (controller.signal.aborted) return
          setRelationsState({ status: 'error', records: [], repos: [], error: error?.message || t('relationLoadError') })
        })
        return () => { controller.abort() }
      }, [rpc, platform, accountId, organizationId, issueId, reloadKey, t])

      if (!issue) {
        return h('div', { className: `${CN}__detailEmpty` }, t('selectIssuePrompt'))
      }

      const detail = state.detail || issue
      const relations = Array.isArray(issue.relations) ? issue.relations : []
      const typeBadge = workitemTypeBadge(t, detail) || workitemTypeBadge(t, issue)
      const fields = detailCustomFieldEntries(detail)
      const externalLink = issueExternalLink(t, platform, issue, detail)
      const linkAddress = externalLink?.href || ''
      const linkCopied = Boolean(linkAddress) && copiedLink === linkAddress
      const actionKind = workitemStageMeta({ statusStageId: detail.statusStageId || issue.statusStageId }).action
      const onCopyLink = () => {
        if (!linkAddress) return
        void copyText(linkAddress).then(() => {
          setCopiedLink(linkAddress)
          setTimeout(() => setCopiedLink(current => (current === linkAddress ? '' : current)), 1600)
        }).catch(() => {})
      }
      const reloadDetail = () => {
        setNotice('')
        setReloadKey(value => value + 1)
      }
      const handleSaved = (saved) => {
        setEditOpen(false)
        setNotice(saved?.warning || '')
        setReloadKey(value => value + 1)
        onWorkItemSaved?.(saved)
      }
      const confirmUnlink = () => {
        const target = unlinkTarget
        const relationId = relationRecordId(target)
        if (!target || !relationId || unlinkBusy) return
        setUnlinkBusy(true)
        void callRpc(rpc, 'updateWorkitem', {
          accountId, organizationId, workitemId: issueId, removeRelationIds: [relationId],
        }).then(result => {
          setUnlinkBusy(false)
          setUnlinkTarget(null)
          setNotice(result?.warning || '')
          setReloadKey(value => value + 1)
        }).catch(error => {
          setUnlinkBusy(false)
          setUnlinkTarget(null)
          setNotice(`${t('relationUnlinkError')} ${error?.message || ''}`.trim())
        })
      }
      const unlinkFooter = [
        h('button', { key: 'cancel', type: 'button', className: `${CN}__button`, disabled: unlinkBusy, onClick: () => setUnlinkTarget(null) }, t('cancel')),
        h('button', { key: 'confirm', type: 'button', className: `${CN}__button ${CN}__buttonDanger`, 'data-action': 'confirm-unlink-code-relation', disabled: unlinkBusy, onClick: confirmUnlink },
          unlinkBusy ? t('loading') : t('relationUnlinkSubmit')),
      ]
      const metaRows = detailMetaRows(t, platform, detail, issue)
      const canEdit = platform === 'codeup' && state.status === 'ready'

      return h('div', { className: `${CN}__detailScroll` },
        h('div', { className: `${CN}__detailHeader` },
          h('div', { className: `${CN}__detailHeaderMeta` },
            h('span', { className: `${CN}__issueSerial` }, detail.serialNumber || issue.serialNumber || issue.id),
            typeBadge && h('span', { className: `${CN}__issueBadge ${typeBadge.className}`.trim() }, typeBadge.label),
            h('span', { className: `${CN}__issueBadge ${workitemStageMeta({ statusStageId: detail.statusStageId || issue.statusStageId }).badgeClass}`.trim() }, detail.status?.name || detail.status?.displayName || detail.statusName || '—'),
            relations.includes('assigned') && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation` }, t('relationAssigned')),
            relations.includes('participant') && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation` }, t('relationParticipant')),
          ),
          h('div', { className: `${CN}__detailHeaderActions` },
            actionKind && typeof onStartOrContinue === 'function' && h('button', {
              type: 'button', className: `${CN}__button ${CN}__buttonPrimary`,
              'data-action': actionKind,
              disabled: state.status === 'loading',
              onClick: () => onStartOrContinue(detail, actionKind),
            }, actionKind === 'start' ? t('actionStart') : t('actionContinue')),
            externalLink && h('a', {
              className: `${CN}__openLink`, href: externalLink.href, target: '_blank',
              rel: 'noopener noreferrer',
            }, externalLink.label, h(ExternalIcon)),
            typeof onOpenReviewHandoff === 'function' && h('button', {
              type: 'button',
              className: `${CN}__button`,
              'data-action': 'review-handoff',
              onClick: () => onOpenReviewHandoff(issue, detail),
            }, t('reviewHandoffAction')),
            h('button', {
              type: 'button', className: `${CN}__button`,
              'data-action': 'copy-issue-link', disabled: !linkAddress, onClick: onCopyLink,
            }, h(CopyIcon), linkCopied ? t('copied') : t('issueCopyLink')),
            canEdit && h('button', {
              type: 'button', className: `${CN}__button`, 'data-action': 'open-edit-workitem',
              disabled: state.status === 'loading' || relationsState.status === 'loading', onClick: () => setEditOpen(true),
            }, t('editWorkItemAction')),
            canEdit && h('button', {
              type: 'button', className: `${CN}__button`, 'data-action': 'reload-workitem-detail',
              disabled: state.status === 'loading', onClick: reloadDetail,
            }, h(RefreshIcon), t('refreshDetailAction')),
          ),
        ),
        h('h3', { className: `${CN}__detailTitle` }, detail.title || detail.subject || issue.title || issue.id),
        state.status === 'loading' && h('p', { className: `${CN}__status`, role: 'status' }, t('detailLoading')),
        state.status === 'error' && h('p', { className: `${CN}__error`, role: 'alert' }, state.error),
        notice && h('p', { className: `${CN}__warning`, role: 'status', 'data-role': 'workitem-save-warning' }, notice),
        state.status === 'ready' && h('div', { className: `${CN}__detailBody` },
          h('dl', { className: `${CN}__detailGrid` }, metaRows.map((row, index) =>
            h(DetailRow, { key: `${row.label}-${index}`, label: row.label, value: row.value }))),
          platform === 'codeup' && h(CodeRelationsPanel, { t, state: relationsState, onRemove: record => setUnlinkTarget(record) }),
          h('section', { className: `${CN}__descriptionSection`, 'aria-label': t('description') },
            h('h4', null, t('description')),
            h(MarkdownDescription, { t, detail }),
          ),
          fields.length > 0 && h('section', { className: `${CN}__customFields`, 'aria-label': t('otherFields') },
            h('h4', null, t('otherFields')),
            h('dl', { className: `${CN}__detailGrid` }, fields.map((field, index) =>
              h(DetailRow, { key: `${field.label}-${index}`, label: field.label, value: field.value }))),
          ),
        ),
        unlinkTarget && h(DialogModal, {
          open: true, title: t('relationUnlinkTitle'), closeLabel: t('close'),
          onClose: unlinkBusy ? () => {} : () => setUnlinkTarget(null), footer: unlinkFooter,
        }, h('p', { className: `${CN}__status` }, t('relationUnlinkConfirm'))),
        editOpen && h(WorkItemFormModal, {
          t, rpc, accountId, organizationId, platform, mode: 'edit',
          issue, detail, relations: relationsState.records, projects, defaultProjectId,
          onClose: () => setEditOpen(false), onSaved: handleSaved,
        }),
      )
    }

    function IssueListItem({ t, issue, selected, cloning, onSelect, onStartOrContinue }) {
      const statusName = issue.status?.name || issue.status?.displayName || issue.statusName || '—'
      const relations = Array.isArray(issue.relations) ? issue.relations : []
      const typeBadge = workitemTypeBadge(t, issue)
      const { action: actionKind, badgeClass: statusClass } = workitemStageMeta(issue)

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
        h('div', { className: `${CN}__issueTitle`, title: issue.title || issue.subject || issue.id },
          issue.title || issue.subject || issue.id),
        h('span', { className: `${CN}__issueSerial` }, issue.serialNumber || issue.id),
      ),
      h('div', { className: `${CN}__issueBottomRow` },
        h('div', { className: `${CN}__issueInfoCol` },
          h('div', { className: `${CN}__issueBadges` },
            typeBadge && h('span', {
              className: `${CN}__issueBadge ${typeBadge.className}`.trim(),
              'data-workitem-kind': typeBadge.kind || undefined,
            }, typeBadge.label),
            h('span', { className: `${CN}__issueBadge ${statusClass}`.trim() }, statusName),
            relations.includes('assigned') && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation` }, t('relationAssigned')),
            relations.includes('participant') && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation` }, t('relationParticipant')),
          ),
          h('div', { className: `${CN}__issueMeta` },
            h('span', null, issue.project?.name || issue.space?.name || '—'),
            issue.assignedTo?.name && h('span', null, issue.assignedTo.name),
            h('span', null, formatDate(issue.gmtModified)),
          ),
        ),
        actionKind && h('button', {
          type: 'button',
          className: `${CN}__taskActionBtn ${actionKind === 'start' ? `${CN}__taskActionStart` : `${CN}__taskActionContinue`}`,
          'data-action': actionKind,
          disabled: Boolean(cloning),
          onClick: (event) => {
            event.stopPropagation()
            onSelect()
            onStartOrContinue?.(issue, actionKind)
          },
        }, actionKind === 'start' ? t('actionStart') : t('actionContinue')),
      ))
    }

    function cloneResultBadge(t, item) {
      if (item?.worktree && item?.worktreeCreated) return { label: t('cloneStatusWorktreeCreated'), className: `${CN}__issueBadgeDone` }
      if (item?.worktree && item?.worktreeReused) return { label: t('cloneStatusWorktreeReused'), className: `${CN}__issueBadgeActive` }
      if (item?.status === 'cloned') return { label: t('cloneStatusCloned'), className: `${CN}__issueBadgeDone` }
      if (item?.status === 'exists') return { label: t('cloneStatusExists'), className: `${CN}__issueBadgeActive` }
      return { label: t('cloneStatusFailed'), className: `${CN}__issueBadgeTypeBug` }
    }

    function reviewHandoffCore(reviewState) {
      const issue = reviewState.issue || {}
      const order = reviewState.order || null
      return {
        issue,
        detail: reviewState.detail || issue,
        order,
        packet: reviewState.packet || order?.review?.packet || null,
      }
    }

    function reviewHandoffDisplay(reviewState, order, workflowId) {
      return {
        fixedPrompt: reviewState.fixedPrompt || '',
        dualBotRequest: reviewState.dualBotRequest || '',
        topology: normalizeClientReviewTopology(reviewState.topology),
        workflowId,
        currentStatus: reviewState.statusText || order?.status || '',
        canGenerate: Boolean(workflowId && order && !reviewState.busy),
      }
    }

    // core=in-session（会话内 /code-review 即放行），dsh=implementer-subagent，bot=dual-bot。
    function normalizeClientReviewTopology(raw) {
      const clean = String(raw || '').trim().toLowerCase()
      if (clean === 'in-session') return 'in-session'
      if (clean === 'dual-bot') return 'dual-bot'
      return 'implementer-subagent'
    }

    function reviewHandoffIsolationNoticeKey(topology) {
      if (topology === 'dual-bot') return 'reviewHandoffBotNotice'
      if (topology === 'in-session') return 'reviewHandoffCoreNotice'
      return 'reviewHandoffIsolationNotice'
    }

    function reviewHandoffDerived(reviewState) {
      const { issue, detail, order, packet } = reviewHandoffCore(reviewState)
      const workflowId = order?.workflowId || reviewState.workflowId || ''
      return { issue, detail, order, packet, ...reviewHandoffDisplay(reviewState, order, workflowId) }
    }

    function reviewHandoffTitle(t, issue) {
      return issue.serialNumber
        ? `${t('reviewHandoffTitle')} · ${issue.serialNumber}`
        : t('reviewHandoffTitle')
    }

    function reviewHandoffTaskName(detail, issue) {
      return detail.title || detail.subject || issue.title || issue.serialNumber || issue.id || ''
    }

    function reviewHandoffPreparedPatch(res, order) {
      return {
        busy: false,
        error: '',
        order: res?.order || order,
        packet: res?.packet || null,
        fixedPrompt: res?.fixedPrompt || '',
        dualBotRequest: res?.dualBotRequest || '',
        statusText: res?.status || res?.order?.status || '待质量评审',
      }
    }

    function generateReviewHandoff({ rpc, reviewState, workflowId, topology, detail, issue, platform, order, canGenerate, onUpdate }) {
      if (!canGenerate || !rpc) return
      onUpdate({ busy: true, error: '', verifyResult: null })
      void callRpc(rpc, 'prepareReviewHandoff', {
        workflowId,
        specRef: reviewState.specRef || '',
        selfReportedVerification: reviewState.selfReportedVerification || '',
        topology: normalizeClientReviewTopology(topology),
        taskName: reviewHandoffTaskName(detail, issue),
        taskUrl: taskIssueUrl(platform, issue, detail),
      }).then((res) => {
        onUpdate(reviewHandoffPreparedPatch(res, order))
      }).catch((err) => {
        onUpdate({ busy: false, error: err?.message || '生成评审交接包失败。' })
      })
    }

    function canVerifyReviewReport(reviewState, workflowId, rpc) {
      return Boolean(workflowId && rpc && !reviewState.busy && String(reviewState.reportText || '').trim())
    }

    function reviewVerifyResultPatch(res, order, currentStatus) {
      return {
        busy: false,
        error: '',
        order: res?.order || order,
        statusText: res?.order?.status || currentStatus,
        verifyResult: res?.verification || null,
      }
    }

    function verifyReviewHandoff({ rpc, reviewState, workflowId, order, currentStatus, onUpdate }) {
      if (!canVerifyReviewReport(reviewState, workflowId, rpc)) return
      onUpdate({ busy: true, error: '' })
      void callRpc(rpc, 'verifyReviewReport', {
        workflowId,
        reportText: String(reviewState.reportText || ''),
      }).then((res) => {
        onUpdate(reviewVerifyResultPatch(res, order, currentStatus))
      }).catch((err) => {
        onUpdate({ busy: false, error: err?.message || '校验评审报告失败。' })
      })
    }

    function copyReviewHandoffPrompt({ topology, dualBotRequest, fixedPrompt, setCopied }) {
      const text = normalizeClientReviewTopology(topology) === 'dual-bot' ? (dualBotRequest || fixedPrompt) : fixedPrompt
      if (!text) return
      void copyText(text).then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 1600)
      }).catch(() => {})
    }

    function buildReviewHandoffFooter({ t, order, canGenerate, onClose, onGenerate }) {
      return [
        h('button', {
          key: 'close',
          type: 'button',
          className: `${CN}__button`,
          onClick: onClose,
        }, t('close')),
        order && h('button', {
          key: 'generate',
          type: 'button',
          className: `${CN}__button ${CN}__buttonPrimary`,
          'data-action': 'generate-review-handoff',
          disabled: !canGenerate,
          onClick: onGenerate,
        }, t('reviewGenerateBtn')),
      ].filter(Boolean)
    }

    function renderReviewAutoHint({ t, reviewState, fixedPrompt }) {
      if (!reviewState.autoGenerated || !fixedPrompt) return null
      return h('p', {
        className: `${CN}__cloneSummary`, role: 'status', 'data-role': 'review-auto-generated-hint',
      }, t('reviewAutoGeneratedHint'))
    }

    function renderReviewHandoffSummary({ t, order, packet, workflowId, currentStatus }) {
      return h('div', { className: `${CN}__workflowPanel`, 'data-role': 'review-order-summary' },
        h('div', { className: `${CN}__workflowMetaRow` },
          h('span', { className: `${CN}__hint` }, `${t('workflowOrderLabel')}：${workflowId}`),
          h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeActive`, 'data-role': 'review-order-status' }, `${t('workflowStatusLabel')}：${currentStatus || order.status || '—'}`),
        ),
        h('p', { className: `${CN}__hint` },
          `模式：${order.mode || 'direct'} · 分支：${packet?.reviewBranch || order.workspace?.branch || '—'} · 基线：${displayBaseBranch(packet?.baseBranch) || displayBaseBranch(order.baseBranch) || 'origin/master'}`),
        order.workspace?.path && h('p', { className: `${CN}__clonePath` }, `工作目录：${packet?.reviewWorktree || order.workspace.path}`),
      )
    }

    function renderReviewHandoffForm({ t, reviewState, topology, onUpdate }) {
      return h('div', { className: `${CN}__reviewSection` },
        h('div', { className: `${CN}__baseBranchRow` },
          h('span', { className: `${CN}__modelPickerLabel` }, t('reviewTopologyLabel')),
          h(NativeSelect, {
            value: topology,
            options: [
              { value: 'implementer-subagent', label: t('reviewTopologyDsh') },
              { value: 'dual-bot', label: t('reviewTopologyBot') },
              { value: 'in-session', label: t('reviewTopologyCore') },
            ],
            disabled: Boolean(reviewState.busy),
            ariaLabel: t('reviewTopologyLabel'),
            onChange: next => onUpdate({ topology: normalizeClientReviewTopology(next) }),
          }),
        ),
        h('div', { className: `${CN}__field` },
          h('label', null, t('reviewSpecLabel')),
          h('input', {
            type: 'text',
            className: `${CN}__searchInput`,
            value: reviewState.specRef || '',
            disabled: Boolean(reviewState.busy),
            'data-role': 'review-spec-input',
            placeholder: t('reviewSpecPlaceholder'),
            onChange: e => onUpdate({ specRef: e.target.value }),
          }),
        ),
        h('div', { className: `${CN}__field` },
          h('label', null, t('reviewVerificationLabel')),
          h('textarea', {
            className: `${CN}__promptTextarea`,
            rows: 3,
            value: reviewState.selfReportedVerification || '',
            disabled: Boolean(reviewState.busy),
            'data-role': 'review-verification-input',
            placeholder: t('reviewVerificationPlaceholder'),
            onChange: e => onUpdate({ selfReportedVerification: e.target.value }),
          }),
        ),
      )
    }

    function renderReviewHandoffPrompt({ t, fixedPrompt, dualBotRequest, topology, copied, onCopy }) {
      return h('div', { className: `${CN}__reviewSection`, 'data-role': 'review-prompt-output' },
        h('div', { className: `${CN}__workflowMetaRow` },
          h('label', { className: `${CN}__promptEditorLabel` }, t('reviewPromptOutputLabel')),
          h('button', {
            type: 'button',
            className: `${CN}__button ${CN}__buttonSm`,
            'data-action': 'copy-review-prompt',
            onClick: onCopy,
          }, h(CopyIcon), copied ? t('copied') : t('reviewCopyPromptBtn')),
        ),
        h('textarea', {
          className: `${CN}__promptTextarea`,
          rows: 10,
          readOnly: true,
          value: fixedPrompt,
          'data-role': 'review-fixed-prompt',
        }),
        topology === 'dual-bot' && dualBotRequest && h('div', { className: `${CN}__field` },
          h('label', { className: `${CN}__promptEditorLabel` }, t('reviewDualRequestLabel')),
          h('textarea', {
            className: `${CN}__promptTextarea`,
            rows: 8,
            readOnly: true,
            value: dualBotRequest,
            'data-role': 'review-dual-request',
          }),
        ),
      )
    }

    function renderReviewHandoffVerify({ t, reviewState, topology, onUpdate, onVerify }) {
      if (topology === 'in-session') return null
      return h('div', { className: `${CN}__reviewSection`, 'data-role': 'review-verify-section' },
        h('label', { className: `${CN}__promptEditorLabel` }, t('reviewVerifyTitle')),
        h('textarea', {
          className: `${CN}__promptTextarea`,
          rows: 4,
          value: reviewState.reportText || '',
          disabled: Boolean(reviewState.busy),
          'data-role': 'review-report-input',
          placeholder: t('reviewVerifyPlaceholder'),
          onChange: e => onUpdate({ reportText: e.target.value }),
        }),
        h('div', { className: `${CN}__formActions` },
          h('button', {
            type: 'button',
            className: `${CN}__button`,
            'data-action': 'verify-review-report',
            disabled: Boolean(reviewState.busy) || !String(reviewState.reportText || '').trim(),
            onClick: onVerify,
          }, t('reviewVerifyBtn')),
        ),
        reviewState.verifyResult && h('p', {
          className: reviewState.verifyResult.valid ? `${CN}__cloneSummary` : `${CN}__error`,
          role: reviewState.verifyResult.valid ? 'status' : 'alert',
          'data-role': 'review-verify-result',
        }, reviewState.verifyResult.valid
          ? `评审报告校验通过（结论：${reviewState.verifyResult.conclusion}，分支：${reviewState.verifyResult.reviewedBranch || '—'}，HEAD：${reviewState.verifyResult.reviewedHead || '—'}）`
          : `评审报告无效（${reviewState.verifyResult.code}）：${reviewState.verifyResult.reason}`),
      )
    }

    function ReviewHandoffModal({
      t,
      rpc,
      platform,
      reviewState,
      onClose,
      onUpdate,
    }) {
      const [copied, setCopied] = React.useState(false)
      if (!reviewState?.open) return null
      const { issue, detail, order, packet, fixedPrompt, dualBotRequest, topology, workflowId, currentStatus, canGenerate } = reviewHandoffDerived(reviewState)
      const handleGenerate = () => generateReviewHandoff({ rpc, reviewState, workflowId, topology, detail, issue, platform, order, canGenerate, onUpdate })
      const handleVerify = () => verifyReviewHandoff({ rpc, reviewState, workflowId, order, currentStatus, onUpdate })
      const handleCopyPrompt = () => copyReviewHandoffPrompt({ topology, dualBotRequest, fixedPrompt, setCopied })
      const isolationNoticeKey = reviewHandoffIsolationNoticeKey(topology)
      const footer = buildReviewHandoffFooter({ t, order, canGenerate, onClose, onGenerate: handleGenerate })
      const title = reviewHandoffTitle(t, issue)

      return h(DialogModal, {
        open: true,
        className: `${CN}__cloneModalConfirm ${CN}__reviewModal`,
        title,
        closeLabel: t('close'),
        onClose,
        footer,
      },
      h('div', { className: `${CN}__cloneModalBody` },
        h('p', { className: `${CN}__warning`, role: 'note', 'data-role': 'review-isolation-notice' }, t(isolationNoticeKey)),
        reviewState.loading && h('p', { className: `${CN}__status`, role: 'status' }, t('detailLoading')),
        reviewState.error && h('p', { className: `${CN}__error`, role: 'alert' }, reviewState.error),
        !reviewState.loading && !order && h('p', { className: `${CN}__error`, role: 'alert', 'data-role': 'review-no-order' }, t('reviewHandoffNoOrder')),
        order && renderReviewHandoffSummary({ t, order, packet, workflowId, currentStatus }),
        renderReviewAutoHint({ t, reviewState, fixedPrompt }),
        order && renderReviewHandoffForm({ t, reviewState, topology, onUpdate }),
        fixedPrompt && renderReviewHandoffPrompt({ t, fixedPrompt, dualBotRequest, topology, copied, onCopy: handleCopyPrompt }),
        order && renderReviewHandoffVerify({ t, reviewState, topology, onUpdate, onVerify: handleVerify }),
      ))
    }

    function TaskCloneModal({
      t,
      platform,
      cloneState,
      onClose,
      onRetry,
      onPromptDraftChange,
      onBaseBranchChange,
      onModeChange,
      onIntegrationChange,
      onConfirmSend,
      onSkipSend,
      modelCatalogState,
      sessionModel,
      onSessionModelChange,
      onSpecVariantToggle,
    }) {
      const open = cloneState.status !== 'idle'
      if (!open) return null

      const issue = cloneState.issue || {}
      const issueLabel = issue.serialNumber || issue.id || ''
      const actionTitle = cloneState.actionKind === 'continue'
        ? t('cloneModalTitleContinue')
        : t('cloneModalTitleStart')
      const title = issueLabel ? `${actionTitle} · ${issueLabel}` : actionTitle
      const results = Array.isArray(cloneState.results) ? cloneState.results : []
      const hasFailure = results.some(item => item.status === 'failed')
      const externalLink = issueExternalLink(t, platform, issue, issue)
      const isPreparingPrompt = cloneState.status === 'preparing-prompt'
      const isConfirmPrompt = cloneState.status === 'confirm-prompt'
      const isSubmitting = Boolean(cloneState.submitting)
      const promptDraft = typeof cloneState.promptDraft === 'string' ? cloneState.promptDraft : ''
      const requestedBaseBranch = typeof cloneState.baseBranch === 'string' && !isCommitShaRef(cloneState.baseBranch)
        ? cloneState.baseBranch.trim()
        : ''

      const footer = isConfirmPrompt
        ? buildConfirmPromptFooter({
            t, promptDraft, onClose, onSkipSend, onConfirmSend,
            submitting: isSubmitting,
            sendDisabled: cloneState.dispatchVariant !== 'dsh',
            submittingText: requestedBaseBranch ? t('cloneLoadingWithBase') : t('cloneLoading'),
          })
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
        (issue.title || issue.subject) && h('p', { className: `${CN}__cloneIssueTitle` }, issue.title || issue.subject),
        !isConfirmPrompt && requestedBaseBranch && h('p', { className: `${CN}__hint`, 'data-role': 'clone-base-branch' }, `${t('cloneBaseBranchInfo')}：${requestedBaseBranch}`),
        isPreparingPrompt && h('p', { className: `${CN}__status`, role: 'status' }, t('detailLoading')),
        cloneState.status === 'loading' && h('p', { className: `${CN}__status`, role: 'status' }, requestedBaseBranch ? t('cloneLoadingWithBase') : t('cloneLoading')),
        cloneState.status === 'opening-workspace' && h('p', { className: `${CN}__status`, role: 'status' }, t('cloneOpeningWorkspace')),
        cloneState.status === 'starting-agent' && h('p', { className: `${CN}__status`, role: 'status' }, t('cloneStartingAgent')),
        isConfirmPrompt && renderConfirmPromptSection({
          t,
          promptDraft,
          onPromptDraftChange,
          catalogState: modelCatalogState,
          sessionModel,
          onSessionModelChange,
          hintText: t('taskPromptPreviewHint'),
          showBaseBranch: true,
          baseBranch: cloneState.baseBranch || '',
          onBaseBranchChange,
          showWorkflowMode: true,
          mode: cloneState.mode || 'direct',
          onModeChange,
          integration: cloneState.integration || null,
          onIntegrationChange,
          specVariants: cloneState.specVariants || null,
          dispatchVariant: cloneState.dispatchVariant || 'dsh',
          variantPrompts: cloneState.variantPrompts || null,
          onSpecVariantToggle,
          workflowId: cloneState.workflowId || '',
          workflowStatus: cloneState.workflowStatus || '待派发',
          submitting: isSubmitting,
          submittingText: requestedBaseBranch ? t('cloneLoadingWithBase') : t('cloneLoading'),
          error: cloneState.error || '',
        }),
        cloneState.status === 'empty' && h('div', { className: `${CN}__cloneEmpty`, role: 'alert' },
          h('p', { className: `${CN}__warning` }, t('cloneNoRepos')),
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
            const baseBranch = displayBaseBranch(item.baseBranch) || displayBaseBranch(item.baseRef) || ''
            const branchText = item.branch ? (baseBranch ? `${baseBranch} → ${item.branch}` : item.branch) : ''
            return h('li', { key: `${item.targetDir || item.name}-${idx}`, className: `${CN}__cloneItem` },
              h('div', { className: `${CN}__cloneItemTop` },
                h('span', { className: `${CN}__cloneRepoName` }, item.name || item.path),
                h('span', { className: `${CN}__issueBadge ${badge.className}`.trim() }, badge.label),
              ),
              branchText && h('div', { className: `${CN}__clonePath` }, `${t('cloneBranchInfo')}：${branchText}`),
              item.targetDir && h('div', { className: `${CN}__clonePath` }, item.targetDir),
              item.error && h('div', { className: `${CN}__cloneItemError` }, item.error),
            )
          })),
        ),
      ))
    }

    const WORKITEM_PAGE_SIZE = 20

    function mergeIssueItems(existingItems, incomingItems) {
      const byId = new Map()
      for (const item of existingItems) {
        if (item?.id) byId.set(item.id, item)
      }
      for (const item of incomingItems) {
        if (!item?.id) continue
        const previous = byId.get(item.id)
        if (!previous) {
          byId.set(item.id, item)
        } else {
          const relations = [...new Set([...(previous.relations ?? []), ...(item.relations ?? [])])]
            .sort((a, b) => (a === 'assigned' ? -1 : 1) - (b === 'assigned' ? -1 : 1))
          byId.set(item.id, { ...previous, ...item, relations })
        }
      }
      return [...byId.values()]
    }

    function formatTotalSummary(t, { loadedCount, hasMore, totalCount, countStatus, countTruncated, unitLabel }) {
      const unit = unitLabel || t('issueCount')
      const plus = countTruncated ? '+' : ''
      if (typeof totalCount === 'number' && Number.isFinite(totalCount)) {
        const displayTotal = Math.max(totalCount, loadedCount)
        if (hasMore && loadedCount < displayTotal) {
          return `${t('totalPrefix')} ${displayTotal}${plus} ${unit}（${t('loadedCount')} ${loadedCount}）`
        }
        return `${t('totalPrefix')} ${displayTotal}${plus} ${unit}`
      }
      if (!hasMore) {
        return `${t('totalPrefix')} ${loadedCount} ${unit}`
      }
      if (countStatus === 'loading') {
        return `${t('loadedCount')} ${loadedCount} ${unit} · ${t('countingTotal')}`
      }
      return `${t('loadedCount')} ${loadedCount}+ ${unit}`
    }

    function IssueWorkbench({ t, rpc, workspaces, uiWorkspace, modelsRemote, sessionRemote, autoPrompt, account, accountTools, onSaveAutoPrompt }) {
      const [organizationId, setOrganizationId] = React.useState('')
      const [projectId, setProjectId] = React.useState('all')
      const [reload, setReload] = React.useState(0)
      const [selectedIssueId, setSelectedIssueId] = React.useState(null)
      const [state, setState] = React.useState({
        status: 'loading',
        data: null,
        error: '',
        loadingMore: false,
        loadMoreError: '',
      })
      const [countState, setCountState] = React.useState({
        status: 'idle',
        total: null,
        truncated: false,
      })
      const [cloneState, setCloneState] = React.useState({
        status: 'idle',
        issue: null,
        detail: null,
        actionKind: 'start',
        mode: 'direct',
        baseBranch: '',
        integration: defaultIntegrationForm(),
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
      const [sessionModel, setSessionModel] = React.useState(null)
      const modelCatalogState = useSessionModelCatalog(
        { modelsRemote, sessionRemote },
        cloneState.status === 'confirm-prompt',
      )
      const [reviewState, setReviewState] = React.useState({
        open: false,
        loading: false,
        busy: false,
        issue: null,
        detail: null,
        order: null,
        workflowId: '',
        statusText: '',
        packet: null,
        fixedPrompt: '',
        dualBotRequest: '',
        topology: 'implementer-subagent',
        specRef: '',
        selfReportedVerification: '',
        reportText: '',
        verifyResult: null,
        error: '',
      })
      const [scope, setScope] = React.useState('related')
      const [keywordDraft, setKeywordDraft] = React.useState('')
      const [keyword, setKeyword] = React.useState('')
      const [createOpen, setCreateOpen] = React.useState(false)
      const [pendingSelectId, setPendingSelectId] = React.useState('')
      const pendingSelectRef = React.useRef('')
      pendingSelectRef.current = pendingSelectId || pendingSelectRef.current
      const sentinelRef = React.useRef(null)
      const loadMoreControllerRef = React.useRef(null)
      const countControllerRef = React.useRef(null)
      const cloneControllerRef = React.useRef(null)
      const handingOffRef = React.useRef(false)
      const loadingMoreRef = React.useRef(false)
      const queryKeyRef = React.useRef('')
      const isGitHub = account.platform === 'github'
      const isSupportedPlatform = SUPPORTED_ISSUE_PLATFORMS.has(account.platform)
      const canLoad = isSupportedPlatform && Boolean(rpc)
      const canLaunchSkillSession = canLaunchSessionPrompt(sessionRemote, uiWorkspace)

      React.useEffect(() => {
        if (!canLoad) return
        const queryKey = `${account.id}\0${organizationId}\0${projectId}\0${scope}\0${keyword}\0${reload}`
        queryKeyRef.current = queryKey
        loadMoreControllerRef.current?.abort()
        loadMoreControllerRef.current = null
        countControllerRef.current?.abort()
        countControllerRef.current = null
        loadingMoreRef.current = false
        const controller = new AbortController()
        setSelectedIssueId(null)
        setCountState({ status: 'idle', total: null, truncated: false })
        setState(previous => ({
          status: 'loading',
          data: previous.data,
          error: '',
          loadingMore: false,
          loadMoreError: '',
        }))
        void callRpc(rpc, 'load', {
          accountId: account.id,
          organizationId,
          projectId,
          scope,
          keyword,
          pageSize: WORKITEM_PAGE_SIZE,
        }, controller.signal).then(data => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          const loadedItems = data?.items ?? []
          const firstId = loadedItems[0]?.id ?? null
          const pendingId = pendingSelectRef.current
          const targetItem = pendingId ? loadedItems.find(item => item.id === pendingId) : null
          pendingSelectRef.current = ''
          if (pendingId) setPendingSelectId('')
          setSelectedIssueId(targetItem ? targetItem.id : firstId)
          setState({ status: 'ready', data, error: '', loadingMore: false, loadMoreError: '' })

          const hasMore = Boolean(data?.hasMore && data?.nextCursor)
          if (typeof data?.totalCount === 'number') {
            setCountState({ status: 'ready', total: data.totalCount, truncated: Boolean(data?.truncated) })
          } else if (!hasMore) {
            setCountState({ status: 'ready', total: loadedItems.length, truncated: Boolean(data?.truncated) })
          } else {
            const countController = new AbortController()
            countControllerRef.current = countController
            setCountState({ status: 'loading', total: null, truncated: false })
            void callRpc(rpc, 'count', {
              accountId: account.id,
              organizationId: organizationId || data?.selectedOrganizationId || '',
              projectId: projectId || data?.selectedProjectId || 'all',
              scope,
            }, countController.signal).then(countData => {
              if (countController.signal.aborted || queryKeyRef.current !== queryKey) return
              setCountState({
                status: 'ready',
                total: typeof countData?.total === 'number' ? countData.total : null,
                truncated: Boolean(countData?.truncated),
              })
            }).catch(() => {
              if (countController.signal.aborted || queryKeyRef.current !== queryKey) return
              setCountState({ status: 'error', total: null, truncated: false })
            })
          }
        }).catch(error => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error.message || t('issueUnavailable'))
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
          countControllerRef.current?.abort()
          countControllerRef.current = null
          loadingMoreRef.current = false
        }
      }, [rpc, account.id, account.platform, canLoad, organizationId, projectId, scope, keyword, reload, t])

      const data = state.data
      const loading = state.status === 'loading'
      const loadingMore = Boolean(state.loadingMore)
      const loadMoreError = state.loadMoreError || ''
      const organizations = data?.organizations ?? []
      const projects = data?.projects ?? []
      const items = data?.items ?? []
      const hasMore = Boolean(data?.hasMore && data?.nextCursor)
      const selectedOrganizationId = organizationId || data?.selectedOrganizationId || (isGitHub ? 'all' : '')
      const selectedProjectId = projectId || data?.selectedProjectId || 'all'
      const activeIssue = items.find(item => item.id === selectedIssueId) ?? items[0] ?? null
      const effectiveTotalCount = !hasMore
        ? items.length
        : (countState.total !== null
            ? countState.total
            : (typeof data?.totalCount === 'number' ? data.totalCount : null))

      const loadMore = React.useCallback(() => {
        if (!canLoad || state.status !== 'ready' || loadingMoreRef.current) return
        const cursor = state.data?.nextCursor
        if (!state.data?.hasMore || !cursor) return
        const queryKey = queryKeyRef.current
        loadingMoreRef.current = true
        loadMoreControllerRef.current?.abort()
        const controller = new AbortController()
        loadMoreControllerRef.current = controller
        setState(previous => ({ ...previous, loadingMore: true, loadMoreError: '' }))
        void callRpc(rpc, 'load', {
          accountId: account.id,
          organizationId: selectedOrganizationId,
          projectId: selectedProjectId,
          scope,
          keyword,
          pageSize: WORKITEM_PAGE_SIZE,
          cursor,
        }, controller.signal).then(nextData => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          loadingMoreRef.current = false
          if (loadMoreControllerRef.current === controller) loadMoreControllerRef.current = null
          const nextHasMore = Boolean(nextData?.hasMore && nextData?.nextCursor)
          setState(previous => {
            const prevData = previous.data || {}
            const mergedItems = mergeIssueItems(prevData.items ?? [], nextData?.items ?? [])
            return {
              ...previous,
              loadingMore: false,
              loadMoreError: '',
              data: {
                ...prevData,
                ...nextData,
                organizations: nextData?.organizations?.length ? nextData.organizations : (prevData.organizations ?? []),
                projects: nextData?.projects?.length ? nextData.projects : (prevData.projects ?? []),
                items: mergedItems,
                totalCount: !nextHasMore ? mergedItems.length : (prevData.totalCount ?? null),
                hasMore: nextHasMore,
                nextCursor: nextData?.nextCursor ?? null,
                truncated: Boolean(prevData.truncated || nextData?.truncated),
                stats: {
                  ...(prevData.stats ?? {}),
                  ...(nextData?.stats ?? {}),
                  projectsTotal: Math.max(prevData.stats?.projectsTotal ?? 0, nextData?.stats?.projectsTotal ?? 0),
                  pagesFetched: (prevData.stats?.pagesFetched ?? 0) + (nextData?.stats?.pagesFetched ?? 0),
                  itemsScanned: (prevData.stats?.itemsScanned ?? 0) + (nextData?.stats?.itemsScanned ?? 0),
                  itemsReturned: mergedItems.length,
                },
              },
            }
          })
        }).catch(error => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          loadingMoreRef.current = false
          if (loadMoreControllerRef.current === controller) loadMoreControllerRef.current = null
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error.message || (isGitHub ? t('loadMoreGithubError') : t('loadMoreError')))
          setState(previous => ({ ...previous, loadingMore: false, loadMoreError: message }))
        })
      }, [canLoad, state.status, state.data, rpc, account.id, selectedOrganizationId, selectedProjectId, scope, keyword, t])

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

      const finalizeTaskWorkspaceAndPrompt = React.useCallback(async ({
        controller, issue, actionKind, baseBranch: requestedBaseBranch = '', baseDir, results, workspaceId, sendPrompt, promptText, modelSelection = null, sessionTitle = '',
      }) => {
        const env = { sessionRemote, uiWorkspace, canLaunchSkillSession, t }
        const target = { workspaceId, sendPrompt, promptText, modelSelection, sessionTitle }
        const baseModal = { issue, actionKind, baseBranch: requestedBaseBranch, baseDir, results }
        const idleModal = {
          status: 'idle', issue: null, actionKind: 'start', baseBranch: '', baseDir: '',
          results: [], workspaceId: '', promptDraft: '', error: '', submitting: false,
        }
        setCloneState({
          ...baseModal,
          status: supportsConnectWorkspaceHandoff(env, target) ? 'starting-agent' : 'opening-workspace',
          workspaceId, promptDraft: promptText, error: '',
        })
        await finalizeWorkspaceHandoff({
          env, target,
          callbacks: createHandoffCallbacks({
            t, controller, cloneControllerRef, handingOffRef, setCloneState, baseModal, idleModal,
            onAfterComplete: () => setSessionModel(null),
          }),
        })
      }, [canLaunchSkillSession, sessionRemote, uiWorkspace, t])

      const startCloneRepos = React.useCallback((issue, actionKind = 'start') => {
        if (!canLoad || !issue?.id) return
        const orgId = issue.organizationId || data?.selectedOrganizationId || selectedOrganizationId
        const promptConfig = normalizeAutoPromptConfig(autoPrompt)
        const worktreeBranch = buildTaskWorktreeBranch(issue)
        const promptKind = actionKind === 'continue' ? 'task-continue' : 'task-start'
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

        // Confirm-first mode: fetch detail, check existing order, and render from
        // live truth-source BEFORE cloning so the user can pick mode/baseBranch or cancel safely.
        if (promptConfig.enabled && promptConfig.confirmBeforeSend && canLaunchSkillSession && canOpenWorkspaceEnv) {
          setCloneState({
            status: 'preparing-prompt',
            issue,
            detail: null,
            actionKind,
            mode: 'direct',
            baseBranch: '',
            integration: defaultIntegrationForm(),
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
            const [detail, existingInfo] = await Promise.all([
              callRpc(rpc, 'detail', {
                accountId: account.id,
                organizationId: orgId,
                issueId: issue.id,
              }, controller.signal).catch(() => null),
              callRpc(rpc, 'getWorkflowOrder', {
                taskId: issue.id,
                branch: worktreeBranch,
              }, controller.signal).catch(() => null),
            ])
            if (controller.signal.aborted) return
            const existingOrder = await reconcileOrderWithTerminalTicket(
              rpc, existingInfo?.order || null, detail, issue, controller.signal,
            )
            if (controller.signal.aborted) return
            const initialMode = existingOrder?.mode === 'integration' ? 'integration' : 'direct'
            const storedBaseBranch = String(existingOrder?.baseBranch || '').trim()
            const initialBaseBranch = storedBaseBranch && storedBaseBranch !== 'origin/master' && !isCommitShaRef(storedBaseBranch)
              ? storedBaseBranch
              : ''
            const initialRelation = initialMode === 'integration'
              ? resolveIntegrationRelation({
                  issue,
                  detail,
                  items,
                  existingOrder,
                  coordination: existingInfo?.coordination || null,
                  normalizeDescription: (raw, fmt) => normalizeRichDescription(raw, fmt).description,
                })
              : null
            let initialIntegration = initialMode === 'integration'
              ? integrationFormFromRelation(existingOrder?.integration, initialRelation, existingInfo?.coordination || null, Boolean(existingOrder?.integration?.featureSlug))
              : seedIntegrationFormFromDescription(
                  integrationFormFromCoordination(existingOrder?.integration, existingInfo?.coordination),
                  { detail, issue, items },
                )
            if (initialMode === 'integration' && initialIntegration.needsRemoteLookup) {
              const remoteCtx = await callRpc(rpc, 'resolveIntegrationContext', {
                accountId: account.id,
                organizationId: orgId,
                issue,
                detail,
                candidateItems: items,
              }, controller.signal).catch(() => null)
              if (controller.signal.aborted) return
              if (remoteCtx?.relation) {
                initialIntegration = integrationFormFromRelation(
                  initialIntegration,
                  remoteCtx.relation,
                  remoteCtx.coordination || existingInfo?.coordination || null,
                  Boolean(existingOrder?.integration?.featureSlug),
                )
              }
            }
            const initialIntegrationPayload = initialMode === 'integration'
              ? buildIntegrationPayloadFromForm(initialIntegration, worktreeBranch)
              : null
            const initialWorktreeBranch = initialIntegrationPayload?.role === 'parent' && !initialIntegrationPayload?.sliceId
              ? (initialIntegrationPayload.integrationBranch || worktreeBranch)
              : (initialIntegrationPayload?.sliceBranch || worktreeBranch)
            const initialSpecVariants = normalizeSpecVariants(promptConfig.specVariants)
            const initialDispatchVariant = resolveDispatchVariant(initialSpecVariants)
            const buildVariantPayload = (variant) => ({
              accountId: account.id,
              platform: account.platform,
              kind: promptKind,
              mode: initialMode,
              variant,
              baseBranch: initialBaseBranch,
              worktreeBranch: initialWorktreeBranch,
              issue,
              detail,
              autoPrompt: promptConfig,
              ...(initialIntegrationPayload ? { integration: initialIntegrationPayload } : {}),
              ...(existingOrder?.workflowId ? { workflowId: existingOrder.workflowId } : {}),
              validateGate: false,
            })
            try {
              // 每个所选环境独立生成一份开工提示词，绝不揉进同一份；DSH 派发用 dsh 那份。
              const variantResults = await Promise.all(initialSpecVariants.map(async (variant) => [
                variant,
                await callRpc(rpc, 'renderPrompt', buildVariantPayload(variant), controller.signal),
              ]))
              const variantPrompts = Object.fromEntries(variantResults.map(([variant, res]) => [variant, res?.rendered || res?.prompt || '']))
              const rendered = variantResults.find(([variant]) => variant === initialDispatchVariant)?.[1] || null
              if (controller.signal.aborted) return
              if (cloneControllerRef.current === controller) cloneControllerRef.current = null
              setCloneState({
                status: 'confirm-prompt',
                issue,
                detail,
                actionKind,
                mode: rendered?.mode || initialMode,
                baseBranch: initialBaseBranch,
                integration: initialIntegration,
                workflowId: rendered?.workflowId || existingOrder?.workflowId || '',
                workflowStatus: rendered?.status || existingOrder?.status || '待派发',
                promptSourcePath: rendered?.sourcePath || '',
                baseDir: '',
                results: [],
                workspaceId: '',
                promptDraft: rendered?.rendered || rendered?.prompt || '',
                specVariants: initialSpecVariants,
                dispatchVariant: initialDispatchVariant,
                variantPrompts,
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
                issue,
                detail,
                actionKind,
                mode: initialMode,
                baseBranch: initialBaseBranch,
                integration: initialIntegration,
                workflowId: existingOrder?.workflowId || '',
                workflowStatus: existingOrder?.status || '待派发',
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

        // Direct mode (confirmBeforeSend=false or autoPrompt disabled)
        setCloneState({
          status: 'loading',
          issue,
          detail: null,
          actionKind,
          mode: 'direct',
          baseBranch: '',
          integration: defaultIntegrationForm(),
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
        let workflowId = ''
        void (async () => {
          let detail = null
          let promptText = ''
          let promptSourcePath = ''
          let currentOrderStatus = '待派发'
          if (promptConfig.enabled) {
            detail = await callRpc(rpc, 'detail', {
              accountId: account.id,
              organizationId: orgId,
              issueId: issue.id,
            }, controller.signal).catch(() => null)
            if (controller.signal.aborted) return
            const rendered = await callRpc(rpc, 'renderPrompt', {
              accountId: account.id,
              platform: account.platform,
              kind: promptKind,
              mode: 'direct',
              baseBranch: '',
              worktreeBranch,
              issue,
              detail,
              autoPrompt: promptConfig,
              validateGate: false,
            }, controller.signal)
            if (controller.signal.aborted) return
            promptText = String(rendered?.rendered || rendered?.prompt || '').trim()
            workflowId = rendered?.workflowId || ''
            promptSourcePath = rendered?.sourcePath || ''
            currentOrderStatus = rendered?.status || '待派发'
            const preStatus = resolvePreDispatchStatus(currentOrderStatus)
            await callRpc(rpc, 'saveWorkflowOrder', {
              order: {
                workflowId,
                mode: 'direct',
                status: preStatus,
                baseBranch: 'origin/master',
                target: {
                  kind: 'issue',
                  platform: account.platform,
                  id: issue.id,
                  serialNumber: issue.serialNumber || '',
                  title: issue.title || issue.subject || '',
                  url: taskIssueUrl(account.platform, issue, detail),
                },
                workspace: { branch: worktreeBranch },
                prompt: {
                  kind: promptKind,
                  rendered: promptText,
                  sourcePath: promptSourcePath,
                  confirmedAt: new Date().toISOString(),
                },
              },
              transitionReason: '自动派发前写入派工单',
            }, controller.signal)
            currentOrderStatus = preStatus
            if (controller.signal.aborted) return
          }

          const result = await callRpc(rpc, 'cloneRepos', {
            accountId: account.id,
            organizationId: orgId,
            issueId: issue.id,
            worktreeBranch,
            ...(workflowId ? { mode: 'direct', workflowId } : {}),
          }, controller.signal)
          if (controller.signal.aborted) return
          const results = Array.isArray(result?.results) ? result.results : []
          if (result?.empty || results.length === 0) {
            if (cloneControllerRef.current === controller) cloneControllerRef.current = null
            setCloneState({
              status: 'empty',
              issue,
              detail,
              actionKind,
              mode: 'direct',
              baseBranch: '',
              integration: defaultIntegrationForm(),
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
              issue,
              detail,
              actionKind,
              mode: 'direct',
              baseBranch: '',
              integration: defaultIntegrationForm(),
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
                    mode: 'direct',
                    status: resolveActiveDispatchStatus(currentOrderStatus, '研发中'),
                    baseBranch: readyRepos[0]?.baseBranch || 'origin/master',
                    workspace: {
                      path: readyRepos[0]?.targetDir || '',
                      branch: readyRepos[0]?.branch || worktreeBranch,
                    },
                    prompt: {
                      kind: promptKind,
                      rendered: promptText,
                      sourcePath: promptSourcePath,
                      confirmedAt: new Date().toISOString(),
                    },
                  },
                  transitionReason: '环境就绪，启动研发会话',
                }, controller.signal).catch(() => null)
              }
              await finalizeTaskWorkspaceAndPrompt({
                controller,
                issue,
                actionKind,
                baseBranch: '',
                baseDir: result?.baseDir || '',
                results,
                workspaceId: primaryWorkspace?.workspaceId || '',
                sendPrompt: shouldAutoPrompt,
                promptText,
                modelSelection: null,
                sessionTitle: dispatchSessionTitle({
                  serialNumber: detail?.serialNumber || issue.serialNumber || '',
                  title: detail?.title || detail?.subject || issue.title || issue.subject || '',
                  id: issue.id,
                }),
              })
              return
            } catch (workspaceError) {
              if (controller.signal.aborted) return
              if (cloneControllerRef.current === controller) cloneControllerRef.current = null
              const detailMsg = workspaceError instanceof Error ? workspaceError.message : String(workspaceError || '')
              await persistExistingWorkflowBlocked(
                rpc,
                workflowId,
                `工作区或会话异常：${detailMsg}`,
              ).catch(() => null)
              setCloneState({
                status: 'done',
                issue,
                detail,
                actionKind,
                mode: 'direct',
                baseBranch: '',
                integration: defaultIntegrationForm(),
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
            issue,
            detail,
            actionKind,
            mode: 'direct',
            baseBranch: '',
            integration: defaultIntegrationForm(),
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
            : (error.message || t('cloneError'))
          await persistExistingWorkflowBlocked(rpc, workflowId, `环境准备异常：${message}`).catch(() => null)
          setCloneState({
            status: 'error',
            issue,
            detail: null,
            actionKind,
            mode: 'direct',
            baseBranch: '',
            integration: defaultIntegrationForm(),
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
      }, [canLoad, canLaunchSkillSession, autoPrompt, finalizeTaskWorkspaceAndPrompt, data?.selectedOrganizationId, selectedOrganizationId, rpc, workspaces, uiWorkspace, account.id, account.platform, t])

      const submitConfirmedTaskPrompt = React.useCallback((sendPrompt) => {
        if (cloneState.status !== 'confirm-prompt' || cloneState.submitting || !cloneState.issue?.id) return
        if (sendPrompt && cloneState.dispatchVariant !== 'dsh') {
          setCloneState(previous => (previous.status === 'confirm-prompt'
            ? { ...previous, submitting: false, error: t('specVariantDispatchBlocked') }
            : previous))
          return
        }
        const organizationId = cloneState.issue.organizationId || data?.selectedOrganizationId || selectedOrganizationId
        const context = createTaskSubmission({
          cloneState, sendPrompt, organizationId, platform: account.platform,
          catalogState: modelCatalogState, sessionModel,
        })
        if (context.error) {
          setCloneState(previous => (previous.status === 'confirm-prompt'
            ? { ...previous, submitting: false, error: context.error }
            : previous))
          return
        }
        cloneControllerRef.current?.abort()
        const controller = new AbortController()
        cloneControllerRef.current = controller
        if (cloneState.workspaceId) {
          void finalizeTaskWorkspaceAndPrompt({
            controller,
            issue: context.issue,
            actionKind: context.actionKind,
            baseBranch: context.baseBranch,
            baseDir: cloneState.baseDir || '',
            results: cloneState.results || [],
            workspaceId: cloneState.workspaceId,
            sendPrompt: Boolean(context.sendPrompt && context.promptText),
            promptText: context.promptText,
            modelSelection: context.modelSelection,
            sessionTitle: context.sessionTitle,
          })
          return
        }
        let persistedWorkflowId = context.workflowId
        const runtime = {
          rpc, workspaces, account, controller, t,
          setCloneState,
          finalize: finalizeTaskWorkspaceAndPrompt,
          clearController: () => {
            if (cloneControllerRef.current === controller) cloneControllerRef.current = null
          },
          onPersisted: id => { persistedWorkflowId = id },
        }
        setCloneState(previous => (previous.status === 'confirm-prompt'
          ? { ...previous, submitting: true, error: '' }
          : previous))
        void executeTaskSubmission(context, runtime)
          .catch(error => handleTaskSubmissionError(runtime, persistedWorkflowId, error))
      }, [cloneState, finalizeTaskWorkspaceAndPrompt, modelCatalogState, sessionModel, data?.selectedOrganizationId, selectedOrganizationId, rpc, workspaces, account.id, account.platform, t])

      const confirmSendTaskPrompt = React.useCallback(() => {
        submitConfirmedTaskPrompt(true)
      }, [submitConfirmedTaskPrompt])

      const skipSendTaskPrompt = React.useCallback(() => {
        submitConfirmedTaskPrompt(false)
      }, [submitConfirmedTaskPrompt])

      // 多选=为多个环境各生成一份开工提示词，绝不揉进同一份；持久化上次选择。
      const toggleTaskSpecVariant = React.useCallback((variant) => {
        if (cloneState.status !== 'confirm-prompt' || cloneState.submitting) return
        const current = normalizeSpecVariants(cloneState.specVariants)
        const clean = String(variant || '').trim().toLowerCase()
        let nextList
        if (current.includes(clean)) {
          if (current.length <= 1) return
          nextList = current.filter(item => item !== clean)
        } else {
          nextList = SPEC_VARIANT_IDS.filter(item => item === clean || current.includes(item))
        }
        const nextDispatch = resolveDispatchVariant(nextList)
        const dispatchChanged = nextDispatch !== resolveDispatchVariant(current)
        const snapshot = {
          ...cloneState,
          specVariants: nextList,
          dispatchVariant: nextDispatch,
          error: '',
        }
        setCloneState(snapshot)
        void (async () => {
          if (typeof onSaveAutoPrompt === 'function') {
            try { await onSaveAutoPrompt({ ...normalizeAutoPromptConfig(autoPrompt), specVariants: nextList }) } catch (_error) { /* 持久化失败不阻塞生成 */ }
          }
          try {
            // 为新增的环境版本补渲染一份；派发版本变化时用新 dsh 版本重置草稿。
            const missing = nextList.filter(item => !(cloneState.variantPrompts || {})[item] || dispatchChanged)
            const fetched = await Promise.all(missing.map(async (item) => [
              item,
              await callRpc(rpc, 'renderPrompt', { ...buildTaskPromptRequest(snapshot, account, autoPrompt), variant: item }),
            ]))
            const additions = Object.fromEntries(fetched.map(([item, res]) => [item, res?.rendered || res?.prompt || '']))
            const dispatchText = additions[nextDispatch] || (cloneState.variantPrompts || {})[nextDispatch] || ''
            setCloneState(previous => (previous.status === 'confirm-prompt'
              ? {
                  ...previous,
                  variantPrompts: { ...(previous.variantPrompts || {}), ...additions },
                  promptDraft: dispatchText || previous.promptDraft,
                  error: '',
                }
              : previous))
          } catch (err) {
            setCloneState(previous => (previous.status === 'confirm-prompt'
              ? { ...previous, error: err?.message || t('workflowPromptSourceError') }
              : previous))
          }
        })()
      }, [cloneState, rpc, autoPrompt, account.id, account.platform, onSaveAutoPrompt, t])

      const updateTaskBaseBranch = React.useCallback((nextBaseBranch) => {
        setCloneState(previous => (previous.status === 'confirm-prompt' && !previous.submitting
          ? {
              ...previous,
              baseBranch: nextBaseBranch,
              promptDraft: syncBaseBranchInPrompt(previous.promptDraft, nextBaseBranch),
              error: '',
            }
          : previous))
      }, [])

      const refreshTaskPrompt = React.useCallback((snapshot, loadServer = false) => {
        void (async () => {
          let effective = snapshot
          if (loadServer && snapshot.mode === 'integration') {
            let nextInt = defaultIntegrationForm(snapshot.integration)
            let loadedCoordination = null
            if (nextInt.needsRemoteLookup) {
              const orgId = snapshot.issue?.organizationId || data?.selectedOrganizationId || selectedOrganizationId
              const remoteCtx = await callRpc(rpc, 'resolveIntegrationContext', {
                accountId: account.id,
                organizationId: orgId,
                issue: snapshot.issue,
                detail: snapshot.detail,
                candidateItems: items,
              }).catch(() => null)
              if (remoteCtx?.relation) {
                loadedCoordination = remoteCtx.coordination || null
                nextInt = integrationFormFromRelation(nextInt, remoteCtx.relation, loadedCoordination, false)
              }
            }
            if (!loadedCoordination) {
              const server = nextInt.featureSlug
                ? await callRpc(rpc, 'getIntegrationCoordination', {
                    featureSlug: nextInt.featureSlug,
                  })
                : null
              nextInt = integrationFormFromCoordination(nextInt, server?.coordination || null)
            }
            const nextBase = nextInt.role === 'parent'
              ? (snapshot.baseBranch === nextInt.integrationBranch ? '' : snapshot.baseBranch)
              : (nextInt.integrationBranch || snapshot.baseBranch)
            effective = { ...snapshot, integration: nextInt, baseBranch: nextBase }
            setCloneState(previous => applyIntegrationTruth(previous, effective, snapshot))
          }
          const rendered = await callRpc(
            rpc,
            'renderPrompt',
            buildTaskPromptRequest(effective, account, autoPrompt),
          )
          setCloneState(previous => {
            const next = applyTaskPromptResult(previous, effective, rendered)
            const dispatchV = effective.dispatchVariant || 'dsh'
            if (next === previous || !next.variantPrompts) return next
            return { ...next, variantPrompts: { ...next.variantPrompts, [dispatchV]: next.promptDraft } }
          })
        })().catch((err) => {
          setCloneState(previous => (taskPromptContextMatches(previous, snapshot)
            ? { ...previous, error: err?.message || t('workflowPromptSourceError') }
            : previous))
        })
      }, [rpc, autoPrompt, account.id, account.platform, data?.selectedOrganizationId, selectedOrganizationId, items, t])

      const updateTaskMode = React.useCallback((nextMode) => {
        const nextSnapshot = deriveTaskModeSnapshot(cloneState, nextMode, items)
        if (nextSnapshot === cloneState || !nextSnapshot.issue || !rpc) return
        setCloneState(nextSnapshot)
        refreshTaskPrompt(nextSnapshot, nextSnapshot.mode === 'integration')
      }, [cloneState, items, rpc, refreshTaskPrompt])

      const updateTaskIntegration = React.useCallback((nextIntegration) => {
        const previous = cloneState
        if (previous.status !== 'confirm-prompt' || previous.submitting) return
        const clean = syncDerivedIntegrationBranches(previous.integration, { ...nextIntegration, needsRemoteLookup: false })
        const nextBaseBranch = previous.mode === 'integration' && clean.role !== 'parent' && clean.integrationBranch
          ? clean.integrationBranch
          : previous.baseBranch
        const nextSnapshot = {
          ...previous,
          integration: clean,
          baseBranch: nextBaseBranch,
          promptDraft: nextBaseBranch !== previous.baseBranch
            ? syncBaseBranchInPrompt(previous.promptDraft, nextBaseBranch)
            : previous.promptDraft,
          error: '',
        }
        setCloneState(nextSnapshot)
        const loadServer = clean.featureSlug !== previous.integration?.featureSlug
          || clean.sliceId !== previous.integration?.sliceId
        refreshTaskPrompt(nextSnapshot, loadServer)
      }, [cloneState, refreshTaskPrompt])

      const updateTaskPromptDraft = React.useCallback((nextText) => {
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
          issue: null,
          detail: null,
          actionKind: 'start',
          mode: 'direct',
          baseBranch: '',
          integration: defaultIntegrationForm(),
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

      const openReviewHandoff = React.useCallback((issue, detail = null) => {
        if (!issue?.id || !rpc) return
        setReviewState({
          open: true,
          loading: true,
          busy: false,
          issue,
          detail: detail || issue,
          order: null,
          workflowId: '',
          statusText: '',
          packet: null,
          fixedPrompt: '',
          dualBotRequest: '',
          topology: 'implementer-subagent',
          specRef: '',
          selfReportedVerification: '',
          reportText: '',
          verifyResult: null,
          error: '',
        })
        void callRpc(rpc, 'getWorkflowOrder', {
          taskId: issue.id,
          branch: buildTaskWorktreeBranch(issue),
        }).then(async (res) => {
          const order = await reconcileOrderWithTerminalTicket(rpc, res?.order || null, detail, issue)
          setReviewState(previous => (previous.open && previous.issue?.id === issue.id
            ? {
                ...previous,
                loading: false,
                order,
                workflowId: order?.workflowId || '',
                statusText: order?.status || '',
                specRef: order?.specRef || '',
                packet: order?.review?.packet || null,
              }
            : previous))
          // 自动化补强：打开交接即视为派评意图——研发中/整改中且无既有交接包时自动生成，
          // 省掉一次手动点击；已有交接包（含已重生成过）时不重复触发，保证幂等。
          const autoEligible = order?.workflowId
            && !order?.review?.packet
            && ['研发中', '整改中'].includes(order?.status || '')
          if (!autoEligible) return
          setReviewState(previous => (previous.open && previous.issue?.id === issue.id
            ? { ...previous, busy: true, error: '', verifyResult: null }
            : previous))
          void callRpc(rpc, 'prepareReviewHandoff', {
            workflowId: order.workflowId,
            topology: 'implementer-subagent',
            taskName: reviewHandoffTaskName(detail || issue, issue),
            taskUrl: taskIssueUrl(account?.platform, issue, detail || issue),
          }).then((genRes) => {
            setReviewState(previous => (previous.open && previous.issue?.id === issue.id
              ? { ...previous, autoGenerated: true, ...reviewHandoffPreparedPatch(genRes, order) }
              : previous))
          }).catch((err) => {
            setReviewState(previous => (previous.open && previous.issue?.id === issue.id
              ? { ...previous, busy: false, error: err?.message || '自动生成评审交接包失败。' }
              : previous))
          })
        }).catch((err) => {
          setReviewState(previous => (previous.open && previous.issue?.id === issue.id
            ? { ...previous, loading: false, error: err?.message || '读取派工单失败。' }
            : previous))
        })
      }, [rpc])

      const updateReviewState = React.useCallback((patch) => {
        setReviewState(previous => ({ ...previous, ...patch }))
      }, [])

      const closeReviewHandoff = React.useCallback(() => {
        setReviewState(previous => ({ ...previous, open: false }))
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
            h('h2', null, t('unsupportedIssues')),
            h('p', null, t('unsupportedDescription')),
          ),
        )
      }
      if (!rpc) {
        return h('section', { className: `${CN}__issues` },
          accountTools && h('div', { className: `${CN}__issueToolbar` },
            h('div', { className: `${CN}__issueToolbarLeft` }, accountTools),
          ),
          h('p', { className: `${CN}__error`, role: 'alert' }, t('issueUnavailable')),
        )
      }

      const orgOptions = isGitHub
        ? [
            { value: 'all', label: t('allOwners') },
            ...organizations.map(item => ({ value: item.id, label: item.name })),
          ]
        : organizations.map(item => ({ value: item.id, label: item.name }))
      const projectOptions = [
        { value: 'all', label: isGitHub ? t('allRepositories') : t('allProjects') },
        ...projects.map(item => ({ value: item.id, label: item.name })),
      ]
      const summaryText = formatTotalSummary(t, {
        loadedCount: items.length,
        hasMore,
        totalCount: effectiveTotalCount,
        countStatus: countState.status,
        countTruncated: countState.truncated || Boolean(data?.truncated),
        unitLabel: isGitHub ? t('githubIssueCount') : t('issueCount'),
      })
      const scopeOptions = [
        { value: 'related', label: t('scopeRelated') },
        { value: 'all', label: t('scopeAll') },
        { value: 'assigned', label: t('scopeAssigned') },
        { value: 'participant', label: t('scopeParticipant') },
      ]
      const applyKeyword = () => setKeyword(String(keywordDraft || '').trim())
      const handleWorkItemSaved = (saved) => {
        const targetId = String(saved?.createdId || '').trim()
        if (targetId) {
          pendingSelectRef.current = targetId
          setPendingSelectId(targetId)
        }
        setReload(value => value + 1)
      }

      return h('section', { className: `${CN}__issues`, 'aria-label': isGitHub ? t('githubIssues') : t('issues'), 'aria-busy': loading || loadingMore },
        h('div', { className: `${CN}__issueToolbar` },
          h('div', { className: `${CN}__issueToolbarLeft` }, accountTools),
          h('div', { className: `${CN}__issueToolbarRight` },
            !isGitHub && h('div', { className: `${CN}__scopeGroup`, role: 'group', 'aria-label': t('workitemScopeLabel') },
              scopeOptions.map(option => h('button', {
                key: option.value, type: 'button',
                className: `${CN}__scopeButton${scope === option.value ? ' is-active' : ''}`,
                'data-action': 'set-scope', 'data-scope': option.value,
                'aria-pressed': scope === option.value,
                disabled: loading,
                onClick: () => setScope(option.value),
              }, option.label))),
            data && h(NativeSelect, {
              className: `${CN}__filterSelect`,
              value: selectedOrganizationId,
              options: orgOptions,
              disabled: loading || orgOptions.length === 0 || (isGitHub && organizations.length === 0),
              ariaLabel: isGitHub ? t('owner') : t('organization'),
              placeholder: isGitHub ? t('allOwners') : t('organization'),
              onChange: nextOrg => { setOrganizationId(nextOrg); setProjectId('all') },
            }),
            data && h(NativeSelect, {
              className: `${CN}__filterSelect`,
              value: selectedProjectId,
              options: projectOptions,
              disabled: loading || projects.length === 0,
              ariaLabel: isGitHub ? t('repository') : t('project'),
              placeholder: isGitHub ? t('allRepositories') : t('allProjects'),
              onChange: nextProject => setProjectId(nextProject),
            }),
            !isGitHub && h('input', {
              type: 'search', className: `${CN}__textInput ${CN}__keywordInput`,
              'data-role': 'workitem-keyword-input', 'aria-label': t('keywordPlaceholder'),
              placeholder: t('keywordPlaceholder'), value: keywordDraft,
              disabled: loading,
              onChange: event => setKeywordDraft(event.target.value),
              onKeyDown: event => { if (event.key === 'Enter') { event.preventDefault(); applyKeyword() } },
            }),
            !isGitHub && h('button', {
              type: 'button', className: `${CN}__button`, 'data-action': 'search-items',
              disabled: loading, onClick: applyKeyword,
            }, t('searchAction')),
            !isGitHub && h('button', {
              type: 'button', className: `${CN}__button ${CN}__buttonPrimary`, 'data-action': 'open-create-workitem',
              onClick: () => setCreateOpen(true),
            }, h(PlusIcon), t('createWorkItemAction')),
            h('button', {
              type: 'button', className: `${CN}__button`, disabled: loading,
              onClick: () => setReload(value => value + 1),
            }, h(RefreshIcon), loading ? t('refreshing') : t('refresh')),
          ),
        ),
        loading && h('p', { className: `${CN}__status`, role: 'status' }, isGitHub ? t('githubIssuesLoading') : t('issuesLoading')),
        state.status === 'error' && h('div', { className: `${CN}__issueError`, role: 'alert' },
          h('p', { className: `${CN}__error` }, state.error),
          h('button', { type: 'button', className: `${CN}__button`, onClick: () => setReload(value => value + 1) }, t('retry')),
        ),
        !isGitHub && data && !loading && organizations.length === 0 && h('p', { className: `${CN}__status` }, t('noOrganizations')),
        !isGitHub && data && !loading && organizations.length > 0 && projects.length === 0 && h('p', { className: `${CN}__status` }, t('noProjects')),
        isGitHub && data && !loading && items.length === 0 && projects.length === 0 && h('p', { className: `${CN}__status` }, t('noRepositories')),
        (data?.truncated || countState.truncated) && h('p', { className: `${CN}__warning`, role: 'status' }, t('truncated')),
        !isGitHub && data && !loading && items.length === 0 && organizations.length > 0 && projects.length > 0 && h('div', { className: `${CN}__issueEmpty` },
          h('h3', null, t('noIssues')),
          h('p', null, t('noIssuesDescription')),
        ),
        isGitHub && data && !loading && items.length === 0 && projects.length > 0 && h('div', { className: `${CN}__issueEmpty` },
          h('h3', null, t('noGithubIssues')),
          h('p', null, t('noGithubIssuesDescription')),
        ),
        items.length > 0 && h('div', { className: `${CN}__split` },
          h('div', { className: `${CN}__listPane` },
            h('div', { className: `${CN}__listHeader` },
              h('span', { className: `${CN}__issueSummary` }, summaryText),
            ),
            h('div', { className: `${CN}__listScroll` },
              items.map(issue =>
                h(IssueListItem, {
                  key: issue.id,
                  t,
                  issue,
                  selected: activeIssue?.id === issue.id,
                  cloning: (cloneState.status === 'preparing-prompt'
                    || cloneState.status === 'loading'
                    || cloneState.status === 'opening-workspace'
                    || cloneState.status === 'starting-agent'
                    || Boolean(cloneState.submitting))
                    && cloneState.issue?.id === issue.id,
                  onSelect: () => setSelectedIssueId(issue.id),
                  onStartOrContinue: startCloneRepos,
                })),
              !loading && hasMore && h('div', {
                ref: sentinelRef, className: `${CN}__loadMoreSentinel`, 'aria-hidden': true,
              }),
              !loading && loadingMore && h('p', {
                className: `${CN}__status ${CN}__loadMoreStatus`, role: 'status',
              }, isGitHub ? t('loadingMoreGithub') : t('loadingMore')),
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
              }, isGitHub ? t('noMoreGithubIssues') : t('noMoreIssues')),
            ),
          ),
          h('div', { className: `${CN}__detailPane` },
            h(IssueDetailPane, {
              t,
              rpc,
              platform: account.platform,
              accountId: account.id,
              organizationId: activeIssue?.organizationId || data?.selectedOrganizationId || selectedOrganizationId,
              issue: activeIssue,
              onOpenReviewHandoff: openReviewHandoff,
              onStartOrContinue: startCloneRepos,
              onWorkItemSaved: handleWorkItemSaved,
              projects,
              defaultProjectId: selectedProjectId !== 'all' ? selectedProjectId : '',
            }),
          ),
        ),
        createOpen && h(WorkItemFormModal, {
          t, rpc, accountId: account.id, organizationId: selectedOrganizationId || data?.selectedOrganizationId || '',
          platform: account.platform, mode: 'create', issue: null, detail: null, relations: [],
          projects, defaultProjectId: selectedProjectId !== 'all' ? selectedProjectId : (projects[0]?.id || ''),
          onClose: () => setCreateOpen(false), onSaved: handleWorkItemSaved,
        }),
        h(TaskCloneModal, {
          t,
          platform: account.platform,
          cloneState,
          onClose: closeCloneModal,
          onRetry: () => startCloneRepos(cloneState.issue, cloneState.actionKind),
          onPromptDraftChange: updateTaskPromptDraft,
          onBaseBranchChange: updateTaskBaseBranch,
          onModeChange: updateTaskMode,
          onIntegrationChange: updateTaskIntegration,
          onConfirmSend: confirmSendTaskPrompt,
          onSkipSend: skipSendTaskPrompt,
          modelCatalogState,
          sessionModel,
          onSessionModelChange: setSessionModel,
          onSpecVariantToggle: toggleTaskSpecVariant,
        }),
        h(ReviewHandoffModal, {
          t,
          rpc,
          platform: account.platform,
          reviewState,
          onClose: closeReviewHandoff,
          onUpdate: updateReviewState,
        }),
      )
    }
