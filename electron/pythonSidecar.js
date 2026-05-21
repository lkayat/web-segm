// Manages the lifecycle of the Python FastAPI sidecar (see python/app.py).
//
// Two run modes:
//   1) Development — spawns `python -m uvicorn python.app:app --port <port>`
//      from the repo root. Requires the user to have a venv activated or
//      python on PATH.
//   2) Packaged    — spawns a PyInstaller-built binary at
//      `${process.resourcesPath}/python-sidecar/web-segm-sidecar(.exe)`.
//
// Port discovery: we ask the OS for a free port with a quick listen+release
// dance, then pass it on the command line so the renderer can target the
// known address.

const { spawn } = require('child_process');
const http = require('http');
const net = require('net');
const path = require('path');

const HOST = '127.0.0.1';

function pickFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, HOST, () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function waitForHealth(port, timeoutMs = 60_000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get({ host: HOST, port, path: '/health', timeout: 1500 }, (res) => {
        if (res.statusCode === 200) {
          res.resume();
          resolve();
        } else {
          res.resume();
          retry();
        }
      });
      req.on('error', retry);
      req.on('timeout', () => { req.destroy(); retry(); });
    };
    const retry = () => {
      if (Date.now() - start > timeoutMs) {
        reject(new Error(`Sidecar did not respond on port ${port} within ${timeoutMs} ms`));
        return;
      }
      setTimeout(attempt, 400);
    };
    attempt();
  });
}

function resolveSidecarCommand(isPackaged) {
  if (isPackaged) {
    const binName = process.platform === 'win32' ? 'web-segm-sidecar.exe' : 'web-segm-sidecar';
    return {
      cmd: path.join(process.resourcesPath, 'python-sidecar', binName),
      args: [],
      cwd: undefined,
    };
  }
  const repoRoot = path.resolve(__dirname, '..');
  const python = process.env.WEB_SEGM_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  return {
    cmd: python,
    args: ['-m', 'uvicorn', 'python.app:app', '--host', HOST],
    cwd: repoRoot,
  };
}

async function start(isPackaged) {
  const port = await pickFreePort();
  const { cmd, args, cwd } = resolveSidecarCommand(isPackaged);
  const fullArgs = [...args, '--port', String(port)];
  const child = spawn(cmd, fullArgs, {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PYTHONUNBUFFERED: '1' },
  });
  child.stdout.on('data', (b) => process.stdout.write(`[sidecar] ${b}`));
  child.stderr.on('data', (b) => process.stderr.write(`[sidecar] ${b}`));
  child.on('exit', (code, signal) => {
    console.warn(`[sidecar] exited code=${code} signal=${signal}`);
  });
  await waitForHealth(port);
  return { child, endpoint: `http://${HOST}:${port}` };
}

function stop(child) {
  if (!child || child.killed) return;
  try {
    if (process.platform === 'win32') {
      child.kill();
    } else {
      child.kill('SIGTERM');
      setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* noop */ } }, 5000);
    }
  } catch (e) {
    console.warn('[sidecar] stop failed', e);
  }
}

module.exports = { start, stop };
