// Things that one looks through (docs/examples/clear-water.blood): they build and draw, what stands behind them is seen through them and only
// then, and they get on with everything else that is drawn after what is solid.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { throwAway } from '../lib/cache.mjs';
import { block, glb } from './glb.mjs';

const REPO = path.join(import.meta.dirname, '../..'), ORC = path.join(REPO, 'cli/orc.mjs');
const BALL = '        p.ball(kit.vec3(1.55, 0.36, -0.95), 0.16, kit.rgb(0xD03020))\n';
// A room with its mirror, a polished floor, flames, smoke, air, a film, a sign, a pane before the water, a view and a clear thing with all that can't show on it.
const EVERYTHING = `        p.room = .Some(kit.Room { low: kit.vec3(-6.0, -1.0, -6.0), high: kit.vec3(6.0, 4.0, 6.0), middle: kit.vec3(0.0, 1.5, 0.0) })
        p.polish = .Some(kit.Polish {})
        p.air = kit.Air { thick: 0.02 }
        p.film = kit.Film { open: 0.01 }
        p.flame(kit.vec3(-1.5, 1.0, 0.5), kit.rgb(0xFFB060), 6.0, 1.0, 0.02)
        p.fog(1, "fog", kit.vec3(0.0, 0.0, 0.0), kit.vec3(2.0, 0.3, 2.0), kit.Fog {})
        p.mark(kit.Mark { at: kit.vec3(-1.5, 0.0, 0.5), wide: 0.5, high: 0.5 })
        p.sign(kit.Sign { text: "BROOK", at: kit.vec3(-1.6, 0.6, 0.0) })
        p.add(kit.Thing { shape: .Model(0), at: kit.vec3(0.4, 0.2, 1.2) })
        p.add_worn(kit.Thing { shape: .Ball, at: kit.vec3(0.3, 0.2, 0.6), size: kit.vec3(0.3, 0.3, 0.3), own: .Some(ICE), clear: true, coat: 1.0, frost: 0.5 }, kit.Worn {})
        p.add(kit.Thing { shape: .Ball, at: kit.vec3(-0.6, 0.2, 0.9), size: kit.vec3(0.3, 0.3, 0.3), screen: .Some(0) })
        p.look_through(0, kit.camera(kit.vec3(2.0, 2.0, 2.0), kit.vec3(0.0, 0.0, 0.0), 60.0))
`;
const pane = glb([block([-0.4, 0, -0.02], [0.4, 0.8, 0.02], { name: 'pane', colour: [0.6, 0.7, 0.8, 0.3] })], (j) => { j.materials[0].alphaMode = 'BLEND'; });

test('one sees through clear things what stands behind them, whatever else is drawn', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'orc-clear-')), from = path.join(at, 'from'), to = path.join(at, 'brook'), GAME = path.join(to, 'game/game.blood');
  const orc = (cwd, ...args) => spawnSync(process.execPath, [ORC, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORC_WARM: '2' } });
  try {
    assert.equal(orc(at, 'new', from, '--from', 'space').status, 0);
    // a new game with only what the example says it needs
    for (const f of ['engine', 'workspace.blood', 'package.lock', 'AGENTS.md', 'CREDITS.md', 'game/package.blood', 'game/web.blood']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
    for (const d of ['assets', 'plays']) fs.mkdirSync(path.join(to, d));
    const text = fs.readFileSync(path.join(REPO, 'docs/examples/clear-water.blood'), 'utf8');
    assert.ok(text.includes(BALL));
    fs.writeFileSync(GAME, text);
    fs.writeFileSync(path.join(to, 'plays/clear.play'), 'expect clear = true\ntap clear\nwait 0.2s\nexpect clear = false\n');
    const checked = JSON.parse(orc(to, 'check', '--json').stdout);
    assert.equal(checked.verdict, 'pass', JSON.stringify(checked.problems));
    assert.equal(checked.hints, undefined, JSON.stringify(checked.hints));
    const see = (game, name, ...more) => {
      fs.writeFileSync(GAME, game);
      const seen = JSON.parse(orc(to, 'see', '--at', '5', '--size', '320x200', '--json', '--out', name, ...more).stdout);
      assert.equal(seen.verdict, 'pass', `${name}: ${JSON.stringify(seen.problems)}`);
      return fs.readFileSync(path.join(to, name));
    };
    // straight before the ice, so that nothing of the ball stands out beside it, and its shadow neither
    const eye = ['--from', '1.4,0.5,0.9', '--to', '1.5,0.45,-0.7', '--lens', '20'], hidden = `        p.add(kit.Thing { shape: .Ball, at: kit.vec3(1.55, 0.36, -0.95), size: kit.vec3(0.32, 0.32, 0.32), color: kit.rgb(0xD03020), casts: false })\n`;
    const solid = text.replaceAll('clear: g.clear', 'clear: false'), look = (t, ball, name) => see(t.replace(BALL, ball), name, ...eye);
    assert.ok(!look(text, hidden, 'a.png').equals(look(text, '', 'b.png')), 'the ball in the ice is not seen');
    // and it is the clearness that shows it: in solid ice nobody knows of it
    assert.ok(look(solid, hidden, 'c.png').equals(look(solid, '', 'd.png')), 'something shines through solid ice');
    assert.ok(!see(text, 'e.png').equals(see(text.replaceAll(', 1.33)', ', 1.0)'), 'f.png')), 'water bends nothing');
    // ice that stands in the sea: the water is drawn over it by a shader of its own
    see(text.replace(BALL, '        p.sea = .Some(kit.Sea { level: 0.4 })\n'), 'sea.png');
    fs.writeFileSync(path.join(to, 'assets/pane.glb'), pane);
    const all = text.replace(`own: .Some(ICE), clear: g.clear, casts: false })\n`, (m) => m + EVERYTHING).replace('.action("clear"', '.views(1, 160, 120).model("pane.glb").action("clear"');
    assert.ok(all.includes('p.polish') && all.includes('.views('));
    for (const level of ['low', 'high']) see(all, `${level}.png`, '--level', level);
  } finally { throwAway(at); }
});
