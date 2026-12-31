// The sheet that a model is judged by: a photo, the best model there is and this one, all three in the light of the game itself and as far away as a
// player comes. The light is no guess: the game is built once more with `cli/viewer/stand/stand.blood` in front of it, plays to the moment that was
// asked for, draws its picture, and then only its light is left standing.
import fs from 'node:fs';
import path from 'node:path';
import { CLI } from './browser.mjs';
import { beginnings, flatten, readGlb } from './glb.mjs';
import { atRest } from './figure.mjs';
import { remove } from './move.mjs';
import { bringPackages, build, filesIn } from './project.mjs';
import { Stage } from './stage.mjs';
import { stopped } from './say.mjs';
import { Instance } from '../web/game.js';
import { reheaded } from './finish.mjs';
import { inLine } from './line.mjs';
import { viewer } from './model.mjs';
import { HOME } from './tools.mjs';

/** Metres from the eye to the nearest side of the model: in the hand, before one's feet, across a room. */
export const FAR = [0.5, 1.5, 4];
const WIDTH = 520, HEIGHT = 400, ORDER = 71077;
/** A screen of this height is what a player has. The pictures are pieces of it, nearly dot for dot, so that a surface looks neither finer nor coarser
 *  than it does there. From 1.5 m on the piece grows until the whole model is in it. */
const SCREEN = 1080;
const LEVELS = ['low', 'medium', 'high'];

/** The game's folder for this, brought up to date. What Blood built there before is kept, so the second time is quick. */
async function prepare(game) {
  const at = path.join(game, '.orc/judge'), web = fs.readFileSync(path.join(game, 'game/web.blood'), 'utf8'), play = /plain\.about<(\w+)>/.exec(web)?.[1];
  if (!play) throw stopped('game/web.blood doesn\'t name the game\'s type', 'It is the file that orc new wrote: bring it back, or copy engine/kit/example/game/web.blood.', 'game/web.blood');
  if (fs.lstatSync(path.join(game, '.orc'), { throwIfNoEntry: false })?.isSymbolicLink() || fs.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink()) throw stopped('.orc/judge is a link to somewhere else', 'Take it away: orc makes the folder itself.');
  await bringPackages(game);      // before the copy: what the lock names comes along
  for (const d of ['game', 'engine']) {
    remove(path.join(at, d));
    // the pictures of surfaces are served out of the game itself
    for (const f of filesIn(path.join(game, d))) if (!/\.(jpg|png|glb|md)$/.test(f)) { const to = path.join(at, d, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(game, d, f), to); }
  }
  for (const f of ['workspace.blood', 'package.lock']) if (fs.existsSync(path.join(game, f))) fs.copyFileSync(path.join(game, f), path.join(at, f));
  // packages of the game's own, beside game/ and engine/
  const space = fs.readFileSync(path.join(game, 'workspace.blood'), 'utf8'), beside = new Set([...space.replace(/\/\/.*/g, '').matchAll(/"([^"]+)"/g)].map(([, m]) => m.replace(/^(\.\/)+/, '').split('/')[0]).filter((d) => !['game', 'engine', 'assets'].includes(d) && /^[\p{L}\p{N}_-]+$/u.test(d) && fs.lstatSync(path.join(game, d), { throwIfNoEntry: false })?.isDirectory()));
  for (const d of beside) { remove(path.join(at, d)); for (const f of filesIn(path.join(game, d))) { const to = path.join(at, d, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(game, d, f), to); } }
  const own = (s) => s.replace(/\bPlay\b/g, play);
  fs.writeFileSync(path.join(at, 'game/orc_stand.blood'), own(fs.readFileSync(path.join(CLI, 'viewer/stand/stand.blood'), 'utf8')));
  fs.writeFileSync(path.join(at, 'game/web.blood'), web.replaceAll(`<${play}>`, '<OrcStand>'));
  // a game may put a helper of its own between, in any file: whoever asks the painter for the game has to ask for the same type, or the game stops with
  // "taken out of its place as another type". Only the painter's calls: a kit.run<Play> of the game's own means its own type.
  const calls = new RegExp(`(\\bplain\\s*\\.\\s*\\w+\\s*<\\s*(?:game\\s*\\.\\s*)?)${play}(?=\\s*>)`, 'g');
  for (const f of filesIn(path.join(at, 'game'))) if (f.endsWith('.blood')) { const to = path.join(at, 'game', f), was = fs.readFileSync(to, 'utf8'), now = was.replace(calls, '$1OrcStand'); if (now !== was) fs.writeFileSync(to, now); }
  return at;
}

/** `points`: corners and the middles of triangles, to know how near one may come. */
const shaped = (file) => {
  // its lowest point on the floor, wherever its own zero is: rocks and pillars have it in their middle
  const under = flatten(readGlb(file)).box.lo[1], bytes = under ? reheaded(file, (json) => { const first = beginnings(json); json.nodes.push({ name: 'orc stand', translation: [0, -under, 0], children: first }); json.scenes = [{ nodes: [json.nodes.length - 1] }]; json.scene = 0; }) : file, { box, points, triangles } = flatten(readGlb(bytes));
  return { bytes, under, ...box, points: [...points, ...triangles.map((t) => [0, 1, 2].map((k) => (points[t[0]][k] + points[t[1]][k] + points[t[2]][k]) / 3))] };
};
/** A model as it stands there: { bytes, lo, hi, points, under }. `under`: how far it was let down. A figure stands at rest, `tall` metres high, its front ahead like any other. */
export async function standing(bytes, tall) {
  const glb = readGlb(bytes);
  if (!glb.json.skins?.length) return shaped(bytes);
  const rest = await inLine(path.join(HOME, 'viewer'), 'orc judge', async () => {
    const { module } = await viewer('figure'), ask = (name, read) => { const i = new Instance(module), at = i.alloc(bytes.length); i.bytes(at, bytes.length).set(bytes); return read(i, name, at, bytes.length); };
    const card = JSON.parse(ask('orc_card', (i, ...a) => i.text(...a)));
    if (card.what) throw stopped(card.what, card.fix, 'the figure');
    return atRest(ask('orc_at_rest', (i, ...a) => Uint8Array.from(i.receive(...a))), card.faces);
  });
  if (!rest) throw stopped('at rest nothing of the figure has any size', 'orc model says more.', 'the figure');
  const { lo, hi } = flatten(readGlb(rest.glb)).box, by = tall / (hi[1] - lo[1]), sized = reheaded(rest.glb, (json) => { for (const n of json.nodes) n.scale = [by, by, by]; });
  return shaped(sized);
}

/** Where the game stops because two types were mixed up, it may be this file's doing: what the game can change about it. */
export const mixed = (problems) => problems.map((p) => (p.kind === 'trap' && /another type/.test(p.what) ? { ...p, fix: `${p.fix} If the game plays without stopping, it is about orc judge: it puts a type of its own in the place of the game's wherever game/ calls the painter by name, as in plain.commands<Play>(h, mut out). Write the call like that, and not through a generic function of your own.` } : p));

/** Draws the sheet. `ours`, `best`: as `standing` gives them, best may be null; `photo`: { bytes, type } or null; `play`: one that was read, or null, and `at` the step
 *  at which its light is taken; `stand`: where the model stands, or null for two metres before the player's eyes; `near`: what the nearest picture looks
 *  at, metres from the model's own zero. Gives { png, light, where } or { problems }. */
export async function drawSheet(game, { ours, best, photo, play, at, stand, near, names }) {
  const models = [ours, ...(best ? [best] : [])], home = await prepare(game), made = await build(home);
  if (!made.module) return { problems: made.problems };
  const files = { 'orc-judged.glb': models[0].bytes, 'orc-beside.glb': (models[1] ?? models[0]).bytes };
  const stage = await Stage.open(game, made.bytes, { width: WIDTH, height: HEIGHT, level: LEVELS[play?.level ?? 2], seed: play?.seed ?? 1n, files, warm: 6 });
  const wrong = async () => ({ problems: mixed(await stage.problems()) });
  try {
    if (!stage.stands || (play && !await stage.do('start', { seed: String(play.seed), level: play.level, orders: play.orders }))) return wrong();
    for (let step = 0; step < at;) { const r = await stage.do('go', Math.min(300, at - step)); if (!r) return wrong(); step += r.gone; if (r.over) break; }
    const first = await stage.do('draw');
    if (!first) return wrong();
    const { eye, ahead, lens } = first.camera, flat = Math.hypot(ahead[0], ahead[2]), way = flat > 1e-3 ? [ahead[0] / flat, ahead[2] / flat] : [0, -1];
    const spot = stand ?? eye.map((x, k) => x + ahead[k] * 2), half = Math.tan(Math.min(75, Math.max(35, lens)) / 2 * Math.PI / 180), taken = [];
    for (const [shown, m] of models.entries()) {
      const high = m.hi[1] - m.lo[1], middle = m.lo.map((x, k) => (x + m.hi[k]) / 2), base = [spot[0], stand ? spot[1] : spot[1] - high / 2, spot[2]];
      // its front to the player, a quarter of a right angle aside, as one sees most of a thing
      const turn = Math.atan2(way[0], way[1]) + 0.4, [c, s] = [Math.cos(turn), Math.sin(turn)], turned = ([x, y, z]) => [x * c + z * s, y, z * c - x * s];
      // `turn` is about the model's own zero, so that is put where its middle comes to stand on the spot
      const off = turned(middle), zero = [base[0] - off[0], base[1] - m.lo[1], base[2] - off[2]], place = (p) => turned(p).map((x, k) => zero[k] + x), deep = Math.hypot(m.hi[0] - m.lo[0], m.hi[2] - m.lo[2]) / 2, upright = high > 1 && deep < high * 0.6;
      // how far what one looks at stands out towards the eye: a face less than the feet, and a snout more
      const before = (aim) => {
        let most = -Infinity;
        for (const p of m.points) { const q = place(p).map((x, k) => x - aim[k]), out = -(q[0] * way[0] + q[2] * way[1]); if (Math.hypot(q[0] + way[0] * out, q[1], q[2] + way[1] * out) < 0.15) most = Math.max(most, out); }
        return Number.isFinite(most) ? most : deep;
      };
      if (!await stage.do('start', { seed: '1', level: 1, orders: [{ kind: 'hold', held: [], look: [zero[0], zero[1]].map((v) => v * 180 / Math.PI), point: [zero[2], turn], wheel: ORDER + shown, steps: 1 }] }) || !await stage.do('go', 1)) return wrong();
      for (const far of FAR) {
        // a player stands: things below the eyes are looked at from above, and near an upright one, such as a man or a door, it is the part before his face that counts
        const aim = place(far !== FAR[0] ? middle : near ? [near[0], near[1] - m.under, near[2]] : [middle[0], upright ? Math.min(high * 0.92, 1.6) + m.lo[1] : middle[1], middle[2]]), d = far + (far === FAR[0] ? before(aim) : deep);
        const from = [aim[0] - way[0] * d, aim[1] + (high > 1 ? 0.05 : 0.3) * d, aim[2] - way[1] * d], whole = Math.max(high, deep * 2 * HEIGHT / WIDTH) / 2 * 1.2 / d;
        const seen = far === FAR[0] ? half / 2 : Math.min(half * 1.2, Math.max(half * HEIGHT / SCREEN, whole));
        if (!await stage.do('look', from, aim, Math.atan(seen) * 2 * 180 / Math.PI)) return wrong();
        const drawn = await stage.do('draw');
        if (!drawn) return wrong();
        if (drawn.problem) return { problems: [{ where: names[shown], what: drawn.problem, fix: 'orc model says more about the file.' }] };
        taken.push({ png: await stage.bare(), label: `${names[shown]}, ${far} m` });
      }
    }
    const own = mixed(await stage.problems());
    if (own.length) return { problems: own };
    const { png, light } = await lay(await stage.desk(), taken, photo, best ? 3 : 2);
    return { png, light, where: spot.map((x) => Number(x.toFixed(2))) };
  } finally { await stage.close(); }
}

/** Photo, best and ours side by side, the three distances below each other. `light`: how bright the model at 1.5 m is, 0 to 1. */
async function lay(desk, taken, photo, columns) {
  const { b64, light, wrong } = await desk.evaluate(async ({ taken, photo, columns, W, H, rows }) => {
    const c = new OffscreenCanvas(columns * (W + 6) - 6, rows * (H + 6) - 6), g = c.getContext('2d'), load = async (t, kind) => createImageBitmap(new Blob([Uint8Array.from(atob(t), (ch) => ch.charCodeAt(0))], { type: kind }));
    const say = (text, x, y) => { g.font = 'bold 17px sans-serif'; g.fillStyle = '#000c'; g.fillRect(x, y, g.measureText(text).width + 14, 26); g.fillStyle = '#fff'; g.fillText(text, x + 7, y + 19); };
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#222'; g.fillRect(0, 0, W, c.height);
    if (photo) { let p; try { p = await load(photo.data, photo.type); } catch { return { wrong: true }; } const k = Math.min(W / p.width, c.height / p.height); g.imageSmoothingQuality = 'high'; g.drawImage(p, (W - p.width * k) / 2, (c.height - p.height * k) / 2, p.width * k, p.height * k); }
    say(photo ? 'PHOTO of a real one' : 'NO PHOTO was given', 0, 0);
    let light = 0;
    // the first three are ours, and stand on the right
    for (const [i, t] of taken.entries()) {
      const x = (i < rows ? columns - 1 : 1) * (W + 6), y = (i % rows) * (H + 6), im = await load(t.png, 'image/png'); g.drawImage(im, x, y); say(t.label, x, y);
      if (i === 1) { const d = g.getImageData(x + W * 0.3, y + H * 0.3, W * 0.4, H * 0.4).data; for (let k = 0; k < d.length; k += 4) light += (d[k] * 0.2126 + d[k + 1] * 0.7152 + d[k + 2] * 0.0722) / 255; light /= d.length / 4; }
    }
    const bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return { b64: btoa(s), light };
  }, { taken: taken.map((t) => ({ png: t.png.toString('base64'), label: t.label })), photo: photo && { data: photo.bytes.toString('base64'), type: photo.type }, columns, W: WIDTH, H: HEIGHT, rows: FAR.length });
  if (wrong) throw stopped('the photo can\'t be read', 'It has to be a .jpg, .png or .webp that a browser shows.');
  return { png: Buffer.from(b64, 'base64'), light };
}
