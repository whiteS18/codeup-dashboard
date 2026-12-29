import { isPlannedEndField, isPlannedStartField } from './workitem-meta.js'

export const PLANNED_START_FALLBACK_ID = '79'
export const PLANNED_END_FALLBACK_ID = '80'

export function customFieldValuesOf(item) {
  const fields = Array.isArray(item?.customFieldValues) ? item.customFieldValues : []
  return fields.filter(field => field && String(field.fieldId || field.id || '').trim())
}

export function resolveCustomFieldConfig(fields, fieldId, fieldName) {
  const list = Array.isArray(fields) ? fields : []
  const cleanId = String(fieldId ?? '').trim()
  const cleanName = String(fieldName ?? '').trim()
  return list.find(field => field && String(field.id ?? field.fieldId ?? '').trim() === cleanId)
    || (cleanName ? list.find(field => field && String(field.name ?? field.fieldName ?? '').trim() === cleanName) : null)
    || null
}

export function resolvePlannedFieldId(item, fields, matcher, fallbackId) {
  const itemField = customFieldValuesOf(item).find(field => matcher(field))
  if (itemField?.fieldId) return String(itemField.fieldId)
  const cfg = (Array.isArray(fields) ? fields : []).find(field => field && matcher(field))
  const cfgId = cfg?.id ?? cfg?.fieldId
  if (cfgId) return String(cfgId)
  return fallbackId
}

export function customFieldFormat(cfg, itemField, fieldId) {
  if (cfg?.format) return String(cfg.format).trim()
  if (itemField?.fieldFormat) return String(itemField.fieldFormat).trim()
  const pseudo = { fieldId, fieldName: itemField?.fieldName }
  if (isPlannedStartField(pseudo) || isPlannedEndField(pseudo)) return 'date'
  return 'string'
}

export function customFieldDisplayMap(item) {
  const map = {}
  for (const field of customFieldValuesOf(item)) {
    map[field.fieldId] = (Array.isArray(field.values) ? field.values : [])
      .map(value => String(value?.displayValue || value?.identifier || '').trim())
      .filter(Boolean)
  }
  return map
}

export function customFieldInitialValue(itemField, format) {
  const values = Array.isArray(itemField?.values) ? itemField.values : []
  const ids = values.map(value => String(value?.identifier || value?.displayValue || '').trim()).filter(Boolean)
  const displays = values.map(value => String(value?.displayValue || value?.identifier || '').trim()).filter(Boolean)
  if (format === 'multiList' || format === 'multiUser' || format === 'tag') return ids
  if (format === 'date') {
    const raw = displays[0] || ids[0] || ''
    const match = String(raw).match(/^(\d{4}-\d{2}-\d{2})/)
    return match ? match[1] : String(raw).slice(0, 10)
  }
  if (format === 'dateTime') {
    const raw = displays[0] || ids[0] || ''
    const match = String(raw).match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/)
    return match ? `${match[1]}T${match[2]}` : String(raw).slice(0, 16).replace(' ', 'T')
  }
  if (format === 'int' || format === 'float' || format === 'string' || format === 'text') {
    return displays[0] || ids[0] || ''
  }
  return ids[0] ?? displays[0] ?? ''
}

export function initialCustomValues(item, fields) {
  const out = {}
  for (const field of customFieldValuesOf(item)) {
    const cfg = resolveCustomFieldConfig(fields, field.fieldId, field.fieldName)
    out[field.fieldId] = customFieldInitialValue(field, customFieldFormat(cfg, field, field.fieldId))
  }
  const startId = resolvePlannedFieldId(item, fields, isPlannedStartField, PLANNED_START_FALLBACK_ID)
  const endId = resolvePlannedFieldId(item, fields, isPlannedEndField, PLANNED_END_FALLBACK_ID)
  if (!Object.hasOwn(out, startId)) out[startId] = ''
  if (!Object.hasOwn(out, endId)) out[endId] = ''
  return out
}

export function sameCustomFieldValue(left, right) {
  if (Array.isArray(left) || Array.isArray(right)) {
    const a = (Array.isArray(left) ? left : [left]).map(value => String(value ?? '')).sort()
    const b = (Array.isArray(right) ? right : [right]).map(value => String(value ?? '')).sort()
    return JSON.stringify(a) === JSON.stringify(b)
  }
  return String(left ?? '') === String(right ?? '')
}

export function sameCustomValues(left, right) {
  const keys = new Set([...Object.keys(left || {}), ...Object.keys(right || {})])
  for (const key of keys) {
    if (!sameCustomFieldValue(left?.[key], right?.[key])) return false
  }
  return true
}

export function customFieldApiValue(format, value, fieldId, plannedEndId) {
  if (Array.isArray(value)) return value.map(entry => String(entry).trim()).filter(Boolean)
  const text = String(value ?? '').trim()
  if (!text) return ''
  if (format === 'date') return String(fieldId) === String(plannedEndId) ? `${text} 23:59:59` : `${text} 00:00:00`
  if (format === 'dateTime') {
    const normalized = text.replace('T', ' ')
    return normalized.length === 16 ? `${normalized}:00` : normalized
  }
  return text
}

export function customFieldOptions(cfg, currentValues = [], displayValues = []) {
  const options = (Array.isArray(cfg?.options) ? cfg.options : [])
    .map((option) => {
      const value = String(option?.value ?? option?.id ?? '').trim()
      return {
        value,
        label: String(option?.displayValue || option?.value || option?.id || '').trim(),
      }
    })
    .filter(option => option.value)
  const known = new Set(options.map(option => option.value))
  const currents = Array.isArray(currentValues) ? currentValues : [currentValues]
  currents.forEach((current, index) => {
    const value = String(current ?? '').trim()
    if (!value || known.has(value)) return
    options.unshift({ value, label: String(displayValues?.[index] || value) })
    known.add(value)
  })
  return options
}

export function collectCustomFieldChanges(item, fields, currentValues = {}) {
  const initial = initialCustomValues(item, fields)
  const plannedEndId = resolvePlannedFieldId(item, fields, isPlannedEndField, PLANNED_END_FALLBACK_ID)
  const changes = {}
  for (const [fieldId, value] of Object.entries(currentValues || {})) {
    const key = String(fieldId)
    if (sameCustomFieldValue(initial[key], value)) continue
    const itemField = customFieldValuesOf(item).find(field => String(field.fieldId) === key) || null
    const cfg = resolveCustomFieldConfig(fields, key, itemField?.fieldName)
    const format = customFieldFormat(cfg, itemField, key)
    const apiValue = customFieldApiValue(format, value, key, plannedEndId)
    if (apiValue === '' || (Array.isArray(apiValue) && apiValue.length === 0)) continue
    changes[key] = apiValue
  }
  return changes
}
