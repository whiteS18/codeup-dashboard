import test from 'node:test'
import assert from 'node:assert/strict'
import { copyTextToClipboard } from '../src/clipboard.js'

test('copyTextToClipboard selects platform commands in dry-run mode', async () => {
  const ascii = await copyTextToClipboard('https://codeup.aliyun.com/org/repo.git', {
    platform: 'win32',
    env: { CODEUP_CLIPBOARD_DRY_RUN: '1' },
  })
  assert.equal(ascii.dryRun, true)
  assert.equal(ascii.command, 'clip.exe')

  const chinese = await copyTextToClipboard('测试中文提示词', {
    platform: 'win32',
    env: { CODEUP_CLIPBOARD_DRY_RUN: '1' },
  })
  assert.equal(chinese.command, 'powershell.exe')
  assert.equal(chinese.args.includes('-EncodedCommand'), true)

  const mac = await copyTextToClipboard('hello', { platform: 'darwin', env: { CODEUP_CLIPBOARD_DRY_RUN: '1' } })
  assert.equal(mac.command, 'pbcopy')

  const linux = await copyTextToClipboard('hello', { platform: 'linux', env: { CODEUP_CLIPBOARD_DRY_RUN: '1' } })
  assert.equal(linux.command, 'xclip')
})

test('copyTextToClipboard rejects empty and oversized text', async () => {
  await assert.rejects(() => copyTextToClipboard('   ', { env: { CODEUP_CLIPBOARD_DRY_RUN: '1' } }), /要复制的内容为空/)
  await assert.rejects(
    () => copyTextToClipboard('x'.repeat(200001), { env: { CODEUP_CLIPBOARD_DRY_RUN: '1' } }),
    /要复制的内容过长/,
  )
})
