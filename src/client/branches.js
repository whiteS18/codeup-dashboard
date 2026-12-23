// Bundle fragment of src/client.js — branch linking UI for Codeup work items.
// Lives inside the module factory scope: no imports/exports, no top-level side effects.

    function branchLinkErrorText(error, fallback) {
      return error && typeof error.message === 'string' && error.message ? error.message : fallback
    }

    function BranchLinkSection({ t, rpc, accountId, organizationId, issueId, issueLabel }) {
      const [open, setOpen] = React.useState(false)
      return h('section', { className: `${CN}__branchLinkSection`, 'data-role': 'branch-link-section' },
        h('div', { className: `${CN}__branchLinkHead` },
          h('h4', { className: `${CN}__branchLinkHeading` }, t('branchLinkTitle')),
          h('button', {
            type: 'button',
            className: `${CN}__button ${CN}__buttonSm`,
            'data-action': 'open-branch-link',
            onClick: () => setOpen(true),
          }, t('branchLinkAction')),
        ),
        h('p', { className: `${CN}__hint` }, t('branchLinkHint')),
        open && h(BranchLinkModal, {
          t, rpc, accountId, organizationId, issueId, issueLabel,
          onClose: () => setOpen(false),
        }),
      )
    }

    function BranchLinkModal({ t, rpc, accountId, organizationId, issueId, issueLabel, onClose }) {
      const [linked, setLinked] = React.useState({ status: 'loading', items: [], error: '' })
      const [repoState, setRepoState] = React.useState({ status: 'loading', items: [], hasMore: false, error: '' })
      const [branchState, setBranchState] = React.useState({ status: 'idle', items: [], hasMore: false, error: '' })
      const [repoSearch, setRepoSearch] = React.useState('')
      const [branchSearch, setBranchSearch] = React.useState('')
      const [repoId, setRepoId] = React.useState('')
      const [branchName, setBranchName] = React.useState('')
      const [busy, setBusy] = React.useState('')
      const [error, setError] = React.useState('')
      const [notice, setNotice] = React.useState('')
      const mountedRef = React.useRef(true)

      const loadLinked = async () => {
        setLinked({ status: 'loading', items: [], error: '' })
        try {
          const result = await callRpc(rpc, 'listLinkedBranches', { accountId, organizationId, issueId })
          if (!mountedRef.current) return
          setLinked({ status: 'ready', items: Array.isArray(result?.items) ? result.items : [], error: '' })
        } catch (loadError) {
          if (!mountedRef.current) return
          setLinked({ status: 'error', items: [], error: `${t('branchLinkLoadError')} ${branchLinkErrorText(loadError, '')}`.trim() })
        }
      }

      const loadRepos = async (search = '') => {
        setRepoState({ status: 'loading', items: [], hasMore: false, error: '' })
        try {
          const result = await callRpc(rpc, 'listRepos', {
            accountId, organizationId, search: String(search || '').trim(), page: 1, pageSize: 100,
          })
          if (!mountedRef.current) return
          setRepoState({
            status: 'ready',
            items: Array.isArray(result?.items) ? result.items : [],
            hasMore: Boolean(result?.hasMore),
            error: '',
          })
        } catch (loadError) {
          if (!mountedRef.current) return
          setRepoState({
            status: 'error', items: [], hasMore: false,
            error: `${t('branchLinkReposError')} ${branchLinkErrorText(loadError, '')}`.trim(),
          })
        }
      }

      const loadBranches = async (repositoryId, search = '') => {
        if (!repositoryId) {
          setBranchState({ status: 'idle', items: [], hasMore: false, error: '' })
          return
        }
        setBranchState({ status: 'loading', items: [], hasMore: false, error: '' })
        try {
          const result = await callRpc(rpc, 'listBranches', {
            accountId, organizationId, repositoryId,
            search: String(search || '').trim(), page: 1, pageSize: 100,
          })
          if (!mountedRef.current) return
          setBranchState({
            status: 'ready',
            items: Array.isArray(result?.items) ? result.items : [],
            hasMore: Boolean(result?.hasMore),
            error: '',
          })
        } catch (loadError) {
          if (!mountedRef.current) return
          setBranchState({
            status: 'error', items: [], hasMore: false,
            error: `${t('branchLinkBranchesError')} ${branchLinkErrorText(loadError, '')}`.trim(),
          })
        }
      }

      React.useEffect(() => {
        mountedRef.current = true
        void loadLinked()
        void loadRepos('')
        return () => { mountedRef.current = false }
      }, [rpc, accountId, organizationId, issueId])

      const searchRepos = () => {
        setRepoId('')
        setBranchName('')
        setBranchSearch('')
        setError('')
        setNotice('')
        setBranchState({ status: 'idle', items: [], hasMore: false, error: '' })
        void loadRepos(repoSearch)
      }

      const selectRepo = (nextRepoId) => {
        setRepoId(nextRepoId)
        setBranchName('')
        setBranchSearch('')
        setError('')
        setNotice('')
        void loadBranches(nextRepoId, '')
      }

      const searchBranches = () => {
        if (!repoId) return
        setBranchName('')
        setError('')
        setNotice('')
        void loadBranches(repoId, branchSearch)
      }

      const selectedBranch = branchState.items.find(branch => branch.name === branchName) || null
      const repoNameById = (id) => {
        const found = repoState.items.find(item => item.id === id)
        return found ? (found.fullName || found.name || id) : (id || '—')
      }

      const linkSelectedBranch = async () => {
        if (busy) return
        if (!repoId || !selectedBranch) {
          setError(t('branchLinkChooseRequired'))
          return
        }
        if (linked.items.some(item => String(item.repositoryId || '') === String(repoId)
          && item.branchName === selectedBranch.name)) {
          setError(t('branchLinkDuplicate'))
          return
        }
        setBusy('link')
        setError('')
        setNotice('')
        try {
          await callRpc(rpc, 'linkBranch', {
            accountId, organizationId, issueId,
            repositoryId: repoId,
            branchName: selectedBranch.name,
            title: selectedBranch.name,
            url: selectedBranch.webUrl || '',
          })
          if (!mountedRef.current) return
          setBranchName('')
          setNotice(t('branchLinkSuccess'))
          await loadLinked()
        } catch (linkError) {
          if (mountedRef.current) setError(branchLinkErrorText(linkError, t('branchLinkFailure')))
        } finally {
          if (mountedRef.current) setBusy('')
        }
      }

      const unlinkBranch = async (item) => {
        if (busy) return
        setBusy(item.relationRecordId)
        setError('')
        setNotice('')
        try {
          await callRpc(rpc, 'unlinkBranch', {
            accountId, organizationId, issueId, relationRecordId: item.relationRecordId,
          })
          if (!mountedRef.current) return
          setNotice(t('branchLinkUnlinked'))
          await loadLinked()
        } catch (unlinkError) {
          if (mountedRef.current) setError(branchLinkErrorText(unlinkError, t('branchLinkUnlinkFailure')))
        } finally {
          if (mountedRef.current) setBusy('')
        }
      }

      const repoOptions = repoState.items.map(item => ({
        value: item.id,
        label: item.fullName || item.name || item.id,
      }))
      const branchOptions = branchState.items.map(item => ({
        value: item.name,
        label: item.defaultBranch ? `${item.name}${t('branchLinkBranchDefault')}` : item.name,
      }))
      const footer = [h('button', {
        key: 'close', type: 'button', className: `${CN}__button`, onClick: onClose,
      }, t('close'))]
      const linkedItems = Array.isArray(linked.items) ? linked.items : []
      return h(DialogModal, {
        open: true,
        className: `${CN}__branchLinkModal`,
        title: `${t('branchLinkModalTitle')}${issueLabel ? ` · ${issueLabel}` : ''}`,
        closeLabel: t('close'),
        onClose,
        footer,
      },
        h('div', { className: `${CN}__branchLinkBody` },
          h('section', { className: `${CN}__branchLinkPanel` },
            h('h4', { className: `${CN}__branchLinkSubheading` }, t('branchLinkLinkedTitle')),
            linked.status === 'loading' && h('p', { className: `${CN}__status`, role: 'status' }, t('branchLinkLinkedLoading')),
            linked.error && h('p', { className: `${CN}__error`, role: 'alert' }, linked.error),
            linked.status === 'ready' && linkedItems.length === 0
              && h('p', { className: `${CN}__hint` }, t('branchLinkLinkedEmpty')),
            linkedItems.length > 0 && h('ul', { className: `${CN}__branchLinkList` }, linkedItems.map(item =>
              h('li', { key: item.relationRecordId, className: `${CN}__branchLinkItem` },
                h('div', { className: `${CN}__branchLinkItemInfo` },
                  h('span', { className: `${CN}__branchLinkName` }, item.branchName),
                  h('span', { className: `${CN}__hint` }, repoNameById(item.repositoryId)),
                ),
                h('button', {
                  type: 'button',
                  className: `${CN}__button ${CN}__buttonSm`,
                  'data-action': 'unlink-branch',
                  disabled: Boolean(busy),
                  onClick: () => unlinkBranch(item),
                }, busy === item.relationRecordId ? t('branchLinkUnlinkBusy') : t('branchLinkUnlink')),
              ),
            )),
          ),
          h('section', { className: `${CN}__branchLinkPanel` },
            h('h4', { className: `${CN}__branchLinkSubheading` }, t('branchLinkAddTitle')),
            h('label', { className: `${CN}__branchLinkLabel` }, t('branchLinkRepoLabel')),
            h('div', { className: `${CN}__branchLinkSearchRow` },
              h('input', {
                type: 'search',
                className: `${CN}__branchLinkSearch`,
                value: repoSearch,
                placeholder: t('branchLinkRepoSearchPlaceholder'),
                'aria-label': t('branchLinkRepoSearchPlaceholder'),
                disabled: busy === 'link',
                onChange: event => setRepoSearch(event.target.value),
                onKeyDown: event => { if (event.key === 'Enter') { event.preventDefault(); searchRepos() } },
              }),
              h('button', {
                type: 'button', className: `${CN}__button ${CN}__buttonSm`,
                disabled: busy === 'link' || repoState.status === 'loading',
                onClick: searchRepos,
              }, t('branchLinkSearch')),
            ),
            h(FilterableSelect, {
              value: repoId,
              options: repoOptions,
              onChange: selectRepo,
              disabled: busy === 'link' || repoState.status !== 'ready' || repoOptions.length === 0,
              ariaLabel: t('branchLinkRepoLabel'),
              placeholder: repoState.status === 'loading' ? t('branchLinkRepoLoading') : t('branchLinkRepoPlaceholder'),
              className: `${CN}__branchLinkSelect`,
              searchPlaceholder: t('branchLinkFilterPlaceholder'),
              emptyText: t('branchLinkFilterEmpty'),
            }),
            repoState.error && h('p', { className: `${CN}__error`, role: 'alert' }, repoState.error),
            repoState.status === 'ready' && repoOptions.length === 0
              && h('p', { className: `${CN}__hint` }, t('branchLinkRepoEmpty')),
            repoState.hasMore && h('p', { className: `${CN}__hint` }, t('branchLinkRepoMore')),
            h('label', { className: `${CN}__branchLinkLabel` }, t('branchLinkBranchLabel')),
            h('div', { className: `${CN}__branchLinkSearchRow` },
              h('input', {
                type: 'search',
                className: `${CN}__branchLinkSearch`,
                value: branchSearch,
                placeholder: t('branchLinkBranchSearchPlaceholder'),
                'aria-label': t('branchLinkBranchSearchPlaceholder'),
                disabled: busy === 'link' || !repoId,
                onChange: event => setBranchSearch(event.target.value),
                onKeyDown: event => { if (event.key === 'Enter') { event.preventDefault(); searchBranches() } },
              }),
              h('button', {
                type: 'button', className: `${CN}__button ${CN}__buttonSm`,
                disabled: busy === 'link' || !repoId || branchState.status === 'loading',
                onClick: searchBranches,
              }, t('branchLinkSearch')),
            ),
            h(FilterableSelect, {
              value: branchName,
              options: branchOptions,
              onChange: (nextBranch) => { setBranchName(nextBranch); setError(''); setNotice('') },
              disabled: busy === 'link' || !repoId || branchState.status !== 'ready' || branchOptions.length === 0,
              ariaLabel: t('branchLinkBranchLabel'),
              placeholder: !repoId
                ? t('branchLinkBranchPlaceholder')
                : (branchState.status === 'loading' ? t('branchLinkBranchLoading') : t('branchLinkBranchPlaceholder')),
              className: `${CN}__branchLinkSelect`,
              searchPlaceholder: t('branchLinkFilterPlaceholder'),
              emptyText: t('branchLinkFilterEmpty'),
            }),
            branchState.error && h('p', { className: `${CN}__error`, role: 'alert' }, branchState.error),
            branchState.status === 'ready' && branchOptions.length === 0
              && h('p', { className: `${CN}__hint` }, t('branchLinkBranchEmpty')),
            branchState.hasMore && h('p', { className: `${CN}__hint` }, t('branchLinkBranchMore')),
            notice && h('p', { className: `${CN}__cloneSummary`, role: 'status', 'data-role': 'branch-link-notice' }, notice),
            error && h('p', { className: `${CN}__error`, role: 'alert' }, error),
            h('div', { className: `${CN}__branchLinkActions` },
              h('button', {
                type: 'button',
                className: `${CN}__button ${CN}__buttonPrimary`,
                'data-action': 'link-branch',
                disabled: Boolean(busy) || linked.status === 'loading' || !repoId || !selectedBranch,
                onClick: linkSelectedBranch,
              }, busy === 'link' ? t('branchLinkSubmitting') : t('branchLinkSubmit')),
            ),
          ),
        ),
      )
    }
