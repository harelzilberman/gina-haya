// Runs a voice-local Python script with the venv's interpreter, passing args through.
//   node voice-local/run.mjs generate.py --manual bd500
// Used by the voice:* pnpm scripts so they work the same from PowerShell, cmd or bash.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const py = process.platform === 'win32'
  ? join(here, '.venv', 'Scripts', 'python.exe')
  : join(here, '.venv', 'bin', 'python');
if (!existsSync(py)) {
  console.error('✖ voice-local/.venv is missing — run: pnpm --filter @gina-haya/manual-studio voice:setup');
  process.exit(1);
}
const [script, ...args] = process.argv.slice(2);
const res = spawnSync(py, [join(here, script), ...args.filter(a => a !== '--')], {
  stdio: 'inherit',
  cwd: here,
  env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1', HF_HUB_DISABLE_SYMLINKS_WARNING: '1' },
});
process.exit(res.status ?? 1);
