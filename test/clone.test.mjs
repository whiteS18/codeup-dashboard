import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { execFile as execFileCb, execFileSync } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFileCb)
import os from 'node:os'
import path from 'node:path'
import { createCloneService, defaultAgentHomeDir, defaultProjectBaseDir, normalizeBaseBranch } from '../src/clone.js'

test('defaultProjectBaseDir points to <homedir>/project', () => {
  assert.equal(defaultProjectBaseDir(), path.join(os.homedir(), 'project'))
})

test('defaultAgentHomeDir maps the default ~/project base to a sibling agent-home directory', () => {
  assert.equal(defaultAgentHomeDir(), path.join(os.homedir(), 'agent-home'))
  const projectDir = path.join(os.tmpdir(), 'dsh-agent-home-test', 'project')
  assert.equal(defaultAgentHomeDir(projectDir), path.join(os.tmpdir(), 'dsh-agent-home-test', 'agent-home'))
  assert.equal(defaultAgentHomeDir(path.join(os.tmpdir(), 'dsh-agent-home-test', 'custom-work')), '')
})

test('cloneRepositories clones multiple repositories sequentially, passes askpass without leaking token, and skips existing repos', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-test-'))
  const baseDir = path.join(tempRoot, 'project')
  const existingDir = path.join(baseDir, 'repo-existing')
  await mkdir(existingDir, { recursive: true })
  await writeFile(path.join(existingDir, 'README.md'), 'existing')

  const calls = []
  let activeClones = 0
  let maxConcurrentClones = 0

  const execFile = async (cmd, args, options) => {
    assert.equal(cmd, 'git')
    calls.push({ args, env: options?.env })

    if (args[0] === '-C' && args[2] === 'rev-parse') {
      if (args[1] === existingDir) return { stdout: 'true\n', stderr: '' }
      throw new Error('not a git repo')
    }
    if (args[0] === '-C' && args[2] === 'remote') {
      if (args[1] === existingDir) {
        return { stdout: 'https://codeup.aliyun.com/org/repo-existing.git\n', stderr: '' }
      }
      return { stdout: '', stderr: '' }
    }
    if (args.includes('clone')) {
      activeClones += 1
      maxConcurrentClones = Math.max(maxConcurrentClones, activeClones)
      await new Promise(resolve => setTimeout(resolve, 10))
      activeClones -= 1
      assert.equal(JSON.stringify(args).includes('pt-secret-token'), false)
      return { stdout: '', stderr: '' }
    }
    throw new Error(`Unexpected git call: ${args.join(' ')}`)
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const result = await service.cloneRepositories({
      username: 'alice',
      token: 'pt-secret-token',
      repositories: [
        {
          id: '1',
          name: 'repo-existing',
          path: 'repo-existing',
          httpUrl: 'https://codeup.aliyun.com/org/repo-existing.git',
          sshUrl: 'git@codeup.aliyun.com:org/repo-existing.git',
        },
        {
          id: '2',
          name: 'repo-one',
          path: 'repo-one',
          httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
          sshUrl: 'git@codeup.aliyun.com:org/repo-one.git',
        },
        {
          id: '3',
          name: 'repo-two',
          path: 'repo-two',
          httpUrl: 'https://codeup.aliyun.com/org/repo-two.git',
          sshUrl: 'git@codeup.aliyun.com:org/repo-two.git',
        },
      ],
    })

    assert.equal(result.baseDir, baseDir)
    assert.equal(result.empty, false)
    assert.equal(maxConcurrentClones, 1)
    assert.deepEqual(
      result.results.map(item => ({ path: item.path, status: item.status, targetDir: item.targetDir })),
      [
        { path: 'repo-existing', status: 'exists', targetDir: path.join(baseDir, 'repo-existing') },
        { path: 'repo-one', status: 'cloned', targetDir: path.join(baseDir, 'repo-one') },
        { path: 'repo-two', status: 'cloned', targetDir: path.join(baseDir, 'repo-two') },
      ],
    )

    const cloneCalls = calls.filter(call => call.args.includes('clone'))
    assert.equal(cloneCalls.length, 2)
    assert.deepEqual(cloneCalls[0].args, [
      '-c', 'credential.helper=', 'clone', '--',
      'https://codeup.aliyun.com/org/repo-one.git', path.join(baseDir, 'repo-one'),
    ])
    assert.equal(cloneCalls[0].env.GIT_TERMINAL_PROMPT, '0')
    assert.equal(cloneCalls[0].env.DSH_GIT_USERNAME, 'alice')
    assert.equal(cloneCalls[0].env.DSH_GIT_PASSWORD, 'pt-secret-token')
    assert.ok(cloneCalls[0].env.GIT_ASKPASS)
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories rejects unsafe paths/URLs, detects directory conflicts, falls back to SSH, and redacts secrets', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-edge-'))
  const baseDir = path.join(tempRoot, 'project')
  const conflictDir = path.join(baseDir, 'conflict-repo')
  await mkdir(conflictDir, { recursive: true })
  await writeFile(path.join(conflictDir, 'file.txt'), 'occupied')

  const execFile = async (_cmd, args) => {
    if (args[0] === '-C' && args[2] === 'rev-parse') {
      throw new Error('not a git repo')
    }
    if (args.includes('clone')) {
      const url = args[args.indexOf('--') + 1]
      if (url.startsWith('https://codeup.aliyun.com/org/ssh-fallback')) {
        const err = new Error('Authentication failed for pt-secret-token')
        err.stderr = 'remote: Invalid credentials pt-secret-token'
        throw err
      }
      if (url.startsWith('git@codeup.aliyun.com:org/ssh-fallback')) {
        return { stdout: '', stderr: '' }
      }
      const err = new Error('fatal: failed with pt-secret-token')
      err.stderr = 'fatal: could not read from remote pt-secret-token'
      throw err
    }
    throw new Error(`Unexpected git call: ${args.join(' ')}`)
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const result = await service.cloneRepositories({
      username: 'alice',
      token: 'pt-secret-token',
      repositories: [
        { name: 'evil', path: '../evil', httpUrl: 'https://codeup.aliyun.com/org/evil.git' },
        { name: 'bad-url', path: 'bad-url', httpUrl: '--upload-pack=evil' },
        { name: 'conflict-repo', path: 'conflict-repo', httpUrl: 'https://codeup.aliyun.com/org/conflict-repo.git' },
        {
          name: 'ssh-fallback',
          path: 'ssh-fallback',
          httpUrl: 'https://codeup.aliyun.com/org/ssh-fallback.git',
          sshUrl: 'git@codeup.aliyun.com:org/ssh-fallback.git',
        },
        {
          name: 'always-fail',
          path: 'always-fail',
          httpUrl: 'https://codeup.aliyun.com/org/always-fail.git',
        },
      ],
    })

    assert.equal(result.results[0].status, 'failed')
    assert.equal(result.results[1].status, 'failed')
    assert.equal(result.results[2].status, 'failed')
    assert.ok(result.results[2].error.includes('已存在'))
    assert.equal(result.results[3].status, 'cloned')
    assert.equal(result.results[3].cloneUrl, 'git@codeup.aliyun.com:org/ssh-fallback.git')
    assert.equal(result.results[4].status, 'failed')
    assert.equal(result.results[4].error.includes('pt-secret-token'), false)
    assert.ok(result.results[4].error.includes('[redacted]'))
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories supplies askpass credentials for GitHub HTTPS repos and isolates platform tokens by host', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-gh-'))
  const baseDir = path.join(tempRoot, 'project')
  const calls = []

  const execFile = async (cmd, args, options) => {
    assert.equal(cmd, 'git')
    calls.push({ args, env: options?.env })
    if (args.includes('clone')) {
      return { stdout: '', stderr: '' }
    }
    throw new Error(`Unexpected git call: ${args.join(' ')}`)
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const result = await service.cloneRepositories({
      username: '',
      token: 'ghp-secret-token',
      platform: 'github',
      repositories: [
        {
          id: '1',
          name: 'demo',
          path: 'demo',
          httpUrl: 'https://github.com/octocat/demo.git',
          sshUrl: 'git@github.com:octocat/demo.git',
        },
        {
          id: '2',
          name: 'foreign',
          path: 'foreign',
          httpUrl: 'https://codeup.aliyun.com/org/foreign.git',
        },
      ],
    })

    assert.equal(result.results.length, 2)
    assert.equal(result.results[0].status, 'cloned')
    assert.equal(result.results[1].status, 'cloned')

    // GitHub repo gets askpass with x-access-token fallback and token
    assert.equal(calls[0].env.DSH_GIT_USERNAME, 'x-access-token')
    assert.equal(calls[0].env.DSH_GIT_PASSWORD, 'ghp-secret-token')
    assert.ok(calls[0].env.GIT_ASKPASS)

    // Non-GitHub host must NOT receive the GitHub token when platform === 'github'
    assert.equal(calls[1].env.DSH_GIT_PASSWORD, undefined)
    assert.equal(calls[1].env.GIT_ASKPASS, undefined)
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories checks out the requested branch for fresh clones and existing repos', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-branch-'))
  const baseDir = path.join(tempRoot, 'project')
  const existingDir = path.join(baseDir, 'repo-existing')
  await mkdir(existingDir, { recursive: true })

  const checkouts = []
  const execFile = async (_cmd, args) => {
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'rev-parse') {
        if (args[1] === existingDir) return { stdout: 'true\n', stderr: '' }
        throw new Error('not a git repo')
      }
      if (sub === 'remote') {
        return { stdout: 'https://github.com/octocat/repo-existing.git\n', stderr: '' }
      }
      if (sub === 'status') return { stdout: '', stderr: '' }
      if (sub === 'fetch') return { stdout: '', stderr: '' }
      if (sub === 'checkout') {
        checkouts.push(args.slice(3))
        return { stdout: '', stderr: '' }
      }
    }
    if (args.includes('clone')) return { stdout: '', stderr: '' }
    throw new Error(`Unexpected git call: ${args.join(' ')}`)
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const result = await service.cloneRepositories({
      platform: 'github',
      branch: 'feat/prs',
      repositories: [
        {
          name: 'repo-existing',
          path: 'repo-existing',
          httpUrl: 'https://github.com/octocat/repo-existing.git',
        },
        {
          name: 'repo-new',
          path: 'repo-new',
          httpUrl: 'https://github.com/octocat/repo-new.git',
          branch: 'feat/repo-new',
        },
      ],
    })

    assert.equal(result.results[0].status, 'exists')
    assert.equal(result.results[0].branch, 'feat/prs')
    assert.equal(result.results[0].branchCheckedOut, true)
    assert.equal(result.results[0].error, '')
    assert.equal(result.results[1].status, 'cloned')
    assert.equal(result.results[1].branch, 'feat/repo-new')
    assert.equal(result.results[1].branchCheckedOut, true)
    assert.deepEqual(checkouts, [
      ['feat/prs'],
      ['feat/repo-new'],
    ])
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories ignores unsafe branch names', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-badbranch-'))
  const baseDir = path.join(tempRoot, 'project')
  const calls = []
  const execFile = async (_cmd, args) => {
    calls.push(args)
    if (args.includes('clone')) return { stdout: '', stderr: '' }
    throw new Error(`Unexpected git call: ${args.join(' ')}`)
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const result = await service.cloneRepositories({
      branch: '---upload-pack=evil',
      repositories: [
        {
          name: 'repo-one',
          path: 'repo-one',
          httpUrl: 'https://github.com/octocat/repo-one.git',
        },
      ],
    })

    assert.equal(result.results[0].status, 'cloned')
    assert.equal(result.results[0].branch, '')
    assert.equal(result.results[0].branchCheckedOut, false)
    assert.equal(calls.some(args => args.includes('checkout') || args.includes('fetch')), false)
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories creates a task worktree from the associated branch', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-worktree-'))
  const baseDir = path.join(tempRoot, 'project')
  const mainDir = path.join(baseDir, 'repo-one')
  const worktreeDir = path.join(baseDir, 'worktrees', 'repo-one', 'feat-TASK-123')
  const worktreeAdds = []

  const execFile = async (_cmd, args) => {
    if (args.includes('clone')) return { stdout: '', stderr: '' }
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'fetch') return { stdout: '', stderr: '' }
      if (sub === 'show-ref') {
        if (args.at(-1) === 'refs/remotes/origin/feature/base') return { stdout: '', stderr: '' }
        throw new Error('missing ref')
      }
      if (sub === 'worktree' && args[3] === 'prune') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'list') {
        return { stdout: ['worktree ' + mainDir, 'HEAD abc123', 'branch refs/heads/main', ''].join(String.fromCharCode(10)), stderr: '' }
      }
      if (sub === 'worktree' && args[3] === 'add') {
        worktreeAdds.push(args)
        return { stdout: '', stderr: '' }
      }
    }
    throw new Error('Unexpected git call: ' + args.join(' '))
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const result = await service.cloneRepositories({
      platform: 'codeup',
      worktreeBranch: 'feat/TASK-123',
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
        branch: 'feature/base',
        defaultBranch: 'main',
      }],
    })

    assert.equal(result.results[0].status, 'cloned')
    assert.equal(result.results[0].targetDir, worktreeDir)
    assert.equal(result.results[0].repositoryDir, mainDir)
    assert.equal(result.results[0].branch, 'feat/TASK-123')
    assert.equal(result.results[0].baseBranch, 'feature/base')
    assert.equal(result.results[0].baseRef, 'origin/feature/base')
    assert.equal(result.results[0].branchCheckedOut, true)
    assert.equal(result.results[0].worktree, true)
    assert.equal(result.results[0].worktreeCreated, true)
    assert.equal(result.results[0].worktreeReused, false)
    assert.deepEqual(worktreeAdds, [[
      '-C', mainDir, 'worktree', 'add', '-b', 'feat/TASK-123', '--', worktreeDir, 'origin/feature/base',
    ]])
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories reuses the registered task worktree on repeated start or continue', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-worktree-reuse-'))
  const baseDir = path.join(tempRoot, 'project')
  const mainDir = path.join(baseDir, 'repo-one')
  const worktreeDir = path.join(baseDir, 'worktrees', 'repo-one', 'feat-TASK-123')
  await mkdir(mainDir, { recursive: true })
  await mkdir(worktreeDir, { recursive: true })
  const calls = []

  const execFile = async (_cmd, args) => {
    calls.push(args)
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'rev-parse') return { stdout: 'true\n', stderr: '' }
      if (sub === 'remote') return { stdout: 'https://codeup.aliyun.com/org/repo-one.git\n', stderr: '' }
      if (sub === 'status') return { stdout: '', stderr: '' }
      if (sub === 'fetch') return { stdout: '', stderr: '' }
      if (sub === 'show-ref') {
        if (args.at(-1) === 'refs/remotes/origin/feature/base') return { stdout: '', stderr: '' }
        throw new Error('missing ref')
      }
      if (sub === 'worktree' && args[3] === 'prune') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'list') {
        return {
          stdout: [
            'worktree ' + mainDir,
            'HEAD abc123',
            'branch refs/heads/main',
            '',
            'worktree ' + worktreeDir,
            'HEAD def456',
            'branch refs/heads/feat/TASK-123',
            '',
          ].join('\n'),
          stderr: '',
        }
      }
    }
    throw new Error('Unexpected git call: ' + args.join(' '))
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const result = await service.cloneRepositories({
      platform: 'codeup',
      worktreeBranch: 'feat/TASK-123',
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
        branch: 'feature/base',
      }],
    })

    assert.equal(result.results[0].status, 'exists')
    assert.equal(result.results[0].targetDir, worktreeDir)
    assert.equal(result.results[0].worktreeReused, true)
    assert.equal(result.results[0].worktreeCreated, false)
    assert.equal(result.results[0].branchCheckedOut, true)
    assert.equal(calls.some(args => args[2] === 'worktree' && args[3] === 'add'), false)
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories reuses an existing task branch without resetting it', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-worktree-existing-branch-'))
  const baseDir = path.join(tempRoot, 'project')
  const mainDir = path.join(baseDir, 'repo-one')
  const worktreeDir = path.join(baseDir, 'worktrees', 'repo-one', 'feat-TASK-123')
  await mkdir(mainDir, { recursive: true })
  const worktreeAdds = []

  const execFile = async (_cmd, args) => {
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'rev-parse') return { stdout: 'true\n', stderr: '' }
      if (sub === 'remote') return { stdout: 'https://codeup.aliyun.com/org/repo-one.git\n', stderr: '' }
      if (sub === 'status') return { stdout: '', stderr: '' }
      if (sub === 'fetch') return { stdout: '', stderr: '' }
      if (sub === 'show-ref') {
        if (args.at(-1) === 'refs/heads/feat/TASK-123') return { stdout: '', stderr: '' }
        throw new Error('missing ref')
      }
      if (sub === 'worktree' && args[3] === 'prune') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'list') {
        return { stdout: ['worktree ' + mainDir, 'HEAD abc123', 'branch refs/heads/main', ''].join(String.fromCharCode(10)), stderr: '' }
      }
      if (sub === 'worktree' && args[3] === 'add') {
        worktreeAdds.push(args)
        return { stdout: '', stderr: '' }
      }
    }
    throw new Error('Unexpected git call: ' + args.join(' '))
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const result = await service.cloneRepositories({
      platform: 'codeup',
      worktreeBranch: 'feat/TASK-123',
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
        branch: 'feature/base',
      }],
    })

    assert.equal(result.results[0].status, 'exists')
    assert.equal(result.results[0].worktreeCreated, true)
    assert.deepEqual(worktreeAdds, [[
      '-C', mainDir, 'worktree', 'add', '--', worktreeDir, 'feat/TASK-123',
    ]])
    assert.equal(worktreeAdds[0].includes('-b'), false)
    assert.equal(worktreeAdds[0].includes('origin/feature/base'), false)
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories falls back to the repository default branch and encodes composite task IDs', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-worktree-default-'))
  const baseDir = path.join(tempRoot, 'project')
  const mainDir = path.join(baseDir, 'demo')
  const taskBranch = 'octocat/demo#42'
  const worktreeDir = path.join(baseDir, 'worktrees', 'demo', 'octocat-demo%2342')
  const worktreeAdds = []

  const execFile = async (_cmd, args) => {
    if (args.includes('clone')) return { stdout: '', stderr: '' }
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'fetch') return { stdout: '', stderr: '' }
      if (sub === 'show-ref') {
        if (args.at(-1) === 'refs/remotes/origin/main') return { stdout: '', stderr: '' }
        throw new Error('missing ref')
      }
      if (sub === 'worktree' && args[3] === 'prune') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'list') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'add') {
        worktreeAdds.push(args)
        return { stdout: '', stderr: '' }
      }
    }
    throw new Error('Unexpected git call: ' + args.join(' '))
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const result = await service.cloneRepositories({
      platform: 'github',
      worktreeBranch: taskBranch,
      repositories: [{
        name: 'demo',
        path: 'demo',
        httpUrl: 'https://github.com/octocat/demo.git',
        defaultBranch: 'main',
      }],
    })

    assert.equal(result.results[0].status, 'cloned')
    assert.equal(result.results[0].targetDir, worktreeDir)
    assert.equal(result.results[0].branch, taskBranch)
    assert.equal(result.results[0].baseBranch, 'main')
    assert.deepEqual(worktreeAdds, [[
      '-C', mainDir, 'worktree', 'add', '-b', taskBranch, '--', worktreeDir, 'origin/main',
    ]])
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories fails clearly when the task branch is checked out in the main clone', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-worktree-main-branch-'))
  const baseDir = path.join(tempRoot, 'project')
  const mainDir = path.join(baseDir, 'repo-one')
  await mkdir(path.join(mainDir, '.git'), { recursive: true })
  await writeFile(path.join(mainDir, '.git', 'HEAD'), 'ref: refs/heads/feat/TASK-123\n')
  await writeFile(path.join(mainDir, '.git', 'config'), '[remote "origin"]\nurl = https://codeup.aliyun.com/org/repo-one.git\n')

  const execFile = async (_cmd, args) => {
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'fetch') return { stdout: '', stderr: '' }
      if (sub === 'rev-parse') return { stdout: 'true\n', stderr: '' }
      if (sub === 'remote') return { stdout: 'https://codeup.aliyun.com/org/repo-one.git\n', stderr: '' }
      if (sub === 'status') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'prune') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'list') {
        return { stdout: `worktree ${mainDir}\nbranch refs/heads/feat/TASK-123\n\n`, stderr: '' }
      }
      if (sub === 'worktree' && args[3] === 'add') throw new Error('must not add another worktree')
    }
    throw new Error('Unexpected git call: ' + args.join(' '))
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const result = await service.cloneRepositories({
      platform: 'codeup',
      worktreeBranch: 'feat/TASK-123',
      repositories: [{ name: 'repo-one', path: 'repo-one', httpUrl: 'https://codeup.aliyun.com/org/repo-one.git' }],
    })
    assert.equal(result.results[0].status, 'failed')
    assert.match(result.results[0].error, /主仓库目录占用/)
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories resumes an existing remote task branch before using the associated base', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-worktree-remote-task-'))
  const baseDir = path.join(tempRoot, 'project')
  const mainDir = path.join(baseDir, 'repo-one')
  const worktreeDir = path.join(baseDir, 'worktrees', 'repo-one', 'bug-TASK-123')
  const worktreeAdds = []

  const execFile = async (_cmd, args) => {
    if (args.includes('clone')) return { stdout: '', stderr: '' }
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'fetch') return { stdout: '', stderr: '' }
      if (sub === 'show-ref') {
        if (args.at(-1) === 'refs/remotes/origin/bug/TASK-123') return { stdout: '', stderr: '' }
        throw new Error('missing ref')
      }
      if (sub === 'worktree' && args[3] === 'prune') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'list') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'add') {
        worktreeAdds.push(args)
        return { stdout: '', stderr: '' }
      }
    }
    throw new Error('Unexpected git call: ' + args.join(' '))
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const result = await service.cloneRepositories({
      platform: 'codeup',
      worktreeBranch: 'bug/TASK-123',
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
        branch: 'feature/base',
      }],
    })

    assert.equal(result.results[0].status, 'cloned')
    assert.equal(result.results[0].worktreeCreated, true)
    assert.deepEqual(worktreeAdds, [[
      '-C', mainDir, 'worktree', 'add', '-b', 'bug/TASK-123', '--', worktreeDir, 'origin/bug/TASK-123',
    ]])
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories fails instead of using another branch when the associated base branch is missing', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-worktree-missing-base-'))
  const baseDir = path.join(tempRoot, 'project')
  const calls = []

  const execFile = async (_cmd, args) => {
    calls.push(args)
    if (args.includes('clone')) return { stdout: '', stderr: '' }
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'fetch') return { stdout: '', stderr: '' }
      if (sub === 'show-ref') throw new Error('missing ref')
      if (sub === 'worktree' && args[3] === 'prune') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'list') return { stdout: '', stderr: '' }
    }
    throw new Error('Unexpected git call: ' + args.join(' '))
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const result = await service.cloneRepositories({
      platform: 'codeup',
      worktreeBranch: 'TASK-404',
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
        branch: 'feature/missing',
      }],
    })

    assert.equal(result.results[0].status, 'failed')
    assert.equal(result.results[0].branch, 'TASK-404')
    assert.equal(result.results[0].branchCheckedOut, false)
    assert.ok(result.results[0].error.includes('feature/missing'))
    assert.equal(calls.some(args => args[2] === 'worktree' && args[3] === 'add'), false)
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('normalizeBaseBranch normalizes origin/ prefixes and rejects invalid git refs', () => {
  assert.equal(normalizeBaseBranch(''), '')
  assert.equal(normalizeBaseBranch('   '), '')
  assert.equal(normalizeBaseBranch('feat/integration-1'), 'feat/integration-1')
  assert.equal(normalizeBaseBranch('  origin/feat/integration-1  '), 'feat/integration-1')
  assert.equal(normalizeBaseBranch('refs/remotes/origin/feat/integration-1'), 'feat/integration-1')
  assert.equal(normalizeBaseBranch('refs/heads/feat/integration-1'), 'feat/integration-1')
  assert.equal(normalizeBaseBranch('origin/'), '')
  assert.equal(normalizeBaseBranch('--upload-pack=evil'), '')
  assert.equal(normalizeBaseBranch('-bad'), '')
  assert.equal(normalizeBaseBranch('feat/a..b'), '')
  assert.equal(normalizeBaseBranch('feat/a b'), '')
  assert.equal(normalizeBaseBranch('feat/@{0}'), '')
})

test('cloneRepositories supports explicit baseBranch from remote origin/ or local branch', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-explicit-base-'))
  const baseDir = path.join(tempRoot, 'project')
  const mainDir = path.join(baseDir, 'repo-one')
  const remoteWorktreeDir = path.join(baseDir, 'worktrees', 'repo-one', 'feat-TASK-101')
  const localWorktreeDir = path.join(baseDir, 'worktrees', 'repo-one', 'feat-TASK-102')
  const worktreeAdds = []
  const existingRefs = new Set([
    'refs/remotes/origin/feat/integration-remote',
    'refs/heads/feat/integration-local',
    'refs/remotes/origin/master',
  ])

  const execFile = async (_cmd, args) => {
    if (args.includes('clone')) return { stdout: '', stderr: '' }
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'fetch') return { stdout: '', stderr: '' }
      if (sub === 'show-ref') {
        if (existingRefs.has(args.at(-1))) return { stdout: '', stderr: '' }
        throw new Error('missing ref')
      }
      if (sub === 'worktree' && args[3] === 'prune') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'list') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'add') {
        worktreeAdds.push(args)
        return { stdout: '', stderr: '' }
      }
    }
    throw new Error('Unexpected git call: ' + args.join(' '))
  }

  try {
    const service = createCloneService({ execFile, baseDir })

    // Remote ref with explicit origin/ prefix overrides repo.branch
    const remoteRes = await service.cloneRepositories({
      platform: 'codeup',
      baseBranch: 'origin/feat/integration-remote',
      worktreeBranch: 'feat/TASK-101',
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
        branch: 'stale-associated-branch',
        defaultBranch: 'master',
      }],
    })
    assert.equal(remoteRes.results[0].status, 'cloned')
    assert.equal(remoteRes.results[0].baseBranch, 'feat/integration-remote')
    assert.equal(remoteRes.results[0].baseRef, 'origin/feat/integration-remote')
    assert.equal(remoteRes.results[0].targetDir, remoteWorktreeDir)

    // Local-only integration branch
    const localRes = await service.cloneRepositories({
      platform: 'codeup',
      baseBranch: 'feat/integration-local',
      worktreeBranch: 'feat/TASK-102',
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
        defaultBranch: 'master',
      }],
    })
    assert.equal(localRes.results[0].status, 'cloned')
    assert.equal(localRes.results[0].baseBranch, 'feat/integration-local')
    assert.equal(localRes.results[0].baseRef, 'feat/integration-local')
    assert.equal(localRes.results[0].targetDir, localWorktreeDir)

    assert.deepEqual(worktreeAdds, [
      ['-C', mainDir, 'worktree', 'add', '-b', 'feat/TASK-101', '--', remoteWorktreeDir, 'origin/feat/integration-remote'],
      ['-C', mainDir, 'worktree', 'add', '-b', 'feat/TASK-102', '--', localWorktreeDir, 'feat/integration-local'],
    ])
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories fails without falling back to master when explicit baseBranch is missing or invalid', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-missing-explicit-base-'))
  const baseDir = path.join(tempRoot, 'project')
  const calls = []

  const execFile = async (_cmd, args) => {
    calls.push(args)
    if (args.includes('clone')) return { stdout: '', stderr: '' }
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'fetch') return { stdout: '', stderr: '' }
      if (sub === 'show-ref') {
        if (args.at(-1) === 'refs/remotes/origin/master') return { stdout: '', stderr: '' }
        throw new Error('missing ref')
      }
      if (sub === 'worktree' && args[3] === 'prune') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'list') return { stdout: '', stderr: '' }
    }
    throw new Error('Unexpected git call: ' + args.join(' '))
  }

  try {
    const service = createCloneService({ execFile, baseDir })

    const missingRes = await service.cloneRepositories({
      platform: 'codeup',
      baseBranch: 'origin/feat/does-not-exist',
      worktreeBranch: 'feat/TASK-405',
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
        defaultBranch: 'master',
      }],
    })
    assert.equal(missingRes.results[0].status, 'failed')
    assert.equal(missingRes.results[0].branchCheckedOut, false)
    assert.ok(missingRes.results[0].error.includes('feat/does-not-exist'))
    assert.equal(calls.some(args => args[2] === 'worktree' && args[3] === 'add'), false)

    const callCountBeforeInvalid = calls.length
    const invalidRes = await service.cloneRepositories({
      platform: 'codeup',
      baseBranch: '--upload-pack=evil',
      worktreeBranch: 'feat/TASK-406',
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
        defaultBranch: 'master',
      }],
    })
    assert.equal(invalidRes.results[0].status, 'failed')
    assert.match(invalidRes.results[0].error, /基线分支名称无效/)
    assert.equal(calls.length, callCountBeforeInvalid)
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories prioritizes reusing existing worktree, local task branch, or remote task branch even when explicit baseBranch is passed', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-reuse-with-base-'))
  const baseDir = path.join(tempRoot, 'project')
  const mainDir = path.join(baseDir, 'repo-one')
  const reusedWorktreeDir = path.join(baseDir, 'worktrees', 'repo-one', 'feat-TASK-700')
  const localBranchWorktreeDir = path.join(baseDir, 'worktrees', 'repo-one', 'feat-TASK-701')
  const remoteBranchWorktreeDir = path.join(baseDir, 'worktrees', 'repo-one', 'feat-TASK-702')
  await mkdir(mainDir, { recursive: true })
  await mkdir(reusedWorktreeDir, { recursive: true })

  const worktreeAdds = []
  const execFile = async (_cmd, args) => {
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'rev-parse') return { stdout: 'true\n', stderr: '' }
      if (sub === 'remote') return { stdout: 'https://codeup.aliyun.com/org/repo-one.git\n', stderr: '' }
      if (sub === 'status') return { stdout: '', stderr: '' }
      if (sub === 'fetch') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'prune') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'list') {
        return {
          stdout: [
            `worktree ${mainDir}`,
            'HEAD aaa111',
            'branch refs/heads/master',
            '',
            `worktree ${reusedWorktreeDir}`,
            'HEAD bbb222',
            'branch refs/heads/feat/TASK-700',
            '',
          ].join('\n'),
          stderr: '',
        }
      }
      if (sub === 'show-ref') {
        const ref = args.at(-1)
        if (ref === 'refs/heads/feat/TASK-701' || ref === 'refs/remotes/origin/feat/TASK-702') {
          return { stdout: '', stderr: '' }
        }
        throw new Error('missing ref')
      }
      if (sub === 'worktree' && args[3] === 'add') {
        worktreeAdds.push(args)
        return { stdout: '', stderr: '' }
      }
    }
    throw new Error('Unexpected git call: ' + args.join(' '))
  }

  try {
    const service = createCloneService({ execFile, baseDir })

    // 1. Existing registered worktree is reused directly, even if caller passes a non-existent baseBranch
    const reusedWt = await service.cloneRepositories({
      platform: 'codeup',
      baseBranch: 'feat/does-not-exist',
      worktreeBranch: 'feat/TASK-700',
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
        defaultBranch: 'master',
      }],
    })
    assert.equal(reusedWt.results[0].status, 'exists')
    assert.equal(reusedWt.results[0].targetDir, reusedWorktreeDir)
    assert.equal(reusedWt.results[0].worktreeReused, true)
    assert.equal(reusedWt.results[0].worktreeCreated, false)
    assert.equal(reusedWt.results[0].baseBranch, '')
    assert.equal(worktreeAdds.length, 0)

    // 2. Existing local task branch is checked out into worktree without recreating or failing on baseBranch
    const reusedLocal = await service.cloneRepositories({
      platform: 'codeup',
      baseBranch: 'feat/does-not-exist',
      worktreeBranch: 'feat/TASK-701',
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
        defaultBranch: 'master',
      }],
    })
    assert.equal(reusedLocal.results[0].status, 'exists')
    assert.equal(reusedLocal.results[0].targetDir, localBranchWorktreeDir)
    assert.equal(reusedLocal.results[0].worktreeCreated, true)
    assert.equal(reusedLocal.results[0].baseBranch, '')

    // 3. Existing remote task branch is resumed without failing on baseBranch
    const reusedRemote = await service.cloneRepositories({
      platform: 'codeup',
      baseBranch: 'feat/does-not-exist',
      worktreeBranch: 'feat/TASK-702',
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
        defaultBranch: 'master',
      }],
    })
    assert.equal(reusedRemote.results[0].status, 'exists')
    assert.equal(reusedRemote.results[0].targetDir, remoteBranchWorktreeDir)
    assert.equal(reusedRemote.results[0].worktreeCreated, true)
    assert.equal(reusedRemote.results[0].baseBranch, '')

    assert.deepEqual(worktreeAdds, [
      ['-C', mainDir, 'worktree', 'add', '--', localBranchWorktreeDir, 'feat/TASK-701'],
      ['-C', mainDir, 'worktree', 'add', '-b', 'feat/TASK-702', '--', remoteBranchWorktreeDir, 'origin/feat/TASK-702'],
    ])
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories stops and reports on git fetch failure without creating from stale refs and redacts secrets', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-fetch-fail-'))
  const baseDir = path.join(tempRoot, 'project')
  const mainDir = path.join(baseDir, 'repo-one')
  await mkdir(mainDir, { recursive: true })
  const calls = []

  const execFile = async (_cmd, args) => {
    calls.push(args)
    if (args.includes('fetch')) {
      const err = new Error('fatal: unable to access origin with pt-secret-fetch')
      err.stderr = 'fatal: network timeout pt-secret-fetch'
      throw err
    }
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'rev-parse') return { stdout: 'true\n', stderr: '' }
      if (sub === 'remote') return { stdout: 'https://codeup.aliyun.com/org/repo-one.git\n', stderr: '' }
      if (sub === 'status') return { stdout: '', stderr: '' }
    }
    throw new Error('Unexpected git call: ' + args.join(' '))
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const res = await service.cloneRepositories({
      platform: 'codeup',
      token: 'pt-secret-fetch',
      mode: 'direct',
      worktreeBranch: 'feat/TASK-FETCH-FAIL',
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
        defaultBranch: 'master',
      }],
    })
    assert.equal(res.results[0].status, 'failed')
    assert.match(res.results[0].error, /git fetch origin 失败/)
    assert.equal(res.results[0].error.includes('pt-secret-fetch'), false)
    assert.equal(res.results[0].error.includes('[redacted]'), true)
    assert.equal(calls.some(a => a[2] === 'worktree' && a[3] === 'add'), false)
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories stops and reports when main repo or reused worktree has uncommitted changes', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-dirty-'))
  const baseDir = path.join(tempRoot, 'project')
  const mainDir = path.join(baseDir, 'repo-one')
  const wtDir = path.join(baseDir, 'worktrees', 'repo-one', 'feat-TASK-DIRTY')
  await mkdir(mainDir, { recursive: true })
  await mkdir(wtDir, { recursive: true })

  let dirtyTarget = mainDir
  const execFile = async (_cmd, args) => {
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'rev-parse') return { stdout: 'true\n', stderr: '' }
      if (sub === 'remote') return { stdout: 'https://codeup.aliyun.com/org/repo-one.git\n', stderr: '' }
      if (sub === 'status') {
        return { stdout: args[1] === dirtyTarget ? ' M src/app.js\n' : '', stderr: '' }
      }
      if (sub === 'fetch') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'prune') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'list') {
        return {
          stdout: `worktree ${mainDir}\nHEAD aaa\nbranch refs/heads/master\n\nworktree ${wtDir}\nHEAD bbb\nbranch refs/heads/feat/TASK-DIRTY\n\n`,
          stderr: '',
        }
      }
    }
    throw new Error('Unexpected git call: ' + args.join(' '))
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const mainDirty = await service.cloneRepositories({
      platform: 'codeup',
      mode: 'direct',
      worktreeBranch: 'feat/TASK-DIRTY',
      repositories: [{ name: 'repo-one', path: 'repo-one', httpUrl: 'https://codeup.aliyun.com/org/repo-one.git' }],
    })
    assert.equal(mainDirty.results[0].status, 'failed')
    assert.match(mainDirty.results[0].error, /主仓库目录.*存在未提交的本地改动/)

    dirtyTarget = wtDir
    const wtDirty = await service.cloneRepositories({
      platform: 'codeup',
      mode: 'direct',
      worktreeBranch: 'feat/TASK-DIRTY',
      repositories: [{ name: 'repo-one', path: 'repo-one', httpUrl: 'https://codeup.aliyun.com/org/repo-one.git' }],
    })
    assert.equal(wtDirty.results[0].status, 'failed')
    assert.match(wtDirty.results[0].error, /已有任务 worktree.*存在未提交的本地改动/)
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories invokes verifyReuse and blocks blind reuse on order mismatch', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-reuse-mismatch-'))
  const baseDir = path.join(tempRoot, 'project')
  const mainDir = path.join(baseDir, 'repo-one')
  const wtDir = path.join(baseDir, 'worktrees', 'repo-one', 'feat-TASK-900')
  await mkdir(mainDir, { recursive: true })
  await mkdir(wtDir, { recursive: true })

  const execFile = async (_cmd, args) => {
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'rev-parse') return { stdout: 'true\n', stderr: '' }
      if (sub === 'remote') return { stdout: 'https://codeup.aliyun.com/org/repo-one.git\n', stderr: '' }
      if (sub === 'status') return { stdout: '', stderr: '' }
      if (sub === 'fetch') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'prune') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'list') {
        return {
          stdout: `worktree ${mainDir}\nHEAD aaa\nbranch refs/heads/master\n\nworktree ${wtDir}\nHEAD bbb\nbranch refs/heads/feat/TASK-900\n\n`,
          stderr: '',
        }
      }
    }
    throw new Error('Unexpected git call: ' + args.join(' '))
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const res = await service.cloneRepositories({
      platform: 'codeup',
      mode: 'direct',
      worktreeBranch: 'feat/TASK-900',
      verifyReuse: ({ worktreeDir, branch }) => ({
        ok: false,
        reason: `派工单与已有 worktree(${worktreeDir}, ${branch})基线不一致`,
      }),
      repositories: [{ name: 'repo-one', path: 'repo-one', httpUrl: 'https://codeup.aliyun.com/org/repo-one.git' }],
    })
    assert.equal(res.results[0].status, 'failed')
    assert.match(res.results[0].error, /派工单与已有 worktree.*基线不一致/)
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories in direct mode defaults new worktree to latest origin/master', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-direct-master-'))
  const baseDir = path.join(tempRoot, 'project')
  const mainDir = path.join(baseDir, 'repo-one')
  const wtDir = path.join(baseDir, 'worktrees', 'repo-one', 'feat-TASK-DIRECT')
  const worktreeAdds = []

  const execFile = async (_cmd, args) => {
    if (args.includes('clone')) return { stdout: '', stderr: '' }
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'fetch') return { stdout: '', stderr: '' }
      if (sub === 'show-ref') {
        if (args.at(-1) === 'refs/remotes/origin/master') return { stdout: '', stderr: '' }
        throw new Error('missing ref')
      }
      if (sub === 'worktree' && args[3] === 'prune') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'list') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'add') {
        worktreeAdds.push(args)
        return { stdout: '', stderr: '' }
      }
    }
    throw new Error('Unexpected git call: ' + args.join(' '))
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const res = await service.cloneRepositories({
      platform: 'codeup',
      mode: 'direct',
      worktreeBranch: 'feat/TASK-DIRECT',
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
      }],
    })
    assert.equal(res.results[0].status, 'cloned')
    assert.equal(res.results[0].mode, 'direct')
    assert.equal(res.results[0].baseBranch, 'master')
    assert.equal(res.results[0].baseRef, 'origin/master')
    assert.deepEqual(worktreeAdds, [
      ['-C', mainDir, 'worktree', 'add', '-b', 'feat/TASK-DIRECT', '--', wtDir, 'origin/master'],
    ])
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories in integration mode prepares both integration and slice worktrees without executing merge and blocks release branch slice', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-integration-'))
  const baseDir = path.join(tempRoot, 'project')
  const mainDir = path.join(baseDir, 'repo-one')
  const intDir = path.join(baseDir, 'worktrees', 'repo-one', 'feat-order-v3-integration')
  const sliceDir = path.join(baseDir, 'worktrees', 'repo-one', 'feat-order-v3-s1')
  const calls = []
  const createdRefs = new Set(['refs/remotes/origin/master'])

  const execFile = async (_cmd, args) => {
    calls.push(args)
    if (args.includes('merge')) throw new Error('dashboard must never execute git merge')
    if (args.includes('clone')) return { stdout: '', stderr: '' }
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'fetch') return { stdout: '', stderr: '' }
      if (sub === 'show-ref') {
        if (createdRefs.has(args.at(-1))) return { stdout: '', stderr: '' }
        throw new Error('missing ref')
      }
      if (sub === 'worktree' && args[3] === 'prune') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'list') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'add') {
        if (args[4] === '-b') createdRefs.add(`refs/heads/${args[5]}`)
        return { stdout: '', stderr: '' }
      }
    }
    throw new Error('Unexpected git call: ' + args.join(' '))
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const res = await service.cloneRepositories({
      platform: 'codeup',
      mode: 'integration',
      worktreeBranch: 'feat/order-v3-s1',
      integration: {
        featureSlug: 'order-v3',
        integrationBranch: 'feat/order-v3-integration',
        sliceBranch: 'feat/order-v3-s1',
        integrationBaseBranch: 'master',
      },
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
        defaultBranch: 'master',
      }],
    })

    assert.equal(res.results[0].status, 'cloned')
    assert.equal(res.results[0].mode, 'integration')
    assert.equal(res.results[0].targetDir, sliceDir)
    assert.equal(res.results[0].branch, 'feat/order-v3-s1')
    assert.equal(res.results[0].baseBranch, 'feat/order-v3-integration')
    assert.equal(res.results[0].integrationTargetDir, intDir)
    assert.equal(res.results[0].integrationBranch, 'feat/order-v3-integration')
    assert.equal(calls.some(a => a.includes('merge')), false)

    const badSlice = await service.cloneRepositories({
      platform: 'codeup',
      mode: 'integration',
      integration: {
        integrationBranch: 'feat/order-v3-integration',
        sliceBranch: 'master',
      },
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
      }],
    })
    assert.equal(badSlice.results[0].status, 'failed')
    assert.match(badSlice.results[0].error, /slice 分支名称无效或与 integration\/发布分支冲突/)
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories separates PR pure-review detached worktree from PR code-modify isolated worktree', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-pr-modes-'))
  const baseDir = path.join(tempRoot, 'project')
  const mainDir = path.join(baseDir, 'repo-one')
  const reviewDir = path.join(baseDir, 'worktrees', 'repo-one', 'review-feat-pr-42')
  const modifyDir = path.join(baseDir, 'worktrees', 'repo-one', 'feat-pr-42')
  const worktreeAdds = []

  const execFile = async (_cmd, args) => {
    if (args.includes('clone')) return { stdout: '', stderr: '' }
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'fetch') return { stdout: '', stderr: '' }
      if (sub === 'rev-parse' && args[3] === 'HEAD') return { stdout: 'deadbeef12345678\n', stderr: '' }
      if (sub === 'rev-parse') return { stdout: 'true\n', stderr: '' }
      if (sub === 'remote') return { stdout: 'https://codeup.aliyun.com/org/repo-one.git\n', stderr: '' }
      if (sub === 'status') return { stdout: '', stderr: '' }
      if (sub === 'show-ref') {
        if (args.at(-1) === 'refs/remotes/origin/feat/pr-42') return { stdout: '', stderr: '' }
        throw new Error('missing ref')
      }
      if (sub === 'worktree' && args[3] === 'prune') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'list') return { stdout: '', stderr: '' }
      if (sub === 'worktree' && args[3] === 'add') {
        worktreeAdds.push(args)
        return { stdout: '', stderr: '' }
      }
      if (sub === 'checkout') throw new Error('PR review/modify must not checkout in main repo')
    }
    throw new Error('Unexpected git call: ' + args.join(' '))
  }

  try {
    const service = createCloneService({ execFile, baseDir })
    const reviewRes = await service.cloneRepositories({
      platform: 'codeup',
      prActionMode: 'review',
      branch: 'feat/pr-42',
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
      }],
    })
    assert.equal(reviewRes.results[0].status, 'cloned')
    assert.equal(reviewRes.results[0].prActionMode, 'review')
    assert.equal(reviewRes.results[0].readonly, true)
    assert.equal(reviewRes.results[0].targetDir, reviewDir)
    assert.equal(reviewRes.results[0].reviewHead, 'deadbeef12345678')

    await mkdir(mainDir, { recursive: true })
    const modifyRes = await service.cloneRepositories({
      platform: 'codeup',
      prActionMode: 'modify',
      branch: 'feat/pr-42',
      repositories: [{
        name: 'repo-one',
        path: 'repo-one',
        httpUrl: 'https://codeup.aliyun.com/org/repo-one.git',
      }],
    })
    assert.equal(modifyRes.results[0].status, 'exists')
    assert.equal(modifyRes.results[0].prActionMode, 'modify')
    assert.equal(modifyRes.results[0].worktree, true)
    assert.equal(modifyRes.results[0].targetDir, modifyDir)

    assert.deepEqual(worktreeAdds, [
      ['-C', mainDir, 'worktree', 'add', '--detach', '--', reviewDir, 'origin/feat/pr-42'],
      ['-C', mainDir, 'worktree', 'add', '-b', 'feat/pr-42', '--', modifyDir, 'origin/feat/pr-42'],
    ])
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories applies exp exception for exp/ paths and exp/* branches without creating worktrees while still enforcing dirty and fetch gates', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-exp-'))
  const baseDir = path.join(tempRoot, 'project')
  const expRepoDir = path.join(baseDir, 'exp', 'dsh-plugin', 'dsh-dev-dashboard')
  await mkdir(expRepoDir, { recursive: true })

  let dirty = false
  let fetchFails = false
  const checkouts = []
  const execFile = async (_cmd, args) => {
    if (args[0] === '-C') {
      const sub = args[2]
      if (sub === 'rev-parse' && args[3] === '--abbrev-ref') return { stdout: 'master\n', stderr: '' }
      if (sub === 'rev-parse') return { stdout: 'true\n', stderr: '' }
      if (sub === 'remote') return { stdout: 'https://github.com/octocat/dsh-dev-dashboard.git\n', stderr: '' }
      if (sub === 'status') return { stdout: dirty ? ' M src/client.js\n' : '', stderr: '' }
      if (sub === 'fetch') {
        if (fetchFails) throw new Error('fetch failed')
        return { stdout: '', stderr: '' }
      }
      if (sub === 'show-ref') {
        if (args.at(-1) === 'refs/remotes/origin/master') return { stdout: '', stderr: '' }
        throw new Error('missing ref')
      }
      if (sub === 'checkout') {
        checkouts.push(args.slice(3))
        return { stdout: '', stderr: '' }
      }
      if (sub === 'worktree') throw new Error('exp exception must not call git worktree')
    }
    throw new Error('Unexpected git call: ' + args.join(' '))
  }

  try {
    const service = createCloneService({ execFile, baseDir })

    // 1. Clean exp/ repo succeeds in-place without worktree
    const okRes = await service.cloneRepositories({
      platform: 'github',
      mode: 'direct',
      worktreeBranch: 'exp/v3-trial',
      repositories: [{
        name: 'dsh-dev-dashboard',
        path: 'exp/dsh-plugin/dsh-dev-dashboard',
        httpUrl: 'https://github.com/octocat/dsh-dev-dashboard.git',
        defaultBranch: 'master',
      }],
    })
    assert.equal(okRes.results[0].status, 'exists')
    assert.equal(okRes.results[0].targetDir, expRepoDir)
    assert.equal(okRes.results[0].worktree, false)
    assert.equal(okRes.results[0].expException, true)
    assert.equal(okRes.results[0].docSyncPolicy, 'self-repo-only')
    assert.equal(okRes.results[0].handoffDir, 'handoff/')
    assert.deepEqual(checkouts, [['-b', 'exp/v3-trial', 'origin/master']])

    // 2. Dirty exp/ repo is still blocked
    dirty = true
    const dirtyRes = await service.cloneRepositories({
      platform: 'github',
      mode: 'direct',
      worktreeBranch: 'exp/v3-trial',
      repositories: [{
        name: 'dsh-dev-dashboard',
        path: 'exp/dsh-plugin/dsh-dev-dashboard',
        httpUrl: 'https://github.com/octocat/dsh-dev-dashboard.git',
      }],
    })
    assert.equal(dirtyRes.results[0].status, 'failed')
    assert.match(dirtyRes.results[0].error, /存在未提交的本地改动/)

    // 3. Fetch failure on exp/ repo is still blocked
    dirty = false
    fetchFails = true
    const fetchRes = await service.cloneRepositories({
      platform: 'github',
      mode: 'direct',
      worktreeBranch: 'exp/v3-trial',
      repositories: [{
        name: 'dsh-dev-dashboard',
        path: 'exp/dsh-plugin/dsh-dev-dashboard',
        httpUrl: 'https://github.com/octocat/dsh-dev-dashboard.git',
      }],
    })
    assert.equal(fetchRes.results[0].status, 'failed')
    assert.match(fetchRes.results[0].error, /git fetch origin 失败/)
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('cloneRepositories creates a real detached PR review worktree without touching the main branch', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-pr-real-'))
  const origin = path.join(tempRoot, 'origin.git')
  const seed = path.join(tempRoot, 'seed')
  const gitEnv = {
    ...process.env,
    GIT_AUTHOR_NAME: 'tester', GIT_AUTHOR_EMAIL: 'tester@example.com',
    GIT_COMMITTER_NAME: 'tester', GIT_COMMITTER_EMAIL: 'tester@example.com',
  }
  const git = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8', env: gitEnv })
  try {
    git(tempRoot, ['init', '--bare', '-q', origin])
    await mkdir(seed, { recursive: true })
    git(seed, ['init', '-q'])
    await writeFile(path.join(seed, 'README.md'), 'seed\n')
    git(seed, ['add', 'README.md'])
    git(seed, ['commit', '-q', '-m', 'init'])
    git(seed, ['remote', 'add', 'origin', origin])
    git(seed, ['push', '-q', '-u', 'origin', 'master'])
    git(seed, ['checkout', '-q', '-b', 'feat/pr-real'])
    await writeFile(path.join(seed, 'PR.md'), 'review me\n')
    git(seed, ['add', 'PR.md'])
    git(seed, ['commit', '-q', '-m', 'pr change'])
    git(seed, ['push', '-q', '-u', 'origin', 'feat/pr-real'])
    const prHead = git(seed, ['rev-parse', 'HEAD']).trim()

    const safeUrl = 'https://example.invalid/org/app.git'
    const execFile = async (cmd, args, options) => execFileAsync(
      cmd,
      args.map(arg => arg === safeUrl ? origin : arg),
      options,
    )
    const service = createCloneService({ baseDir: path.join(tempRoot, 'project'), execFile })
    const result = await service.cloneRepositories({
      repositories: [{ name: 'app', path: 'app', httpUrl: safeUrl, sshUrl: '' }],
      username: 'tester', platform: 'codeup', prActionMode: 'review', branch: 'feat/pr-real',
    })
    const item = result.results[0]
    assert.equal(item.status, 'cloned')
    assert.equal(item.prActionMode, 'review')
    assert.equal(item.readonly, true)
    assert.equal(item.reviewHead, prHead)
    assert.equal(path.basename(item.targetDir), 'review-feat-pr-real')
    assert.equal(git(item.targetDir, ['rev-parse', 'HEAD']).trim(), prHead)
    assert.equal(git(item.targetDir, ['rev-parse', '--abbrev-ref', 'HEAD']).trim(), 'HEAD')
    const mainDir = path.join(tempRoot, 'project', 'app')
    assert.equal(git(mainDir, ['rev-parse', '--abbrev-ref', 'HEAD']).trim(), 'master')
    assert.equal(git(mainDir, ['rev-parse', 'origin/feat/pr-real']).trim(), prHead)
  } finally {
    await rm(tempRoot, { recursive: true, force: true, maxRetries: 6, retryDelay: 40 })
  }
})

test('cloneRepositories prepares a real exp branch in place and still blocks a dirty exp repo', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-exp-real-'))
  const origin = path.join(tempRoot, 'origin.git')
  const seed = path.join(tempRoot, 'seed')
  const baseDir = path.join(tempRoot, 'project')
  const expRepoDir = path.join(baseDir, 'exp', 'plugin', 'app')
  const gitEnv = {
    ...process.env,
    GIT_AUTHOR_NAME: 'tester', GIT_AUTHOR_EMAIL: 'tester@example.com',
    GIT_COMMITTER_NAME: 'tester', GIT_COMMITTER_EMAIL: 'tester@example.com',
  }
  const git = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8', env: gitEnv })
  try {
    git(tempRoot, ['init', '--bare', '-q', origin])
    await mkdir(seed, { recursive: true })
    git(seed, ['init', '-q'])
    await writeFile(path.join(seed, 'README.md'), 'seed\n')
    git(seed, ['add', 'README.md'])
    git(seed, ['commit', '-q', '-m', 'init'])
    git(seed, ['remote', 'add', 'origin', origin])
    git(seed, ['push', '-q', '-u', 'origin', 'master'])
    git(seed, ['checkout', '-q', '-b', 'exp/trial'])
    await writeFile(path.join(seed, 'EXP.md'), 'experiment\n')
    git(seed, ['add', 'EXP.md'])
    git(seed, ['commit', '-q', '-m', 'exp change'])
    git(seed, ['push', '-q', '-u', 'origin', 'exp/trial'])
    await mkdir(path.dirname(expRepoDir), { recursive: true })
    git(tempRoot, ['clone', '-q', origin, expRepoDir])

    const safeUrl = 'https://example.invalid/org/app.git'
    const localOriginUrl = `file:///${origin.replaceAll('\\', '/')}`
    const execFile = async (cmd, args, options) => {
      const needsRewrite = args.includes('fetch') || args.includes('clone')
      return execFileAsync(cmd, args, {
        ...options,
        env: needsRewrite
          ? {
              ...(options?.env || process.env),
              GIT_CONFIG_COUNT: '1',
              GIT_CONFIG_KEY_0: `url.${localOriginUrl}.insteadOf`,
              GIT_CONFIG_VALUE_0: safeUrl,
            }
          : options?.env,
      })
    }
    git(expRepoDir, ['remote', 'set-url', 'origin', safeUrl])
    assert.equal(git(expRepoDir, ['remote', 'get-url', 'origin']).trim(), safeUrl)
    const service = createCloneService({ baseDir, execFile })
    const params = {
      platform: 'github',
      mode: 'direct',
      worktreeBranch: 'exp/trial',
      repositories: [{
        name: 'app',
        path: 'exp/plugin/app',
        httpUrl: safeUrl,
        defaultBranch: 'master',
      }],
    }
    const result = await service.cloneRepositories(params)
    const item = result.results[0]
    assert.equal(item.status, 'exists', item.error)
    assert.equal(item.targetDir, expRepoDir)
    assert.equal(item.worktree, false)
    assert.equal(item.expException, true)
    assert.equal(item.docSyncPolicy, 'self-repo-only')
    assert.equal(git(expRepoDir, ['rev-parse', '--abbrev-ref', 'HEAD']).trim(), 'exp/trial')
    const worktrees = git(expRepoDir, ['worktree', 'list', '--porcelain']).trim().split('\n')
      .filter(line => line.startsWith('worktree '))
      .map(line => line.slice('worktree '.length))
    assert.equal(worktrees.length, 1)
    assert.equal(path.resolve(worktrees[0]), path.resolve(expRepoDir))

    // 未跟踪文件不再触发门禁（43512ae 上游语义：untracked 永不阻塞 worktree/branch 准备）
    await writeFile(path.join(expRepoDir, 'local-note.md'), 'keep me\n')
    const untracked = await service.cloneRepositories(params)
    assert.equal(untracked.results[0].status, 'exists', untracked.results[0].error)
    // 已跟踪文件的修改仍然必须拦截
    const tracked = path.join(expRepoDir, 'EXP.md')
    await writeFile(tracked, 'experiment\nmodified\n')
    const dirty = await service.cloneRepositories(params)
    assert.equal(dirty.results[0].status, 'failed')
    assert.match(dirty.results[0].error, /存在未提交的本地改动/)
  } finally {
    await rm(tempRoot, { recursive: true, force: true, maxRetries: 6, retryDelay: 40 })
  }
})

test('integration main worktree runs the same reuse guard as slice worktree with real git', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-int-reuse-'))
  const origin = path.join(tempRoot, 'origin.git')
  const seed = path.join(tempRoot, 'seed')
  const gitEnv = {
    ...process.env,
    GIT_AUTHOR_NAME: 'tester', GIT_AUTHOR_EMAIL: 'tester@example.com',
    GIT_COMMITTER_NAME: 'tester', GIT_COMMITTER_EMAIL: 'tester@example.com',
  }
  const git = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8', env: gitEnv })
  try {
    git(tempRoot, ['init', '--bare', '-q', origin])
    await mkdir(seed, { recursive: true })
    git(seed, ['init', '-q'])
    await writeFile(path.join(seed, 'README.md'), 'seed\n')
    git(seed, ['add', 'README.md'])
    git(seed, ['commit', '-q', '-m', 'init'])
    git(seed, ['remote', 'add', 'origin', origin])
    git(seed, ['push', '-q', '-u', 'origin', 'master'])
    for (const branch of ['feat/order-v3', 'feat/order-v3-s1']) {
      git(seed, ['checkout', '-q', '-b', branch])
      git(seed, ['push', '-q', '-u', 'origin', branch])
    }

    const integration = {
      integrationBranch: 'feat/order-v3',
      sliceBranch: 'feat/order-v3-s1',
      integrationBaseBranch: 'origin/master',
    }
    const safeUrl = 'https://example.invalid/org/app.git'
    const repositories = [{ name: 'app', path: 'app', httpUrl: safeUrl, sshUrl: '' }]
    // 真实 git 执行 clone/fetch/worktree，只把安全占位 URL 指向本地 origin。
    const execFile = async (cmd, args, options) => execFileAsync(
      cmd,
      args.map(arg => arg === safeUrl ? origin : arg),
      options,
    )
    const reuseCalls = []
    const service = createCloneService({ baseDir: path.join(tempRoot, 'project'), execFile })
    const result = await service.cloneRepositories({
      repositories, username: 'tester', platform: 'codeup', mode: 'integration',
      baseBranch: 'origin/master', worktreeBranch: 'feat/order-v3-s1', integration,
      verifyReuse: async (payload) => { reuseCalls.push(payload); return { ok: true } },
    })
    assert.equal(result.results[0].status, 'cloned')
    assert.ok(reuseCalls.some(call => call.branch === 'feat/order-v3'), 'integration 主 worktree 未进入复用核对')
    assert.ok(reuseCalls.some(call => call.branch === 'feat/order-v3-s1'), 'slice worktree 未进入复用核对')

    const blockedService = createCloneService({ baseDir: path.join(tempRoot, 'project-blocked'), execFile })
    const blocked = await blockedService.cloneRepositories({
      repositories, username: 'tester', platform: 'codeup', mode: 'integration',
      baseBranch: 'origin/master', worktreeBranch: 'feat/order-v3-s1', integration,
      verifyReuse: async ({ branch }) => {
        if (branch !== 'feat/order-v3') return { ok: true }
        const error = new Error('同名 integration 分支已被其他任务占用')
        error.code = 'workflow-reuse-mismatch'
        throw error
      },
    })
    assert.equal(blocked.results[0].status, 'failed')
    assert.match(blocked.results[0].error, /workflow-reuse-mismatch/)
  } finally {
    await rm(tempRoot, { recursive: true, force: true, maxRetries: 6, retryDelay: 40 })
  }
})

test('cloneRepositories in integration parent role prepares ONLY the integration worktree with no slice branch', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-clone-int-parent-'))
  const baseDir = path.join(tempRoot, 'project')
  const intDir = path.join(baseDir, 'worktrees', 'repo-one', 'feat-yctp-01-061')
  const calls = []
  try {
    const execFile = async (cmd, args) => {
      calls.push([cmd, ...args])
      if (args.includes('clone')) {
        const target = args[args.length - 1]
        await mkdir(path.join(target, '.git'), { recursive: true })
        return { stdout: '', stderr: '' }
      }
      if (args.includes('show-ref') && args[args.length - 1] === 'refs/remotes/origin/master') {
        return { stdout: '', stderr: '' }
      }
      if (args.includes('show-ref')) throw new Error('missing ref')
      if (args.includes('worktree') && args.includes('add')) {
        const wtDir = args[args.indexOf('--') + 1]
        await mkdir(wtDir, { recursive: true })
        return { stdout: '', stderr: '' }
      }
      return { stdout: '', stderr: '' }
    }
    const service = createCloneService({ baseDir, execFile })
    const res = await service.cloneRepositories({
      repositories: [{ name: 'repo-one', path: 'repo-one', httpUrl: 'https://codeup.aliyun.com/org/repo-one.git', defaultBranch: 'master' }],
      username: 'tester',
      token: 'tok',
      platform: 'codeup',
      mode: 'integration',
      worktreeBranch: 'feat/yctp-01-061',
      integration: {
        role: 'parent',
        featureSlug: 'yctp-01-061',
        integrationBranch: 'feat/yctp-01-061',
        integrationBaseBranch: 'origin/master',
        sliceId: '',
        sliceBranch: '',
      },
    })
    assert.equal(res.results.length, 1)
    assert.equal(res.results[0].status, 'cloned')
    assert.equal(res.results[0].integrationRole, 'parent')
    assert.equal(res.results[0].branch, 'feat/yctp-01-061')
    assert.equal(res.results[0].targetDir, intDir)
    assert.equal(res.results[0].integrationTargetDir, intDir)
    const worktreeAdds = calls.filter(args => args.includes('worktree') && args.includes('add'))
    assert.equal(worktreeAdds.length, 1)
    assert.ok(worktreeAdds[0].includes('feat/yctp-01-061'))
    assert.ok(!worktreeAdds.some(args => args.some(arg => String(arg).includes('slice-'))))
  } finally {
    await rm(tempRoot, { recursive: true, force: true, maxRetries: 6, retryDelay: 40 })
  }
})
