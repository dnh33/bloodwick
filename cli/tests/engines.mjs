// For the tests of versions: a made-up engine in Git, with one package `kit` and one starter, the test game. It can be
// changed and committed, and games made with it.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { throwAway } from '../lib/cache.mjs';
import { below } from './windows.mjs';

const HERE = import.meta.dirname, ORC = path.join(HERE, '../orc.mjs');
export function engine() {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-engine-')), repo = path.join(at, 'engine');
  const file = (f) => path.join(repo, f), put = (f, t) => { fs.mkdirSync(path.dirname(file(f)), { recursive: true }); fs.writeFileSync(file(f), t); };
  const git = (...a) => { const r = spawnSync('git', ['-C', repo, '-c', 'user.name=test', '-c', 'user.email=test@example.com', '-c', 'core.hooksPath=/dev/null', '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' }); if (r.status !== 0) throw Error(r.stderr); return r.stdout.trim(); };
  /** The engine's next state, committed: { version, pace, log, more }. */
  const release = ({ version, kit = 'namespace kit\n/// How far a step goes.\npub fn pace() -> f32 { 0.0625 }\n', log = '', more = {} }) => {
    put('cli/package.json', JSON.stringify({ version }));
    put('kit/kit.blood', kit);
    put('CHANGELOG.md', `# Changes\n\n## Unreleased\n\n${log}`);
    for (const [f, t] of Object.entries(more)) if (t === null) fs.rmSync(file(f)); else put(f, t);
    git('add', '-A');
    git('commit', '-q', '-m', version);
    return git('rev-parse', 'HEAD');
  };
  fs.cpSync(path.join(HERE, 'fixture'), file('starters/square'), { recursive: true });
  const game = fs.readFileSync(file('starters/square/game/game.blood'), 'utf8'), manifest = fs.readFileSync(file('starters/square/game/package.blood'), 'utf8');
  put('starters/square/game/game.blood', game.replace('g.x += 0.0625', 'g.x += kit.pace()'));
  put('starters/square/game/package.blood', manifest.replace('caps: []', 'caps: []\n    deps: [Dep { name: "kit" }]'));
  put('kit/package.blood', 'Package { name: "kit", caps: [] }\n');
  put('kit/example/game/package.blood', manifest);
  put('kit/example/game/web.blood', fs.readFileSync(file('starters/square/game/web.blood')));
  for (const f of ['LICENSE-MIT', 'LICENSE-APACHE', 'THIRD-PARTY-NOTICES.md', 'cli/CONTRACT.md', 'docs/first-page.md', 'docs/blood.md', 'docs/looks.md', 'docs/models.md', 'package.lock', 'starters/art/sculpt.mjs', 'starters/art/jpeg.mjs', 'starters/art/milestone.mjs', 'starters/art/creases.mjs', 'starters/art/surfaces.mjs']) put(f, 'text\n');
  put('docs/AGENTS.template.md', '# AGENTS.md\n\nRules\n');
  put('workspace.blood', 'Workspace { members: ["packages/*", "kit"] }\n');
  fs.mkdirSync(repo, { recursive: true });
  spawnSync('git', ['init', '-q', repo]);

  const env = { ...process.env, ORC_REPO: repo };
  /** { code, json, said }, in the folder of a game or beside the engine. */
  const orc = (folder, args, more = {}) => new Promise((done) => {
    const c = spawn(process.execPath, [ORC, ...args, '--json'], { cwd: path.join(at, folder), env: { ...env, ...more }, stdio: ['ignore', 'pipe', 'pipe'] }), out = [], err = [];
    c.stdout.on('data', (d) => out.push(d));
    c.stderr.on('data', (d) => err.push(d));
    c.on('close', (code, signal) => { const text = Buffer.concat(out).toString(); let json = null; try { json = JSON.parse(text); } catch { /* killed */ } done({ code, signal, json, said: `${text}${Buffer.concat(err)}` }); });
  });
  return {
    at, file, git, release, orc,
    game: async (name) => { const r = await orc('.', ['new', name, '--from', 'square']); if (r.code !== 0) throw Error(r.said); },
    copy: (from, to) => fs.cpSync(path.join(at, from), path.join(at, to), { recursive: true }),
    in: (name, f) => path.join(at, name, f),
    read: (name, f) => fs.readFileSync(path.join(at, name, f), 'utf8'),
    /** Every file of a game with its text, without what orc keeps for itself. */
    all: (name) => Object.fromEntries(fs.readdirSync(path.join(at, name), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => below(path.join(at, name), path.join(e.parentPath, e.name))).filter((f) => !/^(\.orc|\.blood)\//.test(f)).sort().map((f) => [f, fs.readFileSync(path.join(at, name, f), 'latin1')])),
    end: () => throwAway(at),
  };
}
