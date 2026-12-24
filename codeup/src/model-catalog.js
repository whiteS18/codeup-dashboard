import { readFile, readdir, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

function clean(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function safeRegExp(pattern) {
  if (typeof pattern !== 'string' || !pattern) return null
  try {
    return new RegExp(pattern)
  } catch {
    return null
  }
}

function matchesModelRule(rule, modelId, templateId) {
  if (!rule || typeof rule !== 'object') return false
  if (rule.templateId && rule.templateId !== templateId) return false
  if (rule.modelId && rule.modelId !== modelId) return false
  const regex = safeRegExp(rule.modelMatch)
  if (regex && !regex.test(modelId)) return false
  return Boolean(rule.modelMatch || rule.modelId)
}

function resolveReasoningLevels(modelConfigRules, templateId, modelId, userModelRule) {
  const mc = modelConfigRules && typeof modelConfigRules === 'object' ? modelConfigRules : {}
  let values = []
  const apply = (config) => {
    const spec = config?.optionSpecs?.reasoningLevel
    if (!spec || typeof spec !== 'object') return
    if (Array.isArray(spec.values)) {
      values = spec.values.filter(item => typeof item === 'string' && item)
    }
  }
  for (const rule of Array.isArray(mc.modelRules) ? mc.modelRules : []) {
    if (matchesModelRule(rule, modelId, templateId)) apply(rule.config)
  }
  for (const rule of Array.isArray(mc.templateModelRules) ? mc.templateModelRules : []) {
    if (matchesModelRule(rule, modelId, templateId)) apply(rule.config)
  }
  apply(userModelRule?.config)
  return values
}

function resolveDefaultReasoningLevel(levels) {
  if (!levels.length) return ''
  if (levels.includes('max')) return 'max'
  const nonDisabled = levels.filter(level => level !== 'disabled')
  return (nonDisabled.length ? nonDisabled : levels)[(nonDisabled.length ? nonDisabled : levels).length - 1]
}

/**
 * Compute enabled ZCode models and their reasoningLevels from the user's
 * provider_config.json config and the host's builtin zcode-builtin.json config.
 * Mirrors the rules used by the built-in ListModels tool.
 */
export function computeSessionModels({ providerConfig, builtinConfig } = {}) {
  const pc = providerConfig && typeof providerConfig === 'object' ? providerConfig : {}
  const bc = builtinConfig && typeof builtinConfig === 'object' ? builtinConfig : {}

  const providerRules = Array.isArray(pc.providerConfigRules?.providerRules) ? pc.providerConfigRules.providerRules : []
  const providerById = new Map()
  for (const rule of providerRules) {
    const id = clean(rule?.providerId)
    if (id && !providerById.has(id)) providerById.set(id, rule)
  }
  const order = Array.isArray(pc.providerOrder) && pc.providerOrder.length
    ? pc.providerOrder.map(clean).filter(Boolean)
    : providerRules.map(r => clean(r?.providerId)).filter(Boolean)
  for (const rule of providerRules) {
    const id = clean(rule?.providerId)
    if (id && !order.includes(id)) order.push(id)
  }

  const templates = Array.isArray(bc.providerConfigRules?.templateRules) ? bc.providerConfigRules.templateRules : []
  const templateById = new Map(templates.map(t => [t.templateId, t]))

  const modelRules = [
    ...(Array.isArray(pc.modelConfigRules?.providerModelRules) ? pc.modelConfigRules.providerModelRules : []),
    ...(Array.isArray(pc.modelConfigRules?.manualProviderModelRules) ? pc.modelConfigRules.manualProviderModelRules : []),
  ].filter(rule => rule && typeof rule === 'object')

  const userRuleFor = (providerId, modelId) => {
    const exact = modelRules.find(rule => clean(rule.providerId) === providerId && clean(rule.modelId) === modelId)
    if (exact) return exact
    return modelRules.find(rule =>
      clean(rule.providerId) === providerId
      && !clean(rule.modelId)
      && matchesModelRule(rule, modelId, providerById.get(providerId)?.config?.templateId))
  }

  const models = []
  const seen = new Set()

  for (const providerId of order) {
    const providerRule = providerById.get(providerId)
    if (!providerRule) continue
    const pCfg = providerRule.config || {}
    const templateId = clean(providerRule.templateId || providerRule.config?.templateId)
    const template = templateById.get(templateId)
    const providerLabel = clean(providerRule.providerName)
      || clean(pCfg.providerName)
      || clean(template?.templateNameMap?.['zh-CN'])
      || clean(template?.templateName)
      || providerId

    const explicitRulesForProvider = modelRules.filter(rule => clean(rule.providerId) === providerId)
    const candidateIds = [
      ...(Array.isArray(pCfg.modelOrder) ? pCfg.modelOrder : []),
      ...(Array.isArray(pCfg.personalModelIds) ? pCfg.personalModelIds : []),
      ...(Array.isArray(pCfg.builtinModelIds) ? pCfg.builtinModelIds : []),
      ...explicitRulesForProvider.map(rule => rule.modelId),
    ].map(clean).filter(Boolean)

    for (const modelId of candidateIds) {
      const key = `${providerId}/${modelId}`
      if (seen.has(key)) continue
      seen.add(key)
      const userRule = userRuleFor(providerId, modelId)
      // Global builtin default is enabled: true; explicit enabled: false opts out.
      if (userRule?.config && userRule.config.enabled === false) continue

      const reasoningLevels = resolveReasoningLevels(bc.modelConfigRules, templateId, modelId, userRule)
      models.push({
        id: key,
        providerId,
        modelId,
        providerLabel,
        reasoningLevels,
        defaultReasoningLevel: resolveDefaultReasoningLevel(reasoningLevels),
      })
    }
  }

  const defaultModelSelection = pc.defaultModelSelection && typeof pc.defaultModelSelection === 'object'
    ? pc.defaultModelSelection
    : null
  return { models, defaultModelSelection }
}

async function readJsonIfExists(filePath) {
  try {
    return JSON.parse(await readFile(filePath, 'utf8'))
  } catch {
    return null
  }
}

async function findBuiltinCatalogPath(zcodeDir) {
  const runtimeRoot = path.join(zcodeDir, 'v2', 'runtime', 'provider')
  const candidates = []
  const walk = async (dir, depth) => {
    if (depth > 4) return
    let entries = []
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const full = path.join(dir, entry.name)
      if (entry.name.startsWith('endpoint-')) {
        const file = path.join(full, 'zcode-builtin.json')
        try {
          const st = await stat(file)
          candidates.push({ file, mtimeMs: st.mtimeMs })
        } catch {
          // ignore missing catalog in this endpoint dir
        }
      } else {
        await walk(full, depth + 1)
      }
    }
  }
  await walk(runtimeRoot, 1)
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs)
  return candidates[0]?.file || null
}

export async function listSessionModels({ zcodeDir, homeDir } = {}) {
  const home = homeDir || os.homedir()
  const base = clean(zcodeDir) || path.join(home, '.zcode')
  const providerConfigPath = path.join(base, 'v2', 'provider_config.json')
  const providerConfig = await readJsonIfExists(providerConfigPath)
  const catalogPath = await findBuiltinCatalogPath(base)
  const builtinConfig = catalogPath ? await readJsonIfExists(catalogPath) : null
  const result = computeSessionModels({
    providerConfig: providerConfig?.config || null,
    builtinConfig: builtinConfig?.config || null,
  })
  return {
    ...result,
    configFound: Boolean(providerConfig),
  }
}
