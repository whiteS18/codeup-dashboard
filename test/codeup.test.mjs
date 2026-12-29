import test from 'node:test'
import assert from 'node:assert/strict'
import { CodeupError, createCodeupApi } from '../src/codeup.js'

const TOKEN = 'pt-unit-test-secret'
const USER_ID = 'user-1'
const ORG_ID = 'org-1'
const PROJECT_ID = 'project-1'

function response(body, { status = 200, headers = {} } = {}) {
  const normalizedHeaders = Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), String(value)]),
  )
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: name => normalizedHeaders[name.toLowerCase()] ?? null },
    text: async () => typeof body === 'string' ? body : JSON.stringify(body),
  }
}

function mockFetch(handler) {
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    const call = { url: String(url), init }
    calls.push(call)
    return handler(call)
  }
  return { calls, fetchImpl }
}

function body(call) {
  return call.init.body ? JSON.parse(call.init.body) : null
}

function pathname(call) {
  return new URL(call.url).pathname
}

function page(bodyValue, totalPages = 1) {
  return response(bodyValue, {
    headers: {
      'x-page': 1,
      'x-per-page': 200,
      'x-total-pages': totalPages,
      'x-total': bodyValue.length,
    },
  })
}

function workitem(id, { assignedTo = null, participants = [], modified = 1700000000000 } = {}) {
  return {
    id,
    subject: `Subject ${id}`,
    description: `Description ${id}`,
    formatType: 'MARKDOWN',
    categoryId: 'Task',
    serialNumber: `TASK-${id}`,
    assignedTo: assignedTo ? { id: assignedTo, name: assignedTo } : null,
    participants: participants.map(idValue => ({ id: idValue, name: idValue })),
    space: { id: PROJECT_ID, name: 'Project one' },
    workitemType: { id: 'type-task', name: '任务' },
    status: { id: '100010', name: '处理中', displayName: '处理中', nameEn: 'In Progress' },
    gmtCreate: 1690000000000,
    gmtModified: modified,
    updateStatusAt: null,
  }
}

function metadataRoute(call) {
  if (pathname(call) === '/oapi/v1/platform/user') {
    return response({
      id: USER_ID,
      name: 'Test user',
      username: 'tester',
      email: 'tester@example.invalid',
      lastOrganization: ORG_ID,
    })
  }
  if (pathname(call) === '/oapi/v1/platform/organizations') {
    return response([{ id: ORG_ID, name: 'Org one', description: 'Unit test' }])
  }
  if (pathname(call).endsWith('/projects:search')) {
    return page([{
      id: PROJECT_ID,
      name: 'Project one',
      description: 'Project description',
      customCode: 'PO',
      gmtCreate: 1690000000000,
      gmtModified: null,
      status: { id: 'doing', name: '进行中' },
    }])
  }
  return null
}

test('load(all) returns unrelated work items and merges local relations', async () => {
  let searchCount = 0
  const both = workitem('both', { assignedTo: USER_ID, participants: [USER_ID] })
  const participantOnly = workitem('participant-only', {
    assignedTo: 'someone-else',
    participants: [USER_ID],
  })
  const unrelated = workitem('unrelated', {
    assignedTo: 'someone-else',
    participants: ['another-user'],
  })
  const { calls, fetchImpl } = mockFetch((call) => {
    const metadata = metadataRoute(call)
    if (metadata) return metadata
    if (pathname(call).endsWith('/workitems:search')) {
      searchCount += 1
      const payload = body(call)
      assert.equal(payload.category, 'Req,Task,Bug')
      assert.equal(payload.perPage, 200)
      assert.equal(payload.spaceId, PROJECT_ID)
      assert.equal(payload.spaceType, 'Project')
      assert.equal(payload.page, 1)
      // Both relations come from one server response; no assignedTo filter.
      assert.equal(Object.hasOwn(payload, 'conditions'), false)
      return page([both, participantOnly, unrelated])
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })

  const result = await createCodeupApi(fetchImpl).load({
    token: TOKEN,
    organizationId: ORG_ID,
    projectId: PROJECT_ID,
    scope: 'all',
  })

  assert.equal(searchCount, 1)
  assert.equal(result.selectedOrganizationId, ORG_ID)
  assert.equal(result.selectedProjectId, PROJECT_ID)
  assert.equal(result.scope, 'all')
  assert.equal(result.truncated, false)
  assert.deepEqual(result.items.map(item => item.id), ['both', 'participant-only', 'unrelated'])
  assert.deepEqual(result.items[0].relations, ['assigned', 'participant'])
  assert.deepEqual(result.items[1].relations, ['participant'])
  assert.deepEqual(result.items[2].relations, [])
  assert.equal(result.stats.itemsScanned, 3)
  assert.equal(result.stats.itemsMatched, 3)
  assert.equal(result.stats.itemsReturned, 3)
  assert.equal(result.stats.assigned, 1)
  assert.equal(result.stats.participant, 2)
  assert.ok(calls.length >= 4)
  for (const call of calls) {
    assert.equal(call.init.headers['x-yunxiao-token'], TOKEN)
    assert.equal(call.init.headers['Content-Type'], 'application/json')
  }
  assert.equal(JSON.stringify(result).includes(TOKEN), false)
})

test('load(participant) scans without an undocumented participant server filter and filters locally', async () => {
  let searchCount = 0
  const { fetchImpl } = mockFetch((call) => {
    const metadata = metadataRoute(call)
    if (metadata) return metadata
    if (pathname(call).endsWith('/workitems:search')) {
      searchCount += 1
      const payload = body(call)
      assert.equal(Object.hasOwn(payload, 'conditions'), false)
      return page([
        workitem('mine', { participants: [USER_ID] }),
        workitem('not-mine', { participants: ['someone-else'] }),
        workitem('assigned-is-not-enough', { assignedTo: USER_ID, participants: [] }),
      ])
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })

  const result = await createCodeupApi(fetchImpl).load({
    token: TOKEN,
    organizationId: ORG_ID,
    projectId: PROJECT_ID,
    scope: 'participant',
  })
  assert.equal(searchCount, 1)
  assert.deepEqual(result.items.map(item => item.id), ['mine'])
  assert.deepEqual(result.items[0].relations, ['participant'])
})

test('load scans every project and follows every workitem page without a false truncation warning', async () => {
  const projects = Array.from({ length: 6 }, (_, index) => ({
    id: `project-${index + 1}`,
    name: `Project ${index + 1}`,
  }))
  const scannedProjects = []
  const { fetchImpl } = mockFetch((call) => {
    if (pathname(call) === '/oapi/v1/platform/user') {
      return response({ id: USER_ID, name: 'Test user', lastOrganization: ORG_ID })
    }
    if (pathname(call) === '/oapi/v1/platform/organizations') {
      return response([{ id: ORG_ID, name: 'Org one' }])
    }
    if (pathname(call).endsWith('/projects:search')) {
      return response(projects, { headers: { 'x-total': 6, 'x-total-pages': 1 } })
    }
    if (pathname(call).endsWith('/workitems:search')) {
      const payload = body(call)
      scannedProjects.push(payload.spaceId)
      if (payload.page === 1) {
        return page([workitem(`${payload.spaceId}-a`, { assignedTo: USER_ID })], 2)
      }
      return page([workitem(`${payload.spaceId}-b`, { participants: [USER_ID] })], 2)
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })
  const result = await createCodeupApi(fetchImpl).load({
    token: TOKEN,
    organizationId: ORG_ID,
    scope: 'all',
  })
  assert.equal(result.truncated, false)
  assert.equal(result.stats.truncatedReason, '')
  assert.equal(result.stats.projectsSearched, 6)
  assert.equal(result.stats.pagesFetched, 12)
  assert.equal(result.items.length, 12)
  assert.deepEqual(scannedProjects, projects.flatMap(project => [project.id, project.id]))
})

test('only an extreme page count sets truncated, with an explicit reason', async () => {
  const { fetchImpl } = mockFetch((call) => {
    const metadata = metadataRoute(call)
    if (metadata) return metadata
    if (pathname(call).endsWith('/workitems:search')) {
      // The API keeps claiming more pages: the per-project safety guard stops it.
      return page([], 9999)
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })
  const result = await createCodeupApi(fetchImpl).load({
    token: TOKEN,
    organizationId: ORG_ID,
    projectId: PROJECT_ID,
  })
  assert.equal(result.truncated, true)
  assert.match(result.stats.truncatedReason, /workitems/)
  assert.ok(result.stats.pagesFetched >= 50)
})

test('detail maps display values and normalizes ISO, Unix milliseconds, and null times', async () => {
  const { calls, fetchImpl } = mockFetch((call) => {
    assert.equal(
      pathname(call),
      `/oapi/v1/projex/organizations/${ORG_ID}/workitems/issue-1`,
    )
    return response({
      ...workitem('issue-1', { assignedTo: USER_ID, participants: [USER_ID] }),
      description: '# Detailed description',
      formatType: 'MARKDOWN',
      gmtCreate: 1700000000000,
      gmtModified: '2024-01-02T03:04:05.000Z',
      updateStatusAt: null,
      customFieldValues: [{
        fieldId: 'priority',
        fieldName: '优先级',
        fieldFormat: 'list',
        values: [
          { identifier: 'high', displayValue: '高' },
          { identifier: 'fallback-id', displayValue: '' },
        ],
      }],
    })
  })
  const result = await createCodeupApi(fetchImpl).detail({
    token: TOKEN,
    organizationId: ORG_ID,
    issueId: 'issue-1',
  })

  assert.equal(calls.length, 1)
  assert.equal(calls[0].init.headers['x-yunxiao-token'], TOKEN)
  assert.equal(result.description, '# Detailed description')
  assert.equal(result.formatType, 'MARKDOWN')
  assert.equal(result.status.displayName, '处理中')
  assert.equal(result.assignedTo.id, USER_ID)
  assert.equal(result.participants[0].id, USER_ID)
  assert.equal(result.space.id, PROJECT_ID)
  assert.equal(result.workitemType.name, '任务')
  assert.equal(result.serialNumber, 'TASK-issue-1')
  assert.equal(result.gmtCreate, new Date(1700000000000).toISOString())
  assert.equal(result.gmtModified, '2024-01-02T03:04:05.000Z')
  assert.equal(result.updateStatusAt, null)
  assert.deepEqual(result.customFieldValues[0].displayValues, ['高', 'fallback-id'])
  assert.equal(result.customFieldValues[0].displayValue, '高, fallback-id')
  assert.deepEqual(result.customFieldValues[0].values, [
    { identifier: 'high', displayValue: '高' },
    { identifier: 'fallback-id', displayValue: 'fallback-id' },
  ])
  assert.equal(JSON.stringify(result).includes(TOKEN), false)
})

test('HTTP errors keep bounded server detail without exposing token or authentication headers', async () => {
  const rawResponse = JSON.stringify({
    message: `Authentication failed for ${TOKEN}; RAW_RESPONSE_MUST_NOT_LEAK`,
    request: { 'x-yunxiao-token': TOKEN },
  })
  const httpApi = createCodeupApi(async () => response(rawResponse, { status: 401 }))
  await assert.rejects(
    httpApi.detail({ token: TOKEN, organizationId: ORG_ID, issueId: 'issue-1' }),
    (error) => {
      assert.ok(error instanceof CodeupError)
      assert.equal(error.code, 'permission-denied')
      assert.equal(error.details.status, 401)
      const exposed = `${error.message}\n${JSON.stringify(error.details)}`
      assert.equal(exposed.includes(TOKEN), false)
      assert.equal(exposed.includes('x-yunxiao-token'), false)
      assert.equal(error.details.detail.includes('Authentication failed for [redacted]'), true)
      assert.equal(error.details.detail.includes('RAW_RESPONSE_MUST_NOT_LEAK'), true)
      assert.equal(error.details.detail.length <= 300, true)
      return true
    },
  )

  const networkApi = createCodeupApi(async () => {
    throw new Error(`Socket failed for ${TOKEN}; RAW_NETWORK_ERROR_MUST_NOT_LEAK`)
  })
  await assert.rejects(
    networkApi.detail({ token: TOKEN, organizationId: ORG_ID, issueId: 'issue-1' }),
    (error) => {
      assert.ok(error instanceof CodeupError)
      assert.equal(error.code, 'network')
      assert.equal(error.message.includes(TOKEN), false)
      assert.equal(error.message.includes('RAW_NETWORK_ERROR_MUST_NOT_LEAK'), false)
      return true
    },
  )
})

test('load paginates 20 matched work items per call and resumes seamlessly via cursor', async () => {
  const projects = [
    { id: 'proj-1', name: 'Project 1' },
    { id: 'proj-2', name: 'Project 2' },
  ]
  const proj1Items = Array.from({ length: 28 }, (_, index) =>
    workitem(`p1-${index + 1}`, { assignedTo: USER_ID }))
  const proj2Items = Array.from({ length: 17 }, (_, index) =>
    workitem(`p2-${index + 1}`, { participants: [USER_ID] }))
  const requestedPaths = []
  let shiftInserted = false

  const { fetchImpl } = mockFetch((call) => {
    requestedPaths.push(pathname(call))
    if (pathname(call) === '/oapi/v1/platform/user') {
      return response({ id: USER_ID, name: 'Test user', lastOrganization: ORG_ID })
    }
    if (pathname(call) === '/oapi/v1/platform/organizations') {
      return response([{ id: ORG_ID, name: 'Org one' }])
    }
    if (pathname(call).endsWith('/projects:search')) {
      return response(projects, { headers: { 'x-total': 2, 'x-total-pages': 1 } })
    }
    if (pathname(call).endsWith('/workitems:search')) {
      const payload = body(call)
      if (payload.spaceId === 'proj-1') {
        const rows = shiftInserted
          ? [workitem('new-top', { assignedTo: USER_ID }), ...proj1Items]
          : proj1Items
        return page(rows, 1)
      }
      if (payload.spaceId === 'proj-2') {
        return page(proj2Items, 1)
      }
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })

  const api = createCodeupApi(fetchImpl)

  // First page: stops at 20 items in proj-1 without scanning proj-2.
  const first = await api.load({ token: TOKEN, organizationId: ORG_ID, scope: 'all' })
  assert.equal(first.items.length, 20)
  assert.equal(first.hasMore, true)
  assert.deepEqual(first.nextCursor, { projectIndex: 0, page: 1, offset: 20, anchorId: 'p1-20' })
  assert.equal(first.stats.projectsSearched, 1)
  assert.equal(first.items[0].id, 'p1-1')
  assert.equal(first.items[19].id, 'p1-20')

  // Simulate an item inserted at the top before page 2 is fetched: anchorId keeps position exact.
  shiftInserted = true
  requestedPaths.length = 0
  const second = await api.load({
    token: TOKEN,
    organizationId: ORG_ID,
    scope: 'all',
    cursor: first.nextCursor,
  })
  assert.equal(requestedPaths.includes('/oapi/v1/platform/organizations'), false)
  assert.equal(second.items.length, 20)
  assert.equal(second.hasMore, true)
  assert.deepEqual(second.items.map(item => item.id), [
    ...Array.from({ length: 8 }, (_, i) => `p1-${21 + i}`),
    ...Array.from({ length: 12 }, (_, i) => `p2-${1 + i}`),
  ])

  const third = await api.load({
    token: TOKEN,
    organizationId: ORG_ID,
    scope: 'all',
    cursor: second.nextCursor,
  })
  assert.equal(third.items.length, 5)
  assert.equal(third.hasMore, false)
  assert.equal(third.nextCursor, null)
  assert.deepEqual(third.items.map(item => item.id), [
    'p2-13', 'p2-14', 'p2-15', 'p2-16', 'p2-17',
  ])
})

test('load returns hasMore=false on exact 20-item boundary and skips project search on single-project cursor load', async () => {
  const exactItems = Array.from({ length: 20 }, (_, index) =>
    workitem(`exact-${index + 1}`, { assignedTo: USER_ID }))
  const requestedPaths = []
  const { fetchImpl } = mockFetch((call) => {
    requestedPaths.push(pathname(call))
    const metadata = metadataRoute(call)
    if (metadata) return metadata
    if (pathname(call).endsWith('/workitems:search')) {
      return page(exactItems, 1)
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })

  const api = createCodeupApi(fetchImpl)
  const exact = await api.load({
    token: TOKEN,
    organizationId: ORG_ID,
    projectId: PROJECT_ID,
  })
  assert.equal(exact.items.length, 20)
  assert.equal(exact.hasMore, false)
  assert.equal(exact.nextCursor, null)

  requestedPaths.length = 0
  await api.load({
    token: TOKEN,
    organizationId: ORG_ID,
    projectId: PROJECT_ID,
    cursor: { projectIndex: 0, page: 1, offset: 10, anchorId: 'exact-10' },
  })
  assert.equal(requestedPaths.includes('/oapi/v1/platform/organizations'), false)
  assert.equal(requestedPaths.some(p => p.endsWith('/projects:search')), false)

  await assert.rejects(
    api.load({ token: TOKEN, organizationId: ORG_ID, pageSize: 0 }),
    error => error instanceof CodeupError && error.code === 'bad-request',
  )
  await assert.rejects(
    api.load({ token: TOKEN, organizationId: ORG_ID, cursor: { projectIndex: -1, page: 1, offset: 0 } }),
    error => error instanceof CodeupError && error.code === 'bad-request',
  )
})

test('count scans all selected projects and pages to compute exact matched totals', async () => {
  const projects = [
    { id: 'proj-1', name: 'Project 1' },
    { id: 'proj-2', name: 'Project 2' },
  ]
  const proj1Page1 = Array.from({ length: 22 }, (_, i) => workitem(`p1-a-${i + 1}`, { assignedTo: USER_ID }))
  const proj1Page2 = [
    workitem('p1-b-1', { assignedTo: USER_ID, participants: [USER_ID] }),
    workitem('p1-other', { assignedTo: 'someone-else' }),
  ]
  const proj2Page1 = Array.from({ length: 12 }, (_, i) => workitem(`p2-${i + 1}`, { participants: [USER_ID] }))

  const { fetchImpl } = mockFetch((call) => {
    if (pathname(call) === '/oapi/v1/platform/user') {
      return response({ id: USER_ID, name: 'Test user', lastOrganization: ORG_ID })
    }
    if (pathname(call) === '/oapi/v1/platform/organizations') {
      return response([{ id: ORG_ID, name: 'Org one' }])
    }
    if (pathname(call).endsWith('/projects:search')) {
      return response(projects, { headers: { 'x-total': 2, 'x-total-pages': 1 } })
    }
    if (pathname(call).endsWith('/workitems:search')) {
      const payload = body(call)
      if (payload.spaceId === 'proj-1') {
        return payload.page === 1 ? page(proj1Page1, 2) : page(proj1Page2, 2)
      }
      if (payload.spaceId === 'proj-2') {
        return page(proj2Page1, 1)
      }
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })

  const api = createCodeupApi(fetchImpl)
  const firstPage = await api.load({ token: TOKEN, organizationId: ORG_ID, scope: 'all' })
  assert.equal(firstPage.items.length, 20)
  assert.equal(firstPage.hasMore, true)
  assert.equal(firstPage.totalCount, null)

  const summary = await api.count({ token: TOKEN, organizationId: ORG_ID, scope: 'all' })
  assert.equal(summary.total, 36)
  assert.equal(summary.assigned, 23)
  assert.equal(summary.participant, 13)
  assert.equal(summary.truncated, false)

  const relatedSummary = await api.count({ token: TOKEN, organizationId: ORG_ID })
  assert.equal(relatedSummary.scope, 'related')
  assert.equal(relatedSummary.total, 35)
  assert.equal(relatedSummary.assigned, 23)
  assert.equal(relatedSummary.participant, 13)

  const singleProject = await api.count({ token: TOKEN, organizationId: ORG_ID, projectId: 'proj-2', scope: 'all' })
  assert.equal(singleProject.total, 12)
  assert.equal(singleProject.assigned, 0)
  assert.equal(singleProject.participant, 12)
})

test('repositories resolves and deduplicates task-linked repositories from extRelationRecords and custom fields', async () => {
  const { fetchImpl } = mockFetch((call) => {
    const path = pathname(call)
    if (path === '/oapi/v1/platform/user') {
      return response({ id: USER_ID, name: 'Test user', username: 'git-tester', lastOrganization: ORG_ID })
    }
    if (path === `/oapi/v1/projex/organizations/${ORG_ID}/workitems/issue-1`) {
      return response({
        ...workitem('issue-1'),
        customFieldValues: [{
          fieldId: 'cf-repo',
          fieldName: '关联仓库',
          fieldFormat: 'text',
          values: [{ identifier: '', displayValue: 'https://codeup.aliyun.com/org-1/group/web-app.git' }],
        }],
      })
    }
    if (path === `/oapi/v1/projex/organizations/${ORG_ID}/workitems/issue-1/extRelationRecords`) {
      return response([
        { id: 'rel-1', category: 'codeupBranch', projectId: '101', url: 'https://codeup.aliyun.com/org-1/backend/tree/feat-1' },
        { id: 'rel-2', category: 'codeupCommit', projectId: '101', url: 'https://codeup.aliyun.com/org-1/backend/commit/abc' },
        { id: 'rel-3', category: 'ChangeRequest', changeRequestId: 'cr-1', url: 'https://flow.aliyun.com/cr/1' },
      ])
    }
    if (path === `/oapi/v1/codeup/organizations/${ORG_ID}/repositories/101`) {
      return response({
        id: 101,
        name: 'backend',
        path: 'backend',
        pathWithNamespace: 'org-1/backend',
        httpUrlToRepository: 'https://codeup.aliyun.com/org-1/backend.git',
        sshUrlToRepo: 'git@codeup.aliyun.com:org-1/backend.git',
        webUrl: 'https://codeup.aliyun.com/org-1/backend',
      })
    }
    if (path === `/oapi/v1/codeup/organizations/${ORG_ID}/repositories/${encodeURIComponent('org-1/group/web-app')}`) {
      return response({
        id: 202,
        name: 'web-app',
        path: 'web-app',
        pathWithNamespace: 'org-1/group/web-app',
        httpUrlToRepo: 'https://codeup.aliyun.com/org-1/group/web-app.git',
        sshUrlToRepo: 'git@codeup.aliyun.com:org-1/group/web-app.git',
      })
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })

  const result = await createCodeupApi(fetchImpl).repositories({
    token: TOKEN,
    organizationId: ORG_ID,
    issueId: 'issue-1',
  })
  assert.equal(result.user.username, 'git-tester')
  assert.deepEqual(result.repositories.map(item => ({ id: item.id, path: item.path, httpUrl: item.httpUrl, branch: item.branch || '' })), [
    { id: '101', path: 'backend', httpUrl: 'https://codeup.aliyun.com/org-1/backend.git', branch: 'feat-1' },
    { id: '202', path: 'web-app', httpUrl: 'https://codeup.aliyun.com/org-1/group/web-app.git', branch: '' },
  ])
})

test('repositories falls back to per-category extRelationRecords on 400 and returns empty when unlinked', async () => {
  const seenUrls = []
  const { fetchImpl } = mockFetch((call) => {
    seenUrls.push(call.url)
    const parsed = new URL(call.url)
    if (parsed.pathname === '/oapi/v1/platform/user') {
      return response({ id: USER_ID, name: 'Test user', username: 'git-tester' })
    }
    if (parsed.pathname === `/oapi/v1/projex/organizations/${ORG_ID}/workitems/issue-empty`) {
      return response(workitem('issue-empty'))
    }
    if (parsed.pathname === `/oapi/v1/projex/organizations/${ORG_ID}/workitems/issue-empty/extRelationRecords`) {
      if (!parsed.searchParams.get('category')) {
        return response({ error: 'category required' }, { status: 400 })
      }
      return response([])
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })

  const result = await createCodeupApi(fetchImpl).repositories({
    token: TOKEN,
    organizationId: ORG_ID,
    issueId: 'issue-empty',
  })
  assert.deepEqual(result.repositories, [])
  assert.ok(seenUrls.some(url => url.includes('category=codeupBranch')))
  assert.ok(seenUrls.some(url => url.includes('category=codeupMergeRequest')))
})

test('listRepositories lists paginated organization repositories with search and repository() resolves a single repo', async () => {
  const seenUrls = []
  const { fetchImpl } = mockFetch((call) => {
    seenUrls.push(call.url)
    const parsed = new URL(call.url)
    if (parsed.pathname === '/oapi/v1/platform/user') {
      return response({ id: USER_ID, name: 'Test user', username: 'git-tester', lastOrganization: ORG_ID })
    }
    if (parsed.pathname === '/oapi/v1/platform/organizations') {
      return response([{ id: ORG_ID, name: 'Org one', description: 'Unit test' }])
    }
    if (parsed.pathname === `/oapi/v1/codeup/organizations/${ORG_ID}/repositories`) {
      assert.equal(parsed.searchParams.get('page'), '1')
      assert.equal(parsed.searchParams.get('perPage'), '20')
      assert.equal(parsed.searchParams.get('search'), 'backend')
      assert.equal(parsed.searchParams.get('orderBy'), 'last_activity_at')
      assert.equal(parsed.searchParams.get('sort'), 'desc')
      return response(
        [{
          id: 101,
          name: 'backend',
          path: 'backend',
          pathWithNamespace: 'org-1/backend',
          description: 'Core backend service',
          visibilityLevel: 0,
          archived: false,
          defaultBranch: 'main',
          httpUrlToRepo: 'https://codeup.aliyun.com/org-1/backend.git',
          sshUrlToRepo: 'git@codeup.aliyun.com:org-1/backend.git',
          webUrl: 'https://codeup.aliyun.com/org-1/backend',
          createdAt: '2026-01-01T00:00:00Z',
          lastActivityAt: '2026-11-20T08:00:00Z',
        }],
        { headers: { 'x-total': '25', 'x-total-pages': '2' } },
      )
    }
    if (parsed.pathname === `/oapi/v1/codeup/organizations/${ORG_ID}/repositories/101`) {
      return response({
        id: 101,
        name: 'backend',
        path: 'backend',
        pathWithNamespace: 'org-1/backend',
        httpUrlToRepo: 'https://codeup.aliyun.com/org-1/backend.git',
        sshUrlToRepo: 'git@codeup.aliyun.com:org-1/backend.git',
        webUrl: 'https://codeup.aliyun.com/org-1/backend',
      })
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })

  const api = createCodeupApi(fetchImpl)
  const listed = await api.listRepositories({
    token: TOKEN,
    search: 'backend',
    page: 1,
    pageSize: 20,
  })
  assert.equal(listed.selectedOrganizationId, ORG_ID)
  assert.equal(listed.organizations.length, 1)
  assert.equal(listed.totalCount, 25)
  assert.equal(listed.hasMore, true)
  assert.equal(listed.nextPage, 2)
  assert.equal(listed.items.length, 1)
  assert.equal(listed.items[0].id, '101')
  assert.equal(listed.items[0].fullName, 'org-1/backend')
  assert.equal(listed.items[0].visibility, 'private')
  assert.equal(listed.items[0].defaultBranch, 'main')
  assert.equal(listed.items[0].description, 'Core backend service')

  const single = await api.repository({
    token: TOKEN,
    organizationId: ORG_ID,
    repositoryId: '101',
  })
  assert.equal(single.user.username, 'git-tester')
  assert.equal(single.repository.path, 'backend')
  assert.equal(single.repository.httpUrl, 'https://codeup.aliyun.com/org-1/backend.git')
  assert.equal(JSON.stringify(listed).includes(TOKEN), false)
})

test('listPullRequests queries Codeup changeRequests with filters and pullRequestDetail loads single MR', async () => {
  const { fetchImpl } = mockFetch((call) => {
    const parsed = new URL(call.url)
    if (parsed.pathname === '/oapi/v1/platform/user') {
      return response({ id: USER_ID, name: 'Test user', username: 'git-tester', lastOrganization: ORG_ID })
    }
    if (parsed.pathname === '/oapi/v1/platform/organizations') {
      return response([{ id: ORG_ID, name: 'Org one', description: 'Unit test' }])
    }
    if (parsed.pathname === `/oapi/v1/codeup/organizations/${ORG_ID}/repositories`) {
      return response([{
        id: 101,
        name: 'backend',
        path: 'backend',
        pathWithNamespace: 'org-1/backend',
        httpUrlToRepo: 'https://codeup.aliyun.com/org-1/backend.git',
      }])
    }
    if (parsed.pathname === `/oapi/v1/codeup/organizations/${ORG_ID}/changeRequests`) {
      assert.equal(parsed.searchParams.get('state'), 'opened')
      assert.equal(parsed.searchParams.get('projectIds'), '101')
      assert.equal(parsed.searchParams.get('search'), 'oauth')
      return response(
        [{
          localId: 7,
          projectId: 101,
          title: 'Add OAuth support',
          description: '## Summary\nImplement OAuth flow',
          state: 'UNDER_REVIEW',
          workInProgress: true,
          hasConflict: false,
          sourceBranch: 'feat/oauth',
          targetBranch: 'main',
          author: { userId: 'u1', name: 'Alice' },
          reviewers: [{ userId: 'u2', name: 'Bob', reviewOpinionStatus: 'PASS' }],
          totalCommentCount: 3,
          webUrl: 'https://codeup.aliyun.com/org-1/backend/change/7',
          createdAt: '2026-11-20T01:00:00Z',
          updatedAt: '2026-11-21T02:00:00Z',
        }],
        { headers: { 'x-total': '1', 'x-total-pages': '1' } },
      )
    }
    if (parsed.pathname === `/oapi/v1/codeup/organizations/${ORG_ID}/repositories/101/changeRequests/7`) {
      return response({
        localId: 7,
        projectId: 101,
        title: 'Add OAuth support',
        description: 'Full MR description',
        state: 'MERGED',
        sourceBranch: 'feat/oauth',
        targetBranch: 'main',
        author: { userId: 'u1', name: 'Alice' },
        webUrl: 'https://codeup.aliyun.com/org-1/backend/change/7',
        createdAt: '2026-11-20T01:00:00Z',
        updatedAt: '2026-11-22T02:00:00Z',
      })
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })

  const api = createCodeupApi(fetchImpl)
  const listed = await api.listPullRequests({
    token: TOKEN,
    repositoryId: '101',
    state: 'open',
    search: 'oauth',
  })
  assert.equal(listed.selectedOrganizationId, ORG_ID)
  assert.equal(listed.totalCount, 1)
  assert.equal(listed.hasMore, false)
  assert.equal(listed.repositories.length, 1)
  assert.equal(listed.items.length, 1)
  assert.equal(listed.items[0].id, '101#7')
  assert.equal(listed.items[0].serialNumber, '!7')
  assert.equal(listed.items[0].state, 'open')
  assert.equal(listed.items[0].draft, true)
  assert.equal(listed.items[0].sourceBranch, 'feat/oauth')
  assert.equal(listed.items[0].targetBranch, 'main')
  assert.equal(listed.items[0].repositoryName, 'org-1/backend')
  assert.equal(listed.items[0].commentsCount, 3)

  const detail = await api.pullRequestDetail({
    token: TOKEN,
    organizationId: ORG_ID,
    pullRequestId: '101#7',
  })
  assert.equal(detail.id, '101#7')
  assert.equal(detail.state, 'merged')
  assert.equal(detail.description, 'Full MR description')
  assert.equal(JSON.stringify(detail).includes(TOKEN), false)
})

test('detail normalizes Yunxiao empty and rich-text JSON/HTML descriptions cleanly', async () => {
  const emptyRichJson = JSON.stringify({
    htmlValue: ' <article class="4ever-article"> <p style="text-align:left;text-indent:0;margin-left:0"> <span> </span> </p> </article>',
    jsonMLValue: ['root', {}, ['p', {}, ['span', { 'data-type': 'text' }, ['span', { 'data-type': 'leaf' }, '']]]],
  })
  const populatedRichJson = JSON.stringify({
    htmlValue: '<article class="4ever-article"><h2>报错原因</h2><p>更新<strong>商贸拓客</strong>时返回 <code>500</code></p><ul><li><p><span>检查请求参数</span></p></li><li><p><span>查看 <a href="https://example.com/logs">日志</a> 和 <a href="javascript:alert(1)">危险链接</a></span></p></li></ul><pre><code class="language-sql">SELECT * FROM t WHERE a &lt; b;\n</code></pre></article>',
    jsonMLValue: ['root', {}],
  })
  const jsonMlOnly = JSON.stringify({
    htmlValue: '',
    jsonMLValue: ['root', {}, ['p', {}, ['span', { 'data-type': 'text' }, ['span', { 'data-type': 'leaf' }, '来自 JsonML 的描述']]]],
  })
  const emptyRawHtml = '<article class="4ever-article"><p>&nbsp;<br/></p></article>'

  const cases = {
    'empty-json': { description: emptyRichJson, formatType: 'RICHTEXT' },
    'rich-json': { description: populatedRichJson, formatType: 'RICHTEXT' },
    'jsonml-only': { description: jsonMlOnly, formatType: 'RICHTEXT' },
    'empty-html': { description: emptyRawHtml, formatType: 'HTML' },
    'plain-json': { description: '{"status":500,"message":"error"}', formatType: null },
  }

  const { fetchImpl } = mockFetch((call) => {
    const id = pathname(call).split('/').pop()
    const payload = cases[id]
    assert.ok(payload, `unexpected id ${id}`)
    return response({
      ...workitem(id, { assignedTo: USER_ID }),
      ...payload,
    })
  })

  const api = createCodeupApi(fetchImpl)

  const emptyResult = await api.detail({ token: TOKEN, organizationId: ORG_ID, issueId: 'empty-json' })
  assert.equal(emptyResult.description, '')

  const richResult = await api.detail({ token: TOKEN, organizationId: ORG_ID, issueId: 'rich-json' })
  assert.equal(richResult.formatType, 'MARKDOWN')
  assert.ok(richResult.description.includes('## 报错原因'))
  assert.ok(richResult.description.includes('更新**商贸拓客**时返回 `500`'))
  assert.ok(richResult.description.includes('- 检查请求参数'))
  assert.ok(richResult.description.includes('[日志](https://example.com/logs)'))
  assert.ok(richResult.description.includes('危险链接'))
  assert.equal(richResult.description.includes('javascript:'), false)
  assert.ok(richResult.description.includes('```sql\nSELECT * FROM t WHERE a < b;\n```'))

  const jsonMlResult = await api.detail({ token: TOKEN, organizationId: ORG_ID, issueId: 'jsonml-only' })
  assert.equal(jsonMlResult.description, '来自 JsonML 的描述')
  assert.equal(jsonMlResult.formatType, 'MARKDOWN')

  const emptyHtmlResult = await api.detail({ token: TOKEN, organizationId: ORG_ID, issueId: 'empty-html' })
  assert.equal(emptyHtmlResult.description, '')

  const plainJsonResult = await api.detail({ token: TOKEN, organizationId: ORG_ID, issueId: 'plain-json' })
  assert.equal(plainJsonResult.description, '{"status":500,"message":"error"}')
})
test('load defaults to related scope, honors all/assigned/participant scopes, and filters keyword locally', async () => {
  const rows = [
    workitem('both', { assignedTo: USER_ID, participants: [USER_ID] }),
    workitem('assigned-only', { assignedTo: USER_ID, participants: ['someone-else'] }),
    workitem('participant-only', { assignedTo: 'someone-else', participants: [USER_ID] }),
    workitem('unrelated', { assignedTo: 'someone-else', participants: ['another-user'] }),
  ]
  rows[1].subject = 'Alpha task'
  rows[2].subject = 'Beta task'
  rows[2].serialNumber = 'REQ-777'
  rows[3].subject = 'Gamma unrelated'
  const { fetchImpl } = mockFetch((call) => {
    const metadata = metadataRoute(call)
    if (metadata) return metadata
    if (pathname(call).endsWith('/workitems:search')) return page(rows, 1)
    throw new Error(`Unexpected request: ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const base = { token: TOKEN, organizationId: ORG_ID, projectId: PROJECT_ID }

  const related = await api.load({ ...base })
  assert.equal(related.scope, 'related')
  assert.deepEqual(related.items.map(item => item.id), ['both', 'assigned-only', 'participant-only'])
  assert.deepEqual(related.items.map(item => item.relations), [
    ['assigned', 'participant'], ['assigned'], ['participant'],
  ])

  const all = await api.load({ ...base, scope: 'all' })
  assert.equal(all.scope, 'all')
  assert.deepEqual(all.items.map(item => item.id), ['both', 'assigned-only', 'participant-only', 'unrelated'])
  assert.deepEqual(all.items[3].relations, [])

  const assigned = await api.load({ ...base, scope: 'assigned' })
  assert.deepEqual(assigned.items.map(item => item.id), ['both', 'assigned-only'])
  const participant = await api.load({ ...base, scope: 'participant' })
  assert.deepEqual(participant.items.map(item => item.id), ['both', 'participant-only'])

  const bySerial = await api.load({ ...base, keyword: 'req-777' })
  assert.deepEqual(bySerial.items.map(item => item.id), ['participant-only'])
  const bySubject = await api.load({ ...base, keyword: 'ALPHA' })
  assert.deepEqual(bySubject.items.map(item => item.id), ['assigned-only'])
  const unrelatedKeyword = await api.load({ ...base, scope: 'all', keyword: 'gamma' })
  assert.deepEqual(unrelatedKeyword.items.map(item => item.id), ['unrelated'])
  const relatedExcludesUnrelated = await api.load({ ...base, keyword: 'gamma' })
  assert.deepEqual(relatedExcludesUnrelated.items, [])

  await assert.rejects(
    api.load({ ...base, scope: 'bogus' }),
    error => error instanceof CodeupError && error.code === 'bad-request' && error.message.includes('related'),
  )
})

test('createWorkitem posts a normalized body and defaults the assignee to the current user', async () => {
  let posted
  const { fetchImpl } = mockFetch((call) => {
    const metadata = metadataRoute(call)
    if (metadata) return metadata
    if (pathname(call) === `/oapi/v1/projex/organizations/${ORG_ID}/workitems` && call.init.method === 'POST') {
      posted = body(call)
      return response({ id: 'new-1' })
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const created = await api.createWorkitem({
    token: TOKEN,
    organizationId: ORG_ID,
    spaceId: PROJECT_ID,
    workitemTypeId: 'type-task',
    subject: 'New task',
    description: '## 描述',
    formatType: 'markdown',
    participants: ['u1', 'u2'],
    labels: ['l1'],
    trackers: ['t1'],
    sprint: 'sprint-1',
    parentId: 'parent-1',
    verifier: 'v1',
    customFieldValues: { cf1: 'a', cf2: ['x', 'y'], cf3: '' },
  })
  assert.deepEqual(created, {
    id: 'new-1',
    organizationId: ORG_ID,
    spaceId: PROJECT_ID,
    subject: 'New task',
    assignedTo: USER_ID,
  })
  assert.deepEqual(posted, {
    assignedTo: USER_ID,
    spaceId: PROJECT_ID,
    subject: 'New task',
    workitemTypeId: 'type-task',
    description: '## 描述',
    formatType: 'MARKDOWN',
    participants: ['u1', 'u2'],
    labels: ['l1'],
    trackers: ['t1'],
    sprint: 'sprint-1',
    parentId: 'parent-1',
    verifier: 'v1',
    customFieldValues: { cf1: 'a', cf2: 'x,y' },
  })
  await assert.rejects(
    api.createWorkitem({ token: TOKEN, organizationId: ORG_ID }),
    error => error instanceof CodeupError && error.code === 'bad-request'
      && error.message.includes('spaceId')
      && error.message.includes('workitemTypeId')
      && error.message.includes('subject'),
  )
  await assert.rejects(
    api.createWorkitem({
      token: TOKEN,
      organizationId: ORG_ID,
      spaceId: PROJECT_ID,
      workitemTypeId: 'type-task',
      subject: 'Bad format',
      formatType: 'HTML',
    }),
    error => error instanceof CodeupError && error.code === 'bad-request',
  )
})

test('updateWorkitem keeps description clearing, ignores empty fields, and flattens custom fields', async () => {
  let putBody
  const { fetchImpl } = mockFetch((call) => {
    const metadata = metadataRoute(call)
    if (metadata) return metadata
    if (pathname(call) === `/oapi/v1/projex/organizations/${ORG_ID}/workitems/w-1` && call.init.method === 'PUT') {
      putBody = body(call)
      return response({})
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const result = await api.updateWorkitem({
    token: TOKEN,
    organizationId: ORG_ID,
    workitemId: 'w-1',
    fields: {
      subject: 'Updated',
      description: '',
      status: '',
      emptyIgnored: '',
      labels: ['l1'],
      customFieldValues: { cf1: 'v1', cf2: ['a', 'b'], cf3: '' },
      workitemId: 'ignored',
      organizationId: 'ignored',
    },
  })
  assert.deepEqual(putBody, {
    subject: 'Updated',
    description: '',
    labels: ['l1'],
    cf1: 'v1',
    cf2: ['a', 'b'],
  })
  assert.equal(result.ok, true)
  assert.equal(result.organizationId, ORG_ID)
  assert.equal(result.workitemId, 'w-1')
  assert.deepEqual(result.updatedFields, ['subject', 'description', 'labels', 'cf1', 'cf2'])

  await assert.rejects(
    api.updateWorkitem({ token: TOKEN, organizationId: ORG_ID, workitemId: 'w-1', fields: { emptyIgnored: '' } }),
    error => error instanceof CodeupError && error.code === 'bad-request' && error.message.includes('fields'),
  )
  await assert.rejects(
    api.updateWorkitem({ token: TOKEN, organizationId: ORG_ID, workitemId: 'w-1', fields: [] }),
    error => error instanceof CodeupError && error.code === 'bad-request',
  )
})

test('listCodeRelations queries requested categories and maps relation records', async () => {
  const requested = []
  const { fetchImpl } = mockFetch((call) => {
    const metadata = metadataRoute(call)
    if (metadata) return metadata
    const parsed = new URL(call.url)
    if (parsed.pathname === `/oapi/v1/projex/organizations/${ORG_ID}/workitems/w-1/extRelationRecords`) {
      const category = parsed.searchParams.get('category')
      requested.push(category)
      if (category === 'codeupBranch') {
        return response([{
          relationRecordId: 'rel-1', category: 'codeupBranch', projectId: '101', businessId: 'feature/x',
          creator: 'u1', gmtCreate: 1700000000000, title: 'branch title', url: 'https://example.invalid/branch',
        }])
      }
      if (category === 'codeupCommit') {
        return response([{
          id: 'rel-2', projectId: '101', businessId: 'abc123', creator: 'u2', gmtCreate: '2026-01-02T03:04:05Z',
        }])
      }
      return response({ error: 'unsupported' }, { status: 400 })
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const result = await api.listCodeRelations({ token: TOKEN, organizationId: ORG_ID, workitemId: 'w-1' })
  assert.equal(result.organizationId, ORG_ID)
  assert.equal(result.workitemId, 'w-1')
  assert.deepEqual(requested.sort(), ['codeupBranch', 'codeupCommit', 'codeupMergeRequest'])
  assert.equal(result.records.length, 2)
  assert.deepEqual(result.records[0], {
    relationRecordId: 'rel-1',
    category: 'codeupBranch',
    projectId: '101',
    businessId: 'feature/x',
    creator: 'u1',
    gmtCreate: new Date(1700000000000).toISOString(),
    title: 'branch title',
    url: 'https://example.invalid/branch',
  })
  assert.deepEqual(result.records[1], {
    relationRecordId: 'rel-2',
    category: 'codeupCommit',
    projectId: '101',
    businessId: 'abc123',
    creator: 'u2',
    gmtCreate: '2026-01-02T03:04:05.000Z',
    title: '',
    url: '',
  })
  await assert.rejects(
    api.listCodeRelations({ token: TOKEN, organizationId: ORG_ID, workitemId: 'w-1', categories: ['codeupRepository'] }),
    error => error instanceof CodeupError && error.code === 'bad-request',
  )
  await assert.rejects(
    api.listCodeRelations({ token: TOKEN, organizationId: ORG_ID }),
    error => error instanceof CodeupError && error.code === 'bad-request',
  )
})

test('linkCodeRelation posts category-specific fields and unlinkCodeRelation deletes by record id', async () => {
  const posted = []
  let deletedPath = ''
  const { fetchImpl } = mockFetch((call) => {
    const metadata = metadataRoute(call)
    if (metadata) return metadata
    const parsed = new URL(call.url)
    if (parsed.pathname === `/oapi/v1/projex/organizations/${ORG_ID}/workitems/w-1/extRelationRecords` && call.init.method === 'POST') {
      posted.push(body(call))
      return response({ id: `rel-${posted.length}` })
    }
    if (parsed.pathname === `/oapi/v1/projex/organizations/${ORG_ID}/workitems/w-1/extRelationRecords/rel-9` && call.init.method === 'DELETE') {
      deletedPath = parsed.pathname
      return response(true)
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const branch = await api.linkCodeRelation({
    token: TOKEN, organizationId: ORG_ID, workitemId: 'w-1', category: 'codeupBranch',
    projectId: '101', branchName: 'feature/x', title: 'branch', url: 'https://example.invalid/x',
  })
  assert.equal(branch.id, 'rel-1')
  assert.equal(branch.category, 'codeupBranch')
  const commit = await api.linkCodeRelation({
    token: TOKEN, organizationId: ORG_ID, workitemId: 'w-1', category: 'codeupCommit',
    projectId: '101', commitSha: 'abc123',
  })
  assert.equal(commit.id, 'rel-2')
  const merge = await api.linkCodeRelation({
    token: TOKEN, organizationId: ORG_ID, workitemId: 'w-1', category: 'codeupMergeRequest',
    projectId: '101', mergeRequestId: '7', sourceBranch: 'feature/x', targetBranch: 'master', title: 'MR',
  })
  assert.equal(merge.id, 'rel-3')
  assert.deepEqual(posted, [
    { category: 'codeupBranch', projectId: '101', branchName: 'feature/x', title: 'branch', url: 'https://example.invalid/x' },
    { category: 'codeupCommit', projectId: '101', commitSha: 'abc123' },
    {
      category: 'codeupMergeRequest', projectId: '101', mergeRequestId: '7',
      sourceBranch: 'feature/x', targetBranch: 'master', title: 'MR',
    },
  ])
  const unlinked = await api.unlinkCodeRelation({
    token: TOKEN, organizationId: ORG_ID, workitemId: 'w-1', relationRecordId: 'rel-9',
  })
  assert.equal(unlinked.ok, true)
  assert.equal(unlinked.relationRecordId, 'rel-9')
  assert.equal(deletedPath, `/oapi/v1/projex/organizations/${ORG_ID}/workitems/w-1/extRelationRecords/rel-9`)
  await assert.rejects(
    api.linkCodeRelation({ token: TOKEN, organizationId: ORG_ID, workitemId: 'w-1', category: 'codeupBranch', projectId: '101' }),
    error => error instanceof CodeupError && error.code === 'bad-request' && error.message.includes('branchName'),
  )
  await assert.rejects(
    api.linkCodeRelation({ token: TOKEN, organizationId: ORG_ID, workitemId: 'w-1', category: 'codeupRepository', projectId: '101' }),
    error => error instanceof CodeupError && error.code === 'bad-request',
  )
  await assert.rejects(
    api.unlinkCodeRelation({ token: TOKEN, organizationId: ORG_ID, workitemId: 'w-1' }),
    error => error instanceof CodeupError && error.code === 'bad-request' && error.message.includes('relationRecordId'),
  )
})

test('createChangeRequest resolves repository ids, normalizes reviewers/work items, and returns MR detail', async () => {
  let mrBody
  const { fetchImpl } = mockFetch((call) => {
    const metadata = metadataRoute(call)
    if (metadata) return metadata
    const parsed = new URL(call.url)
    if (parsed.pathname === `/oapi/v1/codeup/organizations/${ORG_ID}/repositories/101/changeRequests` && call.init.method === 'POST') {
      mrBody = body(call)
      return response({
        localId: 7,
        projectId: 101,
        nameWithNamespace: 'org-1/backend',
        title: 'Add feature',
        description: 'MR desc',
        state: 'UNDER_REVIEW',
        sourceBranch: 'feature/x',
        targetBranch: 'master',
        webUrl: 'https://codeup.aliyun.com/org-1/backend/change/7',
        author: { userId: 'u1', name: 'Alice' },
      })
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const result = await api.createChangeRequest({
    token: TOKEN,
    organizationId: ORG_ID,
    repositoryId: '101',
    title: 'Add feature',
    sourceBranch: 'feature/x',
    targetBranch: 'master',
    description: 'MR desc',
    reviewerUserIds: ['u1', 'u2'],
    workItemIds: ['wi-1', 'wi-2'],
    triggerAIReviewRun: true,
  })
  assert.deepEqual(mrBody, {
    title: 'Add feature',
    sourceBranch: 'feature/x',
    targetBranch: 'master',
    sourceProjectId: '101',
    targetProjectId: '101',
    createFrom: 'WEB',
    triggerAIReviewRun: true,
    description: 'MR desc',
    reviewerUserIds: ['u1', 'u2'],
    workItemIds: 'wi-1,wi-2',
  })
  assert.equal(result.organizationId, ORG_ID)
  assert.equal(result.repositoryId, '101')
  assert.equal(result.workItemIds, 'wi-1,wi-2')
  assert.equal(result.item.id, '101#7')
  assert.equal(result.item.state, 'open')
  assert.equal(result.item.repositoryName, 'org-1/backend')
  assert.equal(result.item.title, 'Add feature')
  await assert.rejects(
    api.createChangeRequest({ token: TOKEN, organizationId: ORG_ID, repositoryId: '101' }),
    error => error instanceof CodeupError && error.code === 'bad-request',
  )
})

test('createChangeRequest resolves a non-numeric repository path to its numeric id', async () => {
  let mrPath = ''
  let mrBody
  const { fetchImpl } = mockFetch((call) => {
    const metadata = metadataRoute(call)
    if (metadata) return metadata
    const parsed = new URL(call.url)
    if (parsed.pathname === `/oapi/v1/codeup/organizations/${ORG_ID}/repositories/${encodeURIComponent('org-1/backend')}`) {
      return response({ id: 202, name: 'backend', pathWithNamespace: 'org-1/backend' })
    }
    if (parsed.pathname === `/oapi/v1/codeup/organizations/${ORG_ID}/repositories/${encodeURIComponent('org-1/backend')}/changeRequests`) {
      mrPath = parsed.pathname
      mrBody = body(call)
      return response({ localId: 9, projectId: 202, title: 'Path repo MR', state: 'OPEN' })
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })
  const result = await createCodeupApi(fetchImpl).createChangeRequest({
    token: TOKEN,
    organizationId: ORG_ID,
    repositoryId: 'org-1/backend',
    title: 'Path repo MR',
    sourceBranch: 'feature/x',
    targetBranch: 'master',
  })
  assert.equal(mrPath, `/oapi/v1/codeup/organizations/${ORG_ID}/repositories/${encodeURIComponent('org-1/backend')}/changeRequests`)
  assert.equal(mrBody.sourceProjectId, '202')
  assert.equal(mrBody.targetProjectId, '202')
  assert.equal(mrBody.workItemIds, undefined)
  assert.equal(mrBody.reviewerUserIds, undefined)
  assert.equal(result.repositoryId, 'org-1/backend')
  assert.equal(result.item.id, '202#9')
})

test('listProjectMembers forwards optional filters and filters rows without a userId', async () => {
  let seenUrl
  const { fetchImpl } = mockFetch((call) => {
    const metadata = metadataRoute(call)
    if (metadata) return metadata
    const parsed = new URL(call.url)
    if (parsed.pathname === `/oapi/v1/projex/organizations/${ORG_ID}/projects/${PROJECT_ID}/members`) {
      seenUrl = parsed
      return response([
        { userId: 'u1', userName: 'Alice', roleId: 'project.admin', roleName: '管理员', userAvatar: 'https://example.invalid/a.png' },
        { userId: '', userName: 'Ghost' },
      ])
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const result = await api.listProjectMembers({
    token: TOKEN, organizationId: ORG_ID, spaceId: PROJECT_ID, name: 'Ali', roleId: 'project.admin',
  })
  assert.equal(seenUrl.searchParams.get('name'), 'Ali')
  assert.equal(seenUrl.searchParams.get('roleId'), 'project.admin')
  assert.deepEqual(result, {
    organizationId: ORG_ID,
    spaceId: PROJECT_ID,
    name: 'Ali',
    roleId: 'project.admin',
    items: [{
      userId: 'u1', userName: 'Alice', roleId: 'project.admin', roleName: '管理员', userAvatar: 'https://example.invalid/a.png',
    }],
  })
  await assert.rejects(
    api.listProjectMembers({ token: TOKEN, organizationId: ORG_ID }),
    error => error instanceof CodeupError && error.code === 'bad-request',
  )
})

test('workitemTypes and workitemWorkflow query project metadata and normalize items', async () => {
  const { fetchImpl } = mockFetch((call) => {
    const metadata = metadataRoute(call)
    if (metadata) return metadata
    const parsed = new URL(call.url)
    if (parsed.pathname === `/oapi/v1/projex/organizations/${ORG_ID}/projects/${PROJECT_ID}/workitemTypes`) {
      assert.equal(parsed.searchParams.get('category'), 'Task')
      return response([
        { id: 'type-task', name: '任务', nameEn: 'Task', categoryId: 'Task', defaultType: true, description: 'desc', enable: true },
        { id: 'type-bug', name: '缺陷', nameEn: 'Bug', categoryId: 'Bug', enable: false },
      ])
    }
    if (parsed.pathname === `/oapi/v1/projex/organizations/${ORG_ID}/projects/${PROJECT_ID}/workitemTypes/type-task/workflows`) {
      return response({
        id: 'wf-1',
        name: '任务工作流',
        defaultStatusId: 'todo',
        statuses: [
          { id: 'todo', name: '待处理', displayName: '待处理', nameEn: 'Todo' },
          { id: 'doing', name: '处理中' },
        ],
      })
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const types = await api.workitemTypes({ token: TOKEN, organizationId: ORG_ID, spaceId: PROJECT_ID })
  assert.deepEqual(types, {
    organizationId: ORG_ID,
    spaceId: PROJECT_ID,
    category: 'Task',
    items: [
      { id: 'type-task', name: '任务', nameEn: 'Task', categoryId: 'Task', defaultType: true, description: 'desc', enabled: true },
      { id: 'type-bug', name: '缺陷', nameEn: 'Bug', categoryId: 'Bug', defaultType: false, description: '', enabled: false },
    ],
  })
  const workflow = await api.workitemWorkflow({
    token: TOKEN, organizationId: ORG_ID, spaceId: PROJECT_ID, workitemTypeId: 'type-task',
  })
  assert.deepEqual(workflow, {
    organizationId: ORG_ID,
    spaceId: PROJECT_ID,
    workitemTypeId: 'type-task',
    id: 'wf-1',
    name: '任务工作流',
    defaultStatusId: 'todo',
    statuses: [
      { id: 'todo', name: '待处理', displayName: '待处理', nameEn: 'Todo' },
      { id: 'doing', name: '处理中', displayName: '处理中', nameEn: '' },
    ],
  })
  await assert.rejects(
    api.workitemTypes({ token: TOKEN, organizationId: ORG_ID }),
    error => error instanceof CodeupError && error.code === 'bad-request',
  )
  await assert.rejects(
    api.workitemWorkflow({ token: TOKEN, organizationId: ORG_ID, spaceId: PROJECT_ID }),
    error => error instanceof CodeupError && error.code === 'bad-request',
  )
})

test('detail exposes trackers, parentId, derived webUrl, baseUrl option, and bounded error detail', async () => {
  const seen = []
  const { fetchImpl } = mockFetch((call) => {
    seen.push(call.url)
    if (pathname(call).endsWith('/workitems/wi-1')) {
      return response({
        id: 'wi-1',
        subject: 'Task',
        categoryId: 'Task',
        space: { id: PROJECT_ID, name: 'Project one' },
        parentId: 'parent-1',
        trackers: [{ id: 't1', name: 'Tracker' }],
        assignedTo: { id: USER_ID, name: 'User' },
      })
    }
    if (pathname(call).endsWith('/workitems/bad')) {
      return response({ errorMessage: '字段无效' }, { status: 400 })
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl, { baseUrl: 'https://example.invalid/custom/' })
  const detail = await api.detail({ token: TOKEN, organizationId: ORG_ID, issueId: 'wi-1' })
  assert.equal(seen[0], `https://example.invalid/custom/oapi/v1/projex/organizations/${ORG_ID}/workitems/wi-1`)
  assert.equal(detail.parentId, 'parent-1')
  assert.deepEqual(detail.trackers, [{ id: 't1', name: 'Tracker' }])
  assert.equal(detail.webUrl, `https://devops.aliyun.com/projex/project/${PROJECT_ID}/task/wi-1`)
  await assert.rejects(
    api.detail({ token: TOKEN, organizationId: ORG_ID, issueId: 'bad' }),
    error => error instanceof CodeupError
      && error.code === 'http-error'
      && error.message.includes('字段无效')
      && error.details.detail === '字段无效'
      && error.details.status === 400,
  )
})

test('listLabels reads project labels with bounded pagination', async () => {
  const seen = []
  const { fetchImpl } = mockFetch((call) => {
    seen.push(call.url)
    if (pathname(call) === '/oapi/v1/platform/user') {
      return response({ id: USER_ID, name: 'Test user', lastOrganization: ORG_ID })
    }
    if (pathname(call) === '/oapi/v1/platform/organizations') {
      return response([{ id: ORG_ID, name: 'Org one' }])
    }
    if (call.url.includes('/projects/proj-1/labels')) {
      return response([{ id: 'label-1', name: '登录', color: '#fff' }], { headers: { 'x-total': '1' } })
    }
    if (call.url.includes('/projects/missing/labels')) {
      return response({ errorMessage: '项目不存在' }, { status: 404 })
    }
    throw new Error(`Unexpected request: ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const result = await api.listLabels({ token: TOKEN, organizationId: ORG_ID, spaceId: 'proj-1', page: 2, pageSize: 50 })
  const labelUrl = seen.find(url => url.includes('/labels')) || ''
  assert.ok(labelUrl.includes('/oapi/v1/projex/organizations/org-1/projects/proj-1/labels?'))
  assert.ok(labelUrl.includes('page=2'))
  assert.ok(labelUrl.includes('perPage=50'))
  assert.deepEqual(result.items, [{ id: 'label-1', name: '登录', color: '#fff' }])
  assert.equal(result.hasMore, false)
  await assert.rejects(
    api.listLabels({ token: TOKEN, organizationId: ORG_ID, spaceId: 'missing' }),
    error => error instanceof CodeupError && error.code === 'not-found',
  )
  await assert.rejects(
    api.listLabels({ token: TOKEN, organizationId: ORG_ID }),
    error => error instanceof CodeupError && error.code === 'bad-request',
  )
})
