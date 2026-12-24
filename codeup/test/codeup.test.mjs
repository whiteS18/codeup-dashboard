import test from 'node:test'
import assert from 'node:assert/strict'
import { createCodeupApi, CodeupError } from '../src/codeup.js'

const ORG = 'org-1'
const TOKEN = 'pt-test-token'
const USER = { id: 'user-1', name: '测试用户', username: 'tester', lastOrganization: ORG }

function jsonResponse(body, { status = 200, headers = {} } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  }
}

function mockFetch(handler) {
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    const parsed = new URL(url)
    const call = {
      url,
      pathname: parsed.pathname,
      searchParams: parsed.searchParams,
      method: init.method || 'GET',
      headers: init.headers || {},
      body: init.body ? JSON.parse(init.body) : undefined,
    }
    calls.push(call)
    return handler(call)
  }
  return { fetchImpl, calls }
}

test('createWorkitem validates all missing business fields at once', async () => {
  const { fetchImpl } = mockFetch(() => jsonResponse({}))
  const api = createCodeupApi(fetchImpl)
  await assert.rejects(
    () => api.createWorkitem({ token: TOKEN, organizationId: ORG }),
    (error) => {
      assert.ok(error instanceof CodeupError)
      assert.equal(error.code, 'bad-request')
      assert.match(error.message, /缺少：/)
      assert.match(error.message, /项目（spaceId）/)
      assert.match(error.message, /工作项类型（workitemTypeId）/)
      assert.match(error.message, /标题（subject）/)
      return true
    },
  )
})

test('createWorkitem posts body with default assignee, custom fields and formats', async () => {
  const { fetchImpl, calls } = mockFetch((call) => {
    if (call.pathname === '/oapi/v1/platform/user') return jsonResponse(USER)
    if (call.pathname === '/oapi/v1/platform/organizations') return jsonResponse([{ id: ORG, name: '组织一' }])
    if (call.pathname === `/oapi/v1/projex/organizations/${ORG}/workitems` && call.method === 'POST') {
      return jsonResponse({ id: 'wi-new' })
    }
    throw new Error(`Unexpected request: ${call.method} ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const result = await api.createWorkitem({
    token: TOKEN,
    organizationId: ORG,
    spaceId: 'space-1',
    workitemTypeId: 'type-1',
    subject: '  新工作项  ',
    description: '## 描述',
    customFieldValues: { priority: 'high', tags: ['a', 'b'], empty: '' },
    participants: ['u2'],
  })
  assert.equal(result.id, 'wi-new')
  const post = calls.find(call => call.method === 'POST' && call.pathname.endsWith('/workitems'))
  assert.ok(post)
  assert.equal(post.headers['x-yunxiao-token'], TOKEN)
  assert.deepEqual(post.body, {
    assignedTo: 'user-1',
    spaceId: 'space-1',
    subject: '新工作项',
    workitemTypeId: 'type-1',
    description: '## 描述',
    formatType: 'MARKDOWN',
    participants: ['u2'],
    customFieldValues: { priority: 'high', tags: 'a,b' },
  })
})

test('updateWorkitem flattens custom fields, allows clearing description and rejects empty update', async () => {
  const { fetchImpl, calls } = mockFetch((call) => {
    if (call.pathname === '/oapi/v1/platform/user') return jsonResponse(USER)
    if (call.pathname === '/oapi/v1/platform/organizations') return jsonResponse([{ id: ORG, name: '组织一' }])
    if (call.pathname === `/oapi/v1/projex/organizations/${ORG}/workitems/wi-1` && call.method === 'PUT') {
      return jsonResponse(undefined)
    }
    throw new Error(`Unexpected request: ${call.method} ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const result = await api.updateWorkitem({
    token: TOKEN,
    organizationId: ORG,
    workitemId: 'wi-1',
    fields: {
      subject: '新标题',
      description: '',
      formatType: 'MARKDOWN',
      status: 'done',
      customFieldValues: { priority: 'p1', labels: ['l1', 'l2'] },
    },
  })
  assert.equal(result.ok, true)
  const put = calls.find(call => call.method === 'PUT')
  assert.deepEqual(put.body, {
    subject: '新标题',
    description: '',
    formatType: 'MARKDOWN',
    status: 'done',
    priority: 'p1',
    labels: ['l1', 'l2'],
  })
  await assert.rejects(
    () => api.updateWorkitem({ token: TOKEN, organizationId: ORG, workitemId: 'wi-1', fields: {} }),
    /缺少：要更新的字段/,
  )
})

test('linkCodeRelation requires code repo and category-specific identifier and posts to extRelationRecords', async () => {
  const { fetchImpl, calls } = mockFetch((call) => {
    if (call.pathname === '/oapi/v1/platform/user') return jsonResponse(USER)
    if (call.pathname === '/oapi/v1/platform/organizations') return jsonResponse([{ id: ORG, name: '组织一' }])
    if (call.pathname.endsWith('/extRelationRecords') && call.method === 'POST') return jsonResponse({ id: 'rel-new' })
    throw new Error(`Unexpected request: ${call.method} ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)

  await assert.rejects(
    () => api.linkCodeRelation({ token: TOKEN, organizationId: ORG, workitemId: 'wi-1', category: 'codeupBranch' }),
    (error) => {
      assert.match(error.message, /缺少：/)
      assert.match(error.message, /代码库（projectId）/)
      assert.match(error.message, /分支名（branchName）/)
      return true
    },
  )
  await assert.rejects(
    () => api.linkCodeRelation({ token: TOKEN, organizationId: ORG, workitemId: 'wi-1', category: 'codeupRepository', projectId: '1' }),
    /关联类型无效（category=codeupRepository）：仅支持 codeupBranch、codeupCommit、codeupMergeRequest/,
  )

  const linked = await api.linkCodeRelation({
    token: TOKEN,
    organizationId: ORG,
    workitemId: 'wi-1',
    category: 'codeupMergeRequest',
    projectId: 'repo-1',
    mergeRequestId: '12',
    sourceBranch: 'feat/x',
    targetBranch: 'master',
    title: 'MR 标题',
  })
  assert.equal(linked.id, 'rel-new')
  const post = calls.find(call => call.method === 'POST' && call.pathname.endsWith('/extRelationRecords'))
  assert.equal(post.pathname, `/oapi/v1/projex/organizations/${ORG}/workitems/wi-1/extRelationRecords`)
  assert.deepEqual(post.body, {
    category: 'codeupMergeRequest',
    projectId: 'repo-1',
    mergeRequestId: '12',
    sourceBranch: 'feat/x',
    targetBranch: 'master',
    title: 'MR 标题',
  })
})

test('listCodeRelations queries each supported category with required category parameter', async () => {
  const { fetchImpl, calls } = mockFetch((call) => {
    if (call.pathname === '/oapi/v1/platform/user') return jsonResponse(USER)
    if (call.pathname === '/oapi/v1/platform/organizations') return jsonResponse([{ id: ORG, name: '组织一' }])
    if (call.pathname.endsWith('/extRelationRecords')) {
      const category = call.searchParams.get('category')
      assert.ok(category, 'category query parameter is required by the v5 API')
      if (category === 'codeupBranch') {
        return jsonResponse([{ relationRecordId: 'r1', category, projectId: 'repo-1', businessId: 'feat/x', creator: 'user-1', gmtCreate: '2026-01-01T00:00:00Z' }])
      }
      return jsonResponse([])
    }
    throw new Error(`Unexpected request: ${call.method} ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const result = await api.listCodeRelations({
    token: TOKEN,
    organizationId: ORG,
    workitemId: 'wi-1',
    categories: ['codeupBranch', 'codeupCommit', 'codeupMergeRequest'],
  })
  assert.deepEqual(result.records, [{
    relationRecordId: 'r1',
    category: 'codeupBranch',
    projectId: 'repo-1',
    businessId: 'feat/x',
    creator: 'user-1',
    gmtCreate: '2026-01-01T00:00:00.000Z',
    title: '',
    url: '',
  }])
  assert.equal(calls.filter(call => call.pathname.endsWith('/extRelationRecords')).length, 3)
  assert.ok(calls.every(call => !call.url.includes('codeupRepository')))
  await assert.rejects(
    () => api.listCodeRelations({ token: TOKEN, organizationId: ORG, workitemId: 'wi-1', categories: ['codeupRepository'] }),
    /关联类型无效（category=codeupRepository）/,
  )
})

test('unlinkCodeRelation deletes by relationRecordId', async () => {
  const { fetchImpl, calls } = mockFetch((call) => {
    if (call.pathname === '/oapi/v1/platform/user') return jsonResponse(USER)
    if (call.pathname === '/oapi/v1/platform/organizations') return jsonResponse([{ id: ORG, name: '组织一' }])
    if (call.method === 'DELETE') return jsonResponse(undefined)
    throw new Error(`Unexpected request: ${call.method} ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const result = await api.unlinkCodeRelation({ token: TOKEN, organizationId: ORG, workitemId: 'wi-1', relationRecordId: 'rel-9' })
  assert.equal(result.ok, true)
  const del = calls.find(call => call.method === 'DELETE')
  assert.equal(del.pathname, `/oapi/v1/projex/organizations/${ORG}/workitems/wi-1/extRelationRecords/rel-9`)
})

test('createChangeRequest links workItemIds and resolves numeric repository id', async () => {
  const { fetchImpl, calls } = mockFetch((call) => {
    if (call.pathname === '/oapi/v1/platform/user') return jsonResponse(USER)
    if (call.pathname === '/oapi/v1/platform/organizations') return jsonResponse([{ id: ORG, name: '组织一' }])
    if (call.pathname.endsWith('/changeRequests') && call.method === 'POST') {
      return jsonResponse({ id: '12345#3', projectId: '12345', localId: 3, title: 'MR', state: 'OPENED', sourceBranch: 'feat/x', targetBranch: 'master' })
    }
    throw new Error(`Unexpected request: ${call.method} ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const result = await api.createChangeRequest({
    token: TOKEN,
    organizationId: ORG,
    repositoryId: '12345',
    title: 'MR',
    sourceBranch: 'feat/x',
    targetBranch: 'master',
    workItemIds: ['wi-1', 'wi-2'],
  })
  assert.equal(result.workItemIds, 'wi-1,wi-2')
  assert.equal(result.item.id, '12345#3')
  const post = calls.find(call => call.method === 'POST' && call.pathname.endsWith('/changeRequests'))
  assert.equal(post.pathname, `/oapi/v1/codeup/organizations/${ORG}/repositories/12345/changeRequests`)
  assert.equal(post.body.sourceProjectId, '12345')
  assert.equal(post.body.targetProjectId, '12345')
  assert.equal(post.body.workItemIds, 'wi-1,wi-2')
})

test('repositories derives linked repositories from code relations and custom fields without codeupRepository category', async () => {
  const { fetchImpl, calls } = mockFetch((call) => {
    if (call.pathname === '/oapi/v1/platform/user') return jsonResponse(USER)
    if (call.pathname === `/oapi/v1/projex/organizations/${ORG}/workitems/wi-1`) {
      return jsonResponse({
        id: 'wi-1',
        subject: '任务',
        customFieldValues: [{
          fieldId: 'cf-repo',
          fieldName: '关联仓库',
          fieldFormat: 'text',
          values: [{ identifier: '', displayValue: 'https://codeup.aliyun.com/org-1/web-app.git' }],
        }],
      })
    }
    if (call.pathname.endsWith('/extRelationRecords')) {
      const category = call.searchParams.get('category')
      if (category === 'codeupBranch') {
        return jsonResponse([{ relationRecordId: 'r1', category, projectId: '101', businessId: 'feat/x' }])
      }
      return jsonResponse([])
    }
    if (call.pathname === `/oapi/v1/codeup/organizations/${ORG}/repositories/101`) {
      return jsonResponse({
        id: 101,
        name: 'backend',
        path: 'backend',
        pathWithNamespace: 'org-1/backend',
        httpUrlToRepository: 'https://codeup.aliyun.com/org-1/backend.git',
        sshUrlToRepo: 'git@codeup.aliyun.com:org-1/backend.git',
        webUrl: 'https://codeup.aliyun.com/org-1/backend',
      })
    }
    if (call.pathname === `/oapi/v1/codeup/organizations/${ORG}/repositories/${encodeURIComponent('org-1/web-app')}`) {
      return jsonResponse({
        id: 202,
        name: 'web-app',
        path: 'web-app',
        pathWithNamespace: 'org-1/web-app',
        httpUrlToRepository: 'https://codeup.aliyun.com/org-1/web-app.git',
        sshUrlToRepo: 'git@codeup.aliyun.com:org-1/web-app.git',
      })
    }
    throw new Error(`Unexpected request: ${call.method} ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const result = await api.repositories({ token: TOKEN, organizationId: ORG, issueId: 'wi-1' })
  assert.deepEqual(result.repositories.map(repo => repo.fullName), ['org-1/backend', 'org-1/web-app'])
  assert.ok(calls.every(call => !call.url.includes('codeupRepository')))
})

test('workitem type, field and workflow endpoints are normalized', async () => {
  const { fetchImpl, calls } = mockFetch((call) => {
    if (call.pathname === '/oapi/v1/platform/user') return jsonResponse(USER)
    if (call.pathname === '/oapi/v1/platform/organizations') return jsonResponse([{ id: ORG, name: '组织一' }])
    if (call.pathname.endsWith('/workitemTypes')) {
      return jsonResponse([{ id: 'type-1', name: '任务', nameEn: 'Task', categoryId: 'Task', defaultType: true }])
    }
    if (call.pathname.endsWith('/fields')) {
      return jsonResponse([{ id: 'priority', name: '优先级', format: 'list', type: 'SystemCustomField', required: true, options: [{ id: 'p1', displayValue: '高' }] }])
    }
    if (call.pathname.endsWith('/workflows')) {
      return jsonResponse({ id: 'wf-1', name: '默认', defaultStatusId: 'todo', statuses: [{ id: 'todo', name: '待处理', displayName: '待处理' }] })
    }
    if (call.pathname.endsWith('/projects:search')) {
      return jsonResponse([{ id: 'space-1', name: '项目一', customCode: 'EWUX' }], { headers: { 'x-total': '1' } })
    }
    throw new Error(`Unexpected request: ${call.method} ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const types = await api.workitemTypes({ token: TOKEN, organizationId: ORG, spaceId: 'space-1', category: 'Task' })
  assert.equal(types.items[0].id, 'type-1')
  const fields = await api.workitemTypeFields({ token: TOKEN, organizationId: ORG, spaceId: 'space-1', workitemTypeId: 'type-1' })
  assert.equal(fields.items[0].format, 'list')
  assert.equal(fields.items[0].options[0].displayValue, '高')
  const workflow = await api.workitemWorkflow({ token: TOKEN, organizationId: ORG, spaceId: 'space-1', workitemTypeId: 'type-1' })
  assert.equal(workflow.statuses[0].id, 'todo')
  const projects = await api.listProjects({ token: TOKEN, organizationId: ORG })
  assert.equal(projects.projects[0].customCode, 'EWUX')
  assert.ok(calls.some(call => call.pathname.endsWith('/projects/space-1/workitemTypes') && call.searchParams.get('category') === 'Task'))
})

test('listBranches queries branches with paging, search and sort', async () => {
  const { fetchImpl, calls } = mockFetch((call) => {
    if (call.pathname === '/oapi/v1/platform/user') return jsonResponse(USER)
    if (call.pathname === '/oapi/v1/platform/organizations') return jsonResponse([{ id: ORG, name: '组织一' }])
    if (call.pathname.endsWith('/branches')) {
      return jsonResponse([
        {
          name: 'master',
          defaultBranch: true,
          protected: true,
          webUrl: 'https://codeup.aliyun.com/org-1/backend/tree/master',
          commit: { id: 'abc123', title: 'init', committedDate: '2026-01-01T00:00:00Z' },
        },
        { name: 'feat/x', defaultBranch: false, protected: false },
      ], { headers: { 'x-total': '2', 'x-total-pages': '1' } })
    }
    throw new Error(`Unexpected request: ${call.method} ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const result = await api.listBranches({
    token: TOKEN,
    organizationId: ORG,
    repositoryId: 'repo-1',
    search: 'feat',
    page: 2,
    pageSize: 50,
    sort: 'name_asc',
  })
  assert.equal(result.items[0].name, 'master')
  assert.equal(result.items[0].defaultBranch, true)
  assert.equal(result.items[0].commitId, 'abc123')
  const call = calls.find(entry => entry.pathname.endsWith('/branches'))
  assert.equal(call.pathname, `/oapi/v1/codeup/organizations/${ORG}/repositories/repo-1/branches`)
  assert.equal(call.searchParams.get('page'), '2')
  assert.equal(call.searchParams.get('perPage'), '50')
  assert.equal(call.searchParams.get('search'), 'feat')
  assert.equal(call.searchParams.get('sort'), 'name_asc')
  await assert.rejects(
    () => api.listBranches({ token: TOKEN, organizationId: ORG, repositoryId: '' }),
    /缺少：代码库（repositoryId）/,
  )
  await assert.rejects(
    () => api.listBranches({ token: TOKEN, organizationId: ORG, repositoryId: 'repo-1', sort: 'bad' }),
    /分支排序无效（sort=bad）/,
  )
})

test('detail derives the Yunxiao work item web URL from space, category and id', async () => {
  const { fetchImpl } = mockFetch((call) => {
    if (call.pathname === `/oapi/v1/projex/organizations/${ORG}/workitems/wi-1`) {
      return jsonResponse({
        id: 'wi-1',
        subject: '任务',
        categoryId: 'Task',
        space: { id: 'space-1', name: '项目一' },
        workitemType: { id: 'type-1', name: '任务' },
        assignedTo: { id: 'user-1', name: '负责人' },
        participants: [{ id: 'user-2', name: '参与人' }],
        trackers: [{ id: 'user-3', name: '抄送人' }],
      })
    }
    throw new Error(`Unexpected request: ${call.method} ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const detail = await api.detail({ token: TOKEN, organizationId: ORG, issueId: 'wi-1' })
  assert.equal(detail.webUrl, 'https://devops.aliyun.com/projex/project/space-1/task/wi-1')
  assert.deepEqual(detail.trackers, [{ id: 'user-3', name: '抄送人' }])
  assert.deepEqual(detail.participants, [{ id: 'user-2', name: '参与人' }])
})

test('listProjectMembers queries project members with optional filters', async () => {
  const { fetchImpl, calls } = mockFetch((call) => {
    if (call.pathname === '/oapi/v1/platform/user') return jsonResponse(USER)
    if (call.pathname === '/oapi/v1/platform/organizations') return jsonResponse([{ id: ORG, name: '组织一' }])
    if (call.pathname.endsWith('/members')) {
      return jsonResponse([
        { userId: 'user-1', userName: '张三', roleId: 'project.admin', roleName: '管理员' },
        { userId: 'user-2', userName: '李四', roleId: 'project.member', roleName: '成员' },
      ])
    }
    throw new Error(`Unexpected request: ${call.method} ${call.url}`)
  })
  const api = createCodeupApi(fetchImpl)
  const result = await api.listProjectMembers({
    token: TOKEN,
    organizationId: ORG,
    spaceId: 'space-1',
    name: '张',
    roleId: 'project.admin',
  })
  assert.deepEqual(result.items[0], {
    userId: 'user-1',
    userName: '张三',
    roleId: 'project.admin',
    roleName: '管理员',
    userAvatar: '',
  })
  const call = calls.find(entry => entry.pathname.endsWith('/members'))
  assert.equal(call.pathname, `/oapi/v1/projex/organizations/${ORG}/projects/space-1/members`)
  assert.equal(call.searchParams.get('name'), '张')
  assert.equal(call.searchParams.get('roleId'), 'project.admin')
  await assert.rejects(
    () => api.listProjectMembers({ token: TOKEN, organizationId: ORG, spaceId: '' }),
    /缺少：项目（spaceId）/,
  )
})

test('http errors include sanitized API message and token is sent as header', async () => {
  const { fetchImpl } = mockFetch((call) => {
    assert.equal(call.headers['x-yunxiao-token'], TOKEN)
    return jsonResponse({ errorCode: 'InvalidParam', errorMessage: 'category=codeupRepository is not supported by v5 ext relation API' }, { status: 400 })
  })
  const api = createCodeupApi(fetchImpl)
  await assert.rejects(
    () => api.listProjects({ token: TOKEN, organizationId: ORG }),
    (error) => {
      assert.equal(error.code, 'http-error')
      assert.match(error.message, /HTTP 400/)
      assert.match(error.message, /category=codeupRepository is not supported/)
      return true
    },
  )
})
