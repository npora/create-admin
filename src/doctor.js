import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import path from 'node:path';

export function supportedNode(version) {
  const [major, minor] = version.split('.').map(Number);
  return (major === 22 && minor >= 18) || (major === 24 && minor >= 11) || major > 24;
}

async function optional(file) {
  return readFile(file, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
}

export async function developmentConfig(dir, framework, environment = process.env) {
  const env = {};
  for (const file of ['.env', '.env.local', '.env.development', '.env.development.local'])
    Object.assign(env, parseEnv(await optional(path.join(dir, file))));
  Object.assign(env, environment);
  const prefix = env.VITE_API_PREFIX ?? '/api';
  if (!/^\/(?!\/)[\w/-]+$/.test(prefix) || prefix.endsWith('/'))
    throw new Error('请检查 VITE_API_PREFIX，建议使用 /api。');
  let target;
  try {
    target = new URL(env.VITE_API_URL || 'http://localhost:8080');
    if (!['http:', 'https:'].includes(target.protocol) || target.username ||
        target.password || target.search || target.hash) throw new Error();
  } catch {
    throw new Error('请检查 VITE_API_URL，使用不含凭据和查询参数的 HTTP(S) 地址。');
  }

  const proxyFile = framework === 'vue' ? 'build/vite.ts' : 'vite.config.ts';
  const proxy = await optional(path.join(dir, proxyFile));
  // Older Vue templates used an unconditional rewrite before the switch existed.
  const strip = proxy.includes('VITE_API_STRIP_PREFIX')
    ? env.VITE_API_STRIP_PREFIX === 'true'
    : framework === 'vue' && /rewrite\s*:/.test(proxy);
  return {
    login: prefix + '/auth/login',
    upstream: target.href.replace(/\/+$/, '') + (strip ? '' : prefix),
    port: framework === 'vue' ? 8000 : 9000
  };
}

export async function doctor(dir = process.cwd(), request = fetch) {
  const pkg = JSON.parse(await optional(path.join(dir, 'package.json')) || 'null');
  const framework = pkg?.dependencies?.vue ? 'vue' : pkg?.dependencies?.react ? 'react' : null;
  if (!framework || !pkg.scripts?.dev || !pkg.scripts?.build)
    throw new Error('请在生成的 Vue 或 React 项目根目录运行 doctor。');
  const checks = [];
  checks.push([supportedNode(process.versions.node), 'Node.js ' + process.versions.node + '（建议 24.11+）']);
  const missing = [];
  for (const name of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) {
    if (!await optional(path.join(dir, 'node_modules', name, 'package.json'))) missing.push(name);
  }
  checks.push([!missing.length, missing.length ? '缺少依赖，请安装后重试：' + missing.join(', ') : '项目直接依赖已安装']);
  const { login, upstream } = await developmentConfig(dir, framework);
  checks.push([true, login + ' → ' + upstream + '/auth/login']);
  try {
    const res = await request(upstream + '/auth/session', {
      redirect: 'manual', signal: AbortSignal.timeout(4000)
    });
    await res.body?.cancel();
    checks.push([[401, 403].includes(res.status), '未登录会话检查 HTTP ' + res.status + '（预期 401 或 403）']);
  } catch {
    checks.push([false, '会话接口连接失败，请检查后端服务与 VITE_API_URL。']);
  }
  return checks;
}
