// v3 规范三层变体：core（规范本体+agent 优化，/code-review 即放行）、
// dsh（core + DSH 严格纪律：评审 subagent 拓扑）、bot（core + 双 Bot 人工投递）。
export const SPEC_VARIANTS = ['core', 'dsh', 'bot']

export const DEFAULT_SPEC_VARIANT = 'dsh'

export function normalizeSpecVariant(raw, fallback = DEFAULT_SPEC_VARIANT) {
  const clean = String(raw || "").trim().toLowerCase()
  return SPEC_VARIANTS.includes(clean) ? clean : fallback
}

export function normalizeSpecVariants(raw, fallback = [DEFAULT_SPEC_VARIANT]) {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(",") : []
  const seen = []
  for (const item of list) {
    const clean = String(item || "").trim().toLowerCase()
    if (SPEC_VARIANTS.includes(clean) && !seen.includes(clean)) seen.push(clean)
  }
  return seen.length > 0 ? seen : [...fallback]
}

// reviewTopology: core="in-session"（会话内 /code-review 即放行），
// dsh="implementer-subagent"（施工会话 spawn 评审 subagent），bot="dual-bot"（人工复制到独立 bot 会话）。
export function reviewTopologyForVariant(variant) {
  const clean = normalizeSpecVariant(variant)
  if (clean === "core") return "in-session"
  if (clean === "bot") return "dual-bot"
  return "implementer-subagent"
}

// 兼容旧的 topology 显式值：单 Agent 干净会话映射为 implementer-subagent。
export function normalizeReviewTopology({ variant = "", topology = "" } = {}) {
  const clean = String(topology || "").trim().toLowerCase()
  if (clean === "dual-bot") return "dual-bot"
  if (clean === "in-session") return "in-session"
  if (clean === "implementer-subagent" || clean === "single-agent") return "implementer-subagent"
  return reviewTopologyForVariant(variant)
}

// 施工会话 spawn 评审 subagent 只在 DSH 运行时可派生只读上下文；bot/core 拓扑都不行。
export function canSpawnReadonlyContextForTopology(topology) {
  return normalizeReviewTopology({ topology }) === "implementer-subagent"
}

