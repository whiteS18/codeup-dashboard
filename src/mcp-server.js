#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { createCodeupApi } from './codeup.js'
import { resolveConfig } from './config.js'
import { createToolRouter } from './tools.js'

const SERVER_NAME = 'zcode-codeup-workbench'
const SERVER_VERSION = '0.1.0'
const PANEL_URI = 'ui://zcode-codeup-workbench/panel.html'
const PANEL_MIME = 'text/html;profile=mcp-app'

function debug(message) {
  process.stderr.write(`[${SERVER_NAME}] ${message}\n`)
}

function loadPanelHtml() {
  const candidates = [
    process.env.CODEUP_PANEL_HTML,
    fileURLToPath(new URL('../ui/panel.html', import.meta.url)),
    fileURLToPath(new URL('../../dist/ui/panel.html', import.meta.url)),
  ].filter(Boolean)
  for (const file of candidates) {
    try {
      return readFileSync(file, 'utf8')
    } catch {
      // try the next candidate
    }
  }
  return '<!doctype html><html lang="zh-CN"><body><p>Codeup Workbench 面板尚未构建，请先运行 npm run build。</p></body></html>'
}

function createServer() {
  const config = resolveConfig(process.env)
  const api = createCodeupApi(globalThis.fetch, { baseUrl: config.baseUrl })
  const router = createToolRouter({ config, api })

  function ok(id, result) {
    return { jsonrpc: '2.0', id, result }
  }

  function fail(id, code, message, data) {
    return { jsonrpc: '2.0', id, error: { code, message, ...(data === undefined ? {} : { data }) } }
  }

  async function handleRequest(message) {
    const { id, method, params = {} } = message
    if (method === 'initialize') {
      return ok(id, {
        protocolVersion: typeof params.protocolVersion === 'string' && params.protocolVersion
          ? params.protocolVersion
          : '2025-06-18',
        capabilities: {
          tools: { listChanged: false },
          resources: { listChanged: false, subscribe: false },
        },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
      })
    }
    if (method === 'ping') return ok(id, {})
    if (method === 'tools/list') return ok(id, { tools: router.listTools() })
    if (method === 'resources/list') {
      return ok(id, {
        resources: [{
          uri: PANEL_URI,
          name: 'panel',
          description: '云效 Codeup 工作台侧边栏面板',
          mimeType: PANEL_MIME,
        }],
      })
    }
    if (method === 'resources/templates/list') return ok(id, { resourceTemplates: [] })
    if (method === 'resources/read') {
      const uri = typeof params.uri === 'string' ? params.uri : ''
      if (uri !== PANEL_URI) {
        return fail(id, -32002, `未知资源：${uri || '(空)'}`)
      }
      return ok(id, {
        contents: [{
          uri: PANEL_URI,
          mimeType: PANEL_MIME,
          text: loadPanelHtml(),
        }],
      })
    }
    if (method === 'prompts/list') return ok(id, { prompts: [] })
    if (method === 'tools/call') {
      const name = typeof params.name === 'string' ? params.name : ''
      const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {}
      if (!name) return fail(id, -32602, '缺少工具名称（params.name）。')
      try {
        const result = await router.callTool(name, args)
        return ok(id, {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
          structuredContent: result && typeof result === 'object' ? result : { value: result },
        })
      } catch (error) {
        const messageText = error?.message || '工具执行失败。'
        debug(`tool ${name} failed: ${messageText}`)
        return ok(id, {
          content: [{ type: 'text', text: messageText }],
          isError: true,
        })
      }
    }
    return fail(id, -32601, `不支持的方法：${method}`)
  }

  async function handleMessage(line) {
    const trimmed = String(line || '').trim()
    if (!trimmed) return null
    let message
    try {
      message = JSON.parse(trimmed)
    } catch {
      return { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON 解析失败。' } }
    }
    if (!message || typeof message !== 'object' || Array.isArray(message)) {
      return { jsonrpc: '2.0', id: null, error: { code: -32600, message: '无效的 JSON-RPC 请求。' } }
    }
    // Notifications (no id) must not receive a response.
    if (message.id === undefined || message.id === null) {
      return null
    }
    try {
      return await handleRequest(message)
    } catch (error) {
      debug(`request ${message.method} failed: ${error?.message || error}`)
      return fail(message.id, -32603, error?.message || '服务器内部错误。')
    }
  }

  return { handleMessage }
}

function main() {
  const server = createServer()
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })
  let chain = Promise.resolve()
  rl.on('line', (line) => {
    chain = chain.then(async () => {
      const response = await server.handleMessage(line)
      if (response) {
        process.stdout.write(`${JSON.stringify(response)}\n`)
      }
    }).catch((error) => {
      debug(`unexpected error: ${error?.stack || error}`)
    })
  })
  rl.on('close', () => {
    chain.finally(() => process.exit(0))
  })
}

main()
