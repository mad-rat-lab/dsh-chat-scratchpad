import { tmpdir } from 'node:os';
import { isAbsolute, posix, relative, resolve, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { existsSync, realpathSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';

const win = process.platform === 'win32';

/** The real location of a path that may not exist yet: links and Windows short names are followed. */
function real(p) {
  let head = p, tail = [];
  while (!existsSync(head)) { const up = dirname(head); if (up === head) return p; tail.unshift(basename(head)); head = up; }
  try { return join(realpathSync.native(head), ...tail); } catch { return p; }
}

/** Absolute path for what a model wrote: relative to `cwd`, and Git Bash spellings such as /c/x or /tmp/x. */
export function toAbsolute(p, cwd) {
  if (win && /^\/[a-z](\/|$)/i.test(p)) p = `${p[1]}:/${p.slice(3)}`;
  else if (win && /^\/tmp(\/|$)/i.test(p)) p = join(tmpdir(), p.slice(4));
  return real(isAbsolute(p) ? resolve(p) : resolve(cwd, p));
}

export function inside(p, dir) {
  const fold = s => (win ? s.toLowerCase() : s), r = relative(fold(real(resolve(dir))), fold(real(resolve(p))));
  return r === '' || (r !== '..' && !r.startsWith(`..${sep}`) && !isAbsolute(r));
}

export const tempRoots = () => (win ? [tmpdir()] : [tmpdir(), posix.resolve('/tmp')]);

/** Short and stable, so a model copies it without mistakes. */
export const chatId = sessionId => createHash('sha256').update(String(sessionId)).digest('hex').slice(0, 8);
