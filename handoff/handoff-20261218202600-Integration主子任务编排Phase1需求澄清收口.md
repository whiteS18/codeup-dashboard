# Handoff：Integration 主子任务编排与表单反查（Phase 1 需求澄清收口）

- **时间**：2026-12-18 20:26:00 +08:00
- **当前阶段**：Phase 1: 需求澄清（已完成本地产物落盘与本地 commit，待人工确认 `git push` 及云效同步策略后进入 Phase 2: spec 沉淀）
- **是否允许进入下一阶段**：待确认（按协议 4.4.2，handoff `git push` 取得用户当次确认后正式进入 Phase 2）

---

## 一、本阶段目标与完成情况

### 已完成事项
1. 完成 `dsh-dev-dashboard` 与 `git-workflow-mcp` 现有 Integration 模式表单派生、派工单复用门禁、Worktree 准备与提示词模板链路的源码核查，并对照真实云效工单（`EWUX-3888` 主任务 `YCTP-01-061` 与 `EWUX-3889..3891` 平级 Slice 任务）定位根因。
2. 与用户逐项确认全部 4 项核心业务边界：
   - 主任务切 `integration` 时不绑定 `Slice ID` / `Slice 分支`，仅准备 `integration` 分支，由主 Agent 总控开启子代理并验收；
   - 主任务与 Slice 子任务统一优先提取主任务标题前缀的业务编号小写作为 `Feature Slug`（如 `yctp-01-061`），点击 Slice 子任务时自动反查主任务填表并换算 `sN` 与 `Blocked by`；
   - 工作台 UI 不锁死尚无云效 Slice 子单的主任务切换 `integration` 模式；主 Agent 进场同步检查云效平级 Slice 任务与仓库 Spec / `.scratch/` 本地切片文档，优先基于已有本地切片文档经人工确认补建云效单；
   - 子代理提示词与工作台手动点击 Slice（自动区分开始/继续并反查主任务）同源；单 Slice 评审 `pass` 后按授权自动合入集成分支连续推进，全部完成后经集成终审统一停下待人工确认流转「已自测」。
3. 已懒创建仓库领域上下文文档、ADR 与 Phase 1 需求澄清结论文档。

### 未完成事项
1. Phase 2 Spec 文档沉淀（需组合 `barbara-minto-perspective` + `scenario-analysis`）。
2. Phase 3 技术架构设计文档（覆盖 `dsh-dev-dashboard` 与 `git-workflow-mcp` 接口契约、关联反查算法与场景时序图）。
3. Phase 4 Ticket 垂直切片拆分与 Phase 5-8 研发验证闭环。

---

## 二、最新产物地址

- 领域上下文：[CONTEXT.md](../CONTEXT.md)
- 架构决策记录：[0001-integration-parent-orchestration-and-slice-lookup.md](../docs/adr/0001-integration-parent-orchestration-and-slice-lookup.md)
- Phase 1 需求澄清结论：[DSHDASH-001-Integration主子任务编排与表单反查需求澄清.md](../docs/DSHDASH-001-Integration主子任务编排与表单反查需求澄清.md)

---

## 三、验证、Git 与 Worktree 状态

- **所属类型**：`dsh-dev-dashboard` 位于 `exp/dsh-plugin/dsh-dev-dashboard/`（`exp/` 实验项目，文档与 handoff 仅存自身仓库，不建 worktree）；配套真源仓库 `git-workflow-mcp` 位于 `C:\Users\scw\project\git-workflow-mcp`（非 `exp/`，后续进入 Phase 7 代码开发时须使用 `worktrees/git-workflow-mcp/<branch>`）。
- **既有工作树状态（未触碰）**：
  - `dsh-dev-dashboard` 在本次会话前已存在 3 个未暂存修改文件：`src/client.js`、`dist/client.js`、`test/verify.mjs`（`remote.models` 注入校验相关），本次 Phase 1 文档提交严格仅暂存新增文档，不混入上述既有改动。
  - `git-workflow-mcp` 当前 `master` 分支领先 `origin/master` 2 个已有提交，工作树干净，尚未写入任何改动。
- **代码验证状态**：Phase 1 仅新增文档，未改动 `src/` 代码。

---

## 四、当前阻塞点与下一步动作

1. **待人工当次确认项**：
   - 是否允许将 `dsh-dev-dashboard` 本次 Phase 1 文档与 handoff 提交执行 `git push` 并推进至 Phase 2（Spec 沉淀）？
   - 本次本地工具链改造是否免于在云效创建工作项（仅本地维护 Spec / 技术架构 / Slice / `.codex-tasks/`），还是需要同步到指定的云效空间与标签？
   - `dsh-dev-dashboard` 中先前的 3 个未提交修改（`src/client.js`、`dist/client.js`、`test/verify.mjs`）希望保留现状还是单独处理？
2. **确认后下一步动作**：进入 Phase 2，组合 `barbara-minto-perspective` 与 `scenario-analysis` 产出 Spec 文档。

---

## Suggested Skills

- `barbara-minto-perspective`：Phase 2 Spec、Phase 3 技术架构、Phase 4 Slice 拆分文档与 `.codex-tasks/` 文档的金字塔结构写作（强制）。
- `scenario-analysis`：与 `barbara-minto-perspective` 组合用于 Phase 2 Spec、Phase 3 技术架构与 Phase 4 Slice 文档的场景拆解和时序图绘制（强制）。
- `taskmaster` + `tdd`：Phase 6-7 任务跟踪与测试驱动实现。
- `code-review`：Phase 7-8 独立只读质量评审（standards / spec 两轴评审）。
