export const NEW_SESSION_PERMISSION_MODE = 'yolo'

export function buildNewSessionPrompt(prepared, sessionTitle) {
  return [
    sessionTitle,
    '',
    '【Codeup 工作台任务派发】你是上述任务的独立执行会话。请立即用 Read 工具完整读取任务提示词原文文件：',
    prepared.promptFile,
    '该文件是唯一任务真源（含「v3 运行边界与派工约束」、完整任务正文与执行流程）。读取后严格按原文要求立即开工，不要反问或等待确认。',
    `- 工作目录：${prepared.workspacePath}`,
    `- 派工单：${prepared.workflowId}（${prepared.orderFile}）`,
    `- 任务分支 / 基线分支：${prepared.worktreeBranch || '（主仓当前分支）'} / ${prepared.baseBranch}`,
    '要求：所有代码读写、git 命令与测试都在上述工作目录下执行（用绝对路径或 git -C <工作目录>）。本消息仅作启动引导，具体约束与流程以原文文件内容为准。',
  ].join('\n')
}

export function buildNewSessionDispatchMessage(prepared, fallbackProjectName = 'agent-home', workItemTitle = '', modelParam = '') {
  const project = prepared.targetProject
  const projectName = project?.name || fallbackProjectName || 'agent-home'
  const sessionTitle = String(workItemTitle || '').replace(/\s+/g, ' ').trim() || prepared.workflowId || 'Codeup 任务'
  const projectParamJson = JSON.stringify({
    kind: 'app',
    projectId: project?.projectId || '',
    sourceServerId: project?.sourceServerId || 'local',
  })
  const newSessionPrompt = buildNewSessionPrompt(prepared, sessionTitle)
  const modelParamLine = modelParam
    ? `   - model 传以下字符串值（原样传入 input.model，含 $ 思考等级后缀）：${JSON.stringify(modelParam)}`
    : '   - model 参数省略不传（使用宿主配置的默认模型）'
  const modeParamLine = `   - mode 传 ${JSON.stringify(NEW_SESSION_PERMISSION_MODE)}（顶层参数，与 project/prompt/model 同级；新会话使用 Full access 模式，避免默认 build 模式对插件工具/命令触发权限审批导致面板工具调用超时）`

  const step1ProjectAndArgs = project
    ? [
      '1. 调用内置 CreateSession 工具（无需先调 ListProjects，也无需 Read 提示词文件），参数如下：',
      `   - project 原样传：${projectParamJson}`,
      `   - prompt 原样传以下字符串值（首行是任务标题，勿增删改写）：${JSON.stringify(newSessionPrompt)}`,
      modelParamLine,
      modeParamLine,
    ]
    : [
      `1. 确保目标 ZCode 项目 ${projectName} 存在并取得 project 引用：先调用 ListProjects（query 传 "${projectName}"）优先选 title === "${projectName}" 的项；若没有，调用名称以 codeup_ensure_session_project 结尾的 MCP 工具（参数 { "projectName": "${projectName}" }）注册后取其 project（或 { kind: "app", projectId: 返回值.projectId, sourceServerId: "local" }）。然后用该 project 和下面的 prompt 调用内置 CreateSession：`,
      `   - prompt 原样传以下字符串值（首行是任务标题，勿增删改写）：${JSON.stringify(newSessionPrompt)}`,
      modelParamLine,
      modeParamLine,
    ]

  return [
    '【Codeup 工作台派发指令】当前会话仅作「启动中转」，本任务必须由新建会话执行。请只做下面几步工具调用，严禁在当前会话读取提示词全文、分析任务需求或修改任何文件：',
    '',
    `- 派工单 ID：${prepared.workflowId}`,
    `- 会话标题（即云效任务标题）：${sessionTitle}`,
    `- 新会话模型：${modelParam || '宿主默认（不传 model）'}`,
    `- 新会话权限模式：${NEW_SESSION_PERMISSION_MODE}（Full access，显式传入 CreateSession.mode，避免默认 build 模式弹权限审批导致面板超时）`,
    `- 提示词原文文件：${prepared.promptFile}（当前会话不要 Read，新会话启动后会自行读取）`,
    `- 任务施工 worktree：${prepared.workspacePath}`,
    `- 目标 ZCode 项目：${projectName}`,
    '',
    '执行步骤：',
    '0. 工具准备：CreateSession、RenameSession 与 OpenSession 默认属于 deferred 工具（不在直接工具列表里）。若你的直接工具列表中没有它们，先调用 LocalToolSearch（query 传 "select:CreateSession,RenameSession,OpenSession"）加载，再通过 DeferredToolCall（形如 { name: "CreateSession", input: { ... } }）调用。不要因为直接工具列表里看不到这些工具就认为环境不支持。',
    ...step1ProjectAndArgs,
    '2. CreateSession 返回后，从其结果 session.sessionId（形如 sess_...）取新会话 ID，先调用 RenameSession 把新会话标题设为云效任务标题（input 原样传）：',
    `   ${JSON.stringify({ sessionId: '替换为第1步返回的sessionId', title: sessionTitle })}（注意把 sessionId 值替换为真实 ID，不要照抄占位文字）`,
    '   若 RenameSession 调用失败，不要重试超过一次，继续下一步 OpenSession（prompt 首行已包含标题，默认命名通常也已正确）。',
    '3. 调用 OpenSession（input 传 { "sessionId": "该sessionId" }）在界面中打开该新会话。',
    `4. 用一句话向用户汇报新会话 sessionId、会话标题（${sessionTitle}）、目标 ZCode 项目（${projectName}）和派工单 ID，然后停止。`,
    '',
    '注意事项（重要）：',
    '- CreateSession 需要等待新会话运行时冷启动并接纳首条输入，可能耗时 10~60 秒才返回；等待期间界面仍停留在当前会话、而新会话已在后台启动，均属正常现象。请耐心等待返回，严禁因等待或超时盲目重复调用 CreateSession。',
    `- 若 CreateSession 报目标项目不存在或 project 无效，再调用 ListProjects（query 传 "${projectName}"）核对，或调用 codeup_ensure_session_project 后重试一次；若 OpenSession 未生效，汇报时附上 sessionId 方便手动打开。`,
    '- 若 CreateSession 报 model 或思考等级（$后缀）不被识别/不匹配，调用 ListModels 核对当前合法模型 id 与 reasoningLevels，将该模型修正为最接近的合法组合后重试一次；仍失败则如实报告，不要静默换成无关模型。',
    '- 若 CreateSession 报 mode 参数不支持（旧版宿主），去掉 mode 重试一次并提醒用户：新会话默认 build 模式可能要求人工批准插件工具调用。',
    '- 严禁降级在当前会话执行任务：即使 CreateSession 调用失败或当前环境确实不支持 CreateSession，也只能向用户如实报告原因并停止，绝不允许自己 Read 提示词原文后在当前会话施工。',
  ].join('\n')
}
