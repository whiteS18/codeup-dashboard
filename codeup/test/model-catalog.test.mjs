import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { computeSessionModels, listSessionModels } from '../src/model-catalog.js'

const builtinConfig = {
  providerConfigRules: {
    templateRules: [
      { templateId: 'kimi-code-cn', templateNameMap: { 'zh-CN': 'Kimi Code（国内）' }, config: {} },
    ],
  },
  modelConfigRules: {
    modelRules: [
      { modelMatch: '.*', config: { enabled: true, optionSpecs: { reasoningLevel: { values: ['disabled', 'enabled'] } } } },
      { modelMatch: 'k3\\.2-.*', config: { optionSpecs: { reasoningLevel: { values: ['low', 'high', 'max'] } } } },
    ],
    templateModelRules: [
      { templateId: 'custom-prov', modelMatch: 'deepseek.*', config: { optionSpecs: { reasoningLevel: { values: ['disabled', 'low', 'high', 'max'] } } } },
    ],
  },
}

const providerConfig = {
  providerOrder: ['kimi-code-cn', 'custom-prov'],
  providerConfigRules: {
    providerRules: [
      {
        providerId: 'kimi-code-cn',
        templateId: 'kimi-code-cn',
        config: { providerName: 'Kimi Code（国内）', modelOrder: ['k3.2-flash', 'k3.1-pro'] },
      },
      {
        providerId: 'custom-prov',
        templateId: 'custom-prov',
        config: { providerName: 'vercel', personalModelIds: ['deepseek/deepseek-v4.1-flash'] },
      },
    ],
  },
  modelConfigRules: {
    providerModelRules: [
      { providerId: 'kimi-code-cn', modelId: 'k3.2-flash', config: { enabled: true } },
      { providerId: 'kimi-code-cn', modelId: 'k3.1-pro', config: { enabled: false } },
      { providerId: 'custom-prov', modelId: 'deepseek/deepseek-v4.1-flash', config: { enabled: true } },
    ],
    manualProviderModelRules: [],
  },
}

test('computeSessionModels returns enabled models with merged reasoningLevels and default level', () => {
  const { models } = computeSessionModels({ providerConfig, builtinConfig })
  assert.equal(models.length, 2)
  assert.deepEqual(models[0], {
    id: 'kimi-code-cn/k3.2-flash',
    providerId: 'kimi-code-cn',
    modelId: 'k3.2-flash',
    providerLabel: 'Kimi Code（国内）',
    reasoningLevels: ['low', 'high', 'max'],
    defaultReasoningLevel: 'max',
  })
  assert.deepEqual(models[1], {
    id: 'custom-prov/deepseek/deepseek-v4.1-flash',
    providerId: 'custom-prov',
    modelId: 'deepseek/deepseek-v4.1-flash',
    providerLabel: 'vercel',
    reasoningLevels: ['disabled', 'low', 'high', 'max'],
    defaultReasoningLevel: 'max',
  })
})

test('listSessionModels reads provider_config.json and latest builtin catalog from zcodeDir', async () => {
  const zcodeDir = await mkdtemp(path.join(os.tmpdir(), 'codeup-model-catalog-'))
  const v2Dir = path.join(zcodeDir, 'v2')
  await mkdir(path.join(v2Dir, 'runtime', 'provider', 'windows-x86_64', '4.2.1', 'endpoint-abc'), { recursive: true })
  await writeFile(path.join(v2Dir, 'provider_config.json'), JSON.stringify({ config: providerConfig }), 'utf8')
  await writeFile(
    path.join(v2Dir, 'runtime', 'provider', 'windows-x86_64', '4.2.1', 'endpoint-abc', 'zcode-builtin.json'),
    JSON.stringify({ config: builtinConfig }),
    'utf8',
  )

  const result = await listSessionModels({ zcodeDir })
  assert.equal(result.configFound, true)
  assert.deepEqual(result.models.map(m => m.id), ['kimi-code-cn/k3.2-flash', 'custom-prov/deepseek/deepseek-v4.1-flash'])
  assert.deepEqual(result.models[0].reasoningLevels, ['low', 'high', 'max'])
})

test('listSessionModels handles missing config and missing builtin catalog without throwing', async () => {
  const emptyDir = await mkdtemp(path.join(os.tmpdir(), 'codeup-model-empty-'))
  const result = await listSessionModels({ zcodeDir: path.join(emptyDir, '.zcode') })
  assert.equal(result.configFound, false)
  assert.deepEqual(result.models, [])

  // provider_config.json present but builtin catalog missing -> still lists models, levels empty
  const dir2 = await mkdtemp(path.join(os.tmpdir(), 'codeup-model-partial-'))
  await mkdir(path.join(dir2, 'v2'), { recursive: true })
  await writeFile(path.join(dir2, 'v2', 'provider_config.json'), JSON.stringify({ config: providerConfig }), 'utf8')
  const partial = await listSessionModels({ zcodeDir: dir2 })
  assert.equal(partial.models.length, 2)
  assert.deepEqual(partial.models[0].reasoningLevels, [])
})
