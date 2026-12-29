import test from 'node:test'
import assert from 'node:assert/strict'
import {
  collectCustomFieldChanges,
  customFieldOptions,
  initialCustomValues,
  resolveCustomFieldConfig,
  resolvePlannedFieldId,
} from '../src/panel/workitem-edit-fields.js'
import { detailCustomFields, isPlannedStartField } from '../src/panel/workitem-meta.js'

test('initialCustomValues derives edit values from meta customFieldValues', () => {
  const item = {
    customFieldValues: [
      { fieldId: '79', fieldName: '计划开始时间', fieldFormat: 'date', values: [{ identifier: '2026-12-24 00:00:00', displayValue: '2026-12-24 00:00:00' }] },
      { fieldId: '80', fieldName: '计划完成时间', fieldFormat: 'date', values: [{ identifier: '2026-12-25 23:59:59', displayValue: '2026-12-25 23:59:59' }] },
      { fieldId: 'priority', fieldName: '优先级', fieldFormat: 'list', values: [{ identifier: 'p1', displayValue: '中' }] },
      { fieldId: 'tags', fieldName: '标签', fieldFormat: 'multiList', values: [{ identifier: 't1', displayValue: 'A' }, { identifier: 't2', displayValue: 'B' }] },
      { fieldId: 'note', fieldName: '备注', fieldFormat: 'text', values: [{ identifier: 'raw', displayValue: '更好' }] },
    ],
  }
  assert.deepEqual(initialCustomValues(item, []), {
    79: '2026-12-24',
    80: '2026-12-25',
    priority: 'p1',
    tags: ['t1', 't2'],
    note: '更好',
  })
})

test('collectCustomFieldChanges only submits changed custom fields with API formats', () => {
  const item = {
    customFieldValues: [
      { fieldId: '79', fieldName: '计划开始时间', fieldFormat: 'date', values: [{ identifier: '2026-12-24 00:00:00', displayValue: '2026-12-24 00:00:00' }] },
      { fieldId: '80', fieldName: '计划完成时间', fieldFormat: 'date', values: [{ identifier: '2026-12-25 23:59:59', displayValue: '2026-12-25 23:59:59' }] },
      { fieldId: 'priority', fieldName: '优先级', fieldFormat: 'list', values: [{ identifier: 'p1', displayValue: '中' }] },
      { fieldId: 'tags', fieldName: '标签', fieldFormat: 'multiList', values: [{ identifier: 't1', displayValue: 'A' }] },
    ],
  }
  const fields = [
    { id: 'priority', name: '优先级', format: 'list', options: [{ id: 'p1', value: 'p1', displayValue: '中' }, { id: 'p2', value: 'p2', displayValue: '高' }] },
  ]
  const changes = collectCustomFieldChanges(item, fields, {
    79: '2026-12-24',
    80: '2026-12-26',
    priority: 'p2',
    tags: ['t2', 't1'],
  })
  assert.deepEqual(changes, {
    80: '2026-12-26 23:59:59',
    priority: 'p2',
    tags: ['t2', 't1'],
  })
  assert.deepEqual(collectCustomFieldChanges(item, fields, { 80: '' }), {})
})

test('customFieldOptions keeps current values that are absent from field config', () => {
  const options = customFieldOptions(
    { options: [{ id: 'o1', value: 'v1', displayValue: '选项一' }] },
    'legacy',
    ['旧选项'],
  )
  assert.deepEqual(options, [
    { value: 'legacy', label: '旧选项' },
    { value: 'v1', label: '选项一' },
  ])
})

test('planned field ids resolve from item fields, config, then fallback', () => {
  const item = { customFieldValues: [{ fieldId: 'c-start', fieldName: '计划开始日期', values: [] }] }
  assert.equal(resolvePlannedFieldId(item, [], isPlannedStartField, '79'), 'c-start')
  const fields = [{ id: 'cfg-start', name: '计划开始日期', format: 'date' }]
  assert.equal(resolvePlannedFieldId({ customFieldValues: [] }, fields, isPlannedStartField, '79'), 'cfg-start')
  assert.equal(resolvePlannedFieldId({ customFieldValues: [] }, [], isPlannedStartField, '79'), '79')
  assert.equal(resolveCustomFieldConfig(fields, '', '计划开始日期')?.id, 'cfg-start')
})

test('detailCustomFields keeps non-standard non-planned fields with values', () => {
  const item = {
    customFieldValues: [
      { fieldId: '79', fieldName: '计划开始时间', values: [{ identifier: '2026-12-24' }] },
      { fieldId: 'priority', fieldName: '优先级', values: [{ identifier: 'p1', displayValue: '中' }] },
      { fieldId: 'empty', fieldName: '空字段', values: [] },
      { fieldId: 'owner', fieldName: '负责人', values: [{ identifier: 'u1', displayValue: '陈晨' }] },
    ],
  }
  assert.deepEqual(detailCustomFields(item).map(field => field.fieldId), ['priority'])
})
