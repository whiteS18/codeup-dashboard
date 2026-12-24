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
