import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/**
 * Create an empty temporary directory and return a function that removes it.
 *
 * @returns {Promise<{ directory: string, cleanup: () => Promise<void> }>} Directory and cleanup.
 */
export async function createTempDirectory() {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'copy-tab-urls-test-'));
  return { directory, cleanup: () => rm(directory, { recursive: true, force: true }) };
}

/**
 * Write a tree of files below a directory, creating folders as needed.
 *
 * @param {string} root - Directory to write into.
 * @param {Record<string, string>} files - File contents keyed by POSIX relative path.
 * @returns {Promise<void>}
 */
export async function writeFileTree(root, files) {
  for (const [relativePath, contents] of Object.entries(files)) {
    const filePath = path.join(root, ...relativePath.split('/'));
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, contents);
  }
}
