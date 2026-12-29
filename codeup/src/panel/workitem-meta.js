export const STANDARD_META_LABELS = new Set(['负责人', '创建人', '参与人', '抄送', '工作项类型', '所属项目', '更新时间'])

export function fieldLabel(field) {
  return String(field?.fieldName || field?.fieldLabel || field?.name || field?.fieldId || field?.id || '').trim()
}

export function fieldDisplayValues(field) {
  const values = Array.isArray(field?.values) ? field.values : []
  const fromValues = values
    .map(value => (typeof value === 'string' ? value : (value?.displayValue || value?.identifier)))
    .filter(Boolean)
  if (fromValues.length > 0) return fromValues
  const fromDisplay = Array.isArray(field?.displayValues) ? field.displayValues.filter(Boolean) : []
  if (fromDisplay.length > 0) return fromDisplay
  return field?.displayValue ? [String(field.displayValue)] : []
}

export function isPlannedStartField(field) {
  const label = fieldLabel(field)
  return String(field?.fieldId || field?.id || '').trim() === '79' || /计划开始/.test(label)
}

export function isPlannedEndField(field) {
  const label = fieldLabel(field)
  return String(field?.fieldId || field?.id || '').trim() === '80' || /计划(完成|结束)/.test(label)
}

// Yunxiao date values carry day-boundary times ("2026-12-24 00:00:00" / "23:59:59").
// Planned dates only need the calendar day shown in the compact meta grid.
function formatPlannedDate(text) {
  const value = String(text || '').trim()
  const match = value.match(/^(\d{4}-\d{2}-\d{2})(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$/)
  return match ? match[1] : value
}

export function plannedMetaEntry(item, matcher, fallbackLabel) {
  const field = (Array.isArray(item?.customFieldValues) ? item.customFieldValues : [])
    .find(candidate => candidate && matcher(candidate))
  const label = field ? (fieldLabel(field) || fallbackLabel) : fallbackLabel
  const values = field ? fieldDisplayValues(field) : []
  return { label, value: values.length ? formatPlannedDate(values.join('、')) : '—' }
}

export function detailCustomFields(item) {
  const fields = Array.isArray(item?.customFieldValues) ? item.customFieldValues : []
  return fields.filter((field) => {
    if (!field) return false
    const label = fieldLabel(field)
    if (!label || STANDARD_META_LABELS.has(label) || isPlannedStartField(field) || isPlannedEndField(field)) return false
    return fieldDisplayValues(field).length > 0
  })
}

export function detailCustomFieldEntries(item) {
  return detailCustomFields(item).map(field => [fieldLabel(field), fieldDisplayValues(field).join('、')])
}

export function workItemMetaRows(item, formatTime) {
  const participants = (item.participants || []).map(person => person.name || person.id).filter(Boolean)
  const trackers = (item.trackers || []).map(person => person.name || person.id).filter(Boolean)
  const plannedStart = plannedMetaEntry(item, isPlannedStartField, '计划开始时间')
  const plannedEnd = plannedMetaEntry(item, isPlannedEndField, '计划完成时间')
  return [
    ['负责人', item.assignedTo?.name || '未分配'],
    ['创建人', item.creator?.name || ''],
    ['参与人', participants.join('、') || '—'],
    ['抄送', trackers.join('、') || '—'],
    ['工作项类型', item.workitemType?.name || item.categoryId || ''],
    ['所属项目', item.space?.name || ''],
    [plannedStart.label, plannedStart.value],
    [plannedEnd.label, plannedEnd.value],
    ['更新时间', formatTime(item.gmtModified)],
    ...detailCustomFieldEntries(item),
  ].filter(([, value]) => value !== '')
}
