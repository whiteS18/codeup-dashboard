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
          scope: optionalString(payload.scope, 'scope', 30) || 'all',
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
          scope: optionalString(payload.scope, 'scope', 30) || 'all',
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
          pageSize: optionalInteger(payload.pageSize, 'pageSize', 100, 1, 200),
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
