import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { readFile, mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const cli = path.join(root, 'bin/index.js');
const run = (args, cwd = root) =>
  spawnSync(process.execPath, [cli, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
    timeout: 10000
  });

test('package name, binary, lock metadata and CLI version agree', async () => {
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json')));
  const lock = JSON.parse(await readFile(path.join(root, 'package-lock.json')));
  assert.deepEqual(pkg.bin, { 'create-admin': 'bin/index.js' });
  assert.equal(lock.name, pkg.name);
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[''].version, pkg.version);
  assert.equal(lock.packages[''].name, pkg.name);
  assert.deepEqual(lock.packages[''].bin, pkg.bin);
  assert.equal(run(['--version']).stdout.trim(), pkg.version);
  assert.match(run(['--help']).stdout, /--framework/);
  assert.match(run(['--help']).stdout, /https:\/\/www\.npora\.live/);
  assert.match(run(['--help']).stdout, /--preset/);
  assert.doesNotMatch(run(['--help']).stdout, /--install|--api-url/);
  assert.match(run(['bad', '--preset', 'unknown']).stderr, /模板仅支持/);
  assert.match(run(['bad', '--framework', 'unknown']).stderr, /框架仅支持/);
  for (const flags of [['--demo'], ['--preset', 'demo'], ['--preset', 'worker']]) {
    const rejected = run(['bad', ...flags]);
    assert.equal(rejected.status, 1);
    assert.match(rejected.stderr, /已移除/);
  }
  for (const flags of [
    ['--api-url', 'https://api.example.com'],
    ['--install', 'npm']
  ]) {
    const rejected = run(['bad', ...flags]);
    assert.equal(rejected.status, 1);
    assert.match(rejected.stderr, /unknown option/);
  }
});

test('noninteractive missing name and invalid paths exit unsuccessfully without creating files', async (t) => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'nova-cli-command-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const missing = run([], cwd);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /提供项目名称/);
  const invalid = run(['../outside'], cwd);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /项目名/);
  const broken = run(['my-admin', '--template-dir', './missing-template'], cwd);
  assert.equal(broken.status, 1);
});

test('successful project creation highlights all online resources', async (t) => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'nova-cli-resources-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const template = path.join(cwd, 'template');
  for (const directory of ['src', 'database/mysql'])
    await mkdir(path.join(template, directory), { recursive: true });
  await writeFile(
    path.join(template, 'package.json'),
    JSON.stringify({ name: 'fixture', scripts: { dev: 'vite', build: 'vite build' } })
  );
  await writeFile(path.join(template, 'package-lock.json'), '{}\n');
  await writeFile(path.join(template, 'vite.config.ts'), 'export default {};\n');
  await writeFile(path.join(template, 'src/main.ts'), 'export {};\n');
  await writeFile(path.join(template, 'database/mysql/01-schema.sql'), '-- schema\n');
  await writeFile(path.join(template, 'database/mysql/02-seed.sql'), '-- seed\n');

  const result = run(
    ['my-admin', '--yes', '--framework', 'vue', '--template-dir', './template'],
    cwd
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /自行安装依赖并配置后端/);
  assert.doesNotMatch(result.stdout, /npm install|pnpm install|yarn install/);
  for (const text of [
    '在线资源与演示',
    '官网  https://www.npora.live/',
    'Vue 后台演示  https://vue.npora.live/',
    'React 后台演示  https://react.npora.live/',
    'Request 控制台  https://request.npora.live/'
  ])
    assert.ok(result.stdout.includes(text), `missing ${text} in CLI output`);
});

test('doctor runs without generating a directory', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'doctor-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const result = run(['doctor'], cwd);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /项目根目录/);
  assert.deepEqual(await (await import('node:fs/promises')).readdir(cwd), []);
});

test('npm engine range, lockfile and CLI agree on supported Node.js versions', async () => {
  const { supportedNode } = await import('../src/doctor.js');
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json')));
  const lock = JSON.parse(await readFile(path.join(root, 'package-lock.json')));
  assert.equal(pkg.engines.node, '^22.18.0 || >=24.11.0');
  assert.equal(lock.packages[''].engines.node, pkg.engines.node);
  for (const version of ['21.9.0', '22.12.0', '22.17.9', '23.11.1', '24.10.9'])
    assert.equal(supportedNode(version), false, version);
  for (const version of ['22.18.0', '22.19.1', '24.11.0', '25.0.0'])
    assert.equal(supportedNode(version), true, version);
});

test('doctor checks dependencies and effective API configuration', async t => {
  const { doctor, developmentConfig } = await import('../src/doctor.js');
  const dir = await mkdtemp(path.join(tmpdir(), 'doctor-api-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, 'build'));
  await writeFile(path.join(dir, 'package.json'), JSON.stringify({
    dependencies: { vue: '3' }, scripts: { build: 'vite build', dev: 'vite' }
  }));
  await writeFile(path.join(dir, 'build/vite.ts'), 'rewrite: () => {}');
  assert.equal((await developmentConfig(dir, 'vue', {})).upstream, 'http://localhost:8080');
  await writeFile(path.join(dir, 'build/vite.ts'), 'VITE_API_STRIP_PREFIX');
  await writeFile(path.join(dir, '.env.development.local'), 'VITE_API_URL=http://localhost:9091');
  const checks = await doctor(dir, async (url, init) => {
    assert.equal(url, 'http://localhost:9091/api/auth/session');
    assert.equal(init.redirect, 'manual');
    return new Response(null, { status: 401 });
  });
  assert.deepEqual(checks.map(([ok]) => ok), [true, false, true, true]);
  await assert.rejects(developmentConfig(dir, 'vue', { VITE_API_URL: 'file:///tmp' }), /API_URL/);
});

for (const framework of ['vue', 'react']) {
  test(`doctor follows ${framework} proxy prefix settings for login and session`, async t => {
    const { doctor, developmentConfig } = await import('../src/doctor.js');
    const dir = await mkdtemp(path.join(tmpdir(), 'doctor-prefix-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    await mkdir(path.join(dir, 'build'));
    await writeFile(path.join(dir, 'package.json'), JSON.stringify({
      dependencies: { [framework]: '*' }, scripts: { dev: 'vite', build: 'vite build' }
    }));
    const config = framework === 'vue' ? 'build/vite.ts' : 'vite.config.ts';
    await writeFile(path.join(dir, config), 'VITE_API_STRIP_PREFIX');
    await writeFile(path.join(dir, '.env'), 'VITE_API_PREFIX=/api/v2\nVITE_API_URL=http://localhost:9091/backend/');
    await writeFile(path.join(dir, '.env.development.local'), 'VITE_API_STRIP_PREFIX=true');
    const endpoint = 'http://localhost:9091/backend';
    const stripped = await developmentConfig(dir, framework, {});
    assert.equal(stripped.login, '/api/v2/auth/login');
    assert.equal(stripped.upstream, endpoint);
    const retained = await developmentConfig(dir, framework, { VITE_API_STRIP_PREFIX: 'false' });
    assert.equal(retained.upstream, endpoint + '/api/v2');
    let session;
    const checks = await doctor(dir, async url => {
      session = url;
      return new Response(null, { status: 403 });
    });
    assert.equal(session, endpoint + '/auth/session');
    assert.equal(checks[2][1], '/api/v2/auth/login → ' + endpoint + '/auth/login');
    assert.equal(checks[3][0], true);
  });
}
