// The look at a surface that repeats, for orc make: the engine lays it on a wall three by three times, by a lamp from the side, and goes up to it.
import fs from 'node:fs';
import path from 'node:path';
import { hold } from './clips.mjs';
import { inLine } from './line.mjs';
import { move } from './move.mjs';
import { viewer } from './model.mjs';
import { drawings, Stage } from './stage.mjs';
import { HOME } from './tools.mjs';

const WIDTH = 960, HEIGHT = 600, LENS = 50, NEAR = 0.5;

/** Four pictures of { color, relief, surface } on one sheet, written to `out`. One unit there is one sheet of `metres`. Gives what the engine found wrong. */
export async function lookAtSurface(pictures, metres, out) {
  return inLine(path.join(HOME, 'viewer'), 'orc make', async () => {
    const { game, bytes } = await viewer('surface'), half = Math.tan(LENS / 2 * Math.PI / 180), near = NEAR / metres, far = 1.5 / half * HEIGHT / WIDTH * 0.99, taken = [];
    // where the eye is, how far before the wall, and the lamp: where, how far before the wall, how bright; and how much light there is without it
    const shots = [
      ['3 x 3, a lamp from the side', [0, 0], far, [-1.7, 0.6, 0.55], 6, 0.12],
      ['3 x 3, even light: does a spot come back?', [0, 0], far, [0, 0, 2], 0, 1],
      [`from ${NEAR} m, a lamp from the side`, [0.12, 0.2], near, [0.12 - near * 0.9, 0.2 + near * 0.35, near * 0.32], 3 * near, 0.6],
      [`from ${NEAR} m, where four sheets meet`, [0.5, 0.5], near, [0.5 - near * 0.9, 0.5 + near * 0.35, near * 0.32], 3 * near, 0.6],
    ];
    const stage = await Stage.open(game, bytes, { width: WIDTH, height: HEIGHT, level: 'high', files: Object.fromEntries(Object.entries(pictures).map(([k, b]) => [`${k}.jpg`, b])), warm: drawings(4) });
    try {
      for (const [label, [x, y], z, [lx, ly, lz], bright, day] of shots) {
        if (!(await stage.do('start', { seed: '1', level: 1, orders: [hold('lamp', [lx, ly], [lz, bright], day)] }) && await stage.do('go', 1) && await stage.do('look', [x, y, z], [x, y, 0], LENS) && await stage.do('draw'))) break;
        taken.push({ png: await stage.bare(), label });
      }
      const problems = await stage.problems();
      if (taken.length === shots.length) { fs.mkdirSync(path.dirname(out), { recursive: true }); const next = `${out}.${process.pid}`; fs.writeFileSync(next, await stage.sheet(taken, { width: WIDTH, height: HEIGHT, columns: 2 })); move(next, out); }
      return problems;
    } finally { await stage.close(); }
  });
}
