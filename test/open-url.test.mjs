import test from 'node:test'
import assert from 'node:assert/strict'
import { openInSystemBrowser } from '../src/open-url.js'

function fakeSpawn() {
  const calls = []
  let unrefCalled = false
  let errorHandlerAttached = false
  const spawnImpl = (command, args, options) => {
    calls.push({ command, args, options })
    return {
      unref() { unrefCalled = true },
      on(event) { if (event === 'error') errorHandlerAttached = true },
    }
  }
  return { spawnImpl, calls, state: () => ({ unrefCalled, errorHandlerAttached }) }
}

test('openInSystemBrowser uses the platform default-browser command', () => {
  const win = fakeSpawn()
  const winResult = openInSystemBrowser('https://devops.aliyun.com/projex/project/p/task/w', {
    platform: 'win32',
    spawnImpl: win.spawnImpl,
    env: {},
  })
  assert.equal(winResult.ok, true)
  assert.equal(win.calls[0].command, 'cmd.exe')
  assert.deepEqual(win.calls[0].args, ['/c', 'start', '', 'https://devops.aliyun.com/projex/project/p/task/w'])
  assert.equal(win.calls[0].options.detached, true)
  assert.equal(win.state().unrefCalled, true)
  assert.equal(win.state().errorHandlerAttached, true)

  const mac = fakeSpawn()
  openInSystemBrowser('https://codeup.aliyun.com/x/y', { platform: 'darwin', spawnImpl: mac.spawnImpl, env: {} })
  assert.equal(mac.calls[0].command, 'open')
  assert.deepEqual(mac.calls[0].args, ['https://codeup.aliyun.com/x/y'])

  const linux = fakeSpawn()
  openInSystemBrowser('https://codeup.aliyun.com/x/y', { platform: 'linux', spawnImpl: linux.spawnImpl, env: {} })
  assert.equal(linux.calls[0].command, 'xdg-open')
})

test('openInSystemBrowser supports a dry-run mode without spawning', () => {
  const fake = fakeSpawn()
  const result = openInSystemBrowser('https://devops.aliyun.com/x', {
    platform: 'win32',
    spawnImpl: fake.spawnImpl,
    env: { CODEUP_OPEN_URL_DRY_RUN: '1' },
  })
  assert.equal(result.dryRun, true)
  assert.equal(fake.calls.length, 0)
})
