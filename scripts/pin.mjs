// Run only on clean, matching release checkouts before npm pack.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { copyTemplate } from '../src/create-project.js';
import { digest } from '../src/integrity.js';

const { version, engines } = JSON.parse(await readFile('package.json'));
const pins = { ref: 'v' + version };
const temp = await mkdtemp(path.join(tmpdir(), 'npora-pin-'));
try {
  for (const [framework, name] of [['vue','admin-template'], ['react','admin-template-react']]) {
    const source = path.resolve(process.argv[2] || '..', name);
    const template = JSON.parse(await readFile(path.join(source, 'package.json')));
    if (template.version !== version)
      throw new Error('模板版本与生成器不一致');
    if (template.engines?.node !== engines.node)
      throw new Error(`${framework} 模板与生成器的 Node.js 版本要求不一致`);
    const destination = path.join(temp, framework);
    await copyTemplate(source, destination);
    pins[framework] = await digest(destination);
  }
  await writeFile('src/pins.json', JSON.stringify(pins, null, 2) + '\n');
} finally {
  await rm(temp, { recursive: true, force: true });
}
