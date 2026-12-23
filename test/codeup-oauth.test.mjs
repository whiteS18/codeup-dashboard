import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createCodeupApi } from '../src/codeup.js'
import {
  codeupOAuthRecordKey,
  createCodeupOAuth,
} from '../src/codeup-oauth.js'

const BASE = 'https://openapi-rdc.aliyuncs.com'
const KEY = codeupOAuthRecordKey('account-1')
const METADATA = {
  issuer: BASE,
  authorization_endpoint: 'https://account-devops.example.test/v1/oauth2/authorize',
  token_endpoint: BASE + '/v1/oauth2/token',
  registration_endpoint: BASE + '/v1/oauth2/register',
  code_challenge_methods_supported: ['S256'],
  grant_types_supported: ['authorization_code', 'refresh_token'],
}

function reply(status, body) {
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() { return text },
  }
}

function createCredentials(records = new Map()) {
  return {
    records,
    async readRecord(key) {
      const record = records.get(key)
      return record ? { kind: record.kind, payload: record.payload } : undefined
    },
    async modifyRecord(key, mutate) {
      const current = records.get(key)
      const next = await mutate(current ? { kind: current.kind, payload: current.payload } : undefined)
      if (next !== undefined) records.set(key, next)
      return next
    },
    async deleteRecord(key) { records.delete(key) },
  }
}

async function waitFor(check, timeoutMs = 3000) {
  const startedAt = Date.now()
  while (Date.now() - startedAt < timeoutMs) {
    const value = await check()
    if (value) return value
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error('timed out waiting for condition')
}

function seededGrant(overrides = {}) {
  return {
    kind: 'grant',
    payload: {
      version: 1,
      baseUrl: BASE,
      clientId: 'client-1',
      accessToken: 'oat-old',
      refreshToken: 'ort-old',
      tokenType: 'Bearer',
      scope: 'codeup:read_write',
      obtainedAt: 1000,
      expiresAt: 4000,
      refreshExpiresAt: null,
      profile: { id: 'u-1', username: 'tester', name: 'Tester' },
      ...overrides,
    },
  }
}

test('Codeup OAuth login runs discovery, DCR, PKCE callback, token exchange and grant storage', async () => {
  const credentials = createCredentials()
  let registration
  let tokenForm = {}
  let profileAuthorization = ''
  const fetchImpl = async (url, init = {}) => {
    const href = String(url)
    if (href === BASE + '/.well-known/oauth-authorization-server') return reply(200, METADATA)
    if (href === METADATA.registration_endpoint) {
      registration = JSON.parse(init.body)
      return reply(200, { client_id: 'client-xyz', token_endpoint_auth_method: 'none' })
    }
    if (href === METADATA.token_endpoint) {
      tokenForm = Object.fromEntries(new URLSearchParams(String(init.body)))
      return reply(200, {
        access_token: 'oat-access-1', refresh_token: 'ort-refresh-1', token_type: 'Bearer',
        expires_in: 3600, scope: 'codeup:read_write',
      })
    }
    if (href === BASE + '/oapi/v1/platform/user') {
      profileAuthorization = init.headers.authorization
      return reply(200, { id: 'u-1', username: 'yunxiao-tester', name: 'Yunxiao Tester' })
    }
    throw new Error('unexpected fetch ' + href)
  }
  const oauth = createCodeupOAuth({
    getCredentials: () => credentials, fetchImpl, now: () => 1_000_000, timeoutMs: 5000,
  })
  try {
    const started = await oauth.startLogin('account-1')
    const authorize = new URL(started.authorizeUrl)
    assert.equal(authorize.origin + authorize.pathname, METADATA.authorization_endpoint)
    assert.equal(authorize.searchParams.get('response_type'), 'code')
    assert.equal(authorize.searchParams.get('client_id'), 'client-xyz')
    assert.equal(authorize.searchParams.get('code_challenge_method'), 'S256')
    assert.ok(authorize.searchParams.get('code_challenge'))
    assert.equal(authorize.searchParams.get('scope'), null)
    assert.equal(registration.token_endpoint_auth_method, 'none')
    assert.deepEqual(registration.redirect_uris, [authorize.searchParams.get('redirect_uri')])
    assert.deepEqual(registration.grant_types, ['authorization_code', 'refresh_token'])
    assert.equal((await oauth.status('account-1')).attempt.state, 'pending')

    const redirectUri = authorize.searchParams.get('redirect_uri')
    const wrong = await fetch(redirectUri + '?code=bad&state=wrong')
    assert.equal(wrong.status, 400)
    assert.equal((await oauth.status('account-1')).attempt.state, 'pending')

    const correct = await fetch(redirectUri + '?code=code-123&state=' + encodeURIComponent(authorize.searchParams.get('state')))
    assert.equal(correct.status, 200)
    const settled = await waitFor(async () => {
      const status = await oauth.status('account-1')
      return status.attempt?.state === 'authorized' ? status : null
    })
    assert.equal(settled.connected, true)
    assert.equal(settled.profile.username, 'yunxiao-tester')
    assert.equal(settled.attempt.state, 'authorized')
    assert.equal(tokenForm.grant_type, 'authorization_code')
    assert.equal(tokenForm.code, 'code-123')
    assert.equal(tokenForm.client_id, 'client-xyz')
    assert.equal(tokenForm.redirect_uri, redirectUri)
    assert.equal(createHash('sha256').update(tokenForm.code_verifier).digest('base64url'),
      authorize.searchParams.get('code_challenge'))
    assert.equal(profileAuthorization, 'Bearer oat-access-1')

    const record = credentials.records.get(KEY)
    assert.equal(record.kind, 'grant')
    assert.equal(record.payload.accessToken, 'oat-access-1')
    assert.equal(record.payload.refreshToken, 'ort-refresh-1')
    assert.equal(record.payload.expiresAt, 1_000_000 + 3_600_000)
    assert.equal(record.payload.profile.username, 'yunxiao-tester')
    assert.equal(await oauth.getAccessToken('account-1'), 'oat-access-1')
    assert.equal(JSON.stringify(settled).includes('oat-access-1'), false)
    assert.equal(JSON.stringify(settled).includes('ort-refresh-1'), false)
  } finally {
    oauth.dispose()
  }
})

test('refreshing is single-flight, rotates tokens, preserves the profile and uses no client secret', async () => {
  const credentials = createCredentials(new Map([[KEY, seededGrant()]]))
  let tokenRequests = 0
  let tokenForm = {}
  const fetchImpl = async (url, init = {}) => {
    const href = String(url)
    if (href === BASE + '/.well-known/oauth-authorization-server') return reply(200, METADATA)
    if (href === METADATA.token_endpoint) {
      tokenRequests += 1
      tokenForm = Object.fromEntries(new URLSearchParams(String(init.body)))
      return reply(200, {
        access_token: 'oat-new', refresh_token: 'ort-new', token_type: 'Bearer',
        expires_in: 7200, refresh_token_expires_in: 50_000,
      })
    }
    throw new Error('unexpected fetch ' + href)
  }
  const oauth = createCodeupOAuth({ getCredentials: () => credentials, fetchImpl, now: () => 5000 })
  try {
    const tokens = await Promise.all([
      oauth.getAccessToken('account-1'),
      oauth.getAccessToken('account-1'),
    ])
    assert.deepEqual(tokens, ['oat-new', 'oat-new'])
    assert.equal(tokenRequests, 1)
    assert.equal(tokenForm.grant_type, 'refresh_token')
    assert.equal(tokenForm.refresh_token, 'ort-old')
    assert.equal(tokenForm.client_id, 'client-1')
    assert.equal(Object.hasOwn(tokenForm, 'client_secret'), false)
    const record = credentials.records.get(KEY)
    assert.equal(record.payload.accessToken, 'oat-new')
    assert.equal(record.payload.refreshToken, 'ort-new')
    assert.equal(record.payload.profile.username, 'tester')
    assert.equal(record.payload.expiresAt, 5000 + 7_200_000)
    assert.equal(record.payload.refreshExpiresAt, 5000 + 50_000 * 1000)
  } finally {
    oauth.dispose()
  }
})

test('invalid_grant deletes the stored grant while a transient refresh failure keeps it', async () => {
  const credentials = createCredentials(new Map([[KEY, seededGrant()]]))
  const invalid = createCodeupOAuth({
    getCredentials: () => credentials, now: () => 5000,
    fetchImpl: async (url) => {
      const href = String(url)
      if (href === BASE + '/.well-known/oauth-authorization-server') return reply(200, METADATA)
      if (href === METADATA.token_endpoint) return reply(400, { error: 'invalid_grant', error_description: 'refresh token expired' })
      throw new Error('unexpected fetch ' + href)
    },
  })
  await assert.rejects(invalid.getAccessToken('account-1'), error => error.code === 'oauth-expired')
  assert.equal(credentials.records.has(KEY), false)
  invalid.dispose()

  const retained = createCredentials(new Map([[KEY, seededGrant()]]))
  const offline = createCodeupOAuth({
    getCredentials: () => retained, now: () => 5000,
    fetchImpl: async (url) => {
      const href = String(url)
      if (href === BASE + '/.well-known/oauth-authorization-server') return reply(200, METADATA)
      if (href === METADATA.token_endpoint) throw new TypeError('fetch failed')
      throw new Error('unexpected fetch ' + href)
    },
  })
  await assert.rejects(offline.getAccessToken('account-1'), error => error.code === 'oauth-refresh-failed')
  assert.equal(retained.records.has(KEY), true)
  offline.dispose()
})

test('Codeup API sends OAuth tokens as Authorization Bearer and keeps PATs on x-yunxiao-token', async () => {
  const seen = []
  const fetchImpl = async (url, init) => {
    seen.push(init.headers)
    return reply(200, { id: 'issue-1', subject: 'Test workitem' })
  }
  const api = createCodeupApi(fetchImpl)
  await api.detail({ token: 'oat-access-1', organizationId: 'org-1', issueId: 'issue-1' })
  assert.equal(seen[0].authorization, 'Bearer oat-access-1')
  assert.equal(seen[0]['x-yunxiao-token'], undefined)
  await api.detail({ token: 'pt-personal-token', organizationId: 'org-1', issueId: 'issue-1' })
  assert.equal(seen[1]['x-yunxiao-token'], 'pt-personal-token')
  assert.equal(seen[1].authorization, undefined)
})
