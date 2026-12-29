# dsh-dev-dashboard 领域上下文（CONTEXT）

## 一、仓库定位与目录结构

`dsh-dev-dashboard` 是运行于 DSH（DeepSeek Harness）的研发工作台插件，由 Host 侧 Node.js RPC 服务与 Web 侧 React 视图组成，负责聚合 Codeup（云效）工作项/合并请求与 GitHub Issues/PR、执行本地克隆与 Git Worktree 隔离准备、管理 `.agent-workflows/` 派工单与 Integration 协调记录、渲染多变体提示词并发起质量评审交接。

| 路径 | 职责边界 |
|------|----------|
| `src/index.js` | 插件入口与 volatile 配置 Schema（账户元数据、默认选中账户、`autoPrompt` 模板与 `specVariants`） |
| `src/issue-rpc.js` | `/dsh-dev-dashboard` HTTP JSON RPC 总路由、请求参数校验、凭证引用转换与错误脱敏封装 |
| `src/codeup.js` / `src/github.js` | Codeup（云效）与 GitHub 平台 REST API 适配层（工作项、详情、关联仓库、分支与 MR/PR） |
| `src/codeup-oauth.js` | 云效 OAuth 2.0 授权码 + PKCE 登录：元数据发现、动态客户端注册、本机回调、令牌刷新与 credentials grant 记录 |
| `src/rich-text.js` | HTML / JsonML 富文本到 Markdown 的共享规范化管线（Host 与前端 bundle 共用真源） |
| `src/clone.js` / `src/clone-utils.js` | 仓库克隆、`direct` / `integration` 分支与 Git Worktree 准备、`exp/` 实验项目原地施工例外、`sameBranchName` 分支比较 |
| `src/workflow-order-store.js` | 单任务/PR 派工单（`.agent-workflows/<workflowId>.json`）的读写、任务关联检索与乐观锁落盘 |
| `src/workflow-coordination-store.js` / `src/workflow-integration-record.js` | Integration 协调记录（`.agent-workflows/<featureSlug>-integration.json`）的合并构建与持久化 |
| `src/workflow-integration.js` | `Blocked by` 有向无环图校验、`frontier` 计算、硬熔断检查与切片派发门禁 |
| `src/workflow-reuse.js` | 已存在派工单二次「继续」时的模式、基线分支、工作分支与切片身份一致性校验 |
| `src/workflow-prompts.js` / `src/workflow-prompt-gates.js` | 加载 `git-workflow-mcp/prompt-templates.mjs` 模板真源，注入基线分支、v3 运行边界块与安全门禁 |
| `src/workflow-rpc.js` / `src/workflow-clone-rpc.js` | 本地工作流 RPC 处理器与克隆前后的派工单状态联动、评审交接目标解析 |
| `src/review-handoff.js` / `src/review-verify.js` | 独立只读质量评审数据包组装，以及四级评审报告的 HEAD SHA 与 `git status --porcelain` 一致性核验 |
| `src/client.js` + `src/client/*.js` | Web 端装配壳与同一工厂作用域下的功能分片（`workflow-orders.js`、`prompts.js`、`issues.js`、`pullrequests.js` 等），由 `build.mjs` 拼接为 `dist/client.js` |

---

## 二、核心领域术语

| 术语 | 含义 |
|------|------|
| **派工单（Workflow Order）** | 落盘于 `.agent-workflows/<workflowId>.json` 的单工单执行契约，记录目标工单、施工模式、`baseBranch`、`workspace` 路径与分支、锁定提示词及中文状态机（`待派发` / `研发中` / `待质量评审` / `整改中` / `待确认` / `已阻塞` / `已完成` / `已取消`） |
| **协调记录（Integration Coordination）** | 落盘于 `.agent-workflows/<featureSlug>-integration.json` 的多切片协同真源，记录 `integrationBranch`、`slices[]`（含 `sliceId`、`branch`、`triageRole`、`blockedBy`、`mergedToIntegration`）、当前 `frontier`、熔断计数与内部 merge 授权 |
| **主任务（Parent / Spec Task）** | Integration 模式下的总控云效工单，承载 Spec 文档与平级 Slice 清单，不对应单个 `sliceId`，工作区仅绑定 `integrationBranch`，由主 Agent 负责总控调度子代理、内部合入与集成终审 |
| **平级切片任务（Sibling Slice Task）** | 与主任务同层级创建的云效子任务（无 `parentId`，通过同一项目标签、标题业务编号/`[SliceN]` 标记或描述中的主任务引用与主任务关联），对应唯一的 `sliceId`（`s1..sN`）和 `sliceBranch` |
| **Feature Slug** | Integration 协调记录文件名与分支名的核心业务标识；统一优先提取主任务标题前缀的业务编号小写（如 `YCTP-01-061` → `yctp-01-061`），主任务无业务编号前缀时回退为主任务云效流水号小写（如 `ewux-3888`） |
| **Frontier** | 协调记录中所有前置 `blockedBy` 切片均已标记 `mergedToIntegration: true` 且自身尚未合入/完结的可派发切片集合 |
| **规范变体（Spec Variant）** | `core`（会话内 `/code-review` 放行）、`dsh`（派生只读评审 subagent 调 `review_submit`）、`bot`（人工投递独立评审 Bot 会话）三套独立提示词口径 |

---

## 三、数据源边界与跨仓契约

1. **远端平台数据源**：通过 `codeup.js` 与 `github.js` 访问云效及 GitHub API；个人访问令牌来自 `DSH_GIT_WORKBENCH_*` 凭证引用；云效 OAuth 授权保存在 DSH credentials 的 `grant` 记录中，二者都只在 Host 侧读取，绝不下发到浏览器端。
2. **本地工作流文件真源**：默认位于 `~/agent-home/.agent-workflows/`（默认克隆基目录 `~/project` 的同级 `agent-home` 目录下；自定义基目录不是 `project` 时保持 `<baseDir>/.agent-workflows/`），与 `git-workflow-mcp` 共享同一目录契约。首次访问新目录时会把旧 `~/project/.agent-workflows/` 中的文件非破坏性复制到新目录（不覆盖新目录已有文件、不删除旧文件）。
3. **跨仓库真源与 Vendor 关系**：
   - `git-workflow-mcp/prompt-templates.mjs` 是任务与 PR 提示词模板的唯一真源，`workflow-prompts.js` 动态加载该模块。
   - `git-workflow-mcp/lib/` 逐字节 vendor 本仓库 `src/` 中的 `codeup.js`、`github.js`、`clone.js`、`clone-utils.js`、`rich-text.js`、`review-verify.js`。修改上述文件后需保持下游 vendor 一致。

---

## 四、默认调用链

1. **工单弹窗预览链**：`issues.js:startCloneRepos` → 并行调用 RPC `detail` 与 `getWorkflowOrder`（含反查关联主/子任务与协调记录） → 初始化施工模式与表单快照 → 调用 RPC `renderPrompt` 按所选 `specVariants` 独立生成提示词草稿。
2. **模式与表单联动链**：用户在确认弹窗切换 `direct` / `integration` 或编辑表单（`issues.js:updateTaskMode` / `updateTaskIntegration`） → `workflow-orders.js:deriveTaskModeSnapshot` / `syncDerivedIntegrationBranches` 派生分支与切片信息 → `refreshTaskPrompt` 查询 `getIntegrationCoordination` 并重渲染提示词。
3. **确认派发与环境准备链**：点击发送（`createTaskSubmission` → `executeTaskSubmission`） → RPC `preflightTaskSubmission`（复用一致性预检） → RPC `saveWorkflowOrder` → RPC `saveIntegrationCoordination`（`integration` 模式） → RPC `cloneRepos`（准备 `direct`、总控 `integration` 或 `integration + slice` worktree） → `openSharedSessionWorkspace` + `finalizeWorkspaceHandoff` 打开工作区并创建会话发送提示词。
4. **质量评审交接链**：`issues.js:openReviewHandoff` → RPC `prepareReviewHandoff`（`integration` 终审指向 `integrationTargetDir` 与 `integrationBranch`） → 只读评审产出四级报告 → RPC `verifyReviewReport` 核验 HEAD 与工作树干净度并推进派工单状态。

---

## 五、高频排查入口

| 现象 | 排查入口 |
|------|----------|
| 切换 `integration` 模式后表单字段填充不符合主/子任务预期 | `src/client/workflow-orders.js`（`deriveTaskModeSnapshot`、`seedIntegrationFormFromDescription`）、`src/client/issues.js`（`startCloneRepos`） |
| 点击「继续」报 `workflow-reuse-mismatch` 或 `integration-gate-blocked` | `src/workflow-reuse.js`（`verifyOrderReuseConsistency`）、`src/workflow-integration.js`（`validateIntegrationDispatch`） |
| Worktree 创建失败、分支冲突或 `exp/` 误建 worktree | `src/clone.js`（`finalizeIntegrationPreparation`、`finalizeExpPreparation`）、`src/clone-utils.js` |
| 点击「确认发送」后弹窗停滞或未创建新会话 | `src/client/prompts.js`（`finalizeWorkspaceHandoff`）、`src/client/format.js`（`openSharedSessionWorkspace`） |
| 构建或度量测试报错 | `build.mjs`（`package.json` 的 `files` 与 `/* include: */` 校验）、`test/split-metrics.test.mjs`（函数 ≤50 行、位置参数 ≤3） |
