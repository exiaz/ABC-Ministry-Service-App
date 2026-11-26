// Koordinasi berbasis tugas (task) dengan klaim lingkup per worktree. State di git common dir (dibagi semua worktree).
// Transaksi: mutex mkdir atomik + tulis temp lalu rename. Kedaluwarsa hanya jika lease habis DAN pid mati.
import {execFileSync} from 'node:child_process';
import {appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {createHash, randomUUID} from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {canonical, within} from './workspace-lock.mjs';

export const LEASE_MS = 10 * 60 * 1000;
const EDIT_TTL_MS = 24 * 3600 * 1000;
const SESSION_EDIT_TTL_MS = 6 * 3600 * 1000;
const alive = pid => { if (!Number.isSafeInteger(pid) || pid <= 0) return false; try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
export class CoordError extends Error { constructor(code, message) { super(message); this.code = code; } }
export const actorSession = (session, actor) => actor && session ? session + ':agent:' + actor : session;
export const sessionTaskId = (agent, session) => `${agent}-${createHash('sha256').update(String(session)).digest('hex').slice(0, 10)}`;

export function commonDir(cwd) {
  const out = execFileSync('git', ['rev-parse', '--git-common-dir'], {cwd, encoding: 'utf8', windowsHide: true, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore']}).trim();
  return path.resolve(cwd, out);
}

// Dua lingkup bertabrakan bila salah satunya awalan path yang lain ('.' = seluruh worktree).
const scopeContains = (scope, target) => {
  // Samakan aturan huruf dengan canonical(), termasuk scope lama yang sudah tersimpan.
  if (process.platform === 'win32') { scope = scope.toLowerCase(); target = target.toLowerCase(); }
  return scope === '.' || within(target, scope);
};
export const overlaps = (a, b) => scopeContains(a, b) || scopeContains(b, a);

function recordEdits(state, worktree, agent, session, taskId, paths) {
  if (!worktree || !paths.length) return;
  state.recentEdits ??= {};
  const list = Array.isArray(state.recentEdits[worktree]) ? state.recentEdits[worktree] : [];
  const nowIso = new Date().toISOString();
  const next = new Map(paths.map(p => [p, null]));
  for (const p of paths) {
    const rel = within(p, worktree) && p !== worktree ? p.slice(worktree.length + 1) : p;
    next.set(p, {path: p, rel, agent, session: session ?? null, task: taskId, at: nowIso});
  }
  const prior = list.filter(e => !next.has(e.path)).sort((a, b) => b.at.localeCompare(a.at));
  state.recentEdits[worktree] = [...next.values(), ...prior].slice(0, 15);
}

function fingerprint(file) {
  try {
    const info = statSync(file);
    if (!info.isFile()) return 'unknown';
    if (info.size > 4 * 1024 * 1024) return 'unknown'; // shortcut: use the audit claim for large files until streaming verification is needed.
    return createHash('sha256').update(readFileSync(file)).digest('hex');
  } catch (error) { return error.code === 'ENOENT' ? null : 'unknown'; }
}

export function createCoord(cwd) {
  const dir = path.join(commonDir(cwd), 'msa-coord'), stateFile = path.join(dir, 'state.json'), mutex = path.join(dir, 'mutex'), recovery = path.join(dir, 'mutex-recovery'), auditFile = path.join(dir, 'audit.log');
  mkdirSync(dir, {recursive: true});
  const audit = (event, data) => { try { appendFileSync(auditFile, JSON.stringify({t: new Date().toISOString(), event, ...data}) + '\n'); } catch {} };
  function lock() {
    for (let i = 0; i < 150; i++) {
      try { mkdirSync(mutex); writeFileSync(path.join(mutex, 'owner'), String(process.pid)); return; }
      catch (e) {
        if (e.code !== 'EEXIST') throw e;
        let owner = NaN; try { owner = Number(readFileSync(path.join(mutex, 'owner'), 'utf8')); } catch {}
        if (Number.isSafeInteger(owner) && owner > 0 && !alive(owner)) {
          try { mkdirSync(recovery); } catch (re) { if (re.code !== 'EEXIST') throw re; sleep(20); continue; }
          try {
            let current = NaN; try { current = Number(readFileSync(path.join(mutex, 'owner'), 'utf8')); } catch {}
            // Serialize reapers and re-read ownership: never delete a newly acquired mutex.
            if (current === owner && !alive(current)) rmSync(mutex, {recursive: true, force: true});
          } finally { rmSync(recovery, {recursive: true, force: true}); }
          continue;
        } // jangan ambil mutex yang pemiliknya belum diketahui
        sleep(20);
      }
    }
    throw new CoordError('MUTEX_BUSY', 'Coordination state is in use; try again.');
  }
  function tx(run) {
    lock();
    try {
      let state = {version: 2, tasks: {}};
      if (existsSync(stateFile)) { state = JSON.parse(readFileSync(stateFile, 'utf8')); if (state.version !== 2) throw new CoordError('STATE_VERSION', 'Coordination state is not compatible.'); }
      state.sessions ??= {}; state.grants ??= {}; state.pending ??= []; state.recentEdits ??= {};
      reap(state);
      const result = run(state), tmp = path.join(dir, randomUUID() + '.tmp');
      writeFileSync(tmp, JSON.stringify(state)); renameSync(tmp, stateFile);
      return result;
    } finally { rmSync(mutex, {recursive: true, force: true}); }
  }
  function reap(state) {
    const now = Date.now();
    state.pending = state.pending.filter(p => p.until > now);
    for (const [id, g] of Object.entries(state.grants)) if (g.until < now) { delete state.grants[id]; audit('grant-expired', {task: id}); }
    for (const [id, t] of Object.entries(state.tasks)) if (t.leaseUntil < now && !alive(t.pid) && !children(state, id).length && !state.grants[id]) { delete state.tasks[id]; audit('reaped', {task: id}); }
    if (state.recentEdits && typeof state.recentEdits === 'object') {
      for (const [wt, items] of Object.entries(state.recentEdits)) {
        const fresh = (Array.isArray(items) ? items : []).filter(e => e?.at && (now - Date.parse(e.at)) <= EDIT_TTL_MS);
        if (!fresh.length) delete state.recentEdits[wt];
        else state.recentEdits[wt] = fresh.slice(0, 15);
      }
    }
  }
  const children = (state, id) => Object.values(state.tasks).filter(t => t.parent === id);
  const conflict = (state, id, worktree, scopes, shell = false) => {
    for (const t of Object.values(state.tasks)) {
      // shell=true: shell tak dikenal tidak bentrok dengan peer ber-grant orchestrator (lingkup peer tetap dijaga untuk tool penyunting).
      if (t.id === id || t.worktree !== worktree || (shell && t.peer)) continue;
      const mine = [...t.scopes, ...Object.values(t.ephemeral).flat()];
      for (const s of scopes) { const hit = mine.find(m => overlaps(m, s)); if (hit) return {task: t.id, scope: hit, wanted: s}; }
    }
    return null;
  };
  const applyGrant = (t, g) => { t.fixed = true; t.peer = true; t.scopes = [...new Set([...t.scopes, ...g.scopes])]; };
  const makeGrant = (state, id, agent, worktree, scopes, by, hours) => {
    const g = state.grants[id] = {scopes, by, worktree, until: Date.now() + hours * 3600e3};
    const t = state.tasks[id] ??= {id, parent: null, agent, role: 'implicit', mode: 'write', worktree, scopes: [], ephemeral: {}, fixed: false, baseline: null, pid: 0, leaseUntil: 0, created: new Date().toISOString()};
    applyGrant(t, g); t.leaseUntil = g.until; audit('grant', {task: id, by, scopes});
    return t;
  };
  const touch = (t, pid) => { t.leaseUntil = Date.now() + LEASE_MS; if (pid) t.pid = pid; };
  const authorizeParent = (state, identity) => {
    const {session, agent, parent, worktree} = identity ?? {};
    if (!session || !agent) throw new CoordError('PARENT_IDENTITY', 'The native session identity of the caller is required.');
    const s = state.sessions[sessionTaskId(agent, session)];
    if (!s || s.session !== session || s.agent !== agent) throw new CoordError('PARENT_UNKNOWN', 'The parent session is not registered by the native hook.');
    if (s.leaseUntil <= Date.now()) throw new CoordError('PARENT_EXPIRED', 'The parent session has expired; run the tool through an active native session.');
    if (s.delegated || s.worktree !== worktree) throw new CoordError('PARENT_UNAUTHORIZED', 'This session is not authorized to delegate from that workspace.');
    if (parent != null && parent !== s.session && parent !== s.taskId) throw new CoordError('PARENT_MISMATCH', '--parent does not match the native session of the caller.');
    return s.taskId;
  };
  return {
    dir,
    audit,
    session({session, agent, worktree, delegated = false}) {
      if (typeof session !== 'string' || !/^[A-Za-z0-9._:-]+$/.test(session)) throw new CoordError('MISSING_ID', 'The native session_id is not valid.');
      return tx(state => {
        const taskId = sessionTaskId(agent, session), fresh = !state.sessions[taskId];
        state.sessions[taskId] = {session, taskId, agent, worktree, delegated, leaseUntil: Date.now() + LEASE_MS};
        // Sesi baru mengambil grant "berikutnya" dari orchestrator secara otomatis (tanpa worker meminta izin).
        const k = fresh && !delegated ? state.pending.findIndex(p => p.worktree === worktree && (!p.agent || p.agent === agent)) : -1;
        if (k >= 0) { const [p] = state.pending.splice(k, 1); makeGrant(state, taskId, agent, worktree, p.scopes, p.by, p.hours); }
        return state.sessions[taskId];
      });
    },
    endSession(agent, session) { return tx(state => { const id = sessionTaskId(agent, session); delete state.sessions[id]; delete state.grants[id]; }); },
    // Orchestrator (sesi native non-terdelegasi) mengizinkan sesi peer bekerja bersamaan pada scope eksplisit yang tidak beririsan.
    // id === 'next': grant menunggu sesi native baru berikutnya (agent opsional) dan diambil otomatis saat sesi itu mulai (maks 15 menit).
    grant({identity, id, worktree, scopes, hours = 12, agent = null}) {
      return tx(state => {
        const by = authorizeParent(state, identity);
        if (id === by) throw new CoordError('GRANT_SELF', 'The orchestrator must not give a grant to its own session.');
        if (!scopes.length || scopes.includes('.')) throw new CoordError('GRANT_SCOPE', 'A grant needs explicit paths, not the whole worktree.');
        const all = [...new Set([...(state.tasks[id]?.scopes ?? []), ...scopes])], c = conflict(state, id, worktree, all);
        if (c) throw new CoordError('SCOPE_CONFLICT', `Scope ${c.wanted} conflicts with task ${c.task} (${c.scope}).`);
        const pend = state.pending.find(p => p.worktree === worktree && p.scopes.some(s => scopes.some(x => overlaps(s, x))));
        if (pend) throw new CoordError('SCOPE_CONFLICT', `Scope conflicts with a pending grant (${pend.scopes.join(', ')}).`);
        if (id === 'next') { state.pending.push({scopes, agent, by, hours, worktree, until: Date.now() + 15 * 60e3}); audit('grant-pending', {by, scopes, agent}); return {pending: true, scopes}; }
        return makeGrant(state, id, id.split('-')[0], worktree, all, by, hours);
      });
    },
    revoke(id) { return tx(state => { delete state.grants[id]; const t = state.tasks[id]; if (t) t.fixed = t.peer = false; audit('revoke', {task: id}); return {revoked: true}; }); },
    parent(identity) { return tx(state => authorizeParent(state, identity)); },
    // Operator memeriksa tool/proses turunan dahulu; PID induk mati tidak membuktikan anak OS sudah selesai.
    recover(id, expectedPid) {
      return tx(state => {
        const t = state.tasks[id];
        if (!t) throw new CoordError('TASK_MISSING', `Task ${id} does not exist; read the latest status.`);
        if (!Number.isSafeInteger(expectedPid) || expectedPid <= 0 || t.pid !== expectedPid) throw new CoordError('PID_MISMATCH', 'The PID does not match the operator snapshot.');
        try { process.kill(t.pid, 0); throw new CoordError('OWNER_ALIVE', 'The owner process is still alive; recovery is rejected.'); }
        catch (error) { if (error.code !== 'ESRCH') throw error; }
        if (children(state, id).length) throw new CoordError('ACTIVE_CHILDREN', 'The task still has child tasks; recovery is rejected.');
        delete state.tasks[id]; audit('operator-recover', {task: id, pid: expectedPid});
        return {released: true, task: id};
      });
    },
    // Buka tugas eksplisit (dipakai wrapper delegasi). fixed=true: penulisan dibatasi pada scopes.
    open({id, parent = null, parentIdentity, agent, role = 'worker', mode = 'write', worktree, scopes = [], pid = process.pid, baseline = null, fixed = false}) {
      return tx(state => {
        if (parent !== null && authorizeParent(state, parentIdentity) !== parent) throw new CoordError('PARENT_MISMATCH', 'The owner of the parent task does not match.');
        if (parent === id) throw new CoordError('PARENT_MISMATCH', 'The child task ID must be different from the parent task ID.');
        if (state.tasks[id]) throw new CoordError('TASK_EXISTS', `Task ${id} already exists.`);
        if (mode === 'write') { const c = conflict(state, id, worktree, scopes); if (c) throw new CoordError('SCOPE_CONFLICT', `Scope ${c.wanted} conflicts with task ${c.task} (${c.scope}) in the same worktree.`); }
        state.tasks[id] = {id, parent, agent, role, mode, worktree, scopes: mode === 'write' ? scopes : [], ephemeral: {}, fixed, baseline, pid, leaseUntil: 0, created: new Date().toISOString()};
        touch(state.tasks[id], pid); audit('open', {task: id, parent, agent, role, mode, worktree, scopes});
        return state.tasks[id];
      });
    },
    // Klaim path untuk menulis. ephemeralId: klaim hanya selama satu tool (shell tak dikenal); selain itu bertahan sampai release.
    claim(id, meta, worktree, paths, ephemeralId = null, shell = false, {toolId, editPaths = paths, beforeClaim} = {}) {
      return tx(state => {
        beforeClaim?.();
        let t = state.tasks[id];
        if (!t) { t = state.tasks[id] = {id, parent: meta.parent ?? null, agent: meta.agent, role: 'implicit', mode: 'write', worktree, scopes: [], ephemeral: {}, fixed: false, baseline: null, pid: meta.pid, leaseUntil: 0, created: new Date().toISOString()}; audit('open', {task: id, implicit: true, agent: meta.agent, worktree}); }
        const g = state.grants[id]; if (g && g.worktree === worktree && !t.peer) applyGrant(t, g);
        if (t.mode !== 'write') throw new CoordError('READ_ONLY_TASK', `Task ${id} is read-only.`);
        // Shell tak dikenal pada tugas bertingkup tetap: worktree terisolasi menjadi batasnya, bukan daftar path.
        if (t.fixed && shell) { touch(t, meta.pid); return t; }
        if (t.fixed) { const bad = paths.filter(p => !t.scopes.some(s => scopeContains(s, p))); if (bad.length) throw new CoordError('OUT_OF_SCOPE', `Outside the scope of task ${id}: ${bad.slice(0, 5).join(', ')}`); }
        else { const c = conflict(state, id, worktree, paths, shell); if (c) throw new CoordError('SCOPE_CONFLICT', `Path ${c.wanted} is owned by task ${c.task} (${c.scope}) in the same worktree. Wait, use a separate worktree, or ask the user.`); }
        if (!t.fixed) { if (ephemeralId) t.ephemeral[ephemeralId] = paths; else for (const p of paths) if (!t.scopes.includes(p)) t.scopes.push(p); }
        if (!shell && toolId && editPaths.length) {
          t.pendingEdits ??= {};
          t.pendingEdits[toolId] = {session: meta.session, actor: meta.actor, files: Object.fromEntries(editPaths.map(file => [file, fingerprint(file)]))};
        }
        touch(t, meta.pid); audit('claim', {task: id, agent: t.agent, paths, ephemeral: !!ephemeralId});
        return t;
      });
    },
    finishEdit(id, toolId, succeeded) {
      return tx(state => {
        const t = state.tasks[id], edit = t?.pendingEdits?.[toolId];
        if (!edit) return;
        delete t.pendingEdits[toolId];
        if (!succeeded) return;
        const changed = Object.keys(edit.files).filter(file => {
          const before = edit.files[file], after = fingerprint(file);
          return before !== 'unknown' && after !== 'unknown' && before !== after;
        });
        if (changed.length) recordEdits(state, t.worktree, t.agent, edit.actor ?? edit.session, id, changed);
      });
    },
    unclaim(id, ephemeralId) { return tx(state => { const t = state.tasks[id]; if (t && t.ephemeral[ephemeralId]) { delete t.ephemeral[ephemeralId]; touch(t); audit('unclaim', {task: id, toolId: ephemeralId}); } }); },
    renew(id, pid) { return tx(state => { const t = state.tasks[id]; if (t) touch(t, pid); return !!t; }); },
    // Lepas tugas; ditolak selama ada anak aktif yang masih membutuhkan lingkupnya.
    release(id, {force = false} = {}) {
      return tx(state => {
        const live = children(state, id).map(c => c.id);
        if (live.length && !force) { audit('release-refused', {task: id, children: live}); return {released: false, reason: 'ACTIVE_CHILDREN', children: live}; }
        if (!state.tasks[id]) return {released: true};
        if (state.grants[id]) { state.tasks[id].ephemeral = {}; return {released: true, kept: 'grant'}; } // grant bertahan antar-giliran sampai SessionEnd/revoke/kedaluwarsa
        delete state.tasks[id]; audit('release', {task: id}); return {released: true};
      });
    },
    summary(worktree, selfTaskId) {
      if (!worktree || !existsSync(stateFile)) return {active: [], recentEdits: []};
      try {
        const state = JSON.parse(readFileSync(stateFile, 'utf8')), now = Date.now();
        const active = Object.values(state.tasks ?? {})
          .filter(t => t.id !== selfTaskId && t.mode === 'write' && t.worktree === worktree && (t.leaseUntil > now || alive(t.pid)))
          .map(t => ({id: t.id, agent: t.agent, scopes: t.scopes, ephemeral: Object.values(t.ephemeral ?? {}).flat()}));
        const recentEdits = (state.recentEdits?.[worktree] ?? [])
          .filter(e => e?.at && (now - Date.parse(e.at)) <= SESSION_EDIT_TTL_MS)
          .slice(0, 5);
        return {active, recentEdits};
      } catch { return {active: [], recentEdits: []}; }
    },
    get(id) { return tx(state => state.tasks[id] ?? null); },
    list() { return tx(state => Object.values(state.tasks)); },
  };
}

function globalConflict(globalState, taskId, absTargets) {
  if (!existsSync(globalState)) return null;
  const state = JSON.parse(readFileSync(globalState, 'utf8')), now = Date.now();
  for (const t of Object.values(state.tasks ?? {})) {
    if (t.id === taskId || (t.leaseUntil <= now && !alive(t.pid))) continue;
    const mine = [...(t.scopes ?? []), ...Object.values(t.ephemeral ?? {}).flat()];
    for (const target of absTargets) {
      const hit = mine.find(scope => overlaps(scope, target));
      if (hit) return {task: t.id, scope: hit};
    }
  }
  return null;
}

export async function withGlobalClaims(root, taskId, absTargets, localClaim) {
  const globalState = process.env.MSA_GLOBAL_COORD_STATE || path.join(os.homedir(), '.agent-collab/state/coord/state.json');
  const globalModule = process.env.MSA_GLOBAL_COORD_MODULE || path.join(os.homedir(), '.agent-collab/runtime/coord.mjs');
  const checkAndClaim = () => {
    const conflict = globalConflict(globalState, taskId, absTargets);
    if (conflict) throw Object.assign(Error('Target conflicts with global task ' + conflict.task + ' (' + conflict.scope + '). Wait for the owner.'), {code: 'SCOPE_CONFLICT'});
    return localClaim();
  };
  if (!existsSync(globalModule)) {
    if (existsSync(globalState)) throw Error('Global coordination state exists without its runtime.');
    return checkAndClaim();
  }
  const {createCoord: globalCoord} = await import(pathToFileURL(globalModule).href);
  return globalCoord(root, globalState).serializeExternal(checkAndClaim);
}

export {canonical, within};

if(process.argv[1]&&canonical(process.argv[1])===canonical(fileURLToPath(import.meta.url))){
  try{
    const cwd=fileURLToPath(new URL('../../',import.meta.url));
    if(process.argv.length===6&&process.argv[2]==='recover'&&process.argv[5]==='--confirm-no-writers'){
      process.stdout.write(JSON.stringify(createCoord(cwd).recover(process.argv[3],Number(process.argv[4])))+'\n');
    }else if(['grant','revoke'].includes(process.argv[2])&&process.argv[3]){
      const id=process.argv[3],root=canonical(cwd),coord=createCoord(cwd);
      if(process.argv[2]==='revoke')process.stdout.write(JSON.stringify(coord.revoke(id))+'\n');
      else{
        const k=process.argv.indexOf('--scope'),scopes=(process.argv[k+1]??'').split(',').filter(Boolean).map(p=>canonical(path.resolve(cwd,p)));
        for(const p of scopes)if(!within(p,root)||p===root||/(?:^|\/)\.(?:git|agents|claude|codex)(?:\/|$)/.test(p.slice(root.length)))throw Error('Scope is not valid or is protected.');
        const session=process.env.MSA_NATIVE_SESSION_ID??process.env.CODEX_THREAD_ID??process.env.CODEX_SESSION_ID,agent=process.env.MSA_NATIVE_AGENT??((process.env.CODEX_THREAD_ID||process.env.CODEX_SESSION_ID)?'codex':null);
        const t=await withGlobalClaims(root,id,scopes,()=>coord.grant({identity:{session,agent,worktree:root},id,worktree:root,scopes:scopes.map(p=>p.slice(root.length+1)),hours:Number(process.argv[process.argv.indexOf('--hours')+1])||12}));
        process.stdout.write(JSON.stringify({granted:id,scopes:t.scopes})+'\n');
      }
    }else{
      if(process.argv.length!==3||process.argv[2]!=='status')throw Error('Usage: node .agents/hooks/coord.mjs status | recover TASK_ID PID --confirm-no-writers (make sure that all tools/child processes have stopped)');
      const dir=path.join(commonDir(fileURLToPath(new URL('../../',import.meta.url))),'msa-coord'),statePath=path.join(dir,'state.json');
      // Status membaca snapshot terakhir tanpa mengambil mutex, memperbarui lease, atau membersihkan tugas.
      const state=existsSync(statePath)?JSON.parse(readFileSync(statePath,'utf8')):{version:2,tasks:{}};
      if(state.version!==2||!state.tasks||typeof state.tasks!=='object'||Array.isArray(state.tasks))throw Error('Coordination state is not compatible.');
      process.stdout.write(JSON.stringify({mode:'task-scoped',statePath,leaseMs:LEASE_MS,tasks:Object.values(state.tasks),recentEdits:state.recentEdits??{},mutex:existsSync(path.join(dir,'mutex'))},null,2)+'\n');
    }
  }catch(error){process.stderr.write(error.message+'\n');process.exitCode=1;}
}
