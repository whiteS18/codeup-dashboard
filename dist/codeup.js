import { isCommitShaRef } from './clone-utils.js'
import { normalizeRichDescription } from './rich-text.js'

export const CODEUP_API_BASE_URL = 'https://openapi-rdc.aliyuncs.com'
const CATEGORY = 'Req,Task,Bug'
const PAGE_SIZE = 200
const DEFAULT_WORKITEM_PAGE_SIZE = 20
const MAX_WORKITEM_PAGE_SIZE = 200
// Safety guards for a pathological organization, far above a personal account's
// size. Normal accounts never reach them, so the "results may be incomplete"
// warning no longer appears for an ordinary all-projects scan.
const MAX_PROJECT_PAGES = 50
const MAX_WORKITEM_PAGES = 50
const SCOPES = new Set(['all', 'assigned', 'participant'])
const PR_STATES = new Set(['all', 'open', 'merged', 'closed'])

export class CodeupError extends Error {
  constructor(code, message, details = {}) {
    super(message)
    this.name = 'CodeupError'
    this.code = code
    this.details = details
  }
}

function asString(value) {
  if (typeof value === 'string') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

function required(value, name) {
  const result = asString(value).trim()
  if (!result) throw new CodeupError('bad-request', `缺少请求参数 ${name}。`)
  return result
}

function cleanToken(token) {
  const value = required(token, 'token')
  if (/[\r\n]/.test(value)) {
    throw new CodeupError('bad-request', '访问令牌格式无效。')
  }
  return value
}

function cleanScope(scope) {
  const value = asString(scope).trim() || 'all'
  if (!SCOPES.has(value)) {
    throw new CodeupError('bad-request', '工作项范围必须是 all、assigned 或 participant。')
  }
  return value
}

function cleanPrState(state) {
  const value = asString(state).trim().toLowerCase() || 'all'
  if (!PR_STATES.has(value)) {
    throw new CodeupError('bad-request', 'PR 状态必须是 all、open、merged 或 closed。')
  }
  return value
}

function parseCodeupPrId(value) {
  const raw = required(value, 'pullRequestId')
  const hashIndex = raw.lastIndexOf('#')
  if (hashIndex <= 0) {
    throw new CodeupError('bad-request', 'Codeup 合并请求标识无效。')
  }
  const repositoryId = raw.slice(0, hashIndex).trim()
  const localId = raw.slice(hashIndex + 1).trim()
  if (!repositoryId || !/^\d+$/.test(localId)) {
    throw new CodeupError('bad-request', 'Codeup 合并请求标识无效。')
  }
  return { repositoryId, localId }
}

function normalizeCodeupPrState(rawState) {
  const upper = asString(rawState).trim().toUpperCase()
  if (upper === 'MERGED') return 'merged'
  if (upper === 'CLOSED') return 'closed'
  return 'open'
}

function normalizeCodeupPrPerson(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const id = asString(value.userId ?? value.id ?? value.aliyunPk).trim()
  const name = asString(value.name || value.username).trim()
  if (!id && !name) return null
  const reviewStatus = asString(value.reviewOpinionStatus).trim()
  return reviewStatus
    ? { id: id || name, name: name || id, status: reviewStatus }
    : { id: id || name, name: name || id }
}

function normalizeChangeRequest(raw, organizationId = '', repoMap = null) {
  if (!raw || typeof raw !== 'object') return null
  const projectId = asString(raw.projectId ?? raw.targetProjectId ?? raw.sourceProjectId).trim()
  const localIdNum = Number(raw.localId)
  const localId = Number.isSafeInteger(localIdNum) && localIdNum > 0 ? localIdNum : null
  const id = projectId && localId !== null
    ? `${projectId}#${localId}`
    : asString(raw.id).trim()
  if (!id) return null
  const webUrl = asString(raw.webUrl || raw.detailUrl).trim()
  const matchedRepo = projectId && repoMap ? repoMap.get(projectId) : null
  const repositoryName = asString(raw.nameWithNamespace || raw.pathWithNamespace).trim()
    || matchedRepo?.fullName
    || extractCodeupRepoPathFromUrl(webUrl)
    || projectId
  const rawState = asString(raw.state || raw.status).trim()
  const state = normalizeCodeupPrState(rawState)
  const reviewers = Array.isArray(raw.reviewers)
    ? raw.reviewers.map(normalizeCodeupPrPerson).filter(Boolean)
    : []
  const assignees = Array.isArray(raw.assignees)
    ? raw.assignees.map(normalizeCodeupPrPerson).filter(Boolean)
    : []
  const commentsCount = Number.isInteger(raw.totalCommentCount) ? raw.totalCommentCount : null

  return {
    id,
    number: localId,
    serialNumber: localId !== null ? `!${localId}` : id,
    organizationId: asString(organizationId).trim(),
    repositoryId: projectId,
    repositoryName,
    title: asString(raw.title).trim() || (localId !== null ? `!${localId}` : id),
    description: asString(raw.description),
    formatType: 'MARKDOWN',
    state,
    rawState,
    draft: Boolean(raw.workInProgress),
    sourceBranch: asString(raw.sourceBranch).trim(),
    targetBranch: asString(raw.targetBranch).trim(),
    author: normalizeCodeupPrPerson(raw.author),
    reviewers,
    assignees,
    labels: labels(raw.labels),
    hasConflict: typeof raw.hasConflict === 'boolean' ? raw.hasConflict : null,
    commentsCount,
    commitsCount: null,
    additions: null,
    deletions: null,
    changedFiles: null,
    webUrl,
    gmtCreate: time(raw.createdAt ?? raw.gmtCreate),
    gmtModified: time(raw.updatedAt ?? raw.gmtModified ?? raw.createdAt),
    mergedAt: state === 'merged' ? time(raw.mergedAt ?? raw.updatedAt) : null,
  }
}

function cleanPageSize(pageSize) {
  if (pageSize === undefined || pageSize === null) return DEFAULT_WORKITEM_PAGE_SIZE
  const value = Number(pageSize)
  if (!Number.isInteger(value) || value < 1 || value > MAX_WORKITEM_PAGE_SIZE) {
    throw new CodeupError('bad-request', '分页大小无效。')
  }
  return value
}

function cleanCursor(cursor) {
  if (cursor === undefined || cursor === null) return null
  if (typeof cursor !== 'object' || Array.isArray(cursor)) {
    throw new CodeupError('bad-request', '分页游标无效。')
  }
  const projectIndex = Number(cursor.projectIndex)
  const page = Number(cursor.page)
  const offset = Number(cursor.offset)
  const anchorId = cursor.anchorId === undefined || cursor.anchorId === null ? '' : asString(cursor.anchorId)
  if (
    !Number.isInteger(projectIndex) || projectIndex < 0
    || !Number.isInteger(page) || page < 1
    || !Number.isInteger(offset) || offset < 0
    || anchorId.length > 200
  ) {
    throw new CodeupError('bad-request', '分页游标无效。')
  }
  return { projectIndex, page, offset, anchorId }
}

function person(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return { id: asString(value.id), name: asString(value.name) }
}

function people(value) {
  return Array.isArray(value) ? value.map(person).filter(Boolean) : []
}

function reference(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return { id: asString(value.id), name: asString(value.name) }
}

function status(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return {
    id: asString(value.id),
    name: asString(value.name),
    displayName: asString(value.displayName),
    nameEn: asString(value.nameEn),
  }
}

/** ISO 8601 and Unix milliseconds are both seen in Yunxiao responses. */
function time(value) {
  if (value === null || value === undefined || value === '') return null
  const normalized = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value
  if (typeof normalized !== 'number' && typeof normalized !== 'string') return null
  const date = new Date(normalized)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function header(response, name) {
  const headers = response?.headers
  if (!headers) return null
  if (typeof headers.get === 'function') {
    const value = headers.get(name)
    if (value !== null && value !== undefined && value !== '') return value
  }
  if (typeof headers === 'object') {
    const key = Object.keys(headers).find(item => item.toLowerCase() === name.toLowerCase())
    if (key) return headers[key]
  }
  return null
}

function positiveInteger(value) {
  const number = Number.parseInt(value, 10)
  return Number.isSafeInteger(number) && number >= 0 ? number : null
}

function hasNextPage(response, rows, page, perPage = PAGE_SIZE) {
  const totalPages = positiveInteger(header(response, 'x-total-pages'))
  if (totalPages !== null) return page < totalPages
  const total = positiveInteger(header(response, 'x-total'))
  if (total !== null) return page * perPage < total
  const nextPage = positiveInteger(header(response, 'x-next-page'))
  if (nextPage !== null) return nextPage > page
  return rows.length === perPage
}

function normalizeUser(value) {
  return {
    id: asString(value?.id),
    name: asString(value?.name),
    username: asString(value?.username),
    email: asString(value?.email),
    lastOrganization: asString(value?.lastOrganization),
  }
}

function normalizeOrganization(value) {
  return {
    id: asString(value?.id),
    name: asString(value?.name),
    description: asString(value?.description),
  }
}

function normalizeProject(value) {
  return {
    id: asString(value?.id),
    name: asString(value?.name),
    description: asString(value?.description),
    customCode: asString(value?.customCode),
    scope: asString(value?.scope),
    logicalStatus: asString(value?.logicalStatus),
    status: status(value?.status),
    gmtCreate: time(value?.gmtCreate),
    gmtModified: time(value?.gmtModified),
  }
}

function customFieldValues(value) {
  if (!Array.isArray(value)) return []
  return value.filter(field => field && typeof field === 'object').map((field) => {
    const rawValues = Array.isArray(field.values) ? field.values : []
    const values = rawValues.map((entry) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        return { identifier: '', displayValue: asString(entry) }
      }
      return {
        identifier: asString(entry.identifier),
        displayValue: asString(entry.displayValue) || asString(entry.identifier),
      }
    })
    const displayValues = values.map(entry => entry.displayValue).filter(Boolean)
    return {
      fieldId: asString(field.fieldId),
      fieldName: asString(field.fieldName),
      fieldFormat: asString(field.fieldFormat),
      values,
      displayValues,
      displayValue: displayValues.join(', '),
    }
  })
}

function labels(value) {
  if (!Array.isArray(value)) return []
  return value.filter(label => label && typeof label === 'object').map(label => ({
    id: asString(label.id),
    name: asString(label.name),
    color: asString(label.color),
  }))
}

function normalizeWorkitem(value, project) {
  const subject = asString(value?.subject)
  const normalizedDescription = normalizeRichDescription(value?.description, value?.formatType)
  return {
    id: asString(value?.id),
    subject,
    title: subject,
    description: normalizedDescription.description,
    formatType: normalizedDescription.formatType,
    categoryId: asString(value?.categoryId) || null,
    logicalStatus: asString(value?.logicalStatus) || null,
    serialNumber: asString(value?.serialNumber) || null,
    status: status(value?.status),
    statusStageId: asString(value?.statusStageId) || null,
    assignedTo: person(value?.assignedTo),
    participants: people(value?.participants),
    space: reference(value?.space) ?? (project ? { id: project.id, name: project.name } : null),
    workitemType: reference(value?.workitemType),
    creator: person(value?.creator),
    modifier: person(value?.modifier),
    verifier: person(value?.verifier),
    labels: labels(value?.labels),
    customFieldValues: customFieldValues(value?.customFieldValues),
    gmtCreate: time(value?.gmtCreate),
    gmtModified: time(value?.gmtModified),
    updateStatusAt: time(value?.updateStatusAt),
  }
}

function arrayBody(result) {
  if (!Array.isArray(result.data)) {
    throw new CodeupError('invalid-response', '云效返回的数据结构无效。')
  }
  return result.data
}

function objectBody(result) {
  if (!result.data || typeof result.data !== 'object' || Array.isArray(result.data)) {
    throw new CodeupError('invalid-response', '云效返回的数据结构无效。')
  }
  return result.data
}

function httpError(statusCode) {
  if (statusCode === 401 || statusCode === 403) {
    return new CodeupError('permission-denied', '云效认证或权限检查失败，请检查令牌和只读权限。', { status: statusCode })
  }
  if (statusCode === 404) {
    return new CodeupError('not-found', '未找到请求的云效资源。', { status: statusCode })
  }
  if (statusCode === 429) {
    return new CodeupError('rate-limited', '云效请求过于频繁，请稍后重试。', { status: statusCode })
  }
  return new CodeupError('http-error', `云效请求失败（HTTP ${statusCode || '未知'}）。`, { status: statusCode || 0 })
}

function extractRecordArray(data) {
  if (Array.isArray(data)) return data
  if (data && typeof data === 'object') {
    for (const key of ['result', 'records', 'items', 'data']) {
      if (Array.isArray(data[key])) return data[key]
    }
  }
  return []
}

function isGitCloneUrl(value) {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed || /[\s\r\n\0]/.test(trimmed) || trimmed.startsWith('-')) return false
  if (/^(https?|ssh):\/\/.+/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      return Boolean(parsed.hostname)
    } catch {
      return false
    }
  }
  return /^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+:[^\s]+$/.test(trimmed)
}

function isSshGitUrl(value) {
  const trimmed = asString(value).trim()
  return isGitCloneUrl(trimmed) && (/^ssh:\/\//i.test(trimmed) || /^[A-Za-z0-9._-]+@/.test(trimmed))
}

function isHttpGitUrl(value) {
  const trimmed = asString(value).trim()
  return isGitCloneUrl(trimmed) && /^https?:\/\//i.test(trimmed)
}

function normalizeCodeupHttpUrl(rawUrl) {
  const trimmed = asString(rawUrl).trim()
  if (!isHttpGitUrl(trimmed)) return ''
  try {
    const parsed = new URL(trimmed)
    if (!/codeup\.aliyun\.com$/i.test(parsed.hostname)) return trimmed
    const repoPath = extractCodeupRepoPathFromUrl(trimmed)
    return repoPath ? `${parsed.origin}/${repoPath}.git` : ''
  } catch {
    return ''
  }
}

function extractCodeupRepoPathFromUrl(rawUrl) {
  const trimmed = asString(rawUrl).trim()
  if (!trimmed || /[\s\r\n\0]/.test(trimmed)) return ''
  const scpMatch = /^git@codeup\.aliyun\.com:(.+?)(?:\.git)?\/?$/i.exec(trimmed)
  if (scpMatch) {
    const segments = scpMatch[1].split('/').filter(Boolean)
    return segments.length >= 2 ? segments.join('/') : ''
  }
  if (!/^https?:\/\//i.test(trimmed)) return ''
  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    return ''
  }
  if (!/codeup\.aliyun\.com$/i.test(parsed.hostname)) return ''
  const rawSegments = parsed.pathname.split('/').filter(Boolean)
  const stopTokens = new Set(['tree', 'blob', 'commit', 'commits', 'merge_request', 'merge_requests', 'pulls', 'branches', '-'])
  const segments = []
  for (const segment of rawSegments) {
    if (stopTokens.has(segment)) break
    segments.push(segment)
  }
  if (segments.length === 0) return ''
  segments[segments.length - 1] = segments[segments.length - 1].replace(/\.git$/i, '')
  if (segments.length < 2 || segments.some(s => !s || s === '.' || s === '..')) return ''
  return segments.join('/')
}

function sanitizeRepoDirName(value) {
  const raw = asString(value).trim().replace(/\.git$/i, '')
  if (!raw || raw === '.' || raw === '..') return ''
  if (/[\\/\0\r\n]/.test(raw) || raw.startsWith('-')) return ''
  return raw
}

function dirNameFromUrl(rawUrl) {
  const trimmed = asString(rawUrl).trim()
  if (!trimmed) return ''
  const scpMatch = /^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+:(.+)$/.exec(trimmed)
  if (scpMatch) {
    const last = scpMatch[1].split('/').filter(Boolean).pop()
    return sanitizeRepoDirName(last)
  }
  try {
    const parsed = new URL(trimmed)
    const last = parsed.pathname.split('/').filter(Boolean).pop()
    return sanitizeRepoDirName(last)
  } catch {
    return ''
  }
}

function splitFieldTokens(text) {
  const raw = asString(text).trim()
  if (!raw) return []
  return raw.split(/[\r\n,;，；]+/).map(item => item.trim()).filter(Boolean)
}

function normalizeCandidateToken(token, fallbackName = '') {
  const value = asString(token).trim()
  if (!value) return null
  if (/^\d+$/.test(value)) {
    return { repoId: value, repoPath: '', url: '', name: asString(fallbackName).trim() }
  }
  if (isGitCloneUrl(value) || /^https?:\/\//i.test(value)) {
    const repoPath = extractCodeupRepoPathFromUrl(value)
    return { repoId: '', repoPath, url: value, name: asString(fallbackName).trim() }
  }
  const pathSegments = value.split('/').filter(Boolean)
  if (pathSegments.length >= 2 && !/\s/.test(value) && !pathSegments.some(s => s === '.' || s === '..')) {
    return { repoId: '', repoPath: pathSegments.join('/').replace(/\.git$/i, ''), url: '', name: asString(fallbackName).trim() }
  }
  return { repoId: '', repoPath: '', url: '', name: value }
}

function branchFromExtRecord(record) {
  if (!record || typeof record !== 'object') return ''
  const explicit = asString(
    record.branchName ?? record.branch ?? record.localBranch ?? record.ref ?? record.sourceBranch,
  ).trim()
  if (explicit) return isCommitShaRef(explicit) ? '' : explicit
  const url = asString(record.url || record.extResourceUrl).trim()
  if (!url) return ''
  try {
    const segments = new URL(url).pathname.split('/').filter(Boolean)
    const treeIndex = segments.findIndex(segment => segment === 'tree')
    if (treeIndex < 0 || treeIndex + 1 >= segments.length) return ''
    const branch = segments.slice(treeIndex + 1)
      .map(segment => {
        try { return decodeURIComponent(segment) } catch { return segment }
      })
      .join('/')
    return isCommitShaRef(branch) ? '' : branch
  } catch {
    return ''
  }
}

function collectWorkitemRepoCandidates(rawWorkitem, extRecords) {
  const candidates = []

  for (const record of extRecords) {
    if (!record || typeof record !== 'object') continue
    const category = asString(record.category).trim().toLowerCase()
    const url = asString(record.url || record.extResourceUrl).trim()
    const repoId = asString(record.projectId || record.repositoryId || record.repoId).trim()
    const name = asString(record.projectName || record.repositoryName || record.repoName).trim()
    if (category === 'changerequest' && !repoId && !extractCodeupRepoPathFromUrl(url)) continue
    if (!repoId && !url) continue
    candidates.push({
      repoId,
      repoPath: extractCodeupRepoPathFromUrl(url),
      url,
      name,
      branch: branchFromExtRecord(record),
    })
  }

  for (const fieldKey of ['repositories', 'relatedRepositories', 'associatedCodes', 'associatedCodeSources']) {
    const list = rawWorkitem?.[fieldKey]
    if (!Array.isArray(list)) continue
    for (const entry of list) {
      if (typeof entry === 'string' || typeof entry === 'number') {
        const candidate = normalizeCandidateToken(asString(entry))
        if (candidate) candidates.push(candidate)
      } else if (entry && typeof entry === 'object') {
        const repoId = asString(entry.id || entry.repositoryId || entry.projectId || entry.repoId).trim()
        const url = asString(entry.httpUrlToRepo || entry.httpUrlToRepository || entry.sshUrlToRepo || entry.webUrl || entry.url).trim()
        const repoPath = asString(entry.pathWithNamespace).trim() || extractCodeupRepoPathFromUrl(url)
        const name = asString(entry.path || entry.name).trim()
        if (repoId || repoPath || url || name) {
          candidates.push({ repoId, repoPath, url, name, directRepo: entry })
        }
      }
    }
  }

  const fields = Array.isArray(rawWorkitem?.customFieldValues) ? rawWorkitem.customFieldValues : []
  for (const field of fields) {
    if (!field || typeof field !== 'object') continue
    const fieldName = asString(field.fieldName)
    const fieldId = asString(field.fieldId)
    if (!/(仓库|代码库|repositor|git\s*repo)/i.test(fieldName) && !/(repo|codeup)/i.test(fieldId)) continue
    const values = Array.isArray(field.values) ? field.values : []
    for (const entry of values) {
      if (typeof entry === 'string' || typeof entry === 'number') {
        for (const token of splitFieldTokens(asString(entry))) {
          const candidate = normalizeCandidateToken(token)
          if (candidate) candidates.push(candidate)
        }
        continue
      }
      if (!entry || typeof entry !== 'object') continue
      const identifier = asString(entry.identifier).trim()
      const displayValue = asString(entry.displayValue).trim()
      if (identifier && (/^\d+$/.test(identifier) || identifier.includes('/') || isGitCloneUrl(identifier))) {
        const candidate = normalizeCandidateToken(identifier, displayValue)
        if (candidate) candidates.push(candidate)
      } else if (displayValue) {
        for (const token of splitFieldTokens(displayValue)) {
          const candidate = normalizeCandidateToken(token)
          if (candidate) candidates.push(candidate)
        }
      } else if (identifier) {
        const candidate = normalizeCandidateToken(identifier)
        if (candidate) candidates.push(candidate)
      }
    }
  }

  return candidates
}

function normalizeVisibility(rawRepo) {
  const vis = asString(rawRepo?.visibility).trim().toLowerCase()
  if (vis === 'private' || vis === 'internal' || vis === 'public') return vis
  const rawLevel = rawRepo?.visibilityLevel
  if (rawLevel !== undefined && rawLevel !== null && rawLevel !== '') {
    const level = Number(rawLevel)
    if (level === 0) return 'private'
    if (level === 10) return 'internal'
    if (level === 20) return 'public'
  }
  return ''
}

function normalizeRepository(rawRepo, fallbackUrl = '', organizationId = '') {
  if (!rawRepo || typeof rawRepo !== 'object') {
    const httpUrl = normalizeCodeupHttpUrl(fallbackUrl)
    const sshUrl = isSshGitUrl(fallbackUrl) ? asString(fallbackUrl).trim() : ''
    const cloneUrl = httpUrl || sshUrl
    const path = dirNameFromUrl(cloneUrl || fallbackUrl)
    if (!cloneUrl || !path) return null
    const pathWithNamespace = extractCodeupRepoPathFromUrl(fallbackUrl)
    const owner = pathWithNamespace.includes('/') ? pathWithNamespace.split('/')[0] : ''
    return {
      id: '',
      organizationId: asString(organizationId).trim(),
      name: path,
      path,
      pathWithNamespace,
      fullName: pathWithNamespace || path,
      owner,
      description: '',
      visibility: '',
      archived: false,
      isFork: false,
      defaultBranch: '',
      language: '',
      starCount: null,
      forkCount: null,
      openIssuesCount: null,
      httpUrl,
      sshUrl,
      webUrl: /^https?:\/\//i.test(fallbackUrl) ? asString(fallbackUrl).trim() : '',
      gmtCreate: null,
      gmtModified: null,
    }
  }

  const pathWithNamespace = asString(rawRepo.pathWithNamespace).trim()
  let webUrl = asString(rawRepo.webUrl).trim()
  if (!webUrl && pathWithNamespace) {
    webUrl = `https://codeup.aliyun.com/${pathWithNamespace.replace(/^\/+|\/+$/g, '')}`
  }
  let httpUrl = asString(rawRepo.httpUrlToRepo).trim() || asString(rawRepo.httpUrlToRepository).trim()
  if (!httpUrl && webUrl) {
    const normalizedWeb = normalizeCodeupHttpUrl(webUrl)
    if (normalizedWeb) httpUrl = normalizedWeb
  }
  if (!httpUrl && pathWithNamespace) {
    httpUrl = `https://codeup.aliyun.com/${pathWithNamespace.replace(/^\/+|\/+$/g, '')}.git`
  }
  if (!httpUrl && fallbackUrl) {
    httpUrl = normalizeCodeupHttpUrl(fallbackUrl)
  }

  const sshUrl = asString(rawRepo.sshUrlToRepo).trim()
    || asString(rawRepo.sshUrlToRepository).trim()
    || (isSshGitUrl(fallbackUrl) ? asString(fallbackUrl).trim() : '')

  const path = sanitizeRepoDirName(rawRepo.path)
    || sanitizeRepoDirName(pathWithNamespace.split('/').pop())
    || dirNameFromUrl(httpUrl || sshUrl || webUrl || fallbackUrl)
    || sanitizeRepoDirName(rawRepo.name)

  if ((!httpUrl && !sshUrl) || !path) return null
  const name = asString(rawRepo.name).trim() || path
  const owner = asString(rawRepo.namespace?.path || rawRepo.namespace?.name).trim()
    || (pathWithNamespace.includes('/') ? pathWithNamespace.split('/')[0] : '')
  const starCount = Number.isInteger(rawRepo.starCount) ? rawRepo.starCount : null
  const forkCount = Number.isInteger(rawRepo.forksCount) ? rawRepo.forksCount : null
  const openIssuesCount = Number.isInteger(rawRepo.openIssuesCount) ? rawRepo.openIssuesCount : null
  return {
    id: asString(rawRepo.id).trim() || pathWithNamespace || path,
    organizationId: asString(organizationId).trim(),
    name,
    path,
    pathWithNamespace,
    fullName: pathWithNamespace || name,
    owner,
    description: asString(rawRepo.description).trim(),
    visibility: normalizeVisibility(rawRepo),
    archived: Boolean(rawRepo.archived),
    isFork: Boolean(rawRepo.forkedFromProject),
    defaultBranch: asString(rawRepo.defaultBranch).trim(),
    language: '',
    starCount,
    forkCount,
    openIssuesCount,
    httpUrl,
    sshUrl,
    webUrl,
    gmtCreate: time(rawRepo.createdAt ?? rawRepo.gmtCreate),
    gmtModified: time(rawRepo.lastActivityAt ?? rawRepo.updatedAt ?? rawRepo.gmtModified ?? rawRepo.createdAt),
  }
}

function normalizeCodeupBranch(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const name = asString(raw.name).trim()
  if (!name) return null
  const commit = raw.commit && typeof raw.commit === 'object' && !Array.isArray(raw.commit) ? raw.commit : null
  return {
    name,
    defaultBranch: raw.defaultBranch === true,
    protected: raw.protected === true,
    webUrl: asString(raw.webUrl).trim(),
    commit: commit ? {
      id: asString(commit.id).trim(),
      shortId: asString(commit.shortId).trim(),
      title: asString(commit.title || commit.message).trim(),
      committedDate: time(commit.committedDate),
    } : null,
  }
}

function normalizeLinkedBranch(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null
  const branchName = asString(record.businessId ?? record.branchName).trim()
  const relationRecordId = asString(record.relationRecordId ?? record.id).trim()
  if (!branchName || !relationRecordId) return null
  return {
    relationRecordId,
    branchName,
    repositoryId: asString(record.projectId ?? record.repositoryId).trim(),
    url: asString(record.url ?? record.extResourceUrl).trim(),
    creator: asString(record.creator).trim(),
    gmtCreate: time(record.gmtCreate),
  }
}

export function createCodeupApi(fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') {
    throw new CodeupError('fetch-unavailable', '当前环境不支持云效 HTTP 请求。')
  }

  async function request(token, path, { method = 'GET', body, signal } = {}) {
    let response
    try {
      response = await fetchImpl(`${CODEUP_API_BASE_URL}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          // Yunxiao OAuth access tokens are opaque `oat-` bearer tokens;
          // personal access tokens keep the existing x-yunxiao-token header.
          ...(token.startsWith('oat-')
            ? { authorization: `Bearer ${token}` }
            : { 'x-yunxiao-token': token }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      })
    } catch (error) {
      if (error?.name === 'AbortError' || error?.name === 'TimeoutError' || signal?.aborted) throw error
      // Fetch errors can contain request metadata; deliberately discard their text.
      throw new CodeupError('network', '云效请求失败，请检查网络后重试。')
    }

    const statusCode = Number(response?.status) || 0
    const ok = response?.ok ?? (statusCode >= 200 && statusCode < 300)
    if (!ok) throw httpError(statusCode)

    let text
    try {
      text = await response.text()
    } catch (error) {
      if (error?.name === 'AbortError' || error?.name === 'TimeoutError' || signal?.aborted) throw error
      throw new CodeupError('network', '读取云效响应失败，请检查网络后重试。')
    }
    try {
      return { data: text ? JSON.parse(text) : null, response }
    } catch {
      // Never include response text: it may contain credentials or private data.
      throw new CodeupError('invalid-response', '云效返回了无法解析的响应。', { status: statusCode })
    }
  }

  async function load({
    token,
    organizationId = '',
    projectId = 'all',
    scope = 'all',
    pageSize = DEFAULT_WORKITEM_PAGE_SIZE,
    cursor = null,
    signal,
  } = {}) {
    const accessToken = cleanToken(token)
    const requestedOrganization = asString(organizationId).trim()
    const requestedProject = asString(projectId).trim() || 'all'
    const selectedScope = cleanScope(scope)
    const effectivePageSize = cleanPageSize(pageSize)
    const parsedCursor = cleanCursor(cursor)
    const isInitialLoad = parsedCursor === null

    let user
    let organizations = []
    let selectedOrganizationId = requestedOrganization
    if (isInitialLoad || !selectedOrganizationId) {
      const [userResult, organizationResult] = await Promise.all([
        request(accessToken, '/oapi/v1/platform/user', { signal }),
        request(accessToken, '/oapi/v1/platform/organizations', { signal }),
      ])
      user = normalizeUser(objectBody(userResult))
      organizations = arrayBody(organizationResult).map(normalizeOrganization)
      selectedOrganizationId = requestedOrganization
        || organizations.find(item => item.id === user.lastOrganization)?.id
        || organizations[0]?.id
        || ''
    } else {
      const userResult = await request(accessToken, '/oapi/v1/platform/user', { signal })
      user = normalizeUser(objectBody(userResult))
    }

    const singleProject = requestedProject !== 'all'
    const selectedProjectId = singleProject ? requestedProject : 'all'
    let projects = []
    let availableProjectCount = 0
    let projectPagesLimited = false
    if (selectedOrganizationId && (isInitialLoad || !singleProject)) {
      const org = encodeURIComponent(selectedOrganizationId)
      let page = 1
      while (page <= MAX_PROJECT_PAGES) {
        const result = await request(
          accessToken,
          `/oapi/v1/projex/organizations/${org}/projects:search`,
          {
            method: 'POST',
            body: { orderBy: 'gmtCreate', page, perPage: PAGE_SIZE, sort: 'desc' },
            signal,
          },
        )
        const rows = arrayBody(result).map(normalizeProject)
        projects.push(...rows)
        const total = positiveInteger(header(result.response, 'x-total'))
        if (total !== null) availableProjectCount = Math.max(availableProjectCount, total)
        if (!hasNextPage(result.response, rows, page)) break
        page += 1
      }
      if (page > MAX_PROJECT_PAGES) projectPagesLimited = true
      availableProjectCount = Math.max(availableProjectCount, projects.length)
    }

    const selectedProjects = singleProject
      ? [projects.find(item => item.id === requestedProject) ?? { id: requestedProject, name: requestedProject }]
      : projects

    const itemsById = new Map()
    let workitemPagesLimited = false
    let hasMore = false
    let nextCursor = null
    const stats = {
      projectsTotal: availableProjectCount,
      projectsSearched: 0,
      pagesFetched: 0,
      itemsScanned: 0,
      itemsMatched: 0,
      itemsReturned: 0,
      assigned: 0,
      participant: 0,
      truncatedReason: '',
    }

    const hasRelation = (raw, relation) => {
      if (relation === 'assigned') return person(raw?.assignedTo)?.id === user.id
      return people(raw?.participants).some(item => item.id === user.id)
    }

    function merge(raw, project, relations) {
      const id = asString(raw?.id)
      if (!id) return
      const previous = itemsById.get(id)
      const mergedRelations = [...new Set([...(previous?.relations ?? []), ...relations])]
        .sort((a, b) => (a === 'assigned' ? -1 : 1) - (b === 'assigned' ? -1 : 1))
      itemsById.set(id, { ...normalizeWorkitem(raw, project), relations: mergedRelations })
    }

    /**
     * One unfiltered pass per project: both relations are computed locally from
     * the same rows, stopping as soon as one paginated batch (`effectivePageSize`)
     * is collected and returning a cursor to resume on scroll.
     */
    async function scanFromCursor() {
      const startProjectIndex = parsedCursor ? parsedCursor.projectIndex : 0
      for (let projectIndex = startProjectIndex; projectIndex < selectedProjects.length; projectIndex += 1) {
        const project = selectedProjects[projectIndex]
        stats.projectsSearched += 1
        let page = projectIndex === startProjectIndex && parsedCursor ? parsedCursor.page : 1
        let offset = projectIndex === startProjectIndex && parsedCursor ? parsedCursor.offset : 0
        let anchorId = projectIndex === startProjectIndex && parsedCursor ? parsedCursor.anchorId : ''

        while (true) {
          if (page > MAX_WORKITEM_PAGES) {
            workitemPagesLimited = true
            break
          }
          const result = await request(
            accessToken,
            `/oapi/v1/projex/organizations/${encodeURIComponent(selectedOrganizationId)}/workitems:search`,
            {
              method: 'POST',
              body: {
                category: CATEGORY,
                orderBy: 'gmtCreate',
                page,
                perPage: PAGE_SIZE,
                sort: 'desc',
                spaceId: project.id,
                spaceType: 'Project',
              },
              signal,
            },
          )
          const rows = arrayBody(result)
          stats.pagesFetched += 1
          let startIndex = 0
          if (offset > 0 || anchorId) {
            if (anchorId) {
              const anchorIndex = rows.findIndex(row => asString(row?.id) === anchorId)
              startIndex = anchorIndex >= 0 ? anchorIndex + 1 : Math.min(offset, rows.length)
            } else {
              startIndex = Math.min(offset, rows.length)
            }
            offset = 0
            anchorId = ''
          }
          const pageHasNext = hasNextPage(result.response, rows, page)

          for (let i = startIndex; i < rows.length; i += 1) {
            const raw = rows[i]
            stats.itemsScanned += 1
            const relations = []
            if ((selectedScope === 'all' || selectedScope === 'assigned') && hasRelation(raw, 'assigned')) {
              relations.push('assigned')
            }
            if ((selectedScope === 'all' || selectedScope === 'participant') && hasRelation(raw, 'participant')) {
              relations.push('participant')
            }
            if (relations.length > 0) merge(raw, project, relations)
            if (itemsById.size >= effectivePageSize) {
              const nextIndex = i + 1
              const currentId = asString(raw?.id)
              if (nextIndex < rows.length) {
                hasMore = true
                nextCursor = { projectIndex, page, offset: nextIndex, anchorId: currentId }
              } else if (pageHasNext && page + 1 <= MAX_WORKITEM_PAGES) {
                hasMore = true
                nextCursor = { projectIndex, page: page + 1, offset: 0, anchorId: currentId }
              } else {
                if (pageHasNext && page + 1 > MAX_WORKITEM_PAGES) {
                  workitemPagesLimited = true
                }
                if (projectIndex + 1 < selectedProjects.length) {
                  hasMore = true
                  nextCursor = { projectIndex: projectIndex + 1, page: 1, offset: 0, anchorId: '' }
                } else {
                  hasMore = false
                  nextCursor = null
                }
              }
              return
            }
          }

          if (!pageHasNext) break
          page += 1
        }
      }
    }

    if (selectedOrganizationId) {
      await scanFromCursor()
    }

    const items = [...itemsById.values()].slice(0, effectivePageSize)
    const truncated = projectPagesLimited || workitemPagesLimited
    stats.truncatedReason = [
      projectPagesLimited ? 'projects' : '',
      workitemPagesLimited ? 'workitems' : '',
    ].filter(Boolean).join('+')
    stats.itemsMatched = itemsById.size
    stats.itemsReturned = items.length
    stats.assigned = items.filter(item => item.relations.includes('assigned')).length
    stats.participant = items.filter(item => item.relations.includes('participant')).length

    return {
      user,
      organizations,
      projects,
      selectedOrganizationId,
      selectedProjectId,
      scope: selectedScope,
      items,
      totalCount: isInitialLoad && !hasMore ? items.length : null,
      hasMore,
      nextCursor,
      truncated,
      stats,
    }
  }

  async function count({
    token,
    organizationId = '',
    projectId = 'all',
    scope = 'all',
    signal,
  } = {}) {
    const accessToken = cleanToken(token)
    const requestedOrganization = asString(organizationId).trim()
    const requestedProject = asString(projectId).trim() || 'all'
    const selectedScope = cleanScope(scope)

    let user
    let organizations = []
    let selectedOrganizationId = requestedOrganization
    if (!selectedOrganizationId) {
      const [userResult, organizationResult] = await Promise.all([
        request(accessToken, '/oapi/v1/platform/user', { signal }),
        request(accessToken, '/oapi/v1/platform/organizations', { signal }),
      ])
      user = normalizeUser(objectBody(userResult))
      organizations = arrayBody(organizationResult).map(normalizeOrganization)
      selectedOrganizationId = organizations.find(item => item.id === user.lastOrganization)?.id
        || organizations[0]?.id
        || ''
    } else {
      const userResult = await request(accessToken, '/oapi/v1/platform/user', { signal })
      user = normalizeUser(objectBody(userResult))
    }

    const singleProject = requestedProject !== 'all'
    const selectedProjectId = singleProject ? requestedProject : 'all'
    let projects = []
    let availableProjectCount = 0
    let projectPagesLimited = false
    if (selectedOrganizationId && !singleProject) {
      const org = encodeURIComponent(selectedOrganizationId)
      let page = 1
      while (page <= MAX_PROJECT_PAGES) {
        const result = await request(
          accessToken,
          `/oapi/v1/projex/organizations/${org}/projects:search`,
          {
            method: 'POST',
            body: { orderBy: 'gmtCreate', page, perPage: PAGE_SIZE, sort: 'desc' },
            signal,
          },
        )
        const rows = arrayBody(result).map(normalizeProject)
        projects.push(...rows)
        const total = positiveInteger(header(result.response, 'x-total'))
        if (total !== null) availableProjectCount = Math.max(availableProjectCount, total)
        if (!hasNextPage(result.response, rows, page)) break
        page += 1
      }
      if (page > MAX_PROJECT_PAGES) projectPagesLimited = true
      availableProjectCount = Math.max(availableProjectCount, projects.length)
    }

    const selectedProjects = singleProject
      ? [{ id: requestedProject, name: requestedProject }]
      : projects

    const matchedIds = new Set()
    const assignedIds = new Set()
    const participantIds = new Set()
    let workitemPagesLimited = false
    const stats = {
      projectsTotal: singleProject ? 1 : availableProjectCount,
      projectsSearched: 0,
      pagesFetched: 0,
      itemsScanned: 0,
      truncatedReason: '',
    }

    const hasRelation = (raw, relation) => {
      if (relation === 'assigned') return person(raw?.assignedTo)?.id === user.id
      return people(raw?.participants).some(item => item.id === user.id)
    }

    if (selectedOrganizationId) {
      const org = encodeURIComponent(selectedOrganizationId)
      for (const project of selectedProjects) {
        stats.projectsSearched += 1
        let page = 1
        while (true) {
          if (page > MAX_WORKITEM_PAGES) {
            workitemPagesLimited = true
            break
          }
          const result = await request(
            accessToken,
            `/oapi/v1/projex/organizations/${org}/workitems:search`,
            {
              method: 'POST',
              body: {
                category: CATEGORY,
                orderBy: 'gmtCreate',
                page,
                perPage: PAGE_SIZE,
                sort: 'desc',
                spaceId: project.id,
                spaceType: 'Project',
              },
              signal,
            },
          )
          const rows = arrayBody(result)
          stats.pagesFetched += 1
          for (const raw of rows) {
            stats.itemsScanned += 1
            const id = asString(raw?.id)
            if (!id) continue
            const isAssigned = (selectedScope === 'all' || selectedScope === 'assigned') && hasRelation(raw, 'assigned')
            const isParticipant = (selectedScope === 'all' || selectedScope === 'participant') && hasRelation(raw, 'participant')
            if (isAssigned) assignedIds.add(id)
            if (isParticipant) participantIds.add(id)
            if (isAssigned || isParticipant) matchedIds.add(id)
          }
          if (!hasNextPage(result.response, rows, page)) break
          page += 1
        }
      }
    }

    const truncated = projectPagesLimited || workitemPagesLimited
    stats.truncatedReason = [
      projectPagesLimited ? 'projects' : '',
      workitemPagesLimited ? 'workitems' : '',
    ].filter(Boolean).join('+')

    return {
      selectedOrganizationId,
      selectedProjectId,
      scope: selectedScope,
      total: matchedIds.size,
      assigned: assignedIds.size,
      participant: participantIds.size,
      truncated,
      stats,
    }
  }

  async function detail({ token, organizationId, issueId, signal } = {}) {
    const accessToken = cleanToken(token)
    const org = encodeURIComponent(required(organizationId, 'organizationId'))
    const issue = encodeURIComponent(required(issueId, 'issueId'))
    const result = await request(
      accessToken,
      `/oapi/v1/projex/organizations/${org}/workitems/${issue}`,
      { signal },
    )
    return normalizeWorkitem(objectBody(result))
  }

  async function searchWorkitems({
    token,
    organizationId,
    spaceId,
    subject = '',
    category = CATEGORY,
    page = 1,
    perPage = 50,
    signal,
  } = {}) {
    const accessToken = cleanToken(token)
    const org = encodeURIComponent(required(organizationId, 'organizationId'))
    const project = asString(spaceId).trim()
    if (!project) return []
    const body = {
      category: asString(category).trim() || CATEGORY,
      orderBy: 'gmtCreate',
      page: Number.isInteger(page) && page >= 1 ? page : 1,
      perPage: Number.isInteger(perPage) && perPage >= 1 ? Math.min(perPage, 100) : 50,
      sort: 'desc',
      spaceId: project,
      spaceType: 'Project',
    }
    const keyword = asString(subject).trim()
    if (keyword) body.subject = keyword
    const result = await request(
      accessToken,
      `/oapi/v1/projex/organizations/${org}/workitems:search`,
      { method: 'POST', body, signal },
    )
    return arrayBody(result).map(raw => normalizeWorkitem(raw))
  }

  async function fetchExtRelationRecords(accessToken, org, issue, signal) {
    const basePath = `/oapi/v1/projex/organizations/${org}/workitems/${issue}/extRelationRecords`
    try {
      const result = await request(accessToken, basePath, { signal })
      return extractRecordArray(result.data)
    } catch (error) {
      if (error instanceof CodeupError && error.code === 'not-found') return []
      if (!(error instanceof CodeupError && error.details?.status === 400)) throw error
    }

    const categories = ['codeupBranch', 'codeupCommit', 'codeupMergeRequest', 'codeupRepository']
    const settled = await Promise.all(categories.map(async (category) => {
      try {
        const result = await request(accessToken, `${basePath}?category=${encodeURIComponent(category)}`, { signal })
        return extractRecordArray(result.data)
      } catch (error) {
        if (error instanceof CodeupError && (error.code === 'not-found' || error.details?.status === 400)) {
          return []
        }
        throw error
      }
    }))
    return settled.flat()
  }

  async function fetchRepositoryByIdOrPath(accessToken, org, idOrPath, signal) {
    const encoded = encodeURIComponent(idOrPath)
    const result = await request(
      accessToken,
      `/oapi/v1/codeup/organizations/${org}/repositories/${encoded}`,
      { signal },
    )
    return objectBody(result)
  }

  async function resolveCandidateRepository(accessToken, org, candidate, cache, signal) {
    if (candidate.directRepo) {
      const direct = normalizeRepository(candidate.directRepo, candidate.url)
      if (direct) return direct
    }

    const lookupKeys = [candidate.repoId, candidate.repoPath].filter(Boolean)
    for (const key of lookupKeys) {
      if (cache.has(key)) {
        const cached = cache.get(key)
        if (cached) return cached
        continue
      }
      try {
        const rawRepo = await fetchRepositoryByIdOrPath(accessToken, org, key, signal)
        const normalized = normalizeRepository(rawRepo, candidate.url)
        cache.set(key, normalized)
        if (normalized) return normalized
      } catch (error) {
        if (error instanceof CodeupError && (error.code === 'not-found' || error.details?.status === 400)) {
          cache.set(key, null)
          continue
        }
        if (error instanceof CodeupError && error.code === 'permission-denied') {
          const fallback = normalizeRepository(null, candidate.url)
          if (fallback) return fallback
          throw error
        }
        throw error
      }
    }

    if (candidate.url) {
      const fallback = normalizeRepository(null, candidate.url)
      if (fallback) return fallback
    }

    if (candidate.name) {
      const searchKey = `search:${candidate.name}`
      if (cache.has(searchKey)) return cache.get(searchKey)
      try {
        const result = await request(
          accessToken,
          `/oapi/v1/codeup/organizations/${org}/repositories?search=${encodeURIComponent(candidate.name)}&perPage=100`,
          { signal },
        )
        const rows = extractRecordArray(result.data)
        const target = candidate.name.toLowerCase()
        const exact = rows.find(row =>
          asString(row?.pathWithNamespace).trim().toLowerCase() === target
          || asString(row?.path).trim().toLowerCase() === target
          || asString(row?.name).trim().toLowerCase() === target)
        const normalized = exact ? normalizeRepository(exact) : null
        cache.set(searchKey, normalized)
        return normalized
      } catch (error) {
        if (error instanceof CodeupError && error.code === 'not-found') {
          cache.set(searchKey, null)
          return null
        }
        throw error
      }
    }

    return null
  }

  function repositoryDedupeKeys(repo) {
    const keys = []
    if (repo.id) keys.push(`id:${repo.id}`)
    if (repo.pathWithNamespace) keys.push(`ns:${repo.pathWithNamespace.toLowerCase()}`)
    if (repo.httpUrl) keys.push(`http:${repo.httpUrl.replace(/\.git$/i, '').toLowerCase()}`)
    if (repo.sshUrl) keys.push(`ssh:${repo.sshUrl.replace(/\.git$/i, '').toLowerCase()}`)
    return keys
  }

  async function repositories({ token, organizationId, issueId, signal } = {}) {
    const accessToken = cleanToken(token)
    const org = encodeURIComponent(required(organizationId, 'organizationId'))
    const issue = encodeURIComponent(required(issueId, 'issueId'))

    const [userResult, workitemResult, extRecords] = await Promise.all([
      request(accessToken, '/oapi/v1/platform/user', { signal }),
      request(accessToken, `/oapi/v1/projex/organizations/${org}/workitems/${issue}`, { signal }),
      fetchExtRelationRecords(accessToken, org, issue, signal),
    ])

    const user = normalizeUser(objectBody(userResult))
    const rawWorkitem = objectBody(workitemResult)
    const candidates = collectWorkitemRepoCandidates(rawWorkitem, extRecords)
    if (candidates.length === 0) {
      return { user, repositories: [] }
    }

    const cache = new Map()
    const repoByKey = new Map()
    const resolved = []
    for (const candidate of candidates) {
      const repo = await resolveCandidateRepository(accessToken, org, candidate, cache, signal)
      if (!repo) continue
      const keys = repositoryDedupeKeys(repo)
      const existing = keys.map(key => repoByKey.get(key)).find(Boolean)
      if (existing) {
        if (!existing.branch && candidate.branch) existing.branch = candidate.branch
        continue
      }
      if (candidate.branch && !repo.branch) repo.branch = candidate.branch
      for (const key of keys) repoByKey.set(key, repo)
      resolved.push(repo)
    }

    return { user, repositories: resolved }
  }

  async function listRepositories({
    token,
    organizationId = '',
    search = '',
    page = 1,
    pageSize = DEFAULT_WORKITEM_PAGE_SIZE,
    signal,
  } = {}) {
    const accessToken = cleanToken(token)
    const requestedOrganization = asString(organizationId).trim()
    const cleanSearch = asString(search).trim()
    const effectivePage = Number(page)
    if (!Number.isInteger(effectivePage) || effectivePage < 1) {
      throw new CodeupError('bad-request', '页码无效。')
    }
    const effectivePageSize = Number(pageSize)
    if (!Number.isInteger(effectivePageSize) || effectivePageSize < 1 || effectivePageSize > 100) {
      throw new CodeupError('bad-request', '分页大小无效。')
    }

    let user
    let organizations = []
    let selectedOrganizationId = requestedOrganization
    if (effectivePage === 1 || !selectedOrganizationId) {
      const [userResult, organizationResult] = await Promise.all([
        request(accessToken, '/oapi/v1/platform/user', { signal }),
        request(accessToken, '/oapi/v1/platform/organizations', { signal }),
      ])
      user = normalizeUser(objectBody(userResult))
      organizations = arrayBody(organizationResult).map(normalizeOrganization)
      selectedOrganizationId = requestedOrganization
        || organizations.find(item => item.id === user.lastOrganization)?.id
        || organizations[0]?.id
        || ''
    } else {
      const userResult = await request(accessToken, '/oapi/v1/platform/user', { signal })
      user = normalizeUser(objectBody(userResult))
    }

    if (!selectedOrganizationId) {
      return {
        user,
        organizations,
        selectedOrganizationId: '',
        items: [],
        totalCount: 0,
        page: effectivePage,
        hasMore: false,
        nextPage: null,
        truncated: false,
      }
    }

    const params = new URLSearchParams({
      page: String(effectivePage),
      perPage: String(effectivePageSize),
      orderBy: 'last_activity_at',
      sort: 'desc',
    })
    if (cleanSearch) params.set('search', cleanSearch)

    const result = await request(
      accessToken,
      `/oapi/v1/codeup/organizations/${encodeURIComponent(selectedOrganizationId)}/repositories?${params.toString()}`,
      { signal },
    )
    const rawRows = extractRecordArray(result.data)
    const items = rawRows
      .map(row => normalizeRepository(row, '', selectedOrganizationId))
      .filter(Boolean)
    const hasMore = hasNextPage(result.response, rawRows, effectivePage, effectivePageSize)
    const headerTotal = positiveInteger(header(result.response, 'x-total'))
    const totalCount = headerTotal !== null
      ? headerTotal
      : (!hasMore && effectivePage === 1 ? items.length : null)

    return {
      user,
      organizations,
      selectedOrganizationId,
      items,
      totalCount,
      page: effectivePage,
      hasMore,
      nextPage: hasMore ? effectivePage + 1 : null,
      truncated: false,
    }
  }

  async function repository({ token, organizationId, repositoryId, signal } = {}) {
    const accessToken = cleanToken(token)
    const rawOrg = required(organizationId, 'organizationId')
    const org = encodeURIComponent(rawOrg)
    const repoKey = required(repositoryId, 'repositoryId')
    const [userResult, rawRepo] = await Promise.all([
      request(accessToken, '/oapi/v1/platform/user', { signal }),
      fetchRepositoryByIdOrPath(accessToken, org, repoKey, signal),
    ])
    const user = normalizeUser(objectBody(userResult))
    return {
      user,
      repository: normalizeRepository(rawRepo, '', rawOrg),
    }
  }

  async function listPullRequests({
    token,
    organizationId = '',
    repositoryId = 'all',
    state = 'all',
    search = '',
    page = 1,
    pageSize = DEFAULT_WORKITEM_PAGE_SIZE,
    signal,
  } = {}) {
    const accessToken = cleanToken(token)
    const requestedOrganization = asString(organizationId).trim()
    const requestedRepo = asString(repositoryId).trim() || 'all'
    const selectedState = cleanPrState(state)
    const cleanSearch = asString(search).trim()
    const effectivePage = Number(page)
    if (!Number.isInteger(effectivePage) || effectivePage < 1) {
      throw new CodeupError('bad-request', '页码无效。')
    }
    const effectivePageSize = Number(pageSize)
    if (!Number.isInteger(effectivePageSize) || effectivePageSize < 1 || effectivePageSize > 100) {
      throw new CodeupError('bad-request', '分页大小无效。')
    }

    let user
    let organizations = []
    let selectedOrganizationId = requestedOrganization
    if (effectivePage === 1 || !selectedOrganizationId) {
      const [userResult, organizationResult] = await Promise.all([
        request(accessToken, '/oapi/v1/platform/user', { signal }),
        request(accessToken, '/oapi/v1/platform/organizations', { signal }),
      ])
      user = normalizeUser(objectBody(userResult))
      organizations = arrayBody(organizationResult).map(normalizeOrganization)
      selectedOrganizationId = requestedOrganization
        || organizations.find(item => item.id === user.lastOrganization)?.id
        || organizations[0]?.id
        || ''
    } else {
      const userResult = await request(accessToken, '/oapi/v1/platform/user', { signal })
      user = normalizeUser(objectBody(userResult))
    }

    if (!selectedOrganizationId) {
      return {
        user,
        organizations,
        repositories: [],
        selectedOrganizationId: '',
        selectedRepositoryId: 'all',
        state: selectedState,
        items: [],
        totalCount: 0,
        page: effectivePage,
        hasMore: false,
        nextPage: null,
        truncated: false,
      }
    }

    const org = encodeURIComponent(selectedOrganizationId)
    const params = new URLSearchParams({
      page: String(effectivePage),
      perPage: String(effectivePageSize),
      orderBy: 'updated_at',
      sort: 'desc',
    })
    if (selectedState === 'open') params.set('state', 'opened')
    else if (selectedState === 'merged') params.set('state', 'merged')
    else if (selectedState === 'closed') params.set('state', 'closed')
    if (requestedRepo !== 'all') params.set('projectIds', requestedRepo)
    if (cleanSearch) params.set('search', cleanSearch)

    const [prResult, repoListResult] = await Promise.all([
      request(accessToken, `/oapi/v1/codeup/organizations/${org}/changeRequests?${params.toString()}`, { signal }),
      effectivePage === 1
        ? request(
            accessToken,
            `/oapi/v1/codeup/organizations/${org}/repositories?page=1&perPage=100&orderBy=last_activity_at&sort=desc`,
            { signal },
          ).catch(() => null)
        : Promise.resolve(null),
    ])

    const repositories = repoListResult
      ? extractRecordArray(repoListResult.data)
          .map(row => normalizeRepository(row, '', selectedOrganizationId))
          .filter(Boolean)
          .map(repo => ({ id: repo.id, name: repo.fullName || repo.name, fullName: repo.fullName || repo.name }))
      : []
    const repoMap = new Map(repositories.map(repo => [repo.id, repo]))

    const rawRows = extractRecordArray(prResult.data)
    const items = rawRows
      .map(row => normalizeChangeRequest(row, selectedOrganizationId, repoMap))
      .filter(Boolean)
    const hasMore = hasNextPage(prResult.response, rawRows, effectivePage, effectivePageSize)
    const headerTotal = positiveInteger(header(prResult.response, 'x-total'))
    const totalCount = headerTotal !== null
      ? headerTotal
      : (!hasMore && effectivePage === 1 ? items.length : null)

    return {
      user,
      organizations,
      repositories,
      selectedOrganizationId,
      selectedRepositoryId: requestedRepo,
      state: selectedState,
      items,
      totalCount,
      page: effectivePage,
      hasMore,
      nextPage: hasMore ? effectivePage + 1 : null,
      truncated: false,
    }
  }

  async function pullRequestDetail({ token, organizationId, pullRequestId, signal } = {}) {
    const accessToken = cleanToken(token)
    const rawOrg = required(organizationId, 'organizationId')
    const org = encodeURIComponent(rawOrg)
    const { repositoryId, localId } = parseCodeupPrId(pullRequestId)
    const result = await request(
      accessToken,
      `/oapi/v1/codeup/organizations/${org}/repositories/${encodeURIComponent(repositoryId)}/changeRequests/${encodeURIComponent(localId)}`,
      { signal },
    )
    return normalizeChangeRequest(objectBody(result), rawOrg)
  }

  async function listLinkedBranches({ token, organizationId, issueId, signal } = {}) {
    const accessToken = cleanToken(token)
    const org = encodeURIComponent(required(organizationId, 'organizationId'))
    const issue = encodeURIComponent(required(issueId, 'issueId'))
    const result = await request(
      accessToken,
      `/oapi/v1/projex/organizations/${org}/workitems/${issue}/extRelationRecords?category=codeupBranch`,
      { signal },
    )
    const records = extractRecordArray(result.data)
    return { items: records.map(normalizeLinkedBranch).filter(Boolean) }
  }

  async function listBranches({
    token, organizationId, repositoryId, search = '', page = 1, pageSize = 100, signal,
  } = {}) {
    const accessToken = cleanToken(token)
    const org = encodeURIComponent(required(organizationId, 'organizationId'))
    const repo = encodeURIComponent(required(repositoryId, 'repositoryId'))
    const effectivePage = Number(page)
    if (!Number.isInteger(effectivePage) || effectivePage < 1) {
      throw new CodeupError('bad-request', '页码无效。')
    }
    const effectivePageSize = cleanPageSize(pageSize)
    const keyword = asString(search).trim()
    if (keyword.length > 200) throw new CodeupError('bad-request', '分支搜索条件过长。')
    const params = new URLSearchParams({
      page: String(effectivePage), perPage: String(effectivePageSize), sort: 'updated_desc',
    })
    if (keyword) params.set('search', keyword)
    const result = await request(
      accessToken,
      `/oapi/v1/codeup/organizations/${org}/repositories/${repo}/branches?${params.toString()}`,
      { signal },
    )
    const rows = extractRecordArray(result.data)
    const items = rows.map(normalizeCodeupBranch).filter(Boolean)
    const hasMore = hasNextPage(result.response, rows, effectivePage, effectivePageSize)
    const total = positiveInteger(header(result.response, 'x-total'))
    return {
      repositoryId: String(repositoryId),
      items,
      page: effectivePage,
      pageSize: effectivePageSize,
      hasMore,
      nextPage: hasMore ? effectivePage + 1 : null,
      totalCount: total !== null ? total : (!hasMore && effectivePage === 1 ? items.length : null),
    }
  }

  async function linkBranch({
    token, organizationId, issueId, repositoryId, branchName, title = '', url = '', signal,
  } = {}) {
    const accessToken = cleanToken(token)
    const org = encodeURIComponent(required(organizationId, 'organizationId'))
    const issue = encodeURIComponent(required(issueId, 'issueId'))
    const projectId = required(repositoryId, 'repositoryId')
    const name = required(branchName, 'branchName')
    if (/[\r\n]/.test(name)) throw new CodeupError('bad-request', '分支名称无效。')
    const body = {
      category: 'codeupBranch',
      projectId,
      branchName: name,
      title: asString(title).trim() || name,
    }
    const linkUrl = asString(url).trim()
    if (linkUrl) body.url = linkUrl
    const result = await request(
      accessToken,
      `/oapi/v1/projex/organizations/${org}/workitems/${issue}/extRelationRecords`,
      { method: 'POST', body, signal },
    )
    const data = result.data && typeof result.data === 'object' && !Array.isArray(result.data) ? result.data : {}
    const relationRecordId = asString(data.id ?? data.relationRecordId).trim()
    return { relationRecordId }
  }

  async function unlinkBranch({ token, organizationId, issueId, relationRecordId, signal } = {}) {
    const accessToken = cleanToken(token)
    const org = encodeURIComponent(required(organizationId, 'organizationId'))
    const issue = encodeURIComponent(required(issueId, 'issueId'))
    const record = encodeURIComponent(required(relationRecordId, 'relationRecordId'))
    const result = await request(
      accessToken,
      `/oapi/v1/projex/organizations/${org}/workitems/${issue}/extRelationRecords/${record}`,
      { method: 'DELETE', signal },
    )
    return { removed: result.data !== false }
  }

  return { load, count, detail, searchWorkitems, repositories, listRepositories, repository, listPullRequests, pullRequestDetail, listBranches, listLinkedBranches, linkBranch, unlinkBranch }
}
