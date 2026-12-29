import { App } from '@modelcontextprotocol/ext-apps'
import {
  detailCustomFields,
  fieldDisplayValues,
  fieldLabel,
  isPlannedStartField,
  isPlannedEndField,
  plannedMetaEntry,
  workItemMetaRows,
} from './workitem-meta.js'
import {
  collectCustomFieldChanges,
  customFieldFormat,
  customFieldOptions,
  customFieldValuesOf,
  initialCustomValues,
  resolveCustomFieldConfig,
  resolvePlannedFieldId,
  PLANNED_END_FALLBACK_ID,
  PLANNED_START_FALLBACK_ID,
} from './workitem-edit-fields.js'
import { buildNewSessionDispatchMessage } from './session-dispatch.js'

const PANEL_NAME = 'zcode-codeup-workbench'
const PANEL_VERSION = '0.1.0'

const app = new App({ name: PANEL_NAME, version: PANEL_VERSION }, {}, { autoResize: false })

const state = {
  connectionError: '',
  loadError: '',
  account: null,
  loadingAccount: true,
  orgId: '',
  orgs: [],
  projects: [],
  projectId: 'all',
  scope: 'related',
  category: 'Req,Task,Bug',
  keyword: '',
  view: 'items',
  items: [],
  cursor: null,
  hasMore: false,
  truncated: false,
  loadingItems: false,
  selectedId: '',
  drawerOpening: false,
  detail: null,
  relations: [],
  relationsLoading: false,
  relationsError: '',
  itemRepos: [],
  loadingDetail: false,
  repoOptions: null,
  repoOptionsLoading: false,
  membersCache: {},
  repos: [],
  repoPage: 1,
  repoHasMore: false,
  repoSearch: '',
  loadingRepos: false,
  selectedRepoId: '',
  mrs: [],
  mrPage: 1,
  mrHasMore: false,
  mrState: 'all',
  mrSearch: '',
  loadingMrs: false,
  selectedMrId: '',
  modal: null,
  modalOpening: false,
  toast: null,
}

let toastTimer = null
const els = {}

function esc(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function fmtTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const now = new Date()
  const sameYear = date.getFullYear() === now.getFullYear()
  const pad = (n) => String(n).padStart(2, '0')
  const base = `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
  return sameYear ? base : `${date.getFullYear()}-${base}`
}

function statusBadgeClass(statusName) {
  const name = String(statusName || '').toLowerCase()
  if (/(完成|done|closed|merged|已合并)/.test(name)) return 'ok'
  if (/(取消|cancel|未通过|reject)/.test(name)) return 'danger'
  if (/(处理中|progress|评审|review|进行中)/.test(name)) return 'warn'
  if (/(待处理|todo|待确认|新建|open|opened)/.test(name)) return 'accent'
  return ''
}

function mrStateLabel(item) {
  if (item.state === 'merged') return '已合并'
  if (item.state === 'closed') return '已关闭'
  if (item.draft) return '草稿'
  return '开放中'
}

function mrStateClass(item) {
  if (item.state === 'merged') return 'ok'
  if (item.state === 'closed') return 'danger'
  return 'accent'
}

const WORKITEM_CATEGORY_PATHS = {
  req: 'req',
  bug: 'bug',
  task: 'task',
  risk: 'risk',
  request: 'request',
  topic: 'topic',
}

function workitemCategoryPath(item) {
  const category = String(item?.categoryId || '').trim().toLowerCase()
  if (Object.prototype.hasOwnProperty.call(WORKITEM_CATEGORY_PATHS, category)) return WORKITEM_CATEGORY_PATHS[category]
  const name = String(item?.workitemType?.name || '').trim().toLowerCase()
  if (!name) return ''
  if (name === 'bug' || name === 'defect' || name.includes('缺陷')) return 'bug'
  if (name === 'task' || name.includes('任务')) return 'task'
  if (name === 'req' || name === 'requirement' || name.includes('需求')) return 'req'
  if (name === 'risk' || name.includes('风险')) return 'risk'
  if (name === 'request' || name.includes('请求')) return 'request'
  if (name === 'topic' || name.includes('主题')) return 'topic'
  return ''
}

function workitemWebUrl(item) {
  const existing = item?.webUrl || item?.url || item?.detailUrl || ''
  if (existing) return String(existing)
  const spaceId = item?.space?.id || ''
  const id = item?.id || ''
  const categoryPath = workitemCategoryPath(item)
  if (!spaceId || !id || !categoryPath) return ''
  return `https://devops.aliyun.com/projex/project/${encodeURIComponent(spaceId)}/${categoryPath}/${encodeURIComponent(id)}`
}

async function copyText(value) {
  const textValue = String(value || '')
  if (!textValue) return false
  try {
    await callTool('codeup_copy_text', { text: textValue })
    return true
  } catch {
    // fall through to browser clipboard fallbacks
  }
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(textValue)
      return true
    }
  } catch {
    // fall through to execCommand fallback
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = textValue
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.top = '-1000px'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    textarea.remove()
    return Boolean(ok)
  } catch {
    return false
  }
}

function repoShortName(repo) {
  if (!repo) return ''
  if (repo.name) return String(repo.name)
  const full = String(repo.fullName || repo.pathWithNamespace || '').replace(/\/+$/, '')
  const parts = full.split('/').filter(Boolean)
  return parts[parts.length - 1] || String(repo.id || '')
}

function relationCategoryLabel(category) {
  if (category === 'codeupBranch') return '分支'
  if (category === 'codeupCommit') return '提交'
  if (category === 'codeupMergeRequest') return '合并请求'
  if (category === 'ChangeRequest') return '变更单'
  return category || '资源'
}

function applyTheme(theme) {
  if (theme === 'dark' || theme === 'light') {
    document.documentElement.dataset.theme = theme
  }
}

function currentUserLabel() {
  const user = state.account?.user
  if (!user) return ''
  return user.name || user.username || user.id || ''
}

function selectedProjectName() {
  if (state.projectId === 'all') return '全部项目'
  const found = state.projects.find(project => project.id === state.projectId)
  return found?.name || state.projectId
}

async function callTool(name, args = {}, options) {
  const result = await app.callServerTool({ name, arguments: args }, options)
  if (result?.isError) {
    const message = (result.content || [])
      .map(item => item && item.type === 'text' ? item.text : '')
      .filter(Boolean)
      .join('\n')
    throw new Error(message || `工具 ${name} 调用失败。`)
  }
  if (result?.structuredContent && typeof result.structuredContent === 'object') {
    return result.structuredContent
  }
  const text = (result?.content || [])
    .map(item => item && item.type === 'text' ? item.text : '')
    .filter(Boolean)
    .join('\n')
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    return { text }
  }
}

function toast(message, isError = false) {
  state.toast = { message: String(message || ''), isError: Boolean(isError) }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    state.toast = null
    renderToast()
  }, isError ? 6500 : 3500)
  renderToast()
}

function renderToast() {
  if (!els.toast) return
  if (!state.toast) {
    els.toast.innerHTML = ''
    return
  }
  els.toast.innerHTML = `<div class="toast${state.toast.isError ? ' error' : ''}">${esc(state.toast.message)}</div>`
}

function shellHtml() {
  return `
    <header class="topbar">
      <div class="brand">
        <span class="brand-dot"></span>
        <div style="min-width:0">
          <div class="brand-title">云效 Codeup 工作台</div>
          <div class="brand-sub" id="brand-sub"></div>
        </div>
      </div>
      <div class="topbar-actions" id="topbar-actions"></div>
    </header>
    <nav class="tabs" id="tabs">
      <button class="tab" data-action="tab" data-view="items">工作项</button>
      <button class="tab" data-action="tab" data-view="repos">代码库</button>
      <button class="tab" data-action="tab" data-view="mrs">合并请求</button>
    </nav>
    <section class="view" id="view-items"></section>
    <section class="view" id="view-repos"></section>
    <section class="view" id="view-mrs"></section>
    <div id="modal-root"></div>
    <div id="toast-root"></div>
  `
}

function setupHtml() {
  if (state.connectionError) {
    return `<div class="empty"><h3>无法连接 ZCode 宿主</h3><p>${esc(state.connectionError)}</p></div>`
  }
  if (state.loadError) {
    return `
      <div class="empty">
        <h3>加载云效账号失败</h3>
        <p>${esc(state.loadError)}</p>
        <p>若是新会话首次打开，请先处理会话中的权限确认弹窗（或将会话权限模式切为 Full access / yolo）后再重试。</p>
        <div class="actions" style="justify-content:center">
          <button class="btn btn-primary" data-action="recheck-account">重试</button>
        </div>
      </div>
    `
  }
  if (state.loadingAccount) {
    return `<div class="loading"><span class="spinner"></span>正在读取云效账号…</div>`
  }
  return `
    <div class="empty">
      <h3>先配置云效访问令牌</h3>
      <p>请在 ZCode 的 <strong>设置 → 插件 → 云效 Codeup 工作台</strong> 中填写个人访问令牌（<code>access_token</code>）。</p>
      <p>令牌仅保存在 ZCode 插件配置中，不会显示在本面板里。</p>
      <div class="actions" style="justify-content:center">
        <button class="btn btn-primary" data-action="recheck-account">重新检查</button>
      </div>
    </div>
  `
}

function renderHeader() {
  if (!els.brandSub || !els.topbarActions) return
  const account = state.account
  if (state.connectionError) {
    els.brandSub.textContent = '连接失败'
  } else if (state.loadError) {
    els.brandSub.textContent = '加载失败'
  } else if (!account) {
    els.brandSub.textContent = '正在连接…'
  } else if (!account.configured) {
    els.brandSub.textContent = '未配置访问令牌'
  } else {
    const org = (account.organizations || []).find(item => item.id === state.orgId)
    const who = account.user?.name || account.user?.username || account.user?.id || ''
    els.brandSub.textContent = `${who}${org ? ` · ${org.name}` : ''}`
  }
  if (!account?.configured) {
    els.topbarActions.innerHTML = ''
    return
  }
  const options = (account.organizations || [])
    .map(org => `<option value="${esc(org.id)}"${org.id === state.orgId ? ' selected' : ''}>${esc(org.name || org.id)}</option>`)
    .join('')
  els.topbarActions.innerHTML = `
    <select class="select input-sm" id="org-select" title="切换云效组织">${options}</select>
    <button class="btn btn-sm" data-action="refresh">刷新</button>
  `
}

function renderTabs() {
  if (!els.tabs) return
  for (const tab of els.tabs.querySelectorAll('.tab')) {
    tab.classList.toggle('active', tab.dataset.view === state.view)
  }
  for (const view of ['items', 'repos', 'mrs']) {
    const section = document.getElementById(`view-${view}`)
    if (section) section.classList.toggle('active', view === state.view)
  }
}

function workItemListHtml() {
  if (state.loadingItems && state.items.length === 0) {
    return '<div class="loading"><span class="spinner"></span>正在加载工作项…</div>'
  }
  if (state.items.length === 0) {
    return '<div class="empty"><p>没有找到符合条件的工作项。</p><p class="small">可以切换项目、范围或关键词后重试。</p></div>'
  }
  const rows = state.items.map((item) => {
    const relations = (item.relations || [])
      .map(relation => relation === 'assigned' ? '<span class="badge accent">我负责</span>' : '<span class="badge">我参与</span>')
      .join('')
    const statusName = item.status?.displayName || item.status?.name || ''
    return `
      <div class="list-item${item.id === state.selectedId ? ' selected' : ''}" data-action="select-item" data-id="${esc(item.id)}">
        <div class="list-title">${esc(item.subject || item.title || item.id)}</div>
        <div class="list-meta">
          ${item.serialNumber ? `<span class="badge">${esc(item.serialNumber)}</span>` : ''}
          ${item.workitemType?.name ? `<span class="badge">${esc(item.workitemType.name)}</span>` : ''}
          ${statusName ? `<span class="badge ${statusBadgeClass(statusName)}">${esc(statusName)}</span>` : ''}
          ${relations}
          ${item.space?.name ? `<span>${esc(item.space.name)}</span>` : ''}
          ${item.assignedTo?.name ? `<span>${esc(item.assignedTo.name)}</span>` : ''}
          <span class="spacer"></span>
          <span>${esc(fmtTime(item.gmtModified))}</span>
        </div>
      </div>
    `
  }).join('')
  const more = state.hasMore
    ? `<div class="list-footer"><button class="btn btn-sm" data-action="load-more-items" ${state.loadingItems ? 'disabled' : ''}>${state.loadingItems ? '加载中…' : '加载更多'}</button></div>`
    : (state.truncated ? '<div class="list-footer muted small">结果数量达到安全上限，可能不完整。</div>' : '')
  return rows + more
}

function peopleNames(list) {
  return (Array.isArray(list) ? list : [])
    .map(person => person?.name || person?.id)
    .filter(Boolean)
    .join('、')
}

function selectedPeopleList(modal, field) {
  const value = modal?.selections?.[field]
  if (Array.isArray(value)) return value.filter(person => person && person.userId)
  return value && value.userId ? [value] : []
}

function peoplePickerHtml(modal, field, { id, multiple = false, placeholder = '搜索姓名并选择' } = {}) {
  const selected = selectedPeopleList(modal, field)
  const hiddenValue = multiple ? selected.map(person => person.userId).join(',') : (selected[0]?.userId || '')
  const displayValue = multiple ? '' : (selected[0]?.userName || '')
  const chips = multiple
    ? selected.map(person => `<span class="picker-chip" data-user-id="${esc(person.userId)}"><span>${esc(person.userName || person.userId)}</span><button type="button" class="picker-chip-remove" data-field="${esc(field)}" data-user-id="${esc(person.userId)}" title="移除">×</button></span>`).join('')
    : ''
  return `
    <div class="people-picker" data-people-picker="true" data-field="${esc(field)}" data-multiple="${multiple ? 'true' : 'false'}">
      ${multiple ? `<div class="picker-chips" data-chips="${esc(field)}">${chips}</div>` : ''}
      <input class="input picker-input" id="${esc(id)}" type="text" autocomplete="off" value="${esc(displayValue)}" placeholder="${esc(placeholder)}" />
      <input type="hidden" name="${esc(field)}" value="${esc(hiddenValue)}" />
      <div class="picker-menu" hidden></div>
    </div>
  `
}

function pickerMembersForModal(modal) {
  const members = Array.isArray(modal?.members) ? [...modal.members] : []
  const seen = new Set(members.map(member => member.userId))
  const addPerson = (person) => {
    if (!person || !person.userId || seen.has(person.userId)) return
    members.push({ userId: person.userId, userName: person.userName || person.userId, roleName: '' })
    seen.add(person.userId)
  }
  for (const field of ['assignedTo', 'participants', 'trackers']) {
    for (const person of selectedPeopleList(modal, field)) addPerson(person)
  }
  for (const field of Object.keys(modal?.selections || {})) {
    if (['assignedTo', 'participants', 'trackers'].includes(field)) continue
    for (const person of selectedPeopleList(modal, field)) addPerson(person)
  }
  return members
}

function initCustomFieldPeopleSelections(modal) {
  if (!modal || !modal.item) return
  if (!modal.selections || typeof modal.selections !== 'object') modal.selections = {}
  const fields = Array.isArray(modal.fields) ? modal.fields : []
  for (const field of customFieldValuesOf(modal.item)) {
    const fieldId = String(field.fieldId)
    const key = `cf_${fieldId}`
    const cfg = resolveCustomFieldConfig(fields, fieldId, field.fieldName)
    const format = customFieldFormat(cfg, field, fieldId)
    if (format !== 'user' && format !== 'multiUser') continue
    if (Object.prototype.hasOwnProperty.call(modal.selections, key)) continue
    const people = (Array.isArray(field.values) ? field.values : [])
      .map(entry => ({
        userId: String(entry?.identifier || entry?.displayValue || '').trim(),
        userName: String(entry?.displayValue || entry?.identifier || '').trim(),
      }))
      .filter(person => person.userId)
    modal.selections[key] = format === 'multiUser' ? people : (people[0] || null)
  }
}

function customFieldControlHtml(modal, { fieldId, fieldName, id, value = '', displayValues = [] }) {
  const itemField = customFieldValuesOf(modal.item).find(field => String(field.fieldId) === String(fieldId)) || null
  const cfg = resolveCustomFieldConfig(modal.fields, fieldId, fieldName)
  const format = customFieldFormat(cfg, itemField, fieldId)
  const disabled = modal.submitting ? ' disabled' : ''
  const name = `cf_${fieldId}`
  const common = `id="${esc(id)}" name="${esc(name)}" data-custom-field="${esc(fieldId)}"${disabled}`
  if (format === 'list' || format === 'sprint' || format === 'version') {
    const options = customFieldOptions(cfg, value, displayValues)
    if (options.length > 0) {
      return `<select class="select" ${common}>${options.map(option => `<option value="${esc(option.value)}"${String(option.value) === String(value ?? '') ? ' selected' : ''}>${esc(option.label)}</option>`).join('')}</select>`
    }
    return `<input class="input" type="text" ${common} value="${esc(value ?? '')}" />`
  }
  if (format === 'multiList' || format === 'tag') {
    const current = Array.isArray(value)
      ? value.map(String)
      : (String(value ?? '').trim() ? String(value).split(',').map(entry => entry.trim()).filter(Boolean) : [])
    const options = customFieldOptions(cfg, current, displayValues)
    if (options.length > 0) {
      const selected = new Set(current)
      return `<select class="select" multiple size="${Math.min(Math.max(options.length, 2), 5)}" ${common} data-custom-multiple="true">${options.map(option => `<option value="${esc(option.value)}"${selected.has(String(option.value)) ? ' selected' : ''}>${esc(option.label)}</option>`).join('')}</select>`
    }
    return `<input class="input" type="text" ${common} data-custom-multiple="true" value="${esc(current.join(','))}" placeholder="多个值用逗号分隔" />`
  }
  if (format === 'date') return `<input class="input" type="date" ${common} value="${esc(value ?? '')}" />`
  if (format === 'dateTime') return `<input class="input" type="datetime-local" ${common} value="${esc(value ?? '')}" />`
  if (format === 'int' || format === 'float') {
    return `<input class="input" type="number" step="${format === 'float' ? 'any' : '1'}" ${common} value="${esc(value ?? '')}" />`
  }
  if (format === 'user') {
    return peoplePickerHtml(modal, name, { id, placeholder: '搜索姓名并选择' })
  }
  if (format === 'multiUser') {
    return peoplePickerHtml(modal, name, { id, multiple: true, placeholder: '搜索并添加成员' })
  }
  if (format === 'file' || format === 'cascading') {
    const text = displayValues.length ? displayValues.join('、') : (value ?? '')
    return `<div class="form-readonly">${esc(text || '—')}</div>`
  }
  if (format === 'text') return `<textarea class="textarea" rows="2" ${common}>${esc(value ?? '')}</textarea>`
  return `<input class="input" type="text" ${common} value="${esc(value ?? '')}" />`
}

function readCustomFieldFormValue(form, fieldId, format) {
  const key = `cf_${fieldId}`
  let control = null
  for (const element of form.elements) {
    if (element.name === key) {
      control = element
      break
    }
  }
  if (format === 'multiList' || format === 'tag') {
    if (control && control.tagName === 'SELECT' && control.multiple) {
      return [...control.selectedOptions].map(option => option.value).filter(Boolean)
    }
    return String(control?.value || '').split(/[,，]/).map(entry => entry.trim()).filter(Boolean)
  }
  if (format === 'multiUser') {
    return String(control?.value || '').split(',').map(entry => entry.trim()).filter(Boolean)
  }
  return String(control?.value || '').trim()
}

function syncPeoplePicker(container) {
  const modal = state.modal
  if (!modal || !container) return
  const field = container.dataset.field
  const multiple = container.dataset.multiple === 'true'
  const input = container.querySelector('.picker-input')
  const hidden = container.querySelector('input[type="hidden"]')
  const selected = selectedPeopleList(modal, field)
  if (multiple) {
    if (hidden) hidden.value = selected.map(person => person.userId).join(',')
    if (input) input.value = ''
    const chips = container.querySelector(`[data-chips="${field}"]`)
    if (chips) {
      chips.innerHTML = selected.map(person => `<span class="picker-chip" data-user-id="${esc(person.userId)}"><span>${esc(person.userName || person.userId)}</span><button type="button" class="picker-chip-remove" data-field="${esc(field)}" data-user-id="${esc(person.userId)}" title="移除">×</button></span>`).join('')
    }
    return
  }
  const person = selected[0] || null
  if (hidden) hidden.value = person?.userId || ''
  if (input && person) input.value = person.userName || person.userId
}

function renderPickerMenu(container, query = '') {
  const modal = state.modal
  if (!modal || !container) return
  const menu = container.querySelector('.picker-menu')
  if (!menu) return
  const field = container.dataset.field
  const multiple = container.dataset.multiple === 'true'
  const keyword = String(query || '').trim().toLowerCase()
  const selectedIds = new Set(selectedPeopleList(modal, field).map(person => person.userId))
  const members = pickerMembersForModal(modal)
    .filter(member => !(multiple && selectedIds.has(member.userId)))
    .filter((member) => {
      if (!keyword) return true
      return String(member.userName || '').toLowerCase().includes(keyword)
        || String(member.userId || '').toLowerCase().includes(keyword)
    })
  const options = members.slice(0, 100).map(member => `
    <button type="button" class="picker-option" data-user-id="${esc(member.userId)}" data-user-name="${esc(member.userName || member.userId)}">
      <span>${esc(member.userName || member.userId)}</span>
      ${member.roleName ? `<span class="muted small">${esc(member.roleName)}</span>` : ''}
    </button>
  `).join('')
  menu.innerHTML = options || '<div class="picker-empty">无匹配项目成员</div>'
  menu.hidden = false
}

function closePickerMenus() {
  document.querySelectorAll('.picker-menu').forEach((menu) => {
    menu.hidden = true
  })
}

function updateModalMembersHint(text) {
  const hint = document.getElementById('modal-members-hint')
  if (hint) hint.textContent = text || ''
}

async function loadModalMembers(modal) {
  const spaceId = modal.type === 'edit' ? modal.item?.space?.id : modal.spaceId
  if (!spaceId) {
    updateModalMembersHint('')
    return
  }
  if (!state.membersCache || typeof state.membersCache !== 'object') state.membersCache = {}
  if (Array.isArray(state.membersCache[spaceId])) {
    modal.members = state.membersCache[spaceId]
    updateModalMembersHint(`可选项目成员 ${modal.members.length} 人，输入姓名过滤`)
    return
  }
  modal.membersLoading = true
  updateModalMembersHint('正在加载项目成员…')
  try {
    const result = await callTool('codeup_list_project_members', { organizationId: state.orgId, spaceId })
    const items = Array.isArray(result.items) ? result.items : []
    state.membersCache[spaceId] = items
    if (state.modal !== modal) return
    modal.members = items
    modal.membersLoading = false
    updateModalMembersHint(`可选项目成员 ${items.length} 人，输入姓名过滤`)
  } catch (error) {
    if (state.modal !== modal) return
    modal.membersLoading = false
    modal.members = Array.isArray(modal.members) ? modal.members : []
    updateModalMembersHint(`加载项目成员失败：${error.message}（可直接输入用户 ID）`)
  }
}

function relationRepoInfo(record) {
  const direct = record?.repository || null
  const projectId = String(record?.projectId || '').trim()
  let repo = direct
  if (!repo && projectId) {
    const shortName = repoShortName({ fullName: projectId })
    const repos = Array.isArray(state.itemRepos) ? state.itemRepos : []
    repo = repos.find((candidate) => {
      const id = String(candidate?.id || '').trim()
      const full = String(candidate?.fullName || candidate?.pathWithNamespace || '').trim()
      const name = String(candidate?.name || '').trim()
      return (id && id === projectId)
        || (full && (full === projectId || projectId.endsWith(`/${full}`) || full.endsWith(`/${projectId}`)))
        || (name && name === shortName)
    }) || null
  }
  const label = repo
    ? repoShortName(repo)
    : (projectId ? repoShortName({ fullName: projectId }) : '未知代码库')
  const fullName = String(direct?.fullName || repo?.fullName || repo?.pathWithNamespace || projectId || '').trim()
  const webUrl = String(direct?.webUrl || repo?.webUrl || '').trim()
  return { label, fullName, webUrl }
}

function relationRecordCardHtml(record, { action = 'remove-relation', removed = false } = {}) {
  const repo = relationRepoInfo(record)
  const id = String(record.relationRecordId || record.id || '').trim()
  const target = String(record.businessId || id || '').trim()
  const recordUrl = String(record.url || '').trim()
  const openUrl = recordUrl || repo.webUrl
  const openLabel = recordUrl ? '打开' : '打开仓库'
  const repoHtml = repo.label
    ? `<span class="code-relation-repo" title="${esc(repo.fullName || repo.label)}">${esc(repo.label)}</span>`
    : '<span class="code-relation-repo muted">未知代码库</span>'
  const meta = [
    record.creator ? `<span>关联人：${esc(record.creator)}</span>` : '',
    record.gmtCreate ? `<span>${esc(fmtTime(record.gmtCreate))}</span>` : '',
    removed ? '<span>保存后解除</span>' : '',
  ].filter(Boolean).join('')
  const actionHtml = action === 'toggle-remove-relation'
    ? `<button type="button" class="btn btn-sm${removed ? '' : ' btn-danger'}" data-action="toggle-remove-relation" data-id="${esc(id)}" ${id ? '' : 'disabled'}>${removed ? '撤销' : '解除'}</button>`
    : `<button type="button" class="btn btn-sm btn-danger" data-action="remove-relation" data-id="${esc(id)}" ${id ? '' : 'disabled'}>解除</button>`
  return `
    <div class="code-relation-item${removed ? ' removed' : ''}">
      <div class="code-relation-main">
        <div class="code-relation-head">
          ${repoHtml}
          <span class="code-relation-target-group">
            <span class="badge accent">${esc(relationCategoryLabel(record.category))}</span>
            <span class="code-relation-target">${esc(target)}</span>
          </span>
        </div>
        ${record.title ? `<div class="code-relation-title">${esc(record.title)}</div>` : ''}
        ${meta ? `<div class="code-relation-meta">${meta}</div>` : ''}
      </div>
      <div class="code-relation-actions">
        ${openUrl ? `<button type="button" class="btn btn-sm" data-action="open-url" data-url="${esc(openUrl)}">${openLabel}</button>` : ''}
        ${actionHtml}
      </div>
    </div>
  `
}

function detailRelationsHtml() {
  if (state.relationsLoading) {
    return '<div class="loading"><span class="spinner"></span>正在加载关联代码…</div>'
  }
  if (state.relationsError) {
    return `<div class="form-error">加载关联代码失败：${esc(state.relationsError)}</div>`
  }
  if (state.relations.length === 0) {
    return '<div class="muted small">暂无关联代码资源，可在「编辑工作项」中添加分支、提交或合并请求关联。</div>'
  }
  return `<div class="code-relation-list">${state.relations.map(record => relationRecordCardHtml(record, { action: 'remove-relation' })).join('')}</div>`
}

function detailPaneHtml(id, contentHtml, headExtraHtml = '') {
  return `
    <div class="detail-pane"${id ? ` id="${esc(id)}"` : ''}>
      <div class="detail-pane-head">
        <button class="btn btn-sm" data-action="close-detail">← 返回列表</button>
        ${headExtraHtml}
      </div>
      <div class="detail-pane-body">${contentHtml}</div>
    </div>
  `
}

function workItemHeadActionsHtml() {
  const item = state.detail
  if (!item) return ''
  const webUrl = workitemWebUrl(item)
  return `
    <span class="spacer"></span>
    <button class="btn btn-primary btn-sm" data-action="start-workitem-task" ${state.loadingDetail ? 'disabled' : ''}>${isContinueStatus(item) ? '继续任务' : '开始任务'}</button>
    ${webUrl ? `<button class="btn btn-sm" data-action="open-url" data-url="${esc(webUrl)}">在云效中打开</button>` : ''}
    ${webUrl ? `<button class="btn btn-sm" data-action="copy" data-text="${esc(webUrl)}">复制地址</button>` : ''}
  `
}

function splitClass(detailOpen) {
  const animate = detailOpen && state.drawerOpening
  state.drawerOpening = false
  return `split${detailOpen ? ' detail-open' : ''}${animate ? ' detail-animate' : ''}`
}

function detailHtml() {
  if (!state.selectedId) {
    return '<div class="empty"><p>选择工作项查看详情。</p></div>'
  }
  if (state.loadingDetail && !state.detail) {
    return '<div class="loading"><span class="spinner"></span>正在加载工作项详情…</div>'
  }
  const item = state.detail
  if (!item) {
    return '<div class="empty"><p>无法加载工作项详情。</p></div>'
  }
  const statusName = item.status?.displayName || item.status?.name || ''
  const webUrl = workitemWebUrl(item)
  const labels = (item.labels || []).map(label => label.name).filter(Boolean)
  const meta = workItemMetaRows(item, fmtTime)
  return `
    <div class="detail-card">
      <h2 class="detail-title">${esc(item.subject || item.title || item.id)}</h2>
      <div class="list-meta">
        ${item.serialNumber ? `<span class="badge accent">${esc(item.serialNumber)}</span>` : ''}
        ${statusName ? `<span class="badge ${statusBadgeClass(statusName)}">${esc(statusName)}</span>` : ''}
        ${labels.map(label => `<span class="badge">${esc(label)}</span>`).join('')}
      </div>
      <div class="meta-grid">
        ${meta.map(([label, value]) => `<div class="meta-item"><div class="meta-label">${esc(label)}</div><div class="meta-value">${esc(value)}</div></div>`).join('')}
      </div>
      <div class="actions">
        <button class="btn btn-sm" data-action="open-edit" ${state.loadingDetail || state.relationsLoading ? 'disabled' : ''}>编辑工作项</button>
        <button class="btn btn-sm" data-action="reload-detail">刷新详情</button>
      </div>
    </div>
    <div class="detail-card">
      <h3 class="detail-section-title">描述</h3>
      <div class="description">${esc(item.description || '（无描述）')}</div>
    </div>
    <div class="detail-card">
      <h3 class="detail-section-title">关联代码资源${state.relations.length ? `（${state.relations.length}）` : ''}</h3>
      ${detailRelationsHtml()}
    </div>
  `
}

function renderItemsView() {
  if (!els.viewItems) return
  if (!state.account?.configured) {
    els.viewItems.innerHTML = setupHtml()
    return
  }
  const projectOptions = [
    `<option value="all"${state.projectId === 'all' ? ' selected' : ''}>全部项目</option>`,
    ...state.projects.map(project => `<option value="${esc(project.id)}"${project.id === state.projectId ? ' selected' : ''}>${esc(project.name || project.id)}</option>`),
  ].join('')
  const categoryOptions = [
    ['Req,Task,Bug', '全部类型（需求/任务/缺陷）'],
    ['Req', '需求'],
    ['Task', '任务'],
    ['Bug', '缺陷'],
  ].map(([value, label]) => `<option value="${value}"${state.category === value ? ' selected' : ''}>${label}</option>`).join('')
  const scopeButton = (value, label) => `<button class="${state.scope === value ? 'active' : ''}" data-action="set-scope" data-scope="${value}">${label}</button>`
  els.viewItems.innerHTML = `
    <div class="toolbar">
      <select class="select input-sm" id="project-select" title="筛选项目">${projectOptions}</select>
      <div class="segmented" title="工作项范围：与我有关（我负责或我参与）/ 全部工作项">
        ${scopeButton('related', '与我有关')}
        ${scopeButton('all', '全部')}
      </div>
      <select class="select input-sm" id="category-select" title="工作项类型">${categoryOptions}</select>
      <input class="input input-sm" id="keyword-input" style="width:170px" placeholder="搜索标题或编号" value="${esc(state.keyword)}" />
      <button class="btn btn-sm" data-action="search-items">查询</button>
      <span class="spacer"></span>
      <button class="btn btn-primary btn-sm" data-action="open-create">+ 新建工作项</button>
    </div>
    <div class="${splitClass(Boolean(state.selectedId))}">
      <div class="list-pane" id="item-list">${workItemListHtml()}</div>
      <div class="drawer-backdrop" data-action="close-detail"></div>
      ${detailPaneHtml('item-detail', detailHtml(), workItemHeadActionsHtml())}
    </div>
  `
}

function repoListHtml() {
  if (state.loadingRepos && state.repos.length === 0) {
    return '<div class="loading"><span class="spinner"></span>正在加载代码库…</div>'
  }
  if (state.repos.length === 0) {
    return '<div class="empty"><p>没有找到代码库。</p></div>'
  }
  return state.repos.map((repo) => `
    <div class="list-item${repo.id === state.selectedRepoId ? ' selected' : ''}" data-action="select-repo" data-id="${esc(repo.id)}">
      <div class="list-title">${esc(repoShortName(repo))}</div>
      <div class="list-meta">
        ${repo.visibility ? `<span class="badge">${esc(repo.visibility)}</span>` : ''}
        ${repo.defaultBranch ? `<span class="badge">${esc(repo.defaultBranch)}</span>` : ''}
        <span>${esc(repo.description || '')}</span>
        <span class="spacer"></span>
        <span>${esc(fmtTime(repo.gmtModified))}</span>
      </div>
    </div>
  `).join('')
}

function repoDetailHtml() {
  if (!state.selectedRepoId) {
    return '<div class="empty"><p>选择代码库查看详情。</p></div>'
  }
  const repo = state.repos.find(item => item.id === state.selectedRepoId)
  if (!repo) return '<div class="empty"><p>未找到所选代码库。</p></div>'
  const rows = [
    ['完整路径', repo.fullName || ''],
    ['ID', repo.id || ''],
    ['可见性', repo.visibility || ''],
    ['默认分支', repo.defaultBranch || ''],
    ['描述', repo.description || ''],
    ['HTTP 克隆地址', repo.httpUrl || ''],
    ['SSH 克隆地址', repo.sshUrl || ''],
    ['更新时间', fmtTime(repo.gmtModified)],
  ].filter(([, value]) => value !== '')
  return `
    <div class="detail-card">
      <h2 class="detail-title">${esc(repoShortName(repo))}</h2>
      <div class="meta-grid">
        ${rows.map(([label, value]) => `<div class="meta-item"><div class="meta-label">${esc(label)}</div><div class="meta-value">${label.includes('地址') ? `<span class="relation-id">${esc(value)}</span>` : esc(value)}</div></div>`).join('')}
      </div>
      <div class="actions">
        ${repo.webUrl ? `<button class="btn btn-sm" data-action="open-url" data-url="${esc(repo.webUrl)}">在云效中打开</button>` : ''}
        ${repo.httpUrl ? `<button class="btn btn-sm" data-action="copy" data-text="${esc(repo.httpUrl)}">复制 HTTP 地址</button>` : ''}
        <button class="btn btn-sm" data-action="repo-mrs" data-repo-id="${esc(repo.id)}">查看该仓库合并请求</button>
      </div>
    </div>
  `
}

function renderReposView() {
  if (!els.viewRepos) return
  if (!state.account?.configured) {
    els.viewRepos.innerHTML = setupHtml()
    return
  }
  els.viewRepos.innerHTML = `
    <div class="toolbar">
      <input class="input input-sm" id="repo-search" style="width:220px" placeholder="搜索代码库名称或路径" value="${esc(state.repoSearch)}" />
      <button class="btn btn-sm" data-action="search-repos">搜索</button>
      <span class="spacer"></span>
      <span class="muted small">第 ${state.repoPage} 页</span>
      <button class="btn btn-sm" data-action="repo-page" data-delta="-1" ${state.repoPage <= 1 ? 'disabled' : ''}>上一页</button>
      <button class="btn btn-sm" data-action="repo-page" data-delta="1" ${state.repoHasMore ? '' : 'disabled'}>下一页</button>
    </div>
    <div class="${splitClass(Boolean(state.selectedRepoId))}">
      <div class="list-pane">${repoListHtml()}</div>
      <div class="drawer-backdrop" data-action="close-detail"></div>
      ${detailPaneHtml('', repoDetailHtml())}
    </div>
  `
}

function mrListHtml() {
  if (state.loadingMrs && state.mrs.length === 0) {
    return '<div class="loading"><span class="spinner"></span>正在加载合并请求…</div>'
  }
  if (state.mrs.length === 0) {
    return '<div class="empty"><p>没有找到合并请求。</p></div>'
  }
  return state.mrs.map((item) => `
    <div class="list-item${item.id === state.selectedMrId ? ' selected' : ''}" data-action="select-mr" data-id="${esc(item.id)}">
      <div class="list-title">${esc(item.title || item.serialNumber || item.id)}</div>
      <div class="list-meta">
        <span class="badge">${esc(item.serialNumber || '')}</span>
        <span class="badge ${mrStateClass(item)}">${esc(mrStateLabel(item))}</span>
        ${item.repositoryName ? `<span>${esc(item.repositoryName)}</span>` : ''}
        ${item.author?.name ? `<span>${esc(item.author.name)}</span>` : ''}
        ${item.sourceBranch ? `<span>${esc(item.sourceBranch)} → ${esc(item.targetBranch || '')}</span>` : ''}
        <span class="spacer"></span>
        <span>${esc(fmtTime(item.gmtModified))}</span>
      </div>
    </div>
  `).join('')
}

function mrDetailHtml() {
  if (!state.selectedMrId) {
    return '<div class="empty"><p>选择合并请求查看详情。</p></div>'
  }
  const item = state.mrs.find(entry => entry.id === state.selectedMrId)
  if (!item) return '<div class="empty"><p>未找到所选合并请求。</p></div>'
  const reviewers = (item.reviewers || []).map(person => person.name || person.id).filter(Boolean).join('、')
  const rows = [
    ['代码库', item.repositoryName || item.repositoryId || ''],
    ['状态', mrStateLabel(item)],
    ['作者', item.author?.name || ''],
    ['评审人', reviewers || '—'],
    ['源分支', item.sourceBranch || ''],
    ['目标分支', item.targetBranch || ''],
    ['更新时间', fmtTime(item.gmtModified)],
  ].filter(([, value]) => value !== '')
  return `
    <div class="detail-card">
      <h2 class="detail-title">${esc(item.title || item.serialNumber || item.id)}</h2>
      <div class="list-meta">
        <span class="badge accent">${esc(item.serialNumber || '')}</span>
        <span class="badge ${mrStateClass(item)}">${esc(mrStateLabel(item))}</span>
      </div>
      <div class="meta-grid">
        ${rows.map(([label, value]) => `<div class="meta-item"><div class="meta-label">${esc(label)}</div><div class="meta-value">${esc(value)}</div></div>`).join('')}
      </div>
      <div class="actions">
        ${item.webUrl ? `<button class="btn btn-sm" data-action="open-url" data-url="${esc(item.webUrl)}">在云效中打开</button>` : ''}
      </div>
    </div>
    <div class="detail-card">
      <h3 class="detail-section-title">描述</h3>
      <div class="description">${esc(item.description || '（无描述）')}</div>
    </div>
  `
}

function renderMrsView() {
  if (!els.viewMrs) return
  if (!state.account?.configured) {
    els.viewMrs.innerHTML = setupHtml()
    return
  }
  const stateOptions = [
    ['all', '全部状态'],
    ['open', '开放中'],
    ['merged', '已合并'],
    ['closed', '已关闭'],
  ].map(([value, label]) => `<option value="${value}"${state.mrState === value ? ' selected' : ''}>${label}</option>`).join('')
  els.viewMrs.innerHTML = `
    <div class="toolbar">
      <select class="select input-sm" id="mr-state">${stateOptions}</select>
      <input class="input input-sm" id="mr-search" style="width:200px" placeholder="搜索合并请求标题" value="${esc(state.mrSearch)}" />
      <button class="btn btn-sm" data-action="search-mrs">搜索</button>
      <span class="spacer"></span>
      <span class="muted small">第 ${state.mrPage} 页</span>
      <button class="btn btn-sm" data-action="mr-page" data-delta="-1" ${state.mrPage <= 1 ? 'disabled' : ''}>上一页</button>
      <button class="btn btn-sm" data-action="mr-page" data-delta="1" ${state.mrHasMore ? '' : 'disabled'}>下一页</button>
      <button class="btn btn-primary btn-sm" data-action="open-mr-create">+ 新建合并请求</button>
    </div>
    <div class="${splitClass(Boolean(state.selectedMrId))}">
      <div class="list-pane">${mrListHtml()}</div>
      <div class="drawer-backdrop" data-action="close-detail"></div>
      ${detailPaneHtml('', mrDetailHtml())}
    </div>
  `
}

function modalErrorHtml() {
  if (!state.modal?.error) return ''
  return `<div class="form-error" id="modal-error">${esc(state.modal.error)}</div>`
}

function modalShell(title, bodyHtml, submitLabel, submitDisabled = false, animate = false, bodyClass = '') {
  return `
    <div class="modal-backdrop${animate ? ' modal-animate' : ''}" data-action="backdrop">
      <div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="modal-head">
          <h2>${esc(title)}</h2>
          <button type="button" class="modal-close" data-action="close-modal" aria-label="关闭" title="关闭">×</button>
        </div>
        <form id="modal-form" autocomplete="off" novalidate>
          <div class="modal-body${bodyClass ? ` ${bodyClass}` : ''}">
            ${bodyHtml}
            ${modalErrorHtml()}
          </div>
          <div class="modal-actions">
            <button type="button" class="btn" data-action="close-modal">取消</button>
            <button type="submit" class="btn btn-primary" ${submitDisabled ? 'disabled' : ''}>${esc(submitLabel)}</button>
          </div>
        </form>
      </div>
    </div>
  `
}

function repoSelectOptions(selectedValue, emptyLabel) {
  const options = state.repoOptions || []
  const empty = emptyLabel === null ? '' : `<option value="">${esc(emptyLabel || '请选择代码库')}</option>`
  return empty + options.map(repo => `<option value="${esc(repo.id)}"${String(repo.id) === String(selectedValue || '') ? ' selected' : ''}>${esc(repoShortName(repo))}</option>`).join('')
}

function projectSelectOptions(selectedValue) {
  return state.projects.map(project => `<option value="${esc(project.id)}"${project.id === selectedValue ? ' selected' : ''}>${esc(project.name || project.id)}</option>`).join('')
}

function renderModal() {
  if (!els.modalRoot) return
  const modal = state.modal
  if (!modal) {
    state.modalOpening = false
    els.modalRoot.innerHTML = ''
    return
  }
  const animate = state.modalOpening
  state.modalOpening = false
  const previousBody = animate ? null : els.modalRoot.querySelector('.modal-body')
  const previousScrollTop = previousBody ? previousBody.scrollTop : 0
  const setModalHtml = (html) => {
    els.modalRoot.innerHTML = html
    if (!previousBody) return
    const nextBody = els.modalRoot.querySelector('.modal-body')
    if (nextBody) nextBody.scrollTop = previousScrollTop
  }
  if (modal.type === 'create') {
    const typeOptions = (modal.types || []).map(type => `<option value="${esc(type.id)}"${type.id === modal.workitemTypeId ? ' selected' : ''}>${esc(type.name || type.id)}${type.defaultType ? '（默认）' : ''}</option>`).join('')
    const body = `
      <div class="form-grid">
        <div class="form-row">
          <label for="create-space">项目</label>
          <select class="select" id="create-space" name="spaceId" data-modal-field="spaceId" required>${projectSelectOptions(modal.spaceId)}</select>
        </div>
        <div class="form-row">
          <label for="create-category">工作项大类</label>
          <select class="select" id="create-category" name="category" data-modal-field="category">
            <option value="Req"${modal.category === 'Req' ? ' selected' : ''}>需求（Req）</option>
            <option value="Task"${modal.category === 'Task' ? ' selected' : ''}>任务（Task）</option>
            <option value="Bug"${modal.category === 'Bug' ? ' selected' : ''}>缺陷（Bug）</option>
          </select>
        </div>
        <div class="form-row">
          <label for="create-type">工作项类型</label>
          <select class="select" id="create-type" name="workitemTypeId" required ${modal.typesLoading ? 'disabled' : ''}>${modal.typesLoading ? '<option value="">加载中…</option>' : typeOptions || '<option value="">暂无可用类型</option>'}</select>
          <span class="hint" id="create-type-hint">${modal.typesLoading ? '正在读取项目工作项类型…' : ''}</span>
        </div>
        <div class="form-row">
          <label for="create-assignee">负责人（可选，输入过滤项目成员）</label>
          ${peoplePickerHtml(modal, 'assignedTo', {
            id: 'create-assignee',
            placeholder: currentUserLabel() ? `留空默认：${currentUserLabel()}` : '留空默认当前用户',
          })}
        </div>
        <div class="form-row">
          <label for="create-participants">参与人（可选，输入过滤项目成员）</label>
          ${peoplePickerHtml(modal, 'participants', {
            id: 'create-participants',
            multiple: true,
            placeholder: '搜索并添加参与人',
          })}
        </div>
        <div class="form-row">
          <label for="create-trackers">抄送（可选，输入过滤项目成员）</label>
          ${peoplePickerHtml(modal, 'trackers', {
            id: 'create-trackers',
            multiple: true,
            placeholder: '搜索并添加抄送人',
          })}
        </div>
        <div class="form-row full">
          <span class="hint" id="modal-members-hint"></span>
        </div>
        <div class="form-row full">
          <label for="create-subject">标题</label>
          <input class="input" id="create-subject" name="subject" placeholder="输入工作项标题" required />
        </div>
      </div>
      <div class="form-row form-row-grow">
        <label for="create-description">描述（Markdown）</label>
        <textarea class="textarea" id="create-description" name="description" placeholder="输入工作项描述"></textarea>
      </div>
      <div class="form-section">
        <div class="form-section-title">关联代码（可选，可关联多个仓库）</div>
        <div class="relation-list">${relationRowsHtml(modal, { placeholder: '不关联代码库' })}</div>
        <div class="actions" style="margin-top:8px">
          <button type="button" class="btn btn-sm" data-action="add-relation-row">＋ 添加代码关联</button>
        </div>
        <div class="hint" style="margin-top:6px">云效不支持直接把“仓库”作为外部资源关联；这里通过关联仓库下的分支、提交或合并请求建立工作项与仓库的关联。可添加多条关联多个仓库。</div>
      </div>
    `
    setModalHtml(modalShell('新建工作项', body, '创建', Boolean(modal.submitting || modal.typesLoading), animate, 'modal-body-fill'))
    return
  }
  if (modal.type === 'edit') {
    const item = modal.item || {}
    const statuses = modal.statuses || []
    const currentStatusId = item.status?.id || ''
    const options = statuses.map(status => `<option value="${esc(status.id)}"${status.id === currentStatusId ? ' selected' : ''}>${esc(status.displayName || status.name || status.id)}</option>`).join('')
    const plannedStart = plannedMetaEntry(item, isPlannedStartField, '计划开始时间')
    const plannedEnd = plannedMetaEntry(item, isPlannedEndField, '计划完成时间')
    const plannedStartId = resolvePlannedFieldId(item, modal.fields, isPlannedStartField, PLANNED_START_FALLBACK_ID)
    const plannedEndId = resolvePlannedFieldId(item, modal.fields, isPlannedEndField, PLANNED_END_FALLBACK_ID)
    const fieldHint = modal.fieldsLoading ? '正在读取字段配置…' : (modal.fieldsError || '')
    const customValues = modal.customValues || {}
    const readonlyFieldHtml = (label, value) => `<div class="form-row"><label>${esc(label)}</label><div class="form-readonly">${esc(value || '—')}</div></div>`
    const customFieldRows = detailCustomFields(item).map((field) => {
      const fieldId = String(field.fieldId)
      const label = fieldLabel(field) || fieldId
      return `<div class="form-row"><label for="edit-custom-${esc(fieldId)}">${esc(label)}</label>${customFieldControlHtml(modal, {
        fieldId,
        fieldName: field.fieldName,
        id: `edit-custom-${fieldId}`,
        value: customValues[fieldId] ?? '',
        displayValues: fieldDisplayValues(field),
      })}</div>`
    }).join('')
    const body = `
      <div class="form-grid">
        <div class="form-row full">
          <label for="edit-subject">标题</label>
          <input class="input" id="edit-subject" name="subject" value="${esc(item.subject || '')}" required />
        </div>
        <div class="form-row">
          <label for="edit-status">状态</label>
          <select class="select" id="edit-status" name="status" ${modal.statusesLoading ? 'disabled' : ''}>
            ${modal.statusesLoading ? '<option value="">加载中…</option>' : options || `<option value="${esc(currentStatusId)}">${esc(item.status?.displayName || item.status?.name || '当前状态')}</option>`}
          </select>
        </div>
        <div class="form-row">
          <label for="edit-assignee">负责人（输入过滤项目成员）</label>
          ${peoplePickerHtml(modal, 'assignedTo', {
            id: 'edit-assignee',
            placeholder: item.assignedTo?.name || '搜索姓名并选择',
          })}
        </div>
        ${readonlyFieldHtml('创建人', item.creator?.name || '')}
        <div class="form-row">
          <label for="edit-participants">参与人（输入过滤项目成员）</label>
          ${peoplePickerHtml(modal, 'participants', {
            id: 'edit-participants',
            multiple: true,
            placeholder: '搜索并添加参与人',
          })}
        </div>
        <div class="form-row">
          <label for="edit-trackers">抄送（输入过滤项目成员）</label>
          ${peoplePickerHtml(modal, 'trackers', {
            id: 'edit-trackers',
            multiple: true,
            placeholder: '搜索并添加抄送人',
          })}
        </div>
        ${readonlyFieldHtml('工作项类型', item.workitemType?.name || item.categoryId || '')}
        ${readonlyFieldHtml('所属项目', item.space?.name || '')}
        <div class="form-row">
          <label for="edit-custom-${esc(plannedStartId)}">${esc(plannedStart.label)}</label>
          ${customFieldControlHtml(modal, {
            fieldId: plannedStartId,
            fieldName: plannedStart.label,
            id: `edit-custom-${plannedStartId}`,
            value: customValues[plannedStartId] ?? '',
            displayValues: [],
          })}
        </div>
        <div class="form-row">
          <label for="edit-custom-${esc(plannedEndId)}">${esc(plannedEnd.label)}</label>
          ${customFieldControlHtml(modal, {
            fieldId: plannedEndId,
            fieldName: plannedEnd.label,
            id: `edit-custom-${plannedEndId}`,
            value: customValues[plannedEndId] ?? '',
            displayValues: [],
          })}
        </div>
        ${readonlyFieldHtml('更新时间', fmtTime(item.gmtModified) || '')}
        ${customFieldRows}
        ${fieldHint ? `<div class="form-row full"><span class="hint" id="modal-fields-hint">${esc(fieldHint)}</span></div>` : ''}
        <div class="form-row full">
          <span class="hint" id="modal-members-hint"></span>
        </div>
      </div>
      <div class="form-row form-row-grow">
        <label for="edit-description">描述（Markdown）</label>
        <textarea class="textarea" id="edit-description" name="description">${esc(item.description || '')}</textarea>
      </div>
      <div class="form-section">
        <div class="form-section-title">关联代码</div>
        <div class="hint" style="margin-bottom:6px">保存后生效：点击「解除」移除已有关联，或在下方添加新的分支、提交、合并请求关联。</div>
        ${existingRelationsHtml(modal)}
        <div class="relation-list" style="margin-top:10px">${relationRowsHtml(modal, { placeholder: '不关联代码库', allowEmpty: true })}</div>
        <div class="actions" style="margin-top:8px">
          <button type="button" class="btn btn-sm" data-action="add-relation-row">＋ 添加代码关联</button>
        </div>
      </div>
    `
    setModalHtml(modalShell('编辑工作项', body, '保存', Boolean(modal.submitting), animate, 'modal-body-fill'))
    return
  }
  if (modal.type === 'confirm-unlink') {
    const body = `
      <div class="form-grid">
        <div class="form-row full">
          <div>确认解除工作项「${esc(modal.workitemLabel || '')}」的这条代码关联吗？解除后该工作项将不再与该代码资源关联。</div>
        </div>
      </div>
    `
    setModalHtml(modalShell('解除代码关联', body, '解除关联', Boolean(modal.submitting), animate))
    return
  }
  if (modal.type === 'mr-create') {
    const body = `
      <div class="form-grid">
        <div class="form-row full">
          <label for="mr-repo">代码库</label>
          <select class="select" id="mr-repo" name="repositoryId" required>${repoSelectOptions('', '请选择代码库')}</select>
        </div>
        <div class="form-row full">
          <label for="mr-title">标题</label>
          <input class="input" id="mr-title" name="title" required placeholder="合并请求标题" />
        </div>
        <div class="form-row">
          <label for="mr-source">源分支</label>
          <input class="input" id="mr-source" name="sourceBranch" required placeholder="feature/xxx" />
        </div>
        <div class="form-row">
          <label for="mr-target">目标分支</label>
          <input class="input" id="mr-target" name="targetBranch" required placeholder="master" />
        </div>
        <div class="form-row full">
          <label for="mr-description">描述（可选）</label>
          <textarea class="textarea" id="mr-description" name="description"></textarea>
        </div>
        <div class="form-row">
          <label for="mr-workitems">关联工作项 ID（可选）</label>
          <input class="input" id="mr-workitems" name="workItemIds" placeholder="逗号分隔的工作项 ID" />
        </div>
        <div class="form-row">
          <label for="mr-reviewers">评审人用户 ID（可选）</label>
          <input class="input" id="mr-reviewers" name="reviewerUserIds" placeholder="逗号分隔的用户 ID" />
        </div>
      </div>
    `
    setModalHtml(modalShell('新建合并请求', body, '创建', Boolean(modal.submitting), animate))
    return
  }
  if (modal.type === 'task-dispatch') {
    const title = `${modal.kind === 'task-continue' ? '继续任务' : '开始任务'} · ${modal.workitemLabel}`
    const submitLabel = modal.submitting
      ? (modal.submitStage || '正在处理…')
      : '确认准备并派发'
    setModalHtml(modalShell(title, taskPromptPreviewHtml(modal), submitLabel, Boolean(modal.submitting), animate, 'modal-body-fill'))
  }
}

function render() {
  renderHeader()
  renderTabs()
  if (state.view === 'items') renderItemsView()
  else if (state.view === 'repos') renderReposView()
  else if (state.view === 'mrs') renderMrsView()
  renderModal()
  renderToast()
}

function applyHostTheme() {
  try {
    const context = app.getHostContext?.()
    if (context?.theme) applyTheme(context.theme)
  } catch {
    // ignore host context lookup failures
  }
}

async function loadAccount() {
  state.loadingAccount = true
  state.connectionError = ''
  state.loadError = ''
  render()
  try {
    const account = await callTool('codeup_get_account', {})
    state.account = account
    if (account?.configured) {
      state.orgs = account.organizations || []
      state.orgId = account.selectedOrganizationId || state.orgs[0]?.id || ''
      await loadProjects()
      await ensureRepoOptions().catch(() => {})
      await loadWorkItems()
    }
  } catch (error) {
    state.loadError = error?.message || String(error)
  } finally {
    state.loadingAccount = false
    render()
  }
}

async function loadProjects() {
  if (!state.orgId) {
    state.projects = []
    return
  }
  try {
    const result = await callTool('codeup_list_projects', { organizationId: state.orgId, pageSize: 200 })
    state.projects = result.projects || []
    if (state.projectId !== 'all' && !state.projects.some(project => project.id === state.projectId)) {
      state.projectId = 'all'
    }
  } catch (error) {
    toast(`加载项目失败：${error.message}`, true)
  }
}

async function loadWorkItems({ append = false } = {}) {
  if (!state.account?.configured) return
  state.loadingItems = true
  if (!append) {
    state.items = []
    state.cursor = null
    state.hasMore = false
  }
  render()
  try {
    const args = {
      organizationId: state.orgId,
      projectId: state.projectId,
      scope: state.scope,
      keyword: state.keyword,
      category: state.category,
      pageSize: 20,
    }
    if (append && state.cursor) args.cursor = state.cursor
    const result = await callTool('codeup_list_work_items', args)
    const incoming = result.items || []
    state.items = append ? [...state.items, ...incoming] : incoming
    state.cursor = result.nextCursor || null
    state.hasMore = Boolean(result.hasMore)
    state.truncated = Boolean(result.truncated)
  } catch (error) {
    toast(`加载工作项失败：${error.message}`, true)
  } finally {
    state.loadingItems = false
    render()
  }
}

function hasActiveDetail() {
  if (state.view === 'items') return Boolean(state.selectedId)
  if (state.view === 'repos') return Boolean(state.selectedRepoId)
  if (state.view === 'mrs') return Boolean(state.selectedMrId)
  return false
}

function closeActiveDetail() {
  if (state.view === 'items') {
    state.selectedId = ''
    state.detail = null
    state.relations = []
    state.relationsLoading = false
    state.relationsError = ''
    state.itemRepos = []
    state.loadingDetail = false
  } else if (state.view === 'repos') {
    state.selectedRepoId = ''
  } else if (state.view === 'mrs') {
    state.selectedMrId = ''
  }
  state.drawerOpening = false
  render()
}

async function selectItem(id) {
  state.drawerOpening = !state.selectedId && Boolean(id)
  state.selectedId = id
  state.detail = null
  state.relations = []
  state.relationsLoading = true
  state.relationsError = ''
  state.itemRepos = []
  state.loadingDetail = true
  render()
  let detail
  try {
    detail = await callTool('codeup_get_work_item', { workitemId: id, organizationId: state.orgId })
  } catch (error) {
    if (state.selectedId === id) {
      state.loadingDetail = false
      state.relationsLoading = false
      toast(`加载工作项详情失败：${error.message}`, true)
      render()
    }
    return
  }
  if (state.selectedId !== id) return
  state.detail = detail
  state.loadingDetail = false
  render()
  const [relationsResult, reposResult] = await Promise.allSettled([
    callTool('codeup_list_work_item_code_relations', { workitemId: id, organizationId: state.orgId }),
    callTool('codeup_get_work_item_repositories', { workitemId: id, organizationId: state.orgId }),
  ])
  if (state.selectedId !== id) return
  state.relationsLoading = false
  if (relationsResult.status === 'fulfilled') {
    state.relations = relationsResult.value.records || []
  } else {
    state.relationsError = relationsResult.reason?.message || '未知错误'
  }
  if (reposResult.status === 'fulfilled') {
    state.itemRepos = reposResult.value.repositories || []
  }
  render()
}

async function ensureRepoOptions(force = false) {
  if (state.repoOptions && !force) return state.repoOptions
  if (state.repoOptionsLoading) return state.repoOptions || []
  state.repoOptionsLoading = true
  try {
    const result = await callTool('codeup_list_repositories', {
      organizationId: state.orgId,
      page: 1,
      pageSize: 100,
    })
    state.repoOptions = result.items || []
  } catch (error) {
    toast(`加载代码库列表失败：${error.message}`, true)
    state.repoOptions = state.repoOptions || []
  } finally {
    state.repoOptionsLoading = false
  }
  return state.repoOptions
}

async function loadRepos(page = 1) {
  if (!state.account?.configured) return
  state.loadingRepos = true
  state.repoPage = page
  render()
  try {
    const result = await callTool('codeup_list_repositories', {
      organizationId: state.orgId,
      search: state.repoSearch,
      page,
      pageSize: 20,
    })
    state.repos = result.items || []
    state.repoHasMore = Boolean(result.hasMore)
    if (state.selectedRepoId && !state.repos.some(repo => repo.id === state.selectedRepoId)) {
      state.selectedRepoId = ''
    }
  } catch (error) {
    toast(`加载代码库失败：${error.message}`, true)
  } finally {
    state.loadingRepos = false
    render()
  }
}

async function loadMrs(page = 1) {
  if (!state.account?.configured) return
  state.loadingMrs = true
  state.mrPage = page
  render()
  try {
    const result = await callTool('codeup_list_merge_requests', {
      organizationId: state.orgId,
      repositoryId: state.mrRepoFilter || 'all',
      state: state.mrState,
      search: state.mrSearch,
      page,
      pageSize: 20,
    })
    state.mrs = result.items || []
    state.mrHasMore = Boolean(result.hasMore)
    if (state.selectedMrId && !state.mrs.some(item => item.id === state.selectedMrId)) {
      state.selectedMrId = ''
    }
  } catch (error) {
    toast(`加载合并请求失败：${error.message}`, true)
  } finally {
    state.loadingMrs = false
    render()
  }
}

async function loadModalTypes() {
  const modal = state.modal
  if (!modal || modal.type !== 'create') return
  if (!modal.spaceId) {
    modal.types = []
    modal.typesLoading = false
    modal.workitemTypeId = ''
    renderModal()
    return
  }
  modal.typesLoading = true
  modal.error = ''
  renderModal()
  try {
    const result = await callTool('codeup_list_workitem_types', {
      organizationId: state.orgId,
      spaceId: modal.spaceId,
      category: modal.category,
    })
    if (state.modal !== modal) return
    modal.types = result.items || []
    const preferred = modal.types.find(item => item.defaultType) || modal.types[0]
    modal.workitemTypeId = preferred?.id || ''
    modal.typesLoading = false
    const select = document.getElementById('create-type')
    if (select && state.modal === modal) {
      select.disabled = false
      select.innerHTML = modal.types.length
        ? modal.types.map(type => `<option value="${esc(type.id)}"${type.id === modal.workitemTypeId ? ' selected' : ''}>${esc(type.name || type.id)}${type.defaultType ? '（默认）' : ''}</option>`).join('')
        : '<option value="">暂无可用类型</option>'
      const hint = document.getElementById('create-type-hint')
      if (hint) hint.textContent = ''
      const submit = document.querySelector('#modal-form button[type="submit"]')
      if (submit) submit.disabled = Boolean(modal.submitting)
    } else {
      renderModal()
    }
  } catch (error) {
    if (state.modal !== modal) return
    modal.types = []
    modal.typesLoading = false
    modal.error = `加载工作项类型失败：${error.message}`
    renderModal()
  }
}

function openCreateModal() {
  const defaultSpace = state.projectId !== 'all'
    ? state.projectId
    : (state.projects[0]?.id || '')
  const hadRepoOptions = Boolean(state.repoOptions)
  state.modalOpening = true
  state.modal = {
    type: 'create',
    spaceId: defaultSpace,
    category: 'Task',
    workitemTypeId: '',
    types: [],
    typesLoading: true,
    selections: { assignedTo: null, participants: [], trackers: [] },
    members: [],
    membersLoading: false,
    relations: [createRelationEntry()],
    error: '',
    submitting: false,
  }
  renderModal()
  loadModalMembers(state.modal)
  ensureRepoOptions().then(() => {
    if (!hadRepoOptions && state.modal?.type === 'create') renderModal()
  })
  loadModalTypes()
}

function openEditModal() {
  const item = state.detail
  if (!item) return
  const toPerson = (person) => (person
    ? {
        userId: String(person.id || person.userId || '').trim(),
        userName: String(person.name || person.userName || person.id || '').trim(),
      }
    : null)
  const selections = {
    assignedTo: toPerson(item.assignedTo),
    participants: (item.participants || []).map(toPerson).filter(person => person && person.userId),
    trackers: (item.trackers || []).map(toPerson).filter(person => person && person.userId),
  }
  const hadRepoOptions = Boolean(state.repoOptions)
  const initialCustom = initialCustomValues(item, [])
  state.modalOpening = true
  state.modal = {
    type: 'edit',
    item,
    statuses: [],
    statusesLoading: true,
    fields: [],
    fieldsLoading: true,
    fieldsError: '',
    customValues: initialCustom,
    selections,
    initialSelectionIds: {
      assignedTo: selections.assignedTo?.userId || '',
      participants: selections.participants.map(person => person.userId),
      trackers: selections.trackers.map(person => person.userId),
    },
    members: [],
    membersLoading: false,
    existingRelations: (state.relations || []).map(record => ({ ...record })),
    removedRelationIds: [],
    relations: [],
    error: '',
    submitting: false,
  }
  initCustomFieldPeopleSelections(state.modal)
  renderModal()
  loadModalMembers(state.modal)
  loadModalFields(state.modal)
  ensureRepoOptions().then(() => {
    if (!hadRepoOptions && state.modal?.type === 'edit') {
      const preserved = captureModalFormValues()
      renderModal()
      restoreModalFormValues(preserved)
    }
  })
  const spaceId = item.space?.id || ''
  const workitemTypeId = item.workitemType?.id || ''
  callTool('codeup_get_workitem_workflow', { organizationId: state.orgId, spaceId, workitemTypeId })
    .then((result) => {
      if (state.modal?.type !== 'edit') return
      state.modal.statuses = result.statuses || []
      state.modal.statusesLoading = false
      const select = document.getElementById('edit-status')
      if (select) {
        const currentStatusId = item.status?.id || ''
        select.disabled = false
        select.innerHTML = state.modal.statuses.length
          ? state.modal.statuses.map(status => `<option value="${esc(status.id)}"${status.id === currentStatusId ? ' selected' : ''}>${esc(status.displayName || status.name || status.id)}</option>`).join('')
          : `<option value="${esc(currentStatusId)}">${esc(item.status?.displayName || item.status?.name || '当前状态')}</option>`
        if (state.modal.error) {
          const errorBox = document.getElementById('modal-error')
          if (errorBox) errorBox.remove()
        }
      } else {
        renderModal()
      }
    })
    .catch((error) => {
      if (state.modal?.type !== 'edit') return
      state.modal.statusesLoading = false
      state.modal.error = `加载工作流状态失败：${error.message}`
      renderModal()
    })
}

async function loadModalFields(modal) {
  const item = modal?.item || {}
  const spaceId = item.space?.id || ''
  const workitemTypeId = item.workitemType?.id || ''
  if (!spaceId || !workitemTypeId) {
    modal.fieldsLoading = false
    modal.fieldsError = '缺少项目或工作项类型，无法读取字段配置。'
    renderModal()
    return
  }
  try {
    const result = await callTool('codeup_get_workitem_fields', {
      organizationId: state.orgId,
      spaceId,
      workitemTypeId,
    })
    if (state.modal !== modal) return
    const preserved = captureModalFormValues()
    modal.fields = Array.isArray(result?.items) ? result.items : []
    modal.fieldsLoading = false
    modal.fieldsError = ''
    modal.customValues = initialCustomValues(item, modal.fields)
    initCustomFieldPeopleSelections(modal)
    renderModal()
    restoreModalFormValues(preserved)
  } catch (error) {
    if (state.modal !== modal) return
    modal.fieldsLoading = false
    modal.fieldsError = `读取工作项字段配置失败：${error?.message || error}`
    renderModal()
  }
}

function openMrCreateModal() {
  const hadRepoOptions = Boolean(state.repoOptions)
  state.modalOpening = true
  state.modal = { type: 'mr-create', error: '', submitting: false }
  renderModal()
  ensureRepoOptions().then(() => {
    if (!hadRepoOptions && state.modal?.type === 'mr-create') renderModal()
  })
}

function relationMissingHint(category) {
  if (category === 'codeupCommit') return '提交 SHA'
  if (category === 'codeupMergeRequest') return '合并请求局部 ID'
  return '分支名'
}

function isContinueStatus(item) {
  const name = String(item?.status?.displayName || item?.status?.name || '').toLowerCase()
  if (!name) return false
  return !/(待处理|待确认|新建|未开始|就绪|todo|new|to do)/.test(name)
}

function branchOptionsHtml(branches, selected = '') {
  const sorted = [...(branches || [])].sort((left, right) => {
    if (Boolean(left.defaultBranch) !== Boolean(right.defaultBranch)) return left.defaultBranch ? -1 : 1
    return String(left.name || '').localeCompare(String(right.name || ''))
  })
  return '<option value="">请选择分支</option>' + sorted.map(branch => (
    `<option value="${esc(branch.name)}"${branch.name === selected ? ' selected' : ''}>${esc(branch.name)}${branch.defaultBranch ? '（默认）' : ''}</option>`
  )).join('')
}

function createRelationEntry() {
  return {
    projectId: '',
    category: 'codeupBranch',
    identifier: '',
    title: '',
    url: '',
    branches: [],
    branchesLoading: false,
    branchesHasMore: false,
    branchError: '',
    branchRequestId: 0,
  }
}

function relationIdentifierControlHtml(entry, index) {
  const category = entry.category || 'codeupBranch'
  if (category === 'codeupBranch') {
    const options = entry.branchesLoading
      ? '<option value="">加载分支中…</option>'
      : branchOptionsHtml(entry.branches, entry.identifier || '')
    const errorHint = entry.branchError
      ? `<span class="hint" style="color:var(--cw-danger)">${esc(entry.branchError)}</span>`
      : ''
    const moreHint = entry.branchesHasMore ? '<span class="hint">仅显示前 100 个分支，请用工具按关键词搜索更多分支。</span>' : ''
    return `<select class="select" data-relation-field="identifier" data-relation-index="${index}" ${entry.branchesLoading ? 'disabled' : ''}>${options}</select>${errorHint}${moreHint}`
  }
  const hint = relationMissingHint(category)
  return `<input class="input" data-relation-field="identifier" data-relation-index="${index}" value="${esc(entry.identifier || '')}" placeholder="输入${hint}" />`
}

function existingRelationsHtml(modal) {
  const existing = Array.isArray(modal.existingRelations) ? modal.existingRelations : []
  const removed = new Set(modal.removedRelationIds || [])
  if (existing.length === 0) {
    return '<div class="muted small">当前没有已关联的代码资源。</div>'
  }
  return `<div class="code-relation-list">${existing.map((record) => relationRecordCardHtml(record, {
    action: 'toggle-remove-relation',
    removed: removed.has(String(record.relationRecordId || record.id || '')),
  })).join('')}</div>`
}

function relationRowsHtml(modal, { placeholder = '请选择代码库', allowEmpty = false } = {}) {
  const source = Array.isArray(modal.relations) ? modal.relations : []
  const entries = source.length || allowEmpty ? source : [createRelationEntry()]
  return entries.map((entry, index) => {
    const category = entry.category || 'codeupBranch'
    const categoryOptions = [
      ['codeupBranch', '分支'],
      ['codeupCommit', '提交'],
      ['codeupMergeRequest', '合并请求'],
    ].map(([value, label]) => `<option value="${value}"${category === value ? ' selected' : ''}>${label}</option>`).join('')
    return `
      <div class="relation-entry" data-relation-index="${index}">
        <div class="relation-entry-head">
          <span class="form-section-title">代码关联 ${index + 1}</span>
          ${entries.length > 1 || allowEmpty ? `<button type="button" class="btn btn-sm" data-action="remove-relation-row" data-index="${index}">移除</button>` : ''}
        </div>
        <div class="form-grid">
          <div class="form-row">
            <label>代码库</label>
            <select class="select" data-relation-field="projectId" data-relation-index="${index}">${repoSelectOptions(entry.projectId || '', placeholder)}</select>
          </div>
          <div class="form-row">
            <label>关联类型</label>
            <select class="select" data-relation-field="category" data-relation-index="${index}">${categoryOptions}</select>
          </div>
          <div class="form-row">
            <label data-relation-label="${index}">${esc(relationMissingHint(category))}</label>
            <div data-relation-identifier-wrap="${index}">${relationIdentifierControlHtml(entry, index)}</div>
          </div>
          <div class="form-row">
            <label>资源标题（可选）</label>
            <input class="input" data-relation-field="title" data-relation-index="${index}" value="${esc(entry.title || '')}" placeholder="例如：feat/login" />
          </div>
          <div class="form-row">
            <label>直达链接（可选）</label>
            <input class="input" data-relation-field="url" data-relation-index="${index}" value="${esc(entry.url || '')}" placeholder="https://codeup.aliyun.com/..." />
          </div>
        </div>
      </div>
    `
  }).join('')
}

function updateRelationIdentifier(modal, index) {
  const entry = modal.relations?.[index]
  if (!entry) return
  const wrap = document.querySelector(`[data-relation-identifier-wrap="${index}"]`)
  if (wrap) wrap.innerHTML = relationIdentifierControlHtml(entry, index)
  const label = document.querySelector(`[data-relation-label="${index}"]`)
  if (label) label.textContent = relationMissingHint(entry.category || 'codeupBranch')
}

async function loadRelationBranches(modal, index) {
  const entry = modal.relations?.[index]
  if (!entry) return
  if (!entry.projectId) {
    entry.branches = []
    entry.branchesHasMore = false
    entry.branchError = ''
    entry.branchesLoading = false
    updateRelationIdentifier(modal, index)
    return
  }
  const requestId = (entry.branchRequestId || 0) + 1
  entry.branchRequestId = requestId
  entry.branchesLoading = true
  entry.branchError = ''
  updateRelationIdentifier(modal, index)
  try {
    const result = await callTool('codeup_list_branches', {
      organizationId: state.orgId,
      repositoryId: entry.projectId,
      page: 1,
      pageSize: 100,
      sort: 'name_asc',
    })
    if (state.modal !== modal || modal.relations?.[index] !== entry || entry.branchRequestId !== requestId) return
    entry.branches = result.items || []
    entry.branchesHasMore = Boolean(result.hasMore)
    entry.branchesLoading = false
  } catch (error) {
    if (state.modal !== modal || modal.relations?.[index] !== entry || entry.branchRequestId !== requestId) return
    entry.branches = []
    entry.branchesHasMore = false
    entry.branchesLoading = false
    entry.branchError = `加载分支失败：${error.message}`
  }
  updateRelationIdentifier(modal, index)
}

function captureModalFormValues() {
  const form = document.getElementById('modal-form')
  if (!form) return {}
  const values = {}
  for (const element of form.elements) {
    if (!element.name || element.closest('.relation-entry')) continue
    if (element.type === 'checkbox' || element.type === 'radio') values[element.name] = element.checked
    else if (element.tagName === 'SELECT' && element.multiple) values[element.name] = [...element.selectedOptions].map(option => option.value)
    else values[element.name] = element.value
  }
  return values
}

function restoreModalFormValues(values) {
  const form = document.getElementById('modal-form')
  if (!form) return
  for (const element of form.elements) {
    if (!element.name || element.closest('.relation-entry')) continue
    if (!Object.prototype.hasOwnProperty.call(values, element.name)) continue
    const value = values[element.name]
    if (element.tagName === 'SELECT' && element.multiple) {
      const wanted = new Set((Array.isArray(value) ? value : [value]).map(entry => String(entry)))
      for (const option of element.options) option.selected = wanted.has(String(option.value))
    } else if (element.type === 'checkbox' || element.type === 'radio') {
      element.checked = Boolean(value)
    } else {
      element.value = value
    }
  }
}

function collectModalRelations(modal) {
  const failures = []
  const relations = []
  const entries = Array.isArray(modal.relations) ? modal.relations : []
  entries.forEach((entry, index) => {
    const position = `第 ${index + 1} 项`
    const projectId = String(entry.projectId || '').trim()
    const category = entry.category || 'codeupBranch'
    const identifier = String(entry.identifier || '').trim()
    const title = String(entry.title || '').trim()
    const url = String(entry.url || '').trim()
    if (!projectId && !identifier && !title && !url) return
    if (!projectId) failures.push(`${position}缺少 代码库`)
    if (!identifier) failures.push(`${position}缺少 ${relationMissingHint(category)}`)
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

function parseRepoIdsInput(textValue) {
  return String(textValue || '').split(/[\s,，;；]+/).map(item => item.trim()).filter(Boolean)
}

function selectedTaskRepoIds(modal) {
  const fromChecks = (modal.repositories || [])
    .filter(repo => repo.selected)
    .map(repo => String(repo.id || repo.path || ''))
    .filter(Boolean)
  return [...new Set([...fromChecks, ...parseRepoIdsInput(modal.manualRepoIds)])]
}

function buildTaskPreviewArgs(modal) {
  const args = {
    workitemId: modal.workitemId,
    organizationId: modal.organizationId,
    kind: modal.kind,
    variant: modal.variant,
    mode: modal.mode,
    suggestedBranch: modal.suggestedBranch || '',
  }
  if (!modal.repoSelectionInitialized) {
    const manualIds = parseRepoIdsInput(modal.manualRepoIds)
    if (manualIds.length) args.repositoryIds = manualIds
  } else {
    args.repositoryIds = selectedTaskRepoIds(modal)
  }
  if (modal.baseBranchManual || modal.baseBranch) args.baseBranch = modal.baseBranch
  if (modal.worktreeBranchManual || modal.worktreeBranch) args.worktreeBranch = modal.worktreeBranch
  if (modal.mode === 'integration') {
    if (modal.integrationRole) args.integrationRole = modal.integrationRole
    if (modal.featureSlug) args.featureSlug = modal.featureSlug
    if (modal.integrationBranch) args.integrationBranch = modal.integrationBranch
    if (modal.sliceId) args.sliceId = modal.sliceId
    if (modal.sliceBranch) args.sliceBranch = modal.sliceBranch
  }
  return args
}

function openTaskDispatchModal() {
  const item = state.detail
  if (!item) return
  const branchRel = (state.relations || []).find(record => record.category === 'codeupBranch')
  state.modalOpening = true
  state.modal = {
    type: 'task-dispatch',
    workitemId: item.id,
    subject: String(item.subject || '').trim(),
    workitemLabel: `${item.serialNumber || item.id} ${item.subject || ''}`.trim(),
    organizationId: state.orgId,
    kind: isContinueStatus(item) ? 'task-continue' : 'task-start',
    variant: 'dsh',
    mode: 'direct',
    delivery: 'new-session',
    sessionProjectName: 'agent-home',
    sessionModel: state.dispatchModelPrefs?.model || '',
    sessionReasoningLevel: state.dispatchModelPrefs?.level || '',
    sessionModelOptions: [],
    sessionModelOptionsLoading: false,
    sessionModelOptionsError: '',
    baseBranch: '',
    worktreeBranch: '',
    baseBranchManual: false,
    worktreeBranchManual: false,
    suggestedBranch: branchRel?.businessId || '',
    integrationRole: 'slice',
    featureSlug: '',
    integrationBranch: '',
    sliceId: '',
    sliceBranch: '',
    manualRepoIds: '',
    repositories: (state.itemRepos || []).map(repo => ({
      id: repo.id || '',
      name: repo.name || repo.fullName || repo.id || '',
      fullName: repo.fullName || repo.name || '',
      defaultBranch: repo.defaultBranch || '',
      branch: repo.branch || '',
      selected: true,
    })),
    repoSelectionInitialized: false,
    promptDraft: '',
    lastAutoPrompt: '',
    promptEdited: false,
    workspacePath: '',
    orderFile: '',
    workflowId: '',
    status: '',
    loadingPreview: false,
    previewRequestId: 0,
    skipWorkspace: false,
    allowPartialRepos: false,
    submitStage: '',
    error: '',
    submitting: false,
  }
  renderModal()
  refreshTaskPromptPreview(state.modal, { syncFields: true, rerender: true }).catch(() => {})
  loadSessionModelOptions(state.modal)
}

async function loadSessionModelOptions(modal) {
  if (!modal || modal.sessionModelOptionsLoading) return
  modal.sessionModelOptionsLoading = true
  modal.sessionModelOptionsError = ''
  if (state.modal === modal) renderModal()
  try {
    const result = await callTool('codeup_list_session_models', {}, { timeout: 30000 })
    modal.sessionModelOptions = Array.isArray(result?.models) ? result.models : []
  } catch (error) {
    modal.sessionModelOptions = []
    modal.sessionModelOptionsError = error?.message || '未知原因'
  } finally {
    modal.sessionModelOptionsLoading = false
    if (state.modal === modal && !modal.submitting) renderModal()
  }
}

function updateTaskPreviewDom(modal) {
  const textarea = document.getElementById('task-prompt-preview')
  if (textarea && document.activeElement !== textarea) textarea.value = modal.promptDraft
  const setInputValue = (id, value) => {
    const el = document.getElementById(id)
    if (el && document.activeElement !== el) el.value = value
  }
  if (!modal.baseBranchManual) setInputValue('task-base-branch', modal.baseBranch)
  if (!modal.worktreeBranchManual) setInputValue('task-worktree-branch', modal.worktreeBranch)
  setInputValue('task-feature-slug', modal.featureSlug)
  setInputValue('task-integration-branch', modal.integrationBranch)
  setInputValue('task-slice-id', modal.sliceId)
  setInputValue('task-slice-branch', modal.sliceBranch)
  const statusEl = document.getElementById('task-preview-status')
  if (statusEl) statusEl.textContent = modal.loadingPreview
    ? '正在根据最新参数生成提示词预览…'
    : `预览已更新（${modal.promptDraft.length} 字）`
  const workspaceEl = document.getElementById('task-workspace-path')
  if (workspaceEl) workspaceEl.textContent = modal.workspacePath || '（确认派发后按实际 worktree 结果写入）'
  const orderEl = document.getElementById('task-order-summary')
  if (orderEl) orderEl.textContent = modal.workflowId
    ? `${modal.workflowId} · 当前状态：${modal.status || '待派发'}`
    : '加载中…'
  const errEl = document.getElementById('task-preview-error')
  if (errEl) {
    errEl.textContent = modal.previewError || ''
    errEl.hidden = !modal.previewError
  }
}

async function refreshTaskPromptPreview(modal, { syncFields = false, forcePrompt = false, rerender = false } = {}) {
  if (!modal || modal.submitting) return
  const requestId = (modal.previewRequestId || 0) + 1
  modal.previewRequestId = requestId
  modal.loadingPreview = true
  modal.previewError = ''
  updateTaskPreviewDom(modal)
  try {
    const result = await callTool('codeup_render_task_prompt', buildTaskPreviewArgs(modal), { timeout: 120000 })
    if (state.modal !== modal || modal.previewRequestId !== requestId) return
    modal.loadingPreview = false
    modal.workflowId = result.workflowId || ''
    modal.orderFile = result.orderFile || ''
    modal.status = result.status || '待派发'
    modal.workspacePath = result.workspacePath || ''
    modal.lastAutoPrompt = result.renderedPrompt || ''
    if (syncFields) {
      modal.kind = result.kind || modal.kind
      modal.variant = result.variant || modal.variant
      modal.mode = result.mode || modal.mode
      modal.baseBranch = result.baseBranch || ''
      modal.worktreeBranch = result.worktreeBranch || ''
      modal.baseBranchManual = false
      modal.worktreeBranchManual = false
      const integration = result.integration || {}
      modal.integrationRole = integration.role || modal.integrationRole
      modal.featureSlug = integration.featureSlug || ''
      modal.integrationBranch = integration.integrationBranch || ''
      modal.sliceId = integration.sliceId || ''
      modal.sliceBranch = integration.sliceBranch || ''
    } else {
      if (!modal.baseBranchManual) modal.baseBranch = result.baseBranch || ''
      if (!modal.worktreeBranchManual) modal.worktreeBranch = result.worktreeBranch || ''
      const integration = result.integration || {}
      if (integration.role) modal.integrationRole = integration.role
      modal.featureSlug = integration.featureSlug || ''
      modal.integrationBranch = integration.integrationBranch || ''
      modal.sliceId = integration.sliceId || ''
      modal.sliceBranch = integration.sliceBranch || ''
    }
    const prevSelected = new Map((modal.repositories || []).map(repo => [String(repo.id || repo.path || ''), repo.selected]))
    if (Array.isArray(result.repositories)) {
      const nextRepos = result.repositories.map(repo => {
        const key = String(repo.id || repo.path || '')
        return { ...repo, selected: prevSelected.has(key) ? prevSelected.get(key) : repo.selected !== false }
      })
      const nextKeys = new Set(nextRepos.map(repo => String(repo.id || repo.path || '')))
      for (const oldRepo of (modal.repositories || [])) {
        const oldKey = String(oldRepo.id || oldRepo.path || '')
        if (oldKey && !nextKeys.has(oldKey)) nextRepos.push({ ...oldRepo, selected: false })
      }
      modal.repositories = nextRepos
    }
    modal.repoSelectionInitialized = true
    if (syncFields || forcePrompt || !modal.promptEdited) {
      modal.promptDraft = result.renderedPrompt || ''
      modal.promptEdited = false
    }
    if (rerender) renderModal()
    else updateTaskPreviewDom(modal)
  } catch (error) {
    if (state.modal !== modal || modal.previewRequestId !== requestId) return
    modal.loadingPreview = false
    modal.previewError = error?.message || String(error)
    if (rerender) renderModal()
    else updateTaskPreviewDom(modal)
  }
}

function scheduleTaskPreview(modal, delay = 400) {
  if (!modal || modal.submitting) return
  if (modal.previewTimer) clearTimeout(modal.previewTimer)
  modal.previewTimer = setTimeout(() => {
    if (state.modal !== modal) return
    refreshTaskPromptPreview(modal).catch(() => {})
  }, delay)
}

function taskPromptPreviewHtml(modal) {
  const repos = modal.repositories || []
  const integrationFields = modal.mode === 'integration' ? `
      <div class="form-section">
        <div class="form-section-title">Integration 协同参数</div>
        <div class="form-grid">
          <div class="form-row">
            <label for="task-integration-role">角色</label>
            <select class="select" id="task-integration-role" data-task-field="integrationRole">
              <option value="slice"${modal.integrationRole === 'slice' ? ' selected' : ''}>slice 切片任务</option>
              <option value="parent"${modal.integrationRole === 'parent' ? ' selected' : ''}>parent 主任务（总控）</option>
            </select>
          </div>
          <div class="form-row">
            <label for="task-feature-slug">Feature Slug</label>
            <input class="input" id="task-feature-slug" data-task-field="featureSlug" value="${esc(modal.featureSlug)}" placeholder="留空自动推导" />
          </div>
          <div class="form-row">
            <label for="task-integration-branch">Integration 分支</label>
            <input class="input" id="task-integration-branch" data-task-field="integrationBranch" value="${esc(modal.integrationBranch)}" placeholder="feat/slug" />
          </div>
          <div class="form-row">
            <label for="task-slice-id">Slice ID</label>
            <input class="input" id="task-slice-id" data-task-field="sliceId" value="${esc(modal.sliceId)}" placeholder="如 s1（主任务留空）" ${modal.integrationRole === 'parent' ? 'disabled' : ''} />
          </div>
          <div class="form-row full">
            <label for="task-slice-branch">Slice 分支</label>
            <input class="input" id="task-slice-branch" data-task-field="sliceBranch" value="${esc(modal.sliceBranch)}" placeholder="留空自动推导" ${modal.integrationRole === 'parent' ? 'disabled' : ''} />
          </div>
        </div>
      </div>` : ''
  const repoCheckboxes = repos.length
    ? repos.map(repo => {
      const key = esc(repo.id || repo.path || '')
      return `<label class="task-repo-option"><input type="checkbox" data-task-repo="${key}" ${repo.selected ? 'checked' : ''} /> <span>${esc(repo.fullName || repo.name || repo.id)}</span>${repo.defaultBranch ? `<span class="muted small">（默认分支 ${esc(repo.defaultBranch)}）</span>` : ''}</label>`
    }).join('')
    : '<div class="muted small">未自动查询到关联仓库，可在下方手动填写代码库 ID，或勾选「暂不准备工作区」。</div>'

  return `
      <div class="form-grid">
        <div class="form-row">
          <label for="task-kind">任务动作</label>
          <select class="select" id="task-kind" data-task-field="kind">
            <option value="task-start"${modal.kind === 'task-start' ? ' selected' : ''}>开始任务（task-start）</option>
            <option value="task-continue"${modal.kind === 'task-continue' ? ' selected' : ''}>继续任务（task-continue）</option>
          </select>
        </div>
        <div class="form-row">
          <label for="task-variant">规范变体</label>
          <select class="select" id="task-variant" data-task-field="variant">
            <option value="dsh"${modal.variant === 'dsh' ? ' selected' : ''}>dsh（独立 subagent 评审）</option>
            <option value="core"${modal.variant === 'core' ? ' selected' : ''}>core（会话内 /code-review）</option>
            <option value="bot"${modal.variant === 'bot' ? ' selected' : ''}>bot（独立 bot 评审）</option>
          </select>
        </div>
        <div class="form-row">
          <label for="task-mode">施工模式</label>
          <select class="select" id="task-mode" data-task-field="mode">
            <option value="direct"${modal.mode === 'direct' ? ' selected' : ''}>direct（单任务 worktree）</option>
            <option value="integration"${modal.mode === 'integration' ? ' selected' : ''}>integration（多切片协同）</option>
          </select>
        </div>
        <div class="form-row">
          <label for="task-delivery">派发方式</label>
          <select class="select" id="task-delivery" data-task-field="delivery">
            <option value="new-session"${modal.delivery === 'new-session' ? ' selected' : ''}>新建会话执行（CreateSession）</option>
            <option value="current-session"${modal.delivery === 'current-session' ? ' selected' : ''}>当前会话直接执行</option>
          </select>
        </div>
        <div class="form-row">
          <label for="task-session-project">目标会话项目（不存在自动创建）</label>
          <input class="input" id="task-session-project" data-task-field="sessionProjectName" value="${esc(modal.sessionProjectName)}" placeholder="agent-home" />
        </div>
        ${modal.delivery === 'new-session' ? renderSessionModelFields(modal) : ''}
        <div class="form-row">
          <label for="task-base-branch">基线分支</label>
          <input class="input" id="task-base-branch" data-task-field="baseBranch" value="${esc(modal.baseBranch)}" placeholder="origin/master" />
        </div>
        <div class="form-row">
          <label for="task-worktree-branch">任务分支（worktree）</label>
          <input class="input" id="task-worktree-branch" data-task-field="worktreeBranch" value="${esc(modal.worktreeBranch)}" placeholder="留空不建 worktree，直接在主仓切分支" />
        </div>
      </div>
      ${integrationFields}
      <div class="form-section">
        <div class="form-section-title">准备哪些代码库工作区</div>
        <div class="task-repo-list">${repoCheckboxes}</div>
        <div class="form-grid" style="margin-top:8px">
          <div class="form-row full">
            <label for="task-manual-repos">手动补充代码库 ID（可选，逗号或空格分隔）</label>
            <input class="input" id="task-manual-repos" data-task-field="manualRepoIds" value="${esc(modal.manualRepoIds)}" placeholder="如 1234567, org/repo-name" />
          </div>
        </div>
        <label class="task-check-line"><input type="checkbox" data-task-check="skipWorkspace" ${modal.skipWorkspace ? 'checked' : ''} /> 仅写入派工单与提示词文件，暂不克隆/准备 worktree</label>
        <label class="task-check-line"><input type="checkbox" data-task-check="allowPartialRepos" ${modal.allowPartialRepos ? 'checked' : ''} /> 允许部分代码库准备失败后继续派发</label>
      </div>
      <div class="task-meta-box">
        <div><strong>派工单：</strong><span id="task-order-summary">${esc(modal.workflowId ? `${modal.workflowId} · 当前状态：${modal.status || '待派发'}` : '加载中…')}</span></div>
        <div class="task-path-line"><strong>工作目录：</strong><span id="task-workspace-path">${esc(modal.workspacePath || '（确认派发后按实际 worktree 结果写入）')}</span></div>
      </div>
      <div class="form-row form-row-grow task-prompt-row">
        <div class="task-prompt-head">
          <label for="task-prompt-preview">任务提示词（可直接编辑；修改上方参数会重新生成）</label>
          <div class="actions">
            <span class="muted small" id="task-preview-status">${modal.loadingPreview ? '正在生成预览…' : ''}</span>
            <button type="button" class="btn btn-sm" data-action="refresh-task-prompt" ${modal.submitting || modal.loadingPreview ? 'disabled' : ''}>重新生成</button>
            <button type="button" class="btn btn-sm" data-action="copy-task-prompt">复制提示词</button>
          </div>
        </div>
        <textarea class="textarea task-prompt-textarea" id="task-prompt-preview" spellcheck="false" placeholder="正在生成提示词预览…">${esc(modal.promptDraft)}</textarea>
      </div>
      <div class="task-dispatch-note">确认后插件会先准备 worktree 并写入派工单，再发送消息（若宿主弹出二次确认框，确认即可）。选择「新建会话执行」时，当前会话仅作启动中转（调用 CreateSession 创建独立新会话、按云效任务标题重命名并 OpenSession 打开），任务由新会话自行读取提示词原文开工；新会话冷启动期间界面短暂停留在当前会话属正常现象。提示词与 DSH 同源，由 git-workflow-mcp 真源实时渲染。</div>
  `
}

function resolveCreateSessionModelArg(sessionModel, sessionReasoningLevel, modelOptions = []) {
  const raw = String(sessionModel || '').trim()
  if (!raw) return ''
  const base = raw.split('$')[0].trim()
  const selected = (modelOptions || []).find(m => m.id === base)
  const rawLevel = raw.includes('$') ? raw.slice(raw.indexOf('$') + 1).trim() : ''
  const level = String(sessionReasoningLevel || '').trim() || rawLevel || selected?.defaultReasoningLevel || ''
  return level ? `${base}$${level}` : base
}

function renderSessionModelFields(modal) {
  const manualMode = Boolean(modal.sessionModelOptionsError)
  const selectedModel = (modal.sessionModelOptions || []).find(m => m.id === modal.sessionModel)

  let modelControl
  if (manualMode) {
    modelControl = `<input class="input" id="task-session-model" data-task-field="sessionModel" value="${esc(modal.sessionModel)}" placeholder="留空用默认模型；或填 provider/model" ${modal.submitting ? 'disabled' : ''} />`
  } else {
    const knownIds = new Set(modal.sessionModelOptions.map(m => m.id))
    const extraOption = modal.sessionModel && !knownIds.has(modal.sessionModel)
      ? `<option value="${esc(modal.sessionModel)}" selected>${esc(modal.sessionModel)}（自定义）</option>`
      : ''
    const opts = modal.sessionModelOptions
      .map(m => `<option value="${esc(m.id)}"${modal.sessionModel === m.id ? ' selected' : ''}>${esc(m.id)}</option>`)
      .join('')
    modelControl = `<select class="select" id="task-session-model" data-task-field="sessionModel" ${modal.submitting || modal.sessionModelOptionsLoading ? 'disabled' : ''}>
      <option value="">默认模型（跟随 ZCode 配置）</option>${opts}${extraOption}
    </select>`
  }

  let levelControl
  if (!modal.sessionModel.trim()) {
    levelControl = '<select class="select" disabled><option>先选择具体模型后可指定思考等级</option></select>'
  } else if (manualMode || !selectedModel) {
    levelControl = `<input class="input" id="task-session-reasoning" data-task-field="sessionReasoningLevel" value="${esc(modal.sessionReasoningLevel)}" placeholder="留空默认/最高档；如 low、high、max" ${modal.submitting ? 'disabled' : ''} />`
  } else {
    const levels = Array.isArray(selectedModel.reasoningLevels) ? selectedModel.reasoningLevels : []
    const extraLevel = modal.sessionReasoningLevel && !levels.includes(modal.sessionReasoningLevel)
      ? `<option value="${esc(modal.sessionReasoningLevel)}" selected>${esc(modal.sessionReasoningLevel)}</option>`
      : ''
    levelControl = `<select class="select" id="task-session-reasoning" data-task-field="sessionReasoningLevel" ${modal.submitting ? 'disabled' : ''}>
      <option value="">默认思考等级（${esc(selectedModel.defaultReasoningLevel || '模型最高档')}）</option>${levels.map(lv => `<option value="${esc(lv)}"${modal.sessionReasoningLevel === lv ? ' selected' : ''}>${esc(lv)}</option>`).join('')}${extraLevel}
    </select>`
  }

  const hint = modal.sessionModelOptionsLoading
    ? '正在读取本机可用模型列表…'
    : manualMode
      ? `未能自动读取模型列表（${esc(modal.sessionModelOptionsError)}），可手动填写模型 ID；重开面板或重启插件服务后可恢复下拉选择。`
      : '模型与思考等级仅对「新建会话执行」生效（作为 CreateSession 的 model 参数传入，格式 provider/model$level）。'

  return `
        <div class="form-row">
          <label for="task-session-model">新会话模型${modal.sessionModelOptionsLoading ? '（读取中…）' : ''}</label>
          ${modelControl}
        </div>
        <div class="form-row">
          <label for="task-session-reasoning">新会话思考等级</label>
          ${levelControl}
        </div>
        <div class="muted small" style="grid-column: 1 / -1; margin-top: -4px;">${hint}</div>
  `
}

async function sendTextToChat(textValue, timeoutMs = 300000) {
  if (typeof app.sendMessage !== 'function') throw new Error('当前宿主不支持发送消息（app.sendMessage 不可用）。')
  const result = await app.sendMessage({
    role: 'user',
    content: [{ type: 'text', text: textValue }],
  }, { timeout: timeoutMs })
  if (result?.isError) throw new Error('宿主拒绝了该消息')
  return true
}

async function submitTaskDispatch(modal) {
  if (modal.submitting) return
  modal.submitting = true
  modal.error = ''
  modal.submitStage = modal.skipWorkspace ? '正在写入派工单…' : '正在准备 worktree（首次克隆可能需几分钟）…'
  renderModal()
  let prepared = null
  try {
    const args = {
      ...buildTaskPreviewArgs(modal),
      skipWorkspace: Boolean(modal.skipWorkspace),
      allowPartialRepos: Boolean(modal.allowPartialRepos),
      ensureSessionProject: modal.delivery === 'new-session',
      sessionProjectName: (modal.sessionProjectName || '').trim() || 'agent-home',
      freshDetail: true,
    }
    if (modal.promptDraft && modal.promptDraft.trim()) args.customPrompt = modal.promptDraft
    prepared = await callTool('codeup_prepare_task_dispatch', args, { timeout: 10 * 60 * 1000 })
  } catch (error) {
    modal.submitting = false
    modal.submitStage = ''
    modal.error = `工作区/派工单准备失败：${error?.message || '未知错误'}`
    renderModal()
    return
  }
  if (state.modal !== modal) return

  modal.submitStage = modal.delivery === 'new-session'
    ? '工作区已就绪，正在发送新会话启动指令…'
    : '工作区已就绪，正在发送任务提示词…'
  renderModal()
  const modelParam = modal.delivery === 'new-session'
    ? resolveCreateSessionModelArg(modal.sessionModel, modal.sessionReasoningLevel, modal.sessionModelOptions)
    : ''
  const textToSend = modal.delivery === 'new-session'
    ? buildNewSessionDispatchMessage(prepared, (modal.sessionProjectName || '').trim() || 'agent-home', modal.subject, modelParam)
    : prepared.prompt
  try {
    await sendTextToChat(textToSend)
  } catch (error) {
    modal.submitting = false
    modal.submitStage = ''
    const cancelled = /cancel|取消/i.test(String(error?.message || error || ''))
    if (cancelled) {
      modal.error = `已在宿主确认框中取消发送。派工单 ${prepared.workflowId} 与 worktree 已准备好，可重新点击「确认准备并派发」发送。`
      renderModal()
      return
    }
    if (modal.delivery === 'new-session') {
      const copied = await copyText(prepared.prompt)
      modal.error = `无法发送到当前会话（${error?.message || '未知原因'}）${copied ? `。已复制「任务提示词原文」到剪贴板，请在目标项目（${(modal.sessionProjectName || '').trim() || 'agent-home'}）手动新建会话并粘贴执行` : `。提示词原文文件已写入：${prepared.promptFile}，请在目标项目新建会话中让其读取执行`}。`
      renderModal()
      return
    }
    const copied = await copyText(textToSend)
    modal.error = `无法直接发送到对话（${error?.message || '未知原因'}）${copied ? '。要发送的内容已复制到剪贴板，可粘贴到 ZCode 新会话中执行。' : `。派工单与提示词文件已写入：${prepared.promptFile}`}`
    renderModal()
    return
  }

  state.modal = null
  renderModal()
  if (state.selectedId) selectItem(state.selectedId).catch(() => {})
  const failedNote = (prepared.failedRepos || []).length
    ? `；注意有 ${prepared.failedRepos.length} 个仓库未成功准备（${prepared.failedRepos.map(item => item.name).join('、')}）`
    : ''
  toast(modal.delivery === 'new-session'
    ? `已写入派工单 ${prepared.workflowId} 并发起新会话派发（目标项目：${prepared.targetProject?.name || modal.sessionProjectName || 'agent-home'}）。当前会话仅调用 CreateSession 做启动中转（新会话冷启动约需数十秒，期间界面短暂停留在当前会话属正常），任务将在新会话执行${failedNote}。`
    : `已写入派工单 ${prepared.workflowId}，提示词已发送到当前 ZCode 对话${failedNote}。`, Boolean(prepared.failedRepos?.length))
}

async function submitModal(form) {
  const modal = state.modal
  if (!modal || modal.submitting) return
  const data = new FormData(form)
  const get = (key) => String(data.get(key) || '').trim()
  modal.error = ''

  if (modal.type === 'task-dispatch') {
    await submitTaskDispatch(modal)
    return
  }

  if (modal.type === 'create') {
    const spaceId = get('spaceId')
    const workitemTypeId = get('workitemTypeId')
    const subject = get('subject')
    const missing = []
    if (!spaceId) missing.push('项目（spaceId）')
    if (!workitemTypeId) missing.push('工作项类型（workitemTypeId）')
    if (!subject) missing.push('标题（subject）')
    const relationResult = collectModalRelations(modal)
    if (missing.length > 0 || relationResult.failures.length > 0) {
      const parts = []
      if (missing.length > 0) parts.push(`缺少：${missing.join('、')}`)
      if (relationResult.failures.length > 0) parts.push(`代码关联校验失败：${relationResult.failures.join('；')}`)
      modal.error = `${parts.join('；')}。请补充后再提交。`
      renderModal()
      return
    }
    const args = {
      organizationId: state.orgId,
      spaceId,
      workitemTypeId,
      subject,
      description: get('description'),
    }
    const assignedTo = get('assignedTo')
    if (assignedTo) args.assignedTo = assignedTo
    const participants = get('participants').split(',').map(item => item.trim()).filter(Boolean)
    if (participants.length) args.participants = participants
    const trackers = get('trackers').split(',').map(item => item.trim()).filter(Boolean)
    if (trackers.length) args.trackers = trackers
    if (relationResult.relations.length > 0) {
      args.codeRelations = relationResult.relations
    }
    modal.submitting = true
    renderModal()
    try {
      const result = await callTool('codeup_create_work_item', args)
      modal.submitting = false
      state.modal = null
      if (result.warning) toast(result.warning, true)
      else toast('工作项创建成功。')
      await loadWorkItems()
      const createdId = result.created?.id
      if (createdId) await selectItem(createdId)
    } catch (error) {
      modal.submitting = false
      modal.error = error.message
      renderModal()
    }
    return
  }

  if (modal.type === 'edit') {
    const item = modal.item
    const subject = get('subject')
    if (!subject) {
      modal.error = '缺少：标题（subject）。请补充后再保存。'
      renderModal()
      return
    }
    const relationResult = collectModalRelations(modal)
    if (relationResult.failures.length > 0) {
      modal.error = `代码关联校验失败：${relationResult.failures.join('；')}。请补齐后再保存。`
      renderModal()
      return
    }
    const args = {
      organizationId: state.orgId,
      workitemId: item.id,
      subject,
      description: get('description'),
    }
    const status = get('status')
    if (status && status !== (item.status?.id || '')) args.status = status
    const assignedTo = get('assignedTo')
    const initialIds = modal.initialSelectionIds || {}
    if (assignedTo && assignedTo !== (initialIds.assignedTo || '')) {
      args.assignedTo = assignedTo
    }
    const sameIds = (left, right) => left.length === right.length && left.every((value, index) => value === right[index])
    const participants = get('participants').split(',').map(item => item.trim()).filter(Boolean)
    if (!sameIds(participants, initialIds.participants || [])) {
      args.participants = participants
    }
    const trackers = get('trackers').split(',').map(item => item.trim()).filter(Boolean)
    if (!sameIds(trackers, initialIds.trackers || [])) {
      args.trackers = trackers
    }
    if (relationResult.relations.length > 0) {
      args.codeRelations = relationResult.relations
    }
    const removeRelationIds = (Array.isArray(modal.removedRelationIds) ? modal.removedRelationIds : []).filter(Boolean)
    if (removeRelationIds.length > 0) {
      args.removeRelationIds = removeRelationIds
    }
    const editableFieldIds = [
      resolvePlannedFieldId(item, modal.fields, isPlannedStartField, PLANNED_START_FALLBACK_ID),
      resolvePlannedFieldId(item, modal.fields, isPlannedEndField, PLANNED_END_FALLBACK_ID),
      ...detailCustomFields(item).map(field => String(field.fieldId)),
    ]
    const currentCustomValues = {}
    for (const fieldId of new Set(editableFieldIds.map(String))) {
      const itemField = customFieldValuesOf(item).find(field => String(field.fieldId) === fieldId) || null
      const cfg = resolveCustomFieldConfig(modal.fields, fieldId, itemField?.fieldName)
      const format = customFieldFormat(cfg, itemField, fieldId)
      currentCustomValues[fieldId] = readCustomFieldFormValue(form, fieldId, format)
    }
    const customFieldValues = collectCustomFieldChanges(item, modal.fields, currentCustomValues)
    if (Object.keys(customFieldValues).length > 0) {
      args.customFieldValues = customFieldValues
    }
    modal.submitting = true
    renderModal()
    try {
      const result = await callTool('codeup_update_work_item', args)
      modal.submitting = false
      state.modal = null
      if (result?.warning) toast(result.warning, true)
      else toast('工作项已更新。')
      await loadWorkItems()
      await selectItem(item.id)
    } catch (error) {
      modal.submitting = false
      modal.error = error.message
      renderModal()
    }
    return
  }

  if (modal.type === 'confirm-unlink') {
    modal.submitting = true
    renderModal()
    try {
      await callTool('codeup_update_work_item', {
        organizationId: state.orgId,
        workitemId: modal.workitemId,
        removeRelationIds: [modal.relationRecordId],
      })
      modal.submitting = false
      state.modal = null
      toast('代码关联已解除。')
      await selectItem(modal.workitemId)
    } catch (error) {
      modal.submitting = false
      modal.error = error.message
      renderModal()
    }
    return
  }

  if (modal.type === 'mr-create') {
    const repositoryId = get('repositoryId')
    const title = get('title')
    const sourceBranch = get('sourceBranch')
    const targetBranch = get('targetBranch')
    const missing = []
    if (!repositoryId) missing.push('代码库（repositoryId）')
    if (!title) missing.push('标题（title）')
    if (!sourceBranch) missing.push('源分支（sourceBranch）')
    if (!targetBranch) missing.push('目标分支（targetBranch）')
    if (missing.length > 0) {
      modal.error = `缺少：${missing.join('、')}。请补充后再创建。`
      renderModal()
      return
    }
    const args = {
      organizationId: state.orgId,
      repositoryId,
      title,
      sourceBranch,
      targetBranch,
      description: get('description'),
    }
    if (get('workItemIds')) args.workItemIds = get('workItemIds')
    const reviewers = get('reviewerUserIds').split(',').map(item => item.trim()).filter(Boolean)
    if (reviewers.length) args.reviewerUserIds = reviewers
    modal.submitting = true
    renderModal()
    try {
      await callTool('codeup_create_merge_request', args)
      modal.submitting = false
      state.modal = null
      toast('合并请求已创建。')
      state.view = 'mrs'
      await loadMrs(1)
    } catch (error) {
      modal.submitting = false
      modal.error = error.message
      renderModal()
    }
  }
}

async function handleAction(action, target) {
  switch (action) {
    case 'tab':
      state.view = target.dataset.view
      if (state.view === 'mrs' && state.mrRepoFilter) {
        state.mrRepoFilter = ''
        state.mrs = []
        state.selectedMrId = ''
      }
      render()
      if (state.view === 'repos' && state.repos.length === 0) await loadRepos(1)
      if (state.view === 'mrs' && state.mrs.length === 0) await loadMrs(1)
      return
    case 'refresh':
      await loadProjects()
      if (state.view === 'items') await loadWorkItems()
      else if (state.view === 'repos') await loadRepos(state.repoPage)
      else await loadMrs(state.mrPage)
      return
    case 'recheck-account':
      await loadAccount()
      return
    case 'set-scope':
      state.scope = target.dataset.scope
      await loadWorkItems()
      return
    case 'search-items': {
      const input = document.getElementById('keyword-input')
      state.keyword = input ? input.value.trim() : ''
      await loadWorkItems()
      return
    }
    case 'load-more-items':
      await loadWorkItems({ append: true })
      return
    case 'select-item':
      await selectItem(target.dataset.id)
      return
    case 'reload-detail':
      if (state.selectedId) await selectItem(state.selectedId)
      return
    case 'start-workitem-task': {
      if (!state.detail) return
      openTaskDispatchModal()
      return
    }
    case 'refresh-task-prompt': {
      const modal = state.modal
      if (!modal || modal.type !== 'task-dispatch' || modal.submitting) return
      modal.promptEdited = false
      await refreshTaskPromptPreview(modal, { forcePrompt: true, rerender: true })
      return
    }
    case 'copy-task-prompt': {
      const modal = state.modal
      if (!modal || modal.type !== 'task-dispatch') return
      const textarea = document.getElementById('task-prompt-preview')
      const textValue = textarea ? textarea.value : modal.promptDraft
      modal.promptDraft = textValue
      const copied = await copyText(textValue)
      toast(copied ? '提示词已复制到剪贴板。' : '复制失败，请手动选择文本复制。', !copied)
      return
    }
    case 'add-relation-row': {
      const modal = state.modal
      if (!modal || !['create', 'edit'].includes(modal.type)) return
      const preserved = captureModalFormValues()
      modal.relations = Array.isArray(modal.relations) ? [...modal.relations, createRelationEntry()] : [createRelationEntry()]
      renderModal()
      restoreModalFormValues(preserved)
      return
    }
    case 'remove-relation-row': {
      const modal = state.modal
      if (!modal || !Array.isArray(modal.relations)) return
      const index = Number(target.dataset.index)
      if (!Number.isInteger(index) || index < 0 || index >= modal.relations.length) return
      const preserved = captureModalFormValues()
      modal.relations.splice(index, 1)
      if (modal.relations.length === 0 && modal.type !== 'edit') modal.relations.push(createRelationEntry())
      renderModal()
      restoreModalFormValues(preserved)
      return
    }
    case 'toggle-remove-relation': {
      const modal = state.modal
      if (!modal || modal.type !== 'edit') return
      const id = String(target.dataset.id || '')
      if (!id) return
      const removed = Array.isArray(modal.removedRelationIds) ? [...modal.removedRelationIds] : []
      const at = removed.indexOf(id)
      if (at >= 0) removed.splice(at, 1)
      else removed.push(id)
      modal.removedRelationIds = removed
      const preserved = captureModalFormValues()
      renderModal()
      restoreModalFormValues(preserved)
      return
    }
    case 'open-create':
      openCreateModal()
      return
    case 'open-edit':
      openEditModal()
      return
    case 'close-modal':
      if (state.modal?.submitting) return
      state.modal = null
      renderModal()
      return
    case 'backdrop':
      if (eventTargetIsBackdrop(target) && !state.modal?.submitting) {
        state.modal = null
        renderModal()
      }
      return
    case 'select-repo':
      state.drawerOpening = !state.selectedRepoId && Boolean(target.dataset.id)
      state.selectedRepoId = target.dataset.id
      renderReposView()
      return
    case 'search-repos': {
      const input = document.getElementById('repo-search')
      state.repoSearch = input ? input.value.trim() : ''
      await loadRepos(1)
      return
    }
    case 'repo-page': {
      const delta = Number(target.dataset.delta || 0)
      await loadRepos(Math.max(1, state.repoPage + delta))
      return
    }
    case 'repo-mrs':
      state.mrRepoFilter = target.dataset.repoId || ''
      state.mrPage = 1
      state.selectedMrId = ''
      state.view = 'mrs'
      await loadMrs(1)
      return
    case 'select-mr':
      state.drawerOpening = !state.selectedMrId && Boolean(target.dataset.id)
      state.selectedMrId = target.dataset.id
      renderMrsView()
      return
    case 'close-detail':
      closeActiveDetail()
      return
    case 'search-mrs': {
      const input = document.getElementById('mr-search')
      state.mrSearch = input ? input.value.trim() : ''
      await loadMrs(1)
      return
    }
    case 'mr-page': {
      const delta = Number(target.dataset.delta || 0)
      await loadMrs(Math.max(1, state.mrPage + delta))
      return
    }
    case 'open-mr-create':
      openMrCreateModal()
      return
    case 'remove-relation': {
      const relationRecordId = target.dataset.id
      if (!state.selectedId || !relationRecordId) return
      state.modalOpening = true
      state.modal = {
        type: 'confirm-unlink',
        workitemId: state.selectedId,
        workitemLabel: state.detail?.subject || state.detail?.serialNumber || '',
        relationRecordId,
        error: '',
        submitting: false,
      }
      renderModal()
      return
    }
    case 'open-url': {
      const url = target.dataset.url
      if (!url) return
      try {
        // 通过插件工具在系统默认浏览器打开，避免 MCP App 的 ui/open-link
        // 在 ZCode 侧边栏场景下被路由到内置浏览器。
        await callTool('codeup_open_external', { url })
      } catch (error) {
        toast(`无法在系统默认浏览器中打开：${error?.message || '未知原因'}。可先使用「复制地址」手动打开。`, true)
      }
      return
    }
    case 'copy': {
      const value = target.dataset.text || ''
      if (!value) return
      const copied = await copyText(value)
      if (copied) toast('已复制到剪贴板。')
      else toast('复制失败，请手动选择文本复制。', true)
      return
    }
    default:
      return
  }
}

function eventTargetIsBackdrop(target) {
  return target.classList && target.classList.contains('modal-backdrop')
}

function bindEvents() {
  document.addEventListener('click', (event) => {
    const modalBackdrop = event.target && event.target.classList && event.target.classList.contains('modal-backdrop')
    if (modalBackdrop) {
      if (!state.modal?.submitting) {
        state.modal = null
        renderModal()
      }
      return
    }
    const pickerOption = event.target.closest('.picker-option')
    if (pickerOption) {
      const container = pickerOption.closest('.people-picker')
      const modal = state.modal
      if (container && modal) {
        const field = container.dataset.field
        const multiple = container.dataset.multiple === 'true'
        const person = {
          userId: pickerOption.dataset.userId || '',
          userName: pickerOption.dataset.userName || '',
        }
        if (person.userId) {
          if (multiple) {
            const list = selectedPeopleList(modal, field).slice()
            if (!list.some(item => item.userId === person.userId)) list.push(person)
            modal.selections[field] = list
            syncPeoplePicker(container)
            const input = container.querySelector('.picker-input')
            if (input) {
              input.value = ''
              input.focus()
            }
            renderPickerMenu(container, '')
          } else {
            modal.selections[field] = person
            syncPeoplePicker(container)
            closePickerMenus()
          }
        }
      }
      return
    }
    const chipRemove = event.target.closest('.picker-chip-remove')
    if (chipRemove) {
      const container = chipRemove.closest('.people-picker')
      const modal = state.modal
      if (container && modal) {
        const field = chipRemove.dataset.field || container.dataset.field
        const list = selectedPeopleList(modal, field).filter(item => item.userId !== chipRemove.dataset.userId)
        modal.selections[field] = list
        syncPeoplePicker(container)
        const input = container.querySelector('.picker-input')
        renderPickerMenu(container, input ? input.value : '')
      }
      return
    }
    if (!event.target.closest('.people-picker')) closePickerMenus()
    const target = event.target.closest('[data-action]')
    if (!target) return
    const action = target.dataset.action
    if (action === 'backdrop') return
    Promise.resolve(handleAction(action, target)).catch((error) => {
      toast(error?.message || String(error), true)
    })
  })

  document.addEventListener('input', (event) => {
    const target = event.target
    if (!target || !target.classList) return
    if (target.id === 'task-prompt-preview' && state.modal?.type === 'task-dispatch') {
      state.modal.promptDraft = target.value
      state.modal.promptEdited = target.value !== state.modal.lastAutoPrompt
      return
    }
    if (target.matches && target.matches('[data-task-field]') && state.modal?.type === 'task-dispatch') {
      const modal = state.modal
      const field = target.dataset.taskField
      if (target.type === 'checkbox' || target.tagName === 'SELECT') return
      modal[field] = target.value
      if (field === 'sessionProjectName' || field === 'sessionModel' || field === 'sessionReasoningLevel') return
      if (field === 'baseBranch') modal.baseBranchManual = true
      if (field === 'worktreeBranch') modal.worktreeBranchManual = true
      modal.promptEdited = false
      scheduleTaskPreview(modal)
      return
    }
    if (target.matches && target.matches('[data-relation-field]') && !target.matches('select[data-relation-field]')) {
      const index = Number(target.dataset.relationIndex)
      const field = target.dataset.relationField
      const entry = state.modal?.relations?.[index]
      if (entry) entry[field] = target.value
      return
    }
    if (!target.classList.contains('picker-input')) return
    const container = target.closest('.people-picker')
    const modal = state.modal
    if (!container || !modal) return
    const field = container.dataset.field
    const multiple = container.dataset.multiple === 'true'
    if (!multiple) {
      const selected = selectedPeopleList(modal, field)[0]
      if (!selected || selected.userName !== target.value) {
        modal.selections[field] = null
        const hidden = container.querySelector('input[type="hidden"]')
        if (hidden) hidden.value = target.value.trim()
      }
    }
    renderPickerMenu(container, target.value)
  })

  document.addEventListener('focusin', (event) => {
    const target = event.target
    if (!target || !target.classList || !target.classList.contains('picker-input')) return
    const container = target.closest('.people-picker')
    if (!container) return
    const multiple = container.dataset.multiple === 'true'
    renderPickerMenu(container, multiple ? target.value : '')
  })

  document.addEventListener('focusout', (event) => {
    const target = event.target
    if (!target || !target.classList || !target.classList.contains('picker-input')) return
    const container = target.closest('.people-picker')
    if (!container) return
    if (event.relatedTarget && container.contains(event.relatedTarget)) return
    setTimeout(() => {
      if (container.contains(document.activeElement)) return
      const menu = container.querySelector('.picker-menu')
      if (menu) menu.hidden = true
    }, 0)
  })

  document.addEventListener('change', (event) => {
    const target = event.target
    if (!target) return
    if (target.dataset && target.dataset.taskRepo !== undefined && state.modal?.type === 'task-dispatch') {
      const key = target.dataset.taskRepo
      const repo = (state.modal.repositories || []).find(item => String(item.id || item.path || '') === key)
      if (repo) repo.selected = target.checked
      state.modal.promptEdited = false
      scheduleTaskPreview(state.modal, 200)
      return
    }
    if (target.dataset && target.dataset.taskCheck && state.modal?.type === 'task-dispatch') {
      state.modal[target.dataset.taskCheck] = target.checked
      return
    }
    if (target.matches && target.matches('input[data-task-field]') && state.modal?.type === 'task-dispatch') {
      const modal = state.modal
      const field = target.dataset.taskField
      if (field === 'sessionModel' || field === 'sessionReasoningLevel') {
        modal[field] = target.value.trim()
        state.dispatchModelPrefs = { model: modal.sessionModel, level: modal.sessionReasoningLevel }
        if (field === 'sessionModel') renderModal()
        return
      }
    }
    if (target.matches && target.matches('select[data-task-field]') && state.modal?.type === 'task-dispatch') {
      const modal = state.modal
      const field = target.dataset.taskField
      modal[field] = target.value
      if (field === 'delivery') {
        renderModal()
        return
      }
      if (field === 'sessionModel') {
        modal.sessionReasoningLevel = ''
        state.dispatchModelPrefs = { model: modal.sessionModel, level: '' }
        renderModal()
        return
      }
      if (field === 'sessionReasoningLevel') {
        state.dispatchModelPrefs = { model: modal.sessionModel, level: modal.sessionReasoningLevel }
        return
      }
      if (field === 'mode') {
        modal.worktreeBranchManual = false
        modal.baseBranchManual = false
      }
      modal.promptEdited = false
      renderModal()
      refreshTaskPromptPreview(modal).catch(() => {})
      return
    }
    if (target.id === 'org-select') {
      state.orgId = target.value
      state.projectId = 'all'
      state.repoOptions = null
      state.membersCache = {}
      state.selectedId = ''
      state.detail = null
      state.selectedRepoId = ''
      state.selectedMrId = ''
      state.repos = []
      state.mrs = []
      loadProjects().then(() => {
        if (state.view === 'items') loadWorkItems()
        else if (state.view === 'repos') loadRepos(1)
        else loadMrs(1)
        renderHeader()
      })
      return
    }
    if (target.id === 'project-select') {
      state.projectId = target.value
      state.selectedId = ''
      state.detail = null
      loadWorkItems()
      return
    }
    if (target.id === 'category-select') {
      state.category = target.value
      state.selectedId = ''
      state.detail = null
      loadWorkItems()
      return
    }
    if (target.id === 'mr-state') {
      state.mrState = target.value
      state.selectedMrId = ''
      loadMrs(1)
      return
    }
    if (target.dataset.modalField === 'spaceId' && state.modal?.type === 'create') {
      state.modal.spaceId = target.value
      state.modal.workitemTypeId = ''
      state.modal.selections = { assignedTo: null, participants: [], trackers: [] }
      state.modal.members = []
      loadModalMembers(state.modal)
      loadModalTypes()
      return
    }
    if (target.dataset.modalField === 'category' && state.modal?.type === 'create') {
      state.modal.category = target.value
      state.modal.workitemTypeId = ''
      loadModalTypes()
      return
    }
    if (target.matches && target.matches('select[data-relation-field]') && state.modal?.relations) {
      const index = Number(target.dataset.relationIndex)
      const field = target.dataset.relationField
      const entry = state.modal.relations[index]
      if (!entry) return
      if (field === 'projectId') {
        entry.projectId = target.value
        entry.identifier = ''
        entry.branches = []
        entry.branchesHasMore = false
        entry.branchError = ''
        if ((entry.category || 'codeupBranch') === 'codeupBranch') loadRelationBranches(state.modal, index)
        else updateRelationIdentifier(state.modal, index)
        return
      }
      if (field === 'category') {
        entry.category = target.value
        entry.identifier = ''
        if ((entry.category || 'codeupBranch') === 'codeupBranch' && entry.projectId) {
          loadRelationBranches(state.modal, index)
        } else {
          updateRelationIdentifier(state.modal, index)
        }
        return
      }
      if (field === 'identifier') {
        entry.identifier = target.value
      }
      return
    }
  })

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state.modal && !state.modal.submitting) {
      state.modal = null
      renderModal()
      return
    }
    if (event.key === 'Escape' && !state.modal && hasActiveDetail() && window.matchMedia?.('(max-width: 720px)').matches) {
      closeActiveDetail()
      return
    }
    if (event.key !== 'Enter') return
    const target = event.target
    if (!target) return
    if (target.id === 'keyword-input') {
      event.preventDefault()
      state.keyword = target.value.trim()
      loadWorkItems()
    } else if (target.id === 'repo-search') {
      event.preventDefault()
      state.repoSearch = target.value.trim()
      loadRepos(1)
    } else if (target.id === 'mr-search') {
      event.preventDefault()
      state.mrSearch = target.value.trim()
      loadMrs(1)
    }
  })

  document.addEventListener('submit', (event) => {
    const form = event.target
    if (!form || form.id !== 'modal-form') return
    event.preventDefault()
    Promise.resolve(submitModal(form)).catch((error) => {
      if (state.modal) {
        state.modal.submitting = false
        state.modal.error = error?.message || String(error)
        renderModal()
      }
    })
  })
}

async function boot() {
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    document.documentElement.dataset.theme = 'dark'
  }
  document.getElementById('app').innerHTML = shellHtml()
  els.brandSub = document.getElementById('brand-sub')
  els.topbarActions = document.getElementById('topbar-actions')
  els.tabs = document.getElementById('tabs')
  els.viewItems = document.getElementById('view-items')
  els.viewRepos = document.getElementById('view-repos')
  els.viewMrs = document.getElementById('view-mrs')
  els.modalRoot = document.getElementById('modal-root')
  els.toast = document.getElementById('toast-root')
  bindEvents()
  render()
  try {
    app.onhostcontextchanged = (context) => {
      if (context?.theme) applyTheme(context.theme)
    }
    await app.connect()
    applyHostTheme()
    await loadAccount()
  } catch (error) {
    state.connectionError = error?.message || String(error)
    state.loadingAccount = false
    render()
  }
}

boot()
