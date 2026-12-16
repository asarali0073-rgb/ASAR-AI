const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const backendDir = path.join(root, 'backend');
const envFile = path.join(backendDir, '.env');
const backendEnv = { ...process.env };

if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && !match[1].startsWith('#')) backendEnv[match[1]] ??= match[2].replace(/^(["'])(.*)\1$/, '$2');
  }
}

if (!backendEnv.ASAR_API_TOKEN) console.warn('AI chat needs ASAR_API_TOKEN in backend/.env. Copy backend/.env.example to start.');
if (!['OPENAI_API_KEY', 'GEMINI_API_KEY', 'ANTHROPIC_API_KEY'].some(key => backendEnv[key]))
  console.warn('AI chat needs an API key (OPENAI_API_KEY, GEMINI_API_KEY or ANTHROPIC_API_KEY) in backend/.env.');

const webEnv = { ...process.env, EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL || 'http://127.0.0.1:8000' };
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
// Prefer the Python launcher on Windows so a global PYTHON variable pointing at
// a different install does not hide packages installed with `py -3 -m pip`.
const python = process.env.ASAR_PYTHON || (process.platform === 'win32' ? 'py' : 'python3');
// Python 3.13 is the installed environment where the backend requirements were
// verified; avoid `py -3` selecting an unrelated Python 3.14 install.
const host = backendEnv.ASAR_HOST || '127.0.0.1';
const pythonArgs = python === 'py' ? ['-3.13', '-m', 'uvicorn', 'main:app', '--host', host, '--port', '8000'] : ['-m', 'uvicorn', 'main:app', '--host', host, '--port', '8000'];
const webCommand = process.platform === 'win32'
  ? spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm run web'], { cwd: root, env: webEnv, stdio: 'inherit' })
  : spawn(npm, ['run', 'web'], { cwd: root, env: webEnv, stdio: 'inherit' });
const children = [
  webCommand,
  spawn(python, pythonArgs, { cwd: backendDir, env: backendEnv, stdio: 'inherit' }),
];

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode !== null || !child.pid) continue;
    // On Windows, kill() stops only cmd.exe and leaves Expo holding its port.
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill();
  }
  process.exitCode = code;
}
for (const child of children) {
  child.on('error', error => { console.error(`Could not start a service: ${error.message}`); stop(1); });
  child.on('exit', code => { if (!stopping) stop(code || 0); });
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
