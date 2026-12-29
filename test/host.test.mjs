import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { CodeupError } from '../src/codeup.js'
import { GitHubError } from '../src/github.js'
import { apply as applyPlugin } from '../src/index.js'
import { registerIssueRpc, RPC_CHANNEL } from '../src/issue-rpc.js'
import { createWorkflowStore } from '../src/workflow-store.js'
import { defaultPromptTemplatesPath } from '../src/workflow-prompts.js'

const ACCOUNT = { id: 'account-1', platform: 'codeup', username: 'tester' }
const TOKEN = 'pt-host-test-secret'
const REF = 'DSH_GIT_WORKBENCH_ACCOUNT_1'

/** Drive the registered prefix-route handler with a fake node:http exchange. */
function exchange(handler, { endpoint = 'load', payload = {}, method = 'POST', mediaType = 'application/json', body } = {}) {
  return new Promise((resolve, reject) => {
    const text = body ?? JSON.stringify({
      type: 'client-request', rpcId: 'rpc-1', method: endpoint, payload,
    })
    const listeners = new Map()
    const on = (map, event, fn) => map.set(event, [...(map.get(event) ?? []), fn])
    const req = {
      method,
      url: `${RPC_CHANNEL}/${endpoint}`,
      headers: { 'content-type': mediaType },
      on(event, fn) { on(listeners, event, fn); return this },
    }
    const resListeners = new Map()
    const res = {
      writableEnded: false, headersSent: false, status: 200, headers: {}, body: '',
      writeHead(status, headers) {
        this.status = status
        this.headers = headers
        this.headersSent = true
        return this
      },
      end(text = '') {
        this.body = text
        this.writableEnded = true
        let parsed
        try { parsed = JSON.parse(text) } catch { parsed = text }
        resolve({ status: this.status, body: parsed })
      },
      on(event, fn) { on(resListeners, event, fn); return this },
    }
    Promise.resolve(handler(req, res)).catch(reject)
    queueMicrotask(() => {
      for (const fn of listeners.get('data') ?? []) fn(Buffer.from(text))
      for (const fn of listeners.get('end') ?? []) fn()
    })
  })
}

function setup({
  config = { accounts: [ACCOUNT] },
  token = TOKEN,
  api,
  cloneService,
  workflowOptions,
  credentialsAvailable = true,
  connectionAvailable = true,
  webServerAvailable = true,
} = {}) {
  const injections = []
  const effects = []
  const routes = []
  const resolvedRefs = []
  const webServer = { register(route) { routes.push(route); return () => {} } }
  const connection = {
    admit() {
      if (!connectionAvailable) return { rejection: 401 }
      return { peer: { id: 'peer-1' } }
    },
  }
  const credentialsService = {
    async resolve(ref) { resolvedRefs.push(ref); return token ? { value: token, source: 'test' } : undefined },
  }
  const get = (name) => {
    if (name === 'connection') return connection
    if (name === 'webServer') return webServerAvailable ? webServer : undefined
    if (name === 'credentials') return credentialsAvailable ? credentialsService : undefined
    return undefined
  }
  const ctx = {
    get,
    inject(names, callback) {
      injections.push(names)
      callback({ get, effect(setupEffect) { effects.push(setupEffect()); return () => {} } })
    },
  }
  registerIssueRpc(ctx, config, api, cloneService, workflowOptions)
  assert.deepEqual(injections, [['connection', 'webServer']])
  assert.equal(effects.length, 1)
  assert.equal(routes.length, 1)
  assert.equal(routes[0].kind, 'prefix')
  assert.equal(routes[0].path, RPC_CHANNEL)
  return {
    call: (endpoint, payload) => exchange(routes[0].handler, { endpoint, payload })
      .then(response => response.body.result),
    exchange: options => exchange(routes[0].handler, options),
    resolvedRefs,
    routes,
  }
}

test('load resolves the current account token and forwards bounded filters without returning credentials', async () => {
  let received
  const { call, resolvedRefs } = setup({
    config: { accounts: { get: () => [ACCOUNT] } },
    api: {
      async load(input) { received = input; return { items: [{ id: 'issue-1', title: 'Test issue' }] } },
      async detail() { throw new Error('unexpected detail call') },
    },
  })
  const result = await call('load', {
    accountId: ACCOUNT.id, organizationId: 'org-1', projectId: 'project-1', scope: 'assigned',
  })
  assert.equal(result.ok, true)
  assert.deepEqual(resolvedRefs, [REF])
  assert.equal(received.token, TOKEN)
  assert.equal(received.organizationId, 'org-1')
  assert.equal(received.projectId, 'project-1')
  assert.equal(received.scope, 'assigned')
  assert.ok(received.signal instanceof AbortSignal)
  assert.equal(JSON.stringify(result).includes(TOKEN), false)
})

test('detail validates IDs and returns the normalized detail result', async () => {
  let received
  const { call } = setup({
    api: {
      async load() { throw new Error('unexpected load call') },
      async detail(input) { received = input; return { id: input.issueId, description: 'Details' } },
    },
  })
  const result = await call('detail', { accountId: ACCOUNT.id, organizationId: 'org-1', issueId: 'issue-1' })
  assert.equal(result.ok, true)
  assert.equal(result.value.description, 'Details')
  assert.equal(received.organizationId, 'org-1')
  assert.equal(received.issueId, 'issue-1')
  assert.equal(received.token, TOKEN)
  assert.equal(JSON.stringify(result).includes(TOKEN), false)
})

test('rejects unknown, unsupported-platform, malformed, and missing-token requests', async () => {
  const otherAccount = { ...ACCOUNT, platform: 'gitlab' }
  const forbidden = setup({
    config: { accounts: [otherAccount] },
    api: { load() { throw new Error('must not load') }, detail() { throw new Error('must not load detail') } },
  })
  const result = await forbidden.call('load', { accountId: ACCOUNT.id })
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'account-not-found')
  assert.equal(forbidden.resolvedRefs.length, 0)

  const missing = setup({ token: '', api: { async load() { return {} }, async detail() { return {} } } })
  const missingResult = await missing.call('load', { accountId: ACCOUNT.id })
  assert.equal(missingResult.error.code, 'missing-token')

  const malformed = setup({ api: { async load() { return {} }, async detail() { return {} } } })
  const malformedResult = await malformed.call('load', { accountId: ACCOUNT.id, organizationId: 42 })
  assert.equal(malformedResult.error.code, 'bad-request')
})

test('declares webServer as a hard dependency so the channel always mounts a named HTTP route', () => {
  const injections = []
  registerIssueRpc({ get: () => undefined, inject(names) { injections.push(names) } }, { accounts: [ACCOUNT] }, {
    async load() { throw new Error('must not load') },
    async detail() { throw new Error('must not load detail') },
  })
  assert.deepEqual(injections, [['connection', 'webServer']])
})

test('mounts no route when webServer is unavailable (the old HTTP 405 failure mode)', () => {
  const effects = []
  const connection = { admit: () => ({ peer: {} }) }
  const get = name => name === 'connection' ? connection : undefined
  const ctx = {
    get,
    inject(_names, callback) {
      callback({ get, effect(setup) { effects.push(setup()); return () => {} } })
    },
  }
  registerIssueRpc(ctx, { accounts: [ACCOUNT] }, {
    async load() { return {} }, async detail() { return {} },
  })
  assert.equal(effects.length, 0)
})

test('registers the channel even when credentials is absent, and reports a clear RPC error', async () => {
  const { call, resolvedRefs } = setup({
    credentialsAvailable: false,
    api: {
      async load() { throw new Error('must not call the API without credentials') },
      async detail() { throw new Error('must not call the API without credentials') },
    },
  })
  const result = await call('load', { accountId: ACCOUNT.id })
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'credentials-unavailable')
  assert.equal(resolvedRefs.length, 0)
})

test('rejects non-POST, non-JSON, and mismatched requests before dispatch', async () => {
  // Since DSH 0.2.2-rc.2 the WebServer owns admission: the route registers
  // with auth 'required', so unauthenticated requests never reach the handler.
  const { exchange: send, routes } = setup({ api: { async load() { return {} }, async detail() { return {} } } })
  assert.equal(routes[0].auth, 'required')
  assert.equal((await send({ endpoint: 'load', method: 'GET' })).status, 404)
  assert.equal((await send({ endpoint: 'load', mediaType: 'text/plain' })).status, 415)
  const mismatched = await send({ endpoint: 'load', payload: {}, body: JSON.stringify({ type: 'client-request', rpcId: 'r', method: 'detail', payload: {} }) })
  assert.equal(mismatched.body.result.error.code, 'gateway/bad-request')
})

test('RPC failures expose only stable errors and status, never token-bearing error details', async () => {
  const { call } = setup({
    api: {
      async load() {
        throw new CodeupError('permission-denied', `Denied: ${TOKEN}`, {
          status: 403,
          raw: TOKEN,
          headers: { 'x-yunxiao-token': TOKEN },
        })
      },
      async detail() { throw new Error(`Unexpected ${TOKEN}`) },
    },
  })
  const result = await call('load', { accountId: ACCOUNT.id })
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'permission-denied')
  assert.equal(result.error.message.includes(TOKEN), false)
  assert.deepEqual(result.error.details, { status: 403 })
  assert.equal(JSON.stringify(result).includes('x-yunxiao-token'), false)

  const detailResult = await call('detail', { accountId: ACCOUNT.id, organizationId: 'org-1', issueId: 'issue-1' })
  assert.equal(detailResult.ok, false)
  assert.equal(detailResult.error.code, 'internal')
  assert.equal(detailResult.error.message.includes(TOKEN), false)
  assert.deepEqual(detailResult.error.details, {})
})

test('load validates and forwards pageSize and cursor with a default pageSize of 20', async () => {
  let received
  const { call } = setup({
    api: {
      async load(input) { received = input; return { items: [], hasMore: false, nextCursor: null } },
      async detail() { throw new Error('unexpected detail call') },
    },
  })

  const defaultResult = await call('load', { accountId: ACCOUNT.id, organizationId: 'org-1' })
  assert.equal(defaultResult.ok, true)
  assert.equal(received.pageSize, 20)
  assert.equal(received.cursor, null)
  assert.equal(received.scope, 'related')
  assert.equal(received.keyword, '')

  const cursor = { projectIndex: 1, page: 2, offset: 5, anchorId: 'issue-5' }
  const pagedResult = await call('load', {
    accountId: ACCOUNT.id,
    organizationId: 'org-1',
    pageSize: 20,
    cursor,
  })
  assert.equal(pagedResult.ok, true)
  assert.equal(received.pageSize, 20)
  assert.deepEqual(received.cursor, cursor)
  assert.equal(received.scope, 'related')

  const keywordResult = await call('load', { accountId: ACCOUNT.id, organizationId: 'org-1', keyword: 'task' })
  assert.equal(keywordResult.ok, true)
  assert.equal(received.scope, 'related')
  assert.equal(received.keyword, 'task')

  for (const badPayload of [
    { accountId: ACCOUNT.id, keyword: 'x'.repeat(201) },
    { accountId: ACCOUNT.id, pageSize: 0 },
    { accountId: ACCOUNT.id, pageSize: 201 },
    { accountId: ACCOUNT.id, pageSize: '20' },
    { accountId: ACCOUNT.id, cursor: 'bad' },
    { accountId: ACCOUNT.id, cursor: { projectIndex: -1, page: 1, offset: 0 } },
    { accountId: ACCOUNT.id, cursor: { projectIndex: 0, page: 0, offset: 0 } },
  ]) {
    const badResult = await call('load', badPayload)
    assert.equal(badResult.ok, false)
    assert.equal(badResult.error.code, 'bad-request')
  }
})

test('count resolves the account token and forwards filters to api.count', async () => {
  let received
  const { call, resolvedRefs } = setup({
    api: {
      async load() { throw new Error('unexpected load call') },
      async count(input) { received = input; return { total: 42, assigned: 30, participant: 15, truncated: false } },
      async detail() { throw new Error('unexpected detail call') },
    },
  })
  const result = await call('count', {
    accountId: ACCOUNT.id, organizationId: 'org-1', projectId: 'project-1', scope: 'all',
  })
  assert.equal(result.ok, true)
  assert.equal(result.value.total, 42)
  assert.deepEqual(resolvedRefs, [REF])
  assert.equal(received.token, TOKEN)
  assert.equal(received.organizationId, 'org-1')
  assert.equal(received.projectId, 'project-1')
  assert.equal(received.scope, 'all')
  assert.ok(received.signal instanceof AbortSignal)
  assert.equal(JSON.stringify(result).includes(TOKEN), false)

  const defaultCount = await call('count', { accountId: ACCOUNT.id, organizationId: 'org-1' })
  assert.equal(defaultCount.ok, true)
  assert.equal(received.scope, 'related')
})

test('apply hides the auto-generated settings form and registers issue RPC', () => {
  const configured = []
  const injections = []
  const fiber = { uid: 'fiber-1' }
  const ctx = {
    fiber,
    get: () => undefined,
    inject(names, callback) {
      injections.push(names)
      if (names[0] === 'settings') {
        callback({
          settings: {
            configure(presentation, owner) {
              configured.push({ presentation, owner })
              return () => {}
            },
          },
          effect(setup) { return setup() },
        })
      }
    },
  }
  applyPlugin(ctx, {})
  assert.deepEqual(configured, [{ presentation: { auto: false }, owner: fiber }])
  assert.deepEqual(injections, [['settings'], ['connection', 'webServer']])
})

test('cloneRepos resolves task repositories, clones sequentially, and handles empty repositories', async () => {
  let receivedRepoQuery
  let receivedCloneInput
  const { call } = setup({
    api: {
      async load() { return {} },
      async detail() { return {} },
      async repositories(input) {
        receivedRepoQuery = input
        if (input.issueId === 'issue-empty') {
          return { user: { username: 'git-user' }, repositories: [] }
        }
        return {
          user: { username: 'git-user' },
          repositories: [
            { id: '1', name: 'repo-a', path: 'repo-a', httpUrl: 'https://codeup.aliyun.com/org/repo-a.git' },
            { id: '2', name: 'repo-b', path: 'repo-b', httpUrl: 'https://codeup.aliyun.com/org/repo-b.git' },
          ],
        }
      },
    },
    cloneService: {
      baseDir: () => '/Users/tester/project',
      async cloneRepositories(input) {
        receivedCloneInput = input
        return {
          baseDir: '/Users/tester/project',
          empty: false,
          results: input.repositories.map(repo => ({
            name: repo.name,
            path: repo.path,
            targetDir: `/Users/tester/project/${repo.path}`,
            cloneUrl: repo.httpUrl,
            status: 'cloned',
            error: '',
          })),
        }
      },
    },
  })

  const emptyResult = await call('cloneRepos', { accountId: ACCOUNT.id, organizationId: 'org-1', issueId: 'issue-empty' })
  assert.equal(emptyResult.ok, true)
  assert.equal(emptyResult.value.empty, true)
  assert.deepEqual(emptyResult.value.results, [])
  assert.equal(receivedCloneInput, undefined)

  const clonedResult = await call('cloneRepos', { accountId: ACCOUNT.id, organizationId: 'org-1', issueId: 'issue-1', worktreeBranch: 'PROJ-1' })
  assert.equal(clonedResult.ok, true)
  assert.equal(receivedRepoQuery.token, TOKEN)
  assert.equal(receivedCloneInput.token, TOKEN)
  assert.equal(receivedCloneInput.username, 'git-user')
  assert.equal(receivedCloneInput.worktreeBranch, 'PROJ-1')
  assert.equal(receivedCloneInput.baseBranch, undefined)
  assert.equal(clonedResult.value.results.length, 2)
  assert.equal(JSON.stringify(clonedResult).includes(TOKEN), false)
})

test('cloneRepos validates and forwards optional baseBranch and rejects invalid git refs', async () => {
  let repoCalls = 0
  let receivedCloneInput = null
  const { call } = setup({
    api: {
      async load() { return {} },
      async detail() { return {} },
      async repositories() {
        repoCalls += 1
        return {
          user: { username: 'git-user' },
          repositories: [
            { id: '1', name: 'repo-a', path: 'repo-a', httpUrl: 'https://codeup.aliyun.com/org/repo-a.git' },
          ],
        }
      },
    },
    cloneService: {
      baseDir: () => '/Users/tester/project',
      async cloneRepositories(input) {
        receivedCloneInput = input
        return {
          baseDir: '/Users/tester/project',
          empty: false,
          results: [{
            name: 'repo-a',
            path: 'repo-a',
            targetDir: '/Users/tester/project/worktrees/repo-a/PROJ-1',
            status: 'cloned',
            baseBranch: input.baseBranch || 'master',
            error: '',
          }],
        }
      },
    },
  })

  // Whitespace-only baseBranch behaves identically to omitting it
  const blankRes = await call('cloneRepos', {
    accountId: ACCOUNT.id, organizationId: 'org-1', issueId: 'issue-1', worktreeBranch: 'PROJ-1', baseBranch: '   ',
  })
  assert.equal(blankRes.ok, true)
  assert.equal(receivedCloneInput.baseBranch, undefined)

  // Valid baseBranch with leading origin/ is normalized and forwarded
  const integrationRes = await call('cloneRepos', {
    accountId: ACCOUNT.id, organizationId: 'org-1', issueId: 'issue-1', worktreeBranch: 'PROJ-1', baseBranch: '  origin/feat/epic-1  ',
  })
  assert.equal(integrationRes.ok, true)
  assert.equal(receivedCloneInput.baseBranch, 'feat/epic-1')

  // Unsafe git refs are rejected before querying repositories or cloning
  const callsBeforeBad = repoCalls
  for (const badBranch of ['-bad', '--upload-pack=evil', 'feat/a..b', 'origin/', 'feat/with space', 'feat/@{0}', 123]) {
    const badRes = await call('cloneRepos', {
      accountId: ACCOUNT.id, organizationId: 'org-1', issueId: 'issue-1', baseBranch: badBranch,
    })
    assert.equal(badRes.ok, false, `expected failure for baseBranch=${String(badBranch)}`)
    assert.equal(badRes.error.code, 'bad-request')
  }
  assert.equal(repoCalls, callsBeforeBad)
})

test('cloneRepos passes through reused-worktree and missing-baseBranch failure payloads intact', async () => {
  let mode = 'reuse'
  const { call } = setup({
    api: {
      async load() { return {} },
      async detail() { return {} },
      async repositories() {
        return {
          user: { username: 'git-user' },
          repositories: [
            { id: '1', name: 'repo-a', path: 'repo-a', httpUrl: 'https://codeup.aliyun.com/org/repo-a.git' },
          ],
        }
      },
    },
    cloneService: {
      baseDir: () => '/Users/tester/project',
      async cloneRepositories(input) {
        if (mode === 'reuse') {
          return {
            baseDir: '/Users/tester/project',
            empty: false,
            results: [{
              name: 'repo-a',
              path: 'repo-a',
              targetDir: '/Users/tester/project/worktrees/repo-a/feat-PROJ-2',
              status: 'exists',
              branch: input.worktreeBranch,
              baseBranch: '',
              worktree: true,
              worktreeCreated: false,
              worktreeReused: true,
              error: '',
            }],
          }
        }
        return {
          baseDir: '/Users/tester/project',
          empty: false,
          results: [{
            name: 'repo-a',
            path: 'repo-a',
            targetDir: '/Users/tester/project/worktrees/repo-a/feat-PROJ-3',
            status: 'failed',
            branch: input.worktreeBranch,
            baseBranch: input.baseBranch,
            branchCheckedOut: false,
            worktree: true,
            error: `找不到基础分支 ${input.baseBranch}。请确认该分支已存在于本地或已推送到远端仓库。`,
          }],
        }
      },
    },
  })

  const reused = await call('cloneRepos', {
    accountId: ACCOUNT.id,
    organizationId: 'org-1',
    issueId: 'issue-2',
    worktreeBranch: 'feat/PROJ-2',
    baseBranch: 'feat/epic-1',
  })
  assert.equal(reused.ok, true)
  assert.equal(reused.value.results[0].status, 'exists')
  assert.equal(reused.value.results[0].worktreeReused, true)
  assert.equal(reused.value.results[0].baseBranch, '')

  mode = 'missing'
  const missing = await call('cloneRepos', {
    accountId: ACCOUNT.id,
    organizationId: 'org-1',
    issueId: 'issue-3',
    worktreeBranch: 'feat/PROJ-3',
    baseBranch: 'origin/feat/missing-base',
  })
  assert.equal(missing.ok, true)
  assert.equal(missing.value.results[0].status, 'failed')
  assert.ok(missing.value.results[0].error.includes('feat/missing-base'))
})

test('routes GitHub accounts to the GitHub API for load, detail, cloneRepos, and redacts GitHubError tokens', async () => {
  const ghAccount = { id: 'gh-account-1', platform: 'github', username: 'octocat' }
  let receivedLoad
  let receivedDetail
  let receivedClone
  const { call, resolvedRefs } = setup({
    config: { accounts: [ghAccount] },
    token: 'ghp-secret-host-token',
    api: {
      codeup: {
        async load() { throw new Error('must not call codeup for github account') },
      },
      github: {
        async load(input) {
          receivedLoad = input
          return { items: [{ id: 'octocat/demo#1', title: 'GH Issue' }] }
        },
        async detail(input) {
          receivedDetail = input
          if (input.issueId === 'octocat/demo#403') {
            throw new GitHubError('permission-denied', 'Denied ghp-secret-host-token', { status: 403 })
          }
          return { id: input.issueId, title: 'GH Detail' }
        },
        async repositories(input) {
          return {
            user: { username: 'octocat' },
            repositories: [{ id: '1', name: 'demo', path: 'demo', httpUrl: 'https://github.com/octocat/demo.git' }],
          }
        },
      },
    },
    cloneService: {
      baseDir: () => '/Users/tester/project',
      async cloneRepositories(input) {
        receivedClone = input
        return {
          baseDir: '/Users/tester/project',
          empty: false,
          results: [{ name: 'demo', path: 'demo', targetDir: '/Users/tester/project/demo', status: 'cloned', error: '' }],
        }
      },
    },
  })

  const loadRes = await call('load', { accountId: ghAccount.id, cursor: { projectIndex: 0, page: 2, offset: 0, anchorId: 'octocat/demo#1', mode: 'repos' } })
  assert.equal(loadRes.ok, true)
  assert.deepEqual(resolvedRefs, ['DSH_GIT_WORKBENCH_GH_ACCOUNT_1'])
  assert.equal(receivedLoad.cursor.mode, 'repos')

  // GitHub detail does not require organizationId
  const detailRes = await call('detail', { accountId: ghAccount.id, issueId: 'octocat/demo#1' })
  assert.equal(detailRes.ok, true)
  assert.equal(receivedDetail.issueId, 'octocat/demo#1')

  const errorRes = await call('detail', { accountId: ghAccount.id, issueId: 'octocat/demo#403' })
  assert.equal(errorRes.ok, false)
  assert.equal(errorRes.error.code, 'permission-denied')
  assert.deepEqual(errorRes.error.details, { status: 403 })
  assert.equal(errorRes.error.message.includes('ghp-secret-host-token'), false)

  const cloneRes = await call('cloneRepos', { accountId: ghAccount.id, issueId: 'octocat/demo#1' })
  assert.equal(cloneRes.ok, true)
  assert.equal(receivedClone.platform, 'github')
  assert.equal(receivedClone.username, 'octocat')
  assert.equal(receivedClone.worktreeBranch, 'octocat/demo#1')
})

test('listRepos and cloneRepo forward bounded params and clone a single repository safely', async () => {
  const ghAccount = { id: 'gh-repo-acc', platform: 'github', username: 'octocat' }
  let receivedList
  let receivedRepo
  let receivedClone
  const { call } = setup({
    config: { accounts: [ACCOUNT, ghAccount] },
    api: {
      codeup: {
        async listRepositories(input) {
          receivedList = input
          return {
            selectedOrganizationId: 'org-1',
            organizations: [{ id: 'org-1', name: 'Org 1' }],
            items: [{ id: '101', name: 'backend', path: 'backend', fullName: 'org-1/backend' }],
            totalCount: 1,
            page: 1,
            hasMore: false,
            nextPage: null,
          }
        },
        async repository(input) {
          receivedRepo = input
          return {
            user: { username: 'codeup-user' },
            repository: { id: '101', name: 'backend', path: 'backend', httpUrl: 'https://codeup.aliyun.com/org-1/backend.git' },
          }
        },
      },
      github: {
        async listRepositories(input) {
          receivedList = input
          return {
            selectedOrganizationId: 'all',
            organizations: [{ id: 'octocat', name: 'octocat' }],
            items: [{ id: 'octocat/demo', name: 'demo', path: 'demo', fullName: 'octocat/demo' }],
            totalCount: 1,
            page: 1,
            hasMore: false,
            nextPage: null,
          }
        },
        async repository(input) {
          receivedRepo = input
          return {
            user: { username: 'octocat' },
            repository: { id: 'octocat/demo', name: 'demo', path: 'demo', httpUrl: 'https://github.com/octocat/demo.git' },
          }
        },
      },
    },
    cloneService: {
      baseDir: () => '/Users/tester/project',
      async cloneRepositories(input) {
        receivedClone = input
        return {
          baseDir: '/Users/tester/project',
          empty: false,
          results: input.repositories.map(repo => ({
            name: repo.name,
            path: repo.path,
            targetDir: `/Users/tester/project/${repo.path}`,
            cloneUrl: repo.httpUrl,
            status: 'cloned',
            error: '',
          })),
        }
      },
    },
  })

  const codeupList = await call('listRepos', { accountId: ACCOUNT.id, organizationId: 'org-1', search: 'back', page: 1, pageSize: 20 })
  assert.equal(codeupList.ok, true)
  assert.equal(receivedList.token, TOKEN)
  assert.equal(receivedList.search, 'back')
  assert.equal(codeupList.value.items[0].id, '101')

  // Codeup cloneRepo requires organizationId
  const missingOrg = await call('cloneRepo', { accountId: ACCOUNT.id, repositoryId: '101' })
  assert.equal(missingOrg.ok, false)
  assert.equal(missingOrg.error.code, 'bad-request')

  const codeupClone = await call('cloneRepo', { accountId: ACCOUNT.id, organizationId: 'org-1', repositoryId: '101' })
  assert.equal(codeupClone.ok, true)
  assert.equal(receivedRepo.repositoryId, '101')
  assert.equal(receivedClone.platform, 'codeup')
  assert.equal(receivedClone.username, 'codeup-user')
  assert.equal(codeupClone.value.results[0].targetDir, '/Users/tester/project/backend')

  // GitHub cloneRepo does not require organizationId
  const ghClone = await call('cloneRepo', { accountId: ghAccount.id, repositoryId: 'octocat/demo' })
  assert.equal(ghClone.ok, true)
  assert.equal(receivedRepo.repositoryId, 'octocat/demo')
  assert.equal(receivedClone.platform, 'github')
  assert.equal(ghClone.value.results[0].targetDir, '/Users/tester/project/demo')
  assert.equal(JSON.stringify(ghClone).includes(TOKEN), false)
})

test('listPrs and prDetail forward bounded params for both Codeup and GitHub accounts', async () => {
  const ghAccount = { id: 'gh-pr-acc', platform: 'github', username: 'octocat' }
  let receivedList
  let receivedDetail
  const { call } = setup({
    config: { accounts: [ACCOUNT, ghAccount] },
    api: {
      codeup: {
        async listPullRequests(input) {
          receivedList = input
          return {
            selectedOrganizationId: 'org-1',
            organizations: [{ id: 'org-1', name: 'Org 1' }],
            repositories: [{ id: '101', name: 'org-1/backend' }],
            items: [{ id: '101#7', title: 'MR 7', state: 'open' }],
            totalCount: 1,
            page: 1,
            hasMore: false,
            nextPage: null,
          }
        },
        async pullRequestDetail(input) {
          receivedDetail = input
          return { id: input.pullRequestId, title: 'MR 7', description: 'Codeup MR detail' }
        },
      },
      github: {
        async listPullRequests(input) {
          receivedList = input
          return {
            selectedOrganizationId: 'all',
            organizations: [{ id: 'octocat', name: 'octocat' }],
            repositories: [{ id: 'octocat/demo', name: 'octocat/demo' }],
            items: [{ id: 'octocat/demo#12', title: 'PR 12', state: 'open' }],
            totalCount: 1,
            page: 1,
            hasMore: false,
            nextPage: null,
          }
        },
        async pullRequestDetail(input) {
          receivedDetail = input
          return { id: input.pullRequestId, title: 'PR 12', description: 'GitHub PR detail' }
        },
      },
    },
  })

  const cuList = await call('listPrs', { accountId: ACCOUNT.id, organizationId: 'org-1', repositoryId: '101', state: 'open', search: 'fix' })
  assert.equal(cuList.ok, true)
  assert.equal(receivedList.token, TOKEN)
  assert.equal(receivedList.state, 'open')
  assert.equal(receivedList.repositoryId, '101')
  assert.equal(cuList.value.items[0].id, '101#7')

  // Codeup prDetail requires organizationId
  const missingOrg = await call('prDetail', { accountId: ACCOUNT.id, pullRequestId: '101#7' })
  assert.equal(missingOrg.ok, false)
  assert.equal(missingOrg.error.code, 'bad-request')

  const cuDetail = await call('prDetail', { accountId: ACCOUNT.id, organizationId: 'org-1', pullRequestId: '101#7' })
  assert.equal(cuDetail.ok, true)
  assert.equal(receivedDetail.pullRequestId, '101#7')

  // GitHub prDetail does not require organizationId
  const ghList = await call('listPrs', { accountId: ghAccount.id, state: 'merged' })
  assert.equal(ghList.ok, true)
  assert.equal(receivedList.state, 'merged')

  const ghDetail = await call('prDetail', { accountId: ghAccount.id, pullRequestId: 'octocat/demo#12' })
  assert.equal(ghDetail.ok, true)
  assert.equal(ghDetail.value.description, 'GitHub PR detail')
  assert.equal(JSON.stringify(ghDetail).includes(TOKEN), false)
})

test('promptTemplates and renderPrompt load live truth-source and fail explicitly when truth-source is unavailable', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-host-prompt-'))
  try {
    const missing = setup({
      workflowOptions: {
        workflowDir: path.join(tempRoot, '.agent-workflows'),
        promptTemplatesPath: path.join(tempRoot, 'does-not-exist', 'prompt-templates.mjs'),
      },
    })
    const tplFail = await missing.call('promptTemplates', {})
    assert.equal(tplFail.ok, false)
    assert.equal(tplFail.error.code, 'prompt-source-unavailable')

    const renderFail = await missing.call('renderPrompt', {
      kind: 'task-start',
      platform: 'codeup',
      issue: { id: 'T-1', serialNumber: 'DSH-1', title: 'Test' },
    })
    assert.equal(renderFail.ok, false)
    assert.equal(renderFail.error.code, 'prompt-source-unavailable')

    const live = setup({
      workflowOptions: {
        workflowDir: path.join(tempRoot, '.agent-workflows'),
      },
    })
    const tplOk = await live.call('promptTemplates', {})
    assert.equal(tplOk.ok, true)
    assert.match(tplOk.value.sourcePath, /git-workflow-mcp[\\/]prompt-templates\.mjs$/)
    assert.ok(tplOk.value.taskStart.includes('{{serial}}'))
    assert.ok(tplOk.value.taskStart.includes('{{meta}}'))
    assert.ok(tplOk.value.statusTransitionRule.length > 10)

    const rendered = await live.call('renderPrompt', {
      kind: 'task-start',
      platform: 'codeup',
      mode: 'direct',
      baseBranch: 'origin/master',
      worktreeBranch: 'feat/DSH-10',
      issue: { id: '10', serialNumber: 'DSH-10', title: '对齐 v3', url: 'https://projex.aliyun.com/10' },
      autoPrompt: { taskStart: '只保留自定义一句：{{title}}' },
    })
    assert.equal(rendered.ok, true)
    assert.ok(rendered.value.rendered.includes('【v3 运行边界与派工约束'))
    assert.ok(rendered.value.rendered.includes('只保留自定义一句：对齐 v3'))
    assert.ok(rendered.value.rendered.includes(tplOk.value.statusTransitionRule))
    assert.ok(rendered.value.rendered.includes('实现与验证已完成，待质量评审'))
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('saveWorkflowOrder, cloneRepos reuse mismatch, and failure blocking persist real JSON in .agent-workflows', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-host-order-'))
  const workflowDir = path.join(tempRoot, '.agent-workflows')
  let cloneMode = 'ok'

  const { call } = setup({
    workflowOptions: { workflowDir },
    api: {
      codeup: {
        async repositories() {
          return {
            user: { username: 'dev-user' },
            repositories: [{ id: '1', name: 'repo-a', path: 'repo-a', httpUrl: 'https://codeup.aliyun.com/org/repo-a.git' }],
          }
        },
      },
    },
    cloneService: {
      baseDir: () => path.join(tempRoot, 'project'),
      async cloneRepositories(input) {
        if (cloneMode === 'reuse-check' && typeof input.verifyReuse === 'function') {
          try {
            await input.verifyReuse({ branch: input.worktreeBranch, targetDir: path.join(tempRoot, 'project', 'worktrees', 'repo-a', 'feat-T1') })
          } catch (err) {
            return {
              baseDir: path.join(tempRoot, 'project'),
              empty: false,
              results: [{ name: 'repo-a', path: 'repo-a', status: 'failed', error: err.message }],
            }
          }
        }
        return {
          baseDir: path.join(tempRoot, 'project'),
          empty: false,
          results: [{
            name: 'repo-a',
            path: 'repo-a',
            targetDir: path.join(tempRoot, 'project', 'worktrees', 'repo-a', 'feat-T1'),
            repositoryDir: path.join(tempRoot, 'project', 'repo-a'),
            branch: input.worktreeBranch,
            baseBranch: input.baseBranch || 'master',
            status: 'cloned',
            worktree: true,
            error: '',
          }],
        }
      },
    },
  })

  try {
    const finalDraft = '用户编辑后的最终派工草稿内容'
    const saved = await call('saveWorkflowOrder', {
      order: {
        workflowId: 'codeup-T1',
        kind: 'task-start',
        mode: 'direct',
        status: '待派发',
        baseBranch: 'master',
        target: { id: 'issue-1', serialNumber: 'T1', title: '任务一' },
        workspace: { branch: 'feat/T1' },
        prompt: { kind: 'task-start', rendered: finalDraft },
      },
    })
    assert.equal(saved.ok, true)
    assert.equal(saved.value.order.status, '待派发')
    assert.equal(saved.value.order.ownership.maintainer, 'dev-side')

    const diskJson = JSON.parse(await readFile(path.join(workflowDir, 'codeup-T1.json'), 'utf8'))
    assert.equal(diskJson.prompt.rendered, finalDraft)

    // Successful clone updates workspace in order while keeping prompt.rendered intact
    const okClone = await call('cloneRepos', {
      accountId: ACCOUNT.id,
      organizationId: 'org-1',
      issueId: 'issue-1',
      workflowId: 'codeup-T1',
      mode: 'direct',
      baseBranch: 'master',
      worktreeBranch: 'feat/T1',
    })
    assert.equal(okClone.ok, true)
    const afterOk = await call('getWorkflowOrder', { workflowId: 'codeup-T1' })
    assert.equal(afterOk.ok, true)
    assert.equal(afterOk.value.order.prompt.rendered, finalDraft)
    assert.match(afterOk.value.order.workspace.path, /worktrees[\\/]repo-a[\\/]feat-T1$/)

    // Reuse with mismatched baseBranch triggers verifyReuse failure and marks order 已阻塞
    cloneMode = 'reuse-check'
    const mismatchClone = await call('cloneRepos', {
      accountId: ACCOUNT.id,
      organizationId: 'org-1',
      issueId: 'issue-1',
      workflowId: 'codeup-T1',
      mode: 'direct',
      baseBranch: 'feat/other-base',
      worktreeBranch: 'feat/T1',
    })
    assert.equal(mismatchClone.ok, true)
    assert.equal(mismatchClone.value.results[0].status, 'failed')
    assert.match(mismatchClone.value.results[0].error, /基线分支不一致/)

    const afterFail = await call('getWorkflowOrder', { workflowId: 'codeup-T1' })
    assert.equal(afterFail.value.order.status, '已阻塞')
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('integration coordination enforces frontier, ready-for-agent, and circuit breaker before cloneRepos', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-host-integration-'))
  const workflowDir = path.join(tempRoot, '.agent-workflows')
  let cloneCalls = 0
  let receivedIntegration = null

  const { call } = setup({
    workflowOptions: { workflowDir },
    api: {
      codeup: {
        async repositories() {
          return {
            user: { username: 'dev-user' },
            repositories: [{ id: '1', name: 'repo-a', path: 'repo-a', httpUrl: 'https://codeup.aliyun.com/org/repo-a.git' }],
          }
        },
      },
    },
    cloneService: {
      baseDir: () => path.join(tempRoot, 'project'),
      async cloneRepositories(input) {
        cloneCalls += 1
        receivedIntegration = input.integration
        return {
          baseDir: path.join(tempRoot, 'project'),
          empty: false,
          results: [{
            name: 'repo-a',
            path: 'repo-a',
            targetDir: path.join(tempRoot, 'project', 'worktrees', 'repo-a', 'feat-order-s1'),
            integrationTargetDir: path.join(tempRoot, 'project', 'worktrees', 'repo-a', 'feat-order-int'),
            branch: input.worktreeBranch,
            baseBranch: input.integration.integrationBranch,
            status: 'cloned',
            worktree: true,
            error: '',
          }],
        }
      },
    },
  })

  try {
    const coordRes = await call('saveIntegrationCoordination', {
      featureSlug: 'order-v3',
      integrationBranch: 'feat/order-int',
      integrationBaseBranch: 'origin/master',
      internalMergeAuthorization: { authorized: true, scope: 's1,s2' },
      slices: [
        { sliceId: 's1', branch: 'feat/order-s1', triageRole: 'ready-for-agent', blockedBy: [], mergedToIntegration: false },
        { sliceId: 's2', branch: 'feat/order-s2', triageRole: 'ready-for-agent', blockedBy: ['s1'], mergedToIntegration: false },
        { sliceId: 's3', branch: 'feat/order-s3', triageRole: 'needs-triage', blockedBy: [], mergedToIntegration: false },
      ],
    })
    assert.equal(coordRes.ok, true)
    assert.deepEqual(coordRes.value.coordination.frontier, ['s1', 's3'])

    // Blocked non-frontier slice s2 fails BEFORE cloneService is ever called
    const blockedRes = await call('cloneRepos', {
      accountId: ACCOUNT.id,
      organizationId: 'org-1',
      issueId: 'issue-s2',
      mode: 'integration',
      baseBranch: 'feat/order-int',
      worktreeBranch: 'feat/order-s2',
      integration: { featureSlug: 'order-v3', sliceId: 's2', sliceBranch: 'feat/order-s2' },
    })
    assert.equal(blockedRes.ok, false)
    assert.equal(blockedRes.error.code, 'integration-gate-blocked')
    assert.equal(cloneCalls, 0)

    // Non-ready-for-agent slice s3 fails
    const triageFail = await call('cloneRepos', {
      accountId: ACCOUNT.id,
      organizationId: 'org-1',
      issueId: 'issue-s3',
      mode: 'integration',
      baseBranch: 'feat/order-int',
      worktreeBranch: 'feat/order-s3',
      integration: { featureSlug: 'order-v3', sliceId: 's3', sliceBranch: 'feat/order-s3' },
    })
    assert.equal(triageFail.ok, false)
    assert.equal(triageFail.error.code, 'integration-gate-blocked')
    assert.equal(cloneCalls, 0)

    // Ready frontier slice s1 succeeds
    const okSlice = await call('cloneRepos', {
      accountId: ACCOUNT.id,
      organizationId: 'org-1',
      issueId: 'issue-s1',
      mode: 'integration',
      baseBranch: 'feat/order-int',
      worktreeBranch: 'feat/order-s1',
      integration: { featureSlug: 'order-v3', sliceId: 's1', sliceBranch: 'feat/order-s1' },
    })
    assert.equal(okSlice.ok, true)
    assert.equal(cloneCalls, 1)
    assert.equal(receivedIntegration.integrationBranch, 'feat/order-int')
    assert.deepEqual(receivedIntegration.frontier, ['s1', 's3'])
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepo forwards prActionMode review vs modify and prepareReviewHandoff + verifyReviewReport enforce HEAD and anti-self-review', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-host-review-'))
  const workflowDir = path.join(tempRoot, '.agent-workflows')
  const workflowStore = createWorkflowStore({ workflowDir })
  let receivedPrMode = ''
  let currentHead = 'abcdef1234567'

  const { call } = setup({
    workflowOptions: { workflowStore },
    api: {
      codeup: {
        async repository() {
          return {
            user: { username: 'dev-user' },
            repository: { id: '101', name: 'backend', path: 'backend', httpUrl: 'https://codeup.aliyun.com/org/backend.git' },
          }
        },
      },
    },
    cloneService: {
      baseDir: () => path.join(tempRoot, 'project'),
      async getHeadCommit() { return currentHead },
      async cloneRepositories(input) {
        receivedPrMode = input.prActionMode || ''
        return {
          baseDir: path.join(tempRoot, 'project'),
          empty: false,
          results: [{
            name: 'backend',
            path: 'backend',
            targetDir: path.join(tempRoot, 'project', 'worktrees', 'backend', receivedPrMode === 'review' ? 'review-feat-pr1' : 'feat-pr1'),
            repositoryDir: path.join(tempRoot, 'project', 'backend'),
            branch: input.branch,
            prActionMode: receivedPrMode,
            readonly: receivedPrMode === 'review',
            reviewHead: receivedPrMode === 'review' ? 'abcdef1234567' : '',
            status: 'cloned',
            worktree: true,
            error: '',
          }],
        }
      },
    },
  })

  try {
    // PR review vs modify isolation
    const reviewClone = await call('cloneRepo', {
      accountId: ACCOUNT.id,
      organizationId: 'org-1',
      repositoryId: '101',
      branch: 'feat/pr1',
      prActionMode: 'review',
    })
    assert.equal(reviewClone.ok, true)
    assert.equal(receivedPrMode, 'review')
    assert.equal(reviewClone.value.results[0].readonly, true)

    const badPrMode = await call('cloneRepo', {
      accountId: ACCOUNT.id,
      organizationId: 'org-1',
      repositoryId: '101',
      branch: 'feat/pr1',
      prActionMode: 'force-merge',
    })
    assert.equal(badPrMode.ok, false)
    assert.equal(badPrMode.error.code, 'bad-request')

    // Save order + integration coord to test handoff + dual-bot HEAD & circuit breaker
    await workflowStore.saveIntegrationCoordination({
      featureSlug: 'pay-v3',
      integrationBranch: 'feat/pay-v3-int',
      slices: [{ sliceId: 's1', branch: 'feat/pay-s1', triageRole: 'ready-for-agent', blockedBy: [], mergedToIntegration: true }],
    }, { allowMergeStateMutation: true })
    await call('saveWorkflowOrder', {
      order: {
        workflowId: 'codeup-pay-1',
        mode: 'integration',
        status: '研发中',
        baseBranch: 'origin/master',
        target: { id: 'pay-1', title: '支付闭环', url: 'https://projex.aliyun.com/pay-1' },
        workspace: {
          path: path.join(tempRoot, 'project', 'worktrees', 'backend', 'feat-pay-s1'),
          integrationTargetDir: path.join(tempRoot, 'project', 'worktrees', 'backend', 'feat-pay-v3-int'),
          repositoryDir: path.join(tempRoot, 'project', 'backend'),
          branch: 'feat/pay-s1',
        },
        integration: { featureSlug: 'pay-v3', integrationBranch: 'feat/pay-v3-int', integrationBaseBranch: 'origin/master' },
      },
    })

    // Self-review blocked
    const selfReview = await call('prepareReviewHandoff', {
      workflowId: 'codeup-pay-1',
      implementerContextId: 'ctx-1',
      reviewerContextId: 'ctx-1',
    })
    assert.equal(selfReview.ok, false)
    assert.equal(selfReview.error.code, 'self-review-forbidden')

    // Valid handoff transitions order to 待质量评审 and builds complete fixedPrompt
    const handoff = await call('prepareReviewHandoff', {
      workflowId: 'codeup-pay-1',
      specRef: '.codex-tasks/pay/SPEC.md',
      selfReportedVerification: 'npm run check 通过（20/20）',
      topology: 'dual-bot',
    })
    assert.equal(handoff.ok, true)
    assert.equal(handoff.value.status, '待质量评审')
    assert.equal(handoff.value.packet.reviewHead, 'abcdef1234567')
    assert.equal(handoff.value.packet.selfReportedVerification.claimStatus, '待复核声明')
    assert.ok(handoff.value.fixedPrompt.includes('git status --porcelain'))
    assert.ok(handoff.value.fixedPrompt.includes('四级') || handoff.value.fixedPrompt.includes('pass / pass_with_risks / needs_changes / blocked'))
    assert.ok(handoff.value.dualBotRequest.includes('【评审请求】'))

    // HEAD mismatch invalidates report and does NOT transition to 待确认
    const staleReport = await call('verifyReviewReport', {
      workflowId: 'codeup-pay-1',
      reportText: '评审分支：feat/pay-v3-int\n评审时 HEAD：9999999aaaaaaa\n结论：pass\ngit status 前后：一致',
    })
    assert.equal(staleReport.ok, true)
    assert.equal(staleReport.value.verification.valid, false)
    assert.equal(staleReport.value.verification.code, 'review-head-mismatch')
    assert.equal(staleReport.value.order.status, '待质量评审')

    // Valid needs_changes with circuit breaker transitions to 整改中 and trips integration circuit breaker
    const cbReport = await call('verifyReviewReport', {
      workflowId: 'codeup-pay-1',
      reportText: '评审分支：feat/pay-v3-int\n评审时 HEAD：abcdef1234567\n结论：needs_changes\ngit status 前后：一致\n是否触发熔断：是\n交付建议：不允许',
    })
    assert.equal(cbReport.ok, true)
    assert.equal(cbReport.value.verification.valid, true)
    assert.equal(cbReport.value.order.status, '整改中')
    assert.equal(cbReport.value.circuitBreakerTripped, true)

    const coordAfter = await call('getIntegrationCoordination', { featureSlug: 'pay-v3' })
    assert.equal(coordAfter.value.coordination.circuitBreaker.tripped, true)

    currentHead = ''
    const missingHead = await call('verifyReviewReport', {
      workflowId: 'codeup-pay-1',
      reportText: '评审分支：feat/pay-v3-int\n评审时 HEAD：abcdef1234567\n结论：pass\ngit status 前后：一致',
    })
    assert.equal(missingHead.ok, true)
    assert.equal(missingHead.value.verification.code, 'current-head-missing')
    assert.equal(missingHead.value.order.status, '整改中')
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})


test('renderPrompt preview is strictly read-only and exp continuation uses existing workspace and webUrl', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-preview-readonly-'))
  const workflowDir = path.join(tempRoot, '.agent-workflows')
  const { call } = setup({
    workflowOptions: {
      workflowDir,
      promptTemplatesPath: defaultPromptTemplatesPath(),
    },
    cloneService: { baseDir: () => tempRoot, async getHeadCommit() { return 'abcdef1234567' } },
  })
  try {
    const preview = await call('renderPrompt', {
      kind: 'task-start', platform: 'codeup', mode: 'integration', validateGate: false,
      issue: { id: 'cancel-1', serialNumber: 'CANCEL-1', title: '取消预览' },
      worktreeBranch: 'feat/cancel-s1',
      integration: {
        featureSlug: 'cancel-leak', integrationBranch: 'feat/cancel-int', sliceId: 's1',
        slices: [{ sliceId: 's1', branch: 'feat/cancel-s1', blockedBy: [], triageRole: 'ready-for-agent' }],
      },
    })
    assert.equal(preview.ok, true, JSON.stringify(preview.error))
    await assert.rejects(() => readdir(workflowDir), error => error.code === 'ENOENT')

    const workspacePath = path.join(tempRoot, 'exp', 'demo')
    const saved = await call('saveWorkflowOrder', {
      order: {
        workflowId: 'codeup-exp-continue', kind: 'task-start', mode: 'direct', status: '研发中',
        target: { id: 'exp-1', serialNumber: 'EXP-1', webUrl: 'https://devops.aliyun.com/task/exp-1' },
        workspace: { path: workspacePath, branch: 'feat/normal-branch' },
      },
    })
    assert.equal(saved.ok, true)
    const before = await readdir(workflowDir)
    const continued = await call('renderPrompt', {
      kind: 'task-continue', workflowId: 'codeup-exp-continue', platform: 'codeup',
      issue: { id: 'exp-1', serialNumber: 'EXP-1', title: '实验续做' }, validateGate: false,
    })
    assert.equal(continued.ok, true)
    assert.equal(continued.value.expException, true)
    assert.match(continued.value.rendered, /严禁同步到 HdbsSteveRogers/)
    assert.deepEqual(await readdir(workflowDir), before)

    const handoff = await call('prepareReviewHandoff', { workflowId: 'codeup-exp-continue' })
    assert.equal(handoff.ok, true)
    assert.equal(handoff.value.packet.taskUrl, 'https://devops.aliyun.com/task/exp-1')
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('saveWorkflowOrder scans branch and targetDir collisions before overwriting any order', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-reuse-preflight-'))
  const workflowDir = path.join(tempRoot, '.agent-workflows')
  const { call } = setup({ workflowOptions: { workflowDir } })
  const targetDir = path.join(tempRoot, 'worktrees', 'repo', 'feat-shared')
  try {
    const original = await call('saveWorkflowOrder', {
      order: {
        workflowId: 'codeup-task-a', mode: 'direct', status: '研发中', baseBranch: 'origin/master',
        target: { id: 'task-a', serialNumber: 'TASK-A' },
        workspace: { path: targetDir, branch: 'feat/shared' },
      },
    })
    assert.equal(original.ok, true)
    const before = await readFile(path.join(workflowDir, 'codeup-task-a.json'), 'utf8')
    const collisions = [
      {
        workflowId: 'codeup-task-b', mode: 'direct', status: '待派发', baseBranch: 'origin/master',
        target: { id: 'task-b', serialNumber: 'TASK-B' }, workspace: { branch: 'feat/shared' },
      },
      {
        workflowId: 'codeup-task-c', mode: 'direct', status: '待派发', baseBranch: 'origin/master',
        target: { id: 'task-c', serialNumber: 'TASK-C' },
        workspace: { path: targetDir, branch: 'feat/other' },
      },
      {
        workflowId: 'codeup-task-a', mode: 'direct', status: '研发中', baseBranch: 'feat/new-base',
        target: { id: 'task-a', serialNumber: 'TASK-A' },
        workspace: { path: targetDir, branch: 'feat/shared' },
      },
      {
        workflowId: 'codeup-task-a', mode: 'integration', status: '研发中', baseBranch: 'feat/int',
        target: { id: 'task-a', serialNumber: 'TASK-A' },
        workspace: { path: targetDir, branch: 'feat/shared' },
        integration: { featureSlug: 'new-int', integrationBranch: 'feat/int', sliceId: 's1' },
      },
    ]
    for (const order of collisions) {
      const result = await call('saveWorkflowOrder', { order })
      assert.equal(result.ok, false)
      assert.equal(result.error.code, 'workflow-reuse-mismatch')
      assert.equal(await readFile(path.join(workflowDir, 'codeup-task-a.json'), 'utf8'), before)
    }
    await assert.rejects(() => readFile(path.join(workflowDir, 'codeup-task-b.json'), 'utf8'), error => error.code === 'ENOENT')
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})


test('Host schema and built artifact default confirmBeforeSend to true for first use', async () => {
  const pattern = /confirmBeforeSend:\s*Schema\.boolean\(\)\.default\(true\)/
  const source = await readFile(new URL('../src/index.js', import.meta.url), 'utf8')
  const built = await readFile(new URL('../dist/index.js', import.meta.url), 'utf8')
  assert.match(source, pattern)
  assert.equal(built, source)
})

test('Codeup OAuth RPC endpoints are account-scoped and never resolve or return access tokens', async () => {
  const calls = []
  const oauth = {
    async startLogin(accountId) { calls.push(['login', accountId]); return { attemptId: 'attempt-1', authorizeUrl: 'https://auth.example.test/oauth?state=s', expiresAt: 12345 } },
    async status(accountId) { calls.push(['status', accountId]); return { connected: false, profile: null, attempt: { id: 'attempt-1', state: 'pending', authorizeUrl: 'https://auth.example.test/oauth?state=s' } } },
    async cancel(accountId) { calls.push(['cancel', accountId]) },
    async logout(accountId) { calls.push(['logout', accountId]) },
    dispose() {},
  }
  const { call, resolvedRefs } = setup({ token: '', workflowOptions: { codeupOAuth: oauth } })
  const login = await call('codeupOAuthLogin', { accountId: ACCOUNT.id })
  assert.equal(login.ok, true)
  assert.equal(login.value.attemptId, 'attempt-1')
  const status = await call('codeupOAuthStatus', { accountId: ACCOUNT.id })
  assert.equal(status.ok, true)
  assert.equal(status.value.attempt.state, 'pending')
  const cancel = await call('codeupOAuthCancel', { accountId: ACCOUNT.id })
  assert.equal(cancel.ok, true)
  const logout = await call('codeupOAuthLogout', { accountId: ACCOUNT.id })
  assert.equal(logout.ok, true)
  assert.deepEqual(calls, [
    ['login', ACCOUNT.id], ['status', ACCOUNT.id], ['cancel', ACCOUNT.id], ['status', ACCOUNT.id],
    ['logout', ACCOUNT.id], ['status', ACCOUNT.id],
  ])
  assert.equal(resolvedRefs.length, 0)
  assert.equal(JSON.stringify([login, status, cancel, logout]).includes('oat-'), false)

  const github = setup({
    config: { accounts: [{ id: 'account-1', platform: 'github', username: 'octocat' }] },
    token: '', workflowOptions: { codeupOAuth: oauth },
  })
  const refused = await github.call('codeupOAuthLogin', { accountId: 'account-1' })
  assert.equal(refused.ok, false)
  assert.equal(refused.error.code, 'oauth-unsupported-platform')
  const removed = await github.call('codeupOAuthLogout', { accountId: 'removed-account' })
  assert.equal(removed.ok, true)
})

test('an expired OAuth 401 triggers one forced refresh and one retry without falling back to a PAT', async () => {
  let current = 'oat-expired'
  const refreshes = []
  const oauth = {
    async getAccessToken(_accountId, options = {}) {
      if (options.forceRefresh) {
        refreshes.push(options)
        current = 'oat-fresh'
      }
      return current
    },
    dispose() {},
  }
  const seen = []
  const api = {
    async load(input) {
      seen.push(input.token)
      if (seen.length === 1) throw new CodeupError('permission-denied', 'expired', { status: 401 })
      return { items: [] }
    },
    async detail() { throw new Error('unexpected detail call') },
  }
  const { call, resolvedRefs } = setup({ token: '', workflowOptions: { codeupOAuth: oauth }, api })
  const result = await call('load', { accountId: ACCOUNT.id })
  assert.equal(result.ok, true)
  assert.deepEqual(seen, ['oat-expired', 'oat-fresh'])
  assert.equal(refreshes.length, 1)
  assert.equal(refreshes[0].failedToken, 'oat-expired')
  assert.equal(resolvedRefs.length, 0)
})

test('an expired OAuth grant without a PAT surfaces oauth-expired instead of missing-token', async () => {
  const oauth = {
    async getAccessToken() {
      const error = new Error('云效登录已过期，请重新登录云效账号。')
      error.code = 'oauth-expired'
      throw error
    },
    dispose() {},
  }
  const { call, resolvedRefs } = setup({ token: '', workflowOptions: { codeupOAuth: oauth }, api: { async load() { throw new Error('must not call API') } } })
  const result = await call('load', { accountId: ACCOUNT.id })
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'oauth-expired')
  assert.equal(result.error.message.includes('重新登录云效账号'), true)
  assert.equal(resolvedRefs.length, 1)
})

test('branch linking RPCs validate inputs, forward them with the resolved token and surface platform errors', async () => {
  const seen = []
  const api = {
    async listBranches(input) { seen.push(['listBranches', input]); return { items: [{ name: 'feature/x' }] } },
    async listLinkedBranches(input) { seen.push(['listLinkedBranches', input]); return { items: [] } },
    async linkBranch(input) { seen.push(['linkBranch', input]); return { relationRecordId: 'rel-new' } },
    async unlinkBranch(input) { seen.push(['unlinkBranch', input]); return { removed: true } },
    async load() { throw new Error('must not load') },
    async detail() { throw new Error('must not load detail') },
  }
  const { call } = setup({ api })
  const list = await call('listBranches', {
    accountId: ACCOUNT.id, organizationId: 'org-1', repositoryId: '101', search: 'feat', page: 2, pageSize: 50, sort: 'updated_desc',
  })
  assert.equal(list.ok, true)
  assert.deepEqual(list.value.items, [{ name: 'feature/x' }])
  assert.equal(seen[0][1].token, TOKEN)
  assert.equal(seen[0][1].organizationId, 'org-1')
  assert.equal(seen[0][1].repositoryId, '101')
  assert.equal(seen[0][1].search, 'feat')
  assert.equal(seen[0][1].page, 2)
  assert.equal(seen[0][1].pageSize, 50)
  assert.equal(seen[0][1].sort, 'updated_desc')
  assert.ok(seen[0][1].signal instanceof AbortSignal)

  const linked = await call('listLinkedBranches', { accountId: ACCOUNT.id, organizationId: 'org-1', issueId: 'issue-1' })
  assert.equal(linked.ok, true)
  assert.equal(seen[1][1].issueId, 'issue-1')
  const link = await call('linkBranch', {
    accountId: ACCOUNT.id, organizationId: 'org-1', issueId: 'issue-1', repositoryId: '101', branchName: 'feature/x',
  })
  assert.equal(link.ok, true)
  assert.equal(seen[2][1].branchName, 'feature/x')
  assert.equal(seen[2][1].title, 'feature/x')
  assert.equal(seen[2][1].url, '')
  assert.equal(seen[2][1].token, TOKEN)
  const unlink = await call('unlinkBranch', {
    accountId: ACCOUNT.id, organizationId: 'org-1', issueId: 'issue-1', relationRecordId: 'rel-new',
  })
  assert.equal(unlink.ok, true)
  assert.equal(seen[3][1].relationRecordId, 'rel-new')

  const missing = await call('linkBranch', { accountId: ACCOUNT.id, organizationId: 'org-1', issueId: 'issue-1', repositoryId: '101' })
  assert.equal(missing.ok, false)
  assert.equal(missing.error.code, 'bad-request')

  const github = setup({
    config: { accounts: [{ id: 'account-1', platform: 'github', username: 'octocat' }] },
  })
  const unsupported = await github.call('listBranches', { accountId: 'account-1', organizationId: 'org-1', repositoryId: '101' })
  assert.equal(unsupported.ok, false)
  assert.equal(unsupported.error.code, 'bad-request')
})
test('work item metadata RPCs validate required fields and forward organization/space filters', async () => {
  const seen = []
  const api = {
    async load() { throw new Error('unexpected load call') },
    async workitemTypes(input) { seen.push(['workitemTypes', input]); return { items: [] } },
    async listProjectMembers(input) { seen.push(['listProjectMembers', input]); return { items: [] } },
    async workitemWorkflow(input) { seen.push(['workitemWorkflow', input]); return { statuses: [] } },
    async workitemTypeFields(input) { seen.push(['workitemTypeFields', input]); return { items: [] } },
    async listLabels(input) { seen.push(['listLabels', input]); return { items: [] } },
  }
  const { call } = setup({ api })

  const types = await call('listWorkitemTypes', {
    accountId: ACCOUNT.id, organizationId: 'org-1', spaceId: 'project-1', category: 'Bug',
  })
  assert.equal(types.ok, true)
  assert.equal(seen[0][1].token, TOKEN)
  assert.equal(seen[0][1].organizationId, 'org-1')
  assert.equal(seen[0][1].spaceId, 'project-1')
  assert.equal(seen[0][1].category, 'Bug')
  assert.ok(seen[0][1].signal instanceof AbortSignal)

  const defaultTypes = await call('listWorkitemTypes', { accountId: ACCOUNT.id, spaceId: 'project-1' })
  assert.equal(defaultTypes.ok, true)
  assert.equal(seen[1][1].organizationId, '')
  assert.equal(seen[1][1].category, 'Task')

  const members = await call('listProjectMembers', {
    accountId: ACCOUNT.id, organizationId: 'org-1', spaceId: 'project-1', name: 'Ali', roleId: 'project.admin',
  })
  assert.equal(members.ok, true)
  assert.equal(seen[2][1].spaceId, 'project-1')
  assert.equal(seen[2][1].name, 'Ali')
  assert.equal(seen[2][1].roleId, 'project.admin')
  assert.equal(seen[2][1].token, TOKEN)

  const workflow = await call('getWorkitemWorkflow', {
    accountId: ACCOUNT.id, organizationId: 'org-1', spaceId: 'project-1', workitemTypeId: 'type-task',
  })
  assert.equal(workflow.ok, true)
  assert.equal(seen[3][1].spaceId, 'project-1')
  assert.equal(seen[3][1].workitemTypeId, 'type-task')
  assert.equal(seen[3][1].organizationId, 'org-1')

  const fields = await call('listWorkitemTypeFields', {
    accountId: ACCOUNT.id, organizationId: 'org-1', spaceId: 'project-1', workitemTypeId: 'type-task',
  })
  assert.equal(fields.ok, true)
  assert.equal(seen[4][1].spaceId, 'project-1')
  assert.equal(seen[4][1].workitemTypeId, 'type-task')
  assert.equal(seen[4][1].organizationId, 'org-1')
  const labels = await call('listProjectLabels', {
    accountId: ACCOUNT.id, organizationId: 'org-1', spaceId: 'project-1', page: 2, pageSize: 50,
  })
  assert.equal(labels.ok, true)
  assert.equal(seen[5][1].spaceId, 'project-1')
  assert.equal(seen[5][1].page, 2)
  assert.equal(seen[5][1].pageSize, 50)
  const missingFieldsType = await call('listWorkitemTypeFields', { accountId: ACCOUNT.id, spaceId: 'project-1' })
  assert.equal(missingFieldsType.ok, false)
  assert.equal(missingFieldsType.error.code, 'bad-request')
  const missingSpace = await call('listWorkitemTypes', { accountId: ACCOUNT.id })
  assert.equal(missingSpace.ok, false)
  assert.equal(missingSpace.error.code, 'bad-request')
  const missingMemberSpace = await call('listProjectMembers', { accountId: ACCOUNT.id })
  assert.equal(missingMemberSpace.ok, false)
  assert.equal(missingMemberSpace.error.code, 'bad-request')
  const missingType = await call('getWorkitemWorkflow', { accountId: ACCOUNT.id, spaceId: 'project-1' })
  assert.equal(missingType.ok, false)
  assert.equal(missingType.error.code, 'bad-request')
  assert.equal(seen.length, 6)
})

test('createWorkitem RPC validates code relations and orchestrates creation plus relation linking', async () => {
  const seen = []
  let createdId = 'new-1'
  let failBranch = ''
  const api = {
    async load() { throw new Error('unexpected load call') },
    async createWorkitem(input) {
      seen.push(['create', input])
      return { id: createdId, organizationId: 'org-1', spaceId: input.spaceId, subject: input.subject }
    },
    async linkCodeRelation(input) {
      seen.push(['link', input])
      if (input.branchName && input.branchName === failBranch) throw new CodeupError('bad-request', '关联失败')
      return { id: `rel-${seen.length}` }
    },
  }
  const { call } = setup({ api })
  const basePayload = {
    accountId: ACCOUNT.id,
    organizationId: 'org-1',
    spaceId: 'project-1',
    workitemTypeId: 'type-task',
    subject: 'New task',
    description: 'Task description',
    formatType: 'MARKDOWN',
    assignedTo: 'u1',
    participants: ['u2'],
    trackers: ['u3'],
    labels: ['l1'],
    sprint: 'sprint-1',
    parentId: 'parent-1',
    verifier: 'v1',
    customFieldValues: { cf1: 'value' },
  }

  const created = await call('createWorkitem', {
    ...basePayload,
    codeRelations: [
      { category: 'codeupBranch', projectId: '101', branchName: 'feature/x', title: 'branch', url: 'https://example.invalid/x' },
    ],
  })
  assert.equal(created.ok, true)
  assert.equal(created.value.created.id, 'new-1')
  assert.equal(created.value.codeRelations.length, 1)
  assert.equal(created.value.relationErrors, undefined)
  assert.equal(created.value.warning, undefined)
  assert.equal(seen[0][0], 'create')
  assert.equal(seen[0][1].token, TOKEN)
  assert.equal(seen[0][1].organizationId, 'org-1')
  assert.equal(seen[0][1].spaceId, 'project-1')
  assert.equal(seen[0][1].workitemTypeId, 'type-task')
  assert.equal(seen[0][1].subject, 'New task')
  assert.equal(seen[0][1].description, 'Task description')
  assert.equal(seen[0][1].formatType, 'MARKDOWN')
  assert.equal(seen[0][1].assignedTo, 'u1')
  assert.deepEqual(seen[0][1].participants, ['u2'])
  assert.deepEqual(seen[0][1].trackers, ['u3'])
  assert.deepEqual(seen[0][1].labels, ['l1'])
  assert.equal(seen[0][1].sprint, 'sprint-1')
  assert.equal(seen[0][1].parentId, 'parent-1')
  assert.equal(seen[0][1].verifier, 'v1')
  assert.deepEqual(seen[0][1].customFieldValues, { cf1: 'value' })
  assert.ok(seen[0][1].signal instanceof AbortSignal)
  assert.equal(seen[1][0], 'link')
  assert.equal(seen[1][1].token, TOKEN)
  assert.equal(seen[1][1].organizationId, 'org-1')
  assert.equal(seen[1][1].workitemId, 'new-1')
  assert.equal(seen[1][1].category, 'codeupBranch')
  assert.equal(seen[1][1].projectId, '101')
  assert.equal(seen[1][1].branchName, 'feature/x')
  assert.equal(seen[1][1].title, 'branch')
  assert.equal(seen[1][1].url, 'https://example.invalid/x')

  createdId = 'new-2'
  failBranch = 'bad'
  const partial = await call('createWorkitem', {
    ...basePayload,
    subject: 'Partial task',
    codeRelations: [
      { category: 'codeupBranch', projectId: '101', branchName: 'feature/x' },
      { category: 'codeupBranch', projectId: '101', branchName: 'bad' },
    ],
  })
  assert.equal(partial.ok, true)
  assert.equal(partial.value.created.id, 'new-2')
  assert.equal(partial.value.codeRelations.length, 1)
  assert.equal(partial.value.relationErrors.length, 1)
  assert.match(partial.value.relationErrors[0], /^第 2 项（分支）：关联失败$/)
  assert.equal(partial.value.warning, '工作项已创建，但部分代码关联失败：第 2 项（分支）：关联失败')

  createdId = 'new-3'
  failBranch = ''
  const withoutRelations = await call('createWorkitem', basePayload)
  assert.equal(withoutRelations.ok, true)
  assert.equal(withoutRelations.value.created.id, 'new-3')
  assert.deepEqual(withoutRelations.value.codeRelations, [])

  const beforeInvalid = seen.length
  for (const [payload, pattern] of [
    [{ ...basePayload, spaceId: undefined }, /spaceId/],
    [{ ...basePayload, workitemTypeId: '' }, /workitemTypeId/],
    [{ ...basePayload, subject: '' }, /subject/],
    [{ ...basePayload, codeRelations: 'bad' }, /代码关联格式无效（codeRelations）：需要提供数组/],
    [{ ...basePayload, codeRelations: [null] }, /代码关联校验失败：第 1 项需要是对象/],
    [{ ...basePayload, codeRelations: [{ category: 'codeupRepository', projectId: '101' }] }, /第 1 项关联类型无效（category=codeupRepository）.*仅支持 codeupBranch、codeupCommit、codeupMergeRequest/],
    [{ ...basePayload, codeRelations: [{ category: 'codeupBranch' }] }, /第 1 项缺少 代码库（projectId）、分支名（branchName）/],
    [{ ...basePayload, customFieldValues: [] }, /customFieldValues/],
  ]) {
    const invalid = await call('createWorkitem', payload)
    assert.equal(invalid.ok, false)
    assert.equal(invalid.error.code, 'bad-request')
    assert.match(invalid.error.message, pattern)
  }
  assert.equal(seen.length, beforeInvalid)
})

test('updateWorkitem RPC orchestrates fields, relation linking, unlinking, and detail refresh', async () => {
  const seen = []
  let detailShouldFail = false
  const api = {
    async load() { throw new Error('unexpected load call') },
    async updateWorkitem(input) {
      seen.push(['update', input])
      return { ok: true, updatedFields: Object.keys(input.fields) }
    },
    async linkCodeRelation(input) {
      seen.push(['link', input])
      if (input.branchName === 'bad') throw new CodeupError('bad-request', '关联失败')
      return { id: 'rel-new', workitemId: input.workitemId }
    },
    async unlinkCodeRelation(input) {
      seen.push(['unlink', input])
      if (input.relationRecordId === 'bad') throw new CodeupError('bad-request', '解除失败')
      return { ok: true, relationRecordId: input.relationRecordId }
    },
    async detail(input) {
      seen.push(['detail', input])
      if (detailShouldFail) throw new Error('detail refresh failed')
      return { id: input.issueId, title: 'Refreshed' }
    },
  }
  const { call } = setup({ api })

  const updated = await call('updateWorkitem', {
    accountId: ACCOUNT.id,
    organizationId: 'org-1',
    workitemId: 'w-1',
    subject: 'Updated',
    description: '',
    status: '',
    assignedTo: 'u1',
    verifier: 'v1',
    priority: 'high',
    parentId: 'p1',
    sprint: 's1',
    labels: ['l1'],
    participants: ['u2'],
    trackers: ['u3'],
    customFieldValues: { cf1: 'v1' },
    fields: { customFieldValues: { cf2: 'v2' }, direct: 'd' },
    codeRelations: [{ category: 'codeupBranch', projectId: '101', branchName: 'feature/x' }],
    removeRelationIds: ['rel-1'],
  })
  assert.equal(updated.ok, true)
  assert.equal(updated.value.workitemId, 'w-1')
  assert.equal(updated.value.updated.ok, true)
  assert.equal(updated.value.codeRelations.length, 1)
  assert.equal(updated.value.removedRelations.length, 1)
  assert.equal(updated.value.item.title, 'Refreshed')
  assert.equal(updated.value.warning, undefined)
  const updateCall = seen.find(entry => entry[0] === 'update')
  assert.equal(updateCall[1].token, TOKEN)
  assert.equal(updateCall[1].organizationId, 'org-1')
  assert.equal(updateCall[1].workitemId, 'w-1')
  assert.deepEqual(updateCall[1].fields, {
    subject: 'Updated',
    description: '',
    assignedTo: 'u1',
    verifier: 'v1',
    priority: 'high',
    parentId: 'p1',
    sprint: 's1',
    labels: ['l1'],
    participants: ['u2'],
    trackers: ['u3'],
    customFieldValues: { cf2: 'v2', cf1: 'v1' },
    direct: 'd',
    formatType: 'MARKDOWN',
  })
  assert.ok(updateCall[1].signal instanceof AbortSignal)
  const linkCall = seen.find(entry => entry[0] === 'link')
  assert.equal(linkCall[1].workitemId, 'w-1')
  assert.equal(linkCall[1].category, 'codeupBranch')
  assert.equal(linkCall[1].projectId, '101')
  assert.equal(linkCall[1].branchName, 'feature/x')
  const unlinkCall = seen.find(entry => entry[0] === 'unlink')
  assert.equal(unlinkCall[1].workitemId, 'w-1')
  assert.equal(unlinkCall[1].relationRecordId, 'rel-1')
  const detailCall = seen.find(entry => entry[0] === 'detail')
  assert.equal(detailCall[1].issueId, 'w-1')
  assert.equal(detailCall[1].organizationId, 'org-1')

  seen.length = 0
  const relationOnly = await call('updateWorkitem', {
    accountId: ACCOUNT.id,
    organizationId: 'org-1',
    workitemId: 'w-1',
    codeRelations: [
      { category: 'codeupCommit', projectId: '101', commitSha: 'abc123' },
      { category: 'codeupBranch', projectId: '101', branchName: 'bad' },
    ],
  })
  assert.equal(relationOnly.ok, true)
  assert.equal(seen.some(entry => entry[0] === 'update'), false)
  assert.equal(relationOnly.value.updated, undefined)
  assert.equal(relationOnly.value.codeRelations.length, 1)
  assert.equal(relationOnly.value.relationErrors.length, 1)
  assert.equal(relationOnly.value.warning, '工作项更新已提交，但部分代码关联失败：第 2 项（分支）：关联失败')
  assert.equal(relationOnly.value.codeRelations[0].id, 'rel-new')
  assert.equal(relationOnly.value.item.title, 'Refreshed')

  seen.length = 0
  const combinedErrors = await call('updateWorkitem', {
    accountId: ACCOUNT.id,
    organizationId: 'org-1',
    workitemId: 'w-1',
    codeRelations: [{ category: 'codeupBranch', projectId: '101', branchName: 'bad' }],
    removeRelationIds: ['rel-2', 'bad'],
  })
  assert.equal(combinedErrors.ok, true)
  assert.equal(combinedErrors.value.removedRelations.length, 1)
  assert.deepEqual(combinedErrors.value.unlinkErrors, ['bad：解除失败'])
  assert.equal(combinedErrors.value.warning, '工作项更新已提交，但部分代码关联失败：第 1 项（分支）：关联失败 部分代码关联解除失败：bad：解除失败')

  seen.length = 0
  detailShouldFail = true
  const detailFailed = await call('updateWorkitem', {
    accountId: ACCOUNT.id, organizationId: 'org-1', workitemId: 'w-1', subject: 'Renamed',
  })
  assert.equal(detailFailed.ok, true)
  assert.equal(detailFailed.value.item, undefined)
  assert.equal(seen.some(entry => entry[0] === 'detail'), true)

  const beforeInvalid = seen.length
  for (const [payload, pattern] of [
    [{ accountId: ACCOUNT.id, organizationId: 'org-1' }, /workitemId/],
    [{ accountId: ACCOUNT.id, organizationId: 'org-1', workitemId: 'w-1' }, /缺少：要更新的内容/],
    [{ accountId: ACCOUNT.id, organizationId: 'org-1', workitemId: 'w-1', codeRelations: 'bad' }, /代码关联格式无效/],
    [{ accountId: ACCOUNT.id, organizationId: 'org-1', workitemId: 'w-1', removeRelationIds: 'bad' }, /关联记录 ID 格式无效（removeRelationIds）：需要提供数组/],
    [{ accountId: ACCOUNT.id, organizationId: 'org-1', workitemId: 'w-1', removeRelationIds: [''] }, /有 1 项为空/],
    [{ accountId: ACCOUNT.id, organizationId: 'org-1', workitemId: 'w-1', fields: [] }, /fields/],
    [{ accountId: ACCOUNT.id, organizationId: 'org-1', workitemId: 'w-1', subject: 'x', codeRelations: [{ category: 'codeupBranch', projectId: '101' }] }, /第 1 项缺少 分支名（branchName）/],
  ]) {
    const invalid = await call('updateWorkitem', payload)
    assert.equal(invalid.ok, false)
    assert.equal(invalid.error.code, 'bad-request')
    assert.match(invalid.error.message, pattern)
  }
  assert.equal(seen.length, beforeInvalid)
})

test('code relation RPCs forward workitem filters, validate inputs, and return repository lookups', async () => {
  const seen = []
  const api = {
    async load() { throw new Error('unexpected load call') },
    async listCodeRelations(input) { seen.push(['listCodeRelations', input]); return { organizationId: 'org-1', workitemId: input.workitemId, records: [] } },
    async linkCodeRelation(input) { seen.push(['linkCodeRelation', input]); return { id: 'rel-new', ...input } },
    async unlinkCodeRelation(input) { seen.push(['unlinkCodeRelation', input]); return { ok: true, ...input } },
    async repositories(input) {
      seen.push(['repositories', input])
      return { user: { username: 'tester' }, repositories: [{ id: '101', name: 'backend' }] }
    },
  }
  const { call } = setup({ api })

  const listed = await call('listCodeRelations', {
    accountId: ACCOUNT.id, organizationId: 'org-1', workitemId: 'w-1', categories: ['codeupBranch', 'codeupCommit'],
  })
  assert.equal(listed.ok, true)
  assert.equal(seen[0][1].token, TOKEN)
  assert.equal(seen[0][1].organizationId, 'org-1')
  assert.equal(seen[0][1].workitemId, 'w-1')
  assert.deepEqual(seen[0][1].categories, ['codeupBranch', 'codeupCommit'])
  assert.ok(seen[0][1].signal instanceof AbortSignal)

  const defaultList = await call('listCodeRelations', { accountId: ACCOUNT.id, workitemId: 'w-1' })
  assert.equal(defaultList.ok, true)
  assert.equal(seen[1][1].organizationId, '')
  assert.equal(seen[1][1].categories, undefined)

  const commaList = await call('listCodeRelations', {
    accountId: ACCOUNT.id, organizationId: 'org-1', workitemId: 'w-1', categories: 'codeupBranch, codeupCommit',
  })
  assert.equal(commaList.ok, true)
  assert.deepEqual(seen[2][1].categories, ['codeupBranch', 'codeupCommit'])

  const linked = await call('linkCodeRelation', {
    accountId: ACCOUNT.id, organizationId: 'org-1', workitemId: 'w-1', category: 'codeupBranch',
    projectId: '101', branchName: 'feature/x', title: 'branch', url: 'https://example.invalid/x',
  })
  assert.equal(linked.ok, true)
  assert.equal(seen[3][1].token, TOKEN)
  assert.equal(seen[3][1].organizationId, 'org-1')
  assert.equal(seen[3][1].workitemId, 'w-1')
  assert.equal(seen[3][1].category, 'codeupBranch')
  assert.equal(seen[3][1].projectId, '101')
  assert.equal(seen[3][1].branchName, 'feature/x')
  assert.equal(seen[3][1].commitSha, '')
  assert.equal(seen[3][1].mergeRequestId, '')
  assert.equal(seen[3][1].sourceBranch, '')
  assert.equal(seen[3][1].targetBranch, '')
  assert.equal(seen[3][1].title, 'branch')
  assert.equal(seen[3][1].url, 'https://example.invalid/x')

  const unlinked = await call('unlinkCodeRelation', {
    accountId: ACCOUNT.id, organizationId: 'org-1', workitemId: 'w-1', relationRecordId: 'rel-new',
  })
  assert.equal(unlinked.ok, true)
  assert.equal(seen[4][1].workitemId, 'w-1')
  assert.equal(seen[4][1].relationRecordId, 'rel-new')

  const repos = await call('getWorkItemRepositories', {
    accountId: ACCOUNT.id, organizationId: 'org-1', issueId: 'issue-1',
  })
  assert.equal(repos.ok, true)
  assert.equal(seen[5][1].token, TOKEN)
  assert.equal(seen[5][1].organizationId, 'org-1')
  assert.equal(seen[5][1].issueId, 'issue-1')
  assert.ok(seen[5][1].signal instanceof AbortSignal)
  assert.deepEqual(repos.value, { user: { username: 'tester' }, repositories: [{ id: '101', name: 'backend' }] })

  const beforeInvalid = seen.length
  for (const [endpoint, payload] of [
    ['listCodeRelations', { accountId: ACCOUNT.id }],
    ['listCodeRelations', { accountId: ACCOUNT.id, workitemId: 'w-1', categories: 42 }],
    ['linkCodeRelation', { accountId: ACCOUNT.id, workitemId: 'w-1', projectId: '101', branchName: 'feature/x' }],
    ['linkCodeRelation', { accountId: ACCOUNT.id, category: 'codeupBranch', projectId: '101', branchName: 'feature/x' }],
    ['unlinkCodeRelation', { accountId: ACCOUNT.id, workitemId: 'w-1' }],
    ['unlinkCodeRelation', { accountId: ACCOUNT.id, relationRecordId: 'rel-1' }],
    ['getWorkItemRepositories', { accountId: ACCOUNT.id }],
  ]) {
    const invalid = await call(endpoint, payload)
    assert.equal(invalid.ok, false)
    assert.equal(invalid.error.code, 'bad-request')
  }
  assert.equal(seen.length, beforeInvalid)
})

test('createPullRequest RPC validates required fields and forwards normalized reviewer and work item lists', async () => {
  const seen = []
  const api = {
    async load() { throw new Error('unexpected load call') },
    async createChangeRequest(input) {
      seen.push(input)
      return {
        organizationId: input.organizationId || 'org-1',
        repositoryId: input.repositoryId,
        workItemIds: Array.isArray(input.workItemIds) ? input.workItemIds.join(',') : input.workItemIds,
        item: { id: '101#7', title: input.title },
      }
    },
  }
  const { call } = setup({ api })
  const basePayload = {
    accountId: ACCOUNT.id,
    organizationId: 'org-1',
    repositoryId: '101',
    title: 'Add feature',
    sourceBranch: 'feature/x',
    targetBranch: 'master',
  }

  const created = await call('createPullRequest', {
    ...basePayload,
    description: 'MR description',
    reviewerUserIds: 'u1, u2',
    workItemIds: ['wi-1', 'wi-2'],
    sourceProjectId: '101',
    targetProjectId: '202',
    triggerAIReviewRun: true,
  })
  assert.equal(created.ok, true)
  assert.equal(seen[0].token, TOKEN)
  assert.equal(seen[0].organizationId, 'org-1')
  assert.equal(seen[0].repositoryId, '101')
  assert.equal(seen[0].title, 'Add feature')
  assert.equal(seen[0].sourceBranch, 'feature/x')
  assert.equal(seen[0].targetBranch, 'master')
  assert.equal(seen[0].description, 'MR description')
  assert.deepEqual(seen[0].reviewerUserIds, ['u1', 'u2'])
  assert.deepEqual(seen[0].workItemIds, ['wi-1', 'wi-2'])
  assert.equal(seen[0].sourceProjectId, '101')
  assert.equal(seen[0].targetProjectId, '202')
  assert.equal(seen[0].triggerAIReviewRun, true)
  assert.ok(seen[0].signal instanceof AbortSignal)
  assert.deepEqual(created.value, {
    organizationId: 'org-1',
    repositoryId: '101',
    workItemIds: 'wi-1,wi-2',
    item: { id: '101#7', title: 'Add feature' },
  })

  const second = await call('createPullRequest', {
    ...basePayload,
    organizationId: undefined,
    reviewerUserIds: ['u1', 'u2'],
    workItemIds: 'wi-1,wi-2',
  })
  assert.equal(second.ok, true)
  assert.equal(seen[1].organizationId, '')
  assert.deepEqual(seen[1].reviewerUserIds, ['u1', 'u2'])
  assert.equal(seen[1].workItemIds, 'wi-1,wi-2')
  assert.equal(seen[1].description, '')
  assert.equal(seen[1].sourceProjectId, '')
  assert.equal(seen[1].targetProjectId, '')
  assert.equal(seen[1].triggerAIReviewRun, false)

  const beforeInvalid = seen.length
  for (const [patch, pattern] of [
    [{ repositoryId: '' }, /repositoryId/],
    [{ title: '' }, /title/],
    [{ sourceBranch: '' }, /sourceBranch/],
    [{ targetBranch: '' }, /targetBranch/],
    [{ reviewerUserIds: 42 }, /reviewerUserIds/],
    [{ workItemIds: 42 }, /workItemIds/],
    [{ triggerAIReviewRun: 'yes' }, /triggerAIReviewRun/],
  ]) {
    const invalid = await call('createPullRequest', { ...basePayload, ...patch })
    assert.equal(invalid.ok, false)
    assert.equal(invalid.error.code, 'bad-request')
    assert.match(invalid.error.message, pattern)
  }
  assert.equal(seen.length, beforeInvalid)
})

test('new Codeup RPC endpoints reject unsupported platforms with a clear bad-request', async () => {
  const ghAccount = { id: 'gh-account-2', platform: 'github', username: 'octocat' }
  const { call } = setup({
    config: { accounts: [ghAccount] },
    token: 'ghp-secret-host-token',
    api: {
      codeup: { async load() { throw new Error('unexpected load call') } },
      github: {},
    },
  })
  for (const [endpoint, payload] of [
    ['listWorkitemTypes', { spaceId: 'project-1' }],
    ['listProjectMembers', { spaceId: 'project-1' }],
    ['getWorkitemWorkflow', { spaceId: 'project-1', workitemTypeId: 'type-task' }],
    ['createWorkitem', { spaceId: 'project-1', workitemTypeId: 'type-task', subject: 'New task' }],
    ['updateWorkitem', { workitemId: 'w-1', subject: 'Updated' }],
    ['listCodeRelations', { workitemId: 'w-1' }],
    ['linkCodeRelation', { workitemId: 'w-1', category: 'codeupBranch', projectId: '101', branchName: 'feature/x' }],
    ['unlinkCodeRelation', { workitemId: 'w-1', relationRecordId: 'rel-1' }],
    ['createPullRequest', { repositoryId: '101', title: 'MR', sourceBranch: 'feature/x', targetBranch: 'master' }],
    ['getWorkItemRepositories', { issueId: 'w-1' }],
  ]) {
    const result = await call(endpoint, { accountId: ghAccount.id, ...payload })
    assert.equal(result.ok, false, `${endpoint} should be rejected for github`)
    assert.equal(result.error.code, 'bad-request')
    assert.match(result.error.message, /^当前平台暂不支持/, endpoint)
  }
})
