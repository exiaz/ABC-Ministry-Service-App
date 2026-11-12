import test from 'node:test';
import assert from 'node:assert/strict';
import {forbiddenFiles, findSecrets} from '../.githooks/pre-commit.mjs';

test('pre-commit menolak berkas lokal dan kredensial, tetapi tidak berkas biasa', () => {
  assert.deepEqual(forbiddenFiles(['.env', 'backend/.env.local', 'keys/server.pem', 'serviceAccount-prod.json', '.emulator-data/x.json', '.claude/settings.local.json']).length, 6);
  assert.deepEqual(forbiddenFiles(['.env.example', 'app.js', 'docs/env.md', '.claude/settings.json']), []);
});

test('pre-commit mendeteksi rahasia hanya pada baris yang ditambahkan', () => {
  const key = 'sk-ant-' + 'a'.repeat(30);
  const diff = `+++ b/config.js\n+const k = "${key}";\n-const old = "${key}";\n+++ b/firebase.js\n+apiKey: "AIzaSyExampleExampleExampleExample0000"`;
  assert.deepEqual(findSecrets(diff), ['config.js: Anthropic API key']);
  const pem = '-----BEGIN RSA ' + 'PRIVATE KEY-----';
  assert.deepEqual(findSecrets(`+++ b/x.pem\n+${pem}`), ['x.pem: private key']);
});
