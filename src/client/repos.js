// Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    function mergeRepoItems(existingItems, incomingItems) {
      const byId = new Map()
      for (const item of existingItems) {
        if (item?.id) byId.set(item.id, item)
      }
      for (const item of incomingItems) {
        if (item?.id) byId.set(item.id, item)
      }
      return [...byId.values()]
    }

    function RepoListItem({ t, repo, selected, onSelect }) {
      const visBadge = repoVisibilityBadge(t, repo.visibility)
      const displayTitle = repo.name || repo.fullName || repo.path || repo.id
      const subtitle = repo.fullName || repo.pathWithNamespace || repo.owner || '—'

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
        h('div', { className: `${CN}__issueTitle`, title: subtitle }, displayTitle),
      ),
      h('div', { className: `${CN}__issueBottomRow` },
        h('div', { className: `${CN}__issueInfoCol` },
          h('div', { className: `${CN}__issueBadges` },
            visBadge && h('span', { className: `${CN}__issueBadge ${visBadge.className}`.trim() }, visBadge.label),
            repo.language && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation` }, repo.language),
            repo.archived && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeVerify` }, t('repoArchived')),
            repo.isFork && h('span', { className: `${CN}__issueBadge` }, t('repoFork')),
          ),
          h('div', { className: `${CN}__issueMeta` },
            h('span', null, subtitle),
            h('span', null, formatDate(repo.gmtModified)),
          ),
        ),
      ))
    }

    function RepoDetailPane({ t, platform, repo, cloning, onClone, onOpenRepoPrs }) {
      const [copiedAddress, setCopiedAddress] = React.useState('')
      if (!repo) {
        return h('div', { className: `${CN}__detailEmpty` }, t('selectRepoPrompt'))
      }

      const visBadge = repoVisibilityBadge(t, repo.visibility)
      const externalLink = repoExternalLink(t, platform, repo)
      const hasCloneUrl = Boolean(repo.httpUrl || repo.sshUrl)
      const copyAddress = repo.httpUrl || repo.sshUrl || ''
      const addressCopied = Boolean(copyAddress) && copiedAddress === copyAddress
      const onCopyAddress = () => {
        if (!copyAddress) return
        void copyText(copyAddress).then(() => {
          setCopiedAddress(copyAddress)
          setTimeout(() => setCopiedAddress(current => (current === copyAddress ? '' : current)), 1600)
        }).catch(() => {})
      }

      return h('div', { className: `${CN}__detailScroll` },
        h('div', { className: `${CN}__detailHeader` },
          h('div', { className: `${CN}__detailHeaderMeta` },
            visBadge && h('span', { className: `${CN}__issueBadge ${visBadge.className}`.trim() }, visBadge.label),
            repo.language && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation` }, repo.language),
            repo.archived && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeVerify` }, t('repoArchived')),
            repo.isFork && h('span', { className: `${CN}__issueBadge` }, t('repoFork')),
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
              'data-action': 'copy-repo-address',
              disabled: !hasCloneUrl,
              onClick: onCopyAddress,
            }, h(CopyIcon), addressCopied ? t('copied') : t('repoCopyAddress')),
            h('button', {
              type: 'button',
              className: `${CN}__button ${CN}__buttonPrimary`,
              'data-action': 'clone-repo',
              disabled: Boolean(cloning) || !hasCloneUrl,
              onClick: () => onClone?.(repo),
            }, h(DownloadIcon), cloning ? t('cloningToLocal') : t('cloneToLocal')),
            platform === 'codeup' && typeof onOpenRepoPrs === 'function' && h('button', {
              type: 'button', className: `${CN}__button`, 'data-action': 'open-repo-prs',
              onClick: () => onOpenRepoPrs(repo),
            }, t('viewRepoPrs')),
          ),
        ),
        h('h3', { className: `${CN}__detailTitle` }, repo.name || repo.fullName || repo.pathWithNamespace || repo.id),
        h('div', { className: `${CN}__detailBody` },
          h('dl', { className: `${CN}__detailGrid` },
            h(DetailRow, { label: platform === 'github' ? t('owner') : t('repoNamespace'), value: repo.owner || '—' }),
            visBadge && h(DetailRow, { label: t('repoVisibility'), value: visBadge.label }),
            repo.defaultBranch && h(DetailRow, { label: t('repoDefaultBranch'), value: repo.defaultBranch }),
            repo.language && h(DetailRow, { label: t('repoLanguage'), value: repo.language }),
            typeof repo.starCount === 'number' && h(DetailRow, { label: t('repoStars'), value: String(repo.starCount) }),
            typeof repo.forkCount === 'number' && h(DetailRow, { label: t('repoForks'), value: String(repo.forkCount) }),
            typeof repo.openIssuesCount === 'number' && h(DetailRow, { label: t('repoOpenIssues'), value: String(repo.openIssuesCount) }),
            h(DetailRow, { label: t('createdAt'), value: formatDate(repo.gmtCreate) }),
            h(DetailRow, { label: t('updatedAt'), value: formatDate(repo.gmtModified) }),
          ),
          h('section', { className: `${CN}__descriptionSection`, 'aria-label': t('repoDescription') },
            h('h4', null, t('repoDescription')),
            h('div', {
              className: repo.description
                ? `${CN}__description`
                : `${CN}__description ${CN}__descriptionEmpty`,
            }, repo.description || t('repoNoDescription')),
          ),
          hasCloneUrl && h('section', { className: `${CN}__repoCloneUrls`, 'aria-label': t('repoCloneUrls') },
            h('h4', null, t('repoCloneUrls')),
            repo.httpUrl && h('div', { className: `${CN}__repoCloneUrlCard` },
              h('span', { className: `${CN}__repoCloneUrlLabel` }, t('repoCloneHttps')),
              h('div', { className: `${CN}__clonePath` }, repo.httpUrl),
            ),
            repo.sshUrl && h('div', { className: `${CN}__repoCloneUrlCard` },
              h('span', { className: `${CN}__repoCloneUrlLabel` }, t('repoCloneSsh')),
              h('div', { className: `${CN}__clonePath` }, repo.sshUrl),
            ),
          ),
        ),
      )
    }

    function RepoCloneModal({ t, cloneState, canCreateWorkspace, onClose, onRetry, onCreateWorkspace }) {
      const open = cloneState.status !== 'idle'
      if (!open) return null

      const repo = cloneState.repo || {}
      const repoLabel = repo.fullName || repo.pathWithNamespace || repo.name || ''
      const title = repoLabel ? `${t('repoCloneModalTitle')} · ${repoLabel}` : t('repoCloneModalTitle')
      const results = Array.isArray(cloneState.results) ? cloneState.results : []
      const primaryResult = results[0] || null
      const hasFailure = results.length === 0 || results.some(item => item.status === 'failed')
      const readyRepo = results.find(
        item => (item.status === 'cloned' || item.status === 'exists') && item.targetDir,
      ) || null
      const showWorkspacePrompt = cloneState.status === 'done' && !hasFailure && Boolean(readyRepo) && Boolean(canCreateWorkspace)

      let footer
      if (cloneState.status === 'loading') {
        footer = [
          h('button', {
            key: 'cancel',
            type: 'button',
            className: `${CN}__button`,
            onClick: onClose,
          }, t('cancel')),
        ]
      } else if (cloneState.status === 'creating-workspace') {
        footer = [
          h('button', {
            key: 'close',
            type: 'button',
            className: `${CN}__button`,
            disabled: true,
          }, t('close')),
        ]
      } else if (showWorkspacePrompt) {
        footer = [
          h('button', {
            key: 'cancel-workspace',
            type: 'button',
            className: `${CN}__button`,
            'data-action': 'dismiss-workspace',
            onClick: onClose,
          }, t('repoCreateWorkspaceCancel')),
          h('button', {
            key: 'create-workspace',
            type: 'button',
            className: `${CN}__button ${CN}__buttonPrimary`,
            'data-action': 'confirm-workspace',
            onClick: () => onCreateWorkspace?.(readyRepo),
          }, t('repoCreateWorkspaceConfirm')),
        ]
      } else {
        footer = [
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
      }

      return h(DialogModal, {
        open: true,
        title,
        closeLabel: t('close'),
        onClose: cloneState.status === 'creating-workspace' ? () => {} : onClose,
        footer,
      },
      h('div', { className: `${CN}__cloneModalBody` },
        cloneState.status === 'loading' && h('p', { className: `${CN}__status`, role: 'status' }, t('repoCloneLoading')),
        cloneState.status === 'creating-workspace' && h('p', { className: `${CN}__status`, role: 'status' }, t('cloneOpeningWorkspace')),
        cloneState.status === 'empty' && h('p', { className: `${CN}__warning`, role: 'alert' }, t('repoCloneNotFound')),
        cloneState.status === 'error' && h('p', { className: `${CN}__error`, role: 'alert' }, cloneState.error),
        cloneState.status === 'done' && h('div', { className: `${CN}__cloneDone` },
          cloneState.baseDir && h('p', { className: `${CN}__hint` }, `${t('cloneTargetDir')}：${cloneState.baseDir}`),
          h('p', {
            className: hasFailure ? `${CN}__warning` : `${CN}__cloneSummary`,
            role: 'status',
          }, hasFailure
            ? t('repoCloneFailed')
            : (primaryResult?.status === 'exists' ? t('repoCloneExists') : t('repoCloneSuccess'))),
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
          showWorkspacePrompt && h('div', { className: `${CN}__workspacePrompt`, role: 'region', 'aria-live': 'polite' },
            h('p', { className: `${CN}__workspacePromptText` }, t('repoCreateWorkspacePrompt')),
          ),
        ),
      ))
    }

    function RepoWorkbench({ t, rpc, workspaces, uiWorkspace, account, accountTools, onOpenRepoPrs }) {
      const [organizationId, setOrganizationId] = React.useState('')
      const [searchInput, setSearchInput] = React.useState('')
      const [searchQuery, setSearchQuery] = React.useState('')
      const [reload, setReload] = React.useState(0)
      const [selectedRepoId, setSelectedRepoId] = React.useState(null)
      const [state, setState] = React.useState({
        status: 'loading',
        data: null,
        error: '',
        loadingMore: false,
        loadMoreError: '',
      })
      const [cloneState, setCloneState] = React.useState({
        status: 'idle',
        repo: null,
        baseDir: '',
        results: [],
        error: '',
      })
      const sentinelRef = React.useRef(null)
      const loadMoreControllerRef = React.useRef(null)
      const cloneControllerRef = React.useRef(null)
      const loadingMoreRef = React.useRef(false)
      const queryKeyRef = React.useRef('')
      const isGitHub = account.platform === 'github'
      const isSupportedPlatform = SUPPORTED_ISSUE_PLATFORMS.has(account.platform)
      const canLoad = isSupportedPlatform && Boolean(rpc)
      const canCreateWorkspace = Boolean(workspaces && typeof workspaces.create === 'function')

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
        const queryKey = `${account.id}\0${organizationId}\0${searchQuery}\0${reload}`
        queryKeyRef.current = queryKey
        loadMoreControllerRef.current?.abort()
        loadMoreControllerRef.current = null
        loadingMoreRef.current = false
        const controller = new AbortController()
        setSelectedRepoId(null)
        setState(previous => ({
          status: 'loading',
          data: previous.data,
          error: '',
          loadingMore: false,
          loadMoreError: '',
        }))
        void callRpc(rpc, 'listRepos', {
          accountId: account.id,
          organizationId,
          search: searchQuery,
          page: 1,
          pageSize: WORKITEM_PAGE_SIZE,
        }, controller.signal).then(data => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          const loadedItems = data?.items ?? []
          setSelectedRepoId(loadedItems[0]?.id ?? null)
          setState({ status: 'ready', data, error: '', loadingMore: false, loadMoreError: '' })
        }).catch(error => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error.message || t('repoUnavailable'))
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
      }, [rpc, account.id, account.platform, canLoad, organizationId, searchQuery, reload, t])

      const data = state.data
      const loading = state.status === 'loading'
      const loadingMore = Boolean(state.loadingMore)
      const loadMoreError = state.loadMoreError || ''
      const organizations = data?.organizations ?? []
      const items = data?.items ?? []
      const hasMore = Boolean(data?.hasMore && data?.nextPage)
      const selectedOrganizationId = organizationId || data?.selectedOrganizationId || (isGitHub ? 'all' : '')
      const activeRepo = items.find(item => item.id === selectedRepoId) ?? items[0] ?? null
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
        void callRpc(rpc, 'listRepos', {
          accountId: account.id,
          organizationId: selectedOrganizationId,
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
            : (error.message || t('loadMoreReposError'))
          setState(previous => ({ ...previous, loadingMore: false, loadMoreError: message }))
        })
      }, [canLoad, state.status, state.data, rpc, account.id, selectedOrganizationId, searchQuery, t])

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

      const startCloneRepo = React.useCallback((repo) => {
        if (!canLoad || !repo?.id) return
        const orgId = repo.organizationId || data?.selectedOrganizationId || selectedOrganizationId
        cloneControllerRef.current?.abort()
        const controller = new AbortController()
        cloneControllerRef.current = controller
        setCloneState({
          status: 'loading',
          repo,
          baseDir: '',
          results: [],
          error: '',
        })
        void callRpc(rpc, 'cloneRepo', {
          accountId: account.id,
          organizationId: orgId,
          repositoryId: repo.id,
        }, controller.signal).then((result) => {
          if (controller.signal.aborted) return
          if (cloneControllerRef.current === controller) cloneControllerRef.current = null
          const results = Array.isArray(result?.results) ? result.results : []
          if (result?.empty || results.length === 0) {
            setCloneState({
              status: 'empty',
              repo,
              baseDir: result?.baseDir || '',
              results: [],
              error: '',
            })
            return
          }
          setCloneState({
            status: 'done',
            repo,
            baseDir: result?.baseDir || '',
            results,
            error: '',
          })
        }).catch((error) => {
          if (controller.signal.aborted) return
          if (cloneControllerRef.current === controller) cloneControllerRef.current = null
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error.message || t('repoCloneError'))
          setCloneState({
            status: 'error',
            repo,
            baseDir: '',
            results: [],
            error: message,
          })
        })
      }, [canLoad, data?.selectedOrganizationId, selectedOrganizationId, rpc, account.id, t])

      const createWorkspaceForRepo = React.useCallback((readyRepo) => {
        if (!readyRepo?.targetDir || !canCreateWorkspace) return
        cloneControllerRef.current?.abort()
        const controller = new AbortController()
        cloneControllerRef.current = controller
        setCloneState(previous => ({
          ...previous,
          status: 'creating-workspace',
          error: '',
        }))
        void (async () => {
          try {
            const created = await workspaces.create({
              path: resolveSessionWorkspaceRoot(cloneState.baseDir, readyRepo.targetDir),
            })
            if (controller.signal.aborted) return
            if (created?.workspaceId && uiWorkspace && typeof uiWorkspace.openWorkspace === 'function') {
              await uiWorkspace.openWorkspace(created.workspaceId)
            }
            if (controller.signal.aborted) return
            if (cloneControllerRef.current === controller) cloneControllerRef.current = null
            setCloneState({
              status: 'idle',
              repo: null,
              baseDir: '',
              results: [],
              error: '',
            })
          } catch (workspaceError) {
            if (controller.signal.aborted) return
            if (cloneControllerRef.current === controller) cloneControllerRef.current = null
            const detailMsg = workspaceError instanceof Error ? workspaceError.message : String(workspaceError || '')
            setCloneState(previous => ({
              ...previous,
              status: 'done',
              error: `${t('cloneWorkspaceError')} ${detailMsg}`.trim(),
            }))
          }
        })()
      }, [canCreateWorkspace, workspaces, uiWorkspace, t, cloneState.baseDir])

      const closeCloneModal = React.useCallback(() => {
        cloneControllerRef.current?.abort()
        cloneControllerRef.current = null
        setCloneState({
          status: 'idle',
          repo: null,
          baseDir: '',
          results: [],
          error: '',
        })
      }, [])

      React.useEffect(() => () => {
        cloneControllerRef.current?.abort()
        cloneControllerRef.current = null
      }, [])

      if (!isSupportedPlatform) {
        return h('section', { className: `${CN}__issues` },
          accountTools && h('div', { className: `${CN}__issueToolbar` },
            h('div', { className: `${CN}__issueToolbarLeft` }, accountTools),
          ),
          h('div', { className: `${CN}__issueUnsupported` },
            h('h2', null, t('unsupportedRepos')),
            h('p', null, t('unsupportedReposDescription')),
          ),
        )
      }
      if (!rpc) {
        return h('section', { className: `${CN}__issues` },
          accountTools && h('div', { className: `${CN}__issueToolbar` },
            h('div', { className: `${CN}__issueToolbarLeft` }, accountTools),
          ),
          h('p', { className: `${CN}__error`, role: 'alert' }, t('repoUnavailable')),
        )
      }

      const orgOptions = isGitHub
        ? [
            { value: 'all', label: t('allOwners') },
            ...organizations.map(item => ({ value: item.id, label: item.name })),
          ]
        : organizations.map(item => ({ value: item.id, label: item.name }))
      const summaryText = formatTotalSummary(t, {
        loadedCount: items.length,
        hasMore,
        totalCount: effectiveTotalCount,
        countStatus: 'idle',
        countTruncated: Boolean(data?.truncated),
        unitLabel: t('repoCount'),
      })

      return h('section', {
        className: `${CN}__issues`,
        'aria-label': isGitHub ? t('githubRepos') : t('repos'),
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
            onChange: nextOrg => setOrganizationId(nextOrg),
          }),
          h('input', {
            type: 'search',
            className: `${CN}__searchInput`,
            value: searchInput,
            placeholder: t('repoSearchPlaceholder'),
            'aria-label': t('repoSearchPlaceholder'),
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
      loading && h('p', { className: `${CN}__status`, role: 'status' }, isGitHub ? t('githubReposLoading') : t('reposLoading')),
      state.status === 'error' && h('div', { className: `${CN}__issueError`, role: 'alert' },
        h('p', { className: `${CN}__error` }, state.error),
        h('button', { type: 'button', className: `${CN}__button`, onClick: () => setReload(value => value + 1) }, t('retry')),
      ),
      !isGitHub && data && !loading && organizations.length === 0 && h('p', { className: `${CN}__status` }, t('noOrganizations')),
      data && !loading && items.length === 0 && (isGitHub || organizations.length > 0) && h('div', { className: `${CN}__issueEmpty` },
        h('h3', null, t('noRepos')),
        h('p', null, isGitHub ? t('noGithubReposDescription') : t('noReposDescription')),
      ),
      items.length > 0 && h('div', { className: `${CN}__split` },
        h('div', { className: `${CN}__listPane` },
          h('div', { className: `${CN}__listHeader` },
            h('span', { className: `${CN}__issueSummary` }, summaryText),
          ),
          h('div', { className: `${CN}__listScroll` },
            items.map(repo =>
              h(RepoListItem, {
                key: repo.id,
                t,
                repo,
                selected: activeRepo?.id === repo.id,
                onSelect: () => setSelectedRepoId(repo.id),
              })),
            !loading && hasMore && h('div', {
              ref: sentinelRef, className: `${CN}__loadMoreSentinel`, 'aria-hidden': true,
            }),
            !loading && loadingMore && h('p', {
              className: `${CN}__status ${CN}__loadMoreStatus`, role: 'status',
            }, t('loadingMoreRepos')),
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
            }, t('noMoreRepos')),
          ),
        ),
        h('div', { className: `${CN}__detailPane` },
          h(RepoDetailPane, {
            t,
            platform: account.platform,
            repo: activeRepo,
            cloning: (cloneState.status === 'loading' || cloneState.status === 'creating-workspace')
              && cloneState.repo?.id === activeRepo?.id,
            onClone: startCloneRepo,
            onOpenRepoPrs,
          }),
        ),
      ),
      h(RepoCloneModal, {
        t,
        cloneState,
        canCreateWorkspace,
        onClose: closeCloneModal,
        onRetry: () => startCloneRepo(cloneState.repo),
        onCreateWorkspace: createWorkspaceForRepo,
      }))
    }
