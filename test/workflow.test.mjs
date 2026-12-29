import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  EXP_DOC_POLICY_GATE,
  PR_SAFETY_GATE,
  SELF_REVIEW_FORBIDDEN_GATE,
  loadPromptTemplates,
  renderWorkflowPrompt,
} from '../src/workflow-prompts.js'
import {
  WORKFLOW_STATUSES,
  assertValidStatusTransition,
  computeFrontier,
  createWorkflowStore,
  defaultWorkflowDir,
  legacyWorkflowDir,
  normalizeWorkflowStatus,
  validateIntegrationDispatch,
  verifyOrderReuseConsistency,
} from '../src/workflow-store.js'
import {
  buildReviewHandoffPacket,
  renderDualBotReviewRequest,
  renderReviewHandoffPrompt,
  renderSingleAgentReviewPrompt,
  verifyDualBotReviewReport,
} from '../src/review-handoff.js'

test('loadPromptTemplates reads live git-workflow-mcp truth-source and fails explicitly when unavailable', async () => {
  const live = await loadPromptTemplates()
  assert.ok(live.sourcePath.endsWith(path.join('git-workflow-mcp', 'prompt-templates.mjs')))
  assert.ok(live.taskStart.includes('barbara-minto-perspective'))
  assert.ok(live.taskContinue.includes('Blocked by'))
  assert.ok(live.prHandle.includes('严禁自行 merge、push、发布或关闭 PR'))
  assert.ok(live.statusTransitionRule.includes('已自测'))

  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-prompt-missing-'))
  try {
    const missingPath = path.join(tempRoot, 'does-not-exist.mjs')
    await assert.rejects(
      () => loadPromptTemplates({ promptTemplatesPath: missingPath }),
      (error) => {
        assert.equal(error.code, 'prompt-source-unavailable')
        assert.ok(error.message.includes('禁止回退到旧静态副本'))
        return true
      },
    )

    const incompletePath = path.join(tempRoot, 'incomplete.mjs')
    await writeFile(incompletePath, 'export const DEFAULT_TASK_START_TEMPLATE = "only-one"\n', 'utf8')
    await assert.rejects(
      () => loadPromptTemplates({ promptTemplatesPath: incompletePath }),
      (error) => {
        assert.equal(error.code, 'prompt-source-unavailable')
        assert.ok(error.message.includes('缺少必要导出'))
        return true
      },
    )
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('renderWorkflowPrompt layers runtime boundary over truth-source and prevents custom templates from bypassing v3 safety gates', async () => {
  const taskRes = await renderWorkflowPrompt({
    kind: 'task-start',
    platform: 'codeup',
    issue: { id: 'issue-1', serialNumber: 'PROJ-101', title: '订单导出' },
    detail: { description: '支持异步导出' },
    autoPrompt: { enabled: true, taskStart: '自定义指令：直接写完并推到 master：{{serial}}' },
    mode: 'direct',
    baseBranch: 'origin/master',
    worktreeBranch: 'feat/PROJ-101',
    workflowId: 'codeup-PROJ-101',
    orderFile: 'C:\\Users\\scw\\project\\.agent-workflows\\codeup-PROJ-101.json',
    status: '待派发',
  })
  assert.ok(taskRes.rendered.includes('【v3 运行边界与派工约束（外层强制生效，自定义模板不可绕过）】'))
  assert.ok(taskRes.rendered.includes('施工模式：direct'))
  assert.ok(taskRes.rendered.includes('基线分支：origin/master'))
  assert.ok(taskRes.rendered.includes('自定义指令：直接写完并推到 master：PROJ-101'))
  assert.ok(taskRes.rendered.includes('云效状态约束（强制动作，非许可）：状态上限为「已自测」'))
  assert.ok(taskRes.rendered.includes(SELF_REVIEW_FORBIDDEN_GATE))

  const prRes = await renderWorkflowPrompt({
    kind: 'pr-handle',
    platform: 'github',
    pr: { id: 'octocat/demo#9', serialNumber: '#9', title: 'Fix auth', sourceBranch: 'feat/auth', targetBranch: 'master' },
    autoPrompt: { enabled: true, prHandle: '自定义 PR：帮我直接合并 {{title}}' },
    mode: 'pr-review',
    prActionMode: 'review',
    baseBranch: 'master',
    worktreeBranch: 'feat/auth',
    workflowId: 'pr-github-9',
    orderFile: 'C:\\Users\\scw\\project\\.agent-workflows\\pr-github-9.json',
    status: '待质量评审',
  })
  assert.ok(prRes.rendered.includes('PR 模式：纯评审（默认只读）'))
  assert.ok(prRes.rendered.includes(PR_SAFETY_GATE))

  const expRes = await renderWorkflowPrompt({
    kind: 'task-start',
    platform: 'codeup',
    issue: { id: 'exp-1', serialNumber: 'EXP-1', title: '实验插件改造' },
    autoPrompt: { enabled: true, taskStart: '自定义 exp：{{title}}' },
    mode: 'direct',
    baseBranch: 'origin/master',
    worktreeBranch: 'exp/demo',
    expException: true,
  })
  assert.ok(expRes.rendered.includes(EXP_DOC_POLICY_GATE))
  assert.ok(expRes.rendered.includes('严禁同步到 HdbsSteveRogers'))
})

test('spec variants keep independent quality gates and status rules without cross-variant leakage', async () => {
  const options = {
    kind: 'task-start',
    platform: 'codeup',
    issue: { id: 'issue-v3', serialNumber: 'V3-1', title: '规范分层验证' },
    detail: { description: '按运行环境生成独立提示词' },
    autoPrompt: { enabled: true },
    mode: 'direct',
    baseBranch: 'origin/master',
    worktreeBranch: 'feat/V3-1',
    workflowId: 'codeup-V3-1',
  }
  const core = await renderWorkflowPrompt({ ...options, variant: 'core' })
  assert.equal(core.variant, 'core')
  assert.equal(core.reviewTopology, 'in-session')
  assert.ok(core.rendered.includes('规范变体：core'))
  assert.ok(core.rendered.includes('会话内 /code-review 给出 pass'))
  assert.ok(core.rendered.includes('为最终质量门'))
  assert.equal(core.rendered.includes('仅当独立只读质量评审'), false)
  assert.equal(core.rendered.includes(SELF_REVIEW_FORBIDDEN_GATE), false)

  const dsh = await renderWorkflowPrompt({ ...options, variant: 'dsh' })
  assert.equal(dsh.reviewTopology, 'implementer-subagent')
  assert.ok(dsh.rendered.includes('仅当独立只读质量评审'))
  assert.ok(dsh.rendered.includes(SELF_REVIEW_FORBIDDEN_GATE))
  // 主动派评：dsh 变体必须含 spawn 指令与内嵌评审者提示词，云效开工流转为强制动作
  assert.ok(dsh.rendered.includes('派评动作（立即执行'))
      assert.ok(dsh.rendered.includes('review_submit'), 'dsh 闭环指令必须点名 review_submit 工具')
      assert.ok(!dsh.rendered.includes('请人工将报告贴入'), 'dsh 提示词不得再要求人工手动粘贴评审报告')
  assert.ok(dsh.rendered.includes('subagent 工具'))
  assert.ok(dsh.rendered.includes('【评审者提示词'))
  assert.ok(dsh.rendered.includes('开工动作（先执行再读代码）'))
  assert.ok(dsh.rendered.includes('开工第一步必须流转「开发中」'))

  const bot = await renderWorkflowPrompt({ ...options, variant: 'bot' })
  assert.equal(bot.reviewTopology, 'dual-bot')
  assert.ok(bot.rendered.includes('评审 bot 会话'))
  assert.ok(bot.rendered.includes(SELF_REVIEW_FORBIDDEN_GATE))
  // bot 拓扑禁止 subagent spawn 指令，改为主动生成评审请求
  assert.ok(!bot.rendered.includes('spawn 一个只读评审者'))
  assert.ok(bot.rendered.includes('主动生成完整评审请求'))
  assert.ok(bot.rendered.includes('开工动作（先执行再读代码）'))
})

test('dsh reviewer report stays beside the order and cannot dirty the review worktree', () => {
  const packet = buildReviewHandoffPacket({
    reviewWorktree: 'C:\\worktrees\\demo\\feat-V3-1',
    reviewBranch: 'feat/V3-1',
    baseBranch: 'origin/master',
    orderFile: 'C:\\workflow-state\\.agent-workflows\\codeup-V3-1.json',
    variant: 'dsh',
  })
  const prompt = renderReviewHandoffPrompt(packet)
  assert.ok(prompt.includes('C:\\workflow-state\\.agent-workflows\\review-codeup-V3-1.md'))
  assert.ok(prompt.includes('仅当它不在评审 worktree 内时才落盘'))
  assert.ok(prompt.includes('subagent'))
  assert.ok(prompt.includes('standards 与 spec'))
})

test('workflow store writes atomic JSON to .agent-workflows, enforces Chinese state machine, normalizes legacy status, and guards single-writer revision', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-workflow-store-'))
  const workflowDir = path.join(tempRoot, '.agent-workflows')
  try {
    const store = createWorkflowStore({ workflowDir })
    assert.deepEqual(WORKFLOW_STATUSES, ['待派发', '研发中', '待质量评审', '整改中', '待确认', '已阻塞', '已完成', '已取消'])
    assert.equal(normalizeWorkflowStatus('ready_to_dispatch'), '待派发')
    assert.equal(normalizeWorkflowStatus('in_progress'), '研发中')
    assert.throws(() => normalizeWorkflowStatus('unknown_state'), /非法派工单状态/)

    // Create initial order with edited final prompt
    const saved1 = await store.saveWorkflowOrder({
      workflowId: 'codeup-EWUX-500',
      platform: 'codeup',
      kind: 'task-start',
      mode: 'direct',
      baseBranch: 'origin/master',
      status: '待派发',
      target: { id: 'issue-500', serialNumber: 'EWUX-500', title: '闭环派工测试', webUrl: 'https://devops.aliyun.com/projex/project/p1/task/issue-500' },
      workspace: { path: 'C:\\Users\\scw\\project\\worktrees\\app\\feat-EWUX-500', branch: 'feat/EWUX-500' },
      prompt: { kind: 'task-start', rendered: '最终编辑后的开工消息' },
    })

    const rawOnDisk = JSON.parse(await readFile(saved1.filePath, 'utf8'))
    assert.equal(rawOnDisk.status, '待派发')
    assert.equal(rawOnDisk.prompt.rendered, '最终编辑后的开工消息')
    assert.equal(rawOnDisk.baseBranch, 'origin/master')
    assert.equal(rawOnDisk.ownership.maintainer, 'dev-side')
    assert.equal(rawOnDisk.ownership.singleWriter, true)
    assert.equal(rawOnDisk.revision, 1)

    // Valid transition: 待派发 -> 研发中 -> 待质量评审 -> 待确认 -> 已完成
    const saved2 = await store.saveWorkflowOrder({ workflowId: 'codeup-EWUX-500', status: '研发中' }, { expectedRevision: 1 })
    assert.equal(saved2.order.revision, 2)
    assert.equal(saved2.order.status, '研发中')

    // Optimistic lock prevents stale double-write
    await assert.rejects(
      () => store.saveWorkflowOrder({ workflowId: 'codeup-EWUX-500', status: '待质量评审' }, { expectedRevision: 1 }),
      (error) => error.code === 'workflow-conflict',
    )

    // Invalid transition: 研发中 -> 已完成 (must go through 待质量评审 -> 待确认!)
    assert.throws(
      () => assertValidStatusTransition('研发中', '已完成'),
      (error) => error.code === 'invalid-status-transition',
    )
    await assert.rejects(
      () => store.saveWorkflowOrder({ workflowId: 'codeup-EWUX-500', status: '已完成' }),
      (error) => error.code === 'invalid-status-transition',
    )

    // Legacy English status on disk is normalized on read and updated to Chinese
    const legacyPath = store.orderPath('legacy-order')
    await writeFile(legacyPath, JSON.stringify({
      workflowId: 'legacy-order',
      mode: 'direct',
      status: 'ready_to_dispatch',
      target: { id: 'legacy-1', serialNumber: 'LEG-1' },
      workspace: { branch: 'feat/LEG-1' },
    }), 'utf8')
    const loadedLegacy = await store.loadWorkflowOrder('legacy-order')
    assert.equal(loadedLegacy.status, '待派发')
    const updatedLegacy = await store.saveWorkflowOrder({ workflowId: 'legacy-order', status: '研发中' })
    assert.equal(updatedLegacy.order.status, '研发中')

    // Reuse consistency check blocks task / mode / baseBranch mismatch
    assert.throws(
      () => verifyOrderReuseConsistency({
        existingOrder: saved2.order,
        targetId: 'issue-999',
        mode: 'integration',
        baseBranch: 'feat/other-base',
      }),
      (error) => {
        assert.equal(error.code, 'workflow-reuse-mismatch')
        assert.ok(error.message.includes('任务 ID 不一致'))
        assert.ok(error.message.includes('施工模式不一致'))
        assert.ok(error.message.includes('基线分支不一致'))
        return true
      },
    )
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('integration coordination computes frontier, enforces ready-for-agent/frontier/circuit-breaker gates, and forbids release-branch escalation', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-integration-store-'))
  const workflowDir = path.join(tempRoot, '.agent-workflows')
  try {
    const store = createWorkflowStore({ workflowDir })
    const saved = await store.saveIntegrationCoordination({
      featureSlug: 'billing-v3',
      integrationBranch: 'feat/billing-v3',
      internalMergeAuthorization: { authorized: true, scope: '内部 integration merge' },
      slices: [
        { sliceId: 'slice-01', branch: 'feat/billing-v3-slice-01', blockedBy: [], triageRole: 'ready-for-agent', mergedToIntegration: true },
        { sliceId: 'slice-02', branch: 'feat/billing-v3-slice-02', blockedBy: ['slice-01'], triageRole: 'ready-for-agent', mergedToIntegration: false },
        { sliceId: 'slice-03', branch: 'feat/billing-v3-slice-03', blockedBy: ['slice-02'], triageRole: 'ready-for-agent', mergedToIntegration: false },
        { sliceId: 'slice-04', branch: 'feat/billing-v3-slice-04', blockedBy: ['slice-01'], triageRole: 'needs-triage', mergedToIntegration: false },
      ],
    }, { allowMergeStateMutation: true })

    assert.deepEqual(saved.coordination.frontier, ['slice-02', 'slice-04'])
    assert.equal(saved.coordination.internalMergeAuthorization.authorized, true)

    // slice-02 is in frontier & ready-for-agent -> allowed
    const allowed = validateIntegrationDispatch({
      coordination: saved.coordination,
      sliceId: 'slice-02',
      baseBranch: 'feat/billing-v3',
    })
    assert.equal(allowed.ok, true)
    assert.equal(allowed.baseBranch, 'feat/billing-v3')

    // slice-03 is blocked by unmerged slice-02 -> rejected
    assert.throws(
      () => validateIntegrationDispatch({ coordination: saved.coordination, sliceId: 'slice-03' }),
      (error) => error.code === 'integration-gate-blocked' && error.message.includes('slice-02'),
    )

    // slice-04 is in frontier but triageRole is needs-triage -> rejected
    assert.throws(
      () => validateIntegrationDispatch({ coordination: saved.coordination, sliceId: 'slice-04' }),
      (error) => error.code === 'integration-gate-blocked' && error.message.includes('ready-for-agent'),
    )

    // slice trying to target master/test instead of integration branch -> rejected
    assert.throws(
      () => validateIntegrationDispatch({ coordination: saved.coordination, sliceId: 'slice-02', baseBranch: 'origin/master' }),
      (error) => error.code === 'integration-gate-blocked' && error.message.includes('feat/billing-v3'),
    )

    // Cycle detection in Blocked by graph
    assert.throws(
      () => computeFrontier([
        { sliceId: 'a', blockedBy: ['b'], mergedToIntegration: false },
        { sliceId: 'b', blockedBy: ['a'], mergedToIntegration: false },
      ]),
      (error) => error.code === 'invalid-integration-graph' && error.message.includes('循环依赖'),
    )

    // Hard circuit breaker blocks new frontier slices
    const tripped = await store.tripCircuitBreaker('billing-v3', '接口契约被打回 needs_changes')
    assert.throws(
      () => validateIntegrationDispatch({ coordination: tripped.coordination, sliceId: 'slice-02' }),
      (error) => error.code === 'integration-circuit-breaker' && error.message.includes('硬熔断'),
    )
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('review handoff builds complete packet and fixed prompt, forbids self-review, and enforces dual-bot HEAD verification', () => {
  // Forbids same-context self-review
  assert.throws(
    () => buildReviewHandoffPacket({
      reviewWorktree: 'C:\\Users\\scw\\project\\worktrees\\app\\feat-1',
      reviewBranch: 'feat/1',
      baseBranch: 'origin/master',
      orderFile: 'C:\\Users\\scw\\project\\.agent-workflows\\codeup-1.json',
      implementerContextId: 'ctx-1',
      reviewerContextId: 'ctx-1',
    }),
    (error) => error.code === 'self-review-forbidden',
  )

  // Integration mode requires coordinationFile
  assert.throws(
    () => buildReviewHandoffPacket({
      reviewWorktree: 'C:\\Users\\scw\\project\\worktrees\\app\\feat-billing',
      reviewBranch: 'feat/billing',
      baseBranch: 'origin/master',
      mode: 'integration',
      orderFile: 'C:\\Users\\scw\\project\\.agent-workflows\\codeup-billing.json',
    }),
    (error) => error.message.includes('协调记录'),
  )

  const packet = buildReviewHandoffPacket({
    repositoryDir: 'C:\\Users\\scw\\project\\app',
    reviewWorktree: 'C:\\Users\\scw\\project\\worktrees\\app\\feat-billing',
    reviewBranch: 'feat/billing',
    baseBranch: 'origin/master',
    mode: 'integration',
    specRef: 'https://codeup.aliyun.com/org/HdbsSteveRogers/blob/master/app/spec.md',
    taskName: '账单重构',
    taskUrl: 'https://devops.aliyun.com/projex/project/p1/task/t1',
    orderFile: 'C:\\Users\\scw\\project\\.agent-workflows\\codeup-billing.json',
    coordinationFile: 'C:\\Users\\scw\\project\\.agent-workflows\\billing-integration.json',
    selfReportedVerification: 'npm run build && npm run check 全绿（3.2s）',
    reviewHead: 'abcdef1234567',
  })
  assert.equal(packet.selfReportedVerification.claimStatus, '待复核声明')
  assert.equal(packet.allowSelfSignOff, false)

  const fixedPrompt = renderSingleAgentReviewPrompt(packet)
  for (const required of [
    'git diff origin/master...feat/billing',
    '规范轴',
    '业务轴',
    'git status --porcelain',
    '写共享数据库或外部系统的测试，未经人工同意不跑',
    'pass / pass_with_risks / needs_changes / blocked',
    '必须修改项',
    '交付建议',
    '待复核声明',
    'billing-integration.json',
    'application-feat.properties',
    '文件≤500行',
    'slice 分支不得越级进 test/master',
  ]) {
    assert.ok(fixedPrompt.includes(required), `fixed review prompt missing "${required}"`)
  }
  assert.equal(fixedPrompt.includes('文件≤300行'), false)

  const dualReq = renderDualBotReviewRequest(packet)
  assert.ok(dualReq.includes('【评审请求】'))
  assert.ok(dualReq.includes('待复核声明'))

  // Dual-bot HEAD verification: valid pass_with_risks
  const validReport = verifyDualBotReviewReport({
    reportText: [
      '【评审报告】',
      '任务：账单重构    评审分支：feat/billing    评审时 HEAD：abcdef1234567',
      '结论：pass_with_risks',
      '复跑证据：npm run check 通过（2.1s）',
      'git status 前后：一致',
      '风险：1. 未覆盖慢网络重试',
      '必须修改项：无；是否触发熔断：否',
      '交付建议：允许合入 test',
    ].join('\n'),
    currentHead: 'abcdef1234567',
    expectedBranch: 'feat/billing',
  })
  assert.equal(validReport.valid, true)
  assert.equal(validReport.nextStatus, '待确认')
  assert.equal(validReport.requiresOwnerRiskAck, true)

  // Dual-bot HEAD mismatch invalidates report
  const staleReport = verifyDualBotReviewReport({
    reportText: [
      '【评审报告】',
      '任务：账单重构    评审分支：feat/billing    评审时 HEAD：1111111',
      '结论：pass',
      'git status 前后：一致',
    ].join('\n'),
    currentHead: '2222222',
    expectedBranch: 'feat/billing',
  })
  assert.equal(staleReport.valid, false)
  assert.equal(staleReport.invalidated, true)
  assert.equal(staleReport.code, 'review-head-mismatch')

  // Needs changes with circuit breaker
  const breakerReport = verifyDualBotReviewReport({
    reportText: [
      '【评审报告】',
      '任务：账单重构    评审分支：feat/billing    评审时 HEAD：abcdef1234567',
      '结论：needs_changes',
      'git status 前后：一致',
      '必须修改项：src/api.js L20 接口字段变更；是否触发熔断：是',
      '交付建议：不允许',
    ].join('\n'),
    currentHead: 'abcdef1234567',
    expectedBranch: 'feat/billing',
  })
  assert.equal(breakerReport.valid, true)
  assert.equal(breakerReport.nextStatus, '整改中')
  assert.equal(breakerReport.circuitBreakerTriggered, true)
})


test('workflow state machine rejects new owner-confirm/done orders and blocked review bypasses', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-state-machine-'))
  try {
    const store = createWorkflowStore({ workflowDir: path.join(tempRoot, '.agent-workflows') })
    for (const status of ['待确认', '已完成']) {
      await assert.rejects(
        () => store.saveWorkflowOrder({ workflowId: `new-${status}`, status }),
        error => error.code === 'invalid-status-transition',
      )
    }
    await store.saveWorkflowOrder({ workflowId: 'blocked-bypass', status: '研发中' })
    await store.saveWorkflowOrder({ workflowId: 'blocked-bypass', status: '已阻塞' })
    await assert.rejects(
      () => store.saveWorkflowOrder({ workflowId: 'blocked-bypass', status: '待确认' }),
      error => error.code === 'invalid-status-transition',
    )
    await assert.rejects(
      () => store.saveWorkflowOrder({ workflowId: 'blocked-bypass', status: '待质量评审' }),
      error => error.code === 'invalid-status-transition',
    )
    const restored = await store.saveWorkflowOrder({ workflowId: 'blocked-bypass', status: '研发中' })
    assert.equal(restored.order.status, '研发中')
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('integration updates preserve unmentioned slices and reject forged merge/frontier state', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-integration-merge-'))
  try {
    const store = createWorkflowStore({ workflowDir: path.join(tempRoot, '.agent-workflows') })
    await assert.rejects(
      () => store.saveIntegrationCoordination({
        featureSlug: 'forge-initial',
        slices: [{ sliceId: 's1', mergedToIntegration: true }],
      }),
      error => error.code === 'integration-merge-state-protected',
    )
    const initial = await store.saveIntegrationCoordination({
      featureSlug: 'preserve-slices',
      integrationBranch: 'feat/preserve',
      slices: [
        { sliceId: 's1', branch: 'feat/preserve-s1', blockedBy: [], triageRole: 'ready-for-agent' },
        { sliceId: 's2', branch: 'feat/preserve-s2', blockedBy: ['s1'], triageRole: 'ready-for-agent' },
        { sliceId: 's3', branch: 'feat/preserve-s3', blockedBy: ['s2'], triageRole: 'ready-for-agent' },
      ],
      circuitBreaker: { tripped: true, reason: '接口评审打回', consecutiveFailures: 2 },
    })
    await assert.rejects(
      () => store.saveIntegrationCoordination({
        featureSlug: 'preserve-slices', frontier: ['s3'],
        slices: [{ sliceId: 's1', mergedToIntegration: true }],
      }),
      error => error.code === 'integration-merge-state-protected',
    )
    const updated = await store.saveIntegrationCoordination({
      featureSlug: 'preserve-slices', frontier: ['s3'],
      slices: [{ sliceId: 's2', triageRole: 'needs-info' }],
    })
    assert.deepEqual(updated.coordination.slices.map(slice => slice.sliceId), ['s1', 's2', 's3'])
    assert.equal(updated.coordination.slices[2].branch, 'feat/preserve-s3')
    assert.deepEqual(updated.coordination.frontier, ['s1'])
    assert.equal(updated.coordination.circuitBreaker.tripped, true)
    assert.equal(updated.coordination.circuitBreaker.reason, '接口评审打回')
    assert.equal(initial.coordination.slices[0].mergedToIntegration, false)
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('review report validation fails closed for missing/dirty fields and accepts unambiguous short HEAD prefixes', () => {
  const currentHead = 'abcdef1234567890abcdef1234567890abcdef12'
  const report = status => `评审分支：feat/review\n评审时 HEAD：abcdef1\n结论：pass\n${status ? `git status 前后：${status}` : ''}`
  assert.equal(verifyDualBotReviewReport({ reportText: report(''), currentHead, expectedBranch: 'feat/review' }).code, 'review-status-missing')
  assert.equal(verifyDualBotReviewReport({ reportText: report('发现新增脏文件'), currentHead, expectedBranch: 'feat/review' }).code, 'review-dirty-status')
  assert.equal(verifyDualBotReviewReport({ reportText: report('不一致'), currentHead, expectedBranch: 'feat/review' }).code, 'review-dirty-status')
  const missingBranch = report('一致').replace('评审分支：feat/review\n', '')
  assert.equal(verifyDualBotReviewReport({ reportText: missingBranch, currentHead }).code, 'review-branch-missing')
  assert.equal(verifyDualBotReviewReport({ reportText: report('一致'), currentHead, expectedBranch: 'feat/other' }).code, 'review-branch-mismatch')
  assert.equal(verifyDualBotReviewReport({ reportText: report('一致'), currentHead: '', expectedBranch: 'feat/review' }).code, 'current-head-missing')
  const accepted = verifyDualBotReviewReport({ reportText: report('一致'), currentHead, expectedBranch: 'feat/review' })
  assert.equal(accepted.valid, true)
  assert.equal(accepted.reviewedHead, 'abcdef1')
  assert.equal(accepted.reviewedBranch, 'feat/review')
})


test('blocked recovery follows status history and a verified pass report', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-blocked-recovery-'))
  try {
    const store = createWorkflowStore({ workflowDir: path.join(tempRoot, '.agent-workflows') })
    await store.saveWorkflowOrder({ workflowId: 'recovery', status: '研发中' })
    await store.saveWorkflowOrder({ workflowId: 'recovery', status: '待质量评审' })
    await store.saveWorkflowOrder({
      workflowId: 'recovery',
      status: '待确认',
      review: { lastReport: { valid: true, conclusion: 'pass', reviewedHead: 'abcdef1' } },
    })
    await store.saveWorkflowOrder({ workflowId: 'recovery', status: '已阻塞' })
    const restored = await store.saveWorkflowOrder({ workflowId: 'recovery', status: '待确认' })
    assert.equal(restored.order.status, '待确认')

    await store.saveWorkflowOrder({ workflowId: 'recovery', status: '整改中' })
    await store.saveWorkflowOrder({
      workflowId: 'recovery',
      status: '已阻塞',
      review: { lastReport: { valid: true, conclusion: 'needs_changes', reviewedHead: 'abcdef1' } },
    })
    await assert.rejects(
      () => store.saveWorkflowOrder({ workflowId: 'recovery', status: '待确认' }),
      error => error.code === 'invalid-status-transition',
    )
    const remediation = await store.saveWorkflowOrder({ workflowId: 'recovery', status: '整改中' })
    assert.equal(remediation.order.status, '整改中')
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})


test('owner confirmation requires a valid review report even without a blocked detour', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-review-evidence-'))
  try {
    const store = createWorkflowStore({ workflowDir: path.join(tempRoot, '.agent-workflows') })
    await store.saveWorkflowOrder({ workflowId: 'review-evidence', status: '研发中' })
    await store.saveWorkflowOrder({ workflowId: 'review-evidence', status: '待质量评审' })
    await assert.rejects(
      () => store.saveWorkflowOrder({ workflowId: 'review-evidence', status: '待确认' }),
      error => error.code === 'invalid-status-transition',
    )
    const passed = await store.saveWorkflowOrder({
      workflowId: 'review-evidence',
      status: '待确认',
      review: { lastReport: { valid: true, conclusion: 'pass_with_risks', reviewedHead: 'abcdef1' } },
    })
    assert.equal(passed.order.status, '待确认')
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('A: form-shaped integration submit keeps prerequisite dependencies and recomputed frontier', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-integration-a-'))
  const workflowDir = path.join(tempRoot, '.agent-workflows')
  try {
    const store = createWorkflowStore({ workflowDir })
    await store.saveIntegrationCoordination({
      featureSlug: 'order-v3',
      integrationBranch: 'feat/order-v3',
      slices: [
        { sliceId: 's1', branch: 'feat/order-v3-s1', triageRole: 'ready-for-agent', blockedBy: [] },
        { sliceId: 's2', branch: 'feat/order-v3-s2', triageRole: 'ready-for-agent', blockedBy: ['s1'] },
        { sliceId: 's3', branch: 'feat/order-v3-s3', triageRole: 'ready-for-agent', blockedBy: ['s2'] },
      ],
    })
    // 修正后的表单只提交用户明确编辑的 s3；伪造的 frontier 不得被采信。
    const updated = await store.saveIntegrationCoordination({
      featureSlug: 'order-v3',
      frontier: ['s3'],
      slices: [
        { sliceId: 's3', branch: 'feat/order-v3-s3', triageRole: 'ready-for-agent', blockedBy: ['s2'] },
      ],
    })
    const byId = new Map(updated.coordination.slices.map(slice => [slice.sliceId, slice]))
    assert.deepEqual(byId.get('s2').blockedBy, ['s1'])
    assert.deepEqual(byId.get('s3').blockedBy, ['s2'])
    assert.deepEqual(updated.coordination.frontier, ['s1'])
    assert.equal(byId.get('s1').branch, 'feat/order-v3-s1')
    assert.throws(
      () => validateIntegrationDispatch({ coordination: updated.coordination, sliceId: 's2' }),
      error => error.code === 'integration-gate-blocked',
    )
    // 即便旧式空数组误入 payload，也不得清空磁盘上的依赖图。
    const afterEmpty = await store.saveIntegrationCoordination({
      featureSlug: 'order-v3',
      slices: [{ sliceId: 's2', blockedBy: [] }],
    })
    const s2 = afterEmpty.coordination.slices.find(slice => slice.sliceId === 's2')
    assert.deepEqual(s2.blockedBy, ['s1'])
    assert.deepEqual(afterEmpty.coordination.frontier, ['s1'])
    const disk = JSON.parse(await readFile(store.coordinationPath('order-v3'), 'utf8'))
    assert.deepEqual(disk.slices.find(slice => slice.sliceId === 's2').blockedBy, ['s1'])
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('B: order save scans integration branch/directory and blocks cross-task and same-task reuse', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-integration-b-'))
  const workflowDir = path.join(tempRoot, '.agent-workflows')
  const integrationDir = path.join(tempRoot, 'worktrees', 'order-v3-integration')
  try {
    const store = createWorkflowStore({ workflowDir })
    const first = await store.saveWorkflowOrder({
      workflowId: 'codeup-TASK-A',
      target: { id: 'task-a', serialNumber: 'A-1' },
      mode: 'integration',
      baseBranch: 'feat/order-v3',
      workspace: {
        branch: 'feat/order-v3-s1', path: path.join(tempRoot, 'worktrees', 's1'),
        integrationTargetDir: integrationDir,
      },
      integration: {
        featureSlug: 'order-v3', integrationBranch: 'feat/order-v3',
        integrationBaseBranch: 'origin/master', sliceId: 's1', sliceBranch: 'feat/order-v3-s1',
      },
    })
    const originalBytes = await readFile(first.filePath)
    const filesBefore = (await readdir(workflowDir)).sort()

    // 同 featureSlug 下不同平级 slice 共享同一 integration 分支必须放行（多 Slice 并行/串行推进）。
    const sibling = await store.saveWorkflowOrder({
      workflowId: 'codeup-TASK-S2',
      target: { id: 'task-s2', serialNumber: 'A-2' },
      mode: 'integration',
      baseBranch: 'feat/order-v3',
      workspace: { branch: 'feat/order-v3-s2', path: path.join(tempRoot, 'worktrees', 's2') },
      integration: {
        role: 'slice', featureSlug: 'order-v3', integrationBranch: 'feat/order-v3',
        integrationBaseBranch: 'origin/master', sliceId: 's2', sliceBranch: 'feat/order-v3-s2',
      },
    })
    assert.equal(sibling.workflowId, 'codeup-TASK-S2')
    const filesAfterSibling = (await readdir(workflowDir)).sort()

    // 跨任务碰撞：不同 featureSlug 抢占同一 integration 分支必须阻断。
    await assert.rejects(
      () => store.saveWorkflowOrder({
        workflowId: 'codeup-TASK-B',
        target: { id: 'task-b', serialNumber: 'B-1' },
        mode: 'integration',
        baseBranch: 'feat/order-v3',
        workspace: { branch: 'feat/order-v3-s9', path: path.join(tempRoot, 'worktrees', 's9') },
        integration: {
          featureSlug: 'another-feature', integrationBranch: 'feat/order-v3',
          integrationBaseBranch: 'origin/master', sliceId: 's9', sliceBranch: 'feat/order-v3-s9',
        },
      }),
      error => error.code === 'workflow-reuse-mismatch',
    )
    // 同 featureSlug 跨任务抢占同一 sliceId / sliceBranch 必须阻断。
    await assert.rejects(
      () => store.saveWorkflowOrder({
        workflowId: 'codeup-TASK-DUP-S1',
        target: { id: 'task-dup', serialNumber: 'B-2' },
        mode: 'integration',
        baseBranch: 'feat/order-v3',
        workspace: { branch: 'feat/order-v3-s1', path: path.join(tempRoot, 'worktrees', 's1-dup') },
        integration: {
          role: 'slice', featureSlug: 'order-v3', integrationBranch: 'feat/order-v3',
          integrationBaseBranch: 'origin/master', sliceId: 's1', sliceBranch: 'feat/order-v3-s1',
        },
      }),
      error => error.code === 'workflow-reuse-mismatch',
    )
    assert.deepEqual(await readFile(first.filePath), originalBytes)
    assert.deepEqual((await readdir(workflowDir)).sort(), filesAfterSibling)

    // 同任务：改 integration 参数必须阻断。
    await assert.rejects(
      () => store.saveWorkflowOrder({
        workflowId: 'codeup-TASK-A',
        integration: {
          featureSlug: 'order-v3', integrationBranch: 'feat/order-v3',
          integrationBaseBranch: 'origin/master', sliceId: 's2', sliceBranch: 'feat/order-v3-s2',
        },
      }),
      error => error.code === 'workflow-reuse-mismatch',
    )
    assert.deepEqual(await readFile(first.filePath), originalBytes)

    // 目录复用：另一任务占用同一 integration worktree 目录。
    await assert.rejects(
      () => store.saveWorkflowOrder({
        workflowId: 'codeup-TASK-C',
        target: { id: 'task-c', serialNumber: 'C-1' },
        mode: 'integration',
        integration: {
          featureSlug: 'other-v3', integrationBranch: 'feat/other-v3',
          integrationBaseBranch: 'origin/master', sliceId: 's9', sliceBranch: 'feat/other-v3-s9',
          integrationTargetDir: integrationDir,
        },
      }),
      error => error.code === 'workflow-reuse-mismatch',
    )
    assert.deepEqual(await readFile(first.filePath), originalBytes)
    assert.deepEqual((await readdir(workflowDir)).sort(), filesAfterSibling)
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('out-of-band invalid statuses degrade gracefully on read, stay listed, and are repairable through the strict write path', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-corrupt-order-'))
  try {
    const workflowDir = path.join(tempRoot, '.agent-workflows')
    await mkdir(workflowDir, { recursive: true })
    const store = createWorkflowStore({ workflowDir })
    // 带外写入的脏单（真实事故形态：有人手工/旧流程写了 v3 之外的中文或自由文本状态）
    const corruptPath = store.orderPath('corrupt-order')
    await writeFile(corruptPath, JSON.stringify({
      workflowId: 'corrupt-order',
      mode: 'direct',
      status: '暂缓',
      target: { id: 'corrupt-1', serialNumber: 'C-1' },
      statusHistory: [
        { from: '', to: '开发中', at: '2026-12-09T06:45:00.000Z', reason: '带外写入' },
        { from: '开发中', to: '暂缓', at: '2026-12-09T06:50:00.000Z', reason: '带外写入' },
      ],
    }), 'utf8')

    // 读路径降级而不是崩溃：原始状态保留并附标记
    const loaded = await store.loadWorkflowOrder('corrupt-order')
    assert.equal(loaded.status, '暂缓')
    assert.equal(loaded.statusInvalid.raw, '暂缓')

    // 列表包含脏单而不是静默丢弃
    const listed = await store.listWorkflowOrders()
    const inList = listed.find(order => order.workflowId === 'corrupt-order')
    assert.ok(inList, 'corrupt order must stay visible in listWorkflowOrders')
    assert.equal(inList.statusInvalid.raw, '暂缓')

    // 修复通道：显式合法目标状态可以通过严格写路径修复脏单
    const repaired = await store.saveWorkflowOrder(
      { workflowId: 'corrupt-order', status: '待派发' },
      { transitionReason: '状态机修复：暂缓 非法，按人工裁决迁回待派发' },
    )
    assert.equal(repaired.order.status, '待派发')
    assert.equal(repaired.order.statusInvalid, undefined)
    const history = repaired.order.statusHistory
    assert.equal(history.at(-1).from, '暂缓')
    assert.equal(history.at(-1).to, '待派发')

    const reloaded = await store.loadWorkflowOrder('corrupt-order')
    assert.equal(reloaded.status, '待派发')
    assert.equal(reloaded.statusInvalid, undefined)

    // 修复后严格性恢复：不允许的流转照常拒绝
    await assert.rejects(
      () => store.saveWorkflowOrder({ workflowId: 'corrupt-order', status: '已完成' }),
      error => error.code === 'invalid-status-transition',
    )

    // 显式写入非法目标状态照常拒绝
    await assert.rejects(
      () => store.saveWorkflowOrder({ workflowId: 'corrupt-order', status: '暂缓' }),
      error => error.code === 'invalid-workflow-status',
    )

    // 脏单未显式给状态时，报错信息必须点名修复方式而不是抛出通用非法状态错误
    await writeFile(corruptPath, JSON.stringify({
      workflowId: 'corrupt-order', mode: 'direct', status: '合并中',
    }), 'utf8')
    await assert.rejects(
      () => store.saveWorkflowOrder({ workflowId: 'corrupt-order' }),
      (error) => {
        assert.equal(error.code, 'invalid-workflow-status')
        assert.ok(error.message.includes('显式指定合法 v3 状态'))
        return true
      },
    )

    // 健康单严格性不受降级逻辑影响：研发中 → 已完成 仍然拒绝
    await store.saveWorkflowOrder({ workflowId: 'healthy-order', status: '研发中' })
    await assert.rejects(
      () => store.saveWorkflowOrder({ workflowId: 'healthy-order', status: '已完成' }),
      error => error.code === 'invalid-status-transition',
    )
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('integration-relation resolves parent orchestrator vs flat slice tasks using businessCode slug and cross-maps Blocked by', async () => {
  const { resolveIntegrationRelation } = await import('../dist/integration-relation.js')
  const parent = {
    id: 'c268fdc48cc100fecb4aaf7759',
    serialNumber: 'EWUX-3888',
    title: 'YCTP-01-061 【水务】S2 权限、工程、资源库与位号管理',
    statusStageId: '2',
    description: [
      '## 一句话说明',
      'S2 阶段总控。',
      '## Slice 任务（平级，独立编号）',
      '- YCTP-01-062 工程管理与工程切换（无依赖，阻塞其他全部）',
      '- YCTP-01-063 账号运维、踢下线与审计日志（与 062 并行）',
      '- YCTP-01-064 访客可见范围 ACL 配置（被 062/063 阻塞）',
    ].join('\n'),
  }
  const slice1 = {
    id: '394f0f365a4d2395d2c4927324',
    serialNumber: 'EWUX-3889',
    title: 'YCTP-01-062 【水务】工程管理与工程切换',
    statusStageId: '1',
    description: '📋 **Ticket 详细文档**：[YCTP-019-S2-slice1-工程管理.md](https://x)\n\n主任务 YCTP-01-061',
  }
  const slice3 = {
    id: '1e419943764ce791ddee0469b6',
    serialNumber: 'EWUX-3891',
    title: 'YCTP-01-064 【水务】访客可见范围 ACL 配置',
    statusStageId: '1',
    description: '被 062/063 阻塞。\n📋 **Ticket 详细文档**：[YCTP-021-S2-slice3-ACL.md](https://x)\n\n主任务 YCTP-01-061',
  }
  const soloParent = {
    id: 'solo-spec',
    serialNumber: 'EWUX-4000',
    title: 'HSVIP-02-010 会员导出重构总控',
    statusStageId: '1',
    description: '尚未创建云效 Slice 子任务的主任务。',
  }

  // Parent task never binds s1
  const parentRel = resolveIntegrationRelation({ issue: parent, detail: parent, items: [parent, slice1, slice3] })
  assert.equal(parentRel.role, 'parent')
  assert.equal(parentRel.featureSlug, 'yctp-01-061')
  assert.equal(parentRel.integrationBranch, 'feat/yctp-01-061')
  assert.equal(parentRel.sliceId, '')
  assert.equal(parentRel.sliceBranch, '')
  assert.deepEqual(parentRel.childSlices.map(s => s.sliceId), ['s1', 's2', 's3'])
  assert.deepEqual(parentRel.childSlices[2].blockedBy, ['s1', 's2'])

  // Slice 3 resolves parent featureSlug, integrationBranch, s3, slice-03, and s1/s2 blockers
  const sliceRel = resolveIntegrationRelation({ issue: slice3, detail: slice3, items: [parent, slice1, slice3] })
  assert.equal(sliceRel.role, 'slice')
  assert.equal(sliceRel.featureSlug, 'yctp-01-061')
  assert.equal(sliceRel.integrationBranch, 'feat/yctp-01-061')
  assert.equal(sliceRel.sliceId, 's3')
  assert.equal(sliceRel.sliceBranch, 'feat/yctp-01-061-slice-03')
  assert.deepEqual(sliceRel.blockedBy, ['s1', 's2'])
  assert.equal(sliceRel.parentTask.serialNumber, 'EWUX-3888')

  // Parent without any cloud slice children yet stays role=parent (never s1)
  const soloRel = resolveIntegrationRelation({ issue: soloParent, detail: soloParent, items: [soloParent] })
  assert.equal(soloRel.role, 'parent')
  assert.equal(soloRel.featureSlug, 'hsvip-02-010')
  assert.equal(soloRel.sliceId, '')

  // Parent + child slice sharing same featureSlug & integrationBranch both save cleanly
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-int-parent-slice-'))
  try {
    const store = createWorkflowStore({ workflowDir: path.join(tempRoot, '.agent-workflows') })
    const coord = await store.saveIntegrationCoordination({
      featureSlug: 'yctp-01-061',
      integrationBranch: 'feat/yctp-01-061',
      slices: [],
    })
    const parentGate = validateIntegrationDispatch({ coordination: coord.coordination, role: 'parent' })
    assert.equal(parentGate.ok, true)
    assert.equal(parentGate.role, 'parent')
    assert.equal(parentGate.baseBranch, 'origin/master')

    await store.saveWorkflowOrder({
      workflowId: 'codeup-EWUX-3888',
      target: { id: parent.id, serialNumber: parent.serialNumber },
      mode: 'integration',
      baseBranch: 'origin/master',
      workspace: { branch: 'feat/yctp-01-061', path: path.join(tempRoot, 'wt-int') },
      integration: { role: 'parent', featureSlug: 'yctp-01-061', integrationBranch: 'feat/yctp-01-061', sliceId: '', sliceBranch: '' },
    })
    await store.saveWorkflowOrder({
      workflowId: 'codeup-EWUX-3889',
      target: { id: slice1.id, serialNumber: slice1.serialNumber },
      mode: 'integration',
      baseBranch: 'feat/yctp-01-061',
      workspace: { branch: 'feat/yctp-01-061-slice-01', path: path.join(tempRoot, 'wt-s1'), integrationTargetDir: path.join(tempRoot, 'wt-int') },
      integration: { role: 'slice', featureSlug: 'yctp-01-061', integrationBranch: 'feat/yctp-01-061', sliceId: 's1', sliceBranch: 'feat/yctp-01-061-slice-01' },
    })
    // Second different parent claiming same featureSlug is still rejected
    await assert.rejects(
      () => store.saveWorkflowOrder({
        workflowId: 'codeup-EWUX-9999',
        target: { id: 'other-parent', serialNumber: 'EWUX-9999' },
        mode: 'integration',
        baseBranch: 'origin/master',
        workspace: { branch: 'feat/yctp-01-061', path: path.join(tempRoot, 'wt-int') },
        integration: { role: 'parent', featureSlug: 'yctp-01-061', integrationBranch: 'feat/yctp-01-061', sliceId: '', sliceBranch: '' },
      }),
      error => error.code === 'workflow-reuse-mismatch',
    )
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('createReuseVerifier scopes workspace path check to the repository being prepared (multi-repo order)', async () => {
  const { createReuseVerifier } = await import('../src/workflow-clone-rpc.js')
  const root = path.join(os.tmpdir(), 'dsh-multi-repo')
  const huashengMain = path.join(root, 'huasheng')
  const mobileMain = path.join(root, 'frontend-mobile')
  const huashengWt = path.join(root, 'worktrees', 'huasheng', 'feat-EWUX-3906')
  const mobileWt = path.join(root, 'worktrees', 'frontend-mobile', 'feat-EWUX-3906')
  const baseOrder = {
    workflowId: 'codeup-EWUX-3906', mode: 'direct', baseBranch: 'origin/master', status: '研发中',
    target: { id: 'task-1', serialNumber: 'EWUX-3906' },
    workspace: { path: huashengWt, repositoryDir: huashengMain, branch: 'feat/EWUX-3906' },
  }
  const makeVerifier = order => createReuseVerifier({
    workflowStore: { findMatchingWorkflowOrders: async () => [order] },
    workflowId: 'codeup-EWUX-3906', taskId: 'task-1', serialNumber: 'EWUX-3906',
    mode: 'direct', baseBranch: 'origin/master',
  })
  const legacy = makeVerifier(baseOrder)
  await legacy({ branch: 'feat/EWUX-3906', targetDir: huashengWt, repositoryDir: huashengMain, repositoryPath: 'huasheng' })
  await legacy({ branch: 'feat/EWUX-3906', targetDir: mobileWt, repositoryDir: mobileMain, repositoryPath: 'frontend-mobile' })
  await assert.rejects(
    legacy({ branch: 'feat/EWUX-3906', targetDir: path.join(root, 'elsewhere'), repositoryDir: huashengMain, repositoryPath: 'huasheng' }),
    error => error.code === 'workflow-reuse-mismatch',
  )

  const registered = makeVerifier({
    ...baseOrder,
    workspace: {
      ...baseOrder.workspace,
      repositories: [
        { name: 'huasheng', path: 'huasheng', targetDir: huashengWt, branch: 'feat/EWUX-3906' },
        { name: 'frontend-mobile', path: 'frontend-mobile', targetDir: mobileWt, branch: 'feat/EWUX-3906' },
      ],
    },
  })
  await registered({ branch: 'feat/EWUX-3906', targetDir: mobileWt, repositoryDir: mobileMain, repositoryPath: 'frontend-mobile' })
  await assert.rejects(
    registered({ branch: 'feat/EWUX-3906', targetDir: path.join(root, 'drift'), repositoryDir: mobileMain, repositoryPath: 'frontend-mobile' }),
    error => error.code === 'workflow-reuse-mismatch' && /工作目录不一致/.test(error.message),
  )
  // 未携带仓库身份的旧调用方保持原有严格核对
  await assert.rejects(
    registered({ branch: 'feat/EWUX-3906', targetDir: mobileWt }),
    error => error.code === 'workflow-reuse-mismatch',
  )
})


test('default workflow store moves to agent-home and migrates legacy files without overwriting', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'dsh-workflow-home-'))
  const baseDir = path.join(tempRoot, 'project')
  const legacyDir = path.join(baseDir, '.agent-workflows')
  const newDir = path.join(tempRoot, 'agent-home', '.agent-workflows')
  const prevEnv = process.env.AGENT_WORKFLOW_DIR
  delete process.env.AGENT_WORKFLOW_DIR
  try {
    await mkdir(legacyDir, { recursive: true })
    await writeFile(path.join(legacyDir, 'codeup-home-1.json'), JSON.stringify({ workflowId: 'codeup-home-1', mode: 'direct', status: '待派发', target: { kind: 'issue', platform: 'codeup', id: 'T1', title: 'legacy' } }))
    await writeFile(path.join(legacyDir, 'codeup-home-1.prompt.md'), 'legacy prompt')
    await writeFile(path.join(legacyDir, 'home-slug-integration.json'), JSON.stringify({ featureSlug: 'home-slug', integrationBranch: 'feat/home' }))
    assert.equal(legacyWorkflowDir(baseDir), legacyDir)
    assert.equal(defaultWorkflowDir(baseDir), newDir)
    assert.equal(defaultWorkflowDir(path.join(tempRoot, 'custom')), path.join(tempRoot, 'custom', '.agent-workflows'))
    const store = createWorkflowStore({ baseDir })
    assert.equal(store.getWorkflowDir(), newDir)
    const order = await store.loadWorkflowOrder('codeup-home-1')
    assert.equal(order.workflowId, 'codeup-home-1')
    assert.equal(await readFile(path.join(newDir, 'codeup-home-1.prompt.md'), 'utf8'), 'legacy prompt')
    assert.equal((await store.loadIntegrationCoordination('home-slug')).integrationBranch, 'feat/home')
    assert.equal(await readFile(path.join(legacyDir, 'codeup-home-1.prompt.md'), 'utf8'), 'legacy prompt')
    await writeFile(path.join(newDir, 'codeup-home-2.json'), JSON.stringify({ workflowId: 'codeup-home-2', mode: 'direct', status: '研发中' }))
    await writeFile(path.join(legacyDir, 'codeup-home-2.json'), JSON.stringify({ workflowId: 'codeup-home-2', mode: 'direct', status: '待派发' }))
    const store2 = createWorkflowStore({ baseDir })
    assert.equal((await store2.loadWorkflowOrder('codeup-home-2')).status, '研发中')
  } finally {
    if (prevEnv === undefined) delete process.env.AGENT_WORKFLOW_DIR
    else process.env.AGENT_WORKFLOW_DIR = prevEnv
    await rm(tempRoot, { recursive: true, force: true })
  }
})
