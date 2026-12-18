# ADR-0001：Integration 模式主任务总控编排与平级 Slice 反查机制

> 作者：scw
> 更新：2026-12-18

---

## 一、背景与决策结论

Integration 模式必须将「主任务（Spec 总控编排）」与「平级 Slice 子任务（单切片隔离施工）」拆分为两类互斥的派工形态，并统一采用主任务标题前缀的业务编号派生 `Feature Slug` 与分支名。

云效项目采用「1 张 Spec 主任务 + N 张平级 Slice 子任务（无 `parentId`）」的建单约定，但现有工作台存在两处结构性错位：一是对任意切入 `integration` 模式的工单在未匹配行首 `[SliceN]` 时硬兜底赋予 `sliceId = s1`，导致点击主任务时直接将其当作第 1 个切片建分支写代码，主任务失去总控意义；二是点击平级 Slice 子任务时直接取子任务自身云效流水号填表，无法自动挂靠主任务的 `Feature Slug` 与 `Integration 分支`。

核心思路：

1. 按工单身份分离主任务总控模式与 Slice 子任务施工模式，禁止主任务绑定 `sliceId`
2. 建立主/子任务双向关联解析，统一以主任务标题业务编号作为 `Feature Slug` 唯一派生源
3. 打通主 Agent 子代理调度协议，保证子代理提示词与工作台手动点击 Slice 按钮完全同源

---

## 二、架构决策与职责边界

### 2.1 主任务与 Slice 子任务的派工形态分离

主任务与 Slice 子任务在 Integration 模式下承担不同层级的职责，表单结构、Worktree 准备与派工门禁必须按角色分流。

| 维度 | 主任务（Spec 总控） | 平级 Slice 子任务（单切片施工） |
|------|---------------------|---------------------------------|
| 角色职责 | 主 Agent 核查云效 Slice 与 Spec / `.scratch/` 本地切片文档、按 `frontier` 派发子代理、执行授权内的内部合入、发起整条集成分支终审 | 实施侧 Agent/子代理在独立 `slice worktree` 内完成本切片编码、验证、本地 commit 与单切片独立评审 |
| 表单字段 | 仅保留 `Feature Slug`、`Integration 分支`、协调只读状态与内部 merge 授权；隐藏且不提交 `Slice ID`、`Slice 分支`、`Blocked by` | 完整展示并校验 `Feature Slug`、`Integration 分支`、`Slice ID`、`Slice 分支`、`Triage 状态`、`Blocked by` 与内部 merge 授权 |
| Worktree 准备 | 仅从 `origin/master` 准备并返回 `integrationBranch` 对应的 `integration worktree` | 先确保 `integration worktree` 就绪，再从 `integrationBranch` 准备并返回 `sliceBranch` 对应的 `slice worktree` |
| 无云效子单准入 | 允许主任务在尚未创建云效 Slice 子任务时切入 `integration` 模式；由主 Agent 进场后检查 `.scratch/` 本地切片文档（有则复用、无则走 `/to-tickets` 拆单），经人工确认补建云效平级 Slice 单后再调度子代理 | 子任务自身即云效已建切片工单，按 `frontier` 与 `ready-for-agent` 门禁放行 |

### 2.2 主任务反查与统一命名派生

无论是直接点击主任务，还是点击任意平级 Slice 子任务切换 `integration` 模式，表单中的 `Feature Slug` 与 `Integration 分支` 均唯一由主任务决定。

1. **统一 `Feature Slug` 提取优先级**：
   - 第一优先：主任务或对应协调记录已落盘保存的 `featureSlug`（保证在研任务复用不漂移）；
   - 第二优先：主任务标题前缀的业务编号小写（匹配形如 `YCTP-01-061`、`JLRS-01-005`、`HSVIP-02-010` 的 `<PROJECT>-<XX>-<XXX>` 前缀，转为 `yctp-01-061`，便于在云效直接检索定位）；
   - 兜底回退：主任务无业务编号前缀时，回退为主任务云效流水号小写（如 `ewux-3888`）。
2. **平级 Slice 反查主任务机制**：
   - 从 Slice 子任务描述提取显式主任务引用（如 `主任务 YCTP-01-061`、`主任务：EWUX-3888`），或通过同标签工单中主任务描述的 `## Slice 任务` 清单反向匹配当前子任务业务编号/流水号；
   - 当前列表页未命中主任务时，通过平台 RPC 按主任务编号或同标签补查主任务详情；
   - 从子任务标题任意位置的 `[SliceN]`、描述中的 `sliceN` 文档链接或主任务 Slice 列表序号提取 `sN`，自动生成 `Integration 分支 = feat/<featureSlug>`、`Slice 分支 = feat/<featureSlug>-slice-NN`，并将描述中的兄弟业务编号/流水号依赖换算为 `s1, s2` 填入 `Blocked by`。

### 2.3 主 Agent 子代理调度与云效状态闭环

主任务会话内的主 Agent 严禁直接在 `integration worktree` 编写各切片业务代码，必须通过 `git-workflow-mcp` 生成同源提示词派生子代理执行。

1. **子代理同源提示词**：主 Agent 对每个位于 `frontier` 的云效 Slice 工单，先按该工单实时状态区分动作类型（未开始阶段 `statusStageId === '1'` 用 `task-start`「开始」，进行中阶段 `statusStageId === '2'` 用 `task-continue`「继续」），调用 `workspace_prepare` 准备 `slice worktree` 并调用 `prompt_render`（自动反查主任务注入一致的 `featureSlug`、`integrationBranch`、`sliceId`、`sliceBranch`）生成与工作台点击按钮完全一致的提示词交给子代理。
2. **状态流转与停顿节点**：子代理进场执行 Slice 时将该 Slice 云效工单流转为「开发中/处理中」；单 Slice 通过独立只读质量评审 `pass` 后，若派工单已记录内部 merge 授权，主 Agent 在 `integration worktree` 串行合入该 `sliceBranch`、重算 `frontier` 并自动推进下一批就绪 Slice，中途不打断人工；待全部 Slice 合入并通过整条 `integrationBranch` 独立只读终审后统一停下，经人工当次确认后再将主任务与全部 Slice 工单流转为「已自测」。

---

## 三、备选方案取舍与影响范围

### 3.1 已否决的备选方案

1. **方案一：取消云效平级 Slice 建单，仅保留单张 Spec 主任务并在同一派工单上轮换 `sliceId`**。否决原因：破坏了 `1 张派工单 ↔ 1 个工作分支` 的复用一致性校验，且云效看板丢失每个切片的独立进度、负责人与评论留痕。
2. **方案二：工作台 UI 在检测不到云效 Slice 子任务时硬性禁用 `integration` 下拉项**。否决原因：当主任务已在本地 `.scratch/<slug>/` 备好切片草稿但尚未同步创建云效子单时，硬禁用会迫使用户先以 `direct` 模式假开工再退回切换模式，打断主任务总控入口的连贯性。

### 3.2 影响范围

- `dsh-dev-dashboard`：主/子角色识别、远端关联主/子工单补查 RPC、Integration 表单条件渲染与校验、主任务仅准备 `integration worktree` 的克隆分支、派工单复用校验与运行边界块。
- `git-workflow-mcp`：`prompt_render` 与 `workspace_prepare` 支持主任务总控模式与子任务自动反查主任务填充 `Feature Slug`/`Integration 分支`，并在总控提示词条款中内置 `.scratch/` 本地切片核查与子代理同源调度规约。
