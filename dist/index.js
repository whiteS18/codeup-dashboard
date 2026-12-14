import { registerIssueRpc } from './issue-rpc.js'

export { RPC_CHANNEL } from './issue-rpc.js'

// Resolved from the DSH install anchor via peerDependencies at runtime;
// falls back to null in bare test environments without node_modules.
const Schema = await import('@deepseek-ai/schemastery').then((m) => m.default ?? m, () => null)

const markVolatile = (schema) => {
  if (!schema) return schema
  if (typeof schema.volatile === 'function') {
    try {
      return schema.volatile()
    } catch {
      return schema
    }
  }
  if (typeof schema.extra === 'function') return schema.extra('volatile', true)
  if (schema.meta) schema.meta.volatile = true
  return schema
}

const accountSchema = Schema
  ? Schema.object({
      id: Schema.string(),
      platform: Schema.string(),
      username: Schema.string(),
    })
  : undefined

const autoPromptSchema = Schema
  ? Schema.object({
      enabled: Schema.boolean().default(true),
      confirmBeforeSend: Schema.boolean().default(true),
      taskStart: Schema.string().default(''),
      taskContinue: Schema.string().default(''),
      prHandle: Schema.string().default(''),
      // v3 三层规范变体（core/dsh/bot 多选）；core/dsh 生成的开工提示词各自独立，DSH 派发用 dsh 那份。
      specVariants: Schema.array(Schema.string()).default(['dsh']),
    }).default({})
  : undefined

/**
 * Only non-secret account metadata, selection, and prompt templates live in
 * ordinary configuration. Fields are marked volatile so DSH's settings service
 * exposes them to the page's configForms controller and hot-commits edits
 * without a restart, while `settings.configure({ auto: false })` suppresses
 * the generic auto form.
 */
export const Config = Schema
  ? Schema.object({
      accounts: markVolatile(Schema.array(accountSchema).default([])),
      selectedAccountId: markVolatile(Schema.string().default('')),
      autoPrompt: markVolatile(autoPromptSchema),
    })
  : undefined

export function apply(ctx, config = {}) {
  ctx.inject(['settings'], (child) => {
    if (typeof child.settings?.configure !== 'function') return
    child.effect(
      () => child.settings.configure({ auto: false }, ctx.fiber),
      'git-workbench: custom account form',
    )
  })
  registerIssueRpc(ctx, config)
}
