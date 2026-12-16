// Run from a generated starter against a loopback-only mock API.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { doctor } from '../src/doctor.js';

const require = createRequire(process.cwd() + '/package.json');
const { createServer: viteServer } = await import(require.resolve('vite'));
const { chromium } = createRequire(process.env.BROWSER_DEPS + '/package.json')('playwright-core');
const password = randomUUID();
const token = randomUUID();
const user = { id: 1, username: 'admin', displayName: 'Admin', departmentId: 2, isSuperAdmin: true, roles: ['admin'], permissions: ['*'] };
const routes = [{ path: '/system', title: '系统管理', alwaysShow: true, children: [
  { path: 'user', name: 'SystemUser', title: '用户管理', component: 'system/user/index', permissions: [] }
] }];
const calls = [];
const backend = createServer(async (req, res) => {
  try {
    if (!req.url.startsWith('/api/')) return res.writeHead(404).end();
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const input = chunks.length && JSON.parse(Buffer.concat(chunks));
    const login = req.url === '/api/auth/login' && req.method === 'POST'
      && input.username === 'admin' && input.password === password;
    const status = login || req.headers.authorization === 'Bearer ' + token ? 200 : 401;
    const data = login ? { accessToken: token, expiresAt: Date.now() + 600000 }
      : req.url === '/api/auth/session' ? { user, routes } : { list: [], total: 0 };
    const body = status === 200 ? { code: 0, message: 'success', data } : { code: 401 };
    calls.push([req.url, status]);
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  } catch (error) {
    console.error(error.message);
    res.writeHead(500).end();
  }
});
backend.listen(0, '127.0.0.1');
await once(backend, 'listening');
let vite, browser;
try {
  process.env.VITE_API_URL = 'http://127.0.0.1:' + backend.address().port;
  for (const [ok, message] of await doctor()) assert.ok(ok, message);
  vite = await viteServer({ server: { host: '127.0.0.1', port: 0, open: false } });
  await vite.listen();
  browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ locale: 'zh-CN' });
  page.setDefaultTimeout(45000);
  await page.goto('http://127.0.0.1:' + vite.httpServer.address().port + '/login');
  await page.locator('input[autocomplete=username],input[type=text]').first().fill('admin');
  await page.locator('input[type=password]').first().fill(password);
  await page.locator('button[type=submit]').click();
  await page.waitForURL(url => url.pathname === '/dashboard');
  assert.ok(calls.some(([url, status]) => url === '/api/auth/login' && status === 200));
  calls.length = 0;
  await page.reload();
  await page.getByText('系统管理', { exact: true }).first().click();
  await page.getByText('用户管理', { exact: true }).first().click();
  await page.waitForURL(url => url.pathname === '/system/user');
  assert.ok(calls.some(([url, status]) => url === '/api/auth/session' && status === 200));
  console.log('doctor, login, session and menu passed');
} catch (error) {
  console.error(calls);
  throw error;
} finally {
  await browser?.close();
  await vite?.close();
  backend.close();

}
