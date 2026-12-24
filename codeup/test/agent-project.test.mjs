import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'codeup-agent-project-test-'))
const { DatabaseSync } = await import('node:sqlite')
const { ensureSessionProject, resolveSessionProjectTarget, resolveTasksIndexPath } = await import('../src/agent-project.js')

async function createRegistryDb(name) {
  const dir = path.join(tmpRoot, name, '.zcode', 'v2')
  await mkdir(dir, { recursive: true })
  const dbPath = path.join(dir, 'tasks-index.sqlite')
  const db = new DatabaseSync(dbPath)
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
  return dbPath
}

function seedProject(dbPath, { id, name, rootPath, position = 1 }) {
  const db = new DatabaseSync(dbPath)
  db.prepare('INSERT INTO projects(project_id, host_id, name, position, created_at, updated_at) VALUES(?, ?, ?, ?, 1, 1)')
    .run(id, 'local', name, position)
  db.prepare('INSERT INTO project_roots(project_id, root_path, position, is_primary) VALUES(?, ?, 0, 1)')
    .run(id, rootPath)
  db.close()
}

test('ensureSessionProject creates missing directory and project, then reuses by root', async () => {
  const dbPath = await createRegistryDb('create-and-reuse')
  const rootPath = path.join(tmpRoot, 'work', 'agent-home')
  const first = await ensureSessionProject({ projectName: 'agent-home', projectPath: rootPath, dbPath })
  assert.equal(first.created, true)
  assert.equal(first.name, 'agent-home')
  assert.equal(first.rootPath, path.resolve(rootPath))
  assert.equal(first.sourceServerId, 'local')
  assert.equal((await stat(rootPath)).isDirectory(), true)

  const db = new DatabaseSync(dbPath, { readOnly: true })
  const rows = db.prepare('SELECT * FROM projects WHERE project_id = ?').all(first.projectId)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].host_id, 'local')
  assert.equal(rows[0].position, 0)
  const roots = db.prepare('SELECT * FROM project_roots WHERE project_id = ?').all(first.projectId)
  assert.equal(roots.length, 1)
  assert.equal(roots[0].is_primary, 1)
  assert.equal(roots[0].root_path, path.resolve(rootPath))
  db.close()

  const second = await ensureSessionProject({ projectName: 'agent-home', projectPath: rootPath, dbPath })
  assert.equal(second.created, false)
  assert.equal(second.projectId, first.projectId)
})

test('ensureSessionProject reuses by root even if project name differs and dedupes name otherwise', async () => {
  const dbPath = await createRegistryDb('dedupe')
  const existingRoot = path.join(tmpRoot, 'work', 'existing-root')
  await mkdir(existingRoot, { recursive: true })
  seedProject(dbPath, { id: 'proj-existing', name: '自定义名字', rootPath: existingRoot, position: 5 })

  const reused = await ensureSessionProject({ projectName: 'agent-home', projectPath: existingRoot, dbPath })
  assert.equal(reused.created, false)
  assert.equal(reused.projectId, 'proj-existing')
  assert.equal(reused.name, '自定义名字')

  // Another project already occupies the name "agent-home", so new root gets "agent-home (2)" and min(position)-1.
  const takenRoot = path.join(tmpRoot, 'work', 'taken-name-root')
  await mkdir(takenRoot, { recursive: true })
  seedProject(dbPath, { id: 'proj-taken', name: 'agent-home', rootPath: takenRoot, position: 3 })

  const created = await ensureSessionProject({ projectName: 'agent-home', projectPath: path.join(tmpRoot, 'work', 'new-agent-home'), dbPath })
  assert.equal(created.created, true)
  assert.equal(created.name, 'agent-home (2)')
  const db = new DatabaseSync(dbPath, { readOnly: true })
  assert.equal(db.prepare('SELECT position FROM projects WHERE project_id = ?').get(created.projectId).position, 2)
  db.close()
})

test('path resolution defaults and missing registry handling', async () => {
  const t1 = resolveSessionProjectTarget({ homeDir: '/home/u', env: {} })
  assert.equal(t1.name, 'agent-home')
  assert.equal(t1.rootPath, path.resolve('/home/u', 'agent-home'))
  const t2 = resolveSessionProjectTarget({ projectName: 'my-home', homeDir: '/home/u', env: {} })
  assert.equal(t2.rootPath, path.resolve('/home/u', 'my-home'))
  const t3 = resolveTasksIndexPath({ env: { ZCODE_DATA_BASE_DIR: '/data' } })
  assert.equal(t3, path.join('/data', '.zcode', 'v2', 'tasks-index.sqlite'))

  const missingDb = path.join(tmpRoot, 'missing', 'tasks-index.sqlite')
  await assert.rejects(() => ensureSessionProject({ dbPath: missingDb }), /未找到 ZCode 项目注册库/)
  assert.equal(await stat(missingDb).catch(() => null), null, 'must not create empty registry file')
})

test('resolveWorkflowStateDir defaults to session project .agent-workflows and respects env override', async () => {
  const { resolveWorkflowStateDir } = await import('../src/agent-project.js')
  assert.equal(
    resolveWorkflowStateDir({ env: {}, homeDir: path.join(tmpRoot, 'home-u') }),
    path.resolve(path.join(tmpRoot, 'home-u', 'agent-home', '.agent-workflows')),
  )
  assert.equal(
    resolveWorkflowStateDir({ sessionProjectPath: path.join(tmpRoot, 'custom-root'), env: {} }),
    path.resolve(path.join(tmpRoot, 'custom-root', '.agent-workflows')),
  )
  assert.equal(
    resolveWorkflowStateDir({ sessionProjectPath: path.join(tmpRoot, 'custom-root'), env: { AGENT_WORKFLOW_DIR: path.join(tmpRoot, 'explicit-state') } }),
    path.resolve(path.join(tmpRoot, 'explicit-state')),
  )
})
