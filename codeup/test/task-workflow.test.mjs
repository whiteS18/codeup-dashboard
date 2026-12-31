import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile as execFileCb } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const realExecFile = promisify(execFileCb)
const homeProject = path.join(os.homedir(), 'project')
const gitWorkflowDir = path.join(homeProject, 'git-workflow-mcp')
const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'codeup-task-workflow-test-'))

process.env.AGENT_WORKFLOW_DIR = path.join(tmpRoot, 'state')
process.env.CODEUP_PROJECT_BASE_DIR = path.join(tmpRoot, 'base')
process.env.CODEUP_GIT_WORKFLOW_MCP_DIR = gitWorkflowDir
process.env.ZCODE_DATA_BASE_DIR = path.join(tmpRoot, 'zcode-data')

// Seed an isolated ZCode project registry so prepareDispatch's default agent-home
// project ensure never touches the developer's real ~/.zcode database.
await (async function seedTasksIndex() {
  const dir = path.join(process.env.ZCODE_DATA_BASE_DIR, '.zcode', 'v2')
  await mkdir(dir, { recursive: true })
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(path.join(dir, 'tasks-index.sqlite'))
  db.exec(`
    CREATE TABLE hosts (host_id TEXT PRIMARY KEY);
    INSERT INTO hosts(host_id) VALUES ('local');
    CREATE TABLE projects (
      project_id TEXT PRIMARY KEY, host_id TEXT NOT NULL REFERENCES hosts(host_id), name TEXT NOT NULL,
      name_overridden INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL, pinned INTEGER NOT NULL DEFAULT 0,
      pinned_at INTEGER, deleted INTEGER NOT NULL DEFAULT 0, deleted_at INTEGER,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE project_roots (
      project_id TEXT NOT NULL REFERENCES projects(project_id) ON DELETE CASCADE,
      root_path TEXT NOT NULL, position INTEGER NOT NULL, is_primary INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(project_id, root_path)
    );
  `)
  db.close()
})()

const { createTaskWorkflowService, extractBodyFromRendered } = await import('../src/task-workflow.js')
const store = await import(pathToFileURL(path.join(gitWorkflowDir, 'workflow-store.mjs')).href)

const REPO_SSH = "git@codeup.aliyun.com:test-org/hs-member-backend.git"
const REPO_HTTP = 'https://codeup.aliyun.com/test-org/hs-member-backend.git'
const bareDir = path.join(tmpRoot, 'remotes', 'hs-member-backend.git')

async function git(args, options = {}) {
  return realExecFile('git', args, { maxBuffer: 4 * 1024 * 1024, ...options })
}

await (async function seedLocalRepo() {
  await mkdir(path.dirname(bareDir), { recursive: true })
  await git(['init', '--bare', '-b', 'master', bareDir])
  const seedDir = path.join(tmpRoot, 'seed')
  await mkdir(seedDir, { recursive: true })
  await git(['init', '-b', 'master'], { cwd: seedDir })
  await git(['config', 'user.name', 'Tester'], { cwd: seedDir })
  await git(['config', 'user.email', 'tester@example.com'], { cwd: seedDir })
  await writeFile(path.join(seedDir, 'README.md'), '# demo\n', 'utf8')
  await git(['add', '.'], { cwd: seedDir })
  await git(['commit', '-m', 'init'], { cwd: seedDir })
  await git(['remote', 'add', 'origin', REPO_HTTP], { cwd: seedDir })
  // Push via local path to avoid network; remote-tracking URL inside clone is rewritten in execFile below.
  await git(['push', bareDir, 'master'], { cwd: seedDir })
})()

// Offline git wrapper: clone from the local bare repo, keep origin recorded as REPO_HTTP,
// and rewrite `git fetch origin` to fetch from the local bare repo with origin/* refspecs.
async function localExecFile(cmd, args, options = {}) {
  const list = Array.isArray(args) ? args : []
  const cloneIdx = list.indexOf('clone')
  if (cloneIdx >= 0) {
    const targetDir = list[list.length - 1]
    const mapped = list.map(arg => (arg === REPO_HTTP || arg === REPO_SSH ? bareDir : arg))
    const result = await realExecFile(cmd, mapped, options)
    await realExecFile('git', ['-C', targetDir, 'remote', 'set-url', 'origin', REPO_HTTP])
    return result
  }
  const fetchIdx = list.indexOf('fetch')
  if (fetchIdx >= 0 && list[fetchIdx + 1] === 'origin') {
    const mapped = [
      ...list.slice(0, fetchIdx + 1),
      bareDir,
      '+refs/heads/*:refs/remotes/origin/*',
      ...list.slice(fetchIdx + 2),
    ]
    return realExecFile(cmd, mapped, options)
  }
  return realExecFile(cmd, list, options)
}

const detailMap = {
  'wi-1': {
    id: 'wi-1',
    serialNumber: 'EWUX-9001',
    title: '会员扫码登录改造',
    description: '支持扫码登录与单点跳转',
    formatType: 'MARKDOWN',
    status: { id: 'st-doing', name: '处理中', displayName: '处理中' },
    statusStageId: '2',
    space: { id: 'space-1', name: '华生会员' },
    workitemType: { id: 'type-req', name: '需求' },
    categoryId: 'Req',
    webUrl: 'https://devops.aliyun.com/projex/project/space-1/req/wi-1',
  },
}

const repoObj = {
  id: 'repo-1',
  name: 'hs-member-backend',
  path: 'hs-member-backend',
  fullName: 'test-org/hs-member-backend',
  defaultBranch: 'master',
  httpUrl: REPO_HTTP,
  sshUrl: 'git@codeup.aliyun.com:test-org/hs-member-backend.git',
}

function createMockApi() {
  return {
    detail: async ({ issueId }) => detailMap[issueId] || null,
    repositories: async () => ({
      user: { username: 'tester' },
      repositories: [{ ...repoObj, branch: 'feat/EWUX-9001' }],
    }),
    repository: async ({ repositoryId }) => ({
      user: { username: 'tester' },
      repository: String(repositoryId) === String(repoObj.id) ? repoObj : null,
    }),
    resolveContext: async () => ({ selectedOrganizationId: 'org-1' }),
  }
}

function createService() {
  return createTaskWorkflowService({
    config: { token: 'test-token', organizationId: 'org-1' },
    api: createMockApi(),
    execFile: localExecFile,
    gitWorkflowDir,
    baseDir: process.env.CODEUP_PROJECT_BASE_DIR,
  })
}

test('renderPreview renders DSH-identical continue prompt with boundary and is read-only', async () => {
  const svc = createService()
  const res = await svc.renderPreview({ workitemId: 'wi-1', suggestedBranch: 'feat/EWUX-9001' })
  assert.equal(res.kind, 'task-continue')
  assert.equal(res.variant, 'dsh')
  assert.equal(res.mode, 'direct')
  assert.equal(res.baseBranch, 'origin/master')
  assert.equal(res.worktreeBranch, 'feat/EWUX-9001')
  assert.ok(res.renderedPrompt.startsWith('【v3 运行边界与派工约束'))
  assert.ok(res.renderedPrompt.includes('请按 Matt Pocock Skills 流程继续当前进行中任务（EWUX-9001）。'))
  assert.ok(res.renderedPrompt.includes('- 编号：EWUX-9001'))
  assert.ok(res.renderedPrompt.includes('- 链接：https://devops.aliyun.com/projex/project/space-1/req/wi-1'))
  assert.ok(res.renderedPrompt.includes('任务描述：\n支持扫码登录与单点跳转'))
  assert.ok(res.renderedPrompt.includes('状态上限为「已自测」'))
  assert.equal(extractBodyFromRendered(res.renderedPrompt).startsWith('请按 Matt Pocock Skills'), true)

  const stateDir = process.env.AGENT_WORKFLOW_DIR
  const entries = await readdir(stateDir).catch(() => [])
  assert.deepEqual(entries, [], 'preview must not write order files')
})

test('renderPreview supports start template and core review variant', async () => {
  const svc = createService()
  const res = await svc.renderPreview({ workitemId: 'wi-1', kind: 'task-start', variant: 'core' })
  const body = extractBodyFromRendered(res.renderedPrompt)
  assert.ok(body.startsWith('/grill-with-docs 请按 Matt Pocock Skills 流程处理当前任务（EWUX-9001）。'))
  assert.ok(res.renderedPrompt.includes('质量放行口径（core 变体）'))
  assert.ok(res.renderedPrompt.includes('会话内 /code-review'))
})

test('prepareDispatch creates real git worktree, writes order and prompt file, and reuses on second run', async () => {
  const svc = createService()
  const res = await svc.prepareDispatch({
    workitemId: 'wi-1',
    suggestedBranch: 'feat/EWUX-9001',
    repositoryIds: ['repo-1'],
  })
  assert.equal(res.status, '研发中')
  assert.equal(res.failedRepos.length, 0)
  assert.equal((await stat(res.workspacePath)).isDirectory(), true)
  const branch = (await git(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: res.workspacePath })).stdout.trim()
  assert.equal(branch, res.worktreeBranch)
  assert.equal(branch, 'feat/EWUX-9001')

  const savedOrder = JSON.parse(await readFile(res.orderFile, 'utf8'))
  assert.equal(savedOrder.workflowId, res.workflowId)
  assert.equal(savedOrder.status, '研发中')
  assert.equal(savedOrder.workspace.path, res.workspacePath)
  assert.equal(savedOrder.prompt.rendered, res.prompt)
  assert.equal((await readFile(res.promptFile, 'utf8')).trim(), res.prompt.trim())
  assert.equal(res.prompt.split('【v3 运行边界').length, 2, 'exactly one boundary block')
  assert.ok(res.targetProject?.projectId, 'target session project should be ensured')
  assert.equal(res.targetProject.name, 'agent-home')
  assert.equal(res.targetProject.rootPath, path.join(os.homedir(), 'agent-home'))

  const customSvc = createTaskWorkflowService({
    config: { token: 'test-token', organizationId: 'org-1' },
    api: createMockApi(),
    execFile: localExecFile,
    gitWorkflowDir,
    baseDir: process.env.CODEUP_PROJECT_BASE_DIR,
  })
  const resCustom = await customSvc.prepareDispatch({
    workitemId: 'wi-1',
    skipWorkspace: true,
    sessionProjectName: 'custom-agent-home',
    sessionProjectPath: path.join(tmpRoot, 'custom-agent-home'),
  })
  assert.equal(resCustom.targetProject.name, 'custom-agent-home')
  assert.equal(resCustom.targetProject.rootPath, path.join(tmpRoot, 'custom-agent-home'))

  // Second dispatch (continue) transitions 研发中 -> 研发中 and reuses worktree.
  const res2 = await svc.prepareDispatch({ workitemId: 'wi-1', kind: 'task-continue' })
  assert.equal(res2.workspacePath, res.workspacePath)
  assert.equal(res2.status, '研发中')
  assert.equal((await git(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: res2.workspacePath })).stdout.trim(), 'feat/EWUX-9001')
})

test('prepareDispatch accepts edited full preview prompt without duplicating boundary block', async () => {
  const svc = createService()
  const preview = await svc.renderPreview({ workitemId: 'wi-1' })
  const edited = preview.renderedPrompt.replace('任务描述：\n', '任务描述：\n【人工补充】注意兼容旧接口\n')
  const res = await svc.prepareDispatch({
    workitemId: 'wi-1',
    customPrompt: edited,
    allowPartialRepos: true,
  })
  assert.equal(res.prompt.split('【v3 运行边界').length, 2)
  assert.ok(res.prompt.includes('【人工补充】注意兼容旧接口'))
  assert.ok(res.prompt.includes('状态：研发中）') || res.prompt.includes('状态：研发中；'))
})

test('integration mode prepares slice worktree and writes integration coordination record', async () => {
  const svc = createService()
  const preview = await svc.renderPreview({
    workitemId: 'wi-1',
    mode: 'integration',
    integrationRole: 'slice',
    featureSlug: 'demo-feature',
    integrationBranch: 'feat/demo-feature',
    sliceId: 's1',
    sliceBranch: 'feat/demo-feature-s1',
  })
  assert.equal(preview.mode, 'integration')
  assert.ok(preview.renderedPrompt.includes('- 施工模式：integration'))
  assert.ok(preview.renderedPrompt.includes('- 当前 slice：s1'))

  const res = await svc.prepareDispatch({
    workitemId: 'wi-1',
    mode: 'integration',
    integrationRole: 'slice',
    featureSlug: 'demo-feature',
    integrationBranch: 'feat/demo-feature',
    sliceId: 's1',
    sliceBranch: 'feat/demo-feature-s1',
    repositoryIds: ['repo-1'],
    allowPartialRepos: false,
  })
  assert.equal(res.mode, 'integration')
  assert.ok((await stat(res.workspacePath)).isDirectory())
  const branch = (await git(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: res.workspacePath })).stdout.trim()
  assert.equal(branch, 'feat/demo-feature-s1')
  const coordPath = store.coordinationPath('demo-feature')
  const coord = JSON.parse(await readFile(coordPath, 'utf8'))
  assert.equal(coord.integrationBranch, 'feat/demo-feature')
  assert.ok(coord.slices.some(s => s.sliceId === 's1'))
})

test('reviewSubmit verifies report and advances order status; rejects wrong branch', async () => {
  const svc = createService()
  const prep = await svc.prepareDispatch({ workitemId: 'wi-1', worktreeBranch: 'feat/review-test' })
  const head = (await git(['rev-parse', 'HEAD'], { cwd: prep.workspacePath })).stdout.trim()
  await store.saveWorkflowOrder({
    workflowId: prep.workflowId,
    status: '待质量评审',
  })

  const badReport = [
    `评审分支：feat/other-branch    评审时 HEAD：${head}`,
    '- 结论：pass',
    '- git status 前后：一致',
  ].join('\n')
  const rejected = await svc.reviewSubmit({ workflowId: prep.workflowId, reportText: badReport })
  assert.equal(rejected.accepted, false)
  assert.equal(rejected.status, '待质量评审')

  const goodReport = [
    `评审分支：${prep.worktreeBranch}    评审时 HEAD：${head}`,
    '- 结论：pass',
    '- 复跑证据：npm test 全部通过',
    '- git status 前后：一致',
    '- 是否触发熔断：否',
    '- 交付建议：允许合入 test',
  ].join('\n')
  const accepted = await svc.reviewSubmit({ workflowId: prep.workflowId, reportText: goodReport })
  assert.equal(accepted.accepted, true)
  assert.equal(accepted.status, '待确认')
})

test('integration parent and slice dsh prompts defer testing and review to integration branch', async () => {
  const svc = createService()
  const parent = await svc.renderPreview({
    workflowId: 'preview-zcode-parent',
    workitemId: 'wi-1',
    mode: 'integration',
    integrationRole: 'parent',
    featureSlug: 'zcode-review-demo',
    integrationBranch: 'feat/zcode-review-demo',
  })
  assert.ok(parent.renderedPrompt.includes('主 Agent integration 统一测试与评审闭环'))
  assert.ok(parent.renderedPrompt.includes('评审范围：整条 integration branch'))
  assert.ok(parent.renderedPrompt.includes('codeup_review_submit'))
  assert.ok(parent.renderedPrompt.includes('严禁用 zcode.cjs -p'))
  assert.equal(
    extractBodyFromRendered(parent.renderedPrompt).startsWith('/grill-with-')
      || extractBodyFromRendered(parent.renderedPrompt).startsWith('请按 Matt Pocock'),
    true,
  )

  const slice = await svc.renderPreview({
    workflowId: 'preview-zcode-slice',
    workitemId: 'wi-1',
    kind: 'task-start',
    mode: 'integration',
    integrationRole: 'slice',
    featureSlug: 'zcode-review-demo',
    integrationBranch: 'feat/zcode-review-demo',
    sliceId: 's1',
    sliceBranch: 'feat/zcode-review-demo-s1',
  })
  assert.ok(slice.renderedPrompt.includes('slice 精简施工与交还主 Agent'))
  assert.ok(slice.renderedPrompt.includes('精简验证与评审边界'))
  assert.ok(slice.renderedPrompt.includes('切片完工交接动作（ZCode integration-slice 精简边界'))
  assert.ok(slice.renderedPrompt.includes('交还主 Agent'))
  assert.ok(!slice.renderedPrompt.includes('派评动作（立即执行，严禁只「等待」）：'), 'DSH child-spawn action must be replaced')
  assert.ok(!slice.renderedPrompt.includes('【评审者提示词——原样转交'), 'reviewer template must be stripped from slice prompt')
  assert.ok(!slice.renderedPrompt.includes('提交前跑通 `typecheck/lint/test/build`'), 'per-slice test command must be deferred')
  assert.equal(slice.renderedPrompt.split('【v3 运行边界').length, 2)
  assert.equal(extractBodyFromRendered(slice.renderedPrompt).includes('slice 精简施工与交还主 Agent'), false, 'ZCode rules stay in boundary block')

  const sliceContinue = await svc.renderPreview({
    workflowId: 'preview-zcode-slice-continue',
    workitemId: 'wi-1',
    kind: 'task-continue',
    mode: 'integration',
    integrationRole: 'slice',
    featureSlug: 'zcode-review-demo',
    integrationBranch: 'feat/zcode-review-demo',
    sliceId: 's1',
    sliceBranch: 'feat/zcode-review-demo-s1',
  })
  assert.ok(!sliceContinue.renderedPrompt.includes('【评审者提示词——原样转交'), 'task-continue slice must also strip reviewer block')
  assert.ok(sliceContinue.renderedPrompt.includes('任务信息：'), 'task-continue slice must preserve metadata block after stripping reviewer block')

  const coreSlice = await svc.renderPreview({
    workflowId: 'preview-core-slice',
    workitemId: 'wi-1',
    kind: 'task-start',
    variant: 'core',
    mode: 'integration',
    integrationRole: 'slice',
    featureSlug: 'zcode-review-demo',
    sliceId: 's2',
  })
  assert.ok(!coreSlice.renderedPrompt.includes('slice 精简施工与交还主 Agent'))
  assert.ok(!coreSlice.renderedPrompt.includes('ZCode 评审工具映射'))
})

test('promptRender persists slice workspacePath and reviewSubmit auto-advances from 研发中', async () => {
  const svc = createService()
  const prep = await svc.prepareDispatch({
    workflowId: 'zcode-slice-flow-wi',
    workitemId: 'wi-1',
    worktreeBranch: 'feat/zcode-flow',
    repositoryIds: ['repo-1'],
  })
  const branch = 'feat/zcode-slice-flow-s1'
  // Point the order at a real slice branch worktree so reviewSubmit HEAD check uses it.
  const slicePrep = await svc.prepareDispatch({
    workflowId: 'zcode-slice-flow-slice',
    workitemId: 'wi-1',
    kind: 'task-start',
    mode: 'integration',
    integrationRole: 'slice',
    featureSlug: 'zcode-flow',
    integrationBranch: 'feat/zcode-flow',
    sliceId: 's1',
    sliceBranch: branch,
    baseBranch: 'origin/master',
    repositoryIds: ['repo-1'],
  })
  assert.ok(slicePrep.workspacePath, prep.workspacePath ? 'prepared workspace exists' : '')
  const rendered = await svc.promptRender({
    workflowId: slicePrep.workflowId,
    workitemId: 'wi-1',
    mode: 'integration',
    integrationRole: 'slice',
    featureSlug: 'zcode-flow',
    integrationBranch: 'feat/zcode-flow',
    sliceId: 's1',
    sliceBranch: branch,
    baseBranch: 'origin/master',
    workspacePath: slicePrep.workspacePath,
  })
  assert.equal(rendered.status, '研发中')
  const savedOrder = JSON.parse(await readFile(rendered.orderFile, 'utf8'))
  assert.equal(savedOrder.workspace.path, slicePrep.workspacePath)
  assert.equal(savedOrder.workspace.branch, branch)
  assert.ok(savedOrder.prompt.rendered.includes(`- 工作目录：${slicePrep.workspacePath}`))

  const head = (await git(['rev-parse', 'HEAD'], { cwd: slicePrep.workspacePath })).stdout.trim()
  const goodReport = [
    `评审分支：${branch}    评审时 HEAD：${head}`,
    '- 结论：pass',
    '- 复跑证据：npm test 全部通过',
    '- git status 前后：一致',
    '- 是否触发熔断：否',
    '- 交付建议：允许合入 test',
  ].join('\n')
  const accepted = await svc.reviewSubmit({ workflowId: slicePrep.workflowId, reportText: goodReport })
  assert.equal(accepted.accepted, true, JSON.stringify(accepted.verification))
  assert.equal(accepted.status, '待确认')
  const afterReview = JSON.parse(await readFile(rendered.orderFile, 'utf8'))
  assert.ok(afterReview.statusHistory.some(h => h.to === '待质量评审'), 'order passed through 待质量评审')
})

test('prepareDispatch writes orders/prompts under target project .agent-workflows and migrates legacy files non-destructively', async () => {
  const projectRoot = path.join(tmpRoot, 'home-for-orders')
  const legacyDir = path.join(tmpRoot, 'legacy-state')
  await mkdir(legacyDir, { recursive: true })
  const legacySentinel = path.join(legacyDir, 'codeup-LEGACY-1.json')
  await writeFile(legacySentinel, '{"workflowId":"codeup-LEGACY-1","status":"待派发"}\n', 'utf8')

  const prevDir = process.env.AGENT_WORKFLOW_DIR
  delete process.env.AGENT_WORKFLOW_DIR
  try {
    const svc = createTaskWorkflowService({
      config: { token: 'test-token', organizationId: 'org-1' },
      api: createMockApi(),
      execFile: localExecFile,
      gitWorkflowDir,
      baseDir: process.env.CODEUP_PROJECT_BASE_DIR,
      legacyStateDir: legacyDir,
    })
    const res = await svc.prepareDispatch({
      workitemId: 'wi-1',
      skipWorkspace: true,
      ensureSessionProject: false,
      sessionProjectPath: projectRoot,
    })
    const expectedStateDir = path.join(projectRoot, '.agent-workflows')
    assert.equal(path.dirname(res.orderFile), expectedStateDir)
    assert.equal(path.dirname(res.promptFile), expectedStateDir)
    assert.equal((await stat(res.orderFile)).isFile(), true)
    assert.equal((await stat(res.promptFile)).isFile(), true)
    assert.ok(res.prompt.includes(res.orderFile), 'boundary block orderFile should use new stateDir')
    assert.equal((await stat(path.join(expectedStateDir, 'codeup-LEGACY-1.json'))).isFile(), true)
    assert.equal((await stat(legacySentinel)).isFile(), true, 'legacy file must remain untouched')
  } finally {
    process.env.AGENT_WORKFLOW_DIR = prevDir
  }
})
