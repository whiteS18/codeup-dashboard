// Runtime configuration comes from ZCode plugin userConfig (injected as env)
// or from explicit environment variables for CLI/debug usage.

const PLACEHOLDER_RE = /^\$\{[^}]+\}$/

function clean(value) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (!text || PLACEHOLDER_RE.test(text)) return ''
  return text
}

export const NOT_CONFIGURED_MESSAGE = '未配置云效访问令牌：请在 ZCode 的「设置 → 插件 → 云效 Codeup 工作台」中填写访问令牌（access_token），或在插件环境中设置 CODEUP_ACCESS_TOKEN。'

export const CODE_RELATION_CATEGORIES = ['codeupBranch', 'codeupCommit', 'codeupMergeRequest']
export const WORKITEM_CATEGORIES = ['Req', 'Risk', 'Bug', 'Task', 'Request', 'Topic']

export function resolveConfig(env = process.env) {
  const token = clean(env.CODEUP_ACCESS_TOKEN)
    || clean(env.YUNXIAO_ACCESS_TOKEN)
    || clean(env.YUNXIAO_TOKEN)
    || clean(env.CODEUP_TOKEN)
  const organizationId = clean(env.CODEUP_ORGANIZATION_ID)
    || clean(env.YUNXIAO_ORGANIZATION_ID)
    || clean(env.YUNXIAO_ORG_ID)
  const baseUrl = clean(env.CODEUP_API_BASE_URL) || 'https://openapi-rdc.aliyuncs.com'
  return { token, organizationId, baseUrl, configured: Boolean(token) }
}
