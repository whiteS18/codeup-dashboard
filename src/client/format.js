// Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    function formatDate(value) {
      if (!value) return '—'
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return '—'
      return new Intl.DateTimeFormat(undefined, {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit',
      }).format(date)
    }

    function displayNames(value) {
      if (!Array.isArray(value) || value.length === 0) return '—'
      const names = value.map(item => typeof item === 'string' ? item : item?.name).filter(Boolean)
      return names.length > 0 ? names.join('、') : '—'
    }

    function shortRepoName(value) {
      if (typeof value !== 'string') return value
      const trimmed = value.trim()
      if (!trimmed) return value
      const parts = trimmed.split('/')
      return parts.length > 1 ? parts[parts.length - 1] : trimmed
    }

    // Stored workflow orders may record a commit SHA in the baseline field when an
    // upstream caller pinned a commit instead of naming a branch. A commit hash is
    // not a branch name: baseline inputs degrade it to empty, summary text shows
    // its short form so the pinned commit stays readable.
    function isCommitShaRef(value) {
      return /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/i.test(String(value || '').trim())
    }
    function displayBaseBranch(value) {
      const trimmed = String(value || '').trim()
      return isCommitShaRef(trimmed) ? trimmed.slice(0, 7) : trimmed
    }

    function displayFieldValue(field) {
      const values = Array.isArray(field?.values) ? field.values : []
      const result = values.map(item => typeof item === 'string'
        ? item
        : item?.displayValue ?? item?.identifier ?? '').filter(Boolean)
      return result.length > 0 ? result.join('、') : '—'
    }

    /**
     * Classify work item action and badge style strictly from Yunxiao's `statusStageId`:
     * - '1': not started / open -> 'start' button, neutral badge
     * - '2': in progress        -> 'continue' button, active (blue) badge
     * - '3': verifying / fixed  -> no button, verify (amber) badge
     * - '4': done / closed      -> no button, done (green) badge
     * - '5': canceled           -> no button, neutral badge
     */
    const WORKITEM_STAGE_META = {
      1: { action: 'start', badgeClass: '' },
      2: { action: 'continue', badgeClass: `${CN}__issueBadgeActive` },
      3: { action: null, badgeClass: `${CN}__issueBadgeVerify` },
      4: { action: null, badgeClass: `${CN}__issueBadgeDone` },
      5: { action: null, badgeClass: '' },
    }

    function workitemStageMeta(issue) {
      const stageId = String(issue?.statusStageId || '').trim()
      return Object.hasOwn(WORKITEM_STAGE_META, stageId)
        ? WORKITEM_STAGE_META[stageId]
        : { action: null, badgeClass: '' }
    }

    const YUNXIAO_CATEGORY_PATHS = {
      req: 'req',
      bug: 'bug',
      task: 'task',
      risk: 'risk',
      request: 'request',
      topic: 'topic',
    }

    function workitemCategoryKind(issue) {
      const category = String(issue?.categoryId || '').trim().toLowerCase()
      if (Object.hasOwn(YUNXIAO_CATEGORY_PATHS, category)) {
        return YUNXIAO_CATEGORY_PATHS[category]
      }
      const rawName = String(issue?.workitemType?.name || '').trim()
      const lowerName = rawName.toLowerCase()
      if (lowerName === 'bug' || lowerName === 'defect' || rawName.includes('缺陷')) return 'bug'
      if (lowerName === 'task' || rawName.includes('任务')) return 'task'
      if (lowerName === 'req' || lowerName === 'requirement' || rawName.includes('需求')) return 'req'
      return ''
    }

    function buildTaskWorktreeBranch(issue) {
      const rawId = String(issue?.serialNumber || issue?.id || '').trim()
      if (!rawId) return ''
      const normalizedId = rawId.replace(/^#(?=\d+$)/, 'issue-')
      if (/^(feat|bug|hotfix)\//i.test(normalizedId)) return normalizedId
      const prefix = workitemCategoryKind(issue) === 'bug' ? 'bug' : 'feat'
      return `${prefix}/${normalizedId}`
    }

    /**
     * Sessions always open in the shared ~/agent-home root (sibling of the
     * default clone baseDir ~/project) so workspace-level rules like AGENTS.md
     * apply and generated sessions live under agent-home. The worktree repo
     * path stays inside the prompt/order; only the session cwd moves to
     * agent-home. Custom baseDirs that are not named `project` are kept as-is,
     * and unknown baseDirs fall back to the repo worktree path.
     */
    function resolveSessionWorkspaceRoot(baseDir, fallbackTargetDir = '') {
      const root = String(baseDir || '').trim()
      if (root) {
        const normalized = root.replace(/[\\/]+$/, '')
        const separatorIndex = Math.max(normalized.lastIndexOf('/'), normalized.lastIndexOf('\\'))
        const baseName = separatorIndex >= 0 ? normalized.slice(separatorIndex + 1) : normalized
        if (separatorIndex > 0 && baseName.toLowerCase() === 'project') {
          const parent = normalized.slice(0, separatorIndex)
          if (parent) return `${parent}${normalized[separatorIndex]}agent-home`
        }
        return root
      }
      return String(fallbackTargetDir || '').trim()
    }

    function raceWithOptionalTimeout(promise, timeoutMs, message) {
      const work = Promise.resolve().then(() => promise)
      if (!(timeoutMs > 0) || typeof setTimeout !== 'function') return work
      let timer = null
      return Promise.race([
        work,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(message)), timeoutMs)
        }),
      ]).finally(() => {
        if (timer !== null && typeof clearTimeout === 'function') clearTimeout(timer)
      })
    }

    /**
     * Open the single shared Workspace at the agent-home root and return it.
     * One workspace per root: the Host resolves the same path idempotently, so
     * repos never multiply workspace entries.
     */
    async function openSharedSessionWorkspace(workspaces, baseDir, fallbackTargetDir, signal) {
      const path = resolveSessionWorkspaceRoot(baseDir, fallbackTargetDir)
      if (!path) return null
      if (signal?.aborted) return null
      const raw = await raceWithOptionalTimeout(
        workspaces.create({ path }),
        20000,
        '创建或打开工作区超时，请重试。',
      )
      const created = remoteValue(raw)
      return created?.workspaceId ? created : null
    }

    function workitemTypeBadge(t, issue) {
      const kind = workitemCategoryKind(issue)
      const rawName = String(issue?.workitemType?.name || '').trim()
      const lowerName = rawName.toLowerCase()

      let label = rawName
      if ((!label || lowerName === 'bug' || lowerName === 'defect') && kind === 'bug') {
        label = t('typeBug')
      } else if ((!label || lowerName === 'task') && kind === 'task') {
        label = t('typeTask')
      } else if ((!label || lowerName === 'req' || lowerName === 'requirement') && kind === 'req') {
        label = t('typeReq')
      } else if (!label) {
        label = String(issue?.categoryId || '').trim()
      }
      if (!label) return null

      const className = kind === 'bug'
        ? `${CN}__issueBadgeTypeBug`
        : kind === 'task'
          ? `${CN}__issueBadgeTypeTask`
          : kind === 'req'
            ? `${CN}__issueBadgeTypeReq`
            : ''
      return { kind, label, className }
    }
