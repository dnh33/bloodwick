// Claude as the second pair of eyes of orc judge: through the Claude Code of whoever sits here, signed in as themselves.
// Nothing of it comes with orc: no key, no account, and nothing is sent to anybody but by that program.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { program } from './find.mjs';
import { remove, WINDOWS } from './move.mjs';

/** Claude Code's program, as [program, ...what stands before its own words]. npm on Windows leaves only a claude.cmd, which
 *  can't be started without a shell: then the package beside it says what stands behind it. */
export function theirs(env = process.env, { windows = WINDOWS } = {}) {
  const at = program('claude', env, { windows }); if (!windows || fs.existsSync(at)) return [at];
  const own = path.join(env.USERPROFILE ?? os.homedir(), '.local', 'bin', 'claude.exe'); if (fs.existsSync(own)) return [own];
  for (const d of (env.PATH ?? env.Path ?? '').split(';').map((x) => x.replaceAll('"', '')).filter((x) => path.isAbsolute(x) && fs.existsSync(path.join(x, 'claude.cmd')))) {
    const pack = path.join(d, 'node_modules', '@anthropic-ai', 'claude-code'); let bin; try { ({ bin } = JSON.parse(fs.readFileSync(path.join(pack, 'package.json'), 'utf8'))); } catch { continue; }
    const f = path.join(pack, typeof bin === 'string' ? bin : bin?.claude ?? ''); if (fs.statSync(f, { throwIfNoEntry: false })?.isFile()) return /\.exe$/i.test(f) ? [f] : [process.execPath, f];
  }
  return [at];
}
/** Whether Claude Code is here and signed in. Anything it doesn't say clearly counts as yes: then the first question tells. */
export function reach(claude = theirs(), env = process.env) {
  return new Promise((done) => {
    let said = ''; const [name, ...before] = [claude].flat(), p = spawn(name, [...before, 'auth', 'status'], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, env }), late = setTimeout(() => p.kill(), 15000);
    p.on('error', () => { clearTimeout(late); done({ claude: false, why: 'Claude Code is not here. Install it from https://claude.com/claude-code, run "claude" once to sign in, and begin again.' }); });
    p.stdout.on('data', (d) => { said += d; }); p.on('close', () => { clearTimeout(late); let out = false; try { out = JSON.parse(said).loggedIn === false; } catch { /* an older one, that says it in words */ } done(out ? { claude: false, why: 'Claude Code is here, but nobody is signed in. Run "claude" once, sign in, and begin again.' } : { claude: true }); });
  });
}

/** Asks one thing of Claude, without tools and in an empty folder. Gives { answer } or { why } there is none. */
export function ask({ text, picture, system, model, claude = theirs(), env = process.env }) {
  const room = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-judge-')), [name, ...before] = [claude].flat();
  fs.writeFileSync(path.join(room, 'system.txt'), system);
  return new Promise((done) => {
    const p = spawn(name, [...before, '-p', '--input-format=stream-json', '--output-format=stream-json', '--verbose', '--tools=', '--strict-mcp-config', '--setting-sources=',
      '--disable-slash-commands', '--no-session-persistence', '--system-prompt-file=system.txt', '--effort=medium', ...(model ? [`--model=${model}`] : [])], { cwd: room, windowsHide: true, env });
    let said = '', wrong = '';
    p.stdout.setEncoding('utf8').on('data', (d) => { said += d; });
    p.stderr.on('data', (d) => { wrong = (wrong + d).slice(-2000); });
    p.stdin.on('error', () => {});      // it ended before it read all: what it said tells why
    p.on('error', (e) => { wrong = e.message; });
    p.on('close', () => {
      try { remove(room); } catch { /* the system clears it one day */ }
      const end = said.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }).find((x) => x.type === 'result'), told = String(end?.result ?? '') || wrong.trim();
      done(end && !end.is_error ? { answer: told } : { why: told.slice(0, 300) || 'Claude Code ended without an answer' });
    });
    p.stdin.end(`${JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: picture.toString('base64') } }, { type: 'text', text }] } })}\n`);
  });
}
