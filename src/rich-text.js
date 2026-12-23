// Pure rich-text (HTML / JsonML -> Markdown) normalization shared by the
// host-side Codeup API and the browser bundle. The client cannot ESM-import
// this file (it is a single-file __ModuleLoader__ script), so build.mjs
// inlines it into dist/client.js at its injection marker.
// Keep this file dependency-free.

function asString(value) {
  if (typeof value === 'string') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}


const HTML_VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
])

const HTML_SKIP_TAGS = new Set(['script', 'style', 'noscript', 'template'])

const HTML_NAMED_ENTITIES = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  ldquo: '\u201c',
  rdquo: '\u201d',
  lsquo: '\u2018',
  rsquo: '\u2019',
  mdash: '\u2014',
  ndash: '\u2013',
  hellip: '\u2026',
  copy: '\u00a9',
  reg: '\u00ae',
  trade: '\u2122',
}

function decodeHtmlEntities(text) {
  if (!text || !text.includes('&')) return text
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    if (entity[0] === '#') {
      const isHex = entity[1] === 'x' || entity[1] === 'X'
      const code = Number.parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10)
      if (!Number.isInteger(code) || code < 0 || code > 0x10ffff) return match
      if (code === 0xa0) return ' '
      try { return String.fromCodePoint(code) } catch { return match }
    }
    const lower = entity.toLowerCase()
    return Object.hasOwn(HTML_NAMED_ENTITIES, lower) ? HTML_NAMED_ENTITIES[lower] : match
  })
}

function stripInvisibleChars(text) {
  return String(text || '').replace(/\u00a0/g, ' ').replace(/[\u200b-\u200d\ufeff]/g, '')
}

export function safeHttpUrl(url) {
  const trimmed = asString(url).trim()
  if (!trimmed) return ''
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : ''
  } catch {
    return ''
  }
}

function findHtmlTagEnd(html, startIndex) {
  let quote = ''
  for (let i = startIndex; i < html.length; i += 1) {
    const ch = html[i]
    if (quote) {
      if (ch === quote) quote = ''
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '>') {
      return i
    }
  }
  return -1
}

function parseHtmlAttrs(raw) {
  const attrs = {}
  if (!raw) return attrs
  const attrRe = /([A-Za-z_:@][A-Za-z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  let match
  while ((match = attrRe.exec(raw)) !== null) {
    const name = match[1].toLowerCase()
    const val = match[2] ?? match[3] ?? match[4] ?? ''
    attrs[name] = decodeHtmlEntities(val)
  }
  return attrs
}

function parseHtmlToAst(html) {
  const root = { tag: 'root', attrs: {}, children: [] }
  const stack = [root]
  let i = 0
  const len = html.length

  while (i < len) {
    const lt = html.indexOf('<', i)
    if (lt < 0) {
      if (i < len) stack[stack.length - 1].children.push(decodeHtmlEntities(html.slice(i)))
      break
    }
    if (lt > i) {
      stack[stack.length - 1].children.push(decodeHtmlEntities(html.slice(i, lt)))
    }
    if (html.startsWith('<!--', lt)) {
      const endComment = html.indexOf('-->', lt + 4)
      i = endComment >= 0 ? endComment + 3 : len
      continue
    }
    if (html[lt + 1] === '!' || html[lt + 1] === '?') {
      const gt = findHtmlTagEnd(html, lt + 2)
      i = gt >= 0 ? gt + 1 : len
      continue
    }
    const gt = findHtmlTagEnd(html, lt + 1)
    if (gt < 0) {
      stack[stack.length - 1].children.push(decodeHtmlEntities(html.slice(lt)))
      break
    }
    const rawTag = html.slice(lt + 1, gt).trim()
    if (!rawTag) {
      i = gt + 1
      continue
    }
    if (rawTag[0] === '/') {
      const closeName = rawTag.slice(1).trim().split(/\s+/, 1)[0].toLowerCase()
      for (let s = stack.length - 1; s >= 1; s -= 1) {
        if (stack[s].tag === closeName) {
          stack.length = s
          break
        }
      }
      i = gt + 1
      continue
    }
    const tagMatch = /^([A-Za-z][A-Za-z0-9:_-]*)([\s\S]*)$/.exec(rawTag)
    if (!tagMatch) {
      stack[stack.length - 1].children.push(decodeHtmlEntities(html.slice(lt, gt + 1)))
      i = gt + 1
      continue
    }
    const tag = tagMatch[1].toLowerCase()
    let attrPart = tagMatch[2] || ''
    const selfClosing = /\/\s*$/.test(attrPart)
    if (selfClosing) attrPart = attrPart.replace(/\/\s*$/, '')

    if (HTML_SKIP_TAGS.has(tag)) {
      if (!selfClosing) {
        const closeRe = new RegExp(`</${tag}\\s*>`, 'i')
        const rest = html.slice(gt + 1)
        const closeMatch = closeRe.exec(rest)
        i = closeMatch ? gt + 1 + closeMatch.index + closeMatch[0].length : len
      } else {
        i = gt + 1
      }
      continue
    }
    const node = { tag, attrs: parseHtmlAttrs(attrPart), children: [] }
    stack[stack.length - 1].children.push(node)
    if (!selfClosing && !HTML_VOID_TAGS.has(tag) && stack.length < 128) {
      stack.push(node)
    }
    i = gt + 1
  }
  return root
}

function jsonMLToAst(node, depth = 0) {
  if (typeof node === 'string') return node
  if (!Array.isArray(node) || node.length === 0 || depth > 64) return ''
  const tag = typeof node[0] === 'string' ? node[0].toLowerCase() : 'span'
  let attrs = {}
  let startIndex = 1
  if (node[1] && typeof node[1] === 'object' && !Array.isArray(node[1])) {
    attrs = Object.fromEntries(
      Object.entries(node[1]).map(([key, val]) => [key.toLowerCase(), typeof val === 'string' ? val : String(val ?? '')]),
    )
    startIndex = 2
  }
  if (HTML_SKIP_TAGS.has(tag)) return ''
  const children = []
  for (let idx = startIndex; idx < node.length; idx += 1) {
    const child = jsonMLToAst(node[idx], depth + 1)
    if (child !== '') children.push(child)
  }
  return { tag, attrs, children }
}

function extractPreText(node) {
  if (typeof node === 'string') return node
  if (!node || typeof node !== 'object') return ''
  if (node.tag === 'br') return '\n'
  const inner = (node.children || []).map(extractPreText).join('')
  if (node.tag === 'p' || node.tag === 'div') return `${inner}\n`
  return inner
}

function detectCodeLanguage(node) {
  const candidates = [node?.attrs?.['data-language'], node?.attrs?.class]
  for (const child of node?.children || []) {
    if (child && typeof child === 'object' && child.tag === 'code') {
      candidates.push(child.attrs?.['data-language'], child.attrs?.class)
    }
  }
  for (const raw of candidates) {
    const text = asString(raw).trim()
    if (!text) continue
    const match = /(?:^|\s)(?:language|lang)-([A-Za-z0-9_+#.-]+)/i.exec(text)
    if (match) return match[1]
    if (/^[A-Za-z0-9_+#.-]+$/.test(text) && !text.includes('4ever')) return text
  }
  return ''
}

function wrapInlineMarker(content, marker) {
  const cleaned = stripInvisibleChars(content)
  const core = cleaned.trim()
  if (!core) return ''
  const lead = /^\s/.test(cleaned) ? ' ' : ''
  const trail = /\s$/.test(cleaned) ? ' ' : ''
  return `${lead}${marker}${core}${marker}${trail}`
}

function wrapInlineCode(content) {
  const cleaned = stripInvisibleChars(content)
  const core = cleaned.trim()
  if (!core) return ''
  const lead = /^\s/.test(cleaned) ? ' ' : ''
  const trail = /\s$/.test(cleaned) ? ' ' : ''
  let ticks = '`'
  while (core.includes(ticks)) ticks += '`'
  const pad = core.startsWith('`') || core.endsWith('`') ? ' ' : ''
  return `${lead}${ticks}${pad}${core}${pad}${ticks}${trail}`
}

function cleanBlockLines(text) {
  return stripInvisibleChars(text)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function renderAstToMarkdown(root) {
  const codeBlocks = []

  function renderChildren(children, listDepth) {
    return (children || []).map(child => renderNode(child, listDepth)).join('')
  }

  function renderList(listNode, ordered, listDepth) {
    const items = []
    let index = 1
    const indent = '  '.repeat(listDepth)

    for (const child of listNode.children || []) {
      if (!child || typeof child !== 'object') continue
      if (child.tag === 'ul' || child.tag === 'ol') {
        const nested = renderList(child, child.tag === 'ol', listDepth + 1)
        if (nested) items.push(nested)
        continue
      }
      if (child.tag !== 'li') continue

      let checkbox = ''
      const checkedAttr = child.attrs?.['data-checked']
      if (checkedAttr === 'true') checkbox = '[x] '
      else if (checkedAttr === 'false') checkbox = '[ ] '

      const inlineChildren = []
      const nestedLists = []
      for (const liChild of child.children || []) {
        if (liChild && typeof liChild === 'object' && (liChild.tag === 'ul' || liChild.tag === 'ol')) {
          nestedLists.push(liChild)
        } else if (liChild && typeof liChild === 'object' && liChild.tag === 'input' && liChild.attrs?.type === 'checkbox') {
          if (!checkbox) checkbox = Object.hasOwn(liChild.attrs, 'checked') ? '[x] ' : '[ ] '
        } else {
          inlineChildren.push(liChild)
        }
      }

      const body = cleanBlockLines(renderChildren(inlineChildren, listDepth))
      const nestedParts = nestedLists
        .map(sub => renderList(sub, sub.tag === 'ol', listDepth + 1))
        .filter(Boolean)

      if (!body && nestedParts.length === 0) continue

      const bullet = ordered ? `${index++}. ` : '- '
      const lines = body ? body.split('\n') : ['']
      const firstLine = `${indent}${bullet}${checkbox}${lines[0]}`
      const continuationIndent = `${indent}${' '.repeat(bullet.length)}`
      const restLines = lines.slice(1).map(line => (line ? `${continuationIndent}${line}` : ''))
      const entry = [firstLine, ...restLines, ...nestedParts].join('\n')
      items.push(entry)
    }

    if (items.length === 0) return ''
    const rendered = items.join('\n')
    return listDepth === 0 ? `\n\n${rendered}\n\n` : rendered
  }

  function renderTable(tableNode, listDepth) {
    const rows = []
    const collectRows = (node) => {
      if (!node || typeof node !== 'object') return
      if (node.tag === 'tr') {
        const cells = []
        for (const cell of node.children || []) {
          if (!cell || typeof cell !== 'object') continue
          if (cell.tag !== 'th' && cell.tag !== 'td') continue
          const cellText = cleanBlockLines(renderChildren(cell.children, listDepth))
            .replace(/\n+/g, ' ')
            .replace(/\|/g, '\\|')
          cells.push(cellText)
        }
        if (cells.some(Boolean)) rows.push(cells)
        return
      }
      for (const child of node.children || []) collectRows(child)
    }
    collectRows(tableNode)
    if (rows.length === 0) return ''

    const colCount = Math.max(...rows.map(row => row.length))
    const padRow = row => `| ${Array.from({ length: colCount }, (_, idx) => row[idx] || '').join(' | ')} |`
    const header = padRow(rows[0])
    const separator = `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`
    const body = rows.slice(1).map(padRow)
    return `\n\n${[header, separator, ...body].join('\n')}\n\n`
  }

  function renderNode(node, listDepth) {
    if (typeof node === 'string') {
      return stripInvisibleChars(node).replace(/[ \t\r\n]+/g, ' ')
    }
    if (!node || typeof node !== 'object') return ''
    const { tag, attrs = {}, children = [] } = node

    if (tag === 'br') return '\n'
    if (tag === 'hr') return '\n\n---\n\n'
    if (tag === 'pre') {
      const rawCode = stripInvisibleChars(extractPreText(node)).replace(/\r\n?/g, '\n').replace(/\n$/, '')
      if (!rawCode.trim()) return ''
      const lang = detectCodeLanguage(node)
      let fence = '```'
      while (rawCode.includes(fence)) fence += '`'
      const block = `${fence}${lang}\n${rawCode}\n${fence}`
      const token = `\u0000CB${codeBlocks.length}\u0000`
      codeBlocks.push(block)
      return `\n\n${token}\n\n`
    }
    if (tag === 'code') return wrapInlineCode(renderChildren(children, listDepth))
    if (tag === 'strong' || tag === 'b') return wrapInlineMarker(renderChildren(children, listDepth), '**')
    if (tag === 'em' || tag === 'i') return wrapInlineMarker(renderChildren(children, listDepth), '*')
    if (tag === 'del' || tag === 's' || tag === 'strike') return wrapInlineMarker(renderChildren(children, listDepth), '~~')
    if (tag === 'a') {
      const href = safeHttpUrl(attrs.href)
      const label = cleanBlockLines(renderChildren(children, listDepth)).replace(/\n+/g, ' ')
      if (!href) return label
      return `[${label || href}](${href})`
    }
    if (tag === 'img') {
      const src = safeHttpUrl(attrs.src)
      const alt = stripInvisibleChars(attrs.alt || '').trim().replace(/\]/g, '\\]')
      if (!src) return alt
      return `![${alt}](${src})`
    }
    if (/^h[1-6]$/.test(tag)) {
      const level = Number(tag[1])
      const text = cleanBlockLines(renderChildren(children, listDepth)).replace(/\n+/g, ' ')
      return text ? `\n\n${'#'.repeat(level)} ${text}\n\n` : ''
    }
    if (tag === 'blockquote') {
      const inner = cleanBlockLines(renderChildren(children, listDepth))
      if (!inner) return ''
      const quoted = inner.split('\n').map(line => (line ? `> ${line}` : '>')).join('\n')
      return `\n\n${quoted}\n\n`
    }
    if (tag === 'ul') return renderList(node, false, listDepth)
    if (tag === 'ol') return renderList(node, true, listDepth)
    if (tag === 'table') return renderTable(node, listDepth)
    if (tag === 'p') {
      const inner = cleanBlockLines(renderChildren(children, listDepth))
      return inner ? `\n\n${inner}\n\n` : ''
    }
    if (tag === 'div') {
      const inner = renderChildren(children, listDepth)
      return inner.trim() ? `\n\n${inner.trim()}\n\n` : ''
    }
    return renderChildren(children, listDepth)
  }

  let output = renderNode(root, 0)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => {
      const trimmedEnd = line.replace(/[ \t]+$/, '')
      return /^ {2,}(?:[-*+]|\d+\.)\s/.test(trimmedEnd) ? trimmedEnd : trimmedEnd.replace(/^[ \t]+/, '')
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  for (let idx = 0; idx < codeBlocks.length; idx += 1) {
    output = output.replace(`\u0000CB${idx}\u0000`, () => codeBlocks[idx])
  }
  return output.trim()
}

export function htmlToMarkdown(html) {
  if (typeof html !== 'string' || !html.trim()) return ''
  return renderAstToMarkdown(parseHtmlToAst(html))
}

export function jsonMLToMarkdown(jsonML) {
  if (!Array.isArray(jsonML) || jsonML.length === 0) return ''
  const ast = jsonMLToAst(jsonML)
  return ast && typeof ast === 'object' ? renderAstToMarkdown(ast) : ''
}

function parseRichTextEnvelope(value) {
  let obj = null
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    obj = value
  } else if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null
    try {
      const parsed = JSON.parse(trimmed)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) obj = parsed
    } catch {
      return null
    }
  }
  if (!obj) return null
  let jsonMLValue = obj.jsonMLValue
  if (typeof jsonMLValue === 'string') {
    try {
      const parsed = JSON.parse(jsonMLValue)
      jsonMLValue = Array.isArray(parsed) ? parsed : null
    } catch {
      jsonMLValue = null
    }
  }
  const hasHtmlValue = typeof obj.htmlValue === 'string'
  const hasJsonMLValue = Array.isArray(jsonMLValue)
  if (!hasHtmlValue && !hasJsonMLValue) return null
  return {
    htmlValue: hasHtmlValue ? obj.htmlValue : '',
    jsonMLValue: hasJsonMLValue ? jsonMLValue : null,
  }
}

function looksLikeHtmlDocument(text) {
  const trimmed = text.trim()
  if (!trimmed.startsWith('<') || !trimmed.endsWith('>')) return false
  return /^<(?:article|p|div|section|main|ul|ol|h[1-6]|blockquote|table|pre)\b/i.test(trimmed)
}

export function normalizeRichDescription(rawDescription, rawFormatType = null) {
  const formatType = asString(rawFormatType).trim() || null
  const envelope = parseRichTextEnvelope(rawDescription)
  if (envelope) {
    const fromHtml = envelope.htmlValue ? htmlToMarkdown(envelope.htmlValue) : ''
    const converted = fromHtml || (envelope.jsonMLValue ? jsonMLToMarkdown(envelope.jsonMLValue) : '')
    return {
      description: converted,
      formatType: converted ? 'MARKDOWN' : formatType,
    }
  }

  const text = asString(rawDescription)
  if (!stripInvisibleChars(text).trim()) {
    return { description: '', formatType }
  }

  const upperFormat = (formatType || '').toUpperCase()
  if (upperFormat === 'RICHTEXT' || upperFormat === 'HTML') {
    const hasHtmlSyntax = /<\/?[a-z][\w:-]*(?:\s[^<>]*)?\/?>/i.test(text) || /&(?:#x[0-9a-f]+|#\d+|nbsp|amp|lt|gt|quot|apos);/i.test(text)
    if (hasHtmlSyntax) {
      const converted = htmlToMarkdown(text)
      return {
        description: converted,
        formatType: converted ? 'MARKDOWN' : formatType,
      }
    }
    return { description: stripInvisibleChars(text).trim() ? text : '', formatType }
  }

  if (upperFormat !== 'MARKDOWN' && looksLikeHtmlDocument(text)) {
    const converted = htmlToMarkdown(text)
    return {
      description: converted,
      formatType: converted ? 'MARKDOWN' : formatType,
    }
  }

  return { description: text, formatType }
}
