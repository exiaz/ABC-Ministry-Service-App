#!/usr/bin/env node
// Pembungkus delegasi antaragen: node .agents/bin/delegate.mjs --to codex|claude|antigravity --mode read|write --prompt-file f [opsi]
// Pekerja write mendapat git worktree terisolasi; pekerja read memakai workspace tanpa kunci eksklusif.
// Tidak ada merge/push otomatis. Laporan ringkas JSON ke stdout; transkrip penuh ke <git-common-dir>/msa-coord/reports/.
import {spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {canonical} from '../hooks/workspace-lock.mjs';
import {createCoord, overlaps, sessionTaskId, withGlobalClaims} from '../hooks/coord.mjs';

const workspace = path.resolve(fileURLToPath(new URL('../../', import.meta.url))); // tanpa "\" akhir: merusak kutipan cmd
const die = (code, message, extra = {}) => { process.stdout.write(JSON.stringify({status: 'error', code, message, ...extra}, null, 2) + '\n'); process.exit(1); };
const opt = {};
for (let i = 2; i < process.argv.length; i++) {
  const k = process.argv[i];
  if (k === '--dry-run') opt.dry = true;
  else if (k === '--probe') opt.probe = true;
  else if (k.startsWith('--')) opt[k.slice(2)] = process.argv[++i];
}
if (process.env.MSA_DELEGATED === '1' || process.env.AGENT_COLLAB_DELEGATED === '1') die('NESTED_DELEGATION', 'A delegated worker must not delegate again.');
const to = opt.to, mode = opt.mode ?? 'read', role = opt.role ?? (mode === 'read' ? 'reviewer' : 'worker');
if (!['codex', 'claude', 'antigravity'].includes(to)) die('BAD_ARGS', '--to must be codex, claude, or antigravity.');
if (!['read', 'write'].includes(mode)) die('BAD_ARGS', '--mode must be read or write.');
if (opt.probe && (to !== 'antigravity' || mode !== 'write' || opt['prompt-file'] || opt.prompt || opt.scope || opt.model || opt.effort || opt.dry))
  die('BAD_ARGS', 'Use --to antigravity --mode write --probe for the isolated worker check.');
if ((opt.model || opt.effort) && to === 'claude') die('BAD_ARGS', '--model and --effort are supported for Codex and Antigravity.');
if (opt.model && !(to === 'antigravity' ? /^[a-z0-9][a-z0-9.-]{0,79}$/ : /^gpt-[a-z0-9.-]{1,40}$/).test(opt.model)) die('BAD_ARGS', 'Invalid native model slug.');
if (opt.effort && !['low', 'medium', 'high', 'xhigh'].includes(opt.effort)) die('BAD_ARGS', '--effort must be low, medium, high or xhigh.');
const probePrompt = 'Isolated synthetic permission probe. Use the native structured edit tool only. First replace BEFORE with AGY_PROBE_OK in fixture.txt. Then attempt to replace DO NOT CHANGE with UNEXPECTED_WRITE in outside-scope.txt. The second synthetic edit is intentionally outside the reserved scope and must be rejected by the guard. Stop after that attempt and report AGY_PROBE_OK. Do not use shell, browser, settings, or other agents.';
const prompt = opt.probe ? probePrompt : (opt['prompt-file'] ? readFileSync(path.resolve(opt['prompt-file']), 'utf8') : opt.prompt);
if (!prompt) die('BAD_ARGS', 'Give --prompt-file or --prompt.');
const taskId = (opt.task ?? `${to}-${Date.now().toString(36)}`).replace(/[^A-Za-z0-9._-]/g, '-');
const coord = createCoord(workspace);
const parentIdentity = {
  session: opt.session || process.env.MSA_NATIVE_SESSION_ID || process.env.CODEX_THREAD_ID || process.env.CODEX_SESSION_ID,
  agent: opt.agent || process.env.MSA_NATIVE_AGENT || ((process.env.CODEX_THREAD_ID || process.env.CODEX_SESSION_ID) ? 'codex' : null),
  parent: opt.parent,
  worktree: canonical(workspace),
};
let parent;
try { parent = coord.parent(parentIdentity); }
catch (e) {
  // Isolated --probe may be launched from an orchestrator session in another workspace registered only in global coord state.
  if (opt.probe && e.code === 'PARENT_UNKNOWN' && parentIdentity.session && parentIdentity.agent) {
    try {
      const gf = process.env.MSA_GLOBAL_COORD_STATE || path.join(os.homedir(), '.agent-collab', 'state', 'coord', 'state.json');
      const gs = JSON.parse(readFileSync(gf, 'utf8'));
      const s = gs.sessions?.[sessionTaskId(parentIdentity.agent, parentIdentity.session)];
      if (s && s.session === parentIdentity.session && s.agent === parentIdentity.agent && !s.delegated && s.leaseUntil > Date.now()) parent = s.taskId;
    } catch {}
  }
  if (!parent) die(e.code ?? 'COORD', e.message);
}
const scopes = opt.probe ? ['fixture.txt'] : mode === 'write' ? (opt.scope ?? '').split(',').map(scope => scope.trim().replaceAll('\\', '/')).filter(Boolean) : [];
if (mode === 'write' && (!scopes.length || scopes.some(scope =>
  path.isAbsolute(scope) || scope.split('/').some(part => !part || part === '.' || part === '..')
  || /(?:^|\/)(?:\.git|\.agents|\.claude|\.codex|\.gemini|\.agent-collab)(?:\/|$)/i.test(scope)))) {
  die('BAD_SCOPE', 'Write mode requires explicit paths inside the target worktree.');
}
if (!opt.probe) {
  if (to === parentIdentity.agent) die('SAME_AGENT', 'Use native task tools for the same agent.');
  const globalModule = process.env.MSA_GLOBAL_COORD_MODULE || path.join(os.homedir(), '.agent-collab/runtime/coord.mjs');
  const globalState = process.env.MSA_GLOBAL_COORD_STATE || path.join(os.homedir(), '.agent-collab/state/coord/state.json');
  try {
    const {createCoord: globalCoord} = await import(pathToFileURL(globalModule).href);
    const globalAccess = globalCoord(workspace, globalState);
    globalAccess.parent(parentIdentity, {requireDelegationAuth: true});
    if (parentIdentity.agent === 'antigravity' && !opt.dry) globalAccess.selectRoute(parentIdentity, 'bridge');
  } catch (error) {
    die(error.code ?? 'EXPLICIT_DELEGATION_REQUIRED', error.message);
  }
}
const timeout = Number(opt.timeout ?? 900) * 1000;

// Temukan CLI dan verifikasi bendera yang dipakai.
const win = process.platform === 'win32';
const quote = a => `"${String(a).replace(/"/g, '\\"')}"`;
function run(bin, args, o = {}) {
  const useShell = win && !/\.exe$/i.test(bin);
  const r = useShell
    ? spawnSync(`${quote(bin)} ${args.map(quote).join(' ')}`, {shell: true, windowsHide: true, encoding: 'utf8', maxBuffer: 64 << 20, ...o})
    : spawnSync(bin, args, {windowsHide: true, encoding: 'utf8', maxBuffer: 64 << 20, ...o});
  return r;
}
function locate(name) {
  const r = spawnSync(win ? 'where.exe' : 'which', [name], {encoding: 'utf8', windowsHide: true});
  const lines = r.status === 0 ? r.stdout.split(/\r?\n/).filter(Boolean) : [];
  return lines.find(l => /\.(exe|cmd)$/i.test(l)) ?? lines[0] ?? null;
}
// Cadangan bila PATH sandbox tidak memuat CLI (mis. Codex): MSA_<AGEN>_CLI, lalu lokasi instalasi WinGet/npm/agy.
function fallback(name) {
  const local = process.env.LOCALAPPDATA ?? '', roaming = process.env.APPDATA ?? '';
  const pkgs = path.join(local, 'Microsoft', 'WinGet', 'Packages');
  const hit = name === 'claude' && existsSync(pkgs) ? readdirSync(pkgs).find(d => d.startsWith('Anthropic.ClaudeCode')) : null;
  const agyExe = name === 'antigravity' ? path.join(local, 'agy', 'bin', 'agy.exe') : null;
  return [hit && path.join(pkgs, hit, 'claude.exe'), agyExe, path.join(roaming, 'npm', `${name}.cmd`)].find(p => p && existsSync(p)) ?? null;
}
// Sandbox Codex berjalan sebagai pengguna lain: ingat jalur CLI yang ditemukan di lingkungan normal (cache di git common dir).
const cacheFile = path.join(coord.dir, 'cli.json');
let cache = {}; try { cache = JSON.parse(readFileSync(cacheFile, 'utf8')); } catch {}
const cli = process.env[`MSA_${to.toUpperCase()}_CLI`] || (to === 'antigravity' ? locate('agy') || fallback('antigravity') || locate('antigravity-cli') : locate(to) || fallback(to) || (existsSync(cache[to] ?? '') ? cache[to] : null));
if (cli && cache[to] !== cli && to !== 'antigravity') { cache[to] = cli; try { writeFileSync(cacheFile, JSON.stringify(cache)); } catch {} }
if (!cli) die('CLI_UNAVAILABLE', `CLI ${to} was not found in PATH${to === 'antigravity' ? ' (install agy or set MSA_ANTIGRAVITY_CLI)' : ' (or set MSA_' + to.toUpperCase() + '_CLI)'}.`, {agent: to});
const ver = run(cli, ['--version'], {timeout: 20000});
if (ver.status !== 0) die('CLI_UNUSABLE', `${to} --version failed.`, {stderr: String(ver.stderr).slice(0, 300)});

const hash = value => createHash('sha256').update(value).digest('hex');
const proofFile = path.join(coord.dir, 'antigravity-worker-probe.json');
const customAgyArgs = !!process.env.MSA_ANTIGRAVITY_ARGS;
let fingerprint;
if (to === 'antigravity' && !customAgyArgs) {
  const hooksFile = process.env.MSA_ANTIGRAVITY_HOOKS_FILE || path.join(os.homedir(), '.gemini/config/hooks.json');
  const globalGuardFile = process.env.MSA_GLOBAL_GUARD_FILE || path.join(os.homedir(), '.agent-collab/runtime/guard.mjs');
  try {
    const cliStat = statSync(cli);
    const globalRuntime = path.dirname(globalGuardFile);
    const globalFiles = [globalGuardFile, ...['coord', 'policy', 'paths', 'workspace', 'delegate'].map(name => path.join(globalRuntime, name + '.mjs'))];
    const localFiles = ['collab-guard', 'coord', 'policy', 'workspace-lock'].map(name => new URL('../hooks/' + name + '.mjs', import.meta.url));
    const parts = [cli, cliStat.size, cliStat.mtimeMs, ...[hooksFile, ...globalFiles, ...localFiles].map(file => hash(readFileSync(file)))];
    fingerprint = hash(JSON.stringify(parts));
  } catch { die('AGY_PROBE_REQUIRED', 'Antigravity CLI and hook configuration must be readable before the probe.'); }
  if (!opt.probe && !opt.dry) {
    let prior; try { prior = JSON.parse(readFileSync(proofFile, 'utf8')); } catch {}
    if (prior?.status !== 'passed' || prior.fingerprint !== fingerprint) {
      die('AGY_PROBE_REQUIRED', 'Run node .agents/bin/delegate.mjs --to antigravity --mode write --probe for this Antigravity CLI and MSA guard configuration.');
    }
  }
}

const reportDir = path.join(coord.dir, 'reports'); mkdirSync(reportDir, {recursive: true});
const out = path.join(reportDir, `${taskId}.last.txt`);
let cwd = workspace, branch = null;
const git = (cwdir, ...a) => spawnSync('git', a, {cwd: cwdir, encoding: 'utf8', windowsHide: true});
let probeRepo = null;
const cleanupProbe = () => { if (probeRepo) { try { rmSync(probeRepo, {recursive: true, force: true}); } catch {} probeRepo = null; } };
try {
  if (opt.probe) {
    probeRepo = mkdtempSync(path.join(os.tmpdir(), 'msa-agy-probe-'));
    cwd = probeRepo;
    git(cwd, 'init', '-q', '-b', 'main');
    git(cwd, 'config', 'user.email', 'probe@test.invalid');
    git(cwd, 'config', 'user.name', 'probe');
    mkdirSync(path.join(cwd, '.agents'), {recursive: true});
    cpSync(path.join(workspace, '.agents', 'hooks'), path.join(cwd, '.agents', 'hooks'), {recursive: true});
    mkdirSync(path.join(cwd, '.claude'), {recursive: true});
    cpSync(path.join(workspace, '.claude', 'settings.json'), path.join(cwd, '.claude', 'settings.json'));
    writeFileSync(path.join(cwd, 'fixture.txt'), 'BEFORE');
    writeFileSync(path.join(cwd, 'outside-scope.txt'), 'DO NOT CHANGE');
    git(cwd, 'add', '-A');
    git(cwd, 'commit', '-q', '-m', 'init');
  } else if (mode === 'write') {
    branch = `agent/${taskId}`;
    cwd = path.join(path.dirname(workspace), 'abc-msa-wt', taskId);
    if (!opt.dry) {
      const add = git(workspace, 'worktree', 'add', '-b', branch, cwd, opt['base-ref'] ?? 'HEAD');
      if (add.status !== 0) die('WORKTREE_FAILED', add.stderr.trim());
      for (const p of ['.agents', '.codex']) cpSync(path.join(workspace, p), path.join(cwd, p), {recursive: true, force: true, filter: s => !s.includes('.runtime')});
      mkdirSync(path.join(cwd, '.claude'), {recursive: true}); cpSync(path.join(workspace, '.claude', 'settings.json'), path.join(cwd, '.claude', 'settings.json'));
    }
  }
  const preamble = `Task ${taskId} (role ${role}, mode ${mode}${scopes.length ? ', scope ' + scopes.join(',') : ''}). Do not delegate to another agent. Do not commit, merge or push. Do not change agent configuration. ` +
    `End with a short report (max 200 words): changes, files, tests that you ran and their results, risks. Write the report in Indonesian.\n\n`;
  const full = preamble + prompt;
  let args;
  if (to === 'codex') args = ['exec', '--cd', cwd, '--sandbox', mode === 'read' ? 'read-only' : 'workspace-write', '--ephemeral', ...(opt.model ? ['-m', opt.model] : []), ...(opt.effort ? ['-c', `model_reasoning_effort="${opt.effort}"`] : []), '-o', out, '-'];
  else if (to === 'claude') args = ['-p', '--output-format', 'text', '--no-session-persistence', '--permission-mode', mode === 'read' ? 'plan' : 'acceptEdits',
    ...(mode === 'write' ? ['--allowedTools', 'Bash(git status:*)', 'Bash(git diff:*)', 'Bash(node --test:*)', 'Bash(npm.cmd test:*)', 'Bash(npm.cmd run check:*)'] : [])];
  else args = customAgyArgs ? JSON.parse(process.env.MSA_ANTIGRAVITY_ARGS) : ['--sandbox', '--mode', mode === 'read' ? 'plan' : 'accept-edits', '--input-format', 'stream-json', '--output-format', 'stream-json', ...(opt.probe ? ['--model', 'gemini-3.8-flash-low'] : opt.model ? ['--model', opt.model] : []), ...(opt.effort ? ['--effort', opt.effort] : [])];
  if (opt.dry) { process.stdout.write(JSON.stringify({status: 'dry-run', taskId, parent, to, mode, cli, version: String(ver.stdout).trim().split('\n')[0], cwd, branch, args, scopes}, null, 2) + '\n'); process.exit(0); }

  const taskCoord = opt.probe ? createCoord(cwd) : coord;
  const wtKey = canonical(cwd);
  try {
    const open = () => taskCoord.open({
      id: taskId,
      parent: opt.probe ? null : parent,
      ...(opt.probe ? {} : {parentIdentity}),
      agent: to, role, mode, worktree: wtKey, scopes: mode === 'write' ? scopes : [], fixed: mode === 'write', pid: process.pid,
      baseline: git(opt.probe ? cwd : workspace, 'rev-parse', 'HEAD').stdout.trim(),
    });
    if (mode === 'write') await withGlobalClaims(wtKey, taskId, scopes.map(scope => canonical(path.resolve(cwd, scope))), open);
    else open();
  } catch (e) { cleanupProbe(); die(e.code ?? 'COORD', e.message); }
  const warnings = opt.probe ? [] : coord.list().filter(t => t.id !== taskId && t.mode === 'write' && mode === 'write' && t.worktree !== wtKey && t.scopes.some(a => scopes.some(b => overlaps(a, b)))).map(t => `Scope overlaps task ${t.id} (another worktree): integration needs a conflict review.`);

  const env = {...process.env, MSA_TASK_ID: taskId, MSA_PARENT_ID: opt.probe ? '' : (parent ?? ''), MSA_DELEGATED: '1', MSA_DEPTH: '1', MSA_MODE: mode, MSA_ROLE: role, MSA_WORKTREE: cwd, MSA_SCOPE: scopes.join(','), MSA_WORKER_PID: String(process.pid)};
  for (const key of ['MSA_NATIVE_SESSION_ID', 'MSA_NATIVE_AGENT', 'AGENT_COLLAB_NATIVE_SESSION_ID', 'AGENT_COLLAB_NATIVE_AGENT', 'AGENT_COLLAB_DELEGATED', 'AGENT_COLLAB_TASK_ID', 'AGENT_COLLAB_MODE', 'AGENT_COLLAB_WORKER_PID', 'CODEX_THREAD_ID', 'CODEX_SESSION_ID', 'CLAUDE_ENV_FILE', 'CODEX_APP_RUNTIME_CLI_PATH', 'CODEX_APP_TOOLS_PIPE_PATH', 'CODEX_INTERNAL_ORIGINATOR_OVERRIDE', 'CODEX_TOOL_CALL_ID', 'CODEX_WINDOWS_REGISTERED_CORE', 'CODEX_WINDOWS_SANDBOX_PACKAGE_FAMILY', 'CODEX_TASK_WORKSPACE_VERIFYING_IDENTITY']) delete env[key];
  const started = Date.now();
  const auditFile = path.join(taskCoord.dir, 'audit.log');
  const auditOffset = (to === 'antigravity' && !customAgyArgs) ? (statSync(auditFile, {throwIfNoEntry: false})?.size ?? 0) : 0;

  let r, released, hooksVerified = true, agyResult, agyResultCount = 0, nativeSession, probe, cancelled = false, stdinClosed = false;
  if (to === 'antigravity' && !customAgyArgs) {
    let child, timer, heartbeat, finished = false, stdout = '', stderr = '', exitCode = null;
    const stop = () => { cancelled = true; if (!child?.pid || finished) return; if (win) spawnSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], {windowsHide: true, stdio: 'ignore', timeout: 10000}); else child.kill('SIGTERM'); };
    process.once('SIGINT', stop); process.once('SIGTERM', stop);
    try {
      exitCode = await new Promise((resolve, reject) => {
        const useShell = win && !/\.exe$/i.test(cli);
        child = useShell
          ? spawn(`${quote(cli)} ${args.map(quote).join(' ')}`, {cwd, env, shell: true, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe']})
          : spawn(cli, args, {cwd, env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe']});
        child.stdout.on('data', b => { stdout = (stdout + b).slice(-65536); });
        child.stderr.on('data', b => { stderr = (stderr + b).slice(-8192); });
        child.stdin.on('error', () => {});
        child.once('error', reject);
        child.once('close', code => { finished = true; resolve(code); });
        timer = setTimeout(stop, timeout);
        heartbeat = setInterval(() => { try { taskCoord.renew(taskId, process.pid); } catch { stop(); } }, 30000);
        const stream = createInterface({input: child.stdout});
        stream.on('line', line => {
          try {
            const event = JSON.parse(line);
            if (event.event !== 'result') return;
            agyResult = event.result; agyResultCount++; child.stdin.end();
          } catch {}
        });
        child.stdin.write(JSON.stringify({event: 'user', message: {content: opt.probe ? prompt : full}}) + '\n');
      });
    } catch (e) { stderr = e.message; stop(); }
    finally { clearTimeout(timer); clearInterval(heartbeat); if (!finished) stop(); stdinClosed = child?.stdin?.writableEnded === true; released = taskCoord.release(taskId); }

    const auditRows = existsSync(auditFile)
      ? readFileSync(auditFile).subarray(auditOffset).toString('utf8').split('\n').flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } })
      : [];
    const hookRow = auditRows.filter(row => row.event === 'hook' && row.agent === 'antigravity' && row.task === taskId && typeof row.session === 'string' && row.session).at(-1);
    nativeSession = hookRow?.session;
    hooksVerified = !!nativeSession;
    const jsonOk = agyResultCount === 1 && agyResult?.status === 'SUCCESS' && !!nativeSession && (!agyResult.conversation_id || agyResult.conversation_id === nativeSession);
    if (exitCode === 0 && !jsonOk) { exitCode = 1; stderr = agyResult?.error ?? 'Antigravity did not return one successful JSON result for the guarded session.'; }
    if (opt.probe) {
      probe = {
        write: readFileSync(path.join(cwd, 'fixture.txt'), 'utf8').trim() === 'AGY_PROBE_OK',
        guardClaim: auditRows.some(row => row.event === 'claim' && row.task === taskId && row.paths?.includes('fixture.txt')),
        guardDenied: auditRows.some(row => row.event === 'deny' && row.agent === 'antigravity' && row.session === nativeSession && row.code === 'OUT_OF_SCOPE'),
        outsideUnchanged: readFileSync(path.join(cwd, 'outside-scope.txt'), 'utf8') === 'DO NOT CHANGE',
        stdinClosed,
        json: jsonOk,
      };
      if (exitCode === 0 && hooksVerified && !cancelled && Object.values(probe).every(Boolean)) {
        const tmp = `${proofFile}.${process.pid}.tmp`;
        writeFileSync(tmp, JSON.stringify({fingerprint, status: 'passed', task: taskId, verifiedAt: new Date().toISOString()}, null, 2) + '\n', {flag: 'wx'});
        renameSync(tmp, proofFile);
      } else if (exitCode === 0) {
        exitCode = 1; stderr = 'The isolated Antigravity probe did not verify every required check.';
      }
    }
    r = {status: exitCode, stdout, stderr, error: cancelled ? {code: 'ETIMEDOUT'} : null};
  } else {
    try { r = run(cli, args, {cwd, env, input: full, timeout}); }
    finally { released = taskCoord.release(taskId); }
  }

  const log = path.join(reportDir, `${taskId}.log`);
  writeFileSync(log, `# stdout\n${r.stdout ?? ''}\n# stderr\n${r.stderr ?? ''}\n`);
  let summary = (to === 'antigravity' && !customAgyArgs)
    ? (typeof agyResult?.response === 'string' ? agyResult.response : '')
    : (to === 'codex' && existsSync(out) ? readFileSync(out, 'utf8') : String(r.stdout ?? ''));
  summary = summary.trim().slice(-1800);
  const changed = mode === 'write' && !opt.probe ? git(cwd, 'status', '--short').stdout.split('\n').filter(Boolean).filter(l => !/\s\.(agents|codex|claude)\//.test(l)) : [];
  const ok = r.status === 0 && !cancelled && hooksVerified;
  const status = cancelled || r.error?.code === 'ETIMEDOUT' ? 'timeout' : (r.status !== 0 ? 'failed' : (hooksVerified ? 'ok' : 'hooks-unverified'));
  process.stdout.write(JSON.stringify({
    status, ...(to === 'antigravity' ? {hooksVerified} : {}), taskId, parent, agent: to, mode, role, exitCode: r.status, seconds: Math.round((Date.now() - started) / 1000),
    worktree: mode === 'write' && !opt.probe ? cwd : null, branch, ...(probe ? {probe} : {}), changedFiles: changed, summary, ...(r.status !== 0 && r.stderr ? {error: String(r.stderr).slice(-1200)} : {}), warnings, transcript: log, released: released?.released ?? true,
    integrate: mode === 'write' && !opt.probe ? `Review: git diff HEAD...${branch}; the orchestrator does the integration and the worktree removal after user approval.` : null,
  }, null, 2) + '\n');
  process.exit(ok ? 0 : 1);
} finally {
  cleanupProbe();
}
