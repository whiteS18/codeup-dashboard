# 云效 Codeup 工作台（ZCode 插件）

仿照 `dsh-dev-dashboard` 的 Codeup 能力，为 ZCode 提供的云效 Codeup 工作台插件（目前只实现 Codeup）：

- **侧边栏面板**：工作项列表/详情/新建/编辑/代码关联、代码库列表与详情、合并请求列表与详情/新建。
- **MCP 工具**：供 Agent 在对话中查询、创建、修改工作项，关联代码资源，反查关联仓库，查询/创建合并请求。
- **技能**：`codeup-workbench`，指导 Agent 使用上述工具并遵守云效 API 约束。

## 关键 API 结论：工作项关联仓库

云效 v5 接口实测与文档核对结果：

| 接口 | 能否写入仓库关联 |
|------|------------------|
| `CreateWorkitem` / `UpdateWorkitem` | 否。请求体没有仓库字段；工作项字段配置也没有仓库类型（仅 `string` / `text` / `user` / `list` / `file` 等）。 |
| `CreateWorkitemExtRelationRecord` | 可关联代码资源：`codeupBranch`（分支）、`codeupCommit`（提交）、`codeupMergeRequest`（合并请求）、`ChangeRequest`（变更单）；**不支持** `codeupRepository`（实测返回 HTTP 400：`category=codeupRepository is not supported by v5 ext relation API`）。 |
| `CreateChangeRequest`（创建合并请求） | 支持 `workItemIds`（逗号分隔字符串），可把工作项关联到合并请求及其所属代码库；`UpdateChangeRequest` 仅支持标题和描述，不支持修改 `workItemIds`。 |
| `UpdateWorkitem` 的 `customFieldValues` | 可写自定义字段；若项目有名称含「仓库/代码库」的文本字段，可记录仓库 URL，但属于文本记录而非结构化关联。 |

因此本插件的「关联工作项与仓库」实现为：

1. 创建/修改工作项后，通过 `CreateWorkitemExtRelationRecord` 关联该仓库下的**分支 / 提交 / 合并请求**（带 `projectId`），这是云效工作项「关联代码」中的正式关联；
2. `codeup_get_work_item_repositories` 根据上述关联记录（`projectId`）以及自定义字段（仓库 URL / ID / 路径）反查并去重出关联仓库列表；
3. 创建合并请求时可传 `workItemIds` 建立工作项 → 合并请求 → 仓库的关联。

## 安装（GitHub 市场）

仓库根目录是插件市场（`marketplace.json`，市场名 `codeup-dev`），插件源码位于 `codeup/`；市场清单与插件文件仅维护在 `zcode` 分支。

1. 打开 ZCode「设置 → 插件管理 → 发现 → +（添加插件市场）」。
2. 输入 GitHub 仓库与分支：`whiteS18/codeup-dashboard#zcode`（支持 `owner/repo#ref` 形式），添加市场 `codeup-dev`。
3. 在 `codeup-dev` 市场中找到「云效 Codeup 工作台」，点击安装。
4. 打开 **设置 → 插件 → 云效 Codeup 工作台**，填写：
   - 云效访问令牌（`access_token`，敏感字段，必填）：云效「个人设置 → 个人访问令牌」创建（`pt-` 开头）；也支持 `oat-` 开头的 OAuth 令牌。
   - 云效组织 ID（可选）：留空自动使用最近使用的组织。
5. 新建任务后，从侧边栏打开「云效 Codeup 工作台」面板，或直接让 Agent 使用 `codeup_*` 工具。

## 面板功能

- **工作项**：按项目/范围（与我有关=我负责或我参与并集、全部工作项）/类型/关键词查询；查看详情、自定义字段、关联代码资源（展示代码库名称与分支/提交/合并请求，可直接打开或解除）；新建工作项；编辑标题/描述/状态/负责人/参与人/抄送、计划开始/完成时间及详情中已有值的其他自定义字段（与详情元信息面板字段对齐；项目、类型、创建人、更新时间只读展示；人员字段支持输入过滤并下拉选择项目成员），并在编辑工作项中统一管理分支、提交、合并请求等代码关联（支持一次添加多条并关联多个仓库）；新建工作项时也可附带多条代码关联；详情页提供「开始任务 / 继续任务」（打开任务派发预览确认弹窗，见下文）、「在云效中打开」、「复制地址」。
- **打开链接**：云效工作项、代码库、合并请求及关联代码的「在云效中打开」统一通过 `codeup_open_external` 工具调用系统默认浏览器打开（不走 ZCode 内置浏览器）。
- **代码库**：搜索、分页、查看详情与 HTTP/SSH 克隆地址、复制地址、跳转云效、查看该仓库合并请求。
- **合并请求**：按状态/关键词查询、分页、查看详情（分支、评审人、描述）、跳转云效、新建合并请求（支持 `workItemIds` 关联工作项）。

### 任务派发流程（与 DSH 流程对齐）

点击「开始任务 / 继续任务」会打开预览确认弹窗，支持选择任务动作（`task-start` / `task-continue`）、规范变体（`dsh` / `core` / `bot`）、施工模式（`direct` / `integration`）、基线分支、任务分支、要准备的代码库和派发方式，并实时渲染提示词预览（预览只读，不写盘）。提示词直接复用 `git-workflow-mcp` 的模板真源（默认 `~/project/git-workflow-mcp/prompt-templates.mjs`），与 DSH 同为「v3 运行边界块 + Matt Pocock 流程模板 + 云效状态流转约束 + 安全门禁」结构。

点击「确认准备并派发」后的执行顺序：

1. 通过 `clone.js` 的 `cloneRepositories` 克隆/复用主仓并准备 git worktree（`exp/` 例外按原逻辑原地准备）。
2. 写入 `.agent-workflows/<workflowId>.json` 派工单（与 `git-workflow-mcp/workflow-store.mjs` 同一目录与状态机，新建/待派发任务流转为「研发中」，integration 模式同步写入协调记录 `<slug>-integration.json`），并把最终提示词写入同目录 `<workflowId>.prompt.md`。
3. 发送提示词（若 ZCode 宿主弹出二次确认框，确认即可）：
   - **新建会话执行（默认）**：ZCode 插件沙箱的 `ui/message` 只支持发往当前会话，因此面板向当前会话发送一条「启动中转」指令。当前会话只负责调用 ZCode 内置 `CreateSession`（若不在直接工具列表中，经 `LocalToolSearch` + `DeferredToolCall` 调用）并 `OpenSession` 打开新会话；`CreateSession` 的 `prompt` 只传一段简短启动引导（第一行即云效任务标题，正文指向 `<workflowId>.prompt.md` 与施工 worktree），由新会话自行 Read 提示词原文全文后开工。调用 `CreateSession` 时会显式传 `mode: "yolo"`（Full access），避免新会话默认 `build` 模式对插件工具调用（面板打开时的 `codeup_get_account` 等）触发权限审批、导致 60 秒超时并误报无法连接宿主；若宿主不支持 `mode` 参数则回退重试。同时中转步骤会调用 `RenameSession` 把新会话标题精确设为云效任务标题（避免宿主默认取 prompt 前 50 字截断长标题；即便 RenameSession 失败，prompt 首行也是任务标题）。这样避免当前会话逐字转抄长提示词（可将中转等待从近 1 分钟缩短到数秒 + 新会话冷启动），也杜绝转抄改写；指令明确禁止“降级在当前会话执行”兜底。新会话运行时冷启动期间（约 10~60 秒）界面短暂停留在当前会话属正常现象，且 `CreateSession` 本身不抢占焦点，随后由 `OpenSession` 打开。若发送失败需要复制到剪贴板兜底，复制的是任务提示词原文 `prepared.prompt`（而非中转指令），供用户在目标项目手动新建会话粘贴执行。选择「新建会话执行」时弹窗还提供「新会话模型」和「新会话思考等级」下拉框（数据来自免 token 的 `codeup_list_session_models` 工具，解析本机 `provider_config.json` 与内置模型目录 `optionSpecs.reasoningLevel.values`，与宿主 `ListModels` 规则一致）；选择后按 `modelId$level` 作为 `CreateSession` 的 `model` 参数传入（留空默认模型则不传 `model`）。若旧 MCP 进程尚未重启加载新工具，弹窗自动降级为手动输入模型 ID 与思考等级。
   - **当前会话直接执行**：把完整提示词直接发送到当前 ZCode 对话，由当前 Agent 在指定工作目录中施工。

提示词中引用的 DSH 工具在本插件中已有对应实现：

- 云效 `update_work_item` → 本插件 `codeup_update_work_item`（`status` 传状态 ID，先用 `codeup_get_workitem_workflow` 查「开发中」对应的 ID）。
- `git-workflow-mcp` 的 `review_submit` / `workspace_prepare` / `prompt_render` → 本插件 `codeup_review_submit` / `codeup_workspace_prepare` / `codeup_prompt_render`（`review_submit` 同样做四级报告字段、评审分支与 HEAD 一致性校验并自动推进派工单状态，派工单仍为「研发中/待派发」时会自动先流转到「待质量评审」）。
- **ZCode integration 评审拓扑（dsh）**：主 Agent 通过 `codeup_workspace_prepare` + `codeup_prompt_render`（传入返回的 `workspacePath`）准备切片派工单，再用 ZCode 内置 `Agent` 工具派生 slice 施工子代理。由于 ZCode 派生的子代理不再持有 `Agent` 工具，切片提示词已将 DSH 的「施工会话立即 spawn 评审」替换为「施工子代理本地 commit 后交还主 Agent 并结束」；主 Agent 收到返回后再用 `Agent` 工具另建独立只读评审子代理，拿到四级报告后调用 `codeup_review_submit` 闭环（`needs_changes` 则派整改子代理修复后重新派评审子代理复审）。评审子代理在自身上下文内完成 standards/spec 两轴检查，施工与评审环节均严禁退化为 `zcode.cjs -p` 外部进程或 `CreateSession` 根会话。`core` / `bot` 变体保持原模板口径不变。

## MCP 工具列表

`codeup_get_account`、`codeup_list_projects`、`codeup_list_work_items`、`codeup_get_work_item`、`codeup_create_work_item`、`codeup_update_work_item`、`codeup_list_workitem_types`、`codeup_get_workitem_fields`、`codeup_get_workitem_workflow`、`codeup_list_work_item_code_relations`、`codeup_link_work_item_code`、`codeup_unlink_work_item_code`、`codeup_get_work_item_repositories`、`codeup_list_repositories`、`codeup_get_repository`、`codeup_list_branches`、`codeup_list_merge_requests`、`codeup_get_merge_request`、`codeup_create_merge_request`、`codeup_open_external`、`codeup_copy_text`、`codeup_list_project_members`，以及任务派发与评审闭环工具：`codeup_render_task_prompt`、`codeup_prepare_task_dispatch`、`codeup_prompt_render`、`codeup_workspace_prepare`、`codeup_review_submit`。

## 环境变量（开发/调试）

插件正式运行时由 ZCode `userConfig` 注入：

- `CODEUP_ACCESS_TOKEN`（必填）
- `CODEUP_ORGANIZATION_ID`（可选）
- `CODEUP_API_BASE_URL`（可选，默认 `https://openapi-rdc.aliyuncs.com`）

也兼容 `YUNXIAO_ACCESS_TOKEN` / `YUNXIAO_TOKEN` / `CODEUP_TOKEN` 与 `YUNXIAO_ORGANIZATION_ID` / `YUNXIAO_ORG_ID`。

任务派发相关可选环境变量：
- `CODEUP_GIT_WORKFLOW_MCP_DIR`：`git-workflow-mcp` 目录（默认 `~/project/git-workflow-mcp`），提供模板真源、状态机、worktree 与评审校验模块。
- `CODEUP_PROJECT_BASE_DIR`：项目与工作区基目录（默认取 `git-workflow-mcp/config.json` 的 `projectBaseDir`，再回落 `~/project`）。
- `AGENT_WORKFLOW_DIR` / `WORKFLOW_STATE_DIR`：显式覆盖派工单、提示词原文（`.prompt.md`）与协调记录目录；未设置时默认写入目标会话项目根目录下的 `.agent-workflows`（默认 `~/agent-home/.agent-workflows`）。未显式设置环境变量时，首次使用会把旧的 `~/project/.agent-workflows` 中同名不存在的 `.json` / `.prompt.md` 非破坏性复制到新目录（不覆盖新文件、不删除旧文件）。

## 开发

以下命令在插件目录 `codeup/` 中执行：

```bash
npm install
npm run build   # 生成 dist/mcp/server.mjs 与 dist/ui/panel.html
npm test        # 单元测试（mock fetch）与 MCP 协议测试
```

发版时需同步更新 `codeup/.zcode-plugin/plugin.json` 与仓库根目录 `marketplace.json` 中的 `version`，并提交 `codeup/dist/`。

- `src/codeup.js`：云效 API 适配层（来自 `dsh-dev-dashboard/src/codeup.js` 的 Codeup 部分并扩展创建/修改/关联/类型/字段/工作流/新建 MR）。
- `src/rich-text.js`、`src/clone-utils.js`：从 `dsh-dev-dashboard` 复用。
- `src/config.js`：配置解析。
- `src/tools.js`：MCP 工具定义与校验（缺失项会一次性列出业务名称与参数名）。
- `src/task-workflow.js`：任务提示词真源加载与渲染、派工单/协调记录写入、worktree 准备与评审报告提交（运行时从 `git-workflow-mcp` 动态加载模块，始终读取最新模板）。
- `src/mcp-server.js`：stdio JSON-RPC 服务端 + UI 资源。
- `src/panel/`：MCP Apps 面板（`@modelcontextprotocol/ext-apps`，由 esbuild 内联到 `dist/ui/panel.html`）。

## 已知限制

- 不能直接把「仓库」作为工作项外部资源关联（API 限制，见上）。
- 工作项列表按参考实现逐项目全量扫描并在本地按用户关系过滤；分页条数达到上限时会提示结果可能不完整。
- 编辑弹窗只展示并允许修改详情中已有值的自定义字段（含计划开始/完成时间），暂不支持给原本无值的自定义字段补写；新建弹窗暂未提供自定义字段编辑（可通过 MCP 工具 `codeup_update_work_item.customFieldValues` 更新）。
- 未实现的 `dsh-dev-dashboard` 能力：多平台账户（GitHub/GitLab/Gitee）、GitHub PR 看板、完整 Dashboard 派工单管理页；插件沙箱无法绕过 ZCode 宿主直接在任意目录新建根会话（新会话派发通过 ZCode 内置 `CreateSession` 工具完成）。
