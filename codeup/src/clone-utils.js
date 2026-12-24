// Pure helpers for the clone service (path/URL/branch sanitizing, exp
// exception checks, worktree list parsing, secret redaction).

import path from 'node:path'

export const FORBIDDEN_SLICE_BRANCHES = new Set(['master', 'main', 'test'])

export function sanitizeDirSegment(value) {
  if (typeof value !== 'string') return ''
  const cleaned = value.trim().replace(/\.git$/i, '')
  if (!cleaned || cleaned === '.' || cleaned === '..') return ''
  if (/[\\/\0\r\n]/.test(cleaned) || cleaned.startsWith('-')) return ''
  return cleaned
}

/**
 * Allows either a single safe directory segment (e.g. `app-repo`) or a safe
 * relative path under `exp/` (e.g. `exp/dsh-plugin/dsh-dev-dashboard`).
 */
export function sanitizeRepoRelativePath(value) {
  if (typeof value !== 'string') return ''
  const raw = value.trim().replace(/\.git$/i, '')
  if (!raw || /[\0\r\n]/.test(raw) || raw.startsWith('/') || raw.startsWith('\\') || /^[A-Za-z]:/.test(raw)) {
    return ''
  }
  const normalized = raw.replace(/\\/g, '/')
  const segments = normalized.split('/')
  if (segments.length === 1) return sanitizeDirSegment(segments[0])
  if (segments[0].toLowerCase() !== 'exp') return ''
  const cleaned = []
  for (const seg of segments) {
    const safe = sanitizeDirSegment(seg)
    if (!safe) return ''
    cleaned.push(safe)
  }
  return cleaned.join('/')
}

export function isExpException({
  repo = null,
  repoPath = '',
  targetDir = '',
  baseDir = '',
  branch = '',
  worktreeBranch = '',
} = {}) {
  if (repo?.isExp === true) return true
  const normBranch = String(branch || '').trim().toLowerCase()
  const normWorktreeBranch = String(worktreeBranch || '').trim().toLowerCase()
  if (normBranch.startsWith('exp/') || normWorktreeBranch.startsWith('exp/')) return true

  const normRepoPath = String(repoPath || repo?.path || '').trim().replace(/\\/g, '/').toLowerCase()
  if (normRepoPath === 'exp' || normRepoPath.startsWith('exp/')) return true

  if (targetDir && baseDir) {
    const rel = path.relative(path.resolve(baseDir), path.resolve(targetDir)).replace(/\\/g, '/').toLowerCase()
    if (rel === 'exp' || rel.startsWith('exp/')) return true
  }
  return false
}

export function isSafeCloneUrl(value) {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed || /[\s\r\n\0]/.test(trimmed) || trimmed.startsWith('-')) return false
  if (/^(https?|ssh):\/\/.+/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      return Boolean(parsed.hostname)
    } catch {
      return false
    }
  }
  return /^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+:[^\s]+$/.test(trimmed)
}

export function isSshUrl(value) {
  const trimmed = String(value || '').trim()
  return /^ssh:\/\//i.test(trimmed) || /^[A-Za-z0-9._-]+@/.test(trimmed)
}

export function shouldSupplyTokenForUrl(value, platform = '') {
  if (!/^https?:\/\//i.test(String(value || '').trim())) return false
  try {
    const host = new URL(value.trim()).hostname.toLowerCase()
    const isCodeupHost = host === 'codeup.aliyun.com' || host.endsWith('.aliyun.com') || host.endsWith('.aliyuncs.com')
    const isGitHubHost = host === 'github.com'
    if (platform === 'codeup') return isCodeupHost
    if (platform === 'github') return isGitHubHost
    return isCodeupHost || isGitHubHost
  } catch {
    return false
  }
}

export function normalizeCloneIdentity(rawUrl) {
  const trimmed = String(rawUrl || '').trim()
  if (!trimmed) return ''
  const scpMatch = /^[A-Za-z0-9._-]+@([A-Za-z0-9._-]+):(.+)$/.exec(trimmed)
  if (scpMatch) {
    const host = scpMatch[1].toLowerCase()
    const repoPath = scpMatch[2].replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '').toLowerCase()
    return `${host}/${repoPath}`
  }
  try {
    const parsed = new URL(trimmed)
    const host = parsed.hostname.toLowerCase()
    const repoPath = parsed.pathname.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '').toLowerCase()
    return `${host}/${repoPath}`
  } catch {
    return trimmed.replace(/\.git$/i, '').toLowerCase()
  }
}

// Stored records may carry a commit SHA where a branch name belongs (commit
// links, prompts pinning an exact commit). A full-length hash is not a branch.
export function isCommitShaRef(value) {
  return /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/i.test(String(value || '').trim())
}

export function sanitizeBranch(value) {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (!trimmed || trimmed === '.' || trimmed === '..' || trimmed === '@') return ''
  if (trimmed.startsWith('-') || trimmed.startsWith('/') || trimmed.endsWith('/') || trimmed.endsWith('.')) return ''
  if (/[\x00-\x20\x7f ~^:?*[\]\\]/.test(trimmed) || trimmed.includes('..') || trimmed.includes('@{')) return ''
  if (trimmed.split('/').some(part => !part || part.startsWith('.') || part.endsWith('.lock'))) return ''
  if (isCommitShaRef(trimmed)) return ''
  return trimmed
}

// Branch refs live on a case-insensitive filesystem on Windows: feat/X and Feat/x
// cannot coexist there, so claim/reuse checks must use the platform's ref semantics.
export function sameBranchName(left, right) {
  const a = String(left || '')
  const b = String(right || '')
  return process.platform === 'win32'
    ? a.toLowerCase() === b.toLowerCase()
    : a === b
}

export function normalizeBaseBranch(value) {
  if (typeof value !== 'string') return ''
  let trimmed = value.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('refs/remotes/origin/')) {
    trimmed = trimmed.slice('refs/remotes/origin/'.length)
  } else if (trimmed.startsWith('refs/heads/')) {
    trimmed = trimmed.slice('refs/heads/'.length)
  } else if (trimmed.startsWith('origin/')) {
    trimmed = trimmed.slice('origin/'.length)
  }
  return sanitizeBranch(trimmed)
}

/**
 * Convert a branch name into one stable, Windows-safe directory segment
 * following the workspace convention (`/` -> `-`, e.g. `feat/EWUX-3804` -> `feat-EWUX-3804`).
 */
export function encodeWorktreePathSegment(value) {
  const input = String(value || '')
  if (!input) return ''
  let encoded = ''
  for (const byte of Buffer.from(input, 'utf8')) {
    const char = String.fromCharCode(byte)
    if (char === '/') {
      encoded += '-'
      continue
    }
    const safe = (byte >= 0x30 && byte <= 0x39)
      || (byte >= 0x41 && byte <= 0x5a)
      || (byte >= 0x61 && byte <= 0x7a)
      || char === '.'
      || char === '_'
      || char === '-'
    encoded += safe ? char : `%${byte.toString(16).toUpperCase().padStart(2, '0')}`
  }
  if (!encoded || encoded === '.' || encoded === '..') return ''
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(encoded)) {
    const first = encoded.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')
    return `%${first}${encoded.slice(1)}`
  }
  return encoded
}

export function parseWorktreeList(output) {
  const entries = []
  let current = null
  const flush = () => {
    if (current?.dir) entries.push(current)
    current = null
  }
  for (const line of String(output || '').split(/\r?\n/)) {
    if (!line) {
      flush()
      continue
    }
    if (line.startsWith('worktree ')) {
      flush()
      current = { dir: line.slice('worktree '.length), head: '', branch: '' }
      continue
    }
    if (!current) continue
    if (line.startsWith('HEAD ')) current.head = line.slice('HEAD '.length)
    if (line.startsWith('branch ')) current.branch = line.slice('branch '.length)
  }
  flush()
  return entries
}

export function redactSecret(text, token) {
  const raw = String(text || '').trim()
  if (!raw) return ''
  return token ? raw.replaceAll(token, '[redacted]') : raw
}

export function formatGitError(error, token) {
  const stderr = redactSecret(error?.stderr, token)
  const message = redactSecret(error?.message, token)
  const source = stderr || message || 'git clone 执行失败。'
  const lines = source.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  return lines.slice(-3).join(' ') || 'git clone 执行失败。'
}
