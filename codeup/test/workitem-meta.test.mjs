import test from 'node:test'
import assert from 'node:assert/strict'
import { detailCustomFieldEntries, workItemMetaRows } from '../src/panel/workitem-meta.js'

const formatTime = value => (value ? String(value) : '')

test('workItemMetaRows shows planned dates near standard meta and strips day-boundary times', () => {
  const item = {
    assignedTo: { name: '陈晨' },
    workitemType: { name: '任务' },
    space: { name: 'PMO中心' },
    gmtModified: '2026-12-24 06:51:55',
    customFieldValues: [
      { fieldId: '79', fieldName: '计划开始时间', values: [{ identifier: '2026-12-24 00:00:00', displayValue: '2026-12-24 00:00:00' }] },
      { fieldId: '80', fieldName: '计划完成时间', values: [{ identifier: '2026-12-25 23:59:59', displayValue: '2026-12-25 23:59:59' }] },
      { fieldId: 'priority', fieldName: '优先级', values: [{ identifier: 'p1', displayValue: '中' }] },
    ],
  }
  const rows = workItemMetaRows(item, formatTime)
  assert.deepEqual(rows, [
    ['负责人', '陈晨'],
    ['创建人', ''],
    ['参与人', '—'],
    ['抄送', '—'],
    ['工作项类型', '任务'],
    ['所属项目', 'PMO中心'],
    ['计划开始时间', '2026-12-24'],
    ['计划完成时间', '2026-12-25'],
    ['更新时间', '2026-12-24 06:51:55'],
    ['优先级', '中'],
  ].filter(([, value]) => value !== ''))
  assert.deepEqual(detailCustomFieldEntries(item), [['优先级', '中']])
})

test('workItemMetaRows keeps planned date slots visible when Yunxiao omits empty values', () => {
  const rows = workItemMetaRows({ customFieldValues: [] }, formatTime)
  assert.ok(rows.some(([label, value]) => label === '计划开始时间' && value === '—'))
  assert.ok(rows.some(([label, value]) => label === '计划完成时间' && value === '—'))
})

test('planned fields match custom project field names without duplicating entries', () => {
  const item = {
    customFieldValues: [
      { fieldId: 'custom-start', fieldName: '计划开始日期', values: [{ identifier: '2026-12-20' }] },
      { fieldId: 'custom-end', fieldName: '计划结束时间', values: [{ identifier: '2026-12-31 23:59:59' }] },
    ],
  }
  const rows = workItemMetaRows(item, formatTime)
  assert.ok(rows.some(([label, value]) => label === '计划开始日期' && value === '2026-12-20'))
  assert.ok(rows.some(([label, value]) => label === '计划结束时间' && value === '2026-12-31'))
  assert.deepEqual(detailCustomFieldEntries(item), [])
})
