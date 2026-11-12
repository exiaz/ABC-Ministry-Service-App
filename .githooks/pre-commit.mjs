#!/usr/bin/env node
// Pemeriksaan pre-commit untuk semua penulis (pengguna, Claude, Codex, Orca, GitHub Desktop).
// Diaktifkan lewat `git config core.hooksPath .githooks`. Gagal = commit dibatalkan.
import {execFileSync, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const PROTECTED_BRANCHES = new Set(['main', 'master']);
// Berkas lokal/kredensial yang tidak boleh ikut commit (lihat tabel kepemilikan di AGENTS.md).
const FORBIDDEN_FILES = [
  /(^|\/)\.env(\.(?!example$)[^/]+)?$/i,
  /\.(pem|key|p12|pfx)$/i,
  /(^|\/)service-?account[^/]*\.json$/i,
  /(^|\/)\.emulator-data\//,
  /(^|\/)node_modules\//,
  /^\.claude\/(settings\.local\.json|worktrees\/)/,
];
// Pola rahasia pada baris yang ditambahkan. Kunci web Firebase (AIza...) sengaja tidak masuk: kunci itu publik di klien.
const SECRET_PATTERNS = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['Anthropic API key', /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ['OpenAI API key', /\bsk-(?!ant-)(proj-)?[A-Za-z0-9_-]{32,}/],
  ['GitHub token', /\b(ghp|gho|ghs|ghu)_[A-Za-z0-9]{36}\b|\bgithub_pat_[A-Za-z0-9_]{40,}/],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
];

export function forbiddenFiles(names) {
  return names.filter(name => FORBIDDEN_FILES.some(rule => rule.test(name.replaceAll('\\', '/'))));
}

export function findSecrets(diff) {
  const hits = [];
  let file = '';
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) { file = line.slice(4).replace(/^b\//, ''); continue; }
    if (!line.startsWith('+')) continue;
    for (const [label, pattern] of SECRET_PATTERNS) if (pattern.test(line)) hits.push(`${file}: ${label}`);
  }
  return hits;
}

function main() {
  const git = (...args) => execFileSync('git', args, {encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024});
  const fail = message => { console.error(`[pre-commit] DITOLAK: ${message}`); process.exit(1); };
  const step = (label, cmd, args) => {
    console.error(`[pre-commit] ${label}...`);
    const r = spawnSync(cmd, args, {stdio: 'inherit', windowsHide: true, shell: process.platform === 'win32'});
    if (r.status !== 0) fail(`${label} gagal. Perbaiki lalu commit ulang.`);
  };

  const branch = git('branch', '--show-current').trim();
  if (PROTECTED_BRANCHES.has(branch)) fail(`commit langsung ke '${branch}' tidak diizinkan; pakai branch kerja.`);

  const staged = git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z').split('\0').filter(Boolean);
  if (!staged.length) process.exit(0);

  const bad = forbiddenFiles(staged);
  if (bad.length) fail(`berkas lokal/kredensial ikut di-stage:\n  ${bad.join('\n  ')}\nKeluarkan dengan: git restore --staged <path>`);

  const secrets = findSecrets(git('diff', '--cached', '-U0', '--no-color', '--diff-filter=ACMR'));
  if (secrets.length) fail(`kemungkinan rahasia di perubahan yang di-stage:\n  ${secrets.join('\n  ')}`);

  const ws = spawnSync('git', ['diff', '--cached', '--check'], {encoding: 'utf8', windowsHide: true});
  if (ws.status !== 0) fail(`whitespace rusak atau penanda konflik:\n${ws.stdout}`);

  // shortcut: check berjalan pada working tree, bukan snapshot staged. npm test (~75 dtk) ada di pre-push agar commit tetap cepat.
  step('npm run check', 'npm', ['run', 'check', '--silent']);
  console.error('[pre-commit] Semua pemeriksaan lulus.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
