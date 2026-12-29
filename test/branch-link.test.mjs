import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { createCodeupApi } from '../src/codeup.js'
import { LOCAL_WORKFLOW_ENDPOINTS } from '../src/workflow-rpc.js'

function reply(body, { status = 200, headers = {} } = {}) {
  const text = JSON.stringify(body)
  return {
    ok: status >= 200 && status < 300,
    status,
    headers,
    async text() { return text },
  }
}

function contextReply(parsed) {
  if (parsed.pathname === '/oapi/v1/platform/user') {
    return reply({ id: 'user-1', name: 'Tester', username: 'tester', lastOrganization: 'org-1' })
  }
  if (parsed.pathname === '/oapi/v1/platform/organizations') {
    return reply([{ id: 'org-1', name: 'Org' }])
  }
  return null
}

test('Codeup branch APIs list branches, list and link a work item branch, and unlink it', async () => {
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    const parsed = new URL(url)
    const method = init.method || 'GET'
    calls.push({ path: parsed.pathname, search: Object.fromEntries(parsed.searchParams), method, body: init.body ? JSON.parse(init.body) : null, headers: init.headers })
    const context = contextReply(parsed)
    if (context) return context
    if (parsed.pathname === '/oapi/v1/codeup/organizations/org-1/repositories/101/branches') {
      return reply([{
        name: 'feature/x', defaultBranch: true, protected: false,
        webUrl: 'https://codeup.aliyun.com/org-1/repo/tree/feature%2Fx',
        commit: { id: 'sha-1', shortId: 'sha-1', title: 'feat: x', committedDate: '2026-01-02T03:04:05Z' },
      }], { headers: { 'x-total': '101', 'x-total-pages': '3' } })
    }
    if (parsed.pathname === '/oapi/v1/projex/organizations/org-1/workitems/issue-1/extRelationRecords') {
      if (method === 'GET') {
        return reply([{
          businessId: 'feature/x', category: 'codeupBranch', projectId: '101', relationRecordId: 'rel-1',
          creator: 'user-1', gmtCreate: '2026-01-03T04:05:06Z',
        }])
      }
      if (method === 'POST') return reply({ id: 'rel-new' })
    }
    if (parsed.pathname === '/oapi/v1/projex/organizations/org-1/workitems/issue-1/extRelationRecords/rel-new' && method === 'DELETE') {
      return reply(true)
    }
    throw new Error('Unexpected request: ' + method + ' ' + url)
  }
  const api = createCodeupApi(fetchImpl)
  const listed = await api.listBranches({
    token: 'pt-token', organizationId: 'org-1', repositoryId: '101', search: 'feature', page: 2, pageSize: 50,
  })
  assert.equal(listed.organizationId, 'org-1')
  assert.equal(listed.repositoryId, '101')
  assert.equal(listed.search, 'feature')
  assert.equal(listed.page, 2)
  assert.equal(listed.pageSize, 50)
  assert.equal(listed.hasMore, true)
  assert.equal(listed.nextPage, undefined)
  assert.equal(listed.totalCount, undefined)
  assert.equal(listed.items[0].name, 'feature/x')
  assert.equal(listed.items[0].defaultBranch, true)
  assert.equal(listed.items[0].commitId, 'sha-1')
  assert.equal(listed.items[0].commitTitle, 'feat: x')
  assert.equal(listed.items[0].committedDate, '2026-01-02T03:04:05.000Z')
  const branchCall = calls.find(call => call.path.endsWith('/branches'))
  assert.deepEqual(branchCall.search, { page: '2', perPage: '50', sort: 'name_asc', search: 'feature' })
  assert.equal(branchCall.headers['x-yunxiao-token'], 'pt-token')

  const linked = await api.listLinkedBranches({ token: 'pt-token', organizationId: 'org-1', issueId: 'issue-1' })
  assert.equal(linked.items.length, 1)
  assert.deepEqual(linked.items[0], {
    relationRecordId: 'rel-1', branchName: 'feature/x', repositoryId: '101', url: '', creator: 'user-1',
    gmtCreate: '2026-01-03T04:05:06.000Z',
  })
  const listRelationsCall = calls.find(call => call.path.endsWith('/extRelationRecords') && call.method === 'GET')
  assert.equal(listRelationsCall.search.category, 'codeupBranch')

  const linkedResult = await api.linkBranch({
    token: 'oat-access-token', organizationId: 'org-1', issueId: 'issue-1',
    repositoryId: '101', branchName: 'feature/x', title: 'feature/x', url: 'https://codeup.aliyun.com/org-1/repo/tree/feature%2Fx',
  })
  assert.equal(linkedResult.relationRecordId, 'rel-new')
  const linkCall = calls.find(call => call.path.endsWith('/extRelationRecords') && call.method === 'POST')
  assert.equal(linkCall.method, 'POST')
  assert.deepEqual(linkCall.body, {
    category: 'codeupBranch', projectId: '101', branchName: 'feature/x', title: 'feature/x',
    url: 'https://codeup.aliyun.com/org-1/repo/tree/feature%2Fx',
  })
  assert.equal(linkCall.headers.authorization, 'Bearer oat-access-token')
  assert.equal(linkCall.headers['x-yunxiao-token'], undefined)

  const unlinked = await api.unlinkBranch({
    token: 'pt-token', organizationId: 'org-1', issueId: 'issue-1', relationRecordId: 'rel-new',
  })
  assert.equal(unlinked.removed, true)
  const unlinkCall = calls.find(call => call.method === 'DELETE')
  assert.equal(unlinkCall.path, '/oapi/v1/projex/organizations/org-1/workitems/issue-1/extRelationRecords/rel-new')
})

test('Codeup branch APIs reject missing identifiers and encode repository paths', async () => {
  const requested = []
  const fetchImpl = async (url) => {
    const parsed = new URL(url)
    const context = contextReply(parsed)
    if (context) return context
    requested.push(parsed.pathname)
    return reply([], { headers: { 'x-total': '0' } })
  }
  const api = createCodeupApi(fetchImpl)
  const listed = await api.listBranches({ token: 'pt-token', organizationId: 'org-1', repositoryId: 'group/repo', pageSize: 100 })
  assert.equal(requested[0], '/oapi/v1/codeup/organizations/org-1/repositories/group%2Frepo/branches')
  assert.equal(listed.items.length, 0)
  assert.equal(listed.pageSize, 100)
  await assert.rejects(() => api.listBranches({ token: 'pt-token', organizationId: 'org-1' }))
  await assert.rejects(() => api.linkBranch({ token: 'pt-token', organizationId: 'org-1', issueId: 'issue-1', repositoryId: '101' }))
  await assert.rejects(() => api.unlinkBranch({ token: 'pt-token', organizationId: 'org-1', issueId: 'issue-1' }))
})

test('every work item UI RPC endpoint has a Host dispatch handler', async () => {
  const clientDir = new URL('../src/client/', import.meta.url)
  // OAuth 端点由 accounts.js 调用，另在 host.test.mjs 中单独覆盖。
  const fragments = (await readdir(clientDir)).filter(name => name.endsWith('.js') && name !== 'accounts.js')
  const ui = (await Promise.all(fragments.map(name => readFile(new URL(name, clientDir), 'utf8')))).join('\n')
  const host = await readFile(new URL('../src/issue-rpc.js', import.meta.url), 'utf8')
  const endpoints = [...new Set([...ui.matchAll(/callRpc\(rpc, '([^']+)'/g)].map(match => match[1]))]
  const domainEndpoints = endpoints.filter(endpoint => !LOCAL_WORKFLOW_ENDPOINTS.has(endpoint))
  assert.ok(domainEndpoints.length >= 5)
  for (const endpoint of domainEndpoints) {
    assert.ok(host.includes(`endpoint === '${endpoint}'`), `Host has no dispatch handler for ${endpoint}`)
  }
})
