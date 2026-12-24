import { randomUUID } from 'node:crypto'
import { mkdir, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export const DEFAULT_SESSION_PROJECT_NAME = 'agent-home'

function clean(value) {
  return typeof value === 'string' ? value.trim() : ''
}

export function resolveSessionProjectTarget({ projectName, projectPath, env = process.env, homeDir } = {}) {
  const home = homeDir || os.homedir()
  const name = clean(projectName)
    || clean(env.CODEUP_SESSION_PROJECT_NAME)
    || DEFAULT_SESSION_PROJECT_NAME
  const rootPath = path.resolve(clean(projectPath) || clean(env.CODEUP_SESSION_PROJECT_DIR) || path.join(home, name))
  return { name, rootPath }
}

export function resolveTasksIndexPath({ env = process.env, homeDir } = {}) {
  const baseDir = clean(env.ZCODE_DATA_BASE_DIR) || homeDir || os.homedir()
  return path.join(baseDir, '.zcode', 'v2', 'tasks-index.sqlite')
}

export function defaultLegacyStateDir({ homeDir } = {}) {
  return path.join(homeDir || os.homedir(), 'project', '.agent-workflows')
}

/**
 * Order files (.json), prompts (.prompt.md) and integration coordination records
 * live under <sessionProjectRoot>/.agent-workflows (default ~/agent-home/.agent-workflows),
 * unless explicitly overridden by AGENT_WORKFLOW_DIR / WORKFLOW_STATE_DIR.
 */
export function resolveWorkflowStateDir({ sessionProjectPath, env = process.env, homeDir } = {}) {
  const explicit = clean(env.AGENT_WORKFLOW_DIR) || clean(env.WORKFLOW_STATE_DIR)
  if (explicit) return path.resolve(explicit)
  const { rootPath } = resolveSessionProjectTarget({ projectPath: sessionProjectPath, env, homeDir })
  return path.join(rootPath, '.agent-workflows')
}

/**
 * Ensure the directory and ZCode App project for session dispatch exist.
 * Inserts into ZCode's tasks-index.sqlite with the exact row-level semantics of
 * host projectService.saveProject (reuse by root, unique name, position = min - 1),
 * so ListProjects and CreateSession (which read SQLite per call) see it immediately.
 */
export async function ensureSessionProject({ projectName, projectPath, dbPath, env = process.env, homeDir } = {}) {
  const target = resolveSessionProjectTarget({ projectName, projectPath, env, homeDir })
  await mkdir(target.rootPath, { recursive: true })

  const indexPath = dbPath || resolveTasksIndexPath({ env, homeDir })
  const info = await stat(indexPath).catch(() => null)
  if (!info?.isFile()) {
    throw new Error(`未找到 ZCode 项目注册库（${indexPath}）。请确认 ZCode 桌面端已启动过；或手动在 ZCode 中打开目录 ${target.rootPath} 创建项目。`)
  }

  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(indexPath)
  try {
    db.exec('PRAGMA busy_timeout = 5000')
    db.exec('BEGIN IMMEDIATE')
    try {
      const rootPredicate = process.platform === 'win32' ? 'lower(r.root_path) = lower(?)' : 'r.root_path = ?'
      const existing = db.prepare(`
        SELECT p.project_id, p.name, r.root_path
        FROM projects p
        JOIN project_roots r ON r.project_id = p.project_id
        WHERE p.host_id = 'local' AND p.deleted = 0 AND ${rootPredicate}
        ORDER BY r.is_primary DESC, p.position, p.project_id
        LIMIT 1
      `).get(target.rootPath)

      if (existing) {
        db.exec('COMMIT')
        return {
          name: String(existing.name),
          rootPath: path.resolve(String(existing.root_path)),
          projectId: String(existing.project_id),
          sourceServerId: 'local',
          created: false,
        }
      }

      let finalName = target.name
      const existsByName = db.prepare("SELECT 1 FROM projects WHERE host_id = 'local' AND name = ? AND deleted = 0 LIMIT 1")
      for (let i = 2; existsByName.get(finalName); i += 1) {
        finalName = `${target.name} (${i})`
      }

      const projectId = randomUUID()
      const now = Date.now()
      db.prepare(`
        INSERT INTO projects(project_id, host_id, name, name_overridden, position, pinned, pinned_at, created_at, updated_at)
        VALUES(?, ?, ?, 1, (SELECT coalesce(min(position), 1) - 1 FROM projects WHERE host_id = ?), 0, NULL, ?, ?)
      `).run(projectId, 'local', finalName, 'local', now, now)
      db.prepare('INSERT INTO project_roots(project_id, root_path, position, is_primary) VALUES(?, ?, 0, 1)')
        .run(projectId, target.rootPath)
      db.exec('COMMIT')

      return {
        name: finalName,
        rootPath: target.rootPath,
        projectId,
        sourceServerId: 'local',
        created: true,
      }
    } catch (error) {
      try { db.exec('ROLLBACK') } catch {}
      throw error
    }
  } finally {
    db.close()
  }
}
