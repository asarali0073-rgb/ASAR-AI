const { spawn } = require('node:child_process');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const backendDir = path.join(root, 'backend');
const envFile = path.join(backendDir, '.env');
const backendEnv = { ...process.env };

if (!fs.existsSync(envFile)) {
  fs.copyFileSync(path.join(backendDir, '.env.example'), envFile);
  console.log('Created backend/.env. Add your Gemini key and private token there to enable AI chat.');
}

if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && !match[1].startsWith('#')) backendEnv[match[1]] ??= match[2].replace(/^(["'])(.*)\1$/, '$2');
  }
}

const provider = (backendEnv.ASAR_LLM_PROVIDER || 'gemini').toLowerCase();
const providerKeyName = provider === 'openai' ? 'OPENAI_API_KEY' : ['gemini', 'google'].includes(provider) ? 'GEMINI_API_KEY' : 'ANTHROPIC_API_KEY';
const providerKey = backendEnv[providerKeyName];
const isConfigured = value => Boolean(value && !/(replace-with|paste-your|only-required|<your|your-.*-key)/i.test(value.trim()));
if (!isConfigured(providerKey) || !isConfigured(backendEnv.ASAR_API_TOKEN)) {
  console.warn(`Online AI needs ${providerKeyName} and ASAR_API_TOKEN in backend/.env.`);
  console.warn('Copy backend/.env.example to backend/.env and fill in both values.');
}

const webEnv = { ...process.env, EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL || 'http://127.0.0.1:8000' };
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
// Use the same interpreter for dependency setup and the backend process.
const python = process.env.ASAR_PYTHON || (process.platform === 'win32' ? 'py' : 'python3');
const pythonPrefix = python === 'py' ? ['-3'] : [];
const moduleCheck = spawnSync(python, [...pythonPrefix, '-c', 'import uvicorn, fastapi, google.genai'], { cwd: backendDir, stdio: 'inherit' });
if (moduleCheck.status !== 0) {
  console.log('Installing backend Python requirements (first run only)...');
  const install = spawnSync(python, [...pythonPrefix, '-m', 'pip', 'install', '-r', 'requirements.txt'], { cwd: backendDir, stdio: 'inherit' });
  if (install.status !== 0) {
    console.error('Could not install backend dependencies. Install Python 3 and pip, then run npm run dev again.');
    process.exit(1);
  }
}
const pythonArgs = [...pythonPrefix, '-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', '8000'];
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
  for (const child of children) if (child.exitCode === null) child.kill();
  process.exitCode = code;
}
for (const child of children) {
  child.on('error', error => { console.error(`Could not start a service: ${error.message}`); stop(1); });
  child.on('exit', code => { if (!stopping) stop(code || 0); });
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
