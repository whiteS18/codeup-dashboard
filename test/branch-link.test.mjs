import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createCodeupApi } from '../src/codeup.js'

function reply(body, { status = 200, headers = {} } = {}) {
  const text = JSON.stringify(body)
  return {
    ok: status >= 200 && status < 300,
    status,
    headers,
    async text() { return text },
  }
}

test('Codeup branch APIs list branches, list and link a work item branch, and unlink it', async () => {
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    const parsed = new URL(url)
    const method = init.method || 'GET'
    calls.push({ path: parsed.pathname, search: Object.fromEntries(parsed.searchParams), method, body: init.body ? JSON.parse(init.body) : null, headers: init.headers })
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
  assert.equal(listed.page, 2)
  assert.equal(listed.pageSize, 50)
  assert.equal(listed.hasMore, true)
  assert.equal(listed.nextPage, 3)
  assert.equal(listed.totalCount, 101)
  assert.equal(listed.items[0].name, 'feature/x')
  assert.equal(listed.items[0].defaultBranch, true)
  assert.equal(listed.items[0].commit.committedDate, '2026-01-02T03:04:05.000Z')
  assert.deepEqual(calls[0].search, { page: '2', perPage: '50', sort: 'updated_desc', search: 'feature' })
  assert.equal(calls[0].headers['x-yunxiao-token'], 'pt-token')

  const linked = await api.listLinkedBranches({ token: 'pt-token', organizationId: 'org-1', issueId: 'issue-1' })
  assert.equal(linked.items.length, 1)
  assert.deepEqual(linked.items[0], {
    relationRecordId: 'rel-1', branchName: 'feature/x', repositoryId: '101', url: '', creator: 'user-1',
    gmtCreate: '2026-01-03T04:05:06.000Z',
  })
  assert.equal(calls[1].search.category, 'codeupBranch')

  const linkedResult = await api.linkBranch({
    token: 'oat-access-token', organizationId: 'org-1', issueId: 'issue-1',
    repositoryId: '101', branchName: 'feature/x', title: 'feature/x', url: 'https://codeup.aliyun.com/org-1/repo/tree/feature%2Fx',
  })
  assert.equal(linkedResult.relationRecordId, 'rel-new')
  assert.equal(calls[2].method, 'POST')
  assert.deepEqual(calls[2].body, {
    category: 'codeupBranch', projectId: '101', branchName: 'feature/x', title: 'feature/x',
    url: 'https://codeup.aliyun.com/org-1/repo/tree/feature%2Fx',
  })
  assert.equal(calls[2].headers.authorization, 'Bearer oat-access-token')
  assert.equal(calls[2].headers['x-yunxiao-token'], undefined)

  const unlinked = await api.unlinkBranch({
    token: 'pt-token', organizationId: 'org-1', issueId: 'issue-1', relationRecordId: 'rel-new',
  })
  assert.equal(unlinked.removed, true)
  assert.equal(calls[3].method, 'DELETE')
  assert.equal(calls[3].path, '/oapi/v1/projex/organizations/org-1/workitems/issue-1/extRelationRecords/rel-new')
})

test('Codeup branch APIs reject missing identifiers and encode repository paths', async () => {
  const calls = []
  const fetchImpl = async (url) => {
    calls.push(new URL(url).pathname)
    return reply([], { headers: { 'x-total': '0' } })
  }
  const api = createCodeupApi(fetchImpl)
  await api.listBranches({ token: 'pt-token', organizationId: 'org-1', repositoryId: 'group/repo', pageSize: 100 })
  assert.equal(calls[0], '/oapi/v1/codeup/organizations/org-1/repositories/group%2Frepo/branches')
  await assert.rejects(() => api.linkBranch({ token: 'pt-token', organizationId: 'org-1', issueId: 'issue-1', repositoryId: '101' }))
  await assert.rejects(() => api.unlinkBranch({ token: 'pt-token', organizationId: 'org-1', issueId: 'issue-1' }))
})

test('every branch-link UI RPC endpoint has a Host dispatch handler', async () => {
  const ui = await readFile(new URL('../src/client/branches.js', import.meta.url), 'utf8')
  const host = await readFile(new URL('../src/issue-rpc.js', import.meta.url), 'utf8')
  const endpoints = [...new Set([...ui.matchAll(/callRpc\(rpc, '([^']+)'/g)].map(match => match[1]))]
  assert.ok(endpoints.length >= 5)
  for (const endpoint of endpoints) {
    assert.ok(host.includes(`endpoint === '${endpoint}'`), `Host has no dispatch handler for ${endpoint}`)
  }
})
