---
name: codeup-workbench
description: 使用云效 Codeup 工作台工具查询、创建和修改云效工作项（需求/任务/缺陷），查询工作项关联的代码库，并通过分支、提交或合并请求建立工作项与仓库的关联；也可浏览代码库与合并请求。当用户提到云效、Codeup、工作项、关联仓库、合并请求或需要把工作项与代码库关联时使用。
---

# 云效 Codeup 工作台

本插件通过 MCP 工具访问云效（Aliyun Yunxiao）ProjEx 与 Codeup API，并在 ZCode 侧边栏提供「云效 Codeup 工作台」面板。访问令牌由 ZCode 插件配置提供（设置 → 插件 → 云效 Codeup 工作台 → 云效访问令牌），不要把令牌写进文件、命令或回复里。

## 能力与工具

- `codeup_get_account`：查看当前用户、可访问组织与配置状态。
- `codeup_list_projects`：查询项目，获取 `spaceId`。
- `codeup_list_workitem_types` / `codeup_get_workitem_fields` / `codeup_get_workitem_workflow`：查询工作项类型、字段配置与状态列表。
- `codeup_list_work_items`：按项目、范围（`related` 与我有关=我负责或我参与并集，默认 / `all` 项目内全部工作项，不限负责人/参与人 / `assigned` 我负责 / `participant` 我参与）与关键词查询工作项。
- `codeup_get_work_item`：读取工作项详情。
- `codeup_create_work_item`：创建工作项；可同时传入 `codeRelations` 在创建后追加代码关联。
- `codeup_update_work_item`：修改标题、描述、状态、负责人、优先级、自定义字段；可同时追加或解除代码关联。
- `codeup_list_work_item_code_relations` / `codeup_link_work_item_code` / `codeup_unlink_work_item_code`：查询、追加、解除工作项的代码资源关联。
- `codeup_get_work_item_repositories`：按代码关联与自定义字段反查工作项关联的代码库。
- `codeup_list_repositories` / `codeup_get_repository` / `codeup_list_branches`：查询代码库、克隆地址与已有分支列表（关联分支前先查分支，不要猜分支名）。
- `codeup_list_merge_requests` / `codeup_get_merge_request` / `codeup_create_merge_request`：查询与创建合并请求；创建时可用 `workItemIds` 关联工作项。
- `codeup_open_external`：在系统默认浏览器中打开云效链接（仅允许 devops.aliyun.com / codeup.aliyun.com），避免被 ZCode 内置浏览器接管。
- `codeup_copy_text`：把文本写入系统剪贴板（用于面板复制克隆地址、工作项地址或提示词）。
- `codeup_list_project_members`：查询项目成员（userId / userName / 角色），新建或编辑工作项时用于选择负责人、参与人和抄送人。
- `codeup_render_task_prompt`：只读预览 v3 任务提示词（`git-workflow-mcp` 真源 + 运行边界块 + 安全门禁），不写盘。
- `codeup_prepare_task_dispatch`：准备关联仓库的 worktree、在目标项目 `.agent-workflows`（默认 `agent-home/.agent-workflows`）写入派工单与 `.prompt.md` 提示词文件并返回最终提示词；默认确保目标会话项目（`sessionProjectName`，默认 `agent-home`）目录与 ZCode 项目已存在并在返回的 `targetProject` 中给出；不会自动发送消息。
- `codeup_prompt_render`：对应 `git-workflow-mcp` 的 `prompt_render`，渲染并保存派工单提示词（支持 `mode: "integration"` 派发切片子任务）。
- `codeup_workspace_prepare`：对应 `git-workflow-mcp` 的 `workspace_prepare`，按仓库准备 worktree 并返回 `workspacePath`。
- `codeup_review_submit`：对应 `git-workflow-mcp` 的 `review_submit`，验收四级评审报告并流转派工单状态。
- `codeup_ensure_session_project`：确保目标目录（默认 `~/agent-home`）与同名 ZCode 项目存在（不存在则自动创建并注册），返回可直接传给 `CreateSession` 的 `project` 引用；无需云效 token。
- `codeup_list_session_models`：读取本机 ZCode 模型配置，返回可用于新建会话的已启用模型及各自的 `reasoningLevels` / `defaultReasoningLevel`（供 `CreateSession` 的 `model` 参数使用，格式 `modelId$level`）；无需云效 token。

## 任务派发提示词中的工具映射

当用户发来由工作台生成的任务提示词（带「v3 运行边界与派工约束」块，或要求按 Matt Pocock Skills 流程处理云效任务）时，按下面映射调用本插件工具：

1. **云效状态流转**：提示词中的「云效 MCP 的 `update_work_item`」用本插件 `codeup_update_work_item`（`workitemId` 用工作项 `id`，不是编号；`status` 传状态 ID，先用 `codeup_get_workitem_workflow` 查项目工作流中「开发中」对应的 ID）。工作项详情可用 `codeup_get_work_item` 拉取最新版本核对。若工具不可用，按提示词降级条款汇报待人工操作清单。
2. **评审提交**：提示词要求调用 `git-workflow-mcp` 的 `review_submit` 时，使用本插件 `codeup_review_submit`（`workflowId` 取对应任务/切片派工单 ID，`reportText` 传完整评审报告原文），不要退化为让人工手动粘贴。若派工单仍是「研发中/待派发」，工具会自动先流转到「待质量评审」再做校验。报告被退回（`accepted: false` 或 `invalidated`）时先修正报告或重新只读评审。
3. **子代理/集成模式工具与评审拓扑（ZCode 强制规则）**：提示词中提到的 `git-workflow-mcp` `workspace_prepare` / `prompt_render` 一律分别用本插件 `codeup_workspace_prepare` / `codeup_prompt_render`（后者传 `workitemId`、`integrationRole: "slice"`、`sliceId`、`sliceBranch`、`featureSlug` 以及 `workspace_prepare` 返回的 `workspacePath`），不要改用外部 `git-workflow-mcp` MCP 同名工具（避免派工单目录不一致导致 `review_submit` 找不到派工单）。评审子代理的派生统一用 ZCode 内置 `Agent` 工具，**严禁**用 `zcode.cjs -p`（或任何 CLI/外部进程）代替，也**严禁**用 `CreateSession` 根会话代替评审子代理：
   - **integration 主任务（parent）主 Agent**：对每个 frontier 切片，先用 `codeup_workspace_prepare` + `codeup_prompt_render` 准备切片 worktree 与提示词，再用 `Agent` 工具派生 slice 施工子代理。施工子代理只做编码实现与本地 commit（**不跑单切片测试、不做单切片评审**），完工后把改动摘要、文件清单、`workflowId`、`sliceId`、分支与当前 HEAD **直接返回主 Agent** 并结束。主 Agent 收到返回后，只要已获内部 merge 授权，直接在 integration worktree 串行合入该 slice 并推进下一批 frontier（中途不逐片跑测试、不逐片派评审）。待**全部切片都合入 integration 分支后**，由主 Agent 在 integration worktree **统一执行**完整测试/构建验证与 Spec 追溯核查，再用 `Agent` 工具另建**唯一一个**全新只读评审子代理对整条 `integration branch` 执行评审，拿到四级报告后由**主 Agent** 对**主任务派工单**调用 `codeup_review_submit`。若结论为 `needs_changes`（派工单转「整改中」），主 Agent 在 integration worktree 统一整改、重跑测试并本地 commit 后，重新派新的评审子代理复审并再次 `codeup_review_submit`，直至 `pass`；评审期间禁止改动 integration 分支。
   - **slice 施工子代理**：只做编码实现（可按需编写单测代码）与本地 commit，**不在 slice 阶段跑测试/构建验证、不派评审子代理、不调用 `codeup_review_submit` 或 `zcode.cjs -p`**；完工后汇报「切片实现已完成，待合入 integration 统一测试与评审」及上述交接信息给主 Agent 并结束本轮。
   - **评审子代理**：只读评审，不 commit/push/merge、不写报告文件、不调用 `codeup_review_submit`；因平台不再给子代理 `Agent` 工具，standards 与 spec 两轴检查在当前上下文内自行依次完成，不得再派生子代理。
4. **工作目录纪律**：所有代码读写、git 命令、测试都在提示词边界块的「工作目录」下执行（用绝对路径或 `git -C <工作目录>`），不要写到当前会话默认目录或其他仓库里。若收到以「【Codeup 工作台派发指令】」开头、要求做「启动中转」的消息：当前会话**只做 CreateSession / RenameSession / OpenSession 中转**（若直接工具列表没有它们，用 `LocalToolSearch` 搜 `select:CreateSession,RenameSession,OpenSession` 加载后经 `DeferredToolCall` 调用），按消息给定的 `project` 与短启动 `prompt` 原样传给 `CreateSession`，拿到 `sessionId` 后依次调用 `RenameSession`（把标题设为消息给定的云效任务标题）和 `OpenSession`，最后一句话汇报。`CreateSession` 冷启动可能需 10~60 秒返回，耐心等待、不要重复创建。**严禁在当前会话 Read 提示词全文代替新会话施工，严禁任何“在旧会话兜底执行”的做法；CreateSession 失败时只报告原因并停止。**

## 关键约束：工作项如何关联仓库

云效 v5 接口的限制（已实测确认）：

1. `CreateWorkitem` / `UpdateWorkitem` **没有**仓库关联字段，字段配置也没有仓库类型，因此创建或修改工作项时无法直接写入仓库关联。
2. `CreateWorkitemExtRelationRecord`（工作项关联外部资源）只支持 `codeupBranch`、`codeupCommit`、`codeupMergeRequest`、`ChangeRequest`；传入 `codeupRepository` 会返回 400（`category=codeupRepository is not supported by v5 ext relation API`）。
3. 创建合并请求 `CreateChangeRequest` 支持 `workItemIds`（逗号分隔字符串），但 `UpdateChangeRequest` 不支持修改它。

因此实现工作项与仓库关联时：

- 通过 `codeup_link_work_item_code` 或 `codeup_update_work_item` 的 `codeRelations`（数组，可一次传多条，支持跨多个仓库），给工作项关联**该仓库下的分支 / 提交 / 合并请求**（必须提供 `projectId` 及 `branchName` / `commitSha` / `mergeRequestId`）。这会在云效工作项的关联代码中生效，并可通过 `codeup_get_work_item_repositories` 反查到仓库。
- 若项目配置了名称包含「仓库 / 代码库」的自定义文本字段，可把仓库 URL 写入 `customFieldValues`（`codeup_get_workitem_fields` 查看字段 ID）；这只是文本记录，不是结构化仓库关联。
- 新建合并请求时传入 `workItemIds`，可将工作项关联到该合并请求及其所属代码库。
- 向用户说明上述限制，不要声称可以直接把仓库作为工作项的外部资源关联。

## 典型流程

### 查看我的工作项
1. 调用 `codeup_get_account` 确认配置与组织。
2. 调用 `codeup_list_work_items`（`scope: "related"`，可选 `projectId` / `keyword`）。
3. 需要详情时调用 `codeup_get_work_item`，需要关联仓库时调用 `codeup_get_work_item_repositories`。

### 创建工作项并关联到仓库
1. `codeup_list_projects` 取 `spaceId`。
2. `codeup_list_workitem_types`（指定 `spaceId` 与 `category`：`Req` / `Task` / `Bug`）取 `workitemTypeId`。
3. 先确认代码库：`codeup_list_repositories` 取 `projectId`，再向用户确认要关联的分支名、提交 SHA 或合并请求局部 ID。
4. 调用 `codeup_create_work_item`，传 `spaceId`、`workitemTypeId`、`subject`、`description` 与 `codeRelations`（例如 `[{ "category": "codeupBranch", "projectId": "...", "branchName": "feat/xxx" }]`）。
5. 若返回 `relationErrors`，逐条说明失败原因，不要隐瞒工作项已创建的事实。

### 修改工作项并关联/解除代码资源
1. 调用 `codeup_get_work_item` 获取当前状态，必要时用 `codeup_get_workitem_workflow` 获取状态 ID。
2. 调用 `codeup_update_work_item`，在 `fields` 中传要修改的字段；同时可在 `codeRelations` 追加关联，或用 `removeRelationIds`（先由 `codeup_list_work_item_code_relations` 获取）解除关联。

### 校验提示
缺少必填项时工具会一次列出全部缺失项（业务名称 + 参数名），请把完整缺失列表告诉用户并引导补齐，不要只说“参数不足”或“请重试”。
