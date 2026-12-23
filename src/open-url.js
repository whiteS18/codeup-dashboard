import { spawn } from 'node:child_process'

/**
 * Open an external URL in the OS default browser.
 * ZCode plugin panels route MCP App `ui/open-link` to its built-in browser on
 * some surfaces, so the panel calls this via an MCP tool when it needs the
 * system default browser instead.
 */
export function openInSystemBrowser(url, {
  platform = process.platform,
  spawnImpl = spawn,
  env = process.env,
} = {}) {
  const href = String(url || '').trim()
  let command
  let args
  if (platform === 'win32') {
    command = 'cmd.exe'
    args = ['/c', 'start', '', href]
  } else if (platform === 'darwin') {
    command = 'open'
    args = [href]
  } else {
    command = 'xdg-open'
    args = [href]
  }
  if (env?.CODEUP_OPEN_URL_DRY_RUN === '1') {
    return { ok: true, dryRun: true, command, args }
  }
  const child = spawnImpl(command, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    env,
  })
  if (child && typeof child.unref === 'function') child.unref()
  if (child && typeof child.on === 'function') {
    child.on('error', () => {
      // Detached launch errors cannot be surfaced synchronously; the caller
      // already receives ok:true once the OS command has been spawned.
    })
  }
  return { ok: true, command, args }
}
