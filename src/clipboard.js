import { spawn } from 'node:child_process'

const MAX_TEXT_LENGTH = 200000

function planClipboardCommand(value, platform) {
  if (platform === 'win32') {
    if (/^[\x00-\x7F]*$/.test(value)) {
      return { command: 'clip.exe', args: [], input: value }
    }
    const script = `Set-Clipboard -Value ([System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${Buffer.from(value, 'utf8').toString('base64')}')))`
    const encoded = Buffer.from(script, 'utf16le').toString('base64')
    return { command: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded] }
  }
  if (platform === 'darwin') {
    return { command: 'pbcopy', args: [], input: value }
  }
  return { command: 'xclip', args: ['-selection', 'clipboard'], input: value, fallback: { command: 'xsel', args: ['--clipboard', '--input'], input: value } }
}

function runCommand({ command, args, input }, { spawnImpl = spawn, timeoutMs = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    let child
    try {
      child = spawnImpl(command, args || [], {
        stdio: [input === undefined ? 'ignore' : 'pipe', 'ignore', 'ignore'],
        windowsHide: true,
      })
    } catch (error) {
      reject(error)
      return
    }
    let settled = false
    const finish = (error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (error) reject(error)
      else resolve()
    }
    const timer = setTimeout(() => {
      try {
        child.kill?.()
      } catch {
        // ignore
      }
      finish(new Error(`命令执行超时（${command}）`))
    }, timeoutMs)
    if (typeof child.on === 'function') {
      child.on('error', (error) => finish(error))
      child.on('close', (code) => {
        if (code === 0) finish()
        else finish(new Error(`命令退出码 ${code}（${command}）`))
      })
    }
    if (input !== undefined) {
      try {
        child.stdin.write(input)
        child.stdin.end()
      } catch (error) {
        finish(error)
      }
    } else if (settled) {
      finish()
    }
  })
}

export async function copyTextToClipboard(text, {
  platform = process.platform,
  spawnImpl = spawn,
  env = process.env,
} = {}) {
  const value = typeof text === 'string' ? text : String(text ?? '')
  if (!value.trim()) throw new Error('要复制的内容为空。')
  if (value.length > MAX_TEXT_LENGTH) {
    throw new Error(`要复制的内容过长（当前 ${value.length} 字符，最多 ${MAX_TEXT_LENGTH} 字符）。`)
  }
  const plan = planClipboardCommand(value, platform)
  if (env?.CODEUP_CLIPBOARD_DRY_RUN === '1') {
    return { ok: true, dryRun: true, command: plan.command, args: plan.args }
  }
  try {
    await runCommand(plan, { spawnImpl })
    return { ok: true, command: plan.command }
  } catch (error) {
    if (plan.fallback) {
      await runCommand(plan.fallback, { spawnImpl })
      return { ok: true, command: plan.fallback.command }
    }
    throw error
  }
}
