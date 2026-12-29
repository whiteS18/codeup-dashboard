import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { buildIntegrationRecord } from './workflow-integration-record.js'
import { sanitizeWorkflowId, writeJsonAtomic } from './workflow-order-store.js'

function coordinationError(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

async function loadCoordination(context, featureSlug) {
  if (context.ensureMigrated) await context.ensureMigrated()
  if (!featureSlug) return null
  try {
    return JSON.parse(await readFile(context.coordinationPath(featureSlug), 'utf8'))
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}

async function saveCoordination(context, input, options = {}) {
  if (!input?.featureSlug?.trim()) throw coordinationError('bad-request', '缺少 integration featureSlug。')
  const featureSlug = sanitizeWorkflowId(input.featureSlug)
  const existing = await loadCoordination(context, featureSlug)
  const record = buildIntegrationRecord({
    featureSlug,
    input,
    existing,
    ownership: context.ownership,
    options,
  })
  const filePath = context.coordinationPath(featureSlug)
  await writeJsonAtomic(filePath, record)
  return { featureSlug, filePath, coordination: record }
}

async function tripBreaker(context, featureSlug, reason) {
  const existing = await loadCoordination(context, featureSlug)
  if (!existing) return null
  return saveCoordination(context, {
    ...existing,
    circuitBreaker: {
      ...(existing.circuitBreaker || {}),
      tripped: true,
      reason: String(reason || '触发硬熔断').trim(),
      trippedAt: new Date().toISOString(),
    },
  })
}

export function createCoordinationStore({ resolvedDir, ownership, ensureMigrated = null }) {
  const context = {
    ownership,
    ensureMigrated,
    coordinationPath: featureSlug => path.join(
      resolvedDir,
      `${sanitizeWorkflowId(featureSlug)}-integration.json`,
    ),
  }
  return {
    coordinationPath: context.coordinationPath,
    loadIntegrationCoordination: slug => loadCoordination(context, slug),
    saveIntegrationCoordination: (input, options) => saveCoordination(context, input, options),
    tripCircuitBreaker: (slug, reason) => tripBreaker(context, slug, reason),
  }
}
