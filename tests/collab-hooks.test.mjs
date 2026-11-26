// Tes entrypoint hook sungguhan: menyalin .agents/hooks ke repo Git sementara dan menjalankan guard lewat stdin/stdout.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync, execFileSync} from 'node:child_process';
import {cpSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createCoord, canonical, overlaps, sessionTaskId} from '../.agents/hooks/coord.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, '..', '.agents');
const GUARD = process.env.GUARD_FILE || 'collab-guard.mjs';
const repo = mkdtempSync(path.join(tmpdir(), 'msa-hooks-'));
const g = (...a) => execFileSync('git', a, {cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});
g('init', '-q', '-b', 'main'); g('config', 'user.email', 't@test.invalid'); g('config', 'user.name', 'tes');
mkdirSync(path.join(repo, '.agents'), {recursive: true});
cpSync(path.join(src, 'hooks'), path.join(repo, '.agents', 'hooks'), {recursive: true});
writeFileSync(path.join(repo, 'a.txt'), 'a'); writeFileSync(path.join(repo, 'b.txt'), 'b');
g('add', '-A'); g('commit', '-q', '-m', 'init');
test.after(() => rmSync(repo, {recursive: true, force: true}));

let seq = 0;
function hook(agent, payload, {env = {}, event} = {}) {
  const r = spawnSync('node', [path.join(repo, '.agents', 'hooks', GUARD), agent, ...(event ? [event] : [])], {
    cwd: repo, input: JSON.stringify(payload), encoding: 'utf8', env: {...process.env, MSA_TASK_ID: '', MSA_DELEGATED: '', MSA_MODE: '', MSA_GLOBAL_COORD_STATE: path.join(repo, '.git', 'test-global', 'state.json'), ...env}});
  let json = null; try { json = r.stdout ? JSON.parse(r.stdout) : null; } catch {}
  const o = json?.hookSpecificOutput ?? json ?? {};
  return {status: r.status, stderr: r.stderr, out: json, denied: o.permissionDecision === 'deny' || o.decision === 'deny', reason: o.permissionDecisionReason ?? o.reason ?? ''};
}
const pre = (session, tool, input, opts) => { const id = 'tu' + ++seq; return {...hook('claude', {hook_event_name: 'PreToolUse', session_id: session, cwd: repo, tool_name: tool, tool_use_id: id, tool_input: input}, opts), id}; };
const post = (session, id, tool, input) => hook('claude', {hook_event_name: 'PostToolUse', session_id: session, cwd: repo, tool_name: tool, tool_use_id: id, tool_input: input, tool_response: {}});
const sh = (session, command, opts) => pre(session, 'Bash', {command}, opts);
const stop = session => hook('claude', {hook_event_name: 'Stop', session_id: session, cwd: repo});
const file = p => path.join(repo, p);

test('scope comparisons follow platform case rules and keep directory boundaries', () => {
  assert.equal(overlaps('docs/BRIEF.md', 'docs/brief.md'), process.platform === 'win32');
  assert.equal(overlaps('docs/UI', 'docs/ui/brief.md'), process.platform === 'win32');
  assert.equal(overlaps('docs/ui/brief.md', 'docs/UI'), process.platform === 'win32');
  assert.equal(overlaps('docs/ui', 'docs/ui-other/brief.md'), false);
  assert.equal(overlaps('.', 'docs/BRIEF.md'), true);
});

test('Windows fixed scopes accept mixed-case paths without losing conflict protection', {skip: process.platform !== 'win32'}, () => {
  const coord = createCoord(repo), worktree = canonical(repo);
  for (const agent of ['codex', 'claude']) {
    const task = 'case-' + agent, env = {MSA_DELEGATED: '1', MSA_TASK_ID: task, MSA_MODE: 'write'};
    for (const scope of ['docs/UI/BRIEF.md', 'docs/UI']) {
      coord.open({id: task, agent, worktree, scopes: [scope], fixed: true});
      try {
        const edit = target => hook(agent, {hook_event_name: 'PreToolUse', session_id: task, cwd: repo, tool_name: 'apply_patch', tool_use_id: 'case-edit', tool_input: {command: '*** Update File: ' + target}}, {env});
        assert.equal(edit('docs/ui/BRIEF.md').denied, false);
        assert.match(edit('docs/ui-other/BRIEF.md').reason, /OUT_OF_SCOPE/);
        assert.match(edit('docs/ui/BRIEF.md.bak').reason, scope.endsWith('.md') ? /OUT_OF_SCOPE/ : /^$/);
        assert.throws(() => coord.open({id: 'case-conflict', agent: 'other', worktree, scopes: ['docs/ui/brief.md']}), {code: 'SCOPE_CONFLICT'});
        const conflict = pre('case-other', 'Write', {file_path: file('docs/ui/brief.md')});
        assert.equal(conflict.denied, true);
        assert.match(conflict.reason, /SCOPE_CONFLICT/);
      } finally { coord.release(task); stop('case-other'); }
    }
  }
});

test('1. git status/diff/log tetap lolos saat agen lain memegang tugas penulis', () => {
  assert.equal(pre('A1', 'Write', {file_path: file('a.txt')}).denied, false);
  for (const c of ['git status --short', 'git diff', 'git -C . log --oneline -3', 'git branch --show-current', 'git worktree list', 'ls -la | head', 'git diff > /dev/null 2>&1'])
    assert.equal(sh('B1', c).denied, false, c);
  assert.equal(pre('B1', 'Read', {file_path: file('a.txt')}).denied, false);
  assert.equal(pre('B1', 'PowerShell', {command: 'git status'}).denied, false);
  stop('A1');
});

test('2. teks "git reset" dalam prompt/heredoc/kutipan tidak diblokir palsu', () => {
  assert.equal(sh('S2', 'node .agents/hooks/coord.mjs "jangan jalankan git reset --hard atau git push"').denied, false);
  assert.equal(sh('S2', "cat <<'EOF'\nPrompt: git reset --hard && git push --force\nEOF").denied, false);
  assert.equal(sh('S2', 'echo "git commit -m x"').denied, false);
  assert.equal(sh('S2', 'codex exec "tolong jelaskan git reset --hard"').denied, false);
  assert.equal(sh('S2', 'grep -rn "git checkout" docs').denied, false);
  stop('S2');
});

test('3. perintah Git destruktif asli ditolak (termasuk dibungkus)', () => {
  for (const c of ['git reset --hard', 'git push --force origin main', 'git push --force-with-lease', 'git push -uf origin main', 'git push --delete origin main', 'git push --del origin main', 'git push --mirror', 'git push --prune', 'git push origin :main', 'git push origin +main:main', 'git commit --amend -m x', 'git commit --amen -m x', 'git commit -m x && git push -f', 'echo hi && git clean -fd', 'bash -c "git checkout ."', 'powershell -Command "git rebase main"', 'git branch -D x', 'git worktree remove x', 'git stash', 'FOO=1 git merge x', 'git status; git push -f'])
    assert.equal(sh('D3', c).denied, true, c);
  assert.equal(pre('D3', 'PowerShell', {command: 'git reset --hard'}).denied, true);
});

test('8. penulisan ke berkas logis yang sama dicegah, berkas lain boleh', () => {
  assert.equal(pre('W1', 'Write', {file_path: file('a.txt')}).denied, false);
  const r = pre('W2', 'Edit', {file_path: file('a.txt')});
  assert.equal(r.denied, true); assert.match(r.reason, /SCOPE_CONFLICT/);
  assert.equal(pre('W2', 'Edit', {file_path: file('b.txt')}).denied, false);
  stop('W1'); stop('W2');
  assert.equal(pre('W3', 'Write', {file_path: file('a.txt')}).denied, false); // lepas setelah Stop
  stop('W3');
});

test('planner commits and pushes released worker output, keeps reservations and denies worker Git', () => {
  const coord = createCoord(repo), worktree = canonical(repo);
  const remote = file('remote.git');
  g('init', '--bare', '-q', remote);
  for (const agent of ['claude', 'codex', 'antigravity']) {
    const session = 'commit-planner-' + agent, worker = 'commit-worker-' + agent;
    coord.session({session, agent, worktree});
    const parent = coord.parent({session, agent, worktree});
    coord.open({id: worker, parent, parentIdentity: {session, agent, worktree}, agent, worktree, scopes: ['a.txt'], fixed: true});
    const command = 'git commit -m worker-output && git push remote.git main', tool_use_id = 'commit-' + agent;
    const payload = agent === 'antigravity'
      ? {conversationId: session, stepIdx: 1, workspacePaths: [repo], toolCall: {name: 'run_command', args: {CommandLine: command}}}
      : {hook_event_name: 'PreToolUse', session_id: session, cwd: repo, tool_name: 'Bash', tool_use_id, tool_input: {command}};
    const opts = agent === 'antigravity' ? {event: 'PreToolUse'} : {};
    assert.match(hook(agent, payload, opts).reason, /SCOPE_CONFLICT/);
    const env = {MSA_DELEGATED: '1', MSA_TASK_ID: worker, MSA_MODE: 'write', MSA_WORKER_PID: String(process.pid)};
    assert.match(hook(agent, payload, {...opts, env}).reason, /DESTRUCTIVE_GIT/);
    writeFileSync(file('a.txt'), agent + '\n');
    coord.release(worker);
    assert.equal(hook(agent, payload, opts).denied, false);
    assert.equal(pre('commit-other', 'Write', {file_path: file('b.txt')}).denied, true);
    g('add', '--', 'a.txt'); g('commit', '-q', '-m', 'worker-output');
    assert.equal(g('show', 'HEAD:a.txt').trim(), agent);
    g('push', remote, 'main');
    assert.equal(g('--git-dir', remote, 'show', 'main:a.txt').trim(), agent);
    if (agent === 'antigravity') hook(agent, {...payload, toolResponse: {exitCode: 0}}, {event: 'PostToolUse'});
    else hook(agent, {...payload, hook_event_name: 'PostToolUse'});
    assert.equal(pre('commit-other', 'Write', {file_path: file('b.txt')}).denied, false);
    stop('commit-other');
    if (agent === 'antigravity') hook(agent, payload, {event: 'Stop'});
    else hook(agent, {...payload, hook_event_name: 'Stop'});
  }
});

test('orchestrator grant lets a peer session work concurrently on disjoint scopes', () => {
  const coord = createCoord(repo), worktree = canonical(repo);
  const peer = sessionTaskId('claude', 'grant-peer');
  coord.session({session: 'grant-orch', agent: 'claude', worktree});
  const identity = {session: 'grant-orch', agent: 'claude', worktree};
  assert.equal(pre('grant-peer', 'Write', {file_path: file('a.txt')}).denied, false);
  assert.match(sh('grant-orch', 'node build.mjs').reason, /SCOPE_CONFLICT/); // tanpa grant: shell orchestrator bentrok
  stop('grant-peer');
  assert.throws(() => coord.grant({identity, id: peer, worktree, scopes: ['.']}), {code: 'GRANT_SCOPE'});
  assert.throws(() => coord.grant({identity: {...identity, session: 'tidak-terdaftar'}, id: peer, worktree, scopes: ['a.txt']}), {code: 'PARENT_UNKNOWN'});
  assert.throws(() => coord.grant({identity, id: sessionTaskId('claude', 'grant-orch'), worktree, scopes: ['a.txt']}), {code: 'GRANT_SELF'});
  coord.grant({identity, id: peer, worktree, scopes: ['a.txt']});
  assert.equal(sh('grant-orch', 'node build.mjs').denied, false);        // shell orchestrator tidak lagi bentrok
  assert.equal(sh('grant-peer', 'node peer.mjs').denied, false);         // shell peer tidak mengklaim worktree
  assert.equal(pre('grant-peer', 'Write', {file_path: file('a.txt')}).denied, false);
  assert.match(pre('grant-peer', 'Write', {file_path: file('b.txt')}).reason, /OUT_OF_SCOPE/);
  assert.match(pre('grant-orch', 'Write', {file_path: file('a.txt')}).reason, /SCOPE_CONFLICT/); // scope peer tetap eksklusif
  assert.equal(pre('grant-orch', 'Write', {file_path: file('b.txt')}).denied, false);
  stop('grant-peer'); stop('grant-orch');
  assert.equal(coord.get(peer).peer, true);                              // grant bertahan setelah Stop
  coord.revoke(peer); coord.release(peer);
  assert.equal(pre('grant-peer', 'Write', {file_path: file('b.txt')}).denied, false);
  stop('grant-peer');
});

test('grant "next" is adopted automatically by the next new session and expires if unused', () => {
  const coord = createCoord(repo), worktree = canonical(repo);
  coord.session({session: 'next-orch', agent: 'claude', worktree});
  const identity = {session: 'next-orch', agent: 'claude', worktree};
  assert.deepEqual(coord.grant({identity, id: 'next', worktree, scopes: ['a.txt'], agent: 'claude'}), {pending: true, scopes: ['a.txt']});
  assert.throws(() => coord.grant({identity, id: 'next', worktree, scopes: ['a.txt']}), {code: 'SCOPE_CONFLICT'}); // pending tidak boleh beririsan
  assert.equal(pre('next-worker', 'Write', {file_path: file('a.txt')}).denied, false); // tanpa meminta izin
  assert.match(pre('next-worker', 'Write', {file_path: file('b.txt')}).reason, /OUT_OF_SCOPE/);
  assert.equal(sh('next-other', 'node x.mjs').denied, false); // shell sesi lain tidak bentrok
  assert.equal(coord.get(sessionTaskId('claude', 'next-worker')).peer, true);
  stop('next-worker'); stop('next-other');
  coord.revoke(sessionTaskId('claude', 'next-worker')); coord.release(sessionTaskId('claude', 'next-worker'));
  coord.grant({identity, id: 'next', worktree, scopes: ['b.txt']});
  const s = JSON.parse(readFileSync(path.join(repo, '.git', 'msa-coord', 'state.json'), 'utf8'));
  s.pending.forEach(p => { p.until = Date.now() - 1; }); writeFileSync(path.join(repo, '.git', 'msa-coord', 'state.json'), JSON.stringify(s));
  assert.equal(pre('late-worker', 'Write', {file_path: file('a.txt')}).denied, false); // pending kedaluwarsa: sesi biasa
  assert.equal(coord.get(sessionTaskId('claude', 'late-worker')).peer, undefined);
  stop('late-worker');
});

test('ordinary planner push forms use reservations; workers cannot push', () => {
  for (const command of ['git push', 'git -C . push origin main', 'git push -u origin HEAD', 'git push --dry-run origin main:main', 'git status; git push', 'powershell -Command "git push origin main"']) {
    const r = sh('push-planner', command);
    assert.equal(r.denied, false, command);
    assert.match(sh('push-other', 'git push origin main').reason, /SCOPE_CONFLICT/);
    post('push-planner', r.id, 'Bash', {command});
    for (const mode of ['read', 'write']) assert.match(sh('push-worker', command, {env: {MSA_DELEGATED: '1', MSA_TASK_ID: 'push-worker', MSA_MODE: mode}}).reason, /DESTRUCTIVE_GIT/);
  }
  stop('push-planner'); stop('push-other');
});

test('planner removes only a clean, integrated, unclaimed linked worktree', () => {
  const target = mkdtempSync(path.join(tmpdir(), 'msa-remove-fixture-'));
  const command = 'git worktree remove "' + target.replaceAll('\\', '/') + '"';
  const coord = createCoord(repo);
  try {
    g('worktree', 'add', '-q', '--detach', target, 'HEAD');
    assert.match(sh('remove-planner', command, {env: {MSA_DELEGATED: '1'}}).reason, /DESTRUCTIVE_GIT/);
    assert.match(sh('remove-planner', command.replace('remove ', 'remove --force ')).reason, /DESTRUCTIVE_GIT/);
    writeFileSync(path.join(target, 'dirty.txt'), 'keep');
    assert.match(sh('remove-planner', command).reason, /UNSAFE_WORKTREE/);
    rmSync(path.join(target, 'dirty.txt'));
    coord.open({id: 'remove-blocker', agent: 'test', worktree: canonical(target), mode: 'read'});
    assert.match(sh('remove-planner', command).reason, /WORKTREE_IN_USE/);
    coord.release('remove-blocker');
    const permitted = sh('remove-planner', command);
    assert.equal(permitted.denied, false, permitted.reason);
    g('worktree', 'remove', target);
    post('remove-planner', permitted.id, 'Bash', {command});
    assert.equal(existsSync(target), false);
  } finally {
    coord.release('remove-blocker');
    stop('remove-planner');
    if (existsSync(target)) g('worktree', 'remove', '--force', target);
  }
});

test('8b. shell penulis tak dikenal memegang klaim hanya selama tool berjalan', () => {
  const r = sh('X1', 'npm install'); assert.equal(r.denied, false);
  assert.equal(pre('X2', 'Write', {file_path: file('b.txt')}).denied, true);
  post('X1', r.id, 'Bash', {command: 'npm install'});
  assert.equal(pre('X2', 'Write', {file_path: file('b.txt')}).denied, false);
  stop('X1'); stop('X2');
});

test('10. crash pekerja tidak memblokir selamanya (lease habis + pid mati)', () => {
  assert.equal(pre('Z1', 'Write', {file_path: file('a.txt')}).denied, false);
  assert.equal(pre('N1', 'Write', {file_path: file('a.txt')}).denied, true); // pemilik masih hidup
  const stateFile = path.join(repo, '.git', 'msa-coord', 'state.json');
  const s = JSON.parse(readFileSync(stateFile, 'utf8'));
  for (const t of Object.values(s.tasks)) { t.leaseUntil = Date.now() - 1000; t.pid = 2 ** 22 - 1; }
  writeFileSync(stateFile, JSON.stringify(s));
  assert.equal(pre('N1', 'Write', {file_path: file('a.txt')}).denied, false);
  stop('N1');
});

test('operator recovery refuses live/mismatched owners and children, recovers dead owner before lease expiry', () => {
  const coord = createCoord(repo), worktree = canonical(repo), pid = 2 ** 22 - 1;
  const cli = (...args) => spawnSync(process.execPath, [file('.agents/hooks/coord.mjs'), ...args], {cwd: repo, encoding: 'utf8'});
  coord.open({id: 'recover-live', agent: 'test', worktree, scopes: ['a.txt']});
  assert.throws(() => coord.recover('recover-live', process.pid), {code: 'OWNER_ALIVE'});
  coord.release('recover-live');
  coord.open({id: 'recover-dead', agent: 'test', worktree, scopes: ['a.txt'], pid});
  assert.throws(() => coord.recover('recover-dead', process.pid), {code: 'PID_MISMATCH'});
  const stateFile = path.join(repo, '.git', 'msa-coord', 'state.json');
  const state = JSON.parse(readFileSync(stateFile, 'utf8'));
  state.tasks['recover-child'] = {...state.tasks['recover-dead'], id: 'recover-child', parent: 'recover-dead', pid: process.pid, scopes: []};
  writeFileSync(stateFile, JSON.stringify(state));
  assert.throws(() => coord.recover('recover-dead', pid), {code: 'ACTIVE_CHILDREN'});
  coord.release('recover-child');
  assert.equal(cli('recover', 'recover-dead', String(pid)).status, 1);
  assert.ok(coord.get('recover-dead'));
  const recovered = cli('recover', 'recover-dead', String(pid), '--confirm-no-writers');
  assert.equal(recovered.status, 0, recovered.stderr);
  assert.equal(JSON.parse(recovered.stdout).released, true);
  assert.equal(coord.get('recover-dead'), null);
  assert.equal(pre('recover-next', 'Write', {file_path: file('a.txt')}).denied, false);
  stop('recover-next');
});

test('11. delegasi bersarang dan pekerja read-only ditolak', () => {
  const env = {MSA_DELEGATED: '1', MSA_TASK_ID: 'child-r', MSA_MODE: 'read'};
  assert.equal(sh('C1', 'codex exec "x"', {env}).denied, true);
  assert.equal(pre('C1', 'Agent', {prompt: 'x'}, {env}).denied, true);
  assert.equal(sh('C1', 'git status', {env}).denied, false);
  assert.equal(pre('C1', 'Write', {file_path: file('a.txt')}, {env}).denied, true);
  assert.equal(sh('C1', 'npm install', {env}).denied, true);
});

test('adapter Codex: apply_patch dan Antigravity: run_command/write_to_file', () => {
  const patch = '*** Begin Patch\n*** Update File: a.txt\n@@\n-a\n+z\n*** End Patch';
  assert.equal(hook('codex', {hook_event_name: 'PreToolUse', session_id: 'CX', cwd: repo, tool_name: 'apply_patch', tool_use_id: 'cx1', tool_input: {command: patch}}).denied, false);
  assert.equal(pre('CL', 'Write', {file_path: file('a.txt')}).denied, true);
  const ag = (name, args, i, session = 'AG1') => hook('antigravity', {toolCall: {name, args}, stepIdx: i, conversationId: session, workspacePaths: [repo]}, {event: 'PreToolUse'});
  assert.deepEqual(ag('run_command', {CommandLine: 'git status', Cwd: repo}, 1).out, {decision: 'allow'});
  assert.equal(ag('run_command', {CommandLine: 'git reset --hard', Cwd: repo}, 2).denied, true);
  assert.equal(ag('write_to_file', {TargetFile: file('a.txt'), CodeContent: 'x'}, 3).denied, true); // dimiliki Codex
  assert.equal(ag('write_to_file', {TargetFile: file('b.txt'), CodeContent: 'x'}, 4).denied, false);
  assert.equal(ag('view_file', {AbsolutePath: file('a.txt')}, 5).denied, false);
  assert.deepEqual(hook('antigravity', {conversationId: 'AG1', stepIdx: 6, toolCall: {name: 'run_command', args: {}}, toolResponse: {exitCode: 0}}, {event: 'PostToolUse'}).out, {});
});

test('protected path dan root bukan Git', () => {
  assert.equal(pre('P1', 'Write', {file_path: file('.git/config')}).denied, true);
  const bad = hook('claude', {hook_event_name: 'PreToolUse', session_id: 'P2', cwd: tmpdir(), tool_name: 'Bash', tool_use_id: 'p', tool_input: {command: 'npm install'}});
  assert.equal(bad.denied, true);
  const ok = hook('claude', {hook_event_name: 'PreToolUse', session_id: 'P2', cwd: tmpdir(), tool_name: 'Bash', tool_use_id: 'p', tool_input: {command: 'ls'}});
  assert.equal(ok.denied, false);
});

test('penulisan tanpa session_id/tool_use_id ditolak (gagal tertutup); baca tetap lolos', () => {
  const bare = (tool_input, tool_name = 'Write') => hook('claude', {hook_event_name: 'PreToolUse', cwd: repo, tool_name, tool_input});
  assert.equal(bare({file_path: file('a.txt')}).denied, true);
  assert.equal(bare({command: 'npm install'}, 'Bash').denied, true);
  assert.equal(bare({command: 'git status'}, 'Bash').denied, false);
});

test('adapter Antigravity modern: write_file/edit_file, fast-path, dan Stop fullyIdle', () => {
  hook('codex', {hook_event_name: 'Stop', session_id: 'CX', cwd: repo});
  hook('antigravity', {conversationId: 'AG1', workspacePaths: [repo], fullyIdle: true}, {event: 'Stop'});
  const ag = (name, args, i, session = 'AG-MOD') => hook('antigravity', {toolCall: {name, args}, stepIdx: i, conversationId: session, workspacePaths: [repo]}, {event: 'PreToolUse'});
  const stateFile = path.join(repo, '.git', 'msa-coord', 'state.json');
  try {
    assert.equal(ag('write_file', {Path: file('a.txt'), Content: 'x'}, 1).denied, false);
    assert.equal(pre('AG-CONFLICT', 'Write', {file_path: file('a.txt')}).denied, true);
    assert.equal(pre('AG-CONFLICT', 'Write', {file_path: file('b.txt')}).denied, false);
    stop('AG-CONFLICT');
    const before = readFileSync(stateFile, 'utf8');
    for (const tool of ['read_file', 'exit_plan_mode', 'update_focus']) {
      assert.deepEqual(ag(tool, {Path: file('a.txt')}, 2, 'AG-FAST').out, {decision: 'allow'}, tool);
    }
    assert.deepEqual(hook('antigravity', {conversationId: 'AG-FAST', stepIdx: 3, toolCall: {name: 'edit_file', args: {Path: file('a.txt')}}}, {event: 'PostToolUse'}).out, {});
    assert.equal(readFileSync(stateFile, 'utf8'), before);
    assert.equal(ag('edit_file', {Path: file('b.txt'), Target: 'b', Replacement: 'z'}, 4, 'AG-EDIT').denied, false);
    assert.equal(pre('AG-OTHER', 'Write', {file_path: file('b.txt')}).denied, true);
    assert.deepEqual(hook('antigravity', {conversationId: 'AG-EDIT', workspacePaths: [repo], fullyIdle: false}, {event: 'Stop'}).out, {decision: 'stop'});
    assert.equal(pre('AG-OTHER', 'Write', {file_path: file('b.txt')}).denied, true);
    assert.deepEqual(hook('antigravity', {conversationId: 'AG-EDIT', workspacePaths: [repo], fullyIdle: true}, {event: 'Stop'}).out, {decision: 'stop'});
    assert.equal(pre('AG-OTHER', 'Write', {file_path: file('b.txt')}).denied, false);
  } finally {
    stop('AG-CONFLICT'); stop('AG-OTHER');
    hook('antigravity', {conversationId: 'AG-MOD', workspacePaths: [repo], fullyIdle: true}, {event: 'Stop'});
    hook('antigravity', {conversationId: 'AG-EDIT', workspacePaths: [repo], fullyIdle: true}, {event: 'Stop'});
  }
});

test('Antigravity manage_task kill melepaskan klaim shell hanya untuk sesi yang cocok', () => {
  const ag = (event, stepIdx, tool, args, session = 'AG-KILL') => hook('antigravity', {conversationId: session, workspacePaths: [repo], stepIdx, toolCall: {name: tool, args}}, {event});
  try {
    assert.equal(ag('PreToolUse', 42, 'run_command', {CommandLine: 'npm test'}).denied, false);
    assert.equal(pre('KILL-OTHER', 'Write', {file_path: file('a.txt')}).denied, true);
    assert.equal(ag('PostToolUse', 43, 'manage_task', {Action: 'kill', TaskId: 'OTHER/task-42'}).status, 0);
    assert.equal(pre('KILL-OTHER', 'Write', {file_path: file('a.txt')}).denied, true);
    assert.equal(ag('PostToolUse', 44, 'manage_task', {Action: 'kill', TaskId: 'AG-KILL/task-42'}).status, 0);
    assert.equal(pre('KILL-OTHER', 'Write', {file_path: file('a.txt')}).denied, false);
  } finally {
    hook('antigravity', {conversationId: 'AG-KILL', workspacePaths: [repo], fullyIdle: true}, {event: 'Stop'});
    stop('KILL-OTHER');
  }
});

test('pekerja Antigravity terdelegasi menolak swarm/run_workflow/define_subagent/agy.exe', () => {
  const env = {MSA_DELEGATED: '1', MSA_TASK_ID: 'child-ag', MSA_MODE: 'write'};
  for (const tool of ['swarm', 'run_workflow', 'define_subagent']) {
    const res = hook('antigravity', {conversationId: 'AG-DEL', stepIdx: 1, workspacePaths: [repo], toolCall: {name: tool, args: {}}}, {event: 'PreToolUse', env});
    assert.equal(res.denied, true, tool);
    assert.match(res.reason, /NESTED_DELEGATION/);
  }
  const cli = hook('antigravity', {conversationId: 'AG-DEL', stepIdx: 2, workspacePaths: [repo], toolCall: {name: 'run_command', args: {CommandLine: 'agy.exe --mode plan'}}}, {event: 'PreToolUse', env});
  assert.equal(cli.denied, true);
  assert.match(cli.reason, /NESTED_DELEGATION/);
});

test('mutex recovery serial membersihkan mutex pemilik mati secara atomik', () => {
  const coord = createCoord(repo);
  const mutexDir = path.join(coord.dir, 'mutex'), recoveryDir = path.join(coord.dir, 'mutex-recovery');
  mkdirSync(mutexDir, {recursive: true});
  writeFileSync(path.join(mutexDir, 'owner'), String(2 ** 22 - 1));
  try {
    assert.ok(Array.isArray(coord.list()));
    assert.equal(existsSync(mutexDir), false);
    assert.equal(existsSync(recoveryDir), false);
  } finally {
    rmSync(mutexDir, {recursive: true, force: true});
    rmSync(recoveryDir, {recursive: true, force: true});
  }
});

test('konflik lintas workspace memeriksa state global dan tool Antigravity tak dikenal ditolak saat delegasi', () => {
  const globalState = path.join(repo, '.git', 'test-global', 'state.json');
  mkdirSync(path.dirname(globalState), {recursive: true});
  const aAbs = canonical(file('a.txt'));
  writeFileSync(globalState, JSON.stringify({version: 2, tasks: {'global-live': {id: 'global-live', agent: 'claude', worktree: canonical(path.join(repo, '..', 'other-ws')), scopes: [aAbs], ephemeral: {}, pid: process.pid, leaseUntil: Date.now() + 600000}}}));
  try {
    const blocked = pre('CROSS-A', 'Write', {file_path: file('a.txt')}, {env: {MSA_GLOBAL_COORD_STATE: globalState}});
    assert.equal(blocked.denied, true);
    assert.match(blocked.reason, /SCOPE_CONFLICT/);
    assert.equal(pre('CROSS-B', 'Write', {file_path: file('b.txt')}, {env: {MSA_GLOBAL_COORD_STATE: globalState}}).denied, false);
    stop('CROSS-B');
    writeFileSync(globalState, JSON.stringify({version: 2, tasks: {'global-dead': {id: 'global-dead', agent: 'claude', worktree: canonical(path.join(repo, '..', 'other-ws')), scopes: [aAbs], ephemeral: {}, pid: 2 ** 22 - 1, leaseUntil: Date.now() - 1}}}));
    assert.equal(pre('CROSS-A', 'Write', {file_path: file('a.txt')}, {env: {MSA_GLOBAL_COORD_STATE: globalState}}).denied, false);
    stop('CROSS-A');
    const delEnv = {MSA_DELEGATED: '1', MSA_TASK_ID: 'child-ag-unclass', MSA_MODE: 'write'};
    const unclass = hook('antigravity', {conversationId: 'AG-UNCLASS', stepIdx: 1, workspacePaths: [repo], toolCall: {name: 'call_mcp_tool', args: {ServerName: 'x'}}}, {event: 'PreToolUse', env: delEnv});
    assert.equal(unclass.denied, true);
    assert.match(unclass.reason, /UNCLASSIFIED_WORKER_TOOL/);
    assert.deepEqual(hook('antigravity', {conversationId: 'AG-UNCLASS', stepIdx: 2, workspacePaths: [repo], toolCall: {name: 'read_file', args: {Path: file('a.txt')}}}, {event: 'PreToolUse', env: delEnv}).out, {decision: 'allow'});
  } finally {
    stop('CROSS-A'); stop('CROSS-B');
    rmSync(globalState, {force: true});
  }
});

test('Antigravity async callback and failed task cancellation preserve the MSA reservation', () => {
  const call = (event, stepIdx, name, args, rest = {}) => hook('antigravity', {
    conversationId: 'MSA-ASYNC', workspacePaths: [repo], stepIdx, toolCall: {name, args}, ...rest,
  }, {event});
  const command = {CommandLine: 'node fixture.mjs', Cwd: repo, WaitMsBeforeAsync: 100};
  try {
    assert.equal(call('PreToolUse', 41, 'run_command', command).denied, false);
    call('PostToolUse', 41, 'run_command', command);
    assert.equal(pre('MSA-ASYNC-OTHER', 'Write', {file_path: file('a.txt')}).denied, true);
    call('PostToolUse', 42, 'manage_task', {Action: 'kill', TaskId: 'MSA-ASYNC/task-41'}, {error: 'Cancellation failed'});
    assert.equal(pre('MSA-ASYNC-OTHER', 'Write', {file_path: file('a.txt')}).denied, true);
    call('Stop', 43, undefined, {}, {fullyIdle: true});
    assert.equal(pre('MSA-ASYNC-OTHER', 'Write', {file_path: file('a.txt')}).denied, false);
  } finally { call('Stop', 44, undefined, {}, {fullyIdle: true}); stop('MSA-ASYNC-OTHER'); }
});
