#!/usr/bin/env node
// Adapter tunggal Claude / Codex / Antigravity -> kebijakan bersama (policy.mjs) + koordinasi tugas (coord.mjs).
// Bukan pengganti sandbox atau otorisasi aplikasi. Argumen: <agen> [event] (event wajib untuk antigravity).
import {execFileSync} from 'node:child_process';
import {appendFileSync, existsSync, readFileSync, writeSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {canonical, within} from './workspace-lock.mjs';
import {createCoord, sessionTaskId, actorSession, withGlobalClaims} from './coord.mjs';
import {classifyShell} from './policy.mjs';

const agent = process.argv[2];
if (!['claude', 'codex', 'antigravity'].includes(agent)) process.exit(0);
const ag = agent === 'antigravity';
const workspace = fileURLToPath(new URL('../../', import.meta.url));
const root = canonical(workspace);
const out = text => writeSync(1, text);
const git = (cwd, ...args) => { try { return execFileSync('git', args, {cwd, encoding: 'utf8', windowsHide: true, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore']}).trim(); } catch { return null; } };

let input;
try {
  let raw = ''; for await (const chunk of process.stdin) raw += chunk;
  input = JSON.parse(raw.replace(/^﻿/, ''));
  if (!input || typeof input !== 'object') throw Error();
} catch { writeSync(2, '[collab-guard] Invalid hook payload.'); process.exit(2); }

// Normalisasi skema asli tiap agen ke satu bentuk.
const call = ag ? (input.toolCall ?? {}) : {};
const n = ag ? {
  event: process.argv[3], session: input.conversationId, tool: call.name, toolId: `${input.conversationId}:${input.stepIdx}`,
  args: call.args ?? {}, cwd: call.args?.Cwd || input.workspacePaths?.[0] || process.cwd(), failed: !!input.error,
} : {
  event: input.hook_event_name, session: input.session_id, tool: input.tool_name, toolId: input.tool_use_id,
  args: input.tool_input ?? {}, cwd: input.tool_input?.workdir ?? input.cwd ?? process.cwd(),
  actor: agent === 'claude' ? input.agent_id : null,
  failed: input.tool_response?.isError === true || Number(input.tool_response?.exit_code ?? 0) !== 0,
};
const SHELL = new Set(['Bash', 'PowerShell', 'exec_command', 'shell', 'local_shell', 'run_command', 'functions.exec_command']);
const AG_WRITE = new Set(['write_to_file', 'replace_file_content', 'multi_replace_file_content', 'write_file', 'edit_file']);
const READ_TOOLS = new Set(['Read', 'Glob', 'Grep', 'view_file', 'read_file', 'list_dir', 'grep_search', 'find_by_name', 'WebSearch', 'WebFetch', 'update_plan', 'search_web', 'update_focus', 'update_steps', 'ask_question', 'enter_plan_mode', 'exit_plan_mode', 'list_plugin_accounts', 'search_marketplace', 'list_resources', 'read_resource']);
const DELEGATE_TOOLS = new Set(['Agent', 'Task', 'invoke_subagent', 'spawn_agent', 'swarm', 'run_workflow', 'define_subagent']);
const command = SHELL.has(n.tool) ? String(n.args.command ?? n.args.cmd ?? n.args.CommandLine ?? '') : null;
const killedTask = ag && !n.failed && n.event === 'PostToolUse' && n.tool === 'manage_task' && n.args.Action === 'kill' && typeof n.args.TaskId === 'string'
  ? n.args.TaskId.match(/^([A-Za-z0-9._:-]+)\/task-(\d+)$/) : null;
const killedToolId = killedTask && killedTask[1] === n.session ? `${n.session}:${killedTask[2]}` : null;

const fileTool = /^(?:apply_patch|Write|Edit|MultiEdit|NotebookEdit|edit_file|write_file|write_to_file|replace_file_content|multi_replace_file_content)$/i.test(n.tool ?? '');
const env = process.env, delegated = env.MSA_DELEGATED === '1', readOnly = env.MSA_MODE === 'read';
// Skip git/state I/O on non-idle Antigravity Stop, non-delegated read-only tools, and non-shell PostTool callbacks.
if (ag && n.event === 'Stop' && input.fullyIdle === false) { out('{"decision":"stop"}'); process.exit(0); }
if (!delegated && n.event === 'PreToolUse' && READ_TOOLS.has(n.tool)) { if (ag) out('{"decision":"allow"}'); process.exit(0); }
if (!delegated && ['PostToolUse', 'PostToolUseFailure', 'PermissionDenied'].includes(n.event) && command === null && !killedToolId && !fileTool) { out('{}'); process.exit(0); }
const taskId = delegated ? env.MSA_TASK_ID : sessionTaskId(agent, actorSession(n.session, n.actor));
const meta = {agent, session: n.session, actor: n.actor, parent: env.MSA_PARENT_ID || null, pid: delegated ? Number(env.MSA_WORKER_PID) || process.ppid : process.ppid};
const top = git(n.cwd, 'rev-parse', '--show-toplevel'), branch = top && git(top, 'branch', '--show-current');
const problem = !top ? 'Cannot verify the Git root.' : canonical(top) !== root ? 'Use the active workspace ' + workspace : !branch ? 'Detached HEAD: ask the user to restore the branch.' : null;
// Satu instance per proses: tiap createCoord menjalankan git rev-parse (hingga 5 dtk).
let coordCache; const coordFor = () => coordCache ??= createCoord(top);
const elapsed = () => Math.round(process.uptime() * 1000);
// Jejak run lambat agar timeout hook berikutnya dapat dikaitkan ke hook ini; audit() tidak pernah melempar.
process.on('exit', () => { const ms = elapsed(); if (ms >= 2000 && coordCache) coordCache.audit('slow', {agent, session: n.session, hook: n.event, tool: n.tool, toolId: n.toolId, ms}); });

const emit = (extra) => out(JSON.stringify({hookSpecificOutput: {hookEventName: n.event, ...extra}}));
const deny = (code, reason) => {
  const text = `[collab-guard:${code}] ${reason}`;
  if (!problem) coordFor().audit('deny', {agent, session: n.session, task: taskId, toolId: n.toolId, code});
  out(ag ? JSON.stringify({decision: 'deny', reason: text}) : JSON.stringify({hookSpecificOutput: {hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: text}}));
  process.exit(0);
};
const removal = command?.trim().match(/^git(?:\.exe)? +worktree +remove +(?:"([^"$`%&|<>;\r\n]+)"|'([^'$\x60%&|<>;\r\n]+)'|([\w./:\\-]+))$/i);
// Worker khusus commit (Haiku/Terra) diberi MSA_COMMIT_WORKER=1 oleh orchestrator; push, amend dan operasi lain tetap ditolak.
const ctx = {allowCommit: !delegated || (env.MSA_COMMIT_WORKER === '1' && env.MSA_MODE !== 'read'), allowPush: !delegated, allowWorktreeRemove: !delegated && !!removal, isSelfScript: s => within(canonical(path.resolve(n.cwd, s)), root + '/.agents')};
const finish = () => process.exit(0);
const needIds = () => { if (typeof n.session !== 'string' || !n.session || typeof n.toolId !== 'string' || !n.toolId || n.toolId.endsWith(':undefined')) deny('MISSING_ID', 'session_id/tool_use_id is necessary before a write.'); };
const alivePid = pid => { if (!Number.isSafeInteger(pid) || pid <= 0) return false; try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

try {
  if (!problem && n.session) {
    const coord = coordFor();
    coord.audit('hook', {agent, session: n.session, hook: n.event, tool: n.tool, toolId: n.toolId, task: taskId, ms: elapsed()});
    if (!n.actor && ['SessionStart', 'PreToolUse'].includes(n.event)) coord.session({session: n.session, agent, worktree: root, delegated});
  }
  if (n.event === 'SessionStart') {
    if (!problem && agent === 'claude' && env.CLAUDE_ENV_FILE && n.session) {
      appendFileSync(env.CLAUDE_ENV_FILE, `\nexport MSA_NATIVE_SESSION_ID='${n.session}'\nexport MSA_NATIVE_AGENT='claude'\n`);
    }
    let provNote = '';
    if (!problem && !delegated) {
      const sum = coordFor().summary(root, taskId);
      const parts = [];
      const fmtT = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
      if (sum.active.length) parts.push(`Active writers: ${sum.active.map(t => `${t.agent}(${t.scopes.length || t.ephemeral.length || 'shell'})`).join(', ')}.`);
      if (sum.recentEdits.length) parts.push(`Recent edits: ${sum.recentEdits.map(e => `${e.rel} (${e.agent} ${fmtT(e.at)})`).join(', ')}.`);
      if (parts.length) provNote = ' ' + parts.join(' ');
    }
    const note = delegated ? `Delegated worker: task=${taskId}, mode=${env.MSA_MODE}, must not delegate again.` : `Shared workspace: OK. Per-task coordination is active; read operations are never blocked.${provNote}`;
    if (ag) out(provNote ? JSON.stringify({injectSteps: [{systemMessage: {systemMessage: `[collab-guard]${provNote}`}}]}) : '{}');
    else emit({additionalContext: `[collab-guard] agent=${agent} session_id=${n.session || '(none)'} workspace=${workspace} branch=${branch || '(not verified)'}\n${problem || note}\nRead AGENTS.md.`});
    finish();
  }
  if (n.event === 'PostToolBatch') {
    // PermissionDenied hanya untuk auto mode; batch juga selesai setelah deny rule/dontAsk.
    if (!problem) for (const call of input.tool_calls ?? []) if (typeof call.tool_use_id === 'string') coordFor().unclaim(taskId, call.tool_use_id);
    out('{}'); finish();
  }
  if (['PostToolUse', 'PostToolUseFailure', 'PermissionDenied'].includes(n.event)) {
    if (!problem) {
      const response = input.toolResponse ?? input.response ?? input.result;
      const completeShell = !ag || n.failed || Number.isInteger(response?.exitCode) || Number.isInteger(response?.exit_code);
      if (killedToolId || (command !== null && completeShell)) coordFor().unclaim(taskId, killedToolId ?? n.toolId);
      if (fileTool) coordFor().finishEdit(taskId, n.toolId, n.event === 'PostToolUse' && !n.failed);
    }
    out('{}'); finish();
  }
  if (['Stop', 'SessionEnd', 'Interrupt', 'SubagentStop'].includes(n.event)) {
    if (n.event === 'SessionEnd' && !problem && !n.actor) coordFor().endSession(agent, n.session);
    if (!delegated && !problem) { const r = coordFor().release(taskId); if (!r.released) coordFor().audit('stop-kept', {task: taskId, children: r.children}); }
    out(ag && n.event === 'Stop' ? '{"decision":"stop"}' : '{}'); finish();
  }
  if (n.event !== 'PreToolUse') finish();

  const allow = () => { if (ag) out('{"decision":"allow"}'); finish(); };
  if ((delegated || n.actor) && DELEGATE_TOOLS.has(n.tool)) deny('NESTED_DELEGATION', 'A delegated worker must not delegate again.');

  if (command !== null) {
    const verdict = classifyShell(command, ctx);
    if ((delegated || n.actor) && (verdict === 'self' || verdict === 'delegate')) deny('NESTED_DELEGATION', 'A worker must not call another agent or change coordination state.');
    if (verdict === 'read' || verdict === 'self') allow();
    if (verdict === 'deny') deny('DESTRUCTIVE_GIT', 'This Git operation changes a branch, history or data. Only the user may run it, after explicit approval.');
    if (verdict === 'delegate' && delegated) deny('NESTED_DELEGATION', 'A delegated worker must not call another agent.');
    if (readOnly) deny('READ_ONLY_WORKER', 'A read-only worker must not run a command that can write.');
    if (problem) deny('WORKSPACE', problem);
    needIds();
    const coord = coordFor();
    if (ctx.allowWorktreeRemove) {
      const target = canonical(path.resolve(n.cwd, removal[1] ?? removal[2] ?? removal[3]));
      const registered = git(top, 'worktree', 'list', '--porcelain', '-z')?.split('\0')
        .some(field => field.startsWith('worktree ') && canonical(field.slice(9)) === target);
      const targetHead = registered && target !== root && git(target, 'rev-parse', '--verify', 'HEAD');
      if (!targetHead || git(top, 'merge-base', targetHead, 'HEAD') !== targetHead)
        deny('UNSAFE_WORKTREE', 'The worktree must be registered, different from the active checkout, and already integrated into HEAD.');
      if (within(target, root) || git(target, 'status', '--porcelain', '--untracked-files=all', '--ignored') !== '')
        deny('UNSAFE_WORKTREE', 'Use a separate worktree that is clean, including ignored files.');
      if (coord.list().some(task => task.worktree === target))
        deny('WORKTREE_IN_USE', 'The worktree still has an active task.');
    }
    await withGlobalClaims(root, taskId, [root], () => coord.claim(taskId, meta, root, ['.'], n.toolId, true));
    allow();
  }

  // Tool penyunting berkas: kumpulkan target dari field terstruktur dan header patch.
  const a = n.args, targets = [];
  for (const t of [a.file_path, a.notebook_path, a.filePath, a.path, a.Path, a.TargetFile, ...(Array.isArray(a.paths) ? a.paths : [])]) if (typeof t === 'string') targets.push(t);
  for (const value of Object.values(a)) if (typeof value === 'string') for (const m of value.matchAll(/^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+?)\s*$/gm)) targets.push(m[1]);
  if (READ_TOOLS.has(n.tool)) allow();
  if (delegated && ag && !AG_WRITE.has(n.tool)) deny('UNCLASSIFIED_WORKER_TOOL', 'A delegated Antigravity worker tool has no verified read-only contract or file scope.');
  if (!targets.length) allow();
  if (ag && !AG_WRITE.has(n.tool)) allow();

  const reminders = new Set(), inside = [];
  for (const target of targets) {
    const abs = canonical(path.resolve(n.cwd, target));
    if (!within(abs, root)) deny('FOREIGN_WORKSPACE', 'Open the target workspace before writing outside MSA: ' + target);
    if (problem) deny('WORKSPACE', problem);
    const rel = abs === root ? '.' : abs.slice(root.length + 1);
    if (rel === '.git' || rel.startsWith('.git/') || rel === '.claude/worktrees' || rel.startsWith('.claude/worktrees/') || rel === '.agents/.runtime' || rel.startsWith('.agents/.runtime/')) deny('PROTECTED_PATH', 'Do not write Git metadata or nested worktrees.');
    if (delegated && /^(\.agents\/|\.claude\/|\.codex\/|\.gitignore$|AGENTS\.md$|CLAUDE\.md$)/.test(rel)) deny('PROTECTED_PATH', 'A delegated worker must not change agent configuration: ' + rel);
    if (/^(?:sw\.js|server\.mjs|PROJECT_STATUS\.md|AGENTS\.md|CLAUDE\.md|package(?:-lock)?\.json|\.gitignore)$|^\.(?:agents|claude|codex)\//i.test(rel)) reminders.add('Shared path: keep local changes and the integration scope that the user requested.');
    inside.push(rel);
  }
  if (inside.length) {
    if (readOnly) deny('READ_ONLY_WORKER', 'A read-only worker must not write files.');
    needIds();
    const scopes = [...new Set(inside)];
    const filePaths = scopes.map(rel => canonical(path.join(root, rel)));
    await withGlobalClaims(root, taskId, filePaths, () => coordFor().claim(taskId, meta, root, scopes, null, false,
      {toolId: fileTool ? n.toolId : null, editPaths: filePaths}));
  }
  if (reminders.size && !ag) emit({additionalContext: '[collab-guard] ' + [...reminders].join(' ')});
  allow();
} catch (error) {
  if (n.event !== 'PreToolUse') { out('{}'); process.exit(0); }
  deny(error.code || 'INTERNAL', error.message); // gagal tertutup untuk tool yang mungkin menulis
}
