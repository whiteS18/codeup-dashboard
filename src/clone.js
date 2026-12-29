import { execFile as execFileCb } from 'node:child_process'
import { chmod, mkdir, mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import {
  FORBIDDEN_SLICE_BRANCHES,
  sanitizeDirSegment,
  sanitizeRepoRelativePath,
  isExpException,
  isSafeCloneUrl,
  isSshUrl,
  shouldSupplyTokenForUrl,
  normalizeCloneIdentity,
  sanitizeBranch,
  sameBranchName,
  normalizeBaseBranch,
  encodeWorktreePathSegment,
  parseWorktreeList,
  redactSecret,
  formatGitError,
} from './clone-utils.js'

export { sanitizeRepoRelativePath, isExpException, sameBranchName, normalizeBaseBranch }

const execFileAsync = promisify(execFileCb)
const CLONE_TIMEOUT_MS = 5 * 60 * 1000
const MAX_OUTPUT_BYTES = 4 * 1024 * 1024

export function defaultProjectBaseDir() {
  return path.join(os.homedir(), 'project')
}

// 默认会话工作区位于克隆基目录 ~/project 的同级 ~/agent-home；自定义基目录保持不变。
export function defaultAgentHomeDir(baseDir = defaultProjectBaseDir()) {
  const resolved = path.resolve(baseDir)
  if (path.basename(resolved).toLowerCase() !== 'project') return ''
  const parent = path.dirname(resolved)
  return parent === resolved ? '' : path.join(parent, 'agent-home')
}

export function createCloneService({
  execFile = execFileAsync,
  baseDir = defaultProjectBaseDir(),
  fs = { chmod, mkdir, mkdtemp, readdir, rm, stat, writeFile },
} = {}) {
  const resolvedBaseDir = path.resolve(baseDir)

  async function runGit(args, options = {}) {
    return execFile('git', args, {
      timeout: CLONE_TIMEOUT_MS,
      maxBuffer: MAX_OUTPUT_BYTES,
      ...options,
    })
  }

  function gitEnvForUrl(url) {
    return {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0',
      ...(isSshUrl(url) ? { GIT_SSH_COMMAND: 'ssh -o BatchMode=yes' } : {}),
    }
  }

  async function runGitForRemote(args, { url, username, token, platform, signal }) {
    if (token && shouldSupplyTokenForUrl(url, platform)) {
      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-git-askpass-'))
      const askpassPath = path.join(tmpDir, 'askpass.sh')
      const script = [
        '#!/bin/sh',
        'case "$1" in',
        '  *Username*|*username*|*用户名*) printf \'%s\\n\' "$DSH_GIT_USERNAME" ;;',
        '  *) printf \'%s\\n\' "$DSH_GIT_PASSWORD" ;;',
        'esac',
        '',
      ].join('\n')
      const fallbackUser = platform === 'github' ? 'x-access-token' : 'oauth2'
      try {
        await fs.writeFile(askpassPath, script, 'utf8')
        await fs.chmod(askpassPath, 0o700)
        return await runGit(['-c', 'credential.helper=', ...args], {
          signal,
          env: {
            ...gitEnvForUrl(url),
            GIT_ASKPASS: askpassPath,
            DSH_GIT_USERNAME: String(username || '').trim() || fallbackUser,
            DSH_GIT_PASSWORD: token,
          },
        })
      } finally {
        await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {})
      }
    }
    return runGit(args, { signal, env: gitEnvForUrl(url) })
  }

  async function inspectExistingTarget(targetDir, candidateUrls, signal) {
    let info
    try {
      info = await fs.stat(targetDir)
    } catch (error) {
      if (error?.code === 'ENOENT') return { state: 'missing' }
      throw error
    }

    if (!info.isDirectory()) {
      return { state: 'conflict', reason: '目标路径已存在且不是目录。' }
    }

    try {
      await runGit(['-C', targetDir, 'rev-parse', '--is-inside-work-tree'], { signal })
      const remote = await runGit(['-C', targetDir, 'remote', 'get-url', 'origin'], { signal })
        .catch(() => ({ stdout: '' }))
      const originUrl = String(remote?.stdout || '').trim()
      const originIdentity = normalizeCloneIdentity(originUrl)
      const expectedIdentities = candidateUrls.map(normalizeCloneIdentity).filter(Boolean)
      if (originIdentity && expectedIdentities.includes(originIdentity)) {
        return { state: 'exists', originUrl }
      }
      return { state: 'conflict', reason: '目标目录已存在其他 Git 仓库或 remote 不匹配。' }
    } catch (error) {
      if (signal?.aborted) throw error
      const entries = await fs.readdir(targetDir)
      if (entries.length === 0) return { state: 'empty-dir' }
      return { state: 'conflict', reason: '目标目录已存在且非空。' }
    }
  }

  async function ensureCleanWorkingTree(targetDir, label, signal, token = '') {
    try {
      const status = await runGit(['-C', targetDir, 'status', '--porcelain', '--untracked-files=no'], { signal })
      const dirtyLines = String(status?.stdout || '')
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean)
      if (dirtyLines.length > 0) {
        return {
          clean: false,
          error: `${label}（${targetDir}）存在未提交的本地改动（${dirtyLines.slice(0, 3).join('；')}），已按 v3 门禁停下，请先处理本地改动后再重试。`,
        }
      }
      return { clean: true, error: '' }
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') throw error
      return {
        clean: false,
        error: `检查 ${label} 本地改动状态失败：${formatGitError(error, token)}`,
      }
    }
  }

  async function getHeadCommit(targetDir, signal) {
    try {
      const res = await runGit(['-C', targetDir, 'rev-parse', 'HEAD'], { signal })
      return String(res?.stdout || '').trim()
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') throw error
      return ''
    }
  }

  async function cloneSingleUrl(cloneUrl, targetDir, username, token, platform, signal) {
    await runGitForRemote(['clone', '--', cloneUrl, targetDir], {
      url: cloneUrl,
      username,
      token,
      platform,
      signal,
    })
  }

  /** Strict v3 fetch gate: never swallow fetch failures before creating or checking out branches. */
  async function fetchOriginStrict(targetDir, remoteUrl, username, token, platform, signal) {
    try {
      await runGitForRemote(['-C', targetDir, 'fetch', 'origin'], {
        url: remoteUrl,
        username,
        token,
        platform,
        signal,
      })
      return { ok: true, error: '' }
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') throw error
      return {
        ok: false,
        error: `git fetch origin 失败，已停止操作以避免使用过期 refs：${formatGitError(error, token)}`,
      }
    }
  }

  async function checkoutBranch(targetDir, branch, signal, auth = {}) {
    if (auth.checkClean) {
      const cleanCheck = await ensureCleanWorkingTree(targetDir, '仓库目录', signal, auth.token || '')
      if (!cleanCheck.clean) {
        return { checkedOut: false, error: cleanCheck.error }
      }
    }
    const fetched = await fetchOriginStrict(
      targetDir,
      auth.remoteUrl || '',
      auth.username || '',
      auth.token || '',
      auth.platform || '',
      signal,
    )
    if (!fetched.ok) {
      return { checkedOut: false, error: fetched.error }
    }
    try {
      await runGit(['-C', targetDir, 'checkout', branch], { signal })
      return { checkedOut: true, error: '' }
    } catch (checkoutError) {
      try {
        await runGit(['-C', targetDir, 'checkout', '-b', branch, '--track', `origin/${branch}`], { signal })
        return { checkedOut: true, error: '' }
      } catch {
        return { checkedOut: false, error: formatGitError(checkoutError, auth.token || '') }
      }
    }
  }

  async function refExists(repoDir, ref, signal) {
    try {
      await runGit(['-C', repoDir, 'show-ref', '--verify', '--quiet', ref], { signal })
      return true
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') throw error
      return false
    }
  }

  async function resolveWorktreeStartPoint(repoDir, baseBranch, defaultBranch, signal, mode = '') {
    const rawBase = typeof baseBranch === 'string' ? baseBranch.trim() : ''
    if (rawBase) {
      const normalizedBase = normalizeBaseBranch(rawBase)
      if (!normalizedBase) {
        return { ref: '', branch: rawBase, missing: true, invalid: true }
      }
      if (await refExists(repoDir, `refs/remotes/origin/${normalizedBase}`, signal)) {
        return { ref: `origin/${normalizedBase}`, branch: normalizedBase, missing: false }
      }
      if (await refExists(repoDir, `refs/heads/${normalizedBase}`, signal)) {
        return { ref: normalizedBase, branch: normalizedBase, missing: false }
      }
      return { ref: '', branch: normalizedBase, missing: true }
    }

    // v3 direct mode defaults to latest origin/master before falling back to repo defaultBranch.
    if (mode === 'direct') {
      if (await refExists(repoDir, 'refs/remotes/origin/master', signal)) {
        return { ref: 'origin/master', branch: 'master', missing: false }
      }
    }

    if (defaultBranch) {
      if (await refExists(repoDir, `refs/remotes/origin/${defaultBranch}`, signal)) {
        return { ref: `origin/${defaultBranch}`, branch: defaultBranch, missing: false }
      }
      if (await refExists(repoDir, `refs/heads/${defaultBranch}`, signal)) {
        return { ref: defaultBranch, branch: defaultBranch, missing: false }
      }
    }

    if (await refExists(repoDir, 'refs/remotes/origin/master', signal)) {
      return { ref: 'origin/master', branch: 'master', missing: false }
    }
    if (await refExists(repoDir, 'refs/remotes/origin/HEAD', signal)) {
      return { ref: 'origin/HEAD', branch: '', missing: false }
    }
    return { ref: 'HEAD', branch: '', missing: false }
  }

  async function currentBranch(targetDir, signal) {
    try {
      const result = await runGit(['-C', targetDir, 'rev-parse', '--abbrev-ref', 'HEAD'], { signal })
      const branch = String(result?.stdout || '').trim()
      return branch === 'HEAD' ? '' : branch
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') throw error
      return ''
    }
  }

  function taskWorktreeDir(dirName, taskBranch) {
    const safeRepoSeg = encodeWorktreePathSegment(dirName)
    const encoded = encodeWorktreePathSegment(taskBranch)
    if (!safeRepoSeg || !encoded) return ''
    const containerDir = path.resolve(resolvedBaseDir, 'worktrees', safeRepoSeg)
    const targetDir = path.resolve(containerDir, encoded)
    if (!targetDir.startsWith(`${containerDir}${path.sep}`)) return ''
    return targetDir
  }

  function sameLocalPath(left, right) {
    const resolvedLeft = path.resolve(left)
    const resolvedRight = path.resolve(right)
    return process.platform === 'win32'
      ? resolvedLeft.toLowerCase() === resolvedRight.toLowerCase()
      : resolvedLeft === resolvedRight
  }

  async function runReuseCheck(verifyReuse, payload) {
    if (typeof verifyReuse !== 'function') return { ok: true, error: '' }
    try {
      const result = await verifyReuse(payload)
      if (result && typeof result === 'object' && result.ok === false) {
        return {
          ok: false,
          error: result.error || result.reason || '已有分支/worktree 与派工单不一致，已停止复用。',
        }
      }
      return { ok: true, error: '' }
    } catch (error) {
      const message = error?.message || '已有分支/worktree 与派工单不一致，已停止复用。'
      return { ok: false, error: error?.code ? `${error.code}: ${message}` : message }
    }
  }

  async function checkoutExpExistingBranch({ mainDir, targetBranch, verifyReuse, signal }) {
    const checkReuse = () => runReuseCheck(verifyReuse, { branch: targetBranch, targetDir: mainDir, reused: true })
    const activeBranch = await currentBranch(mainDir, signal)
    if (sameBranchName(activeBranch, targetBranch)) {
      const reuseCheck = await checkReuse()
      if (!reuseCheck.ok) return { ready: false, error: reuseCheck.error }
      return { ready: true, targetDir: mainDir, branch: targetBranch, reused: true, created: false, startPoint: null }
    }

    if (await refExists(mainDir, `refs/heads/${targetBranch}`, signal)) {
      const reuseCheck = await checkReuse()
      if (!reuseCheck.ok) return { ready: false, error: reuseCheck.error }
      await runGit(['-C', mainDir, 'checkout', targetBranch], { signal })
      return { ready: true, targetDir: mainDir, branch: targetBranch, reused: true, created: false, startPoint: null }
    }

    if (await refExists(mainDir, `refs/remotes/origin/${targetBranch}`, signal)) {
      const reuseCheck = await checkReuse()
      if (!reuseCheck.ok) return { ready: false, error: reuseCheck.error }
      await runGit(['-C', mainDir, 'checkout', '-b', targetBranch, '--track', `origin/${targetBranch}`], { signal })
      return { ready: true, targetDir: mainDir, branch: targetBranch, reused: true, created: false, startPoint: { ref: `origin/${targetBranch}`, branch: '' } }
    }
    return null
  }

  async function createExpTaskBranch({ mainDir, baseBranch, defaultBranch, targetBranch, mode, signal }) {
    const startPoint = await resolveWorktreeStartPoint(mainDir, baseBranch, defaultBranch, signal, mode)
    if (!startPoint.ref) {
      return {
        ready: false,
        error: startPoint.invalid
          ? `基线分支名称无效：${startPoint.branch}`
          : `找不到基础分支 ${startPoint.branch || baseBranch}。请确认该分支已存在于本地或已推送到远端仓库。`,
      }
    }
    await runGit(['-C', mainDir, 'checkout', '-b', targetBranch, startPoint.ref], { signal })
    return { ready: true, targetDir: mainDir, branch: targetBranch, reused: false, created: true, startPoint }
  }

  async function prepareExpInPlace({
    mainDir,
    repoStatus,
    baseBranch,
    defaultBranch,
    targetBranch,
    remoteUrl,
    username,
    token,
    platform,
    mode,
    verifyReuse,
    signal,
  }) {
    try {
      if (repoStatus === 'exists') {
        const cleanMain = await ensureCleanWorkingTree(mainDir, 'exp 原仓库', signal, token)
        if (!cleanMain.clean) return { ready: false, error: cleanMain.error }
      }
      const fetched = await fetchOriginStrict(mainDir, remoteUrl, username, token, platform, signal)
      if (!fetched.ok) return { ready: false, error: fetched.error }

      if (!targetBranch) {
        return { ready: true, targetDir: mainDir, branch: await currentBranch(mainDir, signal), reused: repoStatus === 'exists', created: false }
      }
      const existing = await checkoutExpExistingBranch({ mainDir, targetBranch, verifyReuse, signal })
      if (existing) return existing
      return createExpTaskBranch({ mainDir, baseBranch, defaultBranch, targetBranch, mode, signal })
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') throw error
      return { ready: false, error: formatGitError(error, token) }
    }
  }

  async function guardPrReviewMainRepo({ mainDir, repoStatus, remoteUrl, username, token, platform, signal }) {
    if (repoStatus === 'exists') {
      const cleanMain = await ensureCleanWorkingTree(mainDir, '主仓库目录', signal, token)
      if (!cleanMain.clean) return { ready: false, error: cleanMain.error }
    }
    const fetched = await fetchOriginStrict(mainDir, remoteUrl, username, token, platform, signal)
    if (!fetched.ok) return { ready: false, error: fetched.error }
    try {
      await runGit(['-C', mainDir, 'worktree', 'prune'], { signal })
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') throw error
    }
    return null
  }

  async function resolvePrReviewRef({ mainDir, sourceBranch, signal }) {
    if (await refExists(mainDir, `refs/remotes/origin/${sourceBranch}`, signal)) {
      return { reviewRef: `origin/${sourceBranch}`, error: '' }
    }
    if (await refExists(mainDir, `refs/heads/${sourceBranch}`, signal)) {
      return { reviewRef: sourceBranch, error: '' }
    }
    return { reviewRef: '', error: `找不到 PR 源分支 ${sourceBranch}，无法创建只读评审 worktree。` }
  }

  async function reuseDetachedReviewWorktree({ worktreeDir, candidateUrls, reviewRef, signal, token }) {
    const targetState = await inspectExistingTarget(worktreeDir, candidateUrls, signal)
    if (targetState.state === 'conflict') {
      return { ready: false, error: `只读评审 worktree 路径不可用：${targetState.reason}` }
    }
    if (targetState.state !== 'exists') return null
    const cleanWt = await ensureCleanWorkingTree(worktreeDir, '只读评审 worktree', signal, token)
    if (!cleanWt.clean) return { ready: false, error: cleanWt.error }
    await runGit(['-C', worktreeDir, 'checkout', '--detach', reviewRef], { signal })
    return {
      ready: true,
      targetDir: worktreeDir,
      created: false,
      reused: true,
      reviewRef,
      reviewHead: await getHeadCommit(worktreeDir, signal),
    }
  }

  async function createDetachedReviewWorktree({ mainDir, worktreeDir, reviewRef, signal }) {
    await fs.mkdir(path.dirname(worktreeDir), { recursive: true })
    await runGit(['-C', mainDir, 'worktree', 'add', '--detach', '--', worktreeDir, reviewRef], { signal })
    return {
      ready: true,
      targetDir: worktreeDir,
      created: true,
      reused: false,
      reviewRef,
      reviewHead: await getHeadCommit(worktreeDir, signal),
    }
  }

  async function preparePrReviewWorktree({
    mainDir,
    repoStatus,
    dirName,
    sourceBranch,
    remoteUrl,
    candidateUrls,
    username,
    token,
    platform,
    signal,
  }) {
    const worktreeDir = taskWorktreeDir(dirName, `review-${sourceBranch}`)
    if (!worktreeDir) {
      return { ready: false, error: 'PR 分支无法转换为安全的只读评审 worktree 目录。' }
    }
    try {
      const guard = await guardPrReviewMainRepo({ mainDir, repoStatus, remoteUrl, username, token, platform, signal })
      if (guard) return guard
      const ref = await resolvePrReviewRef({ mainDir, sourceBranch, signal })
      if (!ref.reviewRef) return { ready: false, error: ref.error }
      const reused = await reuseDetachedReviewWorktree({ worktreeDir, candidateUrls, reviewRef: ref.reviewRef, signal, token })
      if (reused) return reused
      return createDetachedReviewWorktree({ mainDir, worktreeDir, reviewRef: ref.reviewRef, signal })
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') throw error
      return { ready: false, error: formatGitError(error, token) }
    }
  }

  async function prepareTaskWorktree({
    mainDir,
    repoStatus = 'exists',
    worktreeDir,
    baseBranch,
    defaultBranch,
    taskBranch,
    remoteUrl,
    candidateUrls,
    username,
    token,
    platform,
    mode = '',
    verifyReuse = null,
    skipFetch = false,
    signal,
  }) {
    try {
      if (repoStatus === 'exists') {
        const cleanMain = await ensureCleanWorkingTree(mainDir, '主仓库目录', signal, token)
        if (!cleanMain.clean) return { ready: false, error: cleanMain.error }
      }

      if (!skipFetch) {
        const fetched = await fetchOriginStrict(mainDir, remoteUrl, username, token, platform, signal)
        if (!fetched.ok) return { ready: false, error: fetched.error }
      }

      try {
        await runGit(['-C', mainDir, 'worktree', 'prune'], { signal })
      } catch (error) {
        if (signal?.aborted || error?.name === 'AbortError') throw error
      }

      const listResult = await runGit(['-C', mainDir, 'worktree', 'list', '--porcelain'], { signal })
      const worktrees = parseWorktreeList(listResult?.stdout)
      const taskRef = `refs/heads/${taskBranch}`
      const existingEntry = worktrees.find(entry => sameBranchName(entry.branch, taskRef))
      if (existingEntry?.dir) {
        if (sameLocalPath(existingEntry.dir, mainDir)) {
          return {
            ready: false,
            error: `任务分支 ${taskBranch} 当前正被主仓库目录占用。请先在 ${mainDir} 切换到其他分支，再开始任务。`,
          }
        }
        const existing = await inspectExistingTarget(existingEntry.dir, candidateUrls, signal)
        if (existing.state === 'exists') {
          const cleanWt = await ensureCleanWorkingTree(existingEntry.dir, '已有任务 worktree', signal, token)
          if (!cleanWt.clean) return { ready: false, error: cleanWt.error }
          const reuseCheck = await runReuseCheck(verifyReuse, {
            branch: taskBranch,
            targetDir: path.normalize(existingEntry.dir),
            reused: true,
          })
          if (!reuseCheck.ok) return { ready: false, error: reuseCheck.error }
          return {
            ready: true,
            targetDir: path.normalize(existingEntry.dir),
            created: false,
            reused: true,
            startPoint: null,
          }
        }
        return {
          ready: false,
          error: `任务分支 ${taskBranch} 已登记在 worktree ${existingEntry.dir}，但该目录不可用。请先修复或移除该 worktree。`,
        }
      }

      const targetState = await inspectExistingTarget(worktreeDir, candidateUrls, signal)
      if (targetState.state === 'exists') {
        const branch = await currentBranch(worktreeDir, signal)
        if (sameBranchName(branch, taskBranch)) {
          const cleanWt = await ensureCleanWorkingTree(worktreeDir, '已有任务 worktree', signal, token)
          if (!cleanWt.clean) return { ready: false, error: cleanWt.error }
          const reuseCheck = await runReuseCheck(verifyReuse, {
            branch: taskBranch,
            targetDir: worktreeDir,
            reused: true,
          })
          if (!reuseCheck.ok) return { ready: false, error: reuseCheck.error }
          return {
            ready: true,
            targetDir: worktreeDir,
            created: false,
            reused: true,
            startPoint: null,
          }
        }
        const stateText = branch ? `当前分支是 ${branch}` : '当前处于 detached HEAD 状态'
        return {
          ready: false,
          error: `任务工作区目录已存在，但${stateText}，不是任务分支 ${taskBranch}。`,
        }
      }
      if (targetState.state === 'conflict') {
        return { ready: false, error: `任务工作区路径不可用：${targetState.reason}` }
      }

      const branchExists = await refExists(mainDir, taskRef, signal)
      if (branchExists) {
        const reuseCheck = await runReuseCheck(verifyReuse, {
          branch: taskBranch,
          targetDir: worktreeDir,
          reused: true,
        })
        if (!reuseCheck.ok) return { ready: false, error: reuseCheck.error }
        await fs.mkdir(path.dirname(worktreeDir), { recursive: true })
        await runGit(['-C', mainDir, 'worktree', 'add', '--', worktreeDir, taskBranch], { signal })
        return {
          ready: true,
          targetDir: worktreeDir,
          created: true,
          reused: false,
          branchReused: true,
          startPoint: null,
        }
      }

      const remoteTaskRef = `refs/remotes/origin/${taskBranch}`
      if (await refExists(mainDir, remoteTaskRef, signal)) {
        const reuseCheck = await runReuseCheck(verifyReuse, {
          branch: taskBranch,
          targetDir: worktreeDir,
          reused: true,
        })
        if (!reuseCheck.ok) return { ready: false, error: reuseCheck.error }
        await fs.mkdir(path.dirname(worktreeDir), { recursive: true })
        await runGit(['-C', mainDir, 'worktree', 'add', '-b', taskBranch, '--', worktreeDir, `origin/${taskBranch}`], { signal })
        return {
          ready: true,
          targetDir: worktreeDir,
          created: true,
          reused: false,
          branchReused: true,
          startPoint: { ref: `origin/${taskBranch}`, branch: '', missing: false },
        }
      }

      const startPoint = await resolveWorktreeStartPoint(mainDir, baseBranch, defaultBranch, signal, mode)
      if (!startPoint.ref) {
        return {
          ready: false,
          error: startPoint.invalid
            ? `基线分支名称无效：${startPoint.branch}`
            : `找不到基础分支 ${startPoint.branch || baseBranch}。请确认该分支已存在于本地或已推送到远端仓库。`,
        }
      }
      await fs.mkdir(path.dirname(worktreeDir), { recursive: true })
      await runGit(['-C', mainDir, 'worktree', 'add', '-b', taskBranch, '--', worktreeDir, startPoint.ref], { signal })
      return {
        ready: true,
        targetDir: worktreeDir,
        created: true,
        reused: false,
        startPoint,
      }
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') throw error
      return { ready: false, error: formatGitError(error, token) }
    }
  }

  function integrationPrepFailure({ displayName, dirName, mainDir, cloneUrl, sliceBranch, intBranch, error }) {
    return {
      name: displayName, path: dirName, targetDir: '', repositoryDir: mainDir, cloneUrl,
      status: 'failed', branch: sliceBranch, baseBranch: intBranch, branchCheckedOut: false,
      worktree: true, mode: 'integration', error,
    }
  }

  function integrationBranches(integration, taskBranch) {
    return {
      intBranch: sanitizeBranch(integration?.integrationBranch),
      sliceBranch: sanitizeBranch(integration?.sliceBranch || taskBranch),
      intBaseBranch: normalizeBaseBranch(integration?.integrationBaseBranch || 'origin/master') || 'master',
    }
  }

  async function finalizeIntegrationSlice({ params, shared, intBranch, sliceBranch, sliceWorktreeDir, intPrepared }) {
    const { status, displayName, dirName, mainDir, cloneUrl, verifyReuse } = params
    // Slice branch MUST branch off integrationBranch (never fall back to master).
    const slicePrepared = await prepareTaskWorktree({
      ...shared,
      repoStatus: 'cloned', // mainDir already checked clean + fetched during integration worktree prep
      worktreeDir: sliceWorktreeDir,
      baseBranch: intBranch,
      defaultBranch: '',
      taskBranch: sliceBranch,
      mode: 'integration',
      verifyReuse,
      skipFetch: true,
    })
    const failure = error => integrationPrepFailure({
      displayName, dirName, mainDir, cloneUrl, sliceBranch, intBranch, error,
    })
    if (!slicePrepared.ready) {
      return {
        ...failure(`准备 slice worktree（${sliceBranch}）失败：${slicePrepared.error}`),
        targetDir: sliceWorktreeDir, integrationBranch: intBranch,
        integrationTargetDir: intPrepared.targetDir,
      }
    }
    return {
      name: displayName, path: dirName, targetDir: slicePrepared.targetDir,
      repositoryDir: mainDir, cloneUrl, status, mode: 'integration',
      branch: sliceBranch, baseBranch: intBranch,
      baseRef: slicePrepared.startPoint?.ref || intBranch,
      integrationBranch: intBranch, integrationTargetDir: intPrepared.targetDir,
      integrationWorktreeCreated: Boolean(intPrepared.created),
      integrationWorktreeReused: Boolean(intPrepared.reused),
      branchCheckedOut: true, worktree: true,
      worktreeCreated: Boolean(slicePrepared.created),
      worktreeReused: Boolean(slicePrepared.reused),
      expException: false, error: '',
    }
  }

  async function finalizeIntegrationPreparation(params) {
    const {
      status, displayName, dirName, mainDir, cloneUrl, remoteUrl,
      defaultBranch, integration, verifyReuse, signal,
    } = params
    const { intBranch, sliceBranch, intBaseBranch } = integrationBranches(integration, params.taskBranch)
    const isParentRole = String(integration?.role || '').trim().toLowerCase() === 'parent'
      && !String(integration?.sliceId || '').trim()
      && !String(integration?.sliceBranch || '').trim()
    const failure = error => integrationPrepFailure({
      displayName, dirName, mainDir, cloneUrl, sliceBranch, intBranch, error,
    })
    if (!intBranch || FORBIDDEN_SLICE_BRANCHES.has(intBranch.toLowerCase())) {
      return failure(`integration 分支名称无效：${integration?.integrationBranch || '空'}`)
    }
    if (!isParentRole && (!sliceBranch || FORBIDDEN_SLICE_BRANCHES.has(sliceBranch.toLowerCase()) || sameBranchName(sliceBranch, intBranch))) {
      return failure(`slice 分支名称无效或与 integration/发布分支冲突：${sliceBranch || '空'}`)
    }
    const intWorktreeDir = taskWorktreeDir(dirName, intBranch)
    const sliceWorktreeDir = isParentRole ? '' : taskWorktreeDir(dirName, sliceBranch)
    if (!intWorktreeDir || (!isParentRole && !sliceWorktreeDir)) {
      return failure('无法为 integration/slice 分支生成安全的本地 worktree 路径。')
    }
    const shared = { mainDir, remoteUrl, candidateUrls: params.candidateUrls, username: params.username, token: params.token, platform: params.platform, signal }
    const intPrepared = await prepareTaskWorktree({
      ...shared, repoStatus: status, worktreeDir: intWorktreeDir,
      baseBranch: intBaseBranch, defaultBranch, taskBranch: intBranch,
      mode: 'direct', verifyReuse,
    })
    if (!intPrepared.ready) {
      return {
        ...failure(`准备 integration worktree（${intBranch}）失败：${intPrepared.error}`),
        targetDir: intWorktreeDir, integrationBranch: intBranch,
      }
    }
    if (isParentRole) {
      return {
        name: displayName, path: dirName, targetDir: intPrepared.targetDir,
        repositoryDir: mainDir, cloneUrl, status, mode: 'integration',
        integrationRole: 'parent',
        branch: intBranch, baseBranch: intPrepared.startPoint?.branch || intBaseBranch || defaultBranch || 'origin/master',
        baseRef: intPrepared.startPoint?.ref || intBaseBranch,
        integrationBranch: intBranch, integrationTargetDir: intPrepared.targetDir,
        integrationWorktreeCreated: Boolean(intPrepared.created),
        integrationWorktreeReused: Boolean(intPrepared.reused),
        branchCheckedOut: true, worktree: true,
        worktreeCreated: Boolean(intPrepared.created),
        worktreeReused: Boolean(intPrepared.reused),
        expException: false, error: '',
      }
    }
    return finalizeIntegrationSlice({
      params, shared, intBranch, sliceBranch, sliceWorktreeDir, intPrepared,
    })
  }

  async function finalizeExpPreparation(p) {
    const targetBranch = p.taskBranch || p.repoBranch
    const expPrepared = await prepareExpInPlace({
      mainDir: p.mainDir, repoStatus: p.status, baseBranch: p.taskBranch ? p.repoBranch : '',
      defaultBranch: p.defaultBranch, targetBranch, remoteUrl: p.remoteUrl,
      username: p.username, token: p.token, platform: p.platform,
      mode: p.mode || 'direct', verifyReuse: p.verifyReuse, signal: p.signal,
    })
    const baseFields = {
      name: p.displayName, path: p.dirName, targetDir: p.mainDir, repositoryDir: p.mainDir,
      cloneUrl: p.cloneUrl, worktree: false, expException: true,
      docSyncPolicy: 'self-repo-only', handoffDir: 'handoff/',
    }
    if (!expPrepared.ready) {
      return {
        ...baseFields, status: 'failed', branch: targetBranch,
        baseBranch: p.repoBranch || p.defaultBranch, branchCheckedOut: false,
        error: expPrepared.error || 'exp 仓库准备失败。',
      }
    }
    return {
      ...baseFields, status: p.status, branch: expPrepared.branch || targetBranch,
      baseBranch: expPrepared.startPoint?.branch || p.repoBranch || p.defaultBranch || '',
      baseRef: expPrepared.startPoint?.ref || '', branchCheckedOut: Boolean(targetBranch),
      worktreeCreated: false, worktreeReused: false, error: '',
    }
  }

  async function finalizePrReviewPreparation(p) {
    const reviewPrepared = await preparePrReviewWorktree({
      mainDir: p.mainDir, repoStatus: p.status, dirName: p.dirName, sourceBranch: p.repoBranch,
      remoteUrl: p.remoteUrl, candidateUrls: p.candidateUrls,
      username: p.username, token: p.token, platform: p.platform, signal: p.signal,
    })
    if (!reviewPrepared.ready) {
      return {
        name: p.displayName, path: p.dirName, targetDir: '', repositoryDir: p.mainDir,
        cloneUrl: p.cloneUrl, status: 'failed', branch: p.repoBranch,
        branchCheckedOut: false, worktree: true, readonly: true, error: reviewPrepared.error,
      }
    }
    return {
      name: p.displayName, path: p.dirName, targetDir: reviewPrepared.targetDir,
      repositoryDir: p.mainDir, cloneUrl: p.cloneUrl, status: p.status, branch: p.repoBranch,
      baseRef: reviewPrepared.reviewRef, reviewHead: reviewPrepared.reviewHead || '',
      prActionMode: 'review', branchCheckedOut: true, worktree: true, readonly: true,
      worktreeCreated: Boolean(reviewPrepared.created), worktreeReused: Boolean(reviewPrepared.reused),
      expException: false, error: '',
    }
  }

  async function finalizePrModifyPreparation(p) {
    const prWorktreeDir = taskWorktreeDir(p.dirName, p.repoBranch)
    if (!prWorktreeDir) {
      return {
        name: p.displayName, path: p.dirName, targetDir: '', repositoryDir: p.mainDir,
        cloneUrl: p.cloneUrl, status: 'failed', branch: p.repoBranch,
        branchCheckedOut: false, worktree: true, error: 'PR 分支无法转换为安全的 worktree 目录。',
      }
    }
    const prPrepared = await prepareTaskWorktree({
      mainDir: p.mainDir, repoStatus: p.status, worktreeDir: prWorktreeDir,
      baseBranch: p.repoBranch, defaultBranch: p.defaultBranch, taskBranch: p.repoBranch,
      remoteUrl: p.remoteUrl, candidateUrls: p.candidateUrls,
      username: p.username, token: p.token, platform: p.platform,
      mode: 'pr-modify', verifyReuse: p.verifyReuse, signal: p.signal,
    })
    if (!prPrepared.ready) {
      return {
        name: p.displayName, path: p.dirName, targetDir: prWorktreeDir, repositoryDir: p.mainDir,
        cloneUrl: p.cloneUrl, status: 'failed', branch: p.repoBranch, branchCheckedOut: false,
        worktree: true, error: prPrepared.error || 'PR 修改 worktree 准备失败。',
      }
    }
    return {
      name: p.displayName, path: p.dirName, targetDir: prPrepared.targetDir,
      repositoryDir: p.mainDir, cloneUrl: p.cloneUrl, status: p.status, branch: p.repoBranch,
      prActionMode: 'modify', branchCheckedOut: true, worktree: true, readonly: false,
      worktreeCreated: Boolean(prPrepared.created), worktreeReused: Boolean(prPrepared.reused),
      expException: false, error: '',
    }
  }

  async function finalizeTaskWorktreePreparation(p) {
    const worktreeDir = taskWorktreeDir(p.dirName, p.taskBranch)
    if (!worktreeDir) {
      return {
        name: p.displayName, path: p.dirName, targetDir: '', repositoryDir: p.mainDir,
        cloneUrl: p.cloneUrl, status: 'failed', branch: p.taskBranch,
        baseBranch: p.repoBranch || p.defaultBranch, branchCheckedOut: false, worktree: true,
        error: '任务 ID 无法转换为安全的本地 worktree 目录。',
      }
    }
    const prepared = await prepareTaskWorktree({
      mainDir: p.mainDir, repoStatus: p.status, worktreeDir, baseBranch: p.repoBranch,
      defaultBranch: p.defaultBranch, taskBranch: p.taskBranch, remoteUrl: p.remoteUrl,
      candidateUrls: p.candidateUrls, username: p.username, token: p.token,
      platform: p.platform, mode: p.mode, verifyReuse: p.verifyReuse, signal: p.signal,
    })
    if (!prepared.ready) {
      return {
        name: p.displayName, path: p.dirName, targetDir: worktreeDir, repositoryDir: p.mainDir,
        cloneUrl: p.cloneUrl, status: 'failed', branch: p.taskBranch,
        baseBranch: p.repoBranch || p.defaultBranch, branchCheckedOut: false, worktree: true,
        error: prepared.error || '任务 worktree 准备失败。',
      }
    }
    return {
      name: p.displayName, path: p.dirName, targetDir: prepared.targetDir,
      repositoryDir: p.mainDir, cloneUrl: p.cloneUrl, status: p.status, mode: p.mode || '',
      branch: p.taskBranch,
      baseBranch: (prepared.reused || prepared.branchReused)
        ? (prepared.startPoint?.branch || '')
        : (prepared.startPoint?.branch || p.repoBranch || p.defaultBranch || ''),
      baseRef: prepared.startPoint?.ref || '', branchCheckedOut: true, worktree: true,
      worktreeCreated: Boolean(prepared.created), worktreeReused: Boolean(prepared.reused),
      expException: false, error: '',
    }
  }

  async function finalizeRepositoryPreparation(params) {
    const expFlag = isExpException({
      repo: params.repo, repoPath: params.dirName, targetDir: params.mainDir,
      baseDir: resolvedBaseDir, branch: params.repoBranch,
      worktreeBranch: params.taskBranch || params.integration?.sliceBranch || '',
    })
    if (expFlag) return finalizeExpPreparation(params)
    if (params.mode === 'integration') return finalizeIntegrationPreparation(params)
    if (params.prActionMode === 'review' && params.repoBranch) return finalizePrReviewPreparation(params)
    if (params.prActionMode === 'modify' && params.repoBranch) return finalizePrModifyPreparation(params)
    if (params.taskBranch) return finalizeTaskWorktreePreparation(params)

    const branchResult = params.repoBranch
      ? await checkoutBranch(params.mainDir, params.repoBranch, params.signal, {
          remoteUrl: params.remoteUrl, username: params.username, token: params.token,
          platform: params.platform, checkClean: params.status === 'exists',
        })
      : { checkedOut: false, error: '' }
    return {
      name: params.displayName, path: params.dirName, targetDir: params.mainDir,
      cloneUrl: params.cloneUrl, status: branchResult.error ? 'failed' : params.status,
      branch: params.repoBranch, branchCheckedOut: branchResult.checkedOut, error: branchResult.error,
    }
  }

  async function cloneRepositories({
    repositories = [],
    username = '',
    token = '',
    platform = '',
    branch = '',
    baseBranch = '',
    worktreeBranch = '',
    mode = '',
    integration = null,
    prActionMode = '',
    verifyReuse = null,
    signal,
  } = {}) {
    if (!Array.isArray(repositories) || repositories.length === 0) {
      return { baseDir: resolvedBaseDir, empty: true, results: [] }
    }
    const agentHomeDir = defaultAgentHomeDir(resolvedBaseDir)
    if (agentHomeDir) await fs.mkdir(agentHomeDir, { recursive: true })

    const cleanBranch = sanitizeBranch(branch)
    const cleanWorktreeBranch = sanitizeBranch(worktreeBranch)
    const rawBaseBranch = typeof baseBranch === 'string' ? baseBranch.trim() : ''
    const cleanBaseBranch = normalizeBaseBranch(rawBaseBranch)
    if (rawBaseBranch && !cleanBaseBranch) {
      return {
        baseDir: resolvedBaseDir,
        empty: false,
        results: repositories.map(repo => {
          const dirName = sanitizeRepoRelativePath(repo?.path) || sanitizeDirSegment(repo?.name)
          const displayName = String(repo?.name || dirName || '').trim() || '未知仓库'
          return {
            name: displayName,
            path: dirName,
            targetDir: '',
            cloneUrl: '',
            status: 'failed',
            branch: cleanWorktreeBranch,
            baseBranch: rawBaseBranch,
            branchCheckedOut: false,
            worktree: Boolean(cleanWorktreeBranch),
            error: `基线分支名称无效：${rawBaseBranch}`,
          }
        }),
      }
    }

    await fs.mkdir(resolvedBaseDir, { recursive: true })
    const results = []

    for (const repo of repositories) {
      signal?.throwIfAborted()
      const dirName = sanitizeRepoRelativePath(repo?.path) || sanitizeDirSegment(repo?.name)
      const displayName = String(repo?.name || dirName || '').trim()
      if (!dirName) {
        results.push({
          name: displayName || '未知仓库',
          path: '',
          targetDir: '',
          cloneUrl: '',
          status: 'failed',
          error: '仓库目录名称无效。',
        })
        continue
      }

      const targetDir = path.resolve(resolvedBaseDir, ...dirName.split('/'))
      if (!targetDir.startsWith(`${resolvedBaseDir}${path.sep}`)) {
        results.push({
          name: displayName,
          path: dirName,
          targetDir: '',
          cloneUrl: '',
          status: 'failed',
          error: '仓库目标路径不安全。',
        })
        continue
      }
      const repoBranch = cleanBaseBranch
        || (mode === 'direct' ? '' : normalizeBaseBranch(repo?.branch))
        || cleanBranch
      const defaultBranch = sanitizeBranch(repo?.defaultBranch)

      const httpUrl = isSafeCloneUrl(repo?.httpUrl) ? repo.httpUrl.trim() : ''
      const sshUrl = isSafeCloneUrl(repo?.sshUrl) ? repo.sshUrl.trim() : ''
      const primaryUrl = httpUrl || sshUrl
      if (!primaryUrl) {
        results.push({
          name: displayName,
          path: dirName,
          targetDir,
          cloneUrl: '',
          status: 'failed',
          error: '缺少可用的仓库克隆地址。',
        })
        continue
      }

      const candidateUrls = [httpUrl, sshUrl]
      const preparation = {
        repo,
        displayName,
        dirName,
        mainDir: targetDir,
        candidateUrls,
        repoBranch,
        defaultBranch,
        taskBranch: cleanWorktreeBranch,
        mode,
        integration,
        prActionMode,
        // 多仓库派工：把仓库身份带给复用核对，避免拿 A 仓库的 worktree 路径去比对 B 仓库。
        verifyReuse: typeof verifyReuse === 'function'
          ? payload => verifyReuse({ ...payload, repositoryDir: targetDir, repositoryPath: dirName })
          : verifyReuse,
        username,
        token,
        platform,
        signal,
      }
      const existing = await inspectExistingTarget(targetDir, candidateUrls, signal)
      if (existing.state === 'exists') {
        results.push(await finalizeRepositoryPreparation({
          ...preparation,
          status: 'exists',
          cloneUrl: primaryUrl,
          remoteUrl: existing.originUrl || primaryUrl,
        }))
        continue
      }
      if (existing.state === 'conflict') {
        results.push({
          name: displayName,
          path: dirName,
          targetDir,
          cloneUrl: primaryUrl,
          status: 'failed',
          error: existing.reason,
        })
        continue
      }

      try {
        await fs.mkdir(path.dirname(targetDir), { recursive: true })
        await cloneSingleUrl(primaryUrl, targetDir, username, token, platform, signal)
        results.push(await finalizeRepositoryPreparation({
          ...preparation,
          status: 'cloned',
          cloneUrl: primaryUrl,
          remoteUrl: primaryUrl,
        }))
      } catch (primaryError) {
        if (signal?.aborted || primaryError?.name === 'AbortError') throw primaryError
        if (httpUrl && sshUrl && sshUrl !== primaryUrl) {
          const afterFail = await inspectExistingTarget(targetDir, candidateUrls, signal)
          if (afterFail.state === 'missing' || afterFail.state === 'empty-dir') {
            try {
              await cloneSingleUrl(sshUrl, targetDir, username, token, platform, signal)
              results.push(await finalizeRepositoryPreparation({
                ...preparation,
                status: 'cloned',
                cloneUrl: sshUrl,
                remoteUrl: sshUrl,
              }))
              continue
            } catch (sshError) {
              if (signal?.aborted || sshError?.name === 'AbortError') throw sshError
            }
          }
        }
        results.push({
          name: displayName,
          path: dirName,
          targetDir,
          cloneUrl: primaryUrl,
          status: 'failed',
          error: formatGitError(primaryError, token),
        })
      }
    }

    return {
      baseDir: resolvedBaseDir,
      empty: false,
      results,
    }
  }

  return {
    baseDir: () => resolvedBaseDir,
    getHeadCommit,
    cloneRepositories,
  }
}
