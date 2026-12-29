import test from 'node:test'
import assert from 'node:assert/strict'
import {
  NEW_SESSION_PERMISSION_MODE,
  buildNewSessionDispatchMessage,
  buildNewSessionPrompt,
} from '../src/panel/session-dispatch.js'

const prepared = {
  workflowId: 'codeup-EWUX-1',
  promptFile: 'C:\\Users\\scw\\agent-home\\.agent-workflows\\codeup-EWUX-1.prompt.md',
  workspacePath: 'C:\\Users\\scw\\project\\worktrees\\demo\\feat-ewux-1',
  orderFile: 'C:\\Users\\scw\\agent-home\\.agent-workflows\\codeup-EWUX-1.json',
  worktreeBranch: 'feat/ewux-1',
  baseBranch: 'origin/master',
  targetProject: { name: 'agent-home', projectId: 'project-1', sourceServerId: 'local' },
}

test('new session dispatch explicitly passes yolo permission mode to CreateSession', () => {
  const message = buildNewSessionDispatchMessage(prepared, 'agent-home', '测试任务标题', 'magpie/devin/swe-2-1$max')
  assert.equal(NEW_SESSION_PERMISSION_MODE, 'yolo')
  assert.ok(message.includes('mode 传 "yolo"'))
  assert.ok(message.includes('顶层参数，与 project/prompt/model 同级'))
  assert.ok(message.includes('"magpie/devin/swe-2-1$max"'))
  assert.ok(message.includes('"测试任务标题"'))
  assert.ok(message.includes('input.model'))
})

test('new session dispatch keeps mode guidance when target project must be discovered', () => {
  const message = buildNewSessionDispatchMessage({ ...prepared, targetProject: null }, 'agent-home', '测试任务标题')
  assert.ok(message.includes('mode 传 "yolo"'))
  assert.ok(message.includes('先调用 ListProjects'))
  assert.ok(message.includes('mode 参数不支持'))
})

test('new session startup prompt pins title on the first line and points to prompt file', () => {
  const prompt = buildNewSessionPrompt(prepared, '测试任务标题')
  assert.ok(prompt.startsWith('测试任务标题\n'))
  assert.ok(prompt.includes(prepared.promptFile))
  assert.ok(prompt.includes(prepared.workspacePath))
})
