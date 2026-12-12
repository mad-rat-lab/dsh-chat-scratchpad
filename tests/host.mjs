// Runs against the installed dsh: ELECTRON_RUN_AS_NODE=1 "DeepSeek Harness.exe" tests/host.mjs <app.asar> <empty folder outside Temp>
import { registerHooks } from 'node:module'; import { pathToFileURL } from 'node:url'; import fs from 'node:fs'; import { join } from 'node:path'; import { tmpdir } from 'node:os'; import assert from 'node:assert/strict';
const [, , ASAR, WORK] = process.argv, anchor = pathToFileURL(ASAR + '/dsh/x.js').href;
registerHooks({ resolve(s, c, n) { return s.startsWith('@deepseek-ai/') && !(c.parentURL || '').includes('app.asar') ? n(s, { ...c, parentURL: anchor }) : n(s, c); } });
const mod = async n => { const m = await import('@deepseek-ai/' + n); return m.default ?? m; };
const { Context } = await import('@deepseek-ai/cordis'); const ctx = new Context();
for (const [n, c] of [['dsh-system-prompt'], ['dsh-tools'], ['dsh-tool-executor-native'], ['dsh-session-projection'], ['dsh-session'], ['dsh-fs-local'], ['dsh-working-directory', { defaultDirectory: WORK }], ['dsh-tool-fs']]) { await ctx.plugin(await mod(n), c ?? {}); }
const wait = ms => new Promise(r => setTimeout(r, ms)); await wait(300);
await ctx.plugin(await import('../lib/index.js'), {}); await wait(300);
const { SessionId } = await import('@deepseek-ai/dsh-session');
const mk = async (header = {}) => { const id = SessionId('session-' + crypto.randomUUID()); const session = await ctx.get('sessions').create(id, { meta: { cwd: WORK, ...header } }); return { id, ctx, session, inbox: { nextStep: [] } }; };
const tools = ctx.get('tools'), signal = new AbortController().signal;
console.log('tools', tools.schemas().map(t => t.name).join());
const text = async agent => { const toolSet = await tools.resolve({ agent, modelSelection: {}, signal }); const a = await ctx.get('systemPrompt').assemble({ scope: agent, agent, toolSet, signal }); return a.contexts.find(c => c.name === 'scratchpad:current')?.text; };
let n = 0;
const write = async (agent, file_path) => { const toolSet = await tools.resolve({ agent, modelSelection: {}, signal }); const r = await tools.execute({ calls: [{ type: 'toolCall', id: 'c' + ++n, name: 'write', arguments: JSON.stringify({ file_path, content: 'x' }) }], agent, toolSet, signal }); const x = JSON.stringify(r); return { x, denied: /scratchpad, not the system temp/.test(x) }; };
const a = await mk(), b = await mk(), sub = await mk({ parentSession: a.id, origin: 'subagent' });
const ta = await text(a), pad = JSON.parse(ta.match(/"(?:[^"\\]|\\.)*"/)[0]); console.log(ta, '\n');
const check = (label, ok) => { console.log(ok ? 'PASS' : 'FAIL', label); if (!ok) process.exitCode = 1; };
check('text is identical on the next step', await text(a) === ta);
check('another chat gets another folder', await text(b) !== ta);
check('a subagent gets its parent folder', await text(sub) === ta);
await ctx.waterfall('agent/pre-step', { agent: a, messages: [], step: 1, signal }, () => Promise.resolve({ kind: 'enter', messages: [] }));
check('folder and .gitignore created', fs.existsSync(pad) && fs.readFileSync(join(pad, '..', '.gitignore'), 'utf8') === '*\n');
const bad = join(tmpdir(), 'dsh-scratchpad-test.txt');
for (const p of [bad, bad.replaceAll('\\', '/'), bad.toUpperCase(), '/tmp/dsh-scratchpad-test.txt']) { const r = await write(a, p); check('refused: ' + p, r.denied); }
console.log((await write(a, bad)).x.slice(0, 420));
check('nothing written to Temp', !fs.existsSync(bad));
for (const p of [join(pad, 'notes.md'), 'report.md', join(WORK, 'sub', 'final.md')]) { const r = await write(a, p); const f = p === 'report.md' ? join(WORK, p) : p; const ok = !r.denied && fs.existsSync(f); check('written: ' + p, ok); if (!ok) console.log(r.x.slice(0, 600)); }
const sub2 = await mk({ parentSession: sub.id, origin: 'subagent' }), fork = await mk({ parentSession: a.id });
check('a nested subagent gets the same folder', await text(sub2) === ta);
check('a forked chat gets its own folder', await text(fork) !== ta);
check('header cwd is really set', a.session.header.cwd === WORK && sub.session.header.parentSession === a.id);
check('refused: escape through ..', (await write(a, join(pad, 'x') + '\\..\\'.repeat(12) + bad.slice(3))).denied);
const call = async (agent, name, args) => { const toolSet = await tools.resolve({ agent, modelSelection: {}, signal }); return JSON.stringify(await tools.execute({ calls: [{ type: 'toolCall', id: 'c' + ++n, name, arguments: JSON.stringify(args) }], agent, toolSet, signal })); };
check('edit refused in Temp', /scratchpad, not the system temp/.test(await call(a, 'edit', { file_path: bad, old_string: 'x', new_string: 'y' })));
check('read in Temp is not touched', !/scratchpad, not the system temp/.test(await call(a, 'read', { file_path: bad })));
// A chat started in a subfolder of a registered workspace uses the workspace's scratchpad.
fs.mkdirSync(join(WORK, 'deep', 'er'), { recursive: true });
ctx.provide?.('workspaceRegistry'); ctx.set?.('workspaceRegistry', { list: () => [{ path: WORK, sessionIds: [] }] });
const d = await mk({ cwd: join(WORK, 'deep', 'er') }), td = await text(d);
check('registry is visible', !!ctx.get('workspaceRegistry'));
check('subfolder chat uses the workspace root', td.includes(JSON.stringify(join(WORK, '.scratch')).slice(1, -1)));
setTimeout(() => process.exit(), 100);
