// A surface of the game's own (docs/examples/own-surface.blood): it builds, draws, does what it says, also under a clear layer, as glass, on thin
// things and in a polished floor, and a mistake in its text is told with its line.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
const EVERYWHERE = `        p.polish = .Some(kit.Polish {})
        p.add(kit.Thing { shape: .Ball, at: kit.vec3(-1.6, 0.5, 0.4), size: kit.vec3(0.6, 0.6, 0.6), color: kit.rgb(0x80A0C0), coat: 0.8, own: .Some(CRAWLS) })
        p.add(kit.Thing { shape: .Ball, at: kit.vec3(-1.2, 0.5, 1.6), size: kit.vec3(0.6, 0.6, 0.6), color: kit.rgb(0x80A0C0), rough: 0.05, metal: -0.3, own: .Some(CRAWLS) })
        p.add(kit.Thing { shape: .Box, at: kit.vec3(0.9, 0.5, 1.6), size: kit.vec3(0.5, 0.5, 0.01), color: kit.rgb(0x80C080), thin: true, own: .Some(CRAWLS) })
`;

test('a surface of the game\'s own draws everywhere, and a mistake in it is told with its line', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-own-')), from = path.join(at, 'from'), to = path.join(at, 'skin'), GAME = path.join(to, 'game/game.blood');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    // a new game with only what the example says it needs
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    const text = fs.readFileSync(path.join(REPO, 'docs/examples/own-surface.blood'), 'utf8');
    fs.writeFileSync(GAME, text);
    fs.writeFileSync(path.join(to, 'plays/skin.play'), 'expect skin = true\ntap skin\nwait 0.2s\nexpect skin = false\n');
    const checked = JSON.parse(orc(to, 'check', '--json').stdout);
    assert.equal(checked.verdict, 'pass', JSON.stringify(checked.problems));
    assert.equal(checked.hints, undefined, JSON.stringify(checked.hints));
    const see = (...more) => JSON.parse(orc(to, 'see', '--at', '5', '--size', '320x200', '--json', ...more).stdout);
    const last = '        p.of(.Wood)\n';
    assert.ok(text.includes(last));
    fs.writeFileSync(GAME, text.replace(last, last + EVERYWHERE));
    const all = see();
    assert.equal(all.verdict, 'pass', JSON.stringify(all.problems));
    fs.writeFileSync(GAME, text.replace('var out = o;\n  // measured', 'var out = nowhere;\n  // measured'));
    const wrong = see(), line = text.slice(0, text.indexOf('var out = o;\n  // measured')).split('\n').length;
    assert.ok(wrong.problems?.some((p) => p.where === `game/game.blood:${line}` && /nowhere/.test(p.what)), JSON.stringify(wrong.problems));
    fs.writeFileSync(GAME, text.replace('    fn surface() -> str { SURFACE }\n', ''));
    const none = see();
    assert.ok(JSON.stringify(none.problems ?? []).includes('no `fn surface`'), JSON.stringify(none));
  } finally { throwAway(at); }
});
