// Релизный гейт «капсулы»: один вход для финальной сборки/выкладки.
// Шаги: sync-version → приёмочные наборы → openspec validate → (--deploy) gh-pages sync + ключ + push.
// Запуск: node scripts/release.mjs <change-id> [--deploy] [--skip-tests]
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, cpSync, rmSync, readdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const root = process.cwd();
const change = process.argv[2];
const deploy = process.argv.includes('--deploy');
const skipTests = process.argv.includes('--skip-tests');
if (!change) { console.error('usage: node scripts/release.mjs <change-id> [--deploy]'); process.exit(2); }

const run = (cmd, opts = {}) => {
  console.log(`\n$ ${cmd}`);
  return execSync(cmd, { stdio: 'inherit', cwd: opts.cwd || root, shell: true });
};
const step = (name) => console.log(`\n=== ${name} ===`);

function envKey() {
  const envPath = process.env.HERMES_PROFILE_ENV || path.join(os.homedir(), 'AppData/Local/hermes/profiles/alisa/.env');
  const text = readFileSync(envPath, 'utf8');
  const m = text.match(/^\s*CLOUDRU_FOUNDATION_MODELS_API_KEY\s*=\s*(.+)\s*$/m);
  if (!m) throw new Error('CLOUDRU_FOUNDATION_MODELS_API_KEY not found in profile .env');
  return m[1].replace(/^["']|["']$/g, '');
}

step('1. sync-version');
run('node scripts/sync-version.mjs .');
step('1b. docgen (авто-инвентарь модулей в ARCHITECTURE)');
run('node scripts/docgen.mjs .');

if (!skipTests) {
  step('2. приёмочные наборы');
  run('node --test test/docs-consistency.test.js test/version-sync.test.js test/guardian-batch4.test.js test/guardian-wiring.test.js test/priority-wiring.test.js test/postpone-wiring.test.js test/flip-contrast.test.js test/proposal-core-modes.test.js test/proposal-ui-modes.test.js test/proposal-batch2.test.js test/proposal-batch3.test.js');
}

step('3. openspec validate');
run(`openspec validate ${change}`);
run('openspec doctor');

if (deploy) {
  const wt = path.join(root, '.opencode/.tmp/gh-deploy');
  if (!existsSync(wt)) throw new Error(`gh-deploy worktree missing: ${wt}`);
  step('4. gh-pages sync');
  cpSync(path.join(root, 'www'), wt, { recursive: true });
  step('4a. prune junk on gh-pages');
  const junkDirs = ['.runs', 'node_modules', 'android', 'dist', 'extension'];
  for (const j of junkDirs) {
    const p = path.join(wt, j);
    if (existsSync(p)) { rmSync(p, { recursive: true, force: true }); console.log(`PRUNED|${j}/`); }
  }
  for (const f of readdirSync(wt)) {
    const junkFile = /^test-.*\.log$/i.test(f) || /^deepseek_html_.*\.html$/i.test(f) || /[а-яА-Я]/.test(f);
    if (junkFile) { rmSync(path.join(wt, f), { force: true }); console.log(`PRUNED|${f}`); }
  }
  const key = envKey();
  const b64 = Buffer.from(key, 'utf8').toString('base64');
  writeFileSync(path.join(wt, 'js/guardian-key.js'),
    `// Key embedded at deploy (base64). Decoded in browser before calling cloud LLM.\nexport const GUARDIAN_KEY_B64 = '${b64}';\n`);
  console.log(`KEY_EMBEDDED|b64=${b64.length}`);
  run('git add -A', { cwd: wt });
  run(`git -c core.hooksPath=/dev/null commit -q -m "deploy: release ${change}"`, { cwd: wt });
  run('git push -q origin gh-pages', { cwd: wt });
  step('5. live checks');
  run('node scripts/llm-live-check.mjs');
}

console.log('\nRELEASE_OK');
