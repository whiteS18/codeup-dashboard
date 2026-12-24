import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const serverPath = join(root, 'dist/mcp/server.mjs')
const ORG = 'org-1'

function startMockYunxiao() {
  const calls = []
  const server = createServer(async (req, res) => {
    let raw = ''
    for await (const chunk of req) raw += chunk
    const url = new URL(req.url, 'http://127.0.0.1')
    const body = raw ? JSON.parse(raw) : undefined
    calls.push({ method: req.method, pathname: url.pathname, search: url.searchParams, body, headers: req.headers })

    const send = (status, payload, headers = {}) => {
      res.writeHead(status, { 'Content-Type': 'application/json', ...headers })
      res.end(payload === undefined ? '' : JSON.stringify(payload))
    }

    if (url.pathname === '/oapi/v1/platform/user') {
      return send(200, { id: 'user-1', name: '测试用户', username: 'tester', lastOrganization: ORG })
    }
    if (url.pathname === '/oapi/v1/platform/organizations') {
      return send(200, [{ id: ORG, name: '测试组织' }])
    }
    if (url.pathname === `/oapi/v1/projex/organizations/${ORG}/projects:search`) {
      return send(200, [{ id: 'space-1', name: '项目一', customCode: 'EWUX' }], { 'x-total': '1' })
    }
    if (url.pathname === `/oapi/v1/projex/organizations/${ORG}/projects/space-1/workitemTypes`) {
      return send(200, [{ id: 'type-1', name: '任务', categoryId: 'Task', defaultType: true }])
    }
    if (url.pathname === `/oapi/v1/projex/organizations/${ORG}/projects/space-1/members`) {
      return send(200, [
        { userId: 'user-1', userName: '测试用户', roleId: 'project.admin', roleName: '管理员' },
        { userId: 'user-2', userName: '其他用户', roleId: 'project.member', roleName: '成员' },
      ])
    }
    if (url.pathname === `/oapi/v1/projex/organizations/${ORG}/workitems:search`) {
      return send(200, [{
        id: 'wi-1',
        serialNumber: 'EWUX-1',
        subject: '示例任务',
        assignedTo: { id: 'user-1', name: '测试用户' },
        status: { id: 'todo', name: '待处理', displayName: '待处理' },
        space: { id: 'space-1', name: '项目一' },
        workitemType: { id: 'type-1', name: '任务' },
        customFieldValues: [],
      }, {
        id: 'wi-2',
        serialNumber: 'EWUX-2',
        subject: '参与任务',
        assignedTo: { id: 'user-2', name: '其他用户' },
        participants: [{ id: 'user-1', name: '测试用户' }],
        status: { id: 'todo', name: '待处理', displayName: '待处理' },
        space: { id: 'space-1', name: '项目一' },
        workitemType: { id: 'type-1', name: '任务' },
        customFieldValues: [],
      }, {
        id: 'wi-3',
        serialNumber: 'EWUX-3',
        subject: '他人任务',
        assignedTo: { id: 'user-3', name: '其他用户三' },
        status: { id: 'todo', name: '待处理', displayName: '待处理' },
        space: { id: 'space-1', name: '项目一' },
        workitemType: { id: 'type-1', name: '任务' },
        customFieldValues: [],
      }], { 'x-total': '3', 'x-total-pages': '1' })
    }
    if (url.pathname === `/oapi/v1/projex/organizations/${ORG}/workitems/wi-1` && req.method === 'GET') {
      return send(200, {
        id: 'wi-1',
        serialNumber: 'EWUX-1',
        subject: '示例任务',
        description: '# 详情\n内容',
        formatType: 'MARKDOWN',
        assignedTo: { id: 'user-1', name: '测试用户' },
        status: { id: 'todo', name: '待处理', displayName: '待处理' },
        space: { id: 'space-1', name: '项目一' },
        workitemType: { id: 'type-1', name: '任务' },
        customFieldValues: [],
      })
    }
    if (url.pathname === `/oapi/v1/projex/organizations/${ORG}/workitems/wi-1/extRelationRecords` && req.method === 'GET') {
      const category = url.searchParams.get('category')
      if (!category) return send(400, { errorMessage: "Required String parameter 'category' is not present" })
      if (category === 'codeupBranch') {
        return send(200, [{ relationRecordId: 'rel-1', category, projectId: 'repo-1', businessId: 'feat/x', creator: 'user-1' }])
      }
      return send(200, [])
    }
    if (url.pathname === `/oapi/v1/projex/organizations/${ORG}/workitems/wi-1/extRelationRecords` && req.method === 'POST') {
      if (body?.category === 'codeupRepository') {
        return send(400, { errorMessage: 'category=codeupRepository is not supported by v5 ext relation API' })
      }
      return send(200, { id: 'rel-new' })
    }
    if (url.pathname === `/oapi/v1/projex/organizations/${ORG}/workitems/wi-1` && req.method === 'PUT') {
      return send(200, undefined)
    }
    if (url.pathname === `/oapi/v1/codeup/organizations/${ORG}/repositories/repo-1/branches`) {
      return send(200, [
        { name: 'master', defaultBranch: true, protected: true, webUrl: 'https://codeup.aliyun.com/org-1/backend/tree/master' },
        { name: 'feat/x', defaultBranch: false, protected: false },
      ], { 'x-total': '2', 'x-total-pages': '1' })
    }
    if (url.pathname === `/oapi/v1/codeup/organizations/${ORG}/repositories/repo-1`) {
      return send(200, {
        id: 101,
        name: 'backend',
        path: 'backend',
        pathWithNamespace: 'org-1/backend',
        httpUrlToRepository: 'https://codeup.aliyun.com/org-1/backend.git',
        sshUrlToRepo: 'git@codeup.aliyun.com:org-1/backend.git',
        webUrl: 'https://codeup.aliyun.com/org-1/backend',
      })
    }
    if (url.pathname === `/oapi/v1/codeup/organizations/${ORG}/repositories`) {
      return send(200, [{
        id: 101,
        name: 'backend',
        path: 'backend',
        pathWithNamespace: 'org-1/backend',
        webUrl: 'https://codeup.aliyun.com/org-1/backend',
      }], { 'x-total': '1', 'x-total-pages': '1' })
    }
    return send(404, { errorMessage: `Unhandled mock path: ${req.method} ${url.pathname}` })
  })
  return { server, calls }
}

function startMcpServer(env) {
  const child = spawn(process.execPath, [serverPath], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, ...env },
  })
  let buffer = ''
  const pending = new Map()
  const notifications = []
  child.stdout.on('data', (chunk) => {
    buffer += chunk
    let index
    while ((index = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, index).trim()
      buffer = buffer.slice(index + 1)
      if (!line) continue
      const message = JSON.parse(line)
      if (message.id !== undefined && pending.has(message.id)) {
        pending.get(message.id)(message)
        pending.delete(message.id)
      } else {
        notifications.push(message)
      }
    }
  })
  let nextId = 1
  function request(method, params = {}) {
    const id = nextId++
    const promise = new Promise((resolve) => pending.set(id, resolve))
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
    return promise
  }
  return { child, request, notifications }
}

test('MCP server exposes tools and panel resource even without a token', async () => {
  const mcp = startMcpServer({ CODEUP_ACCESS_TOKEN: '', CODEUP_ORGANIZATION_ID: '' })
  try {
    const init = await mcp.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } })
    assert.equal(init.result.serverInfo.name, 'zcode-codeup-workbench')
    assert.equal(init.result.protocolVersion, '2025-06-18')

    const tools = await mcp.request('tools/list')
    const names = tools.result.tools.map(tool => tool.name)
    assert.ok(names.includes('codeup_list_work_items'))
    assert.ok(names.includes('codeup_create_work_item'))
    assert.ok(names.includes('codeup_update_work_item'))
    assert.ok(names.includes('codeup_link_work_item_code'))
    assert.ok(names.includes('codeup_get_work_item_repositories'))
    assert.ok(names.includes('codeup_create_merge_request'))
    assert.ok(names.includes('codeup_list_branches'))
    assert.ok(names.includes('codeup_open_external'))
    assert.ok(names.includes('codeup_copy_text'))
    assert.ok(names.includes('codeup_list_project_members'))
    assert.ok(names.includes('codeup_ensure_session_project'))
    assert.ok(names.includes('codeup_list_session_models'))
    assert.equal(names.length, 29)
    const listTool = tools.result.tools.find(tool => tool.name === 'codeup_list_work_items')
    assert.deepEqual(listTool.inputSchema.properties.cursor.type, ['object', 'null'])
    assert.deepEqual(listTool.inputSchema.properties.scope.enum, ['all', 'related', 'assigned', 'participant'])

    const resources = await mcp.request('resources/list')
    assert.equal(resources.result.resources[0].uri, 'ui://zcode-codeup-workbench/panel.html')
    assert.equal(resources.result.resources[0].mimeType, 'text/html;profile=mcp-app')
    const read = await mcp.request('resources/read', { uri: 'ui://zcode-codeup-workbench/panel.html' })
    assert.ok(read.result.contents[0].text.includes('云效 Codeup 工作台'))

    const account = await mcp.request('tools/call', { name: 'codeup_get_account', arguments: {} })
    assert.equal(account.result.isError, undefined)
    assert.equal(account.result.structuredContent.configured, false)
    assert.match(account.result.structuredContent.message, /云效访问令牌/)

    const blocked = await mcp.request('tools/call', { name: 'codeup_list_work_items', arguments: {} })
    assert.equal(blocked.result.isError, true)
    assert.match(blocked.result.content[0].text, /未配置云效访问令牌/)

    const sessionModels = await mcp.request('tools/call', { name: 'codeup_list_session_models', arguments: {} })
    assert.equal(sessionModels.result.isError, undefined)
    assert.ok(Array.isArray(sessionModels.result.structuredContent.models))
  } finally {
    mcp.child.kill()
  }
})

test('MCP server routes tool calls against the Codeup API and validates create/update/link', async () => {
  const mock = startMockYunxiao()
  mock.server.listen(0, '127.0.0.1')
  await once(mock.server, 'listening')
  const port = mock.server.address().port
  const mcp = startMcpServer({
    CODEUP_ACCESS_TOKEN: 'pt-test-token',
    CODEUP_ORGANIZATION_ID: ORG,
    CODEUP_API_BASE_URL: `http://127.0.0.1:${port}`,
    CODEUP_OPEN_URL_DRY_RUN: '1',
    CODEUP_CLIPBOARD_DRY_RUN: '1',
  })
  try {
    await mcp.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } })

    const account = await mcp.request('tools/call', { name: 'codeup_get_account', arguments: {} })
    assert.equal(account.result.structuredContent.configured, true)
    assert.equal(account.result.structuredContent.user.id, 'user-1')

    const projects = await mcp.request('tools/call', { name: 'codeup_list_projects', arguments: {} })
    assert.equal(projects.result.structuredContent.projects[0].id, 'space-1')

    const members = await mcp.request('tools/call', {
      name: 'codeup_list_project_members',
      arguments: { spaceId: 'space-1' },
    })
    assert.equal(members.result.structuredContent.items.length, 2)
    assert.equal(members.result.structuredContent.items[0].userName, '测试用户')

    const items = await mcp.request('tools/call', {
      name: 'codeup_list_work_items',
      arguments: { projectId: 'space-1', scope: 'assigned' },
    })
    assert.equal(items.result.structuredContent.items.length, 1)
    assert.equal(items.result.structuredContent.items[0].relations[0], 'assigned')

    const related = await mcp.request('tools/call', {
      name: 'codeup_list_work_items',
      arguments: { projectId: 'space-1', scope: 'related' },
    })
    assert.equal(related.result.structuredContent.items.length, 2)
    assert.deepEqual(related.result.structuredContent.items.map(item => item.id), ['wi-1', 'wi-2'])
    assert.equal(related.result.structuredContent.items[1].relations[0], 'participant')

    const participant = await mcp.request('tools/call', {
      name: 'codeup_list_work_items',
      arguments: { projectId: 'space-1', scope: 'participant' },
    })
    assert.equal(participant.result.structuredContent.items.length, 1)
    assert.equal(participant.result.structuredContent.items[0].id, 'wi-2')

    const all = await mcp.request('tools/call', {
      name: 'codeup_list_work_items',
      arguments: { projectId: 'space-1', scope: 'all' },
    })
    assert.equal(all.result.structuredContent.items.length, 3)
    assert.deepEqual(all.result.structuredContent.items.map(item => item.id), ['wi-1', 'wi-2', 'wi-3'])
    assert.deepEqual(all.result.structuredContent.items[2].relations, [])

    const detail = await mcp.request('tools/call', { name: 'codeup_get_work_item', arguments: { workitemId: 'wi-1' } })
    assert.equal(detail.result.structuredContent.subject, '示例任务')

    const repos = await mcp.request('tools/call', { name: 'codeup_get_work_item_repositories', arguments: { workitemId: 'wi-1' } })
    assert.equal(repos.result.structuredContent.repositories[0].fullName, 'org-1/backend')

    const relations = await mcp.request('tools/call', { name: 'codeup_list_work_item_code_relations', arguments: { workitemId: 'wi-1' } })
    assert.equal(relations.result.structuredContent.records[0].relationRecordId, 'rel-1')
    assert.equal(relations.result.structuredContent.records[0].repository.fullName, 'org-1/backend')

    const missingCreate = await mcp.request('tools/call', { name: 'codeup_create_work_item', arguments: { spaceId: 'space-1' } })
    assert.equal(missingCreate.result.isError, true)
    assert.match(missingCreate.result.content[0].text, /缺少：/)
    assert.match(missingCreate.result.content[0].text, /工作项类型（workitemTypeId）/)
    assert.match(missingCreate.result.content[0].text, /标题（subject）/)

    const invalidRelation = await mcp.request('tools/call', {
      name: 'codeup_update_work_item',
      arguments: { workitemId: 'wi-1', codeRelations: [{ category: 'codeupBranch', projectId: 'repo-1' }] },
    })
    assert.equal(invalidRelation.result.isError, true)
    assert.match(invalidRelation.result.content[0].text, /第 1 项缺少 分支名（branchName）/)
    assert.equal(mock.calls.some(call => call.pathname.endsWith('/workitems/wi-1') && call.method === 'PUT'), false, 'validation failure must not mutate')

    const update = await mcp.request('tools/call', {
      name: 'codeup_update_work_item',
      arguments: {
        workitemId: 'wi-1',
        subject: '新标题',
        participants: ['user-1'],
        trackers: ['user-2'],
        codeRelations: [
          { category: 'codeupMergeRequest', projectId: 'repo-1', mergeRequestId: '7' },
          { category: 'codeupBranch', projectId: 'repo-2', branchName: 'feat/multi' },
        ],
      },
    })
    assert.equal(update.result.isError, undefined)
    assert.equal(update.result.structuredContent.updated.updatedFields.includes('subject'), true)
    assert.equal(update.result.structuredContent.codeRelations.length, 2)
    assert.equal(update.result.structuredContent.codeRelations[0].id, 'rel-new')
    const put = mock.calls.find(call => call.pathname.endsWith('/workitems/wi-1') && call.method === 'PUT')
    assert.equal(put.body.subject, '新标题')
    assert.deepEqual(put.body.participants, ['user-1'])
    assert.deepEqual(put.body.trackers, ['user-2'])
    const relationPosts = mock.calls.filter(call => call.pathname.endsWith('/extRelationRecords') && call.method === 'POST')
    assert.equal(relationPosts.length, 2)
    assert.equal(relationPosts[0].body.category, 'codeupMergeRequest')
    assert.equal(relationPosts[1].body.category, 'codeupBranch')
    assert.equal(relationPosts[1].body.projectId, 'repo-2')
    assert.equal(relationPosts[1].body.branchName, 'feat/multi')

    const unsupported = await mcp.request('tools/call', {
      name: 'codeup_link_work_item_code',
      arguments: { workitemId: 'wi-1', category: 'codeupRepository', projectId: 'repo-1' },
    })
    assert.equal(unsupported.result.isError, true)
    assert.match(unsupported.result.content[0].text, /关联类型无效（category=codeupRepository）/)

    const listRepos = await mcp.request('tools/call', { name: 'codeup_list_repositories', arguments: {} })
    assert.equal(listRepos.result.structuredContent.items[0].fullName, 'org-1/backend')

    const branches = await mcp.request('tools/call', { name: 'codeup_list_branches', arguments: { repositoryId: 'repo-1' } })
    assert.equal(branches.result.structuredContent.items.length, 2)
    assert.equal(branches.result.structuredContent.items[0].name, 'master')
    assert.equal(branches.result.structuredContent.items[0].defaultBranch, true)

    const opened = await mcp.request('tools/call', {
      name: 'codeup_open_external',
      arguments: { url: 'https://devops.aliyun.com/projex/project/space-1/task/wi-1' },
    })
    assert.equal(opened.result.isError, undefined)
    assert.equal(opened.result.structuredContent.dryRun, true)
    assert.equal(opened.result.structuredContent.url, 'https://devops.aliyun.com/projex/project/space-1/task/wi-1')

    const rejected = await mcp.request('tools/call', {
      name: 'codeup_open_external',
      arguments: { url: 'https://example.com/anything' },
    })
    assert.equal(rejected.result.isError, true)
    assert.match(rejected.result.content[0].text, /仅支持在系统浏览器打开云效链接/)

    const copiedUrl = await mcp.request('tools/call', {
      name: 'codeup_copy_text',
      arguments: { text: 'https://codeup.aliyun.com/org-1/backend.git' },
    })
    assert.equal(copiedUrl.result.isError, undefined)
    assert.equal(copiedUrl.result.structuredContent.dryRun, true)
    assert.equal(copiedUrl.result.structuredContent.command, 'clip.exe')

    const copiedChinese = await mcp.request('tools/call', {
      name: 'codeup_copy_text',
      arguments: { text: '测试提示词' },
    })
    assert.equal(copiedChinese.result.structuredContent.command, 'powershell.exe')

    const emptyCopy = await mcp.request('tools/call', {
      name: 'codeup_copy_text',
      arguments: { text: '   ' },
    })
    assert.equal(emptyCopy.result.isError, true)
    assert.match(emptyCopy.result.content[0].text, /缺少：要复制的文本（text）/)
  } finally {
    mcp.child.kill()
    mock.server.close()
  }
})
