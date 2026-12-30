import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const chromePath = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const types = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json',
  '.json': 'application/json', '.ico': 'image/x-icon'
};

function appServer(root) {
  return createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (!/^\/[a-z0-9_./-]*$/i.test(path) || path.includes('..')) return res.writeHead(403).end();
      const file = await realpath(join(root, path.endsWith('/') ? path+'index.html' : path));
      if (!file.startsWith(root + sep)) return res.writeHead(403).end();
      const data = await readFile(file);
      res.writeHead(200, {
        'Content-Type': types[extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'self' 'unsafe-inline' data: blob:; connect-src 'self'"
      }).end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
}

async function pageSocket(profile) {
  for (let attempt = 0; attempt < 150; attempt++) {
    const portFile = await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '');
    const port = Number(portFile.split('\n')[0]);
    if (port) {
      const response = await fetch('http://127.0.0.1:' + port + '/json/list', { signal: AbortSignal.timeout(3000) });
      const page = (await response.json()).find(t => t.type === 'page' && t.url === 'about:blank');
      if (page) return new WebSocket(page.webSocketDebuggerUrl);
    }
    await sleep(100);
  }
  throw new Error('I0 Chrome startup timeout');
}

function connect(socket) {
  const pending = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    pending.get(message.id)?.(message);
  };
  socket.onclose = () => {
    for (const finish of pending.values()) finish({ error: { message: 'CDP closed' } });
  };
  return function cdp(method, params = {}) {
    return new Promise((resolve, reject) => {
      if (socket.readyState !== WebSocket.OPEN) return reject(new Error('CDP unavailable'));
      const key = ++id;
      const timer = setTimeout(() => finish({ error: { message: 'timeout' } }), 15000);
      function finish({ result, error }) {
        pending.delete(key);
        clearTimeout(timer);
        if (error) reject(new Error(method + ': ' + error.message));
        else resolve(result);
      }
      pending.set(key, finish);
      socket.send(JSON.stringify({ id: key, method, params }));
    });
  };
}

export async function withBrowser(run,fixture=null) {
  const server = appServer(await realpath(fixture??new URL(process.env.LN_PAGES_TEST === '1' ? '../.opencode/.tmp/root069/' : process.env.LN_APK_TEST === '1' ? '../.opencode/.tmp/android694/preview/' : '../www/', import.meta.url)));
  const tmp = fileURLToPath(new URL('../.opencode/.tmp/', import.meta.url));
  await mkdir(tmp, { recursive: true });
  const profile = await mkdtemp(join(tmp, 'i0-chrome-'));
  let chrome, socket, cdp, closed;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + server.address().port + '/';
    chrome = spawn(chromePath, [
      '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-gpu',
      ...(process.env.LN_I0_NO_SANDBOX === '1' ? ['--no-sandbox'] : []),
      '--disable-background-networking', '--disable-sync', '--disable-component-update',
      '--proxy-server=http://127.0.0.1:0', '--proxy-bypass-list=127.0.0.1',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'
    ], { stdio: 'ignore', windowsHide: true });
    closed = new Promise(resolve => chrome.once('close', resolve));
    await once(chrome, 'spawn');
    socket = await pageSocket(profile);
    await once(socket, 'open', { signal: AbortSignal.timeout(5000) });
    cdp = connect(socket);
    async function evaluate(expression) {
      const { result, exceptionDetails } = await cdp('Runtime.evaluate', {
        expression, awaitPromise: true, returnByValue: true
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    }
    return await run({ cdp, evaluate, url, disconnect() {
      server.removeAllListeners('request');
      server.on('request', req => req.socket.destroy());
      server.closeAllConnections();
    } });
  } finally {
    if (cdp) await cdp('Browser.close').catch(() => {});
    socket?.close();
    if (server.listening) server.close();
    server.closeAllConnections();
    if (chrome?.pid) {
      const kill = setTimeout(() => chrome.kill(), 2000);
      await closed;
      clearTimeout(kill);
    }
    await rm(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 200 });
  }
}
