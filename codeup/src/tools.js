import {
  CODE_RELATION_CATEGORIES,
  NOT_CONFIGURED_MESSAGE,
  WORKITEM_CATEGORIES,
} from './config.js'
import { openInSystemBrowser } from './open-url.js'
import { copyTextToClipboard } from './clipboard.js'
import { createTaskWorkflowService } from './task-workflow.js'
import { ensureSessionProject } from './agent-project.js'
import { listSessionModels } from './model-catalog.js'

const SCOPES = ['all', 'related', 'assigned', 'participant']
const PR_STATES = ['all', 'open', 'merged', 'closed']
const CATEGORY_LABELS = {
  codeupBranch: '分支',
  codeupCommit: '提交',
  codeupMergeRequest: '合并请求',
}

export class ToolError extends Error {
  constructor(code, message, details = {}) {
    super(message)
    this.name = 'ToolError'
    this.code = code
    this.details = details
  }
}

function text(value) {
  return typeof value === 'string' ? value.trim() : (value === undefined || value === null ? '' : String(value).trim())
}

function requireToken(config) {
  if (!config?.token) throw new ToolError('not-configured', NOT_CONFIGURED_MESSAGE)
  return config.token
}

function organizationArgs(config, args) {
  return {
    token: requireToken(config),
    organizationId: text(args.organizationId) || config.organizationId || '',
  }
}

function missingMessage(entries) {
  const missing = entries.filter(entry => !text(entry.value))
  if (missing.length === 0) return ''
  return missing.map(entry => `${entry.label}（${entry.param}）`).join('、')
}

function requireFields(entries, prefix = '缺少') {
  const missing = missingMessage(entries)
  if (missing) throw new ToolError('bad-request', `${prefix}：${missing}。请补充后再操作。`)
}

function validateEnum(value, allowed, { label, param, fallback }) {
  const raw = text(value) || fallback
  if (!allowed.includes(raw)) {
    throw new ToolError(
      'bad-request',
      `${label}取值无效（${param}=${raw}）：仅支持 ${allowed.join('、')}。`,
    )
  }
  return raw
}

function validatePositiveInt(value, { label, param, fallback, max }) {
  if (value === undefined || value === null || value === '') return fallback
  const number = Number(value)
  if (!Number.isInteger(number) || number < 1 || number > max) {
    throw new ToolError('bad-request', `${label}无效（${param}=${value}）：需要 1–${max} 之间的整数。`)
  }
  return number
}

function validateCategoryList(value) {
  const raw = text(value) || 'Req,Task,Bug'
  const parts = raw.split(',').map(item => item.trim()).filter(Boolean)
  if (parts.length === 0) {
    throw new ToolError('bad-request', '缺少：工作项类型（category）。')
  }
  const invalid = parts.filter(item => !WORKITEM_CATEGORIES.includes(item))
  if (invalid.length > 0) {
    throw new ToolError(
      'bad-request',
      `工作项类型无效（category）：${invalid.join('、')} 不在支持范围内，仅支持 ${WORKITEM_CATEGORIES.join('、')}。`,
    )
  }
  return parts.join(',')
}

function validateCodeRelations(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) {
    throw new ToolError('bad-request', '代码关联格式无效（codeRelations）：需要提供数组。')
  }
  const failures = []
  value.forEach((item, index) => {
    const position = `第 ${index + 1} 项`
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      failures.push(`${position}需要是对象`)
      return
    }
    const category = text(item.category)
    if (!category) {
      failures.push(`${position}缺少 关联类型（category）`)
      return
    }
    if (!CODE_RELATION_CATEGORIES.includes(category)) {
      failures.push(`${position}关联类型无效（category=${category}）：仅支持 ${CODE_RELATION_CATEGORIES.join('、')}`)
      return
    }
    const required = [{ label: '代码库', param: 'projectId', value: item.projectId }]
    if (category === 'codeupBranch') required.push({ label: '分支名', param: 'branchName', value: item.branchName })
    if (category === 'codeupCommit') required.push({ label: '提交 SHA', param: 'commitSha', value: item.commitSha })
    if (category === 'codeupMergeRequest') required.push({ label: '合并请求 ID', param: 'mergeRequestId', value: item.mergeRequestId })
    const missing = missingMessage(required)
    if (missing) failures.push(`${position}缺少 ${missing}`)
  })
  if (failures.length > 0) {
    throw new ToolError('bad-request', `代码关联校验失败：${failures.join('；')}。请补齐后再操作。`)
  }
  return value
}

function validateRelationIds(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) {
    throw new ToolError('bad-request', '关联记录 ID 格式无效（removeRelationIds）：需要提供数组。')
  }
  const ids = value.map(item => text(item))
  const invalidCount = ids.filter(id => !id).length
  if (invalidCount > 0) {
    throw new ToolError('bad-request', `关联记录 ID 无效（removeRelationIds）：有 ${invalidCount} 项为空。`)
  }
  return ids
}

async function linkRelations(api, config, args, workitemId, relations) {
  const results = []
  const errors = []
  for (let i = 0; i < relations.length; i += 1) {
    const relation = relations[i]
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
        url: text(relation.url),
      })
      results.push(result)
    } catch (error) {
      errors.push(`第 ${i + 1} 项（${CATEGORY_LABELS[text(relation.category)] || text(relation.category) || '未知类型'}）：${error.message}`)
    }
  }
  return { results, errors }
}

function jsonSchema(properties, required = []) {
  return {
    type: 'object',
    properties,
    ...(required.length ? { required } : {}),
  }
}

const organizationIdProperty = {
  type: 'string',
  description: '云效组织 ID；留空时使用当前账号最近使用的组织或插件配置的组织 ID。',
}

const codeRelationItemSchema = {
  type: 'object',
  description: '要关联到工作项的代码资源；需提交所属代码库及对应标识。',
  properties: {
    category: {
      type: 'string',
      enum: CODE_RELATION_CATEGORIES,
      description: '关联类型：codeupBranch（分支）、codeupCommit（提交）、codeupMergeRequest（合并请求）。',
    },
    projectId: { type: 'string', description: '代码库 ID 或完整路径（仓库标识）。' },
    branchName: { type: 'string', description: '分支名（category=codeupBranch 时必填）。' },
    commitSha: { type: 'string', description: '提交 SHA（category=codeupCommit 时必填）。' },
    mergeRequestId: { type: 'string', description: '合并请求局部 ID（category=codeupMergeRequest 时必填）。' },
    title: { type: 'string', description: '关联资源的标题说明（可选）。' },
    url: { type: 'string', description: '关联资源的直达链接（可选）。' },
    sourceBranch: { type: 'string', description: '合并请求源分支（可选）。' },
    targetBranch: { type: 'string', description: '合并请求目标分支（可选）。' },
  },
  required: ['category', 'projectId'],
}

export function createToolDefinitions(api) {
  const tools = [
    {
      name: 'codeup_get_account',
      title: '查看云效账号与配置状态',
      description: '查看当前云效账号信息、可访问的组织列表和配置状态。未配置令牌时返回明确的配置指引。',
      inputSchema: jsonSchema({}),
      async handler(_config, args) {
        const token = requireToken(_config)
        const ctx = await api.resolveContext({
          token,
          organizationId: text(args.organizationId) || _config.organizationId || '',
        })
        return {
          configured: true,
          user: ctx.user,
          organizations: ctx.organizations,
          selectedOrganizationId: ctx.selectedOrganizationId,
        }
      },
    },
    {
      name: 'codeup_list_projects',
      title: '查询云效项目列表',
      description: '分页查询当前云效组织下可访问的项目。创建工作项前可用它获取项目 ID（spaceId）。',
      inputSchema: jsonSchema({
        organizationId: organizationIdProperty,
        page: { type: 'integer', minimum: 1, description: '页码，从 1 开始，默认 1。' },
        pageSize: { type: 'integer', minimum: 1, maximum: 200, description: '每页条数，默认 100。' },
      }),
      async handler(config, args) {
        return api.listProjects({
          ...organizationArgs(config, args),
          page: validatePositiveInt(args.page, { label: '页码', param: 'page', fallback: 1, max: 10000 }),
          pageSize: validatePositiveInt(args.pageSize, { label: '分页大小', param: 'pageSize', fallback: 100, max: 200 }),
        })
      },
    },
    {
      name: 'codeup_list_work_items',
      title: '查询 Codeup 工作项',
      description: '按项目、范围（全部 / 我负责 / 我参与）和关键词查询云效项目协作工作项（需求、任务、缺陷）。',
      inputSchema: jsonSchema({
        organizationId: organizationIdProperty,
        projectId: { type: 'string', description: '项目 ID；默认 all（扫描组织内全部项目）。' },
        scope: { type: 'string', enum: SCOPES, description: '范围：related（与我有关：我负责或我参与的并集，默认）、all（全部工作项，不限负责人/参与人）、assigned（我负责）、participant（我参与）。' },
        keyword: { type: 'string', description: '按标题或编号过滤的关键词（可选）。' },
        category: { type: 'string', description: '工作项类型，逗号分隔，默认 Req,Task,Bug。可选 Req、Risk、Bug、Task、Request、Topic。' },
        pageSize: { type: 'integer', minimum: 1, maximum: 200, description: '每页条数，默认 20。' },
        cursor: { type: ['object', 'null'], description: '上一页返回的 nextCursor；首次查询不传或传 null。' },
      }),
      async handler(config, args) {
        const scope = validateEnum(args.scope, SCOPES, { label: '工作项范围', param: 'scope', fallback: 'related' })
        const category = validateCategoryList(args.category)
        const pageSize = validatePositiveInt(args.pageSize, { label: '分页大小', param: 'pageSize', fallback: 20, max: 200 })
        const result = await api.load({
          ...organizationArgs(config, args),
          projectId: text(args.projectId) || 'all',
          scope,
          keyword: text(args.keyword),
          pageSize,
          cursor: args.cursor && typeof args.cursor === 'object' ? args.cursor : null,
        })
        return result
      },
    },
    {
      name: 'codeup_get_work_item',
      title: '获取工作项详情',
      description: '获取单个云效工作项的完整描述、状态、负责人、参与人、标签和自定义字段。',
      inputSchema: jsonSchema({
        workitemId: { type: 'string', description: '工作项唯一标识。' },
        organizationId: organizationIdProperty,
      }, ['workitemId']),
      async handler(config, args) {
        requireFields([{ label: '工作项', param: 'workitemId', value: args.workitemId }])
        const { token, organizationId } = organizationArgs(config, args)
        return api.detail({ token, organizationId, issueId: text(args.workitemId) })
      },
    },
    {
      name: 'codeup_create_work_item',
      title: '创建工作项',
      description: '创建云效工作项（需求 / 任务 / 缺陷）。网络接口本身不支持在创建时直接写入仓库关联；可在创建后通过 codeRelations 关联该仓库的分支、提交或合并请求，或把仓库地址写入项目的自定义文本字段。',
      inputSchema: jsonSchema({
        organizationId: organizationIdProperty,
        spaceId: { type: 'string', description: '项目 ID（spaceId）。' },
        workitemTypeId: { type: 'string', description: '工作项类型 ID；可用 codeup_list_workitem_types 查询。' },
        subject: { type: 'string', description: '工作项标题。' },
        description: { type: 'string', description: '工作项描述（可选）。' },
        formatType: { type: 'string', enum: ['MARKDOWN', 'RICHTEXT'], description: '描述格式，默认 MARKDOWN。' },
        assignedTo: { type: 'string', description: '负责人用户 ID（可选，默认当前用户）。' },
        participants: { type: 'array', items: { type: 'string' }, description: '参与人用户 ID 列表（可选）。' },
        trackers: { type: 'array', items: { type: 'string' }, description: '抄送人用户 ID 列表（可选）。' },
        labels: { type: 'array', items: { type: 'string' }, description: '标签 ID 列表（可选）。' },
        sprint: { type: 'string', description: '迭代 ID（可选）。' },
        parentId: { type: 'string', description: '父工作项 ID（可选）。' },
        customFieldValues: {
          type: 'object',
          additionalProperties: true,
          description: '自定义字段映射 { fieldId: value }（可选）；多值字段支持数组。',
        },
        codeRelations: { type: 'array', items: codeRelationItemSchema, description: '创建后要关联的代码资源列表（可选）。' },
      }, ['spaceId', 'workitemTypeId', 'subject']),
      async handler(config, args) {
        const codeRelations = validateCodeRelations(args.codeRelations)
        const created = await api.createWorkitem({
          ...organizationArgs(config, args),
          spaceId: text(args.spaceId),
          subject: text(args.subject),
          workitemTypeId: text(args.workitemTypeId),
          description: text(args.description),
          formatType: text(args.formatType) || 'MARKDOWN',
          assignedTo: text(args.assignedTo),
          participants: args.participants,
          trackers: args.trackers,
          labels: args.labels,
          sprint: text(args.sprint),
          parentId: text(args.parentId),
          customFieldValues: args.customFieldValues,
        })
        if (codeRelations.length === 0) return { created }
        const linked = await linkRelations(api, config, args, created.id, codeRelations)
        if (linked.errors.length > 0) {
          return {
            created,
            codeRelations: linked.results,
            relationErrors: linked.errors,
            warning: `工作项已创建，但部分代码关联失败：${linked.errors.join('；')}`,
          }
        }
        return { created, codeRelations: linked.results }
      },
    },
    {
      name: 'codeup_update_work_item',
      title: '修改工作项',
      description: '修改云效工作项的标题、描述、状态、负责人、优先级、自定义字段（对应 DSH 提示词中的 update_work_item：把状态流转为「开发中」时，status 传状态 ID，先用 codeup_get_workitem_workflow 查询「开发中」对应的状态 ID），并可同时追加或解除代码资源关联（分支 / 提交 / 合并请求）。',
      inputSchema: jsonSchema({
        workitemId: { type: 'string', description: '工作项唯一标识。' },
        organizationId: organizationIdProperty,
        subject: { type: 'string', description: '新的标题（可选）。' },
        description: { type: 'string', description: '新的描述（可选）。' },
        formatType: { type: 'string', enum: ['MARKDOWN', 'RICHTEXT'], description: '描述格式（修改描述时可选，默认保持 MARKDOWN）。' },
        status: { type: 'string', description: '新的状态 ID；可用 codeup_get_workitem_workflow 查询。' },
        assignedTo: { type: 'string', description: '新的负责人用户 ID。' },
        verifier: { type: 'string', description: '新的验收人用户 ID。' },
        priority: { type: 'string', description: '新的优先级 ID。' },
        parentId: { type: 'string', description: '父工作项 ID。' },
        sprint: { type: 'string', description: '迭代 ID。' },
        labels: { type: 'array', items: { type: 'string' }, description: '标签 ID 列表。' },
        participants: { type: 'array', items: { type: 'string' }, description: '参与人用户 ID 列表。' },
        trackers: { type: 'array', items: { type: 'string' }, description: '抄送人用户 ID 列表。' },
        customFieldValues: {
          type: 'object',
          additionalProperties: true,
          description: '自定义字段映射 { fieldId: value }；将扁平合并到更新请求中。',
        },
        fields: {
          type: 'object',
          additionalProperties: true,
          description: '直接传给 UpdateWorkitem 的字段映射 { fieldId: value }（可选）。',
        },
        codeRelations: { type: 'array', items: codeRelationItemSchema, description: '要追加的代码资源关联（可选）。' },
        removeRelationIds: {
          type: 'array',
          items: { type: 'string' },
          description: '要解除的外部资源关联记录 ID（relationRecordId）列表（可选）。',
        },
      }, ['workitemId']),
      async handler(config, args) {
        requireFields([{ label: '工作项', param: 'workitemId', value: args.workitemId }])
        const codeRelations = validateCodeRelations(args.codeRelations)
        const removeRelationIds = validateRelationIds(args.removeRelationIds)
        const fields = {}
        const directKeys = ['subject', 'description', 'formatType', 'status', 'assignedTo', 'priority', 'parentId', 'sprint', 'labels', 'participants', 'trackers', 'verifier']
        for (const key of directKeys) {
          const value = args[key]
          if (value === undefined || value === null) continue
          // 允许显式清空描述；其余字段空字符串视为未提交。
          if (value === '' && key !== 'description') continue
          fields[key] = value
        }
        if (args.fields && typeof args.fields === 'object' && !Array.isArray(args.fields)) {
          Object.assign(fields, args.fields)
        }
        if (args.customFieldValues && typeof args.customFieldValues === 'object' && !Array.isArray(args.customFieldValues)) {
          fields.customFieldValues = { ...(fields.customFieldValues || {}), ...args.customFieldValues }
        }
        if (Object.prototype.hasOwnProperty.call(fields, 'description') && !fields.formatType) {
          // 工具侧统一按 Markdown 文本提交描述，避免服务端按 RICHTEXT 解析。
          fields.formatType = 'MARKDOWN'
        }
        const hasFields = Object.keys(fields).length > 0
        if (!hasFields && codeRelations.length === 0 && removeRelationIds.length === 0) {
          throw new ToolError('bad-request', '缺少：要更新的内容。请至少提供一个字段（标题、描述、状态、负责人等）或一个代码关联操作。')
        }
        const workitemId = text(args.workitemId)
        const result = { workitemId }
        if (hasFields) {
          result.updated = await api.updateWorkitem({
            ...organizationArgs(config, args),
            workitemId,
            fields,
          })
        }
        if (codeRelations.length > 0) {
          const linked = await linkRelations(api, config, args, workitemId, codeRelations)
          result.codeRelations = linked.results
          if (linked.errors.length > 0) {
            result.relationErrors = linked.errors
            result.warning = `工作项更新已提交，但部分代码关联失败：${linked.errors.join('；')}`
          }
        }
        if (removeRelationIds.length > 0) {
          const removed = []
          const unlinkErrors = []
          for (const relationRecordId of removeRelationIds) {
            try {
              removed.push(await api.unlinkCodeRelation({
                ...organizationArgs(config, args),
                workitemId,
                relationRecordId,
              }))
            } catch (error) {
              unlinkErrors.push(`${relationRecordId}：${error.message}`)
            }
          }
          result.removedRelations = removed
          if (unlinkErrors.length > 0) {
            result.unlinkErrors = unlinkErrors
            result.warning = [result.warning, `部分代码关联解除失败：${unlinkErrors.join('；')}`].filter(Boolean).join(' ')
          }
        }
        try {
          result.item = await api.detail({
            ...organizationArgs(config, args),
            issueId: workitemId,
          })
        } catch {
          // 更新本身已成功；详情刷新失败不影响结果返回。
        }
        return result
      },
    },
    {
      name: 'codeup_list_workitem_types',
      title: '查询工作项类型',
      description: '查询指定项目下的工作项类型（需求 / 任务 / 缺陷等），创建工作项时需要其中的 workitemTypeId。',
      inputSchema: jsonSchema({
        spaceId: { type: 'string', description: '项目 ID（spaceId）。' },
        category: { type: 'string', description: '工作项大类：Task（默认）、Req、Bug、Risk、Request、Topic。' },
        organizationId: organizationIdProperty,
      }, ['spaceId']),
      async handler(config, args) {
        requireFields([{ label: '项目', param: 'spaceId', value: args.spaceId }])
        return api.workitemTypes({
          ...organizationArgs(config, args),
          spaceId: text(args.spaceId),
          category: text(args.category) || 'Task',
        })
      },
    },
    {
      name: 'codeup_get_workitem_fields',
      title: '查询工作项字段配置',
      description: '查询指定项目与工作项类型的字段配置，用于获取自定义字段 ID（fieldId）及可选值。',
      inputSchema: jsonSchema({
        spaceId: { type: 'string', description: '项目 ID（spaceId）。' },
        workitemTypeId: { type: 'string', description: '工作项类型 ID。' },
        organizationId: organizationIdProperty,
      }, ['spaceId', 'workitemTypeId']),
      async handler(config, args) {
        requireFields([
          { label: '项目', param: 'spaceId', value: args.spaceId },
          { label: '工作项类型', param: 'workitemTypeId', value: args.workitemTypeId },
        ])
        return api.workitemTypeFields({
          ...organizationArgs(config, args),
          spaceId: text(args.spaceId),
          workitemTypeId: text(args.workitemTypeId),
        })
      },
    },
    {
      name: 'codeup_get_workitem_workflow',
      title: '查询工作项状态列表',
      description: '查询指定项目与工作项类型的工作流状态列表，修改工作项状态时需要其中的状态 ID。',
      inputSchema: jsonSchema({
        spaceId: { type: 'string', description: '项目 ID（spaceId）。' },
        workitemTypeId: { type: 'string', description: '工作项类型 ID。' },
        organizationId: organizationIdProperty,
      }, ['spaceId', 'workitemTypeId']),
      async handler(config, args) {
        requireFields([
          { label: '项目', param: 'spaceId', value: args.spaceId },
          { label: '工作项类型', param: 'workitemTypeId', value: args.workitemTypeId },
        ])
        return api.workitemWorkflow({
          ...organizationArgs(config, args),
          spaceId: text(args.spaceId),
          workitemTypeId: text(args.workitemTypeId),
        })
      },
    },
    {
      name: 'codeup_list_work_item_code_relations',
      title: '查询工作项关联代码资源',
      description: '查询工作项已关联的外部代码资源（分支、提交、合并请求），返回关联记录 ID 和所属代码库信息。',
      inputSchema: jsonSchema({
        workitemId: { type: 'string', description: '工作项唯一标识。' },
        categories: {
          type: 'array',
          items: { type: 'string', enum: ['codeupBranch', 'codeupCommit', 'codeupMergeRequest', 'ChangeRequest'] },
          description: '要查询的关联类型（可选，默认分支、提交、合并请求）。',
        },
        organizationId: organizationIdProperty,
      }, ['workitemId']),
      async handler(config, args) {
        requireFields([{ label: '工作项', param: 'workitemId', value: args.workitemId }])
        const result = await api.listCodeRelations({
          ...organizationArgs(config, args),
          workitemId: text(args.workitemId),
          categories: args.categories,
        })
        const repositoryCache = new Map()
        for (const record of result.records) {
          if (!record.projectId) continue
          if (!repositoryCache.has(record.projectId)) {
            try {
              const repoResult = await api.repository({
                ...organizationArgs(config, args),
                repositoryId: record.projectId,
              })
              repositoryCache.set(record.projectId, repoResult.repository)
            } catch {
              repositoryCache.set(record.projectId, null)
            }
          }
          const repository = repositoryCache.get(record.projectId)
          if (repository) {
            record.repository = {
              id: repository.id,
              name: repository.name,
              fullName: repository.fullName,
              webUrl: repository.webUrl,
            }
          }
        }
        const unresolved = result.records.filter(record => record.projectId && !record.repository)
        if (unresolved.length > 0) {
          try {
            const ctx = await api.resolveContext(organizationArgs(config, args))
            if (ctx.selectedOrganizationId) {
              const repoResult = await api.repositories({
                token: requireToken(config),
                organizationId: ctx.selectedOrganizationId,
                issueId: text(args.workitemId),
              })
              const repositories = Array.isArray(repoResult.repositories) ? repoResult.repositories : []
              for (const record of unresolved) {
                const projectId = text(record.projectId)
                const shortName = projectId.split('/').filter(Boolean).pop() || projectId
                const repository = repositories.find((candidate) => {
                  const id = text(candidate?.id)
                  const fullName = text(candidate?.fullName || candidate?.pathWithNamespace)
                  const name = text(candidate?.name)
                  return (id && id === projectId)
                    || (fullName && (fullName === projectId || projectId.endsWith(`/${fullName}`) || fullName.endsWith(`/${projectId}`)))
                    || (name && (name === shortName || name === projectId))
                })
                if (!repository) continue
                record.repository = {
                  id: repository.id,
                  name: repository.name,
                  fullName: repository.fullName,
                  webUrl: repository.webUrl,
                }
              }
            }
          } catch {
            // 仓库名称解析失败不影响关联记录本身返回。
          }
        }
        return result
      },
    },
    {
      name: 'codeup_link_work_item_code',
      title: '关联工作项与代码资源',
      description: '给工作项关联一个代码资源（分支 / 提交 / 合并请求），从而把工作项与该资源所属的代码库关联起来。注意：云效 v5 接口不支持直接关联“仓库”资源类型，请通过分支、提交或合并请求关联。',
      inputSchema: jsonSchema({
        workitemId: { type: 'string', description: '工作项唯一标识。' },
        category: { type: 'string', enum: CODE_RELATION_CATEGORIES, description: '关联类型。' },
        projectId: { type: 'string', description: '代码库 ID 或完整路径。' },
        branchName: { type: 'string', description: '分支名（codeupBranch 必填）。' },
        commitSha: { type: 'string', description: '提交 SHA（codeupCommit 必填）。' },
        mergeRequestId: { type: 'string', description: '合并请求局部 ID（codeupMergeRequest 必填）。' },
        sourceBranch: { type: 'string', description: '合并请求源分支（可选）。' },
        targetBranch: { type: 'string', description: '合并请求目标分支（可选）。' },
        title: { type: 'string', description: '标题说明（可选）。' },
        url: { type: 'string', description: '直达链接（可选）。' },
        organizationId: organizationIdProperty,
      }, ['workitemId', 'category', 'projectId']),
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
          url: text(args.url),
        })
      },
    },
    {
      name: 'codeup_unlink_work_item_code',
      title: '解除工作项代码关联',
      description: '按关联记录 ID 解除工作项与某个代码资源（分支 / 提交 / 合并请求）的关联。',
      inputSchema: jsonSchema({
        workitemId: { type: 'string', description: '工作项唯一标识。' },
        relationRecordId: { type: 'string', description: '关联记录 ID（relationRecordId）。' },
        organizationId: organizationIdProperty,
      }, ['workitemId', 'relationRecordId']),
      async handler(config, args) {
        return api.unlinkCodeRelation({
          ...organizationArgs(config, args),
          workitemId: text(args.workitemId),
          relationRecordId: text(args.relationRecordId),
        })
      },
    },
    {
      name: 'codeup_get_work_item_repositories',
      title: '查询工作项关联仓库',
      description: '根据工作项的代码关联（分支 / 提交 / 合并请求）与名称包含“仓库 / 代码库”的自定义字段，反查并返回关联的代码库列表。',
      inputSchema: jsonSchema({
        workitemId: { type: 'string', description: '工作项唯一标识。' },
        organizationId: organizationIdProperty,
      }, ['workitemId']),
      async handler(config, args) {
        requireFields([{ label: '工作项', param: 'workitemId', value: args.workitemId }])
        const ctx = await api.resolveContext(organizationArgs(config, args))
        if (!ctx.selectedOrganizationId) {
          throw new ToolError('bad-request', '当前账号没有可用的云效组织，无法查询关联仓库。')
        }
        const result = await api.repositories({
          token: requireToken(config),
          organizationId: ctx.selectedOrganizationId,
          issueId: text(args.workitemId),
        })
        return {
          organizationId: ctx.selectedOrganizationId,
          workitemId: text(args.workitemId),
          user: result.user,
          repositories: result.repositories,
          note: '关联仓库由代码关联记录与自定义字段推导得到；云效 v5 接口没有“仓库”类型的直接外部关联。',
        }
      },
    },
    {
      name: 'codeup_list_repositories',
      title: '查询代码库列表',
      description: '分页查询当前云效组织下的代码库，支持关键词搜索。',
      inputSchema: jsonSchema({
        organizationId: organizationIdProperty,
        search: { type: 'string', description: '按代码库名称或路径搜索的关键词（可选）。' },
        page: { type: 'integer', minimum: 1, description: '页码，从 1 开始，默认 1。' },
        pageSize: { type: 'integer', minimum: 1, maximum: 100, description: '每页条数，默认 20。' },
      }),
      async handler(config, args) {
        return api.listRepositories({
          ...organizationArgs(config, args),
          search: text(args.search),
          page: validatePositiveInt(args.page, { label: '页码', param: 'page', fallback: 1, max: 10000 }),
          pageSize: validatePositiveInt(args.pageSize, { label: '分页大小', param: 'pageSize', fallback: 20, max: 100 }),
        })
      },
    },
    {
      name: 'codeup_list_project_members',
      title: '查询项目成员列表',
      description: '查询指定云效项目的成员列表，用于新建/编辑工作项时选择负责人、参与人和抄送人。',
      inputSchema: jsonSchema({
        spaceId: { type: 'string', description: '项目 ID（spaceId）。' },
        name: { type: 'string', description: '按成员姓名过滤的关键词（可选）。' },
        roleId: { type: 'string', description: '按项目角色 ID 过滤（可选，如 project.admin）。' },
        organizationId: organizationIdProperty,
      }, ['spaceId']),
      async handler(config, args) {
        requireFields([{ label: '项目', param: 'spaceId', value: args.spaceId }])
        return api.listProjectMembers({
          ...organizationArgs(config, args),
          spaceId: text(args.spaceId),
          name: text(args.name),
          roleId: text(args.roleId),
        })
      },
    },
    {
      name: 'codeup_copy_text',
      title: '复制文本到系统剪贴板',
      description: '把文本写入操作系统剪贴板（用于面板在受限沙箱下复制克隆地址、工作项地址或提示词）。',
      inputSchema: jsonSchema({
        text: { type: 'string', description: '要复制的文本。' },
      }, ['text']),
      async handler(_config, args) {
        const value = typeof args.text === 'string' ? args.text : String(args.text ?? '')
        if (!value.trim()) {
          throw new ToolError('bad-request', '缺少：要复制的文本（text）。')
        }
        try {
          const result = await copyTextToClipboard(value)
          return { ...result, length: value.length }
        } catch (error) {
          throw new ToolError('copy-failed', `复制到系统剪贴板失败：${error?.message || '未知原因'}`)
        }
      },
    },
    {
      name: 'codeup_open_external',
      title: '在系统默认浏览器中打开云效链接',
      description: '在系统默认浏览器（非 ZCode 内置浏览器）中打开云效链接，仅允许 https://devops.aliyun.com 与 https://codeup.aliyun.com。',
      inputSchema: jsonSchema({
        url: { type: 'string', description: '要打开的云效链接（devops.aliyun.com 或 codeup.aliyun.com）。' },
      }, ['url']),
      async handler(_config, args) {
        const raw = text(args.url)
        requireFields([{ label: '链接地址', param: 'url', value: raw }])
        let parsed
        try {
          parsed = new URL(raw)
        } catch {
          throw new ToolError('bad-request', `链接地址无效（url=${raw}）：需要完整的 https 地址。`)
        }
        const host = parsed.hostname.toLowerCase()
        if (parsed.protocol !== 'https:' || !['devops.aliyun.com', 'codeup.aliyun.com'].includes(host)) {
          throw new ToolError('bad-request', `仅支持在系统浏览器打开云效链接（devops.aliyun.com、codeup.aliyun.com）：当前地址 ${parsed.origin} 不在允许范围内。`)
        }
        const result = openInSystemBrowser(parsed.toString())
        return { ok: true, url: parsed.toString(), platform: process.platform, ...result }
      },
    },
    {
      name: 'codeup_list_branches',
      title: '查询代码库分支列表',
      description: '查询指定代码库的分支列表，用于在关联工作项代码资源时选择已有分支。',
      inputSchema: jsonSchema({
        repositoryId: { type: 'string', description: '代码库 ID 或完整路径。' },
        organizationId: organizationIdProperty,
        search: { type: 'string', description: '按分支名搜索的关键词（可选）。' },
        page: { type: 'integer', minimum: 1, description: '页码，默认 1。' },
        pageSize: { type: 'integer', minimum: 1, maximum: 100, description: '每页条数，默认 100。' },
        sort: { type: 'string', enum: ['name_asc', 'updated_asc', 'updated_desc'], description: '排序：name_asc（名称升序）、updated_asc、updated_desc。' },
      }, ['repositoryId']),
      async handler(config, args) {
        requireFields([{ label: '代码库', param: 'repositoryId', value: args.repositoryId }])
        const ctx = await api.resolveContext(organizationArgs(config, args))
        if (!ctx.selectedOrganizationId) {
          throw new ToolError('bad-request', '当前账号没有可用的云效组织，无法查询分支列表。')
        }
        return api.listBranches({
          token: requireToken(config),
          organizationId: ctx.selectedOrganizationId,
          repositoryId: text(args.repositoryId),
          search: text(args.search),
          page: validatePositiveInt(args.page, { label: '页码', param: 'page', fallback: 1, max: 10000 }),
          pageSize: validatePositiveInt(args.pageSize, { label: '分页大小', param: 'pageSize', fallback: 100, max: 100 }),
          sort: validateEnum(args.sort, ['name_asc', 'updated_asc', 'updated_desc'], { label: '分支排序', param: 'sort', fallback: 'name_asc' }),
        })
      },
    },
    {
      name: 'codeup_get_repository',
      title: '查询代码库详情',
      description: '按代码库 ID 或完整路径（例如 org/group/repo）查询单个代码库详情、克隆地址和默认分支。',
      inputSchema: jsonSchema({
        repositoryId: { type: 'string', description: '代码库 ID 或完整路径。' },
        organizationId: organizationIdProperty,
      }, ['repositoryId']),
      async handler(config, args) {
        requireFields([{ label: '代码库', param: 'repositoryId', value: args.repositoryId }])
        const ctx = await api.resolveContext(organizationArgs(config, args))
        if (!ctx.selectedOrganizationId) {
          throw new ToolError('bad-request', '当前账号没有可用的云效组织，无法查询代码库。')
        }
        return api.repository({
          token: requireToken(config),
          organizationId: ctx.selectedOrganizationId,
          repositoryId: text(args.repositoryId),
        })
      },
    },
    {
      name: 'codeup_list_merge_requests',
      title: '查询合并请求列表',
      description: '分页查询代码库合并请求，支持按代码库、状态与关键词筛选。',
      inputSchema: jsonSchema({
        organizationId: organizationIdProperty,
        repositoryId: { type: 'string', description: '代码库 ID 或路径；默认 all（全部代码库）。' },
        state: { type: 'string', enum: PR_STATES, description: '状态：all、open、merged、closed，默认 all。' },
        search: { type: 'string', description: '标题关键词（可选）。' },
        page: { type: 'integer', minimum: 1, description: '页码，默认 1。' },
        pageSize: { type: 'integer', minimum: 1, maximum: 100, description: '每页条数，默认 20。' },
      }),
      async handler(config, args) {
        return api.listPullRequests({
          ...organizationArgs(config, args),
          repositoryId: text(args.repositoryId) || 'all',
          state: validateEnum(args.state, PR_STATES, { label: '合并请求状态', param: 'state', fallback: 'all' }),
          search: text(args.search),
          page: validatePositiveInt(args.page, { label: '页码', param: 'page', fallback: 1, max: 10000 }),
          pageSize: validatePositiveInt(args.pageSize, { label: '分页大小', param: 'pageSize', fallback: 20, max: 100 }),
        })
      },
    },
    {
      name: 'codeup_get_merge_request',
      title: '获取合并请求详情',
      description: '获取单个合并请求详情。可传 pullRequestId（格式 “代码库ID#局部ID”），或分别传 repositoryId 与 localId。',
      inputSchema: jsonSchema({
        pullRequestId: { type: 'string', description: '合并请求标识，格式为 “代码库ID#局部ID”。' },
        repositoryId: { type: 'string', description: '代码库 ID（与 localId 搭配使用）。' },
        localId: { type: 'string', description: '合并请求局部 ID（与 repositoryId 搭配使用）。' },
        organizationId: organizationIdProperty,
      }),
      async handler(config, args) {
        const pullRequestId = text(args.pullRequestId)
          || (text(args.repositoryId) && text(args.localId) ? `${text(args.repositoryId)}#${text(args.localId)}` : '')
        requireFields([{ label: '合并请求标识（pullRequestId 或 repositoryId + localId）', param: 'pullRequestId', value: pullRequestId }])
        const ctx = await api.resolveContext(organizationArgs(config, args))
        if (!ctx.selectedOrganizationId) {
          throw new ToolError('bad-request', '当前账号没有可用的云效组织，无法查询合并请求。')
        }
        return api.pullRequestDetail({
          token: requireToken(config),
          organizationId: ctx.selectedOrganizationId,
          pullRequestId,
        })
      },
    },
    {
      name: 'codeup_create_merge_request',
      title: '创建合并请求',
      description: '创建代码库合并请求，并可通过 workItemIds 把工作项关联到该合并请求（从而关联到代码库）。',
      inputSchema: jsonSchema({
        repositoryId: { type: 'string', description: '代码库 ID 或完整路径。' },
        title: { type: 'string', description: '合并请求标题。' },
        sourceBranch: { type: 'string', description: '源分支名。' },
        targetBranch: { type: 'string', description: '目标分支名。' },
        description: { type: 'string', description: '合并请求描述（可选）。' },
        sourceProjectId: { type: 'string', description: '源代码库 ID（可选，默认取 repositoryId 对应仓库）。' },
        targetProjectId: { type: 'string', description: '目标代码库 ID（可选，默认取 repositoryId 对应仓库）。' },
        reviewerUserIds: { type: 'array', items: { type: 'string' }, description: '评审人用户 ID 列表（可选）。' },
        workItemIds: { type: 'string', description: '关联工作项 ID 列表，逗号分隔字符串（可选）。' },
        triggerAIReviewRun: { type: 'boolean', description: '是否触发 AI 评审，默认 false。' },
        organizationId: organizationIdProperty,
      }, ['repositoryId', 'title', 'sourceBranch', 'targetBranch']),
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
          triggerAIReviewRun: Boolean(args.triggerAIReviewRun),
        })
      },
    },
  ]
  const taskWorkflowProps = {
    workitemId: { type: 'string', description: '工作项唯一标识。' },
    workflowId: { type: 'string', description: '指定派工单 ID（可选；默认按工作项编号生成，主 Agent 重复渲染同一切片时可传同一 workflowId 复用派工单）。' },
    status: { type: 'string', enum: ['待派发', '研发中', '待质量评审', '整改中', '已阻塞'], description: '提示词与派工单目标状态（可选；slice 首次 prompt_render 默认落为「研发中」，提交评审报告时 review_submit 也会自动从研发中推进到待质量评审）。' },
    blockedBy: { type: 'array', items: { type: 'string' }, description: 'integration slice 依赖的 sliceId 列表（可选）。' },
    organizationId: organizationIdProperty,
    kind: { type: 'string', enum: ['task-start', 'task-continue', 'task-auto'], description: '任务提示词类型；task-auto 按工作项状态阶段自动判断。' },
    variant: { type: 'string', enum: ['dsh', 'core', 'bot'], description: '规范变体：dsh=独立只读 subagent 评审，core=会话内 /code-review，bot=独立 bot 评审。' },
    mode: { type: 'string', enum: ['direct', 'integration'], description: '施工模式：direct 单任务 worktree，integration 多切片协同。' },
    baseBranch: { type: 'string', description: '基线分支（如 origin/master），留空使用派工单或默认 origin/master。' },
    worktreeBranch: { type: 'string', description: '任务工作分支名；留空按默认规则生成，传空字符串则不建 worktree。' },
    workspacePath: { type: 'string', description: '已存在的工作目录绝对路径（必须在项目基目录内，可选）。' },
    suggestedBranch: { type: 'string', description: '面板侧关联分支建议值（可选）。' },
    integrationRole: { type: 'string', enum: ['slice', 'parent'], description: 'integration 模式角色：slice 切片或 parent 主任务总控。' },
    featureSlug: { type: 'string', description: 'integration Feature Slug（可选，自动推导）。' },
    integrationBranch: { type: 'string', description: 'integration 集成分支名（可选）。' },
    integrationBaseBranch: { type: 'string', description: 'integration 基线分支（可选，默认 origin/master）。' },
    sliceId: { type: 'string', description: '切片 ID（如 s1，可选）。' },
    sliceBranch: { type: 'string', description: '切片分支名（可选）。' },
    triageRole: { type: 'string', description: '切片 triage 角色（默认 ready-for-agent）。' },
    internalMergeAuthorized: { type: 'boolean', description: '是否已获人工授权 Spec 内部 integration merge。' },
    repositoryIds: { type: 'array', items: { type: 'string' }, description: '要准备/绑定的代码库 ID 列表（可选，默认使用工作项全部关联仓库）。' },
    skipWorkspace: { type: 'boolean', description: '仅生成派工单，暂不执行克隆/worktree 准备（默认 false）。' },
    allowPartialRepos: { type: 'boolean', description: '允许部分代码库准备失败后继续派发（默认 false）。' },
    customPrompt: { type: 'string', description: '用户在预览弹窗中手动修改后的完整提示词（可选；提供时以其为准并补齐安全门禁）。' },
    ensureSessionProject: { type: 'boolean', description: '派发前是否确保目标会话项目（默认 agent-home）目录已存在且已在 ZCode 注册为项目（默认 true；仅当前会话直接执行时可传 false）。' },
    sessionProjectName: { type: 'string', description: '新建会话默认所在的 ZCode 项目名（默认 agent-home；不存在时自动创建）。' },
    sessionProjectPath: { type: 'string', description: '目标会话项目对应的本地目录绝对路径（默认 ~/agent-home）。' },
  }
  const taskWorkflowTools = [
    {
      name: 'codeup_render_task_prompt',
      title: '预览任务派发提示词',
      description: '只读渲染与 DSH 同源的 v3 任务提示词（git-workflow-mcp 真源模板 + 运行边界块 + 安全门禁），不创建工作区也不写派工单，供预览弹窗实时刷新。',
      inputSchema: jsonSchema(taskWorkflowProps, ['workitemId']),
      async handler(cfg, args) {
        return createTaskWorkflowService({ config: cfg, api }).renderPreview(args)
      },
    },
    {
      name: 'codeup_prepare_task_dispatch',
      title: '准备任务工作区并生成派工单',
      description: '确认派发任务：克隆/准备关联仓库的 git worktree（或仅写派工单），写入 .agent-workflows/<workflowId>.json 派工单与 .prompt.md 提示词文件，并返回最终提示词原文。不会自动发送消息，消息发送由面板或调用方完成。',
      inputSchema: jsonSchema(taskWorkflowProps, ['workitemId']),
      async handler(cfg, args) {
        return createTaskWorkflowService({ config: cfg, api }).prepareDispatch(args)
      },
    },
    {
      name: 'codeup_prompt_render',
      title: '渲染并落盘派工单提示词（对应 prompt_render）',
      description: '等同 git-workflow-mcp 的 prompt_render 工具（ZCode 适配版）：按真源模板、变体、施工模式与派工单状态渲染提示词并写入派工单，返回 renderedPrompt、promptFile、workflowId、orderFile。integration 模式下主 Agent 派生 slice 施工子代理前调用本工具（传 mode="integration"、integrationRole="slice" 及 codeup_workspace_prepare 返回的 workspacePath，使评审 HEAD 校验能读到正确 worktree）；dsh 切片提示词已内置「子代理完工交还主 Agent、由主 Agent 用 Agent 工具另派评审子代理」规则。',
      inputSchema: jsonSchema(taskWorkflowProps, ['workitemId']),
      async handler(cfg, args) {
        return createTaskWorkflowService({ config: cfg, api }).promptRender(args)
      },
    },
    {
      name: 'codeup_workspace_prepare',
      title: '准备代码库 worktree（对应 workspace_prepare）',
      description: '等同 git-workflow-mcp 的 workspace_prepare 工具：为指定代码库克隆/复用主仓并准备任务或 integration/slice worktree，返回工作目录绝对路径 workspacePath。',
      inputSchema: jsonSchema({
        repositoryId: { type: 'string', description: '代码库 ID 或完整路径。' },
        organizationId: organizationIdProperty,
        branch: { type: 'string', description: '分支名。' },
        baseBranch: { type: 'string', description: '基线分支名。' },
        worktreeBranch: { type: 'string', description: '要创建的 worktree 任务分支名。' },
        mode: { type: 'string', enum: ['direct', 'integration'], description: '施工模式。' },
        integrationRole: { type: 'string', enum: ['slice', 'parent'], description: 'integration 角色。' },
        featureSlug: { type: 'string', description: 'Feature Slug。' },
        integrationBranch: { type: 'string', description: 'integration 分支名。' },
        integrationBaseBranch: { type: 'string', description: 'integration 基线分支。' },
        sliceId: { type: 'string', description: '切片 ID。' },
        sliceBranch: { type: 'string', description: '切片分支名。' },
      }, ['repositoryId']),
      async handler(cfg, args) {
        return createTaskWorkflowService({ config: cfg, api }).workspacePrepare(args)
      },
    },
    {
      name: 'codeup_review_submit',
      title: '提交质量评审报告（对应 review_submit）',
      description: '等同 git-workflow-mcp 的 review_submit 工具：校验四级评审报告格式、评审分支与当前 HEAD/git status 一致性，通过后自动推进派工单状态（若仍为「研发中/待派发」会自动先流转到「待质量评审」）。由主 Agent 或独立施工根会话在收到 Agent 评审子代理报告后调用；严禁由施工子代理自行评审，严禁用 zcode.cjs -p 代替评审子代理。',
      inputSchema: jsonSchema({
        workflowId: { type: 'string', description: '派工单 ID（workflowId）。' },
        reportText: { type: 'string', description: '四级结论评审报告完整原文。' },
      }, ['workflowId', 'reportText']),
      async handler(cfg, args) {
        return createTaskWorkflowService({ config: cfg, api }).reviewSubmit(args)
      },
    },
    {
      name: 'codeup_ensure_session_project',
      title: '确保会话目标项目存在（默认 agent-home）',
      description: '确保目标目录（默认 ~/agent-home）已创建，且已在 ZCode 中注册为同名项目（按根目录匹配复用已有项目；无则按宿主规则写入项目注册表）。返回可直接传给 CreateSession 的 project 引用 { kind: "app", projectId, sourceServerId }。',
      inputSchema: jsonSchema({
        projectName: { type: 'string', description: '项目名称（默认 agent-home）。' },
        projectPath: { type: 'string', description: '项目根目录绝对路径（默认 ~/agent-home 或 ~/<projectName>）。' },
      }, []),
      async handler(_cfg, args) {
        const ensured = await ensureSessionProject({ projectName: args.projectName, projectPath: args.projectPath })
        return {
          ...ensured,
          project: { kind: 'app', projectId: ensured.projectId, sourceServerId: ensured.sourceServerId },
        }
      },
    },
    {
      name: 'codeup_list_session_models',
      title: '列出可用于新建会话的模型与思考等级',
      description: '读取本机 ZCode 模型配置（provider_config.json 与内置模型目录），返回已启用的模型列表及各自的 reasoningLevels、defaultReasoningLevel，供派发弹窗选择 CreateSession 的 model 参数（格式 modelId$level）。无需云效 token。',
      inputSchema: jsonSchema({}, []),
      async handler() {
        return listSessionModels()
      },
    },
  ]
  tools.push(...taskWorkflowTools)
  return tools
}
export function createToolRouter({ config, api }) {
  const definitions = createToolDefinitions(api)
  const byName = new Map(definitions.map(tool => [tool.name, tool]))

  return {
    listTools() {
      return definitions.map(tool => ({
        name: tool.name,
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema,
      }))
    },
    async callTool(name, args = {}) {
      const tool = byName.get(name)
      if (!tool) throw new ToolError('unknown-tool', `未知工具：${name}。`)
      if (name === 'codeup_get_account') {
        if (!config?.token) {
          return {
            configured: false,
            message: NOT_CONFIGURED_MESSAGE,
          }
        }
        return tool.handler(config, args && typeof args === 'object' ? args : {})
      }
      if (name === 'codeup_open_external' || name === 'codeup_copy_text' || name === 'codeup_ensure_session_project' || name === 'codeup_list_session_models') {
        return tool.handler(config, args && typeof args === 'object' ? args : {})
      }
      if (!config?.token) throw new ToolError('not-configured', NOT_CONFIGURED_MESSAGE)
      return tool.handler(config, args && typeof args === 'object' ? args : {})
    },
  }
}
