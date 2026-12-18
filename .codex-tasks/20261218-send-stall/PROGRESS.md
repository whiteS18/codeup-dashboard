# 开发看板立即发送故障修复进度

> 作者：scw
> 更新：2026-12-18

---

## 一、当前状态

已完成根因定位、代码修复、构建输出（`dist/client.js`）与全量自动化校验（`npm run check` 全绿），待在运行中的 DSH 桌面端重启/刷新后进行实机界面复验。

- 任务目录：`.codex-tasks/20261218-send-stall/`
- 当前真源：`TODO.csv`
- 已知边界：本次验证在测试夹具中完成，尚未直接在正在运行的 DSH 桌面版窗口内点击验证。

---

## 二、执行记录

### 根因与修复

- 结论：
  1. 截图控件 `人工已授权本 Spec 内部 slice ↔ integration merge（仅记录授权，dashboard 不执行 merge）` 位于 `integration` 施工模式面板，仅用于把人工授权标记持久化到协调文件（`.agent-workflows/<slug>-integration.json`）、派工单和开工提示词约束中，看板自身不执行 merge。
  2. 点击「开始」→「确认发送」后无进展/未建会话/弹窗未关的故障点：
     - `uiWorkspace.connectWorkspace(workspaceId)` 在工作区刚创建尚未同步到客户端列表时抛错（如 `unknown workspace`）、返回空或超时时，原先直接跳入外层错误分支而不创建会话也不关闭弹窗；
     - `workspaces.create({ path })` 未解包 `{ ok, value }` 信封、无超时保护，且缺少 `workspaceId` 时会在 `finalize` 阶段静默关闭而不报错、不建会话；
     - 提交过程中进度提示渲染在长表单上方，滚动到底部点击按钮时底部无状态反馈。
- 文件变更：
  - `src/client/format.js`：新增 `raceWithOptionalTimeout`，`openSharedSessionWorkspace` 增加 20 秒超时保护并通过 `remoteValue` 解包返回。
  - `src/client/prompts.js`：抽离共享 `finalizeWorkspaceHandoff` / `createHandoffCallbacks` 等辅助函数，实现 `connectWorkspace` 失败/返回空/15 秒超时时自动降级为 `sessionRemote.create` 直接建会话并发送提示词；在 `buildConfirmPromptFooter` 展示 `submittingText`。
  - `src/client/issues.js`、`src/client/pullrequests.js`：统一复用 `finalizeWorkspaceHandoff` 与 `buildConfirmPromptFooter` 的进度反馈；PR 确认流程补 `requireWorkspaceId` 校验。
  - `src/client/workflow-orders.js`：在 `openTaskSubmission` 中前置校验 `sendPrompt && !primaryWorkspace?.workspaceId`。
  - `src/client/styles.js`：补充 `.${CN}__footerStatus` 样式。
  - `test/split-metrics.test.mjs`、`test/render.test.mjs`：补全度量校验与回归测试，执行 `npm run check` 重新生成 `dist/client.js`。
- 验证：`npm run check` 全部通过。
