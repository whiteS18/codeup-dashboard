#!/usr/bin/env node

// src/mcp-server.js
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

// src/clone-utils.js
function isCommitShaRef(value) {
  return /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/i.test(String(value || "").trim());
}

// src/rich-text.js
function asString(value) {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}
var HTML_VOID_TAGS = /* @__PURE__ */ new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr"
]);
var HTML_SKIP_TAGS = /* @__PURE__ */ new Set(["script", "style", "noscript", "template"]);
var HTML_NAMED_ENTITIES = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  ldquo: "\u201C",
  rdquo: "\u201D",
  lsquo: "\u2018",
  rsquo: "\u2019",
  mdash: "\u2014",
  ndash: "\u2013",
  hellip: "\u2026",
  copy: "\xA9",
  reg: "\xAE",
  trade: "\u2122"
};
function decodeHtmlEntities(text2) {
  if (!text2 || !text2.includes("&")) return text2;
  return text2.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    if (entity[0] === "#") {
      const isHex = entity[1] === "x" || entity[1] === "X";
      const code = Number.parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      if (!Number.isInteger(code) || code < 0 || code > 1114111) return match;
      if (code === 160) return " ";
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    }
    const lower = entity.toLowerCase();
    return Object.hasOwn(HTML_NAMED_ENTITIES, lower) ? HTML_NAMED_ENTITIES[lower] : match;
  });
}
function stripInvisibleChars(text2) {
  return String(text2 || "").replace(/\u00a0/g, " ").replace(/[\u200b-\u200d\ufeff]/g, "");
}
function safeHttpUrl(url) {
  const trimmed = asString(url).trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}
function findHtmlTagEnd(html, startIndex) {
  let quote = "";
  for (let i = startIndex; i < html.length; i += 1) {
    const ch = html[i];
    if (quote) {
      if (ch === quote) quote = "";
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ">") {
      return i;
    }
  }
  return -1;
}
function parseHtmlAttrs(raw) {
  const attrs = {};
  if (!raw) return attrs;
  const attrRe = /([A-Za-z_:@][A-Za-z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = attrRe.exec(raw)) !== null) {
    const name = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? "";
    attrs[name] = decodeHtmlEntities(val);
  }
  return attrs;
}
function parseHtmlToAst(html) {
  const root = { tag: "root", attrs: {}, children: [] };
  const stack = [root];
  let i = 0;
  const len = html.length;
  while (i < len) {
    const lt = html.indexOf("<", i);
    if (lt < 0) {
      if (i < len) stack[stack.length - 1].children.push(decodeHtmlEntities(html.slice(i)));
      break;
    }
    if (lt > i) {
      stack[stack.length - 1].children.push(decodeHtmlEntities(html.slice(i, lt)));
    }
    if (html.startsWith("<!--", lt)) {
      const endComment = html.indexOf("-->", lt + 4);
      i = endComment >= 0 ? endComment + 3 : len;
      continue;
    }
    if (html[lt + 1] === "!" || html[lt + 1] === "?") {
      const gt2 = findHtmlTagEnd(html, lt + 2);
      i = gt2 >= 0 ? gt2 + 1 : len;
      continue;
    }
    const gt = findHtmlTagEnd(html, lt + 1);
    if (gt < 0) {
      stack[stack.length - 1].children.push(decodeHtmlEntities(html.slice(lt)));
      break;
    }
    const rawTag = html.slice(lt + 1, gt).trim();
    if (!rawTag) {
      i = gt + 1;
      continue;
    }
    if (rawTag[0] === "/") {
      const closeName = rawTag.slice(1).trim().split(/\s+/, 1)[0].toLowerCase();
      for (let s = stack.length - 1; s >= 1; s -= 1) {
        if (stack[s].tag === closeName) {
          stack.length = s;
          break;
        }
      }
      i = gt + 1;
      continue;
    }
    const tagMatch = /^([A-Za-z][A-Za-z0-9:_-]*)([\s\S]*)$/.exec(rawTag);
    if (!tagMatch) {
      stack[stack.length - 1].children.push(decodeHtmlEntities(html.slice(lt, gt + 1)));
      i = gt + 1;
      continue;
    }
    const tag = tagMatch[1].toLowerCase();
    let attrPart = tagMatch[2] || "";
    const selfClosing = /\/\s*$/.test(attrPart);
    if (selfClosing) attrPart = attrPart.replace(/\/\s*$/, "");
    if (HTML_SKIP_TAGS.has(tag)) {
      if (!selfClosing) {
        const closeRe = new RegExp(`</${tag}\\s*>`, "i");
        const rest = html.slice(gt + 1);
        const closeMatch = closeRe.exec(rest);
        i = closeMatch ? gt + 1 + closeMatch.index + closeMatch[0].length : len;
      } else {
        i = gt + 1;
      }
      continue;
    }
    const node = { tag, attrs: parseHtmlAttrs(attrPart), children: [] };
    stack[stack.length - 1].children.push(node);
    if (!selfClosing && !HTML_VOID_TAGS.has(tag) && stack.length < 128) {
      stack.push(node);
    }
    i = gt + 1;
  }
  return root;
}
function jsonMLToAst(node, depth = 0) {
  if (typeof node === "string") return node;
  if (!Array.isArray(node) || node.length === 0 || depth > 64) return "";
  const tag = typeof node[0] === "string" ? node[0].toLowerCase() : "span";
  let attrs = {};
  let startIndex = 1;
  if (node[1] && typeof node[1] === "object" && !Array.isArray(node[1])) {
    attrs = Object.fromEntries(
      Object.entries(node[1]).map(([key, val]) => [key.toLowerCase(), typeof val === "string" ? val : String(val ?? "")])
    );
    startIndex = 2;
  }
  if (HTML_SKIP_TAGS.has(tag)) return "";
  const children = [];
  for (let idx = startIndex; idx < node.length; idx += 1) {
    const child = jsonMLToAst(node[idx], depth + 1);
    if (child !== "") children.push(child);
  }
  return { tag, attrs, children };
}
function extractPreText(node) {
  if (typeof node === "string") return node;
  if (!node || typeof node !== "object") return "";
  if (node.tag === "br") return "\n";
  const inner = (node.children || []).map(extractPreText).join("");
  if (node.tag === "p" || node.tag === "div") return `${inner}
`;
  return inner;
}
function detectCodeLanguage(node) {
  const candidates = [node?.attrs?.["data-language"], node?.attrs?.class];
  for (const child of node?.children || []) {
    if (child && typeof child === "object" && child.tag === "code") {
      candidates.push(child.attrs?.["data-language"], child.attrs?.class);
    }
  }
  for (const raw of candidates) {
    const text2 = asString(raw).trim();
    if (!text2) continue;
    const match = /(?:^|\s)(?:language|lang)-([A-Za-z0-9_+#.-]+)/i.exec(text2);
    if (match) return match[1];
    if (/^[A-Za-z0-9_+#.-]+$/.test(text2) && !text2.includes("4ever")) return text2;
  }
  return "";
}
function wrapInlineMarker(content, marker) {
  const cleaned = stripInvisibleChars(content);
  const core = cleaned.trim();
  if (!core) return "";
  const lead = /^\s/.test(cleaned) ? " " : "";
  const trail = /\s$/.test(cleaned) ? " " : "";
  return `${lead}${marker}${core}${marker}${trail}`;
}
function wrapInlineCode(content) {
  const cleaned = stripInvisibleChars(content);
  const core = cleaned.trim();
  if (!core) return "";
  const lead = /^\s/.test(cleaned) ? " " : "";
  const trail = /\s$/.test(cleaned) ? " " : "";
  let ticks = "`";
  while (core.includes(ticks)) ticks += "`";
  const pad = core.startsWith("`") || core.endsWith("`") ? " " : "";
  return `${lead}${ticks}${pad}${core}${pad}${ticks}${trail}`;
}
function cleanBlockLines(text2) {
  return stripInvisibleChars(text2).replace(/\r\n?/g, "\n").split("\n").map((line) => line.trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
function renderAstToMarkdown(root) {
  const codeBlocks = [];
  function renderChildren(children, listDepth) {
    return (children || []).map((child) => renderNode(child, listDepth)).join("");
  }
  function renderList(listNode, ordered, listDepth) {
    const items = [];
    let index = 1;
    const indent = "  ".repeat(listDepth);
    for (const child of listNode.children || []) {
      if (!child || typeof child !== "object") continue;
      if (child.tag === "ul" || child.tag === "ol") {
        const nested = renderList(child, child.tag === "ol", listDepth + 1);
        if (nested) items.push(nested);
        continue;
      }
      if (child.tag !== "li") continue;
      let checkbox = "";
      const checkedAttr = child.attrs?.["data-checked"];
      if (checkedAttr === "true") checkbox = "[x] ";
      else if (checkedAttr === "false") checkbox = "[ ] ";
      const inlineChildren = [];
      const nestedLists = [];
      for (const liChild of child.children || []) {
        if (liChild && typeof liChild === "object" && (liChild.tag === "ul" || liChild.tag === "ol")) {
          nestedLists.push(liChild);
        } else if (liChild && typeof liChild === "object" && liChild.tag === "input" && liChild.attrs?.type === "checkbox") {
          if (!checkbox) checkbox = Object.hasOwn(liChild.attrs, "checked") ? "[x] " : "[ ] ";
        } else {
          inlineChildren.push(liChild);
        }
      }
      const body = cleanBlockLines(renderChildren(inlineChildren, listDepth));
      const nestedParts = nestedLists.map((sub) => renderList(sub, sub.tag === "ol", listDepth + 1)).filter(Boolean);
      if (!body && nestedParts.length === 0) continue;
      const bullet = ordered ? `${index++}. ` : "- ";
      const lines = body ? body.split("\n") : [""];
      const firstLine = `${indent}${bullet}${checkbox}${lines[0]}`;
      const continuationIndent = `${indent}${" ".repeat(bullet.length)}`;
      const restLines = lines.slice(1).map((line) => line ? `${continuationIndent}${line}` : "");
      const entry = [firstLine, ...restLines, ...nestedParts].join("\n");
      items.push(entry);
    }
    if (items.length === 0) return "";
    const rendered = items.join("\n");
    return listDepth === 0 ? `

${rendered}

` : rendered;
  }
  function renderTable(tableNode, listDepth) {
    const rows = [];
    const collectRows = (node) => {
      if (!node || typeof node !== "object") return;
      if (node.tag === "tr") {
        const cells = [];
        for (const cell of node.children || []) {
          if (!cell || typeof cell !== "object") continue;
          if (cell.tag !== "th" && cell.tag !== "td") continue;
          const cellText = cleanBlockLines(renderChildren(cell.children, listDepth)).replace(/\n+/g, " ").replace(/\|/g, "\\|");
          cells.push(cellText);
        }
        if (cells.some(Boolean)) rows.push(cells);
        return;
      }
      for (const child of node.children || []) collectRows(child);
    };
    collectRows(tableNode);
    if (rows.length === 0) return "";
    const colCount = Math.max(...rows.map((row) => row.length));
    const padRow = (row) => `| ${Array.from({ length: colCount }, (_, idx) => row[idx] || "").join(" | ")} |`;
    const header2 = padRow(rows[0]);
    const separator = `| ${Array.from({ length: colCount }, () => "---").join(" | ")} |`;
    const body = rows.slice(1).map(padRow);
    return `

${[header2, separator, ...body].join("\n")}

`;
  }
  function renderNode(node, listDepth) {
    if (typeof node === "string") {
      return stripInvisibleChars(node).replace(/[ \t\r\n]+/g, " ");
    }
    if (!node || typeof node !== "object") return "";
    const { tag, attrs = {}, children = [] } = node;
    if (tag === "br") return "\n";
    if (tag === "hr") return "\n\n---\n\n";
    if (tag === "pre") {
      const rawCode = stripInvisibleChars(extractPreText(node)).replace(/\r\n?/g, "\n").replace(/\n$/, "");
      if (!rawCode.trim()) return "";
      const lang = detectCodeLanguage(node);
      let fence = "```";
      while (rawCode.includes(fence)) fence += "`";
      const block = `${fence}${lang}
${rawCode}
${fence}`;
      const token = `\0CB${codeBlocks.length}\0`;
      codeBlocks.push(block);
      return `

${token}

`;
    }
    if (tag === "code") return wrapInlineCode(renderChildren(children, listDepth));
    if (tag === "strong" || tag === "b") return wrapInlineMarker(renderChildren(children, listDepth), "**");
    if (tag === "em" || tag === "i") return wrapInlineMarker(renderChildren(children, listDepth), "*");
    if (tag === "del" || tag === "s" || tag === "strike") return wrapInlineMarker(renderChildren(children, listDepth), "~~");
    if (tag === "a") {
      const href = safeHttpUrl(attrs.href);
      const label = cleanBlockLines(renderChildren(children, listDepth)).replace(/\n+/g, " ");
      if (!href) return label;
      return `[${label || href}](${href})`;
    }
    if (tag === "img") {
      const src = safeHttpUrl(attrs.src);
      const alt = stripInvisibleChars(attrs.alt || "").trim().replace(/\]/g, "\\]");
      if (!src) return alt;
      return `![${alt}](${src})`;
    }
    if (/^h[1-6]$/.test(tag)) {
      const level = Number(tag[1]);
      const text2 = cleanBlockLines(renderChildren(children, listDepth)).replace(/\n+/g, " ");
      return text2 ? `

${"#".repeat(level)} ${text2}

` : "";
    }
    if (tag === "blockquote") {
      const inner = cleanBlockLines(renderChildren(children, listDepth));
      if (!inner) return "";
      const quoted = inner.split("\n").map((line) => line ? `> ${line}` : ">").join("\n");
      return `

${quoted}

`;
    }
    if (tag === "ul") return renderList(node, false, listDepth);
    if (tag === "ol") return renderList(node, true, listDepth);
    if (tag === "table") return renderTable(node, listDepth);
    if (tag === "p") {
      const inner = cleanBlockLines(renderChildren(children, listDepth));
      return inner ? `

${inner}

` : "";
    }
    if (tag === "div") {
      const inner = renderChildren(children, listDepth);
      return inner.trim() ? `

${inner.trim()}

` : "";
    }
    return renderChildren(children, listDepth);
  }
  let output = renderNode(root, 0).replace(/\r\n?/g, "\n").split("\n").map((line) => {
    const trimmedEnd = line.replace(/[ \t]+$/, "");
    return /^ {2,}(?:[-*+]|\d+\.)\s/.test(trimmedEnd) ? trimmedEnd : trimmedEnd.replace(/^[ \t]+/, "");
  }).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  for (let idx = 0; idx < codeBlocks.length; idx += 1) {
    output = output.replace(`\0CB${idx}\0`, () => codeBlocks[idx]);
  }
  return output.trim();
}
function htmlToMarkdown(html) {
  if (typeof html !== "string" || !html.trim()) return "";
  return renderAstToMarkdown(parseHtmlToAst(html));
}
function jsonMLToMarkdown(jsonML) {
  if (!Array.isArray(jsonML) || jsonML.length === 0) return "";
  const ast = jsonMLToAst(jsonML);
  return ast && typeof ast === "object" ? renderAstToMarkdown(ast) : "";
}
function parseRichTextEnvelope(value) {
  let obj = null;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    obj = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) return null;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) obj = parsed;
    } catch {
      return null;
    }
  }
  if (!obj) return null;
  let jsonMLValue = obj.jsonMLValue;
  if (typeof jsonMLValue === "string") {
    try {
      const parsed = JSON.parse(jsonMLValue);
      jsonMLValue = Array.isArray(parsed) ? parsed : null;
    } catch {
      jsonMLValue = null;
    }
  }
  const hasHtmlValue = typeof obj.htmlValue === "string";
  const hasJsonMLValue = Array.isArray(jsonMLValue);
  if (!hasHtmlValue && !hasJsonMLValue) return null;
  return {
    htmlValue: hasHtmlValue ? obj.htmlValue : "",
    jsonMLValue: hasJsonMLValue ? jsonMLValue : null
  };
}
function looksLikeHtmlDocument(text2) {
  const trimmed = text2.trim();
  if (!trimmed.startsWith("<") || !trimmed.endsWith(">")) return false;
  return /^<(?:article|p|div|section|main|ul|ol|h[1-6]|blockquote|table|pre)\b/i.test(trimmed);
}
function normalizeRichDescription(rawDescription, rawFormatType = null) {
  const formatType = asString(rawFormatType).trim() || null;
  const envelope = parseRichTextEnvelope(rawDescription);
  if (envelope) {
    const fromHtml = envelope.htmlValue ? htmlToMarkdown(envelope.htmlValue) : "";
    const converted = fromHtml || (envelope.jsonMLValue ? jsonMLToMarkdown(envelope.jsonMLValue) : "");
    return {
      description: converted,
      formatType: converted ? "MARKDOWN" : formatType
    };
  }
  const text2 = asString(rawDescription);
  if (!stripInvisibleChars(text2).trim()) {
    return { description: "", formatType };
  }
  const upperFormat = (formatType || "").toUpperCase();
  if (upperFormat === "RICHTEXT" || upperFormat === "HTML") {
    const hasHtmlSyntax = /<\/?[a-z][\w:-]*(?:\s[^<>]*)?\/?>/i.test(text2) || /&(?:#x[0-9a-f]+|#\d+|nbsp|amp|lt|gt|quot|apos);/i.test(text2);
    if (hasHtmlSyntax) {
      const converted = htmlToMarkdown(text2);
      return {
        description: converted,
        formatType: converted ? "MARKDOWN" : formatType
      };
    }
    return { description: stripInvisibleChars(text2).trim() ? text2 : "", formatType };
  }
  if (upperFormat !== "MARKDOWN" && looksLikeHtmlDocument(text2)) {
    const converted = htmlToMarkdown(text2);
    return {
      description: converted,
      formatType: converted ? "MARKDOWN" : formatType
    };
  }
  return { description: text2, formatType };
}

// src/codeup.js
var CODEUP_API_BASE_URL = "https://openapi-rdc.aliyuncs.com";
var CATEGORY = "Req,Task,Bug";
var PAGE_SIZE = 200;
var DEFAULT_WORKITEM_PAGE_SIZE = 20;
var MAX_WORKITEM_PAGE_SIZE = 200;
var MAX_PROJECT_PAGES = 50;
var MAX_WORKITEM_PAGES = 50;
var SCOPES = /* @__PURE__ */ new Set(["all", "assigned", "participant", "related"]);
var PR_STATES = /* @__PURE__ */ new Set(["all", "open", "merged", "closed"]);
var CodeupError = class extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "CodeupError";
    this.code = code;
    this.details = details;
  }
};
function asString2(value) {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}
function required(value, name) {
  const result = asString2(value).trim();
  if (!result) throw new CodeupError("bad-request", `\u7F3A\u5C11\u8BF7\u6C42\u53C2\u6570 ${name}\u3002`);
  return result;
}
function cleanToken(token) {
  const value = required(token, "token");
  if (/[\r\n]/.test(value)) {
    throw new CodeupError("bad-request", "\u8BBF\u95EE\u4EE4\u724C\u683C\u5F0F\u65E0\u6548\u3002");
  }
  return value;
}
function cleanScope(scope) {
  const value = asString2(scope).trim() || "all";
  if (!SCOPES.has(value)) {
    throw new CodeupError("bad-request", "\u5DE5\u4F5C\u9879\u8303\u56F4\u5FC5\u987B\u662F all\u3001related\u3001assigned \u6216 participant\u3002");
  }
  return value;
}
function cleanPrState(state) {
  const value = asString2(state).trim().toLowerCase() || "all";
  if (!PR_STATES.has(value)) {
    throw new CodeupError("bad-request", "PR \u72B6\u6001\u5FC5\u987B\u662F all\u3001open\u3001merged \u6216 closed\u3002");
  }
  return value;
}
function parseCodeupPrId(value) {
  const raw = required(value, "pullRequestId");
  const hashIndex = raw.lastIndexOf("#");
  if (hashIndex <= 0) {
    throw new CodeupError("bad-request", "Codeup \u5408\u5E76\u8BF7\u6C42\u6807\u8BC6\u65E0\u6548\u3002");
  }
  const repositoryId = raw.slice(0, hashIndex).trim();
  const localId = raw.slice(hashIndex + 1).trim();
  if (!repositoryId || !/^\d+$/.test(localId)) {
    throw new CodeupError("bad-request", "Codeup \u5408\u5E76\u8BF7\u6C42\u6807\u8BC6\u65E0\u6548\u3002");
  }
  return { repositoryId, localId };
}
function normalizeCodeupPrState(rawState) {
  const upper = asString2(rawState).trim().toUpperCase();
  if (upper === "MERGED") return "merged";
  if (upper === "CLOSED") return "closed";
  return "open";
}
function normalizeCodeupPrPerson(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const id = asString2(value.userId ?? value.id ?? value.aliyunPk).trim();
  const name = asString2(value.name || value.username).trim();
  if (!id && !name) return null;
  const reviewStatus = asString2(value.reviewOpinionStatus).trim();
  return reviewStatus ? { id: id || name, name: name || id, status: reviewStatus } : { id: id || name, name: name || id };
}
function normalizeChangeRequest(raw, organizationId = "", repoMap = null) {
  if (!raw || typeof raw !== "object") return null;
  const projectId = asString2(raw.projectId ?? raw.targetProjectId ?? raw.sourceProjectId).trim();
  const localIdNum = Number(raw.localId);
  const localId = Number.isSafeInteger(localIdNum) && localIdNum > 0 ? localIdNum : null;
  const id = projectId && localId !== null ? `${projectId}#${localId}` : asString2(raw.id).trim();
  if (!id) return null;
  const webUrl = asString2(raw.webUrl || raw.detailUrl).trim();
  const matchedRepo = projectId && repoMap ? repoMap.get(projectId) : null;
  const repositoryName = asString2(raw.nameWithNamespace || raw.pathWithNamespace).trim() || matchedRepo?.fullName || extractCodeupRepoPathFromUrl(webUrl) || projectId;
  const rawState = asString2(raw.state || raw.status).trim();
  const state = normalizeCodeupPrState(rawState);
  const reviewers = Array.isArray(raw.reviewers) ? raw.reviewers.map(normalizeCodeupPrPerson).filter(Boolean) : [];
  const assignees = Array.isArray(raw.assignees) ? raw.assignees.map(normalizeCodeupPrPerson).filter(Boolean) : [];
  const commentsCount = Number.isInteger(raw.totalCommentCount) ? raw.totalCommentCount : null;
  return {
    id,
    number: localId,
    serialNumber: localId !== null ? `!${localId}` : id,
    organizationId: asString2(organizationId).trim(),
    repositoryId: projectId,
    repositoryName,
    title: asString2(raw.title).trim() || (localId !== null ? `!${localId}` : id),
    description: asString2(raw.description),
    formatType: "MARKDOWN",
    state,
    rawState,
    draft: Boolean(raw.workInProgress),
    sourceBranch: asString2(raw.sourceBranch).trim(),
    targetBranch: asString2(raw.targetBranch).trim(),
    author: normalizeCodeupPrPerson(raw.author),
    reviewers,
    assignees,
    labels: labels(raw.labels),
    hasConflict: typeof raw.hasConflict === "boolean" ? raw.hasConflict : null,
    commentsCount,
    commitsCount: null,
    additions: null,
    deletions: null,
    changedFiles: null,
    webUrl,
    gmtCreate: time(raw.createdAt ?? raw.gmtCreate),
    gmtModified: time(raw.updatedAt ?? raw.gmtModified ?? raw.createdAt),
    mergedAt: state === "merged" ? time(raw.mergedAt ?? raw.updatedAt) : null
  };
}
function cleanPageSize(pageSize) {
  if (pageSize === void 0 || pageSize === null) return DEFAULT_WORKITEM_PAGE_SIZE;
  const value = Number(pageSize);
  if (!Number.isInteger(value) || value < 1 || value > MAX_WORKITEM_PAGE_SIZE) {
    throw new CodeupError("bad-request", "\u5206\u9875\u5927\u5C0F\u65E0\u6548\u3002");
  }
  return value;
}
function cleanCursor(cursor) {
  if (cursor === void 0 || cursor === null) return null;
  if (typeof cursor !== "object" || Array.isArray(cursor)) {
    throw new CodeupError("bad-request", "\u5206\u9875\u6E38\u6807\u65E0\u6548\u3002");
  }
  const projectIndex = Number(cursor.projectIndex);
  const page = Number(cursor.page);
  const offset = Number(cursor.offset);
  const anchorId = cursor.anchorId === void 0 || cursor.anchorId === null ? "" : asString2(cursor.anchorId);
  if (!Number.isInteger(projectIndex) || projectIndex < 0 || !Number.isInteger(page) || page < 1 || !Number.isInteger(offset) || offset < 0 || anchorId.length > 200) {
    throw new CodeupError("bad-request", "\u5206\u9875\u6E38\u6807\u65E0\u6548\u3002");
  }
  return { projectIndex, page, offset, anchorId };
}
function person(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return { id: asString2(value.id), name: asString2(value.name) };
}
function people(value) {
  return Array.isArray(value) ? value.map(person).filter(Boolean) : [];
}
function reference(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return { id: asString2(value.id), name: asString2(value.name) };
}
function status(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return {
    id: asString2(value.id),
    name: asString2(value.name),
    displayName: asString2(value.displayName),
    nameEn: asString2(value.nameEn)
  };
}
function time(value) {
  if (value === null || value === void 0 || value === "") return null;
  const normalized = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof normalized !== "number" && typeof normalized !== "string") return null;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
function header(response, name) {
  const headers = response?.headers;
  if (!headers) return null;
  if (typeof headers.get === "function") {
    const value = headers.get(name);
    if (value !== null && value !== void 0 && value !== "") return value;
  }
  if (typeof headers === "object") {
    const key = Object.keys(headers).find((item) => item.toLowerCase() === name.toLowerCase());
    if (key) return headers[key];
  }
  return null;
}
function positiveInteger(value) {
  const number = Number.parseInt(value, 10);
  return Number.isSafeInteger(number) && number >= 0 ? number : null;
}
function hasNextPage(response, rows, page, perPage = PAGE_SIZE) {
  const totalPages = positiveInteger(header(response, "x-total-pages"));
  if (totalPages !== null) return page < totalPages;
  const total = positiveInteger(header(response, "x-total"));
  if (total !== null) return page * perPage < total;
  const nextPage = positiveInteger(header(response, "x-next-page"));
  if (nextPage !== null) return nextPage > page;
  return rows.length === perPage;
}
function normalizeUser(value) {
  return {
    id: asString2(value?.id),
    name: asString2(value?.name),
    username: asString2(value?.username),
    email: asString2(value?.email),
    lastOrganization: asString2(value?.lastOrganization)
  };
}
function normalizeOrganization(value) {
  return {
    id: asString2(value?.id),
    name: asString2(value?.name),
    description: asString2(value?.description)
  };
}
function normalizeProject(value) {
  return {
    id: asString2(value?.id),
    name: asString2(value?.name),
    description: asString2(value?.description),
    customCode: asString2(value?.customCode),
    scope: asString2(value?.scope),
    logicalStatus: asString2(value?.logicalStatus),
    status: status(value?.status),
    gmtCreate: time(value?.gmtCreate),
    gmtModified: time(value?.gmtModified)
  };
}
function customFieldValues(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((field) => field && typeof field === "object").map((field) => {
    const rawValues = Array.isArray(field.values) ? field.values : [];
    const values = rawValues.map((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        return { identifier: "", displayValue: asString2(entry) };
      }
      return {
        identifier: asString2(entry.identifier),
        displayValue: asString2(entry.displayValue) || asString2(entry.identifier)
      };
    });
    const displayValues = values.map((entry) => entry.displayValue).filter(Boolean);
    return {
      fieldId: asString2(field.fieldId),
      fieldName: asString2(field.fieldName),
      fieldFormat: asString2(field.fieldFormat),
      values,
      displayValues,
      displayValue: displayValues.join(", ")
    };
  });
}
function labels(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((label) => label && typeof label === "object").map((label) => ({
    id: asString2(label.id),
    name: asString2(label.name),
    color: asString2(label.color)
  }));
}
var WORKITEM_CATEGORY_PATHS = {
  req: "req",
  bug: "bug",
  task: "task",
  risk: "risk",
  request: "request",
  topic: "topic"
};
function workitemCategoryPath(raw) {
  const category = asString2(raw?.categoryId).trim().toLowerCase();
  if (Object.hasOwn(WORKITEM_CATEGORY_PATHS, category)) return WORKITEM_CATEGORY_PATHS[category];
  const name = asString2(raw?.workitemType?.name).trim().toLowerCase();
  if (!name) return "";
  if (name === "bug" || name === "defect" || name.includes("\u7F3A\u9677")) return "bug";
  if (name === "task" || name.includes("\u4EFB\u52A1")) return "task";
  if (name === "req" || name === "requirement" || name.includes("\u9700\u6C42")) return "req";
  if (name === "risk" || name.includes("\u98CE\u9669")) return "risk";
  if (name === "request" || name.includes("\u8BF7\u6C42")) return "request";
  if (name === "topic" || name.includes("\u4E3B\u9898")) return "topic";
  return "";
}
function workitemWebUrl(raw, project) {
  const existing = asString2(raw?.webUrl || raw?.url || raw?.detailUrl).trim();
  if (existing) return existing;
  const spaceId = asString2(raw?.space?.id || project?.id).trim();
  const id = asString2(raw?.id).trim();
  const categoryPath = workitemCategoryPath(raw);
  if (!spaceId || !id || !categoryPath) return "";
  return `https://devops.aliyun.com/projex/project/${encodeURIComponent(spaceId)}/${categoryPath}/${encodeURIComponent(id)}`;
}
function normalizeWorkitem(value, project) {
  const subject = asString2(value?.subject);
  const normalizedDescription = normalizeRichDescription(value?.description, value?.formatType);
  return {
    id: asString2(value?.id),
    subject,
    title: subject,
    description: normalizedDescription.description,
    formatType: normalizedDescription.formatType,
    categoryId: asString2(value?.categoryId) || null,
    parentId: asString2(value?.parentId) || null,
    webUrl: workitemWebUrl(value, project),
    logicalStatus: asString2(value?.logicalStatus) || null,
    serialNumber: asString2(value?.serialNumber) || null,
    status: status(value?.status),
    statusStageId: asString2(value?.statusStageId) || null,
    assignedTo: person(value?.assignedTo),
    participants: people(value?.participants),
    trackers: people(value?.trackers),
    space: reference(value?.space) ?? (project ? { id: project.id, name: project.name } : null),
    workitemType: reference(value?.workitemType),
    creator: person(value?.creator),
    modifier: person(value?.modifier),
    verifier: person(value?.verifier),
    labels: labels(value?.labels),
    customFieldValues: customFieldValues(value?.customFieldValues),
    gmtCreate: time(value?.gmtCreate),
    gmtModified: time(value?.gmtModified),
    updateStatusAt: time(value?.updateStatusAt)
  };
}
function arrayBody(result) {
  if (!Array.isArray(result.data)) {
    throw new CodeupError("invalid-response", "\u4E91\u6548\u8FD4\u56DE\u7684\u6570\u636E\u7ED3\u6784\u65E0\u6548\u3002");
  }
  return result.data;
}
function objectBody(result) {
  if (!result.data || typeof result.data !== "object" || Array.isArray(result.data)) {
    throw new CodeupError("invalid-response", "\u4E91\u6548\u8FD4\u56DE\u7684\u6570\u636E\u7ED3\u6784\u65E0\u6548\u3002");
  }
  return result.data;
}
function errorDetailFromBody(text2) {
  const raw = asString2(text2).trim();
  if (!raw) return "";
  try {
    const parsed = JSON.parse(raw);
    const message = asString2(parsed?.errorMessage || parsed?.message || parsed?.errorMsg || parsed?.errorCode).trim();
    return message.replace(/[\r\n]+/g, " ").slice(0, 300);
  } catch {
    return "";
  }
}
function httpError(statusCode, bodyText = "") {
  const detail = errorDetailFromBody(bodyText);
  const suffix = detail ? `\uFF1A${detail}` : "";
  if (statusCode === 401 || statusCode === 403) {
    return new CodeupError("permission-denied", `\u4E91\u6548\u8BA4\u8BC1\u6216\u6743\u9650\u68C0\u67E5\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u4EE4\u724C\u6743\u9650${suffix}`, { status: statusCode, detail });
  }
  if (statusCode === 404) {
    return new CodeupError("not-found", `\u672A\u627E\u5230\u8BF7\u6C42\u7684\u4E91\u6548\u8D44\u6E90${suffix}`, { status: statusCode, detail });
  }
  if (statusCode === 429) {
    return new CodeupError("rate-limited", `\u4E91\u6548\u8BF7\u6C42\u8FC7\u4E8E\u9891\u7E41\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5${suffix}`, { status: statusCode, detail });
  }
  return new CodeupError("http-error", `\u4E91\u6548\u8BF7\u6C42\u5931\u8D25\uFF08HTTP ${statusCode || "\u672A\u77E5"}\uFF09${suffix}\u3002`, { status: statusCode || 0, detail });
}
function extractRecordArray(data) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") {
    for (const key of ["result", "records", "items", "data"]) {
      if (Array.isArray(data[key])) return data[key];
    }
  }
  return [];
}
function isGitCloneUrl(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || /[\s\r\n\0]/.test(trimmed) || trimmed.startsWith("-")) return false;
  if (/^(https?|ssh):\/\/.+/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return Boolean(parsed.hostname);
    } catch {
      return false;
    }
  }
  return /^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+:[^\s]+$/.test(trimmed);
}
function isSshGitUrl(value) {
  const trimmed = asString2(value).trim();
  return isGitCloneUrl(trimmed) && (/^ssh:\/\//i.test(trimmed) || /^[A-Za-z0-9._-]+@/.test(trimmed));
}
function isHttpGitUrl(value) {
  const trimmed = asString2(value).trim();
  return isGitCloneUrl(trimmed) && /^https?:\/\//i.test(trimmed);
}
function normalizeCodeupHttpUrl(rawUrl) {
  const trimmed = asString2(rawUrl).trim();
  if (!isHttpGitUrl(trimmed)) return "";
  try {
    const parsed = new URL(trimmed);
    if (!/codeup\.aliyun\.com$/i.test(parsed.hostname)) return trimmed;
    const repoPath = extractCodeupRepoPathFromUrl(trimmed);
    return repoPath ? `${parsed.origin}/${repoPath}.git` : "";
  } catch {
    return "";
  }
}
function extractCodeupRepoPathFromUrl(rawUrl) {
  const trimmed = asString2(rawUrl).trim();
  if (!trimmed || /[\s\r\n\0]/.test(trimmed)) return "";
  const scpMatch = /^git@codeup\.aliyun\.com:(.+?)(?:\.git)?\/?$/i.exec(trimmed);
  if (scpMatch) {
    const segments2 = scpMatch[1].split("/").filter(Boolean);
    return segments2.length >= 2 ? segments2.join("/") : "";
  }
  if (!/^https?:\/\//i.test(trimmed)) return "";
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return "";
  }
  if (!/codeup\.aliyun\.com$/i.test(parsed.hostname)) return "";
  const rawSegments = parsed.pathname.split("/").filter(Boolean);
  const stopTokens = /* @__PURE__ */ new Set(["tree", "blob", "commit", "commits", "merge_request", "merge_requests", "pulls", "branches", "-"]);
  const segments = [];
  for (const segment of rawSegments) {
    if (stopTokens.has(segment)) break;
    segments.push(segment);
  }
  if (segments.length === 0) return "";
  segments[segments.length - 1] = segments[segments.length - 1].replace(/\.git$/i, "");
  if (segments.length < 2 || segments.some((s) => !s || s === "." || s === "..")) return "";
  return segments.join("/");
}
function sanitizeRepoDirName(value) {
  const raw = asString2(value).trim().replace(/\.git$/i, "");
  if (!raw || raw === "." || raw === "..") return "";
  if (/[\\/\0\r\n]/.test(raw) || raw.startsWith("-")) return "";
  return raw;
}
function dirNameFromUrl(rawUrl) {
  const trimmed = asString2(rawUrl).trim();
  if (!trimmed) return "";
  const scpMatch = /^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+:(.+)$/.exec(trimmed);
  if (scpMatch) {
    const last = scpMatch[1].split("/").filter(Boolean).pop();
    return sanitizeRepoDirName(last);
  }
  try {
    const parsed = new URL(trimmed);
    const last = parsed.pathname.split("/").filter(Boolean).pop();
    return sanitizeRepoDirName(last);
  } catch {
    return "";
  }
}
function splitFieldTokens(text2) {
  const raw = asString2(text2).trim();
  if (!raw) return [];
  return raw.split(/[\r\n,;，；]+/).map((item) => item.trim()).filter(Boolean);
}
function normalizeCandidateToken(token, fallbackName = "") {
  const value = asString2(token).trim();
  if (!value) return null;
  if (/^\d+$/.test(value)) {
    return { repoId: value, repoPath: "", url: "", name: asString2(fallbackName).trim() };
  }
  if (isGitCloneUrl(value) || /^https?:\/\//i.test(value)) {
    const repoPath = extractCodeupRepoPathFromUrl(value);
    return { repoId: "", repoPath, url: value, name: asString2(fallbackName).trim() };
  }
  const pathSegments = value.split("/").filter(Boolean);
  if (pathSegments.length >= 2 && !/\s/.test(value) && !pathSegments.some((s) => s === "." || s === "..")) {
    return { repoId: "", repoPath: pathSegments.join("/").replace(/\.git$/i, ""), url: "", name: asString2(fallbackName).trim() };
  }
  return { repoId: "", repoPath: "", url: "", name: value };
}
function branchFromExtRecord(record) {
  if (!record || typeof record !== "object") return "";
  const explicit = asString2(
    record.branchName ?? record.branch ?? record.localBranch ?? record.ref ?? record.sourceBranch
  ).trim();
  if (explicit) return isCommitShaRef(explicit) ? "" : explicit;
  const url = asString2(record.url || record.extResourceUrl).trim();
  if (!url) return "";
  try {
    const segments = new URL(url).pathname.split("/").filter(Boolean);
    const treeIndex = segments.findIndex((segment) => segment === "tree");
    if (treeIndex < 0 || treeIndex + 1 >= segments.length) return "";
    const branch = segments.slice(treeIndex + 1).map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    }).join("/");
    return isCommitShaRef(branch) ? "" : branch;
  } catch {
    return "";
  }
}
function collectWorkitemRepoCandidates(rawWorkitem, extRecords) {
  const candidates = [];
  for (const record of extRecords) {
    if (!record || typeof record !== "object") continue;
    const category = asString2(record.category).trim().toLowerCase();
    const url = asString2(record.url || record.extResourceUrl).trim();
    const repoId = asString2(record.projectId || record.repositoryId || record.repoId).trim();
    const name = asString2(record.projectName || record.repositoryName || record.repoName).trim();
    if (category === "changerequest" && !repoId && !extractCodeupRepoPathFromUrl(url)) continue;
    if (!repoId && !url) continue;
    candidates.push({
      repoId,
      repoPath: extractCodeupRepoPathFromUrl(url),
      url,
      name,
      branch: branchFromExtRecord(record)
    });
  }
  for (const fieldKey of ["repositories", "relatedRepositories", "associatedCodes", "associatedCodeSources"]) {
    const list = rawWorkitem?.[fieldKey];
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      if (typeof entry === "string" || typeof entry === "number") {
        const candidate = normalizeCandidateToken(asString2(entry));
        if (candidate) candidates.push(candidate);
      } else if (entry && typeof entry === "object") {
        const repoId = asString2(entry.id || entry.repositoryId || entry.projectId || entry.repoId).trim();
        const url = asString2(entry.httpUrlToRepo || entry.httpUrlToRepository || entry.sshUrlToRepo || entry.webUrl || entry.url).trim();
        const repoPath = asString2(entry.pathWithNamespace).trim() || extractCodeupRepoPathFromUrl(url);
        const name = asString2(entry.path || entry.name).trim();
        if (repoId || repoPath || url || name) {
          candidates.push({ repoId, repoPath, url, name, directRepo: entry });
        }
      }
    }
  }
  const fields = Array.isArray(rawWorkitem?.customFieldValues) ? rawWorkitem.customFieldValues : [];
  for (const field of fields) {
    if (!field || typeof field !== "object") continue;
    const fieldName = asString2(field.fieldName);
    const fieldId = asString2(field.fieldId);
    if (!/(仓库|代码库|repositor|git\s*repo)/i.test(fieldName) && !/(repo|codeup)/i.test(fieldId)) continue;
    const values = Array.isArray(field.values) ? field.values : [];
    for (const entry of values) {
      if (typeof entry === "string" || typeof entry === "number") {
        for (const token of splitFieldTokens(asString2(entry))) {
          const candidate = normalizeCandidateToken(token);
          if (candidate) candidates.push(candidate);
        }
        continue;
      }
      if (!entry || typeof entry !== "object") continue;
      const identifier = asString2(entry.identifier).trim();
      const displayValue = asString2(entry.displayValue).trim();
      if (identifier && (/^\d+$/.test(identifier) || identifier.includes("/") || isGitCloneUrl(identifier))) {
        const candidate = normalizeCandidateToken(identifier, displayValue);
        if (candidate) candidates.push(candidate);
      } else if (displayValue) {
        for (const token of splitFieldTokens(displayValue)) {
          const candidate = normalizeCandidateToken(token);
          if (candidate) candidates.push(candidate);
        }
      } else if (identifier) {
        const candidate = normalizeCandidateToken(identifier);
        if (candidate) candidates.push(candidate);
      }
    }
  }
  return candidates;
}
function normalizeVisibility(rawRepo) {
  const vis = asString2(rawRepo?.visibility).trim().toLowerCase();
  if (vis === "private" || vis === "internal" || vis === "public") return vis;
  const rawLevel = rawRepo?.visibilityLevel;
  if (rawLevel !== void 0 && rawLevel !== null && rawLevel !== "") {
    const level = Number(rawLevel);
    if (level === 0) return "private";
    if (level === 10) return "internal";
    if (level === 20) return "public";
  }
  return "";
}
function normalizeRepository(rawRepo, fallbackUrl = "", organizationId = "") {
  if (!rawRepo || typeof rawRepo !== "object") {
    const httpUrl2 = normalizeCodeupHttpUrl(fallbackUrl);
    const sshUrl2 = isSshGitUrl(fallbackUrl) ? asString2(fallbackUrl).trim() : "";
    const cloneUrl = httpUrl2 || sshUrl2;
    const path5 = dirNameFromUrl(cloneUrl || fallbackUrl);
    if (!cloneUrl || !path5) return null;
    const pathWithNamespace2 = extractCodeupRepoPathFromUrl(fallbackUrl);
    const owner2 = pathWithNamespace2.includes("/") ? pathWithNamespace2.split("/")[0] : "";
    return {
      id: "",
      organizationId: asString2(organizationId).trim(),
      name: path5,
      path: path5,
      pathWithNamespace: pathWithNamespace2,
      fullName: pathWithNamespace2 || path5,
      owner: owner2,
      description: "",
      visibility: "",
      archived: false,
      isFork: false,
      defaultBranch: "",
      language: "",
      starCount: null,
      forkCount: null,
      openIssuesCount: null,
      httpUrl: httpUrl2,
      sshUrl: sshUrl2,
      webUrl: /^https?:\/\//i.test(fallbackUrl) ? asString2(fallbackUrl).trim() : "",
      gmtCreate: null,
      gmtModified: null
    };
  }
  const pathWithNamespace = asString2(rawRepo.pathWithNamespace).trim();
  let webUrl = asString2(rawRepo.webUrl).trim();
  if (!webUrl && pathWithNamespace) {
    webUrl = `https://codeup.aliyun.com/${pathWithNamespace.replace(/^\/+|\/+$/g, "")}`;
  }
  let httpUrl = asString2(rawRepo.httpUrlToRepo).trim() || asString2(rawRepo.httpUrlToRepository).trim();
  if (!httpUrl && webUrl) {
    const normalizedWeb = normalizeCodeupHttpUrl(webUrl);
    if (normalizedWeb) httpUrl = normalizedWeb;
  }
  if (!httpUrl && pathWithNamespace) {
    httpUrl = `https://codeup.aliyun.com/${pathWithNamespace.replace(/^\/+|\/+$/g, "")}.git`;
  }
  if (!httpUrl && fallbackUrl) {
    httpUrl = normalizeCodeupHttpUrl(fallbackUrl);
  }
  const sshUrl = asString2(rawRepo.sshUrlToRepo).trim() || asString2(rawRepo.sshUrlToRepository).trim() || (isSshGitUrl(fallbackUrl) ? asString2(fallbackUrl).trim() : "");
  const path4 = sanitizeRepoDirName(rawRepo.path) || sanitizeRepoDirName(pathWithNamespace.split("/").pop()) || dirNameFromUrl(httpUrl || sshUrl || webUrl || fallbackUrl) || sanitizeRepoDirName(rawRepo.name);
  if (!httpUrl && !sshUrl || !path4) return null;
  const name = asString2(rawRepo.name).trim() || path4;
  const owner = asString2(rawRepo.namespace?.path || rawRepo.namespace?.name).trim() || (pathWithNamespace.includes("/") ? pathWithNamespace.split("/")[0] : "");
  const starCount = Number.isInteger(rawRepo.starCount) ? rawRepo.starCount : null;
  const forkCount = Number.isInteger(rawRepo.forksCount) ? rawRepo.forksCount : null;
  const openIssuesCount = Number.isInteger(rawRepo.openIssuesCount) ? rawRepo.openIssuesCount : null;
  return {
    id: asString2(rawRepo.id).trim() || pathWithNamespace || path4,
    organizationId: asString2(organizationId).trim(),
    name,
    path: path4,
    pathWithNamespace,
    fullName: pathWithNamespace || name,
    owner,
    description: asString2(rawRepo.description).trim(),
    visibility: normalizeVisibility(rawRepo),
    archived: Boolean(rawRepo.archived),
    isFork: Boolean(rawRepo.forkedFromProject),
    defaultBranch: asString2(rawRepo.defaultBranch).trim(),
    language: "",
    starCount,
    forkCount,
    openIssuesCount,
    httpUrl,
    sshUrl,
    webUrl,
    gmtCreate: time(rawRepo.createdAt ?? rawRepo.gmtCreate),
    gmtModified: time(rawRepo.lastActivityAt ?? rawRepo.updatedAt ?? rawRepo.gmtModified ?? rawRepo.createdAt)
  };
}
function createCodeupApi(fetchImpl = globalThis.fetch, options = {}) {
  if (typeof fetchImpl !== "function") {
    throw new CodeupError("fetch-unavailable", "\u5F53\u524D\u73AF\u5883\u4E0D\u652F\u6301\u4E91\u6548 HTTP \u8BF7\u6C42\u3002");
  }
  const apiBaseUrl = (asString2(options.baseUrl).trim() || CODEUP_API_BASE_URL).replace(/\/+$/, "");
  async function request(token, path4, { method = "GET", body, signal } = {}) {
    let response;
    try {
      response = await fetchImpl(`${apiBaseUrl}${path4}`, {
        method,
        headers: {
          "Content-Type": "application/json",
          // Yunxiao OAuth access tokens are opaque `oat-` bearer tokens;
          // personal access tokens keep the existing x-yunxiao-token header.
          ...token.startsWith("oat-") ? { authorization: `Bearer ${token}` } : { "x-yunxiao-token": token }
        },
        body: body === void 0 ? void 0 : JSON.stringify(body),
        signal
      });
    } catch (error) {
      if (error?.name === "AbortError" || error?.name === "TimeoutError" || signal?.aborted) throw error;
      throw new CodeupError("network", "\u4E91\u6548\u8BF7\u6C42\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u8BD5\u3002");
    }
    let text2;
    try {
      text2 = await response.text();
    } catch (error) {
      if (error?.name === "AbortError" || error?.name === "TimeoutError" || signal?.aborted) throw error;
      throw new CodeupError("network", "\u8BFB\u53D6\u4E91\u6548\u54CD\u5E94\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u8BD5\u3002");
    }
    const statusCode = Number(response?.status) || 0;
    const ok = response?.ok ?? (statusCode >= 200 && statusCode < 300);
    if (!ok) throw httpError(statusCode, text2);
    try {
      return { data: text2 ? JSON.parse(text2) : null, response };
    } catch {
      throw new CodeupError("invalid-response", "\u4E91\u6548\u8FD4\u56DE\u4E86\u65E0\u6CD5\u89E3\u6790\u7684\u54CD\u5E94\u3002", { status: statusCode });
    }
  }
  async function load({
    token,
    organizationId = "",
    projectId = "all",
    scope = "all",
    keyword = "",
    pageSize = DEFAULT_WORKITEM_PAGE_SIZE,
    cursor = null,
    signal
  } = {}) {
    const accessToken = cleanToken(token);
    const requestedOrganization = asString2(organizationId).trim();
    const requestedProject = asString2(projectId).trim() || "all";
    const selectedScope = cleanScope(scope);
    const effectivePageSize = cleanPageSize(pageSize);
    const parsedCursor = cleanCursor(cursor);
    const normalizedKeyword = asString2(keyword).trim().toLowerCase();
    const isInitialLoad = parsedCursor === null;
    let user;
    let organizations = [];
    let selectedOrganizationId = requestedOrganization;
    if (isInitialLoad || !selectedOrganizationId) {
      const [userResult, organizationResult] = await Promise.all([
        request(accessToken, "/oapi/v1/platform/user", { signal }),
        request(accessToken, "/oapi/v1/platform/organizations", { signal })
      ]);
      user = normalizeUser(objectBody(userResult));
      organizations = arrayBody(organizationResult).map(normalizeOrganization);
      selectedOrganizationId = requestedOrganization || organizations.find((item) => item.id === user.lastOrganization)?.id || organizations[0]?.id || "";
    } else {
      const userResult = await request(accessToken, "/oapi/v1/platform/user", { signal });
      user = normalizeUser(objectBody(userResult));
    }
    const singleProject = requestedProject !== "all";
    const selectedProjectId = singleProject ? requestedProject : "all";
    let projects = [];
    let availableProjectCount = 0;
    let projectPagesLimited = false;
    if (selectedOrganizationId && (isInitialLoad || !singleProject)) {
      const org = encodeURIComponent(selectedOrganizationId);
      let page = 1;
      while (page <= MAX_PROJECT_PAGES) {
        const result = await request(
          accessToken,
          `/oapi/v1/projex/organizations/${org}/projects:search`,
          {
            method: "POST",
            body: { orderBy: "gmtCreate", page, perPage: PAGE_SIZE, sort: "desc" },
            signal
          }
        );
        const rows = arrayBody(result).map(normalizeProject);
        projects.push(...rows);
        const total = positiveInteger(header(result.response, "x-total"));
        if (total !== null) availableProjectCount = Math.max(availableProjectCount, total);
        if (!hasNextPage(result.response, rows, page)) break;
        page += 1;
      }
      if (page > MAX_PROJECT_PAGES) projectPagesLimited = true;
      availableProjectCount = Math.max(availableProjectCount, projects.length);
    }
    const selectedProjects = singleProject ? [projects.find((item) => item.id === requestedProject) ?? { id: requestedProject, name: requestedProject }] : projects;
    const itemsById = /* @__PURE__ */ new Map();
    let workitemPagesLimited = false;
    let hasMore = false;
    let nextCursor = null;
    const stats = {
      projectsTotal: availableProjectCount,
      projectsSearched: 0,
      pagesFetched: 0,
      itemsScanned: 0,
      itemsMatched: 0,
      itemsReturned: 0,
      assigned: 0,
      participant: 0,
      truncatedReason: ""
    };
    const hasRelation = (raw, relation) => {
      if (relation === "assigned") return person(raw?.assignedTo)?.id === user.id;
      return people(raw?.participants).some((item) => item.id === user.id);
    };
    function merge(raw, project, relations) {
      const id = asString2(raw?.id);
      if (!id) return;
      const previous = itemsById.get(id);
      const mergedRelations = [.../* @__PURE__ */ new Set([...previous?.relations ?? [], ...relations])].sort((a, b) => (a === "assigned" ? -1 : 1) - (b === "assigned" ? -1 : 1));
      itemsById.set(id, { ...normalizeWorkitem(raw, project), relations: mergedRelations });
    }
    async function scanFromCursor() {
      const startProjectIndex = parsedCursor ? parsedCursor.projectIndex : 0;
      for (let projectIndex = startProjectIndex; projectIndex < selectedProjects.length; projectIndex += 1) {
        const project = selectedProjects[projectIndex];
        stats.projectsSearched += 1;
        let page = projectIndex === startProjectIndex && parsedCursor ? parsedCursor.page : 1;
        let offset = projectIndex === startProjectIndex && parsedCursor ? parsedCursor.offset : 0;
        let anchorId = projectIndex === startProjectIndex && parsedCursor ? parsedCursor.anchorId : "";
        while (true) {
          if (page > MAX_WORKITEM_PAGES) {
            workitemPagesLimited = true;
            break;
          }
          const result = await request(
            accessToken,
            `/oapi/v1/projex/organizations/${encodeURIComponent(selectedOrganizationId)}/workitems:search`,
            {
              method: "POST",
              body: {
                category: CATEGORY,
                orderBy: "gmtCreate",
                page,
                perPage: PAGE_SIZE,
                sort: "desc",
                spaceId: project.id,
                spaceType: "Project"
              },
              signal
            }
          );
          const rows = arrayBody(result);
          stats.pagesFetched += 1;
          let startIndex = 0;
          if (offset > 0 || anchorId) {
            if (anchorId) {
              const anchorIndex = rows.findIndex((row) => asString2(row?.id) === anchorId);
              startIndex = anchorIndex >= 0 ? anchorIndex + 1 : Math.min(offset, rows.length);
            } else {
              startIndex = Math.min(offset, rows.length);
            }
            offset = 0;
            anchorId = "";
          }
          const pageHasNext = hasNextPage(result.response, rows, page);
          for (let i = startIndex; i < rows.length; i += 1) {
            const raw = rows[i];
            stats.itemsScanned += 1;
            const relations = [];
            if ((selectedScope === "all" || selectedScope === "related" || selectedScope === "assigned") && hasRelation(raw, "assigned")) {
              relations.push("assigned");
            }
            if ((selectedScope === "all" || selectedScope === "related" || selectedScope === "participant") && hasRelation(raw, "participant")) {
              relations.push("participant");
            }
            const matchesKeyword = !normalizedKeyword || asString2(raw?.subject).toLowerCase().includes(normalizedKeyword) || asString2(raw?.serialNumber).toLowerCase().includes(normalizedKeyword);
            const includeItem = selectedScope === "all" || relations.length > 0;
            if (includeItem && matchesKeyword) merge(raw, project, relations);
            if (itemsById.size >= effectivePageSize) {
              const nextIndex = i + 1;
              const currentId = asString2(raw?.id);
              if (nextIndex < rows.length) {
                hasMore = true;
                nextCursor = { projectIndex, page, offset: nextIndex, anchorId: currentId };
              } else if (pageHasNext && page + 1 <= MAX_WORKITEM_PAGES) {
                hasMore = true;
                nextCursor = { projectIndex, page: page + 1, offset: 0, anchorId: currentId };
              } else {
                if (pageHasNext && page + 1 > MAX_WORKITEM_PAGES) {
                  workitemPagesLimited = true;
                }
                if (projectIndex + 1 < selectedProjects.length) {
                  hasMore = true;
                  nextCursor = { projectIndex: projectIndex + 1, page: 1, offset: 0, anchorId: "" };
                } else {
                  hasMore = false;
                  nextCursor = null;
                }
              }
              return;
            }
          }
          if (!pageHasNext) break;
          page += 1;
        }
      }
    }
    if (selectedOrganizationId) {
      await scanFromCursor();
    }
    const items = [...itemsById.values()].slice(0, effectivePageSize);
    const truncated = projectPagesLimited || workitemPagesLimited;
    stats.truncatedReason = [
      projectPagesLimited ? "projects" : "",
      workitemPagesLimited ? "workitems" : ""
    ].filter(Boolean).join("+");
    stats.itemsMatched = itemsById.size;
    stats.itemsReturned = items.length;
    stats.assigned = items.filter((item) => item.relations.includes("assigned")).length;
    stats.participant = items.filter((item) => item.relations.includes("participant")).length;
    return {
      user,
      organizations,
      projects,
      selectedOrganizationId,
      selectedProjectId,
      scope: selectedScope,
      items,
      totalCount: isInitialLoad && !hasMore ? items.length : null,
      hasMore,
      nextCursor,
      truncated,
      stats
    };
  }
  async function count({
    token,
    organizationId = "",
    projectId = "all",
    scope = "all",
    signal
  } = {}) {
    const accessToken = cleanToken(token);
    const requestedOrganization = asString2(organizationId).trim();
    const requestedProject = asString2(projectId).trim() || "all";
    const selectedScope = cleanScope(scope);
    let user;
    let organizations = [];
    let selectedOrganizationId = requestedOrganization;
    if (!selectedOrganizationId) {
      const [userResult, organizationResult] = await Promise.all([
        request(accessToken, "/oapi/v1/platform/user", { signal }),
        request(accessToken, "/oapi/v1/platform/organizations", { signal })
      ]);
      user = normalizeUser(objectBody(userResult));
      organizations = arrayBody(organizationResult).map(normalizeOrganization);
      selectedOrganizationId = organizations.find((item) => item.id === user.lastOrganization)?.id || organizations[0]?.id || "";
    } else {
      const userResult = await request(accessToken, "/oapi/v1/platform/user", { signal });
      user = normalizeUser(objectBody(userResult));
    }
    const singleProject = requestedProject !== "all";
    const selectedProjectId = singleProject ? requestedProject : "all";
    let projects = [];
    let availableProjectCount = 0;
    let projectPagesLimited = false;
    if (selectedOrganizationId && !singleProject) {
      const org = encodeURIComponent(selectedOrganizationId);
      let page = 1;
      while (page <= MAX_PROJECT_PAGES) {
        const result = await request(
          accessToken,
          `/oapi/v1/projex/organizations/${org}/projects:search`,
          {
            method: "POST",
            body: { orderBy: "gmtCreate", page, perPage: PAGE_SIZE, sort: "desc" },
            signal
          }
        );
        const rows = arrayBody(result).map(normalizeProject);
        projects.push(...rows);
        const total = positiveInteger(header(result.response, "x-total"));
        if (total !== null) availableProjectCount = Math.max(availableProjectCount, total);
        if (!hasNextPage(result.response, rows, page)) break;
        page += 1;
      }
      if (page > MAX_PROJECT_PAGES) projectPagesLimited = true;
      availableProjectCount = Math.max(availableProjectCount, projects.length);
    }
    const selectedProjects = singleProject ? [{ id: requestedProject, name: requestedProject }] : projects;
    const matchedIds = /* @__PURE__ */ new Set();
    const assignedIds = /* @__PURE__ */ new Set();
    const participantIds = /* @__PURE__ */ new Set();
    let workitemPagesLimited = false;
    const stats = {
      projectsTotal: singleProject ? 1 : availableProjectCount,
      projectsSearched: 0,
      pagesFetched: 0,
      itemsScanned: 0,
      truncatedReason: ""
    };
    const hasRelation = (raw, relation) => {
      if (relation === "assigned") return person(raw?.assignedTo)?.id === user.id;
      return people(raw?.participants).some((item) => item.id === user.id);
    };
    if (selectedOrganizationId) {
      const org = encodeURIComponent(selectedOrganizationId);
      for (const project of selectedProjects) {
        stats.projectsSearched += 1;
        let page = 1;
        while (true) {
          if (page > MAX_WORKITEM_PAGES) {
            workitemPagesLimited = true;
            break;
          }
          const result = await request(
            accessToken,
            `/oapi/v1/projex/organizations/${org}/workitems:search`,
            {
              method: "POST",
              body: {
                category: CATEGORY,
                orderBy: "gmtCreate",
                page,
                perPage: PAGE_SIZE,
                sort: "desc",
                spaceId: project.id,
                spaceType: "Project"
              },
              signal
            }
          );
          const rows = arrayBody(result);
          stats.pagesFetched += 1;
          for (const raw of rows) {
            stats.itemsScanned += 1;
            const id = asString2(raw?.id);
            if (!id) continue;
            const isAssigned = (selectedScope === "all" || selectedScope === "related" || selectedScope === "assigned") && hasRelation(raw, "assigned");
            const isParticipant = (selectedScope === "all" || selectedScope === "related" || selectedScope === "participant") && hasRelation(raw, "participant");
            if (isAssigned) assignedIds.add(id);
            if (isParticipant) participantIds.add(id);
            if (selectedScope === "all" || isAssigned || isParticipant) matchedIds.add(id);
          }
          if (!hasNextPage(result.response, rows, page)) break;
          page += 1;
        }
      }
    }
    const truncated = projectPagesLimited || workitemPagesLimited;
    stats.truncatedReason = [
      projectPagesLimited ? "projects" : "",
      workitemPagesLimited ? "workitems" : ""
    ].filter(Boolean).join("+");
    return {
      selectedOrganizationId,
      selectedProjectId,
      scope: selectedScope,
      total: matchedIds.size,
      assigned: assignedIds.size,
      participant: participantIds.size,
      truncated,
      stats
    };
  }
  async function detail({ token, organizationId, issueId, signal } = {}) {
    const accessToken = cleanToken(token);
    const org = encodeURIComponent(required(organizationId, "organizationId"));
    const issue = encodeURIComponent(required(issueId, "issueId"));
    const result = await request(
      accessToken,
      `/oapi/v1/projex/organizations/${org}/workitems/${issue}`,
      { signal }
    );
    return normalizeWorkitem(objectBody(result));
  }
  async function searchWorkitems({
    token,
    organizationId,
    spaceId,
    subject = "",
    category = CATEGORY,
    page = 1,
    perPage = 50,
    signal
  } = {}) {
    const accessToken = cleanToken(token);
    const org = encodeURIComponent(required(organizationId, "organizationId"));
    const project = asString2(spaceId).trim();
    if (!project) return [];
    const body = {
      category: asString2(category).trim() || CATEGORY,
      orderBy: "gmtCreate",
      page: Number.isInteger(page) && page >= 1 ? page : 1,
      perPage: Number.isInteger(perPage) && perPage >= 1 ? Math.min(perPage, 100) : 50,
      sort: "desc",
      spaceId: project,
      spaceType: "Project"
    };
    const keyword = asString2(subject).trim();
    if (keyword) body.subject = keyword;
    const result = await request(
      accessToken,
      `/oapi/v1/projex/organizations/${org}/workitems:search`,
      { method: "POST", body, signal }
    );
    return arrayBody(result).map((raw) => normalizeWorkitem(raw));
  }
  const EXT_RELATION_CATEGORIES = ["codeupBranch", "codeupCommit", "codeupMergeRequest", "ChangeRequest"];
  async function fetchExtRelationRecords(accessToken, org, issue, signal) {
    const basePath = `/oapi/v1/projex/organizations/${org}/workitems/${issue}/extRelationRecords`;
    const settled = await Promise.all(EXT_RELATION_CATEGORIES.map(async (category) => {
      try {
        const result = await request(accessToken, `${basePath}?category=${encodeURIComponent(category)}`, { signal });
        return extractRecordArray(result.data).map((record) => ({ ...record, category: asString2(record?.category).trim() || category }));
      } catch (error) {
        if (error instanceof CodeupError && (error.code === "not-found" || error.details?.status === 400)) {
          return [];
        }
        throw error;
      }
    }));
    return settled.flat();
  }
  async function fetchRepositoryByIdOrPath(accessToken, org, idOrPath, signal) {
    const encoded = encodeURIComponent(idOrPath);
    const result = await request(
      accessToken,
      `/oapi/v1/codeup/organizations/${org}/repositories/${encoded}`,
      { signal }
    );
    return objectBody(result);
  }
  async function resolveCandidateRepository(accessToken, org, candidate, cache, signal) {
    if (candidate.directRepo) {
      const direct = normalizeRepository(candidate.directRepo, candidate.url);
      if (direct) return direct;
    }
    const lookupKeys = [candidate.repoId, candidate.repoPath].filter(Boolean);
    for (const key of lookupKeys) {
      if (cache.has(key)) {
        const cached = cache.get(key);
        if (cached) return cached;
        continue;
      }
      try {
        const rawRepo = await fetchRepositoryByIdOrPath(accessToken, org, key, signal);
        const normalized = normalizeRepository(rawRepo, candidate.url);
        cache.set(key, normalized);
        if (normalized) return normalized;
      } catch (error) {
        if (error instanceof CodeupError && (error.code === "not-found" || error.details?.status === 400)) {
          cache.set(key, null);
          continue;
        }
        if (error instanceof CodeupError && error.code === "permission-denied") {
          const fallback = normalizeRepository(null, candidate.url);
          if (fallback) return fallback;
          throw error;
        }
        throw error;
      }
    }
    if (candidate.url) {
      const fallback = normalizeRepository(null, candidate.url);
      if (fallback) return fallback;
    }
    if (candidate.name) {
      const searchKey = `search:${candidate.name}`;
      if (cache.has(searchKey)) return cache.get(searchKey);
      try {
        const result = await request(
          accessToken,
          `/oapi/v1/codeup/organizations/${org}/repositories?search=${encodeURIComponent(candidate.name)}&perPage=100`,
          { signal }
        );
        const rows = extractRecordArray(result.data);
        const target = candidate.name.toLowerCase();
        const exact = rows.find((row) => asString2(row?.pathWithNamespace).trim().toLowerCase() === target || asString2(row?.path).trim().toLowerCase() === target || asString2(row?.name).trim().toLowerCase() === target);
        const normalized = exact ? normalizeRepository(exact) : null;
        cache.set(searchKey, normalized);
        return normalized;
      } catch (error) {
        if (error instanceof CodeupError && error.code === "not-found") {
          cache.set(searchKey, null);
          return null;
        }
        throw error;
      }
    }
    return null;
  }
  function repositoryDedupeKeys(repo) {
    const keys = [];
    if (repo.id) keys.push(`id:${repo.id}`);
    if (repo.pathWithNamespace) keys.push(`ns:${repo.pathWithNamespace.toLowerCase()}`);
    if (repo.httpUrl) keys.push(`http:${repo.httpUrl.replace(/\.git$/i, "").toLowerCase()}`);
    if (repo.sshUrl) keys.push(`ssh:${repo.sshUrl.replace(/\.git$/i, "").toLowerCase()}`);
    return keys;
  }
  async function repositories({ token, organizationId, issueId, signal } = {}) {
    const accessToken = cleanToken(token);
    const org = encodeURIComponent(required(organizationId, "organizationId"));
    const issue = encodeURIComponent(required(issueId, "issueId"));
    const [userResult, workitemResult, extRecords] = await Promise.all([
      request(accessToken, "/oapi/v1/platform/user", { signal }),
      request(accessToken, `/oapi/v1/projex/organizations/${org}/workitems/${issue}`, { signal }),
      fetchExtRelationRecords(accessToken, org, issue, signal)
    ]);
    const user = normalizeUser(objectBody(userResult));
    const rawWorkitem = objectBody(workitemResult);
    const candidates = collectWorkitemRepoCandidates(rawWorkitem, extRecords);
    if (candidates.length === 0) {
      return { user, repositories: [] };
    }
    const cache = /* @__PURE__ */ new Map();
    const repoByKey = /* @__PURE__ */ new Map();
    const resolved = [];
    for (const candidate of candidates) {
      const repo = await resolveCandidateRepository(accessToken, org, candidate, cache, signal);
      if (!repo) continue;
      const keys = repositoryDedupeKeys(repo);
      const existing = keys.map((key) => repoByKey.get(key)).find(Boolean);
      if (existing) {
        if (!existing.branch && candidate.branch) existing.branch = candidate.branch;
        continue;
      }
      if (candidate.branch && !repo.branch) repo.branch = candidate.branch;
      for (const key of keys) repoByKey.set(key, repo);
      resolved.push(repo);
    }
    return { user, repositories: resolved };
  }
  async function listRepositories({
    token,
    organizationId = "",
    search = "",
    page = 1,
    pageSize = DEFAULT_WORKITEM_PAGE_SIZE,
    signal
  } = {}) {
    const accessToken = cleanToken(token);
    const requestedOrganization = asString2(organizationId).trim();
    const cleanSearch = asString2(search).trim();
    const effectivePage = Number(page);
    if (!Number.isInteger(effectivePage) || effectivePage < 1) {
      throw new CodeupError("bad-request", "\u9875\u7801\u65E0\u6548\u3002");
    }
    const effectivePageSize = Number(pageSize);
    if (!Number.isInteger(effectivePageSize) || effectivePageSize < 1 || effectivePageSize > 100) {
      throw new CodeupError("bad-request", "\u5206\u9875\u5927\u5C0F\u65E0\u6548\u3002");
    }
    let user;
    let organizations = [];
    let selectedOrganizationId = requestedOrganization;
    if (effectivePage === 1 || !selectedOrganizationId) {
      const [userResult, organizationResult] = await Promise.all([
        request(accessToken, "/oapi/v1/platform/user", { signal }),
        request(accessToken, "/oapi/v1/platform/organizations", { signal })
      ]);
      user = normalizeUser(objectBody(userResult));
      organizations = arrayBody(organizationResult).map(normalizeOrganization);
      selectedOrganizationId = requestedOrganization || organizations.find((item) => item.id === user.lastOrganization)?.id || organizations[0]?.id || "";
    } else {
      const userResult = await request(accessToken, "/oapi/v1/platform/user", { signal });
      user = normalizeUser(objectBody(userResult));
    }
    if (!selectedOrganizationId) {
      return {
        user,
        organizations,
        selectedOrganizationId: "",
        items: [],
        totalCount: 0,
        page: effectivePage,
        hasMore: false,
        nextPage: null,
        truncated: false
      };
    }
    const params = new URLSearchParams({
      page: String(effectivePage),
      perPage: String(effectivePageSize),
      orderBy: "last_activity_at",
      sort: "desc"
    });
    if (cleanSearch) params.set("search", cleanSearch);
    const result = await request(
      accessToken,
      `/oapi/v1/codeup/organizations/${encodeURIComponent(selectedOrganizationId)}/repositories?${params.toString()}`,
      { signal }
    );
    const rawRows = extractRecordArray(result.data);
    const items = rawRows.map((row) => normalizeRepository(row, "", selectedOrganizationId)).filter(Boolean);
    const hasMore = hasNextPage(result.response, rawRows, effectivePage, effectivePageSize);
    const headerTotal = positiveInteger(header(result.response, "x-total"));
    const totalCount = headerTotal !== null ? headerTotal : !hasMore && effectivePage === 1 ? items.length : null;
    return {
      user,
      organizations,
      selectedOrganizationId,
      items,
      totalCount,
      page: effectivePage,
      hasMore,
      nextPage: hasMore ? effectivePage + 1 : null,
      truncated: false
    };
  }
  async function repository({ token, organizationId, repositoryId, signal } = {}) {
    const accessToken = cleanToken(token);
    const rawOrg = required(organizationId, "organizationId");
    const org = encodeURIComponent(rawOrg);
    const repoKey = required(repositoryId, "repositoryId");
    const [userResult, rawRepo] = await Promise.all([
      request(accessToken, "/oapi/v1/platform/user", { signal }),
      fetchRepositoryByIdOrPath(accessToken, org, repoKey, signal)
    ]);
    const user = normalizeUser(objectBody(userResult));
    return {
      user,
      repository: normalizeRepository(rawRepo, "", rawOrg)
    };
  }
  async function listPullRequests({
    token,
    organizationId = "",
    repositoryId = "all",
    state = "all",
    search = "",
    page = 1,
    pageSize = DEFAULT_WORKITEM_PAGE_SIZE,
    signal
  } = {}) {
    const accessToken = cleanToken(token);
    const requestedOrganization = asString2(organizationId).trim();
    const requestedRepo = asString2(repositoryId).trim() || "all";
    const selectedState = cleanPrState(state);
    const cleanSearch = asString2(search).trim();
    const effectivePage = Number(page);
    if (!Number.isInteger(effectivePage) || effectivePage < 1) {
      throw new CodeupError("bad-request", "\u9875\u7801\u65E0\u6548\u3002");
    }
    const effectivePageSize = Number(pageSize);
    if (!Number.isInteger(effectivePageSize) || effectivePageSize < 1 || effectivePageSize > 100) {
      throw new CodeupError("bad-request", "\u5206\u9875\u5927\u5C0F\u65E0\u6548\u3002");
    }
    let user;
    let organizations = [];
    let selectedOrganizationId = requestedOrganization;
    if (effectivePage === 1 || !selectedOrganizationId) {
      const [userResult, organizationResult] = await Promise.all([
        request(accessToken, "/oapi/v1/platform/user", { signal }),
        request(accessToken, "/oapi/v1/platform/organizations", { signal })
      ]);
      user = normalizeUser(objectBody(userResult));
      organizations = arrayBody(organizationResult).map(normalizeOrganization);
      selectedOrganizationId = requestedOrganization || organizations.find((item) => item.id === user.lastOrganization)?.id || organizations[0]?.id || "";
    } else {
      const userResult = await request(accessToken, "/oapi/v1/platform/user", { signal });
      user = normalizeUser(objectBody(userResult));
    }
    if (!selectedOrganizationId) {
      return {
        user,
        organizations,
        repositories: [],
        selectedOrganizationId: "",
        selectedRepositoryId: "all",
        state: selectedState,
        items: [],
        totalCount: 0,
        page: effectivePage,
        hasMore: false,
        nextPage: null,
        truncated: false
      };
    }
    const org = encodeURIComponent(selectedOrganizationId);
    const params = new URLSearchParams({
      page: String(effectivePage),
      perPage: String(effectivePageSize),
      orderBy: "updated_at",
      sort: "desc"
    });
    if (selectedState === "open") params.set("state", "opened");
    else if (selectedState === "merged") params.set("state", "merged");
    else if (selectedState === "closed") params.set("state", "closed");
    if (requestedRepo !== "all") params.set("projectIds", requestedRepo);
    if (cleanSearch) params.set("search", cleanSearch);
    const [prResult, repoListResult] = await Promise.all([
      request(accessToken, `/oapi/v1/codeup/organizations/${org}/changeRequests?${params.toString()}`, { signal }),
      effectivePage === 1 ? request(
        accessToken,
        `/oapi/v1/codeup/organizations/${org}/repositories?page=1&perPage=100&orderBy=last_activity_at&sort=desc`,
        { signal }
      ).catch(() => null) : Promise.resolve(null)
    ]);
    const repositories2 = repoListResult ? extractRecordArray(repoListResult.data).map((row) => normalizeRepository(row, "", selectedOrganizationId)).filter(Boolean).map((repo) => ({ id: repo.id, name: repo.fullName || repo.name, fullName: repo.fullName || repo.name })) : [];
    const repoMap = new Map(repositories2.map((repo) => [repo.id, repo]));
    const rawRows = extractRecordArray(prResult.data);
    const items = rawRows.map((row) => normalizeChangeRequest(row, selectedOrganizationId, repoMap)).filter(Boolean);
    const hasMore = hasNextPage(prResult.response, rawRows, effectivePage, effectivePageSize);
    const headerTotal = positiveInteger(header(prResult.response, "x-total"));
    const totalCount = headerTotal !== null ? headerTotal : !hasMore && effectivePage === 1 ? items.length : null;
    return {
      user,
      organizations,
      repositories: repositories2,
      selectedOrganizationId,
      selectedRepositoryId: requestedRepo,
      state: selectedState,
      items,
      totalCount,
      page: effectivePage,
      hasMore,
      nextPage: hasMore ? effectivePage + 1 : null,
      truncated: false
    };
  }
  async function pullRequestDetail({ token, organizationId, pullRequestId, signal } = {}) {
    const accessToken = cleanToken(token);
    const rawOrg = required(organizationId, "organizationId");
    const org = encodeURIComponent(rawOrg);
    const { repositoryId, localId } = parseCodeupPrId(pullRequestId);
    const result = await request(
      accessToken,
      `/oapi/v1/codeup/organizations/${org}/repositories/${encodeURIComponent(repositoryId)}/changeRequests/${encodeURIComponent(localId)}`,
      { signal }
    );
    return normalizeChangeRequest(objectBody(result), rawOrg);
  }
  function missingFields(entries) {
    const missing = entries.filter((entry) => !asString2(entry.value).trim());
    if (missing.length === 0) return null;
    const labels2 = missing.map((entry) => `${entry.label}\uFF08${entry.param}\uFF09`).join("\u3001");
    return new CodeupError("bad-request", `\u7F3A\u5C11\uFF1A${labels2}\u3002\u8BF7\u8865\u5145\u540E\u518D\u64CD\u4F5C\u3002`, {
      missing: missing.map((entry) => entry.param)
    });
  }
  function cleanStringList(value) {
    if (Array.isArray(value)) return value.map((item) => asString2(item).trim()).filter(Boolean);
    const single = asString2(value).trim();
    return single ? [single] : [];
  }
  function cleanPositiveInt(value, fallback, max = 1e3) {
    if (value === void 0 || value === null || value === "") return fallback;
    const number = Number(value);
    if (!Number.isInteger(number) || number < 1 || number > max) {
      throw new CodeupError("bad-request", `\u5206\u9875\u53C2\u6570\u65E0\u6548\uFF1A\u9700\u8981 1\u2013${max} \u4E4B\u95F4\u7684\u6574\u6570\uFF08\u5F53\u524D ${value}\uFF09\u3002`);
    }
    return number;
  }
  async function resolveContext({ token, organizationId = "", signal } = {}) {
    const accessToken = cleanToken(token);
    const requestedOrganization = asString2(organizationId).trim();
    const [userResult, organizationResult] = await Promise.all([
      request(accessToken, "/oapi/v1/platform/user", { signal }),
      request(accessToken, "/oapi/v1/platform/organizations", { signal })
    ]);
    const user = normalizeUser(objectBody(userResult));
    const organizations = arrayBody(organizationResult).map(normalizeOrganization);
    const selectedOrganizationId = requestedOrganization || organizations.find((item) => item.id === user.lastOrganization)?.id || organizations[0]?.id || "";
    return { accessToken, user, organizations, selectedOrganizationId };
  }
  async function listProjects({
    token,
    organizationId = "",
    page = 1,
    pageSize = 100,
    signal
  } = {}) {
    const effectivePage = cleanPositiveInt(page, 1, 1e4);
    const effectivePageSize = cleanPositiveInt(pageSize, 100, 200);
    const ctx = await resolveContext({ token, organizationId, signal });
    if (!ctx.selectedOrganizationId) {
      return {
        user: ctx.user,
        organizations: ctx.organizations,
        selectedOrganizationId: "",
        projects: [],
        page: effectivePage,
        pageSize: effectivePageSize,
        hasMore: false
      };
    }
    const result = await request(
      ctx.accessToken,
      `/oapi/v1/projex/organizations/${encodeURIComponent(ctx.selectedOrganizationId)}/projects:search`,
      {
        method: "POST",
        body: { orderBy: "gmtCreate", page: effectivePage, perPage: effectivePageSize, sort: "desc" },
        signal
      }
    );
    const rows = arrayBody(result).map(normalizeProject);
    return {
      user: ctx.user,
      organizations: ctx.organizations,
      selectedOrganizationId: ctx.selectedOrganizationId,
      projects: rows,
      page: effectivePage,
      pageSize: effectivePageSize,
      hasMore: hasNextPage(result.response, rows, effectivePage, effectivePageSize)
    };
  }
  async function workitemTypes({
    token,
    organizationId = "",
    spaceId,
    category = "Task",
    signal
  } = {}) {
    const missing = missingFields([{ label: "\u9879\u76EE", param: "spaceId", value: spaceId }]);
    if (missing) throw missing;
    const cleanCategory = asString2(category).trim() || "Task";
    const ctx = await resolveContext({ token, organizationId, signal });
    if (!ctx.selectedOrganizationId) {
      throw new CodeupError("bad-request", "\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u4E91\u6548\u7EC4\u7EC7\uFF0C\u65E0\u6CD5\u67E5\u8BE2\u5DE5\u4F5C\u9879\u7C7B\u578B\u3002");
    }
    const result = await request(
      ctx.accessToken,
      `/oapi/v1/projex/organizations/${encodeURIComponent(ctx.selectedOrganizationId)}/projects/${encodeURIComponent(asString2(spaceId).trim())}/workitemTypes?category=${encodeURIComponent(cleanCategory)}`,
      { signal }
    );
    const items = arrayBody(result).map((raw) => ({
      id: asString2(raw?.id),
      name: asString2(raw?.name),
      nameEn: asString2(raw?.nameEn),
      categoryId: asString2(raw?.categoryId),
      defaultType: Boolean(raw?.defaultType),
      description: asString2(raw?.description),
      enabled: raw?.enable !== false
    }));
    return {
      organizationId: ctx.selectedOrganizationId,
      spaceId: asString2(spaceId).trim(),
      category: cleanCategory,
      items
    };
  }
  async function workitemTypeFields({
    token,
    organizationId = "",
    spaceId,
    workitemTypeId,
    signal
  } = {}) {
    const missing = missingFields([
      { label: "\u9879\u76EE", param: "spaceId", value: spaceId },
      { label: "\u5DE5\u4F5C\u9879\u7C7B\u578B", param: "workitemTypeId", value: workitemTypeId }
    ]);
    if (missing) throw missing;
    const ctx = await resolveContext({ token, organizationId, signal });
    if (!ctx.selectedOrganizationId) {
      throw new CodeupError("bad-request", "\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u4E91\u6548\u7EC4\u7EC7\uFF0C\u65E0\u6CD5\u67E5\u8BE2\u5DE5\u4F5C\u9879\u5B57\u6BB5\u3002");
    }
    const result = await request(
      ctx.accessToken,
      `/oapi/v1/projex/organizations/${encodeURIComponent(ctx.selectedOrganizationId)}/projects/${encodeURIComponent(asString2(spaceId).trim())}/workitemTypes/${encodeURIComponent(asString2(workitemTypeId).trim())}/fields`,
      { signal }
    );
    const items = arrayBody(result).map((raw) => ({
      id: asString2(raw?.id),
      name: asString2(raw?.name),
      format: asString2(raw?.format),
      type: asString2(raw?.type),
      required: Boolean(raw?.required),
      showWhenCreate: Boolean(raw?.showWhenCreate),
      defaultValue: asString2(raw?.defaultValue),
      description: asString2(raw?.description),
      options: Array.isArray(raw?.options) ? raw.options.map((option) => ({
        id: asString2(option?.id),
        value: asString2(option?.value),
        displayValue: asString2(option?.displayValue)
      })) : []
    }));
    return {
      organizationId: ctx.selectedOrganizationId,
      spaceId: asString2(spaceId).trim(),
      workitemTypeId: asString2(workitemTypeId).trim(),
      items
    };
  }
  async function workitemWorkflow({
    token,
    organizationId = "",
    spaceId,
    workitemTypeId,
    signal
  } = {}) {
    const missing = missingFields([
      { label: "\u9879\u76EE", param: "spaceId", value: spaceId },
      { label: "\u5DE5\u4F5C\u9879\u7C7B\u578B", param: "workitemTypeId", value: workitemTypeId }
    ]);
    if (missing) throw missing;
    const ctx = await resolveContext({ token, organizationId, signal });
    if (!ctx.selectedOrganizationId) {
      throw new CodeupError("bad-request", "\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u4E91\u6548\u7EC4\u7EC7\uFF0C\u65E0\u6CD5\u67E5\u8BE2\u5DE5\u4F5C\u9879\u5DE5\u4F5C\u6D41\u3002");
    }
    const result = await request(
      ctx.accessToken,
      `/oapi/v1/projex/organizations/${encodeURIComponent(ctx.selectedOrganizationId)}/projects/${encodeURIComponent(asString2(spaceId).trim())}/workitemTypes/${encodeURIComponent(asString2(workitemTypeId).trim())}/workflows`,
      { signal }
    );
    const raw = objectBody(result);
    return {
      organizationId: ctx.selectedOrganizationId,
      spaceId: asString2(spaceId).trim(),
      workitemTypeId: asString2(workitemTypeId).trim(),
      id: asString2(raw?.id),
      name: asString2(raw?.name),
      defaultStatusId: asString2(raw?.defaultStatusId),
      statuses: Array.isArray(raw?.statuses) ? raw.statuses.map((item) => ({
        id: asString2(item?.id),
        name: asString2(item?.name),
        displayName: asString2(item?.displayName) || asString2(item?.name),
        nameEn: asString2(item?.nameEn)
      })) : []
    };
  }
  async function createWorkitem({
    token,
    organizationId = "",
    spaceId,
    subject,
    workitemTypeId,
    description = "",
    formatType = "MARKDOWN",
    assignedTo = "",
    participants = [],
    labels: labels2 = [],
    sprint = "",
    parentId = "",
    trackers = [],
    versions = [],
    verifier = "",
    customFieldValues: customFieldValues2 = {},
    operatorId = "",
    signal
  } = {}) {
    const missing = missingFields([
      { label: "\u9879\u76EE", param: "spaceId", value: spaceId },
      { label: "\u5DE5\u4F5C\u9879\u7C7B\u578B", param: "workitemTypeId", value: workitemTypeId },
      { label: "\u6807\u9898", param: "subject", value: subject }
    ]);
    if (missing) throw missing;
    const cleanFormat = asString2(formatType).trim().toUpperCase() || "MARKDOWN";
    if (!["MARKDOWN", "RICHTEXT"].includes(cleanFormat)) {
      throw new CodeupError("bad-request", `\u63CF\u8FF0\u683C\u5F0F\u65E0\u6548\uFF08formatType=${cleanFormat}\uFF09\uFF1A\u4EC5\u652F\u6301 MARKDOWN \u6216 RICHTEXT\u3002`);
    }
    const ctx = await resolveContext({ token, organizationId, signal });
    if (!ctx.selectedOrganizationId) {
      throw new CodeupError("bad-request", "\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u4E91\u6548\u7EC4\u7EC7\uFF0C\u65E0\u6CD5\u521B\u5EFA\u5DE5\u4F5C\u9879\u3002");
    }
    const assignee = asString2(assignedTo).trim() || asString2(ctx.user?.id).trim();
    if (!assignee) {
      const assigneeMissing = missingFields([{ label: "\u8D1F\u8D23\u4EBA", param: "assignedTo", value: assignee }]);
      throw assigneeMissing;
    }
    const body = {
      assignedTo: assignee,
      spaceId: asString2(spaceId).trim(),
      subject: asString2(subject).trim(),
      workitemTypeId: asString2(workitemTypeId).trim()
    };
    const cleanDescription = asString2(description);
    if (cleanDescription) {
      body.description = cleanDescription;
      body.formatType = cleanFormat;
    }
    const participantList = cleanStringList(participants);
    const labelList = cleanStringList(labels2);
    const trackerList = cleanStringList(trackers);
    const versionList = cleanStringList(versions);
    if (participantList.length) body.participants = participantList;
    if (labelList.length) body.labels = labelList;
    if (trackerList.length) body.trackers = trackerList;
    if (versionList.length) body.versions = versionList;
    if (asString2(sprint).trim()) body.sprint = asString2(sprint).trim();
    if (asString2(parentId).trim()) body.parentId = asString2(parentId).trim();
    if (asString2(verifier).trim()) body.verifier = asString2(verifier).trim();
    if (asString2(operatorId).trim()) body.operatorId = asString2(operatorId).trim();
    const fieldEntries = Object.entries(customFieldValues2 && typeof customFieldValues2 === "object" ? customFieldValues2 : {}).filter(([fieldId, value]) => asString2(fieldId).trim() && value !== void 0 && value !== null && value !== "");
    if (fieldEntries.length) {
      body.customFieldValues = Object.fromEntries(fieldEntries.map(([fieldId, value]) => [
        asString2(fieldId).trim(),
        Array.isArray(value) ? value.map((item) => asString2(item).trim()).filter(Boolean).join(",") : asString2(value)
      ]));
    }
    const result = await request(
      ctx.accessToken,
      `/oapi/v1/projex/organizations/${encodeURIComponent(ctx.selectedOrganizationId)}/workitems`,
      { method: "POST", body, signal }
    );
    const created = objectBody(result);
    return {
      id: asString2(created?.id),
      organizationId: ctx.selectedOrganizationId,
      spaceId: body.spaceId,
      subject: body.subject,
      assignedTo: assignee
    };
  }
  async function updateWorkitem({
    token,
    organizationId = "",
    workitemId,
    fields = {},
    signal
  } = {}) {
    const missing = missingFields([{ label: "\u5DE5\u4F5C\u9879", param: "workitemId", value: workitemId }]);
    if (missing) throw missing;
    if (!fields || typeof fields !== "object" || Array.isArray(fields)) {
      throw new CodeupError("bad-request", "\u66F4\u65B0\u5B57\u6BB5\u683C\u5F0F\u65E0\u6548\uFF1A\u9700\u8981\u63D0\u4F9B\u5B57\u6BB5\u5BF9\u8C61\uFF08fields\uFF09\u3002");
    }
    const ctx = await resolveContext({ token, organizationId, signal });
    if (!ctx.selectedOrganizationId) {
      throw new CodeupError("bad-request", "\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u4E91\u6548\u7EC4\u7EC7\uFF0C\u65E0\u6CD5\u66F4\u65B0\u5DE5\u4F5C\u9879\u3002");
    }
    const body = {};
    for (const [key, value] of Object.entries(fields)) {
      if (key === "customFieldValues" || key === "workitemId" || key === "organizationId") continue;
      if (value === void 0 || value === null) continue;
      if (value === "" && key !== "description") continue;
      body[key] = value;
    }
    for (const [fieldId, value] of Object.entries(fields.customFieldValues && typeof fields.customFieldValues === "object" ? fields.customFieldValues : {})) {
      if (!asString2(fieldId).trim() || value === void 0 || value === null || value === "") continue;
      body[asString2(fieldId).trim()] = Array.isArray(value) ? value.map((item) => asString2(item).trim()).filter(Boolean) : asString2(value);
    }
    if (Object.keys(body).length === 0) {
      const empty = missingFields([{ label: "\u8981\u66F4\u65B0\u7684\u5B57\u6BB5\uFF08\u6807\u9898\u3001\u63CF\u8FF0\u3001\u72B6\u6001\u3001\u8D1F\u8D23\u4EBA\u6216\u81EA\u5B9A\u4E49\u5B57\u6BB5\uFF09", param: "fields", value: "" }]);
      throw empty;
    }
    await request(
      ctx.accessToken,
      `/oapi/v1/projex/organizations/${encodeURIComponent(ctx.selectedOrganizationId)}/workitems/${encodeURIComponent(asString2(workitemId).trim())}`,
      { method: "PUT", body, signal }
    );
    return {
      ok: true,
      organizationId: ctx.selectedOrganizationId,
      workitemId: asString2(workitemId).trim(),
      updatedFields: Object.keys(body)
    };
  }
  async function listCodeRelations({
    token,
    organizationId = "",
    workitemId,
    categories = ["codeupBranch", "codeupCommit", "codeupMergeRequest"],
    signal
  } = {}) {
    const missing = missingFields([{ label: "\u5DE5\u4F5C\u9879", param: "workitemId", value: workitemId }]);
    if (missing) throw missing;
    const list = cleanStringList(categories);
    const requestedCategories = list.length ? list : ["codeupBranch", "codeupCommit", "codeupMergeRequest"];
    for (const category of requestedCategories) {
      if (!EXT_RELATION_CATEGORIES.includes(category)) {
        throw new CodeupError("bad-request", `\u5173\u8054\u7C7B\u578B\u65E0\u6548\uFF08category=${category}\uFF09\uFF1A\u4EC5\u652F\u6301 ${EXT_RELATION_CATEGORIES.join("\u3001")}\u3002`);
      }
    }
    const ctx = await resolveContext({ token, organizationId, signal });
    if (!ctx.selectedOrganizationId) {
      throw new CodeupError("bad-request", "\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u4E91\u6548\u7EC4\u7EC7\uFF0C\u65E0\u6CD5\u67E5\u8BE2\u5DE5\u4F5C\u9879\u5173\u8054\u4EE3\u7801\u3002");
    }
    const basePath = `/oapi/v1/projex/organizations/${encodeURIComponent(ctx.selectedOrganizationId)}/workitems/${encodeURIComponent(asString2(workitemId).trim())}/extRelationRecords`;
    const settled = await Promise.all(requestedCategories.map(async (category) => {
      try {
        const result = await request(ctx.accessToken, `${basePath}?category=${encodeURIComponent(category)}`, { signal });
        return extractRecordArray(result.data).map((record) => ({
          relationRecordId: asString2(record?.relationRecordId || record?.id),
          category: asString2(record?.category).trim() || category,
          projectId: asString2(record?.projectId || record?.repositoryId),
          businessId: asString2(record?.businessId || record?.branchName || record?.commitSha || record?.mergeRequestId),
          creator: asString2(record?.creator),
          gmtCreate: time(record?.gmtCreate),
          title: asString2(record?.title),
          url: asString2(record?.url || record?.extResourceUrl)
        }));
      } catch (error) {
        if (error instanceof CodeupError && (error.code === "not-found" || error.details?.status === 400)) {
          return [];
        }
        throw error;
      }
    }));
    return {
      organizationId: ctx.selectedOrganizationId,
      workitemId: asString2(workitemId).trim(),
      records: settled.flat()
    };
  }
  async function linkCodeRelation({
    token,
    organizationId = "",
    workitemId,
    category,
    projectId,
    branchName = "",
    commitSha = "",
    mergeRequestId = "",
    sourceBranch = "",
    targetBranch = "",
    title = "",
    url = "",
    signal
  } = {}) {
    const cleanCategory = asString2(category).trim();
    const allowed = ["codeupBranch", "codeupCommit", "codeupMergeRequest"];
    if (cleanCategory && !allowed.includes(cleanCategory)) {
      throw new CodeupError("bad-request", `\u5173\u8054\u7C7B\u578B\u65E0\u6548\uFF08category=${cleanCategory}\uFF09\uFF1A\u4EC5\u652F\u6301 codeupBranch\u3001codeupCommit\u3001codeupMergeRequest\u3002`);
    }
    const entries = [
      { label: "\u5DE5\u4F5C\u9879", param: "workitemId", value: workitemId },
      { label: "\u5173\u8054\u7C7B\u578B", param: "category", value: cleanCategory },
      { label: "\u4EE3\u7801\u5E93", param: "projectId", value: projectId }
    ];
    if (cleanCategory === "codeupBranch") entries.push({ label: "\u5206\u652F\u540D", param: "branchName", value: branchName });
    if (cleanCategory === "codeupCommit") entries.push({ label: "\u63D0\u4EA4 SHA", param: "commitSha", value: commitSha });
    if (cleanCategory === "codeupMergeRequest") entries.push({ label: "\u5408\u5E76\u8BF7\u6C42 ID", param: "mergeRequestId", value: mergeRequestId });
    const missing = missingFields(entries);
    if (missing) throw missing;
    const ctx = await resolveContext({ token, organizationId, signal });
    if (!ctx.selectedOrganizationId) {
      throw new CodeupError("bad-request", "\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u4E91\u6548\u7EC4\u7EC7\uFF0C\u65E0\u6CD5\u5173\u8054\u4EE3\u7801\u8D44\u6E90\u3002");
    }
    const body = {
      category: cleanCategory,
      projectId: asString2(projectId).trim()
    };
    if (cleanCategory === "codeupBranch") body.branchName = asString2(branchName).trim();
    if (cleanCategory === "codeupCommit") body.commitSha = asString2(commitSha).trim();
    if (cleanCategory === "codeupMergeRequest") {
      body.mergeRequestId = asString2(mergeRequestId).trim();
      if (asString2(sourceBranch).trim()) body.sourceBranch = asString2(sourceBranch).trim();
      if (asString2(targetBranch).trim()) body.targetBranch = asString2(targetBranch).trim();
    }
    if (asString2(title).trim()) body.title = asString2(title).trim();
    if (asString2(url).trim()) body.url = asString2(url).trim();
    const result = await request(
      ctx.accessToken,
      `/oapi/v1/projex/organizations/${encodeURIComponent(ctx.selectedOrganizationId)}/workitems/${encodeURIComponent(asString2(workitemId).trim())}/extRelationRecords`,
      { method: "POST", body, signal }
    );
    const created = objectBody(result);
    return {
      id: asString2(created?.id),
      organizationId: ctx.selectedOrganizationId,
      workitemId: asString2(workitemId).trim(),
      category: cleanCategory,
      projectId: body.projectId
    };
  }
  async function unlinkCodeRelation({
    token,
    organizationId = "",
    workitemId,
    relationRecordId,
    signal
  } = {}) {
    const missing = missingFields([
      { label: "\u5DE5\u4F5C\u9879", param: "workitemId", value: workitemId },
      { label: "\u5173\u8054\u8BB0\u5F55 ID", param: "relationRecordId", value: relationRecordId }
    ]);
    if (missing) throw missing;
    const ctx = await resolveContext({ token, organizationId, signal });
    if (!ctx.selectedOrganizationId) {
      throw new CodeupError("bad-request", "\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u4E91\u6548\u7EC4\u7EC7\uFF0C\u65E0\u6CD5\u89E3\u9664\u5173\u8054\u3002");
    }
    await request(
      ctx.accessToken,
      `/oapi/v1/projex/organizations/${encodeURIComponent(ctx.selectedOrganizationId)}/workitems/${encodeURIComponent(asString2(workitemId).trim())}/extRelationRecords/${encodeURIComponent(asString2(relationRecordId).trim())}`,
      { method: "DELETE", signal }
    );
    return {
      ok: true,
      organizationId: ctx.selectedOrganizationId,
      workitemId: asString2(workitemId).trim(),
      relationRecordId: asString2(relationRecordId).trim()
    };
  }
  async function createChangeRequest({
    token,
    organizationId = "",
    repositoryId,
    title,
    sourceBranch,
    targetBranch,
    description = "",
    reviewerUserIds = [],
    workItemIds = "",
    sourceProjectId = "",
    targetProjectId = "",
    triggerAIReviewRun = false,
    signal
  } = {}) {
    const missing = missingFields([
      { label: "\u4EE3\u7801\u5E93", param: "repositoryId", value: repositoryId },
      { label: "\u6807\u9898", param: "title", value: title },
      { label: "\u6E90\u5206\u652F", param: "sourceBranch", value: sourceBranch },
      { label: "\u76EE\u6807\u5206\u652F", param: "targetBranch", value: targetBranch }
    ]);
    if (missing) throw missing;
    const ctx = await resolveContext({ token, organizationId, signal });
    if (!ctx.selectedOrganizationId) {
      throw new CodeupError("bad-request", "\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u4E91\u6548\u7EC4\u7EC7\uFF0C\u65E0\u6CD5\u521B\u5EFA\u5408\u5E76\u8BF7\u6C42\u3002");
    }
    const org = encodeURIComponent(ctx.selectedOrganizationId);
    const cleanRepoId = asString2(repositoryId).trim();
    let sourceId = asString2(sourceProjectId).trim();
    let targetId = asString2(targetProjectId).trim();
    if (!sourceId || !targetId) {
      const rawRepo = /^\d+$/.test(cleanRepoId) ? { id: cleanRepoId } : objectBody(await request(ctx.accessToken, `/oapi/v1/codeup/organizations/${org}/repositories/${encodeURIComponent(cleanRepoId)}`, { signal }));
      const numericId = asString2(rawRepo?.id).trim();
      if (!numericId) {
        throw new CodeupError("bad-request", `\u65E0\u6CD5\u89E3\u6790\u4EE3\u7801\u5E93 ID\uFF08repositoryId=${cleanRepoId}\uFF09\uFF1A\u8BF7\u540C\u65F6\u63D0\u4F9B sourceProjectId \u4E0E targetProjectId\u3002`);
      }
      sourceId = sourceId || numericId;
      targetId = targetId || numericId;
    }
    const body = {
      title: asString2(title).trim(),
      sourceBranch: asString2(sourceBranch).trim(),
      targetBranch: asString2(targetBranch).trim(),
      sourceProjectId: sourceId,
      targetProjectId: targetId,
      createFrom: "WEB",
      triggerAIReviewRun: Boolean(triggerAIReviewRun)
    };
    if (asString2(description)) body.description = asString2(description);
    const reviewers = cleanStringList(reviewerUserIds);
    if (reviewers.length) body.reviewerUserIds = reviewers;
    const linkedWorkItemIds = Array.isArray(workItemIds) ? workItemIds.map((item) => asString2(item).trim()).filter(Boolean).join(",") : asString2(workItemIds).trim();
    if (linkedWorkItemIds) body.workItemIds = linkedWorkItemIds;
    const result = await request(
      ctx.accessToken,
      `/oapi/v1/codeup/organizations/${org}/repositories/${encodeURIComponent(cleanRepoId)}/changeRequests`,
      { method: "POST", body, signal }
    );
    const raw = objectBody(result);
    return {
      organizationId: ctx.selectedOrganizationId,
      repositoryId: cleanRepoId,
      workItemIds: linkedWorkItemIds,
      item: normalizeChangeRequest(raw, ctx.selectedOrganizationId)
    };
  }
  async function listProjectMembers({
    token,
    organizationId = "",
    spaceId,
    name = "",
    roleId = "",
    signal
  } = {}) {
    const missing = missingFields([{ label: "\u9879\u76EE", param: "spaceId", value: spaceId }]);
    if (missing) throw missing;
    const ctx = await resolveContext({ token, organizationId, signal });
    if (!ctx.selectedOrganizationId) {
      throw new CodeupError("bad-request", "\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u4E91\u6548\u7EC4\u7EC7\uFF0C\u65E0\u6CD5\u67E5\u8BE2\u9879\u76EE\u6210\u5458\u3002");
    }
    const params = new URLSearchParams();
    if (asString2(name).trim()) params.set("name", asString2(name).trim());
    if (asString2(roleId).trim()) params.set("roleId", asString2(roleId).trim());
    const query = params.toString();
    const result = await request(
      ctx.accessToken,
      `/oapi/v1/projex/organizations/${encodeURIComponent(ctx.selectedOrganizationId)}/projects/${encodeURIComponent(asString2(spaceId).trim())}/members${query ? `?${query}` : ""}`,
      { signal }
    );
    const rows = arrayBody(result);
    const items = rows.map((row) => ({
      userId: asString2(row?.userId).trim(),
      userName: asString2(row?.userName).trim(),
      roleId: asString2(row?.roleId).trim(),
      roleName: asString2(row?.roleName).trim(),
      userAvatar: asString2(row?.userAvatar).trim()
    })).filter((item) => item.userId);
    return {
      organizationId: ctx.selectedOrganizationId,
      spaceId: asString2(spaceId).trim(),
      name: asString2(name).trim(),
      roleId: asString2(roleId).trim(),
      items
    };
  }
  async function listBranches({
    token,
    organizationId = "",
    repositoryId,
    search = "",
    page = 1,
    pageSize = 100,
    sort = "name_asc",
    signal
  } = {}) {
    const missing = missingFields([{ label: "\u4EE3\u7801\u5E93", param: "repositoryId", value: repositoryId }]);
    if (missing) throw missing;
    const effectivePage = cleanPositiveInt(page, 1, 1e4);
    const effectivePageSize = cleanPositiveInt(pageSize, 100, 100);
    const cleanSort = asString2(sort).trim() || "name_asc";
    if (!["name_asc", "updated_asc", "updated_desc"].includes(cleanSort)) {
      throw new CodeupError("bad-request", `\u5206\u652F\u6392\u5E8F\u65E0\u6548\uFF08sort=${cleanSort}\uFF09\uFF1A\u4EC5\u652F\u6301 name_asc\u3001updated_asc\u3001updated_desc\u3002`);
    }
    const ctx = await resolveContext({ token, organizationId, signal });
    if (!ctx.selectedOrganizationId) {
      throw new CodeupError("bad-request", "\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u4E91\u6548\u7EC4\u7EC7\uFF0C\u65E0\u6CD5\u67E5\u8BE2\u5206\u652F\u5217\u8868\u3002");
    }
    const params = new URLSearchParams({
      page: String(effectivePage),
      perPage: String(effectivePageSize),
      sort: cleanSort
    });
    if (asString2(search).trim()) params.set("search", asString2(search).trim());
    const result = await request(
      ctx.accessToken,
      `/oapi/v1/codeup/organizations/${encodeURIComponent(ctx.selectedOrganizationId)}/repositories/${encodeURIComponent(asString2(repositoryId).trim())}/branches?${params.toString()}`,
      { signal }
    );
    const rawRows = extractRecordArray(result.data);
    const items = rawRows.map((row) => ({
      name: asString2(row?.name).trim(),
      defaultBranch: Boolean(row?.defaultBranch),
      protected: Boolean(row?.protected),
      webUrl: asString2(row?.webUrl).trim(),
      commitId: asString2(row?.commit?.id).trim(),
      commitTitle: asString2(row?.commit?.title || row?.commit?.message),
      committedDate: time(row?.commit?.committedDate || row?.commit?.authoredDate)
    })).filter((item) => item.name);
    return {
      organizationId: ctx.selectedOrganizationId,
      repositoryId: asString2(repositoryId).trim(),
      search: asString2(search).trim(),
      page: effectivePage,
      pageSize: effectivePageSize,
      items,
      hasMore: hasNextPage(result.response, rawRows, effectivePage, effectivePageSize)
    };
  }
  return {
    load,
    count,
    detail,
    searchWorkitems,
    repositories,
    listRepositories,
    repository,
    listPullRequests,
    pullRequestDetail,
    resolveContext,
    listProjects,
    workitemTypes,
    workitemTypeFields,
    workitemWorkflow,
    createWorkitem,
    updateWorkitem,
    listCodeRelations,
    linkCodeRelation,
    unlinkCodeRelation,
    createChangeRequest,
    listBranches,
    listProjectMembers
  };
}

// src/config.js
var PLACEHOLDER_RE = /^\$\{[^}]+\}$/;
function clean(value) {
  const text2 = typeof value === "string" ? value.trim() : "";
  if (!text2 || PLACEHOLDER_RE.test(text2)) return "";
  return text2;
}
var NOT_CONFIGURED_MESSAGE = "\u672A\u914D\u7F6E\u4E91\u6548\u8BBF\u95EE\u4EE4\u724C\uFF1A\u8BF7\u5728 ZCode \u7684\u300C\u8BBE\u7F6E \u2192 \u63D2\u4EF6 \u2192 \u4E91\u6548 Codeup \u5DE5\u4F5C\u53F0\u300D\u4E2D\u586B\u5199\u8BBF\u95EE\u4EE4\u724C\uFF08access_token\uFF09\uFF0C\u6216\u5728\u63D2\u4EF6\u73AF\u5883\u4E2D\u8BBE\u7F6E CODEUP_ACCESS_TOKEN\u3002";
var CODE_RELATION_CATEGORIES = ["codeupBranch", "codeupCommit", "codeupMergeRequest"];
var WORKITEM_CATEGORIES = ["Req", "Risk", "Bug", "Task", "Request", "Topic"];
function resolveConfig(env = process.env) {
  const token = clean(env.CODEUP_ACCESS_TOKEN) || clean(env.YUNXIAO_ACCESS_TOKEN) || clean(env.YUNXIAO_TOKEN) || clean(env.CODEUP_TOKEN);
  const organizationId = clean(env.CODEUP_ORGANIZATION_ID) || clean(env.YUNXIAO_ORGANIZATION_ID) || clean(env.YUNXIAO_ORG_ID);
  const baseUrl = clean(env.CODEUP_API_BASE_URL) || "https://openapi-rdc.aliyuncs.com";
  return { token, organizationId, baseUrl, configured: Boolean(token) };
}

// src/open-url.js
import { spawn } from "node:child_process";
function openInSystemBrowser(url, {
  platform = process.platform,
  spawnImpl = spawn,
  env = process.env
} = {}) {
  const href = String(url || "").trim();
  let command;
  let args;
  if (platform === "win32") {
    command = "cmd.exe";
    args = ["/c", "start", "", href];
  } else if (platform === "darwin") {
    command = "open";
    args = [href];
  } else {
    command = "xdg-open";
    args = [href];
  }
  if (env?.CODEUP_OPEN_URL_DRY_RUN === "1") {
    return { ok: true, dryRun: true, command, args };
  }
  const child = spawnImpl(command, args, {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
    env
  });
  if (child && typeof child.unref === "function") child.unref();
  if (child && typeof child.on === "function") {
    child.on("error", () => {
    });
  }
  return { ok: true, command, args };
}

// src/clipboard.js
import { spawn as spawn2 } from "node:child_process";
var MAX_TEXT_LENGTH = 2e5;
function planClipboardCommand(value, platform) {
  if (platform === "win32") {
    if (/^[\x00-\x7F]*$/.test(value)) {
      return { command: "clip.exe", args: [], input: value };
    }
    const script = `Set-Clipboard -Value ([System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${Buffer.from(value, "utf8").toString("base64")}')))`;
    const encoded = Buffer.from(script, "utf16le").toString("base64");
    return { command: "powershell.exe", args: ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded] };
  }
  if (platform === "darwin") {
    return { command: "pbcopy", args: [], input: value };
  }
  return { command: "xclip", args: ["-selection", "clipboard"], input: value, fallback: { command: "xsel", args: ["--clipboard", "--input"], input: value } };
}
function runCommand({ command, args, input }, { spawnImpl = spawn2, timeoutMs = 8e3 } = {}) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawnImpl(command, args || [], {
        stdio: [input === void 0 ? "ignore" : "pipe", "ignore", "ignore"],
        windowsHide: true
      });
    } catch (error) {
      reject(error);
      return;
    }
    let settled = false;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve();
    };
    const timer = setTimeout(() => {
      try {
        child.kill?.();
      } catch {
      }
      finish(new Error(`\u547D\u4EE4\u6267\u884C\u8D85\u65F6\uFF08${command}\uFF09`));
    }, timeoutMs);
    if (typeof child.on === "function") {
      child.on("error", (error) => finish(error));
      child.on("close", (code) => {
        if (code === 0) finish();
        else finish(new Error(`\u547D\u4EE4\u9000\u51FA\u7801 ${code}\uFF08${command}\uFF09`));
      });
    }
    if (input !== void 0) {
      try {
        child.stdin.write(input);
        child.stdin.end();
      } catch (error) {
        finish(error);
      }
    } else if (settled) {
      finish();
    }
  });
}
async function copyTextToClipboard(text2, {
  platform = process.platform,
  spawnImpl = spawn2,
  env = process.env
} = {}) {
  const value = typeof text2 === "string" ? text2 : String(text2 ?? "");
  if (!value.trim()) throw new Error("\u8981\u590D\u5236\u7684\u5185\u5BB9\u4E3A\u7A7A\u3002");
  if (value.length > MAX_TEXT_LENGTH) {
    throw new Error(`\u8981\u590D\u5236\u7684\u5185\u5BB9\u8FC7\u957F\uFF08\u5F53\u524D ${value.length} \u5B57\u7B26\uFF0C\u6700\u591A ${MAX_TEXT_LENGTH} \u5B57\u7B26\uFF09\u3002`);
  }
  const plan = planClipboardCommand(value, platform);
  if (env?.CODEUP_CLIPBOARD_DRY_RUN === "1") {
    return { ok: true, dryRun: true, command: plan.command, args: plan.args };
  }
  try {
    await runCommand(plan, { spawnImpl });
    return { ok: true, command: plan.command };
  } catch (error) {
    if (plan.fallback) {
      await runCommand(plan.fallback, { spawnImpl });
      return { ok: true, command: plan.fallback.command };
    }
    throw error;
  }
}

// src/task-workflow.js
import { constants as fsConstants } from "node:fs";
import { copyFile, mkdir as mkdir2, readFile, readdir, rename, stat as stat2, unlink, writeFile } from "node:fs/promises";
import os2 from "node:os";
import path2 from "node:path";
import { pathToFileURL } from "node:url";

// src/agent-project.js
import { randomUUID } from "node:crypto";
import { mkdir, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
var DEFAULT_SESSION_PROJECT_NAME = "agent-home";
function clean2(value) {
  return typeof value === "string" ? value.trim() : "";
}
function resolveSessionProjectTarget({ projectName, projectPath, env = process.env, homeDir } = {}) {
  const home = homeDir || os.homedir();
  const name = clean2(projectName) || clean2(env.CODEUP_SESSION_PROJECT_NAME) || DEFAULT_SESSION_PROJECT_NAME;
  const rootPath = path.resolve(clean2(projectPath) || clean2(env.CODEUP_SESSION_PROJECT_DIR) || path.join(home, name));
  return { name, rootPath };
}
function resolveTasksIndexPath({ env = process.env, homeDir } = {}) {
  const baseDir = clean2(env.ZCODE_DATA_BASE_DIR) || homeDir || os.homedir();
  return path.join(baseDir, ".zcode", "v2", "tasks-index.sqlite");
}
function defaultLegacyStateDir({ homeDir } = {}) {
  return path.join(homeDir || os.homedir(), "project", ".agent-workflows");
}
function resolveWorkflowStateDir({ sessionProjectPath, env = process.env, homeDir } = {}) {
  const explicit = clean2(env.AGENT_WORKFLOW_DIR) || clean2(env.WORKFLOW_STATE_DIR);
  if (explicit) return path.resolve(explicit);
  const { rootPath } = resolveSessionProjectTarget({ projectPath: sessionProjectPath, env, homeDir });
  return path.join(rootPath, ".agent-workflows");
}
async function ensureSessionProject({ projectName, projectPath, dbPath, env = process.env, homeDir } = {}) {
  const target = resolveSessionProjectTarget({ projectName, projectPath, env, homeDir });
  await mkdir(target.rootPath, { recursive: true });
  const indexPath = dbPath || resolveTasksIndexPath({ env, homeDir });
  const info = await stat(indexPath).catch(() => null);
  if (!info?.isFile()) {
    throw new Error(`\u672A\u627E\u5230 ZCode \u9879\u76EE\u6CE8\u518C\u5E93\uFF08${indexPath}\uFF09\u3002\u8BF7\u786E\u8BA4 ZCode \u684C\u9762\u7AEF\u5DF2\u542F\u52A8\u8FC7\uFF1B\u6216\u624B\u52A8\u5728 ZCode \u4E2D\u6253\u5F00\u76EE\u5F55 ${target.rootPath} \u521B\u5EFA\u9879\u76EE\u3002`);
  }
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(indexPath);
  try {
    db.exec("PRAGMA busy_timeout = 5000");
    db.exec("BEGIN IMMEDIATE");
    try {
      const rootPredicate = process.platform === "win32" ? "lower(r.root_path) = lower(?)" : "r.root_path = ?";
      const existing = db.prepare(`
        SELECT p.project_id, p.name, r.root_path
        FROM projects p
        JOIN project_roots r ON r.project_id = p.project_id
        WHERE p.host_id = 'local' AND p.deleted = 0 AND ${rootPredicate}
        ORDER BY r.is_primary DESC, p.position, p.project_id
        LIMIT 1
      `).get(target.rootPath);
      if (existing) {
        db.exec("COMMIT");
        return {
          name: String(existing.name),
          rootPath: path.resolve(String(existing.root_path)),
          projectId: String(existing.project_id),
          sourceServerId: "local",
          created: false
        };
      }
      let finalName = target.name;
      const existsByName = db.prepare("SELECT 1 FROM projects WHERE host_id = 'local' AND name = ? AND deleted = 0 LIMIT 1");
      for (let i = 2; existsByName.get(finalName); i += 1) {
        finalName = `${target.name} (${i})`;
      }
      const projectId = randomUUID();
      const now = Date.now();
      db.prepare(`
        INSERT INTO projects(project_id, host_id, name, name_overridden, position, pinned, pinned_at, created_at, updated_at)
        VALUES(?, ?, ?, 1, (SELECT coalesce(min(position), 1) - 1 FROM projects WHERE host_id = ?), 0, NULL, ?, ?)
      `).run(projectId, "local", finalName, "local", now, now);
      db.prepare("INSERT INTO project_roots(project_id, root_path, position, is_primary) VALUES(?, ?, 0, 1)").run(projectId, target.rootPath);
      db.exec("COMMIT");
      return {
        name: finalName,
        rootPath: target.rootPath,
        projectId,
        sourceServerId: "local",
        created: true
      };
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
      }
      throw error;
    }
  } finally {
    db.close();
  }
}

// src/task-workflow.js
var TASK_KINDS = /* @__PURE__ */ new Set(["task-start", "task-continue"]);
var DSH_REVIEW_DISPATCH_RE = /派评动作（立即执行，严禁只「等待」）：[\s\S]*?评审期间你严禁改动评审分支，严禁自审自签。/;
var DSH_REVIEWER_BLOCK_RE = /\n*【评审者提示词——原样转交[\s\S]*?- 交付建议：允许合入 test \/ 不允许/;
var SLICE_VERIFY_CMD_RE = /(?:提交前跑通|跑通终审)\s*`typecheck\/lint\/test\/build`/g;
var REVIEWER_SCOPE_LINE = "- \u6D3E\u5DE5\u5355\uFF1A<\u6D3E\u5DE5\u5355\u8DEF\u5F84>    \u8BC4\u5BA1\u8303\u56F4\uFF1A\u5355\u7968\u4EFB\u52A1\u5206\u652F";
var INTEGRATION_REVIEWER_SCOPE_LINE = "- \u6D3E\u5DE5\u5355\uFF1A<\u6D3E\u5DE5\u5355\u8DEF\u5F84>    \u8BC4\u5BA1\u8303\u56F4\uFF1A\u6574\u6761 integration branch";
var ZCODE_SLICE_HANDOFF_ACTION = "\u5207\u7247\u5B8C\u5DE5\u4EA4\u63A5\u52A8\u4F5C\uFF08ZCode integration-slice \u7CBE\u7B80\u8FB9\u754C\uFF0C\u8986\u76D6\u5176\u4ED6\u6D4B\u8BD5\u4E0E\u6D3E\u8BC4\u8868\u8FF0\uFF09\uFF1A\u4F60\u662F integration \u6A21\u5F0F\u4E0B\u7684 slice \u65BD\u5DE5\u5B50\u4EE3\u7406\uFF0C\u672C\u5207\u7247\u53EA\u8D1F\u8D23\u5728\u5F53\u524D slice worktree \u5B8C\u6210\u7F16\u7801\u5B9E\u73B0\uFF08\u53EF\u6309\u9700\u7F16\u5199\u5355\u6D4B\u4EE3\u7801\uFF09\u4E0E\u672C\u5730 commit\uFF0C\u4E25\u7981\u5728 slice \u9636\u6BB5\u8DD1\u6D4B\u8BD5/\u6784\u5EFA\u9A8C\u8BC1\u3001\u4E25\u7981\u81EA\u884C\u6D3E\u8BC4\u5BA1\u5B50\u4EE3\u7406\u3001\u4E25\u7981\u8C03\u7528 codeup_review_submit \u6216 zcode.cjs -p \u7B49\u4EFB\u4F55 CLI/\u5916\u90E8\u8FDB\u7A0B\u8BC4\u5BA1\u3002\u5168\u90E8\u6D4B\u8BD5\u3001\u6784\u5EFA\u3001Spec \u8FFD\u6EAF\u6838\u67E5\u4E0E\u72EC\u7ACB\u53EA\u8BFB\u8D28\u91CF\u8BC4\u5BA1\u5747\u7EDF\u4E00\u5EF6\u540E\u81F3\u6240\u6709\u5207\u7247\u5408\u5165 integration \u5206\u652F\u540E\u7531\u4E3B Agent \u4E00\u6B21\u6027\u6267\u884C\u3002\u5B8C\u6210\u672C\u5730 commit \u540E\uFF0C\u4EC5\u5411\u4E3B Agent \u6C47\u62A5\u300C\u5207\u7247\u5B9E\u73B0\u5DF2\u5B8C\u6210\uFF0C\u5F85\u5408\u5165 integration \u7EDF\u4E00\u6D4B\u8BD5\u4E0E\u8BC4\u5BA1\u300D\uFF0C\u5E76\u5728\u6700\u7EC8\u56DE\u590D\u4E2D\u9644\u4E0A\u6539\u52A8\u6458\u8981\u3001\u4FEE\u6539\u6587\u4EF6\u6E05\u5355\u3001workflowId\u3001sliceId\u3001\u5DE5\u4F5C\u76EE\u5F55\u7EDD\u5BF9\u8DEF\u5F84\u3001\u5206\u652F\u540D\u4E0E\u5F53\u524D HEAD\uFF0C\u968F\u540E\u7ACB\u5373\u7ED3\u675F\u672C\u8F6E\u3002";
var ZCODE_ROOT_REVIEW_ACTION = "\u6D3E\u8BC4\u52A8\u4F5C\uFF08ZCode \u53E3\u5F84\uFF0C\u7ACB\u5373\u6267\u884C\uFF09\uFF1A\u7EC8\u5BA1\u9A8C\u8BC1\u901A\u8FC7\u5E76\u672C\u5730 commit \u540E\uFF0C\u7ACB\u5373\u8C03\u7528 ZCode \u5185\u7F6E Agent \u5DE5\u5177\u4EE5\u5168\u65B0\u4E0A\u4E0B\u6587\u6D3E\u751F\u4E00\u4E2A\u53EA\u8BFB\u8BC4\u5BA1\u5B50\u4EE3\u7406\uFF0C\u628A\u4E0B\u65B9\u300C\u8BC4\u5BA1\u8005\u63D0\u793A\u8BCD\u300D\u539F\u6837\u4F5C\u4E3A\u5176\u8F93\u5165\uFF08\u5C16\u62EC\u53F7\u5360\u4F4D\u7B26\u6309\u6D3E\u5DE5\u5355\u5B9E\u51B5\u586B\u5145\uFF0C\u5E76\u9644\u4E0A\u300C\u53EA\u5728\u672C\u4E0A\u4E0B\u6587\u5B8C\u6210\u8BC4\u5BA1\u3001\u7981\u6B62\u6D3E\u751F\u5B50\u4EE3\u7406\u6216\u4F7F\u7528 zcode.cjs -p\u3001\u53EA\u8FD4\u56DE\u62A5\u544A\u539F\u6587\u300D\u7684\u8981\u6C42\uFF09\uFF1B\u8BC4\u5BA1\u5B50\u4EE3\u7406\u8FD4\u56DE\u56DB\u7EA7\u7ED3\u8BBA\u62A5\u544A\u540E\uFF0C\u4F60\u5FC5\u987B\u7ACB\u5373\u8C03\u7528\u672C\u63D2\u4EF6 codeup_review_submit\uFF08\u5BF9\u5E94 git-workflow-mcp \u7684 review_submit\uFF0CworkflowId \u7528\u6D3E\u5DE5\u5355 ID\uFF0CreportText \u7528\u8BC4\u5BA1\u62A5\u544A\u539F\u6587\uFF09\u5B8C\u6210 HEAD/git status \u4E00\u81F4\u6027\u6821\u9A8C\u4E0E\u6D3E\u5DE5\u5355\u5199\u56DE\u2014\u2014\u4E25\u7981\u8981\u6C42\u4EBA\u5DE5\u624B\u52A8\u7C98\u8D34\uFF0C\u4E25\u7981\u6539\u7528 zcode.cjs -p \u7B49\u5916\u90E8\u8FDB\u7A0B\u8BC4\u5BA1\uFF0C\u4E5F\u4E25\u7981\u7528 CreateSession \u65B0\u5EFA\u6839\u4F1A\u8BDD\u4EE3\u66FF\u8BC4\u5BA1\u5B50\u4EE3\u7406\uFF1B\u8BC4\u5BA1\u671F\u95F4\u4F60\u4E25\u7981\u6539\u52A8\u8BC4\u5BA1\u5206\u652F\uFF0C\u4E25\u7981\u81EA\u5BA1\u81EA\u7B7E\u3002";
var ZCODE_REVIEWER_INLINE_RULE = "- \u8BC4\u5BA1\u4E0A\u4E0B\u6587\u7EA6\u675F\uFF1A\u4F60\u662F\u7531\u4E3B Agent / \u6839\u4F1A\u8BDD\u76F4\u63A5\u6D3E\u751F\u7684\u53EA\u8BFB\u8BC4\u5BA1\u5B50\u4EE3\u7406\uFF0C\u672C\u4E0A\u4E0B\u6587\u6CA1\u6709 Agent \u5DE5\u5177\u5C5E\u6B63\u5E38\u2014\u2014standards \u4E0E spec \u4E24\u8F74\u89C6\u89D2\u7531\u4F60\u5728\u672C\u4E0A\u4E0B\u6587\u5185\u4F9D\u6B21\u68C0\u67E5\uFF0C\u4E25\u7981\u518D\u6D3E\u751F\u5B50\u4EE3\u7406\uFF0C\u4E25\u7981\u8FD0\u884C zcode.cjs -p \u7B49\u5916\u90E8\u8BC4\u5BA1\u8FDB\u7A0B\uFF0C\u4E0D\u8C03\u7528 review_submit\u3001\u4E0D\u5199\u62A5\u544A\u6587\u4EF6\uFF0C\u53EA\u5728\u6700\u7EC8\u56DE\u590D\u4E2D\u8FD4\u56DE\u56DB\u7EA7\u7ED3\u8BBA\u62A5\u544A\u539F\u6587\u3002";
var REQUIRED_TEMPLATE_EXPORTS = [
  "DEFAULT_TASK_START_TEMPLATE",
  "DEFAULT_TASK_CONTINUE_TEMPLATE",
  "TASK_STATUS_TRANSITION_RULE",
  "buildTaskSkillPrompt",
  "buildStatusTransitionRule"
];
var moduleCache = /* @__PURE__ */ new Map();
var templateCache = /* @__PURE__ */ new Map();
function clean3(value) {
  return typeof value === "string" ? value.trim() : value === null || value === void 0 ? "" : String(value).trim();
}
function extractBodyFromRendered(text2) {
  const lines = String(text2 || "").split(/\r?\n/);
  if (!lines[0]?.startsWith("\u3010v3 \u8FD0\u884C\u8FB9\u754C")) return String(text2 || "").trim();
  let idx = 1;
  while (idx < lines.length && lines[idx].startsWith("- ")) idx += 1;
  while (idx < lines.length && !lines[idx].trim()) idx += 1;
  return lines.slice(idx).join("\n").trim();
}
function isValidBranchName(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed === "." || trimmed === ".." || trimmed === "@") return false;
  if (trimmed.startsWith("-") || trimmed.endsWith("/") || trimmed.endsWith(".")) return false;
  if (trimmed.startsWith("/") || /[\x00-\x20\x7f ~^:?*[\]\\]/.test(trimmed) || trimmed.includes("..") || trimmed.includes("@{")) {
    return false;
  }
  if (trimmed.split("/").some((part) => !part || part.startsWith(".") || part.endsWith(".lock"))) return false;
  return true;
}
function resolveGitWorkflowDir() {
  const explicit = clean3(process.env.CODEUP_GIT_WORKFLOW_MCP_DIR);
  if (explicit) return path2.resolve(explicit);
  return path2.join(os2.homedir(), "project", "git-workflow-mcp");
}
async function loadRuntimeModule(dir, relPath) {
  const fullPath = path2.join(dir, relPath);
  const key = pathToFileURL(fullPath).href;
  if (!moduleCache.has(key)) {
    moduleCache.set(key, import(key).catch((error) => {
      moduleCache.delete(key);
      throw new Error(`\u65E0\u6CD5\u52A0\u8F7D git-workflow-mcp \u6A21\u5757 ${relPath}\uFF08${dir}\uFF09\uFF1A${error?.message || "\u672A\u77E5\u9519\u8BEF"}`);
    }));
  }
  return moduleCache.get(key);
}
async function loadModules(dir) {
  const [
    store,
    gates,
    cloneMod,
    cloneUtils,
    integrationRel,
    reviewVerify,
    richText,
    variantMeta
  ] = await Promise.all([
    loadRuntimeModule(dir, "workflow-store.mjs"),
    loadRuntimeModule(dir, "workflow-prompt-gates.mjs"),
    loadRuntimeModule(dir, "lib/clone.js"),
    loadRuntimeModule(dir, "lib/clone-utils.js"),
    loadRuntimeModule(dir, "lib/integration-relation.js"),
    loadRuntimeModule(dir, "lib/review-verify.mjs"),
    loadRuntimeModule(dir, "lib/rich-text.js"),
    loadRuntimeModule(dir, "spec/variant-meta.mjs")
  ]);
  return { dir, store, gates, cloneMod, cloneUtils, integrationRel, reviewVerify, richText, variantMeta };
}
async function loadPromptTemplates(dir) {
  const sourcePath = path2.join(dir, "prompt-templates.mjs");
  let info;
  try {
    info = await stat2(sourcePath);
  } catch {
    throw new Error(`\u63D0\u793A\u8BCD\u6A21\u677F\u771F\u6E90\u4E0D\u53EF\u7528\uFF1A${sourcePath} \u4E0D\u5B58\u5728\u3002\u5DF2\u505C\u6B62\u6E32\u67D3\uFF0C\u7981\u6B62\u56DE\u9000\u5230\u65E7\u9759\u6001\u526F\u672C\u3002`);
  }
  const cached = templateCache.get(sourcePath);
  if (cached && cached.mtimeMs === info.mtimeMs) return cached.mod;
  const fileUrl = `${pathToFileURL(sourcePath).href}?mtime=${encodeURIComponent(String(info.mtimeMs))}`;
  const mod = await import(fileUrl).catch((error) => {
    throw new Error(`\u52A0\u8F7D\u63D0\u793A\u8BCD\u6A21\u677F\u771F\u6E90\u5931\u8D25\uFF08${sourcePath}\uFF09\uFF1A${error?.message || "\u672A\u77E5\u9519\u8BEF"}`);
  });
  const missing = REQUIRED_TEMPLATE_EXPORTS.filter((name) => !(name in mod));
  if (missing.length > 0) {
    throw new Error(`\u63D0\u793A\u8BCD\u6A21\u677F\u771F\u6E90\u7F3A\u5C11\u5FC5\u8981\u5BFC\u51FA\uFF08${missing.join(", ")}\uFF09\uFF1A${sourcePath}\u3002\u5DF2\u505C\u6B62\u6E32\u67D3\u3002`);
  }
  templateCache.set(sourcePath, { mtimeMs: info.mtimeMs, mod });
  return mod;
}
async function writeJsonAtomic(filePath, data) {
  await mkdir2(path2.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    await writeFile(tmpPath, `${JSON.stringify(data, null, 2)}
`, "utf8");
    try {
      await rename(tmpPath, filePath);
    } catch (error) {
      if (error?.code !== "EPERM") throw error;
      await writeFile(filePath, `${JSON.stringify(data, null, 2)}
`, "utf8");
    }
  } finally {
    await unlink(tmpPath).catch(() => {
    });
  }
}
function assertPathInsideBaseDir(rawPath, baseDir, { mustExist = false, statImpl = stat2 } = {}) {
  const value = clean3(rawPath);
  if (!value) return "";
  const normLocal = (p) => {
    const resolved = path2.resolve(p);
    return process.platform === "win32" ? resolved.toLowerCase() : resolved;
  };
  const rel = path2.relative(normLocal(baseDir), normLocal(value));
  if (!rel || rel.startsWith("..") || path2.isAbsolute(rel)) {
    throw new Error(`\u65E0\u6548\u7684\u5DE5\u4F5C\u76EE\u5F55\uFF1A${value} \u5FC5\u987B\u4F4D\u4E8E\u9879\u76EE\u57FA\u76EE\u5F55 ${path2.resolve(baseDir)} \u5185\u3002`);
  }
  return path2.resolve(value);
}
async function ensureDirectoryExists(value) {
  if (!value) return;
  const info = await stat2(value).catch(() => null);
  if (!info?.isDirectory()) throw new Error(`\u5DE5\u4F5C\u76EE\u5F55\u4E0D\u5B58\u5728\uFF1A${value}\u3002\u8BF7\u5148\u51C6\u5907\u5DE5\u4F5C\u533A\u540E\u518D\u5199\u5165\u3002`);
}
function defaultSerialBranch(serial) {
  const cleaned = String(serial || "").trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return cleaned ? `feat/${cleaned}` : "";
}
function computePredictedWorkspacePath({ baseDir, dirName, worktreeBranch, baseBranch, encodeWorktreePathSegment, isExpException, explicitPath, existingPath }) {
  if (clean3(explicitPath)) return path2.resolve(clean3(explicitPath));
  const mainDir = dirName ? path2.resolve(baseDir, ...String(dirName).split("/")) : "";
  if (!worktreeBranch || !dirName) return clean3(existingPath) || mainDir;
  const worktreeDir = path2.join(baseDir, "worktrees", encodeWorktreePathSegment(dirName), encodeWorktreePathSegment(worktreeBranch));
  if (isExpException({ targetDir: mainDir, baseDir, branch: baseBranch, worktreeBranch })) return mainDir;
  if (worktreeDir.startsWith(`${path2.resolve(baseDir)}${path2.sep}`)) return worktreeDir;
  return clean3(existingPath) || mainDir;
}
function createTaskWorkflowService({ config, api, execFile, gitWorkflowDir, baseDir: baseDirOverride, sessionProjectDbPath, ensureSessionProjectFn = ensureSessionProject, legacyStateDir: legacyStateDirOverride } = {}) {
  const preparedLegacyDirs = /* @__PURE__ */ new Set();
  async function runtimeContext() {
    const workflowConfig = await loadWorkflowConfigSafe();
    const baseDir = path2.resolve(
      clean3(baseDirOverride) || clean3(process.env.CODEUP_PROJECT_BASE_DIR) || clean3(workflowConfig.projectBaseDir) || path2.join(os2.homedir(), "project")
    );
    const dir = gitWorkflowDir ? path2.resolve(gitWorkflowDir) : resolveGitWorkflowDir();
    const mods = await loadModules(dir);
    const templates = await loadPromptTemplates(dir);
    return { baseDir, workflowConfig, mods, templates };
  }
  async function loadWorkflowConfigSafe() {
    try {
      const dir = gitWorkflowDir ? path2.resolve(gitWorkflowDir) : resolveGitWorkflowDir();
      const store = await loadRuntimeModule(dir, "workflow-store.mjs");
      return await store.loadConfig() || {};
    } catch {
      return {};
    }
  }
  async function resolveOrgId(args) {
    const direct = clean3(args.organizationId) || clean3(config.organizationId);
    if (direct) return direct;
    if (typeof api.resolveContext === "function") {
      const ctx = await api.resolveContext({ token: config.token });
      return clean3(ctx?.selectedOrganizationId);
    }
    return "";
  }
  async function fetchDetail(args) {
    const workitemId = clean3(args.workitemId);
    if (!workitemId) throw new Error("\u7F3A\u5C11\u5DE5\u4F5C\u9879 ID\uFF08workitemId\uFF09\u3002");
    const organizationId = await resolveOrgId(args);
    return api.detail({ token: config.token, organizationId, issueId: workitemId });
  }
  async function fetchRelatedRepositories(args, detail) {
    const organizationId = await resolveOrgId(args);
    const repositoryIds = Array.isArray(args.repositoryIds) ? [...new Set(args.repositoryIds.map((item) => clean3(item)).filter(Boolean))] : null;
    if (Array.isArray(repositoryIds)) {
      const repositories = [];
      let user = null;
      for (const repoId of repositoryIds) {
        const res = await api.repository({ token: config.token, organizationId, repositoryId: repoId });
        if (res?.repository) {
          repositories.push(res.repository);
          if (!user && res.user) user = res.user;
        }
      }
      return { user, repositories };
    }
    const result = await api.repositories({ token: config.token, organizationId, issueId: clean3(detail?.id || args.workitemId) });
    return {
      user: result?.user || null,
      repositories: Array.isArray(result?.repositories) ? result.repositories : []
    };
  }
  async function resolveIntegrationPreview({ args, detail, existing, baseDir, mods, mode, explicitBaseBranch, worktreeBranch }) {
    if (mode !== "integration") return { integrationCtx: null, effectiveBaseBranch: explicitBaseBranch };
    const normalizeDescription = (raw, fmt) => mods.richText.normalizeRichDescription(raw, fmt).description;
    const repoCache = [];
    const firstPass = mods.integrationRel.resolveIntegrationRelation({
      issue: detail,
      detail,
      items: repoCache,
      existingOrder: existing,
      normalizeDescription
    });
    const candidates = [...repoCache];
    const token = config.token;
    const organizationId = clean3(args.organizationId) || clean3(config.organizationId);
    const spaceId = clean3(detail?.space?.id);
    if (token && (firstPass.needsParentLookup || firstPass.needsChildrenLookup)) {
      const extra = [];
      if (firstPass.needsParentLookup) {
        for (const ref of (firstPass.parentRefs || []).slice(0, 3)) {
          if (/^[A-Za-z]+-\d+$/.test(ref)) {
            const found = await api.detail({ token, organizationId, issueId: ref }).catch(() => null);
            if (found) extra.push(found);
          }
        }
      }
      candidates.push(...extra);
    }
    const existingParentOrder = firstPass.role === "slice" && firstPass.parentTask?.id ? await mods.store.findWorkflowOrderByTaskId(firstPass.parentTask.id) : null;
    const probeSlug = clean3(args.featureSlug || existing?.integration?.featureSlug || existingParentOrder?.integration?.featureSlug || firstPass.featureSlug);
    const coordination = probeSlug ? await mods.store.loadIntegrationCoordination(probeSlug) : null;
    const relation = mods.integrationRel.resolveIntegrationRelation({
      issue: detail,
      detail,
      items: candidates,
      existingOrder: existing,
      existingParentOrder,
      coordination,
      normalizeDescription
    });
    const effectiveRole = clean3(args.integrationRole || relation.role || "slice").toLowerCase() === "parent" ? "parent" : "slice";
    const effectiveSlug = clean3(args.featureSlug || relation.featureSlug);
    const effectiveCoord = (effectiveSlug && effectiveSlug !== probeSlug ? await mods.store.loadIntegrationCoordination(effectiveSlug) : coordination) || null;
    const effectiveIntBranch = clean3(args.integrationBranch || effectiveCoord?.integrationBranch || relation.integrationBranch || (effectiveSlug ? `feat/${effectiveSlug}` : ""));
    const effectiveIntBase = clean3(args.integrationBaseBranch || effectiveCoord?.integrationBaseBranch || relation.integrationBaseBranch || "origin/master") || "origin/master";
    const effectiveSliceId = effectiveRole === "parent" ? "" : clean3(args.sliceId || relation.sliceId);
    const coordSlice = effectiveRole === "parent" ? null : (effectiveCoord?.slices || []).find((s) => s.sliceId === effectiveSliceId) || null;
    const effectiveSliceBranch = effectiveRole === "parent" ? "" : clean3(args.sliceBranch || worktreeBranch || coordSlice?.branch || relation.sliceBranch || mods.integrationRel.buildSliceBranchName(effectiveSlug, effectiveSliceId));
    const effectiveBlockedBy = effectiveRole === "parent" ? [] : Array.isArray(args.blockedBy) ? args.blockedBy.map((v) => clean3(v)).filter(Boolean) : coordSlice?.blockedBy?.length ? coordSlice.blockedBy : relation.blockedBy;
    const authorized = args.internalMergeAuthorized !== void 0 ? Boolean(args.internalMergeAuthorized) : Boolean(effectiveCoord?.internalMergeAuthorization?.authorized ?? existing?.integration?.internalMergeAuthorized ?? false);
    const authScope = clean3(args.internalMergeScope || effectiveCoord?.internalMergeAuthorization?.scope || existing?.integration?.internalMergeScope || (authorized ? "\u672C Spec \u5185\u90E8 slice \u5408\u5165" : "none"));
    const integrationCtx = {
      role: effectiveRole,
      featureSlug: effectiveSlug,
      integrationBranch: effectiveIntBranch,
      integrationBaseBranch: effectiveIntBase,
      sliceId: effectiveSliceId,
      sliceBranch: effectiveSliceBranch,
      triageRole: effectiveRole === "parent" ? "" : clean3(args.triageRole || coordSlice?.triageRole || relation.triageRole || "ready-for-agent"),
      blockedBy: effectiveBlockedBy || [],
      frontier: Array.isArray(effectiveCoord?.frontier) ? effectiveCoord.frontier : [],
      mergedSlices: Array.isArray(effectiveCoord?.mergedSlices) ? effectiveCoord.mergedSlices : [],
      coordinationFile: effectiveSlug ? mods.store.coordinationPath(effectiveSlug) : "",
      internalMergeAuthorized: authorized,
      internalMergeScope: authScope,
      ...effectiveRole === "parent" ? { childSlices: relation.childSlices || [] } : {},
      ...effectiveRole === "slice" && relation.parentTask ? {
        parentSerial: relation.parentTask.serialNumber || "",
        parentTitle: relation.parentTask.title || "",
        parentBusinessCode: relation.parentTask.businessCode || ""
      } : {}
    };
    const baseBranch = explicitBaseBranch || (integrationCtx.role === "parent" ? integrationCtx.integrationBaseBranch : integrationCtx.integrationBranch);
    return { integrationCtx, effectiveBaseBranch: baseBranch };
  }
  async function buildPromptContext(args, { forPrepare = false } = {}) {
    const ctx = await runtimeContext();
    const { baseDir, workflowConfig, mods } = ctx;
    const detail = args.detail && typeof args.detail === "object" && !args.freshDetail ? args.detail : await fetchDetail(args);
    const serial = detail?.serialNumber || detail?.id || clean3(args.workitemId);
    const organizationId = await resolveOrgId({ organizationId: detail?.organizationId || args.organizationId });
    const rawKind = clean3(args.kind);
    const inferredContinue = mods.integrationRel.inferTaskActionKind(detail) === "continue";
    const kind = rawKind === "task-auto" ? inferredContinue ? "task-continue" : "task-start" : TASK_KINDS.has(rawKind) ? rawKind : inferredContinue ? "task-continue" : "task-start";
    const targetObj = {
      id: detail?.id || clean3(args.workitemId),
      serialNumber: serial,
      title: detail?.title || detail?.subject || "",
      webUrl: detail?.webUrl || detail?.url || ""
    };
    const workflowId = clean3(args.workflowId) || mods.store.buildDefaultWorkflowId({ platform: "codeup", kind, target: targetObj });
    const existing = await mods.store.loadWorkflowOrder(workflowId);
    const variant = mods.variantMeta.normalizeSpecVariant(clean3(args.variant || existing?.variant || workflowConfig.specVariant || "dsh"));
    const mode = clean3(args.mode || existing?.mode || "direct");
    const rawWorktreeArg = args.worktreeBranch;
    const relatedBranch = clean3(args.suggestedBranch) || clean3(args.branch);
    const defaultWorktreeBranch = clean3(existing?.workspace?.branch || relatedBranch || defaultSerialBranch(serial));
    let worktreeBranch = rawWorktreeArg !== void 0 && rawWorktreeArg !== null ? clean3(rawWorktreeArg) : defaultWorktreeBranch;
    if (worktreeBranch && !isValidBranchName(worktreeBranch)) {
      throw new Error(`\u65E0\u6548\u7684\u4EFB\u52A1\u5206\u652F\u540D\uFF1A${worktreeBranch}`);
    }
    const explicitBaseBranch = args.baseBranch !== void 0 && args.baseBranch !== null ? clean3(args.baseBranch) : clean3(existing?.baseBranch || "");
    if (explicitBaseBranch && !isValidBranchName(explicitBaseBranch)) {
      throw new Error(`\u65E0\u6548\u7684\u57FA\u7EBF\u5206\u652F\u540D\uFF1A${explicitBaseBranch}`);
    }
    const { integrationCtx, effectiveBaseBranch } = await resolveIntegrationPreview({
      args,
      detail,
      existing,
      baseDir,
      mods,
      mode,
      explicitBaseBranch,
      worktreeBranch
    });
    let baseBranch = effectiveBaseBranch || clean3(explicitBaseBranch) || clean3(existing?.baseBranch) || (mode === "direct" ? "origin/master" : "") || "origin/master";
    if (!isValidBranchName(baseBranch)) throw new Error(`\u65E0\u6548\u7684\u57FA\u7EBF\u5206\u652F\u540D\uFF1A${baseBranch}`);
    if (mode === "integration" && integrationCtx) {
      if (args.worktreeBranch === void 0 || args.worktreeBranch === null) {
        worktreeBranch = integrationCtx.role === "parent" ? integrationCtx.integrationBranch : integrationCtx.sliceBranch;
      }
    }
    const explicitWorkspacePath = args.workspacePath !== void 0 && args.workspacePath !== null ? clean3(args.workspacePath) : "";
    const baseDirForRepos = baseDir;
    let repositories = [];
    let user = args.user || null;
    if (forPrepare || !explicitWorkspacePath || Array.isArray(args.repositoryIds)) {
      const repoResult = await fetchRelatedRepositories(args, detail).catch((error) => {
        if (forPrepare) throw error;
        return { user: null, repositories: [], error: error?.message || String(error) };
      });
      repositories = repoResult.repositories || [];
      user = user || repoResult.user || null;
    }
    const dirNameForPrediction = repositories[0]?.path || repositories[0]?.name || "";
    const existingWorkspacePath = clean3(existing?.workspace?.path);
    const workspacePath = computePredictedWorkspacePath({
      baseDir: baseDirForRepos,
      dirName: dirNameForPrediction,
      worktreeBranch,
      baseBranch,
      encodeWorktreePathSegment: mods.cloneUtils.encodeWorktreePathSegment,
      isExpException: mods.cloneMod.isExpException,
      explicitPath: explicitWorkspacePath,
      existingPath: existingWorkspacePath
    });
    if (explicitWorkspacePath) {
      assertPathInsideBaseDir(explicitWorkspacePath, baseDirForRepos);
      await ensureDirectoryExists(explicitWorkspacePath);
    }
    const expException = Boolean(args.expException || existing?.expException) || mods.cloneMod.isExpException({
      targetDir: workspacePath,
      baseDir: baseDirForRepos,
      branch: baseBranch,
      worktreeBranch
    });
    const status2 = clean3(args.status || existing?.status || "\u5F85\u6D3E\u53D1") || "\u5F85\u6D3E\u53D1";
    const orderFile = path2.join(mods.store.getStateDir(), `${workflowId}.json`);
    return {
      ...ctx,
      organizationId,
      detail,
      serial,
      kind,
      actionKind: kind === "task-continue" ? "continue" : "start",
      targetObj,
      workflowId,
      existing,
      variant,
      mode,
      baseBranch,
      worktreeBranch,
      workspacePath,
      expException,
      status: status2,
      orderFile,
      integrationCtx,
      repositories,
      user
    };
  }
  function renderBodyFromContext(c, customBody = "") {
    const cleaned = clean3(customBody);
    if (cleaned) return extractBodyFromRendered(cleaned);
    return c.templates.buildTaskSkillPrompt({
      platform: "codeup",
      issue: c.detail,
      detail: c.detail,
      actionKind: c.actionKind,
      autoPrompt: c.workflowConfig.autoPrompt,
      variant: c.variant
    });
  }
  function applyZcodeReviewTopology(c, rawBody) {
    if (c.variant !== "dsh") return rawBody;
    const isSlice = c.mode === "integration" && c.integrationCtx?.role === "slice";
    const isParent = c.mode === "integration" && c.integrationCtx?.role === "parent";
    let body = DSH_REVIEW_DISPATCH_RE.test(rawBody) ? rawBody.replace(DSH_REVIEW_DISPATCH_RE, isSlice ? ZCODE_SLICE_HANDOFF_ACTION : ZCODE_ROOT_REVIEW_ACTION) : rawBody;
    if (isSlice) {
      body = body.replace(SLICE_VERIFY_CMD_RE, "\u672C\u5207\u7247\u53EA\u7F16\u7801\u5B9E\u73B0\u5E76\u672C\u5730 commit\uFF08\u6D4B\u8BD5\u4E0E\u6784\u5EFA\u7EDF\u4E00\u5EF6\u540E\u81F3 integration \u5206\u652F\u6267\u884C\uFF09").replace(DSH_REVIEWER_BLOCK_RE, "");
      return body;
    }
    if (isParent && body.includes(REVIEWER_SCOPE_LINE)) {
      body = body.replace(REVIEWER_SCOPE_LINE, INTEGRATION_REVIEWER_SCOPE_LINE);
    }
    const scopeLine = isParent ? INTEGRATION_REVIEWER_SCOPE_LINE : REVIEWER_SCOPE_LINE;
    if (body.includes(scopeLine) && !body.includes("\u8BC4\u5BA1\u4E0A\u4E0B\u6587\u7EA6\u675F\uFF1A")) {
      body = body.replace(scopeLine, `${scopeLine}
${ZCODE_REVIEWER_INLINE_RULE}`);
    }
    return body;
  }
  function buildZcodeBoundaryLines(c) {
    if (c.variant !== "dsh") return [];
    const lines = [
      "- ZCode \u8BC4\u5BA1\u5DE5\u5177\u6620\u5C04\uFF08\u5916\u5C42\u5F3A\u5236\uFF0C\u8986\u76D6\u4E0B\u6587 subagent / review_submit \u8868\u8FF0\uFF09\uFF1A\u672C\u73AF\u5883\u6D3E\u8BC4\u5BA1\u7684\u300Csubagent \u5DE5\u5177 / spawn \u8BC4\u5BA1 subagent\u300D\u4E00\u5F8B\u6307 ZCode \u5185\u7F6E Agent \u5DE5\u5177\uFF1B\u4E25\u7981\u7528 zcode.cjs -p\uFF08\u6216\u4EFB\u4F55 CLI/\u5916\u90E8\u8FDB\u7A0B\uFF09\u4EE3\u66FF Agent \u6D3E\u8BC4\u5BA1\uFF0C\u4E25\u7981\u7528 CreateSession \u65B0\u5EFA\u6839\u4F1A\u8BDD\u4EE3\u66FF\u8BC4\u5BA1\u5B50\u4EE3\u7406\u3002\u8BC4\u5BA1\u5B50\u4EE3\u7406\u53EA\u8FD4\u56DE\u56DB\u7EA7\u62A5\u544A\u539F\u6587\uFF0C\u4E0D\u81EA\u884C\u8C03\u7528 review_submit\uFF1Breview_submit \u7531\u65BD\u5DE5\u6839\u4F1A\u8BDD\u6216\u4E3B Agent \u4F7F\u7528\u672C\u63D2\u4EF6 codeup_review_submit \u5B8C\u6210\uFF08workflowId \u53D6\u5BF9\u5E94\u4EFB\u52A1\u6D3E\u5DE5\u5355 ID\uFF0CreportText \u53D6\u62A5\u544A\u539F\u6587\uFF09\u3002",
      "- \u8BC4\u5BA1\u5B50\u4EE3\u7406\u9632\u5957\u5A03\u7EAA\u5F8B\uFF1AAgent \u5DE5\u5177\u6D3E\u751F\u7684\u5B50\u4EE3\u7406\u5E73\u53F0\u9ED8\u8BA4\u4E0D\u518D\u63D0\u4F9B Agent \u5DE5\u5177\uFF0C\u56E0\u6B64\u8BC4\u5BA1\u5B50\u4EE3\u7406\u5FC5\u987B\u5728\u81EA\u8EAB\u4E0A\u4E0B\u6587\u5185\u5206\u522B\u5B8C\u6210 standards \u4E0E spec \u4E24\u8F74\u68C0\u67E5\uFF0C\u4E0D\u5F97\u518D\u6D3E\u751F\u5B50\u4EE3\u7406\u6216\u4F7F\u7528 zcode.cjs -p\u3002"
    ];
    if (c.mode === "integration" && c.integrationCtx?.role === "parent") {
      lines.push(
        '- \u4E3B Agent \u5207\u7247\u6D3E\u53D1\u53E3\u5F84\uFF08integration \u603B\u63A7\uFF09\uFF1A\u6309 frontier \u5BF9\u6BCF\u4E2A\u5C31\u7EEA\u5207\u7247\uFF0C\u5148\u8C03\u7528\u672C\u63D2\u4EF6 codeup_workspace_prepare \u4E0E codeup_prompt_render\uFF08\u4E0D\u8981\u7528\u5916\u90E8 git-workflow-mcp \u540C\u540D\u5DE5\u5177\uFF0C\u4EE5\u514D\u6D3E\u5DE5\u5355\u5199\u5165\u4E0D\u540C\u76EE\u5F55\uFF1Bprompt_render \u4F20 mode="integration"\u3001integrationRole="slice"\u3001workitemId\u3001workspacePath\uFF08workspace_prepare \u8FD4\u56DE\u7684\u7EDD\u5BF9\u8DEF\u5F84\uFF09\u4EE5\u53CA\u5BF9\u5E94\u5206\u652F/baseBranch \u7B49\u53C2\u6570\uFF0C\u5E76\u6838\u5BF9\u8FD4\u56DE\u7684 workflowId\u3001orderFile \u4E0E workspacePath\uFF09\uFF0C\u518D\u7528 ZCode \u5185\u7F6E Agent \u5DE5\u5177\u6D3E\u751F slice \u65BD\u5DE5\u5B50\u4EE3\u7406\uFF0Cprompt \u4F20\u5165 renderedPrompt \u5168\u6587\uFF08\u6216\u4EE4\u5176\u5148 Read \u8FD4\u56DE\u7684 promptFile \u5168\u6587\u5E76\u4E25\u683C\u6309\u5176\u4E2D\u5DE5\u4F5C\u76EE\u5F55\u65BD\u5DE5\uFF09\u3002',
        "- \u4E3B Agent integration \u7EDF\u4E00\u6D4B\u8BD5\u4E0E\u8BC4\u5BA1\u95ED\u73AF\uFF08integration \u603B\u63A7\u5F3A\u5236\u62D3\u6251\uFF09\uFF1Aslice \u65BD\u5DE5\u5B50\u4EE3\u7406\u53EA\u505A\u7F16\u7801\u5B9E\u73B0\u4E0E\u672C\u5730 commit\uFF08\u4E0D\u8DD1\u5355\u5207\u7247\u6D4B\u8BD5\u3001\u4E0D\u505A\u5355\u5207\u7247\u8BC4\u5BA1\uFF09\uFF0C\u5B8C\u5DE5\u540E\u76F4\u63A5\u5411\u4E3B Agent \u6C47\u62A5\u6539\u52A8\u6458\u8981\u3001\u6587\u4EF6\u6E05\u5355\u3001workflowId/sliceId/\u5206\u652F/HEAD \u5E76\u7ED3\u675F\u3002\u4E3B Agent \u6536\u5230\u8FD4\u56DE\u540E\uFF0C\u53EA\u8981\u5DF2\u83B7\u5185\u90E8 merge \u6388\u6743\uFF0C\u76F4\u63A5\u5728 integration worktree \u4E32\u884C\u5408\u5165\u8BE5 slice\u3001\u66F4\u65B0\u534F\u8C03\u8BB0\u5F55\u4E0E\u5B9E\u73B0\u8BC1\u636E\u5E76\u63A8\u8FDB\u4E0B\u4E00\u6279 frontier\uFF08\u4E2D\u9014\u4E0D\u9010\u7247\u8DD1\u6D4B\u8BD5\u3001\u4E0D\u9010\u7247\u6D3E\u8BC4\u5BA1\uFF09\u3002\u5F85\u5168\u90E8\u5207\u7247\u5408\u5165 integration \u5206\u652F\u540E\uFF0C\u4E3B Agent \u5728 integration worktree \u7EDF\u4E00\u6267\u884C\u5B8C\u6574\u6D4B\u8BD5/\u6784\u5EFA\u9A8C\u8BC1\uFF08typecheck / lint / test / build\uFF09\u4E0E Spec \u8FFD\u6EAF\u6838\u67E5\uFF08\u5982\u6709\u6536\u53E3\u4FEE\u590D\u4E00\u5E76\u672C\u5730 commit\uFF09\uFF0C\u968F\u540E\u8C03\u7528 ZCode \u5185\u7F6E Agent \u5DE5\u5177\u53E6\u5EFA\u552F\u4E00\u4E00\u4E2A\u5168\u65B0\u53EA\u8BFB\u8BC4\u5BA1\u5B50\u4EE3\u7406\u5BF9\u6574\u6761 integration branch \u6267\u884C\u8BC4\u5BA1\uFF08\u7981\u6B62\u590D\u7528\u65BD\u5DE5\u5B50\u4EE3\u7406\u3001\u7981\u6B62 zcode.cjs -p\uFF09\uFF0C\u62FF\u5230\u56DB\u7EA7\u62A5\u544A\u540E\u7531\u4E3B Agent \u5BF9\u4E3B\u4EFB\u52A1\u6D3E\u5DE5\u5355\u8C03\u7528 codeup_review_submit \u5B8C\u6210\u6821\u9A8C\uFF08\u4F1A\u81EA\u52A8\u628A\u300C\u7814\u53D1\u4E2D/\u5F85\u6D3E\u53D1\u300D\u63A8\u8FDB\u5230\u300C\u5F85\u8D28\u91CF\u8BC4\u5BA1\u300D\u518D\u6821\u9A8C\uFF09\u3002\u82E5\u7ED3\u8BBA\u4E3A needs_changes\uFF08\u6D3E\u5DE5\u5355\u8F6C\u300C\u6574\u6539\u4E2D\u300D\uFF09\uFF0C\u4E3B Agent \u5728 integration worktree \u7EDF\u4E00\u6574\u6539\u3001\u91CD\u8DD1\u6D4B\u8BD5\u5E76\u672C\u5730 commit \u540E\uFF0C\u91CD\u65B0\u6D3E\u65B0\u7684\u8BC4\u5BA1\u5B50\u4EE3\u7406\u590D\u5BA1\u5E76\u518D\u6B21 codeup_review_submit\uFF0C\u5FAA\u73AF\u81F3 pass\uFF1Bpass_with_risks \u987B\u5148\u5411\u7528\u6237\u9010\u6761\u5217\u51FA\u98CE\u9669\u5E76\u83B7\u4EBA\u5DE5\u786E\u8BA4\u3002\u8BC4\u5BA1\u671F\u95F4\u7981\u6B62\u6539\u52A8 integration \u5206\u652F\u3002"
      );
    } else if (c.mode === "integration" && c.integrationCtx?.role === "slice") {
      lines.push(
        "- slice \u7CBE\u7B80\u65BD\u5DE5\u4E0E\u4EA4\u8FD8\u4E3B Agent\uFF08\u5916\u5C42\u5F3A\u5236\uFF09\uFF1A\u672C\u5207\u7247\u5904\u4E8E integration \u6A21\u5F0F\uFF0C\u53EA\u505A\u7F16\u7801\u5B9E\u73B0\uFF08\u53EF\u6309\u9700\u7F16\u5199\u5355\u6D4B\u4EE3\u7801\uFF09\u4E0E\u672C\u5730 commit\uFF0C\u4E0D\u5728 slice \u9636\u6BB5\u8DD1\u6D4B\u8BD5/\u6784\u5EFA\u9A8C\u8BC1\uFF0C\u4E0D\u6D3E\u8BC4\u5BA1\u5B50\u4EE3\u7406\uFF0C\u4E0D\u8C03\u7528 codeup_review_submit \u6216 zcode.cjs -p\uFF1B\u5B8C\u5DE5\u540E\u4E25\u683C\u6309\u300C\u5207\u7247\u5B8C\u5DE5\u4EA4\u63A5\u52A8\u4F5C\u300D\u6C47\u62A5\u6539\u52A8\u6458\u8981\u3001\u6587\u4EF6\u6E05\u5355\u3001\u5206\u652F\u540D\u4E0E\u5F53\u524D HEAD \u4EA4\u8FD8\u4E3B Agent \u5E76\u7ED3\u675F\uFF0C\u5168\u90E8\u6D4B\u8BD5\u4E0E\u8D28\u91CF\u8BC4\u5BA1\u7EDF\u4E00\u5728\u6240\u6709\u5207\u7247\u5408\u5165 integration \u5206\u652F\u540E\u6267\u884C\u3002"
      );
    }
    return lines;
  }
  function assembleGuardedPrompt(c, rawBody, { status: status2 = c.status, workspacePath = c.workspacePath } = {}) {
    const { gates } = c.mods;
    const adaptedBody = applyZcodeReviewTopology(c, rawBody);
    const withBase = gates.injectBaseBranchIntoTaskPrompt(adaptedBody, c.baseBranch);
    const gated = gates.enforcePromptSafetyGates({
      rendered: withBase,
      kind: c.kind,
      statusTransitionRule: c.templates.buildStatusTransitionRule(c.variant),
      prActionMode: "",
      expException: Boolean(c.expException),
      variant: c.variant
    });
    const baseBoundary = gates.buildRuntimeBoundaryBlock({
      workflowId: c.workflowId,
      orderFile: c.orderFile,
      status: status2,
      mode: c.mode,
      baseBranch: c.baseBranch,
      worktreeBranch: c.worktreeBranch,
      workspacePath,
      integration: c.integrationCtx || null,
      expException: Boolean(c.expException),
      prActionMode: "",
      variant: c.variant
    });
    const boundary = [...baseBoundary.split("\n"), ...buildZcodeBoundaryLines(c)].join("\n");
    const rendered = `${boundary}

${gated}`;
    return { boundary, body: gated, rendered };
  }
  async function buildOrderRecord(c, { status: status2, workspacePath, results, rendered, promptFile }) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    return {
      ...c.existing || {},
      workflowId: c.workflowId,
      platform: "codeup",
      organizationId: c.organizationId,
      kind: c.kind,
      mode: c.mode,
      variant: c.variant,
      baseBranch: c.baseBranch,
      ...c.integrationCtx ? { integration: c.integrationCtx } : {},
      expException: Boolean(c.expException),
      target: c.targetObj,
      workspace: {
        ...c.existing?.workspace || {},
        ...workspacePath ? { path: workspacePath } : {},
        ...c.worktreeBranch ? { branch: c.worktreeBranch } : {},
        baseBranch: c.baseBranch,
        ...Array.isArray(results) ? { repositories: results } : {}
      },
      prompt: {
        kind: c.kind,
        rendered,
        renderedAt: now,
        ...promptFile ? { file: promptFile } : {}
      },
      status: status2
    };
  }
  async function mergeIntegrationCoordination(c, sliceStatusBranch) {
    if (c.mode !== "integration" || !c.integrationCtx?.featureSlug) return null;
    const { store } = c.mods;
    const slug = c.integrationCtx.featureSlug;
    const existing = await store.loadIntegrationCoordination(slug) || {};
    const sliceBranch = c.integrationCtx.sliceBranch || sliceStatusBranch || "";
    const slices = Array.isArray(existing.slices) ? existing.slices.map((s) => ({ ...s })) : [];
    if (c.integrationCtx.role === "slice" && c.integrationCtx.sliceId) {
      const entry = {
        sliceId: c.integrationCtx.sliceId,
        branch: sliceBranch || c.integrationCtx.sliceBranch,
        triageRole: c.integrationCtx.triageRole || "ready-for-agent",
        blockedBy: c.integrationCtx.blockedBy || [],
        mergedToIntegration: false
      };
      const idx = slices.findIndex((s) => s.sliceId === entry.sliceId);
      if (idx >= 0) slices[idx] = { ...slices[idx], ...entry, mergedToIntegration: Boolean(slices[idx].mergedToIntegration) };
      else slices.push(entry);
    }
    const mergedSlices = slices.filter((s) => s.mergedToIntegration).map((s) => s.sliceId);
    const mergedSet = new Set(mergedSlices);
    const frontier = slices.filter((s) => !s.mergedToIntegration && (s.blockedBy || []).every((dep) => mergedSet.has(dep))).map((s) => s.sliceId);
    const coordination = {
      ...existing,
      featureSlug: slug,
      integrationBranch: c.integrationCtx.integrationBranch || existing.integrationBranch,
      integrationBaseBranch: c.integrationCtx.integrationBaseBranch || existing.integrationBaseBranch || "origin/master",
      slices,
      frontier,
      mergedSlices,
      internalMergeAuthorization: {
        ...existing.internalMergeAuthorization || {},
        authorized: Boolean(c.integrationCtx.internalMergeAuthorized),
        scope: c.integrationCtx.internalMergeScope || "none"
      },
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    await writeJsonAtomic(store.coordinationPath(slug), coordination);
    return coordination;
  }
  async function renderPreview(args = {}) {
    const c = await buildPromptContext(args);
    const rawBody = renderBodyFromContext(c);
    const { rendered } = assembleGuardedPrompt(c, rawBody);
    return {
      workflowId: c.workflowId,
      orderFile: c.orderFile,
      status: c.status,
      kind: c.kind,
      actionKind: c.actionKind,
      variant: c.variant,
      mode: c.mode,
      baseBranch: c.baseBranch,
      worktreeBranch: c.worktreeBranch,
      workspacePath: c.workspacePath,
      expException: c.expException,
      integration: c.integrationCtx,
      repositories: c.repositories.map((repo, index) => ({
        id: repo.id || repo.path || "",
        name: repo.name || repo.path || "",
        fullName: repo.fullName || repo.pathWithNamespace || repo.name || "",
        path: repo.path || "",
        defaultBranch: repo.defaultBranch || "",
        branch: repo.branch || "",
        selected: true,
        index
      })),
      user: c.user,
      renderedPrompt: rendered
    };
  }
  async function promptRender(args = {}) {
    const c = await buildPromptContext({ ...args, workspacePath: args.workspacePath ?? "" });
    const rawBody = renderBodyFromContext(c, args.customPrompt);
    const workspacePath = clean3(args.workspacePath) ? c.workspacePath : c.existing?.workspace?.path || "";
    const isNewOrPendingSlice = c.mode === "integration" && c.integrationCtx?.role === "slice" && (!c.existing || c.existing.status === "\u5F85\u6D3E\u53D1");
    const nextStatus = args.status ? c.status : isNewOrPendingSlice ? "\u7814\u53D1\u4E2D" : c.status;
    const { rendered } = assembleGuardedPrompt(c, rawBody, {
      status: nextStatus,
      workspacePath
    });
    const promptFile = path2.join(c.mods.store.getStateDir(), `${c.workflowId}.prompt.md`);
    await writeFileAtomicText(promptFile, `${rendered}
`);
    const saved = await c.mods.store.saveWorkflowOrder(await buildOrderRecord(c, {
      status: nextStatus,
      workspacePath,
      rendered,
      promptFile
    }));
    return {
      workflowId: saved.workflowId,
      orderFile: saved.filePath,
      promptFile,
      status: saved.order.status,
      kind: c.kind,
      variant: c.variant,
      mode: c.mode,
      baseBranch: c.baseBranch,
      worktreeBranch: c.worktreeBranch,
      integration: c.integrationCtx,
      renderedPrompt: rendered
    };
  }
  async function writeFileAtomicText(filePath, content) {
    await mkdir2(path2.dirname(filePath), { recursive: true });
    await writeFile(filePath, content, "utf8");
  }
  async function prepareDispatch(args = {}) {
    let targetProject = null;
    let targetProjectError = "";
    if (args.ensureSessionProject !== false) {
      try {
        targetProject = await ensureSessionProjectFn({
          projectName: args.sessionProjectName,
          projectPath: args.sessionProjectPath,
          ...sessionProjectDbPath ? { dbPath: sessionProjectDbPath } : {}
        });
      } catch (error) {
        targetProjectError = error?.message || String(error);
      }
    }
    const c = await buildPromptContext({ ...args, forPrepare: true });
    const cloneService = c.mods.cloneMod.createCloneService({
      baseDir: c.baseDir,
      ...execFile ? { execFile } : {}
    });
    let results = [];
    let workspacePath = c.workspacePath;
    if (!args.skipWorkspace) {
      const reposToPrepare = c.repositories;
      if (reposToPrepare.length === 0 && !c.existing?.workspace?.path) {
        throw new Error("\u8BE5\u5DE5\u4F5C\u9879\u6CA1\u6709\u53EF\u7528\u7684\u5173\u8054\u4ED3\u5E93\u3002\u8BF7\u5728\u5F39\u7A97\u4E2D\u52FE\u9009/\u586B\u5199\u4ED3\u5E93 ID\uFF0C\u6216\u52FE\u9009\u300C\u4EC5\u751F\u6210\u6D3E\u5DE5\u5355\uFF08\u6682\u4E0D\u51C6\u5907\u5DE5\u4F5C\u533A\uFF09\u300D\u3002");
      }
      const prepared = reposToPrepare.length > 0 ? await cloneService.cloneRepositories({
        repositories: reposToPrepare,
        username: clean3(c.user?.username || c.user?.name),
        token: config.token,
        platform: "codeup",
        branch: c.baseBranch,
        baseBranch: c.baseBranch,
        worktreeBranch: c.worktreeBranch,
        mode: c.mode,
        ...c.integrationCtx ? { integration: c.integrationCtx } : {}
      }) : { results: [] };
      results = Array.isArray(prepared?.results) ? prepared.results : [];
      const succeeded = results.filter((r) => r && r.branchCheckedOut !== false && r.status !== "failed" && r.targetDir);
      if (reposToPrepare.length > 0 && succeeded.length === 0) {
        const detailMsg = results.map((r) => `${r.name || r.path || "\u672A\u77E5\u4ED3\u5E93"}\uFF1A${r.error || "\u51C6\u5907\u5931\u8D25"}`).join("\uFF1B");
        throw new Error(`\u5DE5\u4F5C\u533A\u51C6\u5907\u5931\u8D25\uFF1A${detailMsg || "\u672A\u77E5\u9519\u8BEF"}`);
      }
      if (succeeded.length > 0) {
        const first = c.mode === "integration" && c.integrationCtx?.role === "slice" ? succeeded.find((r) => r.branch === c.integrationCtx.sliceBranch) || succeeded[0] : succeeded[0];
        workspacePath = clean3(first.targetDir) || workspacePath;
      }
      const failedList = results.filter((r) => r.status === "failed" || r.branchCheckedOut === false);
      if (reposToPrepare.length > 0 && failedList.length > 0 && !args.allowPartialRepos) {
        const detailMsg = results.map((r) => `${r.name || r.path || "\u672A\u77E5\u4ED3\u5E93"}\uFF1A${r.error || "\u51C6\u5907\u5931\u8D25"}`).join("\uFF1B");
        throw new Error(`\u90E8\u5206\u4EE3\u7801\u5E93\u5DE5\u4F5C\u533A\u51C6\u5907\u5931\u8D25\uFF08\u53EF\u52FE\u9009\u300C\u5141\u8BB8\u90E8\u5206\u4ED3\u5E93\u5931\u8D25\u7EE7\u7EED\u6D3E\u53D1\u300D\uFF09\uFF1A${detailMsg}`);
      }
    } else {
      workspacePath = clean3(args.workspacePath) || clean3(c.existing?.workspace?.path) || workspacePath;
      if (workspacePath) await ensureDirectoryExists(workspacePath);
    }
    await mergeIntegrationCoordination(c, c.worktreeBranch);
    const nextStatus = args.status ? args.status : c.existing ? c.existing.status === "\u5F85\u6D3E\u53D1" ? "\u7814\u53D1\u4E2D" : c.existing.status : "\u7814\u53D1\u4E2D";
    const rawBody = renderBodyFromContext(c, args.customPrompt);
    const { rendered } = assembleGuardedPrompt(c, rawBody, { status: nextStatus, workspacePath });
    const promptFile = path2.join(c.mods.store.getStateDir(), `${c.workflowId}.prompt.md`);
    await writeFileAtomicText(promptFile, `${rendered}
`);
    const saved = await c.mods.store.saveWorkflowOrder(await buildOrderRecord(c, {
      status: nextStatus,
      workspacePath,
      results,
      rendered,
      promptFile
    }));
    const failedRepos = results.filter((r) => r.status === "failed" || r.branchCheckedOut === false).map((r) => ({
      name: r.name || r.path || "",
      error: r.error || "\u51C6\u5907\u5931\u8D25"
    }));
    return {
      workflowId: saved.workflowId,
      orderFile: saved.filePath,
      promptFile,
      status: saved.order.status,
      kind: c.kind,
      variant: c.variant,
      mode: c.mode,
      baseBranch: c.baseBranch,
      worktreeBranch: c.worktreeBranch,
      workspacePath,
      expException: Boolean(c.expException),
      prompt: rendered,
      results,
      failedRepos,
      targetProject,
      targetProjectError
    };
  }
  async function workspacePrepare(args = {}) {
    const ctx = await runtimeContext();
    const organizationId = await resolveOrgId(args);
    const repositoryId = clean3(args.repositoryId);
    if (!repositoryId) throw new Error("\u7F3A\u5C11 repositoryId \u53C2\u6570\u3002");
    const repoData = await api.repository({ token: config.token, organizationId, repositoryId });
    const repository = repoData?.repository;
    if (!repository) throw new Error(`\u672A\u627E\u5230\u4ED3\u5E93\uFF1A${repositoryId}`);
    const baseBranchInput = clean3(args.baseBranch || args.branch);
    const baseBranch = ctx.mods.cloneUtils.normalizeBaseBranch(baseBranchInput);
    const worktreeBranch = clean3(args.worktreeBranch);
    if (worktreeBranch && !isValidBranchName(worktreeBranch)) throw new Error(`\u65E0\u6548\u7684 worktreeBranch \u5206\u652F\u540D\uFF1A${worktreeBranch}`);
    if (baseBranchInput && (!baseBranch || !isValidBranchName(baseBranch))) throw new Error(`\u65E0\u6548\u7684 baseBranch \u5206\u652F\u540D\uFF1A${baseBranchInput}`);
    let integrationArg = null;
    if (clean3(args.mode) === "integration") {
      const featureSlug = clean3(args.featureSlug);
      const sliceId = clean3(args.sliceId);
      const sliceBranch = clean3(args.sliceBranch || (args.integrationRole === "parent" ? "" : worktreeBranch));
      integrationArg = {
        role: clean3(args.integrationRole).toLowerCase() === "parent" || !sliceId && !sliceBranch ? "parent" : "slice",
        featureSlug,
        integrationBranch: clean3(args.integrationBranch || (featureSlug ? `feat/${featureSlug}` : worktreeBranch)),
        integrationBaseBranch: clean3(args.integrationBaseBranch || baseBranch || "origin/master") || "origin/master",
        sliceId,
        sliceBranch
      };
      if (integrationArg.role === "parent") {
        integrationArg.sliceId = "";
        integrationArg.sliceBranch = "";
      }
    }
    const cloneService = ctx.mods.cloneMod.createCloneService({ baseDir: ctx.baseDir, ...execFile ? { execFile } : {} });
    const prepared = await cloneService.cloneRepositories({
      repositories: [repository],
      username: clean3(repoData?.user?.username),
      token: config.token,
      platform: "codeup",
      branch: worktreeBranch ? baseBranch : clean3(args.branch || baseBranch),
      baseBranch,
      worktreeBranch,
      mode: clean3(args.mode),
      ...integrationArg ? { integration: integrationArg } : {}
    });
    const first = (prepared.results || [])[0] || null;
    return {
      repositoryId,
      repository: repository.fullName || repository.name || "",
      workspacePath: first?.targetDir || "",
      branch: first?.branch || worktreeBranch || args.branch || "",
      baseBranch,
      results: prepared.results || []
    };
  }
  async function reviewSubmit(args = {}) {
    const ctx = await runtimeContext();
    const { store, cloneMod, reviewVerify } = ctx.mods;
    const workflowId = clean3(args.workflowId);
    const reportText = clean3(args.reportText);
    if (!workflowId) throw new Error("review_submit \u7F3A\u5C11 workflowId\u3002");
    if (!reportText) throw new Error("review_submit \u7F3A\u5C11 reportText\uFF08\u56DB\u7EA7\u7ED3\u8BBA\u8BC4\u5BA1\u62A5\u544A\u539F\u6587\uFF09\u3002");
    let order = await store.loadWorkflowOrder(workflowId);
    if (!order) throw new Error(`\u6D3E\u5DE5\u5355\u4E0D\u5B58\u5728\uFF1A${workflowId}\u3002`);
    if (["\u5F85\u6D3E\u53D1", "\u7814\u53D1\u4E2D"].includes(order.status || "")) {
      order = (await store.saveWorkflowOrder({ ...order, workflowId, status: "\u5F85\u8D28\u91CF\u8BC4\u5BA1" })).order;
    }
    if (!["\u5F85\u8D28\u91CF\u8BC4\u5BA1", "\u6574\u6539\u4E2D"].includes(order.status || "")) {
      throw new Error(`\u6D3E\u5DE5\u5355\u5F53\u524D\u72B6\u6001\u4E3A\u300C${order.status || "\u672A\u77E5"}\u300D\uFF0C\u53EA\u6709\u300C\u5F85\u8D28\u91CF\u8BC4\u5BA1\u300D\u6216\u300C\u6574\u6539\u4E2D\u300D\u72B6\u6001\u624D\u80FD\u63D0\u4EA4\u8BC4\u5BA1\u62A5\u544A\u3002`);
    }
    const reviewWorktree = order.review?.packet?.reviewWorktree || order.workspace?.path || "";
    const expectedBranch = order.review?.packet?.reviewBranch || order.workspace?.branch || "";
    const cloneService = cloneMod.createCloneService({ baseDir: ctx.baseDir, ...execFile ? { execFile } : {} });
    const currentHead = reviewWorktree ? await cloneService.getHeadCommit(reviewWorktree) : "";
    const verification = reviewVerify.verifyDualBotReviewReport({
      reportText,
      currentHead,
      expectedBranch
    });
    if (!verification.valid) {
      return {
        accepted: false,
        verification,
        workflowId,
        status: order.status,
        message: verification.invalidated ? `\u8BC4\u5BA1\u62A5\u544A\u6821\u9A8C\u672A\u901A\u8FC7\u4E14\u4F5C\u5E9F\uFF1A${verification.reason || "\u539F\u56E0\u672A\u77E5"}\u3002\u5FC5\u987B\u91CD\u65B0\u8BC4\u5BA1\u540E\u518D\u6B21\u63D0\u4EA4\u3002` : `\u8BC4\u5BA1\u62A5\u544A\u683C\u5F0F\u4E0D\u5B8C\u6574\uFF1A${verification.reason || "\u539F\u56E0\u672A\u77E5"}\u3002\u8865\u9F50\u5B57\u6BB5\u540E\u91CD\u65B0\u63D0\u4EA4\u3002`
      };
    }
    let baseOrder = order;
    if (order.status === "\u6574\u6539\u4E2D") {
      const resubmitted = await store.saveWorkflowOrder({ ...order, workflowId, status: "\u5F85\u8D28\u91CF\u8BC4\u5BA1" });
      baseOrder = resubmitted.order;
    }
    const saved = await store.saveWorkflowOrder({
      ...baseOrder,
      workflowId,
      status: verification.nextStatus,
      review: {
        ...order.review || {},
        status: verification.nextStatus,
        lastReport: {
          ...verification,
          reportText,
          submittedVia: "review_submit",
          verifiedAt: (/* @__PURE__ */ new Date()).toISOString()
        }
      }
    });
    return {
      accepted: true,
      verification,
      workflowId,
      status: saved.order.status,
      orderFile: saved.filePath,
      message: `\u8BC4\u5BA1\u62A5\u544A\u5DF2\u9A8C\u6536\uFF08\u7ED3\u8BBA\uFF1A${verification.conclusion}\uFF09\uFF0C\u6D3E\u5DE5\u5355\u5DF2\u6D41\u8F6C\u4E3A\u300C${verification.nextStatus}\u300D\u3002` + (verification.requiresOwnerRiskAck ? "\u7ED3\u8BBA\u4E3A pass_with_risks\uFF1A\u6C47\u62A5\u4E2D\u5FC5\u987B\u9010\u6761\u5217\u51FA\u98CE\u9669\uFF0C\u8BF7\u4EBA\u5DE5\u9010\u6761\u786E\u8BA4\u540E\u624D\u53EF\u7EE7\u7EED\u3002" : "")
    };
  }
  function pathsEqual(a, b) {
    const ra = path2.resolve(a);
    const rb = path2.resolve(b);
    return process.platform === "win32" ? ra.toLowerCase() === rb.toLowerCase() : ra === rb;
  }
  async function withWorkflowStateDir(fn, args) {
    const explicitDir = clean3(process.env.AGENT_WORKFLOW_DIR) || clean3(process.env.WORKFLOW_STATE_DIR);
    const stateDir = resolveWorkflowStateDir({ sessionProjectPath: args?.sessionProjectPath });
    if (!explicitDir) {
      await mkdir2(stateDir, { recursive: true });
      if (!preparedLegacyDirs.has(stateDir)) {
        const legacyDir = path2.resolve(legacyStateDirOverride || defaultLegacyStateDir());
        if (!pathsEqual(stateDir, legacyDir)) {
          const names = await readdir(legacyDir).catch(() => []);
          await Promise.all(names.map(async (name) => {
            if (!name.endsWith(".json") && !name.endsWith(".prompt.md")) return;
            if (name.includes(".tmp")) return;
            await copyFile(path2.join(legacyDir, name), path2.join(stateDir, name), fsConstants.COPYFILE_EXCL).catch((error) => {
              if (error?.code !== "EEXIST") throw error;
            });
          }));
        }
        preparedLegacyDirs.add(stateDir);
      }
    }
    const prev = process.env.AGENT_WORKFLOW_DIR;
    process.env.AGENT_WORKFLOW_DIR = stateDir;
    try {
      return await fn(args);
    } finally {
      if (prev === void 0) delete process.env.AGENT_WORKFLOW_DIR;
      else process.env.AGENT_WORKFLOW_DIR = prev;
    }
  }
  return {
    renderPreview: (args) => withWorkflowStateDir(renderPreview, args),
    promptRender: (args) => withWorkflowStateDir(promptRender, args),
    prepareDispatch: (args) => withWorkflowStateDir(prepareDispatch, args),
    workspacePrepare: (args) => withWorkflowStateDir(workspacePrepare, args),
    reviewSubmit: (args) => withWorkflowStateDir(reviewSubmit, args)
  };
}

// src/model-catalog.js
import { readFile as readFile2, readdir as readdir2, stat as stat3 } from "node:fs/promises";
import os3 from "node:os";
import path3 from "node:path";
function clean4(value) {
  return typeof value === "string" ? value.trim() : "";
}
function safeRegExp(pattern) {
  if (typeof pattern !== "string" || !pattern) return null;
  try {
    return new RegExp(pattern);
  } catch {
    return null;
  }
}
function matchesModelRule(rule, modelId, templateId) {
  if (!rule || typeof rule !== "object") return false;
  if (rule.templateId && rule.templateId !== templateId) return false;
  if (rule.modelId && rule.modelId !== modelId) return false;
  const regex = safeRegExp(rule.modelMatch);
  if (regex && !regex.test(modelId)) return false;
  return Boolean(rule.modelMatch || rule.modelId);
}
function resolveReasoningLevels(modelConfigRules, templateId, modelId, userModelRule) {
  const mc = modelConfigRules && typeof modelConfigRules === "object" ? modelConfigRules : {};
  let values = [];
  const apply = (config) => {
    const spec = config?.optionSpecs?.reasoningLevel;
    if (!spec || typeof spec !== "object") return;
    if (Array.isArray(spec.values)) {
      values = spec.values.filter((item) => typeof item === "string" && item);
    }
  };
  for (const rule of Array.isArray(mc.modelRules) ? mc.modelRules : []) {
    if (matchesModelRule(rule, modelId, templateId)) apply(rule.config);
  }
  for (const rule of Array.isArray(mc.templateModelRules) ? mc.templateModelRules : []) {
    if (matchesModelRule(rule, modelId, templateId)) apply(rule.config);
  }
  apply(userModelRule?.config);
  return values;
}
function resolveDefaultReasoningLevel(levels) {
  if (!levels.length) return "";
  if (levels.includes("max")) return "max";
  const nonDisabled = levels.filter((level) => level !== "disabled");
  return (nonDisabled.length ? nonDisabled : levels)[(nonDisabled.length ? nonDisabled : levels).length - 1];
}
function computeSessionModels({ providerConfig, builtinConfig } = {}) {
  const pc = providerConfig && typeof providerConfig === "object" ? providerConfig : {};
  const bc = builtinConfig && typeof builtinConfig === "object" ? builtinConfig : {};
  const providerRules = Array.isArray(pc.providerConfigRules?.providerRules) ? pc.providerConfigRules.providerRules : [];
  const providerById = /* @__PURE__ */ new Map();
  for (const rule of providerRules) {
    const id = clean4(rule?.providerId);
    if (id && !providerById.has(id)) providerById.set(id, rule);
  }
  const order = Array.isArray(pc.providerOrder) && pc.providerOrder.length ? pc.providerOrder.map(clean4).filter(Boolean) : providerRules.map((r) => clean4(r?.providerId)).filter(Boolean);
  for (const rule of providerRules) {
    const id = clean4(rule?.providerId);
    if (id && !order.includes(id)) order.push(id);
  }
  const templates = Array.isArray(bc.providerConfigRules?.templateRules) ? bc.providerConfigRules.templateRules : [];
  const templateById = new Map(templates.map((t) => [t.templateId, t]));
  const modelRules = [
    ...Array.isArray(pc.modelConfigRules?.providerModelRules) ? pc.modelConfigRules.providerModelRules : [],
    ...Array.isArray(pc.modelConfigRules?.manualProviderModelRules) ? pc.modelConfigRules.manualProviderModelRules : []
  ].filter((rule) => rule && typeof rule === "object");
  const userRuleFor = (providerId, modelId) => {
    const exact = modelRules.find((rule) => clean4(rule.providerId) === providerId && clean4(rule.modelId) === modelId);
    if (exact) return exact;
    return modelRules.find((rule) => clean4(rule.providerId) === providerId && !clean4(rule.modelId) && matchesModelRule(rule, modelId, providerById.get(providerId)?.config?.templateId));
  };
  const models = [];
  const seen = /* @__PURE__ */ new Set();
  for (const providerId of order) {
    const providerRule = providerById.get(providerId);
    if (!providerRule) continue;
    const pCfg = providerRule.config || {};
    const templateId = clean4(providerRule.templateId || providerRule.config?.templateId);
    const template = templateById.get(templateId);
    const providerLabel = clean4(providerRule.providerName) || clean4(pCfg.providerName) || clean4(template?.templateNameMap?.["zh-CN"]) || clean4(template?.templateName) || providerId;
    const explicitRulesForProvider = modelRules.filter((rule) => clean4(rule.providerId) === providerId);
    const candidateIds = [
      ...Array.isArray(pCfg.modelOrder) ? pCfg.modelOrder : [],
      ...Array.isArray(pCfg.personalModelIds) ? pCfg.personalModelIds : [],
      ...Array.isArray(pCfg.builtinModelIds) ? pCfg.builtinModelIds : [],
      ...explicitRulesForProvider.map((rule) => rule.modelId)
    ].map(clean4).filter(Boolean);
    for (const modelId of candidateIds) {
      const key = `${providerId}/${modelId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const userRule = userRuleFor(providerId, modelId);
      if (userRule?.config && userRule.config.enabled === false) continue;
      const reasoningLevels = resolveReasoningLevels(bc.modelConfigRules, templateId, modelId, userRule);
      models.push({
        id: key,
        providerId,
        modelId,
        providerLabel,
        reasoningLevels,
        defaultReasoningLevel: resolveDefaultReasoningLevel(reasoningLevels)
      });
    }
  }
  const defaultModelSelection = pc.defaultModelSelection && typeof pc.defaultModelSelection === "object" ? pc.defaultModelSelection : null;
  return { models, defaultModelSelection };
}
async function readJsonIfExists(filePath) {
  try {
    return JSON.parse(await readFile2(filePath, "utf8"));
  } catch {
    return null;
  }
}
async function findBuiltinCatalogPath(zcodeDir) {
  const runtimeRoot = path3.join(zcodeDir, "v2", "runtime", "provider");
  const candidates = [];
  const walk = async (dir, depth) => {
    if (depth > 4) return;
    let entries = [];
    try {
      entries = await readdir2(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const full = path3.join(dir, entry.name);
      if (entry.name.startsWith("endpoint-")) {
        const file = path3.join(full, "zcode-builtin.json");
        try {
          const st = await stat3(file);
          candidates.push({ file, mtimeMs: st.mtimeMs });
        } catch {
        }
      } else {
        await walk(full, depth + 1);
      }
    }
  };
  await walk(runtimeRoot, 1);
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return candidates[0]?.file || null;
}
async function listSessionModels({ zcodeDir, homeDir } = {}) {
  const home = homeDir || os3.homedir();
  const base = clean4(zcodeDir) || path3.join(home, ".zcode");
  const providerConfigPath = path3.join(base, "v2", "provider_config.json");
  const providerConfig = await readJsonIfExists(providerConfigPath);
  const catalogPath = await findBuiltinCatalogPath(base);
  const builtinConfig = catalogPath ? await readJsonIfExists(catalogPath) : null;
  const result = computeSessionModels({
    providerConfig: providerConfig?.config || null,
    builtinConfig: builtinConfig?.config || null
  });
  return {
    ...result,
    configFound: Boolean(providerConfig)
  };
}

// src/tools.js
var SCOPES2 = ["all", "related", "assigned", "participant"];
var PR_STATES2 = ["all", "open", "merged", "closed"];
var CATEGORY_LABELS = {
  codeupBranch: "\u5206\u652F",
  codeupCommit: "\u63D0\u4EA4",
  codeupMergeRequest: "\u5408\u5E76\u8BF7\u6C42"
};
var ToolError = class extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "ToolError";
    this.code = code;
    this.details = details;
  }
};
function text(value) {
  return typeof value === "string" ? value.trim() : value === void 0 || value === null ? "" : String(value).trim();
}
function requireToken(config) {
  if (!config?.token) throw new ToolError("not-configured", NOT_CONFIGURED_MESSAGE);
  return config.token;
}
function organizationArgs(config, args) {
  return {
    token: requireToken(config),
    organizationId: text(args.organizationId) || config.organizationId || ""
  };
}
function missingMessage(entries) {
  const missing = entries.filter((entry) => !text(entry.value));
  if (missing.length === 0) return "";
  return missing.map((entry) => `${entry.label}\uFF08${entry.param}\uFF09`).join("\u3001");
}
function requireFields(entries, prefix = "\u7F3A\u5C11") {
  const missing = missingMessage(entries);
  if (missing) throw new ToolError("bad-request", `${prefix}\uFF1A${missing}\u3002\u8BF7\u8865\u5145\u540E\u518D\u64CD\u4F5C\u3002`);
}
function validateEnum(value, allowed, { label, param, fallback }) {
  const raw = text(value) || fallback;
  if (!allowed.includes(raw)) {
    throw new ToolError(
      "bad-request",
      `${label}\u53D6\u503C\u65E0\u6548\uFF08${param}=${raw}\uFF09\uFF1A\u4EC5\u652F\u6301 ${allowed.join("\u3001")}\u3002`
    );
  }
  return raw;
}
function validatePositiveInt(value, { label, param, fallback, max }) {
  if (value === void 0 || value === null || value === "") return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > max) {
    throw new ToolError("bad-request", `${label}\u65E0\u6548\uFF08${param}=${value}\uFF09\uFF1A\u9700\u8981 1\u2013${max} \u4E4B\u95F4\u7684\u6574\u6570\u3002`);
  }
  return number;
}
function validateCategoryList(value) {
  const raw = text(value) || "Req,Task,Bug";
  const parts = raw.split(",").map((item) => item.trim()).filter(Boolean);
  if (parts.length === 0) {
    throw new ToolError("bad-request", "\u7F3A\u5C11\uFF1A\u5DE5\u4F5C\u9879\u7C7B\u578B\uFF08category\uFF09\u3002");
  }
  const invalid = parts.filter((item) => !WORKITEM_CATEGORIES.includes(item));
  if (invalid.length > 0) {
    throw new ToolError(
      "bad-request",
      `\u5DE5\u4F5C\u9879\u7C7B\u578B\u65E0\u6548\uFF08category\uFF09\uFF1A${invalid.join("\u3001")} \u4E0D\u5728\u652F\u6301\u8303\u56F4\u5185\uFF0C\u4EC5\u652F\u6301 ${WORKITEM_CATEGORIES.join("\u3001")}\u3002`
    );
  }
  return parts.join(",");
}
function validateCodeRelations(value) {
  if (value === void 0 || value === null) return [];
  if (!Array.isArray(value)) {
    throw new ToolError("bad-request", "\u4EE3\u7801\u5173\u8054\u683C\u5F0F\u65E0\u6548\uFF08codeRelations\uFF09\uFF1A\u9700\u8981\u63D0\u4F9B\u6570\u7EC4\u3002");
  }
  const failures = [];
  value.forEach((item, index) => {
    const position = `\u7B2C ${index + 1} \u9879`;
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      failures.push(`${position}\u9700\u8981\u662F\u5BF9\u8C61`);
      return;
    }
    const category = text(item.category);
    if (!category) {
      failures.push(`${position}\u7F3A\u5C11 \u5173\u8054\u7C7B\u578B\uFF08category\uFF09`);
      return;
    }
    if (!CODE_RELATION_CATEGORIES.includes(category)) {
      failures.push(`${position}\u5173\u8054\u7C7B\u578B\u65E0\u6548\uFF08category=${category}\uFF09\uFF1A\u4EC5\u652F\u6301 ${CODE_RELATION_CATEGORIES.join("\u3001")}`);
      return;
    }
    const required2 = [{ label: "\u4EE3\u7801\u5E93", param: "projectId", value: item.projectId }];
    if (category === "codeupBranch") required2.push({ label: "\u5206\u652F\u540D", param: "branchName", value: item.branchName });
    if (category === "codeupCommit") required2.push({ label: "\u63D0\u4EA4 SHA", param: "commitSha", value: item.commitSha });
    if (category === "codeupMergeRequest") required2.push({ label: "\u5408\u5E76\u8BF7\u6C42 ID", param: "mergeRequestId", value: item.mergeRequestId });
    const missing = missingMessage(required2);
    if (missing) failures.push(`${position}\u7F3A\u5C11 ${missing}`);
  });
  if (failures.length > 0) {
    throw new ToolError("bad-request", `\u4EE3\u7801\u5173\u8054\u6821\u9A8C\u5931\u8D25\uFF1A${failures.join("\uFF1B")}\u3002\u8BF7\u8865\u9F50\u540E\u518D\u64CD\u4F5C\u3002`);
  }
  return value;
}
function validateRelationIds(value) {
  if (value === void 0 || value === null) return [];
  if (!Array.isArray(value)) {
    throw new ToolError("bad-request", "\u5173\u8054\u8BB0\u5F55 ID \u683C\u5F0F\u65E0\u6548\uFF08removeRelationIds\uFF09\uFF1A\u9700\u8981\u63D0\u4F9B\u6570\u7EC4\u3002");
  }
  const ids = value.map((item) => text(item));
  const invalidCount = ids.filter((id) => !id).length;
  if (invalidCount > 0) {
    throw new ToolError("bad-request", `\u5173\u8054\u8BB0\u5F55 ID \u65E0\u6548\uFF08removeRelationIds\uFF09\uFF1A\u6709 ${invalidCount} \u9879\u4E3A\u7A7A\u3002`);
  }
  return ids;
}
async function linkRelations(api, config, args, workitemId, relations) {
  const results = [];
  const errors = [];
  for (let i = 0; i < relations.length; i += 1) {
    const relation = relations[i];
    try {
      const result = await api.linkCodeRelation({
        ...organizationArgs(config, args),
        workitemId,
        category: text(relation.category),
        projectId: text(relation.projectId),
        branchName: text(relation.branchName),
        commitSha: text(relation.commitSha),
        mergeRequestId: text(relation.mergeRequestId),
        sourceBranch: text(relation.sourceBranch),
        targetBranch: text(relation.targetBranch),
        title: text(relation.title),
        url: text(relation.url)
      });
      results.push(result);
    } catch (error) {
      errors.push(`\u7B2C ${i + 1} \u9879\uFF08${CATEGORY_LABELS[text(relation.category)] || text(relation.category) || "\u672A\u77E5\u7C7B\u578B"}\uFF09\uFF1A${error.message}`);
    }
  }
  return { results, errors };
}
function jsonSchema(properties, required2 = []) {
  return {
    type: "object",
    properties,
    ...required2.length ? { required: required2 } : {}
  };
}
var organizationIdProperty = {
  type: "string",
  description: "\u4E91\u6548\u7EC4\u7EC7 ID\uFF1B\u7559\u7A7A\u65F6\u4F7F\u7528\u5F53\u524D\u8D26\u53F7\u6700\u8FD1\u4F7F\u7528\u7684\u7EC4\u7EC7\u6216\u63D2\u4EF6\u914D\u7F6E\u7684\u7EC4\u7EC7 ID\u3002"
};
var codeRelationItemSchema = {
  type: "object",
  description: "\u8981\u5173\u8054\u5230\u5DE5\u4F5C\u9879\u7684\u4EE3\u7801\u8D44\u6E90\uFF1B\u9700\u63D0\u4EA4\u6240\u5C5E\u4EE3\u7801\u5E93\u53CA\u5BF9\u5E94\u6807\u8BC6\u3002",
  properties: {
    category: {
      type: "string",
      enum: CODE_RELATION_CATEGORIES,
      description: "\u5173\u8054\u7C7B\u578B\uFF1AcodeupBranch\uFF08\u5206\u652F\uFF09\u3001codeupCommit\uFF08\u63D0\u4EA4\uFF09\u3001codeupMergeRequest\uFF08\u5408\u5E76\u8BF7\u6C42\uFF09\u3002"
    },
    projectId: { type: "string", description: "\u4EE3\u7801\u5E93 ID \u6216\u5B8C\u6574\u8DEF\u5F84\uFF08\u4ED3\u5E93\u6807\u8BC6\uFF09\u3002" },
    branchName: { type: "string", description: "\u5206\u652F\u540D\uFF08category=codeupBranch \u65F6\u5FC5\u586B\uFF09\u3002" },
    commitSha: { type: "string", description: "\u63D0\u4EA4 SHA\uFF08category=codeupCommit \u65F6\u5FC5\u586B\uFF09\u3002" },
    mergeRequestId: { type: "string", description: "\u5408\u5E76\u8BF7\u6C42\u5C40\u90E8 ID\uFF08category=codeupMergeRequest \u65F6\u5FC5\u586B\uFF09\u3002" },
    title: { type: "string", description: "\u5173\u8054\u8D44\u6E90\u7684\u6807\u9898\u8BF4\u660E\uFF08\u53EF\u9009\uFF09\u3002" },
    url: { type: "string", description: "\u5173\u8054\u8D44\u6E90\u7684\u76F4\u8FBE\u94FE\u63A5\uFF08\u53EF\u9009\uFF09\u3002" },
    sourceBranch: { type: "string", description: "\u5408\u5E76\u8BF7\u6C42\u6E90\u5206\u652F\uFF08\u53EF\u9009\uFF09\u3002" },
    targetBranch: { type: "string", description: "\u5408\u5E76\u8BF7\u6C42\u76EE\u6807\u5206\u652F\uFF08\u53EF\u9009\uFF09\u3002" }
  },
  required: ["category", "projectId"]
};
function createToolDefinitions(api) {
  const tools = [
    {
      name: "codeup_get_account",
      title: "\u67E5\u770B\u4E91\u6548\u8D26\u53F7\u4E0E\u914D\u7F6E\u72B6\u6001",
      description: "\u67E5\u770B\u5F53\u524D\u4E91\u6548\u8D26\u53F7\u4FE1\u606F\u3001\u53EF\u8BBF\u95EE\u7684\u7EC4\u7EC7\u5217\u8868\u548C\u914D\u7F6E\u72B6\u6001\u3002\u672A\u914D\u7F6E\u4EE4\u724C\u65F6\u8FD4\u56DE\u660E\u786E\u7684\u914D\u7F6E\u6307\u5F15\u3002",
      inputSchema: jsonSchema({}),
      async handler(_config, args) {
        const token = requireToken(_config);
        const ctx = await api.resolveContext({
          token,
          organizationId: text(args.organizationId) || _config.organizationId || ""
        });
        return {
          configured: true,
          user: ctx.user,
          organizations: ctx.organizations,
          selectedOrganizationId: ctx.selectedOrganizationId
        };
      }
    },
    {
      name: "codeup_list_projects",
      title: "\u67E5\u8BE2\u4E91\u6548\u9879\u76EE\u5217\u8868",
      description: "\u5206\u9875\u67E5\u8BE2\u5F53\u524D\u4E91\u6548\u7EC4\u7EC7\u4E0B\u53EF\u8BBF\u95EE\u7684\u9879\u76EE\u3002\u521B\u5EFA\u5DE5\u4F5C\u9879\u524D\u53EF\u7528\u5B83\u83B7\u53D6\u9879\u76EE ID\uFF08spaceId\uFF09\u3002",
      inputSchema: jsonSchema({
        organizationId: organizationIdProperty,
        page: { type: "integer", minimum: 1, description: "\u9875\u7801\uFF0C\u4ECE 1 \u5F00\u59CB\uFF0C\u9ED8\u8BA4 1\u3002" },
        pageSize: { type: "integer", minimum: 1, maximum: 200, description: "\u6BCF\u9875\u6761\u6570\uFF0C\u9ED8\u8BA4 100\u3002" }
      }),
      async handler(config, args) {
        return api.listProjects({
          ...organizationArgs(config, args),
          page: validatePositiveInt(args.page, { label: "\u9875\u7801", param: "page", fallback: 1, max: 1e4 }),
          pageSize: validatePositiveInt(args.pageSize, { label: "\u5206\u9875\u5927\u5C0F", param: "pageSize", fallback: 100, max: 200 })
        });
      }
    },
    {
      name: "codeup_list_work_items",
      title: "\u67E5\u8BE2 Codeup \u5DE5\u4F5C\u9879",
      description: "\u6309\u9879\u76EE\u3001\u8303\u56F4\uFF08\u5168\u90E8 / \u6211\u8D1F\u8D23 / \u6211\u53C2\u4E0E\uFF09\u548C\u5173\u952E\u8BCD\u67E5\u8BE2\u4E91\u6548\u9879\u76EE\u534F\u4F5C\u5DE5\u4F5C\u9879\uFF08\u9700\u6C42\u3001\u4EFB\u52A1\u3001\u7F3A\u9677\uFF09\u3002",
      inputSchema: jsonSchema({
        organizationId: organizationIdProperty,
        projectId: { type: "string", description: "\u9879\u76EE ID\uFF1B\u9ED8\u8BA4 all\uFF08\u626B\u63CF\u7EC4\u7EC7\u5185\u5168\u90E8\u9879\u76EE\uFF09\u3002" },
        scope: { type: "string", enum: SCOPES2, description: "\u8303\u56F4\uFF1Arelated\uFF08\u4E0E\u6211\u6709\u5173\uFF1A\u6211\u8D1F\u8D23\u6216\u6211\u53C2\u4E0E\u7684\u5E76\u96C6\uFF0C\u9ED8\u8BA4\uFF09\u3001all\uFF08\u5168\u90E8\u5DE5\u4F5C\u9879\uFF0C\u4E0D\u9650\u8D1F\u8D23\u4EBA/\u53C2\u4E0E\u4EBA\uFF09\u3001assigned\uFF08\u6211\u8D1F\u8D23\uFF09\u3001participant\uFF08\u6211\u53C2\u4E0E\uFF09\u3002" },
        keyword: { type: "string", description: "\u6309\u6807\u9898\u6216\u7F16\u53F7\u8FC7\u6EE4\u7684\u5173\u952E\u8BCD\uFF08\u53EF\u9009\uFF09\u3002" },
        category: { type: "string", description: "\u5DE5\u4F5C\u9879\u7C7B\u578B\uFF0C\u9017\u53F7\u5206\u9694\uFF0C\u9ED8\u8BA4 Req,Task,Bug\u3002\u53EF\u9009 Req\u3001Risk\u3001Bug\u3001Task\u3001Request\u3001Topic\u3002" },
        pageSize: { type: "integer", minimum: 1, maximum: 200, description: "\u6BCF\u9875\u6761\u6570\uFF0C\u9ED8\u8BA4 20\u3002" },
        cursor: { type: ["object", "null"], description: "\u4E0A\u4E00\u9875\u8FD4\u56DE\u7684 nextCursor\uFF1B\u9996\u6B21\u67E5\u8BE2\u4E0D\u4F20\u6216\u4F20 null\u3002" }
      }),
      async handler(config, args) {
        const scope = validateEnum(args.scope, SCOPES2, { label: "\u5DE5\u4F5C\u9879\u8303\u56F4", param: "scope", fallback: "related" });
        const category = validateCategoryList(args.category);
        const pageSize = validatePositiveInt(args.pageSize, { label: "\u5206\u9875\u5927\u5C0F", param: "pageSize", fallback: 20, max: 200 });
        const result = await api.load({
          ...organizationArgs(config, args),
          projectId: text(args.projectId) || "all",
          scope,
          keyword: text(args.keyword),
          pageSize,
          cursor: args.cursor && typeof args.cursor === "object" ? args.cursor : null
        });
        return result;
      }
    },
    {
      name: "codeup_get_work_item",
      title: "\u83B7\u53D6\u5DE5\u4F5C\u9879\u8BE6\u60C5",
      description: "\u83B7\u53D6\u5355\u4E2A\u4E91\u6548\u5DE5\u4F5C\u9879\u7684\u5B8C\u6574\u63CF\u8FF0\u3001\u72B6\u6001\u3001\u8D1F\u8D23\u4EBA\u3001\u53C2\u4E0E\u4EBA\u3001\u6807\u7B7E\u548C\u81EA\u5B9A\u4E49\u5B57\u6BB5\u3002",
      inputSchema: jsonSchema({
        workitemId: { type: "string", description: "\u5DE5\u4F5C\u9879\u552F\u4E00\u6807\u8BC6\u3002" },
        organizationId: organizationIdProperty
      }, ["workitemId"]),
      async handler(config, args) {
        requireFields([{ label: "\u5DE5\u4F5C\u9879", param: "workitemId", value: args.workitemId }]);
        const { token, organizationId } = organizationArgs(config, args);
        return api.detail({ token, organizationId, issueId: text(args.workitemId) });
      }
    },
    {
      name: "codeup_create_work_item",
      title: "\u521B\u5EFA\u5DE5\u4F5C\u9879",
      description: "\u521B\u5EFA\u4E91\u6548\u5DE5\u4F5C\u9879\uFF08\u9700\u6C42 / \u4EFB\u52A1 / \u7F3A\u9677\uFF09\u3002\u7F51\u7EDC\u63A5\u53E3\u672C\u8EAB\u4E0D\u652F\u6301\u5728\u521B\u5EFA\u65F6\u76F4\u63A5\u5199\u5165\u4ED3\u5E93\u5173\u8054\uFF1B\u53EF\u5728\u521B\u5EFA\u540E\u901A\u8FC7 codeRelations \u5173\u8054\u8BE5\u4ED3\u5E93\u7684\u5206\u652F\u3001\u63D0\u4EA4\u6216\u5408\u5E76\u8BF7\u6C42\uFF0C\u6216\u628A\u4ED3\u5E93\u5730\u5740\u5199\u5165\u9879\u76EE\u7684\u81EA\u5B9A\u4E49\u6587\u672C\u5B57\u6BB5\u3002",
      inputSchema: jsonSchema({
        organizationId: organizationIdProperty,
        spaceId: { type: "string", description: "\u9879\u76EE ID\uFF08spaceId\uFF09\u3002" },
        workitemTypeId: { type: "string", description: "\u5DE5\u4F5C\u9879\u7C7B\u578B ID\uFF1B\u53EF\u7528 codeup_list_workitem_types \u67E5\u8BE2\u3002" },
        subject: { type: "string", description: "\u5DE5\u4F5C\u9879\u6807\u9898\u3002" },
        description: { type: "string", description: "\u5DE5\u4F5C\u9879\u63CF\u8FF0\uFF08\u53EF\u9009\uFF09\u3002" },
        formatType: { type: "string", enum: ["MARKDOWN", "RICHTEXT"], description: "\u63CF\u8FF0\u683C\u5F0F\uFF0C\u9ED8\u8BA4 MARKDOWN\u3002" },
        assignedTo: { type: "string", description: "\u8D1F\u8D23\u4EBA\u7528\u6237 ID\uFF08\u53EF\u9009\uFF0C\u9ED8\u8BA4\u5F53\u524D\u7528\u6237\uFF09\u3002" },
        participants: { type: "array", items: { type: "string" }, description: "\u53C2\u4E0E\u4EBA\u7528\u6237 ID \u5217\u8868\uFF08\u53EF\u9009\uFF09\u3002" },
        trackers: { type: "array", items: { type: "string" }, description: "\u6284\u9001\u4EBA\u7528\u6237 ID \u5217\u8868\uFF08\u53EF\u9009\uFF09\u3002" },
        labels: { type: "array", items: { type: "string" }, description: "\u6807\u7B7E ID \u5217\u8868\uFF08\u53EF\u9009\uFF09\u3002" },
        sprint: { type: "string", description: "\u8FED\u4EE3 ID\uFF08\u53EF\u9009\uFF09\u3002" },
        parentId: { type: "string", description: "\u7236\u5DE5\u4F5C\u9879 ID\uFF08\u53EF\u9009\uFF09\u3002" },
        customFieldValues: {
          type: "object",
          additionalProperties: true,
          description: "\u81EA\u5B9A\u4E49\u5B57\u6BB5\u6620\u5C04 { fieldId: value }\uFF08\u53EF\u9009\uFF09\uFF1B\u591A\u503C\u5B57\u6BB5\u652F\u6301\u6570\u7EC4\u3002"
        },
        codeRelations: { type: "array", items: codeRelationItemSchema, description: "\u521B\u5EFA\u540E\u8981\u5173\u8054\u7684\u4EE3\u7801\u8D44\u6E90\u5217\u8868\uFF08\u53EF\u9009\uFF09\u3002" }
      }, ["spaceId", "workitemTypeId", "subject"]),
      async handler(config, args) {
        const codeRelations = validateCodeRelations(args.codeRelations);
        const created = await api.createWorkitem({
          ...organizationArgs(config, args),
          spaceId: text(args.spaceId),
          subject: text(args.subject),
          workitemTypeId: text(args.workitemTypeId),
          description: text(args.description),
          formatType: text(args.formatType) || "MARKDOWN",
          assignedTo: text(args.assignedTo),
          participants: args.participants,
          trackers: args.trackers,
          labels: args.labels,
          sprint: text(args.sprint),
          parentId: text(args.parentId),
          customFieldValues: args.customFieldValues
        });
        if (codeRelations.length === 0) return { created };
        const linked = await linkRelations(api, config, args, created.id, codeRelations);
        if (linked.errors.length > 0) {
          return {
            created,
            codeRelations: linked.results,
            relationErrors: linked.errors,
            warning: `\u5DE5\u4F5C\u9879\u5DF2\u521B\u5EFA\uFF0C\u4F46\u90E8\u5206\u4EE3\u7801\u5173\u8054\u5931\u8D25\uFF1A${linked.errors.join("\uFF1B")}`
          };
        }
        return { created, codeRelations: linked.results };
      }
    },
    {
      name: "codeup_update_work_item",
      title: "\u4FEE\u6539\u5DE5\u4F5C\u9879",
      description: "\u4FEE\u6539\u4E91\u6548\u5DE5\u4F5C\u9879\u7684\u6807\u9898\u3001\u63CF\u8FF0\u3001\u72B6\u6001\u3001\u8D1F\u8D23\u4EBA\u3001\u4F18\u5148\u7EA7\u3001\u81EA\u5B9A\u4E49\u5B57\u6BB5\uFF08\u5BF9\u5E94 DSH \u63D0\u793A\u8BCD\u4E2D\u7684 update_work_item\uFF1A\u628A\u72B6\u6001\u6D41\u8F6C\u4E3A\u300C\u5F00\u53D1\u4E2D\u300D\u65F6\uFF0Cstatus \u4F20\u72B6\u6001 ID\uFF0C\u5148\u7528 codeup_get_workitem_workflow \u67E5\u8BE2\u300C\u5F00\u53D1\u4E2D\u300D\u5BF9\u5E94\u7684\u72B6\u6001 ID\uFF09\uFF0C\u5E76\u53EF\u540C\u65F6\u8FFD\u52A0\u6216\u89E3\u9664\u4EE3\u7801\u8D44\u6E90\u5173\u8054\uFF08\u5206\u652F / \u63D0\u4EA4 / \u5408\u5E76\u8BF7\u6C42\uFF09\u3002",
      inputSchema: jsonSchema({
        workitemId: { type: "string", description: "\u5DE5\u4F5C\u9879\u552F\u4E00\u6807\u8BC6\u3002" },
        organizationId: organizationIdProperty,
        subject: { type: "string", description: "\u65B0\u7684\u6807\u9898\uFF08\u53EF\u9009\uFF09\u3002" },
        description: { type: "string", description: "\u65B0\u7684\u63CF\u8FF0\uFF08\u53EF\u9009\uFF09\u3002" },
        formatType: { type: "string", enum: ["MARKDOWN", "RICHTEXT"], description: "\u63CF\u8FF0\u683C\u5F0F\uFF08\u4FEE\u6539\u63CF\u8FF0\u65F6\u53EF\u9009\uFF0C\u9ED8\u8BA4\u4FDD\u6301 MARKDOWN\uFF09\u3002" },
        status: { type: "string", description: "\u65B0\u7684\u72B6\u6001 ID\uFF1B\u53EF\u7528 codeup_get_workitem_workflow \u67E5\u8BE2\u3002" },
        assignedTo: { type: "string", description: "\u65B0\u7684\u8D1F\u8D23\u4EBA\u7528\u6237 ID\u3002" },
        verifier: { type: "string", description: "\u65B0\u7684\u9A8C\u6536\u4EBA\u7528\u6237 ID\u3002" },
        priority: { type: "string", description: "\u65B0\u7684\u4F18\u5148\u7EA7 ID\u3002" },
        parentId: { type: "string", description: "\u7236\u5DE5\u4F5C\u9879 ID\u3002" },
        sprint: { type: "string", description: "\u8FED\u4EE3 ID\u3002" },
        labels: { type: "array", items: { type: "string" }, description: "\u6807\u7B7E ID \u5217\u8868\u3002" },
        participants: { type: "array", items: { type: "string" }, description: "\u53C2\u4E0E\u4EBA\u7528\u6237 ID \u5217\u8868\u3002" },
        trackers: { type: "array", items: { type: "string" }, description: "\u6284\u9001\u4EBA\u7528\u6237 ID \u5217\u8868\u3002" },
        customFieldValues: {
          type: "object",
          additionalProperties: true,
          description: "\u81EA\u5B9A\u4E49\u5B57\u6BB5\u6620\u5C04 { fieldId: value }\uFF1B\u5C06\u6241\u5E73\u5408\u5E76\u5230\u66F4\u65B0\u8BF7\u6C42\u4E2D\u3002"
        },
        fields: {
          type: "object",
          additionalProperties: true,
          description: "\u76F4\u63A5\u4F20\u7ED9 UpdateWorkitem \u7684\u5B57\u6BB5\u6620\u5C04 { fieldId: value }\uFF08\u53EF\u9009\uFF09\u3002"
        },
        codeRelations: { type: "array", items: codeRelationItemSchema, description: "\u8981\u8FFD\u52A0\u7684\u4EE3\u7801\u8D44\u6E90\u5173\u8054\uFF08\u53EF\u9009\uFF09\u3002" },
        removeRelationIds: {
          type: "array",
          items: { type: "string" },
          description: "\u8981\u89E3\u9664\u7684\u5916\u90E8\u8D44\u6E90\u5173\u8054\u8BB0\u5F55 ID\uFF08relationRecordId\uFF09\u5217\u8868\uFF08\u53EF\u9009\uFF09\u3002"
        }
      }, ["workitemId"]),
      async handler(config, args) {
        requireFields([{ label: "\u5DE5\u4F5C\u9879", param: "workitemId", value: args.workitemId }]);
        const codeRelations = validateCodeRelations(args.codeRelations);
        const removeRelationIds = validateRelationIds(args.removeRelationIds);
        const fields = {};
        const directKeys = ["subject", "description", "formatType", "status", "assignedTo", "priority", "parentId", "sprint", "labels", "participants", "trackers", "verifier"];
        for (const key of directKeys) {
          const value = args[key];
          if (value === void 0 || value === null) continue;
          if (value === "" && key !== "description") continue;
          fields[key] = value;
        }
        if (args.fields && typeof args.fields === "object" && !Array.isArray(args.fields)) {
          Object.assign(fields, args.fields);
        }
        if (args.customFieldValues && typeof args.customFieldValues === "object" && !Array.isArray(args.customFieldValues)) {
          fields.customFieldValues = { ...fields.customFieldValues || {}, ...args.customFieldValues };
        }
        if (Object.prototype.hasOwnProperty.call(fields, "description") && !fields.formatType) {
          fields.formatType = "MARKDOWN";
        }
        const hasFields = Object.keys(fields).length > 0;
        if (!hasFields && codeRelations.length === 0 && removeRelationIds.length === 0) {
          throw new ToolError("bad-request", "\u7F3A\u5C11\uFF1A\u8981\u66F4\u65B0\u7684\u5185\u5BB9\u3002\u8BF7\u81F3\u5C11\u63D0\u4F9B\u4E00\u4E2A\u5B57\u6BB5\uFF08\u6807\u9898\u3001\u63CF\u8FF0\u3001\u72B6\u6001\u3001\u8D1F\u8D23\u4EBA\u7B49\uFF09\u6216\u4E00\u4E2A\u4EE3\u7801\u5173\u8054\u64CD\u4F5C\u3002");
        }
        const workitemId = text(args.workitemId);
        const result = { workitemId };
        if (hasFields) {
          result.updated = await api.updateWorkitem({
            ...organizationArgs(config, args),
            workitemId,
            fields
          });
        }
        if (codeRelations.length > 0) {
          const linked = await linkRelations(api, config, args, workitemId, codeRelations);
          result.codeRelations = linked.results;
          if (linked.errors.length > 0) {
            result.relationErrors = linked.errors;
            result.warning = `\u5DE5\u4F5C\u9879\u66F4\u65B0\u5DF2\u63D0\u4EA4\uFF0C\u4F46\u90E8\u5206\u4EE3\u7801\u5173\u8054\u5931\u8D25\uFF1A${linked.errors.join("\uFF1B")}`;
          }
        }
        if (removeRelationIds.length > 0) {
          const removed = [];
          const unlinkErrors = [];
          for (const relationRecordId of removeRelationIds) {
            try {
              removed.push(await api.unlinkCodeRelation({
                ...organizationArgs(config, args),
                workitemId,
                relationRecordId
              }));
            } catch (error) {
              unlinkErrors.push(`${relationRecordId}\uFF1A${error.message}`);
            }
          }
          result.removedRelations = removed;
          if (unlinkErrors.length > 0) {
            result.unlinkErrors = unlinkErrors;
            result.warning = [result.warning, `\u90E8\u5206\u4EE3\u7801\u5173\u8054\u89E3\u9664\u5931\u8D25\uFF1A${unlinkErrors.join("\uFF1B")}`].filter(Boolean).join(" ");
          }
        }
        try {
          result.item = await api.detail({
            ...organizationArgs(config, args),
            issueId: workitemId
          });
        } catch {
        }
        return result;
      }
    },
    {
      name: "codeup_list_workitem_types",
      title: "\u67E5\u8BE2\u5DE5\u4F5C\u9879\u7C7B\u578B",
      description: "\u67E5\u8BE2\u6307\u5B9A\u9879\u76EE\u4E0B\u7684\u5DE5\u4F5C\u9879\u7C7B\u578B\uFF08\u9700\u6C42 / \u4EFB\u52A1 / \u7F3A\u9677\u7B49\uFF09\uFF0C\u521B\u5EFA\u5DE5\u4F5C\u9879\u65F6\u9700\u8981\u5176\u4E2D\u7684 workitemTypeId\u3002",
      inputSchema: jsonSchema({
        spaceId: { type: "string", description: "\u9879\u76EE ID\uFF08spaceId\uFF09\u3002" },
        category: { type: "string", description: "\u5DE5\u4F5C\u9879\u5927\u7C7B\uFF1ATask\uFF08\u9ED8\u8BA4\uFF09\u3001Req\u3001Bug\u3001Risk\u3001Request\u3001Topic\u3002" },
        organizationId: organizationIdProperty
      }, ["spaceId"]),
      async handler(config, args) {
        requireFields([{ label: "\u9879\u76EE", param: "spaceId", value: args.spaceId }]);
        return api.workitemTypes({
          ...organizationArgs(config, args),
          spaceId: text(args.spaceId),
          category: text(args.category) || "Task"
        });
      }
    },
    {
      name: "codeup_get_workitem_fields",
      title: "\u67E5\u8BE2\u5DE5\u4F5C\u9879\u5B57\u6BB5\u914D\u7F6E",
      description: "\u67E5\u8BE2\u6307\u5B9A\u9879\u76EE\u4E0E\u5DE5\u4F5C\u9879\u7C7B\u578B\u7684\u5B57\u6BB5\u914D\u7F6E\uFF0C\u7528\u4E8E\u83B7\u53D6\u81EA\u5B9A\u4E49\u5B57\u6BB5 ID\uFF08fieldId\uFF09\u53CA\u53EF\u9009\u503C\u3002",
      inputSchema: jsonSchema({
        spaceId: { type: "string", description: "\u9879\u76EE ID\uFF08spaceId\uFF09\u3002" },
        workitemTypeId: { type: "string", description: "\u5DE5\u4F5C\u9879\u7C7B\u578B ID\u3002" },
        organizationId: organizationIdProperty
      }, ["spaceId", "workitemTypeId"]),
      async handler(config, args) {
        requireFields([
          { label: "\u9879\u76EE", param: "spaceId", value: args.spaceId },
          { label: "\u5DE5\u4F5C\u9879\u7C7B\u578B", param: "workitemTypeId", value: args.workitemTypeId }
        ]);
        return api.workitemTypeFields({
          ...organizationArgs(config, args),
          spaceId: text(args.spaceId),
          workitemTypeId: text(args.workitemTypeId)
        });
      }
    },
    {
      name: "codeup_get_workitem_workflow",
      title: "\u67E5\u8BE2\u5DE5\u4F5C\u9879\u72B6\u6001\u5217\u8868",
      description: "\u67E5\u8BE2\u6307\u5B9A\u9879\u76EE\u4E0E\u5DE5\u4F5C\u9879\u7C7B\u578B\u7684\u5DE5\u4F5C\u6D41\u72B6\u6001\u5217\u8868\uFF0C\u4FEE\u6539\u5DE5\u4F5C\u9879\u72B6\u6001\u65F6\u9700\u8981\u5176\u4E2D\u7684\u72B6\u6001 ID\u3002",
      inputSchema: jsonSchema({
        spaceId: { type: "string", description: "\u9879\u76EE ID\uFF08spaceId\uFF09\u3002" },
        workitemTypeId: { type: "string", description: "\u5DE5\u4F5C\u9879\u7C7B\u578B ID\u3002" },
        organizationId: organizationIdProperty
      }, ["spaceId", "workitemTypeId"]),
      async handler(config, args) {
        requireFields([
          { label: "\u9879\u76EE", param: "spaceId", value: args.spaceId },
          { label: "\u5DE5\u4F5C\u9879\u7C7B\u578B", param: "workitemTypeId", value: args.workitemTypeId }
        ]);
        return api.workitemWorkflow({
          ...organizationArgs(config, args),
          spaceId: text(args.spaceId),
          workitemTypeId: text(args.workitemTypeId)
        });
      }
    },
    {
      name: "codeup_list_work_item_code_relations",
      title: "\u67E5\u8BE2\u5DE5\u4F5C\u9879\u5173\u8054\u4EE3\u7801\u8D44\u6E90",
      description: "\u67E5\u8BE2\u5DE5\u4F5C\u9879\u5DF2\u5173\u8054\u7684\u5916\u90E8\u4EE3\u7801\u8D44\u6E90\uFF08\u5206\u652F\u3001\u63D0\u4EA4\u3001\u5408\u5E76\u8BF7\u6C42\uFF09\uFF0C\u8FD4\u56DE\u5173\u8054\u8BB0\u5F55 ID \u548C\u6240\u5C5E\u4EE3\u7801\u5E93\u4FE1\u606F\u3002",
      inputSchema: jsonSchema({
        workitemId: { type: "string", description: "\u5DE5\u4F5C\u9879\u552F\u4E00\u6807\u8BC6\u3002" },
        categories: {
          type: "array",
          items: { type: "string", enum: ["codeupBranch", "codeupCommit", "codeupMergeRequest", "ChangeRequest"] },
          description: "\u8981\u67E5\u8BE2\u7684\u5173\u8054\u7C7B\u578B\uFF08\u53EF\u9009\uFF0C\u9ED8\u8BA4\u5206\u652F\u3001\u63D0\u4EA4\u3001\u5408\u5E76\u8BF7\u6C42\uFF09\u3002"
        },
        organizationId: organizationIdProperty
      }, ["workitemId"]),
      async handler(config, args) {
        requireFields([{ label: "\u5DE5\u4F5C\u9879", param: "workitemId", value: args.workitemId }]);
        const result = await api.listCodeRelations({
          ...organizationArgs(config, args),
          workitemId: text(args.workitemId),
          categories: args.categories
        });
        const repositoryCache = /* @__PURE__ */ new Map();
        for (const record of result.records) {
          if (!record.projectId) continue;
          if (!repositoryCache.has(record.projectId)) {
            try {
              const repoResult = await api.repository({
                ...organizationArgs(config, args),
                repositoryId: record.projectId
              });
              repositoryCache.set(record.projectId, repoResult.repository);
            } catch {
              repositoryCache.set(record.projectId, null);
            }
          }
          const repository = repositoryCache.get(record.projectId);
          if (repository) {
            record.repository = {
              id: repository.id,
              name: repository.name,
              fullName: repository.fullName,
              webUrl: repository.webUrl
            };
          }
        }
        const unresolved = result.records.filter((record) => record.projectId && !record.repository);
        if (unresolved.length > 0) {
          try {
            const ctx = await api.resolveContext(organizationArgs(config, args));
            if (ctx.selectedOrganizationId) {
              const repoResult = await api.repositories({
                token: requireToken(config),
                organizationId: ctx.selectedOrganizationId,
                issueId: text(args.workitemId)
              });
              const repositories = Array.isArray(repoResult.repositories) ? repoResult.repositories : [];
              for (const record of unresolved) {
                const projectId = text(record.projectId);
                const shortName = projectId.split("/").filter(Boolean).pop() || projectId;
                const repository = repositories.find((candidate) => {
                  const id = text(candidate?.id);
                  const fullName = text(candidate?.fullName || candidate?.pathWithNamespace);
                  const name = text(candidate?.name);
                  return id && id === projectId || fullName && (fullName === projectId || projectId.endsWith(`/${fullName}`) || fullName.endsWith(`/${projectId}`)) || name && (name === shortName || name === projectId);
                });
                if (!repository) continue;
                record.repository = {
                  id: repository.id,
                  name: repository.name,
                  fullName: repository.fullName,
                  webUrl: repository.webUrl
                };
              }
            }
          } catch {
          }
        }
        return result;
      }
    },
    {
      name: "codeup_link_work_item_code",
      title: "\u5173\u8054\u5DE5\u4F5C\u9879\u4E0E\u4EE3\u7801\u8D44\u6E90",
      description: "\u7ED9\u5DE5\u4F5C\u9879\u5173\u8054\u4E00\u4E2A\u4EE3\u7801\u8D44\u6E90\uFF08\u5206\u652F / \u63D0\u4EA4 / \u5408\u5E76\u8BF7\u6C42\uFF09\uFF0C\u4ECE\u800C\u628A\u5DE5\u4F5C\u9879\u4E0E\u8BE5\u8D44\u6E90\u6240\u5C5E\u7684\u4EE3\u7801\u5E93\u5173\u8054\u8D77\u6765\u3002\u6CE8\u610F\uFF1A\u4E91\u6548 v5 \u63A5\u53E3\u4E0D\u652F\u6301\u76F4\u63A5\u5173\u8054\u201C\u4ED3\u5E93\u201D\u8D44\u6E90\u7C7B\u578B\uFF0C\u8BF7\u901A\u8FC7\u5206\u652F\u3001\u63D0\u4EA4\u6216\u5408\u5E76\u8BF7\u6C42\u5173\u8054\u3002",
      inputSchema: jsonSchema({
        workitemId: { type: "string", description: "\u5DE5\u4F5C\u9879\u552F\u4E00\u6807\u8BC6\u3002" },
        category: { type: "string", enum: CODE_RELATION_CATEGORIES, description: "\u5173\u8054\u7C7B\u578B\u3002" },
        projectId: { type: "string", description: "\u4EE3\u7801\u5E93 ID \u6216\u5B8C\u6574\u8DEF\u5F84\u3002" },
        branchName: { type: "string", description: "\u5206\u652F\u540D\uFF08codeupBranch \u5FC5\u586B\uFF09\u3002" },
        commitSha: { type: "string", description: "\u63D0\u4EA4 SHA\uFF08codeupCommit \u5FC5\u586B\uFF09\u3002" },
        mergeRequestId: { type: "string", description: "\u5408\u5E76\u8BF7\u6C42\u5C40\u90E8 ID\uFF08codeupMergeRequest \u5FC5\u586B\uFF09\u3002" },
        sourceBranch: { type: "string", description: "\u5408\u5E76\u8BF7\u6C42\u6E90\u5206\u652F\uFF08\u53EF\u9009\uFF09\u3002" },
        targetBranch: { type: "string", description: "\u5408\u5E76\u8BF7\u6C42\u76EE\u6807\u5206\u652F\uFF08\u53EF\u9009\uFF09\u3002" },
        title: { type: "string", description: "\u6807\u9898\u8BF4\u660E\uFF08\u53EF\u9009\uFF09\u3002" },
        url: { type: "string", description: "\u76F4\u8FBE\u94FE\u63A5\uFF08\u53EF\u9009\uFF09\u3002" },
        organizationId: organizationIdProperty
      }, ["workitemId", "category", "projectId"]),
      async handler(config, args) {
        return api.linkCodeRelation({
          ...organizationArgs(config, args),
          workitemId: text(args.workitemId),
          category: text(args.category),
          projectId: text(args.projectId),
          branchName: text(args.branchName),
          commitSha: text(args.commitSha),
          mergeRequestId: text(args.mergeRequestId),
          sourceBranch: text(args.sourceBranch),
          targetBranch: text(args.targetBranch),
          title: text(args.title),
          url: text(args.url)
        });
      }
    },
    {
      name: "codeup_unlink_work_item_code",
      title: "\u89E3\u9664\u5DE5\u4F5C\u9879\u4EE3\u7801\u5173\u8054",
      description: "\u6309\u5173\u8054\u8BB0\u5F55 ID \u89E3\u9664\u5DE5\u4F5C\u9879\u4E0E\u67D0\u4E2A\u4EE3\u7801\u8D44\u6E90\uFF08\u5206\u652F / \u63D0\u4EA4 / \u5408\u5E76\u8BF7\u6C42\uFF09\u7684\u5173\u8054\u3002",
      inputSchema: jsonSchema({
        workitemId: { type: "string", description: "\u5DE5\u4F5C\u9879\u552F\u4E00\u6807\u8BC6\u3002" },
        relationRecordId: { type: "string", description: "\u5173\u8054\u8BB0\u5F55 ID\uFF08relationRecordId\uFF09\u3002" },
        organizationId: organizationIdProperty
      }, ["workitemId", "relationRecordId"]),
      async handler(config, args) {
        return api.unlinkCodeRelation({
          ...organizationArgs(config, args),
          workitemId: text(args.workitemId),
          relationRecordId: text(args.relationRecordId)
        });
      }
    },
    {
      name: "codeup_get_work_item_repositories",
      title: "\u67E5\u8BE2\u5DE5\u4F5C\u9879\u5173\u8054\u4ED3\u5E93",
      description: "\u6839\u636E\u5DE5\u4F5C\u9879\u7684\u4EE3\u7801\u5173\u8054\uFF08\u5206\u652F / \u63D0\u4EA4 / \u5408\u5E76\u8BF7\u6C42\uFF09\u4E0E\u540D\u79F0\u5305\u542B\u201C\u4ED3\u5E93 / \u4EE3\u7801\u5E93\u201D\u7684\u81EA\u5B9A\u4E49\u5B57\u6BB5\uFF0C\u53CD\u67E5\u5E76\u8FD4\u56DE\u5173\u8054\u7684\u4EE3\u7801\u5E93\u5217\u8868\u3002",
      inputSchema: jsonSchema({
        workitemId: { type: "string", description: "\u5DE5\u4F5C\u9879\u552F\u4E00\u6807\u8BC6\u3002" },
        organizationId: organizationIdProperty
      }, ["workitemId"]),
      async handler(config, args) {
        requireFields([{ label: "\u5DE5\u4F5C\u9879", param: "workitemId", value: args.workitemId }]);
        const ctx = await api.resolveContext(organizationArgs(config, args));
        if (!ctx.selectedOrganizationId) {
          throw new ToolError("bad-request", "\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u4E91\u6548\u7EC4\u7EC7\uFF0C\u65E0\u6CD5\u67E5\u8BE2\u5173\u8054\u4ED3\u5E93\u3002");
        }
        const result = await api.repositories({
          token: requireToken(config),
          organizationId: ctx.selectedOrganizationId,
          issueId: text(args.workitemId)
        });
        return {
          organizationId: ctx.selectedOrganizationId,
          workitemId: text(args.workitemId),
          user: result.user,
          repositories: result.repositories,
          note: "\u5173\u8054\u4ED3\u5E93\u7531\u4EE3\u7801\u5173\u8054\u8BB0\u5F55\u4E0E\u81EA\u5B9A\u4E49\u5B57\u6BB5\u63A8\u5BFC\u5F97\u5230\uFF1B\u4E91\u6548 v5 \u63A5\u53E3\u6CA1\u6709\u201C\u4ED3\u5E93\u201D\u7C7B\u578B\u7684\u76F4\u63A5\u5916\u90E8\u5173\u8054\u3002"
        };
      }
    },
    {
      name: "codeup_list_repositories",
      title: "\u67E5\u8BE2\u4EE3\u7801\u5E93\u5217\u8868",
      description: "\u5206\u9875\u67E5\u8BE2\u5F53\u524D\u4E91\u6548\u7EC4\u7EC7\u4E0B\u7684\u4EE3\u7801\u5E93\uFF0C\u652F\u6301\u5173\u952E\u8BCD\u641C\u7D22\u3002",
      inputSchema: jsonSchema({
        organizationId: organizationIdProperty,
        search: { type: "string", description: "\u6309\u4EE3\u7801\u5E93\u540D\u79F0\u6216\u8DEF\u5F84\u641C\u7D22\u7684\u5173\u952E\u8BCD\uFF08\u53EF\u9009\uFF09\u3002" },
        page: { type: "integer", minimum: 1, description: "\u9875\u7801\uFF0C\u4ECE 1 \u5F00\u59CB\uFF0C\u9ED8\u8BA4 1\u3002" },
        pageSize: { type: "integer", minimum: 1, maximum: 100, description: "\u6BCF\u9875\u6761\u6570\uFF0C\u9ED8\u8BA4 20\u3002" }
      }),
      async handler(config, args) {
        return api.listRepositories({
          ...organizationArgs(config, args),
          search: text(args.search),
          page: validatePositiveInt(args.page, { label: "\u9875\u7801", param: "page", fallback: 1, max: 1e4 }),
          pageSize: validatePositiveInt(args.pageSize, { label: "\u5206\u9875\u5927\u5C0F", param: "pageSize", fallback: 20, max: 100 })
        });
      }
    },
    {
      name: "codeup_list_project_members",
      title: "\u67E5\u8BE2\u9879\u76EE\u6210\u5458\u5217\u8868",
      description: "\u67E5\u8BE2\u6307\u5B9A\u4E91\u6548\u9879\u76EE\u7684\u6210\u5458\u5217\u8868\uFF0C\u7528\u4E8E\u65B0\u5EFA/\u7F16\u8F91\u5DE5\u4F5C\u9879\u65F6\u9009\u62E9\u8D1F\u8D23\u4EBA\u3001\u53C2\u4E0E\u4EBA\u548C\u6284\u9001\u4EBA\u3002",
      inputSchema: jsonSchema({
        spaceId: { type: "string", description: "\u9879\u76EE ID\uFF08spaceId\uFF09\u3002" },
        name: { type: "string", description: "\u6309\u6210\u5458\u59D3\u540D\u8FC7\u6EE4\u7684\u5173\u952E\u8BCD\uFF08\u53EF\u9009\uFF09\u3002" },
        roleId: { type: "string", description: "\u6309\u9879\u76EE\u89D2\u8272 ID \u8FC7\u6EE4\uFF08\u53EF\u9009\uFF0C\u5982 project.admin\uFF09\u3002" },
        organizationId: organizationIdProperty
      }, ["spaceId"]),
      async handler(config, args) {
        requireFields([{ label: "\u9879\u76EE", param: "spaceId", value: args.spaceId }]);
        return api.listProjectMembers({
          ...organizationArgs(config, args),
          spaceId: text(args.spaceId),
          name: text(args.name),
          roleId: text(args.roleId)
        });
      }
    },
    {
      name: "codeup_copy_text",
      title: "\u590D\u5236\u6587\u672C\u5230\u7CFB\u7EDF\u526A\u8D34\u677F",
      description: "\u628A\u6587\u672C\u5199\u5165\u64CD\u4F5C\u7CFB\u7EDF\u526A\u8D34\u677F\uFF08\u7528\u4E8E\u9762\u677F\u5728\u53D7\u9650\u6C99\u7BB1\u4E0B\u590D\u5236\u514B\u9686\u5730\u5740\u3001\u5DE5\u4F5C\u9879\u5730\u5740\u6216\u63D0\u793A\u8BCD\uFF09\u3002",
      inputSchema: jsonSchema({
        text: { type: "string", description: "\u8981\u590D\u5236\u7684\u6587\u672C\u3002" }
      }, ["text"]),
      async handler(_config, args) {
        const value = typeof args.text === "string" ? args.text : String(args.text ?? "");
        if (!value.trim()) {
          throw new ToolError("bad-request", "\u7F3A\u5C11\uFF1A\u8981\u590D\u5236\u7684\u6587\u672C\uFF08text\uFF09\u3002");
        }
        try {
          const result = await copyTextToClipboard(value);
          return { ...result, length: value.length };
        } catch (error) {
          throw new ToolError("copy-failed", `\u590D\u5236\u5230\u7CFB\u7EDF\u526A\u8D34\u677F\u5931\u8D25\uFF1A${error?.message || "\u672A\u77E5\u539F\u56E0"}`);
        }
      }
    },
    {
      name: "codeup_open_external",
      title: "\u5728\u7CFB\u7EDF\u9ED8\u8BA4\u6D4F\u89C8\u5668\u4E2D\u6253\u5F00\u4E91\u6548\u94FE\u63A5",
      description: "\u5728\u7CFB\u7EDF\u9ED8\u8BA4\u6D4F\u89C8\u5668\uFF08\u975E ZCode \u5185\u7F6E\u6D4F\u89C8\u5668\uFF09\u4E2D\u6253\u5F00\u4E91\u6548\u94FE\u63A5\uFF0C\u4EC5\u5141\u8BB8 https://devops.aliyun.com \u4E0E https://codeup.aliyun.com\u3002",
      inputSchema: jsonSchema({
        url: { type: "string", description: "\u8981\u6253\u5F00\u7684\u4E91\u6548\u94FE\u63A5\uFF08devops.aliyun.com \u6216 codeup.aliyun.com\uFF09\u3002" }
      }, ["url"]),
      async handler(_config, args) {
        const raw = text(args.url);
        requireFields([{ label: "\u94FE\u63A5\u5730\u5740", param: "url", value: raw }]);
        let parsed;
        try {
          parsed = new URL(raw);
        } catch {
          throw new ToolError("bad-request", `\u94FE\u63A5\u5730\u5740\u65E0\u6548\uFF08url=${raw}\uFF09\uFF1A\u9700\u8981\u5B8C\u6574\u7684 https \u5730\u5740\u3002`);
        }
        const host = parsed.hostname.toLowerCase();
        if (parsed.protocol !== "https:" || !["devops.aliyun.com", "codeup.aliyun.com"].includes(host)) {
          throw new ToolError("bad-request", `\u4EC5\u652F\u6301\u5728\u7CFB\u7EDF\u6D4F\u89C8\u5668\u6253\u5F00\u4E91\u6548\u94FE\u63A5\uFF08devops.aliyun.com\u3001codeup.aliyun.com\uFF09\uFF1A\u5F53\u524D\u5730\u5740 ${parsed.origin} \u4E0D\u5728\u5141\u8BB8\u8303\u56F4\u5185\u3002`);
        }
        const result = openInSystemBrowser(parsed.toString());
        return { ok: true, url: parsed.toString(), platform: process.platform, ...result };
      }
    },
    {
      name: "codeup_list_branches",
      title: "\u67E5\u8BE2\u4EE3\u7801\u5E93\u5206\u652F\u5217\u8868",
      description: "\u67E5\u8BE2\u6307\u5B9A\u4EE3\u7801\u5E93\u7684\u5206\u652F\u5217\u8868\uFF0C\u7528\u4E8E\u5728\u5173\u8054\u5DE5\u4F5C\u9879\u4EE3\u7801\u8D44\u6E90\u65F6\u9009\u62E9\u5DF2\u6709\u5206\u652F\u3002",
      inputSchema: jsonSchema({
        repositoryId: { type: "string", description: "\u4EE3\u7801\u5E93 ID \u6216\u5B8C\u6574\u8DEF\u5F84\u3002" },
        organizationId: organizationIdProperty,
        search: { type: "string", description: "\u6309\u5206\u652F\u540D\u641C\u7D22\u7684\u5173\u952E\u8BCD\uFF08\u53EF\u9009\uFF09\u3002" },
        page: { type: "integer", minimum: 1, description: "\u9875\u7801\uFF0C\u9ED8\u8BA4 1\u3002" },
        pageSize: { type: "integer", minimum: 1, maximum: 100, description: "\u6BCF\u9875\u6761\u6570\uFF0C\u9ED8\u8BA4 100\u3002" },
        sort: { type: "string", enum: ["name_asc", "updated_asc", "updated_desc"], description: "\u6392\u5E8F\uFF1Aname_asc\uFF08\u540D\u79F0\u5347\u5E8F\uFF09\u3001updated_asc\u3001updated_desc\u3002" }
      }, ["repositoryId"]),
      async handler(config, args) {
        requireFields([{ label: "\u4EE3\u7801\u5E93", param: "repositoryId", value: args.repositoryId }]);
        const ctx = await api.resolveContext(organizationArgs(config, args));
        if (!ctx.selectedOrganizationId) {
          throw new ToolError("bad-request", "\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u4E91\u6548\u7EC4\u7EC7\uFF0C\u65E0\u6CD5\u67E5\u8BE2\u5206\u652F\u5217\u8868\u3002");
        }
        return api.listBranches({
          token: requireToken(config),
          organizationId: ctx.selectedOrganizationId,
          repositoryId: text(args.repositoryId),
          search: text(args.search),
          page: validatePositiveInt(args.page, { label: "\u9875\u7801", param: "page", fallback: 1, max: 1e4 }),
          pageSize: validatePositiveInt(args.pageSize, { label: "\u5206\u9875\u5927\u5C0F", param: "pageSize", fallback: 100, max: 100 }),
          sort: validateEnum(args.sort, ["name_asc", "updated_asc", "updated_desc"], { label: "\u5206\u652F\u6392\u5E8F", param: "sort", fallback: "name_asc" })
        });
      }
    },
    {
      name: "codeup_get_repository",
      title: "\u67E5\u8BE2\u4EE3\u7801\u5E93\u8BE6\u60C5",
      description: "\u6309\u4EE3\u7801\u5E93 ID \u6216\u5B8C\u6574\u8DEF\u5F84\uFF08\u4F8B\u5982 org/group/repo\uFF09\u67E5\u8BE2\u5355\u4E2A\u4EE3\u7801\u5E93\u8BE6\u60C5\u3001\u514B\u9686\u5730\u5740\u548C\u9ED8\u8BA4\u5206\u652F\u3002",
      inputSchema: jsonSchema({
        repositoryId: { type: "string", description: "\u4EE3\u7801\u5E93 ID \u6216\u5B8C\u6574\u8DEF\u5F84\u3002" },
        organizationId: organizationIdProperty
      }, ["repositoryId"]),
      async handler(config, args) {
        requireFields([{ label: "\u4EE3\u7801\u5E93", param: "repositoryId", value: args.repositoryId }]);
        const ctx = await api.resolveContext(organizationArgs(config, args));
        if (!ctx.selectedOrganizationId) {
          throw new ToolError("bad-request", "\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u4E91\u6548\u7EC4\u7EC7\uFF0C\u65E0\u6CD5\u67E5\u8BE2\u4EE3\u7801\u5E93\u3002");
        }
        return api.repository({
          token: requireToken(config),
          organizationId: ctx.selectedOrganizationId,
          repositoryId: text(args.repositoryId)
        });
      }
    },
    {
      name: "codeup_list_merge_requests",
      title: "\u67E5\u8BE2\u5408\u5E76\u8BF7\u6C42\u5217\u8868",
      description: "\u5206\u9875\u67E5\u8BE2\u4EE3\u7801\u5E93\u5408\u5E76\u8BF7\u6C42\uFF0C\u652F\u6301\u6309\u4EE3\u7801\u5E93\u3001\u72B6\u6001\u4E0E\u5173\u952E\u8BCD\u7B5B\u9009\u3002",
      inputSchema: jsonSchema({
        organizationId: organizationIdProperty,
        repositoryId: { type: "string", description: "\u4EE3\u7801\u5E93 ID \u6216\u8DEF\u5F84\uFF1B\u9ED8\u8BA4 all\uFF08\u5168\u90E8\u4EE3\u7801\u5E93\uFF09\u3002" },
        state: { type: "string", enum: PR_STATES2, description: "\u72B6\u6001\uFF1Aall\u3001open\u3001merged\u3001closed\uFF0C\u9ED8\u8BA4 all\u3002" },
        search: { type: "string", description: "\u6807\u9898\u5173\u952E\u8BCD\uFF08\u53EF\u9009\uFF09\u3002" },
        page: { type: "integer", minimum: 1, description: "\u9875\u7801\uFF0C\u9ED8\u8BA4 1\u3002" },
        pageSize: { type: "integer", minimum: 1, maximum: 100, description: "\u6BCF\u9875\u6761\u6570\uFF0C\u9ED8\u8BA4 20\u3002" }
      }),
      async handler(config, args) {
        return api.listPullRequests({
          ...organizationArgs(config, args),
          repositoryId: text(args.repositoryId) || "all",
          state: validateEnum(args.state, PR_STATES2, { label: "\u5408\u5E76\u8BF7\u6C42\u72B6\u6001", param: "state", fallback: "all" }),
          search: text(args.search),
          page: validatePositiveInt(args.page, { label: "\u9875\u7801", param: "page", fallback: 1, max: 1e4 }),
          pageSize: validatePositiveInt(args.pageSize, { label: "\u5206\u9875\u5927\u5C0F", param: "pageSize", fallback: 20, max: 100 })
        });
      }
    },
    {
      name: "codeup_get_merge_request",
      title: "\u83B7\u53D6\u5408\u5E76\u8BF7\u6C42\u8BE6\u60C5",
      description: "\u83B7\u53D6\u5355\u4E2A\u5408\u5E76\u8BF7\u6C42\u8BE6\u60C5\u3002\u53EF\u4F20 pullRequestId\uFF08\u683C\u5F0F \u201C\u4EE3\u7801\u5E93ID#\u5C40\u90E8ID\u201D\uFF09\uFF0C\u6216\u5206\u522B\u4F20 repositoryId \u4E0E localId\u3002",
      inputSchema: jsonSchema({
        pullRequestId: { type: "string", description: "\u5408\u5E76\u8BF7\u6C42\u6807\u8BC6\uFF0C\u683C\u5F0F\u4E3A \u201C\u4EE3\u7801\u5E93ID#\u5C40\u90E8ID\u201D\u3002" },
        repositoryId: { type: "string", description: "\u4EE3\u7801\u5E93 ID\uFF08\u4E0E localId \u642D\u914D\u4F7F\u7528\uFF09\u3002" },
        localId: { type: "string", description: "\u5408\u5E76\u8BF7\u6C42\u5C40\u90E8 ID\uFF08\u4E0E repositoryId \u642D\u914D\u4F7F\u7528\uFF09\u3002" },
        organizationId: organizationIdProperty
      }),
      async handler(config, args) {
        const pullRequestId = text(args.pullRequestId) || (text(args.repositoryId) && text(args.localId) ? `${text(args.repositoryId)}#${text(args.localId)}` : "");
        requireFields([{ label: "\u5408\u5E76\u8BF7\u6C42\u6807\u8BC6\uFF08pullRequestId \u6216 repositoryId + localId\uFF09", param: "pullRequestId", value: pullRequestId }]);
        const ctx = await api.resolveContext(organizationArgs(config, args));
        if (!ctx.selectedOrganizationId) {
          throw new ToolError("bad-request", "\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u4E91\u6548\u7EC4\u7EC7\uFF0C\u65E0\u6CD5\u67E5\u8BE2\u5408\u5E76\u8BF7\u6C42\u3002");
        }
        return api.pullRequestDetail({
          token: requireToken(config),
          organizationId: ctx.selectedOrganizationId,
          pullRequestId
        });
      }
    },
    {
      name: "codeup_create_merge_request",
      title: "\u521B\u5EFA\u5408\u5E76\u8BF7\u6C42",
      description: "\u521B\u5EFA\u4EE3\u7801\u5E93\u5408\u5E76\u8BF7\u6C42\uFF0C\u5E76\u53EF\u901A\u8FC7 workItemIds \u628A\u5DE5\u4F5C\u9879\u5173\u8054\u5230\u8BE5\u5408\u5E76\u8BF7\u6C42\uFF08\u4ECE\u800C\u5173\u8054\u5230\u4EE3\u7801\u5E93\uFF09\u3002",
      inputSchema: jsonSchema({
        repositoryId: { type: "string", description: "\u4EE3\u7801\u5E93 ID \u6216\u5B8C\u6574\u8DEF\u5F84\u3002" },
        title: { type: "string", description: "\u5408\u5E76\u8BF7\u6C42\u6807\u9898\u3002" },
        sourceBranch: { type: "string", description: "\u6E90\u5206\u652F\u540D\u3002" },
        targetBranch: { type: "string", description: "\u76EE\u6807\u5206\u652F\u540D\u3002" },
        description: { type: "string", description: "\u5408\u5E76\u8BF7\u6C42\u63CF\u8FF0\uFF08\u53EF\u9009\uFF09\u3002" },
        sourceProjectId: { type: "string", description: "\u6E90\u4EE3\u7801\u5E93 ID\uFF08\u53EF\u9009\uFF0C\u9ED8\u8BA4\u53D6 repositoryId \u5BF9\u5E94\u4ED3\u5E93\uFF09\u3002" },
        targetProjectId: { type: "string", description: "\u76EE\u6807\u4EE3\u7801\u5E93 ID\uFF08\u53EF\u9009\uFF0C\u9ED8\u8BA4\u53D6 repositoryId \u5BF9\u5E94\u4ED3\u5E93\uFF09\u3002" },
        reviewerUserIds: { type: "array", items: { type: "string" }, description: "\u8BC4\u5BA1\u4EBA\u7528\u6237 ID \u5217\u8868\uFF08\u53EF\u9009\uFF09\u3002" },
        workItemIds: { type: "string", description: "\u5173\u8054\u5DE5\u4F5C\u9879 ID \u5217\u8868\uFF0C\u9017\u53F7\u5206\u9694\u5B57\u7B26\u4E32\uFF08\u53EF\u9009\uFF09\u3002" },
        triggerAIReviewRun: { type: "boolean", description: "\u662F\u5426\u89E6\u53D1 AI \u8BC4\u5BA1\uFF0C\u9ED8\u8BA4 false\u3002" },
        organizationId: organizationIdProperty
      }, ["repositoryId", "title", "sourceBranch", "targetBranch"]),
      async handler(config, args) {
        return api.createChangeRequest({
          ...organizationArgs(config, args),
          repositoryId: text(args.repositoryId),
          title: text(args.title),
          sourceBranch: text(args.sourceBranch),
          targetBranch: text(args.targetBranch),
          description: text(args.description),
          sourceProjectId: text(args.sourceProjectId),
          targetProjectId: text(args.targetProjectId),
          reviewerUserIds: args.reviewerUserIds,
          workItemIds: args.workItemIds,
          triggerAIReviewRun: Boolean(args.triggerAIReviewRun)
        });
      }
    }
  ];
  const taskWorkflowProps = {
    workitemId: { type: "string", description: "\u5DE5\u4F5C\u9879\u552F\u4E00\u6807\u8BC6\u3002" },
    workflowId: { type: "string", description: "\u6307\u5B9A\u6D3E\u5DE5\u5355 ID\uFF08\u53EF\u9009\uFF1B\u9ED8\u8BA4\u6309\u5DE5\u4F5C\u9879\u7F16\u53F7\u751F\u6210\uFF0C\u4E3B Agent \u91CD\u590D\u6E32\u67D3\u540C\u4E00\u5207\u7247\u65F6\u53EF\u4F20\u540C\u4E00 workflowId \u590D\u7528\u6D3E\u5DE5\u5355\uFF09\u3002" },
    status: { type: "string", enum: ["\u5F85\u6D3E\u53D1", "\u7814\u53D1\u4E2D", "\u5F85\u8D28\u91CF\u8BC4\u5BA1", "\u6574\u6539\u4E2D", "\u5DF2\u963B\u585E"], description: "\u63D0\u793A\u8BCD\u4E0E\u6D3E\u5DE5\u5355\u76EE\u6807\u72B6\u6001\uFF08\u53EF\u9009\uFF1Bslice \u9996\u6B21 prompt_render \u9ED8\u8BA4\u843D\u4E3A\u300C\u7814\u53D1\u4E2D\u300D\uFF0C\u63D0\u4EA4\u8BC4\u5BA1\u62A5\u544A\u65F6 review_submit \u4E5F\u4F1A\u81EA\u52A8\u4ECE\u7814\u53D1\u4E2D\u63A8\u8FDB\u5230\u5F85\u8D28\u91CF\u8BC4\u5BA1\uFF09\u3002" },
    blockedBy: { type: "array", items: { type: "string" }, description: "integration slice \u4F9D\u8D56\u7684 sliceId \u5217\u8868\uFF08\u53EF\u9009\uFF09\u3002" },
    organizationId: organizationIdProperty,
    kind: { type: "string", enum: ["task-start", "task-continue", "task-auto"], description: "\u4EFB\u52A1\u63D0\u793A\u8BCD\u7C7B\u578B\uFF1Btask-auto \u6309\u5DE5\u4F5C\u9879\u72B6\u6001\u9636\u6BB5\u81EA\u52A8\u5224\u65AD\u3002" },
    variant: { type: "string", enum: ["dsh", "core", "bot"], description: "\u89C4\u8303\u53D8\u4F53\uFF1Adsh=\u72EC\u7ACB\u53EA\u8BFB subagent \u8BC4\u5BA1\uFF0Ccore=\u4F1A\u8BDD\u5185 /code-review\uFF0Cbot=\u72EC\u7ACB bot \u8BC4\u5BA1\u3002" },
    mode: { type: "string", enum: ["direct", "integration"], description: "\u65BD\u5DE5\u6A21\u5F0F\uFF1Adirect \u5355\u4EFB\u52A1 worktree\uFF0Cintegration \u591A\u5207\u7247\u534F\u540C\u3002" },
    baseBranch: { type: "string", description: "\u57FA\u7EBF\u5206\u652F\uFF08\u5982 origin/master\uFF09\uFF0C\u7559\u7A7A\u4F7F\u7528\u6D3E\u5DE5\u5355\u6216\u9ED8\u8BA4 origin/master\u3002" },
    worktreeBranch: { type: "string", description: "\u4EFB\u52A1\u5DE5\u4F5C\u5206\u652F\u540D\uFF1B\u7559\u7A7A\u6309\u9ED8\u8BA4\u89C4\u5219\u751F\u6210\uFF0C\u4F20\u7A7A\u5B57\u7B26\u4E32\u5219\u4E0D\u5EFA worktree\u3002" },
    workspacePath: { type: "string", description: "\u5DF2\u5B58\u5728\u7684\u5DE5\u4F5C\u76EE\u5F55\u7EDD\u5BF9\u8DEF\u5F84\uFF08\u5FC5\u987B\u5728\u9879\u76EE\u57FA\u76EE\u5F55\u5185\uFF0C\u53EF\u9009\uFF09\u3002" },
    suggestedBranch: { type: "string", description: "\u9762\u677F\u4FA7\u5173\u8054\u5206\u652F\u5EFA\u8BAE\u503C\uFF08\u53EF\u9009\uFF09\u3002" },
    integrationRole: { type: "string", enum: ["slice", "parent"], description: "integration \u6A21\u5F0F\u89D2\u8272\uFF1Aslice \u5207\u7247\u6216 parent \u4E3B\u4EFB\u52A1\u603B\u63A7\u3002" },
    featureSlug: { type: "string", description: "integration Feature Slug\uFF08\u53EF\u9009\uFF0C\u81EA\u52A8\u63A8\u5BFC\uFF09\u3002" },
    integrationBranch: { type: "string", description: "integration \u96C6\u6210\u5206\u652F\u540D\uFF08\u53EF\u9009\uFF09\u3002" },
    integrationBaseBranch: { type: "string", description: "integration \u57FA\u7EBF\u5206\u652F\uFF08\u53EF\u9009\uFF0C\u9ED8\u8BA4 origin/master\uFF09\u3002" },
    sliceId: { type: "string", description: "\u5207\u7247 ID\uFF08\u5982 s1\uFF0C\u53EF\u9009\uFF09\u3002" },
    sliceBranch: { type: "string", description: "\u5207\u7247\u5206\u652F\u540D\uFF08\u53EF\u9009\uFF09\u3002" },
    triageRole: { type: "string", description: "\u5207\u7247 triage \u89D2\u8272\uFF08\u9ED8\u8BA4 ready-for-agent\uFF09\u3002" },
    internalMergeAuthorized: { type: "boolean", description: "\u662F\u5426\u5DF2\u83B7\u4EBA\u5DE5\u6388\u6743 Spec \u5185\u90E8 integration merge\u3002" },
    repositoryIds: { type: "array", items: { type: "string" }, description: "\u8981\u51C6\u5907/\u7ED1\u5B9A\u7684\u4EE3\u7801\u5E93 ID \u5217\u8868\uFF08\u53EF\u9009\uFF0C\u9ED8\u8BA4\u4F7F\u7528\u5DE5\u4F5C\u9879\u5168\u90E8\u5173\u8054\u4ED3\u5E93\uFF09\u3002" },
    skipWorkspace: { type: "boolean", description: "\u4EC5\u751F\u6210\u6D3E\u5DE5\u5355\uFF0C\u6682\u4E0D\u6267\u884C\u514B\u9686/worktree \u51C6\u5907\uFF08\u9ED8\u8BA4 false\uFF09\u3002" },
    allowPartialRepos: { type: "boolean", description: "\u5141\u8BB8\u90E8\u5206\u4EE3\u7801\u5E93\u51C6\u5907\u5931\u8D25\u540E\u7EE7\u7EED\u6D3E\u53D1\uFF08\u9ED8\u8BA4 false\uFF09\u3002" },
    customPrompt: { type: "string", description: "\u7528\u6237\u5728\u9884\u89C8\u5F39\u7A97\u4E2D\u624B\u52A8\u4FEE\u6539\u540E\u7684\u5B8C\u6574\u63D0\u793A\u8BCD\uFF08\u53EF\u9009\uFF1B\u63D0\u4F9B\u65F6\u4EE5\u5176\u4E3A\u51C6\u5E76\u8865\u9F50\u5B89\u5168\u95E8\u7981\uFF09\u3002" },
    ensureSessionProject: { type: "boolean", description: "\u6D3E\u53D1\u524D\u662F\u5426\u786E\u4FDD\u76EE\u6807\u4F1A\u8BDD\u9879\u76EE\uFF08\u9ED8\u8BA4 agent-home\uFF09\u76EE\u5F55\u5DF2\u5B58\u5728\u4E14\u5DF2\u5728 ZCode \u6CE8\u518C\u4E3A\u9879\u76EE\uFF08\u9ED8\u8BA4 true\uFF1B\u4EC5\u5F53\u524D\u4F1A\u8BDD\u76F4\u63A5\u6267\u884C\u65F6\u53EF\u4F20 false\uFF09\u3002" },
    sessionProjectName: { type: "string", description: "\u65B0\u5EFA\u4F1A\u8BDD\u9ED8\u8BA4\u6240\u5728\u7684 ZCode \u9879\u76EE\u540D\uFF08\u9ED8\u8BA4 agent-home\uFF1B\u4E0D\u5B58\u5728\u65F6\u81EA\u52A8\u521B\u5EFA\uFF09\u3002" },
    sessionProjectPath: { type: "string", description: "\u76EE\u6807\u4F1A\u8BDD\u9879\u76EE\u5BF9\u5E94\u7684\u672C\u5730\u76EE\u5F55\u7EDD\u5BF9\u8DEF\u5F84\uFF08\u9ED8\u8BA4 ~/agent-home\uFF09\u3002" }
  };
  const taskWorkflowTools = [
    {
      name: "codeup_render_task_prompt",
      title: "\u9884\u89C8\u4EFB\u52A1\u6D3E\u53D1\u63D0\u793A\u8BCD",
      description: "\u53EA\u8BFB\u6E32\u67D3\u4E0E DSH \u540C\u6E90\u7684 v3 \u4EFB\u52A1\u63D0\u793A\u8BCD\uFF08git-workflow-mcp \u771F\u6E90\u6A21\u677F + \u8FD0\u884C\u8FB9\u754C\u5757 + \u5B89\u5168\u95E8\u7981\uFF09\uFF0C\u4E0D\u521B\u5EFA\u5DE5\u4F5C\u533A\u4E5F\u4E0D\u5199\u6D3E\u5DE5\u5355\uFF0C\u4F9B\u9884\u89C8\u5F39\u7A97\u5B9E\u65F6\u5237\u65B0\u3002",
      inputSchema: jsonSchema(taskWorkflowProps, ["workitemId"]),
      async handler(cfg, args) {
        return createTaskWorkflowService({ config: cfg, api }).renderPreview(args);
      }
    },
    {
      name: "codeup_prepare_task_dispatch",
      title: "\u51C6\u5907\u4EFB\u52A1\u5DE5\u4F5C\u533A\u5E76\u751F\u6210\u6D3E\u5DE5\u5355",
      description: "\u786E\u8BA4\u6D3E\u53D1\u4EFB\u52A1\uFF1A\u514B\u9686/\u51C6\u5907\u5173\u8054\u4ED3\u5E93\u7684 git worktree\uFF08\u6216\u4EC5\u5199\u6D3E\u5DE5\u5355\uFF09\uFF0C\u5199\u5165 .agent-workflows/<workflowId>.json \u6D3E\u5DE5\u5355\u4E0E .prompt.md \u63D0\u793A\u8BCD\u6587\u4EF6\uFF0C\u5E76\u8FD4\u56DE\u6700\u7EC8\u63D0\u793A\u8BCD\u539F\u6587\u3002\u4E0D\u4F1A\u81EA\u52A8\u53D1\u9001\u6D88\u606F\uFF0C\u6D88\u606F\u53D1\u9001\u7531\u9762\u677F\u6216\u8C03\u7528\u65B9\u5B8C\u6210\u3002",
      inputSchema: jsonSchema(taskWorkflowProps, ["workitemId"]),
      async handler(cfg, args) {
        return createTaskWorkflowService({ config: cfg, api }).prepareDispatch(args);
      }
    },
    {
      name: "codeup_prompt_render",
      title: "\u6E32\u67D3\u5E76\u843D\u76D8\u6D3E\u5DE5\u5355\u63D0\u793A\u8BCD\uFF08\u5BF9\u5E94 prompt_render\uFF09",
      description: '\u7B49\u540C git-workflow-mcp \u7684 prompt_render \u5DE5\u5177\uFF08ZCode \u9002\u914D\u7248\uFF09\uFF1A\u6309\u771F\u6E90\u6A21\u677F\u3001\u53D8\u4F53\u3001\u65BD\u5DE5\u6A21\u5F0F\u4E0E\u6D3E\u5DE5\u5355\u72B6\u6001\u6E32\u67D3\u63D0\u793A\u8BCD\u5E76\u5199\u5165\u6D3E\u5DE5\u5355\uFF0C\u8FD4\u56DE renderedPrompt\u3001promptFile\u3001workflowId\u3001orderFile\u3002integration \u6A21\u5F0F\u4E0B\u4E3B Agent \u6D3E\u751F slice \u65BD\u5DE5\u5B50\u4EE3\u7406\u524D\u8C03\u7528\u672C\u5DE5\u5177\uFF08\u4F20 mode="integration"\u3001integrationRole="slice" \u53CA codeup_workspace_prepare \u8FD4\u56DE\u7684 workspacePath\uFF09\uFF1Bdsh \u5207\u7247\u63D0\u793A\u8BCD\u5DF2\u5185\u7F6E\u300Cslice \u4EC5\u7F16\u7801\u5B9E\u73B0\u4E0E\u672C\u5730 commit\u3001\u5B8C\u5DE5\u76F4\u63A5\u4EA4\u8FD8\u4E3B Agent\uFF0C\u5168\u90E8\u6D4B\u8BD5\u4E0E\u8BC4\u5BA1\u5EF6\u540E\u81F3 integration \u5206\u652F\u7EDF\u4E00\u6267\u884C\u300D\u89C4\u5219\u3002',
      inputSchema: jsonSchema(taskWorkflowProps, ["workitemId"]),
      async handler(cfg, args) {
        return createTaskWorkflowService({ config: cfg, api }).promptRender(args);
      }
    },
    {
      name: "codeup_workspace_prepare",
      title: "\u51C6\u5907\u4EE3\u7801\u5E93 worktree\uFF08\u5BF9\u5E94 workspace_prepare\uFF09",
      description: "\u7B49\u540C git-workflow-mcp \u7684 workspace_prepare \u5DE5\u5177\uFF1A\u4E3A\u6307\u5B9A\u4EE3\u7801\u5E93\u514B\u9686/\u590D\u7528\u4E3B\u4ED3\u5E76\u51C6\u5907\u4EFB\u52A1\u6216 integration/slice worktree\uFF0C\u8FD4\u56DE\u5DE5\u4F5C\u76EE\u5F55\u7EDD\u5BF9\u8DEF\u5F84 workspacePath\u3002",
      inputSchema: jsonSchema({
        repositoryId: { type: "string", description: "\u4EE3\u7801\u5E93 ID \u6216\u5B8C\u6574\u8DEF\u5F84\u3002" },
        organizationId: organizationIdProperty,
        branch: { type: "string", description: "\u5206\u652F\u540D\u3002" },
        baseBranch: { type: "string", description: "\u57FA\u7EBF\u5206\u652F\u540D\u3002" },
        worktreeBranch: { type: "string", description: "\u8981\u521B\u5EFA\u7684 worktree \u4EFB\u52A1\u5206\u652F\u540D\u3002" },
        mode: { type: "string", enum: ["direct", "integration"], description: "\u65BD\u5DE5\u6A21\u5F0F\u3002" },
        integrationRole: { type: "string", enum: ["slice", "parent"], description: "integration \u89D2\u8272\u3002" },
        featureSlug: { type: "string", description: "Feature Slug\u3002" },
        integrationBranch: { type: "string", description: "integration \u5206\u652F\u540D\u3002" },
        integrationBaseBranch: { type: "string", description: "integration \u57FA\u7EBF\u5206\u652F\u3002" },
        sliceId: { type: "string", description: "\u5207\u7247 ID\u3002" },
        sliceBranch: { type: "string", description: "\u5207\u7247\u5206\u652F\u540D\u3002" }
      }, ["repositoryId"]),
      async handler(cfg, args) {
        return createTaskWorkflowService({ config: cfg, api }).workspacePrepare(args);
      }
    },
    {
      name: "codeup_review_submit",
      title: "\u63D0\u4EA4\u8D28\u91CF\u8BC4\u5BA1\u62A5\u544A\uFF08\u5BF9\u5E94 review_submit\uFF09",
      description: "\u7B49\u540C git-workflow-mcp \u7684 review_submit \u5DE5\u5177\uFF1A\u6821\u9A8C\u56DB\u7EA7\u8BC4\u5BA1\u62A5\u544A\u683C\u5F0F\u3001\u8BC4\u5BA1\u5206\u652F\u4E0E\u5F53\u524D HEAD/git status \u4E00\u81F4\u6027\uFF0C\u901A\u8FC7\u540E\u81EA\u52A8\u63A8\u8FDB\u6D3E\u5DE5\u5355\u72B6\u6001\uFF08\u82E5\u4ECD\u4E3A\u300C\u7814\u53D1\u4E2D/\u5F85\u6D3E\u53D1\u300D\u4F1A\u81EA\u52A8\u5148\u6D41\u8F6C\u5230\u300C\u5F85\u8D28\u91CF\u8BC4\u5BA1\u300D\uFF09\u3002\u7531\u4E3B Agent \u6216\u72EC\u7ACB\u65BD\u5DE5\u6839\u4F1A\u8BDD\u5728\u6536\u5230 Agent \u8BC4\u5BA1\u5B50\u4EE3\u7406\u62A5\u544A\u540E\u8C03\u7528\uFF1B\u4E25\u7981\u7531\u65BD\u5DE5\u5B50\u4EE3\u7406\u81EA\u884C\u8BC4\u5BA1\uFF0C\u4E25\u7981\u7528 zcode.cjs -p \u4EE3\u66FF\u8BC4\u5BA1\u5B50\u4EE3\u7406\u3002",
      inputSchema: jsonSchema({
        workflowId: { type: "string", description: "\u6D3E\u5DE5\u5355 ID\uFF08workflowId\uFF09\u3002" },
        reportText: { type: "string", description: "\u56DB\u7EA7\u7ED3\u8BBA\u8BC4\u5BA1\u62A5\u544A\u5B8C\u6574\u539F\u6587\u3002" }
      }, ["workflowId", "reportText"]),
      async handler(cfg, args) {
        return createTaskWorkflowService({ config: cfg, api }).reviewSubmit(args);
      }
    },
    {
      name: "codeup_ensure_session_project",
      title: "\u786E\u4FDD\u4F1A\u8BDD\u76EE\u6807\u9879\u76EE\u5B58\u5728\uFF08\u9ED8\u8BA4 agent-home\uFF09",
      description: '\u786E\u4FDD\u76EE\u6807\u76EE\u5F55\uFF08\u9ED8\u8BA4 ~/agent-home\uFF09\u5DF2\u521B\u5EFA\uFF0C\u4E14\u5DF2\u5728 ZCode \u4E2D\u6CE8\u518C\u4E3A\u540C\u540D\u9879\u76EE\uFF08\u6309\u6839\u76EE\u5F55\u5339\u914D\u590D\u7528\u5DF2\u6709\u9879\u76EE\uFF1B\u65E0\u5219\u6309\u5BBF\u4E3B\u89C4\u5219\u5199\u5165\u9879\u76EE\u6CE8\u518C\u8868\uFF09\u3002\u8FD4\u56DE\u53EF\u76F4\u63A5\u4F20\u7ED9 CreateSession \u7684 project \u5F15\u7528 { kind: "app", projectId, sourceServerId }\u3002',
      inputSchema: jsonSchema({
        projectName: { type: "string", description: "\u9879\u76EE\u540D\u79F0\uFF08\u9ED8\u8BA4 agent-home\uFF09\u3002" },
        projectPath: { type: "string", description: "\u9879\u76EE\u6839\u76EE\u5F55\u7EDD\u5BF9\u8DEF\u5F84\uFF08\u9ED8\u8BA4 ~/agent-home \u6216 ~/<projectName>\uFF09\u3002" }
      }, []),
      async handler(_cfg, args) {
        const ensured = await ensureSessionProject({ projectName: args.projectName, projectPath: args.projectPath });
        return {
          ...ensured,
          project: { kind: "app", projectId: ensured.projectId, sourceServerId: ensured.sourceServerId }
        };
      }
    },
    {
      name: "codeup_list_session_models",
      title: "\u5217\u51FA\u53EF\u7528\u4E8E\u65B0\u5EFA\u4F1A\u8BDD\u7684\u6A21\u578B\u4E0E\u601D\u8003\u7B49\u7EA7",
      description: "\u8BFB\u53D6\u672C\u673A ZCode \u6A21\u578B\u914D\u7F6E\uFF08provider_config.json \u4E0E\u5185\u7F6E\u6A21\u578B\u76EE\u5F55\uFF09\uFF0C\u8FD4\u56DE\u5DF2\u542F\u7528\u7684\u6A21\u578B\u5217\u8868\u53CA\u5404\u81EA\u7684 reasoningLevels\u3001defaultReasoningLevel\uFF0C\u4F9B\u6D3E\u53D1\u5F39\u7A97\u9009\u62E9 CreateSession \u7684 model \u53C2\u6570\uFF08\u683C\u5F0F modelId$level\uFF09\u3002\u65E0\u9700\u4E91\u6548 token\u3002",
      inputSchema: jsonSchema({}, []),
      async handler() {
        return listSessionModels();
      }
    }
  ];
  tools.push(...taskWorkflowTools);
  return tools;
}
function createToolRouter({ config, api }) {
  const definitions = createToolDefinitions(api);
  const byName = new Map(definitions.map((tool) => [tool.name, tool]));
  return {
    listTools() {
      return definitions.map((tool) => ({
        name: tool.name,
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema
      }));
    },
    async callTool(name, args = {}) {
      const tool = byName.get(name);
      if (!tool) throw new ToolError("unknown-tool", `\u672A\u77E5\u5DE5\u5177\uFF1A${name}\u3002`);
      if (name === "codeup_get_account") {
        if (!config?.token) {
          return {
            configured: false,
            message: NOT_CONFIGURED_MESSAGE
          };
        }
        return tool.handler(config, args && typeof args === "object" ? args : {});
      }
      if (name === "codeup_open_external" || name === "codeup_copy_text" || name === "codeup_ensure_session_project" || name === "codeup_list_session_models") {
        return tool.handler(config, args && typeof args === "object" ? args : {});
      }
      if (!config?.token) throw new ToolError("not-configured", NOT_CONFIGURED_MESSAGE);
      return tool.handler(config, args && typeof args === "object" ? args : {});
    }
  };
}

// src/mcp-server.js
var SERVER_NAME = "zcode-codeup-workbench";
var SERVER_VERSION = "0.1.0";
var PANEL_URI = "ui://zcode-codeup-workbench/panel.html";
var PANEL_MIME = "text/html;profile=mcp-app";
function debug(message) {
  process.stderr.write(`[${SERVER_NAME}] ${message}
`);
}
function loadPanelHtml() {
  const candidates = [
    process.env.CODEUP_PANEL_HTML,
    fileURLToPath(new URL("../ui/panel.html", import.meta.url)),
    fileURLToPath(new URL("../../dist/ui/panel.html", import.meta.url))
  ].filter(Boolean);
  for (const file of candidates) {
    try {
      return readFileSync(file, "utf8");
    } catch {
    }
  }
  return '<!doctype html><html lang="zh-CN"><body><p>Codeup Workbench \u9762\u677F\u5C1A\u672A\u6784\u5EFA\uFF0C\u8BF7\u5148\u8FD0\u884C npm run build\u3002</p></body></html>';
}
function createServer() {
  const config = resolveConfig(process.env);
  const api = createCodeupApi(globalThis.fetch, { baseUrl: config.baseUrl });
  const router = createToolRouter({ config, api });
  function ok(id, result) {
    return { jsonrpc: "2.0", id, result };
  }
  function fail(id, code, message, data) {
    return { jsonrpc: "2.0", id, error: { code, message, ...data === void 0 ? {} : { data } } };
  }
  async function handleRequest(message) {
    const { id, method, params = {} } = message;
    if (method === "initialize") {
      return ok(id, {
        protocolVersion: typeof params.protocolVersion === "string" && params.protocolVersion ? params.protocolVersion : "2025-06-18",
        capabilities: {
          tools: { listChanged: false },
          resources: { listChanged: false, subscribe: false }
        },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION }
      });
    }
    if (method === "ping") return ok(id, {});
    if (method === "tools/list") return ok(id, { tools: router.listTools() });
    if (method === "resources/list") {
      return ok(id, {
        resources: [{
          uri: PANEL_URI,
          name: "panel",
          description: "\u4E91\u6548 Codeup \u5DE5\u4F5C\u53F0\u4FA7\u8FB9\u680F\u9762\u677F",
          mimeType: PANEL_MIME
        }]
      });
    }
    if (method === "resources/templates/list") return ok(id, { resourceTemplates: [] });
    if (method === "resources/read") {
      const uri = typeof params.uri === "string" ? params.uri : "";
      if (uri !== PANEL_URI) {
        return fail(id, -32002, `\u672A\u77E5\u8D44\u6E90\uFF1A${uri || "(\u7A7A)"}`);
      }
      return ok(id, {
        contents: [{
          uri: PANEL_URI,
          mimeType: PANEL_MIME,
          text: loadPanelHtml()
        }]
      });
    }
    if (method === "prompts/list") return ok(id, { prompts: [] });
    if (method === "tools/call") {
      const name = typeof params.name === "string" ? params.name : "";
      const args = params.arguments && typeof params.arguments === "object" ? params.arguments : {};
      if (!name) return fail(id, -32602, "\u7F3A\u5C11\u5DE5\u5177\u540D\u79F0\uFF08params.name\uFF09\u3002");
      try {
        const result = await router.callTool(name, args);
        return ok(id, {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          structuredContent: result && typeof result === "object" ? result : { value: result }
        });
      } catch (error) {
        const messageText = error?.message || "\u5DE5\u5177\u6267\u884C\u5931\u8D25\u3002";
        debug(`tool ${name} failed: ${messageText}`);
        return ok(id, {
          content: [{ type: "text", text: messageText }],
          isError: true
        });
      }
    }
    return fail(id, -32601, `\u4E0D\u652F\u6301\u7684\u65B9\u6CD5\uFF1A${method}`);
  }
  async function handleMessage(line) {
    const trimmed = String(line || "").trim();
    if (!trimmed) return null;
    let message;
    try {
      message = JSON.parse(trimmed);
    } catch {
      return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON \u89E3\u6790\u5931\u8D25\u3002" } };
    }
    if (!message || typeof message !== "object" || Array.isArray(message)) {
      return { jsonrpc: "2.0", id: null, error: { code: -32600, message: "\u65E0\u6548\u7684 JSON-RPC \u8BF7\u6C42\u3002" } };
    }
    if (message.id === void 0 || message.id === null) {
      return null;
    }
    try {
      return await handleRequest(message);
    } catch (error) {
      debug(`request ${message.method} failed: ${error?.message || error}`);
      return fail(message.id, -32603, error?.message || "\u670D\u52A1\u5668\u5185\u90E8\u9519\u8BEF\u3002");
    }
  }
  return { handleMessage };
}
function main() {
  const server = createServer();
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  let chain = Promise.resolve();
  rl.on("line", (line) => {
    chain = chain.then(async () => {
      const response = await server.handleMessage(line);
      if (response) {
        process.stdout.write(`${JSON.stringify(response)}
`);
      }
    }).catch((error) => {
      debug(`unexpected error: ${error?.stack || error}`);
    });
  });
  rl.on("close", () => {
    chain.finally(() => process.exit(0));
  });
}
main();
