// Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    const CODE_RELATION_CATEGORIES = ['codeupBranch', 'codeupCommit', 'codeupMergeRequest']

    function relationCategoryLabel(t, category) {
      if (category === 'codeupCommit') return t('relationCategoryCommit')
      if (category === 'codeupMergeRequest') return t('relationCategoryMergeRequest')
      return t('relationCategoryBranch')
    }

    function relationIdentifierLabel(t, category) {
      if (category === 'codeupCommit') return t('relationIdentifierCommit')
      if (category === 'codeupMergeRequest') return t('relationIdentifierMergeRequest')
      return t('relationIdentifierBranch')
    }

    function relationRecordId(record) {
      return String(record?.relationRecordId || record?.id || '').trim()
    }

    function relationRecordTarget(record) {
      return String(record?.businessId || record?.relationRecordId || record?.id || '').trim()
    }

    function relationRepoInfo(record, repos, t) {
      const direct = record?.repository || null
      const projectId = String(record?.projectId || '').trim()
      const list = Array.isArray(repos) ? repos : []
      const repo = direct || list.find(candidate => {
        const id = String(candidate?.id || '').trim()
        const full = String(candidate?.fullName || candidate?.pathWithNamespace || '').trim()
        return (id && id === projectId) || (full && (full === projectId || full.endsWith(`/${projectId}`) || projectId.endsWith(`/${full}`)))
      }) || null
      const label = repo
        ? shortRepoName(repo.fullName || repo.pathWithNamespace || repo.name || repo.id || '')
        : (projectId ? shortRepoName(projectId) : t('unknownRepository'))
      const fullName = String(direct?.fullName || repo?.fullName || repo?.pathWithNamespace || projectId || '').trim()
      const webUrl = safeHttpUrl(direct?.webUrl || repo?.webUrl || '')
      return { label, fullName, webUrl }
    }

    function CodeRelationCard({ t, record, repos, onRemove, removed = false, busy = false, toggle = false }) {
      const id = relationRecordId(record)
      const repo = relationRepoInfo(record, repos, t)
      const target = relationRecordTarget(record)
      const recordUrl = safeHttpUrl(record?.url || '')
      const openUrl = recordUrl || repo.webUrl || ''
      const openLabel = recordUrl ? t('relationOpenResource') : t('relationOpenRepo')
      const meta = [
        record?.creator ? `${t('relationCreator')}：${record.creator}` : '',
        record?.gmtCreate ? formatDate(record.gmtCreate) : '',
        removed ? t('relationPendingRemove') : '',
      ].filter(Boolean)
      const actionLabel = toggle ? (removed ? t('relationUndoRemove') : t('relationRemove')) : t('relationRemove')
      return h('div', { className: `${CN}__codeRelationItem${removed ? ' is-removed' : ''}`.trim(), 'data-role': 'code-relation-item' },
        h('div', { className: `${CN}__codeRelationMain` },
          h('div', { className: `${CN}__codeRelationHead` },
            h('span', { className: `${CN}__codeRelationRepo`, title: repo.fullName || repo.label }, repo.label),
            h('span', { className: `${CN}__codeRelationTargetGroup` },
              h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation` }, relationCategoryLabel(t, record?.category)),
              h('span', { className: `${CN}__codeRelationTarget` }, target || '—'),
            ),
          ),
          record?.title && h('div', { className: `${CN}__codeRelationTitle` }, record.title),
          meta.length > 0 && h('div', { className: `${CN}__codeRelationMeta` }, meta.map((line, index) => h('span', { key: index }, line))),
        ),
        h('div', { className: `${CN}__codeRelationActions` },
          openUrl && h('a', {
            className: `${CN}__button ${CN}__buttonSm`, href: openUrl, target: '_blank', rel: 'noopener noreferrer',
          }, openLabel, h(ExternalIcon)),
          typeof onRemove === 'function' && h('button', {
            type: 'button',
            className: `${CN}__button ${CN}__buttonSm}${removed ? '' : ` ${CN}__buttonDangerGhost`}`,
            'data-action': toggle ? 'toggle-remove-code-relation' : 'unlink-code-relation',
            'data-relation-id': id,
            disabled: !id || busy,
            onClick: () => onRemove(record),
          }, actionLabel),
        ),
      )
    }

    function CodeRelationsPanel({ t, state, onRemove }) {
      const records = Array.isArray(state?.records) ? state.records : []
      const status = state?.status || 'idle'
      return h('section', { className: `${CN}__codeRelations`, 'data-role': 'code-relations-section', 'aria-label': t('relationsSection') },
        h('h4', null, records.length > 0 ? `${t('relationsSection')}（${records.length}）` : t('relationsSection')),
        status === 'loading' && h('p', { className: `${CN}__status`, role: 'status' }, t('relationLoading')),
        status === 'error' && h('p', { className: `${CN}__error`, role: 'alert' }, `${t('relationLoadError')} ${state.error || ''}`.trim()),
        status === 'ready' && records.length === 0 && h('p', { className: `${CN}__mutedNote` }, t('relationEmpty')),
        status === 'ready' && records.length > 0 && h('div', { className: `${CN}__codeRelationList` },
          records.map(record => h(CodeRelationCard, {
            key: relationRecordId(record) || `${record.category}-${relationRecordTarget(record)}`,
            t, record, repos: state?.repos,
            onRemove: typeof onRemove === 'function' ? onRemove : undefined,
          }))),
      )
    }
