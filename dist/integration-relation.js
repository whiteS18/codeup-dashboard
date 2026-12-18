// Pure integration parent/slice relation & naming resolver shared by
// dsh-dev-dashboard (host + browser bundle) and git-workflow-mcp.
// Keep this file dependency-free so build.mjs can inline it cleanly.

const BUSINESS_CODE_LEADING_RE = /^\s*([A-Za-z][A-Za-z0-9]{1,15}-\d{1,4}-\d{1,5})(?=$|[\s:：\-_/【\[（(])/
const BUSINESS_CODE_GLOBAL_RE = /\b([A-Za-z][A-Za-z0-9]{1,15}-\d{1,4}-\d{1,5})\b/g
const SERIAL_TOKEN_GLOBAL_RE = /#\d+|\b[A-Za-z][A-Za-z0-9_]*-\d+\b/g
const SLICE_TITLE_RE = /\[\s*slice\s*0*(\d+)\s*\]/i
const SLICE_FILE_RE = /(?:^|[\/\-_\s\[])slice[-_]?0*(\d+)(?=$|[\/\-_\s\].])/i
const BACKUP_ISSUE_NUM_RE = /issues\/0*(\d+)-/i
const MARKDOWN_HEADING_RE = /^\s{0,3}#{1,6}\s/
const PARENT_SLICE_HEADING_RE = /^\s{0,3}#{1,6}\s*(?:Slice\s*任务|Slice\s*列表|Slices?|切片(?:任务|列表)?|Tickets?|子任务)(?=$|[\s（(【:：—-])/i
const PARENT_REF_LINE_RE = /(?:Spec\s*)?(?:主任务|父任务|parent(?:\s+task)?)\s*[:：]?\s*([^\n。；;]+)/gi
const BLOCKED_BY_LABEL = '(?:block(?:ed)?\\s*[-_\\s]?by|前置切片|前置依赖|依赖切片|阻塞于|阻塞)'
const BLOCKED_BY_HEADING_RE = new RegExp(`^\\s{0,3}#{1,6}\\s*[*_]*\\s*${BLOCKED_BY_LABEL}(?=\\s*$|[\\s:：*_(（【|—-、])`, 'i')
const BLOCKED_BY_INLINE_RE = new RegExp(`^\\s*(?:[-*+>]+\\s*|\\d+\\.\\s*)*(?:\\*\\*|__)?\\s*${BLOCKED_BY_LABEL}\\s*(?:\\*\\*|__)?\\s*[:：]`, 'i')
const PASSIVE_BLOCKED_RE = /被\s*([^。；;\n（）()]{1,120}?)\s*阻塞/g
const SLICE_REF_RE = /\[\s*slice\s*0*(\d+)\s*\]|\bslice[-_\s]?0*(\d+)\b|\bs0*(\d+)\b|#\d+|\b[A-Za-z][A-Za-z0-9_]*(?:-[A-Za-z0-9]+)+\b/gi
const SHORT_CODE_TOKEN_RE = /(?:^|[^A-Za-z0-9])(\d{2,5})(?=$|[^A-Za-z0-9])/g
const IGNORE_BLOCKED_TOKENS = new Set(['none', 'null', 'n/a', 'na', '无', '无依赖', '无前置依赖'])

export function slugifyFeatureSlug(raw) {
  return String(raw || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
}

export function extractBusinessCode(text) {
  const match = BUSINESS_CODE_LEADING_RE.exec(String(text || ''))
  return match ? match[1].toUpperCase() : ''
}

export function extractShortCode(businessCode) {
  const match = /-(\d{2,5})$/.exec(String(businessCode || '').trim())
  return match ? match[1] : ''
}

export function extractBusinessPrefix(businessCode) {
  const match = /^([A-Za-z][A-Za-z0-9]{1,15}-\d{1,4}-)/.exec(String(businessCode || '').trim())
  return match ? match[1].toUpperCase() : ''
}

export function buildSliceBranchName(featureSlug, sliceId) {
  const slug = slugifyFeatureSlug(featureSlug)
  const rawSlice = String(sliceId || '').trim()
  if (!slug || !rawSlice) return ''
  const numMatch = /^(?:s|slice[-_]?)0*(\d+)$/i.exec(rawSlice)
  if (numMatch) return `feat/${slug}-slice-${numMatch[1].padStart(2, '0')}`
  const cleanSlice = slugifyFeatureSlug(rawSlice)
  return cleanSlice ? `feat/${slug}-slice-${cleanSlice}` : ''
}

export function deriveFeatureSlugFromTask(task, existingSlug = '') {
  const persisted = slugifyFeatureSlug(existingSlug)
  if (persisted) return persisted
  const title = String(task?.title || task?.subject || '')
  const business = slugifyFeatureSlug(extractBusinessCode(title))
  if (business) return business
  const serial = slugifyFeatureSlug(task?.serialNumber || task?.id)
  return serial || 'feature'
}

export function extractSliceIdFromTitle(title) {
  const match = SLICE_TITLE_RE.exec(String(title || ''))
  return match ? `s${Number(match[1])}` : ''
}

export function extractParentRefsFromDescription(description) {
  const text = String(description || '')
  const refs = []
  const push = (value) => {
    const clean = String(value || '').trim().toUpperCase()
    if (clean && !refs.includes(clean)) refs.push(clean)
  }
  for (const match of text.matchAll(PARENT_REF_LINE_RE)) {
    const tail = match[1] || ''
    for (const biz of tail.matchAll(BUSINESS_CODE_GLOBAL_RE)) push(biz[1])
    for (const ser of tail.matchAll(SERIAL_TOKEN_GLOBAL_RE)) {
      const token = ser[0].toUpperCase()
      if (!refs.some(existing => existing.includes(token))) push(token)
    }
  }
  return refs
}

export function extractSliceIdFromDescription(description) {
  const lines = String(description || '').split(/\r?\n/)
  let inSliceListSection = false
  for (const line of lines) {
    if (PARENT_SLICE_HEADING_RE.test(line)) { inSliceListSection = true; continue }
    if (MARKDOWN_HEADING_RE.test(line)) { inSliceListSection = false; continue }
    if (inSliceListSection) continue
    const titleMatch = SLICE_TITLE_RE.exec(line)
    if (titleMatch) return `s${Number(titleMatch[1])}`
    if (/(?:ticket|\.md|local\s+backup|切片)/i.test(line)) {
      const fileMatch = SLICE_FILE_RE.exec(line)
      if (fileMatch) return `s${Number(fileMatch[1])}`
      const issueMatch = BACKUP_ISSUE_NUM_RE.exec(line)
      if (issueMatch) return `s${Number(issueMatch[1])}`
    }
  }
  return ''
}

export function parseParentSliceList(description) {
  const lines = String(description || '').split(/\r?\n/)
  const entries = []
  let collecting = false
  for (const line of lines) {
    if (PARENT_SLICE_HEADING_RE.test(line)) { collecting = true; continue }
    if (!collecting) continue
    if (MARKDOWN_HEADING_RE.test(line)) break
    const listMatch = /^\s*(?:[-*+]|\d+\.)\s+(.+)$/.exec(line)
    if (!listMatch) continue
    const body = listMatch[1].trim()
    if (!body) continue
    const order = entries.length + 1
    const explicitSlice = SLICE_TITLE_RE.exec(body) || SLICE_FILE_RE.exec(body)
    const sliceId = explicitSlice ? `s${Number(explicitSlice[1])}` : `s${order}`
    const bizMatches = [...body.matchAll(BUSINESS_CODE_GLOBAL_RE)].map(m => m[1].toUpperCase())
    const businessCode = bizMatches[0] || ''
    const serialMatches = [...body.matchAll(SERIAL_TOKEN_GLOBAL_RE)]
      .map(m => m[0].toUpperCase())
      .filter(token => !businessCode || !businessCode.includes(token))
    const serialNumber = serialMatches[0] || ''
    const blockedByRaw = extractBlockedByRawTokens(body)
    entries.push({
      order,
      sliceId,
      businessCode,
      shortCode: extractShortCode(businessCode),
      serialNumber,
      blockedByRaw,
      rawLine: body,
    })
  }
  return entries
}

function pushUniqueToken(refs, value) {
  const cleaned = String(value || '').trim()
  if (!cleaned) return
  if (IGNORE_BLOCKED_TOKENS.has(cleaned.toLowerCase())) return
  if (!refs.includes(cleaned)) refs.push(cleaned)
}

function collectRefsFromFragment(fragment, refs, includeShortCodes = false) {
  const text = String(fragment || '')
  if (!text.trim()) return
  let matchedAnyStructured = false
  for (const match of text.matchAll(SLICE_REF_RE)) {
    matchedAnyStructured = true
    if (match[1] || match[2] || match[3]) {
      pushUniqueToken(refs, `s${Number(match[1] || match[2] || match[3])}`)
    } else {
      pushUniqueToken(refs, match[0])
    }
  }
  if (includeShortCodes || !matchedAnyStructured) {
    const stripped = text.replace(SLICE_REF_RE, ' ')
    for (const num of stripped.matchAll(SHORT_CODE_TOKEN_RE)) {
      pushUniqueToken(refs, num[1])
    }
  }
}

export function extractBlockedByRawTokens(description) {
  const text = String(description || '')
  const lines = text.split(/\r?\n/)
  const fragments = []
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const inline = line.match(BLOCKED_BY_INLINE_RE)
    if (inline) {
      fragments.push({ text: line.slice(inline[0].length), shortCodes: false })
      continue
    }
    if (BLOCKED_BY_HEADING_RE.test(line)) {
      const sameLine = line.replace(BLOCKED_BY_HEADING_RE, '').replace(/^[*_:\s：]+|[*_]+$/g, '')
      if (sameLine.trim()) fragments.push({ text: sameLine, shortCodes: false })
      for (let cursor = index + 1; cursor < lines.length && !MARKDOWN_HEADING_RE.test(lines[cursor]); cursor += 1) {
        fragments.push({ text: lines[cursor], shortCodes: false })
      }
    }
  }
  for (const passive of text.matchAll(PASSIVE_BLOCKED_RE)) {
    fragments.push({ text: passive[1] || '', shortCodes: true })
  }
  const refs = []
  for (const fragment of fragments) {
    collectRefsFromFragment(fragment.text, refs, fragment.shortCodes)
  }
  return refs
}

export function inferTaskActionKind(task) {
  const stageId = String(task?.statusStageId || '').trim()
  if (stageId === '2') return 'continue'
  if (stageId === '1') return 'start'
  const statusName = String(task?.status?.name || task?.status?.displayName || task?.statusName || task?.status || '').trim().toLowerCase()
  if (['处理中', '开发中', '研发中', 'in progress', 'doing'].includes(statusName)) return 'continue'
  return 'start'
}

function normalizeTextDesc(raw, formatType, normalizeDescription) {
  if (typeof normalizeDescription === 'function') {
    const out = normalizeDescription(raw, formatType)
    return typeof out === 'string' ? out : String(out?.description || '')
  }
  return String(raw || '')
}

function summarizeTask(raw, normalizeDescription) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const title = String(src.title || src.subject || '').trim()
  const serialNumber = String(src.serialNumber || '').trim()
  const id = String(src.id || '').trim()
  const description = normalizeTextDesc(src.description, src.formatType, normalizeDescription)
  const businessCode = extractBusinessCode(title)
  const statusName = String(src.status?.name || src.status?.displayName || src.statusName || (typeof src.status === 'string' ? src.status : '') || '').trim()
  return {
    raw: src,
    id,
    serialNumber,
    title,
    description,
    businessCode,
    shortCode: extractShortCode(businessCode),
    businessPrefix: extractBusinessPrefix(businessCode),
    statusStageId: String(src.statusStageId || '').trim(),
    statusName,
    labels: Array.isArray(src.labels) ? src.labels : [],
    spaceId: String(src.space?.id || src.project?.id || '').trim(),
    webUrl: String(src.webUrl || src.url || src.htmlUrl || '').trim(),
  }
}

function mergeIssueAndDetail(issue, detail, normalizeDescription) {
  const base = issue && typeof issue === 'object' ? issue : {}
  const full = detail && typeof detail === 'object' ? detail : {}
  return summarizeTask({
    ...base,
    ...full,
    title: full.title || full.subject || base.title || base.subject || '',
    serialNumber: full.serialNumber || base.serialNumber || '',
    description: full.description || base.description || '',
    formatType: full.formatType || base.formatType || null,
    statusStageId: full.statusStageId || base.statusStageId || '',
    status: full.status || base.status || null,
    labels: (Array.isArray(full.labels) && full.labels.length > 0 ? full.labels : base.labels) || [],
    space: full.space || base.space || null,
    project: full.project || base.project || null,
  }, normalizeDescription)
}

function taskMatchesToken(task, rawToken) {
  const token = String(rawToken || '').trim().replace(/^#/, '').toUpperCase()
  if (!token) return false
  const serial = task.serialNumber.replace(/^#/, '').toUpperCase()
  if (serial && serial === token) return true
  if (task.businessCode && task.businessCode.toUpperCase() === token) return true
  if (task.id && task.id.toUpperCase() === token) return true
  return false
}

function isSameTask(left, right) {
  if (!left || !right) return false
  if (left.id && right.id && left.id === right.id) return true
  if (left.serialNumber && right.serialNumber && left.serialNumber.toUpperCase() === right.serialNumber.toUpperCase()) return true
  if (left.businessCode && right.businessCode && left.businessCode === right.businessCode) return true
  return false
}

function sliceEntryMatchesTask(entry, task) {
  if (entry.businessCode && task.businessCode && entry.businessCode === task.businessCode) return true
  if (entry.serialNumber && task.serialNumber && entry.serialNumber.replace(/^#/, '').toUpperCase() === task.serialNumber.replace(/^#/, '').toUpperCase()) return true
  return false
}

function buildSliceLookupMaps(parentSliceList, candidates, selfPrefix) {
  const exactMap = new Map()
  const shortMap = new Map()
  const addShort = (code, sliceId) => {
    if (!code || !sliceId) return
    if (!shortMap.has(code)) shortMap.set(code, sliceId)
  }
  for (const entry of parentSliceList) {
    if (entry.businessCode) exactMap.set(entry.businessCode.toUpperCase(), entry.sliceId)
    if (entry.serialNumber) exactMap.set(entry.serialNumber.replace(/^#/, '').toUpperCase(), entry.sliceId)
    if (entry.shortCode) addShort(entry.shortCode, entry.sliceId)
  }
  for (const candidate of candidates) {
    const matched = parentSliceList.find(entry => sliceEntryMatchesTask(entry, candidate))
    const cid = extractSliceIdFromTitle(candidate.title) || matched?.sliceId || extractSliceIdFromDescription(candidate.description)
    if (!cid) continue
    if (candidate.serialNumber) exactMap.set(candidate.serialNumber.replace(/^#/, '').toUpperCase(), cid)
    if (candidate.businessCode) exactMap.set(candidate.businessCode.toUpperCase(), cid)
    if (candidate.shortCode && (!selfPrefix || candidate.businessPrefix === selfPrefix)) {
      addShort(candidate.shortCode, cid)
    }
  }
  return { exactMap, shortMap }
}

function resolveBlockedTokens({ rawTokens, currentSliceId, parentSliceList, candidates, selfPrefix }) {
  const { exactMap, shortMap } = buildSliceLookupMaps(parentSliceList, candidates, selfPrefix)
  const resolved = []
  const push = (val) => {
    const clean = String(val || '').trim()
    if (!clean || clean === currentSliceId || resolved.includes(clean)) return
    resolved.push(clean)
  }
  for (const raw of rawTokens) {
    const token = String(raw || '').trim()
    if (!token) continue
    if (/^s\d+$/i.test(token)) { push(token.toLowerCase()); continue }
    const upper = token.replace(/^#/, '').toUpperCase()
    if (exactMap.has(upper)) { push(exactMap.get(upper)); continue }
    if (selfPrefix && /^\d{2,5}$/.test(upper) && exactMap.has(`${selfPrefix}${upper}`)) {
      push(exactMap.get(`${selfPrefix}${upper}`))
      continue
    }
    if (shortMap.has(upper)) { push(shortMap.get(upper)); continue }
    if (/^(?:#\d+|[A-Za-z][A-Za-z0-9_]*(?:-[A-Za-z0-9]+)+)$/.test(token)) {
      push(token)
    }
  }
  return resolved
}

function buildParentChildSlices({ current, parentSliceList, candidates, featureSlug }) {
  const children = []
  const usedTaskIds = new Set()
  for (const entry of parentSliceList) {
    const found = candidates.find(item => !isSameTask(item, current) && sliceEntryMatchesTask(entry, item)) || null
    if (found?.id) usedTaskIds.add(found.id)
    const rawTokens = found?.description ? extractBlockedByRawTokens(found.description) : entry.blockedByRaw
    const blockedBy = resolveBlockedTokens({
      rawTokens: rawTokens.length > 0 ? rawTokens : entry.blockedByRaw,
      currentSliceId: entry.sliceId,
      parentSliceList,
      candidates,
      selfPrefix: current.businessPrefix || extractBusinessPrefix(entry.businessCode),
    })
    children.push({
      sliceId: entry.sliceId,
      branch: buildSliceBranchName(featureSlug, entry.sliceId),
      businessCode: entry.businessCode || found?.businessCode || '',
      serialNumber: found?.serialNumber || entry.serialNumber || '',
      id: found?.id || '',
      title: found?.title || entry.rawLine,
      statusStageId: found?.statusStageId || '',
      statusName: found?.statusName || '',
      actionKind: found ? inferTaskActionKind(found) : 'start',
      blockedBy,
    })
  }
  // Also pick up candidate items whose description explicitly points to current as 主任务
  for (const candidate of candidates) {
    if (isSameTask(candidate, current) || (candidate.id && usedTaskIds.has(candidate.id))) continue
    const refs = extractParentRefsFromDescription(candidate.description)
    if (!refs.some(ref => taskMatchesToken(current, ref))) continue
    const sliceId = extractSliceIdFromTitle(candidate.title) || extractSliceIdFromDescription(candidate.description) || `s${children.length + 1}`
    if (children.some(c => c.sliceId === sliceId)) continue
    const blockedBy = resolveBlockedTokens({
      rawTokens: extractBlockedByRawTokens(candidate.description),
      currentSliceId: sliceId,
      parentSliceList,
      candidates,
      selfPrefix: candidate.businessPrefix || current.businessPrefix,
    })
    children.push({
      sliceId,
      branch: buildSliceBranchName(featureSlug, sliceId),
      businessCode: candidate.businessCode,
      serialNumber: candidate.serialNumber,
      id: candidate.id,
      title: candidate.title,
      statusStageId: candidate.statusStageId,
      statusName: candidate.statusName,
      actionKind: inferTaskActionKind(candidate),
      blockedBy,
    })
  }
  return children
}

export function resolveIntegrationRelation({
  issue = null,
  detail = null,
  items = [],
  existingOrder = null,
  existingParentOrder = null,
  coordination = null,
  normalizeDescription = null,
} = {}) {
  const current = mergeIssueAndDetail(issue, detail, normalizeDescription)
  const candidates = (Array.isArray(items) ? items : []).map(item => summarizeTask(item, normalizeDescription))
  const ownParentSliceList = parseParentSliceList(current.description)
  const ownParentRefs = extractParentRefsFromDescription(current.description).filter(ref => !taskMatchesToken(current, ref))
  const titleSliceId = extractSliceIdFromTitle(current.title)
  const descSliceId = ownParentSliceList.length === 0 ? extractSliceIdFromDescription(current.description) : ''

  let matchedParent = null
  let matchedParentSliceList = []
  let matchedEntry = null
  if (ownParentSliceList.length === 0) {
    if (ownParentRefs.length > 0) {
      matchedParent = candidates.find(item => !isSameTask(item, current) && ownParentRefs.some(ref => taskMatchesToken(item, ref))) || null
      if (matchedParent) matchedParentSliceList = parseParentSliceList(matchedParent.description)
    }
    if (!matchedParent) {
      for (const candidate of candidates) {
        if (isSameTask(candidate, current)) continue
        const list = parseParentSliceList(candidate.description)
        const hit = list.find(entry => sliceEntryMatchesTask(entry, current))
        if (hit) {
          matchedParent = candidate
          matchedParentSliceList = list
          matchedEntry = hit
          break
        }
      }
    } else if (matchedParentSliceList.length > 0) {
      matchedEntry = matchedParentSliceList.find(entry => sliceEntryMatchesTask(entry, current)) || null
    }
  }

  const explicitOrderRole = String(existingOrder?.integration?.role || '').trim().toLowerCase()
  const hasExistingSliceOrder = Boolean(existingOrder?.integration?.sliceId)
  const hasExistingParentOrder = explicitOrderRole === 'parent'
    || (existingOrder?.mode === 'integration' && Boolean(existingOrder?.integration?.featureSlug) && !hasExistingSliceOrder)

  const isParent = ownParentSliceList.length > 0
    || hasExistingParentOrder
    || !(titleSliceId || descSliceId || ownParentRefs.length > 0 || matchedParent || hasExistingSliceOrder)

  if (isParent) {
    const featureSlug = deriveFeatureSlugFromTask(
      current,
      existingOrder?.integration?.featureSlug || coordination?.featureSlug || '',
    )
    const integrationBranch = String(
      existingOrder?.integration?.integrationBranch || coordination?.integrationBranch || '',
    ).trim() || `feat/${featureSlug}`
    const childSlices = buildParentChildSlices({
      current,
      parentSliceList: ownParentSliceList,
      candidates,
      featureSlug,
    })
    return {
      role: 'parent',
      featureSlug,
      integrationBranch,
      integrationBaseBranch: String(existingOrder?.integration?.integrationBaseBranch || coordination?.integrationBaseBranch || 'origin/master').trim() || 'origin/master',
      sliceId: '',
      sliceBranch: '',
      triageRole: '',
      blockedBy: [],
      parentTask: current,
      parentRefs: [],
      needsParentLookup: false,
      needsChildrenLookup: Boolean(current.businessPrefix) && (ownParentSliceList.length === 0 || childSlices.some(s => !s.id)),
      childSlices,
      businessCode: current.businessCode,
      businessPrefix: current.businessPrefix,
    }
  }

  const inheritedSlug = existingOrder?.integration?.featureSlug
    || existingParentOrder?.integration?.featureSlug
    || coordination?.featureSlug
    || ''
  const featureSlug = matchedParent
    ? deriveFeatureSlugFromTask(matchedParent, inheritedSlug)
    : (inheritedSlug
      ? slugifyFeatureSlug(inheritedSlug)
      : (ownParentRefs.length > 0
        ? slugifyFeatureSlug(ownParentRefs[0])
        : deriveFeatureSlugFromTask(current)))
  const sliceId = String(existingOrder?.integration?.sliceId || '').trim()
    || titleSliceId
    || matchedEntry?.sliceId
    || descSliceId
    || 's1'
  const coordSlice = (coordination?.slices || []).find(item => item.sliceId === sliceId) || null
  const integrationBranch = String(
    existingOrder?.integration?.integrationBranch
    || existingParentOrder?.integration?.integrationBranch
    || coordination?.integrationBranch
    || '',
  ).trim() || `feat/${featureSlug}`
  const sliceBranch = String(
    existingOrder?.integration?.sliceBranch
    || coordSlice?.branch
    || '',
  ).trim() || buildSliceBranchName(featureSlug, sliceId)
  const rawBlocked = extractBlockedByRawTokens(current.description)
  const blockedBy = resolveBlockedTokens({
    rawTokens: rawBlocked.length > 0 ? rawBlocked : (matchedEntry?.blockedByRaw || []),
    currentSliceId: sliceId,
    parentSliceList: matchedParentSliceList,
    candidates,
    selfPrefix: current.businessPrefix || matchedParent?.businessPrefix || '',
  })
  return {
    role: 'slice',
    featureSlug,
    integrationBranch,
    integrationBaseBranch: String(existingOrder?.integration?.integrationBaseBranch || coordination?.integrationBaseBranch || 'origin/master').trim() || 'origin/master',
    sliceId,
    sliceBranch,
    triageRole: String(existingOrder?.integration?.triageRole || coordSlice?.triageRole || 'ready-for-agent').trim() || 'ready-for-agent',
    blockedBy,
    parentTask: matchedParent,
    parentRefs: ownParentRefs,
    needsParentLookup: !matchedParent && (ownParentRefs.length > 0 || Boolean(current.businessPrefix)),
    needsChildrenLookup: false,
    childSlices: [],
    businessCode: current.businessCode,
    businessPrefix: current.businessPrefix,
  }
}
