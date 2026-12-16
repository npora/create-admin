import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

// Hash the exact filtered input before renaming or composing the project.
// Sorting and forward slashes make the result independent of the host OS.
export async function digest(directory) {
  const hash = createHash('sha256');
  async function visit(dir, prefix) {
    const entries = await readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    for (const file of entries) {
      const full = path.join(dir, file.name);
      const relative = prefix + file.name;
      if (file.isDirectory()) await visit(full, relative + '/');
      else if (file.isFile()) {
        const sum = createHash('sha256').update(await readFile(full)).digest('hex');
        hash.update(JSON.stringify([relative, sum]) + '\n');
      } else throw new Error('模板包含非普通文件。');
    }
  }
  await visit(directory, '');
  return hash.digest('hex');
}
