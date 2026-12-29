window.__ModuleLoader__.load({
  id: 'dsh-dev-dashboard',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    let primitives = {}
    try {
      primitives = require('@deepseek-ai/dsh-client-ui-primitives') || {}
    } catch (_error) {
      primitives = {}
    }
    const DshMenu = typeof primitives.Menu === 'function' ? primitives.Menu : null
    const DshModal = typeof primitives.Modal === 'function' ? primitives.Modal : null
    const DshMarkdownText = typeof primitives.MarkdownText === 'function' ? primitives.MarkdownText : null

    const PACKAGE = 'dsh-dev-dashboard'
    const ENTRY_ID = `${PACKAGE}:host`
    const PANEL_ID = `${PACKAGE}:panel`
    const RPC_CHANNEL = '/dsh-dev-dashboard'
    const NS = 'dsh-dev-dashboard'
    const CN = 'dsh-dev-dashboard'


    // Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    const zh = {
      title: 'Git 工作台',
      back: '返回对话',
      accountSelect: '选择 Git 账户',
      addAccount: '新增 Git 账户',
      manageAccounts: '管理账户',
      accountListTitle: '管理 Git 账户',
      accountListEmpty: '当前没有已配置的 Git 账户。',
      currentAccount: '当前',
      backToList: '返回列表',
      close: '关闭',
      emptyTitle: '还没有 Git 账户',
      emptyDescription: '选择 Git 托管平台并配置账户。账户信息和当前选择仅保存在本机。',
      formTitle: '新增 Git 账户',
      platform: '托管平台',
      username: '用户名',
      usernamePlaceholder: '输入账户用户名',
      token: '访问令牌',
      tokenPlaceholder: '输入访问令牌',
      tokenHint: '令牌仅写入本机凭据存储，不会保存在普通配置中。',
      save: '保存账户',
      cancel: '取消',
      edit: '编辑',
      delete: '删除',
      editFormTitle: '编辑 Git 账户',
      editTokenHint: '留空表示保留当前访问令牌；填写则会替换本机保存的令牌。',
      saveChanges: '保存修改',
      confirmDeleteTitle: '删除账户',
      confirmDeleteDescription: '账户信息和访问令牌将从本机移除，此操作无法撤销。',
      confirmDeleteAction: '确认删除',
      editError: '保存账户修改失败，请重试。',
      deleteError: '删除账户失败，请重试。',
      loading: '正在读取本机账户…',
      unavailable: '无法读取本机账户配置。',
      readonly: '当前配置不可写，无法保存账户或切换选择。',
      configuredNote: '账户信息和当前选择保存在本机；访问令牌由凭据存储保管。',
      required: '请填写用户名和访问令牌。',
      duplicate: '该平台上的这个用户名已添加。',
      tokenSaveError: '访问令牌保存失败，请检查凭据存储是否可用。',
      accountSaveError: '账户信息保存失败，请重试。',
      selectionSaveError: '当前账户选择保存失败，请重试。',
      codeupOAuthTitle: '云效网页登录',
      codeupOAuthDescription: '在浏览器中打开云效授权页，确认后自动完成登录，无需手动填写访问令牌。',
      codeupOAuthLogin: '使用云效账号登录',
      codeupOAuthReauthorize: '重新授权云效账号',
      codeupOAuthStarting: '正在准备云效授权…',
      codeupOAuthPending: '请在浏览器中完成云效授权；若浏览器没有自动打开，请点击下面的授权链接。',
      codeupOAuthOpenPage: '打开云效授权页',
      codeupOAuthCancel: '取消授权',
      codeupOAuthConnected: '已通过云效账号登录',
      codeupOAuthLogout: '退出云效登录',
      codeupOAuthLoggingOut: '正在退出云效登录…',
      codeupOAuthNotConnected: '当前尚未通过网页登录云效账号。',
      codeupOAuthFailed: '云效授权失败，请重试。',
      codeupOAuthTimeout: '等待云效授权超时，请重新发起登录。',
      codeupOAuthStatusError: '读取云效授权状态失败，请重试。',
      codeupOAuthDefaultUser: '云效账号',
      codeupOAuthManualDivider: '或手动填写个人访问令牌',
      codeupOAuthLogoutError: '退出云效登录失败，请重试。',
      branchLinkTitle: '关联分支',
      branchLinkAction: '关联分支',
      branchLinkHint: '把当前工作项关联到代码库分支；关联后克隆任务仓库时会带上该分支。',
      branchLinkLoadError: '读取已关联分支失败。',
      branchLinkReposError: '读取代码库失败。',
      branchLinkBranchesError: '读取分支失败。',
      branchLinkChooseRequired: '请先选择代码库和分支。',
      branchLinkDuplicate: '该分支已经关联到当前工作项。',
      branchLinkSuccess: '分支已关联到当前工作项。',
      branchLinkFailure: '关联分支失败，请重试。',
      branchLinkUnlinked: '已取消分支关联。',
      branchLinkUnlinkFailure: '取消关联失败，请重试。',
      branchLinkBranchDefault: '（默认分支）',
      branchLinkModalTitle: '关联分支',
      branchLinkLinkedTitle: '已关联分支',
      branchLinkLinkedLoading: '正在读取已关联分支…',
      branchLinkLinkedEmpty: '这个工作项还没有关联分支。',
      branchLinkUnlinkBusy: '正在取消关联…',
      branchLinkUnlink: '取消关联',
      branchLinkAddTitle: '添加关联分支',
      branchLinkRepoLabel: '代码库',
      branchLinkRepoSearchPlaceholder: '输入代码库名称，回车搜索',
      branchLinkSearch: '搜索',
      branchLinkRepoLoading: '正在读取代码库…',
      branchLinkRepoPlaceholder: '请选择代码库',
      branchLinkFilterPlaceholder: '筛选…',
      branchLinkFilterEmpty: '没有匹配项',
      branchLinkRepoEmpty: '没有匹配的代码库。',
      branchLinkRepoMore: '仅列出前 100 个代码库，可搜索缩小范围。',
      branchLinkBranchLabel: '分支',
      branchLinkBranchSearchPlaceholder: '输入分支名称，回车搜索',
      branchLinkBranchPlaceholder: '请先选择代码库',
      branchLinkBranchLoading: '正在读取分支…',
      branchLinkBranchEmpty: '没有匹配的分支。',
      branchLinkBranchMore: '仅列出前 100 个分支，可搜索缩小范围。',
      branchLinkSubmitting: '正在关联分支…',
      branchLinkSubmit: '关联到当前工作项',
      issues: 'Codeup 工作项',
      githubIssues: 'GitHub Issues',
      organization: '组织',
      owner: '所有者',
      allOwners: '全部所有者',
      project: '项目',
      repository: '仓库',
      allProjects: '全部项目',
      allRepositories: '全部仓库',
      refresh: '刷新',
      refreshing: '正在刷新…',
      issuesLoading: '正在读取 Codeup 工作项…',
      githubIssuesLoading: '正在读取 GitHub Issues…',
      issueCount: '个工作项',
      githubIssueCount: '个 Issue',
      totalPrefix: '共',
      loadedCount: '已加载',
      countingTotal: '正在统计总数…',
      noIssues: '没有匹配的工作项',
      noIssuesDescription: '可以尝试切换范围、组织或项目。',
      noGithubIssues: '没有匹配的 Issue',
      noGithubIssuesDescription: '可以尝试切换所有者或仓库，或在 GitHub 中创建 Issue 后刷新。',
      selectIssuePrompt: '点击左侧任务查看详细描述',
      unsupportedIssues: '该平台尚未接入 Issue 获取',
      unsupportedDescription: '目前支持 Codeup（云效项目协作）和 GitHub 的 Issue 获取。',
      issueUnavailable: '当前连接不可用，无法读取工作项。',
      hostNotLoaded: '工作台的后台服务尚未加载。请重启 DSH 桌面版，然后刷新页面重试。',
      retry: '重试',
      truncated: '结果可能不完整：已达到单次查询的安全上限（分页或工作项数量过多）。请选择单个项目以缩小范围。',
      expand: '查看详情',
      collapse: '收起详情',
      detailLoading: '正在读取详情…',
      detailError: '详情读取失败。',
      description: '任务描述',
      noDescription: '暂无描述。',
      serialNumber: '编号',
      type: '类型',
      typeBug: '缺陷',
      typeTask: '任务',
      typeReq: '需求',
      typeIssue: 'Issue',
      status: '状态',
      assignedTo: '负责人',
      participants: '参与人',
      creator: '创建人',
      updatedAt: '更新时间',
      createdAt: '创建时间',
      labels: '标签',
      otherFields: '其他字段',
      openInCodeup: '在云效中打开',
      openInGitHub: '在 GitHub 中打开',
      issueCopyLink: '复制链接',
      relationAssigned: '负责人',
      relationParticipant: '参与人',
      actionStart: '开始',
      actionContinue: '继续',
      actionHandle: '处理',
      cloneModalTitleStart: '开始任务',
      cloneModalTitleContinue: '继续任务',
      cloneLoading: '正在查询该任务关联的仓库，并以任务 ID 创建 git worktree…',
      cloneLoadingWithBase: '正在查询该任务关联的仓库，并基于指定基线分支创建 git worktree…',
      cloneNoRepos: '该任务没有关联仓库，请先去关联。',
      cloneTargetDir: '目标目录',
      cloneBranchInfo: '开发分支',
      cloneBaseBranchInfo: '基线分支',
      baseBranchLabel: '基线分支（可选）',
      baseBranchPlaceholder: '留空默认从主分支拉出（如 feat/xxx 或 origin/feat/xxx）',
      baseBranchHint: '留空默认从主分支拉出；尚未创建任务分支/worktree 时按此基线分支创建，已创建则直接沿用。',
      baseBranchClear: '清空基线分支',
      cloneStatusCloned: '克隆成功',
      cloneStatusExists: '已存在，已跳过',
      cloneStatusFailed: '克隆失败',
      cloneStatusWorktreeCreated: '已创建任务 worktree',
      cloneStatusWorktreeReused: '已复用任务 worktree',
      cloneAllSuccess: '关联仓库已准备就绪。',
      clonePartialFailure: '部分仓库克隆失败，请检查权限或本地目录后重试。',
      cloneError: '克隆关联仓库失败。',
      cloneOpeningWorkspace: '正在以该仓库开启工作区…',
      cloneStartingAgent: '正在启动任务开发会话…',
      cloneWorkspaceError: '仓库已就绪，但自动开启工作区失败。',
      skillKickoffError: '工作区已开启，但自动发送消息失败。',
      sessionUnavailable: '工作区已开启，但当前环境不支持自动发送消息（remote.session 不可用）。',
      promptSettings: '消息模板',
      promptSettingsTitle: '自动发送消息设置',
      promptSettingsEnabled: '点击开始 / 继续 / 处理时自动新建会话并发送消息',
      promptSettingsConfirm: '发送前弹出预览，允许编辑后再发送',
      promptSettingsTabTaskStart: '任务 · 开始',
      promptSettingsTabTaskContinue: '任务 · 继续',
      promptSettingsTabPrHandle: 'PR · 处理',
      promptSettingsTemplateLabel: '消息内容模板',
      promptSettingsTemplatePlaceholder: '输入自动发送给 AI 的消息模板，留空则使用默认模板…',
      promptSettingsVarsHint: '点击下方变量可插入到模板中：',
      promptSettingsReset: '恢复默认',
      promptSettingsSave: '保存设置',
      promptSettingsSaveError: '消息模板保存失败，请重试。',
      promptSettingsReadonly: '当前配置不可写，无法保存消息模板设置。',
      promptPreviewHint: '工作区已就绪。确认或修改以下消息后，将打开工作区、新建会话并发送给 AI：',
      taskPromptPreviewHint: '确认或修改以下选项与消息后，将准备任务 worktree、打开工作区、新建会话并发送给 AI：',
      promptPreviewSend: '确认发送',
      promptPreviewSkip: '跳过发送，仅打开工作区',
      promptPreviewModel: '会话模型',
      promptPreviewModelDefault: '默认模型',
      promptPreviewModelLoading: '正在读取模型列表…',
      promptPreviewModelUnavailable: '模型列表读取失败，本次会话将使用默认模型。',
      promptPreviewReasoning: '推理强度',
      promptPreviewReasoningDefault: '默认',
      copyCode: '复制代码',
      copied: '已复制',
      footnotes: '注释',
      noOrganizations: '这个账户没有可用的云效组织。',
      noProjects: '这个组织下没有可用项目。',
      noRepositories: '这个账户下没有可访问的 GitHub 仓库。',
      loadMore: '加载更多',
      loadingMore: '正在加载更多工作项…',
      loadingMoreGithub: '正在加载更多 Issue…',
      noMoreIssues: '已加载全部工作项',
      noMoreGithubIssues: '已加载全部 Issue',
      loadMoreError: '加载更多工作项失败。',
      loadMoreGithubError: '加载更多 Issue 失败。',
      viewModeSelect: '切换视图',
      viewTasks: '查看任务',
      viewRepos: '查看仓库',
      repos: 'Codeup 仓库',
      githubRepos: 'GitHub 仓库',
      reposLoading: '正在读取 Codeup 仓库…',
      githubReposLoading: '正在读取 GitHub 仓库…',
      repoCount: '个仓库',
      noRepos: '没有匹配的仓库',
      noReposDescription: '可以尝试切换组织或清空搜索条件后刷新。',
      noGithubReposDescription: '可以尝试切换所有者或清空搜索条件后刷新。',
      selectRepoPrompt: '点击左侧仓库查看详细信息',
      repoSearchPlaceholder: '搜索仓库…',
      repoUnavailable: '当前连接不可用，无法读取仓库列表。',
      unsupportedRepos: '该平台尚未接入仓库获取',
      unsupportedReposDescription: '目前支持 Codeup（云效）和 GitHub 的仓库获取与克隆。',
      loadingMoreRepos: '正在加载更多仓库…',
      noMoreRepos: '已加载全部仓库',
      loadMoreReposError: '加载更多仓库失败。',
      repoVisibility: '可见性',
      visibilityPrivate: '私有',
      visibilityInternal: '内部',
      visibilityPublic: '公开',
      repoArchived: '已归档',
      repoFork: 'Fork',
      repoDefaultBranch: '默认分支',
      repoLanguage: '主要语言',
      repoNamespace: '命名空间',
      repoCloneUrls: '克隆地址',
      repoCloneHttps: 'HTTPS',
      repoCloneSsh: 'SSH',
      repoCopyAddress: '复制地址',
      viewRepoPrs: '查看该仓库合并请求',
      repoDescription: '仓库简介',
      repoNoDescription: '暂无简介。',
      repoStars: '星标',
      repoForks: 'Fork 数',
      repoOpenIssues: '打开的 Issue',
      cloneToLocal: '克隆到本地',
      cloningToLocal: '克隆中…',
      repoCloneModalTitle: '克隆仓库',
      repoCloneLoading: '正在将该仓库克隆到 ~/project…',
      repoCloneNotFound: '未找到该仓库的克隆地址。',
      repoCloneSuccess: '仓库已克隆到本地。',
      repoCloneExists: '本地已存在该仓库。',
      repoCloneFailed: '仓库克隆失败，请检查权限或本地目录后重试。',
      repoCloneError: '克隆仓库失败。',
      repoCreateWorkspacePrompt: '是否打开默认会话工作区（~/agent-home）？',
      repoCreateWorkspaceConfirm: '是',
      repoCreateWorkspaceCancel: '否',
      viewPrs: '查看 PR',
      prs: 'Codeup 合并请求',
      githubPrs: 'GitHub Pull Requests',
      prsLoading: '正在读取 Codeup 合并请求…',
      githubPrsLoading: '正在读取 GitHub PR…',
      prCount: '个 PR',
      noPrs: '没有匹配的 PR',
      noPrsDescription: '可以尝试切换组织、仓库、状态或清空搜索条件后刷新。',
      noGithubPrsDescription: '可以尝试切换所有者、仓库、状态或清空搜索条件后刷新。',
      selectPrPrompt: '点击左侧 PR 查看详细信息',
      prSearchPlaceholder: '搜索 PR…',
      prUnavailable: '当前连接不可用，无法读取 PR 列表。',
      unsupportedPrs: '该平台尚未接入 PR 获取',
      unsupportedPrsDescription: '目前支持 Codeup（云效合并请求）和 GitHub 的 Pull Request 获取。',
      loadingMorePrs: '正在加载更多 PR…',
      noMorePrs: '已加载全部 PR',
      loadMorePrsError: '加载更多 PR 失败。',
      prState: 'PR 状态',
      prStateAll: '全部状态',
      prStateOpen: '开放中',
      prStateMerged: '已合并',
      prStateClosed: '已关闭',
      prDraft: '草稿',
      prConflict: '存在冲突',
      prBranches: '分支',
      prAuthor: '创建人',
      prReviewers: '评审人',
      prAssignees: '负责人',
      prMergedAt: '合并时间',
      prComments: '评论数',
      prCommits: '提交数',
      prDiffStats: '变更统计',
      prFilesChanged: '个文件',
      prDescription: 'PR 描述',
      prTruncated: '结果可能不完整：仓库或 PR 数量较多，仅展示最近更新的部分结果。请选择单个仓库查看完整列表。',
      prStartModalTitle: '处理 PR',
      prStartLoading: '正在克隆该 PR 对应的仓库到 ~/project…',
      workflowModeLabel: '施工模式',
      workflowModeDirect: 'direct（独立单票 / 简单 Bug / hotfix，默认基于 origin/master）',
      workflowModeIntegration: 'integration（多 Slice / 大 Spec，integration + slice 双 worktree）',
      workflowOrderLabel: '派工单',
      workflowStatusLabel: '当前状态',
      workflowPromptSourceError: '无法读取提示词模板真源，已停止渲染（禁止回退到静态副本）。',
      workflowPromptCustomNote: '说明：自定义模板仅覆盖正文，外层 v3 运行边界、云效状态上限与安全门禁不可绕过。',
      workflowPromptLoading: '正在从真源加载默认提示词模板…',
      integrationSlugLabel: 'Feature Slug',
      integrationSlugPlaceholder: '如 order-v3（协调记录为 .agent-workflows/<slug>-integration.json）',
      integrationBranchLabel: 'Integration 分支',
      integrationBranchPlaceholder: '如 feat/order-v3（重名时用 feat/order-v3-integration）',
      integrationSliceIdLabel: 'Slice ID',
      integrationSliceIdPlaceholder: '如 s1',
      integrationSliceBranchLabel: 'Slice 分支',
      integrationSliceBranchPlaceholder: '如 feat/order-v3-slice-01',
      integrationTriageLabel: 'Triage 状态',
      integrationBlockedByLabel: 'Blocked by 前置切片（逗号分隔，可选）',
      integrationBlockedByPlaceholder: '如 s0, s1（为空表示无前置阻塞）',
      integrationMergedLabel: '已合入 integration 的切片（服务端真源，只读）',
      integrationMergedPlaceholder: '无已合入切片',
      integrationFrontierLabel: '当前 frontier（服务端真源，只读）',
      integrationCircuitBreakerLabel: '熔断状态（服务端真源，只读）',
      integrationMergeAuthLabel: '人工已授权本 Spec 内部 slice ↔ integration merge（仅记录授权，dashboard 不执行 merge）',
      integrationMergeScopePlaceholder: '授权范围说明（如 s1-s3 内部合入）',
      integrationParentRoleHint: '当前为主任务（Spec 总控模式）：仅准备 integration 分支 worktree，不绑定 Slice ID；主 Agent 将结合云效平级 Slice 子任务与 .scratch/ 本地切片文档调度子代理。',
      integrationParentRefPrefix: '已自动关联主任务',
      prActionModeLabel: 'PR 处理模式',
      prActionModeReview: '纯评审（默认只读 · 独立 detached worktree）',
      prActionModeModify: '需要修改代码（独立 worktree · 严禁直接修改主仓库）',
      specVariantsLabel: '规范环境版本（多选，每版独立生成，不合并）',
      specVariantCore: 'core（规范本体 + agent 优化 · /code-review 即放行）',
      specVariantDsh: 'dsh（DSH 严格纪律 · 评审 subagent 拓扑）',
      specVariantBot: 'bot（双 Bot · 人工复制评审请求到独立 bot 会话）',
      specVariantDispatchNote: 'DSH 会话只允许派发 dsh 那份；未选 dsh 时其余版本仅供复制，派发按钮禁用。',
      specVariantDispatchBlocked: '未选择 dsh 规范版本，禁止把 core / bot 提示词误派到 DSH 会话。请勾选 dsh，或复制其余版本到对应环境。',
      specVariantCopy: '复制此版本',
      reviewHandoffAction: '质量评审交接',
      reviewHandoffTitle: '独立只读质量评审交接',
      reviewHandoffNoOrder: '该任务尚未生成派工单或尚未准备工作区，请先通过「开始/继续」创建派工单。',
      reviewHandoffIsolationNotice: '施工上下文严禁自审自签。dsh 拓扑由施工会话调用 subagent 工具，以全新上下文启动只读评审者；生成后派工单将置为「待质量评审」，评审报告经 HEAD 与 git status 一致性校验后才可放行。',
      reviewHandoffBotNotice: '施工上下文严禁自审自签。bot 拓扑请复制完整评审提示词到独立 bot 会话执行；生成后派工单将置为「待质量评审」，评审报告经 HEAD 与 git status 一致性校验后才可放行。',
      reviewSpecLabel: 'Spec 路径 / 链接（可选）',
      reviewSpecPlaceholder: '如 HdbsSteveRogers/project/SPEC.md 或 .codex-tasks/.../SPEC.md',
      reviewVerificationLabel: '研发自报验证（将自动标注为「待复核声明」，仅供参考）',
      reviewVerificationPlaceholder: '填写实跑的 build/test/lint 命令、结果与总耗时…',
      reviewTopologyLabel: '评审拓扑（按规范变体）',
      reviewTopologyCore: 'core · 会话内 /code-review 即放行',
      reviewTopologyDsh: 'dsh · 施工会话 spawn 评审 subagent（推荐）',
      reviewTopologyBot: 'bot · 人工复制评审请求到独立 bot 会话',
      reviewTopologySingle: 'dsh · 施工会话 spawn 评审 subagent（推荐）',
      reviewTopologyDual: 'bot · 人工复制评审请求到独立 bot 会话（双 Bot）',
      reviewHandoffCoreNotice: 'core 拓扑下 /code-review 即最终质量门：无需独立评审交接与报告校验。',
      reviewGenerateBtn: '重新生成独立只读评审交接包',
      reviewAutoGeneratedHint: '已自动生成交接包（派工单已置为「待质量评审」）。可复制评审提示词给施工会话派发评审；如需补充 Spec/自报验证后可点击下方按钮重新生成。',
      reviewCopyPromptBtn: '复制完整评审提示词',
      reviewPromptOutputLabel: '评审交接提示词',
      reviewDualRequestLabel: 'bot 评审请求模板（人工复制到独立 bot 会话）',
      reviewVerifyTitle: '校验评审报告（HEAD 与只读一致性）',
      reviewVerifyPlaceholder: '粘贴独立评审输出的四级结论报告（含评审分支、评审时 HEAD、结论、git status 前后对比）…',
      reviewVerifyBtn: '校验报告并更新状态',
      assignedToLabel: '负责人',
      participantsLabel: '参与人',
      trackersLabel: '抄送',
      trackers: '抄送',
      createWorkItemAction: '新建工作项',
      createWorkItemSubmit: '创建',
      createWorkItemTitle: '新建工作项',
      editWorkItemAction: '编辑工作项',
      editWorkItemTitle: '编辑工作项',
      workitemBasicSection: '基本信息',
      workitemMetaHint: '除项目、类型、创建人和时间戳外，其余元信息可编辑并与详情面板保持一致。',
      labelsLoading: '正在读取项目标签…',
      labelsLoadError: '读取项目标签失败：',
      labelsSelectPlaceholder: '搜索并选择标签',
      workitemFieldsUnavailable: '缺少项目或工作项类型，无法读取字段配置。',
      workitemFieldsLoadError: '读取工作项字段配置失败：',
      customFieldsLoading: '正在读取字段配置…',
      workitemPeopleSection: '人员',
      editWorkItemIntroHint: '修改保存后将同步到云效，并刷新当前工作项。',
      createWorkItemIntroHint: '填写工作项信息并将同步到云效；标题为必填项，代码关联可选。',
      relationExistingTitle: '已关联代码',
      relationAddTitle: '新增代码关联',
      refreshDetailAction: '刷新详情',
      defaultTypeSuffix: '（默认）',
      descriptionMarkdown: '描述（Markdown）',
      descriptionOptional: '描述（可选）',
      descriptionPlaceholder: '输入工作项描述',
      keywordPlaceholder: '按标题或编号搜索',
      searchAction: '查询',
      workitemScopeLabel: '工作项范围',
      scopeRelated: '与我有关',
      scopeAll: '全部工作项',
      scopeAssigned: '我负责',
      scopeParticipant: '我参与',
      plannedStartLabel: '计划开始时间',
      plannedEndLabel: '计划完成时间',
      subjectLabel: '标题',
      subjectPlaceholder: '输入工作项标题',
      missingFields: '缺少：',
      workitemCategoryLabel: '工作项大类',
      workitemTypesLoading: '正在读取项目工作项类型…',
      workitemTypesLoadError: '加载工作项类型失败：',
      workflowStatusesLoadError: '加载工作流状态失败：',
      workitemCreateError: '创建工作项失败，请重试。',
      workitemUpdateError: '保存工作项失败，请重试。',
      membersLoading: '正在加载项目成员…',
      membersAvailable: '可选项目成员',
      membersLoadError: '加载项目成员失败：',
      pickerNoMatch: '无匹配项目成员',
      pickerUseTypedId: '使用输入的用户 ID：',
      pickerSearchPlaceholder: '搜索姓名并选择',
      pickerParticipantsPlaceholder: '搜索并添加参与人',
      pickerTrackersPlaceholder: '搜索并添加抄送人',
      remove: '移除',
      relationsSection: '关联代码资源',
      relationLoading: '正在读取关联代码…',
      relationLoadError: '读取关联代码失败：',
      relationEmpty: '暂无关联代码资源，可在「编辑工作项」中添加分支、提交或合并请求关联。',
      relationCategoryLabel: '关联类型',
      relationCategoryBranch: '分支',
      relationCategoryCommit: '提交',
      relationCategoryMergeRequest: '合并请求',
      relationIdentifierBranch: '分支名',
      relationIdentifierCommit: '提交 SHA',
      relationIdentifierMergeRequest: '合并请求局部 ID',
      relationOpenResource: '打开',
      relationOpenRepo: '打开仓库',
      relationCreator: '关联人',
      relationPendingRemove: '保存后解除',
      relationRemove: '解除',
      relationUndoRemove: '撤销',
      unknownRepository: '未知代码库',
      relationSelectRepo: '请选择代码库',
      relationReposLoading: '正在加载代码库…',
      relationReposError: '加载代码库失败：',
      relationSelectBranch: '请选择分支',
      relationBranchesLoading: '加载分支中…',
      relationBranchesError: '加载分支失败：',
      relationDefaultBranchSuffix: '（默认）',
      relationBranchesHasMore: '仅显示前 100 个分支。',
      relationEntryLabel: '代码关联',
      relationRemoveRow: '移除',
      relationAddRow: '＋ 添加代码关联',
      relationTitleLabel: '资源标题（可选）',
      relationTitlePlaceholder: '例如：feat/login',
      relationUrlLabel: '直达链接（可选）',
      relationEditorHint: '云效不支持直接把“仓库”作为外部资源关联；这里通过关联仓库下的分支、提交或合并请求建立工作项与仓库的关联，可添加多条关联多个仓库。',
      relationExistingEmpty: '当前没有已关联的代码资源。',
      relationValidationFailed: '代码关联校验失败：',
      relationUnlinkTitle: '解除代码关联',
      relationUnlinkConfirm: '确认解除该工作项的这条代码关联吗？解除后该工作项将不再与该代码资源关联。',
      relationUnlinkSubmit: '解除关联',
      relationUnlinkError: '解除代码关联失败：',
      prCreateAction: '新建合并请求',
      prCreateTitle: '新建合并请求',
      prCreateSubmit: '创建',
      prCreating: '正在创建…',
      prCreateError: '创建合并请求失败，请重试。',
      prTitleLabel: '标题',
      prTitlePlaceholder: '合并请求标题',
      prSourceBranch: '源分支',
      prTargetBranch: '目标分支',
      prWorkItemsLabel: '关联工作项 ID（可选）',
      prWorkItemsPlaceholder: '逗号分隔的工作项 ID',
      prReviewersLabel: '评审人用户 ID（可选）',
      prReviewersPlaceholder: '逗号分隔的用户 ID',
    }

    const en = {
      title: 'Git workbench',
      back: 'Back to conversation',
      accountSelect: 'Select Git account',
      addAccount: 'Add Git account',
      manageAccounts: 'Manage accounts',
      accountListTitle: 'Manage Git accounts',
      accountListEmpty: 'No Git accounts configured yet.',
      currentAccount: 'Active',
      backToList: 'Back to list',
      close: 'Close',
      emptyTitle: 'No Git accounts yet',
      emptyDescription: 'Choose a Git hosting platform and configure an account. Account details and the current selection are stored only on this machine.',
      formTitle: 'Add Git account',
      platform: 'Hosting platform',
      username: 'Username',
      usernamePlaceholder: 'Enter the account username',
      token: 'Access token',
      tokenPlaceholder: 'Enter an access token',
      tokenHint: 'The token is written only to local credential storage, never to ordinary account configuration.',
      save: 'Save account',
      cancel: 'Cancel',
      edit: 'Edit',
      delete: 'Delete',
      editFormTitle: 'Edit Git account',
      editTokenHint: 'Leave blank to keep the current access token; enter a new one to replace it.',
      saveChanges: 'Save changes',
      confirmDeleteTitle: 'Delete account',
      confirmDeleteDescription: 'The account and its locally stored access token will be removed. This cannot be undone.',
      confirmDeleteAction: 'Delete account',
      editError: 'The account changes could not be saved. Try again.',
      deleteError: 'The account could not be deleted. Try again.',
      loading: 'Reading local accounts…',
      unavailable: 'Local account configuration is unavailable.',
      readonly: 'The current configuration is read-only, so accounts and selection cannot be saved.',
      configuredNote: 'Account details and the current selection are stored locally; access tokens stay in credential storage.',
      required: 'Enter both a username and an access token.',
      duplicate: 'This username is already added for the selected platform.',
      tokenSaveError: 'The access token could not be saved. Check that credential storage is available.',
      accountSaveError: 'The account details could not be saved. Try again.',
      selectionSaveError: 'The current account selection could not be saved. Try again.',
      codeupOAuthTitle: 'Yunxiao web sign-in',
      codeupOAuthDescription: 'Open the Yunxiao authorization page in your browser. After you approve, sign-in completes automatically and you do not need to paste an access token.',
      codeupOAuthLogin: 'Sign in with Yunxiao',
      codeupOAuthReauthorize: 'Reauthorize Yunxiao account',
      codeupOAuthStarting: 'Preparing Yunxiao authorization…',
      codeupOAuthPending: 'Complete the Yunxiao authorization in your browser. If it did not open automatically, use the authorization link below.',
      codeupOAuthOpenPage: 'Open Yunxiao authorization page',
      codeupOAuthCancel: 'Cancel authorization',
      codeupOAuthConnected: 'Signed in with a Yunxiao account',
      codeupOAuthLogout: 'Sign out of Yunxiao',
      codeupOAuthLoggingOut: 'Signing out of Yunxiao…',
      codeupOAuthNotConnected: 'This account is not signed in through the Yunxiao web flow yet.',
      codeupOAuthFailed: 'Yunxiao authorization failed. Please try again.',
      codeupOAuthTimeout: 'Timed out waiting for Yunxiao authorization. Please start again.',
      codeupOAuthStatusError: 'Could not read the Yunxiao authorization status. Please try again.',
      codeupOAuthDefaultUser: 'Yunxiao account',
      codeupOAuthManualDivider: 'Or enter a personal access token manually',
      codeupOAuthLogoutError: 'Could not sign out of Yunxiao. Please try again.',
      branchLinkTitle: 'Linked branches',
      branchLinkAction: 'Link branch',
      branchLinkHint: 'Associate this work item with a repository branch. A linked branch is used when the task repository is cloned.',
      branchLinkLoadError: 'Could not load linked branches.',
      branchLinkReposError: 'Could not load repositories.',
      branchLinkBranchesError: 'Could not load branches.',
      branchLinkChooseRequired: 'Choose a repository and a branch first.',
      branchLinkDuplicate: 'This branch is already linked to this work item.',
      branchLinkSuccess: 'Branch linked to this work item.',
      branchLinkFailure: 'Could not link the branch. Please try again.',
      branchLinkUnlinked: 'Branch link removed.',
      branchLinkUnlinkFailure: 'Could not remove the branch link. Please try again.',
      branchLinkBranchDefault: ' (default branch)',
      branchLinkModalTitle: 'Link branch',
      branchLinkLinkedTitle: 'Linked branches',
      branchLinkLinkedLoading: 'Loading linked branches…',
      branchLinkLinkedEmpty: 'No branch is linked to this work item yet.',
      branchLinkUnlinkBusy: 'Removing link…',
      branchLinkUnlink: 'Unlink',
      branchLinkAddTitle: 'Add a branch link',
      branchLinkRepoLabel: 'Repository',
      branchLinkRepoSearchPlaceholder: 'Type a repository name and press Enter',
      branchLinkSearch: 'Search',
      branchLinkRepoLoading: 'Loading repositories…',
      branchLinkRepoPlaceholder: 'Choose a repository',
      branchLinkFilterPlaceholder: 'Filter…',
      branchLinkFilterEmpty: 'No matches',
      branchLinkRepoEmpty: 'No matching repositories.',
      branchLinkRepoMore: 'Only the first 100 repositories are listed. Search to narrow the list.',
      branchLinkBranchLabel: 'Branch',
      branchLinkBranchSearchPlaceholder: 'Type a branch name and press Enter',
      branchLinkBranchPlaceholder: 'Choose a repository first',
      branchLinkBranchLoading: 'Loading branches…',
      branchLinkBranchEmpty: 'No matching branches.',
      branchLinkBranchMore: 'Only the first 100 branches are listed. Search to narrow the list.',
      branchLinkSubmitting: 'Linking branch…',
      branchLinkSubmit: 'Link to this work item',
      issues: 'Codeup work items',
      githubIssues: 'GitHub issues',
      organization: 'Organization',
      owner: 'Owner',
      allOwners: 'All owners',
      project: 'Project',
      repository: 'Repository',
      allProjects: 'All projects',
      allRepositories: 'All repositories',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      issuesLoading: 'Loading Codeup work items…',
      githubIssuesLoading: 'Loading GitHub issues…',
      issueCount: 'work items',
      githubIssueCount: 'issues',
      totalPrefix: 'Total',
      loadedCount: 'Loaded',
      countingTotal: 'Counting total…',
      noIssues: 'No matching work items',
      noIssuesDescription: 'Try another scope, organization, or project.',
      noGithubIssues: 'No matching issues',
      noGithubIssuesDescription: 'Try switching owner or repository, or create an issue on GitHub and refresh.',
      selectIssuePrompt: 'Select a work item on the left to view its description',
      unsupportedIssues: 'Issue loading is not connected for this platform',
      unsupportedDescription: 'Codeup (Yunxiao Projex) work items and GitHub issues are currently supported.',
      issueUnavailable: 'The current connection cannot load work items.',
      hostNotLoaded: 'The workbench background service is not loaded. Restart DSH Desktop, then refresh the page and retry.',
      retry: 'Retry',
      truncated: 'Results may be incomplete because a single query hit its safety cap (too many pages or work items). Select one project to narrow the scan.',
      expand: 'View details',
      collapse: 'Hide details',
      detailLoading: 'Loading details…',
      detailError: 'Could not load details.',
      description: 'Description',
      noDescription: 'No description.',
      serialNumber: 'Number',
      type: 'Type',
      typeBug: 'Bug',
      typeTask: 'Task',
      typeReq: 'Requirement',
      typeIssue: 'Issue',
      status: 'Status',
      assignedTo: 'Assignee',
      participants: 'Participants',
      creator: 'Creator',
      updatedAt: 'Updated',
      createdAt: 'Created',
      labels: 'Labels',
      otherFields: 'Other fields',
      openInCodeup: 'Open in Yunxiao',
      openInGitHub: 'Open on GitHub',
      issueCopyLink: 'Copy link',
      relationAssigned: 'Assigned',
      relationParticipant: 'Participating',
      actionStart: 'Start',
      actionContinue: 'Continue',
      actionHandle: 'Handle',
      cloneModalTitleStart: 'Start task',
      cloneModalTitleContinue: 'Continue task',
      cloneLoading: 'Checking associated repositories and creating a git worktree named after the task ID…',
      cloneLoadingWithBase: 'Checking associated repositories and creating a git worktree from the specified base branch…',
      cloneNoRepos: 'This task has no associated repository. Please associate one first.',
      cloneTargetDir: 'Target directory',
      cloneBranchInfo: 'Development branch',
      cloneBaseBranchInfo: 'Base branch',
      baseBranchLabel: 'Base branch (optional)',
      baseBranchPlaceholder: 'Leave blank for default branch (e.g. feat/xxx or origin/feat/xxx)',
      baseBranchHint: 'Leave blank to branch from the default branch; used when creating a new task branch/worktree, reused as-is if already created.',
      baseBranchClear: 'Clear base branch',
      cloneStatusCloned: 'Cloned',
      cloneStatusExists: 'Already exists (skipped)',
      cloneStatusFailed: 'Failed',
      cloneStatusWorktreeCreated: 'Task worktree created',
      cloneStatusWorktreeReused: 'Task worktree reused',
      cloneAllSuccess: 'Associated repositories are ready.',
      clonePartialFailure: 'Some repositories failed to clone. Check permissions or local directories and retry.',
      cloneError: 'Could not clone associated repositories.',
      cloneOpeningWorkspace: 'Opening workspace for the repository…',
      cloneStartingAgent: 'Starting the task session…',
      cloneWorkspaceError: 'Repositories are ready, but opening the workspace failed.',
      skillKickoffError: 'The workspace opened, but sending the message failed.',
      sessionUnavailable: 'The workspace opened, but automatic message sending is unavailable in this environment (remote.session missing).',
      promptSettings: 'Prompt templates',
      promptSettingsTitle: 'Auto-send message settings',
      promptSettingsEnabled: 'Automatically create a new session and send a message on Start / Continue / Handle',
      promptSettingsConfirm: 'Preview and allow editing before sending',
      promptSettingsTabTaskStart: 'Task · Start',
      promptSettingsTabTaskContinue: 'Task · Continue',
      promptSettingsTabPrHandle: 'PR · Handle',
      promptSettingsTemplateLabel: 'Message template',
      promptSettingsTemplatePlaceholder: 'Enter the message template sent to AI (leave blank for default)…',
      promptSettingsVarsHint: 'Click a variable to insert into the template:',
      promptSettingsReset: 'Reset default',
      promptSettingsSave: 'Save settings',
      promptSettingsSaveError: 'Could not save message settings. Try again.',
      promptSettingsReadonly: 'Configuration is read-only, so message settings cannot be saved.',
      promptPreviewHint: 'Workspace is ready. Review or edit the message below, then open the workspace and send it to AI:',
      taskPromptPreviewHint: 'Review or edit the options and message below. Confirming prepares the task worktree, opens the workspace, and sends it to AI:',
      promptPreviewSend: 'Send message',
      promptPreviewSkip: 'Skip and open workspace only',
      promptPreviewModel: 'Session model',
      promptPreviewModelDefault: 'Default model',
      promptPreviewModelLoading: 'Loading models…',
      promptPreviewModelUnavailable: 'Could not load the model list; this session will use the default model.',
      promptPreviewReasoning: 'Reasoning effort',
      promptPreviewReasoningDefault: 'Default',
      copyCode: 'Copy code',
      copied: 'Copied',
      footnotes: 'Footnotes',
      noOrganizations: 'No Yunxiao organizations are available to this account.',
      noProjects: 'No projects are available in this organization.',
      noRepositories: 'No accessible GitHub repositories were found for this account.',
      loadMore: 'Load more',
      loadingMore: 'Loading more work items…',
      loadingMoreGithub: 'Loading more issues…',
      noMoreIssues: 'All work items loaded',
      noMoreGithubIssues: 'All issues loaded',
      loadMoreError: 'Could not load more work items.',
      loadMoreGithubError: 'Could not load more issues.',
      viewModeSelect: 'Switch view',
      viewTasks: 'View tasks',
      viewRepos: 'View repositories',
      repos: 'Codeup repositories',
      githubRepos: 'GitHub repositories',
      reposLoading: 'Loading Codeup repositories…',
      githubReposLoading: 'Loading GitHub repositories…',
      repoCount: 'repositories',
      noRepos: 'No matching repositories',
      noReposDescription: 'Try switching organization or clearing the search filter, then refresh.',
      noGithubReposDescription: 'Try switching owner or clearing the search filter, then refresh.',
      selectRepoPrompt: 'Select a repository on the left to view its details',
      repoSearchPlaceholder: 'Search repositories…',
      repoUnavailable: 'The current connection cannot load repositories.',
      unsupportedRepos: 'Repository loading is not connected for this platform',
      unsupportedReposDescription: 'Codeup (Yunxiao) and GitHub repositories are currently supported.',
      loadingMoreRepos: 'Loading more repositories…',
      noMoreRepos: 'All repositories loaded',
      loadMoreReposError: 'Could not load more repositories.',
      repoVisibility: 'Visibility',
      visibilityPrivate: 'Private',
      visibilityInternal: 'Internal',
      visibilityPublic: 'Public',
      repoArchived: 'Archived',
      repoFork: 'Fork',
      repoDefaultBranch: 'Default branch',
      repoLanguage: 'Language',
      repoNamespace: 'Namespace',
      repoCloneUrls: 'Clone URLs',
      repoCloneHttps: 'HTTPS',
      repoCloneSsh: 'SSH',
      repoCopyAddress: 'Copy address',
      viewRepoPrs: 'View merge requests',
      repoDescription: 'Description',
      repoNoDescription: 'No description.',
      repoStars: 'Stars',
      repoForks: 'Forks',
      repoOpenIssues: 'Open issues',
      cloneToLocal: 'Clone to local',
      cloningToLocal: 'Cloning…',
      repoCloneModalTitle: 'Clone repository',
      repoCloneLoading: 'Cloning repository to ~/project…',
      repoCloneNotFound: 'No clone URL was found for this repository.',
      repoCloneSuccess: 'Repository cloned locally.',
      repoCloneExists: 'Repository already exists locally.',
      repoCloneFailed: 'Failed to clone repository. Check permissions or local directory and retry.',
      repoCloneError: 'Could not clone repository.',
      repoCreateWorkspacePrompt: 'Open the default session workspace (~/agent-home)?',
      repoCreateWorkspaceConfirm: 'Yes',
      repoCreateWorkspaceCancel: 'No',
      viewPrs: 'View PRs',
      prs: 'Codeup merge requests',
      githubPrs: 'GitHub pull requests',
      prsLoading: 'Loading Codeup merge requests…',
      githubPrsLoading: 'Loading GitHub pull requests…',
      prCount: 'PRs',
      noPrs: 'No matching pull requests',
      noPrsDescription: 'Try switching organization, repository, state, or clearing search, then refresh.',
      noGithubPrsDescription: 'Try switching owner, repository, state, or clearing search, then refresh.',
      selectPrPrompt: 'Select a pull request on the left to view its details',
      prSearchPlaceholder: 'Search PRs…',
      prUnavailable: 'The current connection cannot load pull requests.',
      unsupportedPrs: 'Pull request loading is not connected for this platform',
      unsupportedPrsDescription: 'Codeup merge requests and GitHub pull requests are currently supported.',
      loadingMorePrs: 'Loading more pull requests…',
      noMorePrs: 'All pull requests loaded',
      loadMorePrsError: 'Could not load more pull requests.',
      prState: 'PR state',
      prStateAll: 'All states',
      prStateOpen: 'Open',
      prStateMerged: 'Merged',
      prStateClosed: 'Closed',
      prDraft: 'Draft',
      prConflict: 'Conflicts',
      prBranches: 'Branches',
      prAuthor: 'Author',
      prReviewers: 'Reviewers',
      prAssignees: 'Assignees',
      prMergedAt: 'Merged at',
      prComments: 'Comments',
      prCommits: 'Commits',
      prDiffStats: 'Changes',
      prFilesChanged: 'files',
      prDescription: 'PR description',
      prTruncated: 'Results may be incomplete because there are many repositories or pull requests. Select a single repository to see all PRs.',
      prStartModalTitle: 'Handle PR',
      prStartLoading: 'Cloning the PR repository to ~/project…',
      workflowModeLabel: 'Execution mode',
      workflowModeDirect: 'direct (single ticket / hotfix, default origin/master)',
      workflowModeIntegration: 'integration (multi-slice Spec, integration + slice worktrees)',
      workflowOrderLabel: 'Workflow order',
      workflowStatusLabel: 'Status',
      workflowPromptSourceError: 'Could not load prompt template truth-source; rendering stopped (no static fallback).',
      workflowPromptCustomNote: 'Custom templates override only the body; v3 runtime boundaries and safety gates cannot be bypassed.',
      workflowPromptLoading: 'Loading default prompt templates from truth-source…',
      integrationSlugLabel: 'Feature slug',
      integrationSlugPlaceholder: 'e.g. order-v3',
      integrationBranchLabel: 'Integration branch',
      integrationBranchPlaceholder: 'e.g. feat/order-v3 (or feat/order-v3-integration on collision)',
      integrationSliceIdLabel: 'Slice ID',
      integrationSliceIdPlaceholder: 'e.g. s1',
      integrationSliceBranchLabel: 'Slice branch',
      integrationSliceBranchPlaceholder: 'e.g. feat/order-v3-slice-01',
      integrationTriageLabel: 'Triage status',
      integrationBlockedByLabel: 'Blocked by slices (comma-separated, optional)',
      integrationBlockedByPlaceholder: 'e.g. s0, s1',
      integrationMergedLabel: 'Merged slices (server truth, read-only)',
      integrationMergedPlaceholder: 'No merged slices',
      integrationFrontierLabel: 'Current frontier (server truth, read-only)',
      integrationCircuitBreakerLabel: 'Circuit breaker (server truth, read-only)',
      integrationMergeAuthLabel: 'Owner authorized internal slice ↔ integration merge (recorded only; dashboard never merges)',
      integrationMergeScopePlaceholder: 'Authorization scope',
      integrationParentRoleHint: 'Parent Spec orchestrator mode: prepares only the integration worktree with no Slice ID; the lead agent dispatches subagents for flat Slice tickets.',
      integrationParentRefPrefix: 'Linked parent task',
      prActionModeLabel: 'PR mode',
      prActionModeReview: 'Review only (read-only detached worktree, default)',
      prActionModeModify: 'Modify code (isolated worktree; never edit main repo)',
      specVariantsLabel: 'Spec variants (multi-select; one independent prompt each)',
      specVariantCore: 'core (base spec · /code-review is the quality gate)',
      specVariantDsh: 'dsh (DSH strict discipline · reviewer subagent topology)',
      specVariantBot: 'bot (dual-bot · hand-copy review request to a separate bot session)',
      specVariantDispatchNote: 'Only the dsh copy may be dispatched to a DSH session; without dsh, other copies are copy-only and dispatch is disabled.',
      specVariantDispatchBlocked: 'The dsh spec variant is not selected. Refusing to dispatch a core / bot prompt to a DSH session; select dsh or copy the prompt to its own environment.',
      specVariantCopy: 'Copy this variant',
      reviewHandoffAction: 'Review handoff',
      reviewHandoffTitle: 'Independent read-only quality review handoff',
      reviewHandoffNoOrder: 'No workflow order found for this task yet. Start or continue the task first.',
      reviewHandoffIsolationNotice: 'Self-review is forbidden. In dsh topology, the implementer session uses the subagent tool to start a read-only reviewer with a fresh context. The order moves to 待质量评审; release requires HEAD and git-status consistency checks.',
      reviewHandoffBotNotice: 'Self-review is forbidden. In bot topology, copy the full review prompt into a separate bot session. The order moves to 待质量评审; release requires HEAD and git-status consistency checks.',
      reviewSpecLabel: 'Spec path / URL (optional)',
      reviewSpecPlaceholder: 'e.g. .codex-tasks/.../SPEC.md',
      reviewVerificationLabel: 'Self-reported verification (marked as unverified claim)',
      reviewVerificationPlaceholder: 'Commands, real results, and duration…',
      reviewTopologyLabel: 'Review topology (by spec variant)',
      reviewTopologyCore: 'core · in-session /code-review is enough',
      reviewTopologyDsh: 'dsh · implementer spawns reviewer subagent (recommended)',
      reviewTopologyBot: 'bot · hand-copy review request to separate bot session',
      reviewTopologySingle: 'dsh · implementer spawns reviewer subagent (recommended)',
      reviewTopologyDual: 'bot · dual-bot hand-copied review request',
      reviewHandoffCoreNotice: 'core topology: /code-review is the final gate; no independent review handoff or report verification needed.',
      reviewGenerateBtn: 'Regenerate read-only review handoff',
      reviewAutoGeneratedHint: 'Handoff packet auto-generated (order is now pending review). Copy the prompt to the implementer session, or regenerate after filling Spec/self-reported verification.',
      reviewCopyPromptBtn: 'Copy full review prompt',
      reviewPromptOutputLabel: 'Review handoff prompt',
      reviewDualRequestLabel: 'Bot review request template (copy to separate bot session)',
      reviewVerifyTitle: 'Verify review report (HEAD & read-only status)',
      reviewVerifyPlaceholder: 'Paste the independent review report here…',
      reviewVerifyBtn: 'Verify report & update status',
      assignedToLabel: 'Assignee',
      participantsLabel: 'Participants',
      trackersLabel: 'Trackers',
      trackers: 'Trackers',
      createWorkItemAction: 'New work item',
      createWorkItemSubmit: 'Create',
      createWorkItemTitle: 'New work item',
      editWorkItemAction: 'Edit work item',
      editWorkItemTitle: 'Edit work item',
      workitemBasicSection: 'Basic information',
      workitemMetaHint: 'All metadata except project, type, creator, and timestamps is editable and matches the details panel.',
      labelsLoading: 'Loading project labels…',
      labelsLoadError: 'Could not load project labels: ',
      labelsSelectPlaceholder: 'Search and select labels',
      workitemFieldsUnavailable: 'Missing project or work item type; cannot load field configuration.',
      workitemFieldsLoadError: 'Could not load work item field configuration: ',
      customFieldsLoading: 'Loading field configuration…',
      workitemPeopleSection: 'People',
      editWorkItemIntroHint: 'Changes are synced to Yunxiao on save and the work item reloads.',
      createWorkItemIntroHint: 'The new work item is synced to Yunxiao. Title is required; code links are optional.',
      relationExistingTitle: 'Linked code',
      relationAddTitle: 'Add code link',
      refreshDetailAction: 'Refresh details',
      defaultTypeSuffix: ' (default)',
      descriptionMarkdown: 'Description (Markdown)',
      descriptionOptional: 'Description (optional)',
      descriptionPlaceholder: 'Enter a work item description',
      keywordPlaceholder: 'Search by title or serial',
      searchAction: 'Search',
      workitemScopeLabel: 'Work item scope',
      scopeRelated: 'Related to me',
      scopeAll: 'All work items',
      scopeAssigned: 'Assigned to me',
      scopeParticipant: 'Participating',
      plannedStartLabel: 'Planned start',
      plannedEndLabel: 'Planned end',
      subjectLabel: 'Title',
      subjectPlaceholder: 'Enter a work item title',
      missingFields: 'Missing: ',
      workitemCategoryLabel: 'Work item category',
      workitemTypesLoading: 'Loading work item types…',
      workitemTypesLoadError: 'Could not load work item types: ',
      workflowStatusesLoadError: 'Could not load workflow statuses: ',
      workitemCreateError: 'Could not create the work item. Retry.',
      workitemUpdateError: 'Could not save the work item. Retry.',
      membersLoading: 'Loading project members…',
      membersAvailable: 'Project members available',
      membersLoadError: 'Could not load project members: ',
      pickerNoMatch: 'No matching project member',
      pickerUseTypedId: 'Use typed user ID: ',
      pickerSearchPlaceholder: 'Search and select a person',
      pickerParticipantsPlaceholder: 'Search and add participants',
      pickerTrackersPlaceholder: 'Search and add trackers',
      remove: 'Remove',
      relationsSection: 'Linked code resources',
      relationLoading: 'Loading linked code…',
      relationLoadError: 'Could not load linked code: ',
      relationEmpty: 'No linked code resources yet. Add branch, commit, or merge request links in Edit work item.',
      relationCategoryLabel: 'Link type',
      relationCategoryBranch: 'Branch',
      relationCategoryCommit: 'Commit',
      relationCategoryMergeRequest: 'Merge request',
      relationIdentifierBranch: 'Branch name',
      relationIdentifierCommit: 'Commit SHA',
      relationIdentifierMergeRequest: 'Merge request local ID',
      relationOpenResource: 'Open',
      relationOpenRepo: 'Open repository',
      relationCreator: 'Linked by',
      relationPendingRemove: 'Will be removed on save',
      relationRemove: 'Unlink',
      relationUndoRemove: 'Undo',
      unknownRepository: 'Unknown repository',
      relationSelectRepo: 'Select a repository',
      relationReposLoading: 'Loading repositories…',
      relationReposError: 'Could not load repositories: ',
      relationSelectBranch: 'Select a branch',
      relationBranchesLoading: 'Loading branches…',
      relationBranchesError: 'Could not load branches: ',
      relationDefaultBranchSuffix: ' (default)',
      relationBranchesHasMore: 'Only the first 100 branches are shown.',
      relationEntryLabel: 'Code link',
      relationRemoveRow: 'Remove',
      relationAddRow: '+ Add code link',
      relationTitleLabel: 'Resource title (optional)',
      relationTitlePlaceholder: 'e.g. feat/login',
      relationUrlLabel: 'Direct link (optional)',
      relationEditorHint: 'Yunxiao cannot directly link a repository as an external resource; branches, commits, and merge requests are linked instead. Add multiple rows to link multiple repositories.',
      relationExistingEmpty: 'No linked code resources yet.',
      relationValidationFailed: 'Code link validation failed: ',
      relationUnlinkTitle: 'Unlink code resource',
      relationUnlinkConfirm: 'Unlink this code resource from the work item? The work item will no longer be associated with it.',
      relationUnlinkSubmit: 'Unlink',
      relationUnlinkError: 'Could not unlink the code resource: ',
      prCreateAction: 'New merge request',
      prCreateTitle: 'New merge request',
      prCreateSubmit: 'Create',
      prCreating: 'Creating…',
      prCreateError: 'Could not create the merge request. Retry.',
      prTitleLabel: 'Title',
      prTitlePlaceholder: 'Merge request title',
      prSourceBranch: 'Source branch',
      prTargetBranch: 'Target branch',
      prWorkItemsLabel: 'Linked work item IDs (optional)',
      prWorkItemsPlaceholder: 'Comma-separated work item IDs',
      prReviewersLabel: 'Reviewer user IDs (optional)',
      prReviewersPlaceholder: 'Comma-separated user IDs',
    }
    // Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    const PLATFORMS = [
      { id: 'github', name: 'GitHub' },
      { id: 'gitlab', name: 'GitLab' },
      { id: 'gitee', name: 'Gitee' },
      { id: 'codeup', name: 'Codeup' },
    ]

    const SUPPORTED_ISSUE_PLATFORMS = new Set(['codeup', 'github'])

    function platformName(id) {
      return PLATFORMS.find(platform => platform.id === id)?.name ?? id
    }

    function tokenRef(id) {
      return `DSH_GIT_WORKBENCH_${id.replaceAll('-', '_').toUpperCase()}`
    }

    function BranchIcon({ size = 20 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round',
        strokeLinejoin: 'round', 'aria-hidden': true,
      },
      h('circle', { cx: 7, cy: 5, r: 2.2 }),
      h('circle', { cx: 7, cy: 19, r: 2.2 }),
      h('circle', { cx: 17, cy: 12, r: 2.2 }),
      h('path', { d: 'M7 7.2v9.6M17 9.8V8.5A2.5 2.5 0 0 0 14.5 6H12' }))
    }

    function PlusIcon() {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round',
        'aria-hidden': true,
      }, h('path', { d: 'M12 5v14M5 12h14' }))
    }

    function EditIcon({ size = 14 } = {}) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round',
        strokeLinejoin: 'round', 'aria-hidden': true,
      },
      h('path', { d: 'M12 20h9' }),
      h('path', { d: 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z' }))
    }

    function TrashIcon({ size = 14 } = {}) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round',
        strokeLinejoin: 'round', 'aria-hidden': true,
      },
      h('path', { d: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6' }),
      h('path', { d: 'M10 11v5M14 11v5' }))
    }

    function CloseIcon() {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round',
        'aria-hidden': true,
      }, h('path', { d: 'M3.5 3.5l9 9M12.5 3.5l-9 9' }))
    }

    function ChevronDownIcon({ open = false }) {
      return h('svg', {
        width: 12, height: 12, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round',
        strokeLinejoin: 'round', 'aria-hidden': true,
        className: `${CN}__selectChevron ${open ? 'is-open' : ''}`.trim(),
      }, h('path', { d: 'm4 6 4 4 4-4' }))
    }

    function ExternalIcon() {
      return h('svg', {
        width: 13, height: 13, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round',
        strokeLinejoin: 'round', 'aria-hidden': true,
      },
      h('path', { d: 'M14 4h6v6M20 4l-9 9' }),
      h('path', { d: 'M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5' }))
    }

    function RefreshIcon() {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round',
        strokeLinejoin: 'round', 'aria-hidden': true,
      }, h('path', { d: 'M20 6v5h-5M4 18v-5h5M18.5 9A7 7 0 0 0 6 6.5L4 11M5.5 15A7 7 0 0 0 18 17.5l2-4.5' }))
    }

    function DownloadIcon() {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round',
        strokeLinejoin: 'round', 'aria-hidden': true,
      },
      h('path', { d: 'M12 4v11m0 0-4-4m4 4 4-4' }),
      h('path', { d: 'M4 17v1.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V17' }))
    }

    function CopyIcon() {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round',
        strokeLinejoin: 'round', 'aria-hidden': true,
      },
      h('rect', { x: 9, y: 9, width: 12, height: 12, rx: 2 }),
      h('path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }))
    }

    function MessageIcon({ size = 14 } = {}) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round',
        strokeLinejoin: 'round', 'aria-hidden': true,
      },
      h('path', { d: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z' }),
      h('path', { d: 'M8 9h8M8 13h5' }))
    }

    function copyText(text) {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        return Promise.reject(new Error('clipboard unavailable'))
      }
      return navigator.clipboard.writeText(text)
    }

    function optionId(value) {
      if (value && typeof value === 'object') return String(value.id ?? value.value ?? '')
      return value === undefined || value === null ? '' : String(value)
    }

    /**
     * Native DSH dropdown backed by `@deepseek-ai/dsh-client-ui-primitives` Menu,
     * with a styled `<select>` fallback when primitives are unavailable.
     */
    function NativeSelect({
      id,
      value,
      options,
      onChange,
      disabled = false,
      ariaLabel,
      placeholder = '',
      className = '',
      align = 'start',
      anchorRef,
    }) {
      const [open, setOpen] = React.useState(false)
      const list = Array.isArray(options) ? options : []
      const selected = optionId(value)
      const current = list.find(item => optionId(item.value ?? item.id) === selected) || list[0]
      const displayLabel = current?.label ?? placeholder
      const isDisabled = disabled || list.length === 0

      if (DshMenu) {
        const menuItems = list.map(item => ({
          id: optionId(item.value ?? item.id),
          label: item.label,
        }))
        return h(DshMenu, {
          open: open && !isDisabled,
          onClose: () => setOpen(false),
          items: menuItems,
          selectedId: selected,
          onSelect: (picked) => {
            setOpen(false)
            if (isDisabled) return
            const next = optionId(picked)
            if (next !== selected) onChange(next)
          },
          align,
          portal: true,
          dense: true,
          listClassName: `${CN}__selectMenu`,
          anchor: h('button', {
            type: 'button',
            id,
            ref: anchorRef,
            role: 'combobox',
            className: `${CN}__selectTrigger ${open && !isDisabled ? 'is-open' : ''} ${className}`.trim(),
            disabled: isDisabled,
            'aria-haspopup': 'menu',
            'aria-expanded': open && !isDisabled,
            'aria-label': ariaLabel,
            title: displayLabel || ariaLabel || '',
            onClick: () => { if (!isDisabled) setOpen(prev => !prev) },
          },
          h('span', { className: `${CN}__selectLabel` }, displayLabel),
          h(ChevronDownIcon, { open: open && !isDisabled })),
        })
      }

      return h('select', {
        id,
        ref: anchorRef,
        className: `${CN}__selectFallback ${className}`.trim(),
        value: selected,
        disabled: isDisabled,
        'aria-label': ariaLabel,
        onChange: event => onChange(event.target.value),
      }, list.map(item => {
        const itemValue = optionId(item.value ?? item.id)
        return h('option', { key: itemValue, value: itemValue }, item.label)
      }))
    }

    /**
     * Dropdown with a built-in search box for long option lists. Uses the same
     * trigger styling as NativeSelect but renders its own popup so options can
     * be filtered by label.
     */
    function FilterableSelect({
      id,
      value,
      options,
      onChange,
      disabled = false,
      ariaLabel,
      placeholder = '',
      className = '',
      searchPlaceholder = '',
      emptyText = '',
    }) {
      const [open, setOpen] = React.useState(false)
      const [query, setQuery] = React.useState('')
      const list = Array.isArray(options) ? options : []
      const selected = optionId(value)
      const current = list.find(item => optionId(item.value ?? item.id) === selected)
      const displayLabel = current?.label ?? placeholder
      const isDisabled = disabled || list.length === 0
      const normalizedQuery = query.trim().toLowerCase()
      const filtered = normalizedQuery
        ? list.filter(item => String(item.label ?? '').toLowerCase().includes(normalizedQuery))
        : list

      const pick = React.useCallback((item) => {
        const next = optionId(item.value ?? item.id)
        setOpen(false)
        if (next !== selected) onChange(next)
      }, [onChange, selected])

      React.useEffect(() => {
        if (!open) return
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            setOpen(false)
          }
        }
        window.addEventListener('keydown', onKeyDown, true)
        return () => window.removeEventListener('keydown', onKeyDown, true)
      }, [open])

      return h('div', { className: `${CN}__filterable` },
        h('button', {
          type: 'button',
          id,
          role: 'combobox',
          className: `${CN}__selectTrigger ${open && !isDisabled ? 'is-open' : ''} ${className}`.trim(),
          disabled: isDisabled,
          'aria-haspopup': 'listbox',
          'aria-expanded': open && !isDisabled,
          'aria-label': ariaLabel,
          title: displayLabel || ariaLabel || '',
          onClick: () => {
            if (isDisabled) return
            setQuery('')
            setOpen(prev => !prev)
          },
        },
          h('span', { className: `${CN}__selectLabel` }, displayLabel),
          h(ChevronDownIcon, { open: open && !isDisabled })),
        open && !isDisabled && h('div', { className: `${CN}__selectBackdrop`, onClick: () => setOpen(false) }),
        open && !isDisabled && h('div', { className: `${CN}__selectPanel`, role: 'listbox', 'aria-label': ariaLabel },
          h('input', {
            type: 'search',
            className: `${CN}__selectSearch`,
            value: query,
            placeholder: searchPlaceholder,
            'aria-label': searchPlaceholder || ariaLabel,
            autoFocus: true,
            onChange: event => setQuery(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Enter' && filtered.length === 1) {
                event.preventDefault()
                pick(filtered[0])
              }
            },
          }),
          h('div', { className: `${CN}__selectOptions` },
            filtered.length === 0 && h('div', { className: `${CN}__selectEmpty` }, emptyText),
            filtered.map(item => {
              const itemValue = optionId(item.value ?? item.id)
              const isSelected = itemValue === selected
              return h('button', {
                key: itemValue,
                type: 'button',
                role: 'option',
                'aria-selected': isSelected,
                className: `${CN}__selectOption${isSelected ? ' is-selected' : ''}`,
                onClick: () => pick(item),
              }, item.label)
            }),
          ),
        ),
      )
    }

    /**
     * Pure Modal backed by DSH native `primitives.Modal`, with an accessible
     * dialog overlay fallback when primitives are unavailable.
     */
    function DialogModal({ open, title, closeLabel, onClose, footer, className = '', children }) {
      React.useEffect(() => {
        if (!open || DshModal || typeof window === 'undefined') return
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            onClose()
          }
        }
        window.addEventListener('keydown', onKeyDown, true)
        return () => window.removeEventListener('keydown', onKeyDown, true)
      }, [open, onClose])

      if (!open) return null
      if (DshModal) {
        return h(DshModal, {
          open: true,
          className: `${CN}__modal ${className}`.trim(),
          contentClassName: `${CN}__modalContent`,
          title,
          closeLabel,
          onClose,
          footer,
        }, children)
      }
      return h('div', { className: `${CN}__modalBackdrop`, role: 'presentation', onClick: onClose },
        h('div', {
          className: `${CN}__modalDialog ${className}`.trim(),
          role: 'dialog',
          'aria-modal': true,
          'aria-label': typeof title === 'string' ? title : undefined,
          onClick: event => event.stopPropagation(),
        },
        h('div', { className: `${CN}__modalHeader` },
          h('h2', { className: `${CN}__modalTitle` }, title),
          h('button', {
            type: 'button',
            className: `${CN}__iconButton`,
            onClick: onClose,
            'aria-label': closeLabel,
            title: closeLabel,
          }, h(CloseIcon)),
        ),
        h('div', { className: `${CN}__modalBody` }, children),
        footer && h('div', { className: `${CN}__modalFooter` }, footer)),
      )
    }

    async function callRpc(rpc, endpoint, payload, signal) {
      let result
      try {
        result = await rpc.call(RPC_CHANNEL, endpoint, payload, signal)
      } catch (error) {
        // An unregistered Host channel falls through to the SPA fallback, which
        // rejects POST with 405. This means the Host still runs an older module
        // generation; surface an actionable hint instead of the raw transport text.
        const message = error instanceof Error ? error.message : String(error)
        if (/transport failure/i.test(message) && /HTTP\s+(404|405)\b/.test(message)) {
          const hint = new Error('host-not-loaded')
          hint.code = 'host-not-loaded'
          throw hint
        }
        throw error
      }
      if (!result?.ok) {
        const code = result?.error?.code || 'internal'
        const message = result?.error?.message || ''
        if (code === 'bad-request' && message === '不支持的工作台请求。') {
          const hint = new Error('host-not-loaded')
          hint.code = 'host-not-loaded'
          throw hint
        }
        const error = new Error(message)
        error.code = code
        throw error
      }
      return result.value
    }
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
    // Pure rich-text (HTML / JsonML -> Markdown) normalization shared by the
// host-side Codeup API and the browser bundle. The client cannot ESM-import
// this file (it is a single-file __ModuleLoader__ script), so build.mjs
// inlines it into dist/client.js at its injection marker.
// Keep this file dependency-free.

function asString(value) {
  if (typeof value === 'string') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}


const HTML_VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
])

const HTML_SKIP_TAGS = new Set(['script', 'style', 'noscript', 'template'])

const HTML_NAMED_ENTITIES = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  ldquo: '\u201c',
  rdquo: '\u201d',
  lsquo: '\u2018',
  rsquo: '\u2019',
  mdash: '\u2014',
  ndash: '\u2013',
  hellip: '\u2026',
  copy: '\u00a9',
  reg: '\u00ae',
  trade: '\u2122',
}

function decodeHtmlEntities(text) {
  if (!text || !text.includes('&')) return text
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    if (entity[0] === '#') {
      const isHex = entity[1] === 'x' || entity[1] === 'X'
      const code = Number.parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10)
      if (!Number.isInteger(code) || code < 0 || code > 0x10ffff) return match
      if (code === 0xa0) return ' '
      try { return String.fromCodePoint(code) } catch { return match }
    }
    const lower = entity.toLowerCase()
    return Object.hasOwn(HTML_NAMED_ENTITIES, lower) ? HTML_NAMED_ENTITIES[lower] : match
  })
}

function stripInvisibleChars(text) {
  return String(text || '').replace(/\u00a0/g, ' ').replace(/[\u200b-\u200d\ufeff]/g, '')
}

function safeHttpUrl(url) {
  const trimmed = asString(url).trim()
  if (!trimmed) return ''
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : ''
  } catch {
    return ''
  }
}

function findHtmlTagEnd(html, startIndex) {
  let quote = ''
  for (let i = startIndex; i < html.length; i += 1) {
    const ch = html[i]
    if (quote) {
      if (ch === quote) quote = ''
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '>') {
      return i
    }
  }
  return -1
}

function parseHtmlAttrs(raw) {
  const attrs = {}
  if (!raw) return attrs
  const attrRe = /([A-Za-z_:@][A-Za-z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  let match
  while ((match = attrRe.exec(raw)) !== null) {
    const name = match[1].toLowerCase()
    const val = match[2] ?? match[3] ?? match[4] ?? ''
    attrs[name] = decodeHtmlEntities(val)
  }
  return attrs
}

function parseHtmlToAst(html) {
  const root = { tag: 'root', attrs: {}, children: [] }
  const stack = [root]
  let i = 0
  const len = html.length

  while (i < len) {
    const lt = html.indexOf('<', i)
    if (lt < 0) {
      if (i < len) stack[stack.length - 1].children.push(decodeHtmlEntities(html.slice(i)))
      break
    }
    if (lt > i) {
      stack[stack.length - 1].children.push(decodeHtmlEntities(html.slice(i, lt)))
    }
    if (html.startsWith('<!--', lt)) {
      const endComment = html.indexOf('-->', lt + 4)
      i = endComment >= 0 ? endComment + 3 : len
      continue
    }
    if (html[lt + 1] === '!' || html[lt + 1] === '?') {
      const gt = findHtmlTagEnd(html, lt + 2)
      i = gt >= 0 ? gt + 1 : len
      continue
    }
    const gt = findHtmlTagEnd(html, lt + 1)
    if (gt < 0) {
      stack[stack.length - 1].children.push(decodeHtmlEntities(html.slice(lt)))
      break
    }
    const rawTag = html.slice(lt + 1, gt).trim()
    if (!rawTag) {
      i = gt + 1
      continue
    }
    if (rawTag[0] === '/') {
      const closeName = rawTag.slice(1).trim().split(/\s+/, 1)[0].toLowerCase()
      for (let s = stack.length - 1; s >= 1; s -= 1) {
        if (stack[s].tag === closeName) {
          stack.length = s
          break
        }
      }
      i = gt + 1
      continue
    }
    const tagMatch = /^([A-Za-z][A-Za-z0-9:_-]*)([\s\S]*)$/.exec(rawTag)
    if (!tagMatch) {
      stack[stack.length - 1].children.push(decodeHtmlEntities(html.slice(lt, gt + 1)))
      i = gt + 1
      continue
    }
    const tag = tagMatch[1].toLowerCase()
    let attrPart = tagMatch[2] || ''
    const selfClosing = /\/\s*$/.test(attrPart)
    if (selfClosing) attrPart = attrPart.replace(/\/\s*$/, '')

    if (HTML_SKIP_TAGS.has(tag)) {
      if (!selfClosing) {
        const closeRe = new RegExp(`</${tag}\\s*>`, 'i')
        const rest = html.slice(gt + 1)
        const closeMatch = closeRe.exec(rest)
        i = closeMatch ? gt + 1 + closeMatch.index + closeMatch[0].length : len
      } else {
        i = gt + 1
      }
      continue
    }
    const node = { tag, attrs: parseHtmlAttrs(attrPart), children: [] }
    stack[stack.length - 1].children.push(node)
    if (!selfClosing && !HTML_VOID_TAGS.has(tag) && stack.length < 128) {
      stack.push(node)
    }
    i = gt + 1
  }
  return root
}

function jsonMLToAst(node, depth = 0) {
  if (typeof node === 'string') return node
  if (!Array.isArray(node) || node.length === 0 || depth > 64) return ''
  const tag = typeof node[0] === 'string' ? node[0].toLowerCase() : 'span'
  let attrs = {}
  let startIndex = 1
  if (node[1] && typeof node[1] === 'object' && !Array.isArray(node[1])) {
    attrs = Object.fromEntries(
      Object.entries(node[1]).map(([key, val]) => [key.toLowerCase(), typeof val === 'string' ? val : String(val ?? '')]),
    )
    startIndex = 2
  }
  if (HTML_SKIP_TAGS.has(tag)) return ''
  const children = []
  for (let idx = startIndex; idx < node.length; idx += 1) {
    const child = jsonMLToAst(node[idx], depth + 1)
    if (child !== '') children.push(child)
  }
  return { tag, attrs, children }
}

function extractPreText(node) {
  if (typeof node === 'string') return node
  if (!node || typeof node !== 'object') return ''
  if (node.tag === 'br') return '\n'
  const inner = (node.children || []).map(extractPreText).join('')
  if (node.tag === 'p' || node.tag === 'div') return `${inner}\n`
  return inner
}

function detectCodeLanguage(node) {
  const candidates = [node?.attrs?.['data-language'], node?.attrs?.class]
  for (const child of node?.children || []) {
    if (child && typeof child === 'object' && child.tag === 'code') {
      candidates.push(child.attrs?.['data-language'], child.attrs?.class)
    }
  }
  for (const raw of candidates) {
    const text = asString(raw).trim()
    if (!text) continue
    const match = /(?:^|\s)(?:language|lang)-([A-Za-z0-9_+#.-]+)/i.exec(text)
    if (match) return match[1]
    if (/^[A-Za-z0-9_+#.-]+$/.test(text) && !text.includes('4ever')) return text
  }
  return ''
}

function wrapInlineMarker(content, marker) {
  const cleaned = stripInvisibleChars(content)
  const core = cleaned.trim()
  if (!core) return ''
  const lead = /^\s/.test(cleaned) ? ' ' : ''
  const trail = /\s$/.test(cleaned) ? ' ' : ''
  return `${lead}${marker}${core}${marker}${trail}`
}

function wrapInlineCode(content) {
  const cleaned = stripInvisibleChars(content)
  const core = cleaned.trim()
  if (!core) return ''
  const lead = /^\s/.test(cleaned) ? ' ' : ''
  const trail = /\s$/.test(cleaned) ? ' ' : ''
  let ticks = '`'
  while (core.includes(ticks)) ticks += '`'
  const pad = core.startsWith('`') || core.endsWith('`') ? ' ' : ''
  return `${lead}${ticks}${pad}${core}${pad}${ticks}${trail}`
}

function cleanBlockLines(text) {
  return stripInvisibleChars(text)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function renderAstToMarkdown(root) {
  const codeBlocks = []

  function renderChildren(children, listDepth) {
    return (children || []).map(child => renderNode(child, listDepth)).join('')
  }

  function renderList(listNode, ordered, listDepth) {
    const items = []
    let index = 1
    const indent = '  '.repeat(listDepth)

    for (const child of listNode.children || []) {
      if (!child || typeof child !== 'object') continue
      if (child.tag === 'ul' || child.tag === 'ol') {
        const nested = renderList(child, child.tag === 'ol', listDepth + 1)
        if (nested) items.push(nested)
        continue
      }
      if (child.tag !== 'li') continue

      let checkbox = ''
      const checkedAttr = child.attrs?.['data-checked']
      if (checkedAttr === 'true') checkbox = '[x] '
      else if (checkedAttr === 'false') checkbox = '[ ] '

      const inlineChildren = []
      const nestedLists = []
      for (const liChild of child.children || []) {
        if (liChild && typeof liChild === 'object' && (liChild.tag === 'ul' || liChild.tag === 'ol')) {
          nestedLists.push(liChild)
        } else if (liChild && typeof liChild === 'object' && liChild.tag === 'input' && liChild.attrs?.type === 'checkbox') {
          if (!checkbox) checkbox = Object.hasOwn(liChild.attrs, 'checked') ? '[x] ' : '[ ] '
        } else {
          inlineChildren.push(liChild)
        }
      }

      const body = cleanBlockLines(renderChildren(inlineChildren, listDepth))
      const nestedParts = nestedLists
        .map(sub => renderList(sub, sub.tag === 'ol', listDepth + 1))
        .filter(Boolean)

      if (!body && nestedParts.length === 0) continue

      const bullet = ordered ? `${index++}. ` : '- '
      const lines = body ? body.split('\n') : ['']
      const firstLine = `${indent}${bullet}${checkbox}${lines[0]}`
      const continuationIndent = `${indent}${' '.repeat(bullet.length)}`
      const restLines = lines.slice(1).map(line => (line ? `${continuationIndent}${line}` : ''))
      const entry = [firstLine, ...restLines, ...nestedParts].join('\n')
      items.push(entry)
    }

    if (items.length === 0) return ''
    const rendered = items.join('\n')
    return listDepth === 0 ? `\n\n${rendered}\n\n` : rendered
  }

  function renderTable(tableNode, listDepth) {
    const rows = []
    const collectRows = (node) => {
      if (!node || typeof node !== 'object') return
      if (node.tag === 'tr') {
        const cells = []
        for (const cell of node.children || []) {
          if (!cell || typeof cell !== 'object') continue
          if (cell.tag !== 'th' && cell.tag !== 'td') continue
          const cellText = cleanBlockLines(renderChildren(cell.children, listDepth))
            .replace(/\n+/g, ' ')
            .replace(/\|/g, '\\|')
          cells.push(cellText)
        }
        if (cells.some(Boolean)) rows.push(cells)
        return
      }
      for (const child of node.children || []) collectRows(child)
    }
    collectRows(tableNode)
    if (rows.length === 0) return ''

    const colCount = Math.max(...rows.map(row => row.length))
    const padRow = row => `| ${Array.from({ length: colCount }, (_, idx) => row[idx] || '').join(' | ')} |`
    const header = padRow(rows[0])
    const separator = `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`
    const body = rows.slice(1).map(padRow)
    return `\n\n${[header, separator, ...body].join('\n')}\n\n`
  }

  function renderNode(node, listDepth) {
    if (typeof node === 'string') {
      return stripInvisibleChars(node).replace(/[ \t\r\n]+/g, ' ')
    }
    if (!node || typeof node !== 'object') return ''
    const { tag, attrs = {}, children = [] } = node

    if (tag === 'br') return '\n'
    if (tag === 'hr') return '\n\n---\n\n'
    if (tag === 'pre') {
      const rawCode = stripInvisibleChars(extractPreText(node)).replace(/\r\n?/g, '\n').replace(/\n$/, '')
      if (!rawCode.trim()) return ''
      const lang = detectCodeLanguage(node)
      let fence = '```'
      while (rawCode.includes(fence)) fence += '`'
      const block = `${fence}${lang}\n${rawCode}\n${fence}`
      const token = `\u0000CB${codeBlocks.length}\u0000`
      codeBlocks.push(block)
      return `\n\n${token}\n\n`
    }
    if (tag === 'code') return wrapInlineCode(renderChildren(children, listDepth))
    if (tag === 'strong' || tag === 'b') return wrapInlineMarker(renderChildren(children, listDepth), '**')
    if (tag === 'em' || tag === 'i') return wrapInlineMarker(renderChildren(children, listDepth), '*')
    if (tag === 'del' || tag === 's' || tag === 'strike') return wrapInlineMarker(renderChildren(children, listDepth), '~~')
    if (tag === 'a') {
      const href = safeHttpUrl(attrs.href)
      const label = cleanBlockLines(renderChildren(children, listDepth)).replace(/\n+/g, ' ')
      if (!href) return label
      return `[${label || href}](${href})`
    }
    if (tag === 'img') {
      const src = safeHttpUrl(attrs.src)
      const alt = stripInvisibleChars(attrs.alt || '').trim().replace(/\]/g, '\\]')
      if (!src) return alt
      return `![${alt}](${src})`
    }
    if (/^h[1-6]$/.test(tag)) {
      const level = Number(tag[1])
      const text = cleanBlockLines(renderChildren(children, listDepth)).replace(/\n+/g, ' ')
      return text ? `\n\n${'#'.repeat(level)} ${text}\n\n` : ''
    }
    if (tag === 'blockquote') {
      const inner = cleanBlockLines(renderChildren(children, listDepth))
      if (!inner) return ''
      const quoted = inner.split('\n').map(line => (line ? `> ${line}` : '>')).join('\n')
      return `\n\n${quoted}\n\n`
    }
    if (tag === 'ul') return renderList(node, false, listDepth)
    if (tag === 'ol') return renderList(node, true, listDepth)
    if (tag === 'table') return renderTable(node, listDepth)
    if (tag === 'p') {
      const inner = cleanBlockLines(renderChildren(children, listDepth))
      return inner ? `\n\n${inner}\n\n` : ''
    }
    if (tag === 'div') {
      const inner = renderChildren(children, listDepth)
      return inner.trim() ? `\n\n${inner.trim()}\n\n` : ''
    }
    return renderChildren(children, listDepth)
  }

  let output = renderNode(root, 0)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => {
      const trimmedEnd = line.replace(/[ \t]+$/, '')
      return /^ {2,}(?:[-*+]|\d+\.)\s/.test(trimmedEnd) ? trimmedEnd : trimmedEnd.replace(/^[ \t]+/, '')
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  for (let idx = 0; idx < codeBlocks.length; idx += 1) {
    output = output.replace(`\u0000CB${idx}\u0000`, () => codeBlocks[idx])
  }
  return output.trim()
}

function htmlToMarkdown(html) {
  if (typeof html !== 'string' || !html.trim()) return ''
  return renderAstToMarkdown(parseHtmlToAst(html))
}

function jsonMLToMarkdown(jsonML) {
  if (!Array.isArray(jsonML) || jsonML.length === 0) return ''
  const ast = jsonMLToAst(jsonML)
  return ast && typeof ast === 'object' ? renderAstToMarkdown(ast) : ''
}

function parseRichTextEnvelope(value) {
  let obj = null
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    obj = value
  } else if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null
    try {
      const parsed = JSON.parse(trimmed)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) obj = parsed
    } catch {
      return null
    }
  }
  if (!obj) return null
  let jsonMLValue = obj.jsonMLValue
  if (typeof jsonMLValue === 'string') {
    try {
      const parsed = JSON.parse(jsonMLValue)
      jsonMLValue = Array.isArray(parsed) ? parsed : null
    } catch {
      jsonMLValue = null
    }
  }
  const hasHtmlValue = typeof obj.htmlValue === 'string'
  const hasJsonMLValue = Array.isArray(jsonMLValue)
  if (!hasHtmlValue && !hasJsonMLValue) return null
  return {
    htmlValue: hasHtmlValue ? obj.htmlValue : '',
    jsonMLValue: hasJsonMLValue ? jsonMLValue : null,
  }
}

function looksLikeHtmlDocument(text) {
  const trimmed = text.trim()
  if (!trimmed.startsWith('<') || !trimmed.endsWith('>')) return false
  return /^<(?:article|p|div|section|main|ul|ol|h[1-6]|blockquote|table|pre)\b/i.test(trimmed)
}

function normalizeRichDescription(rawDescription, rawFormatType = null) {
  const formatType = asString(rawFormatType).trim() || null
  const envelope = parseRichTextEnvelope(rawDescription)
  if (envelope) {
    const fromHtml = envelope.htmlValue ? htmlToMarkdown(envelope.htmlValue) : ''
    const converted = fromHtml || (envelope.jsonMLValue ? jsonMLToMarkdown(envelope.jsonMLValue) : '')
    return {
      description: converted,
      formatType: converted ? 'MARKDOWN' : formatType,
    }
  }

  const text = asString(rawDescription)
  if (!stripInvisibleChars(text).trim()) {
    return { description: '', formatType }
  }

  const upperFormat = (formatType || '').toUpperCase()
  if (upperFormat === 'RICHTEXT' || upperFormat === 'HTML') {
    const hasHtmlSyntax = /<\/?[a-z][\w:-]*(?:\s[^<>]*)?\/?>/i.test(text) || /&(?:#x[0-9a-f]+|#\d+|nbsp|amp|lt|gt|quot|apos);/i.test(text)
    if (hasHtmlSyntax) {
      const converted = htmlToMarkdown(text)
      return {
        description: converted,
        formatType: converted ? 'MARKDOWN' : formatType,
      }
    }
    return { description: stripInvisibleChars(text).trim() ? text : '', formatType }
  }

  if (upperFormat !== 'MARKDOWN' && looksLikeHtmlDocument(text)) {
    const converted = htmlToMarkdown(text)
    return {
      description: converted,
      formatType: converted ? 'MARKDOWN' : formatType,
    }
  }

  return { description: text, formatType }
}
    // Pure integration parent/slice relation & naming resolver shared by
// dsh-dev-dashboard (host + browser bundle) and git-workflow-mcp.
// Keep this file dependency-free so build.mjs can inline it cleanly.

const BUSINESS_CODE_LEADING_RE = /^\s*([A-Za-z][A-Za-z0-9]{1,15}-\d{1,4}-\d{1,5})(?=$|[\s:：\-_/【\[（(])/
const BUSINESS_CODE_GLOBAL_RE = /\b([A-Za-z][A-Za-z0-9]{1,15}-\d{1,4}-\d{1,5})\b/g
const SERIAL_TOKEN_GLOBAL_RE = /#\d+|\b[A-Za-z][A-Za-z0-9_]*-\d+\b/g
const SLICE_TITLE_RE = /\[\s*slice\s*0*(\d+)\s*\]/i
const SLICE_FILE_RE = /(?:^|[\/\-_\s\[])slice[-_]?0*(\d+)(?=$|[\/\-_\s\].])/i
const BACKUP_ISSUE_NUM_RE = /issues\/0*(\d+)-/i
const MARKDOWN_HEADING_RE = /^\s{0,3}#{1,6}\s/
const PARENT_SLICE_HEADING_RE = /^\s{0,3}#{1,6}\s*(?:Slice\s*任务|Slice\s*列表|Slices?|切片(?:任务|列表)?|Tickets?|子任务)(?=$|[\s（(【:：—-])/i
const PARENT_REF_LINE_RE = /(?:Spec\s*)?(?:主任务|父任务|parent(?:\s+task)?)\s*[:：]?\s*([^\n。；;]+)/gi
const BLOCKED_BY_LABEL = '(?:block(?:ed)?\\s*[-_\\s]?by|前置切片|前置依赖|依赖切片|阻塞于|阻塞)'
const BLOCKED_BY_HEADING_RE = new RegExp(`^\\s{0,3}#{1,6}\\s*[*_]*\\s*${BLOCKED_BY_LABEL}(?=\\s*$|[\\s:：*_(（【|—-、])`, 'i')
const BLOCKED_BY_INLINE_RE = new RegExp(`^\\s*(?:[-*+>]+\\s*|\\d+\\.\\s*)*(?:\\*\\*|__)?\\s*${BLOCKED_BY_LABEL}\\s*(?:\\*\\*|__)?\\s*[:：]`, 'i')
const PASSIVE_BLOCKED_RE = /被\s*([^。；;\n（）()]{1,120}?)\s*阻塞/g
const SLICE_REF_RE = /\[\s*slice\s*0*(\d+)\s*\]|\bslice[-_\s]?0*(\d+)\b|\bs0*(\d+)\b|#\d+|\b[A-Za-z][A-Za-z0-9_]*(?:-[A-Za-z0-9]+)+\b/gi
const SHORT_CODE_TOKEN_RE = /(?:^|[^A-Za-z0-9])(\d{2,5})(?=$|[^A-Za-z0-9])/g
const IGNORE_BLOCKED_TOKENS = new Set(['none', 'null', 'n/a', 'na', '无', '无依赖', '无前置依赖'])

function slugifyFeatureSlug(raw) {
  return String(raw || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
}

function extractBusinessCode(text) {
  const match = BUSINESS_CODE_LEADING_RE.exec(String(text || ''))
  return match ? match[1].toUpperCase() : ''
}

function extractShortCode(businessCode) {
  const match = /-(\d{2,5})$/.exec(String(businessCode || '').trim())
  return match ? match[1] : ''
}

function extractBusinessPrefix(businessCode) {
  const match = /^([A-Za-z][A-Za-z0-9]{1,15}-\d{1,4}-)/.exec(String(businessCode || '').trim())
  return match ? match[1].toUpperCase() : ''
}

function buildSliceBranchName(featureSlug, sliceId) {
  const slug = slugifyFeatureSlug(featureSlug)
  const rawSlice = String(sliceId || '').trim()
  if (!slug || !rawSlice) return ''
  const numMatch = /^(?:s|slice[-_]?)0*(\d+)$/i.exec(rawSlice)
  if (numMatch) return `feat/${slug}-slice-${numMatch[1].padStart(2, '0')}`
  const cleanSlice = slugifyFeatureSlug(rawSlice)
  return cleanSlice ? `feat/${slug}-slice-${cleanSlice}` : ''
}

function deriveFeatureSlugFromTask(task, existingSlug = '') {
  const persisted = slugifyFeatureSlug(existingSlug)
  if (persisted) return persisted
  const title = String(task?.title || task?.subject || '')
  const business = slugifyFeatureSlug(extractBusinessCode(title))
  if (business) return business
  const serial = slugifyFeatureSlug(task?.serialNumber || task?.id)
  return serial || 'feature'
}

function extractSliceIdFromTitle(title) {
  const match = SLICE_TITLE_RE.exec(String(title || ''))
  return match ? `s${Number(match[1])}` : ''
}

function extractParentRefsFromDescription(description) {
  const text = String(description || '')
  const refs = []
  const push = (value) => {
    const clean = String(value || '').trim().toUpperCase()
    if (clean && !refs.includes(clean)) refs.push(clean)
  }
  for (const match of text.matchAll(PARENT_REF_LINE_RE)) {
    const tail = match[1] || ''
    for (const biz of tail.matchAll(BUSINESS_CODE_GLOBAL_RE)) push(biz[1])
    for (const ser of tail.matchAll(SERIAL_TOKEN_GLOBAL_RE)) {
      const token = ser[0].toUpperCase()
      if (!refs.some(existing => existing.includes(token))) push(token)
    }
  }
  return refs
}

function extractSliceIdFromDescription(description) {
  const lines = String(description || '').split(/\r?\n/)
  let inSliceListSection = false
  for (const line of lines) {
    if (PARENT_SLICE_HEADING_RE.test(line)) { inSliceListSection = true; continue }
    if (MARKDOWN_HEADING_RE.test(line)) { inSliceListSection = false; continue }
    if (inSliceListSection) continue
    const titleMatch = SLICE_TITLE_RE.exec(line)
    if (titleMatch) return `s${Number(titleMatch[1])}`
    if (/(?:ticket|\.md|local\s+backup|切片)/i.test(line)) {
      const fileMatch = SLICE_FILE_RE.exec(line)
      if (fileMatch) return `s${Number(fileMatch[1])}`
      const issueMatch = BACKUP_ISSUE_NUM_RE.exec(line)
      if (issueMatch) return `s${Number(issueMatch[1])}`
    }
  }
  return ''
}

function parseParentSliceList(description) {
  const lines = String(description || '').split(/\r?\n/)
  const entries = []
  let collecting = false
  for (const line of lines) {
    if (PARENT_SLICE_HEADING_RE.test(line)) { collecting = true; continue }
    if (!collecting) continue
    if (MARKDOWN_HEADING_RE.test(line)) break
    const listMatch = /^\s*(?:[-*+]|\d+\.)\s+(.+)$/.exec(line)
    if (!listMatch) continue
    const body = listMatch[1].trim()
    if (!body) continue
    const order = entries.length + 1
    const explicitSlice = SLICE_TITLE_RE.exec(body) || SLICE_FILE_RE.exec(body)
    const sliceId = explicitSlice ? `s${Number(explicitSlice[1])}` : `s${order}`
    const bizMatches = [...body.matchAll(BUSINESS_CODE_GLOBAL_RE)].map(m => m[1].toUpperCase())
    const businessCode = bizMatches[0] || ''
    const serialMatches = [...body.matchAll(SERIAL_TOKEN_GLOBAL_RE)]
      .map(m => m[0].toUpperCase())
      .filter(token => !businessCode || !businessCode.includes(token))
    const serialNumber = serialMatches[0] || ''
    const blockedByRaw = extractBlockedByRawTokens(body)
    entries.push({
      order,
      sliceId,
      businessCode,
      shortCode: extractShortCode(businessCode),
      serialNumber,
      blockedByRaw,
      rawLine: body,
    })
  }
  return entries
}

function pushUniqueToken(refs, value) {
  const cleaned = String(value || '').trim()
  if (!cleaned) return
  if (IGNORE_BLOCKED_TOKENS.has(cleaned.toLowerCase())) return
  if (!refs.includes(cleaned)) refs.push(cleaned)
}

function collectRefsFromFragment(fragment, refs, includeShortCodes = false) {
  const text = String(fragment || '')
  if (!text.trim()) return
  let matchedAnyStructured = false
  for (const match of text.matchAll(SLICE_REF_RE)) {
    matchedAnyStructured = true
    if (match[1] || match[2] || match[3]) {
      pushUniqueToken(refs, `s${Number(match[1] || match[2] || match[3])}`)
    } else {
      pushUniqueToken(refs, match[0])
    }
  }
  if (includeShortCodes || !matchedAnyStructured) {
    const stripped = text.replace(SLICE_REF_RE, ' ')
    for (const num of stripped.matchAll(SHORT_CODE_TOKEN_RE)) {
      pushUniqueToken(refs, num[1])
    }
  }
}

function extractBlockedByRawTokens(description) {
  const text = String(description || '')
  const lines = text.split(/\r?\n/)
  const fragments = []
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const inline = line.match(BLOCKED_BY_INLINE_RE)
    if (inline) {
      fragments.push({ text: line.slice(inline[0].length), shortCodes: false })
      continue
    }
    if (BLOCKED_BY_HEADING_RE.test(line)) {
      const sameLine = line.replace(BLOCKED_BY_HEADING_RE, '').replace(/^[*_:\s：]+|[*_]+$/g, '')
      if (sameLine.trim()) fragments.push({ text: sameLine, shortCodes: false })
      for (let cursor = index + 1; cursor < lines.length && !MARKDOWN_HEADING_RE.test(lines[cursor]); cursor += 1) {
        fragments.push({ text: lines[cursor], shortCodes: false })
      }
    }
  }
  for (const passive of text.matchAll(PASSIVE_BLOCKED_RE)) {
    fragments.push({ text: passive[1] || '', shortCodes: true })
  }
  const refs = []
  for (const fragment of fragments) {
    collectRefsFromFragment(fragment.text, refs, fragment.shortCodes)
  }
  return refs
}

function inferTaskActionKind(task) {
  const stageId = String(task?.statusStageId || '').trim()
  if (stageId === '2') return 'continue'
  if (stageId === '1') return 'start'
  const statusName = String(task?.status?.name || task?.status?.displayName || task?.statusName || task?.status || '').trim().toLowerCase()
  if (['处理中', '开发中', '研发中', 'in progress', 'doing'].includes(statusName)) return 'continue'
  return 'start'
}

function normalizeTextDesc(raw, formatType, normalizeDescription) {
  if (typeof normalizeDescription === 'function') {
    const out = normalizeDescription(raw, formatType)
    return typeof out === 'string' ? out : String(out?.description || '')
  }
  return String(raw || '')
}

function summarizeTask(raw, normalizeDescription) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const title = String(src.title || src.subject || '').trim()
  const serialNumber = String(src.serialNumber || '').trim()
  const id = String(src.id || '').trim()
  const description = normalizeTextDesc(src.description, src.formatType, normalizeDescription)
  const businessCode = extractBusinessCode(title)
  const statusName = String(src.status?.name || src.status?.displayName || src.statusName || (typeof src.status === 'string' ? src.status : '') || '').trim()
  return {
    raw: src,
    id,
    serialNumber,
    title,
    description,
    businessCode,
    shortCode: extractShortCode(businessCode),
    businessPrefix: extractBusinessPrefix(businessCode),
    statusStageId: String(src.statusStageId || '').trim(),
    statusName,
    labels: Array.isArray(src.labels) ? src.labels : [],
    spaceId: String(src.space?.id || src.project?.id || '').trim(),
    webUrl: String(src.webUrl || src.url || src.htmlUrl || '').trim(),
  }
}

function mergeIssueAndDetail(issue, detail, normalizeDescription) {
  const base = issue && typeof issue === 'object' ? issue : {}
  const full = detail && typeof detail === 'object' ? detail : {}
  return summarizeTask({
    ...base,
    ...full,
    title: full.title || full.subject || base.title || base.subject || '',
    serialNumber: full.serialNumber || base.serialNumber || '',
    description: full.description || base.description || '',
    formatType: full.formatType || base.formatType || null,
    statusStageId: full.statusStageId || base.statusStageId || '',
    status: full.status || base.status || null,
    labels: (Array.isArray(full.labels) && full.labels.length > 0 ? full.labels : base.labels) || [],
    space: full.space || base.space || null,
    project: full.project || base.project || null,
  }, normalizeDescription)
}

function taskMatchesToken(task, rawToken) {
  const token = String(rawToken || '').trim().replace(/^#/, '').toUpperCase()
  if (!token) return false
  const serial = task.serialNumber.replace(/^#/, '').toUpperCase()
  if (serial && serial === token) return true
  if (task.businessCode && task.businessCode.toUpperCase() === token) return true
  if (task.id && task.id.toUpperCase() === token) return true
  return false
}

function isSameTask(left, right) {
  if (!left || !right) return false
  if (left.id && right.id && left.id === right.id) return true
  if (left.serialNumber && right.serialNumber && left.serialNumber.toUpperCase() === right.serialNumber.toUpperCase()) return true
  if (left.businessCode && right.businessCode && left.businessCode === right.businessCode) return true
  return false
}

function sliceEntryMatchesTask(entry, task) {
  if (entry.businessCode && task.businessCode && entry.businessCode === task.businessCode) return true
  if (entry.serialNumber && task.serialNumber && entry.serialNumber.replace(/^#/, '').toUpperCase() === task.serialNumber.replace(/^#/, '').toUpperCase()) return true
  return false
}

function buildSliceLookupMaps(parentSliceList, candidates, selfPrefix) {
  const exactMap = new Map()
  const shortMap = new Map()
  const addShort = (code, sliceId) => {
    if (!code || !sliceId) return
    if (!shortMap.has(code)) shortMap.set(code, sliceId)
  }
  for (const entry of parentSliceList) {
    if (entry.businessCode) exactMap.set(entry.businessCode.toUpperCase(), entry.sliceId)
    if (entry.serialNumber) exactMap.set(entry.serialNumber.replace(/^#/, '').toUpperCase(), entry.sliceId)
    if (entry.shortCode) addShort(entry.shortCode, entry.sliceId)
  }
  for (const candidate of candidates) {
    const matched = parentSliceList.find(entry => sliceEntryMatchesTask(entry, candidate))
    const cid = extractSliceIdFromTitle(candidate.title) || matched?.sliceId || extractSliceIdFromDescription(candidate.description)
    if (!cid) continue
    if (candidate.serialNumber) exactMap.set(candidate.serialNumber.replace(/^#/, '').toUpperCase(), cid)
    if (candidate.businessCode) exactMap.set(candidate.businessCode.toUpperCase(), cid)
    if (candidate.shortCode && (!selfPrefix || candidate.businessPrefix === selfPrefix)) {
      addShort(candidate.shortCode, cid)
    }
  }
  return { exactMap, shortMap }
}

function resolveBlockedTokens({ rawTokens, currentSliceId, parentSliceList, candidates, selfPrefix }) {
  const { exactMap, shortMap } = buildSliceLookupMaps(parentSliceList, candidates, selfPrefix)
  const resolved = []
  const push = (val) => {
    const clean = String(val || '').trim()
    if (!clean || clean === currentSliceId || resolved.includes(clean)) return
    resolved.push(clean)
  }
  for (const raw of rawTokens) {
    const token = String(raw || '').trim()
    if (!token) continue
    if (/^s\d+$/i.test(token)) { push(token.toLowerCase()); continue }
    const upper = token.replace(/^#/, '').toUpperCase()
    if (exactMap.has(upper)) { push(exactMap.get(upper)); continue }
    if (selfPrefix && /^\d{2,5}$/.test(upper) && exactMap.has(`${selfPrefix}${upper}`)) {
      push(exactMap.get(`${selfPrefix}${upper}`))
      continue
    }
    if (shortMap.has(upper)) { push(shortMap.get(upper)); continue }
    if (/^(?:#\d+|[A-Za-z][A-Za-z0-9_]*(?:-[A-Za-z0-9]+)+)$/.test(token)) {
      push(token)
    }
  }
  return resolved
}

function buildParentChildSlices({ current, parentSliceList, candidates, featureSlug }) {
  const children = []
  const usedTaskIds = new Set()
  for (const entry of parentSliceList) {
    const found = candidates.find(item => !isSameTask(item, current) && sliceEntryMatchesTask(entry, item)) || null
    if (found?.id) usedTaskIds.add(found.id)
    const rawTokens = found?.description ? extractBlockedByRawTokens(found.description) : entry.blockedByRaw
    const blockedBy = resolveBlockedTokens({
      rawTokens: rawTokens.length > 0 ? rawTokens : entry.blockedByRaw,
      currentSliceId: entry.sliceId,
      parentSliceList,
      candidates,
      selfPrefix: current.businessPrefix || extractBusinessPrefix(entry.businessCode),
    })
    children.push({
      sliceId: entry.sliceId,
      branch: buildSliceBranchName(featureSlug, entry.sliceId),
      businessCode: entry.businessCode || found?.businessCode || '',
      serialNumber: found?.serialNumber || entry.serialNumber || '',
      id: found?.id || '',
      title: found?.title || entry.rawLine,
      statusStageId: found?.statusStageId || '',
      statusName: found?.statusName || '',
      actionKind: found ? inferTaskActionKind(found) : 'start',
      blockedBy,
    })
  }
  // Also pick up candidate items whose description explicitly points to current as 主任务
  for (const candidate of candidates) {
    if (isSameTask(candidate, current) || (candidate.id && usedTaskIds.has(candidate.id))) continue
    const refs = extractParentRefsFromDescription(candidate.description)
    if (!refs.some(ref => taskMatchesToken(current, ref))) continue
    const sliceId = extractSliceIdFromTitle(candidate.title) || extractSliceIdFromDescription(candidate.description) || `s${children.length + 1}`
    if (children.some(c => c.sliceId === sliceId)) continue
    const blockedBy = resolveBlockedTokens({
      rawTokens: extractBlockedByRawTokens(candidate.description),
      currentSliceId: sliceId,
      parentSliceList,
      candidates,
      selfPrefix: candidate.businessPrefix || current.businessPrefix,
    })
    children.push({
      sliceId,
      branch: buildSliceBranchName(featureSlug, sliceId),
      businessCode: candidate.businessCode,
      serialNumber: candidate.serialNumber,
      id: candidate.id,
      title: candidate.title,
      statusStageId: candidate.statusStageId,
      statusName: candidate.statusName,
      actionKind: inferTaskActionKind(candidate),
      blockedBy,
    })
  }
  return children
}

function resolveIntegrationRelation({
  issue = null,
  detail = null,
  items = [],
  existingOrder = null,
  existingParentOrder = null,
  coordination = null,
  normalizeDescription = null,
} = {}) {
  const current = mergeIssueAndDetail(issue, detail, normalizeDescription)
  const candidates = (Array.isArray(items) ? items : []).map(item => summarizeTask(item, normalizeDescription))
  const ownParentSliceList = parseParentSliceList(current.description)
  const ownParentRefs = extractParentRefsFromDescription(current.description).filter(ref => !taskMatchesToken(current, ref))
  const titleSliceId = extractSliceIdFromTitle(current.title)
  const descSliceId = ownParentSliceList.length === 0 ? extractSliceIdFromDescription(current.description) : ''

  let matchedParent = null
  let matchedParentSliceList = []
  let matchedEntry = null
  if (ownParentSliceList.length === 0) {
    if (ownParentRefs.length > 0) {
      matchedParent = candidates.find(item => !isSameTask(item, current) && ownParentRefs.some(ref => taskMatchesToken(item, ref))) || null
      if (matchedParent) matchedParentSliceList = parseParentSliceList(matchedParent.description)
    }
    if (!matchedParent) {
      for (const candidate of candidates) {
        if (isSameTask(candidate, current)) continue
        const list = parseParentSliceList(candidate.description)
        const hit = list.find(entry => sliceEntryMatchesTask(entry, current))
        if (hit) {
          matchedParent = candidate
          matchedParentSliceList = list
          matchedEntry = hit
          break
        }
      }
    } else if (matchedParentSliceList.length > 0) {
      matchedEntry = matchedParentSliceList.find(entry => sliceEntryMatchesTask(entry, current)) || null
    }
  }

  const explicitOrderRole = String(existingOrder?.integration?.role || '').trim().toLowerCase()
  const hasExistingSliceOrder = Boolean(existingOrder?.integration?.sliceId)
  const hasExistingParentOrder = explicitOrderRole === 'parent'
    || (existingOrder?.mode === 'integration' && Boolean(existingOrder?.integration?.featureSlug) && !hasExistingSliceOrder)

  const isParent = ownParentSliceList.length > 0
    || hasExistingParentOrder
    || !(titleSliceId || descSliceId || ownParentRefs.length > 0 || matchedParent || hasExistingSliceOrder)

  if (isParent) {
    const featureSlug = deriveFeatureSlugFromTask(
      current,
      existingOrder?.integration?.featureSlug || coordination?.featureSlug || '',
    )
    const integrationBranch = String(
      existingOrder?.integration?.integrationBranch || coordination?.integrationBranch || '',
    ).trim() || `feat/${featureSlug}`
    const childSlices = buildParentChildSlices({
      current,
      parentSliceList: ownParentSliceList,
      candidates,
      featureSlug,
    })
    return {
      role: 'parent',
      featureSlug,
      integrationBranch,
      integrationBaseBranch: String(existingOrder?.integration?.integrationBaseBranch || coordination?.integrationBaseBranch || 'origin/master').trim() || 'origin/master',
      sliceId: '',
      sliceBranch: '',
      triageRole: '',
      blockedBy: [],
      parentTask: current,
      parentRefs: [],
      needsParentLookup: false,
      needsChildrenLookup: Boolean(current.businessPrefix) && (ownParentSliceList.length === 0 || childSlices.some(s => !s.id)),
      childSlices,
      businessCode: current.businessCode,
      businessPrefix: current.businessPrefix,
    }
  }

  const inheritedSlug = existingOrder?.integration?.featureSlug
    || existingParentOrder?.integration?.featureSlug
    || coordination?.featureSlug
    || ''
  const featureSlug = matchedParent
    ? deriveFeatureSlugFromTask(matchedParent, inheritedSlug)
    : (inheritedSlug
      ? slugifyFeatureSlug(inheritedSlug)
      : (ownParentRefs.length > 0
        ? slugifyFeatureSlug(ownParentRefs[0])
        : deriveFeatureSlugFromTask(current)))
  const sliceId = String(existingOrder?.integration?.sliceId || '').trim()
    || titleSliceId
    || matchedEntry?.sliceId
    || descSliceId
    || 's1'
  const coordSlice = (coordination?.slices || []).find(item => item.sliceId === sliceId) || null
  const integrationBranch = String(
    existingOrder?.integration?.integrationBranch
    || existingParentOrder?.integration?.integrationBranch
    || coordination?.integrationBranch
    || '',
  ).trim() || `feat/${featureSlug}`
  const sliceBranch = String(
    existingOrder?.integration?.sliceBranch
    || coordSlice?.branch
    || '',
  ).trim() || buildSliceBranchName(featureSlug, sliceId)
  const rawBlocked = extractBlockedByRawTokens(current.description)
  const blockedBy = resolveBlockedTokens({
    rawTokens: rawBlocked.length > 0 ? rawBlocked : (matchedEntry?.blockedByRaw || []),
    currentSliceId: sliceId,
    parentSliceList: matchedParentSliceList,
    candidates,
    selfPrefix: current.businessPrefix || matchedParent?.businessPrefix || '',
  })
  return {
    role: 'slice',
    featureSlug,
    integrationBranch,
    integrationBaseBranch: String(existingOrder?.integration?.integrationBaseBranch || coordination?.integrationBaseBranch || 'origin/master').trim() || 'origin/master',
    sliceId,
    sliceBranch,
    triageRole: String(existingOrder?.integration?.triageRole || coordSlice?.triageRole || 'ready-for-agent').trim() || 'ready-for-agent',
    blockedBy,
    parentTask: matchedParent,
    parentRefs: ownParentRefs,
    needsParentLookup: !matchedParent && (ownParentRefs.length > 0 || Boolean(current.businessPrefix)),
    needsChildrenLookup: false,
    childSlices: [],
    businessCode: current.businessCode,
    businessPrefix: current.businessPrefix,
  }
}
    // Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    function looksLikeMarkdown(text) {
      if (typeof text !== 'string' || !text.trim()) return false
      return /(^|\n)\s*(#{1,6}\s+|[-*+]\s+|\d+\.\s+|>\s+|```|---+\s*$)/m.test(text)
        || /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]]+\]\(https?:\/\/[^)]+\))/.test(text)
    }

    function isMarkdownDescription(detail) {
      const text = typeof detail?.description === 'string' ? detail.description : ''
      if (!text.trim()) return false
      const fmt = String(detail?.formatType || '').trim().toUpperCase()
      if (fmt === 'MARKDOWN') return true
      if (fmt === 'RICHTEXT' || fmt === 'HTML') return false
      return looksLikeMarkdown(text)
    }

    function renderInlineMarkdown(text, keyPrefix) {
      const nodes = []
      const tokenRe = /`([^`\n]+)`|\*\*([^*\n]+)\*\*|~~([^~\n]+)~~|\*([^*\n]+)\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g
      let lastIndex = 0
      let match
      let idx = 0
      while ((match = tokenRe.exec(text)) !== null) {
        if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index))
        const key = `${keyPrefix}-${idx++}`
        if (match[1] !== undefined) {
          nodes.push(h('code', { key }, match[1]))
        } else if (match[2] !== undefined) {
          nodes.push(h('strong', { key }, match[2]))
        } else if (match[3] !== undefined) {
          nodes.push(h('del', { key }, match[3]))
        } else if (match[4] !== undefined) {
          nodes.push(h('em', { key }, match[4]))
        } else if (match[5] !== undefined && match[6] !== undefined) {
          const href = safeHttpUrl(match[6])
          nodes.push(href
            ? h('a', { key, href, target: '_blank', rel: 'noopener noreferrer' }, match[5])
            : match[0])
        }
        lastIndex = tokenRe.lastIndex
      }
      if (lastIndex < text.length) nodes.push(text.slice(lastIndex))
      return nodes.length > 0 ? nodes : text
    }

    /** Safe pure-React fallback Markdown renderer (zero dangerouslySetInnerHTML). */
    function SimpleMarkdown({ text }) {
      const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n')
      const blocks = []
      let i = 0
      while (i < lines.length) {
        const line = lines[i]
        if (!line.trim()) { i += 1; continue }

        const fence = /^\s*```([^\s`]*)/.exec(line)
        if (fence) {
          const codeLines = []
          i += 1
          while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
            codeLines.push(lines[i])
            i += 1
          }
          if (i < lines.length) i += 1
          blocks.push(h('pre', { key: `pre-${blocks.length}` },
            h('code', null, codeLines.join('\n'))))
          continue
        }

        const heading = /^\s*(#{1,6})\s+(.+)$/.exec(line)
        if (heading) {
          const level = Math.min(6, Math.max(1, heading[1].length))
          blocks.push(h(`h${level}`, { key: `h-${blocks.length}` },
            renderInlineMarkdown(heading[2].trim(), `h-${blocks.length}`)))
          i += 1
          continue
        }

        if (/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line)) {
          blocks.push(h('hr', { key: `hr-${blocks.length}` }))
          i += 1
          continue
        }

        if (/^\s*>\s?/.test(line)) {
          const quoteLines = []
          while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
            quoteLines.push(lines[i].replace(/^\s*>\s?/, ''))
            i += 1
          }
          blocks.push(h('blockquote', { key: `q-${blocks.length}` },
            quoteLines.map((qLine, qIdx) =>
              h('p', { key: `qp-${qIdx}` }, renderInlineMarkdown(qLine, `q-${blocks.length}-${qIdx}`)))))
          continue
        }

        if (/^\s*[-*+]\s+/.test(line)) {
          const items = []
          while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
            items.push(lines[i].replace(/^\s*[-*+]\s+/, ''))
            i += 1
          }
          blocks.push(h('ul', { key: `ul-${blocks.length}` },
            items.map((itemText, itemIdx) =>
              h('li', { key: `uli-${itemIdx}` }, renderInlineMarkdown(itemText, `ul-${blocks.length}-${itemIdx}`)))))
          continue
        }

        if (/^\s*\d+\.\s+/.test(line)) {
          const items = []
          while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
            items.push(lines[i].replace(/^\s*\d+\.\s+/, ''))
            i += 1
          }
          blocks.push(h('ol', { key: `ol-${blocks.length}` },
            items.map((itemText, itemIdx) =>
              h('li', { key: `oli-${itemIdx}` }, renderInlineMarkdown(itemText, `ol-${blocks.length}-${itemIdx}`)))))
          continue
        }

        const paraLines = []
        while (
          i < lines.length
          && lines[i].trim()
          && !/^\s*(```|#{1,6}\s+|[-*+]\s+|\d+\.\s+|>\s?|(?:---+|\*\*\*+|___+)\s*$)/.test(lines[i])
        ) {
          paraLines.push(lines[i])
          i += 1
        }
        blocks.push(h('p', { key: `p-${blocks.length}` },
          renderInlineMarkdown(paraLines.join('\n'), `p-${blocks.length}`)))
      }
      return h('div', { className: `${CN}__markdown` }, blocks)
    }

    function MarkdownDescription({ t, detail }) {
      const normalized = normalizeRichDescription(detail?.description, detail?.formatType)
      const text = normalized.description
      if (!text.trim()) {
        return h('div', { className: `${CN}__description ${CN}__descriptionEmpty` }, t('noDescription'))
      }
      if (isMarkdownDescription(normalized)) {
        if (DshMarkdownText) {
          return h('div', { className: `${CN}__description ${CN}__descriptionMarkdown` },
            h(DshMarkdownText, {
              text,
              streaming: false,
              labels: {
                code: { copyLabel: t('copyCode'), copiedLabel: t('copied') },
                footnotes: t('footnotes'),
              },
            }))
        }
        return h('div', { className: `${CN}__description ${CN}__descriptionMarkdown` },
          h(SimpleMarkdown, { text }))
      }
      return h('div', { className: `${CN}__description` }, text)
    }
    // Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    /**
     * Yunxiao's workitem API does not return a Web URL. Projex workitems resolve
     * at `/projex/project/<projectId>/<category>/<workitemId>`, where `<category>`
     * is an allowlisted lowercase workitem category (`req`, `bug`, `task`, ...).
     * Every dynamic segment is encoded and only the fixed official host is used.
     */

    function codeupWebUrl(spaceId, category, issueId) {
      const space = String(spaceId || '').trim()
      const type = String(category || '').trim().toLowerCase()
      const id = String(issueId || '').trim()
      if (!space || !id || !Object.hasOwn(YUNXIAO_CATEGORY_PATHS, type)) return ''
      return `https://devops.aliyun.com/projex/project/${encodeURIComponent(space)}/${YUNXIAO_CATEGORY_PATHS[type]}/${encodeURIComponent(id)}`
    }

    function githubWebUrl(rawUrl) {
      const href = safeHttpUrl(rawUrl)
      if (!href) return ''
      try {
        const parsed = new URL(href)
        const host = parsed.hostname.toLowerCase()
        return parsed.protocol === 'https:' && (host === 'github.com' || host.endsWith('.github.com'))
          ? parsed.href
          : ''
      } catch (_error) {
        return ''
      }
    }

    function codeupRepoWebUrl(rawUrl) {
      const href = safeHttpUrl(rawUrl)
      if (!href) return ''
      try {
        const parsed = new URL(href)
        const host = parsed.hostname.toLowerCase()
        return parsed.protocol === 'https:' && (host === 'codeup.aliyun.com' || host.endsWith('.codeup.aliyun.com'))
          ? parsed.href
          : ''
      } catch (_error) {
        return ''
      }
    }

    function repoExternalLink(t, platform, repo) {
      if (!repo) return null
      if (platform === 'github') {
        const href = githubWebUrl(repo.webUrl)
        return href ? { href, label: t('openInGitHub') } : null
      }
      if (platform === 'codeup') {
        const href = codeupRepoWebUrl(repo.webUrl)
        return href ? { href, label: t('openInCodeup') } : null
      }
      return null
    }

    function repoVisibilityBadge(t, visibility) {
      const normalized = String(visibility || '').trim().toLowerCase()
      if (normalized === 'private') return { label: t('visibilityPrivate'), className: '' }
      if (normalized === 'internal') return { label: t('visibilityInternal'), className: `${CN}__issueBadgeActive` }
      if (normalized === 'public') return { label: t('visibilityPublic'), className: `${CN}__issueBadgeDone` }
      return null
    }

    function prStateBadge(t, state) {
      const normalized = String(state || '').trim().toLowerCase()
      if (normalized === 'merged') return { label: t('prStateMerged'), className: `${CN}__issueBadgeDone` }
      if (normalized === 'closed') return { label: t('prStateClosed'), className: '' }
      return { label: t('prStateOpen'), className: `${CN}__issueBadgeActive` }
    }

    function prExternalLink(t, platform, pr, detail) {
      const rawUrl = detail?.webUrl || pr?.webUrl
      if (!rawUrl) return null
      if (platform === 'github') {
        const href = githubWebUrl(rawUrl)
        return href ? { href, label: t('openInGitHub') } : null
      }
      if (platform === 'codeup') {
        const href = codeupRepoWebUrl(rawUrl)
        return href ? { href, label: t('openInCodeup') } : null
      }
      return null
    }

    function formatPrDiffStats(t, detail) {
      const parts = []
      if (typeof detail?.additions === 'number' || typeof detail?.deletions === 'number') {
        parts.push(`+${detail.additions ?? 0} / -${detail.deletions ?? 0}`)
      }
      if (typeof detail?.changedFiles === 'number') {
        parts.push(`${detail.changedFiles} ${t('prFilesChanged')}`)
      }
      return parts.join(' · ')
    }

    function issueExternalLink(t, platform, issue, detail) {
      if (platform === 'github') {
        const href = githubWebUrl(detail?.webUrl || issue?.webUrl)
        return href ? { href, label: t('openInGitHub') } : null
      }
      const categoryPath = workitemCategoryKind(detail) || workitemCategoryKind(issue)
      const href = codeupWebUrl(
        detail?.space?.id || issue?.space?.id,
        categoryPath,
        detail?.id || issue?.id,
      )
      return href ? { href, label: t('openInCodeup') } : null
    }

    function taskIssueUrl(platform, issue, detail) {
      if (platform === 'github') {
        return githubWebUrl(detail?.webUrl || issue?.webUrl)
      }
      const categoryPath = workitemCategoryKind(detail) || workitemCategoryKind(issue)
      return codeupWebUrl(
        detail?.space?.id || issue?.space?.id,
        categoryPath,
        detail?.id || issue?.id,
      )
    }
    // Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    async function persistExistingWorkflowBlocked(rpc, workflowId, reason) {
      if (!rpc || !workflowId) return null
      const existing = await callRpc(rpc, 'getWorkflowOrder', { workflowId })
      if (!existing?.order) return null
      return callRpc(rpc, 'saveWorkflowOrder', {
        order: { workflowId, status: '已阻塞', lastError: String(reason || '环境准备异常') },
        transitionReason: String(reason || '环境准备异常'),
      })
    }

    function remoteValue(result) {
      if (result && typeof result === 'object' && 'ok' in result) {
        if (result.ok === false) {
          throw new Error(result.error?.message || 'remote call failed')
        }
        return result.value
      }
      return result
    }

    function newSessionRequestId() {
      try {
        return crypto.randomUUID()
      } catch (_error) {
        return `req-${Date.now()}-${Math.random().toString(36).slice(2)}`
      }
    }

    const TASK_PROMPT_VARS = ['platform', 'title', 'serial', 'type', 'status', 'project', 'url', 'meta', 'description']
    const PR_PROMPT_VARS = ['platform', 'repo', 'title', 'serial', 'state', 'sourceBranch', 'targetBranch', 'branches', 'author', 'reviewers', 'url', 'meta', 'description']

    function resolvePreDispatchStatus(currentStatus) {
      if (currentStatus === '研发中' || currentStatus === '整改中') return currentStatus
      if (currentStatus === '待质量评审' || currentStatus === '待确认') return currentStatus
      return '待派发'
    }

    function resolveActiveDispatchStatus(currentStatus, fallbackStatus = '研发中') {
      if (currentStatus === '整改中') return '整改中'
      if (fallbackStatus === '研发中' && (currentStatus === '待质量评审' || currentStatus === '待确认')) {
        return '整改中'
      }
      return fallbackStatus
    }

    function buildDefaultSliceBranch(featureSlug, sliceId) {
      const slug = String(featureSlug || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
      const rawSlice = String(sliceId || '').trim()
      if (!slug || !rawSlice) return ''
      const numMatch = /^(?:s|slice[-_]?)(\d+)$/i.exec(rawSlice)
      if (numMatch) return `feat/${slug}-slice-${numMatch[1].padStart(2, '0')}`
      const cleanSlice = rawSlice.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
      return cleanSlice ? `feat/${slug}-slice-${cleanSlice}` : ''
    }

    function defaultIntegrationForm(seed = null) {
      const src = seed && typeof seed === 'object' ? seed : {}
      const blockedList = Array.isArray(src.blockedBy) ? src.blockedBy : []
      const mergedList = Array.isArray(src.mergedSlices) ? src.mergedSlices : []
      const rawRole = String(src.role || '').trim().toLowerCase()
      const role = rawRole === 'parent' ? 'parent' : (rawRole === 'slice' ? 'slice' : '')
      return {
        role,
        featureSlug: String(src.featureSlug || '').trim(),
        integrationBranch: String(src.integrationBranch || '').trim(),
        integrationBaseBranch: String(src.integrationBaseBranch || 'origin/master').trim() || 'origin/master',
        sliceId: String(src.sliceId || '').trim(),
        sliceBranch: String(src.sliceBranch || '').trim(),
        triageRole: String(src.triageRole || 'ready-for-agent').trim() || 'ready-for-agent',
        blockedByText: typeof src.blockedByText === 'string' ? src.blockedByText : blockedList.join(', '),
        mergedSlicesText: typeof src.mergedSlicesText === 'string' ? src.mergedSlicesText : mergedList.join(', '),
        frontierText: typeof src.frontierText === 'string'
          ? src.frontierText
          : (Array.isArray(src.frontier) ? src.frontier.join(', ') : ''),
        circuitBreakerText: typeof src.circuitBreakerText === 'string'
          ? src.circuitBreakerText
          : (src.circuitBreaker?.tripped ? `已触发：${src.circuitBreaker.reason || '硬熔断'}` : ''),
        internalMergeAuthorized: Boolean(src.internalMergeAuthorized ?? src.internalMergeAuthorization?.authorized),
        internalMergeScope: String(src.internalMergeScope || src.internalMergeAuthorization?.scope || '').trim(),
        parentSerial: String(src.parentSerial || src.parentTask?.serialNumber || '').trim(),
        parentTitle: String(src.parentTitle || src.parentTask?.title || '').trim(),
        parentBusinessCode: String(src.parentBusinessCode || src.parentTask?.businessCode || '').trim(),
        childSlices: Array.isArray(src.childSlices) ? src.childSlices : [],
        needsRemoteLookup: Boolean(src.needsRemoteLookup),
      }
    }

    // 仅在 blockedByText 为空时从描述预填；coordination 真源与人工编辑优先。
    function seedIntegrationFormFromDescription(form, { detail = null, issue = null, items = [] } = {}) {
      const clean = defaultIntegrationForm(form)
      if (clean.blockedByText.trim()) return clean
      const relation = resolveIntegrationRelation({
        issue,
        detail,
        items,
        normalizeDescription: (raw, fmt) => normalizeRichDescription(raw, fmt).description,
      })
      const refs = Array.isArray(relation.blockedBy) ? relation.blockedBy : []
      return refs.length ? { ...clean, blockedByText: refs.join(', ') } : clean
    }

    // 云效终态驱动派工单收尾：阶段3=已自测/待验证、4=已完成/已关闭 → 已完成；5=已取消 → 已取消。
    // 只尝试状态机允许的合法跳转，被拒绝时保持原状（例如研发中→已完成缺评审证据会被拦下）。
    const TERMINAL_TICKET_DONE_NAMES = new Set([
      '已自测', '已修复', '已验证', '已完成', '已关闭', '已解决',
      'fixed', 'resolved', 'verified', 'done', 'closed', 'completed',
    ])
    const TERMINAL_TICKET_CANCELED_NAMES = new Set(['已取消', 'canceled', 'cancelled', 'not planned'])

    function terminalTicketOrderStatus(detail, issue) {
      const source = detail && typeof detail === 'object' ? detail : {}
      const fallback = issue && typeof issue === 'object' ? issue : {}
      const stageId = String(source.statusStageId || fallback.statusStageId || '').trim()
      if (stageId === '5') return '已取消'
      if (stageId === '3' || stageId === '4') return '已完成'
      const name = String(
        source.status?.name || source.status?.displayName || source.statusName
        || fallback.status?.name || fallback.status?.displayName || fallback.statusName || '',
      ).trim().toLowerCase()
      if (TERMINAL_TICKET_CANCELED_NAMES.has(name)) return '已取消'
      if (TERMINAL_TICKET_DONE_NAMES.has(name)) return '已完成'
      return ''
    }

    async function reconcileOrderWithTerminalTicket(rpc, order, detail, issue, signal) {
      if (!order || order.status === '已完成' || order.status === '已取消') return order
      const target = terminalTicketOrderStatus(detail, issue)
      if (!target || target === order.status) return order
      try {
        const saved = await callRpc(rpc, 'saveWorkflowOrder', {
          order: { ...order, status: target },
          transitionReason: `云效工单已到终态，派工单自动收尾为「${target}」`,
        }, signal)
        return saved?.order || order
      } catch (_error) {
        return order
      }
    }

    function integrationFormFromCoordination(form, coordination) {
      const clean = defaultIntegrationForm(form)
      if (!coordination) {
        return defaultIntegrationForm({
          ...clean,
          mergedSlicesText: '',
          frontierText: '',
          circuitBreaker: null,
          circuitBreakerText: '',
        })
      }
      const isParent = clean.role === 'parent'
      const slice = !isParent ? (coordination.slices || []).find(item => item.sliceId === clean.sliceId) : null
      const slug = clean.featureSlug || coordination.featureSlug || ''
      return defaultIntegrationForm({
        ...clean,
        integrationBranch: coordination.integrationBranch || clean.integrationBranch,
        integrationBaseBranch: coordination.integrationBaseBranch || 'origin/master',
        sliceId: isParent ? '' : clean.sliceId,
        sliceBranch: isParent ? '' : (slice?.branch || clean.sliceBranch || buildDefaultSliceBranch(slug, clean.sliceId)),
        triageRole: isParent ? clean.triageRole : (slice?.triageRole || clean.triageRole),
        blockedByText: isParent ? '' : (slice ? (slice.blockedBy || []).join(', ') : clean.blockedByText),
        mergedSlicesText: (coordination.mergedSlices || []).join(', '),
        frontierText: (coordination.frontier || []).join(', '),
        circuitBreaker: coordination.circuitBreaker || null,
        circuitBreakerText: coordination.circuitBreaker?.tripped
          ? `已触发：${coordination.circuitBreaker.reason || '硬熔断'}`
          : '未触发',
        internalMergeAuthorization: coordination.internalMergeAuthorization || null,
        internalMergeAuthorized: Boolean(coordination.internalMergeAuthorization?.authorized),
        internalMergeScope: coordination.internalMergeAuthorization?.scope || '',
      })
    }

    function integrationFormFromRelation(form, relation, coordination = null, overwriteEmptyOnly = false) {
      const clean = defaultIntegrationForm(form)
      if (!relation || typeof relation !== 'object') return integrationFormFromCoordination(clean, coordination)
      const isParent = relation.role === 'parent'
      const featureSlug = overwriteEmptyOnly ? (clean.featureSlug || relation.featureSlug) : (relation.featureSlug || clean.featureSlug)
      const integrationBranch = overwriteEmptyOnly
        ? (clean.integrationBranch || relation.integrationBranch || (featureSlug ? `feat/${featureSlug}` : ''))
        : (relation.integrationBranch || (featureSlug ? `feat/${featureSlug}` : clean.integrationBranch))
      const sliceId = isParent ? '' : (overwriteEmptyOnly ? (clean.sliceId || relation.sliceId) : (relation.sliceId || clean.sliceId))
      const sliceBranch = isParent
        ? ''
        : (overwriteEmptyOnly
          ? (clean.sliceBranch || relation.sliceBranch || buildDefaultSliceBranch(featureSlug, sliceId))
          : (relation.sliceBranch || buildDefaultSliceBranch(featureSlug, sliceId) || clean.sliceBranch))
      const relationBlocked = Array.isArray(relation.blockedBy) ? relation.blockedBy.join(', ') : ''
      const merged = defaultIntegrationForm({
        ...clean,
        role: isParent ? 'parent' : 'slice',
        featureSlug,
        integrationBranch,
        integrationBaseBranch: relation.integrationBaseBranch || clean.integrationBaseBranch || 'origin/master',
        sliceId,
        sliceBranch,
        triageRole: isParent ? clean.triageRole : (clean.triageRole || relation.triageRole || 'ready-for-agent'),
        blockedByText: isParent ? '' : (clean.blockedByText.trim() || relationBlocked),
        parentSerial: relation.parentTask?.serialNumber || clean.parentSerial,
        parentTitle: relation.parentTask?.title || clean.parentTitle,
        parentBusinessCode: relation.parentTask?.businessCode || clean.parentBusinessCode,
        childSlices: Array.isArray(relation.childSlices) && relation.childSlices.length > 0 ? relation.childSlices : clean.childSlices,
        needsRemoteLookup: Boolean(relation.needsParentLookup || relation.needsChildrenLookup),
      })
      return integrationFormFromCoordination(merged, coordination)
    }

    function deriveTaskModeSnapshot(previous, nextMode, items = []) {
      if (previous.status !== 'confirm-prompt' || previous.submitting) return previous
      const mode = nextMode === 'integration' ? 'integration' : 'direct'
      let integration = defaultIntegrationForm(previous.integration)
      let baseBranch = previous.baseBranch
      if (mode === 'integration') {
        const relation = resolveIntegrationRelation({
          issue: previous.issue,
          detail: previous.detail,
          items,
          normalizeDescription: (raw, fmt) => normalizeRichDescription(raw, fmt).description,
        })
        const hadSlug = Boolean(integration.featureSlug)
        integration = integrationFormFromRelation(integration, relation, null, hadSlug)
        if (integration.role === 'parent') {
          if (baseBranch && baseBranch === integration.integrationBranch) baseBranch = ''
        } else {
          if (!integration.sliceBranch && integration.featureSlug && integration.sliceId) {
            integration = {
              ...integration,
              sliceBranch: buildDefaultSliceBranch(integration.featureSlug, integration.sliceId),
            }
          }
          if (!baseBranch) baseBranch = integration.integrationBranch
        }
      }
      return { ...previous, mode, baseBranch, integration, error: '' }
    }

    function taskPromptContextMatches(previous, snapshot) {
      if (previous.status !== 'confirm-prompt' || previous.submitting || previous.mode !== snapshot.mode) return false
      if (previous.issue?.id !== snapshot.issue?.id) return false
      return snapshot.mode !== 'integration'
        || previous.integration?.featureSlug === snapshot.integration?.featureSlug
    }

    function applyIntegrationTruth(previous, snapshot, expected = snapshot) {
      if (!taskPromptContextMatches(previous, expected)) return previous
      return { ...previous, integration: snapshot.integration, baseBranch: snapshot.baseBranch, error: '' }
    }

    function applyTaskPromptResult(previous, snapshot, rendered) {
      if (!taskPromptContextMatches(previous, snapshot)) return previous
      return {
        ...previous,
        integration: snapshot.integration,
        baseBranch: snapshot.baseBranch,
        promptDraft: rendered?.rendered || rendered?.prompt || previous.promptDraft,
        workflowId: rendered?.workflowId || previous.workflowId,
        promptSourcePath: rendered?.sourcePath || previous.promptSourcePath,
      }
    }

    function buildTaskPromptRequest(snapshot, account, autoPrompt) {
      const fallbackBranch = buildTaskWorktreeBranch(snapshot.issue)
      const integration = snapshot.mode === 'integration'
        ? buildIntegrationPayloadFromForm(snapshot.integration, fallbackBranch)
        : null
      const isParentIntegration = integration?.role === 'parent' && !integration?.sliceId
      const worktreeBranch = isParentIntegration
        ? (integration.integrationBranch || fallbackBranch)
        : (integration?.sliceBranch || fallbackBranch)
      return {
        accountId: account.id,
        platform: account.platform,
        kind: snapshot.actionKind === 'continue' ? 'task-continue' : 'task-start',
        mode: snapshot.mode,
        baseBranch: snapshot.baseBranch || '',
        worktreeBranch,
        issue: snapshot.issue,
        detail: snapshot.detail || null,
        variant: snapshot.dispatchVariant || snapshot.variant || 'dsh',
        autoPrompt: normalizeAutoPromptConfig(autoPrompt),
        ...(integration ? { integration } : {}),
        ...(snapshot.workflowId ? { workflowId: snapshot.workflowId } : {}),
        validateGate: false,
      }
    }

    function createTaskSubmission({ cloneState, sendPrompt, catalogState, sessionModel, organizationId, platform }) {
      const issue = cloneState.issue
      const actionKind = cloneState.actionKind
      const mode = cloneState.mode === 'integration' ? 'integration' : 'direct'
      const fallbackBranch = buildTaskWorktreeBranch(issue)
      const finalDraft = String(cloneState.promptDraft || '').trim()
      const integrationPayload = mode === 'integration'
        ? buildIntegrationPayloadFromForm(cloneState.integration, fallbackBranch)
        : null
      const isParentIntegration = integrationPayload?.role === 'parent' && !integrationPayload?.sliceId
      const worktreeBranch = isParentIntegration
        ? (integrationPayload.integrationBranch || fallbackBranch)
        : (integrationPayload?.sliceBranch || fallbackBranch)
      const validationError = mode === 'integration'
        ? validateIntegrationFormClient(cloneState.integration, worktreeBranch)
        : ''
      if (validationError) return { error: validationError }
      const baseBranch = String(cloneState.baseBranch || '').trim()
      const effectiveBaseBranch = mode === 'integration'
        ? (isParentIntegration ? (baseBranch || integrationPayload?.integrationBaseBranch || 'origin/master') : (integrationPayload?.integrationBranch || baseBranch))
        : baseBranch
      const detail = cloneState.detail || null
      return {
        issue,
        detail,
        sessionTitle: dispatchSessionTitle({
          serialNumber: detail?.serialNumber || issue.serialNumber || '',
          title: detail?.title || detail?.subject || issue.title || issue.subject || '',
          id: issue.id,
        }),
        actionKind,
        promptKind: actionKind === 'continue' ? 'task-continue' : 'task-start',
        mode,
        worktreeBranch,
        baseBranch,
        effectiveBaseBranch,
        recordedBaseBranch: effectiveBaseBranch || 'origin/master',
        finalDraft,
        promptText: sendPrompt ? finalDraft : '',
        sendPrompt: Boolean(sendPrompt),
        workflowId: cloneState.workflowId || '',
        promptSourcePath: cloneState.promptSourcePath || '',
        integration: cloneState.integration,
        integrationPayload,
        modelSelection: resolveEffectiveModelSelection(
          catalogState.status === 'ready' ? catalogState.catalog : null,
          sessionModel,
        ),
        organizationId,
        platform,
        preStatus: resolvePreDispatchStatus(cloneState.workflowStatus),
      }
    }

    function taskOrderInput(context) {
      const { issue, detail } = context
      return {
        ...(context.workflowId ? { workflowId: context.workflowId } : {}),
        mode: context.mode,
        status: context.preStatus,
        baseBranch: context.recordedBaseBranch,
        target: {
          kind: 'issue', platform: context.platform, id: issue.id,
          serialNumber: issue.serialNumber || '', title: issue.title || issue.subject || '',
          url: taskIssueUrl(context.platform, issue, detail),
        },
        workspace: { branch: context.worktreeBranch },
        prompt: {
          kind: context.promptKind, rendered: context.finalDraft,
          sourcePath: context.promptSourcePath, confirmedAt: new Date().toISOString(),
        },
        ...(context.integrationPayload ? { integration: context.integrationPayload } : {}),
      }
    }

    async function persistTaskSubmission(context, runtime) {
      const { controller, rpc } = runtime
      // 复用一致性核对必须先于任何 coordination / 派工单写入。失败时由
      // handleTaskSubmissionError 只对已存在工单落盘「已阻塞」，不新建工单。
      await callRpc(rpc, 'preflightTaskSubmission', {
        workflowId: context.workflowId,
        taskId: context.issue.id,
        serialNumber: context.issue.serialNumber || '',
        mode: context.mode,
        baseBranch: context.effectiveBaseBranch || '',
        worktreeBranch: context.worktreeBranch,
        ...(context.integrationPayload ? { integration: context.integrationPayload } : {}),
      }, controller.signal)
      if (controller.signal.aborted) return null
      const savedOrder = await callRpc(rpc, 'saveWorkflowOrder', {
        order: taskOrderInput(context),
        transitionReason: '人工确认派工单，准备施工环境',
      }, controller.signal)
      if (controller.signal.aborted) return null
      const resolvedWorkflowId = savedOrder?.workflowId || context.workflowId
      runtime.onPersisted(resolvedWorkflowId)
      if (context.integrationPayload) {
        const integration = context.integrationPayload
        await callRpc(rpc, 'saveIntegrationCoordination', {
          featureSlug: integration.featureSlug,
          integrationBranch: integration.integrationBranch,
          integrationBaseBranch: integration.integrationBaseBranch || 'origin/master',
          slices: integration.slices,
          internalMergeAuthorization: integration.internalMergeAuthorization,
        }, controller.signal)
        if (controller.signal.aborted) return null
      }
      const result = await callRpc(rpc, 'cloneRepos', {
        accountId: runtime.account.id,
        organizationId: context.organizationId,
        issueId: context.issue.id,
        worktreeBranch: context.worktreeBranch,
        mode: context.mode,
        ...(resolvedWorkflowId ? { workflowId: resolvedWorkflowId } : {}),
        ...(context.effectiveBaseBranch ? { baseBranch: context.effectiveBaseBranch } : {}),
        ...(context.integrationPayload ? { integration: context.integrationPayload } : {}),
      }, controller.signal)
      return controller.signal.aborted ? null : { savedOrder, resolvedWorkflowId, result }
    }

    function taskResultState(context, status, overrides = {}) {
      return {
        status,
        issue: context.issue,
        detail: context.detail,
        actionKind: context.actionKind,
        mode: context.mode,
        baseBranch: context.baseBranch,
        integration: context.integration,
        workflowId: context.resolvedWorkflowId || context.workflowId,
        workflowStatus: '待派发',
        promptSourcePath: context.promptSourcePath,
        baseDir: '',
        results: [],
        workspaceId: '',
        promptDraft: '',
        error: '',
        submitting: false,
        ...overrides,
      }
    }

    function taskFailureMessage(failedRepos, t) {
      const messages = failedRepos.map((item) => {
        const reason = String(item.error || '').trim()
        const label = item.name || item.path || ''
        return reason && failedRepos.length > 1 && label ? `${label}: ${reason}` : reason
      }).filter(Boolean)
      return messages.join('\n') || t('clonePartialFailure')
    }

    async function handleTaskFailure(context, runtime, persisted) {
      const { result, resolvedWorkflowId } = persisted
      const results = persisted.result.results
      const failedRepos = results.filter(item => item.status === 'failed')
      const message = taskFailureMessage(failedRepos, runtime.t)
      runtime.clearController()
      await persistExistingWorkflowBlocked(
        runtime.rpc,
        resolvedWorkflowId,
        `环境准备阻塞：${message}`,
      ).catch(() => null)
      runtime.setCloneState(previous => ({
        ...previous,
        ...taskResultState(context, 'confirm-prompt', {
          workflowId: resolvedWorkflowId,
          workflowStatus: '已阻塞',
          baseDir: result?.baseDir || '',
          results,
          error: message,
          promptDraft: previous.promptDraft,
        }),
      }))
    }

    async function markTaskActive(context, runtime, persisted) {
      const { readyRepos } = persisted
      if (!context.sendPrompt || !context.promptText || !persisted.resolvedWorkflowId) return
      const { savedOrder, resolvedWorkflowId } = persisted
      await callRpc(runtime.rpc, 'saveWorkflowOrder', {
        order: {
          workflowId: resolvedWorkflowId,
          mode: context.mode,
          status: resolveActiveDispatchStatus(savedOrder?.status || context.preStatus, '研发中'),
          baseBranch: readyRepos[0]?.baseBranch || context.recordedBaseBranch,
          workspace: {
            path: readyRepos[0]?.targetDir || '',
            branch: readyRepos[0]?.branch || context.worktreeBranch,
          },
          prompt: {
            kind: context.promptKind, rendered: context.finalDraft,
            sourcePath: context.promptSourcePath, confirmedAt: new Date().toISOString(),
          },
        },
        transitionReason: '环境就绪，已派发新会话进入研发中',
      }, runtime.controller.signal).catch(() => null)
    }

    async function openTaskWorkspaces(context, runtime, readyRepos, baseDir = '') {
      if (runtime.controller.signal.aborted) return undefined
      const opened = await openSharedSessionWorkspace(
        runtime.workspaces, baseDir, readyRepos[0]?.targetDir, runtime.controller.signal,
      )
      return runtime.controller.signal.aborted ? undefined : opened
    }

    async function openTaskSubmission(context, runtime, input) {
      const { persisted, readyRepos } = input
      const { result, resolvedWorkflowId } = persisted
      context.resolvedWorkflowId = resolvedWorkflowId
      runtime.setCloneState(taskResultState(context, 'opening-workspace', {
        baseDir: result?.baseDir || '', results: readyRepos, promptDraft: context.promptText,
      }))
      try {
        const primaryWorkspace = await openTaskWorkspaces(context, runtime, readyRepos, result?.baseDir || '')
        if (primaryWorkspace === undefined) return
        if (context.sendPrompt && !primaryWorkspace?.workspaceId) {
          throw new Error('未能创建或获取工作区（缺少 workspaceId）')
        }
        await markTaskActive(context, runtime, { ...persisted, readyRepos })
        await runtime.finalize({
          controller: runtime.controller,
          issue: context.issue,
          actionKind: context.actionKind,
          baseBranch: context.baseBranch,
          baseDir: result?.baseDir || '',
          results: persisted.result.results,
          workspaceId: primaryWorkspace?.workspaceId || '',
          sendPrompt: Boolean(context.sendPrompt && context.promptText),
          promptText: context.promptText,
          modelSelection: context.modelSelection,
          sessionTitle: context.sessionTitle,
        })
      } catch (error) {
        if (runtime.controller.signal.aborted) return
        runtime.clearController()
        const detail = error instanceof Error ? error.message : String(error || '')
        await persistExistingWorkflowBlocked(runtime.rpc, resolvedWorkflowId, `工作区或会话异常：${detail}`).catch(() => null)
        runtime.setCloneState(taskResultState(context, 'done', {
          workflowStatus: '已阻塞', baseDir: result?.baseDir || '', results: persisted.result.results,
          promptDraft: context.promptText, error: `${runtime.t('cloneWorkspaceError')} ${detail}`.trim(),
        }))
      }
    }

    async function executeTaskSubmission(context, runtime) {
      const persisted = await persistTaskSubmission(context, runtime)
      if (!persisted) return
      const { result, resolvedWorkflowId } = persisted
      const results = Array.isArray(result?.results) ? result.results : []
      context.resolvedWorkflowId = resolvedWorkflowId
      if (result?.empty || results.length === 0) {
        runtime.clearController()
        runtime.setCloneState(taskResultState(context, 'empty', {
          workflowId: resolvedWorkflowId, baseDir: result?.baseDir || '',
        }))
        return
      }
      const readyRepos = results.filter(
        item => (item.status === 'cloned' || item.status === 'exists') && item.targetDir,
      )
      if (results.some(item => item.status === 'failed') || readyRepos.length === 0) {
        await handleTaskFailure(context, runtime, { ...persisted, result: { ...result, results } })
        return
      }
      await openTaskSubmission(context, runtime, {
        persisted: { ...persisted, result: { ...result, results } },
        readyRepos,
      })
    }

    async function handleTaskSubmissionError(runtime, workflowId, error) {
      if (runtime.controller.signal.aborted) return
      runtime.clearController()
      const message = error?.code === 'host-not-loaded'
        ? runtime.t('hostNotLoaded')
        : (error.message || runtime.t('cloneError'))
      await persistExistingWorkflowBlocked(runtime.rpc, workflowId, `环境准备异常：${message}`).catch(() => null)
      runtime.setCloneState(previous => ({
        ...previous,
        status: 'confirm-prompt', submitting: false,
        workflowId: workflowId || previous.workflowId,
        workflowStatus: workflowId ? '已阻塞' : previous.workflowStatus,
        error: message,
      }))
    }

    function parseCsvTokens(text) {
      return [...new Set(String(text || '').split(/[,，\s]+/).map(item => item.trim()).filter(Boolean))]
    }

    function syncDerivedIntegrationBranches(previousIntegration, nextIntegration) {
      const prev = defaultIntegrationForm(previousIntegration)
      const next = defaultIntegrationForm(nextIntegration)
      const isParent = next.role === 'parent'
      const prevAutoInt = prev.featureSlug ? `feat/${prev.featureSlug}` : ''
      const prevAutoSlice = buildDefaultSliceBranch(prev.featureSlug, prev.sliceId)
      const nextAutoInt = next.featureSlug ? `feat/${next.featureSlug}` : ''
      const nextAutoSlice = buildDefaultSliceBranch(next.featureSlug, next.sliceId)
      const integrationBranch = next.integrationBranch === prev.integrationBranch
        && (!prev.integrationBranch || prev.integrationBranch === prevAutoInt)
        ? (nextAutoInt || next.integrationBranch)
        : next.integrationBranch
      const sliceBranch = isParent
        ? ''
        : (next.sliceBranch === prev.sliceBranch
        && (!prev.sliceBranch || prev.sliceBranch === prevAutoSlice)
        ? (nextAutoSlice || next.sliceBranch)
        : next.sliceBranch)
      return { ...next, integrationBranch, sliceBranch }
    }

    function buildIntegrationPayloadFromForm(form, fallbackBranch) {
      const clean = defaultIntegrationForm(form)
      const isParent = clean.role === 'parent'
      if (isParent) {
        return {
          role: 'parent',
          featureSlug: clean.featureSlug,
          integrationBranch: clean.integrationBranch,
          integrationBaseBranch: clean.integrationBaseBranch || 'origin/master',
          sliceId: '',
          sliceBranch: '',
          triageRole: '',
          blockedBy: [],
          slices: [],
          childSlices: Array.isArray(clean.childSlices) ? clean.childSlices : [],
          internalMergeAuthorized: clean.internalMergeAuthorized,
          internalMergeScope: clean.internalMergeScope || (clean.internalMergeAuthorized ? '本 Spec 内部 slice 合入' : 'none'),
          internalMergeAuthorization: {
            authorized: clean.internalMergeAuthorized,
            scope: clean.internalMergeScope || (clean.internalMergeAuthorized ? '本 Spec 内部 slice 合入' : 'none'),
            authorizedAt: clean.internalMergeAuthorized ? new Date().toISOString() : '',
            note: 'dashboard 不执行内部 merge，仅记录人工授权供 merger 使用',
          },
        }
      }
      const sliceBranch = clean.sliceBranch
        || buildDefaultSliceBranch(clean.featureSlug, clean.sliceId)
        || String(fallbackBranch || '').trim()
      const blockedBy = parseCsvTokens(clean.blockedByText)
      // 只提交用户明确编辑的切片。前置切片仅作为依赖引用出现，交给服务端
      // coordination 真源维护；不得在这里生成空 blockedBy 覆盖磁盘依赖图。
      const slices = clean.sliceId
        ? [{ sliceId: clean.sliceId, branch: sliceBranch, triageRole: clean.triageRole, blockedBy }]
        : []
      return {
        role: 'slice',
        featureSlug: clean.featureSlug,
        integrationBranch: clean.integrationBranch,
        integrationBaseBranch: clean.integrationBaseBranch || 'origin/master',
        sliceId: clean.sliceId,
        sliceBranch,
        triageRole: clean.triageRole,
        blockedBy,
        slices,
        ...(clean.parentSerial ? { parentSerial: clean.parentSerial } : {}),
        ...(clean.parentTitle ? { parentTitle: clean.parentTitle } : {}),
        ...(clean.parentBusinessCode ? { parentBusinessCode: clean.parentBusinessCode } : {}),
        internalMergeAuthorized: clean.internalMergeAuthorized,
        internalMergeScope: clean.internalMergeScope || (clean.internalMergeAuthorized ? '本 Spec 内部 slice 合入' : 'none'),
        internalMergeAuthorization: {
          authorized: clean.internalMergeAuthorized,
          scope: clean.internalMergeScope || (clean.internalMergeAuthorized ? '本 Spec 内部 slice 合入' : 'none'),
          authorizedAt: clean.internalMergeAuthorized ? new Date().toISOString() : '',
          note: 'dashboard 不执行内部 merge，仅记录人工授权供 merger 使用',
        },
      }
    }

    function validateIntegrationFormClient(form, sliceBranch) {
      const clean = defaultIntegrationForm(form)
      const effectiveSliceBranch = String(sliceBranch || clean.sliceBranch || '').trim()
      if (!clean.featureSlug) return 'integration 模式必须填写 Feature Slug。'
      if (!clean.integrationBranch) return 'integration 模式必须填写 Integration 分支。'
      if (['master', 'main', 'test', 'origin/master', 'origin/main', 'origin/test'].includes(clean.integrationBranch.toLowerCase())) {
        return `Integration 分支名称无效：${clean.integrationBranch}`
      }
      if (clean.role === 'parent') return ''
      if (!clean.sliceId) return 'integration 模式必须填写当前 Slice ID。'
      if (clean.triageRole !== 'ready-for-agent') {
        return `切片 ${clean.sliceId} 的 triage 状态为「${clean.triageRole}」，仅 ready-for-agent 切片允许开工。`
      }
      if (effectiveSliceBranch && ['master', 'main', 'test', 'origin/master', 'origin/main', 'origin/test'].includes(effectiveSliceBranch.toLowerCase())) {
        return `slice 分支禁止指向发布分支：${effectiveSliceBranch}`
      }
      if (effectiveSliceBranch && effectiveSliceBranch.toLowerCase() === clean.integrationBranch.toLowerCase()) {
        return `slice 分支（${effectiveSliceBranch}）不得与 integration 分支同名。`
      }
      const merged = new Set(parseCsvTokens(clean.mergedSlicesText))
      const waiting = parseCsvTokens(clean.blockedByText).filter(dep => !merged.has(dep))
      if (waiting.length > 0) {
        return `切片 ${clean.sliceId} 不在当前 frontier，仍有未合入的前置阻塞切片：${waiting.join(', ')}。`
      }
      return ''
    }
    // Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    const SPEC_VARIANT_IDS = ['core', 'dsh', 'bot']

    function normalizeSpecVariants(raw) {
      const list = Array.isArray(raw) ? raw : []
      const seen = []
      for (const item of list) {
        const clean = String(item || '').trim().toLowerCase()
        if (SPEC_VARIANT_IDS.includes(clean) && !seen.includes(clean)) seen.push(clean)
      }
      return seen.length > 0 ? seen : ['dsh']
    }

    // 主编辑器在未选 dsh 时预览第一份副本，但提交端会禁止误派到 DSH 会话。
    function resolveDispatchVariant(selected) {
      const list = Array.isArray(selected) && selected.length > 0 ? selected : ['dsh']
      return list.includes('dsh') ? 'dsh' : list[0]
    }

    function specVariantLabelKey(variant) {
      if (variant === 'core') return 'specVariantCore'
      if (variant === 'bot') return 'specVariantBot'
      return 'specVariantDsh'
    }

    function normalizeAutoPromptConfig(raw) {
      const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
      return {
        enabled: source.enabled !== false,
        confirmBeforeSend: source.confirmBeforeSend !== false,
        taskStart: typeof source.taskStart === 'string' ? source.taskStart : '',
        taskContinue: typeof source.taskContinue === 'string' ? source.taskContinue : '',
        prHandle: typeof source.prHandle === 'string' ? source.prHandle : '',
        specVariants: normalizeSpecVariants(source.specVariants),
      }
    }

    function canLaunchSessionPrompt(sessionRemote, uiWorkspace) {
      return Boolean(
        sessionRemote
        && typeof sessionRemote.prompt === 'function'
        && (typeof uiWorkspace?.connectWorkspace === 'function'
          || typeof sessionRemote.create === 'function'),
      )
    }

    function canSelectSessionModel(sessionRemote) {
      return Boolean(sessionRemote && typeof sessionRemote.selectModel === 'function')
    }

    /** Encode provider + model as one collision-free dropdown option value. */
    function encodeModelOptionValue(provider, model) {
      return JSON.stringify([provider, model])
    }

    function decodeModelOptionValue(raw) {
      if (typeof raw !== 'string' || !raw) return null
      try {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && typeof parsed[0] === 'string' && typeof parsed[1] === 'string') {
          return { provider: parsed[0], model: parsed[1] }
        }
      } catch (_error) { /* Not a model option value. */ }
      return null
    }

    /**
     * Flatten the Host model catalog into dropdown options, keeping only
     * providers the Host can currently route. Unknown or partial payloads
     * degrade to an empty option list so the picker simply hides itself.
     */
    function normalizeModelCatalog(raw) {
      const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
      const groups = Array.isArray(source.groups) ? source.groups : []
      const routable = new Set(Array.isArray(source.routableProviders) ? source.routableProviders : [])
      const options = []
      for (const group of groups) {
        if (!group || typeof group.id !== 'string' || !group.id) continue
        if (routable.size > 0 && !routable.has(group.id)) continue
        const models = Array.isArray(group.models) ? group.models : []
        for (const model of models) {
          if (!model || typeof model.id !== 'string' || !model.id) continue
          const efforts = Array.isArray(model.reasoning?.efforts)
            ? model.reasoning.efforts
              .filter(effort => effort && typeof effort.id === 'string' && effort.id)
              .map(effort => ({ id: effort.id, name: effort.name || effort.id }))
            : []
          options.push({
            value: encodeModelOptionValue(group.id, model.id),
            provider: group.id,
            model: model.id,
            label: `${group.name || group.id} / ${model.name || model.id}`,
            efforts,
          })
        }
      }
      const failures = (Array.isArray(source.failures) ? source.failures : [])
        .map(failure => failure?.id)
        .filter(id => typeof id === 'string' && id)
      // The picker has no "default model" option. Resolve an untouched picker
      // to a real routable model so models with reasoning efforts expose the
      // effort selector instead of falling into a dead default state.
      let defaultSelection = null
      const fallback = source.default && typeof source.default === 'object' ? source.default : null
      if (fallback && typeof fallback.provider === 'string' && typeof fallback.model === 'string') {
        const match = options.find(item => item.provider === fallback.provider && item.model === fallback.model)
        if (match) defaultSelection = { provider: match.provider, model: match.model }
      }
      if (!defaultSelection && options.length > 0) {
        defaultSelection = { provider: options[0].provider, model: options[0].model }
      }
      return { options, failures, defaultSelection }
    }

    function fallbackModelSelection(catalog) {
      const fallback = catalog && catalog.defaultSelection
      return fallback && typeof fallback.provider === 'string' && typeof fallback.model === 'string'
        ? { provider: fallback.provider, model: fallback.model }
        : null
    }

    /**
     * Validate a pending selection against the loaded catalog. A selection whose
     * provider failed to load cannot be validated and is kept as-is. An untouched
     * picker, or one whose model is no longer listed, resolves to the catalog's
     * concrete default model so the reasoning-effort picker stays available.
     */
    function resolveEffectiveModelSelection(catalog, selection) {
      const chosen = selection && typeof selection === 'object' ? selection : null
      const provider = chosen && typeof chosen.provider === 'string' ? chosen.provider : ''
      const model = chosen && typeof chosen.model === 'string' ? chosen.model : ''
      if (!provider || !model) {
        return catalog ? fallbackModelSelection(catalog) : null
      }
      if (!catalog) {
        return chosen.reasoningEffort
          ? { provider, model, reasoningEffort: chosen.reasoningEffort }
          : { provider, model }
      }
      const match = catalog.options.find(option => option.provider === provider && option.model === model)
      if (!match) {
        if (catalog.failures.includes(provider)) return { provider, model }
        return fallbackModelSelection(catalog)
      }
      const effort = typeof chosen.reasoningEffort === 'string' && chosen.reasoningEffort
        && match.efforts.some(item => item.id === chosen.reasoningEffort)
        ? chosen.reasoningEffort
        : ''
      return effort ? { provider, model, reasoningEffort: effort } : { provider, model }
    }

    function resolveCatalogSource(source) {
      if (!source || typeof source !== 'object') return { modelsRemote: null, sessionRemote: null }
      if ('modelsRemote' in source || 'sessionRemote' in source) {
        return {
          modelsRemote: source.modelsRemote || null,
          sessionRemote: source.sessionRemote || null,
        }
      }
      return {
        modelsRemote: typeof source.catalog === 'function' ? source : null,
        sessionRemote: typeof source.modelCatalog === 'function' ? source : null,
      }
    }

    /** Fetch the Host model catalog while the preview dialog is open. */
    function useSessionModelCatalog(catalogSource, active) {
      const { modelsRemote, sessionRemote } = resolveCatalogSource(catalogSource)
      const [state, setState] = React.useState({ status: 'idle', catalog: null })
      React.useEffect(() => {
        if (!active) {
          setState({ status: 'idle', catalog: null })
          return undefined
        }
        const readCatalog = typeof modelsRemote?.catalog === 'function'
          ? () => modelsRemote.catalog()
          : (typeof sessionRemote?.modelCatalog === 'function'
            ? () => sessionRemote.modelCatalog()
            : null)
        if (!readCatalog) {
          setState({ status: 'unsupported', catalog: null })
          return undefined
        }
        let cancelled = false
        setState({ status: 'loading', catalog: null })
        Promise.resolve()
          .then(() => readCatalog())
          .then((result) => {
            if (cancelled) return
            setState({ status: 'ready', catalog: normalizeModelCatalog(remoteValue(result)) })
          })
          .catch(() => {
            if (!cancelled) setState({ status: 'error', catalog: null })
          })
        return () => { cancelled = true }
      }, [modelsRemote, sessionRemote, active])
      return state
    }

    /**
     * Model picker row for the confirm-prompt preview. Renders nothing when the
     * Host cannot list or select models, so older environments keep the exact
     * previous dialog layout.
     */
    function renderSessionModelPicker({ t, catalogState, selection, onChange, disabled = false }) {
      const status = catalogState?.status || 'idle'
      if (status === 'idle' || status === 'unsupported') return null
      if (status === 'error') {
        return h('p', { className: `${CN}__hint`, 'data-role': 'model-picker-unavailable' }, t('promptPreviewModelUnavailable'))
      }
      const loading = status === 'loading'
      const catalog = catalogState?.catalog || { options: [], failures: [], defaultSelection: null }
      if (!loading && catalog.options.length === 0) return null
      const effective = loading ? selection : resolveEffectiveModelSelection(catalog, selection)
      const currentValue = loading ? '@default' : (effective ? encodeModelOptionValue(effective.provider, effective.model) : '')
      const options = loading
        ? [{ value: '@default', label: t('promptPreviewModelLoading') }]
        : catalog.options.map(option => ({ value: option.value, label: option.label }))
      const matched = !loading && effective
        ? catalog.options.find(option => option.provider === effective.provider && option.model === effective.model)
        : null
      const effortOptions = matched && matched.efforts.length > 0
        ? [
            { value: '@default', label: t('promptPreviewReasoningDefault') },
            ...matched.efforts.map(effort => ({ value: effort.id, label: effort.name })),
          ]
        : null

      const row = [
        h('span', { key: 'model-label', className: `${CN}__modelPickerLabel` }, t('promptPreviewModel')),
        h(NativeSelect, {
          key: 'model-select',
          value: loading ? '@default' : currentValue,
          options,
          onChange: (nextValue) => {
            if (typeof onChange !== 'function') return
            const decoded = decodeModelOptionValue(nextValue)
            onChange(decoded ? { provider: decoded.provider, model: decoded.model } : null)
          },
          disabled: loading || disabled,
          ariaLabel: t('promptPreviewModel'),
          className: `${CN}__modelSelect`,
        }),
      ]
      if (effortOptions) {
        row.push(
          h('span', { key: 'effort-label', className: `${CN}__modelPickerLabel` }, t('promptPreviewReasoning')),
          h(NativeSelect, {
            key: 'effort-select',
            value: effective?.reasoningEffort || '@default',
            options: effortOptions,
            onChange: (nextEffort) => {
              if (typeof onChange !== 'function' || !effective) return
              const chosen = nextEffort && nextEffort !== '@default' ? nextEffort : ''
              onChange(chosen
                ? { provider: effective.provider, model: effective.model, reasoningEffort: chosen }
                : { provider: effective.provider, model: effective.model })
            },
            disabled: loading || disabled,
            ariaLabel: t('promptPreviewReasoning'),
            className: `${CN}__effortSelect`,
          }),
        )
      }
      return h('div', { className: `${CN}__modelPicker`, 'data-role': 'model-picker' }, row)
    }

    /** Optional base-branch input placed beside the session model picker inside the task confirm modal. */
    function renderBaseBranchPicker({ t, value, onChange, disabled = false }) {
      const current = typeof value === 'string' ? value : ''
      return h('div', { className: `${CN}__baseBranchPicker`, 'data-role': 'base-branch-picker' },
        h('div', { className: `${CN}__baseBranchRow` },
          h('span', { className: `${CN}__modelPickerLabel` }, t('baseBranchLabel')),
          h('div', { className: `${CN}__baseBranchWrap`, title: t('baseBranchHint') },
            h('input', {
              type: 'text',
              className: `${CN}__searchInput ${CN}__baseBranchInput`,
              value: current,
              disabled: Boolean(disabled),
              autoComplete: 'off',
              spellCheck: false,
              placeholder: t('baseBranchPlaceholder'),
              'aria-label': t('baseBranchLabel'),
              'data-role': 'base-branch-input',
              title: t('baseBranchHint'),
              onChange: event => onChange?.(event.target.value),
            }),
            current && !disabled && h('button', {
              type: 'button',
              className: `${CN}__baseBranchClear`,
              'aria-label': t('baseBranchClear'),
              'data-action': 'clear-base-branch',
              title: t('baseBranchClear'),
              onClick: () => onChange?.(''),
            }, h(CloseIcon)),
          ),
        ),
        h('p', { className: `${CN}__hint ${CN}__baseBranchHint` }, t('baseBranchHint')),
      )
    }

    function renderWorkflowOrderMeta({ t, workflowId, workflowStatus }) {
      return h('div', { className: `${CN}__workflowMetaRow`, 'data-role': 'workflow-order-meta' },
        h('span', { className: `${CN}__hint` }, `${t('workflowOrderLabel')}：${workflowId}`),
        h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation`, 'data-role': 'workflow-status-badge' }, `${t('workflowStatusLabel')}：${workflowStatus || '待派发'}`),
      )
    }

    function renderIntegrationTextField({
      t,
      labelKey,
      value,
      placeholderKey = '',
      dataRole,
      disabled = false,
      readOnly = false,
      onChange = null,
    }) {
      return h('div', { className: `${CN}__field` },
        h('label', null, t(labelKey)),
        h('input', {
          type: 'text',
          className: `${CN}__searchInput`,
          value,
          disabled: Boolean(disabled),
          ...(readOnly ? { readOnly: true } : {}),
          'data-role': dataRole,
          ...(placeholderKey ? { placeholder: t(placeholderKey) } : {}),
          ...(onChange ? { onChange: event => onChange(event.target.value) } : {}),
        }),
      )
    }

    function renderIntegrationTriageField({ t, value, disabled, onChange }) {
      const triageOptions = [
        { value: 'ready-for-agent', label: 'ready-for-agent（可派发开工）' },
        { value: 'needs-triage', label: 'needs-triage（待分流，禁止开工）' },
        { value: 'ready-for-human', label: 'ready-for-human（需人工处理，禁止开工）' },
        { value: 'needs-info', label: 'needs-info（缺信息，禁止开工）' },
      ]
      return h('div', { className: `${CN}__field` },
        h('label', null, t('integrationTriageLabel')),
        h(NativeSelect, {
          value,
          options: triageOptions,
          onChange: nextRole => onChange(nextRole),
          disabled: Boolean(disabled),
          ariaLabel: t('integrationTriageLabel'),
          className: `${CN}__integrationTriageSelect`,
        }),
      )
    }

    function renderIntegrationMergeAuthorization({ t, form, disabled, onChange }) {
      return [
        h('label', { key: 'merge-auth', className: `${CN}__checkboxRow ${CN}__integrationAuthRow` },
          h('input', {
            type: 'checkbox',
            checked: Boolean(form.internalMergeAuthorized),
            disabled: Boolean(disabled),
            'data-role': 'integration-merge-auth-checkbox',
            onChange: event => onChange({ internalMergeAuthorized: Boolean(event.target.checked) }),
          }),
          h('span', null, t('integrationMergeAuthLabel')),
        ),
        form.internalMergeAuthorized && h('input', {
          key: 'merge-scope',
          type: 'text',
          className: `${CN}__searchInput`,
          value: form.internalMergeScope,
          disabled: Boolean(disabled),
          'data-role': 'integration-merge-scope-input',
          placeholder: t('integrationMergeScopePlaceholder'),
          onChange: event => onChange({ internalMergeScope: event.target.value }),
        }),
      ]
    }

    function renderIntegrationRoleHint({ t, form }) {
      if (form.role === 'parent') {
        return h('p', { className: `${CN}__hint`, 'data-role': 'integration-parent-role-hint' }, t('integrationParentRoleHint'))
      }
      const parentLabel = [form.parentBusinessCode, form.parentSerial].filter(Boolean).join(' / ')
      if (!parentLabel) return null
      return h('p', { className: `${CN}__hint`, 'data-role': 'integration-parent-ref-hint' }, `${t('integrationParentRefPrefix')}：${parentLabel}`)
    }

    function renderIntegrationSliceFields({ t, form, disabled, onChange }) {
      if (form.role === 'parent') return null
      return [
        renderIntegrationTextField({ t, labelKey: 'integrationSliceIdLabel', value: form.sliceId, placeholderKey: 'integrationSliceIdPlaceholder', dataRole: 'integration-slice-input', disabled, onChange: value => onChange({ sliceId: value }) }),
        renderIntegrationTextField({ t, labelKey: 'integrationSliceBranchLabel', value: form.sliceBranch, placeholderKey: 'integrationSliceBranchPlaceholder', dataRole: 'integration-slice-branch-input', disabled, onChange: value => onChange({ sliceBranch: value }) }),
        renderIntegrationTriageField({ t, value: form.triageRole, disabled, onChange: value => onChange({ triageRole: value }) }),
        renderIntegrationTextField({ t, labelKey: 'integrationBlockedByLabel', value: form.blockedByText, placeholderKey: 'integrationBlockedByPlaceholder', dataRole: 'integration-blockedby-input', disabled, onChange: value => onChange({ blockedByText: value }) }),
      ]
    }

    function renderIntegrationControls({ t, form, disabled, onChange }) {
      return h('div', { className: `${CN}__integrationGrid`, 'data-role': 'integration-controls' },
        renderIntegrationRoleHint({ t, form }),
        renderIntegrationTextField({ t, labelKey: 'integrationSlugLabel', value: form.featureSlug, placeholderKey: 'integrationSlugPlaceholder', dataRole: 'integration-slug-input', disabled, onChange: value => onChange({ featureSlug: value }) }),
        renderIntegrationTextField({ t, labelKey: 'integrationBranchLabel', value: form.integrationBranch, placeholderKey: 'integrationBranchPlaceholder', dataRole: 'integration-branch-input', disabled, onChange: value => onChange({ integrationBranch: value }) }),
        renderIntegrationSliceFields({ t, form, disabled, onChange }),
        renderIntegrationTextField({ t, labelKey: 'integrationMergedLabel', value: form.mergedSlicesText, placeholderKey: 'integrationMergedPlaceholder', dataRole: 'integration-merged-input', disabled, readOnly: true }),
        renderIntegrationTextField({ t, labelKey: 'integrationFrontierLabel', value: form.frontierText, dataRole: 'integration-frontier-input', disabled, readOnly: true }),
        renderIntegrationTextField({ t, labelKey: 'integrationCircuitBreakerLabel', value: form.circuitBreakerText, dataRole: 'integration-circuit-breaker-input', disabled, readOnly: true }),
        renderIntegrationMergeAuthorization({ t, form, disabled, onChange }),
      )
    }

    function renderWorkflowModeControls({
      t,
      mode = 'direct',
      onModeChange = null,
      integration = null,
      onIntegrationChange = null,
      workflowId = '',
      workflowStatus = '待派发',
      disabled = false,
    }) {
      const modeOptions = [
        { value: 'direct', label: t('workflowModeDirect') },
        { value: 'integration', label: t('workflowModeIntegration') },
      ]
      const intForm = defaultIntegrationForm(integration)
      const updateInt = (patch) => onIntegrationChange?.({ ...intForm, ...patch })
      return h('div', { className: `${CN}__workflowPanel`, 'data-role': 'workflow-mode-panel' },
        workflowId && renderWorkflowOrderMeta({ t, workflowId, workflowStatus }),
        h('div', { className: `${CN}__baseBranchRow` },
          h('span', { className: `${CN}__modelPickerLabel` }, t('workflowModeLabel')),
          h(NativeSelect, {
            value: mode === 'integration' ? 'integration' : 'direct',
            options: modeOptions,
            onChange: nextMode => onModeChange?.(nextMode === 'integration' ? 'integration' : 'direct'),
            disabled: Boolean(disabled),
            ariaLabel: t('workflowModeLabel'),
            className: `${CN}__workflowModeSelect`,
          }),
        ),
        mode === 'integration' && renderIntegrationControls({ t, form: intForm, disabled, onChange: updateInt }),
      )
    }

    function renderPrActionModeControls({ t, prActionMode = 'review', onPrActionModeChange = null, workflowId = '', workflowStatus = '待派发', disabled = false }) {
      const options = [
        { value: 'review', label: t('prActionModeReview') },
        { value: 'modify', label: t('prActionModeModify') },
      ]
      return h('div', { className: `${CN}__workflowPanel`, 'data-role': 'pr-mode-panel' },
        workflowId && h('div', { className: `${CN}__workflowMetaRow`, 'data-role': 'workflow-order-meta' },
          h('span', { className: `${CN}__hint` }, `${t('workflowOrderLabel')}：${workflowId}`),
          h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation`, 'data-role': 'workflow-status-badge' }, `${t('workflowStatusLabel')}：${workflowStatus || '待派发'}`),
        ),
        h('div', { className: `${CN}__baseBranchRow` },
          h('span', { className: `${CN}__modelPickerLabel` }, t('prActionModeLabel')),
          h(NativeSelect, {
            value: prActionMode === 'modify' ? 'modify' : 'review',
            options,
            onChange: next => onPrActionModeChange?.(next === 'modify' ? 'modify' : 'review'),
            disabled: Boolean(disabled),
            ariaLabel: t('prActionModeLabel'),
            className: `${CN}__prActionModeSelect`,
          }),
        ),
      )
    }

    /** Shared confirm-prompt editor: hint, optional mode/PR-mode/baseBranch & model picker rows, status/error, and editable draft. */
    /** 规范环境版本多选：每个所选环境独立渲染一份开工提示词，绝不揉进同一份。 */
    function renderSpecVariantControls({ t, specVariants = ['dsh'], dispatchVariant = 'dsh', variantPrompts = null, onSpecVariantToggle = null, disabled = false }) {
      if (typeof onSpecVariantToggle !== 'function') return null
      const selected = normalizeSpecVariants(specVariants)
      const copies = Object.entries(variantPrompts || {}).filter(([variant]) => variant !== dispatchVariant && typeof variantPrompts[variant] === 'string' && variantPrompts[variant])
      return h('div', { className: `${CN}__workflowPanel`, 'data-role': 'spec-variants-panel' },
        h('div', { className: `${CN}__baseBranchRow` },
          h('span', { className: `${CN}__modelPickerLabel` }, t('specVariantsLabel')),
        ),
        h('div', { className: `${CN}__baseBranchRow`, 'data-role': 'spec-variant-chips' },
          SPEC_VARIANT_IDS.map((variant) => {
            const active = selected.includes(variant)
            return h('button', {
              key: variant,
              type: 'button',
              className: `${CN}__promptVarChip${active ? ' active' : ''}`,
              'data-action': `toggle-spec-variant-${variant}`,
              'aria-pressed': active,
              disabled: Boolean(disabled),
              onClick: () => onSpecVariantToggle(variant),
            }, t(specVariantLabelKey(variant)))
          }),
        ),
        h('p', { className: `${CN}__hint`, 'data-role': 'spec-variant-dispatch-note' }, t('specVariantDispatchNote')),
        copies.map(([variant, text]) => h('div', { key: variant, className: `${CN}__field`, 'data-role': `spec-variant-copy-${variant}` },
          h('label', { className: `${CN}__promptEditorLabel` }, t(specVariantLabelKey(variant))),
          h('textarea', {
            className: `${CN}__promptTextarea`,
            rows: 8,
            value: text,
            readOnly: true,
          }),
        )),
      )
    }

    function renderConfirmPromptSection({
      t,
      promptDraft,
      onPromptDraftChange,
      catalogState,
      sessionModel,
      onSessionModelChange,
      hintText = '',
      specVariants = null,
      dispatchVariant = 'dsh',
      variantPrompts = null,
      onSpecVariantToggle = null,
      showBaseBranch = false,
      baseBranch = '',
      onBaseBranchChange = null,
      showWorkflowMode = false,
      mode = 'direct',
      onModeChange = null,
      integration = null,
      onIntegrationChange = null,
      showPrActionMode = false,
      prActionMode = 'review',
      onPrActionModeChange = null,
      workflowId = '',
      workflowStatus = '待派发',
      submitting = false,
      submittingText = '',
      error = '',
    }) {
      return h('div', { className: `${CN}__promptPreview` },
        h('p', { className: `${CN}__hint` }, hintText || t('promptPreviewHint')),
        renderSpecVariantControls({
          t,
          specVariants: specVariants || ['dsh'],
          dispatchVariant,
          variantPrompts,
          onSpecVariantToggle,
          disabled: Boolean(submitting),
        }),
        showWorkflowMode && renderWorkflowModeControls({
          t,
          mode,
          onModeChange,
          integration,
          onIntegrationChange,
          workflowId,
          workflowStatus,
          disabled: Boolean(submitting),
        }),
        showPrActionMode && renderPrActionModeControls({
          t,
          prActionMode,
          onPrActionModeChange,
          workflowId,
          workflowStatus,
          disabled: Boolean(submitting),
        }),
        renderSessionModelPicker({
          t,
          catalogState,
          selection: sessionModel,
          onChange: onSessionModelChange,
          disabled: Boolean(submitting),
        }),
        showBaseBranch && renderBaseBranchPicker({
          t,
          value: baseBranch,
          onChange: onBaseBranchChange,
          disabled: Boolean(submitting),
        }),
        submitting && submittingText && h('p', { className: `${CN}__status`, role: 'status' }, submittingText),
        error && h('p', { className: `${CN}__error`, role: 'alert' }, error),
        h('textarea', {
          className: `${CN}__promptTextarea`,
          rows: 16,
          value: promptDraft,
          disabled: Boolean(submitting),
          'aria-label': t('promptSettingsTemplateLabel'),
          onChange: event => onPromptDraftChange?.(event.target.value),
        }),
      )
    }

    /** Shared footer buttons for the confirm-prompt state of both clone modals. */
    function buildConfirmPromptFooter({
      t, promptDraft, onClose, onSkipSend, onConfirmSend, submitting = false, sendDisabled = false, submittingText = '',
    }) {
      return [
        submitting && submittingText && h('span', {
          key: 'submitting-status',
          className: `${CN}__hint ${CN}__footerStatus`,
          role: 'status',
        }, submittingText),
        h('button', {
          key: 'cancel',
          type: 'button',
          className: `${CN}__button`,
          onClick: onClose,
        }, t('cancel')),
        h('button', {
          key: 'skip',
          type: 'button',
          className: `${CN}__button`,
          'data-action': 'skip-send-prompt',
          disabled: Boolean(submitting),
          onClick: onSkipSend,
        }, t('promptPreviewSkip')),
        h('button', {
          key: 'send',
          type: 'button',
          className: `${CN}__button ${CN}__buttonPrimary`,
          'data-action': 'confirm-send-prompt',
          disabled: Boolean(submitting) || Boolean(sendDisabled) || !promptDraft.trim(),
          onClick: onConfirmSend,
        }, t('promptPreviewSend')),
      ].filter(Boolean)
    }

    async function tryConnectWorkspaceSession(uiWorkspace, workspaceId, timeoutMs = 15000) {
      try {
        const sessionId = await raceWithOptionalTimeout(
          uiWorkspace.connectWorkspace(workspaceId),
          timeoutMs,
          'uiWorkspace.connectWorkspace timeout',
        )
        return typeof sessionId === 'string' && sessionId ? sessionId : ''
      } catch (_error) {
        return ''
      }
    }

    async function focusWorkspaceSessionBestEffort(uiWorkspace, sessionId, handingOffRef) {
      if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function' || !sessionId) return
      handingOffRef.current = true
      try {
        await uiWorkspace.openSession(sessionId)
      } catch (_error) {
        /* Best-effort UI focus after session prompt already sent. */
      } finally {
        handingOffRef.current = false
      }
    }

    async function openWorkspaceForHandoff(uiWorkspace, workspaceId, handingOffRef) {
      if (!workspaceId || !uiWorkspace || typeof uiWorkspace.openWorkspace !== 'function') return ''
      let openedSessionId = ''
      handingOffRef.current = true
      try {
        await uiWorkspace.openWorkspace(workspaceId, (sid) => {
          if (typeof sid === 'string' && sid) openedSessionId = sid
        })
      } finally {
        handingOffRef.current = false
      }
      return openedSessionId
    }

    async function applyModelBestEffort({ sessionRemote, sessionId, modelSelection }) {
      if (!modelSelection || !sessionId || !canSelectSessionModel(sessionRemote)) return
      try {
        remoteValue(await sessionRemote.selectModel({
          sessionId,
          provider: modelSelection.provider,
          model: modelSelection.model,
          ...(modelSelection.reasoningEffort ? { reasoningEffort: modelSelection.reasoningEffort } : {}),
        }))
      } catch (_error) { /* Best-effort model selection after the workspace opened. */ }
    }

    async function runSkillKickoffStep({ env, target, callbacks, initialSessionId = '' }) {
      const { sessionRemote, uiWorkspace } = env
      const { controller, handingOffRef, onSkillError } = callbacks
      if (handingOffRef) handingOffRef.current = true
      try {
        return await launchTaskSkillSession(sessionRemote, uiWorkspace, {
          workspaceId: target.workspaceId,
          sessionId: initialSessionId,
          prompt: target.promptText,
          modelSelection: target.modelSelection,
          title: target.sessionTitle,
        })
      } catch (skillError) {
        if (!controller.signal.aborted) onSkillError(skillError)
        return null
      } finally {
        if (handingOffRef) handingOffRef.current = false
      }
    }

    async function runConnectWorkspaceHandoff({ env, target, callbacks }) {
      const { uiWorkspace } = env
      const { controller, handingOffRef, onComplete } = callbacks
      const connectedId = await tryConnectWorkspaceSession(uiWorkspace, target.workspaceId)
      if (controller.signal.aborted) return
      const sessionId = await runSkillKickoffStep({ env, target, callbacks, initialSessionId: connectedId })
      if (!sessionId || controller.signal.aborted) return
      if (connectedId) await focusWorkspaceSessionBestEffort(uiWorkspace, sessionId, handingOffRef)
      if (!controller.signal.aborted) onComplete()
    }

    async function runFallbackWorkspaceHandoff({ env, target, callbacks }) {
      const { sessionRemote, uiWorkspace, canLaunchSkillSession, t } = env
      const { controller, handingOffRef, onStartingAgent, onWorkspaceError, onComplete } = callbacks
      const openedSessionId = await openWorkspaceForHandoff(uiWorkspace, target.workspaceId, handingOffRef)
      if (controller.signal.aborted) return
      if (!target.sendPrompt) {
        await applyModelBestEffort({ sessionRemote, sessionId: openedSessionId, modelSelection: target.modelSelection })
      } else if (target.workspaceId) {
        if (!canLaunchSkillSession) {
          onWorkspaceError(t('sessionUnavailable'), true)
          return
        }
        onStartingAgent?.()
        const sessionId = await runSkillKickoffStep({ env, target, callbacks, initialSessionId: openedSessionId })
        if (!sessionId) return
      }
      if (!controller.signal.aborted) onComplete()
    }

    function supportsConnectWorkspaceHandoff(env, target) {
      const { uiWorkspace, canLaunchSkillSession } = env
      return Boolean(
        target.sendPrompt && target.workspaceId && canLaunchSkillSession
        && typeof uiWorkspace?.connectWorkspace === 'function'
        && typeof uiWorkspace?.openSession === 'function',
      )
    }

    function createHandoffCallbacks({
      t, controller, cloneControllerRef, handingOffRef, setCloneState, baseModal, idleModal, onAfterComplete = null,
    }) {
      const clearCtrl = () => {
        if (cloneControllerRef.current === controller) cloneControllerRef.current = null
      }
      const failWith = (prefix, err) => {
        clearCtrl()
        const msg = err instanceof Error ? err.message : String(err || '')
        setCloneState({ ...baseModal, status: 'done', error: prefix ? `${prefix} ${msg}`.trim() : msg })
      }
      return {
        controller,
        handingOffRef,
        onStartingAgent: () => setCloneState({ ...baseModal, status: 'starting-agent', error: '' }),
        onSkillError: err => failWith(t('skillKickoffError'), err),
        onWorkspaceError: (msg, raw = false) => failWith(raw ? '' : t('cloneWorkspaceError'), msg),
        onComplete: () => {
          clearCtrl()
          onAfterComplete?.()
          setCloneState(idleModal)
        },
      }
    }

    async function finalizeWorkspaceHandoff({ env, target, callbacks }) {
      const { controller, onWorkspaceError } = callbacks
      try {
        if (target.sendPrompt && !target.workspaceId) {
          throw new Error('未能创建或获取工作区（缺少 workspaceId）')
        }
        if (supportsConnectWorkspaceHandoff(env, target)) {
          await runConnectWorkspaceHandoff({ env, target, callbacks })
          return
        }
        await runFallbackWorkspaceHandoff({ env, target, callbacks })
      } catch (workspaceError) {
        if (controller.signal.aborted) return
        const msg = workspaceError instanceof Error ? workspaceError.message : String(workspaceError || '')
        onWorkspaceError(msg, false)
      }
    }

    // 派工会话的可见标题：任务/PR 的「编号 标题」。提示词首行是 v3 运行边界
    // 门闸，若交给自动命名会话标题就是一截门闸文本，必须在发送前用任务标题钉死。
    function dispatchSessionTitle(target) {
      const source = target && typeof target === 'object' ? target : {}
      const serial = String(source.serialNumber || '').trim()
      const title = String(source.title || source.subject || '').trim()
      if (!title) return serial || String(source.id || '').trim()
      if (!serial || title.startsWith(serial)) return title
      return `${serial} ${title}`
    }

    // 标题是尽力而为的命名：用户标题事件一旦写入就会钉死标题并取代自动命名，
    // 失败（如旧主机没有 rename 接口）不得中断派工提示词发送。
    async function pinSessionTitle(sessionRemote, sessionId, title) {
      if (!sessionRemote || !sessionId || typeof sessionRemote.rename !== 'function') return
      const clean = String(title || '').replace(/\s+/gu, ' ').trim()
      if (!clean) return
      try {
        remoteValue(await sessionRemote.rename({ sessionId, title: clean }))
      } catch (_error) { /* Best-effort session title; the dispatch prompt still sends. */ }
    }

    async function launchTaskSkillSession(sessionRemote, uiWorkspace, { workspaceId, sessionId: initialSessionId = '', prompt, modelSelection = null, title = '' }) {
      let sessionId = typeof initialSessionId === 'string' ? initialSessionId : ''
      if (!sessionId) {
        const created = remoteValue(await sessionRemote.create({ workspaceId }))
        sessionId = created?.sessionId || ''
        if (!sessionId) throw new Error('session/create returned no sessionId')
        if (uiWorkspace) {
          const focusFn = uiWorkspace.openSession ?? uiWorkspace.selectSession ?? uiWorkspace.focusSession
          if (typeof focusFn === 'function') {
            try { await focusFn.call(uiWorkspace, sessionId) } catch (_error) { /* Best-effort UI focus. */ }
          }
        }
      }
      await pinSessionTitle(sessionRemote, sessionId, title)
      if (modelSelection && canSelectSessionModel(sessionRemote)) {
        remoteValue(await sessionRemote.selectModel({
          sessionId,
          provider: modelSelection.provider,
          model: modelSelection.model,
          ...(modelSelection.reasoningEffort ? { reasoningEffort: modelSelection.reasoningEffort } : {}),
        }))
      }
      const text = String(prompt || '').trim()
      if (text) {
        remoteValue(await sessionRemote.prompt({
          requestId: newSessionRequestId(),
          sessionId,
          mode: 'queue',
          content: [{ type: 'text', text }],
        }))
      }
      return sessionId
    }

    /**
     * Synchronize the `- 基线分支：<branch>` bullet inside the `任务信息：` meta block
     * (and update the runtime boundary header's baseBranch if present) without
     * overwriting any other text the user manually edited in the prompt draft.
     */
    function metaBlockRange(lines, start) {
      let end = start
      while (end < lines.length && /^\s*-\s+/.test(lines[end])) end += 1
      return { start, end }
    }

    function findMetaBlock(lines) {
      const headerIdx = lines.findIndex(line => /^\s*任务信息[：:]\s*$/.test(line))
      if (headerIdx >= 0) return metaBlockRange(lines, headerIdx + 1)
      const platformIdx = lines.findIndex(line => /^\s*-\s*平台[：:]/.test(line))
      return platformIdx >= 0 ? metaBlockRange(lines, platformIdx) : { start: -1, end: -1 }
    }

    // 1. Update runtime boundary line if present (keeps 任务分支 suffix intact)
    function updateBoundaryBaseBranch(lines, clean) {
      const idx = lines.findIndex(line => /^\s*-\s*基线分支[：:].*\s+任务分支[：:]/.test(line))
      if (idx < 0) return -1
      lines[idx] = lines[idx].replace(
        /^(\s*-\s*基线分支[：:])[^\s]+(\s+任务分支[：:].*)$/,
        `$1${clean || 'origin/master'}$2`,
      )
      return idx
    }

    function syncBaseBranchInPrompt(draft, rawBaseBranch) {
      const text = typeof draft === 'string' ? draft : ''
      if (!text) return text
      const clean = typeof rawBaseBranch === 'string' ? rawBaseBranch.trim() : ''
      const lines = text.split('\n')
      const boundaryIdx = updateBoundaryBaseBranch(lines, clean)
      const { start: blockStart, end: blockEnd } = findMetaBlock(lines)
      let existingIdx = -1
      if (blockStart >= 0) {
        for (let i = blockStart; i < blockEnd; i += 1) {
          if (/^\s*-\s*基线分支[：:]/.test(lines[i])) {
            existingIdx = i
            break
          }
        }
      }
      if (existingIdx < 0 && boundaryIdx < 0) {
        existingIdx = lines.findIndex(line => /^\s*-\s*基线分支[：:]/.test(line))
      }
      if (existingIdx >= 0) {
        if (clean) lines[existingIdx] = `- 基线分支：${clean}`
        else lines.splice(existingIdx, 1)
        return lines.join('\n')
      }
      if (!clean || blockStart < 0) return lines.join('\n')
      let insertIdx = blockEnd
      for (let i = blockStart; i < blockEnd; i += 1) {
        if (/^\s*-\s*链接[：:]/.test(lines[i])) {
          insertIdx = i
          break
        }
      }
      lines.splice(insertIdx, 0, `- 基线分支：${clean}`)
      return lines.join('\n')
    }
    // Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    const CODE_RELATION_CATEGORIES = ['codeupBranch', 'codeupCommit', 'codeupMergeRequest']

    function relationCategoryLabel(t, category) {
      if (category === 'codeupCommit') return t('relationCategoryCommit')
      if (category === 'codeupMergeRequest') return t('relationCategoryMergeRequest')
      return t('relationCategoryBranch')
    }

    function relationIdentifierLabel(t, category) {
      if (category === 'codeupCommit') return t('relationIdentifierCommit')
      if (category === 'codeupMergeRequest') return t('relationIdentifierMergeRequest')
      return t('relationIdentifierBranch')
    }

    function relationRecordId(record) {
      return String(record?.relationRecordId || record?.id || '').trim()
    }

    function relationRecordTarget(record) {
      return String(record?.businessId || record?.relationRecordId || record?.id || '').trim()
    }

    function relationRepoInfo(record, repos, t) {
      const direct = record?.repository || null
      const projectId = String(record?.projectId || '').trim()
      const list = Array.isArray(repos) ? repos : []
      const repo = direct || list.find(candidate => {
        const id = String(candidate?.id || '').trim()
        const full = String(candidate?.fullName || candidate?.pathWithNamespace || '').trim()
        return (id && id === projectId) || (full && (full === projectId || full.endsWith(`/${projectId}`) || projectId.endsWith(`/${full}`)))
      }) || null
      const label = repo
        ? shortRepoName(repo.fullName || repo.pathWithNamespace || repo.name || repo.id || '')
        : (projectId ? shortRepoName(projectId) : t('unknownRepository'))
      const fullName = String(direct?.fullName || repo?.fullName || repo?.pathWithNamespace || projectId || '').trim()
      const webUrl = safeHttpUrl(direct?.webUrl || repo?.webUrl || '')
      return { label, fullName, webUrl }
    }

    function CodeRelationCard({ t, record, repos, onRemove, removed = false, busy = false, toggle = false }) {
      const id = relationRecordId(record)
      const repo = relationRepoInfo(record, repos, t)
      const target = relationRecordTarget(record)
      const recordUrl = safeHttpUrl(record?.url || '')
      const openUrl = recordUrl || repo.webUrl || ''
      const openLabel = recordUrl ? t('relationOpenResource') : t('relationOpenRepo')
      const meta = [
        record?.creator ? `${t('relationCreator')}：${record.creator}` : '',
        record?.gmtCreate ? formatDate(record.gmtCreate) : '',
        removed ? t('relationPendingRemove') : '',
      ].filter(Boolean)
      const actionLabel = toggle ? (removed ? t('relationUndoRemove') : t('relationRemove')) : t('relationRemove')
      return h('div', { className: `${CN}__codeRelationItem${removed ? ' is-removed' : ''}`.trim(), 'data-role': 'code-relation-item' },
        h('div', { className: `${CN}__codeRelationMain` },
          h('div', { className: `${CN}__codeRelationHead` },
            h('span', { className: `${CN}__codeRelationRepo`, title: repo.fullName || repo.label }, repo.label),
            h('span', { className: `${CN}__codeRelationTargetGroup` },
              h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation` }, relationCategoryLabel(t, record?.category)),
              h('span', { className: `${CN}__codeRelationTarget` }, target || '—'),
            ),
          ),
          record?.title && h('div', { className: `${CN}__codeRelationTitle` }, record.title),
          meta.length > 0 && h('div', { className: `${CN}__codeRelationMeta` }, meta.map((line, index) => h('span', { key: index }, line))),
        ),
        h('div', { className: `${CN}__codeRelationActions` },
          openUrl && h('a', {
            className: `${CN}__button ${CN}__buttonSm`, href: openUrl, target: '_blank', rel: 'noopener noreferrer',
          }, openLabel, h(ExternalIcon)),
          typeof onRemove === 'function' && h('button', {
            type: 'button',
            className: `${CN}__button ${CN}__buttonSm}${removed ? '' : ` ${CN}__buttonDangerGhost`}`,
            'data-action': toggle ? 'toggle-remove-code-relation' : 'unlink-code-relation',
            'data-relation-id': id,
            disabled: !id || busy,
            onClick: () => onRemove(record),
          }, actionLabel),
        ),
      )
    }

    function CodeRelationsPanel({ t, state, onRemove }) {
      const records = Array.isArray(state?.records) ? state.records : []
      const status = state?.status || 'idle'
      return h('section', { className: `${CN}__codeRelations`, 'data-role': 'code-relations-section', 'aria-label': t('relationsSection') },
        h('h4', null, records.length > 0 ? `${t('relationsSection')}（${records.length}）` : t('relationsSection')),
        status === 'loading' && h('p', { className: `${CN}__status`, role: 'status' }, t('relationLoading')),
        status === 'error' && h('p', { className: `${CN}__error`, role: 'alert' }, `${t('relationLoadError')} ${state.error || ''}`.trim()),
        status === 'ready' && records.length === 0 && h('p', { className: `${CN}__mutedNote` }, t('relationEmpty')),
        status === 'ready' && records.length > 0 && h('div', { className: `${CN}__codeRelationList` },
          records.map(record => h(CodeRelationCard, {
            key: relationRecordId(record) || `${record.category}-${relationRecordTarget(record)}`,
            t, record, repos: state?.repos,
            onRemove: typeof onRemove === 'function' ? onRemove : undefined,
          }))),
      )
    }
    // Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    const WORKITEM_CREATE_CATEGORIES = [
      { value: 'Req', label: '需求（Req）' },
      { value: 'Task', label: '任务（Task）' },
      { value: 'Bug', label: '缺陷（Bug）' },
    ]

    function toPickerPerson(person) {
      if (!person) return null
      const userId = String(person.userId ?? person.id ?? '').trim()
      if (!userId) return null
      return { userId, userName: String(person.userName ?? person.name ?? userId).trim() }
    }

    function peopleToPicker(list) {
      return (Array.isArray(list) ? list : []).map(toPickerPerson).filter(Boolean)
    }

    function pickerIds(list) {
      return (Array.isArray(list) ? list : []).map(person => person?.userId).filter(Boolean)
    }

    function sameIdSet(left, right) {
      const a = [...new Set(left)].sort()
      const b = [...new Set(right)].sort()
      return a.length === b.length && a.every((value, index) => value === b[index])
    }

    function splitListInput(value) {
      return String(value || '').split(/[\s,，;；]+/).map(item => item.trim()).filter(Boolean)
    }

    function emptyRelationEntry() {
      return {
        projectId: '', category: 'codeupBranch', identifier: '', title: '', url: '',
        branches: [], branchesLoading: false, branchesHasMore: false, branchError: '', branchRequestId: 0,
      }
    }

    function relationEntryPatch(list, index, patch) {
      return list.map((entry, at) => (at === index ? { ...entry, ...patch } : entry))
    }

    function collectCodeRelationRows(entries, t) {
      const failures = []
      const relations = []
      const list = Array.isArray(entries) ? entries : []
      list.forEach((entry, index) => {
        const position = `第 ${index + 1} 项`
        const projectId = String(entry?.projectId || '').trim()
        const category = entry?.category || 'codeupBranch'
        const identifier = String(entry?.identifier || '').trim()
        const title = String(entry?.title || '').trim()
        const url = String(entry?.url || '').trim()
        if (!projectId && !identifier && !title && !url) return
        if (!projectId) failures.push(`${position}缺少代码库`)
        if (!identifier) failures.push(`${position}缺少${t ? relationIdentifierLabel(t, category) : category}`)
        if (!projectId || !identifier) return
        const relation = { category, projectId }
        if (category === 'codeupBranch') relation.branchName = identifier
        else if (category === 'codeupCommit') relation.commitSha = identifier
        else relation.mergeRequestId = identifier
        if (title) relation.title = title
        if (url) relation.url = url
        relations.push(relation)
      })
      return { relations, failures }
    }

    function FormField({ id, label, hint, full = false, span = '', children }) {
      return h('div', { className: `${CN}__field${full ? ' is-full' : ''}${span ? ` ${span}` : ''}` },
        label && h('label', { htmlFor: id }, label),
        children,
        hint && h('span', { className: `${CN}__fieldHint` }, hint),
      )
    }

    function FormCard({ title, hint, children }) {
      return h('section', { className: `${CN}__formCard` },
        h('div', { className: `${CN}__formCardHead` },
          h('h3', { className: `${CN}__formCardTitle` }, title),
          hint && h('span', { className: `${CN}__fieldHint` }, hint),
        ),
        children,
      )
    }

    function formInput(id, value, onChange, props = {}) {
      return h('input', {
        id, value: value ?? '', onChange: event => onChange(event.target.value),
        className: `${CN}__textInput`, ...props,
      })
    }

    function formTextarea(id, value, onChange, props = {}) {
      return h('textarea', {
        id, value: value ?? '', onChange: event => onChange(event.target.value),
        className: `${CN}__textArea`, ...props,
      })
    }

    function formSelect(id, value, options, onChange, props = {}) {
      return h('select', {
        id, value: value ?? '', onChange: event => onChange(event.target.value),
        className: `${CN}__textInput ${CN}__formSelect`, ...props,
      }, (Array.isArray(options) ? options : []).map(item =>
        h('option', { key: String(item.value), value: String(item.value) }, item.label)))
    }

    function PeoplePicker({ t, id, field, members, value, onChange, multiple = false, placeholder = '', disabled = false }) {
      const [query, setQuery] = React.useState('')
      const [open, setOpen] = React.useState(false)
      const selected = Array.isArray(value) ? value.filter(Boolean) : (value ? [value] : [])
      const selectedIds = new Set(selected.map(person => person.userId))
      const keyword = query.trim().toLowerCase()
      const pool = Array.isArray(members) ? members : []
      const options = pool
        .filter(member => !(multiple && selectedIds.has(member.userId)))
        .filter(member => !keyword || String(member.userName || '').toLowerCase().includes(keyword) || String(member.userId || '').toLowerCase().includes(keyword))
        .slice(0, 100)

      const pick = (person) => {
        if (multiple) {
          if (!selectedIds.has(person.userId)) onChange([...selected, person])
          setQuery('')
          return
        }
        onChange(person)
        setQuery('')
        setOpen(false)
      }
      const remove = (person) => onChange(selected.filter(item => item.userId !== person.userId))
      const useTypedId = () => {
        const trimmed = query.trim()
        if (!trimmed) return
        pick({ userId: trimmed, userName: trimmed })
      }
      const menu = h('div', { className: `${CN}__pickerMenu`, role: 'listbox', 'data-role': 'people-picker-menu' },
        options.map(member => h('button', {
          key: member.userId, type: 'button', role: 'option',
          className: `${CN}__pickerOption`,
          'data-action': 'pick-person', 'data-field': field, 'data-person-id': member.userId,
          onMouseDown: event => event.preventDefault(),
          onClick: () => pick(toPickerPerson(member)),
        }, h('span', null, member.userName || member.userId),
          member.roleName && h('span', { className: `${CN}__pickerRole` }, member.roleName))),
        options.length === 0 && h('div', { className: `${CN}__pickerEmpty` }, t('pickerNoMatch')),
        query.trim() && h('button', {
          type: 'button', className: `${CN}__pickerOption`, 'data-action': 'pick-typed-person', 'data-field': field,
          onMouseDown: event => event.preventDefault(), onClick: useTypedId,
        }, t('pickerUseTypedId'), ` ${query.trim()}`),
      )
      return h('div', { className: `${CN}__peoplePicker`, 'data-field': field, 'data-multiple': multiple ? 'true' : 'false' },
        multiple && selected.length > 0 && h('div', { className: `${CN}__pickerChips` },
          selected.map(person => h('span', { key: person.userId, className: `${CN}__pickerChip`, 'data-user-id': person.userId },
            h('span', null, person.userName || person.userId),
            h('button', {
              type: 'button', className: `${CN}__pickerChipRemove`, title: t('remove'),
              'data-action': 'remove-person', 'data-field': field, 'data-person-id': person.userId,
              onMouseDown: event => event.preventDefault(),
              onClick: () => remove(person),
            }, '×')))),
        h('input', {
          id, type: 'text', autoComplete: 'off', disabled,
          className: `${CN}__textInput`, 'data-role': 'people-picker-input',
          value: multiple ? query : (open ? query : (selected[0]?.userName || '')),
          placeholder,
          onFocus: () => { setOpen(true); if (!multiple) setQuery('') },
          onChange: event => { setQuery(event.target.value); setOpen(true) },
          onBlur: () => { setOpen(false); setQuery('') },
        }),
        open && !disabled && menu,
      )
    }

    function RelationEditor({ t, rpc, accountId, organizationId, repos, entries, setEntries, allowEmpty = false, placeholder = '' }) {
      const list = Array.isArray(entries) ? entries : []
      const repoOptions = [{ value: '', label: placeholder || t('relationSelectRepo') },
        ...(Array.isArray(repos) ? repos : []).map(repo => ({
          value: String(repo.id || ''), label: shortRepoName(String(repo.name || repo.fullName || repo.pathWithNamespace || repo.id || '')),
        }))]
      const loadBranches = (index, projectId) => {
        const current = list[index] || emptyRelationEntry()
        const requestId = (current.branchRequestId || 0) + 1
        setEntries(previous => relationEntryPatch(previous, index, { branchRequestId: requestId, branchesLoading: true, branchError: '' }))
        void callRpc(rpc, 'listBranches', {
          accountId, organizationId, repositoryId: projectId, page: 1, pageSize: 100, sort: 'name_asc',
        }).then(result => {
          setEntries(previous => {
            const entry = previous[index]
            if (!entry || entry.branchRequestId !== requestId) return previous
            return relationEntryPatch(previous, index, {
              branches: Array.isArray(result?.items) ? result.items : [],
              branchesHasMore: Boolean(result?.hasMore), branchesLoading: false, branchError: '',
            })
          })
        }).catch(error => {
          setEntries(previous => {
            const entry = previous[index]
            if (!entry || entry.branchRequestId !== requestId) return previous
            return relationEntryPatch(previous, index, {
              branches: [], branchesHasMore: false, branchesLoading: false,
              branchError: `${t('relationBranchesError')} ${error?.message || ''}`.trim(),
            })
          })
        })
      }
      const patchEntry = (index, patch) => setEntries(previous => relationEntryPatch(previous, index, patch))
      const changeRepo = (index, projectId) => {
        patchEntry(index, { projectId, identifier: '', branches: [], branchesHasMore: false, branchError: '', branchesLoading: false })
        const entry = list[index]
        if (projectId && (entry?.category || 'codeupBranch') === 'codeupBranch') loadBranches(index, projectId)
      }
      const changeCategory = (index, category) => {
        patchEntry(index, { category, identifier: '', branches: [], branchesHasMore: false, branchError: '', branchesLoading: false })
        const entry = list[index]
        if (category === 'codeupBranch' && entry?.projectId) loadBranches(index, entry.projectId)
      }
      const identifierControl = (entry, index) => {
        const category = entry?.category || 'codeupBranch'
        if (category !== 'codeupBranch') {
          return formInput(`relation-identifier-${index}`, entry?.identifier, value => patchEntry(index, { identifier: value }), {
            placeholder: relationIdentifierLabel(t, category), 'data-relation-field': 'identifier', 'data-relation-index': index,
          })
        }
        const branches = Array.isArray(entry?.branches) ? [...entry.branches] : []
        branches.sort((left, right) => {
          if (Boolean(left.defaultBranch) !== Boolean(right.defaultBranch)) return left.defaultBranch ? -1 : 1
          return String(left.name || '').localeCompare(String(right.name || ''))
        })
        const options = [{ value: '', label: entry?.branchesLoading ? t('relationBranchesLoading') : t('relationSelectBranch') },
          ...branches.map(branch => ({ value: branch.name, label: `${branch.name}${branch.defaultBranch ? t('relationDefaultBranchSuffix') : ''}` }))]
        return h('div', { className: `${CN}__relationIdentifier` },
          formSelect(`relation-identifier-${index}`, entry?.identifier || '', options, value => patchEntry(index, { identifier: value }), {
            disabled: Boolean(entry?.branchesLoading), 'data-relation-field': 'identifier', 'data-relation-index': index,
          }),
          entry?.branchError && h('span', { className: `${CN}__fieldError` }, entry.branchError),
          entry?.branchesHasMore && h('span', { className: `${CN}__fieldHint` }, t('relationBranchesHasMore')),
        )
      }
      const rows = list.map((entry, index) => {
        const category = entry?.category || 'codeupBranch'
        return h('div', { key: index, className: `${CN}__relationEntry`, 'data-relation-index': index },
          h('div', { className: `${CN}__relationEntryHead` },
            h('span', { className: `${CN}__formSectionTitle` }, `${t('relationEntryLabel')} ${index + 1}`),
            (list.length > 1 || allowEmpty) && h('button', {
              type: 'button', className: `${CN}__button ${CN}__buttonSm`,
              'data-action': 'remove-relation-row', 'data-index': index,
              onClick: () => setEntries(previous => previous.filter((_, at) => at !== index)),
            }, t('relationRemoveRow')),
          ),
          h('div', { className: `${CN}__relationGrid` },
            h(FormField, { id: `relation-repo-${index}`, label: t('repository'), span: 'span-2' },
              formSelect(`relation-repo-${index}`, entry?.projectId || '', repoOptions, value => changeRepo(index, value), {
                'data-relation-field': 'projectId', 'data-relation-index': index,
              })),
            h(FormField, { id: `relation-category-${index}`, label: t('relationCategoryLabel'), span: 'span-2' },
              formSelect(`relation-category-${index}`, category, [
                { value: 'codeupBranch', label: relationCategoryLabel(t, 'codeupBranch') },
                { value: 'codeupCommit', label: relationCategoryLabel(t, 'codeupCommit') },
                { value: 'codeupMergeRequest', label: relationCategoryLabel(t, 'codeupMergeRequest') },
              ], value => changeCategory(index, value), { 'data-relation-field': 'category', 'data-relation-index': index })),
            h(FormField, { id: `relation-identifier-${index}`, label: relationIdentifierLabel(t, category), span: 'span-2' }, identifierControl(entry, index)),
            h(FormField, { id: `relation-title-${index}`, label: t('relationTitleLabel'), span: 'span-3' },
              formInput(`relation-title-${index}`, entry?.title || '', value => patchEntry(index, { title: value }), {
                placeholder: t('relationTitlePlaceholder'), 'data-relation-field': 'title', 'data-relation-index': index,
              })),
            h(FormField, { id: `relation-url-${index}`, label: t('relationUrlLabel'), span: 'span-3' },
              formInput(`relation-url-${index}`, entry?.url || '', value => patchEntry(index, { url: value }), {
                placeholder: 'https://codeup.aliyun.com/...', 'data-relation-field': 'url', 'data-relation-index': index,
              })),
          ),
        )
      })
      return h('div', { className: `${CN}__relationEditor`, 'data-role': 'relation-editor' },
        list.length > 0 && h('div', { className: `${CN}__relationList` }, rows),
        h('button', {
          type: 'button', className: `${CN}__button ${CN}__buttonSm ${CN}__relationAddBtn`, 'data-action': 'add-relation-row',
          onClick: () => setEntries(previous => [...previous, emptyRelationEntry()]),
        }, t('relationAddRow')),
      )
    }

    function customFieldValuesOf(item) {
      return Array.isArray(item?.customFieldValues) ? item.customFieldValues.filter(field => field && field.fieldId) : []
    }

    function resolveCustomFieldConfig(fields, fieldId, fieldName) {
      const list = Array.isArray(fields) ? fields : []
      return list.find(field => field && String(field.id) === String(fieldId))
        || list.find(field => field && field.name && fieldName && String(field.name) === String(fieldName))
        || null
    }

    function resolvePlannedFieldId(item, fields, matcher, fallbackId) {
      const itemField = customFieldValuesOf(item).find(field => field && matcher(field))
      if (itemField?.fieldId) return String(itemField.fieldId)
      const cfg = (Array.isArray(fields) ? fields : []).find(field => field && matcher(field))
      if (cfg?.id) return String(cfg.id)
      return fallbackId
    }

    function customFieldFormat(cfg, itemField, fieldId) {
      if (cfg?.format) return String(cfg.format).trim()
      if (itemField?.fieldFormat) return String(itemField.fieldFormat).trim()
      const pseudo = { fieldId, fieldName: itemField?.fieldName }
      if (isPlannedStartField(pseudo) || isPlannedEndField(pseudo)) return 'date'
      return 'string'
    }

    function customFieldDisplayMap(item) {
      const map = {}
      for (const field of customFieldValuesOf(item)) {
        map[field.fieldId] = (Array.isArray(field.values) ? field.values : [])
          .map(value => String(value?.displayValue || value?.identifier || '').trim())
          .filter(Boolean)
      }
      return map
    }

    function customFieldInitialValue(itemField, format) {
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

    function initialCustomValues(item, fields) {
      const out = {}
      for (const field of customFieldValuesOf(item)) {
        const cfg = resolveCustomFieldConfig(fields, field.fieldId, field.fieldName)
        out[field.fieldId] = customFieldInitialValue(field, customFieldFormat(cfg, field, field.fieldId))
      }
      const startId = resolvePlannedFieldId(item, fields, isPlannedStartField, '79')
      const endId = resolvePlannedFieldId(item, fields, isPlannedEndField, '80')
      if (!Object.hasOwn(out, startId)) out[startId] = ''
      if (!Object.hasOwn(out, endId)) out[endId] = ''
      return out
    }

    function sameCustomFieldValue(left, right) {
      const a = Array.isArray(left) ? [...left].map(String).sort() : String(left ?? '')
      const b = Array.isArray(right) ? [...right].map(String).sort() : String(right ?? '')
      if (Array.isArray(a) || Array.isArray(b)) return JSON.stringify(a) === JSON.stringify(b)
      return a === b
    }

    function sameCustomValues(left, right) {
      const keys = new Set([...Object.keys(left || {}), ...Object.keys(right || {})])
      for (const key of keys) {
        if (!sameCustomFieldValue(left?.[key], right?.[key])) return false
      }
      return true
    }

    function customFieldApiValue(format, value, fieldId, plannedEndId) {
      if (Array.isArray(value)) return value.map(item => String(item).trim()).filter(Boolean)
      const text = String(value ?? '').trim()
      if (!text) return ''
      if (format === 'date') return fieldId === plannedEndId ? `${text} 23:59:59` : `${text} 00:00:00`
      if (format === 'dateTime') {
        const normalized = text.replace('T', ' ')
        return normalized.length === 16 ? `${normalized}:00` : normalized
      }
      return text
    }

    function customFieldOptions(cfg, currentValues = [], displayValues = []) {
      const options = (Array.isArray(cfg?.options) ? cfg.options : [])
        .map(option => ({
          value: String(option?.value ?? option?.id ?? '').trim(),
          label: String(option?.displayValue || option?.value || option?.id || '').trim(),
        }))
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

    function MultiOptionChips({ t, id, options, value, onChange, disabled = false }) {
      const selected = new Set((Array.isArray(value) ? value : []).map(String))
      const toggle = (key) => {
        const next = new Set(selected)
        if (next.has(key)) next.delete(key)
        else next.add(key)
        onChange([...next])
      }
      return h('div', { className: `${CN}__chipOptions`, id, role: 'group' },
        options.map(option => h('button', {
          key: option.value,
          type: 'button',
          disabled,
          'aria-pressed': selected.has(String(option.value)),
          className: `${CN}__chipOption${selected.has(String(option.value)) ? ' is-selected' : ''}`,
          onClick: () => toggle(String(option.value)),
        }, option.label)))
    }

    function initWorkItemForm(editing, item, defaultProjectId) {
      const base = {
        spaceId: editing ? (item?.space?.id || '') : (defaultProjectId || item?.space?.id || ''),
        category: 'Task',
        workitemTypeId: '',
        types: [], typesLoading: !editing,
        status: editing ? (item?.status?.id || '') : '',
        statuses: [], statusesLoading: editing,
        subject: editing ? (item?.subject || item?.title || '') : '',
        description: editing ? (item?.description || '') : '',
        assignedTo: editing ? toPickerPerson(item?.assignedTo) : null,
        participants: editing ? peopleToPicker(item?.participants) : [],
        trackers: editing ? peopleToPicker(item?.trackers) : [],
        labels: editing ? peopleToPicker(item?.labels) : [],
        customValues: editing ? initialCustomValues(item, []) : {},
        members: [], membersLoading: false, membersHint: '',
        statusesError: '', error: '', submitting: false,
      }
      return base
    }

    function WorkItemFormModal({
      t, rpc, accountId, organizationId, platform, mode, issue, detail, relations, projects, defaultProjectId, onClose, onSaved,
    }) {
      const editing = mode === 'edit'
      const item = detail || issue || {}
      const [form, setForm] = React.useState(() => initWorkItemForm(editing, item, defaultProjectId))
      const [newRelations, setNewRelations] = React.useState(() => (editing ? [] : [emptyRelationEntry()]))
      const [removedIds, setRemovedIds] = React.useState([])
      const [reposState, setReposState] = React.useState({ status: 'loading', items: [], error: '' })
      const [fieldConfig, setFieldConfig] = React.useState({ status: editing ? 'loading' : 'idle', fields: [], error: '' })
      const [labelState, setLabelState] = React.useState({ status: editing ? 'loading' : 'idle', items: [], error: '' })
      const patchForm = React.useCallback(patch => setForm(previous => ({ ...previous, ...patch })), [])

      React.useEffect(() => {
        const controller = new AbortController()
        callRpc(rpc, 'listRepos', { accountId, organizationId, page: 1, pageSize: 100 }, controller.signal).then(data => {
          if (controller.signal.aborted) return
          setReposState({ status: 'ready', items: Array.isArray(data?.items) ? data.items : [], error: '' })
        }).catch(error => {
          if (controller.signal.aborted) return
          setReposState({ status: 'error', items: [], error: error?.message || t('relationReposError') })
        })
        return () => { controller.abort() }
      }, [rpc, accountId, organizationId, t])

      React.useEffect(() => {
        const spaceId = form.spaceId || item?.space?.id || ''
        if (!spaceId) return
        const controller = new AbortController()
        setForm(previous => ({ ...previous, membersLoading: true, membersHint: t('membersLoading') }))
        callRpc(rpc, 'listProjectMembers', { accountId, organizationId, spaceId }, controller.signal).then(result => {
          if (controller.signal.aborted) return
          const members = Array.isArray(result?.items) ? result.items : []
          setForm(previous => ({ ...previous, members, membersLoading: false, membersHint: `${t('membersAvailable')} ${members.length}` }))
        }).catch(error => {
          if (controller.signal.aborted) return
          setForm(previous => ({ ...previous, members: [], membersLoading: false, membersHint: `${t('membersLoadError')} ${error?.message || ''}`.trim() }))
        })
        return () => { controller.abort() }
      }, [rpc, accountId, organizationId, form.spaceId, t])

      React.useEffect(() => {
        if (editing || !form.spaceId) return
        const controller = new AbortController()
        setForm(previous => ({ ...previous, typesLoading: true }))
        callRpc(rpc, 'listWorkitemTypes', {
          accountId, organizationId, spaceId: form.spaceId, category: form.category,
        }, controller.signal).then(result => {
          if (controller.signal.aborted) return
          const types = Array.isArray(result?.items) ? result.items : []
          setForm(previous => {
            const preferred = types.find(type => type.defaultType) || types[0]
            const keep = types.some(type => type.id === previous.workitemTypeId)
            return { ...previous, types, typesLoading: false, workitemTypeId: keep ? previous.workitemTypeId : (preferred?.id || '') }
          })
        }).catch(error => {
          if (controller.signal.aborted) return
          setForm(previous => ({ ...previous, types: [], typesLoading: false, error: `${t('workitemTypesLoadError')} ${error?.message || ''}`.trim() }))
        })
        return () => { controller.abort() }
      }, [rpc, accountId, organizationId, editing, form.spaceId, form.category, t])

      React.useEffect(() => {
        if (!editing) return
        const spaceId = item?.space?.id || form.spaceId
        const workitemTypeId = item?.workitemType?.id || ''
        if (!spaceId || !workitemTypeId) {
          setForm(previous => ({ ...previous, statusesLoading: false }))
          return
        }
        const controller = new AbortController()
        callRpc(rpc, 'getWorkitemWorkflow', { accountId, organizationId, spaceId, workitemTypeId }, controller.signal).then(result => {
          if (controller.signal.aborted) return
          setForm(previous => ({ ...previous, statuses: Array.isArray(result?.statuses) ? result.statuses : [], statusesLoading: false, statusesError: '' }))
        }).catch(error => {
          if (controller.signal.aborted) return
          setForm(previous => ({ ...previous, statuses: [], statusesLoading: false, statusesError: `${t('workflowStatusesLoadError')} ${error?.message || ''}`.trim() }))
        })
        return () => { controller.abort() }
      }, [rpc, accountId, organizationId, editing, item, form.spaceId, t])

      React.useEffect(() => {
        if (!editing) return
        const spaceId = item?.space?.id || form.spaceId
        const workitemTypeId = item?.workitemType?.id || ''
        if (!spaceId || !workitemTypeId) {
          setFieldConfig({ status: 'error', fields: [], error: t('workitemFieldsUnavailable') })
          return
        }
        const controller = new AbortController()
        callRpc(rpc, 'listWorkitemTypeFields', { accountId, organizationId, spaceId, workitemTypeId }, controller.signal).then(result => {
          if (controller.signal.aborted) return
          const fields = Array.isArray(result?.items) ? result.items : []
          setFieldConfig({ status: 'ready', fields, error: '' })
          setForm(previous => {
            const fallback = initialCustomValues(item, [])
            if (!sameCustomValues(previous.customValues, fallback)) return previous
            return { ...previous, customValues: initialCustomValues(item, fields) }
          })
        }).catch(error => {
          if (controller.signal.aborted) return
          setFieldConfig({ status: 'error', fields: [], error: `${t('workitemFieldsLoadError')} ${error?.message || ''}`.trim() })
        })
        return () => { controller.abort() }
      }, [])

      React.useEffect(() => {
        if (!editing) return
        const spaceId = item?.space?.id || form.spaceId
        if (!spaceId) return
        const controller = new AbortController()
        callRpc(rpc, 'listProjectLabels', { accountId, organizationId, spaceId, page: 1, pageSize: 100 }, controller.signal).then(result => {
          if (controller.signal.aborted) return
          setLabelState({ status: 'ready', items: Array.isArray(result?.items) ? result.items : [], error: '' })
        }).catch(error => {
          if (controller.signal.aborted) return
          setLabelState({ status: 'error', items: [], error: `${t('labelsLoadError')} ${error?.message || ''}`.trim() })
        })
        return () => { controller.abort() }
      }, [])

      const setError = (message) => patchForm({ error: message })
      const existingRelations = Array.isArray(relations) ? relations : []
      const repoItems = reposState.items
      const repoPlaceholder = reposState.status === 'loading' ? t('relationReposLoading') : t('relationSelectRepo')
      const toggleRemoved = (record) => {
        const id = relationRecordId(record)
        if (!id) return
        setRemovedIds(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id])
      }

      const submitCreate = async () => {
        const subject = String(form.subject || '').trim()
        const collected = collectCodeRelationRows(newRelations, t)
        const missing = []
        if (!form.spaceId) missing.push(t('project'))
        if (!form.workitemTypeId) missing.push(t('type'))
        if (!subject) missing.push(t('subjectLabel'))
        if (missing.length > 0 || collected.failures.length > 0) {
          setError([missing.length > 0 ? `${t('missingFields')}${missing.join('、')}` : '', collected.failures.length > 0 ? `${t('relationValidationFailed')}${collected.failures.join('；')}` : ''].filter(Boolean).join('；'))
          return
        }
        const payload = {
          accountId, organizationId, spaceId: form.spaceId, workitemTypeId: form.workitemTypeId,
          subject, description: String(form.description || ''),
          assignedTo: form.assignedTo?.userId || '',
          participants: pickerIds(form.participants), trackers: pickerIds(form.trackers),
        }
        if (collected.relations.length > 0) payload.codeRelations = collected.relations
        patchForm({ submitting: true, error: '' })
        try {
          const result = await callRpc(rpc, 'createWorkitem', payload)
          patchForm({ submitting: false })
          onSaved({ createdId: result?.created?.id || '', warning: result?.warning || '', action: 'created' })
        } catch (error) {
          patchForm({ submitting: false, error: error?.message || t('workitemCreateError') })
        }
      }

      const submitEdit = async () => {
        const subject = String(form.subject || '').trim()
        const collected = collectCodeRelationRows(newRelations, t)
        if (!subject) { setError(`${t('missingFields')}${t('subjectLabel')}`); return }
        if (collected.failures.length > 0) {
          setError(`${t('relationValidationFailed')}${collected.failures.join('；')}`)
          return
        }
        const payload = { accountId, organizationId, workitemId: item.id, subject, description: String(form.description || '') }
        if (form.status && form.status !== (item?.status?.id || '')) payload.status = form.status
        const initialAssigned = toPickerPerson(item?.assignedTo)?.userId || ''
        if (form.assignedTo?.userId && form.assignedTo.userId !== initialAssigned) payload.assignedTo = form.assignedTo.userId
        const initialParticipants = pickerIds(peopleToPicker(item?.participants))
        if (!sameIdSet(pickerIds(form.participants), initialParticipants)) payload.participants = pickerIds(form.participants)
        const initialTrackers = pickerIds(peopleToPicker(item?.trackers))
        if (!sameIdSet(pickerIds(form.trackers), initialTrackers)) payload.trackers = pickerIds(form.trackers)
        const initialLabels = pickerIds(peopleToPicker(item?.labels))
        if (!sameIdSet(pickerIds(form.labels || []), initialLabels)) payload.labels = pickerIds(form.labels || [])
        const initialCustom = initialCustomValues(item, fieldConfig.fields)
        const plannedEndId = resolvePlannedFieldId(item, fieldConfig.fields, isPlannedEndField, '80')
        const customPayload = {}
        for (const [fieldId, value] of Object.entries(form.customValues || {})) {
          const itemField = customFieldValuesOf(item).find(field => field.fieldId === fieldId) || null
          const cfg = resolveCustomFieldConfig(fieldConfig.fields, fieldId, itemField?.fieldName)
          const format = customFieldFormat(cfg, itemField, fieldId)
          if (sameCustomFieldValue(initialCustom[fieldId], value)) continue
          const apiValue = customFieldApiValue(format, value, fieldId, plannedEndId)
          if (apiValue === '') continue
          customPayload[fieldId] = apiValue
        }
        if (Object.keys(customPayload).length > 0) payload.customFieldValues = customPayload
        if (collected.relations.length > 0) payload.codeRelations = collected.relations
        if (removedIds.length > 0) payload.removeRelationIds = removedIds
        patchForm({ submitting: true, error: '' })
        try {
          const result = await callRpc(rpc, 'updateWorkitem', payload)
          patchForm({ submitting: false })
          onSaved({ createdId: item.id, warning: result?.warning || '', action: 'updated' })
        } catch (error) {
          patchForm({ submitting: false, error: error?.message || t('workitemUpdateError') })
        }
      }

      const submit = () => { if (form.submitting) return; void (editing ? submitEdit() : submitCreate()) }
      const busy = form.submitting || form.typesLoading || (editing && form.statusesLoading)
      const footer = [
        h('button', { key: 'cancel', type: 'button', className: `${CN}__button`, disabled: form.submitting, onClick: onClose }, t('cancel')),
        h('button', {
          key: 'submit', type: 'button', className: `${CN}__button ${CN}__buttonPrimary`,
          'data-action': 'submit-workitem', disabled: busy, onClick: submit,
        }, editing ? t('saveChanges') : t('createWorkItemSubmit')),
      ]

      const projectOptions = (Array.isArray(projects) ? projects : []).map(project => ({ value: project.id, label: project.name || project.id }))
      if (form.spaceId && !projectOptions.some(option => option.value === form.spaceId)) {
        projectOptions.push({ value: form.spaceId, label: item?.space?.name || form.spaceId })
      }
      const typeOptions = form.types.map(type => ({
        value: type.id, label: `${type.name || type.id}${type.defaultType ? t('defaultTypeSuffix') : ''}`,
      }))
      const statusOptions = form.statuses.map(status => ({ value: status.id, label: status.displayName || status.name || status.id }))
      if (!statusOptions.some(option => option.value === form.status) && form.status) {
        statusOptions.unshift({ value: form.status, label: item?.status?.displayName || item?.status?.name || form.status })
      }
      const assigneeField = h(FormField, { key: 'assigned', id: `${mode}-assignee`, label: t('assignedTo') },
        h(PeoplePicker, { t, id: `${mode}-assignee`, field: 'assignedTo', members: form.members, value: form.assignedTo,
          onChange: person => patchForm({ assignedTo: person }), placeholder: editing ? (item?.assignedTo?.name || t('pickerSearchPlaceholder')) : (form.membersLoading ? t('membersLoading') : t('pickerSearchPlaceholder')) }))
      const participantField = h(FormField, { key: 'participants', id: `${mode}-participants`, label: t('participants') },
        h(PeoplePicker, { t, id: `${mode}-participants`, field: 'participants', members: form.members, value: form.participants, multiple: true,
          onChange: people => patchForm({ participants: people }), placeholder: t('pickerParticipantsPlaceholder') }))
      const trackerField = h(FormField, { key: 'trackers', id: `${mode}-trackers`, label: t('trackers') },
        h(PeoplePicker, { t, id: `${mode}-trackers`, field: 'trackers', members: form.members, value: form.trackers, multiple: true,
          onChange: people => patchForm({ trackers: people }), placeholder: t('pickerTrackersPlaceholder') }))
      const typeBadge = editing ? workitemTypeBadge(t, item) : null
      const intro = h('div', { className: `${CN}__workItemIntro` },
        editing && h('span', { className: `${CN}__issueSerial` }, item.serialNumber || item.id),
        editing && typeBadge && h('span', { className: `${CN}__issueBadge ${typeBadge.className}`.trim() }, typeBadge.label),
        h('span', { className: `${CN}__workItemIntroHint` }, editing ? t('editWorkItemIntroHint') : t('createWorkItemIntroHint')),
      )
      const createBasic = [
        h(FormField, { key: 'space', id: 'workitem-space', label: t('project') },
          formSelect('workitem-space', form.spaceId, projectOptions, value => patchForm({ spaceId: value }), { disabled: form.submitting })),
        h(FormField, { key: 'category', id: 'workitem-category', label: t('workitemCategoryLabel') },
          formSelect('workitem-category', form.category, WORKITEM_CREATE_CATEGORIES, value => patchForm({ category: value }), { disabled: form.submitting })),
        h(FormField, { key: 'type', id: 'workitem-type', label: t('type'),
          hint: form.typesLoading ? t('workitemTypesLoading') : '' },
          formSelect('workitem-type', form.workitemTypeId, typeOptions, value => patchForm({ workitemTypeId: value }), { disabled: form.typesLoading || form.submitting })),
        h(FormField, { key: 'subject', id: 'workitem-subject', label: t('subjectLabel'), full: true },
          formInput('workitem-subject', form.subject, value => patchForm({ subject: value }), { placeholder: t('subjectPlaceholder'), disabled: form.submitting })),
      ]
      const readonlyField = (key, label, value) => h(FormField, { key, label },
        h('div', { className: `${CN}__metaText`, 'data-role': 'workitem-readonly-meta' }, value || '—'))
      const fieldDisplayMap = customFieldDisplayMap(item)
      const labelMembers = labelState.items.map(label => ({ userId: label.id, userName: label.name, roleName: '' }))
      const plannedStart = plannedDetailEntry(item, isPlannedStartField, t('plannedStartLabel'))
      const plannedEnd = plannedDetailEntry(item, isPlannedEndField, t('plannedEndLabel'))
      const plannedStartId = resolvePlannedFieldId(item, fieldConfig.fields, isPlannedStartField, '79')
      const plannedEndId = resolvePlannedFieldId(item, fieldConfig.fields, isPlannedEndField, '80')
      const itemFields = customFieldValuesOf(item)
      const fieldCfgFor = (fieldId, fieldName) => resolveCustomFieldConfig(fieldConfig.fields, fieldId, fieldName)
      const patchCustomValue = (fieldId, value) => setForm(previous => ({
        ...previous,
        customValues: { ...(previous.customValues || {}), [fieldId]: value },
      }))
      const renderCustomControl = (cfg, fieldId, fieldName, value, onChange, extra = {}) => {
        const itemField = itemFields.find(field => field.fieldId === fieldId) || null
        const format = customFieldFormat(cfg, itemField, fieldId)
        const controlId = extra.id || `${mode}-custom-${fieldId}`
        const disabled = Boolean(form.submitting || extra.disabled)
        const displayValues = fieldDisplayMap[fieldId] || []
        if (format === 'list' || format === 'sprint' || format === 'version') {
          const options = customFieldOptions(cfg, value, displayValues)
          if (options.length > 0) return formSelect(controlId, value ?? '', options, onChange, { disabled, 'data-field-format': format })
          return formInput(controlId, value ?? '', onChange, { disabled, 'data-field-format': format })
        }
        if (format === 'multiList' || format === 'tag') {
          const options = format === 'tag'
            ? labelState.items.map(label => ({ value: String(label.id), label: label.name || label.id }))
            : customFieldOptions(cfg, Array.isArray(value) ? value : [], displayValues)
          if (options.length > 0) return h(MultiOptionChips, { t, id: controlId, options, value: value ?? [], onChange, disabled })
          return formInput(controlId, Array.isArray(value) ? value.join(',') : (value ?? ''), next => onChange(String(next).split(',').map(item => item.trim()).filter(Boolean)), { disabled })
        }
        if (format === 'date') return formInput(controlId, value ?? '', onChange, { type: 'date', disabled, 'data-field-format': format })
        if (format === 'dateTime') return formInput(controlId, value ?? '', onChange, { type: 'datetime-local', disabled, 'data-field-format': format })
        if (format === 'int' || format === 'float') return formInput(controlId, value ?? '', onChange, { type: 'number', step: format === 'float' ? 'any' : '1', disabled, 'data-field-format': format })
        if (format === 'user') {
          const person = value ? (form.members.find(member => member.userId === value) || { userId: value, userName: displayValues[0] || value }) : null
          return h(PeoplePicker, { t, id: controlId, field: `cf-${fieldId}`, members: form.members, value: person,
            onChange: picked => onChange(picked?.userId || ''), placeholder: t('pickerSearchPlaceholder'), disabled })
        }
        if (format === 'multiUser') {
          const ids = Array.isArray(value) ? value : (value ? [value] : [])
          const persons = ids.map((id, index) => form.members.find(member => member.userId === id) || { userId: id, userName: displayValues[index] || id })
          return h(PeoplePicker, { t, id: controlId, field: `cf-${fieldId}`, members: form.members, value: persons, multiple: true,
            onChange: picked => onChange(pickerIds(picked)), placeholder: t('pickerParticipantsPlaceholder'), disabled })
        }
        if (format === 'file' || format === 'cascading') {
          return h('div', { className: `${CN}__metaText`, 'data-role': 'workitem-readonly-meta' }, displayValues.join('、') || String(value ?? '') || '—')
        }
        if (format === 'text') return formTextarea(controlId, value ?? '', onChange, { disabled, className: `${CN}__textArea ${CN}__textAreaCompact}` })
        return formInput(controlId, value ?? '', onChange, { disabled, 'data-field-format': format })
      }
      const plannedStartControlId = `${mode}-custom-${plannedStartId}`
      const plannedEndControlId = `${mode}-custom-${plannedEndId}`
      const labelField = h(FormField, { key: 'labels', id: `${mode}-labels`, label: t('labels'),
        hint: labelState.status === 'loading' ? t('labelsLoading') : (labelState.error || '') },
        h(PeoplePicker, { t, id: `${mode}-labels`, field: 'labels', members: labelMembers, value: form.labels || [], multiple: true,
          onChange: people => patchForm({ labels: people }), placeholder: t('labelsSelectPlaceholder'), disabled: form.submitting }))
      const editMetaFields = [
        h(FormField, { key: 'subject', id: 'workitem-subject', label: t('subjectLabel'), full: true },
          formInput('workitem-subject', form.subject, value => patchForm({ subject: value }), { disabled: form.submitting })),
        readonlyField('space', t('project'), item?.space?.name || '—'),
        readonlyField('type', t('type'), item?.workitemType?.name || item?.categoryId || '—'),
        h(FormField, { key: 'status', id: 'workitem-status', label: t('status'),
          hint: form.statusesError || '' },
          formSelect('workitem-status', form.status, statusOptions, value => patchForm({ status: value }), { disabled: form.statusesLoading || form.submitting })),
        assigneeField,
        participantField,
        trackerField,
        readonlyField('creator', t('creator'), item?.creator?.name || '—'),
        labelField,
        h(FormField, { key: 'plannedStart', id: plannedStartControlId, label: plannedStart.label },
          renderCustomControl(fieldCfgFor(plannedStartId, plannedStart.label) || { format: 'date' }, plannedStartId, plannedStart.label,
            form.customValues?.[plannedStartId] ?? '', value => patchCustomValue(plannedStartId, value), { id: plannedStartControlId })),
        h(FormField, { key: 'plannedEnd', id: plannedEndControlId, label: plannedEnd.label },
          renderCustomControl(fieldCfgFor(plannedEndId, plannedEnd.label) || { format: 'date' }, plannedEndId, plannedEnd.label,
            form.customValues?.[plannedEndId] ?? '', value => patchCustomValue(plannedEndId, value), { id: plannedEndControlId })),
        readonlyField('createdAt', t('createdAt'), formatDate(item?.gmtCreate)),
        readonlyField('updatedAt', t('updatedAt'), formatDate(item?.gmtModified)),
      ].filter(Boolean)
      const editableCustomFields = editing
        ? itemFields.filter(field => field.fieldId !== plannedStartId && field.fieldId !== plannedEndId)
        : []
      const existingBlock = existingRelations.length === 0
        ? h('p', { className: `${CN}__mutedNote` }, t('relationExistingEmpty'))
        : h('div', { className: `${CN}__codeRelationList` }, existingRelations.map(record => h(CodeRelationCard, {
            key: relationRecordId(record), t, record, repos: repoItems,
            removed: removedIds.includes(relationRecordId(record)), toggle: true,
            onRemove: toggleRemoved, busy: form.submitting,
          })))
      const existingSection = editing && h('div', { className: `${CN}__existingRelations` },
        h('div', { className: `${CN}__formSubTitle` }, t('relationExistingTitle')),
        existingBlock,
      )
      const basicSections = editing
        ? [h(FormCard, { key: 'basic', title: t('workitemBasicSection'), hint: t('workitemMetaHint') },
            h('div', { className: `${CN}__formGrid is-two` }, editMetaFields),
            form.membersHint && h('div', { className: `${CN}__fieldHint` }, form.membersHint),
          )]
        : [
            h(FormCard, { key: 'basic', title: t('workitemBasicSection') },
              h('div', { className: `${CN}__formGrid is-three` }, createBasic),
            ),
            h(FormCard, { key: 'people', title: t('workitemPeopleSection'), hint: form.membersHint || '' },
              h('div', { className: `${CN}__formGrid is-three` }, [assigneeField, participantField, trackerField]),
            ),
          ]
      const body = h('div', { className: `${CN}__workItemForm` },
        intro,
        ...basicSections,
        h(FormCard, { title: t('descriptionMarkdown') },
          formTextarea('workitem-description', form.description, value => patchForm({ description: value }), {
            placeholder: t('descriptionPlaceholder'), disabled: form.submitting, 'aria-label': t('descriptionMarkdown'),
          }),
        ),
        editing && editableCustomFields.length > 0 && h(FormCard, {
          title: t('otherFields'),
          hint: fieldConfig.status === 'loading' ? t('customFieldsLoading') : (fieldConfig.error || ''),
        }, h('div', { className: `${CN}__formGrid is-two` }, editableCustomFields.map(field => {
          const cfg = fieldCfgFor(field.fieldId, field.fieldName)
          const controlId = `${mode}-custom-${field.fieldId}`
          return h(FormField, { key: field.fieldId, id: controlId, label: field.fieldName || field.fieldId },
            renderCustomControl(cfg, field.fieldId, field.fieldName, form.customValues?.[field.fieldId] ?? '',
              value => patchCustomValue(field.fieldId, value), { id: controlId }))
        }))),
        h(FormCard, { title: t('relationsSection') },
          h('p', { className: `${CN}__fieldHint` }, t('relationEditorHint')),
          existingSection,
          editing && h('div', { className: `${CN}__formSubTitle` }, t('relationAddTitle')),
          h(RelationEditor, { t, rpc, accountId, organizationId, repos: repoItems, entries: newRelations, setEntries: setNewRelations, allowEmpty: editing, placeholder: repoPlaceholder }),
          reposState.status === 'error' && h('p', { className: `${CN}__error`, role: 'alert' }, `${t('relationReposError')} ${reposState.error}`.trim()),
        ),
        form.error && h('p', { className: `${CN}__workItemFormError`, role: 'alert', 'data-role': 'workitem-form-error' }, form.error),
      )
      return h(DialogModal, {
        open: true,
        title: editing ? t('editWorkItemTitle') : t('createWorkItemTitle'),
        closeLabel: t('close'),
        onClose: form.submitting ? () => {} : onClose,
        footer,
        className: `${CN}__workItemModal`,
      }, body)
    }

    function CreatePullRequestModal({ t, rpc, accountId, organizationId, repos, onClose, onCreated }) {
      const [form, setForm] = React.useState({
        repositoryId: '', title: '', sourceBranch: '', targetBranch: '', description: '',
        workItemIds: '', reviewerUserIds: '', submitting: false, error: '',
      })
      const [repoList, setRepoList] = React.useState(() => (Array.isArray(repos) ? repos : []))
      const patch = React.useCallback(patchValue => setForm(previous => ({ ...previous, ...patchValue })), [])
      React.useEffect(() => {
        if (repoList.length > 0) return
        const controller = new AbortController()
        callRpc(rpc, 'listRepos', { accountId, organizationId, page: 1, pageSize: 100 }, controller.signal).then(data => {
          if (controller.signal.aborted) return
          setRepoList(Array.isArray(data?.items) ? data.items : [])
        }).catch(() => {})
        return () => { controller.abort() }
      }, [])
      const submit = async () => {
        if (form.submitting) return
        const missing = []
        if (!form.repositoryId) missing.push(t('repository'))
        if (!form.title.trim()) missing.push(t('prTitleLabel'))
        if (!form.sourceBranch.trim()) missing.push(t('prSourceBranch'))
        if (!form.targetBranch.trim()) missing.push(t('prTargetBranch'))
        if (missing.length > 0) { patch({ error: `${t('missingFields')}${missing.join('、')}` }); return }
        const payload = {
          accountId, organizationId, repositoryId: form.repositoryId, title: form.title.trim(),
          sourceBranch: form.sourceBranch.trim(), targetBranch: form.targetBranch.trim(),
          description: form.description, workItemIds: form.workItemIds.trim(),
          reviewerUserIds: splitListInput(form.reviewerUserIds),
        }
        patch({ submitting: true, error: '' })
        try {
          const result = await callRpc(rpc, 'createPullRequest', payload)
          patch({ submitting: false })
          onCreated(result)
        } catch (error) {
          patch({ submitting: false, error: error?.message || t('prCreateError') })
        }
      }
      const repoOptions = [{ value: '', label: t('relationSelectRepo') },
        ...repoList.map(repo => ({ value: String(repo.id || ''), label: shortRepoName(String(repo.name || repo.fullName || repo.pathWithNamespace || repo.id || '')) }))]
      const footer = [
        h('button', { key: 'cancel', type: 'button', className: `${CN}__button`, disabled: form.submitting, onClick: onClose }, t('cancel')),
        h('button', { key: 'submit', type: 'button', className: `${CN}__button ${CN}__buttonPrimary`, 'data-action': 'submit-pull-request', disabled: form.submitting, onClick: () => { void submit() } },
          form.submitting ? t('prCreating') : t('prCreateSubmit')),
      ]
      return h(DialogModal, { open: true, title: t('prCreateTitle'), closeLabel: t('close'), onClose: form.submitting ? () => {} : onClose, footer, className: `${CN}__prCreateModal` },
        h('div', { className: `${CN}__formGrid` },
          h(FormField, { id: 'pr-repo', label: t('repository'), full: true },
            formSelect('pr-repo', form.repositoryId, repoOptions, value => patch({ repositoryId: value }))),
          h(FormField, { id: 'pr-title', label: t('prTitleLabel'), full: true },
            formInput('pr-title', form.title, value => patch({ title: value }), { placeholder: t('prTitlePlaceholder') })),
          h(FormField, { id: 'pr-source', label: t('prSourceBranch') },
            formInput('pr-source', form.sourceBranch, value => patch({ sourceBranch: value }), { placeholder: 'feature/xxx' })),
          h(FormField, { id: 'pr-target', label: t('prTargetBranch') },
            formInput('pr-target', form.targetBranch, value => patch({ targetBranch: value }), { placeholder: 'master' })),
          h(FormField, { id: 'pr-description', label: t('descriptionOptional'), full: true },
            formTextarea('pr-description', form.description, value => patch({ description: value }))),
          h(FormField, { id: 'pr-workitems', label: t('prWorkItemsLabel'), full: true },
            formInput('pr-workitems', form.workItemIds, value => patch({ workItemIds: value }), { placeholder: t('prWorkItemsPlaceholder') })),
          h(FormField, { id: 'pr-reviewers', label: t('prReviewersLabel'), full: true },
            formInput('pr-reviewers', form.reviewerUserIds, value => patch({ reviewerUserIds: value }), { placeholder: t('prReviewersPlaceholder') })),
        ),
        form.error && h('p', { className: `${CN}__error`, role: 'alert', 'data-role': 'pr-form-error' }, form.error),
      )
    }
    // Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    function DetailRow({ label, value }) {
      return h('div', { className: `${CN}__detailRow` },
        h('dt', null, label),
        h('dd', null, value || '—'),
      )
    }

    const STANDARD_DETAIL_FIELD_LABELS = new Set(['负责人', '创建人', '参与人', '抄送', '工作项类型', '所属项目', '更新时间'])

    function detailFieldLabelText(field) {
      return String(field?.fieldName || field?.fieldLabel || field?.name || field?.fieldId || field?.id || '').trim()
    }

    function detailFieldDisplayValues(field) {
      const values = Array.isArray(field?.values) ? field.values : []
      const fromValues = values.map(item => (typeof item === 'string' ? item : (item?.displayValue || item?.identifier || ''))).filter(Boolean)
      if (fromValues.length > 0) return fromValues
      const fromDisplay = Array.isArray(field?.displayValues) ? field.displayValues.filter(Boolean) : []
      return fromDisplay.length > 0 ? fromDisplay : (field?.displayValue ? [String(field.displayValue)] : [])
    }

    function isPlannedStartField(field) {
      return String(field?.fieldId || field?.id || '').trim() === '79' || /计划开始/.test(detailFieldLabelText(field))
    }

    function isPlannedEndField(field) {
      return String(field?.fieldId || field?.id || '').trim() === '80' || /计划(完成|结束)/.test(detailFieldLabelText(field))
    }

    function formatPlannedDateText(text) {
      const value = String(text || '').trim()
      const match = value.match(/^(\d{4}-\d{2}-\d{2})(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$/)
      return match ? match[1] : value
    }

    function plannedDetailEntry(detail, matcher, fallbackLabel) {
      const fields = Array.isArray(detail?.customFieldValues) ? detail.customFieldValues : []
      const field = fields.find(candidate => candidate && matcher(candidate))
      const label = field ? (detailFieldLabelText(field) || fallbackLabel) : fallbackLabel
      const values = field ? detailFieldDisplayValues(field) : []
      return { label, value: values.length > 0 ? formatPlannedDateText(values.join('、')) : '—' }
    }

    function detailCustomFieldEntries(detail) {
      const fields = Array.isArray(detail?.customFieldValues) ? detail.customFieldValues : []
      return fields
        .map(field => {
          const label = detailFieldLabelText(field)
          if (!label || STANDARD_DETAIL_FIELD_LABELS.has(label) || isPlannedStartField(field) || isPlannedEndField(field)) return null
          const values = detailFieldDisplayValues(field)
          if (values.length === 0) return null
          return { label, value: values.join('、') }
        })
        .filter(Boolean)
    }

    function detailMetaRows(t, platform, detail, issue) {
      const statusName = detail?.status?.name || detail?.status?.displayName || detail?.statusName || issue?.statusName || '—'
      const labels = Array.isArray(detail?.labels) ? detail.labels : []
      const plannedStart = plannedDetailEntry(detail, isPlannedStartField, t('plannedStartLabel'))
      const plannedEnd = plannedDetailEntry(detail, isPlannedEndField, t('plannedEndLabel'))
      return [
        { label: platform === 'github' ? t('repository') : t('project'), value: detail?.space?.name || issue?.space?.name || '—' },
        { label: t('type'), value: detail?.workitemType?.name || detail?.categoryId || '—' },
        { label: t('status'), value: statusName },
        { label: t('assignedTo'), value: detail?.assignedTo?.name || '—' },
        { label: t('participants'), value: displayNames(detail?.participants || []) },
        { label: t('trackers'), value: displayNames(detail?.trackers || []) },
        { label: t('creator'), value: detail?.creator?.name || '—' },
        labels.length > 0 && { label: t('labels'), value: displayNames(labels) },
        { label: plannedStart.label, value: plannedStart.value },
        { label: plannedEnd.label, value: plannedEnd.value },
        { label: t('createdAt'), value: formatDate(detail?.gmtCreate) },
        { label: t('updatedAt'), value: formatDate(detail?.gmtModified) },
      ].filter(row => row && row.value !== undefined)
    }

    function IssueDetailPane({
      t, rpc, platform, accountId, organizationId, issue, onOpenReviewHandoff, onStartOrContinue, onWorkItemSaved, projects, defaultProjectId,
    }) {
      const [state, setState] = React.useState({ status: 'loading', detail: null, error: '' })
      const [copiedLink, setCopiedLink] = React.useState('')
      const [reloadKey, setReloadKey] = React.useState(0)
      const [relationsState, setRelationsState] = React.useState({ status: 'idle', records: [], repos: [], error: '' })
      const [editOpen, setEditOpen] = React.useState(false)
      const [notice, setNotice] = React.useState('')
      const [unlinkTarget, setUnlinkTarget] = React.useState(null)
      const [unlinkBusy, setUnlinkBusy] = React.useState(false)
      const issueId = issue?.id || ''

      React.useEffect(() => {
        if (!issueId) {
          setState({ status: 'idle', detail: null, error: '' })
          return
        }
        const controller = new AbortController()
        setState({ status: 'loading', detail: null, error: '' })
        void callRpc(rpc, 'detail', {
          accountId, organizationId, issueId,
        }, controller.signal).then(detail => {
          setState({ status: 'ready', detail, error: '' })
        }).catch(error => {
          if (controller.signal.aborted) return
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : `${t('detailError')} ${error.message || ''}`.trim()
          setState({ status: 'error', detail: null, error: message })
        })
        return () => { controller.abort() }
      }, [rpc, accountId, organizationId, issueId, reloadKey, t])

      React.useEffect(() => {
        if (!issueId || platform !== 'codeup') {
          setRelationsState({ status: 'idle', records: [], repos: [], error: '' })
          return
        }
        const controller = new AbortController()
        setRelationsState(previous => ({ ...previous, status: 'loading', error: '' }))
        const base = { accountId, organizationId }
        void Promise.all([
          callRpc(rpc, 'listCodeRelations', { ...base, workitemId: issueId }, controller.signal),
          callRpc(rpc, 'getWorkItemRepositories', { ...base, issueId }, controller.signal).catch(() => null),
        ]).then(([relations, repoData]) => {
          if (controller.signal.aborted) return
          setRelationsState({
            status: 'ready',
            records: Array.isArray(relations?.records) ? relations.records : [],
            repos: Array.isArray(repoData?.repositories) ? repoData.repositories : [],
            error: '',
          })
        }).catch(error => {
          if (controller.signal.aborted) return
          setRelationsState({ status: 'error', records: [], repos: [], error: error?.message || t('relationLoadError') })
        })
        return () => { controller.abort() }
      }, [rpc, platform, accountId, organizationId, issueId, reloadKey, t])

      if (!issue) {
        return h('div', { className: `${CN}__detailEmpty` }, t('selectIssuePrompt'))
      }

      const detail = state.detail || issue
      const relations = Array.isArray(issue.relations) ? issue.relations : []
      const typeBadge = workitemTypeBadge(t, detail) || workitemTypeBadge(t, issue)
      const fields = detailCustomFieldEntries(detail)
      const externalLink = issueExternalLink(t, platform, issue, detail)
      const linkAddress = externalLink?.href || ''
      const linkCopied = Boolean(linkAddress) && copiedLink === linkAddress
      const actionKind = workitemStageMeta({ statusStageId: detail.statusStageId || issue.statusStageId }).action
      const onCopyLink = () => {
        if (!linkAddress) return
        void copyText(linkAddress).then(() => {
          setCopiedLink(linkAddress)
          setTimeout(() => setCopiedLink(current => (current === linkAddress ? '' : current)), 1600)
        }).catch(() => {})
      }
      const reloadDetail = () => {
        setNotice('')
        setReloadKey(value => value + 1)
      }
      const handleSaved = (saved) => {
        setEditOpen(false)
        setNotice(saved?.warning || '')
        setReloadKey(value => value + 1)
        onWorkItemSaved?.(saved)
      }
      const confirmUnlink = () => {
        const target = unlinkTarget
        const relationId = relationRecordId(target)
        if (!target || !relationId || unlinkBusy) return
        setUnlinkBusy(true)
        void callRpc(rpc, 'updateWorkitem', {
          accountId, organizationId, workitemId: issueId, removeRelationIds: [relationId],
        }).then(result => {
          setUnlinkBusy(false)
          setUnlinkTarget(null)
          setNotice(result?.warning || '')
          setReloadKey(value => value + 1)
        }).catch(error => {
          setUnlinkBusy(false)
          setUnlinkTarget(null)
          setNotice(`${t('relationUnlinkError')} ${error?.message || ''}`.trim())
        })
      }
      const unlinkFooter = [
        h('button', { key: 'cancel', type: 'button', className: `${CN}__button`, disabled: unlinkBusy, onClick: () => setUnlinkTarget(null) }, t('cancel')),
        h('button', { key: 'confirm', type: 'button', className: `${CN}__button ${CN}__buttonDanger`, 'data-action': 'confirm-unlink-code-relation', disabled: unlinkBusy, onClick: confirmUnlink },
          unlinkBusy ? t('loading') : t('relationUnlinkSubmit')),
      ]
      const metaRows = detailMetaRows(t, platform, detail, issue)
      const canEdit = platform === 'codeup' && state.status === 'ready'

      return h('div', { className: `${CN}__detailScroll` },
        h('div', { className: `${CN}__detailHeader` },
          h('div', { className: `${CN}__detailHeaderMeta` },
            h('span', { className: `${CN}__issueSerial` }, detail.serialNumber || issue.serialNumber || issue.id),
            typeBadge && h('span', { className: `${CN}__issueBadge ${typeBadge.className}`.trim() }, typeBadge.label),
            h('span', { className: `${CN}__issueBadge ${workitemStageMeta({ statusStageId: detail.statusStageId || issue.statusStageId }).badgeClass}`.trim() }, detail.status?.name || detail.status?.displayName || detail.statusName || '—'),
            relations.includes('assigned') && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation` }, t('relationAssigned')),
            relations.includes('participant') && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation` }, t('relationParticipant')),
          ),
          h('div', { className: `${CN}__detailHeaderActions` },
            actionKind && typeof onStartOrContinue === 'function' && h('button', {
              type: 'button', className: `${CN}__button ${CN}__buttonPrimary`,
              'data-action': actionKind,
              disabled: state.status === 'loading',
              onClick: () => onStartOrContinue(detail, actionKind),
            }, actionKind === 'start' ? t('actionStart') : t('actionContinue')),
            externalLink && h('a', {
              className: `${CN}__openLink`, href: externalLink.href, target: '_blank',
              rel: 'noopener noreferrer',
            }, externalLink.label, h(ExternalIcon)),
            typeof onOpenReviewHandoff === 'function' && h('button', {
              type: 'button',
              className: `${CN}__button`,
              'data-action': 'review-handoff',
              onClick: () => onOpenReviewHandoff(issue, detail),
            }, t('reviewHandoffAction')),
            h('button', {
              type: 'button', className: `${CN}__button`,
              'data-action': 'copy-issue-link', disabled: !linkAddress, onClick: onCopyLink,
            }, h(CopyIcon), linkCopied ? t('copied') : t('issueCopyLink')),
            canEdit && h('button', {
              type: 'button', className: `${CN}__button`, 'data-action': 'open-edit-workitem',
              disabled: state.status === 'loading' || relationsState.status === 'loading', onClick: () => setEditOpen(true),
            }, t('editWorkItemAction')),
            canEdit && h('button', {
              type: 'button', className: `${CN}__button`, 'data-action': 'reload-workitem-detail',
              disabled: state.status === 'loading', onClick: reloadDetail,
            }, h(RefreshIcon), t('refreshDetailAction')),
          ),
        ),
        h('h3', { className: `${CN}__detailTitle` }, detail.title || detail.subject || issue.title || issue.id),
        state.status === 'loading' && h('p', { className: `${CN}__status`, role: 'status' }, t('detailLoading')),
        state.status === 'error' && h('p', { className: `${CN}__error`, role: 'alert' }, state.error),
        notice && h('p', { className: `${CN}__warning`, role: 'status', 'data-role': 'workitem-save-warning' }, notice),
        state.status === 'ready' && h('div', { className: `${CN}__detailBody` },
          h('dl', { className: `${CN}__detailGrid` }, metaRows.map((row, index) =>
            h(DetailRow, { key: `${row.label}-${index}`, label: row.label, value: row.value }))),
          platform === 'codeup' && h(CodeRelationsPanel, { t, state: relationsState, onRemove: record => setUnlinkTarget(record) }),
          h('section', { className: `${CN}__descriptionSection`, 'aria-label': t('description') },
            h('h4', null, t('description')),
            h(MarkdownDescription, { t, detail }),
          ),
          fields.length > 0 && h('section', { className: `${CN}__customFields`, 'aria-label': t('otherFields') },
            h('h4', null, t('otherFields')),
            h('dl', { className: `${CN}__detailGrid` }, fields.map((field, index) =>
              h(DetailRow, { key: `${field.label}-${index}`, label: field.label, value: field.value }))),
          ),
        ),
        unlinkTarget && h(DialogModal, {
          open: true, title: t('relationUnlinkTitle'), closeLabel: t('close'),
          onClose: unlinkBusy ? () => {} : () => setUnlinkTarget(null), footer: unlinkFooter,
        }, h('p', { className: `${CN}__status` }, t('relationUnlinkConfirm'))),
        editOpen && h(WorkItemFormModal, {
          t, rpc, accountId, organizationId, platform, mode: 'edit',
          issue, detail, relations: relationsState.records, projects, defaultProjectId,
          onClose: () => setEditOpen(false), onSaved: handleSaved,
        }),
      )
    }

    function IssueListItem({ t, issue, selected, cloning, onSelect, onStartOrContinue }) {
      const statusName = issue.status?.name || issue.status?.displayName || issue.statusName || '—'
      const relations = Array.isArray(issue.relations) ? issue.relations : []
      const typeBadge = workitemTypeBadge(t, issue)
      const { action: actionKind, badgeClass: statusClass } = workitemStageMeta(issue)

      return h('div', {
        role: 'button',
        tabIndex: 0,
        className: `${CN}__issueItem ${selected ? 'is-selected' : ''}`.trim(),
        'aria-current': selected ? 'true' : undefined,
        onClick: onSelect,
        onKeyDown: (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onSelect()
          }
        },
      },
      h('div', { className: `${CN}__issueTopRow` },
        h('div', { className: `${CN}__issueTitle`, title: issue.title || issue.subject || issue.id },
          issue.title || issue.subject || issue.id),
        h('span', { className: `${CN}__issueSerial` }, issue.serialNumber || issue.id),
      ),
      h('div', { className: `${CN}__issueBottomRow` },
        h('div', { className: `${CN}__issueInfoCol` },
          h('div', { className: `${CN}__issueBadges` },
            typeBadge && h('span', {
              className: `${CN}__issueBadge ${typeBadge.className}`.trim(),
              'data-workitem-kind': typeBadge.kind || undefined,
            }, typeBadge.label),
            h('span', { className: `${CN}__issueBadge ${statusClass}`.trim() }, statusName),
            relations.includes('assigned') && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation` }, t('relationAssigned')),
            relations.includes('participant') && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation` }, t('relationParticipant')),
          ),
          h('div', { className: `${CN}__issueMeta` },
            h('span', null, issue.project?.name || issue.space?.name || '—'),
            issue.assignedTo?.name && h('span', null, issue.assignedTo.name),
            h('span', null, formatDate(issue.gmtModified)),
          ),
        ),
        actionKind && h('button', {
          type: 'button',
          className: `${CN}__taskActionBtn ${actionKind === 'start' ? `${CN}__taskActionStart` : `${CN}__taskActionContinue`}`,
          'data-action': actionKind,
          disabled: Boolean(cloning),
          onClick: (event) => {
            event.stopPropagation()
            onSelect()
            onStartOrContinue?.(issue, actionKind)
          },
        }, actionKind === 'start' ? t('actionStart') : t('actionContinue')),
      ))
    }

    function cloneResultBadge(t, item) {
      if (item?.worktree && item?.worktreeCreated) return { label: t('cloneStatusWorktreeCreated'), className: `${CN}__issueBadgeDone` }
      if (item?.worktree && item?.worktreeReused) return { label: t('cloneStatusWorktreeReused'), className: `${CN}__issueBadgeActive` }
      if (item?.status === 'cloned') return { label: t('cloneStatusCloned'), className: `${CN}__issueBadgeDone` }
      if (item?.status === 'exists') return { label: t('cloneStatusExists'), className: `${CN}__issueBadgeActive` }
      return { label: t('cloneStatusFailed'), className: `${CN}__issueBadgeTypeBug` }
    }

    function reviewHandoffCore(reviewState) {
      const issue = reviewState.issue || {}
      const order = reviewState.order || null
      return {
        issue,
        detail: reviewState.detail || issue,
        order,
        packet: reviewState.packet || order?.review?.packet || null,
      }
    }

    function reviewHandoffDisplay(reviewState, order, workflowId) {
      return {
        fixedPrompt: reviewState.fixedPrompt || '',
        dualBotRequest: reviewState.dualBotRequest || '',
        topology: normalizeClientReviewTopology(reviewState.topology),
        workflowId,
        currentStatus: reviewState.statusText || order?.status || '',
        canGenerate: Boolean(workflowId && order && !reviewState.busy),
      }
    }

    // core=in-session（会话内 /code-review 即放行），dsh=implementer-subagent，bot=dual-bot。
    function normalizeClientReviewTopology(raw) {
      const clean = String(raw || '').trim().toLowerCase()
      if (clean === 'in-session') return 'in-session'
      if (clean === 'dual-bot') return 'dual-bot'
      return 'implementer-subagent'
    }

    function reviewHandoffIsolationNoticeKey(topology) {
      if (topology === 'dual-bot') return 'reviewHandoffBotNotice'
      if (topology === 'in-session') return 'reviewHandoffCoreNotice'
      return 'reviewHandoffIsolationNotice'
    }

    function reviewHandoffDerived(reviewState) {
      const { issue, detail, order, packet } = reviewHandoffCore(reviewState)
      const workflowId = order?.workflowId || reviewState.workflowId || ''
      return { issue, detail, order, packet, ...reviewHandoffDisplay(reviewState, order, workflowId) }
    }

    function reviewHandoffTitle(t, issue) {
      return issue.serialNumber
        ? `${t('reviewHandoffTitle')} · ${issue.serialNumber}`
        : t('reviewHandoffTitle')
    }

    function reviewHandoffTaskName(detail, issue) {
      return detail.title || detail.subject || issue.title || issue.serialNumber || issue.id || ''
    }

    function reviewHandoffPreparedPatch(res, order) {
      return {
        busy: false,
        error: '',
        order: res?.order || order,
        packet: res?.packet || null,
        fixedPrompt: res?.fixedPrompt || '',
        dualBotRequest: res?.dualBotRequest || '',
        statusText: res?.status || res?.order?.status || '待质量评审',
      }
    }

    function generateReviewHandoff({ rpc, reviewState, workflowId, topology, detail, issue, platform, order, canGenerate, onUpdate }) {
      if (!canGenerate || !rpc) return
      onUpdate({ busy: true, error: '', verifyResult: null })
      void callRpc(rpc, 'prepareReviewHandoff', {
        workflowId,
        specRef: reviewState.specRef || '',
        selfReportedVerification: reviewState.selfReportedVerification || '',
        topology: normalizeClientReviewTopology(topology),
        taskName: reviewHandoffTaskName(detail, issue),
        taskUrl: taskIssueUrl(platform, issue, detail),
      }).then((res) => {
        onUpdate(reviewHandoffPreparedPatch(res, order))
      }).catch((err) => {
        onUpdate({ busy: false, error: err?.message || '生成评审交接包失败。' })
      })
    }

    function canVerifyReviewReport(reviewState, workflowId, rpc) {
      return Boolean(workflowId && rpc && !reviewState.busy && String(reviewState.reportText || '').trim())
    }

    function reviewVerifyResultPatch(res, order, currentStatus) {
      return {
        busy: false,
        error: '',
        order: res?.order || order,
        statusText: res?.order?.status || currentStatus,
        verifyResult: res?.verification || null,
      }
    }

    function verifyReviewHandoff({ rpc, reviewState, workflowId, order, currentStatus, onUpdate }) {
      if (!canVerifyReviewReport(reviewState, workflowId, rpc)) return
      onUpdate({ busy: true, error: '' })
      void callRpc(rpc, 'verifyReviewReport', {
        workflowId,
        reportText: String(reviewState.reportText || ''),
      }).then((res) => {
        onUpdate(reviewVerifyResultPatch(res, order, currentStatus))
      }).catch((err) => {
        onUpdate({ busy: false, error: err?.message || '校验评审报告失败。' })
      })
    }

    function copyReviewHandoffPrompt({ topology, dualBotRequest, fixedPrompt, setCopied }) {
      const text = normalizeClientReviewTopology(topology) === 'dual-bot' ? (dualBotRequest || fixedPrompt) : fixedPrompt
      if (!text) return
      void copyText(text).then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 1600)
      }).catch(() => {})
    }

    function buildReviewHandoffFooter({ t, order, canGenerate, onClose, onGenerate }) {
      return [
        h('button', {
          key: 'close',
          type: 'button',
          className: `${CN}__button`,
          onClick: onClose,
        }, t('close')),
        order && h('button', {
          key: 'generate',
          type: 'button',
          className: `${CN}__button ${CN}__buttonPrimary`,
          'data-action': 'generate-review-handoff',
          disabled: !canGenerate,
          onClick: onGenerate,
        }, t('reviewGenerateBtn')),
      ].filter(Boolean)
    }

    function renderReviewAutoHint({ t, reviewState, fixedPrompt }) {
      if (!reviewState.autoGenerated || !fixedPrompt) return null
      return h('p', {
        className: `${CN}__cloneSummary`, role: 'status', 'data-role': 'review-auto-generated-hint',
      }, t('reviewAutoGeneratedHint'))
    }

    function renderReviewHandoffSummary({ t, order, packet, workflowId, currentStatus }) {
      return h('div', { className: `${CN}__workflowPanel`, 'data-role': 'review-order-summary' },
        h('div', { className: `${CN}__workflowMetaRow` },
          h('span', { className: `${CN}__hint` }, `${t('workflowOrderLabel')}：${workflowId}`),
          h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeActive`, 'data-role': 'review-order-status' }, `${t('workflowStatusLabel')}：${currentStatus || order.status || '—'}`),
        ),
        h('p', { className: `${CN}__hint` },
          `模式：${order.mode || 'direct'} · 分支：${packet?.reviewBranch || order.workspace?.branch || '—'} · 基线：${displayBaseBranch(packet?.baseBranch) || displayBaseBranch(order.baseBranch) || 'origin/master'}`),
        order.workspace?.path && h('p', { className: `${CN}__clonePath` }, `工作目录：${packet?.reviewWorktree || order.workspace.path}`),
      )
    }

    function renderReviewHandoffForm({ t, reviewState, topology, onUpdate }) {
      return h('div', { className: `${CN}__reviewSection` },
        h('div', { className: `${CN}__baseBranchRow` },
          h('span', { className: `${CN}__modelPickerLabel` }, t('reviewTopologyLabel')),
          h(NativeSelect, {
            value: topology,
            options: [
              { value: 'implementer-subagent', label: t('reviewTopologyDsh') },
              { value: 'dual-bot', label: t('reviewTopologyBot') },
              { value: 'in-session', label: t('reviewTopologyCore') },
            ],
            disabled: Boolean(reviewState.busy),
            ariaLabel: t('reviewTopologyLabel'),
            onChange: next => onUpdate({ topology: normalizeClientReviewTopology(next) }),
          }),
        ),
        h('div', { className: `${CN}__field` },
          h('label', null, t('reviewSpecLabel')),
          h('input', {
            type: 'text',
            className: `${CN}__searchInput`,
            value: reviewState.specRef || '',
            disabled: Boolean(reviewState.busy),
            'data-role': 'review-spec-input',
            placeholder: t('reviewSpecPlaceholder'),
            onChange: e => onUpdate({ specRef: e.target.value }),
          }),
        ),
        h('div', { className: `${CN}__field` },
          h('label', null, t('reviewVerificationLabel')),
          h('textarea', {
            className: `${CN}__promptTextarea`,
            rows: 3,
            value: reviewState.selfReportedVerification || '',
            disabled: Boolean(reviewState.busy),
            'data-role': 'review-verification-input',
            placeholder: t('reviewVerificationPlaceholder'),
            onChange: e => onUpdate({ selfReportedVerification: e.target.value }),
          }),
        ),
      )
    }

    function renderReviewHandoffPrompt({ t, fixedPrompt, dualBotRequest, topology, copied, onCopy }) {
      return h('div', { className: `${CN}__reviewSection`, 'data-role': 'review-prompt-output' },
        h('div', { className: `${CN}__workflowMetaRow` },
          h('label', { className: `${CN}__promptEditorLabel` }, t('reviewPromptOutputLabel')),
          h('button', {
            type: 'button',
            className: `${CN}__button ${CN}__buttonSm`,
            'data-action': 'copy-review-prompt',
            onClick: onCopy,
          }, h(CopyIcon), copied ? t('copied') : t('reviewCopyPromptBtn')),
        ),
        h('textarea', {
          className: `${CN}__promptTextarea`,
          rows: 10,
          readOnly: true,
          value: fixedPrompt,
          'data-role': 'review-fixed-prompt',
        }),
        topology === 'dual-bot' && dualBotRequest && h('div', { className: `${CN}__field` },
          h('label', { className: `${CN}__promptEditorLabel` }, t('reviewDualRequestLabel')),
          h('textarea', {
            className: `${CN}__promptTextarea`,
            rows: 8,
            readOnly: true,
            value: dualBotRequest,
            'data-role': 'review-dual-request',
          }),
        ),
      )
    }

    function renderReviewHandoffVerify({ t, reviewState, topology, onUpdate, onVerify }) {
      if (topology === 'in-session') return null
      return h('div', { className: `${CN}__reviewSection`, 'data-role': 'review-verify-section' },
        h('label', { className: `${CN}__promptEditorLabel` }, t('reviewVerifyTitle')),
        h('textarea', {
          className: `${CN}__promptTextarea`,
          rows: 4,
          value: reviewState.reportText || '',
          disabled: Boolean(reviewState.busy),
          'data-role': 'review-report-input',
          placeholder: t('reviewVerifyPlaceholder'),
          onChange: e => onUpdate({ reportText: e.target.value }),
        }),
        h('div', { className: `${CN}__formActions` },
          h('button', {
            type: 'button',
            className: `${CN}__button`,
            'data-action': 'verify-review-report',
            disabled: Boolean(reviewState.busy) || !String(reviewState.reportText || '').trim(),
            onClick: onVerify,
          }, t('reviewVerifyBtn')),
        ),
        reviewState.verifyResult && h('p', {
          className: reviewState.verifyResult.valid ? `${CN}__cloneSummary` : `${CN}__error`,
          role: reviewState.verifyResult.valid ? 'status' : 'alert',
          'data-role': 'review-verify-result',
        }, reviewState.verifyResult.valid
          ? `评审报告校验通过（结论：${reviewState.verifyResult.conclusion}，分支：${reviewState.verifyResult.reviewedBranch || '—'}，HEAD：${reviewState.verifyResult.reviewedHead || '—'}）`
          : `评审报告无效（${reviewState.verifyResult.code}）：${reviewState.verifyResult.reason}`),
      )
    }

    function ReviewHandoffModal({
      t,
      rpc,
      platform,
      reviewState,
      onClose,
      onUpdate,
    }) {
      const [copied, setCopied] = React.useState(false)
      if (!reviewState?.open) return null
      const { issue, detail, order, packet, fixedPrompt, dualBotRequest, topology, workflowId, currentStatus, canGenerate } = reviewHandoffDerived(reviewState)
      const handleGenerate = () => generateReviewHandoff({ rpc, reviewState, workflowId, topology, detail, issue, platform, order, canGenerate, onUpdate })
      const handleVerify = () => verifyReviewHandoff({ rpc, reviewState, workflowId, order, currentStatus, onUpdate })
      const handleCopyPrompt = () => copyReviewHandoffPrompt({ topology, dualBotRequest, fixedPrompt, setCopied })
      const isolationNoticeKey = reviewHandoffIsolationNoticeKey(topology)
      const footer = buildReviewHandoffFooter({ t, order, canGenerate, onClose, onGenerate: handleGenerate })
      const title = reviewHandoffTitle(t, issue)

      return h(DialogModal, {
        open: true,
        className: `${CN}__cloneModalConfirm ${CN}__reviewModal`,
        title,
        closeLabel: t('close'),
        onClose,
        footer,
      },
      h('div', { className: `${CN}__cloneModalBody` },
        h('p', { className: `${CN}__warning`, role: 'note', 'data-role': 'review-isolation-notice' }, t(isolationNoticeKey)),
        reviewState.loading && h('p', { className: `${CN}__status`, role: 'status' }, t('detailLoading')),
        reviewState.error && h('p', { className: `${CN}__error`, role: 'alert' }, reviewState.error),
        !reviewState.loading && !order && h('p', { className: `${CN}__error`, role: 'alert', 'data-role': 'review-no-order' }, t('reviewHandoffNoOrder')),
        order && renderReviewHandoffSummary({ t, order, packet, workflowId, currentStatus }),
        renderReviewAutoHint({ t, reviewState, fixedPrompt }),
        order && renderReviewHandoffForm({ t, reviewState, topology, onUpdate }),
        fixedPrompt && renderReviewHandoffPrompt({ t, fixedPrompt, dualBotRequest, topology, copied, onCopy: handleCopyPrompt }),
        order && renderReviewHandoffVerify({ t, reviewState, topology, onUpdate, onVerify: handleVerify }),
      ))
    }

    function TaskCloneModal({
      t,
      platform,
      cloneState,
      onClose,
      onRetry,
      onPromptDraftChange,
      onBaseBranchChange,
      onModeChange,
      onIntegrationChange,
      onConfirmSend,
      onSkipSend,
      modelCatalogState,
      sessionModel,
      onSessionModelChange,
      onSpecVariantToggle,
    }) {
      const open = cloneState.status !== 'idle'
      if (!open) return null

      const issue = cloneState.issue || {}
      const issueLabel = issue.serialNumber || issue.id || ''
      const actionTitle = cloneState.actionKind === 'continue'
        ? t('cloneModalTitleContinue')
        : t('cloneModalTitleStart')
      const title = issueLabel ? `${actionTitle} · ${issueLabel}` : actionTitle
      const results = Array.isArray(cloneState.results) ? cloneState.results : []
      const hasFailure = results.some(item => item.status === 'failed')
      const externalLink = issueExternalLink(t, platform, issue, issue)
      const isPreparingPrompt = cloneState.status === 'preparing-prompt'
      const isConfirmPrompt = cloneState.status === 'confirm-prompt'
      const isSubmitting = Boolean(cloneState.submitting)
      const promptDraft = typeof cloneState.promptDraft === 'string' ? cloneState.promptDraft : ''
      const requestedBaseBranch = typeof cloneState.baseBranch === 'string' && !isCommitShaRef(cloneState.baseBranch)
        ? cloneState.baseBranch.trim()
        : ''

      const footer = isConfirmPrompt
        ? buildConfirmPromptFooter({
            t, promptDraft, onClose, onSkipSend, onConfirmSend,
            submitting: isSubmitting,
            sendDisabled: cloneState.dispatchVariant !== 'dsh',
            submittingText: requestedBaseBranch ? t('cloneLoadingWithBase') : t('cloneLoading'),
          })
        : isPreparingPrompt
          ? [
              h('button', {
                key: 'cancel',
                type: 'button',
                className: `${CN}__button`,
                onClick: onClose,
              }, t('cancel')),
            ]
          : [
              (cloneState.status === 'error' || (cloneState.status === 'done' && hasFailure)) && h('button', {
                key: 'retry',
                type: 'button',
                className: `${CN}__button`,
                onClick: onRetry,
              }, t('retry')),
              h('button', {
                key: 'close',
                type: 'button',
                className: `${CN}__button ${CN}__buttonPrimary`,
                onClick: onClose,
              }, t('close')),
            ].filter(Boolean)

      return h(DialogModal, {
        open: true,
        className: isConfirmPrompt ? `${CN}__cloneModalConfirm` : '',
        title,
        closeLabel: t('close'),
        onClose,
        footer,
      },
      h('div', { className: `${CN}__cloneModalBody` },
        (issue.title || issue.subject) && h('p', { className: `${CN}__cloneIssueTitle` }, issue.title || issue.subject),
        !isConfirmPrompt && requestedBaseBranch && h('p', { className: `${CN}__hint`, 'data-role': 'clone-base-branch' }, `${t('cloneBaseBranchInfo')}：${requestedBaseBranch}`),
        isPreparingPrompt && h('p', { className: `${CN}__status`, role: 'status' }, t('detailLoading')),
        cloneState.status === 'loading' && h('p', { className: `${CN}__status`, role: 'status' }, requestedBaseBranch ? t('cloneLoadingWithBase') : t('cloneLoading')),
        cloneState.status === 'opening-workspace' && h('p', { className: `${CN}__status`, role: 'status' }, t('cloneOpeningWorkspace')),
        cloneState.status === 'starting-agent' && h('p', { className: `${CN}__status`, role: 'status' }, t('cloneStartingAgent')),
        isConfirmPrompt && renderConfirmPromptSection({
          t,
          promptDraft,
          onPromptDraftChange,
          catalogState: modelCatalogState,
          sessionModel,
          onSessionModelChange,
          hintText: t('taskPromptPreviewHint'),
          showBaseBranch: true,
          baseBranch: cloneState.baseBranch || '',
          onBaseBranchChange,
          showWorkflowMode: true,
          mode: cloneState.mode || 'direct',
          onModeChange,
          integration: cloneState.integration || null,
          onIntegrationChange,
          specVariants: cloneState.specVariants || null,
          dispatchVariant: cloneState.dispatchVariant || 'dsh',
          variantPrompts: cloneState.variantPrompts || null,
          onSpecVariantToggle,
          workflowId: cloneState.workflowId || '',
          workflowStatus: cloneState.workflowStatus || '待派发',
          submitting: isSubmitting,
          submittingText: requestedBaseBranch ? t('cloneLoadingWithBase') : t('cloneLoading'),
          error: cloneState.error || '',
        }),
        cloneState.status === 'empty' && h('div', { className: `${CN}__cloneEmpty`, role: 'alert' },
          h('p', { className: `${CN}__warning` }, t('cloneNoRepos')),
          externalLink && h('a', {
            className: `${CN}__openLink`,
            href: externalLink.href,
            target: '_blank',
            rel: 'noopener noreferrer',
          }, externalLink.label, h(ExternalIcon)),
        ),
        cloneState.status === 'error' && h('p', { className: `${CN}__error`, role: 'alert' }, cloneState.error),
        cloneState.status === 'done' && h('div', { className: `${CN}__cloneDone` },
          cloneState.baseDir && h('p', { className: `${CN}__hint` }, `${t('cloneTargetDir')}：${cloneState.baseDir}`),
          h('p', {
            className: hasFailure ? `${CN}__warning` : `${CN}__cloneSummary`,
            role: 'status',
          }, hasFailure ? t('clonePartialFailure') : t('cloneAllSuccess')),
          cloneState.error && h('p', { className: `${CN}__error`, role: 'alert' }, cloneState.error),
          h('ul', { className: `${CN}__cloneList` }, results.map((item, idx) => {
            const badge = cloneResultBadge(t, item)
            const baseBranch = displayBaseBranch(item.baseBranch) || displayBaseBranch(item.baseRef) || ''
            const branchText = item.branch ? (baseBranch ? `${baseBranch} → ${item.branch}` : item.branch) : ''
            return h('li', { key: `${item.targetDir || item.name}-${idx}`, className: `${CN}__cloneItem` },
              h('div', { className: `${CN}__cloneItemTop` },
                h('span', { className: `${CN}__cloneRepoName` }, item.name || item.path),
                h('span', { className: `${CN}__issueBadge ${badge.className}`.trim() }, badge.label),
              ),
              branchText && h('div', { className: `${CN}__clonePath` }, `${t('cloneBranchInfo')}：${branchText}`),
              item.targetDir && h('div', { className: `${CN}__clonePath` }, item.targetDir),
              item.error && h('div', { className: `${CN}__cloneItemError` }, item.error),
            )
          })),
        ),
      ))
    }

    const WORKITEM_PAGE_SIZE = 20

    function mergeIssueItems(existingItems, incomingItems) {
      const byId = new Map()
      for (const item of existingItems) {
        if (item?.id) byId.set(item.id, item)
      }
      for (const item of incomingItems) {
        if (!item?.id) continue
        const previous = byId.get(item.id)
        if (!previous) {
          byId.set(item.id, item)
        } else {
          const relations = [...new Set([...(previous.relations ?? []), ...(item.relations ?? [])])]
            .sort((a, b) => (a === 'assigned' ? -1 : 1) - (b === 'assigned' ? -1 : 1))
          byId.set(item.id, { ...previous, ...item, relations })
        }
      }
      return [...byId.values()]
    }

    function formatTotalSummary(t, { loadedCount, hasMore, totalCount, countStatus, countTruncated, unitLabel }) {
      const unit = unitLabel || t('issueCount')
      const plus = countTruncated ? '+' : ''
      if (typeof totalCount === 'number' && Number.isFinite(totalCount)) {
        const displayTotal = Math.max(totalCount, loadedCount)
        if (hasMore && loadedCount < displayTotal) {
          return `${t('totalPrefix')} ${displayTotal}${plus} ${unit}（${t('loadedCount')} ${loadedCount}）`
        }
        return `${t('totalPrefix')} ${displayTotal}${plus} ${unit}`
      }
      if (!hasMore) {
        return `${t('totalPrefix')} ${loadedCount} ${unit}`
      }
      if (countStatus === 'loading') {
        return `${t('loadedCount')} ${loadedCount} ${unit} · ${t('countingTotal')}`
      }
      return `${t('loadedCount')} ${loadedCount}+ ${unit}`
    }

    function IssueWorkbench({ t, rpc, workspaces, uiWorkspace, modelsRemote, sessionRemote, autoPrompt, account, accountTools, onSaveAutoPrompt }) {
      const [organizationId, setOrganizationId] = React.useState('')
      const [projectId, setProjectId] = React.useState('all')
      const [reload, setReload] = React.useState(0)
      const [selectedIssueId, setSelectedIssueId] = React.useState(null)
      const [state, setState] = React.useState({
        status: 'loading',
        data: null,
        error: '',
        loadingMore: false,
        loadMoreError: '',
      })
      const [countState, setCountState] = React.useState({
        status: 'idle',
        total: null,
        truncated: false,
      })
      const [cloneState, setCloneState] = React.useState({
        status: 'idle',
        issue: null,
        detail: null,
        actionKind: 'start',
        mode: 'direct',
        baseBranch: '',
        integration: defaultIntegrationForm(),
        workflowId: '',
        workflowStatus: '待派发',
        promptSourcePath: '',
        baseDir: '',
        results: [],
        workspaceId: '',
        promptDraft: '',
        error: '',
        submitting: false,
      })
      const [sessionModel, setSessionModel] = React.useState(null)
      const modelCatalogState = useSessionModelCatalog(
        { modelsRemote, sessionRemote },
        cloneState.status === 'confirm-prompt',
      )
      const [reviewState, setReviewState] = React.useState({
        open: false,
        loading: false,
        busy: false,
        issue: null,
        detail: null,
        order: null,
        workflowId: '',
        statusText: '',
        packet: null,
        fixedPrompt: '',
        dualBotRequest: '',
        topology: 'implementer-subagent',
        specRef: '',
        selfReportedVerification: '',
        reportText: '',
        verifyResult: null,
        error: '',
      })
      const [scope, setScope] = React.useState('related')
      const [keywordDraft, setKeywordDraft] = React.useState('')
      const [keyword, setKeyword] = React.useState('')
      const [createOpen, setCreateOpen] = React.useState(false)
      const [pendingSelectId, setPendingSelectId] = React.useState('')
      const pendingSelectRef = React.useRef('')
      pendingSelectRef.current = pendingSelectId || pendingSelectRef.current
      const sentinelRef = React.useRef(null)
      const loadMoreControllerRef = React.useRef(null)
      const countControllerRef = React.useRef(null)
      const cloneControllerRef = React.useRef(null)
      const handingOffRef = React.useRef(false)
      const loadingMoreRef = React.useRef(false)
      const queryKeyRef = React.useRef('')
      const isGitHub = account.platform === 'github'
      const isSupportedPlatform = SUPPORTED_ISSUE_PLATFORMS.has(account.platform)
      const canLoad = isSupportedPlatform && Boolean(rpc)
      const canLaunchSkillSession = canLaunchSessionPrompt(sessionRemote, uiWorkspace)

      React.useEffect(() => {
        if (!canLoad) return
        const queryKey = `${account.id}\0${organizationId}\0${projectId}\0${scope}\0${keyword}\0${reload}`
        queryKeyRef.current = queryKey
        loadMoreControllerRef.current?.abort()
        loadMoreControllerRef.current = null
        countControllerRef.current?.abort()
        countControllerRef.current = null
        loadingMoreRef.current = false
        const controller = new AbortController()
        setSelectedIssueId(null)
        setCountState({ status: 'idle', total: null, truncated: false })
        setState(previous => ({
          status: 'loading',
          data: previous.data,
          error: '',
          loadingMore: false,
          loadMoreError: '',
        }))
        void callRpc(rpc, 'load', {
          accountId: account.id,
          organizationId,
          projectId,
          scope,
          keyword,
          pageSize: WORKITEM_PAGE_SIZE,
        }, controller.signal).then(data => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          const loadedItems = data?.items ?? []
          const firstId = loadedItems[0]?.id ?? null
          const pendingId = pendingSelectRef.current
          const targetItem = pendingId ? loadedItems.find(item => item.id === pendingId) : null
          pendingSelectRef.current = ''
          if (pendingId) setPendingSelectId('')
          setSelectedIssueId(targetItem ? targetItem.id : firstId)
          setState({ status: 'ready', data, error: '', loadingMore: false, loadMoreError: '' })

          const hasMore = Boolean(data?.hasMore && data?.nextCursor)
          if (typeof data?.totalCount === 'number') {
            setCountState({ status: 'ready', total: data.totalCount, truncated: Boolean(data?.truncated) })
          } else if (!hasMore) {
            setCountState({ status: 'ready', total: loadedItems.length, truncated: Boolean(data?.truncated) })
          } else {
            const countController = new AbortController()
            countControllerRef.current = countController
            setCountState({ status: 'loading', total: null, truncated: false })
            void callRpc(rpc, 'count', {
              accountId: account.id,
              organizationId: organizationId || data?.selectedOrganizationId || '',
              projectId: projectId || data?.selectedProjectId || 'all',
              scope,
            }, countController.signal).then(countData => {
              if (countController.signal.aborted || queryKeyRef.current !== queryKey) return
              setCountState({
                status: 'ready',
                total: typeof countData?.total === 'number' ? countData.total : null,
                truncated: Boolean(countData?.truncated),
              })
            }).catch(() => {
              if (countController.signal.aborted || queryKeyRef.current !== queryKey) return
              setCountState({ status: 'error', total: null, truncated: false })
            })
          }
        }).catch(error => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error.message || t('issueUnavailable'))
          setState(previous => ({
            status: 'error',
            data: previous.data,
            error: message,
            loadingMore: false,
            loadMoreError: '',
          }))
        })
        return () => {
          controller.abort()
          loadMoreControllerRef.current?.abort()
          loadMoreControllerRef.current = null
          countControllerRef.current?.abort()
          countControllerRef.current = null
          loadingMoreRef.current = false
        }
      }, [rpc, account.id, account.platform, canLoad, organizationId, projectId, scope, keyword, reload, t])

      const data = state.data
      const loading = state.status === 'loading'
      const loadingMore = Boolean(state.loadingMore)
      const loadMoreError = state.loadMoreError || ''
      const organizations = data?.organizations ?? []
      const projects = data?.projects ?? []
      const items = data?.items ?? []
      const hasMore = Boolean(data?.hasMore && data?.nextCursor)
      const selectedOrganizationId = organizationId || data?.selectedOrganizationId || (isGitHub ? 'all' : '')
      const selectedProjectId = projectId || data?.selectedProjectId || 'all'
      const activeIssue = items.find(item => item.id === selectedIssueId) ?? items[0] ?? null
      const effectiveTotalCount = !hasMore
        ? items.length
        : (countState.total !== null
            ? countState.total
            : (typeof data?.totalCount === 'number' ? data.totalCount : null))

      const loadMore = React.useCallback(() => {
        if (!canLoad || state.status !== 'ready' || loadingMoreRef.current) return
        const cursor = state.data?.nextCursor
        if (!state.data?.hasMore || !cursor) return
        const queryKey = queryKeyRef.current
        loadingMoreRef.current = true
        loadMoreControllerRef.current?.abort()
        const controller = new AbortController()
        loadMoreControllerRef.current = controller
        setState(previous => ({ ...previous, loadingMore: true, loadMoreError: '' }))
        void callRpc(rpc, 'load', {
          accountId: account.id,
          organizationId: selectedOrganizationId,
          projectId: selectedProjectId,
          scope,
          keyword,
          pageSize: WORKITEM_PAGE_SIZE,
          cursor,
        }, controller.signal).then(nextData => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          loadingMoreRef.current = false
          if (loadMoreControllerRef.current === controller) loadMoreControllerRef.current = null
          const nextHasMore = Boolean(nextData?.hasMore && nextData?.nextCursor)
          setState(previous => {
            const prevData = previous.data || {}
            const mergedItems = mergeIssueItems(prevData.items ?? [], nextData?.items ?? [])
            return {
              ...previous,
              loadingMore: false,
              loadMoreError: '',
              data: {
                ...prevData,
                ...nextData,
                organizations: nextData?.organizations?.length ? nextData.organizations : (prevData.organizations ?? []),
                projects: nextData?.projects?.length ? nextData.projects : (prevData.projects ?? []),
                items: mergedItems,
                totalCount: !nextHasMore ? mergedItems.length : (prevData.totalCount ?? null),
                hasMore: nextHasMore,
                nextCursor: nextData?.nextCursor ?? null,
                truncated: Boolean(prevData.truncated || nextData?.truncated),
                stats: {
                  ...(prevData.stats ?? {}),
                  ...(nextData?.stats ?? {}),
                  projectsTotal: Math.max(prevData.stats?.projectsTotal ?? 0, nextData?.stats?.projectsTotal ?? 0),
                  pagesFetched: (prevData.stats?.pagesFetched ?? 0) + (nextData?.stats?.pagesFetched ?? 0),
                  itemsScanned: (prevData.stats?.itemsScanned ?? 0) + (nextData?.stats?.itemsScanned ?? 0),
                  itemsReturned: mergedItems.length,
                },
              },
            }
          })
        }).catch(error => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          loadingMoreRef.current = false
          if (loadMoreControllerRef.current === controller) loadMoreControllerRef.current = null
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error.message || (isGitHub ? t('loadMoreGithubError') : t('loadMoreError')))
          setState(previous => ({ ...previous, loadingMore: false, loadMoreError: message }))
        })
      }, [canLoad, state.status, state.data, rpc, account.id, selectedOrganizationId, selectedProjectId, scope, keyword, t])

      React.useEffect(() => {
        if (!hasMore || loading || loadingMore || loadMoreError) return
        const sentinel = sentinelRef.current
        if (!sentinel) return
        const scrollRoot = sentinel.closest?.(`.${CN}__listScroll`)
          ?? sentinel.closest?.(`.${CN}__page`)
          ?? null
        const useScrollRoot = Boolean(scrollRoot && scrollRoot.scrollHeight > scrollRoot.clientHeight)
        const checkPosition = () => {
          if (loadingMoreRef.current) return
          const rect = sentinel.getBoundingClientRect()
          const activeScrollRoot = scrollRoot && scrollRoot.scrollHeight > scrollRoot.clientHeight ? scrollRoot : null
          const viewportBottom = activeScrollRoot
            ? activeScrollRoot.getBoundingClientRect().bottom
            : (typeof window !== 'undefined' ? window.innerHeight : 0)
          if (rect.top <= viewportBottom + 160) {
            loadMore()
          }
        }

        let observer = null
        if (typeof IntersectionObserver === 'function') {
          observer = new IntersectionObserver((entries) => {
            if (entries.some(entry => entry.isIntersecting)) {
              loadMore()
            }
          }, {
            root: useScrollRoot ? scrollRoot : null,
            rootMargin: '160px 0px',
          })
          observer.observe(sentinel)
        }

        scrollRoot?.addEventListener('scroll', checkPosition, { passive: true })
        if (typeof window !== 'undefined') {
          window.addEventListener('scroll', checkPosition, { passive: true })
        }
        return () => {
          observer?.disconnect()
          scrollRoot?.removeEventListener('scroll', checkPosition)
          if (typeof window !== 'undefined') {
            window.removeEventListener('scroll', checkPosition)
          }
        }
      }, [hasMore, loading, loadingMore, loadMoreError, loadMore])

      const finalizeTaskWorkspaceAndPrompt = React.useCallback(async ({
        controller, issue, actionKind, baseBranch: requestedBaseBranch = '', baseDir, results, workspaceId, sendPrompt, promptText, modelSelection = null, sessionTitle = '',
      }) => {
        const env = { sessionRemote, uiWorkspace, canLaunchSkillSession, t }
        const target = { workspaceId, sendPrompt, promptText, modelSelection, sessionTitle }
        const baseModal = { issue, actionKind, baseBranch: requestedBaseBranch, baseDir, results }
        const idleModal = {
          status: 'idle', issue: null, actionKind: 'start', baseBranch: '', baseDir: '',
          results: [], workspaceId: '', promptDraft: '', error: '', submitting: false,
        }
        setCloneState({
          ...baseModal,
          status: supportsConnectWorkspaceHandoff(env, target) ? 'starting-agent' : 'opening-workspace',
          workspaceId, promptDraft: promptText, error: '',
        })
        await finalizeWorkspaceHandoff({
          env, target,
          callbacks: createHandoffCallbacks({
            t, controller, cloneControllerRef, handingOffRef, setCloneState, baseModal, idleModal,
            onAfterComplete: () => setSessionModel(null),
          }),
        })
      }, [canLaunchSkillSession, sessionRemote, uiWorkspace, t])

      const startCloneRepos = React.useCallback((issue, actionKind = 'start') => {
        if (!canLoad || !issue?.id) return
        const orgId = issue.organizationId || data?.selectedOrganizationId || selectedOrganizationId
        const promptConfig = normalizeAutoPromptConfig(autoPrompt)
        const worktreeBranch = buildTaskWorktreeBranch(issue)
        const promptKind = actionKind === 'continue' ? 'task-continue' : 'task-start'
        const canOpenWorkspaceEnv = Boolean(
          workspaces
          && typeof workspaces.create === 'function'
          && uiWorkspace
          && typeof uiWorkspace.openWorkspace === 'function',
        )
        cloneControllerRef.current?.abort()
        const controller = new AbortController()
        cloneControllerRef.current = controller
        setSessionModel(null)

        // Confirm-first mode: fetch detail, check existing order, and render from
        // live truth-source BEFORE cloning so the user can pick mode/baseBranch or cancel safely.
        if (promptConfig.enabled && promptConfig.confirmBeforeSend && canLaunchSkillSession && canOpenWorkspaceEnv) {
          setCloneState({
            status: 'preparing-prompt',
            issue,
            detail: null,
            actionKind,
            mode: 'direct',
            baseBranch: '',
            integration: defaultIntegrationForm(),
            workflowId: '',
            workflowStatus: '待派发',
            promptSourcePath: '',
            baseDir: '',
            results: [],
            workspaceId: '',
            promptDraft: '',
            error: '',
            submitting: false,
          })
          void (async () => {
            const [detail, existingInfo] = await Promise.all([
              callRpc(rpc, 'detail', {
                accountId: account.id,
                organizationId: orgId,
                issueId: issue.id,
              }, controller.signal).catch(() => null),
              callRpc(rpc, 'getWorkflowOrder', {
                taskId: issue.id,
                branch: worktreeBranch,
              }, controller.signal).catch(() => null),
            ])
            if (controller.signal.aborted) return
            const existingOrder = await reconcileOrderWithTerminalTicket(
              rpc, existingInfo?.order || null, detail, issue, controller.signal,
            )
            if (controller.signal.aborted) return
            const initialMode = existingOrder?.mode === 'integration' ? 'integration' : 'direct'
            const storedBaseBranch = String(existingOrder?.baseBranch || '').trim()
            const initialBaseBranch = storedBaseBranch && storedBaseBranch !== 'origin/master' && !isCommitShaRef(storedBaseBranch)
              ? storedBaseBranch
              : ''
            const initialRelation = initialMode === 'integration'
              ? resolveIntegrationRelation({
                  issue,
                  detail,
                  items,
                  existingOrder,
                  coordination: existingInfo?.coordination || null,
                  normalizeDescription: (raw, fmt) => normalizeRichDescription(raw, fmt).description,
                })
              : null
            let initialIntegration = initialMode === 'integration'
              ? integrationFormFromRelation(existingOrder?.integration, initialRelation, existingInfo?.coordination || null, Boolean(existingOrder?.integration?.featureSlug))
              : seedIntegrationFormFromDescription(
                  integrationFormFromCoordination(existingOrder?.integration, existingInfo?.coordination),
                  { detail, issue, items },
                )
            if (initialMode === 'integration' && initialIntegration.needsRemoteLookup) {
              const remoteCtx = await callRpc(rpc, 'resolveIntegrationContext', {
                accountId: account.id,
                organizationId: orgId,
                issue,
                detail,
                candidateItems: items,
              }, controller.signal).catch(() => null)
              if (controller.signal.aborted) return
              if (remoteCtx?.relation) {
                initialIntegration = integrationFormFromRelation(
                  initialIntegration,
                  remoteCtx.relation,
                  remoteCtx.coordination || existingInfo?.coordination || null,
                  Boolean(existingOrder?.integration?.featureSlug),
                )
              }
            }
            const initialIntegrationPayload = initialMode === 'integration'
              ? buildIntegrationPayloadFromForm(initialIntegration, worktreeBranch)
              : null
            const initialWorktreeBranch = initialIntegrationPayload?.role === 'parent' && !initialIntegrationPayload?.sliceId
              ? (initialIntegrationPayload.integrationBranch || worktreeBranch)
              : (initialIntegrationPayload?.sliceBranch || worktreeBranch)
            const initialSpecVariants = normalizeSpecVariants(promptConfig.specVariants)
            const initialDispatchVariant = resolveDispatchVariant(initialSpecVariants)
            const buildVariantPayload = (variant) => ({
              accountId: account.id,
              platform: account.platform,
              kind: promptKind,
              mode: initialMode,
              variant,
              baseBranch: initialBaseBranch,
              worktreeBranch: initialWorktreeBranch,
              issue,
              detail,
              autoPrompt: promptConfig,
              ...(initialIntegrationPayload ? { integration: initialIntegrationPayload } : {}),
              ...(existingOrder?.workflowId ? { workflowId: existingOrder.workflowId } : {}),
              validateGate: false,
            })
            try {
              // 每个所选环境独立生成一份开工提示词，绝不揉进同一份；DSH 派发用 dsh 那份。
              const variantResults = await Promise.all(initialSpecVariants.map(async (variant) => [
                variant,
                await callRpc(rpc, 'renderPrompt', buildVariantPayload(variant), controller.signal),
              ]))
              const variantPrompts = Object.fromEntries(variantResults.map(([variant, res]) => [variant, res?.rendered || res?.prompt || '']))
              const rendered = variantResults.find(([variant]) => variant === initialDispatchVariant)?.[1] || null
              if (controller.signal.aborted) return
              if (cloneControllerRef.current === controller) cloneControllerRef.current = null
              setCloneState({
                status: 'confirm-prompt',
                issue,
                detail,
                actionKind,
                mode: rendered?.mode || initialMode,
                baseBranch: initialBaseBranch,
                integration: initialIntegration,
                workflowId: rendered?.workflowId || existingOrder?.workflowId || '',
                workflowStatus: rendered?.status || existingOrder?.status || '待派发',
                promptSourcePath: rendered?.sourcePath || '',
                baseDir: '',
                results: [],
                workspaceId: '',
                promptDraft: rendered?.rendered || rendered?.prompt || '',
                specVariants: initialSpecVariants,
                dispatchVariant: initialDispatchVariant,
                variantPrompts,
                error: '',
                submitting: false,
              })
            } catch (renderError) {
              if (controller.signal.aborted) return
              if (cloneControllerRef.current === controller) cloneControllerRef.current = null
              const message = renderError?.code === 'host-not-loaded'
                ? t('hostNotLoaded')
                : (renderError?.message || t('workflowPromptSourceError'))
              setCloneState({
                status: 'error',
                issue,
                detail,
                actionKind,
                mode: initialMode,
                baseBranch: initialBaseBranch,
                integration: initialIntegration,
                workflowId: existingOrder?.workflowId || '',
                workflowStatus: existingOrder?.status || '待派发',
                promptSourcePath: '',
                baseDir: '',
                results: [],
                workspaceId: '',
                promptDraft: '',
                error: message,
                submitting: false,
              })
            }
          })()
          return
        }

        // Direct mode (confirmBeforeSend=false or autoPrompt disabled)
        setCloneState({
          status: 'loading',
          issue,
          detail: null,
          actionKind,
          mode: 'direct',
          baseBranch: '',
          integration: defaultIntegrationForm(),
          workflowId: '',
          workflowStatus: '待派发',
          promptSourcePath: '',
          baseDir: '',
          results: [],
          workspaceId: '',
          promptDraft: '',
          error: '',
          submitting: false,
        })
        let workflowId = ''
        void (async () => {
          let detail = null
          let promptText = ''
          let promptSourcePath = ''
          let currentOrderStatus = '待派发'
          if (promptConfig.enabled) {
            detail = await callRpc(rpc, 'detail', {
              accountId: account.id,
              organizationId: orgId,
              issueId: issue.id,
            }, controller.signal).catch(() => null)
            if (controller.signal.aborted) return
            const rendered = await callRpc(rpc, 'renderPrompt', {
              accountId: account.id,
              platform: account.platform,
              kind: promptKind,
              mode: 'direct',
              baseBranch: '',
              worktreeBranch,
              issue,
              detail,
              autoPrompt: promptConfig,
              validateGate: false,
            }, controller.signal)
            if (controller.signal.aborted) return
            promptText = String(rendered?.rendered || rendered?.prompt || '').trim()
            workflowId = rendered?.workflowId || ''
            promptSourcePath = rendered?.sourcePath || ''
            currentOrderStatus = rendered?.status || '待派发'
            const preStatus = resolvePreDispatchStatus(currentOrderStatus)
            await callRpc(rpc, 'saveWorkflowOrder', {
              order: {
                workflowId,
                mode: 'direct',
                status: preStatus,
                baseBranch: 'origin/master',
                target: {
                  kind: 'issue',
                  platform: account.platform,
                  id: issue.id,
                  serialNumber: issue.serialNumber || '',
                  title: issue.title || issue.subject || '',
                  url: taskIssueUrl(account.platform, issue, detail),
                },
                workspace: { branch: worktreeBranch },
                prompt: {
                  kind: promptKind,
                  rendered: promptText,
                  sourcePath: promptSourcePath,
                  confirmedAt: new Date().toISOString(),
                },
              },
              transitionReason: '自动派发前写入派工单',
            }, controller.signal)
            currentOrderStatus = preStatus
            if (controller.signal.aborted) return
          }

          const result = await callRpc(rpc, 'cloneRepos', {
            accountId: account.id,
            organizationId: orgId,
            issueId: issue.id,
            worktreeBranch,
            ...(workflowId ? { mode: 'direct', workflowId } : {}),
          }, controller.signal)
          if (controller.signal.aborted) return
          const results = Array.isArray(result?.results) ? result.results : []
          if (result?.empty || results.length === 0) {
            if (cloneControllerRef.current === controller) cloneControllerRef.current = null
            setCloneState({
              status: 'empty',
              issue,
              detail,
              actionKind,
              mode: 'direct',
              baseBranch: '',
              integration: defaultIntegrationForm(),
              workflowId,
              workflowStatus: '待派发',
              promptSourcePath,
              baseDir: result?.baseDir || '',
              results: [],
              workspaceId: '',
              promptDraft: '',
              error: '',
              submitting: false,
            })
            return
          }

          const readyRepos = results.filter(
            item => (item.status === 'cloned' || item.status === 'exists') && item.targetDir,
          )
          const hasFailure = results.some(item => item.status === 'failed')
          const canOpenWorkspace = Boolean(!hasFailure && readyRepos.length > 0 && canOpenWorkspaceEnv)

          if (canOpenWorkspace) {
            setCloneState({
              status: 'opening-workspace',
              issue,
              detail,
              actionKind,
              mode: 'direct',
              baseBranch: '',
              integration: defaultIntegrationForm(),
              workflowId,
              workflowStatus: '待派发',
              promptSourcePath,
              baseDir: result?.baseDir || '',
              results,
              workspaceId: '',
              promptDraft: promptText,
              error: '',
              submitting: false,
            })
            try {
              const primaryWorkspace = await openSharedSessionWorkspace(
                workspaces, result?.baseDir, readyRepos[0]?.targetDir, controller.signal,
              )
              if (controller.signal.aborted) return
              const shouldAutoPrompt = Boolean(primaryWorkspace?.workspaceId && promptConfig.enabled && promptText)
              if (shouldAutoPrompt && workflowId) {
                await callRpc(rpc, 'saveWorkflowOrder', {
                  order: {
                    workflowId,
                    mode: 'direct',
                    status: resolveActiveDispatchStatus(currentOrderStatus, '研发中'),
                    baseBranch: readyRepos[0]?.baseBranch || 'origin/master',
                    workspace: {
                      path: readyRepos[0]?.targetDir || '',
                      branch: readyRepos[0]?.branch || worktreeBranch,
                    },
                    prompt: {
                      kind: promptKind,
                      rendered: promptText,
                      sourcePath: promptSourcePath,
                      confirmedAt: new Date().toISOString(),
                    },
                  },
                  transitionReason: '环境就绪，启动研发会话',
                }, controller.signal).catch(() => null)
              }
              await finalizeTaskWorkspaceAndPrompt({
                controller,
                issue,
                actionKind,
                baseBranch: '',
                baseDir: result?.baseDir || '',
                results,
                workspaceId: primaryWorkspace?.workspaceId || '',
                sendPrompt: shouldAutoPrompt,
                promptText,
                modelSelection: null,
                sessionTitle: dispatchSessionTitle({
                  serialNumber: detail?.serialNumber || issue.serialNumber || '',
                  title: detail?.title || detail?.subject || issue.title || issue.subject || '',
                  id: issue.id,
                }),
              })
              return
            } catch (workspaceError) {
              if (controller.signal.aborted) return
              if (cloneControllerRef.current === controller) cloneControllerRef.current = null
              const detailMsg = workspaceError instanceof Error ? workspaceError.message : String(workspaceError || '')
              await persistExistingWorkflowBlocked(
                rpc,
                workflowId,
                `工作区或会话异常：${detailMsg}`,
              ).catch(() => null)
              setCloneState({
                status: 'done',
                issue,
                detail,
                actionKind,
                mode: 'direct',
                baseBranch: '',
                integration: defaultIntegrationForm(),
                workflowId,
                workflowStatus: '已阻塞',
                promptSourcePath,
                baseDir: result?.baseDir || '',
                results,
                workspaceId: '',
                promptDraft: '',
                error: `${t('cloneWorkspaceError')} ${detailMsg}`.trim(),
                submitting: false,
              })
              return
            }
          }

          if (cloneControllerRef.current === controller) cloneControllerRef.current = null
          setCloneState({
            status: 'done',
            issue,
            detail,
            actionKind,
            mode: 'direct',
            baseBranch: '',
            integration: defaultIntegrationForm(),
            workflowId,
            workflowStatus: hasFailure ? '已阻塞' : '待派发',
            promptSourcePath,
            baseDir: result?.baseDir || '',
            results,
            workspaceId: '',
            promptDraft: '',
            error: '',
            submitting: false,
          })
        })().catch(async (error) => {
          if (controller.signal.aborted) return
          if (cloneControllerRef.current === controller) cloneControllerRef.current = null
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error.message || t('cloneError'))
          await persistExistingWorkflowBlocked(rpc, workflowId, `环境准备异常：${message}`).catch(() => null)
          setCloneState({
            status: 'error',
            issue,
            detail: null,
            actionKind,
            mode: 'direct',
            baseBranch: '',
            integration: defaultIntegrationForm(),
            workflowId: '',
            workflowStatus: '已阻塞',
            promptSourcePath: '',
            baseDir: '',
            results: [],
            workspaceId: '',
            promptDraft: '',
            error: message,
            submitting: false,
          })
        })
      }, [canLoad, canLaunchSkillSession, autoPrompt, finalizeTaskWorkspaceAndPrompt, data?.selectedOrganizationId, selectedOrganizationId, rpc, workspaces, uiWorkspace, account.id, account.platform, t])

      const submitConfirmedTaskPrompt = React.useCallback((sendPrompt) => {
        if (cloneState.status !== 'confirm-prompt' || cloneState.submitting || !cloneState.issue?.id) return
        if (sendPrompt && cloneState.dispatchVariant !== 'dsh') {
          setCloneState(previous => (previous.status === 'confirm-prompt'
            ? { ...previous, submitting: false, error: t('specVariantDispatchBlocked') }
            : previous))
          return
        }
        const organizationId = cloneState.issue.organizationId || data?.selectedOrganizationId || selectedOrganizationId
        const context = createTaskSubmission({
          cloneState, sendPrompt, organizationId, platform: account.platform,
          catalogState: modelCatalogState, sessionModel,
        })
        if (context.error) {
          setCloneState(previous => (previous.status === 'confirm-prompt'
            ? { ...previous, submitting: false, error: context.error }
            : previous))
          return
        }
        cloneControllerRef.current?.abort()
        const controller = new AbortController()
        cloneControllerRef.current = controller
        if (cloneState.workspaceId) {
          void finalizeTaskWorkspaceAndPrompt({
            controller,
            issue: context.issue,
            actionKind: context.actionKind,
            baseBranch: context.baseBranch,
            baseDir: cloneState.baseDir || '',
            results: cloneState.results || [],
            workspaceId: cloneState.workspaceId,
            sendPrompt: Boolean(context.sendPrompt && context.promptText),
            promptText: context.promptText,
            modelSelection: context.modelSelection,
            sessionTitle: context.sessionTitle,
          })
          return
        }
        let persistedWorkflowId = context.workflowId
        const runtime = {
          rpc, workspaces, account, controller, t,
          setCloneState,
          finalize: finalizeTaskWorkspaceAndPrompt,
          clearController: () => {
            if (cloneControllerRef.current === controller) cloneControllerRef.current = null
          },
          onPersisted: id => { persistedWorkflowId = id },
        }
        setCloneState(previous => (previous.status === 'confirm-prompt'
          ? { ...previous, submitting: true, error: '' }
          : previous))
        void executeTaskSubmission(context, runtime)
          .catch(error => handleTaskSubmissionError(runtime, persistedWorkflowId, error))
      }, [cloneState, finalizeTaskWorkspaceAndPrompt, modelCatalogState, sessionModel, data?.selectedOrganizationId, selectedOrganizationId, rpc, workspaces, account.id, account.platform, t])

      const confirmSendTaskPrompt = React.useCallback(() => {
        submitConfirmedTaskPrompt(true)
      }, [submitConfirmedTaskPrompt])

      const skipSendTaskPrompt = React.useCallback(() => {
        submitConfirmedTaskPrompt(false)
      }, [submitConfirmedTaskPrompt])

      // 多选=为多个环境各生成一份开工提示词，绝不揉进同一份；持久化上次选择。
      const toggleTaskSpecVariant = React.useCallback((variant) => {
        if (cloneState.status !== 'confirm-prompt' || cloneState.submitting) return
        const current = normalizeSpecVariants(cloneState.specVariants)
        const clean = String(variant || '').trim().toLowerCase()
        let nextList
        if (current.includes(clean)) {
          if (current.length <= 1) return
          nextList = current.filter(item => item !== clean)
        } else {
          nextList = SPEC_VARIANT_IDS.filter(item => item === clean || current.includes(item))
        }
        const nextDispatch = resolveDispatchVariant(nextList)
        const dispatchChanged = nextDispatch !== resolveDispatchVariant(current)
        const snapshot = {
          ...cloneState,
          specVariants: nextList,
          dispatchVariant: nextDispatch,
          error: '',
        }
        setCloneState(snapshot)
        void (async () => {
          if (typeof onSaveAutoPrompt === 'function') {
            try { await onSaveAutoPrompt({ ...normalizeAutoPromptConfig(autoPrompt), specVariants: nextList }) } catch (_error) { /* 持久化失败不阻塞生成 */ }
          }
          try {
            // 为新增的环境版本补渲染一份；派发版本变化时用新 dsh 版本重置草稿。
            const missing = nextList.filter(item => !(cloneState.variantPrompts || {})[item] || dispatchChanged)
            const fetched = await Promise.all(missing.map(async (item) => [
              item,
              await callRpc(rpc, 'renderPrompt', { ...buildTaskPromptRequest(snapshot, account, autoPrompt), variant: item }),
            ]))
            const additions = Object.fromEntries(fetched.map(([item, res]) => [item, res?.rendered || res?.prompt || '']))
            const dispatchText = additions[nextDispatch] || (cloneState.variantPrompts || {})[nextDispatch] || ''
            setCloneState(previous => (previous.status === 'confirm-prompt'
              ? {
                  ...previous,
                  variantPrompts: { ...(previous.variantPrompts || {}), ...additions },
                  promptDraft: dispatchText || previous.promptDraft,
                  error: '',
                }
              : previous))
          } catch (err) {
            setCloneState(previous => (previous.status === 'confirm-prompt'
              ? { ...previous, error: err?.message || t('workflowPromptSourceError') }
              : previous))
          }
        })()
      }, [cloneState, rpc, autoPrompt, account.id, account.platform, onSaveAutoPrompt, t])

      const updateTaskBaseBranch = React.useCallback((nextBaseBranch) => {
        setCloneState(previous => (previous.status === 'confirm-prompt' && !previous.submitting
          ? {
              ...previous,
              baseBranch: nextBaseBranch,
              promptDraft: syncBaseBranchInPrompt(previous.promptDraft, nextBaseBranch),
              error: '',
            }
          : previous))
      }, [])

      const refreshTaskPrompt = React.useCallback((snapshot, loadServer = false) => {
        void (async () => {
          let effective = snapshot
          if (loadServer && snapshot.mode === 'integration') {
            let nextInt = defaultIntegrationForm(snapshot.integration)
            let loadedCoordination = null
            if (nextInt.needsRemoteLookup) {
              const orgId = snapshot.issue?.organizationId || data?.selectedOrganizationId || selectedOrganizationId
              const remoteCtx = await callRpc(rpc, 'resolveIntegrationContext', {
                accountId: account.id,
                organizationId: orgId,
                issue: snapshot.issue,
                detail: snapshot.detail,
                candidateItems: items,
              }).catch(() => null)
              if (remoteCtx?.relation) {
                loadedCoordination = remoteCtx.coordination || null
                nextInt = integrationFormFromRelation(nextInt, remoteCtx.relation, loadedCoordination, false)
              }
            }
            if (!loadedCoordination) {
              const server = nextInt.featureSlug
                ? await callRpc(rpc, 'getIntegrationCoordination', {
                    featureSlug: nextInt.featureSlug,
                  })
                : null
              nextInt = integrationFormFromCoordination(nextInt, server?.coordination || null)
            }
            const nextBase = nextInt.role === 'parent'
              ? (snapshot.baseBranch === nextInt.integrationBranch ? '' : snapshot.baseBranch)
              : (nextInt.integrationBranch || snapshot.baseBranch)
            effective = { ...snapshot, integration: nextInt, baseBranch: nextBase }
            setCloneState(previous => applyIntegrationTruth(previous, effective, snapshot))
          }
          const rendered = await callRpc(
            rpc,
            'renderPrompt',
            buildTaskPromptRequest(effective, account, autoPrompt),
          )
          setCloneState(previous => {
            const next = applyTaskPromptResult(previous, effective, rendered)
            const dispatchV = effective.dispatchVariant || 'dsh'
            if (next === previous || !next.variantPrompts) return next
            return { ...next, variantPrompts: { ...next.variantPrompts, [dispatchV]: next.promptDraft } }
          })
        })().catch((err) => {
          setCloneState(previous => (taskPromptContextMatches(previous, snapshot)
            ? { ...previous, error: err?.message || t('workflowPromptSourceError') }
            : previous))
        })
      }, [rpc, autoPrompt, account.id, account.platform, data?.selectedOrganizationId, selectedOrganizationId, items, t])

      const updateTaskMode = React.useCallback((nextMode) => {
        const nextSnapshot = deriveTaskModeSnapshot(cloneState, nextMode, items)
        if (nextSnapshot === cloneState || !nextSnapshot.issue || !rpc) return
        setCloneState(nextSnapshot)
        refreshTaskPrompt(nextSnapshot, nextSnapshot.mode === 'integration')
      }, [cloneState, items, rpc, refreshTaskPrompt])

      const updateTaskIntegration = React.useCallback((nextIntegration) => {
        const previous = cloneState
        if (previous.status !== 'confirm-prompt' || previous.submitting) return
        const clean = syncDerivedIntegrationBranches(previous.integration, { ...nextIntegration, needsRemoteLookup: false })
        const nextBaseBranch = previous.mode === 'integration' && clean.role !== 'parent' && clean.integrationBranch
          ? clean.integrationBranch
          : previous.baseBranch
        const nextSnapshot = {
          ...previous,
          integration: clean,
          baseBranch: nextBaseBranch,
          promptDraft: nextBaseBranch !== previous.baseBranch
            ? syncBaseBranchInPrompt(previous.promptDraft, nextBaseBranch)
            : previous.promptDraft,
          error: '',
        }
        setCloneState(nextSnapshot)
        const loadServer = clean.featureSlug !== previous.integration?.featureSlug
          || clean.sliceId !== previous.integration?.sliceId
        refreshTaskPrompt(nextSnapshot, loadServer)
      }, [cloneState, refreshTaskPrompt])

      const updateTaskPromptDraft = React.useCallback((nextText) => {
        setCloneState(previous => (previous.status === 'confirm-prompt' && !previous.submitting
          ? { ...previous, promptDraft: nextText }
          : previous))
      }, [])

      const closeCloneModal = React.useCallback(() => {
        handingOffRef.current = false
        cloneControllerRef.current?.abort()
        cloneControllerRef.current = null
        setSessionModel(null)
        setCloneState({
          status: 'idle',
          issue: null,
          detail: null,
          actionKind: 'start',
          mode: 'direct',
          baseBranch: '',
          integration: defaultIntegrationForm(),
          workflowId: '',
          workflowStatus: '待派发',
          promptSourcePath: '',
          baseDir: '',
          results: [],
          workspaceId: '',
          promptDraft: '',
          error: '',
          submitting: false,
        })
      }, [])

      const openReviewHandoff = React.useCallback((issue, detail = null) => {
        if (!issue?.id || !rpc) return
        setReviewState({
          open: true,
          loading: true,
          busy: false,
          issue,
          detail: detail || issue,
          order: null,
          workflowId: '',
          statusText: '',
          packet: null,
          fixedPrompt: '',
          dualBotRequest: '',
          topology: 'implementer-subagent',
          specRef: '',
          selfReportedVerification: '',
          reportText: '',
          verifyResult: null,
          error: '',
        })
        void callRpc(rpc, 'getWorkflowOrder', {
          taskId: issue.id,
          branch: buildTaskWorktreeBranch(issue),
        }).then(async (res) => {
          const order = await reconcileOrderWithTerminalTicket(rpc, res?.order || null, detail, issue)
          setReviewState(previous => (previous.open && previous.issue?.id === issue.id
            ? {
                ...previous,
                loading: false,
                order,
                workflowId: order?.workflowId || '',
                statusText: order?.status || '',
                specRef: order?.specRef || '',
                packet: order?.review?.packet || null,
              }
            : previous))
          // 自动化补强：打开交接即视为派评意图——研发中/整改中且无既有交接包时自动生成，
          // 省掉一次手动点击；已有交接包（含已重生成过）时不重复触发，保证幂等。
          const autoEligible = order?.workflowId
            && !order?.review?.packet
            && ['研发中', '整改中'].includes(order?.status || '')
          if (!autoEligible) return
          setReviewState(previous => (previous.open && previous.issue?.id === issue.id
            ? { ...previous, busy: true, error: '', verifyResult: null }
            : previous))
          void callRpc(rpc, 'prepareReviewHandoff', {
            workflowId: order.workflowId,
            topology: 'implementer-subagent',
            taskName: reviewHandoffTaskName(detail || issue, issue),
            taskUrl: taskIssueUrl(account?.platform, issue, detail || issue),
          }).then((genRes) => {
            setReviewState(previous => (previous.open && previous.issue?.id === issue.id
              ? { ...previous, autoGenerated: true, ...reviewHandoffPreparedPatch(genRes, order) }
              : previous))
          }).catch((err) => {
            setReviewState(previous => (previous.open && previous.issue?.id === issue.id
              ? { ...previous, busy: false, error: err?.message || '自动生成评审交接包失败。' }
              : previous))
          })
        }).catch((err) => {
          setReviewState(previous => (previous.open && previous.issue?.id === issue.id
            ? { ...previous, loading: false, error: err?.message || '读取派工单失败。' }
            : previous))
        })
      }, [rpc])

      const updateReviewState = React.useCallback((patch) => {
        setReviewState(previous => ({ ...previous, ...patch }))
      }, [])

      const closeReviewHandoff = React.useCallback(() => {
        setReviewState(previous => ({ ...previous, open: false }))
      }, [])

      React.useEffect(() => () => {
        if (!handingOffRef.current) {
          cloneControllerRef.current?.abort()
        }
        cloneControllerRef.current = null
      }, [])

      if (!isSupportedPlatform) {
        return h('section', { className: `${CN}__issues` },
          accountTools && h('div', { className: `${CN}__issueToolbar` },
            h('div', { className: `${CN}__issueToolbarLeft` }, accountTools),
          ),
          h('div', { className: `${CN}__issueUnsupported` },
            h('h2', null, t('unsupportedIssues')),
            h('p', null, t('unsupportedDescription')),
          ),
        )
      }
      if (!rpc) {
        return h('section', { className: `${CN}__issues` },
          accountTools && h('div', { className: `${CN}__issueToolbar` },
            h('div', { className: `${CN}__issueToolbarLeft` }, accountTools),
          ),
          h('p', { className: `${CN}__error`, role: 'alert' }, t('issueUnavailable')),
        )
      }

      const orgOptions = isGitHub
        ? [
            { value: 'all', label: t('allOwners') },
            ...organizations.map(item => ({ value: item.id, label: item.name })),
          ]
        : organizations.map(item => ({ value: item.id, label: item.name }))
      const projectOptions = [
        { value: 'all', label: isGitHub ? t('allRepositories') : t('allProjects') },
        ...projects.map(item => ({ value: item.id, label: item.name })),
      ]
      const summaryText = formatTotalSummary(t, {
        loadedCount: items.length,
        hasMore,
        totalCount: effectiveTotalCount,
        countStatus: countState.status,
        countTruncated: countState.truncated || Boolean(data?.truncated),
        unitLabel: isGitHub ? t('githubIssueCount') : t('issueCount'),
      })
      const scopeOptions = [
        { value: 'related', label: t('scopeRelated') },
        { value: 'all', label: t('scopeAll') },
        { value: 'assigned', label: t('scopeAssigned') },
        { value: 'participant', label: t('scopeParticipant') },
      ]
      const applyKeyword = () => setKeyword(String(keywordDraft || '').trim())
      const handleWorkItemSaved = (saved) => {
        const targetId = String(saved?.createdId || '').trim()
        if (targetId) {
          pendingSelectRef.current = targetId
          setPendingSelectId(targetId)
        }
        setReload(value => value + 1)
      }

      return h('section', { className: `${CN}__issues`, 'aria-label': isGitHub ? t('githubIssues') : t('issues'), 'aria-busy': loading || loadingMore },
        h('div', { className: `${CN}__issueToolbar` },
          h('div', { className: `${CN}__issueToolbarLeft` }, accountTools),
          h('div', { className: `${CN}__issueToolbarRight` },
            !isGitHub && h('div', { className: `${CN}__scopeGroup`, role: 'group', 'aria-label': t('workitemScopeLabel') },
              scopeOptions.map(option => h('button', {
                key: option.value, type: 'button',
                className: `${CN}__scopeButton${scope === option.value ? ' is-active' : ''}`,
                'data-action': 'set-scope', 'data-scope': option.value,
                'aria-pressed': scope === option.value,
                disabled: loading,
                onClick: () => setScope(option.value),
              }, option.label))),
            data && h(NativeSelect, {
              className: `${CN}__filterSelect`,
              value: selectedOrganizationId,
              options: orgOptions,
              disabled: loading || orgOptions.length === 0 || (isGitHub && organizations.length === 0),
              ariaLabel: isGitHub ? t('owner') : t('organization'),
              placeholder: isGitHub ? t('allOwners') : t('organization'),
              onChange: nextOrg => { setOrganizationId(nextOrg); setProjectId('all') },
            }),
            data && h(NativeSelect, {
              className: `${CN}__filterSelect`,
              value: selectedProjectId,
              options: projectOptions,
              disabled: loading || projects.length === 0,
              ariaLabel: isGitHub ? t('repository') : t('project'),
              placeholder: isGitHub ? t('allRepositories') : t('allProjects'),
              onChange: nextProject => setProjectId(nextProject),
            }),
            !isGitHub && h('input', {
              type: 'search', className: `${CN}__textInput ${CN}__keywordInput`,
              'data-role': 'workitem-keyword-input', 'aria-label': t('keywordPlaceholder'),
              placeholder: t('keywordPlaceholder'), value: keywordDraft,
              disabled: loading,
              onChange: event => setKeywordDraft(event.target.value),
              onKeyDown: event => { if (event.key === 'Enter') { event.preventDefault(); applyKeyword() } },
            }),
            !isGitHub && h('button', {
              type: 'button', className: `${CN}__button`, 'data-action': 'search-items',
              disabled: loading, onClick: applyKeyword,
            }, t('searchAction')),
            !isGitHub && h('button', {
              type: 'button', className: `${CN}__button ${CN}__buttonPrimary`, 'data-action': 'open-create-workitem',
              onClick: () => setCreateOpen(true),
            }, h(PlusIcon), t('createWorkItemAction')),
            h('button', {
              type: 'button', className: `${CN}__button`, disabled: loading,
              onClick: () => setReload(value => value + 1),
            }, h(RefreshIcon), loading ? t('refreshing') : t('refresh')),
          ),
        ),
        loading && h('p', { className: `${CN}__status`, role: 'status' }, isGitHub ? t('githubIssuesLoading') : t('issuesLoading')),
        state.status === 'error' && h('div', { className: `${CN}__issueError`, role: 'alert' },
          h('p', { className: `${CN}__error` }, state.error),
          h('button', { type: 'button', className: `${CN}__button`, onClick: () => setReload(value => value + 1) }, t('retry')),
        ),
        !isGitHub && data && !loading && organizations.length === 0 && h('p', { className: `${CN}__status` }, t('noOrganizations')),
        !isGitHub && data && !loading && organizations.length > 0 && projects.length === 0 && h('p', { className: `${CN}__status` }, t('noProjects')),
        isGitHub && data && !loading && items.length === 0 && projects.length === 0 && h('p', { className: `${CN}__status` }, t('noRepositories')),
        (data?.truncated || countState.truncated) && h('p', { className: `${CN}__warning`, role: 'status' }, t('truncated')),
        !isGitHub && data && !loading && items.length === 0 && organizations.length > 0 && projects.length > 0 && h('div', { className: `${CN}__issueEmpty` },
          h('h3', null, t('noIssues')),
          h('p', null, t('noIssuesDescription')),
        ),
        isGitHub && data && !loading && items.length === 0 && projects.length > 0 && h('div', { className: `${CN}__issueEmpty` },
          h('h3', null, t('noGithubIssues')),
          h('p', null, t('noGithubIssuesDescription')),
        ),
        items.length > 0 && h('div', { className: `${CN}__split` },
          h('div', { className: `${CN}__listPane` },
            h('div', { className: `${CN}__listHeader` },
              h('span', { className: `${CN}__issueSummary` }, summaryText),
            ),
            h('div', { className: `${CN}__listScroll` },
              items.map(issue =>
                h(IssueListItem, {
                  key: issue.id,
                  t,
                  issue,
                  selected: activeIssue?.id === issue.id,
                  cloning: (cloneState.status === 'preparing-prompt'
                    || cloneState.status === 'loading'
                    || cloneState.status === 'opening-workspace'
                    || cloneState.status === 'starting-agent'
                    || Boolean(cloneState.submitting))
                    && cloneState.issue?.id === issue.id,
                  onSelect: () => setSelectedIssueId(issue.id),
                  onStartOrContinue: startCloneRepos,
                })),
              !loading && hasMore && h('div', {
                ref: sentinelRef, className: `${CN}__loadMoreSentinel`, 'aria-hidden': true,
              }),
              !loading && loadingMore && h('p', {
                className: `${CN}__status ${CN}__loadMoreStatus`, role: 'status',
              }, isGitHub ? t('loadingMoreGithub') : t('loadingMore')),
              !loading && !loadingMore && loadMoreError && h('div', {
                className: `${CN}__issueError ${CN}__loadMoreError`, role: 'alert',
              },
              h('p', { className: `${CN}__error` }, loadMoreError),
              h('button', { type: 'button', className: `${CN}__button`, onClick: loadMore }, t('retry'))),
              !loading && !loadingMore && !loadMoreError && hasMore && h('div', {
                className: `${CN}__loadMoreRow`,
              }, h('button', { type: 'button', className: `${CN}__button`, onClick: loadMore }, t('loadMore'))),
              !loading && !loadingMore && !loadMoreError && !hasMore && h('p', {
                className: `${CN}__loadMoreEnd`,
              }, isGitHub ? t('noMoreGithubIssues') : t('noMoreIssues')),
            ),
          ),
          h('div', { className: `${CN}__detailPane` },
            h(IssueDetailPane, {
              t,
              rpc,
              platform: account.platform,
              accountId: account.id,
              organizationId: activeIssue?.organizationId || data?.selectedOrganizationId || selectedOrganizationId,
              issue: activeIssue,
              onOpenReviewHandoff: openReviewHandoff,
              onStartOrContinue: startCloneRepos,
              onWorkItemSaved: handleWorkItemSaved,
              projects,
              defaultProjectId: selectedProjectId !== 'all' ? selectedProjectId : '',
            }),
          ),
        ),
        createOpen && h(WorkItemFormModal, {
          t, rpc, accountId: account.id, organizationId: selectedOrganizationId || data?.selectedOrganizationId || '',
          platform: account.platform, mode: 'create', issue: null, detail: null, relations: [],
          projects, defaultProjectId: selectedProjectId !== 'all' ? selectedProjectId : (projects[0]?.id || ''),
          onClose: () => setCreateOpen(false), onSaved: handleWorkItemSaved,
        }),
        h(TaskCloneModal, {
          t,
          platform: account.platform,
          cloneState,
          onClose: closeCloneModal,
          onRetry: () => startCloneRepos(cloneState.issue, cloneState.actionKind),
          onPromptDraftChange: updateTaskPromptDraft,
          onBaseBranchChange: updateTaskBaseBranch,
          onModeChange: updateTaskMode,
          onIntegrationChange: updateTaskIntegration,
          onConfirmSend: confirmSendTaskPrompt,
          onSkipSend: skipSendTaskPrompt,
          modelCatalogState,
          sessionModel,
          onSessionModelChange: setSessionModel,
          onSpecVariantToggle: toggleTaskSpecVariant,
        }),
        h(ReviewHandoffModal, {
          t,
          rpc,
          platform: account.platform,
          reviewState,
          onClose: closeReviewHandoff,
          onUpdate: updateReviewState,
        }),
      )
    }
    // Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    function mergeRepoItems(existingItems, incomingItems) {
      const byId = new Map()
      for (const item of existingItems) {
        if (item?.id) byId.set(item.id, item)
      }
      for (const item of incomingItems) {
        if (item?.id) byId.set(item.id, item)
      }
      return [...byId.values()]
    }

    function RepoListItem({ t, repo, selected, onSelect }) {
      const visBadge = repoVisibilityBadge(t, repo.visibility)
      const displayTitle = repo.name || repo.fullName || repo.path || repo.id
      const subtitle = repo.fullName || repo.pathWithNamespace || repo.owner || '—'

      return h('div', {
        role: 'button',
        tabIndex: 0,
        className: `${CN}__issueItem ${selected ? 'is-selected' : ''}`.trim(),
        'aria-current': selected ? 'true' : undefined,
        onClick: onSelect,
        onKeyDown: (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onSelect()
          }
        },
      },
      h('div', { className: `${CN}__issueTopRow` },
        h('div', { className: `${CN}__issueTitle`, title: subtitle }, displayTitle),
      ),
      h('div', { className: `${CN}__issueBottomRow` },
        h('div', { className: `${CN}__issueInfoCol` },
          h('div', { className: `${CN}__issueBadges` },
            visBadge && h('span', { className: `${CN}__issueBadge ${visBadge.className}`.trim() }, visBadge.label),
            repo.language && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation` }, repo.language),
            repo.archived && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeVerify` }, t('repoArchived')),
            repo.isFork && h('span', { className: `${CN}__issueBadge` }, t('repoFork')),
          ),
          h('div', { className: `${CN}__issueMeta` },
            h('span', null, subtitle),
            h('span', null, formatDate(repo.gmtModified)),
          ),
        ),
      ))
    }

    function RepoDetailPane({ t, platform, repo, cloning, onClone, onOpenRepoPrs }) {
      const [copiedAddress, setCopiedAddress] = React.useState('')
      if (!repo) {
        return h('div', { className: `${CN}__detailEmpty` }, t('selectRepoPrompt'))
      }

      const visBadge = repoVisibilityBadge(t, repo.visibility)
      const externalLink = repoExternalLink(t, platform, repo)
      const hasCloneUrl = Boolean(repo.httpUrl || repo.sshUrl)
      const copyAddress = repo.httpUrl || repo.sshUrl || ''
      const addressCopied = Boolean(copyAddress) && copiedAddress === copyAddress
      const onCopyAddress = () => {
        if (!copyAddress) return
        void copyText(copyAddress).then(() => {
          setCopiedAddress(copyAddress)
          setTimeout(() => setCopiedAddress(current => (current === copyAddress ? '' : current)), 1600)
        }).catch(() => {})
      }

      return h('div', { className: `${CN}__detailScroll` },
        h('div', { className: `${CN}__detailHeader` },
          h('div', { className: `${CN}__detailHeaderMeta` },
            visBadge && h('span', { className: `${CN}__issueBadge ${visBadge.className}`.trim() }, visBadge.label),
            repo.language && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeRelation` }, repo.language),
            repo.archived && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeVerify` }, t('repoArchived')),
            repo.isFork && h('span', { className: `${CN}__issueBadge` }, t('repoFork')),
          ),
          h('div', { className: `${CN}__detailHeaderActions` },
            externalLink && h('a', {
              className: `${CN}__openLink`,
              href: externalLink.href,
              target: '_blank',
              rel: 'noopener noreferrer',
            }, externalLink.label, h(ExternalIcon)),
            h('button', {
              type: 'button',
              className: `${CN}__button`,
              'data-action': 'copy-repo-address',
              disabled: !hasCloneUrl,
              onClick: onCopyAddress,
            }, h(CopyIcon), addressCopied ? t('copied') : t('repoCopyAddress')),
            h('button', {
              type: 'button',
              className: `${CN}__button ${CN}__buttonPrimary`,
              'data-action': 'clone-repo',
              disabled: Boolean(cloning) || !hasCloneUrl,
              onClick: () => onClone?.(repo),
            }, h(DownloadIcon), cloning ? t('cloningToLocal') : t('cloneToLocal')),
            platform === 'codeup' && typeof onOpenRepoPrs === 'function' && h('button', {
              type: 'button', className: `${CN}__button`, 'data-action': 'open-repo-prs',
              onClick: () => onOpenRepoPrs(repo),
            }, t('viewRepoPrs')),
          ),
        ),
        h('h3', { className: `${CN}__detailTitle` }, repo.name || repo.fullName || repo.pathWithNamespace || repo.id),
        h('div', { className: `${CN}__detailBody` },
          h('dl', { className: `${CN}__detailGrid` },
            h(DetailRow, { label: platform === 'github' ? t('owner') : t('repoNamespace'), value: repo.owner || '—' }),
            visBadge && h(DetailRow, { label: t('repoVisibility'), value: visBadge.label }),
            repo.defaultBranch && h(DetailRow, { label: t('repoDefaultBranch'), value: repo.defaultBranch }),
            repo.language && h(DetailRow, { label: t('repoLanguage'), value: repo.language }),
            typeof repo.starCount === 'number' && h(DetailRow, { label: t('repoStars'), value: String(repo.starCount) }),
            typeof repo.forkCount === 'number' && h(DetailRow, { label: t('repoForks'), value: String(repo.forkCount) }),
            typeof repo.openIssuesCount === 'number' && h(DetailRow, { label: t('repoOpenIssues'), value: String(repo.openIssuesCount) }),
            h(DetailRow, { label: t('createdAt'), value: formatDate(repo.gmtCreate) }),
            h(DetailRow, { label: t('updatedAt'), value: formatDate(repo.gmtModified) }),
          ),
          h('section', { className: `${CN}__descriptionSection`, 'aria-label': t('repoDescription') },
            h('h4', null, t('repoDescription')),
            h('div', {
              className: repo.description
                ? `${CN}__description`
                : `${CN}__description ${CN}__descriptionEmpty`,
            }, repo.description || t('repoNoDescription')),
          ),
          hasCloneUrl && h('section', { className: `${CN}__repoCloneUrls`, 'aria-label': t('repoCloneUrls') },
            h('h4', null, t('repoCloneUrls')),
            repo.httpUrl && h('div', { className: `${CN}__repoCloneUrlCard` },
              h('span', { className: `${CN}__repoCloneUrlLabel` }, t('repoCloneHttps')),
              h('div', { className: `${CN}__clonePath` }, repo.httpUrl),
            ),
            repo.sshUrl && h('div', { className: `${CN}__repoCloneUrlCard` },
              h('span', { className: `${CN}__repoCloneUrlLabel` }, t('repoCloneSsh')),
              h('div', { className: `${CN}__clonePath` }, repo.sshUrl),
            ),
          ),
        ),
      )
    }

    function RepoCloneModal({ t, cloneState, canCreateWorkspace, onClose, onRetry, onCreateWorkspace }) {
      const open = cloneState.status !== 'idle'
      if (!open) return null

      const repo = cloneState.repo || {}
      const repoLabel = repo.fullName || repo.pathWithNamespace || repo.name || ''
      const title = repoLabel ? `${t('repoCloneModalTitle')} · ${repoLabel}` : t('repoCloneModalTitle')
      const results = Array.isArray(cloneState.results) ? cloneState.results : []
      const primaryResult = results[0] || null
      const hasFailure = results.length === 0 || results.some(item => item.status === 'failed')
      const readyRepo = results.find(
        item => (item.status === 'cloned' || item.status === 'exists') && item.targetDir,
      ) || null
      const showWorkspacePrompt = cloneState.status === 'done' && !hasFailure && Boolean(readyRepo) && Boolean(canCreateWorkspace)

      let footer
      if (cloneState.status === 'loading') {
        footer = [
          h('button', {
            key: 'cancel',
            type: 'button',
            className: `${CN}__button`,
            onClick: onClose,
          }, t('cancel')),
        ]
      } else if (cloneState.status === 'creating-workspace') {
        footer = [
          h('button', {
            key: 'close',
            type: 'button',
            className: `${CN}__button`,
            disabled: true,
          }, t('close')),
        ]
      } else if (showWorkspacePrompt) {
        footer = [
          h('button', {
            key: 'cancel-workspace',
            type: 'button',
            className: `${CN}__button`,
            'data-action': 'dismiss-workspace',
            onClick: onClose,
          }, t('repoCreateWorkspaceCancel')),
          h('button', {
            key: 'create-workspace',
            type: 'button',
            className: `${CN}__button ${CN}__buttonPrimary`,
            'data-action': 'confirm-workspace',
            onClick: () => onCreateWorkspace?.(readyRepo),
          }, t('repoCreateWorkspaceConfirm')),
        ]
      } else {
        footer = [
          (cloneState.status === 'error' || (cloneState.status === 'done' && hasFailure)) && h('button', {
            key: 'retry',
            type: 'button',
            className: `${CN}__button`,
            onClick: onRetry,
          }, t('retry')),
          h('button', {
            key: 'close',
            type: 'button',
            className: `${CN}__button ${CN}__buttonPrimary`,
            onClick: onClose,
          }, t('close')),
        ].filter(Boolean)
      }

      return h(DialogModal, {
        open: true,
        title,
        closeLabel: t('close'),
        onClose: cloneState.status === 'creating-workspace' ? () => {} : onClose,
        footer,
      },
      h('div', { className: `${CN}__cloneModalBody` },
        cloneState.status === 'loading' && h('p', { className: `${CN}__status`, role: 'status' }, t('repoCloneLoading')),
        cloneState.status === 'creating-workspace' && h('p', { className: `${CN}__status`, role: 'status' }, t('cloneOpeningWorkspace')),
        cloneState.status === 'empty' && h('p', { className: `${CN}__warning`, role: 'alert' }, t('repoCloneNotFound')),
        cloneState.status === 'error' && h('p', { className: `${CN}__error`, role: 'alert' }, cloneState.error),
        cloneState.status === 'done' && h('div', { className: `${CN}__cloneDone` },
          cloneState.baseDir && h('p', { className: `${CN}__hint` }, `${t('cloneTargetDir')}：${cloneState.baseDir}`),
          h('p', {
            className: hasFailure ? `${CN}__warning` : `${CN}__cloneSummary`,
            role: 'status',
          }, hasFailure
            ? t('repoCloneFailed')
            : (primaryResult?.status === 'exists' ? t('repoCloneExists') : t('repoCloneSuccess'))),
          cloneState.error && h('p', { className: `${CN}__error`, role: 'alert' }, cloneState.error),
          h('ul', { className: `${CN}__cloneList` }, results.map((item, idx) => {
            const badge = cloneResultBadge(t, item)
            return h('li', { key: `${item.targetDir || item.name}-${idx}`, className: `${CN}__cloneItem` },
              h('div', { className: `${CN}__cloneItemTop` },
                h('span', { className: `${CN}__cloneRepoName` }, item.name || item.path),
                h('span', { className: `${CN}__issueBadge ${badge.className}`.trim() }, badge.label),
              ),
              item.targetDir && h('div', { className: `${CN}__clonePath` }, item.targetDir),
              item.error && h('div', { className: `${CN}__cloneItemError` }, item.error),
            )
          })),
          showWorkspacePrompt && h('div', { className: `${CN}__workspacePrompt`, role: 'region', 'aria-live': 'polite' },
            h('p', { className: `${CN}__workspacePromptText` }, t('repoCreateWorkspacePrompt')),
          ),
        ),
      ))
    }

    function RepoWorkbench({ t, rpc, workspaces, uiWorkspace, account, accountTools, onOpenRepoPrs }) {
      const [organizationId, setOrganizationId] = React.useState('')
      const [searchInput, setSearchInput] = React.useState('')
      const [searchQuery, setSearchQuery] = React.useState('')
      const [reload, setReload] = React.useState(0)
      const [selectedRepoId, setSelectedRepoId] = React.useState(null)
      const [state, setState] = React.useState({
        status: 'loading',
        data: null,
        error: '',
        loadingMore: false,
        loadMoreError: '',
      })
      const [cloneState, setCloneState] = React.useState({
        status: 'idle',
        repo: null,
        baseDir: '',
        results: [],
        error: '',
      })
      const sentinelRef = React.useRef(null)
      const loadMoreControllerRef = React.useRef(null)
      const cloneControllerRef = React.useRef(null)
      const loadingMoreRef = React.useRef(false)
      const queryKeyRef = React.useRef('')
      const isGitHub = account.platform === 'github'
      const isSupportedPlatform = SUPPORTED_ISSUE_PLATFORMS.has(account.platform)
      const canLoad = isSupportedPlatform && Boolean(rpc)
      const canCreateWorkspace = Boolean(workspaces && typeof workspaces.create === 'function')

      React.useEffect(() => {
        const trimmed = searchInput.trim()
        if (trimmed === searchQuery) return
        if (typeof setTimeout !== 'function') {
          setSearchQuery(trimmed)
          return
        }
        const timer = setTimeout(() => {
          setSearchQuery(trimmed)
        }, 300)
        return () => clearTimeout(timer)
      }, [searchInput, searchQuery])

      React.useEffect(() => {
        if (!canLoad) return
        const queryKey = `${account.id}\0${organizationId}\0${searchQuery}\0${reload}`
        queryKeyRef.current = queryKey
        loadMoreControllerRef.current?.abort()
        loadMoreControllerRef.current = null
        loadingMoreRef.current = false
        const controller = new AbortController()
        setSelectedRepoId(null)
        setState(previous => ({
          status: 'loading',
          data: previous.data,
          error: '',
          loadingMore: false,
          loadMoreError: '',
        }))
        void callRpc(rpc, 'listRepos', {
          accountId: account.id,
          organizationId,
          search: searchQuery,
          page: 1,
          pageSize: WORKITEM_PAGE_SIZE,
        }, controller.signal).then(data => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          const loadedItems = data?.items ?? []
          setSelectedRepoId(loadedItems[0]?.id ?? null)
          setState({ status: 'ready', data, error: '', loadingMore: false, loadMoreError: '' })
        }).catch(error => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error.message || t('repoUnavailable'))
          setState(previous => ({
            status: 'error',
            data: previous.data,
            error: message,
            loadingMore: false,
            loadMoreError: '',
          }))
        })
        return () => {
          controller.abort()
          loadMoreControllerRef.current?.abort()
          loadMoreControllerRef.current = null
          loadingMoreRef.current = false
        }
      }, [rpc, account.id, account.platform, canLoad, organizationId, searchQuery, reload, t])

      const data = state.data
      const loading = state.status === 'loading'
      const loadingMore = Boolean(state.loadingMore)
      const loadMoreError = state.loadMoreError || ''
      const organizations = data?.organizations ?? []
      const items = data?.items ?? []
      const hasMore = Boolean(data?.hasMore && data?.nextPage)
      const selectedOrganizationId = organizationId || data?.selectedOrganizationId || (isGitHub ? 'all' : '')
      const activeRepo = items.find(item => item.id === selectedRepoId) ?? items[0] ?? null
      const effectiveTotalCount = !hasMore
        ? items.length
        : (typeof data?.totalCount === 'number' ? data.totalCount : null)

      const loadMore = React.useCallback(() => {
        if (!canLoad || state.status !== 'ready' || loadingMoreRef.current) return
        const nextPage = state.data?.nextPage
        if (!state.data?.hasMore || !nextPage) return
        const queryKey = queryKeyRef.current
        loadingMoreRef.current = true
        loadMoreControllerRef.current?.abort()
        const controller = new AbortController()
        loadMoreControllerRef.current = controller
        setState(previous => ({ ...previous, loadingMore: true, loadMoreError: '' }))
        void callRpc(rpc, 'listRepos', {
          accountId: account.id,
          organizationId: selectedOrganizationId,
          search: searchQuery,
          page: nextPage,
          pageSize: WORKITEM_PAGE_SIZE,
        }, controller.signal).then(nextData => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          loadingMoreRef.current = false
          if (loadMoreControllerRef.current === controller) loadMoreControllerRef.current = null
          const nextHasMore = Boolean(nextData?.hasMore && nextData?.nextPage)
          setState(previous => {
            const prevData = previous.data || {}
            const mergedItems = mergeRepoItems(prevData.items ?? [], nextData?.items ?? [])
            return {
              ...previous,
              loadingMore: false,
              loadMoreError: '',
              data: {
                ...prevData,
                ...nextData,
                organizations: nextData?.organizations?.length ? nextData.organizations : (prevData.organizations ?? []),
                items: mergedItems,
                totalCount: typeof nextData?.totalCount === 'number'
                  ? nextData.totalCount
                  : (!nextHasMore ? mergedItems.length : (prevData.totalCount ?? null)),
                hasMore: nextHasMore,
                nextPage: nextData?.nextPage ?? null,
                truncated: Boolean(prevData.truncated || nextData?.truncated),
              },
            }
          })
        }).catch(error => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          loadingMoreRef.current = false
          if (loadMoreControllerRef.current === controller) loadMoreControllerRef.current = null
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error.message || t('loadMoreReposError'))
          setState(previous => ({ ...previous, loadingMore: false, loadMoreError: message }))
        })
      }, [canLoad, state.status, state.data, rpc, account.id, selectedOrganizationId, searchQuery, t])

      React.useEffect(() => {
        if (!hasMore || loading || loadingMore || loadMoreError) return
        const sentinel = sentinelRef.current
        if (!sentinel) return
        const scrollRoot = sentinel.closest?.(`.${CN}__listScroll`)
          ?? sentinel.closest?.(`.${CN}__page`)
          ?? null
        const useScrollRoot = Boolean(scrollRoot && scrollRoot.scrollHeight > scrollRoot.clientHeight)
        const checkPosition = () => {
          if (loadingMoreRef.current) return
          const rect = sentinel.getBoundingClientRect()
          const activeScrollRoot = scrollRoot && scrollRoot.scrollHeight > scrollRoot.clientHeight ? scrollRoot : null
          const viewportBottom = activeScrollRoot
            ? activeScrollRoot.getBoundingClientRect().bottom
            : (typeof window !== 'undefined' ? window.innerHeight : 0)
          if (rect.top <= viewportBottom + 160) {
            loadMore()
          }
        }

        let observer = null
        if (typeof IntersectionObserver === 'function') {
          observer = new IntersectionObserver((entries) => {
            if (entries.some(entry => entry.isIntersecting)) {
              loadMore()
            }
          }, {
            root: useScrollRoot ? scrollRoot : null,
            rootMargin: '160px 0px',
          })
          observer.observe(sentinel)
        }

        scrollRoot?.addEventListener('scroll', checkPosition, { passive: true })
        if (typeof window !== 'undefined') {
          window.addEventListener('scroll', checkPosition, { passive: true })
        }
        return () => {
          observer?.disconnect()
          scrollRoot?.removeEventListener('scroll', checkPosition)
          if (typeof window !== 'undefined') {
            window.removeEventListener('scroll', checkPosition)
          }
        }
      }, [hasMore, loading, loadingMore, loadMoreError, loadMore])

      const startCloneRepo = React.useCallback((repo) => {
        if (!canLoad || !repo?.id) return
        const orgId = repo.organizationId || data?.selectedOrganizationId || selectedOrganizationId
        cloneControllerRef.current?.abort()
        const controller = new AbortController()
        cloneControllerRef.current = controller
        setCloneState({
          status: 'loading',
          repo,
          baseDir: '',
          results: [],
          error: '',
        })
        void callRpc(rpc, 'cloneRepo', {
          accountId: account.id,
          organizationId: orgId,
          repositoryId: repo.id,
        }, controller.signal).then((result) => {
          if (controller.signal.aborted) return
          if (cloneControllerRef.current === controller) cloneControllerRef.current = null
          const results = Array.isArray(result?.results) ? result.results : []
          if (result?.empty || results.length === 0) {
            setCloneState({
              status: 'empty',
              repo,
              baseDir: result?.baseDir || '',
              results: [],
              error: '',
            })
            return
          }
          setCloneState({
            status: 'done',
            repo,
            baseDir: result?.baseDir || '',
            results,
            error: '',
          })
        }).catch((error) => {
          if (controller.signal.aborted) return
          if (cloneControllerRef.current === controller) cloneControllerRef.current = null
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error.message || t('repoCloneError'))
          setCloneState({
            status: 'error',
            repo,
            baseDir: '',
            results: [],
            error: message,
          })
        })
      }, [canLoad, data?.selectedOrganizationId, selectedOrganizationId, rpc, account.id, t])

      const createWorkspaceForRepo = React.useCallback((readyRepo) => {
        if (!readyRepo?.targetDir || !canCreateWorkspace) return
        cloneControllerRef.current?.abort()
        const controller = new AbortController()
        cloneControllerRef.current = controller
        setCloneState(previous => ({
          ...previous,
          status: 'creating-workspace',
          error: '',
        }))
        void (async () => {
          try {
            const created = await workspaces.create({
              path: resolveSessionWorkspaceRoot(cloneState.baseDir, readyRepo.targetDir),
            })
            if (controller.signal.aborted) return
            if (created?.workspaceId && uiWorkspace && typeof uiWorkspace.openWorkspace === 'function') {
              await uiWorkspace.openWorkspace(created.workspaceId)
            }
            if (controller.signal.aborted) return
            if (cloneControllerRef.current === controller) cloneControllerRef.current = null
            setCloneState({
              status: 'idle',
              repo: null,
              baseDir: '',
              results: [],
              error: '',
            })
          } catch (workspaceError) {
            if (controller.signal.aborted) return
            if (cloneControllerRef.current === controller) cloneControllerRef.current = null
            const detailMsg = workspaceError instanceof Error ? workspaceError.message : String(workspaceError || '')
            setCloneState(previous => ({
              ...previous,
              status: 'done',
              error: `${t('cloneWorkspaceError')} ${detailMsg}`.trim(),
            }))
          }
        })()
      }, [canCreateWorkspace, workspaces, uiWorkspace, t, cloneState.baseDir])

      const closeCloneModal = React.useCallback(() => {
        cloneControllerRef.current?.abort()
        cloneControllerRef.current = null
        setCloneState({
          status: 'idle',
          repo: null,
          baseDir: '',
          results: [],
          error: '',
        })
      }, [])

      React.useEffect(() => () => {
        cloneControllerRef.current?.abort()
        cloneControllerRef.current = null
      }, [])

      if (!isSupportedPlatform) {
        return h('section', { className: `${CN}__issues` },
          accountTools && h('div', { className: `${CN}__issueToolbar` },
            h('div', { className: `${CN}__issueToolbarLeft` }, accountTools),
          ),
          h('div', { className: `${CN}__issueUnsupported` },
            h('h2', null, t('unsupportedRepos')),
            h('p', null, t('unsupportedReposDescription')),
          ),
        )
      }
      if (!rpc) {
        return h('section', { className: `${CN}__issues` },
          accountTools && h('div', { className: `${CN}__issueToolbar` },
            h('div', { className: `${CN}__issueToolbarLeft` }, accountTools),
          ),
          h('p', { className: `${CN}__error`, role: 'alert' }, t('repoUnavailable')),
        )
      }

      const orgOptions = isGitHub
        ? [
            { value: 'all', label: t('allOwners') },
            ...organizations.map(item => ({ value: item.id, label: item.name })),
          ]
        : organizations.map(item => ({ value: item.id, label: item.name }))
      const summaryText = formatTotalSummary(t, {
        loadedCount: items.length,
        hasMore,
        totalCount: effectiveTotalCount,
        countStatus: 'idle',
        countTruncated: Boolean(data?.truncated),
        unitLabel: t('repoCount'),
      })

      return h('section', {
        className: `${CN}__issues`,
        'aria-label': isGitHub ? t('githubRepos') : t('repos'),
        'aria-busy': loading || loadingMore,
      },
      h('div', { className: `${CN}__issueToolbar` },
        h('div', { className: `${CN}__issueToolbarLeft` }, accountTools),
        h('div', { className: `${CN}__issueToolbarRight` },
          data && h(NativeSelect, {
            className: `${CN}__filterSelect`,
            value: selectedOrganizationId,
            options: orgOptions,
            disabled: loading || orgOptions.length === 0 || (isGitHub && organizations.length === 0),
            ariaLabel: isGitHub ? t('owner') : t('organization'),
            placeholder: isGitHub ? t('allOwners') : t('organization'),
            onChange: nextOrg => setOrganizationId(nextOrg),
          }),
          h('input', {
            type: 'search',
            className: `${CN}__searchInput`,
            value: searchInput,
            placeholder: t('repoSearchPlaceholder'),
            'aria-label': t('repoSearchPlaceholder'),
            onChange: event => setSearchInput(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                setSearchQuery(searchInput.trim())
              }
            },
          }),
          h('button', {
            type: 'button',
            className: `${CN}__button`,
            disabled: loading,
            onClick: () => setReload(value => value + 1),
          }, h(RefreshIcon), loading ? t('refreshing') : t('refresh')),
        ),
      ),
      loading && h('p', { className: `${CN}__status`, role: 'status' }, isGitHub ? t('githubReposLoading') : t('reposLoading')),
      state.status === 'error' && h('div', { className: `${CN}__issueError`, role: 'alert' },
        h('p', { className: `${CN}__error` }, state.error),
        h('button', { type: 'button', className: `${CN}__button`, onClick: () => setReload(value => value + 1) }, t('retry')),
      ),
      !isGitHub && data && !loading && organizations.length === 0 && h('p', { className: `${CN}__status` }, t('noOrganizations')),
      data && !loading && items.length === 0 && (isGitHub || organizations.length > 0) && h('div', { className: `${CN}__issueEmpty` },
        h('h3', null, t('noRepos')),
        h('p', null, isGitHub ? t('noGithubReposDescription') : t('noReposDescription')),
      ),
      items.length > 0 && h('div', { className: `${CN}__split` },
        h('div', { className: `${CN}__listPane` },
          h('div', { className: `${CN}__listHeader` },
            h('span', { className: `${CN}__issueSummary` }, summaryText),
          ),
          h('div', { className: `${CN}__listScroll` },
            items.map(repo =>
              h(RepoListItem, {
                key: repo.id,
                t,
                repo,
                selected: activeRepo?.id === repo.id,
                onSelect: () => setSelectedRepoId(repo.id),
              })),
            !loading && hasMore && h('div', {
              ref: sentinelRef, className: `${CN}__loadMoreSentinel`, 'aria-hidden': true,
            }),
            !loading && loadingMore && h('p', {
              className: `${CN}__status ${CN}__loadMoreStatus`, role: 'status',
            }, t('loadingMoreRepos')),
            !loading && !loadingMore && loadMoreError && h('div', {
              className: `${CN}__issueError ${CN}__loadMoreError`, role: 'alert',
            },
            h('p', { className: `${CN}__error` }, loadMoreError),
            h('button', { type: 'button', className: `${CN}__button`, onClick: loadMore }, t('retry'))),
            !loading && !loadingMore && !loadMoreError && hasMore && h('div', {
              className: `${CN}__loadMoreRow`,
            }, h('button', { type: 'button', className: `${CN}__button`, onClick: loadMore }, t('loadMore'))),
            !loading && !loadingMore && !loadMoreError && !hasMore && h('p', {
              className: `${CN}__loadMoreEnd`,
            }, t('noMoreRepos')),
          ),
        ),
        h('div', { className: `${CN}__detailPane` },
          h(RepoDetailPane, {
            t,
            platform: account.platform,
            repo: activeRepo,
            cloning: (cloneState.status === 'loading' || cloneState.status === 'creating-workspace')
              && cloneState.repo?.id === activeRepo?.id,
            onClone: startCloneRepo,
            onOpenRepoPrs,
          }),
        ),
      ),
      h(RepoCloneModal, {
        t,
        cloneState,
        canCreateWorkspace,
        onClose: closeCloneModal,
        onRetry: () => startCloneRepo(cloneState.repo),
        onCreateWorkspace: createWorkspaceForRepo,
      }))
    }
    // Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    function PullRequestListItem({ t, pr, selected, cloning, onSelect, onStart }) {
      const stateBadge = prStateBadge(t, pr.state)
      const hasBranches = Boolean(pr.sourceBranch || pr.targetBranch)
      const canHandle = pr.state === 'open'

      return h('div', {
        role: 'button',
        tabIndex: 0,
        className: `${CN}__issueItem ${selected ? 'is-selected' : ''}`.trim(),
        'aria-current': selected ? 'true' : undefined,
        onClick: onSelect,
        onKeyDown: (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onSelect()
          }
        },
      },
      h('div', { className: `${CN}__issueTopRow` },
        h('div', { className: `${CN}__issueTitle`, title: pr.title || pr.id }, pr.title || pr.id),
        h('span', { className: `${CN}__issueSerial` }, pr.serialNumber || pr.id),
      ),
      h('div', { className: `${CN}__issueBottomRow` },
        h('div', { className: `${CN}__issueInfoCol` },
          h('div', { className: `${CN}__issueBadges` },
            h('span', { className: `${CN}__issueBadge ${stateBadge.className}`.trim() }, stateBadge.label),
            pr.draft && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeVerify` }, t('prDraft')),
            pr.hasConflict === true && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeTypeBug` }, t('prConflict')),
          ),
          hasBranches && h('div', { className: `${CN}__prBranches` },
            h('span', { className: `${CN}__prBranch` }, pr.sourceBranch || '—'),
            h('span', { className: `${CN}__prBranchArrow`, 'aria-hidden': true }, '→'),
            h('span', { className: `${CN}__prBranch` }, pr.targetBranch || '—'),
          ),
          h('div', { className: `${CN}__issueMeta` },
            h('span', null, shortRepoName(pr.repositoryName) || '—'),
            pr.author?.name && h('span', null, pr.author.name),
            h('span', null, formatDate(pr.gmtModified)),
          ),
        ),
        canHandle && h('button', {
          type: 'button',
          className: `${CN}__taskActionBtn ${CN}__taskActionStart`,
          'data-action': 'handle',
          disabled: Boolean(cloning),
          onClick: (event) => {
            event.stopPropagation()
            onSelect()
            onStart?.(pr)
          },
        }, t('actionHandle')),
      ))
    }

    function PrStartModal({
      t,
      platform,
      cloneState,
      onClose,
      onRetry,
      onPromptDraftChange,
      onPrActionModeChange,
      onConfirmSend,
      onSkipSend,
      modelCatalogState,
      sessionModel,
      onSessionModelChange,
    }) {
      const open = cloneState.status !== 'idle'
      if (!open) return null

      const pr = cloneState.pr || {}
      const prLabel = pr.serialNumber || pr.id || ''
      const title = prLabel ? `${t('prStartModalTitle')} · ${prLabel}` : t('prStartModalTitle')
      const results = Array.isArray(cloneState.results) ? cloneState.results : []
      const hasFailure = results.some(item => item.status === 'failed')
      const externalLink = prExternalLink(t, platform, pr, pr)
      const isPreparingPrompt = cloneState.status === 'preparing-prompt'
      const isConfirmPrompt = cloneState.status === 'confirm-prompt'
      const isSubmitting = Boolean(cloneState.submitting)
      const promptDraft = typeof cloneState.promptDraft === 'string' ? cloneState.promptDraft : ''

      const footer = isConfirmPrompt
        ? buildConfirmPromptFooter({ t, promptDraft, onClose, onSkipSend, onConfirmSend, submitting: isSubmitting, submittingText: t('prStartLoading') })
        : isPreparingPrompt
          ? [
              h('button', {
                key: 'cancel',
                type: 'button',
                className: `${CN}__button`,
                onClick: onClose,
              }, t('cancel')),
            ]
          : [
              (cloneState.status === 'error' || (cloneState.status === 'done' && hasFailure)) && h('button', {
                key: 'retry',
                type: 'button',
                className: `${CN}__button`,
                onClick: onRetry,
              }, t('retry')),
              h('button', {
                key: 'close',
                type: 'button',
                className: `${CN}__button ${CN}__buttonPrimary`,
                onClick: onClose,
              }, t('close')),
            ].filter(Boolean)

      return h(DialogModal, {
        open: true,
        className: isConfirmPrompt ? `${CN}__cloneModalConfirm` : '',
        title,
        closeLabel: t('close'),
        onClose,
        footer,
      },
      h('div', { className: `${CN}__cloneModalBody` },
        pr.title && h('p', { className: `${CN}__cloneIssueTitle` }, pr.title),
        isPreparingPrompt && h('p', { className: `${CN}__status`, role: 'status' }, t('detailLoading')),
        cloneState.status === 'loading' && h('p', { className: `${CN}__status`, role: 'status' }, t('prStartLoading')),
        cloneState.status === 'opening-workspace' && h('p', { className: `${CN}__status`, role: 'status' }, t('cloneOpeningWorkspace')),
        cloneState.status === 'starting-agent' && h('p', { className: `${CN}__status`, role: 'status' }, t('cloneStartingAgent')),
        isConfirmPrompt && renderConfirmPromptSection({
          t,
          promptDraft,
          onPromptDraftChange,
          catalogState: modelCatalogState,
          sessionModel,
          onSessionModelChange,
          showPrActionMode: true,
          prActionMode: cloneState.prActionMode || 'review',
          onPrActionModeChange,
          workflowId: cloneState.workflowId || '',
          workflowStatus: cloneState.workflowStatus || '待派发',
          submitting: isSubmitting,
          submittingText: t('prStartLoading'),
          error: cloneState.error || '',
        }),
        cloneState.status === 'empty' && h('div', { className: `${CN}__cloneEmpty`, role: 'alert' },
          h('p', { className: `${CN}__warning` }, t('repoCloneNotFound')),
          externalLink && h('a', {
            className: `${CN}__openLink`,
            href: externalLink.href,
            target: '_blank',
            rel: 'noopener noreferrer',
          }, externalLink.label, h(ExternalIcon)),
        ),
        cloneState.status === 'error' && h('p', { className: `${CN}__error`, role: 'alert' }, cloneState.error),
        cloneState.status === 'done' && h('div', { className: `${CN}__cloneDone` },
          cloneState.baseDir && h('p', { className: `${CN}__hint` }, `${t('cloneTargetDir')}：${cloneState.baseDir}`),
          h('p', {
            className: hasFailure ? `${CN}__warning` : `${CN}__cloneSummary`,
            role: 'status',
          }, hasFailure ? t('clonePartialFailure') : t('cloneAllSuccess')),
          cloneState.error && h('p', { className: `${CN}__error`, role: 'alert' }, cloneState.error),
          h('ul', { className: `${CN}__cloneList` }, results.map((item, idx) => {
            const badge = cloneResultBadge(t, item)
            return h('li', { key: `${item.targetDir || item.name}-${idx}`, className: `${CN}__cloneItem` },
              h('div', { className: `${CN}__cloneItemTop` },
                h('span', { className: `${CN}__cloneRepoName` }, item.name || item.path),
                h('span', { className: `${CN}__issueBadge ${badge.className}`.trim() }, badge.label),
              ),
              item.targetDir && h('div', { className: `${CN}__clonePath` }, item.targetDir),
              item.error && h('div', { className: `${CN}__cloneItemError` }, item.error),
            )
          })),
        ),
      ))
    }

    function PullRequestDetailPane({ t, rpc, platform, accountId, organizationId, pr }) {
      const [state, setState] = React.useState({ status: 'loading', detail: null, error: '' })
      const [copiedLink, setCopiedLink] = React.useState('')
      const prId = pr?.id || ''

      React.useEffect(() => {
        if (!prId) {
          setState({ status: 'idle', detail: null, error: '' })
          return
        }
        const controller = new AbortController()
        setState({ status: 'loading', detail: null, error: '' })
        void callRpc(rpc, 'prDetail', {
          accountId,
          organizationId,
          pullRequestId: prId,
        }, controller.signal).then(detail => {
          setState({ status: 'ready', detail, error: '' })
        }).catch(error => {
          if (controller.signal.aborted) return
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : `${t('detailError')} ${error.message || ''}`.trim()
          setState({ status: 'error', detail: null, error: message })
        })
        return () => { controller.abort() }
      }, [rpc, accountId, organizationId, prId, t])

      if (!pr) {
        return h('div', { className: `${CN}__detailEmpty` }, t('selectPrPrompt'))
      }

      const detail = state.detail || pr
      const stateBadge = prStateBadge(t, detail.state)
      const externalLink = prExternalLink(t, platform, pr, detail)
      const linkAddress = externalLink?.href || ''
      const linkCopied = Boolean(linkAddress) && copiedLink === linkAddress
      const onCopyLink = () => {
        if (!linkAddress) return
        void copyText(linkAddress).then(() => {
          setCopiedLink(linkAddress)
          setTimeout(() => setCopiedLink(current => (current === linkAddress ? '' : current)), 1600)
        }).catch(() => {})
      }
      const labels = Array.isArray(detail.labels) ? detail.labels : []
      const diffStats = formatPrDiffStats(t, detail)
      const hasBranches = Boolean(detail.sourceBranch || detail.targetBranch)

      return h('div', { className: `${CN}__detailScroll` },
        h('div', { className: `${CN}__detailHeader` },
          h('div', { className: `${CN}__detailHeaderMeta` },
            h('span', { className: `${CN}__issueSerial` }, detail.serialNumber || pr.serialNumber || pr.id),
            h('span', { className: `${CN}__issueBadge ${stateBadge.className}`.trim() }, stateBadge.label),
            detail.draft && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeVerify` }, t('prDraft')),
            detail.hasConflict === true && h('span', { className: `${CN}__issueBadge ${CN}__issueBadgeTypeBug` }, t('prConflict')),
          ),
          h('div', { className: `${CN}__detailHeaderActions` },
            externalLink && h('a', {
              className: `${CN}__openLink`,
              href: externalLink.href,
              target: '_blank',
              rel: 'noopener noreferrer',
            }, externalLink.label, h(ExternalIcon)),
            h('button', {
              type: 'button',
              className: `${CN}__button`,
              'data-action': 'copy-pr-link',
              disabled: !linkAddress,
              onClick: onCopyLink,
            }, h(CopyIcon), linkCopied ? t('copied') : t('issueCopyLink')),
          ),
        ),
        h('h3', { className: `${CN}__detailTitle` }, detail.title || pr.title || pr.id),
        hasBranches && h('div', { className: `${CN}__prBranches ${CN}__prBranchesDetail` },
          h('span', { className: `${CN}__prBranch` }, detail.sourceBranch || '—'),
          h('span', { className: `${CN}__prBranchArrow`, 'aria-hidden': true }, '→'),
          h('span', { className: `${CN}__prBranch` }, detail.targetBranch || '—'),
        ),
        state.status === 'loading' && h('p', { className: `${CN}__status`, role: 'status' }, t('detailLoading')),
        state.status === 'error' && h('p', { className: `${CN}__error`, role: 'alert' }, state.error),
        h('div', { className: `${CN}__detailBody` },
          h('dl', { className: `${CN}__detailGrid` },
            h(DetailRow, { label: t('repository'), value: shortRepoName(detail.repositoryName || pr.repositoryName) }),
            h(DetailRow, { label: t('status'), value: stateBadge.label }),
            h(DetailRow, { label: t('prAuthor'), value: detail.author?.name }),
            h(DetailRow, { label: t('prReviewers'), value: displayNames(detail.reviewers) }),
            Array.isArray(detail.assignees) && detail.assignees.length > 0
              && h(DetailRow, { label: t('prAssignees'), value: displayNames(detail.assignees) }),
            labels.length > 0 && h(DetailRow, { label: t('labels'), value: displayNames(labels) }),
            diffStats && h(DetailRow, { label: t('prDiffStats'), value: diffStats }),
            typeof detail.commitsCount === 'number'
              && h(DetailRow, { label: t('prCommits'), value: String(detail.commitsCount) }),
            typeof detail.commentsCount === 'number'
              && h(DetailRow, { label: t('prComments'), value: String(detail.commentsCount) }),
            h(DetailRow, { label: t('createdAt'), value: formatDate(detail.gmtCreate) }),
            h(DetailRow, { label: t('updatedAt'), value: formatDate(detail.gmtModified) }),
            detail.mergedAt && h(DetailRow, { label: t('prMergedAt'), value: formatDate(detail.mergedAt) }),
          ),
          h('section', { className: `${CN}__descriptionSection`, 'aria-label': t('prDescription') },
            h('h4', null, t('prDescription')),
            h(MarkdownDescription, { t, detail }),
          ),
        ),
      )
    }

    function prConfirmActionMode(cloneState) {
      return cloneState.prActionMode === 'modify' ? 'modify' : 'review'
    }

    function prConfirmOrgId(pr, data, selectedOrganizationId) {
      return pr.organizationId || data?.selectedOrganizationId || selectedOrganizationId
    }

    function prConfirmBranches(detail, pr) {
      return {
        prBranch: detail?.sourceBranch || pr.sourceBranch || '',
        targetBranch: detail?.targetBranch || pr.targetBranch || '',
      }
    }

    function prConfirmModelSelection(modelCatalogState, sessionModel) {
      return resolveEffectiveModelSelection(
        modelCatalogState.status === 'ready' ? modelCatalogState.catalog : null,
        sessionModel,
      )
    }

    function buildPrConfirmSubmission({ cloneState, data, selectedOrganizationId, account, modelCatalogState, sessionModel }) {
      const pr = cloneState.pr
      const prActionMode = prConfirmActionMode(cloneState)
      return {
        pr,
        detail: cloneState.detail || null,
        prActionMode,
        workflowMode: prActionMode === 'modify' ? 'pr-modify' : 'pr-review',
        finalDraft: String(cloneState.promptDraft || '').trim(),
        workflowId: cloneState.workflowId || '',
        workflowStatus: cloneState.workflowStatus,
        promptSourcePath: cloneState.promptSourcePath || '',
        modelSelection: prConfirmModelSelection(modelCatalogState, sessionModel),
        accountId: account.id,
        platform: account.platform,
        orgId: prConfirmOrgId(pr, data, selectedOrganizationId),
        repoId: pr.repositoryId || pr.repositoryName || '',
        ...prConfirmBranches(cloneState.detail, pr),
      }
    }

    async function savePrDispatchOrder({ rpc, controller, submission }) {
      const prPreStatus = resolvePreDispatchStatus(submission.workflowStatus)
      const savedOrder = await callRpc(rpc, 'saveWorkflowOrder', {
        order: {
          ...(submission.workflowId ? { workflowId: submission.workflowId } : {}),
          mode: submission.workflowMode,
          status: prPreStatus,
          baseBranch: submission.targetBranch || 'origin/master',
          target: {
            kind: 'pr',
            platform: submission.platform,
            id: submission.pr.id,
            serialNumber: submission.pr.serialNumber || '',
            title: submission.detail?.title || submission.pr.title || '',
            url: submission.detail?.webUrl || submission.pr.webUrl || '',
          },
          workspace: { branch: submission.prBranch },
          prompt: {
            kind: 'pr-handle',
            rendered: submission.finalDraft,
            sourcePath: submission.promptSourcePath,
            confirmedAt: new Date().toISOString(),
          },
        },
        transitionReason: submission.prActionMode === 'modify' ? '人工确认 PR 修改代码派工单' : '人工确认 PR 纯评审派工单',
      }, controller.signal)
      return { savedOrder, prPreStatus }
    }

    async function cloneConfirmedPrRepo({ rpc, controller, submission, workflowId }) {
      return callRpc(rpc, 'cloneRepo', {
        accountId: submission.accountId,
        organizationId: submission.orgId,
        repositoryId: submission.repoId,
        branch: submission.prBranch,
        prActionMode: submission.prActionMode,
        ...(workflowId ? { workflowId } : {}),
      }, controller.signal)
    }

    function resumeConfirmedPrWorkspacePrompt({ finalizePrWorkspaceAndPrompt, controller, cloneState, submission, sendPrompt, promptText }) {
      void finalizePrWorkspaceAndPrompt({
        controller,
        pr: submission.pr,
        detail: submission.detail || null,
        baseDir: cloneState.baseDir || '',
        results: cloneState.results || [],
        workspaceId: cloneState.workspaceId,
        sendPrompt: Boolean(sendPrompt && promptText),
        promptText,
        modelSelection: submission.modelSelection,
      })
    }

    function showConfirmedPrCloneEmpty({ cloneControllerRef, controller, setCloneState, submission, result, resolvedWorkflowId }) {
      if (cloneControllerRef.current === controller) cloneControllerRef.current = null
      setCloneState({
        status: 'empty',
        pr: submission.pr,
        detail: submission.detail,
        prActionMode: submission.prActionMode,
        workflowId: resolvedWorkflowId,
        workflowStatus: '待派发',
        promptSourcePath: submission.promptSourcePath,
        baseDir: result?.baseDir || '',
        results: [],
        workspaceId: '',
        promptDraft: '',
        error: '',
        submitting: false,
      })
    }

    async function showConfirmedPrCloneFailure(params) {
      const { rpc, controller, t, cloneControllerRef, setCloneState, submission, result, results, failedRepos, resolvedWorkflowId } = params
      if (cloneControllerRef.current === controller) cloneControllerRef.current = null
      const failureMessage = failedRepos.map(item => String(item.error || '').trim()).filter(Boolean).join('\n')
        || t('clonePartialFailure')
      if (resolvedWorkflowId) {
        await callRpc(rpc, 'saveWorkflowOrder', {
          order: { workflowId: resolvedWorkflowId, mode: submission.workflowMode, status: '已阻塞' },
          transitionReason: `PR 环境准备阻塞：${failureMessage}`,
        }, controller.signal).catch(() => null)
      }
      setCloneState(previous => ({
        ...previous,
        status: 'confirm-prompt',
        submitting: false,
        workflowId: resolvedWorkflowId,
        workflowStatus: '已阻塞',
        baseDir: result?.baseDir || '',
        results,
        error: failureMessage,
      }))
    }

    async function openConfirmedPrWorkspaces({ workspaces, controller, readyRepos, baseDir = '' }) {
      if (controller.signal.aborted) return { aborted: true, primaryWorkspace: null }
      const primaryWorkspace = await openSharedSessionWorkspace(
        workspaces, baseDir, readyRepos[0]?.targetDir, controller.signal,
      )
      return { aborted: controller.signal.aborted, primaryWorkspace }
    }

    function activePrDispatchStatus(savedOrder, prPreStatus, prActionMode) {
      return resolveActiveDispatchStatus(
        savedOrder?.status || prPreStatus,
        prActionMode === 'modify' ? '研发中' : '待质量评审',
      )
    }

    function activePrDispatchWorkspace(readyRepos, prBranch) {
      return {
        path: readyRepos[0]?.targetDir || '',
        branch: readyRepos[0]?.branch || prBranch,
      }
    }

    function activePrDispatchReason(prActionMode) {
      return prActionMode === 'modify' ? 'PR 隔离修改会话已启动' : 'PR 只读评审会话已启动'
    }

    async function saveActivePrDispatchOrder({
      rpc,
      controller,
      submission,
      resolvedWorkflowId,
      savedOrder,
      prPreStatus,
      readyRepos,
      sendPrompt,
      promptText,
    }) {
      if (!sendPrompt || !promptText || !resolvedWorkflowId) return
      await callRpc(rpc, 'saveWorkflowOrder', {
        order: {
          workflowId: resolvedWorkflowId,
          mode: submission.workflowMode,
          status: activePrDispatchStatus(savedOrder, prPreStatus, submission.prActionMode),
          baseBranch: submission.targetBranch || 'origin/master',
          workspace: activePrDispatchWorkspace(readyRepos, submission.prBranch),
          prompt: {
            kind: 'pr-handle',
            rendered: submission.finalDraft,
            sourcePath: submission.promptSourcePath,
            confirmedAt: new Date().toISOString(),
          },
        },
        transitionReason: activePrDispatchReason(submission.prActionMode),
      }, controller.signal).catch(() => null)
    }

    async function showConfirmedPrWorkspaceFailure(params) {
      const { rpc, t, controller, cloneControllerRef, setCloneState, submission, result, results, promptText, resolvedWorkflowId, workspaceError } = params
      if (controller.signal.aborted) return
      if (cloneControllerRef.current === controller) cloneControllerRef.current = null
      const detailMsg = workspaceError instanceof Error ? workspaceError.message : String(workspaceError || '')
      await persistExistingWorkflowBlocked(
        rpc,
        resolvedWorkflowId,
        `PR 工作区或会话异常：${detailMsg}`,
      ).catch(() => null)
      setCloneState({
        status: 'done',
        pr: submission.pr,
        detail: submission.detail,
        prActionMode: submission.prActionMode,
        workflowId: resolvedWorkflowId,
        workflowStatus: '已阻塞',
        promptSourcePath: submission.promptSourcePath,
        baseDir: result?.baseDir || '',
        results,
        workspaceId: '',
        promptDraft: promptText,
        error: `${t('cloneWorkspaceError')} ${detailMsg}`.trim(),
        submitting: false,
      })
    }

    async function showConfirmedPrSubmissionFailure(params) {
      const { rpc, t, controller, cloneControllerRef, setCloneState, persistedWorkflowId, error } = params
      if (controller.signal.aborted) return
      if (cloneControllerRef.current === controller) cloneControllerRef.current = null
      const message = error?.code === 'host-not-loaded'
        ? t('hostNotLoaded')
        : (error.message || t('repoCloneError'))
      await persistExistingWorkflowBlocked(rpc, persistedWorkflowId, `PR 环境准备异常：${message}`).catch(() => null)
      setCloneState(previous => ({
        ...previous,
        status: 'confirm-prompt',
        submitting: false,
        workflowStatus: persistedWorkflowId ? '已阻塞' : previous.workflowStatus,
        error: message,
      }))
    }

    async function beginConfirmedPrSubmission({ rpc, controller, submission, progress }) {
      const { savedOrder, prPreStatus } = await savePrDispatchOrder({ rpc, controller, submission })
      if (controller.signal.aborted) return null
      const resolvedWorkflowId = savedOrder?.workflowId || submission.workflowId
      progress.workflowId = resolvedWorkflowId
      const result = await cloneConfirmedPrRepo({ rpc, controller, submission, workflowId: resolvedWorkflowId })
      if (controller.signal.aborted) return null
      return {
        savedOrder,
        prPreStatus,
        resolvedWorkflowId,
        result,
        results: Array.isArray(result?.results) ? result.results : [],
      }
    }

    function requireWorkspaceId(sendPrompt, primaryWorkspace) {
      const workspaceId = primaryWorkspace?.workspaceId || ''
      if (sendPrompt && !workspaceId) {
        throw new Error('未能创建或获取工作区（缺少 workspaceId）')
      }
      return workspaceId
    }

    async function runConfirmedPrWorktreeSession(params) {
      const { rpc, t, workspaces, finalizePrWorkspaceAndPrompt, controller, cloneControllerRef, setCloneState, submission, sendPrompt, promptText, resolvedWorkflowId, savedOrder, prPreStatus, result, results, readyRepos } = params
      setCloneState({
        status: 'opening-workspace',
        pr: submission.pr,
        detail: submission.detail,
        prActionMode: submission.prActionMode,
        workflowId: resolvedWorkflowId,
        workflowStatus: '待派发',
        promptSourcePath: submission.promptSourcePath,
        baseDir: result?.baseDir || '',
        results,
        workspaceId: '',
        promptDraft: promptText,
        error: '',
        submitting: false,
      })
      try {
        const opened = await openConfirmedPrWorkspaces({ workspaces, controller, readyRepos, baseDir: result?.baseDir || '' })
        if (opened.aborted) return
        const workspaceId = requireWorkspaceId(sendPrompt, opened.primaryWorkspace)
        await saveActivePrDispatchOrder({ rpc, controller, submission, resolvedWorkflowId, savedOrder, prPreStatus, readyRepos, sendPrompt, promptText })
        await finalizePrWorkspaceAndPrompt({
          controller,
          pr: submission.pr,
          detail: submission.detail || null,
          baseDir: result?.baseDir || '',
          results,
          workspaceId,
          sendPrompt: Boolean(sendPrompt && promptText),
          promptText,
          modelSelection: submission.modelSelection,
        })
      } catch (workspaceError) {
        await showConfirmedPrWorkspaceFailure({ rpc, t, controller, cloneControllerRef, setCloneState, submission, result, results, promptText, resolvedWorkflowId, workspaceError })
      }
    }

    async function runConfirmedPrSubmission(params) {
      const { rpc, t, workspaces, finalizePrWorkspaceAndPrompt, controller, cloneControllerRef, setCloneState, submission, sendPrompt, promptText, progress } = params
      const begun = await beginConfirmedPrSubmission({ rpc, controller, submission, progress })
      if (!begun) return
      const { savedOrder, prPreStatus, resolvedWorkflowId, result, results } = begun
      if (result?.empty || results.length === 0) {
        showConfirmedPrCloneEmpty({ cloneControllerRef, controller, setCloneState, submission, result, resolvedWorkflowId })
        return
      }
      const readyRepos = results.filter(item => (item.status === 'cloned' || item.status === 'exists') && item.targetDir)
      const failedRepos = results.filter(item => item.status === 'failed')
      if (failedRepos.length > 0 || readyRepos.length === 0) {
        await showConfirmedPrCloneFailure({ rpc, controller, t, cloneControllerRef, setCloneState, submission, result, results, failedRepos, resolvedWorkflowId })
        return
      }
      await runConfirmedPrWorktreeSession({ rpc, t, workspaces, finalizePrWorkspaceAndPrompt, controller, cloneControllerRef, setCloneState, submission, sendPrompt, promptText, resolvedWorkflowId, savedOrder, prPreStatus, result, results, readyRepos })
    }

    function PullRequestWorkbench({ t, rpc, workspaces, uiWorkspace, modelsRemote, sessionRemote, autoPrompt, account, accountTools, initialRepositoryId = '' }) {
      const [organizationId, setOrganizationId] = React.useState('')
      const [repositoryId, setRepositoryId] = React.useState(initialRepositoryId || 'all')
      const [prState, setPrState] = React.useState('all')
      const [searchInput, setSearchInput] = React.useState('')
      const [searchQuery, setSearchQuery] = React.useState('')
      const [reload, setReload] = React.useState(0)
      const [selectedPrId, setSelectedPrId] = React.useState(null)
      const [state, setState] = React.useState({
        status: 'loading',
        data: null,
        error: '',
        loadingMore: false,
        loadMoreError: '',
      })
      const [cloneState, setCloneState] = React.useState({
        status: 'idle',
        pr: null,
        baseDir: '',
        results: [],
        error: '',
      })
      const [sessionModel, setSessionModel] = React.useState(null)
      const modelCatalogState = useSessionModelCatalog(
        { modelsRemote, sessionRemote },
        cloneState.status === 'confirm-prompt',
      )
      const [createOpen, setCreateOpen] = React.useState(false)
      const sentinelRef = React.useRef(null)
      const loadMoreControllerRef = React.useRef(null)
      const cloneControllerRef = React.useRef(null)
      const handingOffRef = React.useRef(false)
      const loadingMoreRef = React.useRef(false)
      const queryKeyRef = React.useRef('')
      const isGitHub = account.platform === 'github'
      const isSupportedPlatform = SUPPORTED_ISSUE_PLATFORMS.has(account.platform)
      const canLoad = isSupportedPlatform && Boolean(rpc)
      const canLaunchSkillSession = canLaunchSessionPrompt(sessionRemote, uiWorkspace)

      React.useEffect(() => {
        const trimmed = searchInput.trim()
        if (trimmed === searchQuery) return
        if (typeof setTimeout !== 'function') {
          setSearchQuery(trimmed)
          return
        }
        const timer = setTimeout(() => {
          setSearchQuery(trimmed)
        }, 300)
        return () => clearTimeout(timer)
      }, [searchInput, searchQuery])

      React.useEffect(() => {
        if (!canLoad) return
        const queryKey = `${account.id}\0${organizationId}\0${repositoryId}\0${prState}\0${searchQuery}\0${reload}`
        queryKeyRef.current = queryKey
        loadMoreControllerRef.current?.abort()
        loadMoreControllerRef.current = null
        loadingMoreRef.current = false
        const controller = new AbortController()
        setSelectedPrId(null)
        setState(previous => ({
          status: 'loading',
          data: previous.data,
          error: '',
          loadingMore: false,
          loadMoreError: '',
        }))
        void callRpc(rpc, 'listPrs', {
          accountId: account.id,
          organizationId,
          repositoryId,
          state: prState,
          search: searchQuery,
          page: 1,
          pageSize: WORKITEM_PAGE_SIZE,
        }, controller.signal).then(data => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          const loadedItems = data?.items ?? []
          setSelectedPrId(loadedItems[0]?.id ?? null)
          setState({ status: 'ready', data, error: '', loadingMore: false, loadMoreError: '' })
        }).catch(error => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error.message || t('prUnavailable'))
          setState(previous => ({
            status: 'error',
            data: previous.data,
            error: message,
            loadingMore: false,
            loadMoreError: '',
          }))
        })
        return () => {
          controller.abort()
          loadMoreControllerRef.current?.abort()
          loadMoreControllerRef.current = null
          loadingMoreRef.current = false
        }
      }, [rpc, account.id, account.platform, canLoad, organizationId, repositoryId, prState, searchQuery, reload, t])

      const data = state.data
      const loading = state.status === 'loading'
      const loadingMore = Boolean(state.loadingMore)
      const loadMoreError = state.loadMoreError || ''
      const organizations = data?.organizations ?? []
      const repositories = data?.repositories ?? []
      const items = data?.items ?? []
      const hasMore = Boolean(data?.hasMore && data?.nextPage)
      const selectedOrganizationId = organizationId || data?.selectedOrganizationId || (isGitHub ? 'all' : '')
      const selectedRepositoryId = repositoryId || data?.selectedRepositoryId || 'all'
      const activePr = items.find(item => item.id === selectedPrId) ?? items[0] ?? null
      const effectiveTotalCount = !hasMore
        ? items.length
        : (typeof data?.totalCount === 'number' ? data.totalCount : null)

      const loadMore = React.useCallback(() => {
        if (!canLoad || state.status !== 'ready' || loadingMoreRef.current) return
        const nextPage = state.data?.nextPage
        if (!state.data?.hasMore || !nextPage) return
        const queryKey = queryKeyRef.current
        loadingMoreRef.current = true
        loadMoreControllerRef.current?.abort()
        const controller = new AbortController()
        loadMoreControllerRef.current = controller
        setState(previous => ({ ...previous, loadingMore: true, loadMoreError: '' }))
        void callRpc(rpc, 'listPrs', {
          accountId: account.id,
          organizationId: selectedOrganizationId,
          repositoryId: selectedRepositoryId,
          state: prState,
          search: searchQuery,
          page: nextPage,
          pageSize: WORKITEM_PAGE_SIZE,
        }, controller.signal).then(nextData => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          loadingMoreRef.current = false
          if (loadMoreControllerRef.current === controller) loadMoreControllerRef.current = null
          const nextHasMore = Boolean(nextData?.hasMore && nextData?.nextPage)
          setState(previous => {
            const prevData = previous.data || {}
            const mergedItems = mergeRepoItems(prevData.items ?? [], nextData?.items ?? [])
            return {
              ...previous,
              loadingMore: false,
              loadMoreError: '',
              data: {
                ...prevData,
                ...nextData,
                organizations: nextData?.organizations?.length ? nextData.organizations : (prevData.organizations ?? []),
                repositories: nextData?.repositories?.length ? nextData.repositories : (prevData.repositories ?? []),
                items: mergedItems,
                totalCount: typeof nextData?.totalCount === 'number'
                  ? nextData.totalCount
                  : (!nextHasMore ? mergedItems.length : (prevData.totalCount ?? null)),
                hasMore: nextHasMore,
                nextPage: nextData?.nextPage ?? null,
                truncated: Boolean(prevData.truncated || nextData?.truncated),
              },
            }
          })
        }).catch(error => {
          if (controller.signal.aborted || queryKeyRef.current !== queryKey) return
          loadingMoreRef.current = false
          if (loadMoreControllerRef.current === controller) loadMoreControllerRef.current = null
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error.message || t('loadMorePrsError'))
          setState(previous => ({ ...previous, loadingMore: false, loadMoreError: message }))
        })
      }, [canLoad, state.status, state.data, rpc, account.id, selectedOrganizationId, selectedRepositoryId, prState, searchQuery, t])

      React.useEffect(() => {
        if (!hasMore || loading || loadingMore || loadMoreError) return
        const sentinel = sentinelRef.current
        if (!sentinel) return
        const scrollRoot = sentinel.closest?.(`.${CN}__listScroll`)
          ?? sentinel.closest?.(`.${CN}__page`)
          ?? null
        const useScrollRoot = Boolean(scrollRoot && scrollRoot.scrollHeight > scrollRoot.clientHeight)
        const checkPosition = () => {
          if (loadingMoreRef.current) return
          const rect = sentinel.getBoundingClientRect()
          const activeScrollRoot = scrollRoot && scrollRoot.scrollHeight > scrollRoot.clientHeight ? scrollRoot : null
          const viewportBottom = activeScrollRoot
            ? activeScrollRoot.getBoundingClientRect().bottom
            : (typeof window !== 'undefined' ? window.innerHeight : 0)
          if (rect.top <= viewportBottom + 160) {
            loadMore()
          }
        }

        let observer = null
        if (typeof IntersectionObserver === 'function') {
          observer = new IntersectionObserver((entries) => {
            if (entries.some(entry => entry.isIntersecting)) {
              loadMore()
            }
          }, {
            root: useScrollRoot ? scrollRoot : null,
            rootMargin: '160px 0px',
          })
          observer.observe(sentinel)
        }

        scrollRoot?.addEventListener('scroll', checkPosition, { passive: true })
        if (typeof window !== 'undefined') {
          window.addEventListener('scroll', checkPosition, { passive: true })
        }
        return () => {
          observer?.disconnect()
          scrollRoot?.removeEventListener('scroll', checkPosition)
          if (typeof window !== 'undefined') {
            window.removeEventListener('scroll', checkPosition)
          }
        }
      }, [hasMore, loading, loadingMore, loadMoreError, loadMore])

      const finalizePrWorkspaceAndPrompt = React.useCallback(async ({
        controller, pr, detail = null, baseDir, results, workspaceId, sendPrompt, promptText, modelSelection = null,
      }) => {
        const ref = detail || pr || {}
        const sessionTitle = dispatchSessionTitle({
          serialNumber: ref.serialNumber || pr?.serialNumber || '',
          title: ref.title || pr?.title || '',
          id: pr?.id || '',
        })
        const env = { sessionRemote, uiWorkspace, canLaunchSkillSession, t }
        const target = { workspaceId, sendPrompt, promptText, modelSelection, sessionTitle }
        const baseModal = { pr, baseDir, results }
        const idleModal = { status: 'idle', pr: null, baseDir: '', results: [], error: '' }
        setCloneState({
          ...baseModal,
          status: supportsConnectWorkspaceHandoff(env, target) ? 'starting-agent' : 'opening-workspace',
          workspaceId, promptDraft: promptText, error: '',
        })
        await finalizeWorkspaceHandoff({
          env, target,
          callbacks: createHandoffCallbacks({
            t, controller, cloneControllerRef, handingOffRef, setCloneState, baseModal, idleModal,
          }),
        })
      }, [canLaunchSkillSession, sessionRemote, uiWorkspace, t])

      const startHandlePr = React.useCallback((pr) => {
        if (!canLoad || !pr?.id) return
        const orgId = pr.organizationId || data?.selectedOrganizationId || selectedOrganizationId
        const repoId = pr.repositoryId || pr.repositoryName || ''
        const promptConfig = normalizeAutoPromptConfig(autoPrompt)
        const canOpenWorkspaceEnv = Boolean(
          workspaces
          && typeof workspaces.create === 'function'
          && uiWorkspace
          && typeof uiWorkspace.openWorkspace === 'function',
        )
        cloneControllerRef.current?.abort()
        const controller = new AbortController()
        cloneControllerRef.current = controller
        setSessionModel(null)
        if (!repoId) {
          setCloneState({
            status: 'empty',
            pr,
            detail: null,
            prActionMode: 'review',
            workflowId: '',
            workflowStatus: '待派发',
            promptSourcePath: '',
            baseDir: '',
            results: [],
            workspaceId: '',
            promptDraft: '',
            error: '',
            submitting: false,
          })
          return
        }

        // Confirm-first mode: fetch PR detail and render from live truth-source BEFORE
        // preparing any worktree so the owner can choose review vs modify mode safely.
        if (promptConfig.enabled && promptConfig.confirmBeforeSend && canLaunchSkillSession && canOpenWorkspaceEnv) {
          setCloneState({
            status: 'preparing-prompt',
            pr,
            detail: null,
            prActionMode: 'review',
            workflowId: '',
            workflowStatus: '待派发',
            promptSourcePath: '',
            baseDir: '',
            results: [],
            workspaceId: '',
            promptDraft: '',
            error: '',
            submitting: false,
          })
          void (async () => {
            const detail = await callRpc(rpc, 'prDetail', {
              accountId: account.id,
              organizationId: orgId,
              pullRequestId: pr.id,
            }, controller.signal).catch(() => null)
            if (controller.signal.aborted) return
            try {
              const rendered = await callRpc(rpc, 'renderPrompt', {
                accountId: account.id,
                platform: account.platform,
                kind: 'pr-handle',
                variant: 'dsh',
                mode: 'pr-review',
                prActionMode: 'review',
                baseBranch: detail?.targetBranch || pr.targetBranch || '',
                worktreeBranch: detail?.sourceBranch || pr.sourceBranch || '',
                pr,
                detail,
                autoPrompt: promptConfig,
                validateGate: false,
              }, controller.signal)
              if (controller.signal.aborted) return
              if (cloneControllerRef.current === controller) cloneControllerRef.current = null
              setCloneState({
                status: 'confirm-prompt',
                pr,
                detail,
                prActionMode: 'review',
                workflowId: rendered?.workflowId || '',
                workflowStatus: rendered?.status || '待派发',
                promptSourcePath: rendered?.sourcePath || '',
                baseDir: '',
                results: [],
                workspaceId: '',
                promptDraft: rendered?.rendered || rendered?.prompt || '',
                error: '',
                submitting: false,
              })
            } catch (renderError) {
              if (controller.signal.aborted) return
              if (cloneControllerRef.current === controller) cloneControllerRef.current = null
              const message = renderError?.code === 'host-not-loaded'
                ? t('hostNotLoaded')
                : (renderError?.message || t('workflowPromptSourceError'))
              setCloneState({
                status: 'error',
                pr,
                detail,
                prActionMode: 'review',
                workflowId: '',
                workflowStatus: '已阻塞',
                promptSourcePath: '',
                baseDir: '',
                results: [],
                workspaceId: '',
                promptDraft: '',
                error: message,
                submitting: false,
              })
            }
          })()
          return
        }

        setCloneState({
          status: 'loading',
          pr,
          detail: null,
          prActionMode: 'review',
          workflowId: '',
          workflowStatus: '待派发',
          promptSourcePath: '',
          baseDir: '',
          results: [],
          workspaceId: '',
          promptDraft: '',
          error: '',
          submitting: false,
        })
        let workflowId = ''
        void (async () => {
          const detail = await callRpc(rpc, 'prDetail', {
            accountId: account.id,
            organizationId: orgId,
            pullRequestId: pr.id,
          }, controller.signal).catch(() => null)
          if (controller.signal.aborted) return
          const prBranch = detail?.sourceBranch || pr.sourceBranch || ''
          const targetBranch = detail?.targetBranch || pr.targetBranch || ''
          let promptText = ''
          let promptSourcePath = ''
          if (promptConfig.enabled) {
            const rendered = await callRpc(rpc, 'renderPrompt', {
              accountId: account.id,
              platform: account.platform,
              kind: 'pr-handle',
                variant: 'dsh',
              mode: 'pr-review',
              prActionMode: 'review',
              baseBranch: targetBranch,
              worktreeBranch: prBranch,
              pr,
              detail,
              autoPrompt: promptConfig,
              validateGate: false,
            }, controller.signal)
            if (controller.signal.aborted) return
            promptText = String(rendered?.rendered || rendered?.prompt || '').trim()
            workflowId = rendered?.workflowId || ''
            promptSourcePath = rendered?.sourcePath || ''
            const prPreStatus = resolvePreDispatchStatus(rendered?.status)
            await callRpc(rpc, 'saveWorkflowOrder', {
              order: {
                workflowId,
                mode: 'pr-review',
                status: prPreStatus,
                baseBranch: targetBranch || 'origin/master',
                target: {
                  kind: 'pr',
                  platform: account.platform,
                  id: pr.id,
                  serialNumber: pr.serialNumber || '',
                  title: detail?.title || pr.title || '',
                  url: detail?.webUrl || pr.webUrl || '',
                },
                workspace: { branch: prBranch },
                prompt: {
                  kind: 'pr-handle',
                  rendered: promptText,
                  sourcePath: promptSourcePath,
                  confirmedAt: new Date().toISOString(),
                },
              },
              transitionReason: 'PR 处理派工单落盘',
            }, controller.signal)
            if (controller.signal.aborted) return
          }

          const result = await callRpc(rpc, 'cloneRepo', {
            accountId: account.id,
            organizationId: orgId,
            repositoryId: repoId,
            branch: prBranch,
            prActionMode: 'review',
            ...(workflowId ? { workflowId } : {}),
          }, controller.signal)
          if (controller.signal.aborted) return
          const results = Array.isArray(result?.results) ? result.results : []
          if (result?.empty || results.length === 0) {
            if (cloneControllerRef.current === controller) cloneControllerRef.current = null
            setCloneState({
              status: 'empty',
              pr,
              detail,
              prActionMode: 'review',
              workflowId,
              workflowStatus: '待派发',
              promptSourcePath,
              baseDir: result?.baseDir || '',
              results: [],
              workspaceId: '',
              promptDraft: '',
              error: '',
              submitting: false,
            })
            return
          }

          const readyRepos = results.filter(
            item => (item.status === 'cloned' || item.status === 'exists') && item.targetDir,
          )
          const hasFailure = results.some(item => item.status === 'failed')
          const canOpenWorkspace = Boolean(!hasFailure && readyRepos.length > 0 && canOpenWorkspaceEnv)

          if (canOpenWorkspace) {
            setCloneState({
              status: 'opening-workspace',
              pr,
              detail,
              prActionMode: 'review',
              workflowId,
              workflowStatus: '待派发',
              promptSourcePath,
              baseDir: result?.baseDir || '',
              results,
              workspaceId: '',
              promptDraft: promptText,
              error: '',
              submitting: false,
            })
            try {
              const primaryWorkspace = await openSharedSessionWorkspace(
                workspaces, result?.baseDir, readyRepos[0]?.targetDir, controller.signal,
              )
              if (controller.signal.aborted) return
              const shouldAutoPrompt = Boolean(primaryWorkspace?.workspaceId && promptConfig.enabled && promptText)
              if (shouldAutoPrompt && workflowId) {
                await callRpc(rpc, 'saveWorkflowOrder', {
                  order: {
                    workflowId,
                    mode: 'pr-review',
                    status: '待质量评审',
                    baseBranch: targetBranch || 'origin/master',
                    workspace: { path: readyRepos[0]?.targetDir || '', branch: readyRepos[0]?.branch || prBranch },
                    prompt: {
                      kind: 'pr-handle',
                      rendered: promptText,
                      sourcePath: promptSourcePath,
                      confirmedAt: new Date().toISOString(),
                    },
                  },
                  transitionReason: 'PR 纯评审会话已启动',
                }, controller.signal).catch(() => null)
              }
              await finalizePrWorkspaceAndPrompt({
                controller,
                pr,
                detail,
                baseDir: result?.baseDir || '',
                results,
                workspaceId: primaryWorkspace?.workspaceId || '',
                sendPrompt: shouldAutoPrompt,
                promptText,
                modelSelection: resolveEffectiveModelSelection(
                  modelCatalogState.status === 'ready' ? modelCatalogState.catalog : null,
                  sessionModel,
                ),
              })
              return
            } catch (workspaceError) {
              if (controller.signal.aborted) return
              if (cloneControllerRef.current === controller) cloneControllerRef.current = null
              const detailMsg = workspaceError instanceof Error ? workspaceError.message : String(workspaceError || '')
              await persistExistingWorkflowBlocked(
                rpc,
                workflowId,
                `PR 工作区或会话异常：${detailMsg}`,
              ).catch(() => null)
              setCloneState({
                status: 'done',
                pr,
                detail,
                prActionMode: 'review',
                workflowId,
                workflowStatus: '已阻塞',
                promptSourcePath,
                baseDir: result?.baseDir || '',
                results,
                workspaceId: '',
                promptDraft: '',
                error: `${t('cloneWorkspaceError')} ${detailMsg}`.trim(),
                submitting: false,
              })
              return
            }
          }

          if (cloneControllerRef.current === controller) cloneControllerRef.current = null
          setCloneState({
            status: 'done',
            pr,
            detail,
            prActionMode: 'review',
            workflowId,
            workflowStatus: hasFailure ? '已阻塞' : '待派发',
            promptSourcePath,
            baseDir: result?.baseDir || '',
            results,
            workspaceId: '',
            promptDraft: '',
            error: '',
            submitting: false,
          })
        })().catch(async (error) => {
          if (controller.signal.aborted) return
          if (cloneControllerRef.current === controller) cloneControllerRef.current = null
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error.message || t('repoCloneError'))
          await persistExistingWorkflowBlocked(rpc, workflowId, `PR 环境准备异常：${message}`).catch(() => null)
          setCloneState({
            status: 'error',
            pr,
            detail: null,
            prActionMode: 'review',
            workflowId: '',
            workflowStatus: '已阻塞',
            promptSourcePath: '',
            baseDir: '',
            results: [],
            workspaceId: '',
            promptDraft: '',
            error: message,
            submitting: false,
          })
        })
      }, [canLoad, canLaunchSkillSession, autoPrompt, finalizePrWorkspaceAndPrompt, modelCatalogState, sessionModel, data?.selectedOrganizationId, selectedOrganizationId, rpc, workspaces, uiWorkspace, account.id, account.platform, t])

      const submitConfirmedPrPrompt = React.useCallback((sendPrompt) => {
        if (cloneState.status !== 'confirm-prompt' || cloneState.submitting || !cloneState.pr?.id) return
        const submission = buildPrConfirmSubmission({
          cloneState,
          data,
          selectedOrganizationId,
          account,
          modelCatalogState,
          sessionModel,
        })
        const promptText = sendPrompt ? submission.finalDraft : ''
        cloneControllerRef.current?.abort()
        const controller = new AbortController()
        cloneControllerRef.current = controller

        if (cloneState.workspaceId) {
          resumeConfirmedPrWorkspacePrompt({ finalizePrWorkspaceAndPrompt, controller, cloneState, submission, sendPrompt, promptText })
          return
        }

        setCloneState(previous => (previous.status === 'confirm-prompt'
          ? { ...previous, submitting: true, error: '' }
          : previous))

        const progress = { workflowId: submission.workflowId }
        void runConfirmedPrSubmission({
          rpc,
          t,
          workspaces,
          finalizePrWorkspaceAndPrompt,
          controller,
          cloneControllerRef,
          setCloneState,
          submission,
          sendPrompt,
          promptText,
          progress,
        }).catch(error => showConfirmedPrSubmissionFailure({
          rpc,
          t,
          controller,
          cloneControllerRef,
          setCloneState,
          persistedWorkflowId: progress.workflowId,
          error,
        }))
      }, [cloneState, finalizePrWorkspaceAndPrompt, modelCatalogState, sessionModel, data?.selectedOrganizationId, selectedOrganizationId, rpc, workspaces, account.id, account.platform, t])

      const confirmSendPrPrompt = React.useCallback(() => {
        submitConfirmedPrPrompt(true)
      }, [submitConfirmedPrPrompt])

      const skipSendPrPrompt = React.useCallback(() => {
        submitConfirmedPrPrompt(false)
      }, [submitConfirmedPrPrompt])

      const updatePrActionMode = React.useCallback((nextMode) => {
        const normalized = nextMode === 'modify' ? 'modify' : 'review'
        if (cloneState.status !== 'confirm-prompt' || cloneState.submitting) return
        const snapshot = { ...cloneState, prActionMode: normalized, error: '' }
        setCloneState(snapshot)
        if (!snapshot.pr || !rpc) return
        const promptConfig = normalizeAutoPromptConfig(autoPrompt)
        const pr = snapshot.pr
        const detail = snapshot.detail || null
        void callRpc(rpc, 'renderPrompt', {
          accountId: account.id,
          platform: account.platform,
          kind: 'pr-handle',
                variant: 'dsh',
          mode: normalized === 'modify' ? 'pr-modify' : 'pr-review',
          prActionMode: normalized,
          baseBranch: detail?.targetBranch || pr.targetBranch || '',
          worktreeBranch: detail?.sourceBranch || pr.sourceBranch || '',
          pr,
          detail,
          autoPrompt: promptConfig,
          ...(snapshot.workflowId ? { workflowId: snapshot.workflowId } : {}),
          validateGate: false,
        }).then((rendered) => {
          setCloneState(previous => (previous.status === 'confirm-prompt' && !previous.submitting && previous.prActionMode === normalized
            ? {
                ...previous,
                promptDraft: rendered?.rendered || rendered?.prompt || previous.promptDraft,
                workflowId: rendered?.workflowId || previous.workflowId,
                promptSourcePath: rendered?.sourcePath || previous.promptSourcePath,
              }
            : previous))
        }).catch((err) => {
          setCloneState(previous => (previous.status === 'confirm-prompt' && !previous.submitting
            ? { ...previous, error: err?.message || t('workflowPromptSourceError') }
            : previous))
        })
      }, [cloneState, rpc, autoPrompt, account.id, account.platform, t])

      const updatePrPromptDraft = React.useCallback((nextText) => {
        setCloneState(previous => (previous.status === 'confirm-prompt' && !previous.submitting
          ? { ...previous, promptDraft: nextText }
          : previous))
      }, [])

      const closeCloneModal = React.useCallback(() => {
        handingOffRef.current = false
        cloneControllerRef.current?.abort()
        cloneControllerRef.current = null
        setSessionModel(null)
        setCloneState({
          status: 'idle',
          pr: null,
          detail: null,
          prActionMode: 'review',
          workflowId: '',
          workflowStatus: '待派发',
          promptSourcePath: '',
          baseDir: '',
          results: [],
          workspaceId: '',
          promptDraft: '',
          error: '',
          submitting: false,
        })
      }, [])

      React.useEffect(() => () => {
        if (!handingOffRef.current) {
          cloneControllerRef.current?.abort()
        }
        cloneControllerRef.current = null
      }, [])

      if (!isSupportedPlatform) {
        return h('section', { className: `${CN}__issues` },
          accountTools && h('div', { className: `${CN}__issueToolbar` },
            h('div', { className: `${CN}__issueToolbarLeft` }, accountTools),
          ),
          h('div', { className: `${CN}__issueUnsupported` },
            h('h2', null, t('unsupportedPrs')),
            h('p', null, t('unsupportedPrsDescription')),
          ),
        )
      }
      if (!rpc) {
        return h('section', { className: `${CN}__issues` },
          accountTools && h('div', { className: `${CN}__issueToolbar` },
            h('div', { className: `${CN}__issueToolbarLeft` }, accountTools),
          ),
          h('p', { className: `${CN}__error`, role: 'alert' }, t('prUnavailable')),
        )
      }

      const orgOptions = isGitHub
        ? [
            { value: 'all', label: t('allOwners') },
            ...organizations.map(item => ({ value: item.id, label: item.name })),
          ]
        : organizations.map(item => ({ value: item.id, label: item.name }))
      const repoOptions = [
        { value: 'all', label: t('allRepositories') },
        ...repositories.map(item => ({ value: item.id, label: shortRepoName(item.name) })),
      ]
      const stateOptions = [
        { value: 'all', label: t('prStateAll') },
        { value: 'open', label: t('prStateOpen') },
        { value: 'merged', label: t('prStateMerged') },
        { value: 'closed', label: t('prStateClosed') },
      ]
      const summaryText = formatTotalSummary(t, {
        loadedCount: items.length,
        hasMore,
        totalCount: effectiveTotalCount,
        countStatus: 'idle',
        countTruncated: Boolean(data?.truncated),
        unitLabel: t('prCount'),
      })

      return h('section', {
        className: `${CN}__issues`,
        'aria-label': isGitHub ? t('githubPrs') : t('prs'),
        'aria-busy': loading || loadingMore,
      },
      h('div', { className: `${CN}__issueToolbar` },
        h('div', { className: `${CN}__issueToolbarLeft` }, accountTools),
        h('div', { className: `${CN}__issueToolbarRight` },
          data && h(NativeSelect, {
            className: `${CN}__filterSelect`,
            value: selectedOrganizationId,
            options: orgOptions,
            disabled: loading || orgOptions.length === 0 || (isGitHub && organizations.length === 0),
            ariaLabel: isGitHub ? t('owner') : t('organization'),
            placeholder: isGitHub ? t('allOwners') : t('organization'),
            onChange: nextOrg => { setOrganizationId(nextOrg); setRepositoryId('all') },
          }),
          data && h(FilterableSelect, {
            className: `${CN}__filterSelect`,
            value: selectedRepositoryId,
            options: repoOptions,
            disabled: loading || repositories.length === 0,
            ariaLabel: t('repository'),
            placeholder: t('allRepositories'),
            searchPlaceholder: t('repoSearchPlaceholder'),
            emptyText: t('noRepos'),
            onChange: nextRepo => setRepositoryId(nextRepo),
          }),
          h(NativeSelect, {
            className: `${CN}__prStateSelect`,
            value: prState,
            options: stateOptions,
            disabled: loading,
            ariaLabel: t('prState'),
            onChange: nextState => setPrState(nextState),
          }),
          h('input', {
            type: 'search',
            className: `${CN}__searchInput`,
            value: searchInput,
            placeholder: t('prSearchPlaceholder'),
            'aria-label': t('prSearchPlaceholder'),
            onChange: event => setSearchInput(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                setSearchQuery(searchInput.trim())
              }
            },
          }),
          h('button', {
            type: 'button',
            className: `${CN}__button`,
            disabled: loading,
            onClick: () => setReload(value => value + 1),
          }, h(RefreshIcon), loading ? t('refreshing') : t('refresh')),
          account.platform === 'codeup' && h('button', {
            type: 'button', className: `${CN}__button ${CN}__buttonPrimary`,
            'data-action': 'open-create-pr', onClick: () => setCreateOpen(true),
          }, h(PlusIcon), t('prCreateAction')),
        ),
      ),
      loading && h('p', { className: `${CN}__status`, role: 'status' }, isGitHub ? t('githubPrsLoading') : t('prsLoading')),
      state.status === 'error' && h('div', { className: `${CN}__issueError`, role: 'alert' },
        h('p', { className: `${CN}__error` }, state.error),
        h('button', { type: 'button', className: `${CN}__button`, onClick: () => setReload(value => value + 1) }, t('retry')),
      ),
      !isGitHub && data && !loading && organizations.length === 0 && h('p', { className: `${CN}__status` }, t('noOrganizations')),
      data?.truncated && h('p', { className: `${CN}__warning`, role: 'status' }, t('prTruncated')),
      data && !loading && items.length === 0 && (isGitHub || organizations.length > 0) && h('div', { className: `${CN}__issueEmpty` },
        h('h3', null, t('noPrs')),
        h('p', null, isGitHub ? t('noGithubPrsDescription') : t('noPrsDescription')),
      ),
      items.length > 0 && h('div', { className: `${CN}__split` },
        h('div', { className: `${CN}__listPane` },
          h('div', { className: `${CN}__listHeader` },
            h('span', { className: `${CN}__issueSummary` }, summaryText),
          ),
          h('div', { className: `${CN}__listScroll` },
            items.map(pr =>
              h(PullRequestListItem, {
                key: pr.id,
                t,
                pr,
                selected: activePr?.id === pr.id,
                cloning: (cloneState.status === 'preparing-prompt'
                  || cloneState.status === 'loading'
                  || cloneState.status === 'opening-workspace'
                  || cloneState.status === 'starting-agent'
                  || Boolean(cloneState.submitting))
                  && cloneState.pr?.id === pr.id,
                onSelect: () => setSelectedPrId(pr.id),
                onStart: startHandlePr,
              })),
            !loading && hasMore && h('div', {
              ref: sentinelRef, className: `${CN}__loadMoreSentinel`, 'aria-hidden': true,
            }),
            !loading && loadingMore && h('p', {
              className: `${CN}__status ${CN}__loadMoreStatus`, role: 'status',
            }, t('loadingMorePrs')),
            !loading && !loadingMore && loadMoreError && h('div', {
              className: `${CN}__issueError ${CN}__loadMoreError`, role: 'alert',
            },
            h('p', { className: `${CN}__error` }, loadMoreError),
            h('button', { type: 'button', className: `${CN}__button`, onClick: loadMore }, t('retry'))),
            !loading && !loadingMore && !loadMoreError && hasMore && h('div', {
              className: `${CN}__loadMoreRow`,
            }, h('button', { type: 'button', className: `${CN}__button`, onClick: loadMore }, t('loadMore'))),
            !loading && !loadingMore && !loadMoreError && !hasMore && h('p', {
              className: `${CN}__loadMoreEnd`,
            }, t('noMorePrs')),
          ),
        ),
        h('div', { className: `${CN}__detailPane` },
          h(PullRequestDetailPane, {
            t,
            rpc,
            platform: account.platform,
            accountId: account.id,
            organizationId: activePr?.organizationId || data?.selectedOrganizationId || selectedOrganizationId,
            pr: activePr,
          }),
        ),
      ),
      h(PrStartModal, {
        t,
        platform: account.platform,
        cloneState,
        onClose: closeCloneModal,
        onRetry: () => startHandlePr(cloneState.pr),
        onPromptDraftChange: updatePrPromptDraft,
        onPrActionModeChange: updatePrActionMode,
        onConfirmSend: confirmSendPrPrompt,
        onSkipSend: skipSendPrPrompt,
        modelCatalogState,
        sessionModel,
        onSessionModelChange: setSessionModel,
      }),
      createOpen && h(CreatePullRequestModal, {
        t, rpc, accountId: account.id, organizationId: selectedOrganizationId || data?.selectedOrganizationId || '',
        repos: repositories,
        onClose: () => setCreateOpen(false),
        onCreated: (result) => {
          setCreateOpen(false)
          setSelectedPrId(null)
          const repoId = String(result?.repositoryId || '').trim()
          if (repoId) setRepositoryId(repoId)
          setReload(value => value + 1)
        },
      }),
      )
    }
    // Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
    // no imports/exports here; shared helpers come from sibling fragments.

    function codeupOAuthErrorMessage(error, fallback) {
      return error && typeof error.message === 'string' && error.message ? error.message : fallback
    }

    function CodeupOAuthPanel({ t, rpc, form, account, onCompleted }) {
      const existingId = account && account.id ? account.id : ''
      const [phase, setPhase] = React.useState('idle')
      const [authorizeUrl, setAuthorizeUrl] = React.useState('')
      const [error, setError] = React.useState('')
      const [connected, setConnected] = React.useState(false)
      const [profile, setProfile] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const runRef = React.useRef(0)
      const popupRef = React.useRef(null)
      const aliveRef = React.useRef(true)
      const newAccountIdRef = React.useRef('')

      React.useEffect(() => {
        aliveRef.current = true
        return () => {
          aliveRef.current = false
          runRef.current += 1
          const popup = popupRef.current
          popupRef.current = null
          if (popup && !popup.closed) popup.close()
        }
      }, [])

      React.useEffect(() => {
        if (!existingId) return undefined
        let cancelled = false
        void callRpc(rpc, 'codeupOAuthStatus', { accountId: existingId }).then((status) => {
          if (cancelled || !aliveRef.current) return
          setConnected(Boolean(status?.connected))
          setProfile(status?.profile || null)
        }).catch(() => {})
        return () => { cancelled = true }
      }, [existingId, rpc])

      const closePopup = () => {
        const popup = popupRef.current
        popupRef.current = null
        if (popup && !popup.closed) popup.close()
      }

      const finishAuthorized = async (accountId, runId, status) => {
        if (runRef.current !== runId || !aliveRef.current) return
        const nextProfile = status.profile || null
        setProfile(nextProfile)
        setConnected(true)
        setAuthorizeUrl('')
        if (!existingId) {
          const rawName = String(nextProfile?.username || nextProfile?.name || '').trim()
          const username = (rawName || t('codeupOAuthDefaultUser')).slice(0, 100)
          const latest = form.getSnapshot()
          const current = latest.value?.accounts ?? []
          const duplicate = current.some(item => item.id !== accountId
            && item.platform === 'codeup'
            && String(item.username || '').toLowerCase() === username.toLowerCase())
          if (duplicate) {
            try { await callRpc(rpc, 'codeupOAuthLogout', { accountId }) } catch {}
            if (runRef.current === runId) {
              setConnected(false)
              setBusy(false)
              setPhase('error')
              setError(t('duplicate'))
            }
            return
          }
          let accepted = false
          try {
            accepted = await form.mutate([
              { op: 'set', path: ['accounts'], value: [...current, { id: accountId, platform: 'codeup', username }] },
              { op: 'set', path: ['selectedAccountId'], value: accountId },
            ], latest.revision)
          } catch (_error) { accepted = false }
          if (!accepted) {
            setBusy(false)
            setPhase('error')
            setError(t('accountSaveError'))
            return
          }
        }
        setBusy(false)
        setPhase('connected')
        if (typeof onCompleted === 'function') onCompleted()
      }

      const pollOAuth = async (accountId, started, runId) => {
        const deadline = Number(started?.expiresAt) || (Date.now() + 310000)
        let failures = 0
        while (Date.now() < deadline) {
          await new Promise(resolve => setTimeout(resolve, 800))
          if (runRef.current !== runId || !aliveRef.current) return
          let status
          try {
            status = await callRpc(rpc, 'codeupOAuthStatus', { accountId })
            failures = 0
          } catch (_error) {
            failures += 1
            if (failures >= 3) {
              setBusy(false)
              setPhase('error')
              setError(t('codeupOAuthStatusError'))
              return
            }
            continue
          }
          const attempt = status?.attempt
          if (!attempt || attempt.id !== started.attemptId) continue
          if (attempt.state === 'failed') {
            setBusy(false)
            setPhase('error')
            setError(attempt.error || t('codeupOAuthFailed'))
            return
          }
          if (attempt.state === 'cancelled') {
            setBusy(false)
            setPhase('idle')
            setAuthorizeUrl('')
            return
          }
          if (attempt.state === 'authorized') {
            await finishAuthorized(accountId, runId, status)
            return
          }
        }
        if (runRef.current === runId) {
          setBusy(false)
          setPhase('error')
          setError(t('codeupOAuthTimeout'))
        }
      }

      const startOAuth = () => {
        if (busy || phase === 'pending' || phase === 'starting') return
        if (!newAccountIdRef.current && !existingId) newAccountIdRef.current = globalThis.crypto.randomUUID()
        const accountId = existingId || newAccountIdRef.current
        const runId = runRef.current + 1
        runRef.current = runId
        let popup = null
        try {
          if (typeof window !== 'undefined' && typeof window.open === 'function') {
            popup = window.open('about:blank', '_blank')
          }
        } catch (_error) { popup = null }
        popupRef.current = popup
        if (popup) { try { popup.opener = null } catch (_error) {} }
        setPhase('starting')
        setError('')
        setAuthorizeUrl('')
        setBusy(true)
        void (async () => {
          try {
            const started = await callRpc(rpc, 'codeupOAuthLogin', { accountId })
            if (runRef.current !== runId || !aliveRef.current) return
            setBusy(false)
            setPhase('pending')
            setAuthorizeUrl(started.authorizeUrl || '')
            if (popup && !popup.closed) {
              try { popup.location.replace(started.authorizeUrl) } catch (_error) { closePopup() }
            }
            await pollOAuth(accountId, started, runId)
          } catch (_error) {
            closePopup()
            if (runRef.current !== runId || !aliveRef.current) return
            setBusy(false)
            setPhase('error')
            setError(codeupOAuthErrorMessage(_error, t('codeupOAuthFailed')))
          }
        })()
      }

      const cancelOAuth = () => {
        const accountId = existingId || newAccountIdRef.current
        runRef.current += 1
        closePopup()
        setBusy(false)
        setPhase('idle')
        setAuthorizeUrl('')
        setError('')
        if (accountId) void callRpc(rpc, 'codeupOAuthCancel', { accountId }).catch(() => {})
      }

      const logoutOAuth = () => {
        if (!existingId || busy) return
        setBusy(true)
        setError('')
        void (async () => {
          try {
            await callRpc(rpc, 'codeupOAuthLogout', { accountId: existingId })
            if (!aliveRef.current) return
            setConnected(false)
            setProfile(null)
          } catch (_error) {
            if (aliveRef.current) setError(codeupOAuthErrorMessage(_error, t('codeupOAuthLogoutError')))
          } finally {
            if (aliveRef.current) setBusy(false)
          }
        })()
      }

      const pending = phase === 'pending' || phase === 'starting'
      return h('div', { className: `${CN}__oauthPanel` },
        h('p', { className: `${CN}__oauthTitle` }, t('codeupOAuthTitle')),
        h('p', { className: `${CN}__hint` }, t('codeupOAuthDescription')),
        connected && h('p', { className: `${CN}__oauthConnected`, role: 'status' },
          t('codeupOAuthConnected') + (profile?.username ? ` · ${profile.username}` : '')),
        existingId && !connected && phase !== 'pending' && h('p', { className: `${CN}__hint` }, t('codeupOAuthNotConnected')),
        phase === 'starting' && h('p', { className: `${CN}__hint` }, t('codeupOAuthStarting')),
        phase === 'pending' && h('div', { className: `${CN}__oauthPending` },
          h('p', { className: `${CN}__hint` }, t('codeupOAuthPending')),
          authorizeUrl && h('a', {
            href: authorizeUrl, target: '_blank', rel: 'noopener noreferrer',
            className: `${CN}__oauthLink`, 'data-action': 'codeup-oauth-open',
          }, t('codeupOAuthOpenPage'))),
        error && h('p', { className: `${CN}__error`, role: 'alert' }, error),
        h('div', { className: `${CN}__oauthActions` },
          !pending && h('button', {
            type: 'button',
            className: `${CN}__button${connected ? '' : ` ${CN}__buttonPrimary`}`,
            'data-action': 'codeup-oauth-login',
            disabled: busy,
            onClick: startOAuth,
          }, busy ? t('codeupOAuthStarting') : (existingId ? t('codeupOAuthReauthorize') : t('codeupOAuthLogin'))),
          phase === 'pending' && h('button', {
            type: 'button', className: `${CN}__button`, 'data-action': 'codeup-oauth-cancel',
            onClick: cancelOAuth,
          }, t('codeupOAuthCancel')),
          existingId && connected && !pending && h('button', {
            type: 'button', className: `${CN}__button`, 'data-action': 'codeup-oauth-logout',
            disabled: busy, onClick: logoutOAuth,
          }, busy ? t('codeupOAuthLoggingOut') : t('codeupOAuthLogout'))),
      )
    }

    function AccountFormFields({
      t, formId, busy, error, mode, platform, setPlatform,
      username, setUsername, token, setToken, onSubmit,
      rpc, form, account, onOAuthCompleted,
    }) {
      const editing = mode === 'edit'
      const platformOptions = PLATFORMS.map(item => ({ value: item.id, label: item.name }))
      return h('form', {
        id: formId,
        className: `${CN}__modalForm`,
        onSubmit,
        'aria-label': editing ? t('editFormTitle') : t('formTitle'),
      },
      error && h('p', { className: `${CN}__error`, role: 'alert' }, t(error)),
      h('fieldset', { className: `${CN}__fields`, disabled: busy },
        h('div', { className: `${CN}__field` },
          h('label', { htmlFor: `${formId}-platform` }, t('platform')),
          h(NativeSelect, {
            id: `${formId}-platform`,
            className: `${CN}__formSelect`,
            value: platform,
            options: platformOptions,
            disabled: busy,
            ariaLabel: t('platform'),
            onChange: setPlatform,
          }),
        ),
        platform === 'codeup' && h('div', { className: `${CN}__oauthSection` },
          h(CodeupOAuthPanel, { t, rpc, form, account: account || null, onCompleted: onOAuthCompleted }),
          h('p', { className: `${CN}__oauthDivider` }, t('codeupOAuthManualDivider')),
        ),
        h('div', { className: `${CN}__field` },
          h('label', { htmlFor: `${formId}-username` }, t('username')),
          h('input', {
            id: `${formId}-username`, type: 'text', value: username, required: true,
            maxLength: 100, autoComplete: 'off', placeholder: t('usernamePlaceholder'),
            onChange: event => setUsername(event.target.value),
          }),
        ),
        h('div', { className: `${CN}__field` },
          h('label', { htmlFor: `${formId}-token` }, t('token')),
          h('input', {
            id: `${formId}-token`, type: 'password', value: token, required: !editing,
            maxLength: 4096, autoComplete: 'off', spellCheck: false,
            placeholder: t('tokenPlaceholder'), onChange: event => setToken(event.target.value),
          }),
          h('p', { className: `${CN}__hint` }, editing ? t('editTokenHint') : t('tokenHint')),
        ),
      ))
    }

    function AccountListContent({
      t, accounts, selectedId, deletingId, busy, canWrite, error,
      onEdit, onRequestDelete, onCancelDelete, onConfirmDelete,
    }) {
      return h('div', { className: `${CN}__accountListWrap` },
        error && h('p', { className: `${CN}__error`, role: 'alert' }, t(error)),
        accounts.length === 0
          ? h('p', { className: `${CN}__status` }, t('accountListEmpty'))
          : h('ul', { className: `${CN}__accountList` }, accounts.map(account => {
              const isCurrent = account.id === selectedId
              const isConfirming = deletingId === account.id
              return h('li', { key: account.id, className: `${CN}__accountRow` },
                h('div', { className: `${CN}__accountRowMain` },
                  h('div', { className: `${CN}__accountRowInfo` },
                    h('span', { className: `${CN}__platformTag` }, platformName(account.platform)),
                    h('span', { className: `${CN}__accountRowName` }, account.username),
                    isCurrent && h('span', { className: `${CN}__currentTag` }, t('currentAccount')),
                  ),
                  !isConfirming && h('div', { className: `${CN}__accountRowActions` },
                    h('button', {
                      type: 'button',
                      className: `${CN}__button ${CN}__buttonSm`,
                      disabled: busy || !canWrite,
                      onClick: () => onEdit(account),
                    }, h(EditIcon), t('edit')),
                    h('button', {
                      type: 'button',
                      className: `${CN}__button ${CN}__buttonSm ${CN}__buttonDangerGhost`,
                      disabled: busy || !canWrite,
                      onClick: () => onRequestDelete(account.id),
                    }, h(TrashIcon), t('delete')),
                  ),
                ),
                isConfirming && h('div', {
                  className: `${CN}__rowConfirm`,
                  role: 'alertdialog',
                  'aria-label': t('confirmDeleteTitle'),
                },
                h('div', { className: `${CN}__confirmText` },
                  h('strong', null, `${t('confirmDeleteTitle')}：${platformName(account.platform)} · ${account.username}`),
                  h('p', null, t('confirmDeleteDescription'))),
                h('div', { className: `${CN}__formActions` },
                  h('button', {
                    type: 'button', className: `${CN}__button ${CN}__buttonSm`, disabled: busy,
                    onClick: onCancelDelete,
                  }, t('cancel')),
                  h('button', {
                    type: 'button', className: `${CN}__button ${CN}__buttonSm ${CN}__buttonDanger`, disabled: busy,
                    onClick: () => onConfirmDelete(account),
                  }, t('confirmDeleteAction')))),
              )
            })),
      )
    }

    function PromptSettingsModal({ t, rpc, open, initialConfig, canWrite, onClose, onSave }) {
      const normalized = normalizeAutoPromptConfig(initialConfig)
      const [enabled, setEnabled] = React.useState(normalized.enabled)
      const [confirmBeforeSend, setConfirmBeforeSend] = React.useState(normalized.confirmBeforeSend)
      const [activeTab, setActiveTab] = React.useState('taskStart')
      const [taskStart, setTaskStart] = React.useState(normalized.taskStart)
      const [taskContinue, setTaskContinue] = React.useState(normalized.taskContinue)
      const [prHandle, setPrHandle] = React.useState(normalized.prHandle)
      const [saving, setSaving] = React.useState(false)
      const [saveError, setSaveError] = React.useState('')
      const [sourceState, setSourceState] = React.useState({
        status: 'loading',
        templates: null,
        sourcePath: '',
        error: '',
      })

      React.useEffect(() => {
        if (!open) return undefined
        if (!rpc) {
          setSourceState({
            status: 'error',
            templates: null,
            sourcePath: '',
            error: t('workflowPromptSourceError'),
          })
          return undefined
        }
        const controller = new AbortController()
        setSourceState({ status: 'loading', templates: null, sourcePath: '', error: '' })
        void callRpc(rpc, 'promptTemplates', {}, controller.signal).then((data) => {
          if (controller.signal.aborted) return
          const templates = {
            taskStart: typeof data?.taskStart === 'string' ? data.taskStart : '',
            taskContinue: typeof data?.taskContinue === 'string' ? data.taskContinue : '',
            prHandle: typeof data?.prHandle === 'string' ? data.prHandle : '',
          }
          setSourceState({
            status: 'ready',
            templates,
            sourcePath: data?.sourcePath || '',
            error: '',
          })
          setTaskStart(prev => (prev ? prev : templates.taskStart))
          setTaskContinue(prev => (prev ? prev : templates.taskContinue))
          setPrHandle(prev => (prev ? prev : templates.prHandle))
        }).catch((error) => {
          if (controller.signal.aborted) return
          const message = error?.code === 'host-not-loaded'
            ? t('hostNotLoaded')
            : (error?.message || t('workflowPromptSourceError'))
          setSourceState({
            status: 'error',
            templates: null,
            sourcePath: '',
            error: message,
          })
        })
        return () => { controller.abort() }
      }, [open, rpc, t])

      if (!open) return null

      const sourceDefaults = sourceState.status === 'ready' ? sourceState.templates : null
      const tabs = [
        { id: 'taskStart', label: t('promptSettingsTabTaskStart'), defaultValue: sourceDefaults?.taskStart || '', vars: TASK_PROMPT_VARS },
        { id: 'taskContinue', label: t('promptSettingsTabTaskContinue'), defaultValue: sourceDefaults?.taskContinue || '', vars: TASK_PROMPT_VARS },
        { id: 'prHandle', label: t('promptSettingsTabPrHandle'), defaultValue: sourceDefaults?.prHandle || '', vars: PR_PROMPT_VARS },
      ]
      const currentTab = tabs.find(item => item.id === activeTab) || tabs[0]
      const currentValue = activeTab === 'taskContinue'
        ? taskContinue
        : activeTab === 'prHandle'
          ? prHandle
          : taskStart
      const setCurrentValue = (next) => {
        if (activeTab === 'taskContinue') setTaskContinue(next)
        else if (activeTab === 'prHandle') setPrHandle(next)
        else setTaskStart(next)
      }
      const insertVar = (varName) => {
        const token = `{{${varName}}}`
        setCurrentValue(currentValue ? `${currentValue}${currentValue.endsWith('\n') || currentValue.endsWith(' ') ? '' : ' '}${token}` : token)
      }
      const resetCurrent = () => {
        if (!sourceDefaults) return
        setCurrentValue(currentTab.defaultValue)
      }
      const handleSave = () => {
        if (saving || !canWrite) return
        setSaving(true)
        setSaveError('')
        const nextConfig = {
          enabled: Boolean(enabled),
          confirmBeforeSend: Boolean(confirmBeforeSend),
          taskStart: sourceDefaults && taskStart.trim() === sourceDefaults.taskStart.trim() ? '' : taskStart,
          taskContinue: sourceDefaults && taskContinue.trim() === sourceDefaults.taskContinue.trim() ? '' : taskContinue,
          prHandle: sourceDefaults && prHandle.trim() === sourceDefaults.prHandle.trim() ? '' : prHandle,
        }
        void Promise.resolve(onSave(nextConfig)).then((saved) => {
          if (saved) {
            onClose()
          } else {
            setSaveError(t('promptSettingsSaveError'))
          }
        }).catch(() => {
          setSaveError(t('promptSettingsSaveError'))
        }).finally(() => {
          setSaving(false)
        })
      }

      const footer = [
        h('button', {
          key: 'reset',
          type: 'button',
          className: `${CN}__button`,
          'data-action': 'reset-prompt-template',
          disabled: saving || !canWrite || sourceState.status !== 'ready',
          onClick: resetCurrent,
        }, t('promptSettingsReset')),
        h('button', {
          key: 'cancel',
          type: 'button',
          className: `${CN}__button`,
          disabled: saving,
          onClick: onClose,
        }, t('cancel')),
        h('button', {
          key: 'save',
          type: 'button',
          className: `${CN}__button ${CN}__buttonPrimary`,
          'data-action': 'save-prompt-settings',
          disabled: saving || !canWrite,
          onClick: handleSave,
        }, t('promptSettingsSave')),
      ]

      return h(DialogModal, {
        open: true,
        className: `${CN}__promptModal`,
        title: t('promptSettingsTitle'),
        closeLabel: t('close'),
        onClose: saving ? () => {} : onClose,
        footer,
      },
      h('div', { className: `${CN}__promptSettingsBody` },
        !canWrite && h('p', { className: `${CN}__warning`, role: 'note' }, t('promptSettingsReadonly')),
        sourceState.status === 'loading' && h('p', { className: `${CN}__status`, role: 'status' }, t('workflowPromptLoading')),
        sourceState.status === 'error' && h('p', { className: `${CN}__error`, role: 'alert', 'data-role': 'prompt-source-error' }, sourceState.error),
        sourceState.status === 'ready' && sourceState.sourcePath && h('p', { className: `${CN}__hint`, 'data-role': 'prompt-source-path' }, `模板真源：${sourceState.sourcePath}`),
        h('p', { className: `${CN}__hint`, 'data-role': 'prompt-custom-boundary-note' }, t('workflowPromptCustomNote')),
        saveError && h('p', { className: `${CN}__error`, role: 'alert' }, saveError),
        h('div', { className: `${CN}__promptToggleGroup` },
          h('label', { className: `${CN}__checkboxRow` },
            h('input', {
              type: 'checkbox',
              checked: enabled,
              disabled: saving || !canWrite,
              onChange: event => setEnabled(Boolean(event.target.checked)),
            }),
            h('span', null, t('promptSettingsEnabled')),
          ),
          h('label', { className: `${CN}__checkboxRow` },
            h('input', {
              type: 'checkbox',
              checked: confirmBeforeSend,
              disabled: saving || !canWrite || !enabled,
              onChange: event => setConfirmBeforeSend(Boolean(event.target.checked)),
            }),
            h('span', null, t('promptSettingsConfirm')),
          ),
        ),
        h('div', { className: `${CN}__promptTabs`, role: 'tablist', 'aria-label': t('promptSettingsTitle') },
          tabs.map(tab => h('button', {
            key: tab.id,
            type: 'button',
            role: 'tab',
            'aria-selected': activeTab === tab.id,
            'data-prompt-tab': tab.id,
            className: `${CN}__promptTab${activeTab === tab.id ? ' is-active' : ''}`,
            onClick: () => setActiveTab(tab.id),
          }, tab.label)),
        ),
        h('div', { className: `${CN}__promptEditorWrap` },
          h('label', { className: `${CN}__promptEditorLabel` }, t('promptSettingsTemplateLabel')),
          h('textarea', {
            className: `${CN}__promptTextarea`,
            rows: 10,
            value: currentValue,
            disabled: saving || !canWrite || !enabled,
            placeholder: t('promptSettingsTemplatePlaceholder'),
            'aria-label': `${currentTab.label} ${t('promptSettingsTemplateLabel')}`,
            onChange: event => setCurrentValue(event.target.value),
          }),
          h('div', { className: `${CN}__promptVarsWrap` },
            h('span', { className: `${CN}__hint` }, t('promptSettingsVarsHint')),
            h('div', { className: `${CN}__promptVars` }, currentTab.vars.map(varName => h('button', {
              key: varName,
              type: 'button',
              className: `${CN}__promptVarChip`,
              disabled: saving || !canWrite || !enabled,
              onClick: () => insertVar(varName),
            }, `{{${varName}}}`))),
          ),
        ),
      ))
    }

    function GitWorkbenchPage({ t, form, credentials, rpc, workspaces, uiWorkspace, modelsRemote, sessionRemote }) {
      const subscribe = React.useCallback(listener => form.subscribe(listener), [form])
      const getSnapshot = React.useCallback(() => form.getSnapshot(), [form])
      const snapshot = React.useSyncExternalStore(subscribe, getSnapshot)
      const accounts = snapshot.value?.accounts ?? []
      const autoPrompt = normalizeAutoPromptConfig(snapshot.value?.autoPrompt)
      const selected = accounts.find(account => account.id === snapshot.value?.selectedAccountId) ?? accounts[0]
      // modal: { kind: 'closed' | 'add' | 'list' | 'edit' | 'prompts', accountId?: string, returnToList?: boolean }
      const [modal, setModal] = React.useState({ kind: 'closed', accountId: '', returnToList: false })
      const [deletingId, setDeletingId] = React.useState('')
      const [platform, setPlatform] = React.useState('github')
      const [username, setUsername] = React.useState('')
      const [token, setToken] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [selectionBusy, setSelectionBusy] = React.useState(false)
      const [error, setError] = React.useState('')
      const [viewMode, setViewMode] = React.useState('tasks')
      const formId = React.useId()
      const [prRepoFilter, setPrRepoFilter] = React.useState('')
      const canWrite = snapshot.status === 'ready' && snapshot.writable
      const editingAccount = modal.kind === 'edit'
        ? accounts.find(item => item.id === modal.accountId) ?? null
        : null

      const resetFields = () => {
        setToken('')
        setUsername('')
        setPlatform('github')
      }
      const closeModal = () => {
        if (busy) return
        setModal({ kind: 'closed', accountId: '', returnToList: false })
        setDeletingId('')
        setError('')
        resetFields()
      }
      const openAddModal = (returnToList = false) => {
        setError('')
        setDeletingId('')
        resetFields()
        setModal({ kind: 'add', accountId: '', returnToList })
      }
      const openListModal = () => {
        setError('')
        setDeletingId('')
        resetFields()
        setModal({ kind: 'list', accountId: '', returnToList: false })
      }
      const openPromptSettingsModal = () => {
        setError('')
        setDeletingId('')
        setModal({ kind: 'prompts', accountId: '', returnToList: false })
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps -- plain helper, closures read latest snapshot
      const saveAutoPromptConfig = async (nextConfig) => {
        if (typeof form.set === 'function') {
          return Boolean(await form.set('autoPrompt', nextConfig))
        }
        const latest = form.getSnapshot()
        return Boolean(await form.mutate([{ op: 'set', path: ['autoPrompt'], value: nextConfig }], latest.revision))
      }
      const openEditAccount = (account) => {
        if (!account) return
        setError('')
        setDeletingId('')
        setPlatform(account.platform)
        setUsername(account.username)
        setToken('')
        setModal({ kind: 'edit', accountId: account.id, returnToList: true })
      }
      const backToAccountList = () => {
        if (busy) return
        setError('')
        setDeletingId('')
        resetFields()
        setModal({ kind: 'list', accountId: '', returnToList: false })
      }

      const submitAccountForm = (event) => {
        event.preventDefault()
        if (busy) return
        const isEditing = modal.kind === 'edit' && Boolean(editingAccount)
        const cleanUsername = username.trim()
        const cleanToken = token.trim()
        if (!cleanUsername || (!isEditing && !cleanToken)) {
          setError('required')
          return
        }
        const existing = form.getSnapshot().value?.accounts ?? []
        if (existing.some(item => item.id !== editingAccount?.id
          && item.platform === platform
          && item.username.toLowerCase() === cleanUsername.toLowerCase())) {
          setError('duplicate')
          return
        }
        setBusy(true)
        setError('')

        if (isEditing) {
          const target = editingAccount
          void (async () => {
            try {
              const latest = form.getSnapshot()
              const current = latest.value?.accounts ?? []
              const accepted = await form.mutate([
                { op: 'set', path: ['accounts'], value: current.map(item => item.id === target.id
                  ? { ...item, platform, username: cleanUsername }
                  : item) },
              ], latest.revision)
              if (!accepted) {
                setError('editError')
                return
              }
              if (cleanToken) {
                try {
                  const stored = await credentials.set(tokenRef(target.id), cleanToken)
                  if (!stored.ok) {
                    setError('tokenSaveError')
                    return
                  }
                } catch (_error) {
                  setError('tokenSaveError')
                  return
                }
              }
              if (target.platform === 'codeup' && platform !== 'codeup') {
                try { await callRpc(rpc, 'codeupOAuthLogout', { accountId: target.id }) } catch (_error) { /* Best effort. */ }
              }
              resetFields()
              setModal({ kind: 'list', accountId: '', returnToList: false })
            } catch (_error) {
              setError('editError')
            } finally {
              setBusy(false)
            }
          })()
          return
        }

        const accountId = globalThis.crypto.randomUUID()
        const ref = tokenRef(accountId)
        const returnToList = Boolean(modal.returnToList)
        let credentialAttempted = false
        let tokenStored = false
        let completed = false
        void (async () => {
          try {
            credentialAttempted = true
            const stored = await credentials.set(ref, cleanToken)
            if (!stored.ok) {
              setError('tokenSaveError')
              return
            }
            tokenStored = true
            const latest = form.getSnapshot()
            const current = latest.value?.accounts ?? []
            const newAccount = { id: accountId, platform, username: cleanUsername }
            const accepted = await form.mutate([
              { op: 'set', path: ['accounts'], value: [...current, newAccount] },
              { op: 'set', path: ['selectedAccountId'], value: accountId },
            ], latest.revision)
            if (!accepted) {
              setError('accountSaveError')
              return
            }
            completed = true
            resetFields()
            setModal(returnToList
              ? { kind: 'list', accountId: '', returnToList: false }
              : { kind: 'closed', accountId: '', returnToList: false })
          } catch (_error) {
            setError(tokenStored ? 'accountSaveError' : 'tokenSaveError')
          } finally {
            if (!completed && credentialAttempted) {
              try { await credentials.unset(ref) } catch (_error) { /* Best-effort rollback. */ }
            }
            setBusy(false)
          }
        })()
      }

      const confirmDeleteAccount = (target) => {
        if (!target || busy) return
        setBusy(true)
        setError('')
        void (async () => {
          try {
            const latest = form.getSnapshot()
            const current = latest.value?.accounts ?? []
            const remaining = current.filter(item => item.id !== target.id)
            const nextSelected = latest.value?.selectedAccountId === target.id
              ? (remaining[0]?.id ?? '')
              : (latest.value?.selectedAccountId ?? '')
            const accepted = await form.mutate([
              { op: 'set', path: ['accounts'], value: remaining },
              { op: 'set', path: ['selectedAccountId'], value: nextSelected },
            ], latest.revision)
            if (!accepted) {
              setError('deleteError')
              return
            }
            try { await credentials.unset(tokenRef(target.id)) } catch (_error) { /* Best effort. */ }
            if (target.platform === 'codeup') {
              try { await callRpc(rpc, 'codeupOAuthLogout', { accountId: target.id }) } catch (_error) { /* Best effort. */ }
            }
            setDeletingId('')
          } catch (_error) {
            setError('deleteError')
          } finally {
            setBusy(false)
          }
        })()
      }

      const completeOAuthAccount = () => {
        resetFields()
        setError('')
        setDeletingId('')
        const returnToList = modal.kind === 'edit' || modal.returnToList
        setModal(returnToList
          ? { kind: 'list', accountId: '', returnToList: false }
          : { kind: 'closed', accountId: '', returnToList: false })
      }

      const selectAccount = (accountId) => {
        if (selectionBusy || accountId === selected?.id) return
        setSelectionBusy(true)
        setError('')
        void (async () => {
          try {
            if (!await form.set('selectedAccountId', accountId)) setError('selectionSaveError')
          } catch (_error) {
            setError('selectionSaveError')
          } finally {
            setSelectionBusy(false)
          }
        })()
      }

      const accountOptions = accounts.map(account => ({
        value: account.id,
        label: `${platformName(account.platform)} · ${account.username}`,
      }))
      const viewModeOptions = [
        { value: 'tasks', label: t('viewTasks') },
        { value: 'repos', label: t('viewRepos') },
        { value: 'prs', label: t('viewPrs') },
      ]

      const accountTools = accounts.length > 0 && h('div', { className: `${CN}__accountTools` },
        h(NativeSelect, {
          className: `${CN}__accountSelect`,
          value: selected?.id ?? '',
          options: accountOptions,
          disabled: busy || selectionBusy || !canWrite,
          ariaLabel: t('accountSelect'),
          onChange: selectAccount,
        }),
        h(NativeSelect, {
          className: `${CN}__viewModeSelect`,
          value: viewMode,
          options: viewModeOptions,
          disabled: busy || selectionBusy,
          ariaLabel: t('viewModeSelect'),
          onChange: nextMode => {
            const resolved = nextMode === 'repos' || nextMode === 'prs' ? nextMode : 'tasks'
            if (resolved !== 'prs') setPrRepoFilter('')
            setViewMode(resolved)
          },
        }),
        h('button', {
          type: 'button', className: `${CN}__button`,
          disabled: busy || selectionBusy || !canWrite,
          onClick: openListModal,
          'aria-label': t('manageAccounts'),
        }, h(EditIcon), t('manageAccounts')),
        h('button', {
          type: 'button', className: `${CN}__button`,
          disabled: busy || selectionBusy,
          onClick: openPromptSettingsModal,
          'aria-label': t('promptSettings'),
          'data-action': 'open-prompt-settings',
        }, h(MessageIcon), t('promptSettings')),
      )

      const header = h('header', { className: `${CN}__header` },
        h('div', { className: `${CN}__heading` },
          h('h1', null, t('title')),
        ),
      )

      const isPromptModalOpen = modal.kind === 'prompts'
      const isAccountModalOpen = modal.kind !== 'closed' && !isPromptModalOpen
      const modalTitle = modal.kind === 'add'
        ? t('formTitle')
        : modal.kind === 'edit'
          ? t('editFormTitle')
          : t('accountListTitle')

      const modalFooter = modal.kind === 'list'
        ? [
            h('button', {
              key: 'add', type: 'button', className: `${CN}__button`,
              disabled: busy || !canWrite, onClick: () => openAddModal(true),
            }, h(PlusIcon), t('addAccount')),
            h('button', {
              key: 'close', type: 'button', className: `${CN}__button ${CN}__buttonPrimary`,
              disabled: busy, onClick: closeModal,
            }, t('close')),
          ]
        : [
            h('button', {
              key: 'cancel', type: 'button', className: `${CN}__button`, disabled: busy,
              onClick: modal.returnToList ? backToAccountList : closeModal,
            }, modal.returnToList ? t('backToList') : t('cancel')),
            h('button', {
              key: 'submit', type: 'submit', form: formId,
              className: `${CN}__button ${CN}__buttonPrimary`, disabled: busy,
            }, modal.kind === 'edit' ? t('saveChanges') : t('save')),
          ]

      return h('section', { className: `${CN}__page`, 'aria-label': t('title') },
        h('style', null, CSS),
        h('div', { className: `${CN}__content` },
          header,
          snapshot.status === 'loading' && h('p', { className: `${CN}__status`, role: 'status' }, t('loading')),
          snapshot.status === 'unavailable' && h('p', { className: `${CN}__status`, role: 'alert' }, t('unavailable')),
          snapshot.status === 'ready' && !snapshot.writable
            && h('p', { className: `${CN}__status`, role: 'note' }, t('readonly')),
          error && !isAccountModalOpen && !isPromptModalOpen && h('p', { className: `${CN}__error`, role: 'alert' }, t(error)),
          snapshot.status === 'ready' && accounts.length === 0 && h('div', { className: `${CN}__empty` },
            h('div', { className: `${CN}__emptyIcon` }, h(BranchIcon, { size: 30 })),
            h('h2', null, t('emptyTitle')),
            h('p', null, t('emptyDescription')),
            h('button', {
              type: 'button', className: `${CN}__button ${CN}__buttonPrimary`,
              disabled: busy || !canWrite,
              onClick: openListModal,
              'aria-label': t('manageAccounts'),
            }, h(EditIcon), t('manageAccounts')),
          ),
          snapshot.status === 'ready' && selected && (viewMode === 'repos'
            ? h(RepoWorkbench, { key: `repos:${selected.id}`, t, rpc, workspaces, uiWorkspace, account: selected, accountTools, onOpenRepoPrs: (repo) => { setPrRepoFilter(String(repo?.id || '')); setViewMode('prs') } })
            : viewMode === 'prs'
              ? h(PullRequestWorkbench, { key: `prs:${selected.id}:${prRepoFilter}`, t, rpc, workspaces, uiWorkspace, modelsRemote, sessionRemote, autoPrompt, account: selected, accountTools, initialRepositoryId: prRepoFilter, onSaveAutoPrompt: saveAutoPromptConfig })
              : h(IssueWorkbench, { key: selected.id, t, rpc, workspaces, uiWorkspace, modelsRemote, sessionRemote, autoPrompt, account: selected, accountTools, onSaveAutoPrompt: saveAutoPromptConfig })),
        ),
        h(DialogModal, {
          open: isAccountModalOpen,
          title: modalTitle,
          closeLabel: t('close'),
          onClose: closeModal,
          footer: modalFooter,
        },
        modal.kind === 'list'
          ? h(AccountListContent, {
              t,
              accounts,
              selectedId: selected?.id ?? '',
              deletingId,
              busy,
              canWrite,
              error,
              onEdit: openEditAccount,
              onRequestDelete: (id) => { setError(''); setDeletingId(id) },
              onCancelDelete: () => { setError(''); setDeletingId('') },
              onConfirmDelete: confirmDeleteAccount,
            })
          : h(AccountFormFields, {
              t,
              formId,
              busy,
              error,
              mode: modal.kind === 'edit' ? 'edit' : 'add',
              platform,
              setPlatform,
              username,
              setUsername,
              token,
              setToken,
              onSubmit: submitAccountForm,
              rpc,
              form,
              account: editingAccount,
              onOAuthCompleted: completeOAuthAccount,
            })),
        isPromptModalOpen && h(PromptSettingsModal, {
          t,
          rpc,
          open: true,
          initialConfig: autoPrompt,
          canWrite,
          onClose: closeModal,
          onSave: saveAutoPromptConfig,
        }),
      )
    }
    // Bundle fragment of src/client.js — concatenated into dist/client.js by
// build.mjs at an /* include: */ marker. Lives inside the module factory scope:
// no imports/exports here; shared helpers come from sibling fragments.

    const CSS = `
.${CN}__page{box-sizing:border-box;width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.5}
.${CN}__content{box-sizing:border-box;width:100%;max-width:1320px;flex:1;min-height:0;margin:0 auto;padding:24px clamp(24px,3.5vw,40px) 20px;display:flex;flex-direction:column}
.${CN}__header{flex:none;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 16px;margin-bottom:16px}
.${CN}__heading{min-width:0}
.${CN}__heading h1{margin:0;font-size:24px;line-height:32px;font-weight:600;letter-spacing:-.4px}
.${CN}__accountTools{display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:wrap}
.${CN}__selectTrigger{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:space-between;gap:8px;height:32px;max-width:100%;padding:0 10px 0 12px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:8px;background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base));color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;cursor:pointer;transition:background-color .15s ease,border-color .15s ease}
.${CN}__selectTrigger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l3)}
.${CN}__selectTrigger.is-open{border-color:var(--dsw-alias-state-business-primary)}
.${CN}__selectTrigger:disabled{opacity:.5;cursor:not-allowed}
.${CN}__selectLabel{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}
.${CN}__selectChevron{flex:none;color:var(--dsw-alias-label-tertiary);transition:transform .15s ease}
.${CN}__selectChevron.is-open{transform:rotate(180deg)}
.${CN}__selectMenu{max-height:320px;overflow-y:auto}
.${CN}__filterable{position:relative;display:inline-flex;min-width:0;max-width:100%}
.${CN}__filterable>.${CN}__selectTrigger{flex:1;min-width:0}
.${CN}__selectBackdrop{position:fixed;inset:0;z-index:90}
.${CN}__selectPanel{position:absolute;top:calc(100% + 4px);left:0;z-index:100;box-sizing:border-box;display:flex;flex-direction:column;min-width:100%;width:max-content;max-width:min(360px,80vw);padding:6px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:10px;background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base));box-shadow:0 8px 24px rgba(0,0,0,.18)}
.${CN}__selectSearch{box-sizing:border-box;flex:none;width:100%;height:28px;margin-bottom:4px;padding:0 8px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:6px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}
.${CN}__selectSearch::placeholder{color:var(--dsw-alias-label-caption)}
.${CN}__selectSearch:focus{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}
.${CN}__selectOptions{max-height:280px;overflow-y:auto;display:flex;flex-direction:column;gap:1px}
.${CN}__selectOption{display:block;flex:none;box-sizing:border-box;width:100%;padding:6px 10px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
.${CN}__selectOption:hover{background:var(--dsw-alias-interactive-bg-hover)}
.${CN}__selectOption.is-selected{color:var(--dsw-alias-state-business-primary);font-weight:600}
.${CN}__selectEmpty{padding:8px 10px;color:var(--dsw-alias-label-caption);font-size:13px}
.${CN}__selectFallback{box-sizing:border-box;height:32px;padding:0 26px 0 10px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base));color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;cursor:pointer}
.${CN}__selectFallback:disabled{opacity:.5;cursor:not-allowed}
.${CN}__accountSelect{min-width:140px;max-width:240px}
.${CN}__viewModeSelect{min-width:108px;max-width:160px}
.${CN}__filterSelect{min-width:140px;max-width:220px}
.${CN}__prStateSelect{min-width:104px;max-width:140px}
.${CN}__prBranches{display:flex;flex-wrap:wrap;align-items:center;gap:4px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}
.${CN}__prBranchesDetail{margin:0 0 14px;font-size:12px}
.${CN}__prBranch{max-width:100%;padding:1px 6px;border-radius:5px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.${CN}__prBranchArrow{flex:none;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary))}
.${CN}__searchInput{box-sizing:border-box;height:32px;min-width:150px;max-width:220px;padding:0 10px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:8px;background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base));color:var(--dsw-alias-label-primary);font:inherit;font-size:13px}
.${CN}__searchInput::placeholder{color:var(--dsw-alias-label-caption)}
.${CN}__formSelect{width:100%;height:36px}
.${CN}__iconButton{display:inline-flex;align-items:center;justify-content:center;flex:none;width:28px;height:28px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.${CN}__iconButton:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.${CN}__button{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;white-space:nowrap;cursor:pointer;transition:background-color .15s ease,border-color .15s ease}
.${CN}__button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.${CN}__buttonSm{height:28px;padding:0 10px;font-size:12px}
.${CN}__buttonPrimary{border-color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary-foreground)}
.${CN}__buttonPrimary:hover:not(:disabled){opacity:.92;background:var(--dsw-alias-state-business-primary)}
.${CN}__buttonDanger{border-color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-label-primary-foreground)}
.${CN}__buttonDanger:hover:not(:disabled){opacity:.92;background:var(--dsw-alias-state-error-primary)}
.${CN}__buttonDangerGhost{color:var(--dsw-alias-state-error-primary)}
.${CN}__buttonDangerGhost:hover:not(:disabled){border-color:var(--dsw-alias-state-error-primary)}
.${CN}__button:disabled{opacity:.5;cursor:not-allowed}
.${CN}__status{margin:0 0 12px;color:var(--dsw-alias-label-secondary);font-size:13px}
.${CN}__error{box-sizing:border-box;margin:0 0 12px;padding:8px 12px;border-left:2px solid var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary);font-size:13px}
.${CN}__warning{box-sizing:border-box;margin:0 0 12px;padding:8px 12px;border-left:2px solid var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary);font-size:12px}
.${CN}__empty{display:flex;flex-direction:column;align-items:center;box-sizing:border-box;margin-top:32px;padding:48px 24px;border:1px dashed var(--dsw-alias-border-l3);border-radius:16px;text-align:center}
.${CN}__emptyIcon{display:flex;align-items:center;justify-content:center;width:52px;height:52px;margin-bottom:14px;color:var(--dsw-alias-state-business-primary)}
.${CN}__empty h2{margin:0;font-size:16px;line-height:24px;font-weight:500}
.${CN}__empty p{max-width:480px;margin:8px 0 20px;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px}
.${CN}__issues{box-sizing:border-box;flex:1;min-height:0;display:flex;flex-direction:column}
.${CN}__issueToolbar{flex:none;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 12px;margin-bottom:12px}
.${CN}__issueToolbarLeft{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.${CN}__issueToolbarRight{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.${CN}__split{flex:1;min-height:0;display:grid;grid-template-columns:minmax(310px,375px) minmax(0,1fr);gap:14px}
.${CN}__listPane,.${CN}__detailPane{min-height:0;display:flex;flex-direction:column;border:0.5px solid var(--dsw-alias-border-l3);border-radius:12px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}
.${CN}__listHeader{flex:none;display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));background:var(--dsw-alias-bg-layer-1)}
.${CN}__issueSummary{color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:500}
.${CN}__listScroll{flex:1;min-height:0;overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:6px}
.${CN}__issueItem{box-sizing:border-box;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:10px;background:var(--dsw-alias-bg-base);cursor:pointer;transition:background-color .15s ease,border-color .15s ease}
.${CN}__issueItem:hover{background:var(--dsw-alias-interactive-bg-hover)}
.${CN}__issueItem.is-selected{border-color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-interactive-bg-hover)}
.${CN}__issueTopRow{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.${CN}__issueTitle{flex:1;min-width:0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:19px;font-weight:500;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.${CN}__issueSerial{flex:none;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));font-size:11px;line-height:19px;font-variant-numeric:tabular-nums}
.${CN}__issueBottomRow{display:flex;align-items:flex-end;justify-content:space-between;gap:8px;margin-top:8px}
.${CN}__issueInfoCol{min-width:0;flex:1;display:flex;flex-direction:column;gap:5px}
.${CN}__issueBadges{display:flex;flex-wrap:wrap;gap:5px}
.${CN}__issueBadge{display:inline-flex;align-items:center;min-height:18px;padding:0 6px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:999px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}
.${CN}__issueBadgeDone{border-color:var(--dsw-alias-state-success-primary);color:var(--dsw-alias-state-success-primary)}
.${CN}__issueBadgeActive{border-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-state-business-primary)}
.${CN}__issueBadgeVerify{border-color:var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary)}
.${CN}__issueBadgeRelation{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.${CN}__issueBadgeTypeBug{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.${CN}__issueBadgeTypeTask{border-color:var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary)}
.${CN}__issueBadgeTypeReq{border-color:var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary)}
.${CN}__issueMeta{display:flex;flex-wrap:wrap;gap:2px 8px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));font-size:11px;line-height:16px}
.${CN}__taskActionBtn{flex:none;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;height:24px;padding:0 10px;border-radius:6px;font:inherit;font-size:12px;font-weight:500;line-height:1;cursor:pointer;white-space:nowrap;transition:opacity .15s ease,background-color .15s ease}
.${CN}__taskActionStart{border:0.5px solid var(--dsw-alias-state-business-primary);background:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary-foreground)}
.${CN}__taskActionStart:hover{opacity:.9}
.${CN}__taskActionContinue{border:0.5px solid var(--dsw-alias-state-business-primary);background:transparent;color:var(--dsw-alias-state-business-primary)}
.${CN}__taskActionContinue:hover{background:var(--dsw-alias-interactive-bg-hover)}
.${CN}__taskActionBtn:disabled{opacity:.5;cursor:not-allowed}
.${CN}__cloneModalBody{display:flex;flex-direction:column;gap:12px}
.${CN}__cloneIssueTitle{margin:0;color:var(--dsw-alias-label-primary);font-size:14px;line-height:20px;font-weight:600;overflow-wrap:anywhere}
.${CN}__cloneEmpty{display:flex;flex-direction:column;align-items:flex-start;gap:10px}
.${CN}__cloneDone{display:flex;flex-direction:column;gap:10px}
.${CN}__cloneSummary{margin:0;color:var(--dsw-alias-state-success-primary);font-size:13px;font-weight:500}
.${CN}__cloneList{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.${CN}__cloneItem{padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:10px;background:var(--dsw-alias-bg-layer-1);display:flex;flex-direction:column;gap:4px}
.${CN}__cloneItemTop{display:flex;align-items:center;justify-content:space-between;gap:8px}
.${CN}__cloneRepoName{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;overflow-wrap:anywhere}
.${CN}__clonePath{color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;overflow-wrap:anywhere}
.${CN}__cloneItemError{color:var(--dsw-alias-state-error-primary);font-size:12px;overflow-wrap:anywhere}
.${CN}__detailScroll{flex:1;min-height:0;overflow-y:auto;padding:18px 22px}
.${CN}__detailEmpty{flex:1;display:flex;align-items:center;justify-content:center;padding:32px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));font-size:13px}
.${CN}__detailHeader{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;margin-bottom:8px}
.${CN}__detailHeaderMeta{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.${CN}__detailHeaderActions{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.${CN}__repoCloneUrls{display:flex;flex-direction:column;gap:8px;margin-top:16px}
.${CN}__repoCloneUrls h4{margin:0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;font-weight:600}
.${CN}__repoCloneUrlCard{padding:10px 12px;border-radius:10px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));background:var(--dsw-alias-bg-base);display:flex;flex-direction:column;gap:3px}
.${CN}__repoCloneUrlLabel{color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}
.${CN}__workspacePrompt{padding:12px 14px;border-radius:10px;border:0.5px solid var(--dsw-alias-state-business-primary);background:var(--dsw-alias-bg-layer-1)}
.${CN}__workspacePromptText{margin:0;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;line-height:20px}
.${CN}__detailTitle{margin:0 0 14px;color:var(--dsw-alias-label-primary);font-size:17px;line-height:24px;font-weight:600;overflow-wrap:anywhere}
.${CN}__openLink{display:inline-flex;align-items:center;gap:5px;color:var(--dsw-alias-brand-primary);font-size:12px;text-decoration:none}
.${CN}__openLink:hover{text-decoration:underline}
.${CN}__detailGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px 16px;margin:0 0 16px;padding:12px 14px;border-radius:10px;background:var(--dsw-alias-bg-base);border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3))}
.${CN}__detailRow{min-width:0}
.${CN}__detailRow dt{color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}
.${CN}__detailRow dd{margin:2px 0 0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:19px;overflow-wrap:anywhere}
.${CN}__descriptionSection h4,.${CN}__customFields h4{margin:16px 0 8px;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;font-weight:600}
.${CN}__description{box-sizing:border-box;padding:14px 16px;border-radius:10px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.65;font-size:13px}
.${CN}__descriptionEmpty{color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary))}
.${CN}__descriptionMarkdown{white-space:normal}
.${CN}__markdown h1,.${CN}__markdown h2,.${CN}__markdown h3,.${CN}__markdown h4{margin:12px 0 6px;font-weight:600;line-height:1.4}
.${CN}__markdown h1{font-size:17px}.${CN}__markdown h2{font-size:15px}.${CN}__markdown h3{font-size:14px}
.${CN}__markdown p{margin:0 0 8px}.${CN}__markdown p:last-child{margin-bottom:0}
.${CN}__markdown ul,.${CN}__markdown ol{margin:0 0 8px;padding-left:20px}
.${CN}__markdown li{margin:2px 0}
.${CN}__markdown blockquote{margin:8px 0;padding:4px 12px;border-left:3px solid var(--dsw-alias-border-l3);color:var(--dsw-alias-label-secondary)}
.${CN}__markdown pre{margin:8px 0;padding:10px 12px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);overflow-x:auto;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;line-height:1.5}
.${CN}__markdown code{padding:1px 4px;border-radius:4px;background:var(--dsw-alias-bg-layer-2);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px}
.${CN}__markdown pre code{padding:0;background:transparent}
.${CN}__markdown a{color:var(--dsw-alias-brand-primary);text-decoration:none}
.${CN}__markdown a:hover{text-decoration:underline}
.${CN}__markdown hr{margin:12px 0;border:0;border-top:0.5px solid var(--dsw-alias-border-l3)}
.${CN}__issueEmpty,.${CN}__issueUnsupported{box-sizing:border-box;margin-top:24px;padding:32px 24px;border:0.5px dashed var(--dsw-alias-border-l3);border-radius:12px;text-align:center}
.${CN}__issueEmpty h3,.${CN}__issueUnsupported h2{margin:0;color:var(--dsw-alias-label-primary);font-size:14px;line-height:22px;font-weight:500}
.${CN}__issueEmpty p,.${CN}__issueUnsupported p{margin:6px 0 0;color:var(--dsw-alias-label-secondary);font-size:13px}
.${CN}__issueError{margin-bottom:12px}
.${CN}__loadMoreSentinel{height:1px}
.${CN}__loadMoreStatus{margin:10px 0 4px;text-align:center;font-size:12px}
.${CN}__loadMoreRow{display:flex;justify-content:center;margin:8px 0 4px}
.${CN}__loadMoreEnd{margin:10px 0 4px;color:var(--dsw-alias-label-tertiary);font-size:12px;text-align:center}
.${CN}__loadMoreError{margin-top:8px}
.${CN}__modalBackdrop{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.45)}
.${CN}__modal{max-height:100%}
.${CN}__modalContent{min-height:0;overflow:hidden}
.${CN}__modalContent>div:last-of-type{min-height:0;overflow-y:auto}
.${CN}__modalDialog{box-sizing:border-box;width:min(520px,100%);max-height:85vh;display:flex;flex-direction:column;border:0.5px solid var(--dsw-alias-border-l3);border-radius:14px;background:var(--dsw-alias-bg-base);box-shadow:0 16px 40px rgba(0,0,0,.22);overflow:hidden}
.${CN}__modalHeader{display:flex;flex:none;align-items:center;justify-content:space-between;gap:12px;padding:16px 20px;border-bottom:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3))}
.${CN}__modalTitle{margin:0;font-size:16px;line-height:24px;font-weight:600}
.${CN}__modalBody{flex:1;min-height:0;padding:18px 20px;overflow-y:auto}
.${CN}__modalFooter{display:flex;flex:none;align-items:center;justify-content:flex-end;gap:8px;padding:14px 20px;border-top:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3))}
.${CN}__footerStatus{margin-right:auto}
.${CN}__modalForm{min-width:0}
.${CN}__fields{display:grid;gap:16px;min-width:0;margin:0;padding:0;border:0}
.${CN}__field{display:grid;gap:6px;min-width:0}
.${CN}__field label{font-size:13px;font-weight:500}
.${CN}__field input{box-sizing:border-box;width:100%;height:36px;padding:0 11px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px}
.${CN}__field input::placeholder{color:var(--dsw-alias-label-caption)}
.${CN}__hint{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}
.${CN}__accountListWrap{min-width:0}
.${CN}__accountList{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.${CN}__accountRow{padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__accountRowMain{display:flex;align-items:center;justify-content:space-between;gap:12px}
.${CN}__accountRowInfo{display:flex;align-items:center;gap:8px;min-width:0;flex:1}
.${CN}__platformTag{flex:none;display:inline-flex;align-items:center;height:20px;padding:0 7px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:500}
.${CN}__accountRowName{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500}
.${CN}__currentTag{flex:none;display:inline-flex;align-items:center;height:18px;padding:0 6px;border-radius:999px;border:0.5px solid var(--dsw-alias-state-business-primary);color:var(--dsw-alias-state-business-primary);font-size:11px}
.${CN}__accountRowActions{flex:none;display:flex;align-items:center;gap:6px}
.${CN}__rowConfirm{margin-top:10px;padding:10px 12px;border-radius:8px;border:0.5px solid var(--dsw-alias-state-error-primary);background:var(--dsw-alias-bg-base);display:flex;flex-direction:column;gap:10px}
.${CN}__confirmText strong{color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;font-weight:500;overflow-wrap:anywhere}
.${CN}__confirmText p{margin:2px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}
.${CN}__formActions{display:flex;justify-content:flex-end;gap:8px}
.${CN}__oauthSection{display:flex;flex-direction:column;gap:10px;padding:12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__oauthTitle{margin:0;font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}
.${CN}__oauthConnected{margin:0;color:var(--dsw-alias-state-business-primary);font-size:12px;font-weight:500;line-height:18px}
.${CN}__oauthPending{display:flex;flex-direction:column;gap:4px}
.${CN}__oauthLink{color:var(--dsw-alias-state-business-primary);font-size:12px;word-break:break-all}
.${CN}__oauthActions{display:flex;flex-wrap:wrap;gap:8px}
.${CN}__oauthDivider{display:flex;align-items:center;gap:8px;margin:0;color:var(--dsw-alias-label-caption);font-size:12px}
.${CN}__oauthDivider::before,.${CN}__oauthDivider::after{content:"";height:0.5px;flex:1;background:var(--dsw-alias-border-l3)}
.${CN}__branchLinkSection{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__branchLinkHead{display:flex;align-items:center;justify-content:space-between;gap:8px}
.${CN}__branchLinkHeading{margin:0;font-size:13px;font-weight:600}
.${CN}__branchLinkBody{display:flex;flex-direction:column;gap:12px}
.${CN}__branchLinkPanel{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__branchLinkSubheading{margin:0;font-size:13px;font-weight:600}
.${CN}__branchLinkList{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.${CN}__branchLinkItem{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:8px}
.${CN}__branchLinkItemInfo{display:flex;flex-direction:column;gap:2px;min-width:0}
.${CN}__branchLinkName{font-size:12px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dsw-alias-label-primary);word-break:break-all}
.${CN}__branchLinkLabel{font-size:12px;font-weight:500;color:var(--dsw-alias-label-primary)}
.${CN}__branchLinkSearchRow{display:flex;align-items:center;gap:6px}
.${CN}__branchLinkSearch{box-sizing:border-box;flex:1;min-width:0;height:32px;padding:0 9px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}
.${CN}__branchLinkSelect{width:100%}
.${CN}__branchLinkActions{display:flex;justify-content:flex-end;gap:8px;padding-top:2px}
.${CN}__branchLinkModal{width:min(560px,100%)}
.${CN}__promptModal{width:min(640px,100%)}
.${CN}__cloneModalConfirm{width:min(1100px,96vw);max-height:78vh}
.${CN}__cloneModalConfirm .${CN}__modalBody{display:flex;flex-direction:column;min-height:0}
.${CN}__cloneModalConfirm .${CN}__cloneModalBody{flex:1;min-height:0}
.${CN}__cloneModalConfirm .${CN}__promptPreview{flex:1;min-height:0}
.${CN}__cloneModalConfirm .${CN}__promptTextarea{flex:1;min-height:220px}
.${CN}__promptSettingsBody,.${CN}__promptPreview{display:flex;flex-direction:column;gap:12px}
.${CN}__modelPicker{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__modelPickerLabel{flex:none;font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.${CN}__modelPicker .${CN}__selectTrigger,.${CN}__modelPicker .${CN}__selectFallback{min-width:150px;max-width:250px;height:30px}
.${CN}__modelPicker .${CN}__effortSelect{min-width:110px;max-width:170px}
.${CN}__baseBranchPicker{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__baseBranchRow{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.${CN}__baseBranchWrap{position:relative;display:inline-flex;align-items:center;flex:1;min-width:220px}
.${CN}__baseBranchInput{width:100%;min-width:0;max-width:none;height:30px;padding-right:28px;background:var(--dsw-alias-bg-base);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px}
.${CN}__baseBranchInput::placeholder{font-family:inherit;font-size:12px}
.${CN}__baseBranchInput:disabled{opacity:.6;cursor:not-allowed}
.${CN}__baseBranchClear{position:absolute;right:4px;display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.${CN}__baseBranchClear:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.${CN}__baseBranchHint{font-size:11px;line-height:16px}
.${CN}__workflowPanel{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__workflowMetaRow{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
.${CN}__integrationGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;padding-top:6px;border-top:0.5px dashed var(--dsw-alias-border-l3)}
.${CN}__integrationAuthRow{grid-column:1 / -1}
.${CN}__reviewModal{width:min(1100px,96vw)}
.${CN}__reviewSection{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__promptToggleGroup{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:10px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));background:var(--dsw-alias-bg-layer-1)}
.${CN}__checkboxRow{display:flex;align-items:center;gap:8px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary);cursor:pointer;user-select:none}
.${CN}__checkboxRow input{margin:0;cursor:pointer}
.${CN}__promptTabs{display:flex;gap:6px;border-bottom:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));padding-bottom:8px}
.${CN}__promptTab{box-sizing:border-box;height:30px;padding:0 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;font-weight:500;cursor:pointer;transition:background-color .15s ease,border-color .15s ease,color .15s ease}
.${CN}__promptTab:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.${CN}__promptTab.is-active{border-color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary-foreground)}
.${CN}__promptEditorWrap{display:flex;flex-direction:column;gap:8px}
.${CN}__promptEditorLabel{font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.${CN}__promptTextarea{box-sizing:border-box;width:100%;min-height:180px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;line-height:1.55;resize:vertical}
.${CN}__promptTextarea:focus{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}
.${CN}__promptTextarea:disabled{opacity:.6;cursor:not-allowed}
.${CN}__promptVarsWrap{display:flex;flex-direction:column;gap:6px}
.${CN}__promptVars{display:flex;flex-wrap:wrap;gap:6px}
.${CN}__promptVarChip{box-sizing:border-box;height:24px;padding:0 8px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;cursor:pointer}
.${CN}__promptVarChip:hover:not(:disabled){border-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-interactive-bg-hover)}
.${CN}__promptVarChip:disabled{opacity:.5;cursor:not-allowed}
.${CN}__selectTrigger:focus-visible,.${CN}__selectFallback:focus-visible,.${CN}__searchInput:focus-visible,.${CN}__baseBranchClear:focus-visible,.${CN}__field input:focus-visible,.${CN}__issueItem:focus-visible,.${CN}__taskActionBtn:focus-visible,.${CN}__button:focus-visible,.${CN}__iconButton:focus-visible,.${CN}__openLink:focus-visible,.${CN}__promptTab:focus-visible,.${CN}__promptVarChip:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
@media(max-width:860px){.${CN}__page{overflow:auto}.${CN}__content{padding:20px 16px 32px;flex:none}.${CN}__split{grid-template-columns:1fr;flex:none}.${CN}__listPane{max-height:420px}.${CN}__detailPane{min-height:320px}.${CN}__accountTools{width:100%}.${CN}__accountSelect{flex:1;max-width:none}}
@media(pointer:coarse){.${CN}__field input{font-size:16px}}

.${CN}__scopeGroup{display:inline-flex;align-items:center;gap:2px;padding:2px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:9px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__scopeButton{box-sizing:border-box;height:26px;padding:0 10px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;white-space:nowrap;cursor:pointer}
.${CN}__scopeButton:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.${CN}__scopeButton.is-active{background:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary-foreground)}
.${CN}__scopeButton:disabled{opacity:.5;cursor:not-allowed}
.${CN}__keywordInput{box-sizing:border-box;width:190px;height:30px;padding:0 10px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}
.${CN}__textInput{box-sizing:border-box;width:100%;height:36px;padding:0 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:9px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;transition:border-color .15s ease,box-shadow .15s ease}
.${CN}__textInput::placeholder,.${CN}__textArea::placeholder{color:var(--dsw-alias-label-caption)}
.${CN}__textArea{box-sizing:border-box;width:100%;min-height:150px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:9px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.6;resize:vertical;transition:border-color .15s ease,box-shadow .15s ease}
.${CN}__textInput:focus,.${CN}__textArea:focus,.${CN}__keywordInput:focus{outline:none;border-color:var(--dsw-alias-state-business-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-business-primary) 16%,transparent)}
.${CN}__workItemForm .${CN}__textInput:focus-visible,.${CN}__workItemForm .${CN}__textArea:focus-visible{outline:none}
select.${CN}__formSelect{appearance:none;-webkit-appearance:none;padding-right:32px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M2.5 4.5 6 8l3.5-3.5' stroke='%238b93a1' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 11px center;background-size:12px;cursor:pointer}
select.${CN}__formSelect:disabled{opacity:.55;cursor:not-allowed}
.${CN}__formGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 16px;align-items:start}
.${CN}__formGrid.is-three{grid-template-columns:repeat(3,minmax(0,1fr))}
.${CN}__formGrid .${CN}__field.is-full{grid-column:1/-1}
.${CN}__formCard{display:flex;flex-direction:column;gap:12px;min-width:0;padding:14px 16px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.${CN}__formCardHead{display:flex;align-items:baseline;justify-content:space-between;gap:12px;min-width:0}
.${CN}__formCardTitle{display:flex;align-items:center;gap:7px;margin:0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;font-weight:600}
.${CN}__formCardTitle::before{content:'';width:3px;height:12px;border-radius:2px;background:var(--dsw-alias-state-business-primary)}
.${CN}__formCardHead .${CN}__fieldHint{text-align:right}
.${CN}__formSubTitle{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;font-weight:500}
.${CN}__formCard .${CN}__textInput,.${CN}__formCard .${CN}__textArea{background-color:var(--dsw-alias-bg-base)}
.${CN}__chipOptions{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-height:36px}
.${CN}__chipOption{box-sizing:border-box;height:28px;padding:0 12px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:999px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;cursor:pointer;transition:background-color .15s ease,border-color .15s ease,color .15s ease}
.${CN}__chipOption:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.${CN}__chipOption.is-selected{border-color:var(--dsw-alias-state-business-primary);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,var(--dsw-alias-bg-base));color:var(--dsw-alias-state-business-primary);font-weight:500}
.${CN}__chipOption:disabled{opacity:.55;cursor:not-allowed}
.${CN}__textAreaCompact{min-height:76px}
.${CN}__metaText{display:flex;align-items:center;min-height:36px;padding:0 2px;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;overflow-wrap:anywhere;word-break:break-word}
.${CN}__workItemForm .${CN}__field{gap:7px}
.${CN}__workItemForm .${CN}__field label{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;font-weight:500}
.${CN}__workItemIntro{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.${CN}__workItemIntroHint{color:var(--dsw-alias-label-caption);font-size:12px;line-height:18px}
.${CN}__existingRelations{display:flex;flex-direction:column;gap:8px}
.${CN}__workItemFormError{margin:0;padding:10px 12px;border:0.5px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 40%,transparent);border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,var(--dsw-alias-bg-base));color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px}
.${CN}__fieldHint{color:var(--dsw-alias-label-caption);font-size:11px;line-height:16px}
.${CN}__fieldError{color:var(--dsw-alias-state-error-primary);font-size:11px;line-height:16px}
.${CN}__formSection{display:flex;flex-direction:column;gap:8px;margin-top:16px;padding-top:14px;border-top:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3))}
.${CN}__formSectionTitle{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600;line-height:20px}
.${CN}__mutedNote{margin:4px 0;color:var(--dsw-alias-label-caption);font-size:12px;line-height:18px}
.${CN}__workItemModal,.${CN}__workItemModal[role="dialog"]{width:min(860px,96vw);max-height:86vh}
.${CN}__workItemModal>div:last-child{flex:none}
.${CN}__workItemModal .${CN}__modalContent{display:flex;flex:1;flex-direction:column;min-height:0;overflow:hidden}
.${CN}__workItemModal .${CN}__modalContent>div:last-of-type{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding-bottom:2px}
.${CN}__workItemModal .${CN}__modalBody{display:flex;flex-direction:column;gap:0;min-height:0}
.${CN}__workItemModal .${CN}__modalDialog{width:min(860px,96vw);max-height:86vh}
.${CN}__prCreateModal,.${CN}__prCreateModal[role="dialog"]{width:min(640px,96vw)}
.${CN}__prCreateModal .${CN}__modalDialog{width:min(640px,96vw)}
.${CN}__workItemForm{display:flex;flex-direction:column;gap:12px;min-width:0}
.${CN}__peoplePicker{position:relative;display:flex;flex-direction:column;gap:6px;min-width:0}
.${CN}__pickerChips{display:flex;flex-wrap:wrap;gap:5px}
.${CN}__pickerChip{display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 4px 0 10px;border:0.5px solid color-mix(in srgb,var(--dsw-alias-state-business-primary) 32%,transparent);border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 9%,var(--dsw-alias-bg-base));color:var(--dsw-alias-label-primary);font-size:12px;font-weight:500}
.${CN}__pickerChipRemove{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;padding:0;border:0;border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:14px;line-height:1;cursor:pointer}
.${CN}__pickerChipRemove:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.${CN}__pickerMenu{position:absolute;top:100%;left:0;right:0;z-index:30;max-height:220px;margin-top:4px;overflow-y:auto;padding:5px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:10px;background:var(--dsw-alias-bg-base);box-shadow:0 10px 28px rgba(0,0,0,.18)}
.${CN}__pickerOption{display:flex;justify-content:space-between;align-items:center;gap:10px;width:100%;padding:7px 10px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;text-align:left;cursor:pointer}
.${CN}__pickerOption:hover{background:var(--dsw-alias-interactive-bg-hover)}
.${CN}__pickerRole{color:var(--dsw-alias-label-caption);font-size:11px}
.${CN}__pickerEmpty{padding:6px 9px;color:var(--dsw-alias-label-caption);font-size:12px}
.${CN}__relationEditor{display:flex;flex-direction:column;gap:10px}
.${CN}__relationList{display:flex;flex-direction:column;gap:10px}
.${CN}__relationEntry{display:flex;flex-direction:column;gap:12px;padding:12px 14px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:11px;background:var(--dsw-alias-bg-base)}
.${CN}__relationEntryHead{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-bottom:8px;border-bottom:0.5px dashed var(--dsw-alias-border-l2,var(--dsw-alias-border-l3))}
.${CN}__relationGrid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px;align-items:start}
.${CN}__relationGrid .span-2{grid-column:span 2}
.${CN}__relationGrid .span-3{grid-column:span 3}
.${CN}__relationIdentifier{display:flex;flex-direction:column;gap:4px}
.${CN}__relationAddBtn{border-style:dashed;background:transparent;color:var(--dsw-alias-label-secondary)}
.${CN}__relationAddBtn:hover:not(:disabled){border-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-state-business-primary)}
@media(max-width:720px){.${CN}__formGrid.is-three{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){.${CN}__formGrid,.${CN}__formGrid.is-three,.${CN}__relationGrid{grid-template-columns:1fr}.${CN}__relationGrid .span-2,.${CN}__relationGrid .span-3{grid-column:auto}.${CN}__formCardHead{flex-direction:column;gap:4px}.${CN}__formCardHead .${CN}__fieldHint{text-align:left}}
.${CN}__codeRelations{display:flex;flex-direction:column;gap:8px;margin:0 0 16px}
.${CN}__codeRelations h4{margin:0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;font-weight:600}
.${CN}__codeRelationList{display:flex;flex-direction:column;gap:8px}
.${CN}__codeRelationItem{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:9px 11px;border:0.5px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l3));border-radius:9px;background:var(--dsw-alias-bg-base)}
.${CN}__codeRelationItem.is-removed{opacity:.55;border-style:dashed}
.${CN}__codeRelationMain{display:flex;flex-direction:column;gap:3px;min-width:0}
.${CN}__codeRelationHead{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.${CN}__codeRelationRepo{color:var(--dsw-alias-label-primary);font-size:12px;font-weight:600;overflow-wrap:anywhere}
.${CN}__codeRelationTargetGroup{display:inline-flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}
.${CN}__codeRelationTarget{color:var(--dsw-alias-label-primary);font-size:12px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;overflow-wrap:anywhere}
.${CN}__codeRelationTitle{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:17px}
.${CN}__codeRelationMeta{display:flex;flex-wrap:wrap;gap:4px 10px;color:var(--dsw-alias-label-caption);font-size:11px;line-height:16px}
.${CN}__codeRelationActions{display:flex;flex:none;align-items:center;gap:6px}
`

    return {
      inject: [
        'slots', 'layout', 'locale', 'configForms', 'remote', 'remote:credentials',
        'remote:models', 'remote:session', 'connection', 'workspaces', 'uiWorkspace',
      ],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'git-workbench: dictionaries')
        const t = ctx.locale.bind(NS)
        const form = ctx.configForms.get(ENTRY_ID)
        const credentials = ctx.remote.credentials
        const modelsRemote = ctx.remote?.models
          ?? (typeof ctx.get === 'function' ? ctx.get('remote:models') : null)
          ?? null
        const sessionRemote = ctx.remote?.session
          ?? (typeof ctx.get === 'function' ? ctx.get('remote:session') : null)
          ?? null
        const rpc = ctx.connection?.rpc ?? null
        const workspaces = ctx.workspaces ?? null
        const uiWorkspace = ctx.uiWorkspace ?? null

        ctx.slots.inject('main', () => {
          const dispose = ctx.slots.register({
            name: 'main', key: PANEL_ID, locale: NS,
            inject: () => ({
              form,
              credentials,
              rpc,
              workspaces,
              uiWorkspace,
              modelsRemote,
              sessionRemote,
              onClose: () => { ctx.layout.selectPanel(null) },
            }),
          }, GitWorkbenchPage)
          return () => {
            dispose()
            // Never reset a panel another plugin selected during teardown.
            if (ctx.layout.panelInfo.getSnapshot().activePanelId === PANEL_ID) ctx.layout.selectPanel(null)
          }
        })

        // The sidebar owns the button, selected state and click navigation. Its
        // id matches the main key, so the entry opens exactly the page above.
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 20, locale: NS,
          label: () => t('title'),
        }, BranchIcon))
      },
    }
  },
})

