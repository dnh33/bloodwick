// A surface of the game's own (docs/examples/own-surface.blood): it builds, draws, does what it says, also under a clear layer, as glass, on thin
// hair and in a polished floor, and a mistake in its text is told with its line.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';
import { block, glb } from './glb.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
const EVERYWHERE = `        p.polish = .Some(kit.Polish {})
        p.add(kit.Thing { shape: .Ball, at: kit.vec3(-1.6, 0.5, 0.4), size: kit.vec3(0.6, 0.6, 0.6), color: kit.rgb(0x80A0C0), coat: 0.8, own: .Some(CRAWLS) })
`;
// A pane of glass and a ribbon of hair have shaders of their own.
const pane = glb([block([-0.4, 0, -0.02], [0.4, 0.8, 0.02], { name: 'pane', colour: [0.6, 0.7, 0.8, 0.3] })], (j) => { j.materials[0].alphaMode = 'BLEND'; });
const ribbon = glb([{ name: 'ribbon', points: [[-0.02, 0, 0], [0.02, 0, 0], [0.02, 0.8, 0], [-0.02, 0.8, 0]], triangles: [[0, 1, 2], [0, 2, 3]], colour: [0.4, 0.2, 0.1, 1] }], (j) => { j.materials[0].name = 'Hair'; });
const model = (n, own) => `        p.add(kit.Thing { shape: .Model(${n}), at: kit.vec3(0.0, 0.5, 2.2), own: ${own} })\n`;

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
    // the light runs along the ribbon by the numbers that its corners were given: without them it looks another way
    const [by_uv, by_none] = [text, text.replace('fract(o.uv.x', 'fract(0.0')].map((t, i) => {
      fs.writeFileSync(GAME, t);
      const seen = see('--out', `uv-${i}.png`);
      assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
      return fs.readFileSync(path.join(to, `uv-${i}.png`));
    });
    assert.ok(!by_uv.equals(by_none), 'a surface of the game is not told `uv`');
    const last = '        p.of(.Wood)\n';
    assert.ok(text.includes(last));
    fs.writeFileSync(GAME, text.replace(last, last + EVERYWHERE));
    const all = see();
    assert.equal(all.verdict, 'pass', JSON.stringify(all.problems));
    // glass and hair: the game's surface makes them glow, so they look another way with it than without
    fs.writeFileSync(path.join(to, 'assets/pane.glb'), pane);
    fs.writeFileSync(path.join(to, 'assets/ribbon.glb'), ribbon);
    const with_models = text.replace('.action("skin"', '.model("pane.glb").model("ribbon.glb").action("skin"').replace('default: { return o; }', 'default: { var out = o; out.glow = vec3f(0.0, 3.0, 0.0); return out; }');
    for (const n of [0, 1]) {
      const [on, off] = ['.Some(3)', '.None'].map((own, k) => {
        fs.writeFileSync(GAME, with_models.replace(last, last + model(n, own)));
        const seen = see('--out', `${n}-${k}.png`);
        assert.equal(seen.verdict, 'pass', JSON.stringify(seen.problems));
        return fs.readFileSync(path.join(to, `${n}-${k}.png`));
      });
      assert.ok(!on.equals(off), `${['glass', 'hair'][n]} with the game's surface looks as without`);
    }
    fs.writeFileSync(GAME, text.replace('var out = o;\n  // measured', 'var out = nowhere;\n  // measured'));
    const wrong = see(), line = text.slice(0, text.indexOf('var out = o;\n  // measured')).split('\n').length;
    assert.ok(wrong.problems?.some((p) => p.where === `game/game.blood:${line}` && /nowhere/.test(p.what)), JSON.stringify(wrong.problems));
    fs.writeFileSync(GAME, text.replace('    fn surface() -> str { SURFACE }\n', ''));
    const none = see();
    assert.ok(JSON.stringify(none.problems ?? []).includes('no `fn surface`'), JSON.stringify(none));
  } finally { throwAway(at); }
});
