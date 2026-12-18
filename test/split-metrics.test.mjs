import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'

const LIMIT = 50
const NEST_LIMIT = 3
const CC_LIMIT = 10

function maskCommentsAndStrings(text) {
  let out = '', quote = '', i = 0
  while (i < text.length) {
    const c = text[i], n = text[i + 1]
    if (quote) {
      if (c === '\\') { out += '  '; i += 2; continue }
      if (c === quote) quote = ''
      out += ' '; i += 1; continue
    }
    if (c === '/' && n === '/') {
      while (i < text.length && text[i] !== '\n') { out += ' '; i += 1 }
      continue
    }
    if (c === '/' && n === '*') {
      out += '  '; i += 2
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) {
        out += text[i] === '\n' ? '\n' : ' '; i += 1
      }
      i += 2; continue
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; out += ' '; i += 1; continue }
    out += c; i += 1
  }
  return out
}

// Standard metric (SonarQube/ESLint style): branch statements plus every
// `&&`, `||`, `??` and ternary `?` count as decision points.
function cyclomaticComplexity(body) {
  const masked = maskCommentsAndStrings(body)
  let score = 1
  score += (masked.match(/\b(if|for|while|case|catch)\b/g) || []).length
  score += (masked.match(/&&|\|\||\?\?/g) || []).length
  score += (masked.match(/\?(?![.?])/g) || []).length
  return score
}

function maxControlNesting(body) {
  const masked = maskCommentsAndStrings(body)
  const tokens = masked.match(/\b(if|else|for|while|switch|try|catch|finally|do)\b|[{}]/g) || []
  const stack = []
  let pending = false
  let max = 0
  for (const token of tokens) {
    if (token === '{') {
      stack.push(pending ? 'c' : 'p')
      pending = false
      max = Math.max(max, stack.filter(item => item === 'c').length)
    } else if (token === '}') {
      stack.pop()
      pending = false
    } else {
      pending = true
    }
  }
  return max
}

function measureFunction(lines, name) {
  const declaration = new RegExp(`^(\\s*)(?:async\\s+)?function\\s+${name}\\b`)
  const callback = new RegExp(`^(\\s*)const\\s+${name}\\s*=\\s*React\\.useCallback`)
  for (const [pattern, closing] of [
    [declaration, indent => line => line === `${indent}}`],
    [callback, indent => line => line.startsWith(`${indent}}, [`)],
  ]) {
    const start = lines.findIndex(line => pattern.test(line))
    if (start < 0) continue
    const indent = lines[start].match(pattern)[1]
    const isClosing = closing(indent)
    const end = lines.findIndex((line, index) => index > start && isClosing(line))
    assert.ok(end > start, `cannot find end of ${name}`)
    const signature = lines.slice(start, end + 1).join('\n')
    const open = signature.indexOf('(')
    const close = findMatchingParen(signature, open)
    const rawParams = signature.slice(open + 1, close).trim()
    const paramCount = rawParams ? countTopLevelCommas(rawParams) + 1 : 0
    const body = lines.slice(start, end + 1).join('\n')
    return {
      lineCount: end - start + 1,
      paramCount,
      maxNesting: maxControlNesting(body),
      cc: cyclomaticComplexity(body),
    }
  }
  assert.fail(`function not found: ${name}`)
}

function findMatchingParen(text, open) {
  let depth = 0
  let quote = ''
  for (let index = open; index < text.length; index++) {
    const char = text[index]
    if (quote) {
      if (char === '\\') index += 1
      else if (char === quote) quote = ''
      continue
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char
      continue
    }
    if (char === '(') depth += 1
    else if (char === ')') {
      depth -= 1
      if (depth === 0) return index
    }
  }
  assert.fail('unclosed parameter list')
}

function countTopLevelCommas(text) {
  let depth = 0
  let count = 0
  for (const char of text) {
    if (char === '(' || char === '[' || char === '{') depth += 1
    else if (char === ')' || char === ']' || char === '}') depth -= 1
    else if (char === ',' && depth === 0) count += 1
  }
  return count
}

const clientFunctions = [
  'submitConfirmedPrPrompt',
  'ReviewHandoffModal',
  'renderWorkflowModeControls',
  'renderWorkflowOrderMeta',
  'renderIntegrationTextField',
  'renderIntegrationTriageField',
  'renderIntegrationMergeAuthorization',
  'renderIntegrationControls',
  'reviewHandoffDerived',
  'reviewHandoffCore',
  'reviewHandoffDisplay',
  'reviewHandoffTitle',
  'reviewHandoffTaskName',
  'reviewHandoffPreparedPatch',
  'canVerifyReviewReport',
  'reviewVerifyResultPatch',
  'generateReviewHandoff',
  'verifyReviewHandoff',
  'copyReviewHandoffPrompt',
  'buildReviewHandoffFooter',
  'renderReviewHandoffSummary',
  'renderReviewHandoffForm',
  'renderReviewHandoffPrompt',
  'renderReviewHandoffVerify',
  'buildPrConfirmSubmission',
  'prConfirmActionMode',
  'prConfirmOrgId',
  'prConfirmBranches',
  'prConfirmModelSelection',
  'savePrDispatchOrder',
  'cloneConfirmedPrRepo',
  'resumeConfirmedPrWorkspacePrompt',
  'showConfirmedPrCloneEmpty',
  'showConfirmedPrCloneFailure',
  'openConfirmedPrWorkspaces',
  'saveActivePrDispatchOrder',
  'activePrDispatchStatus',
  'activePrDispatchWorkspace',
  'activePrDispatchReason',
  'showConfirmedPrWorkspaceFailure',
  'showConfirmedPrSubmissionFailure',
  'beginConfirmedPrSubmission',
  'requireWorkspaceId',
  'runConfirmedPrWorktreeSession',
  'runConfirmedPrSubmission',
  'raceWithOptionalTimeout',
  'tryConnectWorkspaceSession',
  'focusWorkspaceSessionBestEffort',
  'openWorkspaceForHandoff',
  'applyModelBestEffort',
  'runSkillKickoffStep',
  'runConnectWorkspaceHandoff',
  'runFallbackWorkspaceHandoff',
  'supportsConnectWorkspaceHandoff',
  'createHandoffCallbacks',
  'finalizeWorkspaceHandoff',
  'finalizeTaskWorkspaceAndPrompt',
  'finalizePrWorkspaceAndPrompt',
]

const cloneFunctions = [
  'preparePrReviewWorktree',
  'prepareExpInPlace',
  'checkoutExpExistingBranch',
  'createExpTaskBranch',
  'guardPrReviewMainRepo',
  'resolvePrReviewRef',
  'reuseDetachedReviewWorktree',
  'createDetachedReviewWorktree',
]

// src/client.js is only the assembly shell — the measured functions live in
// the src/client/*.js fragments it includes, so scan all of them (plus the
// shell itself, which also hosts the factory tail).
async function sourceLinesFor(files) {
  const buffers = await Promise.all(
    files.map(file => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8')),
  )
  return buffers.join('\n').split(/\r?\n/)
}

async function assertMeasurements(files, names, label) {
  const lines = await sourceLinesFor(files)
  for (const name of names) {
    const { lineCount, paramCount, maxNesting, cc } = measureFunction(lines, name)
    assert.ok(lineCount <= LIMIT, `${label}:${name} is ${lineCount} lines (limit ${LIMIT})`)
    assert.ok(paramCount <= 3, `${label}:${name} has ${paramCount} positional parameters (limit 3)`)
    assert.ok(maxNesting <= NEST_LIMIT, `${label}:${name} nests control flow ${maxNesting} deep (limit ${NEST_LIMIT})`)
    assert.ok(cc <= CC_LIMIT, `${label}:${name} has cyclomatic complexity ${cc} (limit ${CC_LIMIT})`)
  }
}

test('R1 client splits keep every touched and new function within 50 lines and 3 positional parameters', async () => {
  const fragments = (await readdir(new URL('../src/client', import.meta.url)))
    .filter(file => file.endsWith('.js'))
    .sort()
  await assertMeasurements(['client.js', ...fragments.map(f => `client/${f}`)], clientFunctions, 'client.js')
})

test('R1 clone splits keep every touched and new function within 50 lines and 3 positional parameters', async () => {
  await assertMeasurements(['clone.js', 'clone-utils.js'], cloneFunctions, 'clone.js')
})
