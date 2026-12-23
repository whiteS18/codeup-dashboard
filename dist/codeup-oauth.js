// Host-side Yunxiao (Codeup) OAuth 2.0 browser login.
// Authorization code + PKCE (S256), dynamic client registration, refresh-token rotation.
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import { CODEUP_API_BASE_URL } from './codeup.js'

const RECORD_SCOPE = 'dsh-dev-dashboard'
const METADATA_TTL_MS = 10 * 60 * 1000
const REFRESH_SKEW_MS = 60 * 1000
const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000
const DEFAULT_CLIENT_NAME = 'DSH Dev Dashboard'
const CALLBACK_PATH = '/callback'

export class CodeupOAuthError extends Error {
  constructor(code, message, details = {}) {
    super(message)
    this.name = 'CodeupOAuthError'
    this.code = code
    this.details = details
    if (details?.oauthError) this.oauthError = details.oauthError
  }
}

function asString(value) {
  return typeof value === 'string' ? value : ''
}

function isOk(response) {
  if (typeof response?.ok === 'boolean') return response.ok
  const status = Number(response?.status) || 0
  return status >= 200 && status < 300
}

function secureEndpoint(value) {
  let url
  try { url = new URL(String(value || '')) } catch { return null }
  if (url.username || url.password) return null
  if (url.protocol === 'https:') return url
  if (url.protocol === 'http:' && (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '[::1]')) return url
  return null
}

function requireEndpoint(metadata, key) {
  const url = secureEndpoint(metadata?.[key])
  if (!url) throw new CodeupOAuthError('oauth-discovery-failed', 'OAuth 元数据缺少有效的 ' + key + '。')
  return url.toString()
}

async function readResponse(response) {
  let text = ''
  try { text = await response.text() } catch {}
  let json = null
  if (text) {
    try { json = JSON.parse(text) } catch {}
  }
  return { ok: isOk(response), status: Number(response?.status) || 0, json, text }
}

function responseMessage(response) {
  const json = response?.json
  if (json && typeof json === 'object' && !Array.isArray(json)) {
    for (const key of ['error_description', 'errorMessage', 'message', 'error']) {
      if (typeof json[key] === 'string' && json[key]) return json[key]
    }
  }
  const text = String(response?.text || '').replace(/[\s\r\n]+/g, ' ').trim()
  if (text) return text.slice(0, 240)
  return 'HTTP ' + (response?.status || '未知')
}

function requestError(label, response) {
  const error = new CodeupOAuthError('oauth-request-failed', label + '（HTTP ' + response.status + '）：' + responseMessage(response))
  if (response?.json && typeof response.json.error === 'string') error.oauthError = response.json.error
  return error
}

function tokenNumber(value) {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : null
}

export function codeupOAuthRecordKey(accountId) {
  const id = String(accountId ?? '')
  const segment = /^[a-z][a-z0-9-]*$/.test(id)
    ? 'codeup-oauth-' + id
    : 'codeup-oauth-' + createHash('sha256').update(id).digest('hex').slice(0, 32)
  return RECORD_SCOPE + '/' + segment
}

export function createPkce() {
  const verifier = randomBytes(64).toString('base64url')
  return {
    verifier,
    challenge: createHash('sha256').update(verifier).digest('base64url'),
    method: 'S256',
  }
}

export async function discoverCodeupOAuthMetadata(baseUrl = CODEUP_API_BASE_URL, fetchImpl = globalThis.fetch) {
  const metadataUrl = new URL('/.well-known/oauth-authorization-server', baseUrl)
  const response = await readResponse(await fetchImpl(metadataUrl, { headers: { accept: 'application/json' } }))
  if (!response.ok) throw requestError('云效 OAuth 元数据发现失败', response)
  if (!response.json || typeof response.json !== 'object' || Array.isArray(response.json)) {
    throw new CodeupOAuthError('oauth-discovery-failed', '云效 OAuth 元数据格式无效。')
  }
  const metadata = {
    ...response.json,
    authorization_endpoint: requireEndpoint(response.json, 'authorization_endpoint'),
    token_endpoint: requireEndpoint(response.json, 'token_endpoint'),
    registration_endpoint: requireEndpoint(response.json, 'registration_endpoint'),
  }
  if (metadata.issuer !== undefined) {
    let issuer
    try { issuer = new URL(String(metadata.issuer)) } catch {
      throw new CodeupOAuthError('oauth-discovery-failed', '云效 OAuth 元数据的 issuer 无效。')
    }
    if (issuer.origin !== new URL(baseUrl).origin) {
      throw new CodeupOAuthError('oauth-discovery-failed', '云效 OAuth 的 issuer 与站点不一致。')
    }
  }
  return metadata
}

export function buildCodeupAuthorizeUrl(metadata, { clientId, redirectUri, state, codeChallenge }) {
  const url = new URL(requireEndpoint(metadata, 'authorization_endpoint'))
  const params = {
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  }
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)
  return url.toString()
}

export async function registerCodeupOAuthClient({
  metadata, redirectUri, fetchImpl = globalThis.fetch, clientName = DEFAULT_CLIENT_NAME,
}) {
  const payload = {
    client_name: clientName,
    redirect_uris: [redirectUri],
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
  }
  const response = await readResponse(await fetchImpl(metadata.registration_endpoint, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  }))
  if (!response.ok) throw requestError('云效 OAuth 客户端注册失败', response)
  const json = response.json
  if (!json || typeof json !== 'object' || Array.isArray(json) || typeof json.client_id !== 'string' || !json.client_id) {
    throw new CodeupOAuthError('oauth-registration-failed', '云效 OAuth 客户端注册未返回 client_id。')
  }
  return { clientId: json.client_id, tokenEndpointAuthMethod: json.token_endpoint_auth_method || 'none' }
}

async function tokenRequest(fetchImpl, metadata, form, label) {
  const response = await readResponse(await fetchImpl(metadata.token_endpoint, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
    body: form,
  }))
  if (!response.ok) throw requestError(label, response)
  const json = response.json
  if (!json || typeof json !== 'object' || Array.isArray(json) || typeof json.access_token !== 'string' || !json.access_token) {
    throw new CodeupOAuthError('oauth-invalid-token-response', '云效令牌端点未返回 access_token。')
  }
  return json
}

export async function exchangeCodeForTokens({
  metadata, clientId, redirectUri, code, codeVerifier, fetchImpl = globalThis.fetch,
}) {
  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    code_verifier: codeVerifier,
  })
  return tokenRequest(fetchImpl, metadata, form, '云效授权码换令牌失败')
}

export async function refreshCodeupTokens({
  metadata, clientId, refreshToken, fetchImpl = globalThis.fetch,
}) {
  const form = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: clientId,
  })
  return tokenRequest(fetchImpl, metadata, form, '刷新云效登录失败')
}

async function fetchCodeupProfile(baseUrl, accessToken, fetchImpl) {
  const url = new URL('/oapi/v1/platform/user', baseUrl)
  const response = await readResponse(await fetchImpl(url, {
    headers: { accept: 'application/json', authorization: 'Bearer ' + accessToken },
  }))
  if (!response.ok) throw new CodeupOAuthError('oauth-profile-failed', '读取云效用户信息失败。')
  const data = response.json
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new CodeupOAuthError('oauth-profile-failed', '云效用户信息格式无效。')
  }
  return {
    id: asString(data.id),
    username: asString(data.username),
    name: asString(data.name),
  }
}

function stateMatches(actual, expected) {
  const left = Buffer.from(String(actual))
  const right = Buffer.from(String(expected))
  return left.length === right.length && timingSafeEqual(left, right)
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char])
}

function htmlPage(res, status, title, message) {
  const body = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<title>' + escapeHtml(title) + '</title>'
    + '<style>body{font:16px/1.7 system-ui,sans-serif;max-width:640px;margin:12vh auto;padding:0 24px;color:#1f2328}h1{font-size:22px}p{color:#59636e}</style></head><body>'
    + '<h1>' + escapeHtml(title) + '</h1><p>' + escapeHtml(message) + '</p></body></html>'
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
    connection: 'close',
  })
  res.end(body)
}

export function startOAuthCallbackServer({ state, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  let resolveCode, rejectCode
  const codePromise = new Promise((resolve, reject) => { resolveCode = resolve; rejectCode = reject })
  codePromise.catch(() => {})
  let settled = false
  let closed = false
  let timer = null
  let server = null

  function close(force = false) {
    if (closed) return
    closed = true
    if (timer) clearTimeout(timer)
    if (server) {
      server.close()
      if (force) server.closeAllConnections?.()
    }
  }

  function finishReject(error) {
    if (settled) return
    settled = true
    rejectCode(error)
  }

  function finishResolve(code) {
    if (settled) return
    settled = true
    resolveCode(code)
  }

  server = createServer((req, res) => {
    let url
    try { url = new URL(req.url ?? '/', 'http://127.0.0.1') } catch {
      htmlPage(res, 400, '请求无效', '回调地址无法解析。')
      return
    }
    if (url.pathname !== CALLBACK_PATH) { htmlPage(res, 404, '页面不存在', '这是云效账号授权的本地回调服务。'); return }
    if (req.method !== 'GET') { htmlPage(res, 405, '请求方式不支持', '回调只接受 GET 请求。'); return }
    if (!stateMatches(url.searchParams.get('state') ?? '', state)) {
      htmlPage(res, 400, '状态校验失败', '这不是本次授权发起的回调，已忽略。')
      return
    }
    if (settled) { htmlPage(res, 400, '回调已处理', '本次授权回调已经处理过，可以直接关闭此页面。'); return }
    const error = url.searchParams.get('error')
    if (error) {
      const description = url.searchParams.get('error_description') || ''
      htmlPage(res, 400, '授权未完成', '云效返回：' + error + (description ? ' - ' + description : ''))
      finishReject(new CodeupOAuthError('oauth-denied', '云效授权未完成：' + error + (description ? ' - ' + description : '')))
      return
    }
    const code = url.searchParams.get('code')
    if (!code) {
      htmlPage(res, 400, '授权回调缺少 code', '未完成授权，请回到 DSH 重试。')
      finishReject(new CodeupOAuthError('oauth-callback-invalid', '云效授权回调缺少 code。'))
      return
    }
    htmlPage(res, 200, '授权回调成功', '已收到云效授权，正在完成登录。请回到 DSH 查看连接状态，此页面可以关闭。')
    finishResolve(code)
  })

  return new Promise((resolve, reject) => {
    const onStartError = (error) => {
      reject(new CodeupOAuthError('oauth-callback-failed', '启动云效登录回调服务失败：' + (error?.message || '未知错误')))
    }
    server.once('error', onStartError)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', onStartError)
      server.on('error', () => {
        finishReject(new CodeupOAuthError('oauth-callback-failed', '云效登录回调服务异常。'))
        close(true)
      })
      const address = server.address()
      const redirectUri = 'http://127.0.0.1:' + address.port + CALLBACK_PATH
      timer = setTimeout(() => {
        finishReject(new CodeupOAuthError('oauth-timeout', '等待云效授权超时，请重新发起登录。'))
        close(true)
      }, timeoutMs)
      timer.unref?.()
      resolve({
        redirectUri,
        codePromise,
        close,
        cancel(reason = '已取消云效登录') {
          finishReject(new CodeupOAuthError('oauth-cancelled', reason))
          close(true)
        },
      })
    })
  })
}

function grantFromTokens(tokens, { baseUrl, clientId, previous = null, nowMs, profile = undefined }) {
  const expiresIn = tokenNumber(tokens.expires_in)
  const refreshExpiresIn = tokenNumber(tokens.refresh_token_expires_in ?? tokens.refresh_expires_in)
  return {
    version: 1,
    baseUrl,
    clientId,
    accessToken: tokens.access_token,
    refreshToken: typeof tokens.refresh_token === 'string' && tokens.refresh_token
      ? tokens.refresh_token
      : previous?.refreshToken || '',
    tokenType: typeof tokens.token_type === 'string' && tokens.token_type ? tokens.token_type : 'Bearer',
    scope: typeof tokens.scope === 'string' ? tokens.scope : previous?.scope || '',
    obtainedAt: nowMs,
    expiresAt: expiresIn === null ? previous?.expiresAt ?? null : nowMs + expiresIn * 1000,
    refreshExpiresAt: refreshExpiresIn === null
      ? previous?.refreshExpiresAt ?? null
      : nowMs + refreshExpiresIn * 1000,
    profile: profile === undefined ? previous?.profile ?? null : profile,
  }
}

function validGrant(grant) {
  return Boolean(grant && typeof grant === 'object' && grant.version === 1
    && typeof grant.baseUrl === 'string' && grant.baseUrl
    && typeof grant.clientId === 'string' && grant.clientId
    && typeof grant.accessToken === 'string' && grant.accessToken)
}

function sameGrant(left, right) {
  return Boolean(left && right
    && left.clientId === right.clientId
    && left.accessToken === right.accessToken
    && (left.refreshToken || '') === (right.refreshToken || ''))
}

export function createCodeupOAuth({
  getCredentials,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  timeoutMs = DEFAULT_TIMEOUT_MS,
  clientName = DEFAULT_CLIENT_NAME,
  baseUrl = CODEUP_API_BASE_URL,
} = {}) {
  if (typeof fetchImpl !== 'function') throw new CodeupOAuthError('fetch-unavailable', '当前环境不支持云效 OAuth HTTP 请求。')
  const metadataCache = new Map()
  const attempts = new Map()
  const refreshing = new Map()
  let disposed = false

  function credentials() {
    try { return typeof getCredentials === 'function' ? getCredentials() : getCredentials } catch { return undefined }
  }

  async function metadataFor(force = false) {
    const cached = metadataCache.get(baseUrl)
    if (!force && cached && now() - cached.at < METADATA_TTL_MS) return cached.value
    const value = await discoverCodeupOAuthMetadata(baseUrl, fetchImpl)
    metadataCache.set(baseUrl, { at: now(), value })
    return value
  }

  async function readGrant(accountId) {
    const service = credentials()
    if (typeof service?.readRecord !== 'function') return null
    const record = await service.readRecord(codeupOAuthRecordKey(accountId))
    if (!record) return null
    if (record.kind !== 'grant' || !validGrant(record.payload)) {
      throw new CodeupOAuthError('oauth-corrupt', '云效登录凭据格式无效，请重新登录云效账号。')
    }
    return record.payload
  }

  function publicAttempt(attempt) {
    if (!attempt) return null
    const value = { id: attempt.id, state: attempt.state, error: attempt.error || '' }
    if (attempt.state === 'pending') {
      value.authorizeUrl = attempt.authorizeUrl
      value.expiresAt = attempt.expiresAt
    }
    return value
  }

  async function status(accountId) {
    let grant = null
    let credentialError = ''
    try { grant = await readGrant(accountId) } catch (error) { credentialError = error?.message || '读取云效登录凭据失败。' }
    const attempt = attempts.get(accountId)
    return {
      connected: Boolean(grant),
      profile: grant?.profile ? { username: grant.profile.username || '', name: grant.profile.name || '' } : null,
      expiresAt: typeof grant?.expiresAt === 'number' ? grant.expiresAt : null,
      hasRefreshToken: Boolean(grant?.refreshToken),
      credentialError,
      attempt: publicAttempt(attempt),
    }
  }

  async function cancel(accountId) {
    const attempt = attempts.get(accountId)
    if (attempt?.state === 'pending') {
      attempt.state = 'cancelled'
      attempt.error = ''
      attempt.callback.cancel('已取消云效登录')
    }
  }

  async function finishAttempt(accountId, attempt) {
    try {
      const code = await attempt.callback.codePromise
      if (attempt.state !== 'pending') return
      const tokens = await exchangeCodeForTokens({
        metadata: attempt.metadata,
        clientId: attempt.clientId,
        redirectUri: attempt.redirectUri,
        code,
        codeVerifier: attempt.codeVerifier,
        fetchImpl,
      })
      if (attempt.state !== 'pending') return
      let profile = null
      try { profile = await fetchCodeupProfile(baseUrl, tokens.access_token, fetchImpl) } catch {}
      if (attempt.state !== 'pending') return
      const grant = grantFromTokens(tokens, { baseUrl, clientId: attempt.clientId, nowMs: now(), profile })
      let stored = false
      await credentials().modifyRecord(codeupOAuthRecordKey(accountId), async () => {
        if (attempts.get(accountId) !== attempt || attempt.state !== 'pending') return undefined
        stored = true
        return { kind: 'grant', payload: grant }
      })
      if (stored && attempts.get(accountId) === attempt) {
        attempt.state = 'authorized'
        attempt.error = ''
      }
    } catch (error) {
      if (attempt.state === 'pending') {
        attempt.state = error?.code === 'oauth-cancelled' ? 'cancelled' : 'failed'
        attempt.error = error?.message || '云效账号授权失败。'
      }
    } finally {
      attempt.callback.close()
    }
  }

  async function startLogin(accountId) {
    if (disposed) throw new CodeupOAuthError('oauth-unavailable', '插件已卸载，无法发起云效登录。')
    const service = credentials()
    if (typeof service?.readRecord !== 'function' || typeof service?.modifyRecord !== 'function') {
      throw new CodeupOAuthError('oauth-unavailable', '当前 DSH 环境不支持云效网页登录，请继续使用个人访问令牌。')
    }
    const old = attempts.get(accountId)
    if (old?.state === 'pending') {
      old.state = 'cancelled'
      old.error = ''
      old.callback.cancel('已开始新的云效授权')
    }
    let callback = null
    try {
      const state = randomBytes(32).toString('base64url')
      const pkce = createPkce()
      callback = await startOAuthCallbackServer({ state, timeoutMs })
      const metadata = await metadataFor(true)
      const { clientId } = await registerCodeupOAuthClient({
        metadata, redirectUri: callback.redirectUri, fetchImpl, clientName,
      })
      const authorizeUrl = buildCodeupAuthorizeUrl(metadata, {
        clientId, redirectUri: callback.redirectUri, state, codeChallenge: pkce.challenge,
      })
      const startedAt = now()
      const attempt = {
        id: randomUUID(),
        state: 'pending',
        error: '',
        startedAt,
        expiresAt: startedAt + timeoutMs,
        authorizeUrl,
        redirectUri: callback.redirectUri,
        clientId,
        codeVerifier: pkce.verifier,
        metadata,
        callback,
      }
      attempts.set(accountId, attempt)
      void finishAttempt(accountId, attempt)
      return { attemptId: attempt.id, authorizeUrl, expiresAt: attempt.expiresAt }
    } catch (error) {
      if (callback) callback.cancel('云效登录启动失败')
      if (error instanceof CodeupOAuthError) throw error
      throw new CodeupOAuthError('oauth-start-failed', '启动云效授权失败，请重试。')
    }
  }

  async function refreshGrant(accountId, grant) {
    let tokens
    try {
      const metadata = await metadataFor()
      tokens = await refreshCodeupTokens({
        metadata, clientId: grant.clientId, refreshToken: grant.refreshToken, fetchImpl,
      })
    } catch (error) {
      if (error?.oauthError === 'invalid_grant') {
        try {
          const service = credentials()
          const current = await readGrant(accountId)
          if (current && sameGrant(current, grant) && typeof service?.deleteRecord === 'function') {
            await service.deleteRecord(codeupOAuthRecordKey(accountId))
          }
        } catch {}
        throw new CodeupOAuthError('oauth-expired', '云效登录已过期，请重新登录云效账号。')
      }
      if (error instanceof CodeupOAuthError) throw error
      throw new CodeupOAuthError('oauth-refresh-failed', '刷新云效登录失败，请检查网络后重试。')
    }
    const next = grantFromTokens(tokens, { baseUrl, clientId: grant.clientId, previous: grant, nowMs: now() })
    let stored = false
    try {
      await credentials().modifyRecord(codeupOAuthRecordKey(accountId), async current => {
        if (current?.kind !== 'grant' || !sameGrant(current.payload, grant)) return undefined
        stored = true
        return { kind: 'grant', payload: next }
      })
    } catch {
      throw new CodeupOAuthError('oauth-refresh-failed', '保存刷新后的云效登录失败，请重试。')
    }
    if (stored) return next.accessToken
    const latest = await readGrant(accountId)
    if (latest?.accessToken) return latest.accessToken
    throw new CodeupOAuthError('oauth-expired', '云效登录已更新，请重新登录云效账号。')
  }

  async function getAccessToken(accountId, { forceRefresh = false, failedToken = '' } = {}) {
    const service = credentials()
    if (typeof service?.readRecord !== 'function') return null
    const grant = await readGrant(accountId)
    if (!grant) return null
    const nowMs = now()
    const expiring = typeof grant.expiresAt === 'number' && nowMs >= grant.expiresAt - REFRESH_SKEW_MS
    if (!forceRefresh && !expiring) return grant.accessToken
    if (forceRefresh && failedToken && grant.accessToken !== failedToken && !expiring) return grant.accessToken
    if (!grant.refreshToken || (typeof grant.refreshExpiresAt === 'number' && nowMs >= grant.refreshExpiresAt)) {
      throw new CodeupOAuthError('oauth-expired', '云效登录已过期，请重新登录云效账号。')
    }
    const inflight = refreshing.get(accountId)
    if (inflight) return inflight
    const task = refreshGrant(accountId, grant)
    const tracked = task.finally(() => {
      if (refreshing.get(accountId) === tracked) refreshing.delete(accountId)
    })
    refreshing.set(accountId, tracked)
    return tracked
  }

  async function logout(accountId) {
    const attempt = attempts.get(accountId)
    if (attempt?.state === 'pending') {
      attempt.state = 'cancelled'
      attempt.error = ''
      attempt.callback.cancel('已退出云效登录')
    }
    attempts.delete(accountId)
    const service = credentials()
    if (typeof service?.deleteRecord === 'function') await service.deleteRecord(codeupOAuthRecordKey(accountId))
  }

  function dispose() {
    disposed = true
    for (const attempt of attempts.values()) {
      if (attempt?.state === 'pending') {
        attempt.state = 'cancelled'
        attempt.error = ''
        attempt.callback.cancel('插件已卸载')
      }
    }
  }

  return { startLogin, status, cancel, logout, getAccessToken, dispose }
}
