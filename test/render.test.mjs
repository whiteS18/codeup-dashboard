import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import { loadPromptTemplates, renderWorkflowPrompt } from '../src/workflow-prompts.js'
import { buildDefaultWorkflowId, createWorkflowStore, validateIntegrationDispatch } from '../src/workflow-store.js'
import { preflightWorkflowReuse } from '../src/workflow-clone-rpc.js'
import {
  buildReviewHandoffPacket,
  renderDualBotReviewRequest,
  renderSingleAgentReviewPrompt,
  verifyDualBotReviewReport,
} from '../src/review-handoff.js'

const TASK_STATUS_TRANSITION_RULE = '云效状态约束（强制动作，非许可）：状态上限为「已自测」，永远不改「已完成 / 已关闭」。开工第一步必须流转「开发中」（见开工动作条款），跳过即违规；仅当独立只读质量评审给出 pass（或 pass_with_risks 且人工逐条确认）并取得人工当次确认后，才可从 .codex-tasks/ 叶子行状态派生并流转「已自测」（细则见 ref-yunxiao.md）。若当前环境无法操作云效，所有写操作降级为「待人工手动执行的操作清单」并在汇报中逐条说明，严禁不执行也不说明。'

const zhDict = {
  title: 'Git 工作台', back: '返回对话',
  accountSelect: '选择 Git 账户', addAccount: '新增 Git 账户',
  manageAccounts: '管理账户', accountListTitle: '管理 Git 账户',
  accountListEmpty: '当前没有已配置的 Git 账户。', currentAccount: '当前',
  backToList: '返回列表', close: '关闭',
  edit: '编辑', delete: '删除', editFormTitle: '编辑 Git 账户',
  editTokenHint: '留空表示保留当前访问令牌', saveChanges: '保存修改',
  confirmDeleteTitle: '删除账户', confirmDeleteDescription: '此操作无法撤销',
  confirmDeleteAction: '确认删除',
  emptyTitle: '还没有 Git 账户', emptyDescription: '选择 Git 托管平台并配置账户。',
  formTitle: '新增 Git 账户', platform: '托管平台', username: '用户名',
  token: '访问令牌', tokenPlaceholder: '输入访问令牌',
  tokenHint: '令牌仅写入本机凭据存储', save: '保存账户', cancel: '取消',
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
  issues: 'Codeup 工作项', githubIssues: 'GitHub Issues', scopeAll: '全部工作项',
  organization: '组织', owner: '所有者', allOwners: '全部所有者',
  project: '项目', repository: '仓库', allProjects: '全部项目', allRepositories: '全部仓库',
  refresh: '刷新', refreshing: '正在刷新…',
  issuesLoading: '正在读取 Codeup 工作项…', githubIssuesLoading: '正在读取 GitHub Issues…',
  issueCount: '个工作项', githubIssueCount: '个 Issue',
  totalPrefix: '共', loadedCount: '已加载', countingTotal: '正在统计总数…',
  noIssues: '没有匹配的工作项', noIssuesDescription: '可以尝试切换范围、组织或项目。',
  noGithubIssues: '没有匹配的 Issue', noGithubIssuesDescription: '可以尝试切换所有者或仓库，或在 GitHub 中创建 Issue 后刷新。',
  selectIssuePrompt: '点击左侧任务查看详细描述',
  truncated: '结果可能不完整：本次查询已达到扫描上限。',
  detailLoading: '正在读取详情…', detailError: '详情读取失败。',
  description: '任务描述', noDescription: '暂无描述。',
  serialNumber: '编号', type: '类型', typeBug: '缺陷', typeTask: '任务', typeReq: '需求', typeIssue: 'Issue', status: '状态', assignedTo: '负责人',
  participants: '参与人', creator: '创建人', updatedAt: '更新时间', createdAt: '创建时间',
  labels: '标签', otherFields: '其他字段', openInCodeup: '在云效中打开', openInGitHub: '在 GitHub 中打开',
  relationAssigned: '负责人', relationParticipant: '参与人',
  actionStart: '开始', actionContinue: '继续', actionHandle: '处理',
  cloneModalTitleStart: '开始任务', cloneModalTitleContinue: '继续任务',
  cloneLoading: '正在查询该任务关联的仓库，并以任务 ID 创建 git worktree…',
  cloneLoadingWithBase: '正在查询该任务关联的仓库，并基于指定基线分支创建 git worktree…',
  cloneNoRepos: '该任务没有关联仓库，请先去关联。',
  cloneTargetDir: '目标目录', cloneBranchInfo: '开发分支', cloneBaseBranchInfo: '基线分支',
  baseBranchLabel: '基线分支（可选）',
  baseBranchPlaceholder: '留空默认从主分支拉出（如 feat/xxx 或 origin/feat/xxx）',
  baseBranchHint: '留空默认从主分支拉出；尚未创建任务分支/worktree 时按此基线分支创建，已创建则直接沿用。',
  baseBranchClear: '清空基线分支',
  cloneStatusCloned: '克隆成功', cloneStatusExists: '已存在，已跳过', cloneStatusFailed: '克隆失败',
  cloneStatusWorktreeCreated: '已创建任务 worktree', cloneStatusWorktreeReused: '已复用任务 worktree',
  cloneAllSuccess: '关联仓库已准备就绪。',
  clonePartialFailure: '部分仓库克隆失败，请检查权限或本地目录后重试。',
  cloneError: '克隆关联仓库失败。',
  cloneOpeningWorkspace: '正在以该仓库开启工作区…',
  cloneWorkspaceError: '仓库已就绪，但自动开启工作区失败。',
  copyCode: '复制代码', copied: '已复制', footnotes: '注释',
  noOrganizations: '这个账户没有可用的云效组织。', noProjects: '这个组织下没有可用项目。',
  noRepositories: '这个账户下没有可访问的 GitHub 仓库。',
  loadMore: '加载更多', loadingMore: '正在加载更多工作项…', loadingMoreGithub: '正在加载更多 Issue…',
  noMoreIssues: '已加载全部工作项', noMoreGithubIssues: '已加载全部 Issue',
  loadMoreError: '加载更多工作项失败。', loadMoreGithubError: '加载更多 Issue 失败。',
  unsupportedIssues: '该平台尚未接入 Issue 获取',
  unsupportedDescription: '目前支持 Codeup（云效项目协作）和 GitHub 的 Issue 获取。',
  issueUnavailable: '当前连接不可用，无法读取工作项。', retry: '重试',
  viewModeSelect: '切换视图', viewTasks: '查看任务', viewRepos: '查看仓库',
  repos: 'Codeup 仓库', githubRepos: 'GitHub 仓库',
  reposLoading: '正在读取 Codeup 仓库…', githubReposLoading: '正在读取 GitHub 仓库…',
  repoCount: '个仓库', noRepos: '没有匹配的仓库',
  noReposDescription: '可以尝试切换组织或清空搜索条件后刷新。',
  noGithubReposDescription: '可以尝试切换所有者或清空搜索条件后刷新。',
  selectRepoPrompt: '点击左侧仓库查看详细信息', repoSearchPlaceholder: '搜索仓库…',
  repoUnavailable: '当前连接不可用，无法读取仓库列表。',
  unsupportedRepos: '该平台尚未接入仓库获取',
  unsupportedReposDescription: '目前支持 Codeup（云效）和 GitHub 的仓库获取与克隆。',
  loadingMoreRepos: '正在加载更多仓库…', noMoreRepos: '已加载全部仓库',
  loadMoreReposError: '加载更多仓库失败。',
  repoVisibility: '可见性', visibilityPrivate: '私有', visibilityInternal: '内部', visibilityPublic: '公开',
  repoArchived: '已归档', repoFork: 'Fork', repoDefaultBranch: '默认分支',
  repoLanguage: '主要语言', repoNamespace: '命名空间', repoCloneUrls: '克隆地址',
  repoCloneHttps: 'HTTPS', repoCloneSsh: 'SSH',
  repoDescription: '仓库简介', repoNoDescription: '暂无简介。',
  repoStars: '星标', repoForks: 'Fork 数', repoOpenIssues: '打开的 Issue',
  cloneToLocal: '克隆到本地', cloningToLocal: '克隆中…',
  repoCloneModalTitle: '克隆仓库', repoCloneLoading: '正在将该仓库克隆到 ~/project…',
  repoCloneNotFound: '未找到该仓库的克隆地址。',
  repoCloneSuccess: '仓库已克隆到本地。', repoCloneExists: '本地已存在该仓库。',
  repoCloneFailed: '仓库克隆失败，请检查权限或本地目录后重试。',
  repoCloneError: '克隆仓库失败。',
  repoCreateWorkspacePrompt: '是否创建该仓库的工作区？',
  repoCreateWorkspaceConfirm: '是', repoCreateWorkspaceCancel: '否',
  viewPrs: '查看 PR', prs: 'Codeup 合并请求', githubPrs: 'GitHub Pull Requests',
  prsLoading: '正在读取 Codeup 合并请求…', githubPrsLoading: '正在读取 GitHub PR…',
  prCount: '个 PR', noPrs: '没有匹配的 PR',
  noPrsDescription: '可以尝试切换组织、仓库、状态或清空搜索条件后刷新。',
  noGithubPrsDescription: '可以尝试切换所有者、仓库、状态或清空搜索条件后刷新。',
  selectPrPrompt: '点击左侧 PR 查看详细信息', prSearchPlaceholder: '搜索 PR…',
  prUnavailable: '当前连接不可用，无法读取 PR 列表。',
  unsupportedPrs: '该平台尚未接入 PR 获取',
  unsupportedPrsDescription: '目前支持 Codeup（云效合并请求）和 GitHub 的 Pull Request 获取。',
  loadingMorePrs: '正在加载更多 PR…', noMorePrs: '已加载全部 PR',
  loadMorePrsError: '加载更多 PR 失败。',
  prState: 'PR 状态', prStateAll: '全部状态', prStateOpen: '开放中', prStateMerged: '已合并', prStateClosed: '已关闭',
  prDraft: '草稿', prConflict: '存在冲突', prBranches: '分支',
  prAuthor: '创建人', prReviewers: '评审人', prAssignees: '负责人',
  prMergedAt: '合并时间', prComments: '评论数', prCommits: '提交数',
  prDiffStats: '变更统计', prFilesChanged: '个文件', prDescription: 'PR 描述',
  prTruncated: '结果可能不完整：仓库或 PR 数量较多，仅展示最近更新的部分结果。请选择单个仓库查看完整列表。',
  prStartModalTitle: '处理 PR',
  prStartLoading: '正在克隆该 PR 对应的仓库到 ~/project…',
  cloneStartingAgent: '正在创建对话并启动处理流程…',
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
  workflowModeLabel: '施工模式',
  workflowModeDirect: 'direct（独立单票 / 简单 Bug / hotfix，默认基于 origin/master）',
  workflowModeIntegration: 'integration（多 Slice / 大 Spec，integration + slice 双 worktree）',
  workflowOrderLabel: '派工单',
  workflowStatusLabel: '当前状态',
  workflowPromptSourceError: '无法读取提示词模板真源，已停止渲染（禁止回退到静态副本）。',
  workflowPromptCustomNote: '说明：自定义模板仅覆盖正文，外层 v3 运行边界、云效状态上限与安全门禁不可绕过。',
  workflowPromptLoading: '正在从真源加载默认提示词模板…',
  integrationSlugLabel: 'Feature Slug',
  integrationSlugPlaceholder: '如 order-v3',
  integrationBranchLabel: 'Integration 分支',
  integrationBranchPlaceholder: '如 feat/order-v3（重名时用 feat/order-v3-integration）',
  integrationSliceIdLabel: 'Slice ID',
  integrationSliceIdPlaceholder: '如 s1',
  integrationSliceBranchLabel: 'Slice 分支',
  integrationSliceBranchPlaceholder: '如 feat/order-v3-slice-01',
  integrationTriageLabel: 'Triage 状态',
  integrationBlockedByLabel: 'Blocked by 前置切片（逗号分隔，可选）',
  integrationBlockedByPlaceholder: '如 s0, s1',
  integrationMergedLabel: '已合入 integration 的切片（服务端真源，只读）',
  integrationMergedPlaceholder: '无已合入切片',
  integrationFrontierLabel: '当前 frontier（服务端真源，只读）',
  integrationCircuitBreakerLabel: '熔断状态（服务端真源，只读）',
  integrationMergeAuthLabel: '人工已授权本 Spec 内部 slice ↔ integration merge（仅记录授权，dashboard 不执行 merge）',
  integrationMergeScopePlaceholder: '授权范围说明',
  prActionModeLabel: 'PR 处理模式',
  prActionModeReview: '纯评审（默认只读 · 独立 detached worktree）',
  prActionModeModify: '需要修改代码（独立 worktree · 严禁直接修改主仓库）',
  reviewHandoffAction: '质量评审交接',
  reviewHandoffTitle: '独立只读质量评审交接',
  reviewHandoffNoOrder: '该任务尚未生成派工单或尚未准备工作区，请先通过「开始/继续」创建派工单。',
  reviewHandoffIsolationNotice: '施工上下文严禁自审自签。当前平台无法自动派生全新只读上下文，生成后派工单将置为「待质量评审」，请复制完整提示词到全新干净会话（或双 Bot 评审会话）执行独立只读评审。',
  reviewSpecLabel: 'Spec 路径 / 链接（可选）',
  reviewSpecPlaceholder: '如 HdbsSteveRogers/project/SPEC.md',
  reviewVerificationLabel: '研发自报验证（将自动标注为「待复核声明」，仅供参考）',
  reviewVerificationPlaceholder: '填写实跑的 build/test/lint 命令、结果与总耗时…',
  reviewTopologyLabel: '评审拓扑',
  reviewTopologySingle: '单 Agent 干净会话（推荐）',
  reviewTopologyDual: 'Orca 双 Bot（含 HEAD 一致性校验）',
  reviewGenerateBtn: '生成独立只读评审交接包',
  reviewCopyPromptBtn: '复制完整评审提示词',
  reviewPromptOutputLabel: '固定只读评审提示词（粘贴到全新干净会话）',
  reviewDualRequestLabel: 'Orca 双 Bot 评审请求模板',
  reviewVerifyTitle: '校验评审报告（HEAD 与只读一致性）',
  reviewVerifyPlaceholder: '粘贴独立评审输出的四级结论报告…',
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

const source = await readFile(new URL('../dist/client.js', import.meta.url), 'utf8')

/**
 * Real local workflow RPC responder backed by a temporary `.agent-workflows/`
 * directory, live `git-workflow-mcp/prompt-templates.mjs`, and real `review-handoff.js`.
 */
async function createRealWorkflowBackend({ promptTemplatesPath = '', reviewHead = 'abcdef1234567890' } = {}) {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'dsh-render-wf-'))
  const workflowDir = path.join(tmpDir, '.agent-workflows')
  const store = createWorkflowStore({ workflowDir })

  const inFlight = new Set()

  async function handleInner(endpoint, payload = {}) {
    try {
      if (endpoint === 'promptTemplates') {
        const loaded = await loadPromptTemplates({ promptTemplatesPath })
        return {
          ok: true,
          value: {
            sourcePath: loaded.sourcePath,
            mtimeMs: loaded.mtimeMs,
            taskStart: loaded.taskStart,
            taskContinue: loaded.taskContinue,
            prHandle: loaded.prHandle,
            statusTransitionRule: loaded.statusTransitionRule,
          },
        }
      }
      if (endpoint === 'renderPrompt') {
        const kind = payload.kind || 'task-start'
        const platform = payload.platform || 'codeup'
        const target = kind === 'pr-handle' ? (payload.pr || {}) : (payload.issue || {})
        const workflowId = payload.workflowId || buildDefaultWorkflowId({ platform, kind, target })
        const mode = payload.mode || (kind === 'pr-handle' ? (payload.prActionMode === 'modify' ? 'pr-modify' : 'pr-review') : 'direct')
        const rawBase = String(payload.baseBranch || '').trim()
        const effectiveBaseBranch = rawBase || (mode === 'direct' ? 'origin/master' : '')
        const existingOrder = await store.loadWorkflowOrder(workflowId)
        const status = payload.status || existingOrder?.status || '待派发'
        const rendered = await renderWorkflowPrompt({
          kind,
          platform,
          issue: payload.issue || null,
          pr: payload.pr || null,
          detail: payload.detail || null,
          autoPrompt: payload.autoPrompt || null,
          mode,
          baseBranch: effectiveBaseBranch,
          explicitBaseBranch: rawBase,
          worktreeBranch: payload.worktreeBranch || '',
          workflowId,
          orderFile: store.orderPath(workflowId),
          status,
          integration: payload.integration || null,
          prActionMode: payload.prActionMode || '',
          promptTemplatesPath,
        })
        return {
          ok: true,
          value: {
            ...rendered,
            workflowId,
            orderFile: store.orderPath(workflowId),
            status,
            mode,
            baseBranch: effectiveBaseBranch,
          },
        }
      }
      if (endpoint === 'getWorkflowOrder') {
        const order = await store.findWorkflowOrderForTask({
          workflowId: payload.workflowId || '',
          taskId: payload.taskId || '',
          branch: payload.branch || '',
        })
        const resolvedSlug = payload.featureSlug || order?.integration?.featureSlug || ''
        const coordination = resolvedSlug ? await store.loadIntegrationCoordination(resolvedSlug) : null
        return {
          ok: true,
          value: {
            order,
            filePath: order ? store.orderPath(order.workflowId) : '',
            coordination,
            coordinationFile: resolvedSlug ? store.coordinationPath(resolvedSlug) : '',
          },
        }
      }
      if (endpoint === 'preflightTaskSubmission') {
        const result = await preflightWorkflowReuse({
          workflowStore: store,
          workflowId: payload.workflowId || '',
          taskId: payload.taskId || '',
          serialNumber: payload.serialNumber || '',
          mode: payload.mode || '',
          baseBranch: payload.baseBranch || '',
          worktreeBranch: payload.worktreeBranch || '',
          integration: payload.integration || null,
        })
        return { ok: true, value: result }
      }
      if (endpoint === 'saveWorkflowOrder') {
        const saved = await store.saveWorkflowOrder(payload.order || payload, {
          transitionReason: payload.transitionReason || '',
        })
        return { ok: true, value: saved }
      }
      if (endpoint === 'getIntegrationCoordination') {
        const coordination = await store.loadIntegrationCoordination(payload.featureSlug)
        return { ok: true, value: { featureSlug: payload.featureSlug, coordination } }
      }
      if (endpoint === 'saveIntegrationCoordination') {
        const saved = await store.saveIntegrationCoordination(payload)
        return { ok: true, value: saved }
      }
      if (endpoint === 'prepareReviewHandoff') {
        const existingOrder = await store.loadWorkflowOrder(payload.workflowId)
        const mode = payload.mode || existingOrder?.mode || 'direct'
        const reviewWorktree = payload.reviewWorktree || existingOrder?.workspace?.path || '/Users/tester/project/worktrees/app-repo/feat-demo'
        const reviewBranch = payload.reviewBranch || existingOrder?.workspace?.branch || 'feat/demo'
        const baseBranch = payload.baseBranch || existingOrder?.baseBranch || 'origin/master'
        const packet = buildReviewHandoffPacket({
          repositoryDir: existingOrder?.workspace?.repositoryDir || reviewWorktree,
          reviewWorktree,
          reviewBranch,
          baseBranch,
          mode,
          specRef: payload.specRef || existingOrder?.specRef || '',
          taskName: payload.taskName || existingOrder?.target?.title || '',
          taskUrl: payload.taskUrl || existingOrder?.target?.url || '',
          orderFile: store.orderPath(payload.workflowId),
          coordinationFile: existingOrder?.integration?.featureSlug ? store.coordinationPath(existingOrder.integration.featureSlug) : '',
          selfReportedVerification: payload.selfReportedVerification || '',
          reviewHead: payload.reviewHead || reviewHead,
          topology: payload.topology || 'single-agent',
        })
        const fixedPrompt = renderSingleAgentReviewPrompt(packet)
        const dualBotRequest = renderDualBotReviewRequest(packet)
        const saved = await store.saveWorkflowOrder({
          ...(existingOrder || {}),
          workflowId: payload.workflowId,
          status: '待质量评审',
          specRef: packet.specRef,
          review: { status: '待质量评审', topology: packet.topology, expectedHead: packet.reviewHead, packet },
        }, { transitionReason: '发起独立只读质量评审交接' })
        return {
          ok: true,
          value: {
            workflowId: saved.workflowId,
            filePath: saved.filePath,
            order: saved.order,
            packet,
            fixedPrompt,
            dualBotRequest,
            status: '待质量评审',
            canSpawnReadonlyContext: false,
          },
        }
      }
      if (endpoint === 'verifyReviewReport') {
        const existingOrder = await store.loadWorkflowOrder(payload.workflowId)
        const verification = verifyDualBotReviewReport({
          reportText: payload.reportText,
          currentHead: payload.currentHead || existingOrder?.review?.expectedHead || reviewHead,
          expectedBranch: payload.expectedBranch || existingOrder?.review?.packet?.reviewBranch || existingOrder?.workspace?.branch || '',
        })
        if (!verification.valid) {
          return { ok: true, value: { verification, order: existingOrder } }
        }
        const saved = await store.saveWorkflowOrder({
          ...existingOrder,
          workflowId: payload.workflowId,
          status: verification.nextStatus,
          review: {
            ...(existingOrder.review || {}),
            status: verification.nextStatus,
            lastReport: { ...verification, verifiedAt: new Date().toISOString() },
          },
        }, { transitionReason: `独立评审结论：${verification.conclusion}` })
        return { ok: true, value: { verification, order: saved.order, filePath: saved.filePath } }
      }
      return null
    } catch (error) {
      return {
        ok: false,
        error: {
          code: error?.code || 'internal',
          message: error?.message || String(error),
        },
      }
    }
  }

  function handle(endpoint, payload = {}) {
    const p = handleInner(endpoint, payload)
    inFlight.add(p)
    p.finally(() => { inFlight.delete(p) })
    return p
  }

  return {
    tmpDir,
    workflowDir,
    store,
    handle,
    async cleanup() {
      if (inFlight.size > 0) {
        await Promise.allSettled([...inFlight])
      }
      await rm(tmpDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 40 })
    },
  }
}

/**
 * Minimal hook-driven renderer: function components are invoked with an
 * injected useState queue so the real JSX tree renders without a DOM.
 */
function harness({ primitivesMock = {} } = {}) {
  let definition
  const context = {
    window: { __ModuleLoader__: { load(value) { definition = value } } },
    console, AbortController, Intl, Date, URL,
  }
  vm.runInNewContext(source, context)

  let queue = []
  let index = 0
  const React = {
    createElement(type, props, ...children) { return { type, props: props || {}, children } },
    useState(initial) {
      const slot = queue[index++]
      if (Array.isArray(slot)) return slot
      return [typeof initial === 'function' ? initial() : initial, () => {}]
    },
    useEffect() {},
    useCallback(fn) { return fn },
    useSyncExternalStore(subscribe, getSnapshot) { return getSnapshot() },
    useId() { return 'test-id' },
    useRef() { return { current: null } },
    __setQueue(next) { queue = next || []; index = 0 },
  }
  const plugin = definition.factory((name) => {
    if (name === 'react') return React
    if (name === '@deepseek-ai/dsh-client-ui-primitives') return primitivesMock
    throw new Error(`Unexpected require: ${name}`)
  })

  const registrations = []
  const form = {
    getSnapshot: () => ({ ...form.snapshot }),
    subscribe: () => () => {},
    set: async () => true,
    mutate: async () => true,
    snapshot: { status: 'ready', writable: true, value: undefined },
  }
  const ctx = {
    effect(setup) { return setup() },
    locale: {
      register() { return () => {} },
      bind() { return key => zhDict[key] ?? key },
    },
    configForms: { get: () => form },
    remote: { credentials: {} },
    connection: { rpc: { call: async () => ({ ok: true, value: {} }) } },
    layout: {
      panelInfo: { getSnapshot: () => ({ activePanelId: null }) },
      selectPanel() {},
    },
    slots: {
      inject(owner, setup) { return setup() },
      register(options, component) {
        registrations.push({ options, component })
        return () => {}
      },
    },
  }
  plugin.apply(ctx)
  const main = registrations.find(item => item.options.name === 'main')
  const mainProps = {
    t: key => zhDict[key] ?? key,
    ...(typeof main.options.inject === 'function' ? main.options.inject() : {}),
  }
  assert.ok(main)
  const props = { ...main.options.inject(), t: key => zhDict[key] ?? key }

  function render(stateMap) {
    const texts = []
    const nodes = []
    const visit = (node) => {
      if (node === null || node === undefined || node === false || node === true) return
      if (Array.isArray(node)) { node.forEach(visit); return }
      if (typeof node === 'string' || typeof node === 'number') { texts.push(String(node)); return }
      if (typeof node !== 'object') return
      const { type, props: nodeProps, children } = node
      if (typeof type === 'function') {
        React.__setQueue(stateMap[type.name] || [])
        visit(type({ ...nodeProps, children }))
        return
      }
      nodes.push({ tag: type, props: nodeProps || {} })
      if (nodeProps?.anchor) visit(nodeProps.anchor)
      if (nodeProps?.footer) visit(nodeProps.footer)
      children.forEach(visit)
    }
    visit(React.createElement(main.component, props))
    return { text: texts.join(' '), texts, nodes }
  }

  return { render, form }
}

function makeIssue(overrides = {}) {
  return {
    id: 'issue-1',
    title: '修复登录超时',
    subject: '修复登录超时',
    serialNumber: 'EWUX-3759',
    status: { id: '100010', name: '处理中', displayName: '处理中', nameEn: 'In Progress' },
    statusStageId: '2',
    workitemType: { id: 'type-task', name: '任务' },
    categoryId: 'Task',
    space: { id: 'proj-1', name: '项目一' },
    assignedTo: { id: 'u1', name: '宋传伟' },
    participants: [{ id: 'u2', name: '周冬伟' }],
    creator: { id: 'u1', name: '宋传伟' },
    gmtCreate: '2026-11-18T09:00:00.000Z',
    gmtModified: '2026-11-19T10:00:00.000Z',
    relations: ['assigned', 'participant'],
    description: '## 任务内容\n把登录超时从 **30s** 改成 `60s`。\n- 检查网关超时',
    formatType: 'MARKDOWN',
    customFieldValues: [{
      fieldId: 'priority', fieldName: '优先级', fieldFormat: 'list',
      values: [{ identifier: 'high', displayValue: '高' }],
      displayValues: ['高'], displayValue: '高',
    }],
    ...overrides,
  }
}

function issueData(overrides = {}) {
  const item = makeIssue()
  return {
    user: { id: 'u1', name: '宋传伟' },
    organizations: [{ id: 'org-1', name: '我的组织' }],
    projects: [{ id: 'proj-1', name: '项目一' }],
    selectedOrganizationId: 'org-1',
    selectedProjectId: 'all',
    scope: 'all',
    items: [item],
    totalCount: 1,
    truncated: true,
    stats: { projectsSearched: 1, itemsReturned: 1 },
    ...overrides,
  }
}

function pageStates(data, {
  modal = { kind: 'closed', accountId: '', returnToList: false },
  setModal = () => {},
  deletingId = '',
  platform = 'github',
  username = '',
  selectedIssueId = 'issue-1',
  countState = { status: 'ready', total: null, truncated: false },
  cloneState = { status: 'idle', issue: null, actionKind: 'start', baseDir: '', results: [], error: '' },
  issueStateOverrides = {},
  detailItem = null,
} = {}) {
  return {
    GitWorkbenchPage: [
      [modal, setModal],
      [deletingId, () => {}],
      [platform, () => {}],
      [username, () => {}],
      ['', () => {}],
      [false, () => {}],
      [false, () => {}],
      ['', () => {}],
    ],
    IssueWorkbench: [
      ['', () => {}],
      ['all', () => {}],
      [0, () => {}],
      [selectedIssueId, () => {}],
      [{ status: 'ready', data, error: '', loadingMore: false, loadMoreError: '', ...issueStateOverrides }, () => {}],
      [countState, () => {}],
      [cloneState, () => {}],
    ],
    IssueDetailPane: [
      [{ status: 'ready', detail: detailItem || data.items[0], error: '' }, () => {}],
    ],
  }
}

function accountSnapshot(extra = []) {
  return {
    status: 'ready', writable: true,
    value: {
      accounts: [
        { id: 'acc-1', platform: 'codeup', username: 'tester' },
        ...extra,
      ],
      selectedAccountId: 'acc-1',
    },
  }
}

test('renders left-right split workbench, Markdown description, total count, and safe Yunxiao link', () => {
  const { render, form } = harness()
  form.snapshot = accountSnapshot()
  const data = issueData()
  const { text, texts, nodes } = render(pageStates(data))

  for (const expected of [
    '修复登录超时', 'EWUX-3759', '处理中', '任务', '项目一', '宋传伟', '周冬伟',
    '任务内容', '把登录超时从', '30s', '60s', '检查网关超时',
    '优先级', '高', '负责人', '参与人',
    '共 1+ 个工作项', '结果可能不完整', '在云效中打开', '任务描述', '其他字段', '更新时间',
  ]) {
    assert.ok(text.includes(expected), `missing rendered text: ${expected}`)
  }
  assert.equal(text.includes('我负责或参与'), false)
  assert.equal(texts.includes('Codeup 工作项'), false)

  // Account tools sit in the bottom-left toolbar rather than the top-right header
  const headerIdx = nodes.findIndex(node => node.tag === 'header')
  const toolbarIdx = nodes.findIndex(node => String(node.props.className).includes('__issueToolbar'))
  const toolbarLeftIdx = nodes.findIndex(node => String(node.props.className).includes('__issueToolbarLeft'))
  const accountToolsIdx = nodes.findIndex(node => String(node.props.className).includes('__accountTools'))
  assert.ok(headerIdx >= 0 && toolbarIdx > headerIdx && toolbarLeftIdx > toolbarIdx && accountToolsIdx > toolbarLeftIdx)

  // Split layout containers
  assert.ok(nodes.some(node => String(node.props.className).includes('__split')))
  assert.ok(nodes.some(node => String(node.props.className).includes('__listPane')))
  assert.ok(nodes.some(node => String(node.props.className).includes('__detailPane')))

  // Markdown rendered as semantic elements (fallback renderer) with zero raw HTML injection
  assert.ok(nodes.some(node => node.tag === 'h2'))
  assert.ok(nodes.some(node => node.tag === 'strong'))
  assert.ok(nodes.some(node => node.tag === 'code'))
  assert.ok(nodes.some(node => node.tag === 'ul'))
  assert.equal(nodes.some(node => Object.hasOwn(node.props, 'dangerouslySetInnerHTML')), false)

  // Header does NOT apply --dsh-frame-top-clearance pushing layout down
  const styleNode = nodes.find(node => node.tag === 'style')
  assert.ok(styleNode)
  assert.equal(text.includes('dsh-frame-top-clearance'), false)

  const links = nodes.filter(node => node.tag === 'a')
  assert.equal(links.length, 1)
  assert.equal(
    links[0].props.href,
    'https://devops.aliyun.com/projex/project/proj-1/task/issue-1',
  )
  assert.equal(links[0].props.target, '_blank')
  assert.equal(links[0].props.rel, 'noopener noreferrer')
})

test('uses DSH native Menu, Modal, and MarkdownText primitives when available', () => {
  const menuCalls = []
  const modalCalls = []
  const markdownCalls = []
  const primitivesMock = {
    Menu: function MockMenu(props) {
      menuCalls.push(props)
      return { type: 'dsh-menu', props, children: [] }
    },
    Modal: function MockModal(props) {
      modalCalls.push(props)
      return { type: 'dsh-modal', props, children: [props.children] }
    },
    MarkdownText: function MockMarkdownText(props) {
      markdownCalls.push(props)
      return { type: 'dsh-markdown', props, children: [props.text] }
    },
  }
  const { render, form } = harness({ primitivesMock })
  form.snapshot = accountSnapshot()
  const data = issueData()
  const { nodes } = render(pageStates(data, { modal: { kind: 'add', accountId: '', returnToList: false } }))

  // Account selector, view mode selector, org selector, project selector, and form platform selector all use DSH native Menu
  assert.equal(menuCalls.length, 5)
  assert.equal(nodes.some(node => node.tag === 'select'), false)
  // Modal uses DSH native Modal
  assert.equal(modalCalls.length, 1)
  assert.equal(modalCalls[0].title, '新增 Git 账户')
  // Markdown description uses DSH native MarkdownText
  assert.equal(markdownCalls.length, 1)
  assert.ok(markdownCalls[0].text.includes('## 任务内容'))
})

test('derives Start/Continue buttons and status badge styles from statusStageId while displaying raw status names', () => {
  const { render, form } = harness()
  form.snapshot = accountSnapshot()
  const items = [
    makeIssue({ id: 'i-todo', title: '待处理任务', statusStageId: '1', status: { name: '待处理', displayName: '待处理', nameEn: 'To Do' } }),
    makeIssue({ id: 'i-custom-open', title: '自定义初始任务', statusStageId: '1', status: { name: '自定义初始态', displayName: '自定义初始态', nameEn: null } }),
    makeIssue({ id: 'i-doing', title: '处理中任务', statusStageId: '2', status: { name: '处理中', displayName: '处理中', nameEn: 'In Progress' } }),
    makeIssue({ id: 'i-selftested', title: '已自测任务', statusStageId: '2', status: { name: '已自测', displayName: '已自测', nameEn: null } }),
    makeIssue({ id: 'i-fixed', title: '已修复缺陷', statusStageId: '3', status: { name: '已修复', displayName: '已修复', nameEn: 'Fixed' } }),
    makeIssue({ id: 'i-done', title: '已完成任务', statusStageId: '4', status: { name: '已完成', displayName: '已完成', nameEn: 'Done' } }),
    makeIssue({ id: 'i-canceled', title: '已取消任务', statusStageId: '5', status: { name: '已取消', displayName: '已取消', nameEn: 'Canceled' } }),
  ]
  const data = issueData({ items, totalCount: items.length, truncated: false })
  const { nodes, text } = render(pageStates(data, {
    selectedIssueId: 'i-fixed',
    detailItem: items[4],
  }))

  for (const label of ['待处理', '自定义初始态', '处理中', '已自测', '已修复', '已完成', '已取消']) {
    assert.ok(text.includes(label), `missing raw status label: ${label}`)
  }

  const actionButtons = nodes.filter(node => node.tag === 'button' && String(node.props.className).includes('__taskActionBtn'))
  assert.deepEqual(
    actionButtons.map(btn => btn.props['data-action']),
    ['start', 'start', 'continue', 'continue'],
  )

  const detailIdx = nodes.findIndex(node => String(node.props.className).includes('__detailHeaderMeta'))
  assert.ok(detailIdx >= 0)
  const listStatusBadges = nodes.slice(0, detailIdx).filter(node =>
    node.tag === 'span'
    && String(node.props.className).includes('__issueBadge')
    && !node.props['data-workitem-kind']
    && !String(node.props.className).includes('__issueBadgeRelation'),
  )
  assert.deepEqual(
    listStatusBadges.map(node => node.props.className),
    [
      'dsh-dev-dashboard__issueBadge',
      'dsh-dev-dashboard__issueBadge',
      'dsh-dev-dashboard__issueBadge dsh-dev-dashboard__issueBadgeActive',
      'dsh-dev-dashboard__issueBadge dsh-dev-dashboard__issueBadgeActive',
      'dsh-dev-dashboard__issueBadge dsh-dev-dashboard__issueBadgeVerify',
      'dsh-dev-dashboard__issueBadge dsh-dev-dashboard__issueBadgeDone',
      'dsh-dev-dashboard__issueBadge',
    ],
  )

  const detailTitleIdx = nodes.findIndex((node, idx) => idx > detailIdx && String(node.props.className).includes('__detailTitle'))
  const detailBadges = nodes.slice(detailIdx, detailTitleIdx).filter(node =>
    node.tag === 'span' && String(node.props.className).includes('__issueBadge'),
  )
  assert.ok(detailBadges.some(node => node.props.className === 'dsh-dev-dashboard__issueBadge dsh-dev-dashboard__issueBadgeVerify'))
})

test('renders distinct workitem type badges for bugs, tasks, and requirements', () => {
  const { render, form } = harness()
  form.snapshot = accountSnapshot()
  const items = [
    makeIssue({ id: 'i-bug', title: '登录报错', categoryId: 'Bug', workitemType: { id: 'type-bug', name: '缺陷' } }),
    makeIssue({ id: 'i-task', title: '接口联调', categoryId: 'Task', workitemType: { id: 'type-task', name: '任务' } }),
    makeIssue({ id: 'i-req', title: '支持扫码', categoryId: 'Req', workitemType: null }),
    makeIssue({ id: 'i-en-bug', title: '空指针异常', categoryId: 'Bug', workitemType: { id: 'type-bug-en', name: 'Bug' } }),
  ]
  const data = issueData({ items, totalCount: items.length, truncated: false })
  const { text, nodes } = render(pageStates(data, { selectedIssueId: 'i-bug' }))

  assert.ok(text.includes('缺陷'))
  assert.ok(text.includes('任务'))
  assert.ok(text.includes('需求'))

  const typeBadges = nodes.filter(node => node.tag === 'span' && node.props['data-workitem-kind'])
  assert.equal(typeBadges.length, 4)
  assert.deepEqual(
    typeBadges.map(node => ({ kind: node.props['data-workitem-kind'], className: node.props.className })),
    [
      { kind: 'bug', className: 'dsh-dev-dashboard__issueBadge dsh-dev-dashboard__issueBadgeTypeBug' },
      { kind: 'task', className: 'dsh-dev-dashboard__issueBadge dsh-dev-dashboard__issueBadgeTypeTask' },
      { kind: 'req', className: 'dsh-dev-dashboard__issueBadge dsh-dev-dashboard__issueBadgeTypeReq' },
      { kind: 'bug', className: 'dsh-dev-dashboard__issueBadge dsh-dev-dashboard__issueBadgeTypeBug' },
    ],
  )
})

test('account management modal lists all Git platform accounts for individual edit and delete', () => {
  const { render, form } = harness()
  form.snapshot = accountSnapshot([{ id: 'acc-2', platform: 'github', username: 'octocat' }])
  const data = issueData()

  // Toolbar shows manage accounts button without a redundant standalone add button
  const toolbarModalCalls = []
  const closedRender = render(pageStates(data, { setModal: next => toolbarModalCalls.push(next) }))
  assert.ok(closedRender.text.includes('管理账户'))
  assert.equal(closedRender.texts.includes('新增'), false)
  const toolbarManageBtn = closedRender.nodes.find(
    node => node.tag === 'button' && node.props['aria-label'] === '管理账户',
  )
  assert.ok(toolbarManageBtn)
  toolbarManageBtn.props.onClick()
  assert.deepEqual(
    JSON.parse(JSON.stringify(toolbarModalCalls)),
    [{ kind: 'list', accountId: '', returnToList: false }],
  )

  // Account list modal displays all configured accounts
  const listRender = render(pageStates(data, {
    modal: { kind: 'list', accountId: '', returnToList: false },
  }))
  assert.ok(listRender.text.includes('Codeup'))
  assert.ok(listRender.text.includes('tester'))
  assert.ok(listRender.text.includes('GitHub'))
  assert.ok(listRender.text.includes('octocat'))
  const rows = listRender.nodes.filter(node => node.tag === 'li' && String(node.props.className).includes('__accountRow'))
  assert.equal(rows.length, 2)

  // Deleting a specific account shows confirmation inside the modal
  const deleteRender = render(pageStates(data, {
    modal: { kind: 'list', accountId: '', returnToList: false },
    deletingId: 'acc-2',
  }))
  assert.ok(deleteRender.text.includes('删除账户：GitHub · octocat'))
  assert.ok(deleteRender.text.includes('此操作无法撤销'))
  assert.ok(deleteRender.text.includes('确认删除'))

  // Editing an individual account pre-fills that account and treats token as optional
  const editRender = render(pageStates(data, {
    modal: { kind: 'edit', accountId: 'acc-2', returnToList: true },
    platform: 'github',
    username: 'octocat',
  }))
  assert.ok(editRender.text.includes('编辑 Git 账户'))
  assert.ok(editRender.text.includes('返回列表'))
  assert.ok(editRender.text.includes('保存修改'))
  const tokenInputs = editRender.nodes.filter(node => node.tag === 'input' && node.props.type === 'password')
  assert.equal(tokenInputs.length, 1)
  assert.equal(tokenInputs[0].props.required, false)
  const usernameInput = editRender.nodes.find(
    node => node.tag === 'input' && node.props.type === 'text' && String(node.props.id || '').endsWith('-username'),
  )
  assert.equal(usernameInput.props.value, 'octocat')
})

test('empty state without accounts unifies on manage accounts modal', () => {
  const { render, form } = harness()
  form.snapshot = {
    status: 'ready', writable: true,
    value: { accounts: [], selectedAccountId: '' },
  }
  const emptyModalCalls = []
  const emptyRender = render(pageStates(issueData(), { setModal: next => emptyModalCalls.push(next) }))
  assert.ok(emptyRender.text.includes('还没有 Git 账户'))
  assert.ok(emptyRender.text.includes('管理账户'))
  assert.equal(emptyRender.texts.includes('新增 Git 账户'), false)
  assert.equal(emptyRender.texts.includes('新增'), false)
  const emptyManageBtn = emptyRender.nodes.find(
    node => node.tag === 'button' && node.props['aria-label'] === '管理账户',
  )
  assert.ok(emptyManageBtn)
  emptyManageBtn.props.onClick()
  assert.deepEqual(
    JSON.parse(JSON.stringify(emptyModalCalls)),
    [{ kind: 'list', accountId: '', returnToList: false }],
  )

  // Opening the manage accounts modal when empty shows the empty list state and add action inside
  const listModalCalls = []
  const emptyListRender = render(pageStates(issueData(), {
    modal: { kind: 'list', accountId: '', returnToList: false },
    setModal: next => listModalCalls.push(next),
  }))
  assert.ok(emptyListRender.text.includes('管理 Git 账户'))
  assert.ok(emptyListRender.text.includes('当前没有已配置的 Git 账户。'))
  assert.ok(emptyListRender.text.includes('新增 Git 账户'))
  const addInModalBtn = emptyListRender.nodes.find(
    node => node.tag === 'button'
      && node.props.className === 'dsh-dev-dashboard__button'
      && typeof node.props.onClick === 'function',
  )
  assert.ok(addInModalBtn)
  addInModalBtn.props.onClick()
  assert.deepEqual(
    JSON.parse(JSON.stringify(listModalCalls)),
    [{ kind: 'add', accountId: '', returnToList: true }],
  )
})

test('encodes every Yunxiao URL segment, maps categories, and shows unsupported notice for other platforms', () => {
  const { render, form } = harness()
  const data = issueData({
    projects: [{ id: 'proj/../bad', name: '项目一' }],
  })
  data.items[0].id = 'issue/../evil?x=1'
  data.items[0].space = { id: 'proj/../bad', name: '项目一' }

  form.snapshot = accountSnapshot()
  const encoded = render(pageStates(data, { selectedIssueId: 'issue/../evil?x=1' }))
  const link = encoded.nodes.find(node => node.tag === 'a')
  assert.ok(link)
  assert.equal(
    link.props.href,
    'https://devops.aliyun.com/projex/project/proj%2F..%2Fbad/task/issue%2F..%2Fevil%3Fx%3D1',
  )
  assert.equal(link.props.href.includes('../'), false)
  assert.equal(link.props.href.includes('?x=1'), false)

  for (const [categoryId, expectedPath] of [['Req', 'req'], ['Bug', 'bug'], ['Task', 'task']]) {
    const typedData = issueData({ items: [makeIssue({ categoryId })] })
    const typedLink = render(pageStates(typedData)).nodes.find(node => node.tag === 'a')
    assert.equal(
      typedLink?.props.href,
      `https://devops.aliyun.com/projex/project/proj-1/${expectedPath}/issue-1`,
    )
  }

  const unknownCategoryData = issueData({
    items: [makeIssue({ categoryId: '../../evil', workitemType: { id: 'custom', name: '自定义' } })],
  })
  assert.equal(render(pageStates(unknownCategoryData)).nodes.some(node => node.tag === 'a'), false)

  form.snapshot = {
    status: 'ready', writable: true,
    value: {
      accounts: [{ id: 'acc-2', platform: 'gitlab', username: 'tester' }],
      selectedAccountId: 'acc-2',
    },
  }
  const unsupported = render(pageStates(data))
  assert.ok(unsupported.text.includes('该平台尚未接入 Issue 获取'))
  assert.ok(unsupported.text.includes('管理账户'))
  assert.ok(unsupported.nodes.some(node => String(node.props.className).includes('__accountTools')))
  assert.equal(unsupported.nodes.some(node => node.tag === 'a'), false)
})

test('renders GitHub issue workbench with owner/repository filters, labels, and safe GitHub links', () => {
  const { render, form } = harness()
  form.snapshot = {
    status: 'ready',
    writable: true,
    value: {
      accounts: [{ id: 'acc-gh', platform: 'github', username: 'octocat' }],
      selectedAccountId: 'acc-gh',
    },
  }
  const ghIssue = makeIssue({
    id: 'octocat/my-repo#12',
    organizationId: 'octocat',
    title: 'Add dark mode',
    subject: 'Add dark mode',
    serialNumber: '#12',
    status: { id: 'open', name: 'Open', displayName: 'Open', nameEn: 'Open' },
    statusStageId: '1',
    categoryId: 'Req',
    workitemType: { id: 'req', name: 'Feature' },
    space: { id: 'octocat/my-repo', name: 'octocat/my-repo' },
    labels: [{ id: '1', name: 'enhancement' }, { id: '2', name: 'ui' }],
    webUrl: 'https://github.com/octocat/my-repo/issues/12',
    relations: ['participant'],
  })
  const ghData = issueData({
    organizations: [{ id: 'octocat', name: 'octocat' }],
    projects: [{ id: 'octocat/my-repo', name: 'octocat/my-repo' }],
    selectedOrganizationId: 'all',
    selectedProjectId: 'all',
    items: [ghIssue],
    totalCount: 1,
    truncated: false,
  })
  const rendered = render(pageStates(ghData, {
    selectedIssueId: 'octocat/my-repo#12',
    detailItem: ghIssue,
  }))

  for (const expected of [
    '全部所有者', '全部仓库', 'Add dark mode', '#12', 'Open', 'octocat/my-repo',
    '共 1 个 Issue', '在 GitHub 中打开', '仓库', '标签', 'enhancement、ui', '开始',
  ]) {
    assert.ok(rendered.text.includes(expected), `missing rendered GitHub text: ${expected}`)
  }
  assert.equal(rendered.text.includes('该平台尚未接入 Issue 获取'), false)

  const links = rendered.nodes.filter(node => node.tag === 'a')
  assert.equal(links.length, 1)
  assert.equal(links[0].props.href, 'https://github.com/octocat/my-repo/issues/12')

  // Reject non-GitHub URLs on GitHub accounts
  const evilIssue = { ...ghIssue, webUrl: 'https://evil.example/phish' }
  const evilRender = render(pageStates(issueData({ ...ghData, items: [evilIssue] }), {
    selectedIssueId: evilIssue.id,
    detailItem: evilIssue,
  }))
  assert.equal(evilRender.nodes.some(node => node.tag === 'a'), false)
})

test('renders total statistical count and pagination footer states', () => {
  const { render, form } = harness()
  form.snapshot = accountSnapshot()

  const moreData = issueData({
    items: Array.from({ length: 20 }, (_, i) => makeIssue({ id: `issue-${i + 1}`, title: `任务 ${i + 1}` })),
    totalCount: null,
    hasMore: true,
    nextCursor: { projectIndex: 0, page: 1, offset: 20, anchorId: 'issue-20' },
    truncated: false,
  })

  // Total count ready while partially loaded
  const countedRender = render(pageStates(moreData, {
    selectedIssueId: 'issue-1',
    countState: { status: 'ready', total: 86, truncated: false },
  }))
  assert.ok(countedRender.text.includes('共 86 个工作项（已加载 20）'))
  assert.ok(countedRender.text.includes('加载更多'))
  assert.ok(countedRender.nodes.some(node => String(node.props.className).includes('__loadMoreSentinel')))

  // While background count is still loading
  const countingRender = render(pageStates(moreData, {
    selectedIssueId: 'issue-1',
    countState: { status: 'loading', total: null, truncated: false },
  }))
  assert.ok(countingRender.text.includes('正在统计总数…'))

  // Loading more & error states
  const loadingMoreRender = render(pageStates(moreData, {
    selectedIssueId: 'issue-1',
    issueStateOverrides: { loadingMore: true },
  }))
  assert.ok(loadingMoreRender.text.includes('正在加载更多工作项…'))

  const errorMoreRender = render(pageStates(moreData, {
    selectedIssueId: 'issue-1',
    issueStateOverrides: { loadMoreError: '分页加载失败' },
  }))
  assert.ok(errorMoreRender.text.includes('分页加载失败'))
  assert.ok(errorMoreRender.text.includes('重试'))

  // All loaded
  const endData = issueData({ hasMore: false, nextCursor: null, totalCount: 1, truncated: false })
  const endRender = render(pageStates(endData, { selectedIssueId: 'issue-1' }))
  assert.ok(endRender.text.includes('共 1 个工作项'))
  assert.ok(endRender.text.includes('已加载全部工作项'))
  assert.equal(endRender.text.includes('加载更多'), false)
})

test('IssueWorkbench queries 20 items, fetches background total count, and loads next page on scroll', async () => {
  const rpcCalls = []
  const page1Items = Array.from({ length: 20 }, (_, i) => makeIssue({
    id: `issue-${i + 1}`,
    title: `工作项 ${i + 1}`,
  }))
  const page2Items = [
    makeIssue({ id: 'issue-20', title: '工作项 20', relations: ['participant'] }),
    ...Array.from({ length: 5 }, (_, i) => makeIssue({
      id: `issue-${21 + i}`,
      title: `工作项 ${21 + i}`,
    })),
  ]

  let definition
  const observers = []
  class FakeIntersectionObserver {
    constructor(callback) {
      this.callback = callback
      this.observed = []
      observers.push(this)
    }
    observe(target) { this.observed.push(target) }
    disconnect() {}
  }
  const fakeWindow = {
    __ModuleLoader__: { load(value) { definition = value } },
    innerHeight: 800,
    addEventListener() {},
    removeEventListener() {},
  }
  const context = {
    window: fakeWindow,
    IntersectionObserver: FakeIntersectionObserver,
    console, AbortController, Intl, Date, URL,
  }
  vm.runInNewContext(source, context)

  const stateSlots = []
  const refSlots = []
  const effectSlots = []
  let stateIdx = 0
  let refIdx = 0
  let effectIdx = 0
  let pendingEffects = []

  let scheduled = false
  function scheduleRerender() {
    if (scheduled) return
    scheduled = true
    queueMicrotask(() => {
      scheduled = false
      rerender()
    })
  }

  const React = {
    createElement(type, props, ...children) { return { type, props: props || {}, children } },
    useState(initial) {
      const idx = stateIdx++
      if (!(idx in stateSlots)) {
        stateSlots[idx] = typeof initial === 'function' ? initial() : initial
      }
      const setState = (updater) => {
        stateSlots[idx] = typeof updater === 'function' ? updater(stateSlots[idx]) : updater
        scheduleRerender()
      }
      return [stateSlots[idx], setState]
    },
    useRef(initial) {
      const idx = refIdx++
      if (!(idx in refSlots)) refSlots[idx] = { current: initial }
      return refSlots[idx]
    },
    useCallback(fn) { return fn },
    useEffect(effect, deps) {
      const idx = effectIdx++
      const prev = effectSlots[idx]
      const changed = !prev || !deps || deps.some((d, i) => !Object.is(d, prev.deps[i]))
      if (changed) {
        pendingEffects.push({ idx, effect, deps })
      }
    },
    useSyncExternalStore(subscribe, getSnapshot) { return getSnapshot() },
    useId() { return 'test-id' },
  }

  const plugin = definition.factory((name) => {
    if (name === 'react') return React
    if (name === '@deepseek-ai/dsh-client-ui-primitives') return {}
    throw new Error(`Unexpected require: ${name}`)
  })
  const registrations = []
  const rpc = {
    async call(_channel, endpoint, payload) {
      rpcCalls.push({ endpoint, payload })
      if (endpoint === 'load' && !payload.cursor) {
        return {
          ok: true,
          value: issueData({
            items: page1Items,
            totalCount: null,
            hasMore: true,
            nextCursor: { projectIndex: 0, page: 1, offset: 20, anchorId: 'issue-20' },
          }),
        }
      }
      if (endpoint === 'count') {
        return {
          ok: true,
          value: { total: 25, assigned: 20, participant: 5, truncated: false },
        }
      }
      if (endpoint === 'load' && payload.cursor) {
        return {
          ok: true,
          value: issueData({
            items: page2Items,
            totalCount: null,
            hasMore: false,
            nextCursor: null,
          }),
        }
      }
      throw new Error(`Unexpected RPC: ${endpoint}`)
    },
  }
  const ctx = {
    effect(setup) { return setup() },
    locale: { register() { return () => {} }, bind() { return key => zhDict[key] ?? key } },
    configForms: { get: () => ({ getSnapshot: () => accountSnapshot(), subscribe: () => () => {} }) },
    remote: { credentials: {} },
    connection: { rpc },
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
    slots: {
      inject(_owner, setup) { return setup() },
      register(options, component) { registrations.push({ options, component }); return () => {} },
    },
  }
  plugin.apply(ctx)
  const main = registrations.find(item => item.options.name === 'main')
  const mainProps = {
    t: key => zhDict[key] ?? key,
    ...(typeof main.options.inject === 'function' ? main.options.inject() : {}),
  }

  function findIssueWorkbench(node) {
    if (!node || typeof node !== 'object') return null
    if (Array.isArray(node)) {
      for (const child of node) {
        const found = findIssueWorkbench(child)
        if (found) return found
      }
      return null
    }
    if (typeof node.type === 'function' && node.type.name === 'IssueWorkbench') return node
    if (typeof node.type === 'function') return findIssueWorkbench(node.type({ ...node.props, children: node.children }))
    return findIssueWorkbench(node.children)
  }

  const mainTree = React.createElement(main.component, { ...main.options.inject(), t: key => zhDict[key] ?? key })
  const workbenchNode = findIssueWorkbench(mainTree)
  const IssueWorkbench = workbenchNode.type
  const workbenchProps = workbenchNode.props

  function attachRefs(node) {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) { node.forEach(attachRefs); return }
    if (node.props?.ref && typeof node.props.ref === 'object') {
      node.props.ref.current = {
        closest: () => null,
        getBoundingClientRect: () => ({ top: 1200, bottom: 1201 }),
      }
    }
    if (Array.isArray(node.children)) node.children.forEach(attachRefs)
  }

  function rerender() {
    stateIdx = 0
    refIdx = 0
    effectIdx = 0
    pendingEffects = []
    const tree = IssueWorkbench(workbenchProps)
    attachRefs(tree)
    const effectsToRun = pendingEffects
    pendingEffects = []
    for (const item of effectsToRun) {
      effectSlots[item.idx]?.cleanup?.()
      effectSlots[item.idx] = { deps: item.deps, cleanup: undefined }
      const cleanup = item.effect()
      effectSlots[item.idx].cleanup = typeof cleanup === 'function' ? cleanup : undefined
    }
  }

  rerender()
  await new Promise(resolve => setTimeout(resolve, 25))

  assert.equal(rpcCalls.length, 2)
  assert.equal(rpcCalls[0].endpoint, 'load')
  assert.equal(rpcCalls[0].payload.pageSize, 20)
  assert.equal(rpcCalls[1].endpoint, 'count')
  assert.equal(stateSlots[3], 'issue-1') // auto-selected first item
  assert.equal(stateSlots[4].data.items.length, 20)
  assert.equal(stateSlots[5].total, 25) // background total count resolved
  assert.ok(observers.length >= 1)

  // Trigger scroll intersection at the bottom sentinel on the latest active observer.
  observers.at(-1).callback([{ isIntersecting: true }])
  await new Promise(resolve => setTimeout(resolve, 25))

  assert.equal(rpcCalls.length, 3)
  assert.equal(rpcCalls[2].endpoint, 'load')
  assert.deepEqual(rpcCalls[2].payload.cursor, { projectIndex: 0, page: 1, offset: 20, anchorId: 'issue-20' })
  assert.equal(stateSlots[4].data.items.length, 25)
  assert.deepEqual(
    Array.from(stateSlots[4].data.items.find(item => item.id === 'issue-20').relations),
    ['assigned', 'participant'],
  )
  assert.equal(stateSlots[4].data.hasMore, false)
})

test('renders TaskCloneModal for empty repositories and multi-repo clone results', () => {
  const { render, form } = harness()
  form.snapshot = accountSnapshot()
  const issue = makeIssue({ id: 'issue-start', statusStageId: '1', serialNumber: 'PROJ-10' })
  const data = issueData({ items: [issue], totalCount: 1, truncated: false })

  const emptyModal = render(pageStates(data, {
    selectedIssueId: 'issue-start',
    cloneState: {
      status: 'empty',
      issue,
      actionKind: 'start',
      baseDir: '/Users/tester/project',
      results: [],
      error: '',
    },
  }))
  assert.ok(emptyModal.text.includes('开始任务 · PROJ-10'))
  assert.ok(emptyModal.text.includes('该任务没有关联仓库，请先去关联。'))

  const doneModal = render(pageStates(data, {
    selectedIssueId: 'issue-start',
    cloneState: {
      status: 'done',
      issue,
      actionKind: 'continue',
      baseDir: '/Users/tester/project',
      results: [
        {
          name: 'repo-one',
          path: 'repo-one',
          targetDir: '/Users/tester/project/worktrees/repo-one/feat-issue-start',
          status: 'cloned',
          branch: 'feat/issue-start',
          baseBranch: 'feature/base',
          worktree: true,
          worktreeCreated: true,
          error: '',
        },
        { name: 'repo-two', path: 'repo-two', targetDir: '/Users/tester/project/repo-two', status: 'exists', error: '' },
      ],
      error: '',
    },
  }))
  assert.ok(doneModal.text.includes('继续任务 · PROJ-10'))
  assert.ok(doneModal.text.includes('目标目录：/Users/tester/project'))
  assert.ok(doneModal.text.includes('repo-one'))
  assert.ok(doneModal.text.includes('已创建任务 worktree'))
  assert.ok(doneModal.text.includes('开发分支：feature/base → feat/issue-start'))
  assert.ok(doneModal.text.includes('repo-two'))
  assert.ok(doneModal.text.includes('已存在，已跳过'))
})

test('clicking Start or Continue selects the issue and triggers cloneRepos RPC', async () => {
  const wf = await createRealWorkflowBackend()
  try {
  const rpcCalls = []
  const startIssue = makeIssue({ id: 'issue-start', serialNumber: 'TASK-START', title: '待开始任务', statusStageId: '1' })
  const continueIssue = makeIssue({ id: 'issue-continue', serialNumber: 'TASK-CONT', title: '进行中任务', statusStageId: '2', categoryId: 'Bug', workitemType: { id: 'bug', name: '缺陷' } })

  let definition
  const context = {
    window: {
      __ModuleLoader__: { load(value) { definition = value } },
      innerHeight: 800,
      addEventListener() {},
      removeEventListener() {},
    },
    console, AbortController, Intl, Date, URL,
  }
  vm.runInNewContext(source, context)

  const stateSlots = []
  const refSlots = []
  const effectSlots = []
  let stateIdx = 0
  let refIdx = 0
  let effectIdx = 0
  let pendingEffects = []
  let latestTree = null

  let scheduled = false
  function scheduleRerender() {
    if (scheduled) return
    scheduled = true
    queueMicrotask(() => {
      scheduled = false
      rerender()
    })
  }

  const React = {
    createElement(type, props, ...children) { return { type, props: props || {}, children } },
    useState(initial) {
      const idx = stateIdx++
      if (!(idx in stateSlots)) stateSlots[idx] = typeof initial === 'function' ? initial() : initial
      const setState = (updater) => {
        stateSlots[idx] = typeof updater === 'function' ? updater(stateSlots[idx]) : updater
        scheduleRerender()
      }
      return [stateSlots[idx], setState]
    },
    useRef(initial) {
      const idx = refIdx++
      if (!(idx in refSlots)) refSlots[idx] = { current: initial }
      return refSlots[idx]
    },
    useCallback(fn) { return fn },
    useEffect(effect, deps) {
      const idx = effectIdx++
      const prev = effectSlots[idx]
      const changed = !prev || !deps || deps.some((d, i) => !Object.is(d, prev.deps[i]))
      if (changed) pendingEffects.push({ idx, effect, deps })
    },
    useSyncExternalStore(_sub, getSnapshot) { return getSnapshot() },
    useId() { return 'test-id' },
  }

  const plugin = definition.factory((name) => {
    if (name === 'react') return React
    if (name === '@deepseek-ai/dsh-client-ui-primitives') return {}
    throw new Error(`Unexpected require: ${name}`)
  })
  const registrations = []
  const rpc = {
    async call(_channel, endpoint, payload) {
      rpcCalls.push({ endpoint, payload })
      if (endpoint === 'load') {
        return {
          ok: true,
          value: issueData({ items: [startIssue, continueIssue], totalCount: 2, hasMore: false, truncated: false }),
        }
      }
      if (endpoint === 'detail') {
        return {
          ok: true,
          value: makeIssue({
            id: payload.issueId,
            description: '完整描述：把登录超时改为 60s',
          }),
        }
      }
      if (endpoint === 'cloneRepos') {
        if (payload.issueId === 'issue-start') {
          return { ok: true, value: { empty: true, baseDir: '/Users/tester/project', results: [] } }
        }
        return {
          ok: true,
          value: {
            empty: false,
            baseDir: '/Users/tester/project',
            results: [{ name: 'app-repo', path: 'app-repo', targetDir: '/Users/tester/project/app-repo', status: 'cloned', error: '' }],
          },
        }
      }
      const wfRes = await wf.handle(endpoint, payload)
      if (wfRes) return wfRes
      throw new Error(`Unexpected RPC: ${endpoint}`)
    },
  }
  const createdWorkspaces = []
  const openedWorkspaces = []
  let workspaceOpenError = null
  const workspaces = {
    async create(input) {
      createdWorkspaces.push(input)
      return { workspaceId: `ws-${createdWorkspaces.length}`, path: input.path, title: input.path }
    },
  }
  const uiWorkspace = {
    async openWorkspace(workspaceId) {
      openedWorkspaces.push(workspaceId)
      if (workspaceOpenError) throw workspaceOpenError
    },
  }
  const sessionCalls = { create: [], prompt: [], rename: [] }
  const sessionRemote = {
    async create(request) {
      sessionCalls.create.push(request)
      return { ok: true, value: { sessionId: 'sess-1' } }
    },
    async prompt(request) {
      sessionCalls.prompt.push(request)
      return { ok: true, value: { accepted: true } }
    },
    async rename(request) {
      sessionCalls.rename.push(request)
      return { ok: true, value: { title: request.title, seq: 1 } }
    },
  }
  plugin.apply({
    effect(setup) { return setup() },
    locale: { register() { return () => {} }, bind() { return key => zhDict[key] ?? key } },
    configForms: {
      get: () => ({
        getSnapshot: () => ({
          ...accountSnapshot(),
          value: { ...accountSnapshot().value, autoPrompt: { confirmBeforeSend: false } },
        }),
        subscribe: () => () => {},
      }),
    },
    remote: { credentials: {}, session: sessionRemote },
    connection: { rpc },
    workspaces,
    uiWorkspace,
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
    slots: {
      inject(_owner, setup) { return setup() },
      register(options, component) { registrations.push({ options, component }); return () => {} },
    },
  })

  const main = registrations.find(item => item.options.name === 'main')
  const mainProps = {
    t: key => zhDict[key] ?? key,
    ...(typeof main.options.inject === 'function' ? main.options.inject() : {}),
  }
  function findIssueWorkbench(node) {
    if (!node || typeof node !== 'object') return null
    if (Array.isArray(node)) {
      for (const child of node) {
        const found = findIssueWorkbench(child)
        if (found) return found
      }
      return null
    }
    if (typeof node.type === 'function' && node.type.name === 'IssueWorkbench') return node
    if (typeof node.type === 'function') return findIssueWorkbench(node.type({ ...node.props, children: node.children }))
    return findIssueWorkbench(node.children)
  }
  const mainTree = React.createElement(main.component, { ...main.options.inject(), t: key => zhDict[key] ?? key })
  const workbenchNode = findIssueWorkbench(mainTree)
  const IssueWorkbench = workbenchNode.type
  const workbenchProps = workbenchNode.props

  function collectButtons(node, list = []) {
    if (!node || typeof node !== 'object') return list
    if (Array.isArray(node)) { node.forEach(child => collectButtons(child, list)); return list }
    if (typeof node.type === 'function') {
      if (node.type.name === 'IssueListItem') {
        collectButtons(node.type({ ...node.props, children: node.children }), list)
      }
      return list
    }
    if (node.type === 'button' && String(node.props?.className).includes('__taskActionBtn')) {
      list.push(node)
    }
    if (Array.isArray(node.children)) node.children.forEach(child => collectButtons(child, list))
    return list
  }

  function rerender() {
    stateIdx = 0
    refIdx = 0
    effectIdx = 0
    pendingEffects = []
    latestTree = IssueWorkbench(workbenchProps)
    const effectsToRun = pendingEffects
    pendingEffects = []
    for (const item of effectsToRun) {
      effectSlots[item.idx]?.cleanup?.()
      effectSlots[item.idx] = { deps: item.deps, cleanup: undefined }
      const cleanup = item.effect()
      effectSlots[item.idx].cleanup = typeof cleanup === 'function' ? cleanup : undefined
    }
  }

  rerender()
  await new Promise(resolve => setTimeout(resolve, 25))

  const buttons = collectButtons(latestTree)
  assert.equal(buttons.length, 2)

  buttons[0].props.onClick({ stopPropagation() {} })
  await new Promise(resolve => setTimeout(resolve, 25))
  assert.equal(stateSlots[3], 'issue-start')
  assert.equal(stateSlots[6].status, 'empty')
  assert.equal(createdWorkspaces.length, 0)
  assert.equal(openedWorkspaces.length, 0)

  buttons[1].props.onClick({ stopPropagation() {} })
  await new Promise(resolve => setTimeout(resolve, 25))
  assert.equal(stateSlots[3], 'issue-continue')
  assert.equal(stateSlots[6].status, 'idle')
  assert.deepEqual(JSON.parse(JSON.stringify(createdWorkspaces)), [
    // The session workspace opens once at the shared agent-home root so
    // workspace-level rules apply; the worktree path stays inside the prompt.
    { path: '/Users/tester/agent-home' },
  ])
  assert.deepEqual(openedWorkspaces, ['ws-1'])
  assert.equal(sessionCalls.create.length, 1)
  assert.deepEqual(JSON.parse(JSON.stringify(sessionCalls.create[0])), { workspaceId: 'ws-1' })
  assert.equal(sessionCalls.prompt.length, 1)
  const promptRequest = sessionCalls.prompt[0]
  assert.equal(promptRequest.sessionId, 'sess-1')
  assert.equal(promptRequest.mode, 'queue')
  const promptText = promptRequest.content[0].text
  assert.match(promptText, /Matt Pocock Skills/)
  assert.match(promptText, /\.scratch\//)
  assert.match(promptText, /不用 `\/implement-spec` 连续跑下一单/)
  assert.match(promptText, /严禁越界或自动领下一单/)
  assert.match(promptText, /\/prototype/)
  assert.match(promptText, /\/retro/)
  assert.match(promptText, /barbara-minto-perspective/)
  assert.match(promptText, /scenario-analysis/)
  assert.match(promptText, /database-table-design/)
  assert.match(promptText, /taskmaster/)
  assert.match(promptText, /fast-context/)
  assert.match(promptText, /HdbsSteveRogers/)
  assert.match(promptText, /Blocked by/)
  assert.match(promptText, /待质量评审/)
  assert.match(promptText, /CONTEXT\.md/)
  assert.match(promptText, /【v3 运行边界与派工约束/)
  assert.match(promptText, /- 基线分支：origin\/master/)
  assert.equal(promptText.split(TASK_STATUS_TRANSITION_RULE).length - 1, 1)
  assert.match(promptText, /修复登录超时/)
  assert.match(promptText, /完整描述：把登录超时改为 60s/)
  // 会话标题必须是任务标题，而不是提示词首行（v3 运行边界门闸）。
  assert.deepEqual(JSON.parse(JSON.stringify(sessionCalls.rename)), [
    { sessionId: 'sess-1', title: 'EWUX-3759 修复登录超时' },
  ])

  workspaceOpenError = new Error('workspace busy')
  buttons[1].props.onClick({ stopPropagation() {} })
  await new Promise(resolve => setTimeout(resolve, 25))
  assert.equal(stateSlots[6].status, 'done')
  assert.equal(stateSlots[6].results[0].path, 'app-repo')
  assert.ok(stateSlots[6].error.includes('workspace busy'))
  assert.equal(sessionCalls.create.length, 1)

  const cloneCalls = rpcCalls.filter(call => call.endpoint === 'cloneRepos')
  assert.equal(cloneCalls.length, 3)
  assert.deepEqual(cloneCalls.map(call => ({
    accountId: call.payload.accountId,
    organizationId: call.payload.organizationId,
    issueId: call.payload.issueId,
    worktreeBranch: call.payload.worktreeBranch,
    mode: call.payload.mode,
  })), [
    { accountId: 'acc-1', organizationId: 'org-1', issueId: 'issue-start', worktreeBranch: 'feat/TASK-START', mode: 'direct' },
    { accountId: 'acc-1', organizationId: 'org-1', issueId: 'issue-continue', worktreeBranch: 'bug/TASK-CONT', mode: 'direct' },
    { accountId: 'acc-1', organizationId: 'org-1', issueId: 'issue-continue', worktreeBranch: 'bug/TASK-CONT', mode: 'direct' },
  ])
  assert.ok(cloneCalls.every(call => typeof call.payload.workflowId === 'string' && call.payload.workflowId.length > 0))
  } finally {
    await wf.cleanup()
  }
})

test('places view mode selector between account selector and manage accounts button, and renders repository view with clone button and workspace prompt', () => {
  const { render, form } = harness()
  form.snapshot = {
    status: 'ready',
    writable: true,
    value: {
      accounts: [
        { id: 'acc-gh', platform: 'github', username: 'octocat' },
        { id: 'acc-cu', platform: 'codeup', username: 'tester' },
      ],
      selectedAccountId: 'acc-gh',
    },
  }

  const repo = {
    id: 'octocat/demo-app',
    organizationId: 'octocat',
    name: 'demo-app',
    path: 'demo-app',
    pathWithNamespace: 'octocat/demo-app',
    fullName: 'octocat/demo-app',
    owner: 'octocat',
    description: 'Demo application repo',
    visibility: 'private',
    archived: false,
    isFork: false,
    defaultBranch: 'main',
    language: 'TypeScript',
    starCount: 7,
    forkCount: 2,
    openIssuesCount: 4,
    httpUrl: 'https://github.com/octocat/demo-app.git',
    sshUrl: 'git@github.com:octocat/demo-app.git',
    webUrl: 'https://github.com/octocat/demo-app',
    gmtCreate: '2026-01-01T00:00:00.000Z',
    gmtModified: '2026-11-20T12:00:00.000Z',
  }
  const repoData = {
    user: { id: '1', username: 'octocat' },
    organizations: [{ id: 'octocat', name: 'octocat' }],
    selectedOrganizationId: 'all',
    items: [repo],
    totalCount: 1,
    page: 1,
    hasMore: false,
    nextPage: null,
    truncated: false,
  }

  const viewModeChanges = []
  const rendered = render({
    GitWorkbenchPage: [
      [{ kind: 'closed', accountId: '', returnToList: false }, () => {}],
      ['', () => {}],
      ['github', () => {}],
      ['', () => {}],
      ['', () => {}],
      [false, () => {}],
      [false, () => {}],
      ['', () => {}],
      ['repos', next => viewModeChanges.push(next)],
    ],
    RepoWorkbench: [
      ['', () => {}],
      ['', () => {}],
      ['', () => {}],
      [0, () => {}],
      ['octocat/demo-app', () => {}],
      [{ status: 'ready', data: repoData, error: '', loadingMore: false, loadMoreError: '' }, () => {}],
      [{
        status: 'done',
        repo,
        baseDir: '/Users/tester/project',
        results: [{
          name: 'demo-app',
          path: 'demo-app',
          targetDir: '/Users/tester/project/demo-app',
          status: 'cloned',
          error: '',
        }],
        error: '',
      }, () => {}],
    ],
  })

  // Check exact ordering inside accountTools: accountSelect -> viewModeSelect -> manageAccounts button
  const accountSelectIdx = rendered.nodes.findIndex(node => String(node.props.className).includes('__accountSelect'))
  const viewModeSelectIdx = rendered.nodes.findIndex(node => String(node.props.className).includes('__viewModeSelect'))
  const manageBtnIdx = rendered.nodes.findIndex(node => node.tag === 'button' && node.props['aria-label'] === '管理账户')
  assert.ok(accountSelectIdx >= 0 && viewModeSelectIdx > accountSelectIdx && manageBtnIdx > viewModeSelectIdx)

  // View mode options include 查看任务 and 查看仓库
  const viewModeNode = rendered.nodes[viewModeSelectIdx]
  assert.equal(viewModeNode.props.value, 'repos')
  assert.ok(rendered.text.includes('查看任务'))
  assert.ok(rendered.text.includes('查看仓库'))
  viewModeNode.props.onChange({ target: { value: 'tasks' } })
  assert.deepEqual(viewModeChanges, ['tasks'])

  // Repo list, detail pane, clone button, and external link
  for (const expected of [
    'demo-app', 'octocat/demo-app', '私有', 'TypeScript', 'main',
    'Demo application repo', '克隆到本地', '在 GitHub 中打开',
    '共 1 个仓库', 'https://github.com/octocat/demo-app.git',
    '克隆仓库 · octocat/demo-app', '仓库已克隆到本地。',
  ]) {
    assert.ok(rendered.text.includes(expected), `missing rendered repo text: ${expected}`)
  }

  const cloneBtn = rendered.nodes.find(node => node.tag === 'button' && node.props['data-action'] === 'clone-repo')
  assert.ok(cloneBtn)
  const link = rendered.nodes.find(node => node.tag === 'a')
  assert.equal(link?.props.href, 'https://github.com/octocat/demo-app')
})

test('RepoWorkbench clones selected repo, prompts to create workspace, and creates/opens workspace on confirm', async () => {
  const rpcCalls = []
  const createdWorkspaces = []
  const openedWorkspaces = []
  const repoA = {
    id: '101',
    organizationId: 'org-1',
    name: 'backend',
    path: 'backend',
    pathWithNamespace: 'org-1/backend',
    fullName: 'org-1/backend',
    owner: 'org-1',
    description: 'Backend service',
    visibility: 'private',
    archived: false,
    isFork: false,
    defaultBranch: 'main',
    httpUrl: 'https://codeup.aliyun.com/org-1/backend.git',
    sshUrl: 'git@codeup.aliyun.com:org-1/backend.git',
    webUrl: 'https://codeup.aliyun.com/org-1/backend',
    gmtCreate: '2026-01-01T00:00:00.000Z',
    gmtModified: '2026-11-20T12:00:00.000Z',
  }

  let definition
  const context = {
    window: {
      __ModuleLoader__: { load(value) { definition = value } },
      innerHeight: 800,
      addEventListener() {},
      removeEventListener() {},
    },
    console, AbortController, Intl, Date, URL, setTimeout, clearTimeout,
  }
  vm.runInNewContext(source, context)

  const stateSlots = []
  const refSlots = []
  const effectSlots = []
  let stateIdx = 0
  let refIdx = 0
  let effectIdx = 0
  let pendingEffects = []
  let latestTree = null

  let scheduled = false
  function scheduleRerender() {
    if (scheduled) return
    scheduled = true
    queueMicrotask(() => {
      scheduled = false
      rerender()
    })
  }

  const React = {
    createElement(type, props, ...children) { return { type, props: props || {}, children } },
    useState(initial) {
      const idx = stateIdx++
      if (!(idx in stateSlots)) stateSlots[idx] = typeof initial === 'function' ? initial() : initial
      const setState = (updater) => {
        stateSlots[idx] = typeof updater === 'function' ? updater(stateSlots[idx]) : updater
        scheduleRerender()
      }
      return [stateSlots[idx], setState]
    },
    useRef(initial) {
      const idx = refIdx++
      if (!(idx in refSlots)) refSlots[idx] = { current: initial }
      return refSlots[idx]
    },
    useCallback(fn) { return fn },
    useEffect(effect, deps) {
      const idx = effectIdx++
      const prev = effectSlots[idx]
      const changed = !prev || !deps || deps.some((d, i) => !Object.is(d, prev.deps[i]))
      if (changed) pendingEffects.push({ idx, effect, deps })
    },
    useSyncExternalStore(_sub, getSnapshot) { return getSnapshot() },
    useId() { return 'test-id' },
  }

  const plugin = definition.factory((name) => {
    if (name === 'react') return React
    if (name === '@deepseek-ai/dsh-client-ui-primitives') return {}
    throw new Error(`Unexpected require: ${name}`)
  })

  const registrations = []
  const rpc = {
    async call(_channel, endpoint, payload) {
      rpcCalls.push({ endpoint, payload })
      if (endpoint === 'listRepos') {
        return {
          ok: true,
          value: {
            user: { id: 'u1', username: 'tester' },
            organizations: [{ id: 'org-1', name: '我的组织' }],
            selectedOrganizationId: 'org-1',
            items: [repoA],
            totalCount: 1,
            page: 1,
            hasMore: false,
            nextPage: null,
            truncated: false,
          },
        }
      }
      if (endpoint === 'cloneRepo') {
        return {
          ok: true,
          value: {
            empty: false,
            baseDir: '/Users/tester/project',
            results: [{
              name: 'backend',
              path: 'backend',
              targetDir: '/Users/tester/project/backend',
              status: 'cloned',
              error: '',
            }],
          },
        }
      }
      throw new Error(`Unexpected RPC: ${endpoint}`)
    },
  }
  const workspaces = {
    async create(input) {
      createdWorkspaces.push(input)
      return { workspaceId: `ws-${createdWorkspaces.length}`, path: input.path }
    },
  }
  const uiWorkspace = {
    async openWorkspace(id) {
      openedWorkspaces.push(id)
    },
  }

  plugin.apply({
    effect(setup) { return setup() },
    locale: { register() { return () => {} }, bind() { return key => zhDict[key] ?? key } },
    configForms: { get: () => ({ getSnapshot: () => accountSnapshot(), subscribe: () => () => {} }) },
    remote: { credentials: {} },
    connection: { rpc },
    workspaces,
    uiWorkspace,
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
    slots: {
      inject(_owner, setup) { return setup() },
      register(options, component) { registrations.push({ options, component }); return () => {} },
    },
  })

  const main = registrations.find(item => item.options.name === 'main')
  const mainProps = {
    t: key => zhDict[key] ?? key,
    ...(typeof main.options.inject === 'function' ? main.options.inject() : {}),
  }
  // Render GitWorkbenchPage once with viewMode='repos' to extract RepoWorkbench
  let pageSlotIdx = 0
  const savedUseState = React.useState
  React.useState = (initial) => {
    const idx = pageSlotIdx++
    if (idx === 8) return ['repos', () => {}]
    return [typeof initial === 'function' ? initial() : initial, () => {}]
  }
  function findRepoWorkbench(node) {
    if (!node || typeof node !== 'object') return null
    if (Array.isArray(node)) {
      for (const child of node) {
        const found = findRepoWorkbench(child)
        if (found) return found
      }
      return null
    }
    if (typeof node.type === 'function' && node.type.name === 'RepoWorkbench') return node
    if (typeof node.type === 'function') return findRepoWorkbench(node.type({ ...node.props, children: node.children }))
    return findRepoWorkbench(node.children)
  }
  const mainTree = React.createElement(main.component, { ...main.options.inject(), t: key => zhDict[key] ?? key })
  const workbenchNode = findRepoWorkbench(mainTree)
  assert.ok(workbenchNode)
  React.useState = savedUseState

  const RepoWorkbench = workbenchNode.type
  const workbenchProps = workbenchNode.props

  function collectTree(node, acc = { buttons: [], texts: [] }) {
    if (node === null || node === undefined || node === false || node === true) return acc
    if (Array.isArray(node)) { node.forEach(child => collectTree(child, acc)); return acc }
    if (typeof node === 'string' || typeof node === 'number') { acc.texts.push(String(node)); return acc }
    if (typeof node !== 'object') return acc
    if (typeof node.type === 'function') {
      collectTree(node.type({ ...node.props, children: node.children }), acc)
      return acc
    }
    if (node.type === 'button') acc.buttons.push(node)
    if (node.props?.footer) collectTree(node.props.footer, acc)
    if (Array.isArray(node.children)) node.children.forEach(child => collectTree(child, acc))
    return acc
  }

  function rerender() {
    stateIdx = 0
    refIdx = 0
    effectIdx = 0
    pendingEffects = []
    latestTree = RepoWorkbench(workbenchProps)
    const effectsToRun = pendingEffects
    pendingEffects = []
    for (const item of effectsToRun) {
      effectSlots[item.idx]?.cleanup?.()
      effectSlots[item.idx] = { deps: item.deps, cleanup: undefined }
      const cleanup = item.effect()
      effectSlots[item.idx].cleanup = typeof cleanup === 'function' ? cleanup : undefined
    }
  }

  rerender()
  await new Promise(resolve => setTimeout(resolve, 25))

  assert.equal(rpcCalls.length, 1)
  assert.equal(rpcCalls[0].endpoint, 'listRepos')

  // Click "克隆到本地" button
  let snapshotTree = collectTree(latestTree)
  const cloneBtn = snapshotTree.buttons.find(btn => btn.props?.['data-action'] === 'clone-repo')
  assert.ok(cloneBtn)
  cloneBtn.props.onClick()
  await new Promise(resolve => setTimeout(resolve, 25))

  // Must call cloneRepo and NOT auto-create workspace yet; instead prompt user
  assert.equal(rpcCalls.length, 2)
  assert.equal(rpcCalls[1].endpoint, 'cloneRepo')
  assert.deepEqual(JSON.parse(JSON.stringify(rpcCalls[1].payload)), {
    accountId: 'acc-1',
    organizationId: 'org-1',
    repositoryId: '101',
  })
  assert.equal(createdWorkspaces.length, 0)
  assert.equal(openedWorkspaces.length, 0)

  snapshotTree = collectTree(latestTree)
  assert.ok(snapshotTree.texts.join(' ').includes('是否创建该仓库的工作区？'))
  const dismissBtn = snapshotTree.buttons.find(btn => btn.props?.['data-action'] === 'dismiss-workspace')
  const confirmBtn = snapshotTree.buttons.find(btn => btn.props?.['data-action'] === 'confirm-workspace')
  assert.ok(dismissBtn)
  assert.ok(confirmBtn)

  // Clicking "否" keeps the local clone only without creating a workspace
  dismissBtn.props.onClick()
  await new Promise(resolve => setTimeout(resolve, 25))
  assert.equal(stateSlots[6].status, 'idle')
  assert.equal(createdWorkspaces.length, 0)
  assert.equal(openedWorkspaces.length, 0)

  // Clone again and click "是" to create and open the workspace
  snapshotTree = collectTree(latestTree)
  snapshotTree.buttons.find(btn => btn.props?.['data-action'] === 'clone-repo').props.onClick()
  await new Promise(resolve => setTimeout(resolve, 25))
  snapshotTree = collectTree(latestTree)
  snapshotTree.buttons.find(btn => btn.props?.['data-action'] === 'confirm-workspace').props.onClick()
  await new Promise(resolve => setTimeout(resolve, 25))

  assert.deepEqual(JSON.parse(JSON.stringify(createdWorkspaces)), [
    { path: '/Users/tester/agent-home' },
  ])
  assert.deepEqual(openedWorkspaces, ['ws-1'])
  assert.equal(stateSlots[6].status, 'idle')
})

test('view mode dropdown includes 查看 PR below 查看任务 and 查看仓库, and renders PullRequestWorkbench', () => {
  const { render, form } = harness()
  form.snapshot = {
    status: 'ready',
    writable: true,
    value: {
      accounts: [
        { id: 'acc-gh', platform: 'github', username: 'octocat' },
      ],
      selectedAccountId: 'acc-gh',
    },
  }

  const prItem = {
    id: 'octocat/demo-app#12',
    number: 12,
    serialNumber: '#12',
    organizationId: 'octocat',
    repositoryId: 'octocat/demo-app',
    repositoryName: 'octocat/demo-app',
    title: 'Support PR viewer',
    description: '## Summary\nAdd PR list and details',
    formatType: 'MARKDOWN',
    state: 'open',
    rawState: 'open',
    draft: true,
    sourceBranch: 'feat/prs',
    targetBranch: 'main',
    author: { id: '1', name: 'octocat' },
    reviewers: [{ id: '2', name: 'reviewer1' }],
    assignees: [{ id: '1', name: 'octocat' }],
    labels: [{ id: '5', name: 'enhancement' }],
    hasConflict: true,
    commentsCount: 4,
    commitsCount: 3,
    additions: 120,
    deletions: 15,
    changedFiles: 6,
    webUrl: 'https://github.com/octocat/demo-app/pull/12',
    gmtCreate: '2026-11-20T00:00:00.000Z',
    gmtModified: '2026-11-23T12:00:00.000Z',
    mergedAt: null,
  }
  const prData = {
    user: { id: '1', username: 'octocat' },
    organizations: [{ id: 'octocat', name: 'octocat' }],
    repositories: [{ id: 'octocat/demo-app', name: 'octocat/demo-app' }],
    selectedOrganizationId: 'all',
    selectedRepositoryId: 'all',
    state: 'all',
    items: [prItem],
    totalCount: 1,
    page: 1,
    hasMore: false,
    nextPage: null,
    truncated: false,
  }

  const viewModeChanges = []
  const rendered = render({
    GitWorkbenchPage: [
      [{ kind: 'closed', accountId: '', returnToList: false }, () => {}],
      ['', () => {}],
      ['github', () => {}],
      ['', () => {}],
      ['', () => {}],
      [false, () => {}],
      [false, () => {}],
      ['', () => {}],
      ['prs', next => viewModeChanges.push(next)],
    ],
    PullRequestWorkbench: [
      ['', () => {}],
      ['all', () => {}],
      ['all', () => {}],
      ['', () => {}],
      ['', () => {}],
      [0, () => {}],
      ['octocat/demo-app#12', () => {}],
      [{ status: 'ready', data: prData, error: '', loadingMore: false, loadMoreError: '' }, () => {}],
      [{ status: 'idle', pr: null, baseDir: '', results: [], error: '' }, () => {}],
    ],
    PullRequestDetailPane: [
      [{ status: 'ready', detail: prItem, error: '' }, () => {}],
    ],
  })

  const viewModeSelectIdx = rendered.nodes.findIndex(node => String(node.props.className).includes('__viewModeSelect'))
  assert.ok(viewModeSelectIdx >= 0)
  assert.equal(rendered.nodes[viewModeSelectIdx].props.value, 'prs')

  // Verify option order: 查看任务 -> 查看仓库 -> 查看 PR
  const optionNodes = rendered.nodes.filter(node => node.tag === 'option')
  const viewOptionValues = optionNodes
    .map(node => node.props.value)
    .filter(value => value === 'tasks' || value === 'repos' || value === 'prs')
  assert.deepEqual(viewOptionValues, ['tasks', 'repos', 'prs'])
  assert.ok(rendered.text.includes('查看任务'))
  assert.ok(rendered.text.includes('查看仓库'))
  assert.ok(rendered.text.includes('查看 PR'))

  rendered.nodes[viewModeSelectIdx].props.onChange({ target: { value: 'prs' } })
  assert.deepEqual(viewModeChanges, ['prs'])

  for (const expected of [
    'Support PR viewer', '#12', '开放中', '草稿', '存在冲突',
    'feat/prs', 'main', 'demo-app', 'reviewer1',
    '+120 / -15 · 6 个文件', '共 1 个 PR', '在 GitHub 中打开',
    'Summary', 'Add PR list and details',
  ]) {
    assert.ok(rendered.text.includes(expected), `missing rendered PR text: ${expected}`)
  }

  const link = rendered.nodes.find(node => node.tag === 'a')
  assert.equal(link?.props.href, 'https://github.com/octocat/demo-app/pull/12')
  const handleBtns = rendered.nodes.filter(node => node.tag === 'button' && node.props['data-action'] === 'handle')
  assert.equal(handleBtns.length, 1)
  assert.ok(rendered.text.includes('处理'))
})

test('clicking Start on an open PR clones its repository, opens workspace, and launches a PR handling session', async () => {
  const wf = await createRealWorkflowBackend()
  try {
  const rpcCalls = []
  const createdWorkspaces = []
  const openedWorkspaces = []
  const createdSessions = []
  const sentPrompts = []
  const openPr = {
    id: 'octocat/demo-app#12',
    number: 12,
    serialNumber: '#12',
    organizationId: 'octocat',
    repositoryId: 'octocat/demo-app',
    repositoryName: 'octocat/demo-app',
    title: 'Support PR viewer',
    description: 'Initial PR body',
    formatType: 'MARKDOWN',
    state: 'open',
    rawState: 'open',
    draft: false,
    sourceBranch: 'feat/prs',
    targetBranch: 'main',
    author: { id: '1', name: 'octocat' },
    reviewers: [{ id: '2', name: 'reviewer1' }],
    assignees: [],
    labels: [],
    hasConflict: false,
    webUrl: 'https://github.com/octocat/demo-app/pull/12',
    gmtCreate: '2026-11-20T00:00:00.000Z',
    gmtModified: '2026-11-23T12:00:00.000Z',
    mergedAt: null,
  }
  const mergedPr = {
    ...openPr,
    id: 'octocat/demo-app#9',
    number: 9,
    serialNumber: '#9',
    title: 'Already merged PR',
    state: 'merged',
    rawState: 'merged',
  }

  let definition
  const context = {
    window: {
      __ModuleLoader__: { load(value) { definition = value } },
      innerHeight: 800,
      addEventListener() {},
      removeEventListener() {},
    },
    console, AbortController, Intl, Date, URL, setTimeout, clearTimeout,
  }
  vm.runInNewContext(source, context)

  const stateSlots = []
  const refSlots = []
  const effectSlots = []
  let stateIdx = 0
  let refIdx = 0
  let effectIdx = 0
  let pendingEffects = []
  let latestTree = null

  let scheduled = false
  function scheduleRerender() {
    if (scheduled) return
    scheduled = true
    queueMicrotask(() => {
      scheduled = false
      rerender()
    })
  }

  const React = {
    createElement(type, props, ...children) { return { type, props: props || {}, children } },
    useState(initial) {
      const idx = stateIdx++
      if (!(idx in stateSlots)) stateSlots[idx] = typeof initial === 'function' ? initial() : initial
      const setState = (updater) => {
        stateSlots[idx] = typeof updater === 'function' ? updater(stateSlots[idx]) : updater
        scheduleRerender()
      }
      return [stateSlots[idx], setState]
    },
    useRef(initial) {
      const idx = refIdx++
      if (!(idx in refSlots)) refSlots[idx] = { current: initial }
      return refSlots[idx]
    },
    useCallback(fn) { return fn },
    useEffect(effect, deps) {
      const idx = effectIdx++
      const prev = effectSlots[idx]
      const changed = !prev || !deps || deps.some((d, i) => !Object.is(d, prev.deps[i]))
      if (changed) pendingEffects.push({ idx, effect, deps })
    },
    useSyncExternalStore(_sub, getSnapshot) { return getSnapshot() },
    useId() { return 'test-id' },
  }

  const plugin = definition.factory((name) => {
    if (name === 'react') return React
    if (name === '@deepseek-ai/dsh-client-ui-primitives') return {}
    throw new Error(`Unexpected require: ${name}`)
  })

  const registrations = []
  const rpc = {
    async call(_channel, endpoint, payload) {
      rpcCalls.push({ endpoint, payload })
      if (endpoint === 'listPrs') {
        return {
          ok: true,
          value: {
            user: { id: '1', username: 'octocat' },
            organizations: [{ id: 'octocat', name: 'octocat' }],
            repositories: [{ id: 'octocat/demo-app', name: 'octocat/demo-app' }],
            selectedOrganizationId: 'all',
            selectedRepositoryId: 'all',
            state: 'all',
            items: [openPr, mergedPr],
            totalCount: 2,
            page: 1,
            hasMore: false,
            nextPage: null,
            truncated: false,
          },
        }
      }
      if (endpoint === 'prDetail') {
        return {
          ok: true,
          value: { ...openPr, description: 'Detailed PR markdown body' },
        }
      }
      if (endpoint === 'cloneRepo') {
        return {
          ok: true,
          value: {
            empty: false,
            baseDir: '/Users/tester/project',
            results: [{
              name: 'demo-app',
              path: 'demo-app',
              targetDir: '/Users/tester/project/demo-app',
              status: 'cloned',
              error: '',
            }],
          },
        }
      }
      const wfRes = await wf.handle(endpoint, payload)
      if (wfRes) return wfRes
      throw new Error(`Unexpected RPC: ${endpoint}`)
    },
  }
  const workspaces = {
    async create(input) {
      createdWorkspaces.push(input)
      return { workspaceId: `ws-${createdWorkspaces.length}`, path: input.path }
    },
  }
  const uiWorkspace = {
    async openWorkspace(id) {
      openedWorkspaces.push(id)
    },
  }
  const renamedSessions = []
  const sessionRemote = {
    async create(input) {
      createdSessions.push(input)
      return { ok: true, value: { sessionId: `sess-${createdSessions.length}` } }
    },
    async prompt(input) {
      sentPrompts.push(input)
      return { ok: true, value: {} }
    },
    async rename(input) {
      renamedSessions.push(input)
      return { ok: true, value: { title: input.title, seq: 1 } }
    },
  }
  const ghSnapshot = {
    status: 'ready',
    writable: true,
    value: {
      accounts: [{ id: 'acc-gh', platform: 'github', username: 'octocat' }],
      selectedAccountId: 'acc-gh',
      autoPrompt: { confirmBeforeSend: false },
    },
  }

  plugin.apply({
    effect(setup) { return setup() },
    locale: { register() { return () => {} }, bind() { return key => zhDict[key] ?? key } },
    configForms: { get: () => ({ getSnapshot: () => ghSnapshot, subscribe: () => () => {} }) },
    remote: { credentials: {}, session: sessionRemote },
    connection: { rpc },
    workspaces,
    uiWorkspace,
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
    slots: {
      inject(_owner, setup) { return setup() },
      register(options, component) { registrations.push({ options, component }); return () => {} },
    },
  })

  const main = registrations.find(item => item.options.name === 'main')
  const mainProps = {
    t: key => zhDict[key] ?? key,
    ...(typeof main.options.inject === 'function' ? main.options.inject() : {}),
  }
  let pageSlotIdx = 0
  const savedUseState = React.useState
  React.useState = (initial) => {
    const idx = pageSlotIdx++
    if (idx === 8) return ['prs', () => {}]
    return [typeof initial === 'function' ? initial() : initial, () => {}]
  }
  function findPrWorkbench(node) {
    if (!node || typeof node !== 'object') return null
    if (Array.isArray(node)) {
      for (const child of node) {
        const found = findPrWorkbench(child)
        if (found) return found
      }
      return null
    }
    if (typeof node.type === 'function' && node.type.name === 'PullRequestWorkbench') return node
    if (typeof node.type === 'function') return findPrWorkbench(node.type({ ...node.props, children: node.children }))
    return findPrWorkbench(node.children)
  }
  const mainTree = React.createElement(main.component, { ...main.options.inject(), t: key => zhDict[key] ?? key })
  const workbenchNode = findPrWorkbench(mainTree)
  assert.ok(workbenchNode)
  React.useState = savedUseState

  const PullRequestWorkbench = workbenchNode.type
  const workbenchProps = workbenchNode.props

  function collectStartButtons(node, list = []) {
    if (!node || typeof node !== 'object') return list
    if (Array.isArray(node)) { node.forEach(child => collectStartButtons(child, list)); return list }
    if (typeof node.type === 'function') {
      if (node.type.name === 'PullRequestListItem') {
        collectStartButtons(node.type({ ...node.props, children: node.children }), list)
      }
      return list
    }
    if (node.type === 'button' && String(node.props?.className).includes('__taskActionBtn')) {
      list.push(node)
    }
    if (Array.isArray(node.children)) node.children.forEach(child => collectStartButtons(child, list))
    return list
  }

  function rerender() {
    stateIdx = 0
    refIdx = 0
    effectIdx = 0
    pendingEffects = []
    latestTree = PullRequestWorkbench(workbenchProps)
    const effectsToRun = pendingEffects
    pendingEffects = []
    for (const item of effectsToRun) {
      effectSlots[item.idx]?.cleanup?.()
      effectSlots[item.idx] = { deps: item.deps, cleanup: undefined }
      const cleanup = item.effect()
      effectSlots[item.idx].cleanup = typeof cleanup === 'function' ? cleanup : undefined
    }
  }

  rerender()
  await new Promise(resolve => setTimeout(resolve, 25))

  // Only the open PR gets a Handle button; merged PR does not
  const buttons = collectStartButtons(latestTree)
  assert.equal(buttons.length, 1)
  assert.equal(buttons[0].props['data-action'], 'handle')

  buttons[0].props.onClick({ stopPropagation() {} })
  await new Promise(resolve => setTimeout(resolve, 25))

  assert.deepEqual(JSON.parse(JSON.stringify(createdWorkspaces)), [
    { path: '/Users/tester/agent-home' },
  ])
  assert.deepEqual(openedWorkspaces, ['ws-1'])
  assert.deepEqual(JSON.parse(JSON.stringify(createdSessions)), [{ workspaceId: 'ws-1' }])
  assert.equal(sentPrompts.length, 1)
  assert.equal(sentPrompts[0].sessionId, 'sess-1')
  assert.ok(sentPrompts[0].content[0].text.includes('feat/prs -> main'))
  assert.ok(sentPrompts[0].content[0].text.includes('Detailed PR markdown body'))
  assert.ok(sentPrompts[0].content[0].text.includes('https://github.com/octocat/demo-app/pull/12'))
  assert.ok(sentPrompts[0].content[0].text.includes('/code-review'))
  assert.ok(sentPrompts[0].content[0].text.includes('/retro'))
  assert.ok(sentPrompts[0].content[0].text.includes('barbara-minto-perspective'))
  assert.ok(sentPrompts[0].content[0].text.includes('scenario-analysis'))
  assert.ok(sentPrompts[0].content[0].text.includes('待质量评审'))
  assert.ok(sentPrompts[0].content[0].text.includes('严禁自行 merge、push、发布或关闭 PR'))
  assert.equal(sentPrompts[0].content[0].text.includes('PR 描述或任务明确要求'), false)
  // 会话标题必须是 PR 标题，而不是提示词首行（v3 运行边界门闸）。
  assert.deepEqual(JSON.parse(JSON.stringify(renamedSessions)), [
    { sessionId: 'sess-1', title: '#12 Support PR viewer' },
  ])
  assert.equal(stateSlots[8].status, 'idle')

  const cloneCall = rpcCalls.find(call => call.endpoint === 'cloneRepo')
  assert.deepEqual({
    accountId: cloneCall.payload.accountId,
    organizationId: cloneCall.payload.organizationId,
    repositoryId: cloneCall.payload.repositoryId,
    branch: cloneCall.payload.branch,
    prActionMode: cloneCall.payload.prActionMode,
  }, {
    accountId: 'acc-gh',
    organizationId: 'octocat',
    repositoryId: 'octocat/demo-app',
    branch: 'feat/prs',
    prActionMode: 'review',
  })
  assert.ok(typeof cloneCall.payload.workflowId === 'string' && cloneCall.payload.workflowId.length > 0)
  } finally {
    await wf.cleanup()
  }
})

test('FilterableSelect option buttons disable flex shrinking inside scrollable flex column', () => {
  const optionRuleMatch = source.match(/\.\$\{CN\}__selectOption\{([^}]*)\}/)
  assert.ok(optionRuleMatch, 'expected selectOption CSS rule')
  const declarations = optionRuleMatch[1]
  assert.match(declarations, /(?:^|;)flex:none(?:;|$)|(?:^|;)flex-shrink:0(?:;|$)/)
})

test('confirm-prompt dialog uses enlarged modal layout with tall editable textarea', () => {
  // Both clone modals must tag confirm state with the wide class so the dialog
  // receives the enlarged layout rules below.
  const confirmClassCount = (source.match(/isConfirmPrompt \? `\$\{CN\}__cloneModalConfirm` : ''/g) || []).length
  assert.equal(confirmClassCount, 2, 'task and PR clone modals must both apply the confirm sizing class')

  const widthRuleMatch = source.match(/\.\$\{CN\}__cloneModalConfirm\{([^}]*)\}/)
  assert.ok(widthRuleMatch, 'expected cloneModalConfirm width rule')
  assert.match(widthRuleMatch[1], /width:min\(\d{3,}px,(?:9[0-9]vw|100%)\)/)
  assert.match(widthRuleMatch[1], /max-height:(?:[0-7]?\d|8[0-4])vh/, 'confirm dialog must stay well under viewport height so the close button stays clickable')

  const textareaRuleMatch = source.match(/\.\$\{CN\}__cloneModalConfirm \.\$\{CN\}__promptTextarea\{([^}]*)\}/)
  assert.ok(textareaRuleMatch, 'expected confirm textarea sizing rule')
  assert.match(textareaRuleMatch[1], /flex:1/)
  assert.match(textareaRuleMatch[1], /min-height:(?:2[2-9]|[3-9]\d)\d0?px/)

  // The editable preview textarea renders more rows than the compact settings
  // editor. Both modals share one confirm-prompt section, so the row count
  // appears once and each modal must reference the shared renderer.
  const previewRows = (source.match(/rows: 16,/g) || []).length
  assert.ok(previewRows >= 1, 'confirm previews must use the enlarged row count')
  const sharedSectionCount = (source.match(/isConfirmPrompt && renderConfirmPromptSection\(\{/g) || []).length
  assert.equal(sharedSectionCount, 2, 'task and PR clone modals must both render the shared confirm-prompt section')
})

test('renders empty placeholder for Yunxiao empty rich-text JSON and converts rich-text HTML cleanly', () => {
  const { render, form } = harness()
  form.snapshot = accountSnapshot()

  const emptyRichIssue = makeIssue({
    id: 'issue-empty-rich',
    formatType: 'RICHTEXT',
    description: '{"htmlValue":" <article class=\\"4ever-article\\"> <p style=\\"text-align:left;text-indent:0;margin-left:0\\"> <span> </span> </p> </article>","jsonMLValue":["root",{},["p",{},["span",{"data-type":"text"},["span",{"data-type":"leaf"},""]]]]}',
  })
  const emptyRender = render(pageStates(issueData({ items: [emptyRichIssue], truncated: false }), {
    selectedIssueId: emptyRichIssue.id,
    detailItem: emptyRichIssue,
  }))
  assert.ok(emptyRender.text.includes('暂无描述。'))
  assert.equal(emptyRender.text.includes('htmlValue'), false)
  assert.equal(emptyRender.text.includes('4ever-article'), false)

  const richIssue = makeIssue({
    id: 'issue-rich-content',
    formatType: 'RICHTEXT',
    description: JSON.stringify({
      htmlValue: '<article class="4ever-article"><h2>排查步骤</h2><p>修复<strong>商贸拓客</strong>报错 <code>500</code></p><ul><li><p><span>检查入参</span></p></li></ul></article>',
      jsonMLValue: ['root', {}],
    }),
  })
  const richRender = render(pageStates(issueData({ items: [richIssue], truncated: false }), {
    selectedIssueId: richIssue.id,
    detailItem: richIssue,
  }))
  assert.ok(richRender.text.includes('排查步骤'))
  assert.ok(richRender.text.includes('商贸拓客'))
  assert.ok(richRender.text.includes('500'))
  assert.ok(richRender.text.includes('检查入参'))
  assert.equal(richRender.text.includes('htmlValue'), false)
  assert.equal(richRender.text.includes('4ever-article'), false)
  assert.ok(richRender.nodes.some(node => node.tag === 'h2'))
  assert.ok(richRender.nodes.some(node => node.tag === 'strong'))
  assert.ok(richRender.nodes.some(node => node.tag === 'code'))
  assert.ok(richRender.nodes.some(node => node.tag === 'ul'))
  assert.equal(richRender.nodes.some(node => Object.hasOwn(node.props, 'dangerouslySetInnerHTML')), false)
})

test('prompt settings modal lets users edit and save custom templates and toggles', async () => {
  const savedCalls = []
  const { render, form } = harness()
  form.snapshot = {
    status: 'ready',
    writable: true,
    value: {
      accounts: [{ id: 'acc-1', platform: 'codeup', username: 'tester' }],
      selectedAccountId: 'acc-1',
      autoPrompt: {
        enabled: true,
        confirmBeforeSend: true,
        taskStart: '自定义开始：{{serial}} {{title}}',
        taskContinue: '自定义继续：{{title}}',
        prHandle: '自定义处理 PR：{{branches}}',
      },
    },
  }
  form.set = async (key, value) => {
    savedCalls.push({ key, value })
    return true
  }

  const data = issueData()
  const modalChanges = []
  const closedRender = render(pageStates(data, { setModal: next => modalChanges.push(next) }))
  const openBtn = closedRender.nodes.find(node => node.tag === 'button' && node.props['data-action'] === 'open-prompt-settings')
  assert.ok(openBtn)
  openBtn.props.onClick()
  assert.deepEqual(JSON.parse(JSON.stringify(modalChanges)), [{ kind: 'prompts', accountId: '', returnToList: false }])

  const openRender = render(pageStates(data, {
    modal: { kind: 'prompts', accountId: '', returnToList: false },
  }))
  assert.ok(openRender.text.includes('自动发送消息设置'))
  assert.ok(openRender.text.includes('任务 · 开始'))
  assert.ok(openRender.text.includes('任务 · 继续'))
  assert.ok(openRender.text.includes('PR · 处理'))
  const textarea = openRender.nodes.find(node => node.tag === 'textarea')
  assert.equal(textarea?.props.value, '自定义开始：{{serial}} {{title}}')

  const saveBtn = openRender.nodes.find(node => node.tag === 'button' && node.props['data-action'] === 'save-prompt-settings')
  assert.ok(saveBtn)
  saveBtn.props.onClick()
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(savedCalls.length, 1)
  assert.equal(savedCalls[0].key, 'autoPrompt')
  assert.deepEqual(JSON.parse(JSON.stringify(savedCalls[0].value)), {
    enabled: true,
    confirmBeforeSend: true,
    taskStart: '自定义开始：{{serial}} {{title}}',
    taskContinue: '自定义继续：{{title}}',
    prHandle: '自定义处理 PR：{{branches}}',
  })
})

test('supports custom start/continue templates, disabled auto-send, and confirm-before-send preview editing', async () => {
  const wf = await createRealWorkflowBackend()
  try {
  const startIssue = makeIssue({ id: 'issue-s', title: '新任务A', serialNumber: 'T-1', statusStageId: '1' })
  const continueIssue = makeIssue({ id: 'issue-c', title: '进行中B', serialNumber: 'T-2', statusStageId: '2' })

  async function runTaskAction({ autoPrompt, actionIndex, confirmAction = 'send', editedText = '' }) {
    let definition
    const context = {
      window: {
        __ModuleLoader__: { load(value) { definition = value } },
        innerHeight: 800,
        addEventListener() {},
        removeEventListener() {},
      },
      console, AbortController, Intl, Date, URL,
    }
    vm.runInNewContext(source, context)

    const stateSlots = []
    const refSlots = []
    const effectSlots = []
    let stateIdx = 0
    let refIdx = 0
    let effectIdx = 0
    let pendingEffects = []
    let latestTree = null
    let scheduled = false
    function scheduleRerender() {
      if (scheduled) return
      scheduled = true
      queueMicrotask(() => { scheduled = false; rerender() })
    }
    const React = {
      createElement(type, props, ...children) { return { type, props: props || {}, children } },
      useState(initial) {
        const idx = stateIdx++
        if (!(idx in stateSlots)) stateSlots[idx] = typeof initial === 'function' ? initial() : initial
        const setState = (updater) => {
          stateSlots[idx] = typeof updater === 'function' ? updater(stateSlots[idx]) : updater
          scheduleRerender()
        }
        return [stateSlots[idx], setState]
      },
      useRef(initial) {
        const idx = refIdx++
        if (!(idx in refSlots)) refSlots[idx] = { current: initial }
        return refSlots[idx]
      },
      useCallback(fn) { return fn },
      useEffect(effect, deps) {
        const idx = effectIdx++
        const prev = effectSlots[idx]
        const changed = !prev || !deps || deps.some((d, i) => !Object.is(d, prev.deps[i]))
        if (changed) pendingEffects.push({ idx, effect, deps })
      },
      useSyncExternalStore(_sub, getSnapshot) { return getSnapshot() },
      useId() { return 'test-id' },
    }
    const plugin = definition.factory((name) => {
      if (name === 'react') return React
      if (name === '@deepseek-ai/dsh-client-ui-primitives') return {}
      throw new Error(`Unexpected require: ${name}`)
    })
    const registrations = []
    const openedWorkspaces = []
    const focusedSessions = []
    const sessionCalls = { create: [], prompt: [], rename: [] }
    const rpc = {
      async call(_channel, endpoint, payload) {
        if (endpoint === 'load') {
          return { ok: true, value: issueData({ items: [startIssue, continueIssue], totalCount: 2, hasMore: false, truncated: false }) }
        }
        if (endpoint === 'detail') {
          const base = payload.issueId === 'issue-s' ? startIssue : continueIssue
          return { ok: true, value: { ...base, description: `详情-${base.serialNumber}` } }
        }
        if (endpoint === 'cloneRepos') {
          return {
            ok: true,
            value: {
              empty: false,
              baseDir: '/Users/tester/project',
              results: [{ name: 'repo-a', path: 'repo-a', targetDir: '/Users/tester/project/repo-a', status: 'exists', error: '' }],
            },
          }
        }
        const wfRes = await wf.handle(endpoint, payload)
        if (wfRes) return wfRes
        throw new Error(`Unexpected RPC: ${endpoint}`)
      },
    }
    const workspaces = { async create(input) { return { workspaceId: 'ws-9', path: input.path } } }
    const uiWorkspace = {
      async openWorkspace(id) { openedWorkspaces.push(id) },
      async openSession(id) { focusedSessions.push(id) },
    }
    const sessionRemote = {
      async create(req) { sessionCalls.create.push(req); return { ok: true, value: { sessionId: 'sess-9' } } },
      async prompt(req) { sessionCalls.prompt.push(req); return { ok: true, value: { accepted: true } } },
      async rename(req) { sessionCalls.rename.push(req); return { ok: true, value: { title: req.title, seq: 1 } } },
    }
    const snap = {
      status: 'ready',
      writable: true,
      value: {
        accounts: [{ id: 'acc-1', platform: 'codeup', username: 'tester' }],
        selectedAccountId: 'acc-1',
        autoPrompt,
      },
    }
    plugin.apply({
      effect(setup) { return setup() },
      locale: { register() { return () => {} }, bind() { return key => zhDict[key] ?? key } },
      configForms: { get: () => ({ getSnapshot: () => snap, subscribe: () => () => {} }) },
      remote: { credentials: {}, session: sessionRemote },
      connection: { rpc },
      workspaces,
      uiWorkspace,
      layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
      slots: {
        inject(_owner, setup) { return setup() },
        register(options, component) { registrations.push({ options, component }); return () => {} },
      },
    })

    const main = registrations.find(item => item.options.name === 'main')
  const mainProps = {
    t: key => zhDict[key] ?? key,
    ...(typeof main.options.inject === 'function' ? main.options.inject() : {}),
  }
    function findNode(node, name) {
      if (!node || typeof node !== 'object') return null
      if (Array.isArray(node)) { for (const c of node) { const f = findNode(c, name); if (f) return f }; return null }
      if (typeof node.type === 'function' && node.type.name === name) return node
      if (typeof node.type === 'function') return findNode(node.type({ ...node.props, children: node.children }), name)
      return findNode(node.children, name)
    }
    const mainTree = React.createElement(main.component, { ...main.options.inject(), t: key => zhDict[key] ?? key })
    const workbenchNode = findNode(mainTree, 'IssueWorkbench')
    const IssueWorkbench = workbenchNode.type
    const workbenchProps = workbenchNode.props

    function collect(node, pred, list = []) {
      if (!node || typeof node !== 'object') return list
      if (Array.isArray(node)) { node.forEach(c => collect(c, pred, list)); return list }
      if (typeof node.type === 'function') {
        if (node.type.name === 'IssueListItem' || node.type.name === 'TaskCloneModal' || node.type.name === 'DialogModal') {
          collect(node.type({ ...node.props, children: node.children }), pred, list)
        }
        return list
      }
      if (pred(node)) list.push(node)
      if (node.props?.footer) collect(node.props.footer, pred, list)
      if (Array.isArray(node.children)) node.children.forEach(c => collect(c, pred, list))
      return list
    }

    function rerender() {
      stateIdx = 0; refIdx = 0; effectIdx = 0; pendingEffects = []
      latestTree = IssueWorkbench(workbenchProps)
      const effectsToRun = pendingEffects
      pendingEffects = []
      for (const item of effectsToRun) {
        effectSlots[item.idx]?.cleanup?.()
        effectSlots[item.idx] = { deps: item.deps, cleanup: undefined }
        const cleanup = item.effect()
        effectSlots[item.idx].cleanup = typeof cleanup === 'function' ? cleanup : undefined
      }
    }

    rerender()
    await new Promise(resolve => setTimeout(resolve, 25))
    const actionBtns = collect(latestTree, n => n.type === 'button' && String(n.props?.className).includes('__taskActionBtn'))
    actionBtns[actionIndex].props.onClick({ stopPropagation() {} })
    await new Promise(resolve => setTimeout(resolve, 25))

    const previewStatus = stateSlots[6].status
    const previewDraft = stateSlots[6].promptDraft || ''
    if (previewStatus === 'confirm-prompt') {
      if (editedText) {
        const ta = collect(latestTree, n => n.type === 'textarea')[0]
        assert.ok(ta)
        ta.props.onChange({ target: { value: editedText } })
        await new Promise(resolve => setTimeout(resolve, 10))
      }
      const targetAction = confirmAction === 'skip' ? 'skip-send-prompt' : 'confirm-send-prompt'
      const btn = collect(latestTree, n => n.type === 'button' && n.props?.['data-action'] === targetAction)[0]
      assert.ok(btn, `expected modal button ${targetAction}`)
      btn.props.onClick()
      await new Promise(resolve => setTimeout(resolve, 25))
    }

    return { previewStatus, previewDraft, openedWorkspaces, focusedSessions, sessionCalls, finalStatus: stateSlots[6].status }
  }

  // 1. Custom taskStart template (layered inside non-bypassable v3 runtime boundary & safety gates)
  const startRes = await runTaskAction({
    autoPrompt: { enabled: true, confirmBeforeSend: false, taskStart: 'START {{serial}}: {{title}} | {{description}}', taskContinue: 'CONT {{serial}}' },
    actionIndex: 0,
  })
  assert.equal(startRes.openedWorkspaces[0], 'ws-9')
  assert.equal(startRes.focusedSessions[0], 'sess-9')
  const startSentText = startRes.sessionCalls.prompt[0].content[0].text
  assert.ok(startSentText.includes('【v3 运行边界与派工约束（外层强制生效，自定义模板不可绕过）】'))
  assert.ok(startSentText.includes('START T-1: 新任务A | 详情-T-1'))
  assert.ok(startSentText.includes(TASK_STATUS_TRANSITION_RULE))
  assert.ok(startSentText.includes('施工上下文严禁自审自签'))

  // 2. Custom taskContinue template creates a new session and sends continue template
  const contRes = await runTaskAction({
    autoPrompt: { enabled: true, confirmBeforeSend: false, taskStart: 'START {{serial}}', taskContinue: 'CONT {{serial}}: {{title}}' },
    actionIndex: 1,
  })
  assert.equal(contRes.sessionCalls.create.length, 1)
  const contSentText = contRes.sessionCalls.prompt[0].content[0].text
  assert.ok(contSentText.includes('【v3 运行边界与派工约束'))
  assert.ok(contSentText.includes('CONT T-2: 进行中B'))
  assert.ok(contSentText.includes(TASK_STATUS_TRANSITION_RULE))
  // 会话标题必须是任务标题，而不是提示词首行（v3 运行边界门闸）。
  assert.deepEqual(JSON.parse(JSON.stringify(contRes.sessionCalls.rename)), [
    { sessionId: 'sess-9', title: 'T-2 进行中B' },
  ])

  // 3. Disabled auto-send opens workspace without creating a session
  const disabledRes = await runTaskAction({
    autoPrompt: { enabled: false, confirmBeforeSend: false, taskStart: 'SHOULD NOT SEND' },
    actionIndex: 0,
  })
  assert.equal(disabledRes.openedWorkspaces[0], 'ws-9')
  assert.equal(disabledRes.sessionCalls.create.length, 0)
  assert.equal(disabledRes.sessionCalls.prompt.length, 0)

  // 4. Confirm-before-send lets user edit before sending
  const confirmSendRes = await runTaskAction({
    autoPrompt: { enabled: true, confirmBeforeSend: true, taskStart: 'DRAFT {{serial}}' },
    actionIndex: 0,
    confirmAction: 'send',
    editedText: 'EDITED BY USER: T-1',
  })
  assert.equal(confirmSendRes.previewStatus, 'confirm-prompt')
  assert.ok(confirmSendRes.previewDraft.includes('【v3 运行边界与派工约束'))
  assert.ok(confirmSendRes.previewDraft.includes('DRAFT T-1'))
  assert.ok(confirmSendRes.previewDraft.includes(TASK_STATUS_TRANSITION_RULE))
  assert.equal(confirmSendRes.openedWorkspaces[0], 'ws-9')
  assert.equal(confirmSendRes.sessionCalls.prompt[0].content[0].text, 'EDITED BY USER: T-1')
  assert.deepEqual(JSON.parse(JSON.stringify(confirmSendRes.sessionCalls.rename)), [
    { sessionId: 'sess-9', title: 'T-1 新任务A' },
  ])

  // 5. Confirm-before-send skip opens workspace without sending
  const confirmSkipRes = await runTaskAction({
    autoPrompt: { enabled: true, confirmBeforeSend: true, taskStart: 'DRAFT {{serial}}' },
    actionIndex: 0,
    confirmAction: 'skip',
  })
  assert.equal(confirmSkipRes.previewStatus, 'confirm-prompt')
  assert.equal(confirmSkipRes.openedWorkspaces[0], 'ws-9')
  assert.equal(confirmSkipRes.sessionCalls.create.length, 0)
  assert.equal(confirmSkipRes.sessionCalls.prompt.length, 0)

  // 6. Missing confirmBeforeSend key defaults to confirm-first (new default behavior)
  const defaultConfirmRes = await runTaskAction({
    autoPrompt: { enabled: true },
    actionIndex: 0,
  })
  assert.equal(defaultConfirmRes.previewStatus, 'confirm-prompt')
  assert.ok(defaultConfirmRes.previewDraft.includes('新任务A'))

  // 7. Entirely missing autoPrompt config also defaults to confirm-first
  const missingConfigRes = await runTaskAction({
    autoPrompt: undefined,
    actionIndex: 1,
  })
  assert.equal(missingConfigRes.previewStatus, 'confirm-prompt')
  assert.ok(missingConfigRes.previewDraft.includes('进行中B'))

  // 8. Explicit opt-out keeps the old send-immediately behavior
  const optOutRes = await runTaskAction({
    autoPrompt: { enabled: true, confirmBeforeSend: false },
    actionIndex: 1,
  })
  assert.equal(optOutRes.previewStatus, 'idle')
  assert.equal(optOutRes.sessionCalls.prompt.length, 1)
  assert.ok(optOutRes.sessionCalls.prompt[0].content[0].text.includes('进行中B'))
  } finally {
    await wf.cleanup()
  }
})

test('sends task continue prompt reliably when DSH connects workspace or unmounts panel on openWorkspace', async () => {
  const wf = await createRealWorkflowBackend()
  try {
  const continueIssue = makeIssue({ id: 'issue-cont', title: '继续开发任务', serialNumber: 'T-42', statusStageId: '2' })

  async function runScenario({ withConnectWorkspace, promptError = null }) {
    let definition
    const context = {
      window: {
        __ModuleLoader__: { load(value) { definition = value } },
        innerHeight: 800,
        addEventListener() {},
        removeEventListener() {},
      },
      console, AbortController, Intl, Date, URL,
    }
    vm.runInNewContext(source, context)

    const stateSlots = []
    const refSlots = []
    const effectSlots = []
    let stateIdx = 0
    let refIdx = 0
    let effectIdx = 0
    let pendingEffects = []
    let latestTree = null
    let scheduled = false
    function scheduleRerender() {
      if (scheduled) return
      scheduled = true
      queueMicrotask(() => { scheduled = false; rerender() })
    }
    const React = {
      createElement(type, props, ...children) { return { type, props: props || {}, children } },
      useState(initial) {
        const idx = stateIdx++
        if (!(idx in stateSlots)) stateSlots[idx] = typeof initial === 'function' ? initial() : initial
        const setState = (updater) => {
          stateSlots[idx] = typeof updater === 'function' ? updater(stateSlots[idx]) : updater
          scheduleRerender()
        }
        return [stateSlots[idx], setState]
      },
      useRef(initial) {
        const idx = refIdx++
        if (!(idx in refSlots)) refSlots[idx] = { current: initial }
        return refSlots[idx]
      },
      useCallback(fn) { return fn },
      useEffect(effect, deps) {
        const idx = effectIdx++
        const prev = effectSlots[idx]
        const changed = !prev || !deps || deps.some((d, i) => !Object.is(d, prev.deps[i]))
        if (changed) pendingEffects.push({ idx, effect, deps })
      },
      useSyncExternalStore(_sub, getSnapshot) { return getSnapshot() },
      useId() { return 'test-id' },
    }
    const plugin = definition.factory((name) => {
      if (name === 'react') return React
      if (name === '@deepseek-ai/dsh-client-ui-primitives') return {}
      throw new Error(`Unexpected require: ${name}`)
    })

    const events = []
    const sessionCalls = { create: [], prompt: [] }
    const registrations = []

    function simulatePanelUnmount() {
      events.push('unmount')
      for (const slot of effectSlots) {
        slot?.cleanup?.()
      }
    }

    const rpc = {
      async call(_channel, endpoint, payload) {
        if (endpoint === 'load') {
          return { ok: true, value: issueData({ items: [continueIssue], totalCount: 1, hasMore: false, truncated: false }) }
        }
        if (endpoint === 'detail') {
          return { ok: true, value: { ...continueIssue, description: '详细继续说明' } }
        }
        if (endpoint === 'cloneRepos') {
          return {
            ok: true,
            value: {
              empty: false,
              baseDir: '/Users/tester/project',
              results: [{ name: 'repo-c', path: 'repo-c', targetDir: '/Users/tester/project/repo-c', status: 'exists', error: '' }],
            },
          }
        }
        const wfRes = await wf.handle(endpoint, payload)
        if (wfRes) return wfRes
        throw new Error(`Unexpected RPC: ${endpoint}`)
      },
    }
    const workspaces = { async create(input) { return { workspaceId: 'ws-cont', path: input.path } } }
    const uiWorkspace = withConnectWorkspace
      ? {
          async connectWorkspace(wsId) {
            events.push(`connectWorkspace:${wsId}`)
            return 'sess-connected'
          },
          async openWorkspace(wsId) {
            events.push(`openWorkspace:${wsId}`)
            simulatePanelUnmount()
          },
          openSession(sid) {
            events.push(`openSession:${sid}`)
            simulatePanelUnmount()
          },
        }
      : {
          async openWorkspace(wsId, beforeOpen) {
            events.push(`openWorkspace:${wsId}`)
            beforeOpen?.('sess-before-open')
            // Mirrors real DSH AppFrame unmounting the panel on selectPanel(null)
            simulatePanelUnmount()
          },
        }
    const sessionRemote = {
      async create(req) {
        events.push(`session.create:${req.workspaceId}`)
        sessionCalls.create.push(req)
        return { ok: true, value: { sessionId: 'sess-extra' } }
      },
      async prompt(req) {
        events.push(`session.prompt:${req.sessionId}`)
        sessionCalls.prompt.push(req)
        if (promptError) return { ok: false, error: { code: 'session/failed', message: promptError } }
        return { ok: true, value: { accepted: true } }
      },
    }

    const handoffSnapshot = {
      status: 'ready',
      writable: true,
      value: {
        accounts: [{ id: 'acc-1', platform: 'codeup', username: 'tester' }],
        selectedAccountId: 'acc-1',
        autoPrompt: { confirmBeforeSend: false },
      },
    }
    plugin.apply({
      effect(setup) { return setup() },
      locale: { register() { return () => {} }, bind() { return key => zhDict[key] ?? key } },
      configForms: { get: () => ({ getSnapshot: () => handoffSnapshot, subscribe: () => () => {} }) },
      remote: { credentials: {}, session: sessionRemote },
      connection: { rpc },
      workspaces,
      uiWorkspace,
      layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
      slots: {
        inject(_owner, setup) { return setup() },
        register(options, component) { registrations.push({ options, component }); return () => {} },
      },
    })

    const main = registrations.find(item => item.options.name === 'main')
  const mainProps = {
    t: key => zhDict[key] ?? key,
    ...(typeof main.options.inject === 'function' ? main.options.inject() : {}),
  }
    function findNode(node, name) {
      if (!node || typeof node !== 'object') return null
      if (Array.isArray(node)) { for (const c of node) { const f = findNode(c, name); if (f) return f }; return null }
      if (typeof node.type === 'function' && node.type.name === name) return node
      if (typeof node.type === 'function') return findNode(node.type({ ...node.props, children: node.children }), name)
      return findNode(node.children, name)
    }
    const mainTree = React.createElement(main.component, { ...main.options.inject(), t: key => zhDict[key] ?? key })
    const workbenchNode = findNode(mainTree, 'IssueWorkbench')
    const IssueWorkbench = workbenchNode.type
    const workbenchProps = workbenchNode.props

    function collect(node, pred, list = []) {
      if (!node || typeof node !== 'object') return list
      if (Array.isArray(node)) { node.forEach(c => collect(c, pred, list)); return list }
      if (typeof node.type === 'function') {
        if (node.type.name === 'IssueListItem') {
          collect(node.type({ ...node.props, children: node.children }), pred, list)
        }
        return list
      }
      if (pred(node)) list.push(node)
      if (Array.isArray(node.children)) node.children.forEach(c => collect(c, pred, list))
      return list
    }

    function rerender() {
      stateIdx = 0; refIdx = 0; effectIdx = 0; pendingEffects = []
      latestTree = IssueWorkbench(workbenchProps)
      const effectsToRun = pendingEffects
      pendingEffects = []
      for (const item of effectsToRun) {
        effectSlots[item.idx]?.cleanup?.()
        effectSlots[item.idx] = { deps: item.deps, cleanup: undefined }
        const cleanup = item.effect()
        effectSlots[item.idx].cleanup = typeof cleanup === 'function' ? cleanup : undefined
      }
    }

    rerender()
    await new Promise(resolve => setTimeout(resolve, 25))
    const continueBtn = collect(latestTree, n => n.type === 'button' && n.props?.['data-action'] === 'continue')[0]
    assert.ok(continueBtn)
    continueBtn.props.onClick({ stopPropagation() {} })
    await new Promise(resolve => setTimeout(resolve, 25))

    return { events, sessionCalls, cloneState: stateSlots[6] }
  }

  // 1. Real DSH path: connectWorkspace -> prompt -> openSession (no duplicate session.create)
  const dshRes = await runScenario({ withConnectWorkspace: true })
  assert.deepEqual(dshRes.events, [
    'connectWorkspace:ws-cont',
    'session.prompt:sess-connected',
    'openSession:sess-connected',
    'unmount',
  ])
  assert.equal(dshRes.sessionCalls.create.length, 0)
  assert.equal(dshRes.sessionCalls.prompt.length, 1)
  assert.equal(dshRes.sessionCalls.prompt[0].sessionId, 'sess-connected')
  assert.ok(dshRes.sessionCalls.prompt[0].content[0].text.includes('继续开发任务'))
  assert.ok(dshRes.sessionCalls.prompt[0].content[0].text.includes('详细继续说明'))

  // 2. Fallback openWorkspace path where openWorkspace unmounts the panel immediately
  const unmountRes = await runScenario({ withConnectWorkspace: false })
  assert.deepEqual(unmountRes.events, [
    'openWorkspace:ws-cont',
    'unmount',
    'session.prompt:sess-before-open',
  ])
  assert.equal(unmountRes.sessionCalls.create.length, 0)
  assert.equal(unmountRes.sessionCalls.prompt.length, 1)
  assert.equal(unmountRes.sessionCalls.prompt[0].sessionId, 'sess-before-open')

  // 3. Prompt failure stays visible in the modal without silently navigating to an empty dialog
  const failRes = await runScenario({ withConnectWorkspace: true, promptError: 'model unavailable' })
  assert.deepEqual(failRes.events, [
    'connectWorkspace:ws-cont',
    'session.prompt:sess-connected',
  ])
  assert.equal(failRes.cloneState.status, 'done')
  assert.ok(failRes.cloneState.error.includes('model unavailable'))
  } finally {
    await wf.cleanup()
  }
})

test('confirm-prompt preview can pick a session model applied before the prompt sends', async () => {
  const wf = await createRealWorkflowBackend()
  try {
  const startIssue = makeIssue({ id: 'issue-m', title: '模型任务A', serialNumber: 'T-M1', statusStageId: '1' })

  const catalogPayload = {
    default: { provider: 'deepseek', model: 'deepseek-reasoner' },
    routableProviders: ['deepseek', 'moonshot'],
    groups: [
      {
        id: 'deepseek', name: 'DeepSeek',
        models: [
          { id: 'deepseek-chat', name: 'DeepSeek Chat' },
          {
            id: 'deepseek-reasoner', name: 'DeepSeek Reasoner',
            reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], defaultEffort: 'low' },
          },
        ],
      },
      { id: 'moonshot', name: 'Moonshot', models: [{ id: 'kimi-k2', name: 'Kimi K2' }] },
    ],
    failures: [],
  }

  async function runScenario({
    withModelApi = true,
    selectModelError = '',
    confirmAction = 'send',
    pickModelValue = '',
    pickEffort = '',
    openSessionId = '',
  }) {
    let definition
    const context = {
      window: {
        __ModuleLoader__: { load(value) { definition = value } },
        innerHeight: 800,
        addEventListener() {},
        removeEventListener() {},
      },
      console, AbortController, Intl, Date, URL,
    }
    vm.runInNewContext(source, context)

    const stateSlots = []
    const refSlots = []
    const effectSlots = []
    let stateIdx = 0
    let refIdx = 0
    let effectIdx = 0
    let pendingEffects = []
    let latestTree = null
    let scheduled = false
    function scheduleRerender() {
      if (scheduled) return
      scheduled = true
      queueMicrotask(() => { scheduled = false; rerender() })
    }
    const React = {
      createElement(type, props, ...children) { return { type, props: props || {}, children } },
      useState(initial) {
        const idx = stateIdx++
        if (!(idx in stateSlots)) stateSlots[idx] = typeof initial === 'function' ? initial() : initial
        const setState = (updater) => {
          stateSlots[idx] = typeof updater === 'function' ? updater(stateSlots[idx]) : updater
          scheduleRerender()
        }
        return [stateSlots[idx], setState]
      },
      useRef(initial) {
        const idx = refIdx++
        if (!(idx in refSlots)) refSlots[idx] = { current: initial }
        return refSlots[idx]
      },
      useCallback(fn) { return fn },
      useEffect(effect, deps) {
        const idx = effectIdx++
        const prev = effectSlots[idx]
        const changed = !prev || !deps || deps.some((d, i) => !Object.is(d, prev.deps[i]))
        if (changed) pendingEffects.push({ idx, effect, deps })
      },
      useSyncExternalStore(_sub, getSnapshot) { return getSnapshot() },
      useId() { return 'test-id' },
    }
    const plugin = definition.factory((name) => {
      if (name === 'react') return React
      if (name === '@deepseek-ai/dsh-client-ui-primitives') return {}
      throw new Error(`Unexpected require: ${name}`)
    })
    const registrations = []
    const openedWorkspaces = []
    const focusedSessions = []
    const sessionEvents = []
    const rpc = {
      async call(_channel, endpoint, payload) {
        if (endpoint === 'load') {
          return { ok: true, value: issueData({ items: [startIssue], totalCount: 1, hasMore: false, truncated: false }) }
        }
        if (endpoint === 'detail') {
          return { ok: true, value: { ...startIssue, description: '详情-T-M1' } }
        }
        if (endpoint === 'cloneRepos') {
          return {
            ok: true,
            value: {
              empty: false,
              baseDir: '/Users/tester/project',
              results: [{ name: 'repo-a', path: 'repo-a', targetDir: '/Users/tester/project/repo-a', status: 'exists', error: '' }],
            },
          }
        }
        const wfRes = await wf.handle(endpoint, payload)
        if (wfRes) return wfRes
        throw new Error(`Unexpected RPC: ${endpoint}`)
      },
    }
    const workspaces = { async create(input) { return { workspaceId: 'ws-9', path: input.path } } }
    const uiWorkspace = {
      async openWorkspace(id, cb) {
        openedWorkspaces.push(id)
        if (openSessionId && typeof cb === 'function') cb(openSessionId)
      },
      async openSession(id) { focusedSessions.push(id) },
    }
    const sessionRemote = {
      async create(req) { sessionEvents.push(['create', req]); return { ok: true, value: { sessionId: 'sess-9' } } },
      async prompt(req) { sessionEvents.push(['prompt', req]); return { ok: true, value: { accepted: true } } },
    }
    const modelsRemote = withModelApi
      ? {
          async catalog() {
            sessionEvents.push(['modelCatalog'])
            return { ok: true, value: catalogPayload }
          },
        }
      : undefined
    if (withModelApi) {
      sessionRemote.selectModel = async (req) => {
        sessionEvents.push(['selectModel', req])
        if (selectModelError) return { ok: false, error: { message: selectModelError } }
        return { ok: true, value: { selected: { provider: req.provider, model: req.model } } }
      }
    }
    const snap = {
      status: 'ready',
      writable: true,
      value: {
        accounts: [{ id: 'acc-1', platform: 'codeup', username: 'tester' }],
        selectedAccountId: 'acc-1',
        autoPrompt: { enabled: true, confirmBeforeSend: true, taskStart: 'DRAFT {{serial}}' },
      },
    }
    plugin.apply({
      effect(setup) { return setup() },
      locale: { register() { return () => {} }, bind() { return key => zhDict[key] ?? key } },
      configForms: { get: () => ({ getSnapshot: () => snap, subscribe: () => () => {} }) },
      remote: { credentials: {}, models: modelsRemote, session: sessionRemote },
      connection: { rpc },
      workspaces,
      uiWorkspace,
      layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
      slots: {
        inject(_owner, setup) { return setup() },
        register(options, component) { registrations.push({ options, component }); return () => {} },
      },
    })

    const main = registrations.find(item => item.options.name === 'main')
  const mainProps = {
    t: key => zhDict[key] ?? key,
    ...(typeof main.options.inject === 'function' ? main.options.inject() : {}),
  }
    function findNode(node, name) {
      if (!node || typeof node !== 'object') return null
      if (Array.isArray(node)) { for (const c of node) { const f = findNode(c, name); if (f) return f } return null }
      if (typeof node.type === 'function' && node.type.name === name) return node
      if (typeof node.type === 'function') return findNode(node.type({ ...node.props, children: node.children }), name)
      return findNode(node.children, name)
    }
    const mainTree = React.createElement(main.component, { ...main.options.inject(), t: key => zhDict[key] ?? key })
    const workbenchNode = findNode(mainTree, 'IssueWorkbench')
    const IssueWorkbench = workbenchNode.type
    const workbenchProps = workbenchNode.props

    const RENDERABLE = new Set(['IssueListItem', 'TaskCloneModal', 'DialogModal', 'NativeSelect'])
    function collect(node, pred, list = []) {
      if (!node || typeof node !== 'object') return list
      if (Array.isArray(node)) { node.forEach(c => collect(c, pred, list)); return list }
      if (typeof node.type === 'function') {
        if (RENDERABLE.has(node.type.name)) {
          collect(node.type({ ...node.props, children: node.children }), pred, list)
        }
        return list
      }
      if (pred(node)) list.push(node)
      if (node.props?.footer) collect(node.props.footer, pred, list)
      if (node.props?.anchor) collect(node.props.anchor, pred, list)
      if (Array.isArray(node.children)) node.children.forEach(c => collect(c, pred, list))
      return list
    }

    function rerender() {
      stateIdx = 0; refIdx = 0; effectIdx = 0; pendingEffects = []
      latestTree = IssueWorkbench(workbenchProps)
      const effectsToRun = pendingEffects
      pendingEffects = []
      for (const item of effectsToRun) {
        effectSlots[item.idx]?.cleanup?.()
        effectSlots[item.idx] = { deps: item.deps, cleanup: undefined }
        const cleanup = item.effect()
        effectSlots[item.idx].cleanup = typeof cleanup === 'function' ? cleanup : undefined
      }
    }

    rerender()
    await new Promise(resolve => setTimeout(resolve, 25))
    const actionBtns = collect(latestTree, n => n.type === 'button' && String(n.props?.className).includes('__taskActionBtn'))
    assert.ok(actionBtns.length >= 1, 'expected a start/continue button')
    actionBtns[0].props.onClick({ stopPropagation() {} })
    await new Promise(resolve => setTimeout(resolve, 30))

    const previewStatus = stateSlots[6].status
    const result = {
      previewStatus,
      sessionEvents,
      openedWorkspaces,
      focusedSessions,
      modelSelectFound: false,
      pickerRowFound: false,
      effortSelectFound: false,
      defaultOptionLabel: '',
      finalStatus: '',
      finalError: '',
    }
    if (previewStatus !== 'confirm-prompt') return result

    const pickerRows = collect(latestTree, n => n.props?.['data-role'] === 'model-picker')
    const modelSelects = collect(latestTree, n => n.type === 'select' && String(n.props?.className).includes('__modelSelect'))
    result.modelSelectFound = modelSelects.length > 0
    result.pickerRowFound = pickerRows.length > 0
    if (modelSelects.length > 0) {
      const options = []
      const visitOptions = (node) => {
        if (!node || typeof node !== 'object') return
        if (Array.isArray(node)) { node.forEach(visitOptions); return }
        if (node.type === 'option') options.push({ value: node.props?.value, label: node.children?.[0] })
        if (Array.isArray(node.children)) node.children.forEach(visitOptions)
      }
      visitOptions(modelSelects[0])
      result.options = options
      result.defaultOptionLabel = String(options[0]?.label ?? '')
      result.selectedModelValue = String(modelSelects[0].props.value ?? '')
    }

    if (pickModelValue && modelSelects.length > 0) {
      modelSelects[0].props.onChange({ target: { value: pickModelValue } })
      await new Promise(resolve => setTimeout(resolve, 15))
    }
    if (pickEffort) {
      const effortSelects = collect(latestTree, n => n.type === 'select' && String(n.props?.className).includes('__effortSelect'))
      result.effortSelectFound = effortSelects.length > 0
      if (effortSelects.length > 0) {
        effortSelects[0].props.onChange({ target: { value: pickEffort } })
        await new Promise(resolve => setTimeout(resolve, 15))
      }
    }

    const targetAction = confirmAction === 'skip' ? 'skip-send-prompt' : 'confirm-send-prompt'
    const btn = collect(latestTree, n => n.type === 'button' && n.props?.['data-action'] === targetAction)[0]
    assert.ok(btn, `expected modal button ${targetAction}`)
    btn.props.onClick()
    await new Promise(resolve => setTimeout(resolve, 30))
    result.finalStatus = stateSlots[6].status
    result.finalError = stateSlots[6].error || ''
    return result
  }

  // 1. Picking a model with a reasoning effort applies both before the prompt sends.
  const picked = await runScenario({
    pickModelValue: '["deepseek","deepseek-reasoner"]',
    pickEffort: 'high',
  })
  assert.equal(picked.previewStatus, 'confirm-prompt')
  assert.equal(picked.modelSelectFound, true)
  assert.equal(picked.options.some(option => option.value === '@default'), false, 'no default-model option should be rendered')
  assert.equal(picked.selectedModelValue, '["deepseek","deepseek-reasoner"]')
  assert.equal(picked.effortSelectFound, true)
  const eventTypes = picked.sessionEvents.map(event => event[0])
  const selectIdx = eventTypes.indexOf('selectModel')
  const promptIdx = eventTypes.indexOf('prompt')
  assert.ok(selectIdx >= 0, 'selectModel must be called')
  assert.ok(promptIdx > selectIdx, 'selectModel must run before prompt')
  const selectReq = picked.sessionEvents[selectIdx][1]
  assert.deepEqual(JSON.parse(JSON.stringify(selectReq)), {
    sessionId: 'sess-9',
    provider: 'deepseek',
    model: 'deepseek-reasoner',
    reasoningEffort: 'high',
  })

  // 2. Leaving the picker untouched explicitly applies the catalog default model.
  const untouched = await runScenario({})
  assert.equal(untouched.modelSelectFound, true)
  const untouchedSelect = untouched.sessionEvents.find(event => event[0] === 'selectModel')
  assert.deepEqual(JSON.parse(JSON.stringify(untouchedSelect?.[1])), {
    sessionId: 'sess-9', provider: 'deepseek', model: 'deepseek-reasoner',
  })
  assert.equal(untouched.sessionEvents.some(event => event[0] === 'prompt'), true)

  // 2b. Changing the reasoning effort on the untouched default model works too.
  const defaultEffort = await runScenario({ pickEffort: 'high' })
  assert.equal(defaultEffort.effortSelectFound, true)
  const defaultEffortSelect = defaultEffort.sessionEvents.find(event => event[0] === 'selectModel')
  assert.deepEqual(JSON.parse(JSON.stringify(defaultEffortSelect?.[1])), {
    sessionId: 'sess-9', provider: 'deepseek', model: 'deepseek-reasoner', reasoningEffort: 'high',
  })


  // 3. Models without reasoning efforts hide the effort select, and the
  // selection applies without a reasoningEffort key.
  const plain = await runScenario({ pickModelValue: '["moonshot","kimi-k2"]' })
  assert.equal(plain.effortSelectFound, false)
  const plainSelect = plain.sessionEvents.find(event => event[0] === 'selectModel')
  assert.ok(plainSelect)
  assert.deepEqual(JSON.parse(JSON.stringify(plainSelect[1])), {
    sessionId: 'sess-9',
    provider: 'moonshot',
    model: 'kimi-k2',
  })

  // 4. Hosts without the model API render no picker but still send the prompt.
  const legacy = await runScenario({ withModelApi: false })
  assert.equal(legacy.modelSelectFound, false)
  assert.equal(legacy.pickerRowFound, false)
  assert.equal(legacy.sessionEvents.some(event => event[0] === 'prompt'), true)

  // 5. A failing selectModel aborts the send and surfaces the kickoff error.
  const failing = await runScenario({
    pickModelValue: '["deepseek","deepseek-reasoner"]',
    selectModelError: 'model unavailable',
  })
  assert.equal(failing.sessionEvents.some(event => event[0] === 'selectModel'), true)
  assert.equal(failing.sessionEvents.some(event => event[0] === 'prompt'), false)
  assert.equal(failing.finalStatus, 'done')
  assert.ok(failing.finalError.includes('model unavailable'), `expected kickoff error, got: ${failing.finalError}`)

  // 6. Skipping the send still applies the picked model to the session the
  // workspace lands on, without sending any prompt.
  const skipped = await runScenario({
    confirmAction: 'skip',
    pickModelValue: '["deepseek","deepseek-reasoner"]',
    openSessionId: 'sess-opened',
  })
  const skipSelect = skipped.sessionEvents.find(event => event[0] === 'selectModel')
  assert.ok(skipSelect, 'skip path must still apply the picked model')
  assert.equal(skipSelect[1].sessionId, 'sess-opened')
  assert.equal(skipped.sessionEvents.some(event => event[0] === 'prompt'), false)
  } finally {
    await wf.cleanup()
  }
})

test('confirm-prompt preview loads remote.models.catalog() (DSH 0.4.x)', async () => {
  const wf = await createRealWorkflowBackend()
  try {
    let definition
    const context = {
      window: {
        __ModuleLoader__: { load(value) { definition = value } },
        innerHeight: 800,
        addEventListener() {},
        removeEventListener() {},
      },
      console, AbortController, Intl, Date, URL, setTimeout, clearTimeout,
    }
    vm.runInNewContext(source, context)

    let stateIdx = 0
    let refIdx = 0
    let effectIdx = 0
    const stateSlots = []
    const refSlots = []
    const effectSlots = []
    let pendingEffects = []
    let latestTree = null
    let scheduled = false
    function scheduleRerender() {
      if (scheduled) return
      scheduled = true
      queueMicrotask(() => { scheduled = false; rerender() })
    }
    const React = {
      createElement(type, props, ...children) { return { type, props: props || {}, children } },
      useState(initial) {
        const idx = stateIdx++
        if (!(idx in stateSlots)) stateSlots[idx] = typeof initial === 'function' ? initial() : initial
        const setState = (updater) => {
          stateSlots[idx] = typeof updater === 'function' ? updater(stateSlots[idx]) : updater
          scheduleRerender()
        }
        return [stateSlots[idx], setState]
      },
      useRef(initial) {
        const idx = refIdx++
        if (!(idx in refSlots)) refSlots[idx] = { current: initial }
        return refSlots[idx]
      },
      useCallback(fn) { return fn },
      useEffect(effect, deps) {
        const idx = effectIdx++
        const prev = effectSlots[idx]
        const changed = !prev || !deps || deps.some((d, i) => !Object.is(d, prev.deps[i]))
        if (changed) pendingEffects.push({ idx, effect, deps })
      },
      useSyncExternalStore(_sub, getSnapshot) { return getSnapshot() },
      useId() { return 'test-id' },
    }
    const plugin = definition.factory((name) => {
      if (name === 'react') return React
      if (name === '@deepseek-ai/dsh-client-ui-primitives') return {}
      throw new Error(`Unexpected require: ${name}`)
    })
    const startIssue = {
      id: 'T-M3',
      serialNumber: 'HSVIP-03',
      title: '测试 DSH 0.3 models.catalog',
      status: '待处理',
      statusStageId: '1',
      workitemType: { name: '需求' },
      categoryId: 'Req',
      assignedTo: [{ name: '测试' }],
      gmtCreate: '2026-04-01T09:00:00Z',
    }
    const registrations = []
    const sessionEvents = []
    const catalogCalls = []
    const rpc = {
      async call(_channel, endpoint, payload) {
        if (endpoint === 'load') {
          return { ok: true, value: issueData({ items: [startIssue], totalCount: 1, hasMore: false, truncated: false }) }
        }
        if (endpoint === 'detail') return { ok: true, value: { ...startIssue, description: '详情-T-M3' } }
        if (endpoint === 'cloneRepos') {
          return {
            ok: true,
            value: {
              empty: false,
              baseDir: '/Users/tester/project',
              results: [{ name: 'repo-a', path: 'repo-a', targetDir: '/Users/tester/project/repo-a', status: 'exists', error: '' }],
            },
          }
        }
        const wfRes = await wf.handle(endpoint, payload)
        if (wfRes) return wfRes
        throw new Error(`Unexpected RPC: ${endpoint}`)
      },
    }
    const modelsRemote = {
      async catalog() {
        catalogCalls.push(1)
        return {
          ok: true,
          value: {
            default: { provider: 'deepseek', model: 'deepseek-chat' },
            routableProviders: ['deepseek'],
            groups: [
              {
                id: 'deepseek',
                name: 'DeepSeek',
                models: [
                  { id: 'deepseek-chat', name: 'DeepSeek Chat' },
                  { id: 'deepseek-reasoner', name: 'DeepSeek Reasoner', reasoning: { efforts: [{ id: 'high', name: 'High' }] } },
                ],
              },
            ],
            failures: [],
          },
        }
      },
    }
    const sessionRemote = {
      async create(req) { sessionEvents.push(['create', req]); return { ok: true, value: { sessionId: 'sess-03' } } },
      async prompt(req) { sessionEvents.push(['prompt', req]); return { ok: true, value: { accepted: true } } },
      async selectModel(req) {
        sessionEvents.push(['selectModel', req])
        return { ok: true, value: { selected: { provider: req.provider, model: req.model } } }
      },
    }
    const snap = {
      status: 'ready',
      writable: true,
      value: {
        accounts: [{ id: 'acc-1', platform: 'codeup', username: 'tester' }],
        selectedAccountId: 'acc-1',
        autoPrompt: { enabled: true, confirmBeforeSend: true, taskStart: 'DRAFT {{serial}}' },
      },
    }
    plugin.apply({
      effect(setup) { return setup() },
      locale: { register() { return () => {} }, bind() { return key => zhDict[key] ?? key } },
      configForms: { get: () => ({ getSnapshot: () => snap, subscribe: () => () => {} }) },
      remote: { credentials: {}, models: modelsRemote, session: sessionRemote },
      connection: { rpc },
      workspaces: { async create(input) { return { workspaceId: 'ws-03', path: input.path } } },
      uiWorkspace: { async openWorkspace() {}, async openSession() {} },
      layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
      slots: {
        inject(_owner, setup) { return setup() },
        register(options, component) { registrations.push({ options, component }); return () => {} },
      },
    })

    const main = registrations.find(item => item.options.name === 'main')
    function findNode(node, name) {
      if (!node || typeof node !== 'object') return null
      if (Array.isArray(node)) { for (const c of node) { const f = findNode(c, name); if (f) return f } return null }
      if (typeof node.type === 'function' && node.type.name === name) return node
      if (typeof node.type === 'function') return findNode(node.type({ ...node.props, children: node.children }), name)
      return findNode(node.children, name)
    }
    const mainTree = React.createElement(main.component, {
      ...(typeof main.options.inject === 'function' ? main.options.inject() : {}),
      t: key => zhDict[key] ?? key,
    })
    const workbenchNode = findNode(mainTree, 'IssueWorkbench')
    const IssueWorkbench = workbenchNode.type
    const workbenchProps = workbenchNode.props

    const RENDERABLE = new Set(['IssueListItem', 'TaskCloneModal', 'DialogModal', 'NativeSelect'])
    function collect(node, pred, list = []) {
      if (!node || typeof node !== 'object') return list
      if (Array.isArray(node)) { node.forEach(c => collect(c, pred, list)); return list }
      if (typeof node.type === 'function') {
        if (RENDERABLE.has(node.type.name)) {
          collect(node.type({ ...node.props, children: node.children }), pred, list)
        }
        return list
      }
      if (pred(node)) list.push(node)
      if (node.props?.footer) collect(node.props.footer, pred, list)
      if (node.props?.anchor) collect(node.props.anchor, pred, list)
      if (Array.isArray(node.children)) node.children.forEach(c => collect(c, pred, list))
      return list
    }
    function rerender() {
      stateIdx = 0; refIdx = 0; effectIdx = 0; pendingEffects = []
      latestTree = IssueWorkbench(workbenchProps)
      const effectsToRun = pendingEffects
      pendingEffects = []
      for (const item of effectsToRun) {
        effectSlots[item.idx]?.cleanup?.()
        effectSlots[item.idx] = { deps: item.deps, cleanup: undefined }
        const cleanup = item.effect()
        effectSlots[item.idx].cleanup = typeof cleanup === 'function' ? cleanup : undefined
      }
    }
    rerender()
    await new Promise(resolve => setTimeout(resolve, 25))
    const actionBtns = collect(latestTree, n => n.type === 'button' && String(n.props?.className).includes('__taskActionBtn'))
    assert.ok(actionBtns.length >= 1, 'expected a start/continue button')
    actionBtns[0].props.onClick({ stopPropagation() {} })
    await new Promise(resolve => setTimeout(resolve, 30))

    const modelSelect = collect(latestTree, n => n.type === 'select' && String(n.props?.className).includes('__modelSelect'))[0]
    assert.ok(modelSelect, 'remote.models.catalog() should render session-model-select')
    assert.equal(catalogCalls.length, 1)
    modelSelect.props.onChange({ target: { value: '["deepseek","deepseek-reasoner"]' } })
    await new Promise(resolve => setTimeout(resolve, 10))

    const sendBtn = collect(latestTree, n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0]
    sendBtn.props.onClick()
    await new Promise(resolve => setTimeout(resolve, 30))

    const selectEvent = sessionEvents.find(event => event[0] === 'selectModel')
    assert.ok(selectEvent, 'selectModel must be called with chosen model from remote.models.catalog()')
    assert.deepEqual(JSON.parse(JSON.stringify(selectEvent[1])), {
      sessionId: 'sess-03',
      provider: 'deepseek',
      model: 'deepseek-reasoner',
    })
  } finally {
    await wf.cleanup()
  }
})

test('default task and PR prompt templates load from live truth-source and enforce v3 constraints without static fallback', async () => {
  const wf = await createRealWorkflowBackend()
  try {
    const requiredV3Keywords = [
      'barbara-minto-perspective',
      'scenario-analysis',
      'database-table-design',
      'taskmaster',
      'fast-context',
      'HdbsSteveRogers',
      'Blocked by',
      '待质量评审',
      'CONTEXT.md',
    ]
    const forbiddenLegacyPhrases = [
      '自测通过后，必须将任务状态变更为',
      '只保存到本地',
      'GLOSSARY',
      'PR 描述或任务明确要求',
    ]

    // Verify client.js contains ZERO static fallback template constants
    assert.equal(source.includes('DEFAULT_TASK_START_TEMPLATE'), false)
    assert.equal(source.includes('DEFAULT_TASK_CONTINUE_TEMPLATE'), false)
    assert.equal(source.includes('DEFAULT_PR_HANDLE_TEMPLATE'), false)

    // Mount PromptSettingsModal with live promptTemplates RPC and verify all 3 tabs
    const loaded = await wf.handle('promptTemplates', {})
    assert.equal(loaded.ok, true)
    assert.ok(loaded.value.sourcePath.endsWith('prompt-templates.mjs'))

    for (const tabId of ['taskStart', 'taskContinue', 'prHandle']) {
      const templateText = String(loaded.value[tabId] || '')
      for (const kw of requiredV3Keywords) {
        assert.ok(templateText.includes(kw), `${tabId} truth-source template missing "${kw}"`)
      }
      for (const legacy of forbiddenLegacyPhrases) {
        assert.equal(templateText.includes(legacy), false, `${tabId} truth-source template must not contain legacy "${legacy}"`)
      }
      if (tabId === 'taskStart' || tabId === 'taskContinue') {
        assert.equal(templateText.split(TASK_STATUS_TRANSITION_RULE).length - 1, 1, `${tabId} must include TASK_STATUS_TRANSITION_RULE once`)
      }
    }
  } finally {
    await wf.cleanup()
  }
})

test('confirm-prompt modal hosts optional baseBranch with confirm-first cloning, non-destructive prompt sync, existing-branch reuse, inline error recovery, and backward-compatible direct mode', async () => {
  const workflowBackends = []
  try {
  const issueA = makeIssue({ id: 'issue-int-a', title: '多 Slice 集成任务 A', serialNumber: 'EWUX-9001', statusStageId: '1' })
  const issueB = makeIssue({ id: 'issue-int-b', title: '独立任务 B', serialNumber: 'EWUX-9002', statusStageId: '2' })

  const catalogPayload = {
    default: { provider: 'deepseek', model: 'deepseek-chat' },
    routableProviders: ['deepseek'],
    groups: [
      {
        id: 'deepseek',
        name: 'DeepSeek',
        models: [
          { id: 'deepseek-chat', name: 'DeepSeek Chat' },
          {
            id: 'deepseek-reasoner',
            name: 'DeepSeek Reasoner',
            reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], defaultEffort: 'low' },
          },
        ],
      },
    ],
    failures: [],
  }

  async function createWorkbenchHarness({
    autoPrompt = { enabled: true, confirmBeforeSend: true },
    cloneResponder = null,
    withModelApi = true,
    connectWorkspaceError = '',
    workspacesCreate = null,
  } = {}) {
    const wf = await createRealWorkflowBackend()
    workflowBackends.push(wf)
    let definition
    const context = {
      window: {
        __ModuleLoader__: { load(value) { definition = value } },
        innerHeight: 800,
        addEventListener() {},
        removeEventListener() {},
      },
      console, AbortController, Intl, Date, URL,
    }
    vm.runInNewContext(source, context)

    const stateSlots = []
    const refSlots = []
    const effectSlots = []
    let stateIdx = 0
    let refIdx = 0
    let effectIdx = 0
    let pendingEffects = []
    let latestTree = null
    let scheduled = false
    function scheduleRerender() {
      if (scheduled) return
      scheduled = true
      queueMicrotask(() => { scheduled = false; rerender() })
    }
    const React = {
      createElement(type, props, ...children) { return { type, props: props || {}, children } },
      useState(initial) {
        const idx = stateIdx++
        if (!(idx in stateSlots)) stateSlots[idx] = typeof initial === 'function' ? initial() : initial
        const setState = (updater) => {
          stateSlots[idx] = typeof updater === 'function' ? updater(stateSlots[idx]) : updater
          scheduleRerender()
        }
        return [stateSlots[idx], setState]
      },
      useRef(initial) {
        const idx = refIdx++
        if (!(idx in refSlots)) refSlots[idx] = { current: initial }
        return refSlots[idx]
      },
      useCallback(fn) { return fn },
      useEffect(effect, deps) {
        const idx = effectIdx++
        const prev = effectSlots[idx]
        const changed = !prev || !deps || deps.some((d, i) => !Object.is(d, prev.deps[i]))
        if (changed) pendingEffects.push({ idx, effect, deps })
      },
      useSyncExternalStore(_sub, getSnapshot) { return getSnapshot() },
      useId() { return 'test-id' },
    }
    const plugin = definition.factory((name) => {
      if (name === 'react') return React
      if (name === '@deepseek-ai/dsh-client-ui-primitives') return {}
      throw new Error(`Unexpected require: ${name}`)
    })

    const registrations = []
    const rpcCalls = []
    const openedWorkspaces = []
    const sessionEvents = []

    const rpc = {
      async call(_channel, endpoint, payload) {
        rpcCalls.push({ endpoint, payload: JSON.parse(JSON.stringify(payload || {})) })
        if (endpoint === 'load') {
          return {
            ok: true,
            value: {
              organizations: [{ id: 'org-1', name: '我的组织' }],
              projects: [{ id: 'proj-1', name: '项目一' }],
              selectedOrganizationId: 'org-1',
              selectedProjectId: 'all',
              items: [issueA, issueB],
              hasMore: false,
              nextCursor: null,
              totalCount: 2,
            },
          }
        }
        if (endpoint === 'detail') {
          const matched = payload.issueId === issueB.id ? issueB : issueA
          return { ok: true, value: { ...matched, description: `描述-${matched.serialNumber}` } }
        }
        if (endpoint === 'cloneRepos') {
          if (typeof cloneResponder === 'function') {
            return cloneResponder(payload, rpcCalls.filter(c => c.endpoint === 'cloneRepos').length)
          }
          return {
            ok: true,
            value: {
              empty: false,
              baseDir: '/Users/tester/project',
              results: [{
                name: 'app-repo',
                path: 'app-repo',
                targetDir: `/Users/tester/project/worktrees/app-repo/${payload.worktreeBranch.replace('/', '-')}`,
                status: 'cloned',
                branch: payload.worktreeBranch,
                baseBranch: payload.baseBranch || 'origin/master',
                worktree: true,
                worktreeCreated: true,
                error: '',
              }],
            },
          }
        }
        const wfRes = await wf.handle(endpoint, payload)
        if (wfRes) return wfRes
        return { ok: true, value: {} }
      },
    }
    const workspaces = {
      async create(input) {
        if (typeof workspacesCreate === 'function') return workspacesCreate(input)
        return { workspaceId: `ws-${openedWorkspaces.length + 1}`, path: input.path }
      },
    }
    const uiWorkspace = {
      async openWorkspace(workspaceId) { openedWorkspaces.push(workspaceId) },
      ...(connectWorkspaceError ? {
        async connectWorkspace() { throw new Error(connectWorkspaceError) },
        async openSession() {},
      } : {}),
    }
    const sessionRemote = {
      async create(req) { sessionEvents.push(['create', req]); return { ok: true, value: { sessionId: 'sess-int' } } },
      async prompt(req) { sessionEvents.push(['prompt', req]); return { ok: true, value: { accepted: true } } },
    }
    const modelsRemote = withModelApi
      ? { async catalog() { return { ok: true, value: catalogPayload } } }
      : undefined
    if (withModelApi) {
      sessionRemote.selectModel = async (req) => {
        sessionEvents.push(['selectModel', JSON.parse(JSON.stringify(req))])
        return { ok: true, value: { selected: { provider: req.provider, model: req.model } } }
      }
    }

    plugin.apply({
      effect(setup) { return setup() },
      locale: { register() { return () => {} }, bind() { return key => zhDict[key] ?? key } },
      configForms: {
        get: () => ({
          getSnapshot: () => ({
            ...accountSnapshot(),
            value: { ...accountSnapshot().value, autoPrompt },
          }),
          subscribe: () => () => {},
        }),
      },
      remote: { credentials: {}, models: modelsRemote, session: sessionRemote },
      connection: { rpc },
      workspaces,
      uiWorkspace,
      layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
      slots: {
        inject(_owner, setup) { return setup() },
        register(options, component) { registrations.push({ options, component }); return () => {} },
      },
    })

    const main = registrations.find(item => item.options.name === 'main')
  const mainProps = {
    t: key => zhDict[key] ?? key,
    ...(typeof main.options.inject === 'function' ? main.options.inject() : {}),
  }
    function findNode(node, fnName) {
      if (!node || typeof node !== 'object') return null
      if (Array.isArray(node)) {
        for (const child of node) {
          const found = findNode(child, fnName)
          if (found) return found
        }
        return null
      }
      if (typeof node.type === 'function' && node.type.name === fnName) return node
      if (typeof node.type === 'function') return findNode(node.type({ ...node.props, children: node.children }), fnName)
      return findNode(node.children, fnName)
    }
    const mainTree = React.createElement(main.component, { ...main.options.inject(), t: key => zhDict[key] ?? key })
    const workbenchNode = findNode(mainTree, 'IssueWorkbench')
    const IssueWorkbench = workbenchNode.type
    const workbenchProps = workbenchNode.props

    const RENDERABLE = new Set(['IssueListItem', 'TaskCloneModal', 'DialogModal', 'NativeSelect'])
    function collect(node, predicate, list = []) {
      if (!node || typeof node !== 'object') return list
      if (Array.isArray(node)) { node.forEach(child => collect(child, predicate, list)); return list }
      if (typeof node.type === 'function') {
        if (RENDERABLE.has(node.type.name)) {
          collect(node.type({ ...node.props, children: node.children }), predicate, list)
        }
        return list
      }
      if (predicate(node)) list.push(node)
      if (node.props?.footer) collect(node.props.footer, predicate, list)
      if (Array.isArray(node.children)) node.children.forEach(child => collect(child, predicate, list))
      return list
    }

    function collectTexts(node, list = []) {
      if (node === null || node === undefined || node === false || node === true) return list
      if (typeof node === 'string' || typeof node === 'number') { list.push(String(node)); return list }
      if (Array.isArray(node)) { node.forEach(child => collectTexts(child, list)); return list }
      if (typeof node !== 'object') return list
      if (typeof node.type === 'function') {
        if (RENDERABLE.has(node.type.name)) {
          collectTexts(node.type({ ...node.props, children: node.children }), list)
        }
        return list
      }
      if (Array.isArray(node.children)) node.children.forEach(child => collectTexts(child, list))
      return list
    }

    function rerender() {
      stateIdx = 0
      refIdx = 0
      effectIdx = 0
      pendingEffects = []
      latestTree = IssueWorkbench(workbenchProps)
      const effectsToRun = pendingEffects
      pendingEffects = []
      for (const item of effectsToRun) {
        effectSlots[item.idx]?.cleanup?.()
        effectSlots[item.idx] = { deps: item.deps, cleanup: undefined }
        const cleanup = item.effect()
        effectSlots[item.idx].cleanup = typeof cleanup === 'function' ? cleanup : undefined
      }
    }

    const settle = (ms = 25) => new Promise(resolve => setTimeout(resolve, ms))

    return {
      rerender,
      settle,
      getTree: () => latestTree,
      getCloneState: () => stateSlots[6],
      collect: pred => collect(latestTree, pred),
      collectTexts: () => collectTexts(latestTree).join(' '),
      rpcCalls,
      openedWorkspaces,
      sessionEvents,
      workflowBackend: wf,
    }
  }

  // 1. Toolbar has NO baseBranch input; clicking Start opens confirm-prompt WITHOUT calling cloneRepos;
  //    canceling triggers 0 cloneRepos calls; reopening on another task resets baseBranch to empty.
  {
    const h = await createWorkbenchHarness()
    h.rerender()
    await h.settle()

    assert.equal(h.collect(n => n.type === 'input' && n.props?.['data-role'] === 'base-branch-input').length, 0,
      'top toolbar must not render baseBranch input')

    const actionBtns = h.collect(n => n.type === 'button' && String(n.props?.className).includes('__taskActionBtn'))
    assert.equal(actionBtns.length, 2)
    actionBtns[0].props.onClick({ stopPropagation() {} })
    await h.settle()

    assert.equal(h.getCloneState().status, 'confirm-prompt')
    assert.equal(h.rpcCalls.filter(c => c.endpoint === 'cloneRepos').length, 0,
      'opening confirm-prompt must NOT call cloneRepos yet')
    assert.equal(h.rpcCalls.filter(c => c.endpoint === 'detail').length, 1)

    // Modal renders both model-picker and base-branch-picker with clear explanation
    assert.equal(h.collect(n => n.props?.['data-role'] === 'model-picker').length, 1)
    assert.equal(h.collect(n => n.props?.['data-role'] === 'base-branch-picker').length, 1)
    const modalInput = h.collect(n => n.type === 'input' && n.props?.['data-role'] === 'base-branch-input')[0]
    assert.ok(modalInput, 'confirm modal must contain optional baseBranch input')
    assert.equal(modalInput.props.value, '')
    assert.ok(h.collectTexts().includes('尚未创建任务分支/worktree'))
    assert.ok(h.collectTexts().includes('已创建则直接沿用'))

    // Fill a baseBranch, then Cancel — must NOT call cloneRepos and must NOT leak to task B
    modalInput.props.onChange({ target: { value: 'feat/abandoned' } })
    await h.settle(15)
    assert.equal(h.getCloneState().baseBranch, 'feat/abandoned')
    const cancelBtn = h.collect(n => n.type === 'button' && n.children?.[0] === '取消')[0]
    assert.ok(cancelBtn)
    cancelBtn.props.onClick()
    await h.settle(15)
    assert.equal(h.getCloneState().status, 'idle')
    assert.equal(h.rpcCalls.filter(c => c.endpoint === 'cloneRepos').length, 0,
      'canceling confirm-prompt must never call cloneRepos')

    // Open confirm-prompt for task B -> baseBranch defaults back to empty (boundary shows origin/master; meta block has no custom baseBranch)
    const nextActionBtns = h.collect(n => n.type === 'button' && String(n.props?.className).includes('__taskActionBtn'))
    nextActionBtns[1].props.onClick({ stopPropagation() {} })
    await h.settle()
    assert.equal(h.getCloneState().status, 'confirm-prompt')
    assert.equal(h.getCloneState().baseBranch, '')
    assert.equal(h.getCloneState().promptDraft.includes('- 基线分支：feat/abandoned'), false)
    assert.ok(h.getCloneState().promptDraft.includes('- 基线分支：origin/master'))
  }

  // 2. Typing / modifying / clearing baseBranch syncs `- 基线分支：` line without overwriting manual edits,
  //    then confirming forwards trimmed baseBranch to cloneRepos, applies selected model, and sends final prompt.
  {
    const h = await createWorkbenchHarness()
    h.rerender()
    await h.settle()

    const startBtn = h.collect(n => n.type === 'button' && String(n.props?.className).includes('__taskActionBtn'))[0]
    startBtn.props.onClick({ stopPropagation() {} })
    await h.settle()

    // User manually edits prompt draft first
    const ta = h.collect(n => n.type === 'textarea')[0]
    const manualDraft = `【手动前置说明】\n${h.getCloneState().promptDraft}\n【手动尾部备注】`
    ta.props.onChange({ target: { value: manualDraft } })
    await h.settle(15)

    // Pick a session model
    const modelSelect = h.collect(n => n.type === 'select' && String(n.props?.className).includes('__modelSelect'))[0]
    modelSelect.props.onChange({ target: { value: '["deepseek","deepseek-reasoner"]' } })
    await h.settle(15)

    // Type baseBranch -> inserts `- 基线分支：feat/epic-1` right before `- 链接：`, keeping manual edits
    const getBaseInput = () => h.collect(n => n.type === 'input' && n.props?.['data-role'] === 'base-branch-input')[0]
    getBaseInput().props.onChange({ target: { value: 'feat/epic-1' } })
    await h.settle(15)
    let draft = h.getCloneState().promptDraft
    assert.ok(draft.startsWith('【手动前置说明】\n'))
    assert.ok(draft.endsWith('\n【手动尾部备注】'))
    assert.ok(draft.includes('- 基线分支：feat/epic-1\n- 链接：'))
    assert.equal(h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'clear-base-branch').length, 1)

    // Modify baseBranch -> updates the line in place without touching manual edits
    getBaseInput().props.onChange({ target: { value: '  origin/feat/epic-2  ' } })
    await h.settle(15)
    draft = h.getCloneState().promptDraft
    assert.ok(draft.startsWith('【手动前置说明】\n'))
    assert.ok(draft.endsWith('\n【手动尾部备注】'))
    assert.equal(draft.includes('feat/epic-1'), false)
    assert.ok(draft.includes('- 基线分支：origin/feat/epic-2\n- 链接：'))

    // Clear baseBranch -> removes custom `- 基线分支：` from meta block and resets boundary to origin/master without touching manual edits
    const clearBtn = h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'clear-base-branch')[0]
    clearBtn.props.onClick()
    await h.settle(15)
    draft = h.getCloneState().promptDraft
    assert.equal(h.getCloneState().baseBranch, '')
    assert.equal(draft.includes('origin/feat/epic-2'), false)
    assert.ok(draft.includes('- 基线分支：origin/master'))
    assert.ok(draft.startsWith('【手动前置说明】\n'))
    assert.ok(draft.endsWith('\n【手动尾部备注】'))

    // Set final baseBranch and click Confirm & Send
    getBaseInput().props.onChange({ target: { value: '  feat/integration-v3  ' } })
    await h.settle(15)
    const confirmBtn = h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0]
    confirmBtn.props.onClick()
    await h.settle(35)

    const cloneCalls = h.rpcCalls.filter(c => c.endpoint === 'cloneRepos')
    assert.equal(cloneCalls.length, 1)
    assert.deepEqual({
      accountId: cloneCalls[0].payload.accountId,
      organizationId: cloneCalls[0].payload.organizationId,
      issueId: cloneCalls[0].payload.issueId,
      worktreeBranch: cloneCalls[0].payload.worktreeBranch,
      baseBranch: cloneCalls[0].payload.baseBranch,
      mode: cloneCalls[0].payload.mode,
    }, {
      accountId: 'acc-1',
      organizationId: 'org-1',
      issueId: 'issue-int-a',
      worktreeBranch: 'feat/EWUX-9001',
      baseBranch: 'feat/integration-v3',
      mode: 'direct',
    })
    assert.ok(typeof cloneCalls[0].payload.workflowId === 'string' && cloneCalls[0].payload.workflowId.length > 0)
    // Verify saveWorkflowOrder ran BEFORE cloneRepos and persisted the exact edited prompt
    const saveIdx = h.rpcCalls.findIndex(c => c.endpoint === 'saveWorkflowOrder')
    const cloneIdx = h.rpcCalls.findIndex(c => c.endpoint === 'cloneRepos')
    assert.ok(saveIdx >= 0 && saveIdx < cloneIdx, 'saveWorkflowOrder must run BEFORE cloneRepos')
    const persistedOrder = await h.workflowBackend.store.loadWorkflowOrder(cloneCalls[0].payload.workflowId)
    assert.ok(persistedOrder)
    assert.equal(persistedOrder.status, '研发中')
    assert.equal(persistedOrder.prompt.rendered, h.sessionEvents.find(e => e[0] === 'prompt')?.[1]?.content?.[0]?.text)
    assert.deepEqual(h.openedWorkspaces, ['ws-1'])
    const selectModelCall = h.sessionEvents.find(e => e[0] === 'selectModel')
    assert.deepEqual(selectModelCall?.[1], { sessionId: 'sess-int', provider: 'deepseek', model: 'deepseek-reasoner' })
    const sentPrompt = h.sessionEvents.find(e => e[0] === 'prompt')?.[1]?.content?.[0]?.text || ''
    assert.ok(sentPrompt.startsWith('【手动前置说明】\n'))
    assert.ok(sentPrompt.endsWith('\n【手动尾部备注】'))
    assert.ok(sentPrompt.includes('- 基线分支：feat/integration-v3'))
    assert.equal(sentPrompt.split(TASK_STATUS_TRANSITION_RULE).length - 1, 1)
  }

  // 3. Reusing an already-existing task branch/worktree succeeds cleanly through confirm-prompt
  {
    const h = await createWorkbenchHarness({
      cloneResponder: payload => ({
        ok: true,
        value: {
          empty: false,
          baseDir: '/Users/tester/project',
          results: [{
            name: 'app-repo',
            path: 'app-repo',
            targetDir: '/Users/tester/project/worktrees/app-repo/feat-EWUX-9002',
            status: 'exists',
            branch: payload.worktreeBranch,
            baseBranch: '',
            worktree: true,
            worktreeCreated: false,
            worktreeReused: true,
            error: '',
          }],
        },
      }),
    })
    h.rerender()
    await h.settle()
    const continueBtn = h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'continue')[0]
    continueBtn.props.onClick({ stopPropagation() {} })
    await h.settle()

    const baseInput = h.collect(n => n.type === 'input' && n.props?.['data-role'] === 'base-branch-input')[0]
    baseInput.props.onChange({ target: { value: 'feat/ignored-when-reused' } })
    await h.settle(15)
    const confirmBtn = h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0]
    confirmBtn.props.onClick()
    await h.settle(35)

    assert.equal(h.getCloneState().status, 'idle')
    assert.deepEqual(h.openedWorkspaces, ['ws-1'])
    assert.equal(h.sessionEvents.filter(e => e[0] === 'prompt').length, 1)
  }

  // 4. Failed cloneRepos (missing baseBranch repo error OR RPC bad-request invalid ref) stays in confirm-prompt,
  //    displays error verbatim, preserves baseBranch/model/edited draft, and succeeds after user fixes baseBranch.
  {
    const missingErr = '找不到基础分支 feat/missing-integration。请确认该分支已存在于本地或已推送到远端仓库。'
    const invalidErr = '基线分支名称无效：--bad-ref'
    const h = await createWorkbenchHarness({
      cloneResponder: (payload, attempt) => {
        if (attempt === 1) {
          return {
            ok: true,
            value: {
              empty: false,
              baseDir: '/Users/tester/project',
              results: [{
                name: 'app-repo',
                path: 'app-repo',
                targetDir: '/Users/tester/project/worktrees/app-repo/feat-EWUX-9001',
                status: 'failed',
                branch: payload.worktreeBranch,
                baseBranch: payload.baseBranch,
                worktree: true,
                error: missingErr,
              }],
            },
          }
        }
        if (attempt === 2) {
          return { ok: false, error: { code: 'bad-request', message: invalidErr } }
        }
        return {
          ok: true,
          value: {
            empty: false,
            baseDir: '/Users/tester/project',
            results: [{
              name: 'app-repo',
              path: 'app-repo',
              targetDir: '/Users/tester/project/worktrees/app-repo/feat-EWUX-9001',
              status: 'cloned',
              branch: payload.worktreeBranch,
              baseBranch: payload.baseBranch,
              worktree: true,
              worktreeCreated: true,
              error: '',
            }],
          },
        }
      },
    })
    h.rerender()
    await h.settle()

    const startBtn = h.collect(n => n.type === 'button' && String(n.props?.className).includes('__taskActionBtn'))[0]
    startBtn.props.onClick({ stopPropagation() {} })
    await h.settle()

    // Edit draft, pick model, enter missing baseBranch
    const ta = h.collect(n => n.type === 'textarea')[0]
    ta.props.onChange({ target: { value: `保留草稿标记\n${h.getCloneState().promptDraft}` } })
    await h.settle(15)
    const modelSelect = h.collect(n => n.type === 'select' && String(n.props?.className).includes('__modelSelect'))[0]
    modelSelect.props.onChange({ target: { value: '["deepseek","deepseek-reasoner"]' } })
    await h.settle(15)
    const getBaseInput = () => h.collect(n => n.type === 'input' && n.props?.['data-role'] === 'base-branch-input')[0]
    getBaseInput().props.onChange({ target: { value: 'feat/missing-integration' } })
    await h.settle(15)

    // Attempt 1: missing baseBranch -> stays in confirm-prompt with error & preserved state
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0].props.onClick()
    await h.settle(30)
    assert.equal(h.getCloneState().status, 'confirm-prompt')
    assert.equal(h.getCloneState().submitting, false)
    assert.equal(h.getCloneState().baseBranch, 'feat/missing-integration')
    assert.ok(h.getCloneState().promptDraft.includes('保留草稿标记'))
    assert.ok(h.collectTexts().includes(missingErr))
    assert.deepEqual(h.openedWorkspaces, [])

    // Attempt 2: invalid ref RPC error -> stays in confirm-prompt with verbatim RPC error & preserved state
    getBaseInput().props.onChange({ target: { value: '--bad-ref' } })
    await h.settle(15)
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0].props.onClick()
    await h.settle(30)
    assert.equal(h.getCloneState().status, 'confirm-prompt')
    assert.equal(h.getCloneState().baseBranch, '--bad-ref')
    assert.ok(h.getCloneState().promptDraft.includes('保留草稿标记'))
    assert.ok(h.collectTexts().includes(invalidErr))
    assert.deepEqual(h.openedWorkspaces, [])

    // Attempt 3: fix baseBranch -> succeeds with preserved model and preserved edited draft!
    getBaseInput().props.onChange({ target: { value: 'feat/valid-integration' } })
    await h.settle(15)
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0].props.onClick()
    await h.settle(35)
    assert.equal(h.getCloneState().status, 'idle')
    assert.deepEqual(h.openedWorkspaces, ['ws-1'])
    const selectCall = h.sessionEvents.find(e => e[0] === 'selectModel')
    assert.deepEqual(selectCall?.[1], { sessionId: 'sess-int', provider: 'deepseek', model: 'deepseek-reasoner' })
    const finalPrompt = h.sessionEvents.find(e => e[0] === 'prompt')?.[1]?.content?.[0]?.text || ''
    assert.ok(finalPrompt.includes('保留草稿标记'))
    assert.ok(finalPrompt.includes('- 基线分支：feat/valid-integration'))
  }

  // 5. Empty repositories after confirm transitions to existing `empty` prompt state
  {
    const h = await createWorkbenchHarness({
      cloneResponder: () => ({ ok: true, value: { empty: true, baseDir: '/Users/tester/project', results: [] } }),
    })
    h.rerender()
    await h.settle()
    h.collect(n => n.type === 'button' && String(n.props?.className).includes('__taskActionBtn'))[0].props.onClick({ stopPropagation() {} })
    await h.settle()
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0].props.onClick()
    await h.settle(30)
    assert.equal(h.getCloneState().status, 'empty')
    assert.ok(h.collectTexts().includes(zhDict.cloneNoRepos))
    assert.deepEqual(h.openedWorkspaces, [])
  }

  // 6. Backward compatibility: confirmBeforeSend=false and autoPrompt.enabled=false call cloneRepos directly without baseBranch
  {
    const directSend = await createWorkbenchHarness({ autoPrompt: { enabled: true, confirmBeforeSend: false } })
    directSend.rerender()
    await directSend.settle()
    directSend.collect(n => n.type === 'button' && String(n.props?.className).includes('__taskActionBtn'))[0].props.onClick({ stopPropagation() {} })
    await directSend.settle(35)
    const directClone = directSend.rpcCalls.find(c => c.endpoint === 'cloneRepos')
    assert.deepEqual({
      accountId: directClone?.payload?.accountId,
      organizationId: directClone?.payload?.organizationId,
      issueId: directClone?.payload?.issueId,
      worktreeBranch: directClone?.payload?.worktreeBranch,
      mode: directClone?.payload?.mode,
    }, {
      accountId: 'acc-1',
      organizationId: 'org-1',
      issueId: 'issue-int-a',
      worktreeBranch: 'feat/EWUX-9001',
      mode: 'direct',
    })
    assert.equal(directClone?.payload?.baseBranch, undefined)
    assert.deepEqual(directSend.openedWorkspaces, ['ws-1'])
    assert.equal(directSend.sessionEvents.filter(e => e[0] === 'prompt').length, 1)

    const disabledAuto = await createWorkbenchHarness({ autoPrompt: { enabled: false, confirmBeforeSend: true } })
    disabledAuto.rerender()
    await disabledAuto.settle()
    disabledAuto.collect(n => n.type === 'button' && String(n.props?.className).includes('__taskActionBtn'))[0].props.onClick({ stopPropagation() {} })
    await disabledAuto.settle(35)
    const disabledClone = disabledAuto.rpcCalls.find(c => c.endpoint === 'cloneRepos')
    assert.deepEqual(disabledClone?.payload, {
      accountId: 'acc-1',
      organizationId: 'org-1',
      issueId: 'issue-int-a',
      worktreeBranch: 'feat/EWUX-9001',
    })
    assert.deepEqual(disabledAuto.openedWorkspaces, ['ws-1'])
    assert.equal(disabledAuto.sessionEvents.filter(e => e[0] === 'prompt').length, 0)
  }

  // 7. A just-created Workspace may not yet appear in uiWorkspace's client list.
  //    Confirm & Send must still create the Session and close instead of stalling in the modal.
  {
    const h = await createWorkbenchHarness({
      connectWorkspaceError: 'uiWorkspace.connectWorkspace: unknown workspace ws-1',
    })
    h.rerender()
    await h.settle()
    h.collect(n => n.type === 'button' && String(n.props?.className).includes('__taskActionBtn'))[0].props.onClick({ stopPropagation() {} })
    await h.settle()
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0].props.onClick()
    await h.settle(35)

    assert.equal(h.sessionEvents.filter(e => e[0] === 'create').length, 1,
      'connectWorkspace list lag must not prevent direct Session creation')
    assert.equal(h.sessionEvents.filter(e => e[0] === 'prompt').length, 1)
    assert.equal(h.getCloneState().status, 'idle', 'successful send must close the confirm-prompt modal')
  }

  // 8. Missing workspaceId from workspaces.create must fail visibly instead of
  //    closing silently without creating a session; RPC envelope responses unwrap cleanly.
  {
    const missing = await createWorkbenchHarness({ workspacesCreate: async () => ({}) })
    missing.rerender()
    await missing.settle()
    missing.collect(n => n.type === 'button' && String(n.props?.className).includes('__taskActionBtn'))[0].props.onClick({ stopPropagation() {} })
    await missing.settle()
    missing.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0].props.onClick()
    await missing.settle(35)
    assert.equal(missing.getCloneState().status, 'done')
    assert.match(missing.getCloneState().error, /workspaceId/)
    assert.equal(missing.sessionEvents.filter(e => e[0] === 'create').length, 0)

    const enveloped = await createWorkbenchHarness({
      workspacesCreate: async input => ({ ok: true, value: { workspaceId: 'ws-env', path: input.path } }),
    })
    enveloped.rerender()
    await enveloped.settle()
    enveloped.collect(n => n.type === 'button' && String(n.props?.className).includes('__taskActionBtn'))[0].props.onClick({ stopPropagation() {} })
    await enveloped.settle()
    enveloped.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0].props.onClick()
    await enveloped.settle(35)
    assert.equal(enveloped.getCloneState().status, 'idle')
    assert.equal(enveloped.sessionEvents.filter(e => e[0] === 'prompt').length, 1)
  }
  } finally {
    await Promise.all(workflowBackends.map(backend => backend.cleanup()))
  }
})

function createLivePageHarness({
  rpc,
  autoPrompt = { enabled: true, confirmBeforeSend: true },
  account = { id: 'acc-1', platform: 'codeup', username: 'tester' },
  sessionRemote = null,
  workspaces = null,
  uiWorkspace = null,
} = {}) {
  let definition
  const context = {
    window: {
      __ModuleLoader__: { load(value) { definition = value } },
      innerHeight: 800,
      addEventListener() {},
      removeEventListener() {},
    },
    console, AbortController, Intl, Date, URL, setTimeout, clearTimeout,
  }
  vm.runInNewContext(source, context)

  const instances = new Map()
  let currentInst = null
  let pendingEffects = []
  let latestTree = null
  let scheduled = false
  function scheduleRerender() {
    if (scheduled) return
    scheduled = true
    queueMicrotask(() => { scheduled = false; rerender() })
  }
  function countHook() {
    if (currentInst) currentInst.hookIdx += 1
  }

  const React = {
    createElement(type, props, ...children) {
      return { type, props: props || {}, children: children.flat() }
    },
    useState(initial) {
      countHook()
      const inst = currentInst
      const idx = inst.stateIdx++
      if (!(idx in inst.states)) inst.states[idx] = typeof initial === 'function' ? initial() : initial
      const setState = (updater) => {
        inst.pendingStateUpdates.push({ idx, updater })
        scheduleRerender()
      }
      return [inst.states[idx], setState]
    },
    useRef(initial) {
      countHook()
      const inst = currentInst
      const idx = inst.refIdx++
      if (!(idx in inst.refs)) inst.refs[idx] = { current: initial }
      return inst.refs[idx]
    },
    useCallback(fn) { countHook(); return fn },
    useMemo(fn) { countHook(); return fn() },
    useEffect(effect, deps) {
      countHook()
      const inst = currentInst
      const idx = inst.effectIdx++
      const prev = inst.effects[idx]
      const changed = !prev || !deps || deps.some((d, i) => !Object.is(d, prev.deps[i]))
      if (changed) pendingEffects.push({ inst, idx, effect, deps })
    },
    useSyncExternalStore(_sub, getSnapshot) { countHook(); return getSnapshot() },
    useId() { countHook(); return 'test-id' },
  }

  const plugin = definition.factory((name) => {
    if (name === 'react') return React
    if (name === '@deepseek-ai/dsh-client-ui-primitives') return {}
    throw new Error(`Unexpected require: ${name}`)
  })

  const registrations = []
  const openedWorkspaces = []
  const sentPrompts = []
  const effectiveWorkspaces = workspaces || {
    async create(input) { return { workspaceId: `ws-${openedWorkspaces.length + 1}`, path: input.path } },
  }
  const effectiveUiWorkspace = uiWorkspace || {
    async openWorkspace(workspaceId) { openedWorkspaces.push(workspaceId) },
    async openSession() {},
  }
  const effectiveSession = sessionRemote || {
    async create() { return { ok: true, value: { sessionId: 'sess-live' } } },
    async prompt(req) {
      sentPrompts.push(req?.content?.[0]?.text || '')
      return { ok: true, value: { accepted: true } }
    },
  }
  const snap = {
    status: 'ready',
    writable: true,
    value: {
      accounts: [account],
      selectedAccountId: account.id,
      autoPrompt,
    },
  }

  plugin.apply({
    effect(setup) { return setup() },
    locale: { register() { return () => {} }, bind() { return key => zhDict[key] ?? key } },
    configForms: {
      get: () => ({
        getSnapshot: () => snap,
        subscribe: () => () => {},
        update: async () => {},
      }),
    },
    remote: { credentials: {}, session: effectiveSession },
    connection: { rpc },
    workspaces: effectiveWorkspaces,
    uiWorkspace: effectiveUiWorkspace,
    layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }) }, selectPanel() {} },
    slots: {
      inject(_owner, setup) { return setup() },
      register(options, component) { registrations.push({ options, component }); return () => {} },
    },
  })

  const main = registrations.find(item => item.options.name === 'main')
  const mainProps = {
    t: key => zhDict[key] ?? key,
    ...(typeof main.options.inject === 'function' ? main.options.inject() : {}),
  }

  function renderNode(node, keyPath, visited) {
    if (node == null || typeof node === 'boolean' || typeof node === 'string' || typeof node === 'number') return node
    if (Array.isArray(node)) {
      return node.map((child, idx) => renderNode(child, `${keyPath}[${idx}]`, visited))
    }
    if (typeof node.type === 'function') {
      const fnName = node.type.name || 'Anon'
      const instKey = `${keyPath}/${fnName}:${node.props?.key ?? ''}`
      visited.add(instKey)
      let inst = instances.get(instKey)
      if (!inst) {
        inst = {
          states: [], refs: [], effects: [], pendingStateUpdates: [],
          stateIdx: 0, refIdx: 0, effectIdx: 0, hookIdx: 0, hookCount: null,
        }
        instances.set(instKey, inst)
      }
      inst.stateIdx = 0
      inst.refIdx = 0
      inst.effectIdx = 0
      inst.hookIdx = 0
      const prevInst = currentInst
      currentInst = inst
      let out
      try {
        out = node.type({ ...(node.props || {}), children: node.children })
        if (inst.hookCount !== null && inst.hookCount !== inst.hookIdx) {
          throw new Error(`React 18 hook count changed for ${fnName}: ${inst.hookCount} -> ${inst.hookIdx}`)
        }
        inst.hookCount = inst.hookIdx
      } finally {
        currentInst = prevInst
      }
      return renderNode(out, instKey, visited)
    }
    return {
      ...node,
      children: (node.children || []).map((child, idx) => renderNode(child, `${keyPath}/${String(node.type)}[${idx}]`, visited)),
    }
  }

  function flushStateUpdates() {
    for (const inst of instances.values()) {
      const pending = inst.pendingStateUpdates.splice(0)
      for (const { idx, updater } of pending) {
        inst.states[idx] = typeof updater === 'function' ? updater(inst.states[idx]) : updater
      }
    }
  }

  function rerender() {
    flushStateUpdates()
    pendingEffects = []
    const visited = new Set()
    latestTree = renderNode(React.createElement(main.component, mainProps), 'root', visited)
    for (const [key, inst] of instances.entries()) {
      if (!visited.has(key)) {
        for (const eff of inst.effects) {
          eff?.cleanup?.()
        }
        instances.delete(key)
      }
    }
    const effects = pendingEffects
    pendingEffects = []
    for (const item of effects) {
      item.inst.effects[item.idx]?.cleanup?.()
      item.inst.effects[item.idx] = { deps: item.deps }
      const cleanup = item.effect()
      item.inst.effects[item.idx].cleanup = typeof cleanup === 'function' ? cleanup : undefined
    }
  }

  function collect(pred) {
    const out = []
    function walk(node) {
      if (!node || typeof node !== 'object') return
      if (Array.isArray(node)) { node.forEach(walk); return }
      if (pred(node)) out.push(node)
      if (node.props?.footer) walk(node.props.footer)
      if (Array.isArray(node.children)) node.children.forEach(walk)
    }
    walk(latestTree)
    return out
  }

  function collectTexts() {
    const out = []
    function walk(node) {
      if (node == null || typeof node === 'boolean') return
      if (typeof node === 'string' || typeof node === 'number') { out.push(String(node)); return }
      if (Array.isArray(node)) { node.forEach(walk); return }
      if (typeof node !== 'object') return
      if (node.props?.footer) walk(node.props.footer)
      if (Array.isArray(node.children)) node.children.forEach(walk)
    }
    walk(latestTree)
    return out
  }

  return {
    rerender,
    collect,
    collectTexts,
    openedWorkspaces,
    sentPrompts,
    async settle(ms = 35) {
      await new Promise(resolve => setTimeout(resolve, ms))
      rerender()
      await new Promise(resolve => setTimeout(resolve, 15))
      rerender()
    },
  }
}

test('v3 fail-closed when prompt truth-source is unavailable: PromptSettingsModal and IssueWorkbench refuse static fallback', async () => {
  const missingPath = path.join(os.tmpdir(), `nonexistent-prompt-templates-${Date.now()}.mjs`)
  const wf = await createRealWorkflowBackend({ promptTemplatesPath: missingPath })
  try {
    const issue = makeIssue({ id: 'issue-fail-closed', title: '模板真源缺失测试', serialNumber: 'EWUX-FC1', statusStageId: '1' })
    const rpcCalls = []
    const rpc = {
      async call(_channel, endpoint, payload) {
        rpcCalls.push({ endpoint, payload })
        if (endpoint === 'load') {
          return { ok: true, value: issueData({ items: [issue], totalCount: 1, hasMore: false, truncated: false }) }
        }
        if (endpoint === 'detail') {
          return { ok: true, value: { ...issue, description: '详情' } }
        }
        const wfRes = await wf.handle(endpoint, payload)
        if (wfRes) return wfRes
        throw new Error(`Unexpected RPC: ${endpoint}`)
      },
    }

    // 1. PromptSettingsModal shows explicit error alert, disables reset, and never renders static fallback text
    const hSettings = createLivePageHarness({ rpc })
    hSettings.rerender()
    await hSettings.settle()
    const openBtn = hSettings.collect(n => n.type === 'button' && n.props?.['data-action'] === 'open-prompt-settings')[0]
    assert.ok(openBtn)
    openBtn.props.onClick()
    await hSettings.settle(45)

    assert.equal(hSettings.collect(n => n.props?.['data-role'] === 'prompt-source-error').length, 1)
    assert.match(hSettings.collectTexts().join('\n'), /无法读取提示词模板真源|模板真源/)
    const resetBtn = hSettings.collect(n => n.type === 'button' && n.props?.['data-action'] === 'reset-prompt-template')[0]
    assert.equal(resetBtn.props.disabled, true)
    const textarea = hSettings.collect(n => n.type === 'textarea')[0]
    assert.equal(textarea.props.value, '')

    // 2. Clicking Start in IssueWorkbench fails closed with error status and NEVER calls cloneRepos or saveWorkflowOrder
    const hIssue = createLivePageHarness({ rpc })
    hIssue.rerender()
    await hIssue.settle()
    const startBtn = hIssue.collect(n => n.type === 'button' && n.props?.['data-action'] === 'start')[0]
    assert.ok(startBtn)
    startBtn.props.onClick({ stopPropagation() {} })
    await hIssue.settle(45)

    assert.equal(rpcCalls.filter(c => c.endpoint === 'cloneRepos').length, 0)
    assert.equal(rpcCalls.filter(c => c.endpoint === 'saveWorkflowOrder').length, 0)
    assert.match(hIssue.collectTexts().join('\n'), /无法读取提示词模板真源|模板真源/)
  } finally {
    await wf.cleanup()
  }
})

test('v3 workflow order persists atomically before cloneRepos with exact edited draft, single-writer ownership, and Chinese state transitions', async () => {
  const wf = await createRealWorkflowBackend()
  try {
    const rpcTrace = []
    let cloneShouldFail = true
    const issue = makeIssue({ id: 'issue-order-1', title: '派工单落盘校验', serialNumber: 'EWUX-ORD1', statusStageId: '1' })
    const rpc = {
      async call(_channel, endpoint, payload) {
        rpcTrace.push(endpoint)
        if (endpoint === 'load') {
          return { ok: true, value: issueData({ items: [issue], totalCount: 1, hasMore: false, truncated: false }) }
        }
        if (endpoint === 'detail') {
          return { ok: true, value: { ...issue, description: '验证派工单与草稿一致' } }
        }
        if (endpoint === 'cloneRepos') {
          if (cloneShouldFail) {
            return {
              ok: true,
              value: {
                empty: false,
                baseDir: wf.tmpDir,
                results: [{
                  name: 'app-repo',
                  path: 'app-repo',
                  targetDir: path.join(wf.tmpDir, 'worktrees', 'app-repo', 'feat-EWUX-ORD1'),
                  status: 'failed',
                  error: 'git fetch origin 失败：网络不可达',
                }],
              },
            }
          }
          return {
            ok: true,
            value: {
              empty: false,
              baseDir: wf.tmpDir,
              results: [{
                name: 'app-repo',
                path: 'app-repo',
                targetDir: path.join(wf.tmpDir, 'worktrees', 'app-repo', 'feat-EWUX-ORD1'),
                status: 'cloned',
                branch: payload.worktreeBranch,
                baseBranch: 'origin/master',
                worktree: true,
                worktreeCreated: true,
                error: '',
              }],
            },
          }
        }
        const wfRes = await wf.handle(endpoint, payload)
        if (wfRes) return wfRes
        throw new Error(`Unexpected RPC: ${endpoint}`)
      },
    }

    const h = createLivePageHarness({ rpc })
    h.rerender()
    await h.settle()

    // Open confirm-prompt and edit draft
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'start')[0].props.onClick({ stopPropagation() {} })
    await h.settle()
    const ta = h.collect(n => n.type === 'textarea')[0]
    const finalEditedDraft = `${ta.props.value}\n\n【人工补充指令】只改认证模块，不碰其他目录。`
    ta.props.onChange({ target: { value: finalEditedDraft } })
    await h.settle(20)

    // Attempt 1: cloneRepos fails -> order written BEFORE cloneRepos, then persisted as 已阻塞, draft preserved
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0].props.onClick()
    await h.settle(45)

    const firstSaveIdx = rpcTrace.indexOf('saveWorkflowOrder')
    const firstCloneIdx = rpcTrace.indexOf('cloneRepos')
    assert.ok(firstSaveIdx >= 0 && firstCloneIdx > firstSaveIdx, 'saveWorkflowOrder must run before cloneRepos')

    const orderFile = wf.store.orderPath('codeup-EWUX-ORD1')
    const blockedDisk = JSON.parse(await readFile(orderFile, 'utf8'))
    assert.equal(blockedDisk.status, '已阻塞')
    assert.equal(blockedDisk.mode, 'direct')
    assert.equal(blockedDisk.baseBranch, 'origin/master')
    assert.equal(blockedDisk.ownership.maintainer, 'dev-side')
    assert.equal(blockedDisk.ownership.singleWriter, true)
    assert.equal(blockedDisk.prompt.rendered, finalEditedDraft)
    assert.equal(h.collect(n => n.type === 'textarea')[0].props.value, finalEditedDraft)

    // Attempt 2: cloneRepos succeeds -> order transitions 已阻塞 -> 待派发 -> 研发中 and sent prompt matches disk rendered verbatim
    cloneShouldFail = false
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0].props.onClick()
    await h.settle(50)

    const activeDisk = JSON.parse(await readFile(orderFile, 'utf8'))
    assert.equal(activeDisk.status, '研发中')
    assert.equal(activeDisk.prompt.rendered, finalEditedDraft)
    assert.equal(h.sentPrompts[0], finalEditedDraft)
    assert.equal(activeDisk.workspace.branch, 'feat/EWUX-ORD1')
    assert.ok(activeDisk.workspace.path.includes('feat-EWUX-ORD1'))
    assert.deepEqual(activeDisk.statusHistory.map(item => item.to), ['待派发', '已阻塞', '待派发', '研发中'])
  } finally {
    await wf.cleanup()
  }
})

test('v3 integration mode enforces triage + frontier gates and persists coordination record & internal merge authorization before cloneRepos', async () => {
  const wf = await createRealWorkflowBackend()
  try {
    const clonePayloads = []
    const issue = makeIssue({ id: 'issue-int-s2', title: '[Slice2] 订单结算状态机', serialNumber: 'EWUX-S2', statusStageId: '1' })
    const rpc = {
      async call(_channel, endpoint, payload) {
        if (endpoint === 'load') {
          return { ok: true, value: issueData({ items: [issue], totalCount: 1, hasMore: false, truncated: false }) }
        }
        if (endpoint === 'detail') {
          return { ok: true, value: { ...issue, description: '多 Slice 集成测试' } }
        }
        if (endpoint === 'cloneRepos') {
          clonePayloads.push(payload)
          return {
            ok: true,
            value: {
              empty: false,
              baseDir: wf.tmpDir,
              results: [{
                name: 'order-service',
                path: 'order-service',
                targetDir: path.join(wf.tmpDir, 'worktrees', 'order-service', 'feat-EWUX-S2'),
                status: 'cloned',
                branch: payload.worktreeBranch,
                baseBranch: payload.baseBranch,
                worktree: true,
                worktreeCreated: true,
                error: '',
              }],
            },
          }
        }
        const wfRes = await wf.handle(endpoint, payload)
        if (wfRes) return wfRes
        throw new Error(`Unexpected RPC: ${endpoint}`)
      },
    }

    await wf.store.saveIntegrationCoordination({
      featureSlug: 'order-v3',
      integrationBranch: 'feat/order-v3-integration',
      slices: [
        { sliceId: 's1', branch: 'feat/order-v3-s1', triageRole: 'ready-for-agent', blockedBy: [] },
        { sliceId: 's2', branch: 'feat/EWUX-S2', triageRole: 'ready-for-agent', blockedBy: ['s1'] },
        { sliceId: 's3', branch: 'feat/order-v3-s3', triageRole: 'ready-for-agent', blockedBy: ['s2'] },
      ],
    })
    const h = createLivePageHarness({ rpc })
    h.rerender()
    await h.settle()

    // Open confirm-prompt modal and switch to integration mode
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'start')[0].props.onClick({ stopPropagation() {} })
    await h.settle()

    const modeSelect = h.collect(n => n.type === 'select' && String(n.props?.className).includes('__workflowModeSelect'))[0]
    assert.ok(modeSelect)
    modeSelect.props.onChange({ target: { value: 'integration' } })
    await h.settle(40)
    const integrationPrompt = h.collect(n => n.type === 'textarea')[0]?.props.value || ''
    assert.match(integrationPrompt, /施工模式：integration/)
    assert.match(integrationPrompt, /integration 分支：feat\/ewux-s2\b/)
    assert.match(integrationPrompt, /任务分支：feat\/ewux-s2-slice-02\b/)
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-branch-input')[0].props.value, 'feat/ewux-s2')
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-slice-branch-input')[0].props.value, 'feat/ewux-s2-slice-02')
    assert.match(integrationPrompt, /EXP_DOC_POLICY_GATE|隔离铁律/)

    // Configure slug, integration branch, sliceId
    h.collect(n => n.props?.['data-role'] === 'integration-slug-input')[0].props.onChange({ target: { value: 'new-spec' } })
    await h.settle(15)
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-branch-input')[0].props.value, 'feat/new-spec')
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-slice-branch-input')[0].props.value, 'feat/new-spec-slice-02')
    h.collect(n => n.props?.['data-role'] === 'integration-slug-input')[0].props.onChange({ target: { value: 'order-v3' } })
    await h.settle(20)
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-branch-input')[0].props.value, 'feat/order-v3-integration')
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-slice-branch-input')[0].props.value, 'feat/EWUX-S2')
    h.collect(n => n.props?.['data-role'] === 'integration-branch-input')[0].props.onChange({ target: { value: 'feat/order-v3-integration' } })
    await h.settle(15)
    h.collect(n => n.props?.['data-role'] === 'integration-slice-input')[0].props.onChange({ target: { value: 's2' } })
    await h.settle(15)

    // Gate 1: needs-triage blocks dispatch with 0 cloneRepos calls
    h.collect(n => n.type === 'select' && String(n.props?.className).includes('__integrationTriageSelect'))[0]
      .props.onChange({ target: { value: 'needs-triage' } })
    await h.settle(15)
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0].props.onClick()
    await h.settle(25)
    assert.equal(clonePayloads.length, 0)
    assert.match(h.collectTexts().join('\n'), /ready-for-agent/)

    // Gate 2: ready-for-agent but blocked by unmerged s1 (not in frontier) -> blocked with 0 cloneRepos calls
    h.collect(n => n.type === 'select' && String(n.props?.className).includes('__integrationTriageSelect'))[0]
      .props.onChange({ target: { value: 'ready-for-agent' } })
    await h.settle(15)
    h.collect(n => n.props?.['data-role'] === 'integration-blockedby-input')[0]
      .props.onChange({ target: { value: 's1' } })
    await h.settle(15)
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0].props.onClick()
    await h.settle(25)
    assert.equal(clonePayloads.length, 0)
    assert.match(h.collectTexts().join('\n'), /frontier|未合入的前置阻塞切片/)

    // Gate 3: only an explicit server-side merger operation may mark s1 merged.
    const mergedInput = h.collect(n => n.props?.['data-role'] === 'integration-merged-input')[0]
    assert.equal(mergedInput.props.readOnly, true)
    assert.equal(mergedInput.props.onChange, undefined)
    await wf.store.saveIntegrationCoordination({
      featureSlug: 'order-v3',
      slices: [{ sliceId: 's1', mergedToIntegration: true }],
    }, { allowMergeStateMutation: true })
    h.collect(n => n.type === 'select' && String(n.props?.className).includes('__workflowModeSelect'))[0]
      .props.onChange({ target: { value: 'direct' } })
    await h.settle(30)
    h.collect(n => n.type === 'select' && String(n.props?.className).includes('__workflowModeSelect'))[0]
      .props.onChange({ target: { value: 'integration' } })
    await h.settle(45)
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-merged-input')[0].props.value, 's1')
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-frontier-input')[0].props.value, 's2')
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-circuit-breaker-input')[0].props.value, '未触发')
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-slice-branch-input')[0].props.value, 'feat/EWUX-S2')
    h.collect(n => n.props?.['data-role'] === 'integration-merge-auth-checkbox')[0]
      .props.onChange({ target: { checked: true } })
    await h.settle(15)
    h.collect(n => n.props?.['data-role'] === 'integration-merge-scope-input')[0]
      .props.onChange({ target: { value: 'order-v3 内部 slice 合入授权' } })
    await h.settle(15)

    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0].props.onClick()
    await h.settle(50)

    assert.equal(clonePayloads.length, 1)
    assert.equal(clonePayloads[0].mode, 'integration')
    assert.equal(clonePayloads[0].baseBranch, 'feat/order-v3-integration')
    assert.equal(clonePayloads[0].worktreeBranch, 'feat/EWUX-S2')
    assert.equal(clonePayloads[0].integration.featureSlug, 'order-v3')
    assert.equal(clonePayloads[0].integration.sliceId, 's2')
    assert.equal(clonePayloads[0].integration.sliceBranch, 'feat/EWUX-S2')
    assert.equal(clonePayloads[0].integration.internalMergeAuthorization.authorized, true)

    const coordDisk = JSON.parse(await readFile(wf.store.coordinationPath('order-v3'), 'utf8'))
    assert.equal(coordDisk.featureSlug, 'order-v3')
    assert.equal(coordDisk.integrationBranch, 'feat/order-v3-integration')
    assert.equal(coordDisk.internalMergeAuthorization.authorized, true)
    assert.equal(coordDisk.internalMergeAuthorization.scope, 'order-v3 内部 slice 合入授权')
    assert.match(coordDisk.internalMergeAuthorization.note, /dashboard 不执行内部 merge/)
    assert.deepEqual(coordDisk.frontier, ['s2'])
    assert.deepEqual(coordDisk.slices.map(slice => slice.sliceId), ['s1', 's2', 's3'])
    assert.equal(coordDisk.slices[0].mergedToIntegration, true)
    assert.equal(coordDisk.slices[2].branch, 'feat/order-v3-s3')
    assert.equal(clonePayloads[0].integration.slices.some(slice => slice.mergedToIntegration !== undefined), false)

    const orderDisk = JSON.parse(await readFile(wf.store.orderPath('codeup-EWUX-S2'), 'utf8'))
    assert.equal(orderDisk.mode, 'integration')
    assert.equal(orderDisk.baseBranch, 'feat/order-v3-integration')
    assert.equal(orderDisk.status, '研发中')
  } finally {
    await wf.cleanup()
  }
})

test('v3 PR confirm-first distinguishes review vs modify modes, and ReviewHandoffModal generates isolated handoff and validates dual-Bot HEAD reports', async () => {
  const wf = await createRealWorkflowBackend({ reviewHead: '1122334455667788' })
  try {
    // Part A: PullRequestWorkbench confirm-first review vs modify
    {
      const prClonePayloads = []
      const prTrace = []
      const samplePr = {
        id: 'org-1/pay-service#77',
        number: 77,
        serialNumber: '#77',
        organizationId: 'org-1',
        repositoryId: 'repo-pay',
        repositoryName: 'pay-service',
        title: '重构支付回调签名校验',
        description: '请复核签名验证逻辑',
        formatType: 'MARKDOWN',
        state: 'open',
        rawState: 'opened',
        draft: false,
        sourceBranch: 'feat/pay-sign',
        targetBranch: 'master',
        author: { id: 'u1', name: 'alice' },
        reviewers: [],
        assignees: [],
        labels: [],
        hasConflict: false,
        webUrl: 'https://codeup.aliyun.com/org-1/pay-service/change/77',
        gmtCreate: '2026-12-01T00:00:00.000Z',
        gmtModified: '2026-12-07T00:00:00.000Z',
        mergedAt: null,
      }
      const rpc = {
        async call(_channel, endpoint, payload) {
          prTrace.push(endpoint)
          if (endpoint === 'load') {
            return { ok: true, value: issueData({ items: [], totalCount: 0, hasMore: false, truncated: false }) }
          }
          if (endpoint === 'listPrs') {
            return {
              ok: true,
              value: {
                organizations: [{ id: 'org-1', name: 'Org 1' }],
                selectedOrganizationId: 'org-1',
                repositories: [{ id: 'repo-pay', name: 'pay-service' }],
                selectedRepositoryId: 'all',
                states: ['all', 'open', 'merged', 'closed'],
                selectedState: 'open',
                items: [samplePr],
                totalCount: 1,
                hasMore: false,
                truncated: false,
              },
            }
          }
          if (endpoint === 'prDetail') {
            return { ok: true, value: samplePr }
          }
          if (endpoint === 'cloneRepo') {
            prClonePayloads.push(payload)
            return {
              ok: true,
              value: {
                empty: false,
                baseDir: wf.tmpDir,
                results: [{
                  name: 'pay-service',
                  path: 'pay-service',
                  targetDir: path.join(wf.tmpDir, 'worktrees', 'pay-service', 'feat-pay-sign'),
                  status: 'cloned',
                  branch: 'feat/pay-sign',
                  worktree: true,
                  error: '',
                }],
              },
            }
          }
          const wfRes = await wf.handle(endpoint, payload)
          if (wfRes) return wfRes
          throw new Error(`Unexpected RPC: ${endpoint}`)
        },
      }

      const h = createLivePageHarness({ rpc })
      h.rerender()
      await h.settle()

      // Switch to PR view
      const viewSelect = h.collect(n => n.type === 'select' && String(n.props?.className).includes('__viewModeSelect'))[0]
      assert.ok(viewSelect)
      viewSelect.props.onChange({ target: { value: 'prs' } })
      await h.settle(45)

      // Click Handle on open PR -> opens confirm-first modal with default prActionMode='review'
      h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'handle')[0].props.onClick({ stopPropagation() {} })
      await h.settle(45)
      assert.equal(prClonePayloads.length, 0)

      const prModeSelect = h.collect(n => n.type === 'select' && String(n.props?.className).includes('__prActionModeSelect'))[0]
      assert.equal(prModeSelect.props.value, 'review')
      const defaultReviewPrompt = h.collect(n => n.type === 'textarea')[0]?.props.value || ''
      assert.match(defaultReviewPrompt, /PR 模式：纯评审/)
      assert.match(defaultReviewPrompt, /git status --porcelain 必须一致/)

      // Switch to 'modify' mode (isolated worktree, never direct main repo edit)
      h.collect(n => n.type === 'select' && String(n.props?.className).includes('__prActionModeSelect'))[0]
        .props.onChange({ target: { value: 'modify' } })
      await h.settle(45)
      const modifyPrompt = h.collect(n => n.type === 'textarea')[0]?.props.value || ''
      assert.match(modifyPrompt, /PR 模式：需要修改代码/)
      assert.match(modifyPrompt, /独立 worktree/)
      assert.equal(prClonePayloads.length, 0)

      // Switching back and forth must rebuild the draft from the rendered snapshot, not a stale updater.
      h.collect(n => n.type === 'select' && String(n.props?.className).includes('__prActionModeSelect'))[0]
        .props.onChange({ target: { value: 'review' } })
      await h.settle(45)
      const reviewPromptAgain = h.collect(n => n.type === 'textarea')[0]?.props.value || ''
      assert.match(reviewPromptAgain, /PR 模式：纯评审/)
      assert.doesNotMatch(reviewPromptAgain, /PR 模式：需要修改代码/)
      h.collect(n => n.type === 'select' && String(n.props?.className).includes('__prActionModeSelect'))[0]
        .props.onChange({ target: { value: 'modify' } })
      await h.settle(45)
      assert.match(h.collect(n => n.type === 'textarea')[0]?.props.value || '', /PR 模式：需要修改代码/)
      assert.equal(prClonePayloads.length, 0)

      h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0].props.onClick()
      await h.settle(50)

      assert.ok(prTrace.indexOf('saveWorkflowOrder') < prTrace.indexOf('cloneRepo'))
      assert.equal(prClonePayloads.length, 1)
      assert.equal(prClonePayloads[0].prActionMode, 'modify')
      assert.ok(prClonePayloads[0].workflowId)

      const prOrderDisk = JSON.parse(await readFile(wf.store.orderPath(prClonePayloads[0].workflowId), 'utf8'))
      assert.equal(prOrderDisk.mode, 'pr-modify')
      assert.equal(prOrderDisk.status, '研发中')
    }

    // Part B: ReviewHandoffModal from IssueDetailPane -> generate isolated handoff -> reject wrong HEAD -> accept valid HEAD
    {
      await wf.store.saveWorkflowOrder({
        workflowId: 'codeup-EWUX-RV1',
        mode: 'direct',
        status: '研发中',
        baseBranch: 'origin/master',
        target: {
          kind: 'issue',
          platform: 'codeup',
          id: 'issue-rv-1',
          serialNumber: 'EWUX-RV1',
          title: '独立评审测试任务',
          url: 'https://devops.aliyun.com/projex/project/p1/task/issue-rv-1',
        },
        workspace: { path: path.join(wf.tmpDir, 'worktrees', 'app-repo', 'feat-EWUX-RV1'), branch: 'feat/EWUX-RV1' },
        prompt: { kind: 'task-start', rendered: 'rendered kickoff', sourcePath: 'prompt-templates.mjs' },
      })

      const issue = makeIssue({ id: 'issue-rv-1', title: '独立评审测试任务', serialNumber: 'EWUX-RV1', statusStageId: '2' })
      const rpc = {
        async call(_channel, endpoint, payload) {
          if (endpoint === 'load') {
            return { ok: true, value: issueData({ items: [issue], totalCount: 1, hasMore: false, truncated: false }) }
          }
          if (endpoint === 'detail') {
            return { ok: true, value: { ...issue, description: '待评审任务描述' } }
          }
          const wfRes = await wf.handle(endpoint, payload)
          if (wfRes) return wfRes
          throw new Error(`Unexpected RPC: ${endpoint}`)
        },
      }

      const h = createLivePageHarness({ rpc })
      h.rerender()
      await h.settle()

      // Select issue so IssueDetailPane renders, then click 质量评审交接
      const listItem = h.collect(n => n.props?.role === 'button' && String(n.props?.className).includes('__issueItem'))[0]
      listItem.props.onClick()
      await h.settle()

      const handoffBtn = h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'review-handoff')[0]
      assert.ok(handoffBtn)
      handoffBtn.props.onClick()
      await h.settle(45)

      // Anti-self-review notice must be visible
      assert.equal(h.collect(n => n.props?.['data-role'] === 'review-isolation-notice').length, 1)

      // 自动化补强：打开交接即自动生成交接包（无需先点生成按钮），提示条可见，派工单已转「待质量评审」
      assert.equal(h.collect(n => n.props?.['data-role'] === 'review-auto-generated-hint').length, 1)
      const orderAfterAuto = JSON.parse(await readFile(wf.store.orderPath('codeup-EWUX-RV1'), 'utf8'))
      assert.equal(orderAfterAuto.status, '待质量评审')
      assert.ok(orderAfterAuto.review?.packet)

      // Fill Spec & self-reported verification and generate handoff packet
      h.collect(n => n.props?.['data-role'] === 'review-spec-input')[0].props.onChange({ target: { value: 'docs/SPEC.md' } })
      h.collect(n => n.props?.['data-role'] === 'review-verification-input')[0].props.onChange({ target: { value: 'npm run check 通过（2.1s）' } })
      await h.settle(20)
      h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'generate-review-handoff')[0].props.onClick()
      await h.settle(45)

      const orderAfterGen = JSON.parse(await readFile(wf.store.orderPath('codeup-EWUX-RV1'), 'utf8'))
      assert.equal(orderAfterGen.status, '待质量评审')

      const promptBox = h.collect(n => n.props?.['data-role'] === 'review-fixed-prompt')[0]
      assert.ok(promptBox)
      const promptOut = promptBox.props.value
      assert.match(promptOut, /git diff/)
      assert.match(promptOut, /git status --porcelain/)
      assert.match(promptOut, /待复核声明/)
      assert.match(promptOut, /pass.*pass_with_risks.*needs_changes.*blocked/s)
      assert.match(promptOut, /共享数据库或外部系统/)

      // Verify mismatched HEAD report is rejected
      h.collect(n => n.props?.['data-role'] === 'review-report-input')[0].props.onChange({
        target: {
          value: [
            '结论：pass',
            '评审分支：feat/EWUX-RV1',
            '评审时 HEAD：deadbeef00000000',
            'git status 前后：一致（无新增改动）',
            '是否触发熔断：否',
            '交付建议：允许合入 test',
          ].join('\n'),
        },
      })
      await h.settle(20)
      h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'verify-review-report')[0].props.onClick()
      await h.settle(40)
      assert.match(h.collectTexts().join('\n'), /HEAD|不一致|作废/)

      // Verify valid matching-HEAD pass report transitions order to 待确认
      h.collect(n => n.props?.['data-role'] === 'review-report-input')[0].props.onChange({
        target: {
          value: [
            '结论：pass',
            '评审分支：feat/EWUX-RV1',
            '评审时 HEAD：1122334455667788',
            'git status 前后：一致（无新增改动）',
            '是否触发熔断：否',
            '交付建议：允许合入 test',
          ].join('\n'),
        },
      })
      await h.settle(20)
      h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'verify-review-report')[0].props.onClick()
      await h.settle(40)

      const orderAfterPass = JSON.parse(await readFile(wf.store.orderPath('codeup-EWUX-RV1'), 'utf8'))
      assert.equal(orderAfterPass.status, '待确认')
      const verifyText = h.collect(n => n.props?.['data-role'] === 'review-verify-result')[0]?.children?.[0] || ''
      assert.match(verifyText, /分支：feat\/EWUX-RV1/)
      assert.match(verifyText, /HEAD：1122334455667788/)
      assert.doesNotMatch(verifyText, /分支：—|HEAD：—/)

      h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'close')[0]?.props.onClick()
      const closeButtons = h.collect(n => n.type === 'button' && n.children?.includes(zhDict.close))
      closeButtons.at(-1)?.props.onClick()
      await h.settle(20)
      handoffBtn.props.onClick()
      await h.settle(45)
      assert.equal(h.collect(n => n.props?.['data-role'] === 'review-isolation-notice').length, 1)
      assert.equal(h.collect(n => n.props?.['data-role'] === 'review-order-summary').length, 1)
      assert.equal(h.collect(n => n.props?.['data-role'] === 'review-verify-section').length, 1)
    }
  } finally {
    await wf.cleanup()
  }
})


test('empty autoPrompt settings keep first-use confirmation and cancellation free of workflow writes', async () => {
  const wf = await createRealWorkflowBackend()
  try {
    const issue = makeIssue({ id: 'issue-first-use', title: '首次安全确认', serialNumber: 'EWUX-FIRST', statusStageId: '1' })
    const rpcCalls = []
    const rpc = {
      async call(_channel, endpoint, payload) {
        rpcCalls.push(endpoint)
        if (endpoint === 'load') {
          return { ok: true, value: issueData({ items: [issue], totalCount: 1, hasMore: false, truncated: false }) }
        }
        if (endpoint === 'detail') return { ok: true, value: { ...issue, description: '首次使用' } }
        const response = await wf.handle(endpoint, payload)
        if (response) return response
        throw new Error(`Unexpected RPC: ${endpoint}`)
      },
    }
    const h = createLivePageHarness({ rpc, autoPrompt: {} })
    h.rerender()
    await h.settle()
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'start')[0]
      .props.onClick({ stopPropagation() {} })
    await h.settle(45)
    assert.equal(h.collect(n => n.props?.['data-role'] === 'base-branch-picker').length, 1)
    assert.equal(rpcCalls.filter(endpoint => endpoint === 'cloneRepos').length, 0)
    const cancel = h.collect(n => n.type === 'button' && n.children?.includes(zhDict.cancel))[0]
    cancel.props.onClick()
    await h.settle(20)
    assert.equal(h.collect(n => n.props?.['data-role'] === 'base-branch-picker').length, 0)
    await assert.rejects(() => readFile(wf.store.coordinationPath('ewux-first'), 'utf8'), error => error.code === 'ENOENT')
  } finally {
    await wf.cleanup()
  }
})

test('A: integration form payload contains only the edited slice and never clears prerequisite dependencies', async () => {
  const wf = await createRealWorkflowBackend()
  try {
    const clonePayloads = []
    const issue = makeIssue({ id: 'issue-a-form', serialNumber: 'EWUX-AF', title: '[Slice1] 依赖图保持', statusStageId: '1' })
    const rpc = {
      async call(_channel, endpoint, payload) {
        if (endpoint === 'load') {
          return { ok: true, value: issueData({ items: [issue], totalCount: 1, hasMore: false, truncated: false }) }
        }
        if (endpoint === 'detail') {
          return { ok: true, value: { ...issue, description: '表单依赖图测试' } }
        }
        if (endpoint === 'cloneRepos') {
          clonePayloads.push(payload)
          return { ok: true, value: {
            empty: false, baseDir: wf.tmpDir,
            results: [{ name: 'app', path: 'app', targetDir: path.join(wf.tmpDir, 'w', 's1'), status: 'cloned', branch: payload.worktreeBranch, baseBranch: payload.baseBranch }],
          } }
        }
        const wfRes = await wf.handle(endpoint, payload)
        if (wfRes) return wfRes
        throw new Error(`Unexpected RPC: ${endpoint}`)
      },
    }
    await wf.store.saveIntegrationCoordination({
      featureSlug: 'chain-v3',
      integrationBranch: 'feat/chain-v3',
      slices: [
        { sliceId: 's0', branch: 'feat/chain-v3-s0', triageRole: 'ready-for-agent', blockedBy: [] },
        { sliceId: 's1', branch: 'feat/chain-v3-s1', triageRole: 'ready-for-agent', blockedBy: ['s0'] },
        { sliceId: 's2', branch: 'feat/chain-v3-s2', triageRole: 'ready-for-agent', blockedBy: ['s1'] },
      ],
    })
    await wf.store.saveIntegrationCoordination({
      featureSlug: 'chain-v3', slices: [{ sliceId: 's0', mergedToIntegration: true }],
    }, { allowMergeStateMutation: true })

    const h = createLivePageHarness({ rpc })
    h.rerender()
    await h.settle()
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'start')[0].props.onClick({ stopPropagation() {} })
    await h.settle()
    h.collect(n => n.type === 'select' && String(n.props?.className).includes('__workflowModeSelect'))[0]
      .props.onChange({ target: { value: 'integration' } })
    await h.settle(30)
    h.collect(n => n.props?.['data-role'] === 'integration-slug-input')[0].props.onChange({ target: { value: 'chain-v3' } })
    await h.settle(10)
    h.collect(n => n.props?.['data-role'] === 'integration-branch-input')[0].props.onChange({ target: { value: 'feat/chain-v3' } })
    await h.settle(10)
    h.collect(n => n.props?.['data-role'] === 'integration-slice-input')[0].props.onChange({ target: { value: 's1' } })
    await h.settle(10)
    h.collect(n => n.props?.['data-role'] === 'integration-blockedby-input')[0].props.onChange({ target: { value: 's0' } })
    await h.settle(10)
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0].props.onClick()
    await h.settle(50)

    assert.equal(clonePayloads.length, 1)
    assert.deepEqual([...clonePayloads[0].integration.slices.map(slice => slice.sliceId)], ['s1'])
    assert.equal(clonePayloads[0].integration.slices.some(slice => slice.mergedToIntegration !== undefined), false)
    const disk = JSON.parse(await readFile(wf.store.coordinationPath('chain-v3'), 'utf8'))
    assert.deepEqual(disk.slices.find(slice => slice.sliceId === 's1').blockedBy, ['s0'])
    assert.deepEqual(disk.slices.find(slice => slice.sliceId === 's2').blockedBy, ['s1'])
    assert.deepEqual(disk.frontier, ['s1'])
  } finally {
    await wf.cleanup()
  }
})

test('B: integration mode prefills sliceId and Blocked by from the ticket description', async () => {
  const wf = await createRealWorkflowBackend()
  try {
    const blocker = makeIssue({ id: 'issue-b-s1', serialNumber: 'EWUX-B1', title: '[Slice1] 前置切片', statusStageId: '1' })
    const issue = makeIssue({ id: 'issue-b-s2', serialNumber: 'EWUX-B2', title: '[Slice2] 订单结算状态机', statusStageId: '1' })
    const rpc = {
      async call(_channel, endpoint, payload) {
        if (endpoint === 'load') {
          return { ok: true, value: issueData({ items: [issue, blocker], totalCount: 2, hasMore: false, truncated: false }) }
        }
        if (endpoint === 'detail') {
          return {
            ok: true,
            value: {
              ...issue,
              description: [
                '## What to build',
                '',
                '订单结算状态机切片。',
                '',
                '## Blocked by',
                '',
                '- EWUX-B1',
                '- None - can start immediately',
                '',
                '## Acceptance criteria',
                '',
                '- [ ] 状态机可流转',
              ].join('\n'),
            },
          }
        }
        const wfRes = await wf.handle(endpoint, payload)
        if (wfRes) return wfRes
        throw new Error(`Unexpected RPC: ${endpoint}`)
      },
    }
    const h = createLivePageHarness({ rpc })
    h.rerender()
    await h.settle()
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'start')[0].props.onClick({ stopPropagation() {} })
    await h.settle()
    h.collect(n => n.type === 'select' && String(n.props?.className).includes('__workflowModeSelect'))[0]
      .props.onChange({ target: { value: 'integration' } })
    await h.settle(40)

    // `[Slice2]` 标题推导 sliceId=s2；描述 `## Blocked by` 里的 EWUX-B1 经
    // 工单列表映射为兄弟切片的 s1，而不是要求人工再填一遍。
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-slice-input')[0].props.value, 's2')
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-blockedby-input')[0].props.value, 's1')
    const promptText = h.collect(n => n.type === 'textarea')[0]?.props.value || ''
    assert.match(promptText, /Blocked by：s1/)
  } finally {
    await wf.cleanup()
  }
})

test('D: terminal Yunxiao ticket reconciles order status when opening review handoff', async () => {
  const wf = await createRealWorkflowBackend()
  try {
    const issue = makeIssue({
      id: 'issue-term-1', serialNumber: 'EWUX-TERM1', title: '已自测任务', statusStageId: '3',
      status: { id: '100011', name: '已自测', displayName: '已自测', nameEn: 'Self Tested' },
    })
    // 合法链路走到 待确认：待派发 → 研发中 → 待质量评审 → 待确认（pass 报告）
    await wf.store.saveWorkflowOrder({
      workflowId: 'codeup-EWUX-TERM1', platform: 'codeup', kind: 'task-start',
      mode: 'direct', status: '待派发', baseBranch: 'origin/master',
      target: { id: issue.id, serialNumber: issue.serialNumber, title: issue.title },
    })
    await wf.store.saveWorkflowOrder({ workflowId: 'codeup-EWUX-TERM1', status: '研发中' })
    await wf.store.saveWorkflowOrder({ workflowId: 'codeup-EWUX-TERM1', status: '待质量评审' })
    await wf.store.saveWorkflowOrder({
      workflowId: 'codeup-EWUX-TERM1', status: '待确认',
      review: { lastReport: { valid: true, conclusion: 'pass', reviewedHead: 'abcdef1' } },
    })

    const rpc = {
      async call(_channel, endpoint, payload) {
        if (endpoint === 'load') {
          return { ok: true, value: issueData({ items: [issue], totalCount: 1, hasMore: false, truncated: false }) }
        }
        if (endpoint === 'detail') {
          return { ok: true, value: { ...issue, description: '已自测描述' } }
        }
        const wfRes = await wf.handle(endpoint, payload)
        if (wfRes) return wfRes
        throw new Error(`Unexpected RPC: ${endpoint}`)
      },
    }
    const h = createLivePageHarness({ rpc })
    h.rerender()
    await h.settle()
    h.collect(n => n.props?.role === 'button' && String(n.props?.className).includes('__issueItem'))[0].props.onClick()
    await h.settle()
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'review-handoff')[0].props.onClick()
    await h.settle(45)

    // 云效工单已到终态（已自测/阶段3）：派工单按合法流转自动收尾为已完成。
    assert.match(
      h.collect(n => n.props?.['data-role'] === 'review-order-status')[0]?.children?.[0] || '',
      /已完成/,
    )
    const disk = JSON.parse(await readFile(wf.store.orderPath('codeup-EWUX-TERM1'), 'utf8'))
    assert.equal(disk.status, '已完成')
    assert.equal(disk.statusHistory.at(-1).to, '已完成')
    assert.match(disk.statusHistory.at(-1).reason, /终态/)
  } finally {
    await wf.cleanup()
  }
})

test('C: reuse preflight runs before any coordination/order write and leaves failed path byte-identical', async () => {
  const wf = await createRealWorkflowBackend()
  try {
    const rpcTrace = []
    const issue = makeIssue({ id: 'issue-c-task', serialNumber: 'EWUX-CTASK', title: '[Slice1] 先核对后落盘', statusStageId: '1' })
    const rpc = {
      async call(_channel, endpoint, payload) {
        rpcTrace.push({ endpoint, payload: JSON.parse(JSON.stringify(payload || {})) })
        if (endpoint === 'load') {
          return { ok: true, value: issueData({ items: [issue], totalCount: 1, hasMore: false, truncated: false }) }
        }
        if (endpoint === 'detail') {
          return { ok: true, value: { ...issue, description: '复用核对顺序测试' } }
        }
        if (endpoint === 'cloneRepos') {
          return { ok: true, value: {
            empty: false, baseDir: wf.tmpDir,
            results: [{ name: 'app', path: 'app', targetDir: path.join(wf.tmpDir, 'w', 's1'), status: 'cloned', branch: payload.worktreeBranch, baseBranch: payload.baseBranch }],
          } }
        }
        const wfRes = await wf.handle(endpoint, payload)
        if (wfRes) return wfRes
        throw new Error(`Unexpected RPC: ${endpoint}`)
      },
    }
    await wf.store.saveIntegrationCoordination({
      featureSlug: 'preflight-v3', integrationBranch: 'feat/preflight-v3',
      slices: [
        { sliceId: 's1', branch: 'feat/preflight-v3-s1', triageRole: 'ready-for-agent', blockedBy: [] },
        { sliceId: 's2', branch: 'feat/preflight-v3-s2', triageRole: 'ready-for-agent', blockedBy: ['s1'] },
      ],
    })
    const blocker = await wf.store.saveWorkflowOrder({
      workflowId: 'codeup-BLOCKER',
      target: { id: 'other-task', serialNumber: 'OTHER-1' },
      mode: 'integration', baseBranch: 'feat/preflight-v3',
      integration: { featureSlug: 'preflight-v3', integrationBranch: 'feat/preflight-v3', sliceId: 's1', sliceBranch: 'feat/preflight-v3-s1' },
    })
    const coordFile = wf.store.coordinationPath('preflight-v3')
    const coordBefore = await readFile(coordFile)
    const blockerBefore = await readFile(blocker.filePath)

    const h = createLivePageHarness({ rpc })
    h.rerender()
    await h.settle()
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'start')[0].props.onClick({ stopPropagation() {} })
    await h.settle()
    h.collect(n => n.type === 'select' && String(n.props?.className).includes('__workflowModeSelect'))[0]
      .props.onChange({ target: { value: 'integration' } })
    await h.settle(30)
    h.collect(n => n.props?.['data-role'] === 'integration-slug-input')[0].props.onChange({ target: { value: 'preflight-v3' } })
    await h.settle(10)
    h.collect(n => n.props?.['data-role'] === 'integration-branch-input')[0].props.onChange({ target: { value: 'feat/preflight-v3' } })
    await h.settle(10)
    h.collect(n => n.props?.['data-role'] === 'integration-slice-input')[0].props.onChange({ target: { value: 's1' } })
    await h.settle(10)
    rpcTrace.length = 0

    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0].props.onClick()
    await h.settle(50)

    assert.equal(rpcTrace[0].endpoint, 'preflightTaskSubmission')
    assert.equal(rpcTrace.some(call => call.endpoint === 'saveIntegrationCoordination'), false)
    assert.equal(rpcTrace.some(call => call.endpoint === 'cloneRepos'), false)
    assert.deepEqual(await readFile(coordFile), coordBefore)
    assert.deepEqual(await readFile(blocker.filePath), blockerBefore)
    const orderPath = wf.store.orderPath('codeup-EWUX-CTASK')
    await assert.rejects(() => readFile(orderPath), error => error.code === 'ENOENT')

    // 移除碰撞工单后同一界面重试：核对通过才落盘 coord/工单并准备环境。
    rpcTrace.length = 0
    await rm(blocker.filePath, { force: true })
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0].props.onClick()
    await h.settle(50)
    const endpoints = rpcTrace.map(call => call.endpoint)
    assert.equal(endpoints[0], 'preflightTaskSubmission')
    assert.ok(endpoints.indexOf('saveWorkflowOrder') < endpoints.indexOf('saveIntegrationCoordination'))
    assert.ok(endpoints.indexOf('saveIntegrationCoordination') < endpoints.indexOf('cloneRepos'))
    assert.equal(JSON.parse(await readFile(orderPath, 'utf8')).status, '研发中')
    assert.deepEqual(JSON.parse(await readFile(coordFile, 'utf8')).slices.map(slice => slice.sliceId), ['s1', 's2'])
  } finally {
    await wf.cleanup()
  }
})

test('direct mode task and PR preparation failures surface error state cleanly without ReferenceError on workflowId', async () => {
  const blockedUpdates = []
  const baseIssue = {
    id: 'TASK-ERR-1',
    serialNumber: 'HSVIP-99',
    title: 'Direct mode error test',
    status: '待处理',
    statusStageId: '1',
    categoryId: 'Req',
    workitemType: { name: '需求' },
  }
  const basePr = {
    id: 'PR-ERR-1',
    serialNumber: '!99',
    title: 'PR direct error test',
    state: 'open',
    repositoryId: 'repo-err',
    repositoryName: 'org/repo-err',
    sourceBranch: 'feat/err',
    targetBranch: 'master',
  }

  // 1. Task direct mode fails during renderPrompt (before workflowId exists) -> no ReferenceError
  const taskRpc = {
    async call(_ch, endpoint) {
      if (endpoint === 'load') return { ok: true, value: { items: [baseIssue], organizations: [{ id: 'org-1', name: 'Org' }], projects: [], selectedOrganizationId: 'org-1', hasMore: false, nextCursor: '', truncated: false, totalCount: 1 } }
      if (endpoint === 'detail') return { ok: true, value: baseIssue }
      if (endpoint === 'renderPrompt') throw new Error('truth source missing')
      throw new Error(`Unexpected RPC: ${endpoint}`)
    },
  }
  const h1 = createLivePageHarness({
    rpc: taskRpc,
    autoPrompt: { enabled: true, confirmBeforeSend: false },
  })
  h1.rerender()
  await h1.settle()
  h1.collect(n => n.type === 'button' && n.props?.['data-action'] === 'start')[0].props.onClick({ stopPropagation() {} })
  await h1.settle(50)
  const errModal1 = h1.collect(n => n.props?.role === 'dialog')[0]
  assert.ok(errModal1, 'task failure modal must appear cleanly instead of crashing on ReferenceError')
  assert.ok(JSON.stringify(errModal1).includes('truth source missing'))

  // 2. PR direct mode fails during cloneRepo (after saveWorkflowOrder sets workflowId) -> blocks existing workflowId and shows error
  const prRpc = {
    async call(_ch, endpoint, payload) {
      if (endpoint === 'load') return { ok: true, value: { items: [], organizations: [{ id: 'org-1', name: 'Org' }], projects: [], selectedOrganizationId: 'org-1', hasMore: false, nextCursor: '', truncated: false, totalCount: 0 } }
      if (endpoint === 'listPrs') return { ok: true, value: { items: [basePr], organizations: [{ id: 'org-1', name: 'Org' }], repositories: [{ id: 'repo-err', name: 'org/repo-err' }], selectedOrganizationId: 'org-1', hasMore: false, nextCursor: '', totalCount: 1 } }
      if (endpoint === 'prDetail') return { ok: true, value: basePr }
      if (endpoint === 'renderPrompt') return { ok: true, value: { rendered: 'PR PROMPT', workflowId: 'wf-pr-err', sourcePath: '/tmp/p.mjs', status: '待派发' } }
      if (endpoint === 'saveWorkflowOrder') {
        if (payload?.order?.status === '已阻塞') blockedUpdates.push(payload.order.workflowId)
        return { ok: true, value: { order: payload.order } }
      }
      if (endpoint === 'getWorkflowOrder') return { ok: true, value: { order: { workflowId: payload.workflowId, status: '待派发' } } }
      if (endpoint === 'cloneRepo') throw new Error('pr clone failed')
      throw new Error(`Unexpected RPC: ${endpoint}`)
    },
  }
  const h2 = createLivePageHarness({
    rpc: prRpc,
    autoPrompt: { enabled: true, confirmBeforeSend: false },
  })
  h2.rerender()
  await h2.settle()
  const viewSelect = h2.collect(n => n.type === 'select' && String(n.props?.className).includes('__viewModeSelect'))[0]
  assert.ok(viewSelect, 'expected view mode select')
  viewSelect.props.onChange({ target: { value: 'prs' } })
  await h2.settle(45)
  h2.collect(n => n.type === 'button' && n.props?.['data-action'] === 'handle')[0].props.onClick({ stopPropagation() {} })
  await h2.settle(50)
  assert.deepEqual(blockedUpdates, ['wf-pr-err'])
  const errModal2 = h2.collect(n => n.props?.role === 'dialog')[0]
  assert.ok(errModal2, 'PR failure modal must appear cleanly')
  assert.ok(JSON.stringify(errModal2).includes('pr clone failed'))
})

test('integration parent Spec task hides slice fields, uses businessCode slug, and prepares only integration worktree; flat slice auto-resolves parent across pages', async () => {
  const wf = await createRealWorkflowBackend()
  try {
    const parentIssue = makeIssue({
      id: 'issue-parent-3888',
      serialNumber: 'EWUX-3888',
      title: 'YCTP-01-061 【水务】S2 权限、工程、资源库与位号管理',
      statusStageId: '1',
    })
    const parentDetail = {
      ...parentIssue,
      description: [
        '## 一句话说明',
        'S2 阶段总控。',
        '## Slice 任务（平级，独立编号）',
        '- YCTP-01-062 工程管理与工程切换（无依赖，阻塞其他全部）',
        '- YCTP-01-063 账号运维、踢下线与审计日志（与 062 并行）',
        '- YCTP-01-064 访客可见范围 ACL 配置（被 062/063 阻塞）',
      ].join('\n'),
    }
    const slice3Issue = makeIssue({
      id: 'issue-slice-3891',
      serialNumber: 'EWUX-3891',
      title: 'YCTP-01-064 【水务】访客可见范围 ACL 配置',
      statusStageId: '1',
    })
    const slice3Detail = {
      ...slice3Issue,
      description: [
        '## 一句话说明',
        '访客可见范围 ACL 配置。被 062/063 阻塞。',
        '📋 **Ticket 详细文档**：[YCTP-021-S2-slice3-ACL.md](https://codeup.aliyun.com/x)',
        'Spec: `.scratch/s2-admin-foundation/spec.md`；主任务 YCTP-01-061',
      ].join('\n'),
    }

    // Part 1: Parent Spec task switched to integration
    const parentClonePayloads = []
    const parentRpc = {
      async call(_channel, endpoint, payload) {
        if (endpoint === 'load') return { ok: true, value: issueData({ items: [parentIssue], totalCount: 1, hasMore: false, truncated: false }) }
        if (endpoint === 'detail') return { ok: true, value: parentDetail }
        if (endpoint === 'cloneRepos') {
          parentClonePayloads.push(payload)
          return {
            ok: true,
            value: {
              empty: false,
              baseDir: wf.tmpDir,
              results: [{
                name: 'water-treatment',
                path: 'water-treatment',
                targetDir: path.join(wf.tmpDir, 'worktrees', 'water-treatment', 'feat-yctp-01-061'),
                integrationTargetDir: path.join(wf.tmpDir, 'worktrees', 'water-treatment', 'feat-yctp-01-061'),
                status: 'cloned',
                branch: payload.worktreeBranch,
                baseBranch: 'origin/master',
                worktree: true,
                error: '',
              }],
            },
          }
        }
        const wfRes = await wf.handle(endpoint, payload)
        if (wfRes) return wfRes
        return { ok: false, error: { code: 'not-mocked', message: endpoint } }
      },
    }
    const hp = createLivePageHarness({ rpc: parentRpc })
    hp.rerender()
    await hp.settle()
    hp.collect(n => n.type === 'button' && n.props?.['data-action'] === 'start')[0].props.onClick({ stopPropagation() {} })
    await hp.settle(30)
    hp.collect(n => n.type === 'select' && String(n.props?.className).includes('__workflowModeSelect'))[0]
      .props.onChange({ target: { value: 'integration' } })
    await hp.settle(40)

    assert.equal(hp.collect(n => n.props?.['data-role'] === 'integration-slug-input')[0].props.value, 'yctp-01-061')
    assert.equal(hp.collect(n => n.props?.['data-role'] === 'integration-branch-input')[0].props.value, 'feat/yctp-01-061')
    assert.equal(hp.collect(n => n.props?.['data-role'] === 'integration-parent-role-hint').length, 1)
    assert.equal(hp.collect(n => n.props?.['data-role'] === 'integration-slice-input').length, 0)
    assert.equal(hp.collect(n => n.props?.['data-role'] === 'integration-slice-branch-input').length, 0)
    assert.equal(hp.collect(n => n.props?.['data-role'] === 'integration-blockedby-input').length, 0)
    const parentPrompt = hp.collect(n => n.type === 'textarea')[0]?.props.value || ''
    assert.match(parentPrompt, /主任务（Spec 总控编排）/)
    assert.match(parentPrompt, /\.scratch\//)
    assert.match(parentPrompt, /prompt_render\(mode="integration"\)/)

    hp.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-send-prompt')[0].props.onClick()
    await hp.settle(50)
    assert.equal(parentClonePayloads.length, 1)
    assert.equal(parentClonePayloads[0].integration.role, 'parent')
    assert.equal(parentClonePayloads[0].integration.sliceId, '')
    assert.equal(parentClonePayloads[0].worktreeBranch, 'feat/yctp-01-061')

    // Part 2: Slice 3 (EWUX-3891) when parent (EWUX-3888) is NOT on the loaded page -> remote resolveIntegrationContext fills parent + s3 + blockedBy
    const { resolveIntegrationRelation } = await import('../dist/integration-relation.js')
    const sliceRpc = {
      async call(_channel, endpoint, payload) {
        if (endpoint === 'load') return { ok: true, value: issueData({ items: [slice3Issue], totalCount: 1, hasMore: false, truncated: false }) }
        if (endpoint === 'detail') return { ok: true, value: slice3Detail }
        if (endpoint === 'resolveIntegrationContext') {
          const rel = resolveIntegrationRelation({ issue: payload.issue, detail: payload.detail, items: [parentDetail, slice3Detail] })
          return { ok: true, value: { relation: rel, coordination: null, parentOrder: null } }
        }
        const wfRes = await wf.handle(endpoint, payload)
        if (wfRes) return wfRes
        throw new Error(`Unexpected RPC: ${endpoint}`)
      },
    }
    const hs = createLivePageHarness({ rpc: sliceRpc })
    hs.rerender()
    await hs.settle()
    hs.collect(n => n.type === 'button' && n.props?.['data-action'] === 'start')[0].props.onClick({ stopPropagation() {} })
    await hs.settle(30)
    hs.collect(n => n.type === 'select' && String(n.props?.className).includes('__workflowModeSelect'))[0]
      .props.onChange({ target: { value: 'integration' } })
    await hs.settle(50)

    assert.equal(hs.collect(n => n.props?.['data-role'] === 'integration-slug-input')[0].props.value, 'yctp-01-061')
    assert.equal(hs.collect(n => n.props?.['data-role'] === 'integration-branch-input')[0].props.value, 'feat/yctp-01-061')
    assert.equal(hs.collect(n => n.props?.['data-role'] === 'integration-slice-input')[0].props.value, 's3')
    assert.equal(hs.collect(n => n.props?.['data-role'] === 'integration-slice-branch-input')[0].props.value, 'feat/yctp-01-061-slice-03')
    assert.equal(hs.collect(n => n.props?.['data-role'] === 'integration-blockedby-input')[0].props.value, 's1, s2')
    assert.match(hs.collect(n => n.props?.['data-role'] === 'integration-parent-ref-hint')[0]?.children?.join('') || '', /YCTP-01-061.*EWUX-3888/)
    const slicePrompt = hs.collect(n => n.type === 'textarea')[0]?.props.value || ''
    assert.match(slicePrompt, /integration 分支：feat\/yctp-01-061/)
    assert.match(slicePrompt, /归属主任务：YCTP-01-061 \/ EWUX-3888/)
    assert.match(slicePrompt, /当前 slice：s3/)
    assert.match(slicePrompt, /Blocked by：s1, s2/)
  } finally {
    await wf.cleanup()
  }
})

test('editing Feature Slug to an unpersisted or empty slug clears stale read-only server truth fields', async () => {
  const wf = await createRealWorkflowBackend()
  try {
    const parentIssue = makeIssue({
      id: 'issue-stale-frontier-1',
      serialNumber: 'EWUX-3888',
      title: 'YCTP-01-061 【水务】S2 权限、工程、资源库与位号管理',
      statusStageId: '1',
    })
    await wf.store.saveIntegrationCoordination({
      featureSlug: 'ewux-3888',
      integrationBranch: 'feat/ewux-3888',
      slices: [{ sliceId: 's1', branch: 'feat/ewux-3888-slice-01', triageRole: 'ready-for-agent', blockedBy: [] }],
    })
    await wf.store.saveWorkflowOrder({
      workflowId: 'codeup-EWUX-3888',
      mode: 'integration',
      status: '待派发',
      baseBranch: 'feat/ewux-3888',
      target: { kind: 'issue', platform: 'codeup', id: parentIssue.id, serialNumber: parentIssue.serialNumber, title: parentIssue.title },
      integration: { featureSlug: 'ewux-3888', integrationBranch: 'feat/ewux-3888', sliceId: 's1', sliceBranch: 'feat/ewux-3888-slice-01' },
    })
    const rpc = {
      async call(_channel, endpoint, payload) {
        if (endpoint === 'load') return { ok: true, value: issueData({ items: [parentIssue], totalCount: 1, hasMore: false, truncated: false }) }
        if (endpoint === 'detail') return { ok: true, value: { ...parentIssue, description: '## Slice 任务\n- YCTP-01-062 工程管理' } }
        const wfRes = await wf.handle(endpoint, payload)
        if (wfRes) return wfRes
        return { ok: false, error: { code: 'not-mocked', message: endpoint } }
      },
    }
    const h = createLivePageHarness({ rpc })
    h.rerender()
    await h.settle()
    h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'start')[0].props.onClick({ stopPropagation() {} })
    await h.settle(40)

    // Initially reads persisted coordination truth from ewux-3888-integration.json
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-frontier-input')[0].props.value, 's1')
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-circuit-breaker-input')[0].props.value, '未触发')

    // Switching to a new Feature Slug with no coordination file on disk must clear stale frontier/breaker/merged values
    h.collect(n => n.props?.['data-role'] === 'integration-slug-input')[0].props.onChange({ target: { value: 'yctp-01-061' } })
    await h.settle(40)
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-frontier-input')[0].props.value, '')
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-merged-input')[0].props.value, '')
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-circuit-breaker-input')[0].props.value, '')

    // Switching back restores server truth, and clearing Feature Slug clears it again
    h.collect(n => n.props?.['data-role'] === 'integration-slug-input')[0].props.onChange({ target: { value: 'ewux-3888' } })
    await h.settle(40)
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-frontier-input')[0].props.value, 's1')
    h.collect(n => n.props?.['data-role'] === 'integration-slug-input')[0].props.onChange({ target: { value: '' } })
    await h.settle(40)
    assert.equal(h.collect(n => n.props?.['data-role'] === 'integration-frontier-input')[0].props.value, '')
  } finally {
    await wf.cleanup()
  }
})

test('Codeup account forms offer Yunxiao browser sign-in while retaining the manual token fallback', () => {
  const { render, form } = harness()
  form.snapshot = accountSnapshot()
  const addRender = render(pageStates(issueData(), {
    modal: { kind: 'add', accountId: '', returnToList: false }, platform: 'codeup',
  }))
  assert.ok(addRender.text.includes('云效网页登录'))
  assert.ok(addRender.text.includes('使用云效账号登录'))
  assert.ok(addRender.text.includes('或手动填写个人访问令牌'))
  assert.ok(addRender.nodes.some(node => node.tag === 'button' && node.props['data-action'] === 'codeup-oauth-login'))
  assert.equal(addRender.nodes.filter(node => node.tag === 'input' && node.props.type === 'password').length, 1)

  const editRender = render(pageStates(issueData(), {
    modal: { kind: 'edit', accountId: 'acc-1', returnToList: true }, platform: 'codeup', username: 'tester',
  }))
  assert.ok(editRender.text.includes('云效网页登录'))
  assert.ok(editRender.text.includes('重新授权云效账号'))
  assert.ok(editRender.text.includes('当前尚未通过网页登录云效账号。'))
  assert.ok(editRender.nodes.some(node => node.tag === 'button' && node.props['data-action'] === 'codeup-oauth-login'))

  const githubRender = render(pageStates(issueData(), {
    modal: { kind: 'add', accountId: '', returnToList: false }, platform: 'github',
  }))
  assert.equal(githubRender.text.includes('云效网页登录'), false)
})

test('Codeup work item detail shows trackers, planned dates, linked code resources, and quick actions', () => {
  const { render, form } = harness()
  form.snapshot = accountSnapshot()
  const data = issueData()
  const detail = makeIssue({
    trackers: [{ id: 'u3', name: '王五' }],
    customFieldValues: [
      { fieldId: 'priority', fieldName: '优先级', values: [{ identifier: 'high', displayValue: '高' }] },
      { fieldId: '79', fieldName: '计划开始时间', values: [{ displayValue: '2026-12-24 00:00:00' }] },
      { fieldId: '80', fieldName: '计划完成时间', values: [{ displayValue: '2026-12-31 23:59:59' }] },
    ],
  })
  const states = pageStates(data, { detailItem: detail })
  states.IssueDetailPane = [
    [{ status: 'ready', detail, error: '' }, () => {}],
    ['', () => {}],
    [0, () => {}],
    [{
      status: 'ready',
      records: [{ relationRecordId: 'rel-1', category: 'codeupBranch', projectId: '101', businessId: 'feature/x', title: 'feat/x', url: 'https://codeup.aliyun.com/org-1/repo' }],
      repos: [{ id: '101', fullName: 'org-1/repo', webUrl: 'https://codeup.aliyun.com/org-1/repo' }],
      error: '',
    }, () => {}],
    [false, () => {}],
    ['', () => {}],
  ]
  const { text: renderedText, nodes } = render(states)
  for (const expected of ['王五', '抄送', '计划开始时间', '2026-12-24', '计划完成时间', '2026-12-31', '关联代码资源（1）', 'feature/x', '分支', '编辑工作项', '刷新详情']) {
    assert.ok(renderedText.includes(expected), `missing rendered text: ${expected}`)
  }
  const actions = nodes.filter(node => node.tag === 'button').map(node => node.props?.['data-action'])
  for (const action of ['continue', 'open-edit-workitem', 'reload-workitem-detail', 'review-handoff', 'copy-issue-link']) {
    assert.ok(actions.includes(action), `missing quick action: ${action}`)
  }
})

test('work item workbench supports scope, keyword search, create with relations, and edit with relation removal', async () => {
  const calls = []
  const baseIssue = makeIssue({ id: 'issue-1', subject: '原始工作项', title: '原始工作项' })
  let items = [baseIssue]
  let currentDetail = { ...baseIssue, trackers: [{ id: 'u2', name: '周冬伟' }] }
  const rpc = {
    async call(_channel, endpoint, payload) {
      calls.push({ endpoint, payload })
      if (endpoint === 'load') {
        return { ok: true, value: issueData({ items: items.map(item => ({ ...item })), totalCount: items.length, hasMore: false, truncated: false }) }
      }
      if (endpoint === 'count') return { ok: true, value: { total: items.length, truncated: false } }
      if (endpoint === 'detail') return { ok: true, value: { ...currentDetail } }
      if (endpoint === 'listCodeRelations') {
        return { ok: true, value: { records: [{ relationRecordId: 'rel-2', category: 'codeupBranch', projectId: '101', businessId: 'feature/x', title: 'feat/x' }] } }
      }
      if (endpoint === 'getWorkItemRepositories') {
        return { ok: true, value: { repositories: [{ id: '101', fullName: 'org-1/repo', webUrl: 'https://codeup.aliyun.com/org-1/repo' }] } }
      }
      if (endpoint === 'listRepos') {
        return { ok: true, value: { items: [{ id: '101', fullName: 'org-1/repo' }, { id: '102', fullName: 'org-1/other' }], hasMore: false } }
      }
      if (endpoint === 'listProjectMembers') {
        return { ok: true, value: { items: [{ userId: 'u1', userName: '宋传伟', roleName: '开发' }, { userId: 'u9', userName: '王五', roleName: '测试' }] } }
      }
      if (endpoint === 'listWorkitemTypes') {
        return { ok: true, value: { items: [{ id: 'type-task', name: '任务', defaultType: true }, { id: 'type-bug', name: '缺陷' }] } }
      }
      if (endpoint === 'getWorkitemWorkflow') {
        return { ok: true, value: { defaultStatusId: '100020', statuses: [{ id: '100020', name: '待处理' }, { id: '100010', name: '处理中' }] } }
      }
      if (endpoint === 'listWorkitemTypeFields') {
        return {
          ok: true,
          value: {
            items: [
              { id: '79', name: '计划开始时间', format: 'date' },
              { id: '80', name: '计划完成时间', format: 'date' },
              { id: 'priority', name: '优先级', format: 'list', options: [{ value: 'high', displayValue: '高' }, { value: 'low', displayValue: '低' }] },
            ],
          },
        }
      }
      if (endpoint === 'listProjectLabels') {
        return { ok: true, value: { items: [{ id: 'label-login', name: '登录' }, { id: 'label-bug', name: '缺陷' }] } }
      }
      if (endpoint === 'listBranches') {
        return { ok: true, value: { items: payload.repositoryId === '101' ? [{ name: 'master', defaultBranch: true }, { name: 'feature/x' }] : [{ name: 'master', defaultBranch: true }, { name: 'feature/y' }], hasMore: false } }
      }
      if (endpoint === 'createWorkitem') {
        const created = makeIssue({
          id: 'issue-new', subject: payload.subject, title: payload.subject, serialNumber: 'EWUX-NEW',
          labels: [{ id: 'label-login', name: '登录' }], trackers: [{ id: 'u2', name: '周冬伟' }],
          customFieldValues: [
            { fieldId: 'priority', fieldName: '优先级', values: [{ identifier: 'high', displayValue: '高' }] },
            { fieldId: '79', fieldName: '计划开始时间', values: [{ displayValue: '2026-12-24 00:00:00' }] },
            { fieldId: '80', fieldName: '计划完成时间', values: [{ displayValue: '2026-12-31 23:59:59' }] },
          ],
        })
        items = [created]
        currentDetail = created
        return { ok: true, value: { created: { id: created.id }, codeRelations: [{ id: 'r1' }], warning: '' } }
      }
      if (endpoint === 'updateWorkitem') {
        const next = { ...currentDetail, subject: payload.subject, title: payload.subject }
        currentDetail = next
        items = [next]
        return { ok: true, value: { workitemId: payload.workitemId, warning: '', item: next } }
      }
      throw new Error(`Unexpected RPC: ${endpoint}`)
    },
  }
  const h = createLivePageHarness({ rpc })
  h.rerender()
  await h.settle()
  assert.equal(calls.find(call => call.endpoint === 'load').payload.scope, 'related')
  assert.ok(h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'set-scope' && n.props?.['data-scope'] === 'related')[0].props['aria-pressed'])
  h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'set-scope' && n.props?.['data-scope'] === 'all')[0].props.onClick()
  await h.settle(30)
  assert.equal(calls.filter(call => call.endpoint === 'load').at(-1).payload.scope, 'all')
  h.collect(n => n.props?.['data-role'] === 'workitem-keyword-input')[0].props.onChange({ target: { value: '登录' } })
  await h.settle(20)
  h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'search-items')[0].props.onClick()
  await h.settle(30)
  assert.equal(calls.filter(call => call.endpoint === 'load').at(-1).payload.keyword, '登录')

  h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'open-create-workitem')[0].props.onClick()
  await h.settle(50)
  assert.ok(h.collectTexts().join('\n').includes('新建工作项'))
  const subjectInput = h.collect(n => n.props?.id === 'workitem-subject')[0]
  assert.ok(subjectInput)
  subjectInput.props.onChange({ target: { value: '新工作项标题' } })
  h.collect(n => n.props?.id === 'workitem-description')[0].props.onChange({ target: { value: '## 描述\n正文' } })
  h.collect(n => n.props?.id === 'create-participants')[0].props.onFocus()
  h.collect(n => n.props?.id === 'create-participants')[0].props.onChange({ target: { value: '王五' } })
  await h.settle(20)
  h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'pick-person' && n.props?.['data-field'] === 'participants' && n.props?.['data-person-id'] === 'u9')[0].props.onClick()
  await h.settle(20)
  h.collect(n => n.props?.id === 'relation-repo-0')[0].props.onChange({ target: { value: '101' } })
  await h.settle(40)
  h.collect(n => n.props?.id === 'relation-identifier-0')[0].props.onChange({ target: { value: 'feature/x' } })
  await h.settle(20)
  h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'submit-workitem')[0].props.onClick()
  await h.settle(60)
  const created = calls.find(call => call.endpoint === 'createWorkitem').payload
  assert.equal(created.spaceId, 'proj-1')
  assert.equal(created.workitemTypeId, 'type-task')
  assert.equal(created.subject, '新工作项标题')
  assert.equal(created.description, '## 描述\n正文')
  assert.deepEqual(JSON.parse(JSON.stringify(created.participants)), ['u9'])
  assert.deepEqual(JSON.parse(JSON.stringify(created.codeRelations)), [{ category: 'codeupBranch', projectId: '101', branchName: 'feature/x' }])
  assert.ok(h.collectTexts().join('\n').includes('新工作项标题'))

  h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'open-edit-workitem')[0].props.onClick()
  await h.settle(60)
  const editText = h.collectTexts().join('\n')
  assert.ok(editText.includes('编辑工作项'))
  for (const expected of ['项目一', '任务', '负责人', '参与人', '抄送', '创建人', '登录', '计划开始时间', '计划完成时间', '创建时间', '更新时间', '其他字段', '优先级']) {
    assert.ok(editText.includes(expected), `edit modal missing metadata: ${expected}`)
  }
  assert.equal(h.collect(n => n.props?.['id'] === 'edit-custom-79')[0].props.value, '2026-12-24')
  assert.equal(h.collect(n => n.props?.['id'] === 'edit-custom-80')[0].props.value, '2026-12-31')
  assert.equal(h.collect(n => n.props?.['id'] === 'edit-custom-priority')[0].props.value, 'high')
  assert.equal(h.collect(n => n.props?.['data-role'] === 'workitem-readonly-meta').length, 5)
  h.collect(n => n.props?.['id'] === 'edit-custom-79')[0].props.onChange({ target: { value: '2027-01-02' } })
  h.collect(n => n.props?.['id'] === 'edit-custom-priority')[0].props.onChange({ target: { value: 'low' } })
  h.collect(n => n.props?.['id'] === 'edit-labels')[0].props.onFocus()
  h.collect(n => n.props?.['id'] === 'edit-labels')[0].props.onChange({ target: { value: '缺陷' } })
  await h.settle(20)
  h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'pick-person' && n.props?.['data-field'] === 'labels' && n.props?.['data-person-id'] === 'label-bug')[0].props.onClick()
  await h.settle(20)
  h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'toggle-remove-code-relation')[0].props.onClick()
  await h.settle(20)
  h.collect(n => n.props?.id === 'workitem-subject')[0].props.onChange({ target: { value: '已更新标题' } })
  h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'add-relation-row')[0].props.onClick()
  await h.settle(20)
  h.collect(n => n.props?.id === 'relation-repo-0')[0].props.onChange({ target: { value: '102' } })
  await h.settle(40)
  h.collect(n => n.props?.id === 'relation-identifier-0')[0].props.onChange({ target: { value: 'feature/y' } })
  await h.settle(20)
  h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'submit-workitem')[0].props.onClick()
  await h.settle(60)
  const updated = calls.find(call => call.endpoint === 'updateWorkitem').payload
  assert.equal(updated.workitemId, 'issue-new')
  assert.equal(updated.subject, '已更新标题')
  assert.deepEqual(JSON.parse(JSON.stringify(updated.removeRelationIds)), ['rel-2'])
  assert.deepEqual(JSON.parse(JSON.stringify(updated.codeRelations)), [{ category: 'codeupBranch', projectId: '102', branchName: 'feature/y' }])
  assert.deepEqual(JSON.parse(JSON.stringify(updated.customFieldValues)), { '79': '2027-01-02 00:00:00', priority: 'low' })
  assert.deepEqual(JSON.parse(JSON.stringify(updated.labels)), ['label-login', 'label-bug'])
  assert.ok(h.collectTexts().join('\n').includes('已更新标题'))
})

test('Codeup merge request view creates a merge request from the toolbar modal', async () => {
  const calls = []
  const issue = makeIssue()
  const rpc = {
    async call(_channel, endpoint, payload) {
      calls.push({ endpoint, payload })
      if (endpoint === 'load') return { ok: true, value: issueData({ items: [issue], totalCount: 1, hasMore: false, truncated: false }) }
      if (endpoint === 'detail') return { ok: true, value: issue }
      if (endpoint === 'listCodeRelations') return { ok: true, value: { records: [] } }
      if (endpoint === 'getWorkItemRepositories') return { ok: true, value: { repositories: [] } }
      if (endpoint === 'listPrs') {
        return {
          ok: true,
          value: {
            organizations: [{ id: 'org-1', name: '我的组织' }],
            repositories: [{ id: '101', name: 'org-1/repo' }],
            selectedOrganizationId: 'org-1',
            selectedRepositoryId: payload.repositoryId || 'all',
            items: [], totalCount: 0, page: 1, pageSize: 20, hasMore: false, truncated: false,
          },
        }
      }
      if (endpoint === 'listRepos') return { ok: true, value: { items: [{ id: '101', fullName: 'org-1/repo' }], hasMore: false } }
      if (endpoint === 'createPullRequest') return { ok: true, value: { organizationId: 'org-1', repositoryId: payload.repositoryId, workItemIds: payload.workItemIds, item: { id: '101#1', title: payload.title } } }
      throw new Error(`Unexpected RPC: ${endpoint}`)
    },
  }
  const h = createLivePageHarness({ rpc })
  h.rerender()
  await h.settle()
  const viewSelect = h.collect(n => n.type === 'select' && n.props?.['aria-label'] === zhDict.viewModeSelect)[0]
  assert.ok(viewSelect)
  viewSelect.props.onChange({ target: { value: 'prs' } })
  await h.settle(40)
  h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'open-create-pr')[0].props.onClick()
  await h.settle(40)
  assert.ok(h.collectTexts().join('\n').includes('新建合并请求'))
  h.collect(n => n.props?.id === 'pr-repo')[0].props.onChange({ target: { value: '101' } })
  h.collect(n => n.props?.id === 'pr-title')[0].props.onChange({ target: { value: 'feat: 新功能' } })
  h.collect(n => n.props?.id === 'pr-source')[0].props.onChange({ target: { value: 'feature/x' } })
  h.collect(n => n.props?.id === 'pr-target')[0].props.onChange({ target: { value: 'master' } })
  h.collect(n => n.props?.id === 'pr-workitems')[0].props.onChange({ target: { value: 'issue-1,issue-2' } })
  h.collect(n => n.props?.id === 'pr-reviewers')[0].props.onChange({ target: { value: 'u1, u2' } })
  await h.settle(20)
  h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'submit-pull-request')[0].props.onClick()
  await h.settle(60)
  const created = calls.find(call => call.endpoint === 'createPullRequest').payload
  assert.equal(created.repositoryId, '101')
  assert.equal(created.title, 'feat: 新功能')
  assert.equal(created.sourceBranch, 'feature/x')
  assert.equal(created.targetBranch, 'master')
  assert.equal(created.workItemIds, 'issue-1,issue-2')
  assert.deepEqual(JSON.parse(JSON.stringify(created.reviewerUserIds)), ['u1', 'u2'])
})

test('Codeup detail unlinks a linked code resource after confirmation', async () => {
  const calls = []
  const issue = makeIssue()
  const rpc = {
    async call(_channel, endpoint, payload) {
      calls.push({ endpoint, payload })
      if (endpoint === 'load') return { ok: true, value: issueData({ items: [issue], totalCount: 1, hasMore: false, truncated: false }) }
      if (endpoint === 'detail') return { ok: true, value: issue }
      if (endpoint === 'listCodeRelations') {
        return { ok: true, value: { records: [{ relationRecordId: 'rel-9', category: 'codeupCommit', projectId: '101', businessId: 'abcdef1', title: 'fix: login' }] } }
      }
      if (endpoint === 'getWorkItemRepositories') return { ok: true, value: { repositories: [{ id: '101', fullName: 'org-1/repo' }] } }
      if (endpoint === 'updateWorkitem') return { ok: true, value: { workitemId: payload.workitemId, warning: '' } }
      throw new Error(`Unexpected RPC: ${endpoint}`)
    },
  }
  const h = createLivePageHarness({ rpc })
  h.rerender()
  await h.settle(40)
  const unlink = h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'unlink-code-relation')[0]
  assert.ok(unlink)
  unlink.props.onClick()
  await h.settle(20)
  assert.ok(h.collectTexts().join('\n').includes('解除代码关联'))
  const confirm = h.collect(n => n.type === 'button' && n.props?.['data-action'] === 'confirm-unlink-code-relation')[0]
  assert.ok(confirm)
  confirm.props.onClick()
  await h.settle(60)
  const update = calls.filter(call => call.endpoint === 'updateWorkitem').at(-1).payload
  assert.equal(update.workitemId, 'issue-1')
  assert.deepEqual(JSON.parse(JSON.stringify(update.removeRelationIds)), ['rel-9'])
})
