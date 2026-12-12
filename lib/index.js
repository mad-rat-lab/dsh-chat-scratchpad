// One scratchpad folder per chat: dsh creates it, tells the model its path, and refuses file-tool writes to Temp.
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { chatId, inside, tempRoots, toAbsolute } from './paths.js';

export const name = 'scratchpad';
export const inject = ['systemPrompt', 'tools', 'workingDirectory', 'sessions'];
const FILE_TOOLS = new Set(['write', 'edit']);

export function apply(ctx, config = {}) {
  const folder = config.folder ?? '.scratch';
  if (typeof folder !== 'string' || !folder || folder === '.' || folder === '..' || isAbsolute(folder) || basename(folder) !== folder) throw new Error('scratchpad: folder must be a plain folder name');
  const pads = new WeakMap(); // session -> folder; fixed for the life of the chat

  /** Subagents share the folder of the chat that started them. */
  const owner = session => {
    const seen = new Set();
    let s = session, id = session.id;
    while (s?.header?.origin === 'subagent' && s.header.parentSession && !seen.has(s.id)) {
      seen.add(s.id); id = s.header.parentSession; s = ctx.sessions.get(id);
    }
    return { id, header: s?.header ?? session.header };
  };
  const rootOf = ({ id, header }, session) => {
    const cwd = header?.cwd ?? ctx.workingDirectory.get(session);
    let list = [];
    try { list = ctx.get('workspaceRegistry')?.list() ?? []; } catch { /* no workspaces in this profile */ }
    const ws = list.find(w => w.sessionIds?.includes(id)) ?? list.filter(w => inside(cwd, w.path)).sort((a, b) => b.path.length - a.path.length)[0];
    return ws && inside(cwd, ws.path) ? ws.path : cwd;
  };
  const padOf = session => {
    let pad = pads.get(session);
    if (!pad) { const o = owner(session); pads.set(session, pad = join(rootOf(o, session), folder, chatId(o.id))); }
    return pad;
  };
  const create = pad => {
    mkdirSync(pad, { recursive: true });
    try { writeFileSync(join(pad, '..', '.gitignore'), '*\n', { flag: 'wx' }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
  };

  // The text never changes during a chat, so the model server can keep reusing what it has already read.
  ctx.systemPrompt.context({
    name: 'scratchpad:current',
    order: ctx.systemPrompt.getContextOrder('WORKING_DIRECTORY') + 1,
    required: true,
    interpolate: false,
    text: ({ agent }) => {
      if (!agent?.session) return '';
      const pad = padOf(agent.session);
      return `Scratchpad directory for this chat: ${JSON.stringify(pad)}. It already exists.\n`
        + 'Always put temporary files there: notes, progress files, drafts, helper scripts, downloads and intermediate results. Never use the system temp directory, and do not leave temporary files elsewhere in the workspace.\n'
        + 'Put finished files the user asked for in the current working directory, or in the folder the user named, not in the scratchpad. Edit existing files where they are. When you mention a file, give its full path.';
    },
  });

  ctx.on('agent/pre-step', async ({ agent }, next) => {
    if (agent?.session) try { create(padOf(agent.session)); } catch (e) { ctx.logger?.warn?.(`scratchpad: cannot create the folder: ${e.message}`); }
    return next();
  });

  // Before approval, so the user is never asked about a write that is then refused.
  ctx.on('tools/pre-execute', async (exec, next) => {
    const target = exec.arguments?.file_path, session = exec.agent?.session;
    if (!FILE_TOOLS.has(exec.name) || typeof target !== 'string' || !session) return next();
    const pad = padOf(session), cwd = ctx.workingDirectory.get(session), path = toAbsolute(target, cwd);
    // A workspace that itself lies in Temp stays usable.
    if (tempRoots().some(t => inside(path, t)) && !inside(path, pad) && !inside(path, rootOf(owner(session), session))) {
      return { kind: 'deny', reason: `Temporary files go in this chat's scratchpad, not the system temp directory. Write to ${JSON.stringify(join(pad, basename(path)))} instead.` };
    }
    return next();
  }, { prepend: true });
}
