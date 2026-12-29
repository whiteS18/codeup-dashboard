import { createCloneService, normalizeBaseBranch } from './clone.js'
import { CodeupError, createCodeupApi } from './codeup.js'
import { createCodeupOAuth } from './codeup-oauth.js'
import { GitHubError, createGitHubApi } from './github.js'
import { createWorkflowStore } from './workflow-store.js'
import { createWorkflowRpcHandlers, LOCAL_WORKFLOW_ENDPOINTS } from './workflow-rpc.js'
import {
  createReuseVerifier,
  handleResolveIntegrationContext,
  recordPrCloneOutcome,
  recordTaskCloneOutcome,
  resolveCloneIntegrationGate,
} from './workflow-clone-rpc.js'

/** Authenticated browser-to-Host channel; payloads never contain access tokens. */
export const RPC_CHANNEL = '/dsh-dev-dashboard'

const MAX_BODY_BYTES = 1024 * 1024
const ENDPOINT_SEGMENT = /^[A-Za-z0-9_$.-]+$/
const OAUTH_ENDPOINTS = new Set([
  'codeupOAuthLogin', 'codeupOAuthStatus', 'codeupOAuthCancel', 'codeupOAuthLogout',
])

function unwrapVolatile(value, fallback) {
  if (value && typeof value === 'object' && typeof value.get === 'function') {
    try { return value.get() } catch { return fallback }
  }
  return value === undefined ? fallback : value
}

function tokenRef(id) {
  return `DSH_GIT_WORKBENCH_${id.replaceAll('-', '_').toUpperCase()}`
}

function rpcError(code, message, details = {}) {
  const error = new Error(message)
  error.code = code
  error.details = details
  return error
}

function requireObject(payload) {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    throw rpcError('bad-request', '请求参数必须是对象。')
  }
  return payload
}

function optionalString(value, name, maxLength = 200) {
  if (value === undefined || value === null || value === '') return ''
  if (typeof value !== 'string' || value.length > maxLength) {
    throw rpcError('bad-request', `请求参数 ${name} 无效。`)
  }
  return value
}

function requiredString(value, name, maxLength = 200) {
  const result = optionalString(value, name, maxLength)
  if (!result) throw rpcError('bad-request', `缺少请求参数 ${name}。`)
  return result
}

function optionalInteger(value, name, fallback, min, max) {
  if (value === undefined || value === null) return fallback
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw rpcError('bad-request', `请求参数 ${name} 无效。`)
  }
  return value
}

function requiredInteger(value, name, min, max) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw rpcError('bad-request', `请求参数 ${name} 无效。`)
  }
  return value
}

function optionalCursor(value) {
  if (value === undefined || value === null) return null
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw rpcError('bad-request', '请求参数 cursor 无效。')
  }
  const mode = optionalString(value.mode, 'cursor.mode', 30)
  if (mode && mode !== 'global' && mode !== 'repos') {
    throw rpcError('bad-request', '请求参数 cursor.mode 无效。')
  }
  const normalized = {
    projectIndex: requiredInteger(value.projectIndex, 'cursor.projectIndex', 0, 100000),
    page: requiredInteger(value.page, 'cursor.page', 1, 100000),
    offset: requiredInteger(value.offset, 'cursor.offset', 0, 10000),
    anchorId: optionalString(value.anchorId, 'cursor.anchorId', 200),
  }
  return mode ? { ...normalized, mode } : normalized
}

function normalizePlatformApis(apis) {
  if (!apis) {
    return {
      codeup: createCodeupApi(),
      github: createGitHubApi(),
    }
  }
  if (typeof apis.load === 'function') {
    return { codeup: apis }
  }
  return apis
}

function resolveAccountAndApi(config, accountId, platformApis) {
  const accounts = unwrapVolatile(config?.accounts, [])
  const account = Array.isArray(accounts)
    ? accounts.find(item => item && item.id === accountId)
    : undefined
  if (!account) throw rpcError('account-not-found', '找不到这个账户，请重新选择。')
  const api = Object.hasOwn(platformApis, account.platform) ? platformApis[account.platform] : null
  if (!api) throw rpcError('account-not-found', '该平台尚未接入 Issue 获取，请重新选择账户。')
  return { account, api }
}

function ok(value) {
  return { ok: true, value }
}

function safeErrorDetails(error) {
  if (error instanceof CodeupError || error instanceof GitHubError) {
    return Number.isInteger(error.details?.status) ? { status: error.details.status } : {}
  }
  if (!error?.details || typeof error.details !== 'object' || Array.isArray(error.details)) return {}
  const allowed = [
    'sourcePath', 'missing', 'kind', 'workflowId', 'mismatches', 'frontier', 'waitingOn',
    'sliceId', 'triageRole', 'featureSlug', 'expectedBaseBranch', 'actualBaseBranch',
    'expectedRevision', 'actualRevision', 'from', 'to', 'reason',
  ]
  const details = {}
  for (const key of allowed) {
    if (error.details[key] !== undefined) details[key] = error.details[key]
  }
  return details
}

function failure(error) {
  const isPlatformError = error instanceof CodeupError || error instanceof GitHubError
  const known = isPlatformError || typeof error?.code === 'string'
  const aborted = error?.name === 'AbortError' || error?.name === 'TimeoutError'
  const message = aborted
    ? '请求已取消或超时。'
    : known && typeof error?.message === 'string'
      ? error.message
      : '平台请求失败，请检查网络后重试。'
  const details = known ? safeErrorDetails(error) : {}
  return {
    ok: false,
    error: {
      code: aborted ? 'request-aborted' : known ? error.code : 'internal',
      message,
      details,
    },
  }
}

/** Resolve the endpoint from a request path below our channel prefix. */
function endpointFromPath(pathname) {
  if (!pathname.startsWith(`${RPC_CHANNEL}/`)) return undefined
  const endpoint = pathname.slice(RPC_CHANNEL.length + 1)
  if (endpoint.split('/').some(segment =>
    segment === '' || segment === '.' || segment === '..' || !ENDPOINT_SEGMENT.test(segment))) {
    return undefined
  }
  return endpoint
}

function sendJson(res, status, body) {
  if (res.writableEnded || res.headersSent) return
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json',
    'content-length': Buffer.byteLength(text),
    'cache-control': 'no-store',
  })
  res.end(text)
}

/** Read a bounded JSON body from a node:http request. */
function readJsonBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let settled = false
    const finish = (handler, value) => {
      if (settled) return
      settled = true
      handler(value)
    }
    req.on('data', (chunk) => {
      if (settled) return
      size += chunk.length
      if (size > maxBytes) {
        finish(reject, new Error('request body too large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (settled) return
      try { finish(resolve, JSON.parse(Buffer.concat(chunks).toString('utf8'))) }
      catch (error) { finish(reject, error) }
    })
    req.on('error', error => finish(reject, error))
    req.on('aborted', () => finish(reject, new Error('request aborted')))
  })
}

/**
 * Serve one authenticated RPC exchange over our own prefix route.
 *
 * `connection.rpc.handle` is unusable here: it registers the HTTP route through
 * the Connection service's own Context, which cannot read `webServer` without
 * an inject declaration ("cannot get property webServer without inject"), so
 * the POST falls through to the SPA fallback with HTTP 405. Registering the
 * prefix route directly against `webServer` keeps the same wire protocol.
 * Since DSH 0.2.2-rc.2 the WebServer owns route admission itself (`auth`
 * defaults to 'required') and passes the admitted Peer as the trailing
 * handler argument; Connection.admit no longer exists.
 */
async function serveRpc(req, res, connection, dispatch, peer) {
  let pathname
  try { pathname = new URL(req.url ?? '/', 'http://localhost').pathname }
  catch { pathname = '' }
  const endpoint = endpointFromPath(pathname)
  if (req.method !== 'POST' || endpoint === undefined) {
    if (!res.writableEnded) { res.writeHead(404); res.end('not found') }
    return
  }
  const mediaType = String(req.headers['content-type'] ?? '').split(';', 1)[0].trim().toLowerCase()
  if (mediaType !== 'application/json') {
    if (!res.writableEnded) { res.writeHead(415); res.end('content type must be application/json') }
    return
  }

  let message
  try { message = await readJsonBody(req, MAX_BODY_BYTES) }
  catch { if (!res.writableEnded) { res.writeHead(400); res.end('body is not JSON') }; return }

  const rpcId = typeof message?.rpcId === 'string' ? message.rpcId : 'invalid-request'
  const fail = (code, text, details = {}) => sendJson(res, 200, {
    type: 'server-response',
    rpcId,
    result: { ok: false, error: { code, message: text, details } },
  })
  if (message?.type !== 'client-request' || typeof message.method !== 'string') {
    return fail('gateway/bad-request', 'invalid client-request message', { issues: [] })
  }
  if (message.method !== endpoint) {
    return fail('gateway/bad-request',
      `method ${JSON.stringify(message.method)} does not match endpoint ${JSON.stringify(endpoint)}`,
      { issues: [] })
  }

  const controller = new AbortController()
  res.on('close', () => controller.abort())
  let result
  try {
    result = await dispatch(endpoint, message.payload, controller.signal, peer)
  } catch (_error) {
    result = { ok: false, error: { code: 'internal', message: '工作台后台服务异常。', details: {} } }
  }
  sendJson(res, 200, { type: 'server-response', rpcId, result })
}

/**
 * Register the small Host API used by the page; the UI never resolves credentials.
 * Both services are hard dependencies: the prefix route lives on `webServer`
 * and every request is admitted by Connection. Credentials stay an optional
 * lookup so a missing credential service yields a clear RPC error instead of an
 * unhandled POST falling through to the SPA fallback (HTTP 405).
 */
function optionalObject(value, name) {
  if (value === undefined || value === null) return null
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw rpcError('bad-request', `请求参数 ${name} 必须是对象。`)
  }
  return value
}

const CODE_RELATION_CATEGORIES = ['codeupBranch', 'codeupCommit', 'codeupMergeRequest']
const CODE_RELATION_LABELS = { codeupBranch: '分支', codeupCommit: '提交', codeupMergeRequest: '合并请求' }

function textValue(value) {
  return typeof value === 'string' ? value.trim() : (value === undefined || value === null ? '' : String(value).trim())
}

function missingFieldsMessage(entries) {
  const missing = entries.filter(entry => !textValue(entry.value))
  if (missing.length === 0) return ''
  return missing.map(entry => `${entry.label}（${entry.param}）`).join('、')
}

function validateCodeRelations(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) {
    throw rpcError('bad-request', '代码关联格式无效（codeRelations）：需要提供数组。')
  }
  const failures = []
  value.forEach((item, index) => {
    const position = `第 ${index + 1} 项`
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      failures.push(`${position}需要是对象`)
      return
    }
    const category = textValue(item.category)
    if (!category) {
      failures.push(`${position}缺少 关联类型（category）`)
      return
    }
    if (!CODE_RELATION_CATEGORIES.includes(category)) {
      failures.push(`${position}关联类型无效（category=${category}）：仅支持 ${CODE_RELATION_CATEGORIES.join('、')}`)
      return
    }
    const requiredFields = [{ label: '代码库', param: 'projectId', value: item.projectId }]
    if (category === 'codeupBranch') requiredFields.push({ label: '分支名', param: 'branchName', value: item.branchName })
    if (category === 'codeupCommit') requiredFields.push({ label: '提交 SHA', param: 'commitSha', value: item.commitSha })
    if (category === 'codeupMergeRequest') requiredFields.push({ label: '合并请求 ID', param: 'mergeRequestId', value: item.mergeRequestId })
    const missing = missingFieldsMessage(requiredFields)
    if (missing) failures.push(`${position}缺少 ${missing}`)
  })
  if (failures.length > 0) {
    throw rpcError('bad-request', `代码关联校验失败：${failures.join('；')}。请补齐后再操作。`)
  }
  return value
}

function validateRelationIds(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) {
    throw rpcError('bad-request', '关联记录 ID 格式无效（removeRelationIds）：需要提供数组。')
  }
  const ids = value.map(item => textValue(item))
  const invalidCount = ids.filter(id => !id).length
  if (invalidCount > 0) {
    throw rpcError('bad-request', `关联记录 ID 无效（removeRelationIds）：有 ${invalidCount} 项为空。`)
  }
  return ids
}

function optionalStringList(value, name, { maxItems = 200, maxLength = 200, splitComma = false } = {}) {
  if (value === undefined || value === null) return undefined
  let list
  if (Array.isArray(value)) list = value
  else if (typeof value === 'string') list = splitComma ? value.split(',') : [value]
  else throw rpcError('bad-request', `请求参数 ${name} 无效。`)
  if (list.length > maxItems) throw rpcError('bad-request', `请求参数 ${name} 无效。`)
  const items = []
  for (const item of list) {
    if (typeof item !== 'string' || item.length > maxLength) {
      throw rpcError('bad-request', `请求参数 ${name} 无效。`)
    }
    if (splitComma) {
      const trimmed = item.trim()
      if (trimmed) items.push(trimmed)
    } else {
      items.push(item)
    }
  }
  return items
}

async function linkCodeRelations(api, context, workitemId, relations) {
  const results = []
  const errors = []
  for (let i = 0; i < relations.length; i += 1) {
    const relation = relations[i]
    try {
      const result = await api.linkCodeRelation({
        token: context.token,
        organizationId: context.organizationId,
        workitemId,
        category: textValue(relation.category),
        projectId: textValue(relation.projectId),
        branchName: textValue(relation.branchName),
        commitSha: textValue(relation.commitSha),
        mergeRequestId: textValue(relation.mergeRequestId),
        sourceBranch: textValue(relation.sourceBranch),
        targetBranch: textValue(relation.targetBranch),
        title: textValue(relation.title),
        url: textValue(relation.url),
        signal: context.signal,
      })
      results.push(result)
    } catch (error) {
      const label = CODE_RELATION_LABELS[textValue(relation.category)] || textValue(relation.category) || '未知类型'
      errors.push(`第 ${i + 1} 项（${label}）：${error.message}`)
    }
  }
  return { results, errors }
}

function inferPlatformFromConfig(config, accountId, explicitPlatform = '') {
  if (explicitPlatform) return explicitPlatform
  const accounts = unwrapVolatile(config?.accounts, [])
  const found = Array.isArray(accounts) ? accounts.find(item => item && item.id === accountId) : null
  return found?.platform || 'codeup'
}

export function registerIssueRpc(
  ctx,
  config,
  apis = null,
  cloneService = createCloneService(),
  workflowOptions = {},
) {
  const platformApis = normalizePlatformApis(apis)
  const baseDir = typeof cloneService?.baseDir === 'function' ? cloneService.baseDir() : undefined
  const workflowStore = workflowOptions?.workflowStore || createWorkflowStore({
    baseDir,
    workflowDir: workflowOptions?.workflowDir || '',
  })
  const promptTemplatesPath = workflowOptions?.promptTemplatesPath || ''
  const codeupOAuth = workflowOptions?.codeupOAuth || createCodeupOAuth({
    getCredentials: () => ctx.get('credentials'),
  })
  if (typeof ctx.effect === 'function' && !workflowOptions?.codeupOAuth) {
    ctx.effect(() => () => codeupOAuth.dispose(), 'git-workbench: codeup oauth lifetime')
  }

  async function handleOAuthEndpoint(endpoint, payload) {
    const accountId = requiredString(payload.accountId, 'accountId', 100)
    const accounts = unwrapVolatile(config?.accounts, [])
    const account = Array.isArray(accounts) ? accounts.find(item => item?.id === accountId) : null
    if (endpoint === 'codeupOAuthLogin' && account && account.platform !== 'codeup') {
      throw rpcError('oauth-unsupported-platform', '只有云效账户支持网页登录。')
    }
    if (endpoint === 'codeupOAuthLogin') return ok(await codeupOAuth.startLogin(accountId))
    if (endpoint === 'codeupOAuthCancel') await codeupOAuth.cancel(accountId)
    if (endpoint === 'codeupOAuthLogout') await codeupOAuth.logout(accountId)
    return ok(await codeupOAuth.status(accountId))
  }

  const handleLocalWorkflowEndpoint = createWorkflowRpcHandlers({
    workflowStore,
    cloneService,
    inferPlatform: (accountId, explicitPlatform) => inferPlatformFromConfig(config, accountId, explicitPlatform),
    promptTemplatesPath,
    baseDir,
  })

  const dispatch = async (endpoint, rawPayload, signal, peer, retried = false) => {
    let token = ''
    let tokenSource = ''
    let account = null
    try {
      const payload = requireObject(rawPayload)
      if (LOCAL_WORKFLOW_ENDPOINTS.has(endpoint)) {
        return await handleLocalWorkflowEndpoint(endpoint, payload, signal)
      }
      if (OAUTH_ENDPOINTS.has(endpoint)) {
        return await handleOAuthEndpoint(endpoint, payload)
      }
      const accountId = requiredString(payload.accountId, 'accountId', 100)
      const resolved = resolveAccountAndApi(config, accountId, platformApis)
      account = resolved.account
      const api = resolved.api
      signal?.throwIfAborted()
      const credentials = ctx.get('credentials')
      if (credentials === undefined) {
        throw rpcError('credentials-unavailable', '本机凭据服务不可用，请检查 DSH 配置。')
      }
      let oauthError = null
      if (account.platform === 'codeup') {
        try {
          const oauthToken = await codeupOAuth.getAccessToken(account.id)
          if (oauthToken) { token = oauthToken; tokenSource = 'oauth' }
        } catch (error) {
          oauthError = error
        }
        signal?.throwIfAborted()
      }
      if (!token) {
        const credential = await credentials.resolve(tokenRef(account.id))
        signal?.throwIfAborted()
        const pat = typeof credential?.value === 'string' ? credential.value : ''
        if (pat) { token = pat; tokenSource = 'pat' }
        else if (oauthError) throw oauthError
        else throw rpcError('missing-token', '这个账户没有可用令牌，请编辑账户更新令牌或通过云效账号登录。')
      }

      if (endpoint === 'load') {
        return ok(await api.load({
          token,
          organizationId: optionalString(payload.organizationId, 'organizationId'),
          projectId: optionalString(payload.projectId, 'projectId') || 'all',
          scope: optionalString(payload.scope, 'scope', 30) || 'related',
          keyword: optionalString(payload.keyword, 'keyword', 200),
          pageSize: optionalInteger(payload.pageSize, 'pageSize', 20, 1, 200),
          cursor: optionalCursor(payload.cursor),
          signal,
        }))
      }
      if (endpoint === 'count') {
        return ok(await api.count({
          token,
          organizationId: optionalString(payload.organizationId, 'organizationId'),
          projectId: optionalString(payload.projectId, 'projectId') || 'all',
          scope: optionalString(payload.scope, 'scope', 30) || 'related',
          signal,
        }))
      }
      if (endpoint === 'detail') {
        const organizationId = account.platform === 'codeup'
          ? requiredString(payload.organizationId, 'organizationId')
          : optionalString(payload.organizationId, 'organizationId')
        return ok(await api.detail({
          token,
          organizationId,
          issueId: requiredString(payload.issueId, 'issueId'),
          signal,
        }))
      }
      if (endpoint === 'listBranches') {
        if (typeof api.listBranches !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持查询分支。')
        }
        return ok(await api.listBranches({
          token,
          organizationId: requiredString(payload.organizationId, 'organizationId'),
          repositoryId: requiredString(payload.repositoryId, 'repositoryId', 300),
          search: optionalString(payload.search, 'search', 200),
          page: optionalInteger(payload.page, 'page', 1, 1, 10000),
          pageSize: optionalInteger(payload.pageSize, 'pageSize', 100, 1, 100),
          sort: optionalString(payload.sort, 'sort', 30),
          signal,
        }))
      }
      if (endpoint === 'listLinkedBranches') {
        if (typeof api.listLinkedBranches !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持关联分支。')
        }
        return ok(await api.listLinkedBranches({
          token,
          organizationId: requiredString(payload.organizationId, 'organizationId'),
          issueId: requiredString(payload.issueId, 'issueId'),
          signal,
        }))
      }
      if (endpoint === 'linkBranch') {
        if (typeof api.linkBranch !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持关联分支。')
        }
        const branchName = requiredString(payload.branchName, 'branchName', 400)
        return ok(await api.linkBranch({
          token,
          organizationId: requiredString(payload.organizationId, 'organizationId'),
          issueId: requiredString(payload.issueId, 'issueId'),
          repositoryId: requiredString(payload.repositoryId, 'repositoryId', 300),
          branchName,
          title: optionalString(payload.title, 'title', 400) || branchName,
          url: optionalString(payload.url, 'url', 1024),
          signal,
        }))
      }
      if (endpoint === 'unlinkBranch') {
        if (typeof api.unlinkBranch !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持关联分支。')
        }
        return ok(await api.unlinkBranch({
          token,
          organizationId: requiredString(payload.organizationId, 'organizationId'),
          issueId: requiredString(payload.issueId, 'issueId'),
          relationRecordId: requiredString(payload.relationRecordId, 'relationRecordId', 300),
          signal,
        }))
      }

      if (endpoint === 'listWorkitemTypes') {
        if (typeof api.workitemTypes !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持查询工作项类型。')
        }
        return ok(await api.workitemTypes({
          token,
          organizationId: optionalString(payload.organizationId, 'organizationId'),
          spaceId: requiredString(payload.spaceId, 'spaceId', 200),
          category: optionalString(payload.category, 'category', 30) || 'Task',
          signal,
        }))
      }
      if (endpoint === 'listProjectMembers') {
        if (typeof api.listProjectMembers !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持查询项目成员。')
        }
        return ok(await api.listProjectMembers({
          token,
          organizationId: optionalString(payload.organizationId, 'organizationId'),
          spaceId: requiredString(payload.spaceId, 'spaceId', 200),
          name: optionalString(payload.name, 'name', 200),
          roleId: optionalString(payload.roleId, 'roleId', 100),
          signal,
        }))
      }
      if (endpoint === 'getWorkitemWorkflow') {
        if (typeof api.workitemWorkflow !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持查询工作项状态。')
        }
        return ok(await api.workitemWorkflow({
          token,
          organizationId: optionalString(payload.organizationId, 'organizationId'),
          spaceId: requiredString(payload.spaceId, 'spaceId', 200),
          workitemTypeId: requiredString(payload.workitemTypeId, 'workitemTypeId', 200),
          signal,
        }))
      }
      if (endpoint === 'listWorkitemTypeFields') {
        if (typeof api.workitemTypeFields !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持查询工作项字段配置。')
        }
        return ok(await api.workitemTypeFields({
          token,
          organizationId: optionalString(payload.organizationId, 'organizationId'),
          spaceId: requiredString(payload.spaceId, 'spaceId', 200),
          workitemTypeId: requiredString(payload.workitemTypeId, 'workitemTypeId', 200),
          signal,
        }))
      }
      if (endpoint === 'listProjectLabels') {
        if (typeof api.listLabels !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持查询项目标签。')
        }
        return ok(await api.listLabels({
          token,
          organizationId: optionalString(payload.organizationId, 'organizationId'),
          spaceId: requiredString(payload.spaceId, 'spaceId', 200),
          page: optionalInteger(payload.page, 'page', 1, 1, 10000),
          pageSize: optionalInteger(payload.pageSize, 'pageSize', 100, 1, 100),
          signal,
        }))
      }
      if (endpoint === 'createWorkitem') {
        if (typeof api.createWorkitem !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持创建工作项。')
        }
        const organizationId = optionalString(payload.organizationId, 'organizationId')
        const spaceId = requiredString(payload.spaceId, 'spaceId', 200)
        const workitemTypeId = requiredString(payload.workitemTypeId, 'workitemTypeId', 200)
        const subject = requiredString(payload.subject, 'subject', 500)
        const codeRelations = validateCodeRelations(payload.codeRelations)
        if (codeRelations.length > 0 && typeof api.linkCodeRelation !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持关联代码资源。')
        }
        const created = await api.createWorkitem({
          token,
          organizationId,
          spaceId,
          workitemTypeId,
          subject,
          description: optionalString(payload.description, 'description', 400000),
          formatType: optionalString(payload.formatType, 'formatType', 30) || 'MARKDOWN',
          assignedTo: optionalString(payload.assignedTo, 'assignedTo', 200),
          participants: optionalStringList(payload.participants, 'participants'),
          trackers: optionalStringList(payload.trackers, 'trackers'),
          labels: optionalStringList(payload.labels, 'labels'),
          sprint: optionalString(payload.sprint, 'sprint', 200),
          parentId: optionalString(payload.parentId, 'parentId', 200),
          verifier: optionalString(payload.verifier, 'verifier', 200),
          customFieldValues: optionalObject(payload.customFieldValues, 'customFieldValues') || undefined,
          signal,
        })
        if (codeRelations.length === 0) return ok({ created, codeRelations: [] })
        const linked = await linkCodeRelations(api, { token, organizationId, signal }, created.id, codeRelations)
        if (linked.errors.length > 0) {
          return ok({
            created,
            codeRelations: linked.results,
            relationErrors: linked.errors,
            warning: `工作项已创建，但部分代码关联失败：${linked.errors.join('；')}`,
          })
        }
        return ok({ created, codeRelations: linked.results })
      }
      if (endpoint === 'updateWorkitem') {
        const organizationId = optionalString(payload.organizationId, 'organizationId')
        const workitemId = requiredString(payload.workitemId, 'workitemId', 200)
        const codeRelations = validateCodeRelations(payload.codeRelations)
        const removeRelationIds = validateRelationIds(payload.removeRelationIds)
        const fields = {}
        const directKeys = ['subject', 'description', 'formatType', 'status', 'assignedTo', 'verifier', 'priority', 'parentId', 'sprint', 'labels', 'participants', 'trackers']
        for (const key of directKeys) {
          const value = payload[key]
          if (value === undefined || value === null) continue
          const clean = ['labels', 'participants', 'trackers'].includes(key)
            ? optionalStringList(value, key)
            : optionalString(value, key, key === 'description' ? 400000 : 500)
          if (clean === '' && key !== 'description') continue
          fields[key] = clean
        }
        const rawFields = optionalObject(payload.fields, 'fields')
        if (rawFields) Object.assign(fields, rawFields)
        const rawCustomFields = optionalObject(payload.customFieldValues, 'customFieldValues')
        if (rawCustomFields) {
          fields.customFieldValues = {
            ...(fields.customFieldValues && typeof fields.customFieldValues === 'object' && !Array.isArray(fields.customFieldValues)
              ? fields.customFieldValues
              : {}),
            ...rawCustomFields,
          }
        }
        if (Object.prototype.hasOwnProperty.call(fields, 'description') && !fields.formatType) {
          fields.formatType = 'MARKDOWN'
        }
        const hasFields = Object.keys(fields).length > 0
        if (!hasFields && codeRelations.length === 0 && removeRelationIds.length === 0) {
          throw rpcError('bad-request', '缺少：要更新的内容。请至少提供一个字段（标题、描述、状态、负责人等）或一个代码关联操作。')
        }
        if (hasFields && typeof api.updateWorkitem !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持修改工作项。')
        }
        if (codeRelations.length > 0 && typeof api.linkCodeRelation !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持关联代码资源。')
        }
        if (removeRelationIds.length > 0 && typeof api.unlinkCodeRelation !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持解除代码关联。')
        }
        const result = { workitemId }
        if (hasFields) {
          result.updated = await api.updateWorkitem({ token, organizationId, workitemId, fields, signal })
        }
        if (codeRelations.length > 0) {
          const linked = await linkCodeRelations(api, { token, organizationId, signal }, workitemId, codeRelations)
          result.codeRelations = linked.results
          if (linked.errors.length > 0) {
            result.relationErrors = linked.errors
            result.warning = `工作项更新已提交，但部分代码关联失败：${linked.errors.join('；')}`
          }
        }
        if (removeRelationIds.length > 0) {
          const removed = []
          const unlinkErrors = []
          for (const relationRecordId of removeRelationIds) {
            try {
              removed.push(await api.unlinkCodeRelation({ token, organizationId, workitemId, relationRecordId, signal }))
            } catch (error) {
              unlinkErrors.push(`${relationRecordId}：${error.message}`)
            }
          }
          result.removedRelations = removed
          if (unlinkErrors.length > 0) {
            result.unlinkErrors = unlinkErrors
            result.warning = [result.warning, `部分代码关联解除失败：${unlinkErrors.join('；')}`].filter(Boolean).join(' ')
          }
        }
        if (typeof api.detail === 'function') {
          try {
            result.item = await api.detail({ token, organizationId, issueId: workitemId, signal })
          } catch {
            // 更新本身已成功；详情刷新失败不影响结果返回。
          }
        }
        return ok(result)
      }
      if (endpoint === 'listCodeRelations') {
        if (typeof api.listCodeRelations !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持查询代码关联。')
        }
        return ok(await api.listCodeRelations({
          token,
          organizationId: optionalString(payload.organizationId, 'organizationId'),
          workitemId: requiredString(payload.workitemId, 'workitemId', 200),
          categories: optionalStringList(payload.categories, 'categories', { maxItems: 20, maxLength: 100, splitComma: true }),
          signal,
        }))
      }
      if (endpoint === 'linkCodeRelation') {
        if (typeof api.linkCodeRelation !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持关联代码资源。')
        }
        return ok(await api.linkCodeRelation({
          token,
          organizationId: optionalString(payload.organizationId, 'organizationId'),
          workitemId: requiredString(payload.workitemId, 'workitemId', 200),
          category: requiredString(payload.category, 'category', 50),
          projectId: requiredString(payload.projectId, 'projectId', 300),
          branchName: optionalString(payload.branchName, 'branchName', 400),
          commitSha: optionalString(payload.commitSha, 'commitSha', 200),
          mergeRequestId: optionalString(payload.mergeRequestId, 'mergeRequestId', 200),
          sourceBranch: optionalString(payload.sourceBranch, 'sourceBranch', 400),
          targetBranch: optionalString(payload.targetBranch, 'targetBranch', 400),
          title: optionalString(payload.title, 'title', 400),
          url: optionalString(payload.url, 'url', 1024),
          signal,
        }))
      }
      if (endpoint === 'unlinkCodeRelation') {
        if (typeof api.unlinkCodeRelation !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持解除代码关联。')
        }
        return ok(await api.unlinkCodeRelation({
          token,
          organizationId: optionalString(payload.organizationId, 'organizationId'),
          workitemId: requiredString(payload.workitemId, 'workitemId', 200),
          relationRecordId: requiredString(payload.relationRecordId, 'relationRecordId', 300),
          signal,
        }))
      }
      if (endpoint === 'createPullRequest') {
        if (typeof api.createChangeRequest !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持创建合并请求。')
        }
        const description = optionalString(payload.description, 'description', 400000)
        let reviewerUserIds = []
        if (payload.reviewerUserIds !== undefined && payload.reviewerUserIds !== null) {
          reviewerUserIds = optionalStringList(payload.reviewerUserIds, 'reviewerUserIds', {
            maxItems: 100, maxLength: 200, splitComma: true,
          })
        }
        let workItemIds = ''
        if (payload.workItemIds !== undefined && payload.workItemIds !== null) {
          if (Array.isArray(payload.workItemIds)) {
            workItemIds = optionalStringList(payload.workItemIds, 'workItemIds', { maxItems: 200, maxLength: 200 })
          } else if (typeof payload.workItemIds === 'string') {
            workItemIds = payload.workItemIds
          } else {
            throw rpcError('bad-request', '请求参数 workItemIds 无效。')
          }
        }
        let triggerAIReviewRun = false
        if (payload.triggerAIReviewRun !== undefined && payload.triggerAIReviewRun !== null) {
          if (typeof payload.triggerAIReviewRun !== 'boolean') {
            throw rpcError('bad-request', '请求参数 triggerAIReviewRun 无效。')
          }
          triggerAIReviewRun = payload.triggerAIReviewRun
        }
        return ok(await api.createChangeRequest({
          token,
          organizationId: optionalString(payload.organizationId, 'organizationId'),
          repositoryId: requiredString(payload.repositoryId, 'repositoryId', 300),
          title: requiredString(payload.title, 'title', 500),
          sourceBranch: requiredString(payload.sourceBranch, 'sourceBranch', 400),
          targetBranch: requiredString(payload.targetBranch, 'targetBranch', 400),
          description,
          reviewerUserIds,
          workItemIds,
          sourceProjectId: optionalString(payload.sourceProjectId, 'sourceProjectId', 300),
          targetProjectId: optionalString(payload.targetProjectId, 'targetProjectId', 300),
          triggerAIReviewRun,
          signal,
        }))
      }
      if (endpoint === 'getWorkItemRepositories') {
        if (typeof api.repositories !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持查询工作项关联仓库。')
        }
        return ok(await api.repositories({
          token,
          organizationId: optionalString(payload.organizationId, 'organizationId'),
          issueId: requiredString(payload.issueId, 'issueId', 200),
          signal,
        }))
      }

      if (endpoint === 'resolveIntegrationContext') {
        const organizationId = account.platform === 'codeup'
          ? requiredString(payload.organizationId, 'organizationId')
          : optionalString(payload.organizationId, 'organizationId')
        return await handleResolveIntegrationContext({
          payload,
          api,
          token,
          platform: account.platform,
          organizationId,
          workflowStore,
          signal,
        })
      }
      if (endpoint === 'cloneRepos') {
        const organizationId = account.platform === 'codeup'
          ? requiredString(payload.organizationId, 'organizationId')
          : optionalString(payload.organizationId, 'organizationId')
        const issueId = requiredString(payload.issueId, 'issueId')
        const mode = optionalString(payload.mode, 'mode', 30)
        const workflowId = optionalString(payload.workflowId, 'workflowId', 140)
        const integrationInput = optionalObject(payload.integration, 'integration')
        const rawBaseBranch = optionalString(payload.baseBranch, 'baseBranch', 300).trim()
        const baseBranch = rawBaseBranch ? normalizeBaseBranch(rawBaseBranch) : ''
        if (rawBaseBranch && !baseBranch) {
          throw rpcError('bad-request', `基线分支名称无效：${rawBaseBranch}`)
        }
        const worktreeBranch = optionalString(payload.worktreeBranch, 'worktreeBranch', 200) || issueId

        const validatedIntegration = mode === 'integration'
          ? await resolveCloneIntegrationGate({
              workflowStore, integrationInput, worktreeBranch, baseBranch,
            })
          : integrationInput

        const isIntegrationParent = mode === 'integration' && validatedIntegration?.role === 'parent' && !validatedIntegration?.sliceId
        const effectiveReuseBase = mode === 'integration'
          ? (isIntegrationParent ? (validatedIntegration?.integrationBaseBranch || 'origin/master') : validatedIntegration?.integrationBranch)
          : (baseBranch || (mode === 'direct' ? 'origin/master' : ''))
        const verifyReuse = createReuseVerifier({
          workflowStore,
          workflowId,
          taskId: issueId,
          serialNumber: optionalString(payload.serialNumber, 'serialNumber', 120),
          mode,
          baseBranch: effectiveReuseBase,
          integration: validatedIntegration,
        })

        const repoData = await api.repositories({
          token,
          organizationId,
          issueId,
          signal,
        })
        const repositories = Array.isArray(repoData?.repositories) ? repoData.repositories : []
        if (repositories.length === 0) {
          return ok({
            empty: true,
            baseDir: cloneService.baseDir(),
            results: [],
          })
        }
        const cloneResult = await cloneService.cloneRepositories({
          repositories,
          username: repoData?.user?.username || account.username,
          token,
          platform: account.platform,
          ...(baseBranch ? { baseBranch } : {}),
          ...(mode ? { mode } : {}),
          ...(validatedIntegration ? { integration: validatedIntegration } : {}),
          verifyReuse,
          worktreeBranch: isIntegrationParent ? validatedIntegration.integrationBranch : (validatedIntegration?.sliceBranch || worktreeBranch),
          signal,
        })

        await recordTaskCloneOutcome({
          workflowStore, workflowId, mode, baseBranch, worktreeBranch, cloneResult,
        })
        return ok(cloneResult)
      }
      if (endpoint === 'listRepos') {
        if (typeof api.listRepositories !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持获取仓库列表。')
        }
        return ok(await api.listRepositories({
          token,
          organizationId: optionalString(payload.organizationId, 'organizationId'),
          search: optionalString(payload.search, 'search', 200),
          page: optionalInteger(payload.page, 'page', 1, 1, 10000),
          pageSize: optionalInteger(payload.pageSize, 'pageSize', 20, 1, 100),
          signal,
        }))
      }
      if (endpoint === 'cloneRepo') {
        if (typeof api.repository !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持克隆仓库。')
        }
        const organizationId = account.platform === 'codeup'
          ? requiredString(payload.organizationId, 'organizationId')
          : optionalString(payload.organizationId, 'organizationId')
        const repositoryId = requiredString(payload.repositoryId, 'repositoryId', 300)
        const repoData = await api.repository({
          token,
          organizationId,
          repositoryId,
          signal,
        })
        const repository = repoData?.repository
        if (!repository) {
          return ok({
            empty: true,
            baseDir: cloneService.baseDir(),
            results: [],
          })
        }
        const branch = optionalString(payload.branch, 'branch', 300)
        const prActionMode = optionalString(payload.prActionMode, 'prActionMode', 20)
        if (prActionMode && prActionMode !== 'review' && prActionMode !== 'modify') {
          throw rpcError('bad-request', `不支持的 PR 处理模式：${prActionMode}`)
        }
        const workflowId = optionalString(payload.workflowId, 'workflowId', 140)
        const verifyReuse = prActionMode
          ? createReuseVerifier({
              workflowStore,
              workflowId,
              mode: prActionMode === 'modify' ? 'pr-modify' : 'pr-review',
            })
          : null

        const cloneResult = await cloneService.cloneRepositories({
          repositories: [repository],
          username: repoData?.user?.username || account.username,
          token,
          platform: account.platform,
          branch,
          ...(prActionMode ? { prActionMode } : {}),
          ...(verifyReuse ? { verifyReuse } : {}),
          signal,
        })

        await recordPrCloneOutcome({ workflowStore, workflowId, branch, cloneResult })
        return ok(cloneResult)
      }
      if (endpoint === 'listPrs') {
        if (typeof api.listPullRequests !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持获取 PR 列表。')
        }
        return ok(await api.listPullRequests({
          token,
          organizationId: optionalString(payload.organizationId, 'organizationId'),
          repositoryId: optionalString(payload.repositoryId, 'repositoryId', 300) || 'all',
          state: optionalString(payload.state, 'state', 30) || 'all',
          search: optionalString(payload.search, 'search', 200),
          page: optionalInteger(payload.page, 'page', 1, 1, 10000),
          pageSize: optionalInteger(payload.pageSize, 'pageSize', 20, 1, 100),
          signal,
        }))
      }
      if (endpoint === 'prDetail') {
        if (typeof api.pullRequestDetail !== 'function') {
          throw rpcError('bad-request', '当前平台暂不支持获取 PR 详情。')
        }
        const organizationId = account.platform === 'codeup'
          ? requiredString(payload.organizationId, 'organizationId')
          : optionalString(payload.organizationId, 'organizationId')
        return ok(await api.pullRequestDetail({
          token,
          organizationId,
          pullRequestId: requiredString(payload.pullRequestId, 'pullRequestId', 300),
          signal,
        }))
      }
      throw rpcError('bad-request', '不支持的工作台请求。')
    } catch (error) {
      if (!retried && tokenSource === 'oauth' && error instanceof CodeupError
        && error.details?.status === 401) {
        try {
          await codeupOAuth.getAccessToken(account.id, { forceRefresh: true, failedToken: token })
        } catch {}
        return await dispatch(endpoint, rawPayload, signal, peer, true)
      }
      const result = failure(error)
      if (token && result.error.message.includes(token)) {
        result.error.message = result.error.message.replaceAll(token, '[redacted]')
      }
      return result
    }
  }

  ctx.inject(['connection', 'webServer'], (scoped) => {
    const connection = scoped.get('connection')
    const webServer = scoped.get('webServer')
    if (typeof webServer?.register !== 'function') return
    // DSH >= 0.2.2-rc.2: the WebServer admits the request (auth defaults to
    // 'required') and passes the Peer as the trailing handler argument.
    scoped.effect(() => webServer.register({
      kind: 'prefix',
      path: RPC_CHANNEL,
      auth: 'required',
      handler: (req, res, peer) => serveRpc(req, res, connection, dispatch, peer),
    }), 'git-workbench: issue RPC route')
  })
}
