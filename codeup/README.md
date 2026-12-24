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

- **工作项**：按项目/范围（与我有关=我负责或我参与并集、全部工作项）/类型/关键词查询；查看详情、自定义字段（含负责人、参与人、抄送）、关联代码资源（展示代码库名称与分支/提交/合并请求，可直接打开）；新建工作项；编辑标题/描述/状态/负责人/参与人/抄送（人员字段支持输入过滤并下拉选择项目成员），并可直接解除或追加代码关联；关联/解除分支、提交、合并请求（分支名从代码库分支下拉列表选择，关联代码支持一次添加多条并关联多个仓库）；新建工作项时也可附带多条代码关联；详情页提供「开始任务 / 继续任务」（把带工作项信息与关联仓库的提示词发送到当前 ZCode 对话）、「在云效中打开」、「复制地址」。
- **打开链接**：云效工作项、代码库、合并请求及关联代码的「在云效中打开」统一通过 `codeup_open_external` 工具调用系统默认浏览器打开（不走 ZCode 内置浏览器）。
- **代码库**：搜索、分页、查看详情与 HTTP/SSH 克隆地址、复制地址、跳转云效、查看该仓库合并请求。
- **合并请求**：按状态/关键词查询、分页、查看详情（分支、评审人、描述）、跳转云效、新建合并请求（支持 `workItemIds` 关联工作项）。

## MCP 工具列表

`codeup_get_account`、`codeup_list_projects`、`codeup_list_work_items`、`codeup_get_work_item`、`codeup_create_work_item`、`codeup_update_work_item`、`codeup_list_workitem_types`、`codeup_get_workitem_fields`、`codeup_get_workitem_workflow`、`codeup_list_work_item_code_relations`、`codeup_link_work_item_code`、`codeup_unlink_work_item_code`、`codeup_get_work_item_repositories`、`codeup_list_repositories`、`codeup_get_repository`、`codeup_list_branches`、`codeup_list_merge_requests`、`codeup_get_merge_request`、`codeup_create_merge_request`、`codeup_open_external`、`codeup_copy_text`、`codeup_list_project_members`。

## 环境变量（开发/调试）

插件正式运行时由 ZCode `userConfig` 注入：

- `CODEUP_ACCESS_TOKEN`（必填）
- `CODEUP_ORGANIZATION_ID`（可选）
- `CODEUP_API_BASE_URL`（可选，默认 `https://openapi-rdc.aliyuncs.com`）

也兼容 `YUNXIAO_ACCESS_TOKEN` / `YUNXIAO_TOKEN` / `CODEUP_TOKEN` 与 `YUNXIAO_ORGANIZATION_ID` / `YUNXIAO_ORG_ID`。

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
- `src/mcp-server.js`：stdio JSON-RPC 服务端 + UI 资源。
- `src/panel/`：MCP Apps 面板（`@modelcontextprotocol/ext-apps`，由 esbuild 内联到 `dist/ui/panel.html`）。

## 已知限制

- 不能直接把「仓库」作为工作项外部资源关联（API 限制，见上）。
- 工作项列表按参考实现逐项目全量扫描并在本地按用户关系过滤；分页条数达到上限时会提示结果可能不完整。
- 面板尚未提供自定义字段的可视化编辑（MCP 工具与编辑描述/状态/负责人已支持；自定义字段可通过 `codeup_update_work_item.customFieldValues` 更新）。
- 未实现的 `dsh-dev-dashboard` 能力：多平台账户（GitHub/GitLab/Gitee）、本地克隆与工作区/派工单/提示词编排、评审交接。
