# DSHDASH-001 Integration 主子任务编排与表单反查需求澄清

> 作者：scw
> 更新：2026-12-18

---

## 一、背景与目标

`dsh-dev-dashboard` 与配套真源 `git-workflow-mcp` 需在 Integration 模式下打通「主任务总控编排子代理」与「平级 Slice 子任务自动反查主任务填表」双入口闭环，解决主任务误跑单切片开发与子任务脱离主任务分支的问题。

当前云效建单规范会将大需求拆为「1 张 Spec 主任务 + N 张平级 Slice 子任务」。但在现有工作台中，对主任务点击「开始」并切换 `integration` 模式时，系统会强行兜底填入 `Slice ID = s1` 并创建 `slice-01` 分支直接进入单切片施工，使主任务失去总控意义；而直接对某张平级 Slice 子任务（如 `EWUX-3891`）切换 `integration` 模式时，表单又按子任务自身流水号填成 `ewux-3891` 与 `s1`，未能关联到主任务（如 `YCTP-01-061` / `EWUX-3888`）。

核心思路：

1. 点击主任务走总控编排：主任务不绑定任何 `Slice ID`，仅准备集成分支，由主 Agent 结合云效子单与本地 `.scratch/` 切片文档开启子代理逐个推进
2. 点击子任务走自动反查：工作台与 MCP 自动定位归属主任务，统一按主任务标题业务编号填充 `Feature Slug` 与集成分支，并准确推算当前 `sN` 与前置阻塞边
3. 状态流转前松后严：子代理施工自动将对应 Slice 流转为「开发中/处理中」并在授权内自动合入集成分支，全部完成后经集成终审停下由人工统一确认流转「已自测」

---

## 二、已确认业务边界

### 2.1 主任务与 Slice 子任务的双入口行为

系统必须在同一套 `integration` 模式下区分当前操作对象是「主任务」还是「平级 Slice 子任务」，赋予截然不同的表单和工作区行为。

1. **操作对象为主任务时**：
   - 确认弹窗中**不填写且不展示** `Slice ID`、`Slice 分支`、`Blocked by` 与单切片 `Triage` 字段，仅保留 `Feature Slug`、`Integration 分支`、协调进度只读信息及「内部 slice ↔ integration merge 授权」勾选框；
   - 点击确认发送后，仅从 `origin/master` 创建或复用 `Integration 分支` 对应的 `integration worktree`，不创建任何 `slice-NN` 分支；
   - 主会话 Agent 作为总控者运行在 `integration worktree`，不直接编写具体切片的业务代码，只负责切片核查、按 `frontier` 调度子代理、执行授权内的内部合入与集成终审。
2. **操作对象为平级 Slice 子任务时**：
   - 确认弹窗自动反查其所属主任务，预填主任务的 `Feature Slug`、`Integration 分支`，以及当前子任务对应的 `Slice ID`（`sN`）、`Slice 分支`（`feat/<featureSlug>-slice-NN`）和 `Blocked by`（换算为 `s1, s2` 格式）；
   - 点击确认发送后，按现有双 worktree 机制确保 `integration worktree` 与该切片的 `slice worktree` 均准备就绪，打开 `slice worktree` 执行该单一切片。

### 2.2 统一命名与关联反查规则

主任务和所有归属它的平级 Slice 子任务共享同一个由主任务标题业务编号决定的 `Feature Slug`。

1. **`Feature Slug` 与分支名生成规则**：
   - 若主任务派工单或协调记录已存在落盘的 `featureSlug`，优先复用已存值；
   - 首次填充时，统一优先提取**主任务标题开头的业务编号**并转为小写（例如主任务 `YCTP-01-061 【水务】S2 权限...` → `Feature Slug = yctp-01-061`、`Integration 分支 = feat/yctp-01-061`、第 3 个切片 `Slice 分支 = feat/yctp-01-061-slice-03`）；
   - 仅当主任务标题不含业务编号前缀时，回退使用主任务云效流水号小写（如 `ewux-3888`）。
2. **主/子任务双向识别与跨页补查**：
   - **子任务识别与反查主任务**：支持从标题任意位置的 `[SliceN]`、描述中的 Ticket 文档名（如 `...-slice3-...md`）、描述末尾或正文中的主任务声明（如 `主任务 YCTP-01-061` / `主任务 EWUX-3888`）以及同标签主任务描述内的 `## Slice 任务` 编号清单识别其子任务身份与序号 `sN`；若主任务不在当前已加载分页列表中，后端自动向云效补查主任务后再填充表单。
   - **`Blocked by` 依赖换算**：同时识别英文 `Blocked by:` 与中文描述中的阻塞声明（如 `被 062/063 阻塞`、`被 YCTP-01-062 阻塞`），结合主任务的 Slice 序号表自动换算为 `s1, s2`。

### 2.3 主任务无云效 Slice 子任务时的准入与本地文档核查

工作台 UI 不因云效暂未创建平级 Slice 子任务而锁死主任务的 `integration` 模式切换，补单闭环交由主 Agent 结合本地切片文档执行。

1. **工作台准入**：对非 Slice 子任务的工单允许切换至 `integration` 模式以主任务总控形态启动。
2. **主 Agent 双源核查与补单（方案 A + 本地切片核查）**：
   - 主 Agent 进场后，同时检索**云效上关联的平级 Slice 子任务**以及**代码仓/文档仓中的 Spec 文档与 `.scratch/<slug>/` 本地切片文档**；
   - 若云效已有完整平级 Slice 子任务：将云效工单与 `.scratch/` 本地切片文档交叉核对（以本地切片文档补充详细契约与验证目标），构建协调记录与追溯矩阵后直接派发 `frontier` 子代理；
   - 若云效尚无平级 Slice 子任务，但 Spec / `.scratch/` 下**已存在本地切片文档**：主 Agent 直接读取本地切片文档生成建单方案（不重复重头拆单），经人工确认后在云效平级创建全部 Slice 任务，再派发子代理；
   - 若云效无 Slice 子任务且本地 `.scratch/` 也无切片文档：主 Agent 先按 `/to-tickets` 规范拆出垂直切片与 `Blocked by` 任务图，经人工确认后落盘并创建云效平级 Slice 任务，再进入子代理调度。

### 2.4 子代理同源提示词与云效状态停顿节点

主 Agent 派发子代理的提示词与工作台面板手动点击 Slice 按钮生成的提示词保持 100% 同源，且中途合入自动连续推进、终审统一停顿确认。

1. **子代理同源提示词（区分开始与继续）**：
   - 主 Agent 通过 `git-workflow-mcp` 为每个待执行 Slice 准备 `slice worktree` 并调用 `prompt_render`；
   - 根据该 Slice 云效工单当前实时阶段自动选择模板：待处理/未开始（`statusStageId === '1'`）使用 `task-start`（开始），处理中/开发中（`statusStageId === '2'`）使用 `task-continue`（继续），且 `prompt_render` 自动反查主任务注入一致的 `Feature Slug` 与 `Integration 分支`。
2. **云效状态流转与停顿规则**：
   - 主任务进场时流转主任务为「开发中/处理中」；每个 Slice 子代理开工时将该 Slice 云效任务流转为「开发中/处理中」；
   - 单个 Slice 编码验证完成并通过独立只读评审子代理 `pass`（且主任务派工单已勾选授权内部 integration merge）后，主 Agent 自动将该 `sliceBranch` 串行合入 `integrationBranch`、复跑集成验证、更新协调记录与追溯矩阵，并自动开启下一批解锁的 `frontier` Slice 子代理，中途不打断人工，各 Slice 云效状态保持「开发中/处理中」；
   - 待全部 Slice 合入 `integrationBranch` 并通过针对整条 `integrationBranch` 的独立只读终审后，主 Agent 统一停下汇报，待人工当次确认后再执行外部合并推送并将主任务与各 Slice 任务流转为「已自测」（严禁改为「已完成 / 已关闭」）。

---

## 三、可验证边界与不做范围

### 3.1 可验证边界

1. 对 `EWUX-3891`（标题 `YCTP-01-064 【水务】访客可见范围 ACL 配置`，描述含 `被 062/063 阻塞` 与 `主任务 YCTP-01-061`）切换 `integration` 模式时，表单自动填出 `Feature Slug = yctp-01-061`、`Integration 分支 = feat/yctp-01-061`、`Slice ID = s3`、`Slice 分支 = feat/yctp-01-061-slice-03`、`Blocked by = s1, s2`。
2. 对主任务 `EWUX-3888`（标题 `YCTP-01-061 【水务】S2 权限、工程、资源库与位号管理`）切换 `integration` 模式时，表单自动填出 `Feature Slug = yctp-01-061`、`Integration 分支 = feat/yctp-01-061`，`Slice ID` 与 `Slice 分支` 为空且不在界面渲染，提交后仅准备 `feat/yctp-01-061` worktree。
3. 在 `git-workflow-mcp` 对同一 Slice 工单调用 `prompt_render(mode="integration")`（未手传 `featureSlug` 时），自动反查主任务生成的提示词运行边界块与工作台弹窗渲染结果逐项一致。

### 3.2 不做范围

- 不改变云效平级创建任务（不传 `parentId`）的企业建单规范。
- 不由工作台面板进程自动后台静默执行 `git merge`；内部 `slice ↔ integration` merge 仍由主 Agent 在读取派工单人工授权标记后于 `integration worktree` 执行。
- 不允许任何 Agent 自动将云效任务状态流转为「已完成」或「已关闭」。
