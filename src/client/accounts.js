// Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
    // no imports/exports here; shared helpers come from sibling fragments.

    function codeupOAuthErrorMessage(error, fallback) {
      return error && typeof error.message === 'string' && error.message ? error.message : fallback
    }

    function CodeupOAuthPanel({ t, rpc, form, account, onCompleted }) {
      const existingId = account && account.id ? account.id : ''
      const [phase, setPhase] = React.useState('idle')
      const [authorizeUrl, setAuthorizeUrl] = React.useState('')
      const [error, setError] = React.useState('')
      const [connected, setConnected] = React.useState(false)
      const [profile, setProfile] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const runRef = React.useRef(0)
      const popupRef = React.useRef(null)
      const aliveRef = React.useRef(true)
      const newAccountIdRef = React.useRef('')

      React.useEffect(() => {
        aliveRef.current = true
        return () => {
          aliveRef.current = false
          runRef.current += 1
          const popup = popupRef.current
          popupRef.current = null
          if (popup && !popup.closed) popup.close()
        }
      }, [])

      React.useEffect(() => {
        if (!existingId) return undefined
        let cancelled = false
        void callRpc(rpc, 'codeupOAuthStatus', { accountId: existingId }).then((status) => {
          if (cancelled || !aliveRef.current) return
          setConnected(Boolean(status?.connected))
          setProfile(status?.profile || null)
        }).catch(() => {})
        return () => { cancelled = true }
      }, [existingId, rpc])

      const closePopup = () => {
        const popup = popupRef.current
        popupRef.current = null
        if (popup && !popup.closed) popup.close()
      }

      const finishAuthorized = async (accountId, runId, status) => {
        if (runRef.current !== runId || !aliveRef.current) return
        const nextProfile = status.profile || null
        setProfile(nextProfile)
        setConnected(true)
        setAuthorizeUrl('')
        if (!existingId) {
          const rawName = String(nextProfile?.username || nextProfile?.name || '').trim()
          const username = (rawName || t('codeupOAuthDefaultUser')).slice(0, 100)
          const latest = form.getSnapshot()
          const current = latest.value?.accounts ?? []
          const duplicate = current.some(item => item.id !== accountId
            && item.platform === 'codeup'
            && String(item.username || '').toLowerCase() === username.toLowerCase())
          if (duplicate) {
            try { await callRpc(rpc, 'codeupOAuthLogout', { accountId }) } catch {}
            if (runRef.current === runId) {
              setConnected(false)
              setBusy(false)
              setPhase('error')
              setError(t('duplicate'))
            }
            return
          }
          let accepted = false
          try {
            accepted = await form.mutate([
              { op: 'set', path: ['accounts'], value: [...current, { id: accountId, platform: 'codeup', username }] },
              { op: 'set', path: ['selectedAccountId'], value: accountId },
            ], latest.revision)
          } catch (_error) { accepted = false }
          if (!accepted) {
            setBusy(false)
            setPhase('error')
            setError(t('accountSaveError'))
            return
          }
        }
        setBusy(false)
        setPhase('connected')
        if (typeof onCompleted === 'function') onCompleted()
      }

      const pollOAuth = async (accountId, started, runId) => {
        const deadline = Number(started?.expiresAt) || (Date.now() + 310000)
        let failures = 0
        while (Date.now() < deadline) {
          await new Promise(resolve => setTimeout(resolve, 800))
          if (runRef.current !== runId || !aliveRef.current) return
          let status
          try {
            status = await callRpc(rpc, 'codeupOAuthStatus', { accountId })
            failures = 0
          } catch (_error) {
            failures += 1
            if (failures >= 3) {
              setBusy(false)
              setPhase('error')
              setError(t('codeupOAuthStatusError'))
              return
            }
            continue
          }
          const attempt = status?.attempt
          if (!attempt || attempt.id !== started.attemptId) continue
          if (attempt.state === 'failed') {
            setBusy(false)
            setPhase('error')
            setError(attempt.error || t('codeupOAuthFailed'))
            return
          }
          if (attempt.state === 'cancelled') {
            setBusy(false)
            setPhase('idle')
            setAuthorizeUrl('')
            return
          }
          if (attempt.state === 'authorized') {
            await finishAuthorized(accountId, runId, status)
            return
          }
        }
        if (runRef.current === runId) {
          setBusy(false)
          setPhase('error')
          setError(t('codeupOAuthTimeout'))
        }
      }

      const startOAuth = () => {
        if (busy || phase === 'pending' || phase === 'starting') return
        if (!newAccountIdRef.current && !existingId) newAccountIdRef.current = globalThis.crypto.randomUUID()
        const accountId = existingId || newAccountIdRef.current
        const runId = runRef.current + 1
        runRef.current = runId
        let popup = null
        try {
          if (typeof window !== 'undefined' && typeof window.open === 'function') {
            popup = window.open('about:blank', '_blank')
          }
        } catch (_error) { popup = null }
        popupRef.current = popup
        if (popup) { try { popup.opener = null } catch (_error) {} }
        setPhase('starting')
        setError('')
        setAuthorizeUrl('')
        setBusy(true)
        void (async () => {
          try {
            const started = await callRpc(rpc, 'codeupOAuthLogin', { accountId })
            if (runRef.current !== runId || !aliveRef.current) return
            setBusy(false)
            setPhase('pending')
            setAuthorizeUrl(started.authorizeUrl || '')
            if (popup && !popup.closed) {
              try { popup.location.replace(started.authorizeUrl) } catch (_error) { closePopup() }
            }
            await pollOAuth(accountId, started, runId)
          } catch (_error) {
            closePopup()
            if (runRef.current !== runId || !aliveRef.current) return
            setBusy(false)
            setPhase('error')
            setError(codeupOAuthErrorMessage(_error, t('codeupOAuthFailed')))
          }
        })()
      }

      const cancelOAuth = () => {
        const accountId = existingId || newAccountIdRef.current
        runRef.current += 1
        closePopup()
        setBusy(false)
        setPhase('idle')
        setAuthorizeUrl('')
        setError('')
        if (accountId) void callRpc(rpc, 'codeupOAuthCancel', { accountId }).catch(() => {})
      }

      const logoutOAuth = () => {
        if (!existingId || busy) return
        setBusy(true)
        setError('')
        void (async () => {
          try {
            await callRpc(rpc, 'codeupOAuthLogout', { accountId: existingId })
            if (!aliveRef.current) return
            setConnected(false)
            setProfile(null)
          } catch (_error) {
            if (aliveRef.current) setError(codeupOAuthErrorMessage(_error, t('codeupOAuthLogoutError')))
          } finally {
            if (aliveRef.current) setBusy(false)
          }
        })()
      }

      const pending = phase === 'pending' || phase === 'starting'
      return h('div', { className: `${CN}__oauthPanel` },
        h('p', { className: `${CN}__oauthTitle` }, t('codeupOAuthTitle')),
        h('p', { className: `${CN}__hint` }, t('codeupOAuthDescription')),
        connected && h('p', { className: `${CN}__oauthConnected`, role: 'status' },
          t('codeupOAuthConnected') + (profile?.username ? ` · ${profile.username}` : '')),
        existingId && !connected && phase !== 'pending' && h('p', { className: `${CN}__hint` }, t('codeupOAuthNotConnected')),
        phase === 'starting' && h('p', { className: `${CN}__hint` }, t('codeupOAuthStarting')),
        phase === 'pending' && h('div', { className: `${CN}__oauthPending` },
          h('p', { className: `${CN}__hint` }, t('codeupOAuthPending')),
          authorizeUrl && h('a', {
            href: authorizeUrl, target: '_blank', rel: 'noopener noreferrer',
            className: `${CN}__oauthLink`, 'data-action': 'codeup-oauth-open',
          }, t('codeupOAuthOpenPage'))),
        error && h('p', { className: `${CN}__error`, role: 'alert' }, error),
        h('div', { className: `${CN}__oauthActions` },
          !pending && h('button', {
            type: 'button',
            className: `${CN}__button${connected ? '' : ` ${CN}__buttonPrimary`}`,
            'data-action': 'codeup-oauth-login',
            disabled: busy,
            onClick: startOAuth,
          }, busy ? t('codeupOAuthStarting') : (existingId ? t('codeupOAuthReauthorize') : t('codeupOAuthLogin'))),
          phase === 'pending' && h('button', {
            type: 'button', className: `${CN}__button`, 'data-action': 'codeup-oauth-cancel',
            onClick: cancelOAuth,
          }, t('codeupOAuthCancel')),
          existingId && connected && !pending && h('button', {
            type: 'button', className: `${CN}__button`, 'data-action': 'codeup-oauth-logout',
            disabled: busy, onClick: logoutOAuth,
          }, busy ? t('codeupOAuthLoggingOut') : t('codeupOAuthLogout'))),
      )
    }

    function AccountFormFields({
      t, formId, busy, error, mode, platform, setPlatform,
      username, setUsername, token, setToken, onSubmit,
      rpc, form, account, onOAuthCompleted,
    }) {
      const editing = mode === 'edit'
      const platformOptions = PLATFORMS.map(item => ({ value: item.id, label: item.name }))
      return h('form', {
        id: formId,
        className: `${CN}__modalForm`,
        onSubmit,
        'aria-label': editing ? t('editFormTitle') : t('formTitle'),
      },
      error && h('p', { className: `${CN}__error`, role: 'alert' }, t(error)),
      h('fieldset', { className: `${CN}__fields`, disabled: busy },
        h('div', { className: `${CN}__field` },
          h('label', { htmlFor: `${formId}-platform` }, t('platform')),
          h(NativeSelect, {
            id: `${formId}-platform`,
            className: `${CN}__formSelect`,
            value: platform,
            options: platformOptions,
            disabled: busy,
            ariaLabel: t('platform'),
            onChange: setPlatform,
          }),
        ),
        platform === 'codeup' && h('div', { className: `${CN}__oauthSection` },
          h(CodeupOAuthPanel, { t, rpc, form, account: account || null, onCompleted: onOAuthCompleted }),
          h('p', { className: `${CN}__oauthDivider` }, t('codeupOAuthManualDivider')),
        ),
        h('div', { className: `${CN}__field` },
          h('label', { htmlFor: `${formId}-username` }, t('username')),
          h('input', {
            id: `${formId}-username`, type: 'text', value: username, required: true,
            maxLength: 100, autoComplete: 'off', placeholder: t('usernamePlaceholder'),
            onChange: event => setUsername(event.target.value),
          }),
        ),
        h('div', { className: `${CN}__field` },
          h('label', { htmlFor: `${formId}-token` }, t('token')),
          h('input', {
            id: `${formId}-token`, type: 'password', value: token, required: !editing,
            maxLength: 4096, autoComplete: 'off', spellCheck: false,
            placeholder: t('tokenPlaceholder'), onChange: event => setToken(event.target.value),
          }),
          h('p', { className: `${CN}__hint` }, editing ? t('editTokenHint') : t('tokenHint')),
        ),
      ))
    }

    function AccountListContent({
      t, accounts, selectedId, deletingId, busy, canWrite, error,
      onEdit, onRequestDelete, onCancelDelete, onConfirmDelete,
    }) {
      return h('div', { className: `${CN}__accountListWrap` },
        error && h('p', { className: `${CN}__error`, role: 'alert' }, t(error)),
        accounts.length === 0
          ? h('p', { className: `${CN}__status` }, t('accountListEmpty'))
          : h('ul', { className: `${CN}__accountList` }, accounts.map(account => {
              const isCurrent = account.id === selectedId
              const isConfirming = deletingId === account.id
              return h('li', { key: account.id, className: `${CN}__accountRow` },
                h('div', { className: `${CN}__accountRowMain` },
                  h('div', { className: `${CN}__accountRowInfo` },
                    h('span', { className: `${CN}__platformTag` }, platformName(account.platform)),
                    h('span', { className: `${CN}__accountRowName` }, account.username),
                    isCurrent && h('span', { className: `${CN}__currentTag` }, t('currentAccount')),
                  ),
                  !isConfirming && h('div', { className: `${CN}__accountRowActions` },
                    h('button', {
                      type: 'button',
                      className: `${CN}__button ${CN}__buttonSm`,
                      disabled: busy || !canWrite,
                      onClick: () => onEdit(account),
                    }, h(EditIcon), t('edit')),
                    h('button', {
                      type: 'button',
                      className: `${CN}__button ${CN}__buttonSm ${CN}__buttonDangerGhost`,
                      disabled: busy || !canWrite,
                      onClick: () => onRequestDelete(account.id),
                    }, h(TrashIcon), t('delete')),
                  ),
                ),
                isConfirming && h('div', {
                  className: `${CN}__rowConfirm`,
                  role: 'alertdialog',
                  'aria-label': t('confirmDeleteTitle'),
                },
                h('div', { className: `${CN}__confirmText` },
                  h('strong', null, `${t('confirmDeleteTitle')}：${platformName(account.platform)} · ${account.username}`),
                  h('p', null, t('confirmDeleteDescription'))),
                h('div', { className: `${CN}__formActions` },
                  h('button', {
                    type: 'button', className: `${CN}__button ${CN}__buttonSm`, disabled: busy,
                    onClick: onCancelDelete,
                  }, t('cancel')),
                  h('button', {
                    type: 'button', className: `${CN}__button ${CN}__buttonSm ${CN}__buttonDanger`, disabled: busy,
                    onClick: () => onConfirmDelete(account),
                  }, t('confirmDeleteAction')))),
              )
            })),
      )
    }

    function PromptSettingsModal({ t, rpc, open, initialConfig, canWrite, onClose, onSave }) {
      const normalized = normalizeAutoPromptConfig(initialConfig)
      const [enabled, setEnabled] = React.useState(normalized.enabled)
      const [confirmBeforeSend, setConfirmBeforeSend] = React.useState(normalized.confirmBeforeSend)
      const [activeTab, setActiveTab] = React.useState('taskStart')
      const [taskStart, setTaskStart] = React.useState(normalized.taskStart)
      const [taskContinue, setTaskContinue] = React.useState(normalized.taskContinue)
      const [prHandle, setPrHandle] = React.useState(normalized.prHandle)
      const [saving, setSaving] = React.useState(false)
      const [saveError, setSaveError] = React.useState('')
      const [sourceState, setSourceState] = React.useState({
        status: 'loading',
        templates: null,
        sourcePath: '',
        error: '',
      })

      React.useEffect(() => {
        if (!open) return undefined
        if (!rpc) {
          setSourceState({
            status: 'error',
            templates: null,
            sourcePath: '',
            error: t('workflowPromptSourceError'),
          })
          return undefined
        }
        const controller = new AbortController()
        setSourceState({ status: 'loading', templates: null, sourcePath: '', error: '' })
        void callRpc(rpc, 'promptTemplates', {}, controller.signal).then((data) => {
          if (controller.signal.aborted) return
          const templates = {
            taskStart: typeof data?.taskStart === 'string' ? data.taskStart : '',
            taskContinue: typeof data?.taskContinue === 'string' ? data.taskContinue : '',
            prHandle: typeof data?.prHandle === 'string' ? data.prHandle : '',
          }
          setSourceState({
            status: 'ready',
            templates,
            sourcePath: data?.sourcePath || '',
            error: '',
          })
          setTaskStart(prev => (prev ? prev : templates.taskStart))
          setTaskContinue(prev => (prev ? prev : templates.taskContinue))
          setPrHandle(prev => (prev ? prev : templates.prHandle))
        }).catch((error) => {
          if (controller.signal.aborted) return
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error?.message || t('workflowPromptSourceError'))
          setSourceState({
            status: 'error',
            templates: null,
            sourcePath: '',
            error: message,
          })
        })
        return () => { controller.abort() }
      }, [open, rpc, t])

      if (!open) return null

      const sourceDefaults = sourceState.status === 'ready' ? sourceState.templates : null
      const tabs = [
        { id: 'taskStart', label: t('promptSettingsTabTaskStart'), defaultValue: sourceDefaults?.taskStart || '', vars: TASK_PROMPT_VARS },
        { id: 'taskContinue', label: t('promptSettingsTabTaskContinue'), defaultValue: sourceDefaults?.taskContinue || '', vars: TASK_PROMPT_VARS },
        { id: 'prHandle', label: t('promptSettingsTabPrHandle'), defaultValue: sourceDefaults?.prHandle || '', vars: PR_PROMPT_VARS },
      ]
      const currentTab = tabs.find(item => item.id === activeTab) || tabs[0]
      const currentValue = activeTab === 'taskContinue'
        ? taskContinue
        : activeTab === 'prHandle'
          ? prHandle
          : taskStart
      const setCurrentValue = (next) => {
        if (activeTab === 'taskContinue') setTaskContinue(next)
        else if (activeTab === 'prHandle') setPrHandle(next)
        else setTaskStart(next)
      }
      const insertVar = (varName) => {
        const token = `{{${varName}}}`
        setCurrentValue(currentValue ? `${currentValue}${currentValue.endsWith('\n') || currentValue.endsWith(' ') ? '' : ' '}${token}` : token)
      }
      const resetCurrent = () => {
        if (!sourceDefaults) return
        setCurrentValue(currentTab.defaultValue)
      }
      const handleSave = () => {
        if (saving || !canWrite) return
        setSaving(true)
        setSaveError('')
        const nextConfig = {
          enabled: Boolean(enabled),
          confirmBeforeSend: Boolean(confirmBeforeSend),
          taskStart: sourceDefaults && taskStart.trim() === sourceDefaults.taskStart.trim() ? '' : taskStart,
          taskContinue: sourceDefaults && taskContinue.trim() === sourceDefaults.taskContinue.trim() ? '' : taskContinue,
          prHandle: sourceDefaults && prHandle.trim() === sourceDefaults.prHandle.trim() ? '' : prHandle,
        }
        void Promise.resolve(onSave(nextConfig)).then((saved) => {
          if (saved) {
            onClose()
          } else {
            setSaveError(t('promptSettingsSaveError'))
          }
        }).catch(() => {
          setSaveError(t('promptSettingsSaveError'))
        }).finally(() => {
          setSaving(false)
        })
      }

      const footer = [
        h('button', {
          key: 'reset',
          type: 'button',
          className: `${CN}__button`,
          'data-action': 'reset-prompt-template',
          disabled: saving || !canWrite || sourceState.status !== 'ready',
          onClick: resetCurrent,
        }, t('promptSettingsReset')),
        h('button', {
          key: 'cancel',
          type: 'button',
          className: `${CN}__button`,
          disabled: saving,
          onClick: onClose,
        }, t('cancel')),
        h('button', {
          key: 'save',
          type: 'button',
          className: `${CN}__button ${CN}__buttonPrimary`,
          'data-action': 'save-prompt-settings',
          disabled: saving || !canWrite,
          onClick: handleSave,
        }, t('promptSettingsSave')),
      ]

      return h(DialogModal, {
        open: true,
        className: `${CN}__promptModal`,
        title: t('promptSettingsTitle'),
        closeLabel: t('close'),
        onClose: saving ? () => {} : onClose,
        footer,
      },
      h('div', { className: `${CN}__promptSettingsBody` },
        !canWrite && h('p', { className: `${CN}__warning`, role: 'note' }, t('promptSettingsReadonly')),
        sourceState.status === 'loading' && h('p', { className: `${CN}__status`, role: 'status' }, t('workflowPromptLoading')),
        sourceState.status === 'error' && h('p', { className: `${CN}__error`, role: 'alert', 'data-role': 'prompt-source-error' }, sourceState.error),
        sourceState.status === 'ready' && sourceState.sourcePath && h('p', { className: `${CN}__hint`, 'data-role': 'prompt-source-path' }, `模板真源：${sourceState.sourcePath}`),
        h('p', { className: `${CN}__hint`, 'data-role': 'prompt-custom-boundary-note' }, t('workflowPromptCustomNote')),
        saveError && h('p', { className: `${CN}__error`, role: 'alert' }, saveError),
        h('div', { className: `${CN}__promptToggleGroup` },
          h('label', { className: `${CN}__checkboxRow` },
            h('input', {
              type: 'checkbox',
              checked: enabled,
              disabled: saving || !canWrite,
              onChange: event => setEnabled(Boolean(event.target.checked)),
            }),
            h('span', null, t('promptSettingsEnabled')),
          ),
          h('label', { className: `${CN}__checkboxRow` },
            h('input', {
              type: 'checkbox',
              checked: confirmBeforeSend,
              disabled: saving || !canWrite || !enabled,
              onChange: event => setConfirmBeforeSend(Boolean(event.target.checked)),
            }),
            h('span', null, t('promptSettingsConfirm')),
          ),
        ),
        h('div', { className: `${CN}__promptTabs`, role: 'tablist', 'aria-label': t('promptSettingsTitle') },
          tabs.map(tab => h('button', {
            key: tab.id,
            type: 'button',
            role: 'tab',
            'aria-selected': activeTab === tab.id,
            'data-prompt-tab': tab.id,
            className: `${CN}__promptTab${activeTab === tab.id ? ' is-active' : ''}`,
            onClick: () => setActiveTab(tab.id),
          }, tab.label)),
        ),
        h('div', { className: `${CN}__promptEditorWrap` },
          h('label', { className: `${CN}__promptEditorLabel` }, t('promptSettingsTemplateLabel')),
          h('textarea', {
            className: `${CN}__promptTextarea`,
            rows: 10,
            value: currentValue,
            disabled: saving || !canWrite || !enabled,
            placeholder: t('promptSettingsTemplatePlaceholder'),
            'aria-label': `${currentTab.label} ${t('promptSettingsTemplateLabel')}`,
            onChange: event => setCurrentValue(event.target.value),
          }),
          h('div', { className: `${CN}__promptVarsWrap` },
            h('span', { className: `${CN}__hint` }, t('promptSettingsVarsHint')),
            h('div', { className: `${CN}__promptVars` }, currentTab.vars.map(varName => h('button', {
              key: varName,
              type: 'button',
              className: `${CN}__promptVarChip`,
              disabled: saving || !canWrite || !enabled,
              onClick: () => insertVar(varName),
            }, `{{${varName}}}`))),
          ),
        ),
      ))
    }

    function GitWorkbenchPage({ t, form, credentials, rpc, workspaces, uiWorkspace, modelsRemote, sessionRemote }) {
      const subscribe = React.useCallback(listener => form.subscribe(listener), [form])
      const getSnapshot = React.useCallback(() => form.getSnapshot(), [form])
      const snapshot = React.useSyncExternalStore(subscribe, getSnapshot)
      const accounts = snapshot.value?.accounts ?? []
      const autoPrompt = normalizeAutoPromptConfig(snapshot.value?.autoPrompt)
      const selected = accounts.find(account => account.id === snapshot.value?.selectedAccountId) ?? accounts[0]
      // modal: { kind: 'closed' | 'add' | 'list' | 'edit' | 'prompts', accountId?: string, returnToList?: boolean }
      const [modal, setModal] = React.useState({ kind: 'closed', accountId: '', returnToList: false })
      const [deletingId, setDeletingId] = React.useState('')
      const [platform, setPlatform] = React.useState('github')
      const [username, setUsername] = React.useState('')
      const [token, setToken] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [selectionBusy, setSelectionBusy] = React.useState(false)
      const [error, setError] = React.useState('')
      const [viewMode, setViewMode] = React.useState('tasks')
      const formId = React.useId()
      const [prRepoFilter, setPrRepoFilter] = React.useState('')
      const canWrite = snapshot.status === 'ready' && snapshot.writable
      const editingAccount = modal.kind === 'edit'
        ? accounts.find(item => item.id === modal.accountId) ?? null
        : null

      const resetFields = () => {
        setToken('')
        setUsername('')
        setPlatform('github')
      }
      const closeModal = () => {
        if (busy) return
        setModal({ kind: 'closed', accountId: '', returnToList: false })
        setDeletingId('')
        setError('')
        resetFields()
      }
      const openAddModal = (returnToList = false) => {
        setError('')
        setDeletingId('')
        resetFields()
        setModal({ kind: 'add', accountId: '', returnToList })
      }
      const openListModal = () => {
        setError('')
        setDeletingId('')
        resetFields()
        setModal({ kind: 'list', accountId: '', returnToList: false })
      }
      const openPromptSettingsModal = () => {
        setError('')
        setDeletingId('')
        setModal({ kind: 'prompts', accountId: '', returnToList: false })
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps -- plain helper, closures read latest snapshot
      const saveAutoPromptConfig = async (nextConfig) => {
        if (typeof form.set === 'function') {
          return Boolean(await form.set('autoPrompt', nextConfig))
        }
        const latest = form.getSnapshot()
        return Boolean(await form.mutate([{ op: 'set', path: ['autoPrompt'], value: nextConfig }], latest.revision))
      }
      const openEditAccount = (account) => {
        if (!account) return
        setError('')
        setDeletingId('')
        setPlatform(account.platform)
        setUsername(account.username)
        setToken('')
        setModal({ kind: 'edit', accountId: account.id, returnToList: true })
      }
      const backToAccountList = () => {
        if (busy) return
        setError('')
        setDeletingId('')
        resetFields()
        setModal({ kind: 'list', accountId: '', returnToList: false })
      }

      const submitAccountForm = (event) => {
        event.preventDefault()
        if (busy) return
        const isEditing = modal.kind === 'edit' && Boolean(editingAccount)
        const cleanUsername = username.trim()
        const cleanToken = token.trim()
        if (!cleanUsername || (!isEditing && !cleanToken)) {
          setError('required')
          return
        }
        const existing = form.getSnapshot().value?.accounts ?? []
        if (existing.some(item => item.id !== editingAccount?.id
          && item.platform === platform
          && item.username.toLowerCase() === cleanUsername.toLowerCase())) {
          setError('duplicate')
          return
        }
        setBusy(true)
        setError('')

        if (isEditing) {
          const target = editingAccount
          void (async () => {
            try {
              const latest = form.getSnapshot()
              const current = latest.value?.accounts ?? []
              const accepted = await form.mutate([
                { op: 'set', path: ['accounts'], value: current.map(item => item.id === target.id
                  ? { ...item, platform, username: cleanUsername }
                  : item) },
              ], latest.revision)
              if (!accepted) {
                setError('editError')
                return
              }
              if (cleanToken) {
                try {
                  const stored = await credentials.set(tokenRef(target.id), cleanToken)
                  if (!stored.ok) {
                    setError('tokenSaveError')
                    return
                  }
                } catch (_error) {
                  setError('tokenSaveError')
                  return
                }
              }
              if (target.platform === 'codeup' && platform !== 'codeup') {
                try { await callRpc(rpc, 'codeupOAuthLogout', { accountId: target.id }) } catch (_error) { /* Best effort. */ }
              }
              resetFields()
              setModal({ kind: 'list', accountId: '', returnToList: false })
            } catch (_error) {
              setError('editError')
            } finally {
              setBusy(false)
            }
          })()
          return
        }

        const accountId = globalThis.crypto.randomUUID()
        const ref = tokenRef(accountId)
        const returnToList = Boolean(modal.returnToList)
        let credentialAttempted = false
        let tokenStored = false
        let completed = false
        void (async () => {
          try {
            credentialAttempted = true
            const stored = await credentials.set(ref, cleanToken)
            if (!stored.ok) {
              setError('tokenSaveError')
              return
            }
            tokenStored = true
            const latest = form.getSnapshot()
            const current = latest.value?.accounts ?? []
            const newAccount = { id: accountId, platform, username: cleanUsername }
            const accepted = await form.mutate([
              { op: 'set', path: ['accounts'], value: [...current, newAccount] },
              { op: 'set', path: ['selectedAccountId'], value: accountId },
            ], latest.revision)
            if (!accepted) {
              setError('accountSaveError')
              return
            }
            completed = true
            resetFields()
            setModal(returnToList
              ? { kind: 'list', accountId: '', returnToList: false }
              : { kind: 'closed', accountId: '', returnToList: false })
          } catch (_error) {
            setError(tokenStored ? 'accountSaveError' : 'tokenSaveError')
          } finally {
            if (!completed && credentialAttempted) {
              try { await credentials.unset(ref) } catch (_error) { /* Best-effort rollback. */ }
            }
            setBusy(false)
          }
        })()
      }

      const confirmDeleteAccount = (target) => {
        if (!target || busy) return
        setBusy(true)
        setError('')
        void (async () => {
          try {
            const latest = form.getSnapshot()
            const current = latest.value?.accounts ?? []
            const remaining = current.filter(item => item.id !== target.id)
            const nextSelected = latest.value?.selectedAccountId === target.id
              ? (remaining[0]?.id ?? '')
              : (latest.value?.selectedAccountId ?? '')
            const accepted = await form.mutate([
              { op: 'set', path: ['accounts'], value: remaining },
              { op: 'set', path: ['selectedAccountId'], value: nextSelected },
            ], latest.revision)
            if (!accepted) {
              setError('deleteError')
              return
            }
            try { await credentials.unset(tokenRef(target.id)) } catch (_error) { /* Best effort. */ }
            if (target.platform === 'codeup') {
              try { await callRpc(rpc, 'codeupOAuthLogout', { accountId: target.id }) } catch (_error) { /* Best effort. */ }
            }
            setDeletingId('')
          } catch (_error) {
            setError('deleteError')
          } finally {
            setBusy(false)
          }
        })()
      }

      const completeOAuthAccount = () => {
        resetFields()
        setError('')
        setDeletingId('')
        const returnToList = modal.kind === 'edit' || modal.returnToList
        setModal(returnToList
          ? { kind: 'list', accountId: '', returnToList: false }
          : { kind: 'closed', accountId: '', returnToList: false })
      }

      const selectAccount = (accountId) => {
        if (selectionBusy || accountId === selected?.id) return
        setSelectionBusy(true)
        setError('')
        void (async () => {
          try {
            if (!await form.set('selectedAccountId', accountId)) setError('selectionSaveError')
          } catch (_error) {
            setError('selectionSaveError')
          } finally {
            setSelectionBusy(false)
          }
        })()
      }

      const accountOptions = accounts.map(account => ({
        value: account.id,
        label: `${platformName(account.platform)} · ${account.username}`,
      }))
      const viewModeOptions = [
        { value: 'tasks', label: t('viewTasks') },
        { value: 'repos', label: t('viewRepos') },
        { value: 'prs', label: t('viewPrs') },
      ]

      const accountTools = accounts.length > 0 && h('div', { className: `${CN}__accountTools` },
        h(NativeSelect, {
          className: `${CN}__accountSelect`,
          value: selected?.id ?? '',
          options: accountOptions,
          disabled: busy || selectionBusy || !canWrite,
          ariaLabel: t('accountSelect'),
          onChange: selectAccount,
        }),
        h(NativeSelect, {
          className: `${CN}__viewModeSelect`,
          value: viewMode,
          options: viewModeOptions,
          disabled: busy || selectionBusy,
          ariaLabel: t('viewModeSelect'),
          onChange: nextMode => {
            const resolved = nextMode === 'repos' || nextMode === 'prs' ? nextMode : 'tasks'
            if (resolved !== 'prs') setPrRepoFilter('')
            setViewMode(resolved)
          },
        }),
        h('button', {
          type: 'button', className: `${CN}__button`,
          disabled: busy || selectionBusy || !canWrite,
          onClick: openListModal,
          'aria-label': t('manageAccounts'),
        }, h(EditIcon), t('manageAccounts')),
        h('button', {
          type: 'button', className: `${CN}__button`,
          disabled: busy || selectionBusy,
          onClick: openPromptSettingsModal,
          'aria-label': t('promptSettings'),
          'data-action': 'open-prompt-settings',
        }, h(MessageIcon), t('promptSettings')),
      )

      const header = h('header', { className: `${CN}__header` },
        h('div', { className: `${CN}__heading` },
          h('h1', null, t('title')),
        ),
      )

      const isPromptModalOpen = modal.kind === 'prompts'
      const isAccountModalOpen = modal.kind !== 'closed' && !isPromptModalOpen
      const modalTitle = modal.kind === 'add'
        ? t('formTitle')
        : modal.kind === 'edit'
          ? t('editFormTitle')
          : t('accountListTitle')

      const modalFooter = modal.kind === 'list'
        ? [
            h('button', {
              key: 'add', type: 'button', className: `${CN}__button`,
              disabled: busy || !canWrite, onClick: () => openAddModal(true),
            }, h(PlusIcon), t('addAccount')),
            h('button', {
              key: 'close', type: 'button', className: `${CN}__button ${CN}__buttonPrimary`,
              disabled: busy, onClick: closeModal,
            }, t('close')),
          ]
        : [
            h('button', {
              key: 'cancel', type: 'button', className: `${CN}__button`, disabled: busy,
              onClick: modal.returnToList ? backToAccountList : closeModal,
            }, modal.returnToList ? t('backToList') : t('cancel')),
            h('button', {
              key: 'submit', type: 'submit', form: formId,
              className: `${CN}__button ${CN}__buttonPrimary`, disabled: busy,
            }, modal.kind === 'edit' ? t('saveChanges') : t('save')),
          ]

      return h('section', { className: `${CN}__page`, 'aria-label': t('title') },
        h('style', null, CSS),
        h('div', { className: `${CN}__content` },
          header,
          snapshot.status === 'loading' && h('p', { className: `${CN}__status`, role: 'status' }, t('loading')),
          snapshot.status === 'unavailable' && h('p', { className: `${CN}__status`, role: 'alert' }, t('unavailable')),
          snapshot.status === 'ready' && !snapshot.writable
            && h('p', { className: `${CN}__status`, role: 'note' }, t('readonly')),
          error && !isAccountModalOpen && !isPromptModalOpen && h('p', { className: `${CN}__error`, role: 'alert' }, t(error)),
          snapshot.status === 'ready' && accounts.length === 0 && h('div', { className: `${CN}__empty` },
            h('div', { className: `${CN}__emptyIcon` }, h(BranchIcon, { size: 30 })),
            h('h2', null, t('emptyTitle')),
            h('p', null, t('emptyDescription')),
            h('button', {
              type: 'button', className: `${CN}__button ${CN}__buttonPrimary`,
              disabled: busy || !canWrite,
              onClick: openListModal,
              'aria-label': t('manageAccounts'),
            }, h(EditIcon), t('manageAccounts')),
          ),
          snapshot.status === 'ready' && selected && (viewMode === 'repos'
            ? h(RepoWorkbench, { key: `repos:${selected.id}`, t, rpc, workspaces, uiWorkspace, account: selected, accountTools, onOpenRepoPrs: (repo) => { setPrRepoFilter(String(repo?.id || '')); setViewMode('prs') } })
            : viewMode === 'prs'
              ? h(PullRequestWorkbench, { key: `prs:${selected.id}:${prRepoFilter}`, t, rpc, workspaces, uiWorkspace, modelsRemote, sessionRemote, autoPrompt, account: selected, accountTools, initialRepositoryId: prRepoFilter, onSaveAutoPrompt: saveAutoPromptConfig })
              : h(IssueWorkbench, { key: selected.id, t, rpc, workspaces, uiWorkspace, modelsRemote, sessionRemote, autoPrompt, account: selected, accountTools, onSaveAutoPrompt: saveAutoPromptConfig })),
        ),
        h(DialogModal, {
          open: isAccountModalOpen,
          title: modalTitle,
          closeLabel: t('close'),
          onClose: closeModal,
          footer: modalFooter,
        },
        modal.kind === 'list'
          ? h(AccountListContent, {
              t,
              accounts,
              selectedId: selected?.id ?? '',
              deletingId,
              busy,
              canWrite,
              error,
              onEdit: openEditAccount,
              onRequestDelete: (id) => { setError(''); setDeletingId(id) },
              onCancelDelete: () => { setError(''); setDeletingId('') },
              onConfirmDelete: confirmDeleteAccount,
            })
          : h(AccountFormFields, {
              t,
              formId,
              busy,
              error,
              mode: modal.kind === 'edit' ? 'edit' : 'add',
              platform,
              setPlatform,
              username,
              setUsername,
              token,
              setToken,
              onSubmit: submitAccountForm,
              rpc,
              form,
              account: editingAccount,
              onOAuthCompleted: completeOAuthAccount,
            })),
        isPromptModalOpen && h(PromptSettingsModal, {
          t,
          rpc,
          open: true,
          initialConfig: autoPrompt,
          canWrite,
          onClose: closeModal,
          onSave: saveAutoPromptConfig,
        }),
      )
    }
