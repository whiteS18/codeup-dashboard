// Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    const WORKITEM_CREATE_CATEGORIES = [
      { value: 'Req', label: '需求（Req）' },
      { value: 'Task', label: '任务（Task）' },
      { value: 'Bug', label: '缺陷（Bug）' },
    ]

    function toPickerPerson(person) {
      if (!person) return null
      const userId = String(person.userId ?? person.id ?? '').trim()
      if (!userId) return null
      return { userId, userName: String(person.userName ?? person.name ?? userId).trim() }
    }

    function peopleToPicker(list) {
      return (Array.isArray(list) ? list : []).map(toPickerPerson).filter(Boolean)
    }

    function pickerIds(list) {
      return (Array.isArray(list) ? list : []).map(person => person?.userId).filter(Boolean)
    }

    function sameIdSet(left, right) {
      const a = [...new Set(left)].sort()
      const b = [...new Set(right)].sort()
      return a.length === b.length && a.every((value, index) => value === b[index])
    }

    function splitListInput(value) {
      return String(value || '').split(/[\s,，;；]+/).map(item => item.trim()).filter(Boolean)
    }

    function emptyRelationEntry() {
      return {
        projectId: '', category: 'codeupBranch', identifier: '', title: '', url: '',
        branches: [], branchesLoading: false, branchesHasMore: false, branchError: '', branchRequestId: 0,
      }
    }

    function relationEntryPatch(list, index, patch) {
      return list.map((entry, at) => (at === index ? { ...entry, ...patch } : entry))
    }

    function collectCodeRelationRows(entries, t) {
      const failures = []
      const relations = []
      const list = Array.isArray(entries) ? entries : []
      list.forEach((entry, index) => {
        const position = `第 ${index + 1} 项`
        const projectId = String(entry?.projectId || '').trim()
        const category = entry?.category || 'codeupBranch'
        const identifier = String(entry?.identifier || '').trim()
        const title = String(entry?.title || '').trim()
        const url = String(entry?.url || '').trim()
        if (!projectId && !identifier && !title && !url) return
        if (!projectId) failures.push(`${position}缺少代码库`)
        if (!identifier) failures.push(`${position}缺少${t ? relationIdentifierLabel(t, category) : category}`)
        if (!projectId || !identifier) return
        const relation = { category, projectId }
        if (category === 'codeupBranch') relation.branchName = identifier
        else if (category === 'codeupCommit') relation.commitSha = identifier
        else relation.mergeRequestId = identifier
        if (title) relation.title = title
        if (url) relation.url = url
        relations.push(relation)
      })
      return { relations, failures }
    }

    function FormField({ id, label, hint, full = false, span = '', children }) {
      return h('div', { className: `${CN}__field${full ? ' is-full' : ''}${span ? ` ${span}` : ''}` },
        label && h('label', { htmlFor: id }, label),
        children,
        hint && h('span', { className: `${CN}__fieldHint` }, hint),
      )
    }

    function FormCard({ title, hint, children }) {
      return h('section', { className: `${CN}__formCard` },
        h('div', { className: `${CN}__formCardHead` },
          h('h3', { className: `${CN}__formCardTitle` }, title),
          hint && h('span', { className: `${CN}__fieldHint` }, hint),
        ),
        children,
      )
    }

    function formInput(id, value, onChange, props = {}) {
      return h('input', {
        id, value: value ?? '', onChange: event => onChange(event.target.value),
        className: `${CN}__textInput`, ...props,
      })
    }

    function formTextarea(id, value, onChange, props = {}) {
      return h('textarea', {
        id, value: value ?? '', onChange: event => onChange(event.target.value),
        className: `${CN}__textArea`, ...props,
      })
    }

    function formSelect(id, value, options, onChange, props = {}) {
      return h('select', {
        id, value: value ?? '', onChange: event => onChange(event.target.value),
        className: `${CN}__textInput ${CN}__formSelect`, ...props,
      }, (Array.isArray(options) ? options : []).map(item =>
        h('option', { key: String(item.value), value: String(item.value) }, item.label)))
    }

    function PeoplePicker({ t, id, field, members, value, onChange, multiple = false, placeholder = '', disabled = false }) {
      const [query, setQuery] = React.useState('')
      const [open, setOpen] = React.useState(false)
      const selected = Array.isArray(value) ? value.filter(Boolean) : (value ? [value] : [])
      const selectedIds = new Set(selected.map(person => person.userId))
      const keyword = query.trim().toLowerCase()
      const pool = Array.isArray(members) ? members : []
      const options = pool
        .filter(member => !(multiple && selectedIds.has(member.userId)))
        .filter(member => !keyword || String(member.userName || '').toLowerCase().includes(keyword) || String(member.userId || '').toLowerCase().includes(keyword))
        .slice(0, 100)

      const pick = (person) => {
        if (multiple) {
          if (!selectedIds.has(person.userId)) onChange([...selected, person])
          setQuery('')
          return
        }
        onChange(person)
        setQuery('')
        setOpen(false)
      }
      const remove = (person) => onChange(selected.filter(item => item.userId !== person.userId))
      const useTypedId = () => {
        const trimmed = query.trim()
        if (!trimmed) return
        pick({ userId: trimmed, userName: trimmed })
      }
      const menu = h('div', { className: `${CN}__pickerMenu`, role: 'listbox', 'data-role': 'people-picker-menu' },
        options.map(member => h('button', {
          key: member.userId, type: 'button', role: 'option',
          className: `${CN}__pickerOption`,
          'data-action': 'pick-person', 'data-field': field, 'data-person-id': member.userId,
          onMouseDown: event => event.preventDefault(),
          onClick: () => pick(toPickerPerson(member)),
        }, h('span', null, member.userName || member.userId),
          member.roleName && h('span', { className: `${CN}__pickerRole` }, member.roleName))),
        options.length === 0 && h('div', { className: `${CN}__pickerEmpty` }, t('pickerNoMatch')),
        query.trim() && h('button', {
          type: 'button', className: `${CN}__pickerOption`, 'data-action': 'pick-typed-person', 'data-field': field,
          onMouseDown: event => event.preventDefault(), onClick: useTypedId,
        }, t('pickerUseTypedId'), ` ${query.trim()}`),
      )
      return h('div', { className: `${CN}__peoplePicker`, 'data-field': field, 'data-multiple': multiple ? 'true' : 'false' },
        multiple && selected.length > 0 && h('div', { className: `${CN}__pickerChips` },
          selected.map(person => h('span', { key: person.userId, className: `${CN}__pickerChip`, 'data-user-id': person.userId },
            h('span', null, person.userName || person.userId),
            h('button', {
              type: 'button', className: `${CN}__pickerChipRemove`, title: t('remove'),
              'data-action': 'remove-person', 'data-field': field, 'data-person-id': person.userId,
              onMouseDown: event => event.preventDefault(),
              onClick: () => remove(person),
            }, '×')))),
        h('input', {
          id, type: 'text', autoComplete: 'off', disabled,
          className: `${CN}__textInput`, 'data-role': 'people-picker-input',
          value: multiple ? query : (open ? query : (selected[0]?.userName || '')),
          placeholder,
          onFocus: () => { setOpen(true); if (!multiple) setQuery('') },
          onChange: event => { setQuery(event.target.value); setOpen(true) },
          onBlur: () => { setOpen(false); setQuery('') },
        }),
        open && !disabled && menu,
      )
    }

    function RelationEditor({ t, rpc, accountId, organizationId, repos, entries, setEntries, allowEmpty = false, placeholder = '' }) {
      const list = Array.isArray(entries) ? entries : []
      const repoOptions = [{ value: '', label: placeholder || t('relationSelectRepo') },
        ...(Array.isArray(repos) ? repos : []).map(repo => ({
          value: String(repo.id || ''), label: shortRepoName(String(repo.name || repo.fullName || repo.pathWithNamespace || repo.id || '')),
        }))]
      const loadBranches = (index, projectId) => {
        const current = list[index] || emptyRelationEntry()
        const requestId = (current.branchRequestId || 0) + 1
        setEntries(previous => relationEntryPatch(previous, index, { branchRequestId: requestId, branchesLoading: true, branchError: '' }))
        void callRpc(rpc, 'listBranches', {
          accountId, organizationId, repositoryId: projectId, page: 1, pageSize: 100, sort: 'name_asc',
        }).then(result => {
          setEntries(previous => {
            const entry = previous[index]
            if (!entry || entry.branchRequestId !== requestId) return previous
            return relationEntryPatch(previous, index, {
              branches: Array.isArray(result?.items) ? result.items : [],
              branchesHasMore: Boolean(result?.hasMore), branchesLoading: false, branchError: '',
            })
          })
        }).catch(error => {
          setEntries(previous => {
            const entry = previous[index]
            if (!entry || entry.branchRequestId !== requestId) return previous
            return relationEntryPatch(previous, index, {
              branches: [], branchesHasMore: false, branchesLoading: false,
              branchError: `${t('relationBranchesError')} ${error?.message || ''}`.trim(),
            })
          })
        })
      }
      const patchEntry = (index, patch) => setEntries(previous => relationEntryPatch(previous, index, patch))
      const changeRepo = (index, projectId) => {
        patchEntry(index, { projectId, identifier: '', branches: [], branchesHasMore: false, branchError: '', branchesLoading: false })
        const entry = list[index]
        if (projectId && (entry?.category || 'codeupBranch') === 'codeupBranch') loadBranches(index, projectId)
      }
      const changeCategory = (index, category) => {
        patchEntry(index, { category, identifier: '', branches: [], branchesHasMore: false, branchError: '', branchesLoading: false })
        const entry = list[index]
        if (category === 'codeupBranch' && entry?.projectId) loadBranches(index, entry.projectId)
      }
      const identifierControl = (entry, index) => {
        const category = entry?.category || 'codeupBranch'
        if (category !== 'codeupBranch') {
          return formInput(`relation-identifier-${index}`, entry?.identifier, value => patchEntry(index, { identifier: value }), {
            placeholder: relationIdentifierLabel(t, category), 'data-relation-field': 'identifier', 'data-relation-index': index,
          })
        }
        const branches = Array.isArray(entry?.branches) ? [...entry.branches] : []
        branches.sort((left, right) => {
          if (Boolean(left.defaultBranch) !== Boolean(right.defaultBranch)) return left.defaultBranch ? -1 : 1
          return String(left.name || '').localeCompare(String(right.name || ''))
        })
        const options = [{ value: '', label: entry?.branchesLoading ? t('relationBranchesLoading') : t('relationSelectBranch') },
          ...branches.map(branch => ({ value: branch.name, label: `${branch.name}${branch.defaultBranch ? t('relationDefaultBranchSuffix') : ''}` }))]
        return h('div', { className: `${CN}__relationIdentifier` },
          formSelect(`relation-identifier-${index}`, entry?.identifier || '', options, value => patchEntry(index, { identifier: value }), {
            disabled: Boolean(entry?.branchesLoading), 'data-relation-field': 'identifier', 'data-relation-index': index,
          }),
          entry?.branchError && h('span', { className: `${CN}__fieldError` }, entry.branchError),
          entry?.branchesHasMore && h('span', { className: `${CN}__fieldHint` }, t('relationBranchesHasMore')),
        )
      }
      const rows = list.map((entry, index) => {
        const category = entry?.category || 'codeupBranch'
        return h('div', { key: index, className: `${CN}__relationEntry`, 'data-relation-index': index },
          h('div', { className: `${CN}__relationEntryHead` },
            h('span', { className: `${CN}__formSectionTitle` }, `${t('relationEntryLabel')} ${index + 1}`),
            (list.length > 1 || allowEmpty) && h('button', {
              type: 'button', className: `${CN}__button ${CN}__buttonSm`,
              'data-action': 'remove-relation-row', 'data-index': index,
              onClick: () => setEntries(previous => previous.filter((_, at) => at !== index)),
            }, t('relationRemoveRow')),
          ),
          h('div', { className: `${CN}__relationGrid` },
            h(FormField, { id: `relation-repo-${index}`, label: t('repository'), span: 'span-2' },
              formSelect(`relation-repo-${index}`, entry?.projectId || '', repoOptions, value => changeRepo(index, value), {
                'data-relation-field': 'projectId', 'data-relation-index': index,
              })),
            h(FormField, { id: `relation-category-${index}`, label: t('relationCategoryLabel'), span: 'span-2' },
              formSelect(`relation-category-${index}`, category, [
                { value: 'codeupBranch', label: relationCategoryLabel(t, 'codeupBranch') },
                { value: 'codeupCommit', label: relationCategoryLabel(t, 'codeupCommit') },
                { value: 'codeupMergeRequest', label: relationCategoryLabel(t, 'codeupMergeRequest') },
              ], value => changeCategory(index, value), { 'data-relation-field': 'category', 'data-relation-index': index })),
            h(FormField, { id: `relation-identifier-${index}`, label: relationIdentifierLabel(t, category), span: 'span-2' }, identifierControl(entry, index)),
            h(FormField, { id: `relation-title-${index}`, label: t('relationTitleLabel'), span: 'span-3' },
              formInput(`relation-title-${index}`, entry?.title || '', value => patchEntry(index, { title: value }), {
                placeholder: t('relationTitlePlaceholder'), 'data-relation-field': 'title', 'data-relation-index': index,
              })),
            h(FormField, { id: `relation-url-${index}`, label: t('relationUrlLabel'), span: 'span-3' },
              formInput(`relation-url-${index}`, entry?.url || '', value => patchEntry(index, { url: value }), {
                placeholder: 'https://codeup.aliyun.com/...', 'data-relation-field': 'url', 'data-relation-index': index,
              })),
          ),
        )
      })
      return h('div', { className: `${CN}__relationEditor`, 'data-role': 'relation-editor' },
        list.length > 0 && h('div', { className: `${CN}__relationList` }, rows),
        h('button', {
          type: 'button', className: `${CN}__button ${CN}__buttonSm ${CN}__relationAddBtn`, 'data-action': 'add-relation-row',
          onClick: () => setEntries(previous => [...previous, emptyRelationEntry()]),
        }, t('relationAddRow')),
      )
    }

    function customFieldValuesOf(item) {
      return Array.isArray(item?.customFieldValues) ? item.customFieldValues.filter(field => field && field.fieldId) : []
    }

    function resolveCustomFieldConfig(fields, fieldId, fieldName) {
      const list = Array.isArray(fields) ? fields : []
      return list.find(field => field && String(field.id) === String(fieldId))
        || list.find(field => field && field.name && fieldName && String(field.name) === String(fieldName))
        || null
    }

    function resolvePlannedFieldId(item, fields, matcher, fallbackId) {
      const itemField = customFieldValuesOf(item).find(field => field && matcher(field))
      if (itemField?.fieldId) return String(itemField.fieldId)
      const cfg = (Array.isArray(fields) ? fields : []).find(field => field && matcher(field))
      if (cfg?.id) return String(cfg.id)
      return fallbackId
    }

    function customFieldFormat(cfg, itemField, fieldId) {
      if (cfg?.format) return String(cfg.format).trim()
      if (itemField?.fieldFormat) return String(itemField.fieldFormat).trim()
      const pseudo = { fieldId, fieldName: itemField?.fieldName }
      if (isPlannedStartField(pseudo) || isPlannedEndField(pseudo)) return 'date'
      return 'string'
    }

    function customFieldDisplayMap(item) {
      const map = {}
      for (const field of customFieldValuesOf(item)) {
        map[field.fieldId] = (Array.isArray(field.values) ? field.values : [])
          .map(value => String(value?.displayValue || value?.identifier || '').trim())
          .filter(Boolean)
      }
      return map
    }

    function customFieldInitialValue(itemField, format) {
      const values = Array.isArray(itemField?.values) ? itemField.values : []
      const ids = values.map(value => String(value?.identifier || value?.displayValue || '').trim()).filter(Boolean)
      const displays = values.map(value => String(value?.displayValue || value?.identifier || '').trim()).filter(Boolean)
      if (format === 'multiList' || format === 'multiUser' || format === 'tag') return ids
      if (format === 'date') {
        const raw = displays[0] || ids[0] || ''
        const match = String(raw).match(/^(\d{4}-\d{2}-\d{2})/)
        return match ? match[1] : String(raw).slice(0, 10)
      }
      if (format === 'dateTime') {
        const raw = displays[0] || ids[0] || ''
        const match = String(raw).match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/)
        return match ? `${match[1]}T${match[2]}` : String(raw).slice(0, 16).replace(' ', 'T')
      }
      if (format === 'int' || format === 'float' || format === 'string' || format === 'text') {
        return displays[0] || ids[0] || ''
      }
      return ids[0] ?? displays[0] ?? ''
    }

    function initialCustomValues(item, fields) {
      const out = {}
      for (const field of customFieldValuesOf(item)) {
        const cfg = resolveCustomFieldConfig(fields, field.fieldId, field.fieldName)
        out[field.fieldId] = customFieldInitialValue(field, customFieldFormat(cfg, field, field.fieldId))
      }
      const startId = resolvePlannedFieldId(item, fields, isPlannedStartField, '79')
      const endId = resolvePlannedFieldId(item, fields, isPlannedEndField, '80')
      if (!Object.hasOwn(out, startId)) out[startId] = ''
      if (!Object.hasOwn(out, endId)) out[endId] = ''
      return out
    }

    function sameCustomFieldValue(left, right) {
      const a = Array.isArray(left) ? [...left].map(String).sort() : String(left ?? '')
      const b = Array.isArray(right) ? [...right].map(String).sort() : String(right ?? '')
      if (Array.isArray(a) || Array.isArray(b)) return JSON.stringify(a) === JSON.stringify(b)
      return a === b
    }

    function sameCustomValues(left, right) {
      const keys = new Set([...Object.keys(left || {}), ...Object.keys(right || {})])
      for (const key of keys) {
        if (!sameCustomFieldValue(left?.[key], right?.[key])) return false
      }
      return true
    }

    function customFieldApiValue(format, value, fieldId, plannedEndId) {
      if (Array.isArray(value)) return value.map(item => String(item).trim()).filter(Boolean)
      const text = String(value ?? '').trim()
      if (!text) return ''
      if (format === 'date') return fieldId === plannedEndId ? `${text} 23:59:59` : `${text} 00:00:00`
      if (format === 'dateTime') {
        const normalized = text.replace('T', ' ')
        return normalized.length === 16 ? `${normalized}:00` : normalized
      }
      return text
    }

    function customFieldOptions(cfg, currentValues = [], displayValues = []) {
      const options = (Array.isArray(cfg?.options) ? cfg.options : [])
        .map(option => ({
          value: String(option?.value ?? option?.id ?? '').trim(),
          label: String(option?.displayValue || option?.value || option?.id || '').trim(),
        }))
        .filter(option => option.value)
      const known = new Set(options.map(option => option.value))
      const currents = Array.isArray(currentValues) ? currentValues : [currentValues]
      currents.forEach((current, index) => {
        const value = String(current ?? '').trim()
        if (!value || known.has(value)) return
        options.unshift({ value, label: String(displayValues?.[index] || value) })
        known.add(value)
      })
      return options
    }

    function MultiOptionChips({ t, id, options, value, onChange, disabled = false }) {
      const selected = new Set((Array.isArray(value) ? value : []).map(String))
      const toggle = (key) => {
        const next = new Set(selected)
        if (next.has(key)) next.delete(key)
        else next.add(key)
        onChange([...next])
      }
      return h('div', { className: `${CN}__chipOptions`, id, role: 'group' },
        options.map(option => h('button', {
          key: option.value,
          type: 'button',
          disabled,
          'aria-pressed': selected.has(String(option.value)),
          className: `${CN}__chipOption${selected.has(String(option.value)) ? ' is-selected' : ''}`,
          onClick: () => toggle(String(option.value)),
        }, option.label)))
    }

    function initWorkItemForm(editing, item, defaultProjectId) {
      const base = {
        spaceId: editing ? (item?.space?.id || '') : (defaultProjectId || item?.space?.id || ''),
        category: 'Task',
        workitemTypeId: '',
        types: [], typesLoading: !editing,
        status: editing ? (item?.status?.id || '') : '',
        statuses: [], statusesLoading: editing,
        subject: editing ? (item?.subject || item?.title || '') : '',
        description: editing ? (item?.description || '') : '',
        assignedTo: editing ? toPickerPerson(item?.assignedTo) : null,
        participants: editing ? peopleToPicker(item?.participants) : [],
        trackers: editing ? peopleToPicker(item?.trackers) : [],
        labels: editing ? peopleToPicker(item?.labels) : [],
        customValues: editing ? initialCustomValues(item, []) : {},
        members: [], membersLoading: false, membersHint: '',
        statusesError: '', error: '', submitting: false,
      }
      return base
    }

    function WorkItemFormModal({
      t, rpc, accountId, organizationId, platform, mode, issue, detail, relations, projects, defaultProjectId, onClose, onSaved,
    }) {
      const editing = mode === 'edit'
      const item = detail || issue || {}
      const [form, setForm] = React.useState(() => initWorkItemForm(editing, item, defaultProjectId))
      const [newRelations, setNewRelations] = React.useState(() => (editing ? [] : [emptyRelationEntry()]))
      const [removedIds, setRemovedIds] = React.useState([])
      const [reposState, setReposState] = React.useState({ status: 'loading', items: [], error: '' })
      const [fieldConfig, setFieldConfig] = React.useState({ status: editing ? 'loading' : 'idle', fields: [], error: '' })
      const [labelState, setLabelState] = React.useState({ status: editing ? 'loading' : 'idle', items: [], error: '' })
      const patchForm = React.useCallback(patch => setForm(previous => ({ ...previous, ...patch })), [])

      React.useEffect(() => {
        const controller = new AbortController()
        callRpc(rpc, 'listRepos', { accountId, organizationId, page: 1, pageSize: 100 }, controller.signal).then(data => {
          if (controller.signal.aborted) return
          setReposState({ status: 'ready', items: Array.isArray(data?.items) ? data.items : [], error: '' })
        }).catch(error => {
          if (controller.signal.aborted) return
          setReposState({ status: 'error', items: [], error: error?.message || t('relationReposError') })
        })
        return () => { controller.abort() }
      }, [rpc, accountId, organizationId, t])

      React.useEffect(() => {
        const spaceId = form.spaceId || item?.space?.id || ''
        if (!spaceId) return
        const controller = new AbortController()
        setForm(previous => ({ ...previous, membersLoading: true, membersHint: t('membersLoading') }))
        callRpc(rpc, 'listProjectMembers', { accountId, organizationId, spaceId }, controller.signal).then(result => {
          if (controller.signal.aborted) return
          const members = Array.isArray(result?.items) ? result.items : []
          setForm(previous => ({ ...previous, members, membersLoading: false, membersHint: `${t('membersAvailable')} ${members.length}` }))
        }).catch(error => {
          if (controller.signal.aborted) return
          setForm(previous => ({ ...previous, members: [], membersLoading: false, membersHint: `${t('membersLoadError')} ${error?.message || ''}`.trim() }))
        })
        return () => { controller.abort() }
      }, [rpc, accountId, organizationId, form.spaceId, t])

      React.useEffect(() => {
        if (editing || !form.spaceId) return
        const controller = new AbortController()
        setForm(previous => ({ ...previous, typesLoading: true }))
        callRpc(rpc, 'listWorkitemTypes', {
          accountId, organizationId, spaceId: form.spaceId, category: form.category,
        }, controller.signal).then(result => {
          if (controller.signal.aborted) return
          const types = Array.isArray(result?.items) ? result.items : []
          setForm(previous => {
            const preferred = types.find(type => type.defaultType) || types[0]
            const keep = types.some(type => type.id === previous.workitemTypeId)
            return { ...previous, types, typesLoading: false, workitemTypeId: keep ? previous.workitemTypeId : (preferred?.id || '') }
          })
        }).catch(error => {
          if (controller.signal.aborted) return
          setForm(previous => ({ ...previous, types: [], typesLoading: false, error: `${t('workitemTypesLoadError')} ${error?.message || ''}`.trim() }))
        })
        return () => { controller.abort() }
      }, [rpc, accountId, organizationId, editing, form.spaceId, form.category, t])

      React.useEffect(() => {
        if (!editing) return
        const spaceId = item?.space?.id || form.spaceId
        const workitemTypeId = item?.workitemType?.id || ''
        if (!spaceId || !workitemTypeId) {
          setForm(previous => ({ ...previous, statusesLoading: false }))
          return
        }
        const controller = new AbortController()
        callRpc(rpc, 'getWorkitemWorkflow', { accountId, organizationId, spaceId, workitemTypeId }, controller.signal).then(result => {
          if (controller.signal.aborted) return
          setForm(previous => ({ ...previous, statuses: Array.isArray(result?.statuses) ? result.statuses : [], statusesLoading: false, statusesError: '' }))
        }).catch(error => {
          if (controller.signal.aborted) return
          setForm(previous => ({ ...previous, statuses: [], statusesLoading: false, statusesError: `${t('workflowStatusesLoadError')} ${error?.message || ''}`.trim() }))
        })
        return () => { controller.abort() }
      }, [rpc, accountId, organizationId, editing, item, form.spaceId, t])

      React.useEffect(() => {
        if (!editing) return
        const spaceId = item?.space?.id || form.spaceId
        const workitemTypeId = item?.workitemType?.id || ''
        if (!spaceId || !workitemTypeId) {
          setFieldConfig({ status: 'error', fields: [], error: t('workitemFieldsUnavailable') })
          return
        }
        const controller = new AbortController()
        callRpc(rpc, 'listWorkitemTypeFields', { accountId, organizationId, spaceId, workitemTypeId }, controller.signal).then(result => {
          if (controller.signal.aborted) return
          const fields = Array.isArray(result?.items) ? result.items : []
          setFieldConfig({ status: 'ready', fields, error: '' })
          setForm(previous => {
            const fallback = initialCustomValues(item, [])
            if (!sameCustomValues(previous.customValues, fallback)) return previous
            return { ...previous, customValues: initialCustomValues(item, fields) }
          })
        }).catch(error => {
          if (controller.signal.aborted) return
          setFieldConfig({ status: 'error', fields: [], error: `${t('workitemFieldsLoadError')} ${error?.message || ''}`.trim() })
        })
        return () => { controller.abort() }
      }, [])

      React.useEffect(() => {
        if (!editing) return
        const spaceId = item?.space?.id || form.spaceId
        if (!spaceId) return
        const controller = new AbortController()
        callRpc(rpc, 'listProjectLabels', { accountId, organizationId, spaceId, page: 1, pageSize: 100 }, controller.signal).then(result => {
          if (controller.signal.aborted) return
          setLabelState({ status: 'ready', items: Array.isArray(result?.items) ? result.items : [], error: '' })
        }).catch(error => {
          if (controller.signal.aborted) return
          setLabelState({ status: 'error', items: [], error: `${t('labelsLoadError')} ${error?.message || ''}`.trim() })
        })
        return () => { controller.abort() }
      }, [])

      const setError = (message) => patchForm({ error: message })
      const existingRelations = Array.isArray(relations) ? relations : []
      const repoItems = reposState.items
      const repoPlaceholder = reposState.status === 'loading' ? t('relationReposLoading') : t('relationSelectRepo')
      const toggleRemoved = (record) => {
        const id = relationRecordId(record)
        if (!id) return
        setRemovedIds(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id])
      }

      const submitCreate = async () => {
        const subject = String(form.subject || '').trim()
        const collected = collectCodeRelationRows(newRelations, t)
        const missing = []
        if (!form.spaceId) missing.push(t('project'))
        if (!form.workitemTypeId) missing.push(t('type'))
        if (!subject) missing.push(t('subjectLabel'))
        if (missing.length > 0 || collected.failures.length > 0) {
          setError([missing.length > 0 ? `${t('missingFields')}${missing.join('、')}` : '', collected.failures.length > 0 ? `${t('relationValidationFailed')}${collected.failures.join('；')}` : ''].filter(Boolean).join('；'))
          return
        }
        const payload = {
          accountId, organizationId, spaceId: form.spaceId, workitemTypeId: form.workitemTypeId,
          subject, description: String(form.description || ''),
          assignedTo: form.assignedTo?.userId || '',
          participants: pickerIds(form.participants), trackers: pickerIds(form.trackers),
        }
        if (collected.relations.length > 0) payload.codeRelations = collected.relations
        patchForm({ submitting: true, error: '' })
        try {
          const result = await callRpc(rpc, 'createWorkitem', payload)
          patchForm({ submitting: false })
          onSaved({ createdId: result?.created?.id || '', warning: result?.warning || '', action: 'created' })
        } catch (error) {
          patchForm({ submitting: false, error: error?.message || t('workitemCreateError') })
        }
      }

      const submitEdit = async () => {
        const subject = String(form.subject || '').trim()
        const collected = collectCodeRelationRows(newRelations, t)
        if (!subject) { setError(`${t('missingFields')}${t('subjectLabel')}`); return }
        if (collected.failures.length > 0) {
          setError(`${t('relationValidationFailed')}${collected.failures.join('；')}`)
          return
        }
        const payload = { accountId, organizationId, workitemId: item.id, subject, description: String(form.description || '') }
        if (form.status && form.status !== (item?.status?.id || '')) payload.status = form.status
        const initialAssigned = toPickerPerson(item?.assignedTo)?.userId || ''
        if (form.assignedTo?.userId && form.assignedTo.userId !== initialAssigned) payload.assignedTo = form.assignedTo.userId
        const initialParticipants = pickerIds(peopleToPicker(item?.participants))
        if (!sameIdSet(pickerIds(form.participants), initialParticipants)) payload.participants = pickerIds(form.participants)
        const initialTrackers = pickerIds(peopleToPicker(item?.trackers))
        if (!sameIdSet(pickerIds(form.trackers), initialTrackers)) payload.trackers = pickerIds(form.trackers)
        const initialLabels = pickerIds(peopleToPicker(item?.labels))
        if (!sameIdSet(pickerIds(form.labels || []), initialLabels)) payload.labels = pickerIds(form.labels || [])
        const initialCustom = initialCustomValues(item, fieldConfig.fields)
        const plannedEndId = resolvePlannedFieldId(item, fieldConfig.fields, isPlannedEndField, '80')
        const customPayload = {}
        for (const [fieldId, value] of Object.entries(form.customValues || {})) {
          const itemField = customFieldValuesOf(item).find(field => field.fieldId === fieldId) || null
          const cfg = resolveCustomFieldConfig(fieldConfig.fields, fieldId, itemField?.fieldName)
          const format = customFieldFormat(cfg, itemField, fieldId)
          if (sameCustomFieldValue(initialCustom[fieldId], value)) continue
          const apiValue = customFieldApiValue(format, value, fieldId, plannedEndId)
          if (apiValue === '') continue
          customPayload[fieldId] = apiValue
        }
        if (Object.keys(customPayload).length > 0) payload.customFieldValues = customPayload
        if (collected.relations.length > 0) payload.codeRelations = collected.relations
        if (removedIds.length > 0) payload.removeRelationIds = removedIds
        patchForm({ submitting: true, error: '' })
        try {
          const result = await callRpc(rpc, 'updateWorkitem', payload)
          patchForm({ submitting: false })
          onSaved({ createdId: item.id, warning: result?.warning || '', action: 'updated' })
        } catch (error) {
          patchForm({ submitting: false, error: error?.message || t('workitemUpdateError') })
        }
      }

      const submit = () => { if (form.submitting) return; void (editing ? submitEdit() : submitCreate()) }
      const busy = form.submitting || form.typesLoading || (editing && form.statusesLoading)
      const footer = [
        h('button', { key: 'cancel', type: 'button', className: `${CN}__button`, disabled: form.submitting, onClick: onClose }, t('cancel')),
        h('button', {
          key: 'submit', type: 'button', className: `${CN}__button ${CN}__buttonPrimary`,
          'data-action': 'submit-workitem', disabled: busy, onClick: submit,
        }, editing ? t('saveChanges') : t('createWorkItemSubmit')),
      ]

      const projectOptions = (Array.isArray(projects) ? projects : []).map(project => ({ value: project.id, label: project.name || project.id }))
      if (form.spaceId && !projectOptions.some(option => option.value === form.spaceId)) {
        projectOptions.push({ value: form.spaceId, label: item?.space?.name || form.spaceId })
      }
      const typeOptions = form.types.map(type => ({
        value: type.id, label: `${type.name || type.id}${type.defaultType ? t('defaultTypeSuffix') : ''}`,
      }))
      const statusOptions = form.statuses.map(status => ({ value: status.id, label: status.displayName || status.name || status.id }))
      if (!statusOptions.some(option => option.value === form.status) && form.status) {
        statusOptions.unshift({ value: form.status, label: item?.status?.displayName || item?.status?.name || form.status })
      }
      const assigneeField = h(FormField, { key: 'assigned', id: `${mode}-assignee`, label: t('assignedTo') },
        h(PeoplePicker, { t, id: `${mode}-assignee`, field: 'assignedTo', members: form.members, value: form.assignedTo,
          onChange: person => patchForm({ assignedTo: person }), placeholder: editing ? (item?.assignedTo?.name || t('pickerSearchPlaceholder')) : (form.membersLoading ? t('membersLoading') : t('pickerSearchPlaceholder')) }))
      const participantField = h(FormField, { key: 'participants', id: `${mode}-participants`, label: t('participants') },
        h(PeoplePicker, { t, id: `${mode}-participants`, field: 'participants', members: form.members, value: form.participants, multiple: true,
          onChange: people => patchForm({ participants: people }), placeholder: t('pickerParticipantsPlaceholder') }))
      const trackerField = h(FormField, { key: 'trackers', id: `${mode}-trackers`, label: t('trackers') },
        h(PeoplePicker, { t, id: `${mode}-trackers`, field: 'trackers', members: form.members, value: form.trackers, multiple: true,
          onChange: people => patchForm({ trackers: people }), placeholder: t('pickerTrackersPlaceholder') }))
      const typeBadge = editing ? workitemTypeBadge(t, item) : null
      const intro = h('div', { className: `${CN}__workItemIntro` },
        editing && h('span', { className: `${CN}__issueSerial` }, item.serialNumber || item.id),
        editing && typeBadge && h('span', { className: `${CN}__issueBadge ${typeBadge.className}`.trim() }, typeBadge.label),
        h('span', { className: `${CN}__workItemIntroHint` }, editing ? t('editWorkItemIntroHint') : t('createWorkItemIntroHint')),
      )
      const createBasic = [
        h(FormField, { key: 'space', id: 'workitem-space', label: t('project') },
          formSelect('workitem-space', form.spaceId, projectOptions, value => patchForm({ spaceId: value }), { disabled: form.submitting })),
        h(FormField, { key: 'category', id: 'workitem-category', label: t('workitemCategoryLabel') },
          formSelect('workitem-category', form.category, WORKITEM_CREATE_CATEGORIES, value => patchForm({ category: value }), { disabled: form.submitting })),
        h(FormField, { key: 'type', id: 'workitem-type', label: t('type'),
          hint: form.typesLoading ? t('workitemTypesLoading') : '' },
          formSelect('workitem-type', form.workitemTypeId, typeOptions, value => patchForm({ workitemTypeId: value }), { disabled: form.typesLoading || form.submitting })),
        h(FormField, { key: 'subject', id: 'workitem-subject', label: t('subjectLabel'), full: true },
          formInput('workitem-subject', form.subject, value => patchForm({ subject: value }), { placeholder: t('subjectPlaceholder'), disabled: form.submitting })),
      ]
      const readonlyField = (key, label, value) => h(FormField, { key, label },
        h('div', { className: `${CN}__metaText`, 'data-role': 'workitem-readonly-meta' }, value || '—'))
      const fieldDisplayMap = customFieldDisplayMap(item)
      const labelMembers = labelState.items.map(label => ({ userId: label.id, userName: label.name, roleName: '' }))
      const plannedStart = plannedDetailEntry(item, isPlannedStartField, t('plannedStartLabel'))
      const plannedEnd = plannedDetailEntry(item, isPlannedEndField, t('plannedEndLabel'))
      const plannedStartId = resolvePlannedFieldId(item, fieldConfig.fields, isPlannedStartField, '79')
      const plannedEndId = resolvePlannedFieldId(item, fieldConfig.fields, isPlannedEndField, '80')
      const itemFields = customFieldValuesOf(item)
      const fieldCfgFor = (fieldId, fieldName) => resolveCustomFieldConfig(fieldConfig.fields, fieldId, fieldName)
      const patchCustomValue = (fieldId, value) => setForm(previous => ({
        ...previous,
        customValues: { ...(previous.customValues || {}), [fieldId]: value },
      }))
      const renderCustomControl = (cfg, fieldId, fieldName, value, onChange, extra = {}) => {
        const itemField = itemFields.find(field => field.fieldId === fieldId) || null
        const format = customFieldFormat(cfg, itemField, fieldId)
        const controlId = extra.id || `${mode}-custom-${fieldId}`
        const disabled = Boolean(form.submitting || extra.disabled)
        const displayValues = fieldDisplayMap[fieldId] || []
        if (format === 'list' || format === 'sprint' || format === 'version') {
          const options = customFieldOptions(cfg, value, displayValues)
          if (options.length > 0) return formSelect(controlId, value ?? '', options, onChange, { disabled, 'data-field-format': format })
          return formInput(controlId, value ?? '', onChange, { disabled, 'data-field-format': format })
        }
        if (format === 'multiList' || format === 'tag') {
          const options = format === 'tag'
            ? labelState.items.map(label => ({ value: String(label.id), label: label.name || label.id }))
            : customFieldOptions(cfg, Array.isArray(value) ? value : [], displayValues)
          if (options.length > 0) return h(MultiOptionChips, { t, id: controlId, options, value: value ?? [], onChange, disabled })
          return formInput(controlId, Array.isArray(value) ? value.join(',') : (value ?? ''), next => onChange(String(next).split(',').map(item => item.trim()).filter(Boolean)), { disabled })
        }
        if (format === 'date') return formInput(controlId, value ?? '', onChange, { type: 'date', disabled, 'data-field-format': format })
        if (format === 'dateTime') return formInput(controlId, value ?? '', onChange, { type: 'datetime-local', disabled, 'data-field-format': format })
        if (format === 'int' || format === 'float') return formInput(controlId, value ?? '', onChange, { type: 'number', step: format === 'float' ? 'any' : '1', disabled, 'data-field-format': format })
        if (format === 'user') {
          const person = value ? (form.members.find(member => member.userId === value) || { userId: value, userName: displayValues[0] || value }) : null
          return h(PeoplePicker, { t, id: controlId, field: `cf-${fieldId}`, members: form.members, value: person,
            onChange: picked => onChange(picked?.userId || ''), placeholder: t('pickerSearchPlaceholder'), disabled })
        }
        if (format === 'multiUser') {
          const ids = Array.isArray(value) ? value : (value ? [value] : [])
          const persons = ids.map((id, index) => form.members.find(member => member.userId === id) || { userId: id, userName: displayValues[index] || id })
          return h(PeoplePicker, { t, id: controlId, field: `cf-${fieldId}`, members: form.members, value: persons, multiple: true,
            onChange: picked => onChange(pickerIds(picked)), placeholder: t('pickerParticipantsPlaceholder'), disabled })
        }
        if (format === 'file' || format === 'cascading') {
          return h('div', { className: `${CN}__metaText`, 'data-role': 'workitem-readonly-meta' }, displayValues.join('、') || String(value ?? '') || '—')
        }
        if (format === 'text') return formTextarea(controlId, value ?? '', onChange, { disabled, className: `${CN}__textArea ${CN}__textAreaCompact}` })
        return formInput(controlId, value ?? '', onChange, { disabled, 'data-field-format': format })
      }
      const plannedStartControlId = `${mode}-custom-${plannedStartId}`
      const plannedEndControlId = `${mode}-custom-${plannedEndId}`
      const labelField = h(FormField, { key: 'labels', id: `${mode}-labels`, label: t('labels'),
        hint: labelState.status === 'loading' ? t('labelsLoading') : (labelState.error || '') },
        h(PeoplePicker, { t, id: `${mode}-labels`, field: 'labels', members: labelMembers, value: form.labels || [], multiple: true,
          onChange: people => patchForm({ labels: people }), placeholder: t('labelsSelectPlaceholder'), disabled: form.submitting }))
      const editMetaFields = [
        h(FormField, { key: 'subject', id: 'workitem-subject', label: t('subjectLabel'), full: true },
          formInput('workitem-subject', form.subject, value => patchForm({ subject: value }), { disabled: form.submitting })),
        readonlyField('space', t('project'), item?.space?.name || '—'),
        readonlyField('type', t('type'), item?.workitemType?.name || item?.categoryId || '—'),
        h(FormField, { key: 'status', id: 'workitem-status', label: t('status'),
          hint: form.statusesError || '' },
          formSelect('workitem-status', form.status, statusOptions, value => patchForm({ status: value }), { disabled: form.statusesLoading || form.submitting })),
        assigneeField,
        participantField,
        trackerField,
        readonlyField('creator', t('creator'), item?.creator?.name || '—'),
        labelField,
        h(FormField, { key: 'plannedStart', id: plannedStartControlId, label: plannedStart.label },
          renderCustomControl(fieldCfgFor(plannedStartId, plannedStart.label) || { format: 'date' }, plannedStartId, plannedStart.label,
            form.customValues?.[plannedStartId] ?? '', value => patchCustomValue(plannedStartId, value), { id: plannedStartControlId })),
        h(FormField, { key: 'plannedEnd', id: plannedEndControlId, label: plannedEnd.label },
          renderCustomControl(fieldCfgFor(plannedEndId, plannedEnd.label) || { format: 'date' }, plannedEndId, plannedEnd.label,
            form.customValues?.[plannedEndId] ?? '', value => patchCustomValue(plannedEndId, value), { id: plannedEndControlId })),
        readonlyField('createdAt', t('createdAt'), formatDate(item?.gmtCreate)),
        readonlyField('updatedAt', t('updatedAt'), formatDate(item?.gmtModified)),
      ].filter(Boolean)
      const editableCustomFields = editing
        ? itemFields.filter(field => field.fieldId !== plannedStartId && field.fieldId !== plannedEndId)
        : []
      const existingBlock = existingRelations.length === 0
        ? h('p', { className: `${CN}__mutedNote` }, t('relationExistingEmpty'))
        : h('div', { className: `${CN}__codeRelationList` }, existingRelations.map(record => h(CodeRelationCard, {
            key: relationRecordId(record), t, record, repos: repoItems,
            removed: removedIds.includes(relationRecordId(record)), toggle: true,
            onRemove: toggleRemoved, busy: form.submitting,
          })))
      const existingSection = editing && h('div', { className: `${CN}__existingRelations` },
        h('div', { className: `${CN}__formSubTitle` }, t('relationExistingTitle')),
        existingBlock,
      )
      const basicSections = editing
        ? [h(FormCard, { key: 'basic', title: t('workitemBasicSection'), hint: t('workitemMetaHint') },
            h('div', { className: `${CN}__formGrid is-two` }, editMetaFields),
            form.membersHint && h('div', { className: `${CN}__fieldHint` }, form.membersHint),
          )]
        : [
            h(FormCard, { key: 'basic', title: t('workitemBasicSection') },
              h('div', { className: `${CN}__formGrid is-three` }, createBasic),
            ),
            h(FormCard, { key: 'people', title: t('workitemPeopleSection'), hint: form.membersHint || '' },
              h('div', { className: `${CN}__formGrid is-three` }, [assigneeField, participantField, trackerField]),
            ),
          ]
      const body = h('div', { className: `${CN}__workItemForm` },
        intro,
        ...basicSections,
        h(FormCard, { title: t('descriptionMarkdown') },
          formTextarea('workitem-description', form.description, value => patchForm({ description: value }), {
            placeholder: t('descriptionPlaceholder'), disabled: form.submitting, 'aria-label': t('descriptionMarkdown'),
          }),
        ),
        editing && editableCustomFields.length > 0 && h(FormCard, {
          title: t('otherFields'),
          hint: fieldConfig.status === 'loading' ? t('customFieldsLoading') : (fieldConfig.error || ''),
        }, h('div', { className: `${CN}__formGrid is-two` }, editableCustomFields.map(field => {
          const cfg = fieldCfgFor(field.fieldId, field.fieldName)
          const controlId = `${mode}-custom-${field.fieldId}`
          return h(FormField, { key: field.fieldId, id: controlId, label: field.fieldName || field.fieldId },
            renderCustomControl(cfg, field.fieldId, field.fieldName, form.customValues?.[field.fieldId] ?? '',
              value => patchCustomValue(field.fieldId, value), { id: controlId }))
        }))),
        h(FormCard, { title: t('relationsSection') },
          h('p', { className: `${CN}__fieldHint` }, t('relationEditorHint')),
          existingSection,
          editing && h('div', { className: `${CN}__formSubTitle` }, t('relationAddTitle')),
          h(RelationEditor, { t, rpc, accountId, organizationId, repos: repoItems, entries: newRelations, setEntries: setNewRelations, allowEmpty: editing, placeholder: repoPlaceholder }),
          reposState.status === 'error' && h('p', { className: `${CN}__error`, role: 'alert' }, `${t('relationReposError')} ${reposState.error}`.trim()),
        ),
        form.error && h('p', { className: `${CN}__workItemFormError`, role: 'alert', 'data-role': 'workitem-form-error' }, form.error),
      )
      return h(DialogModal, {
        open: true,
        title: editing ? t('editWorkItemTitle') : t('createWorkItemTitle'),
        closeLabel: t('close'),
        onClose: form.submitting ? () => {} : onClose,
        footer,
        className: `${CN}__workItemModal`,
      }, body)
    }

    function CreatePullRequestModal({ t, rpc, accountId, organizationId, repos, onClose, onCreated }) {
      const [form, setForm] = React.useState({
        repositoryId: '', title: '', sourceBranch: '', targetBranch: '', description: '',
        workItemIds: '', reviewerUserIds: '', submitting: false, error: '',
      })
      const [repoList, setRepoList] = React.useState(() => (Array.isArray(repos) ? repos : []))
      const patch = React.useCallback(patchValue => setForm(previous => ({ ...previous, ...patchValue })), [])
      React.useEffect(() => {
        if (repoList.length > 0) return
        const controller = new AbortController()
        callRpc(rpc, 'listRepos', { accountId, organizationId, page: 1, pageSize: 100 }, controller.signal).then(data => {
          if (controller.signal.aborted) return
          setRepoList(Array.isArray(data?.items) ? data.items : [])
        }).catch(() => {})
        return () => { controller.abort() }
      }, [])
      const submit = async () => {
        if (form.submitting) return
        const missing = []
        if (!form.repositoryId) missing.push(t('repository'))
        if (!form.title.trim()) missing.push(t('prTitleLabel'))
        if (!form.sourceBranch.trim()) missing.push(t('prSourceBranch'))
        if (!form.targetBranch.trim()) missing.push(t('prTargetBranch'))
        if (missing.length > 0) { patch({ error: `${t('missingFields')}${missing.join('、')}` }); return }
        const payload = {
          accountId, organizationId, repositoryId: form.repositoryId, title: form.title.trim(),
          sourceBranch: form.sourceBranch.trim(), targetBranch: form.targetBranch.trim(),
          description: form.description, workItemIds: form.workItemIds.trim(),
          reviewerUserIds: splitListInput(form.reviewerUserIds),
        }
        patch({ submitting: true, error: '' })
        try {
          const result = await callRpc(rpc, 'createPullRequest', payload)
          patch({ submitting: false })
          onCreated(result)
        } catch (error) {
          patch({ submitting: false, error: error?.message || t('prCreateError') })
        }
      }
      const repoOptions = [{ value: '', label: t('relationSelectRepo') },
        ...repoList.map(repo => ({ value: String(repo.id || ''), label: shortRepoName(String(repo.name || repo.fullName || repo.pathWithNamespace || repo.id || '')) }))]
      const footer = [
        h('button', { key: 'cancel', type: 'button', className: `${CN}__button`, disabled: form.submitting, onClick: onClose }, t('cancel')),
        h('button', { key: 'submit', type: 'button', className: `${CN}__button ${CN}__buttonPrimary`, 'data-action': 'submit-pull-request', disabled: form.submitting, onClick: () => { void submit() } },
          form.submitting ? t('prCreating') : t('prCreateSubmit')),
      ]
      return h(DialogModal, { open: true, title: t('prCreateTitle'), closeLabel: t('close'), onClose: form.submitting ? () => {} : onClose, footer, className: `${CN}__prCreateModal` },
        h('div', { className: `${CN}__formGrid` },
          h(FormField, { id: 'pr-repo', label: t('repository'), full: true },
            formSelect('pr-repo', form.repositoryId, repoOptions, value => patch({ repositoryId: value }))),
          h(FormField, { id: 'pr-title', label: t('prTitleLabel'), full: true },
            formInput('pr-title', form.title, value => patch({ title: value }), { placeholder: t('prTitlePlaceholder') })),
          h(FormField, { id: 'pr-source', label: t('prSourceBranch') },
            formInput('pr-source', form.sourceBranch, value => patch({ sourceBranch: value }), { placeholder: 'feature/xxx' })),
          h(FormField, { id: 'pr-target', label: t('prTargetBranch') },
            formInput('pr-target', form.targetBranch, value => patch({ targetBranch: value }), { placeholder: 'master' })),
          h(FormField, { id: 'pr-description', label: t('descriptionOptional'), full: true },
            formTextarea('pr-description', form.description, value => patch({ description: value }))),
          h(FormField, { id: 'pr-workitems', label: t('prWorkItemsLabel'), full: true },
            formInput('pr-workitems', form.workItemIds, value => patch({ workItemIds: value }), { placeholder: t('prWorkItemsPlaceholder') })),
          h(FormField, { id: 'pr-reviewers', label: t('prReviewersLabel'), full: true },
            formInput('pr-reviewers', form.reviewerUserIds, value => patch({ reviewerUserIds: value }), { placeholder: t('prReviewersPlaceholder') })),
        ),
        form.error && h('p', { className: `${CN}__error`, role: 'alert', 'data-role': 'pr-form-error' }, form.error),
      )
    }
