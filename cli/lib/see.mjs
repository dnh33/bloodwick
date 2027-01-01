// orc see: what the game looks like, without a window and without a graphics card, and in numbers why it looks like that.
import fs from 'node:fs';
import path from 'node:path';
import { STEPS, isSound } from '../web/game.js';
import { LEVELS, longest, steps as readSteps } from '../web/play.js';
import { inLine } from './line.mjs';
import { move } from './move.mjs';
import { badLines, loadPlay } from './play.mjs';
import { build, findGame, short } from './project.mjs';
import { options, stopped, tell } from './say.mjs';
import { Stage } from './stage.mjs';
import { webm } from './webm.mjs';

/** Lamps and glowing things that found no room light nothing, and nobody sees why. */
const lights = (l) => (l?.all ? `, ${l.used} of ${l.all} lights${l.all > l.used ? ` (there is room for ${l.room} on this level, the others light nothing)` : ''}${l.casting ? `, ${l.cast} of ${l.casting} with \`casts\`` : ''}${l.reach < 100 ? `, and where too many reach the same place their light ends earlier, down to ${l.reach} % of its reach` : ''}` : '');

export const help = `orc see [PLAY] [--at TIME] [--from X,Y,Z --to X,Y,Z [--lens DEGREES]] [--size 1280x720] [--phone] [--no-words] [--out FILE] [--json]
orc see [PLAY] --strip 12 [--at TIME] [--for TIME]   so many pictures on one sheet, from the beginning to the end
orc see [PLAY] --film [--sound] [--at TIME] [--for TIME]
                                                     a film, 30 pictures a second (.webm). It says how long it takes, and when
                                                     it is ended early, what is there stays as a film
  --sound        with --film: with everything the game asks to be heard there, its rooms too, as a player hears it. It is mixed at
                 the end, so a film that is ended early has none. What only the game's own page plays is not in it
  One picture after the play has ended, or at the time --at. Without a play nobody touches the keys, and it is taken after 1s.
  SEVERAL IN ONE RUN, much quicker than one by one: --at 3s --at 16s, and --from .. --to .. as often as you like. Each camera
  takes each moment, and --from eyes is the player's own view among them:
    orc see win --at 3s --at 16s --from eyes --from 26,16,22 --to 0,1,-6
  A strip or a film begins at --at and is --for long: --strip 12 --at 7.6s --for 1s shows how feet go.
  --from, --to   a free camera there that looks there; without them the player's own eyes. It moves only the camera: what draw()
                 leaves out because the player can't see it is missing here, and the player's own hand hangs in the air
  --phone        as on a phone held sideways, 667x331 unless --size says otherwise: with the stick and the buttons for two thumbs, and
                 the words that the game has for them. Look there too: every game is played on phones
  --no-words     leaves out what the game writes over its picture
  --level low|medium|high   also with a play; low is the quickest
  --seed N       only without a play, which says its own
  --late         gets ready as the loading page does, with the places the game names, then counts the drawing programs that the
                 pictures asked for still need. Each would stop the picture for a player: it fails unless there are 0.
                 Parts marked .later come as they do on a line of 25 megabits a second, or of --line N, and it fails for
                 each thing that a picture of the play had to leave out because its model was still on the way, each
                 sound that was silent because of that, and each part that the picture had to stand still for
  Pictures go to .orc/see/ in the game's folder. --json tells the camera, what was drawn, the game's numbers and every error.
  It is drawn in software: good for looks and errors, and it says nothing about speed.`;

const place = (word, name) => {
  const v = (word ?? '').split(',').map(Number);
  if (v.length !== 3 || v.some((x) => !Number.isFinite(x)) || word.split(',').some((x) => !x.trim())) throw stopped(`--${name} ${word} is no place`, `Write three numbers in metres: --${name} 0,2,8`);
  return v;
};
const round = (x) => Math.round(x * 1000) / 1000;
const triple = (v) => v.map(round).join(', ');

/** Why there may be nothing to see. */
export function emptiness(seen, look) {
  const { camera: c, drawn: d } = seen;
  if (d.draws && look.colours > 1) return null;
  const base = `${d.words ? 'without the words on top ' : ''}the whole picture is one colour, ${look.most}`;
  if (!d.draws) return { what: 'the game drew nothing, only the background', fix: 'orc_draw wrote no draw command. Look whether it waits for something, such as a file, or whether its list of things is empty.' };
  return { what: `${base}, though ${d.triangles} triangles were drawn`, fix: `They are not where the camera looks: it is at ${triple(c.eye)} and looks along ${triple(c.ahead)}. Or they are behind the near distance (${round(c.near)}), seen from the back (front faces are counter-clockwise), have the same colour as the background, or the depth is the wrong way round (it is reversed: clear to 0, compare Greater). A free camera helps: orc see --from 0,20,30 --to 0,0,0` };
}

/** The cameras asked for: [eye, aim, lens] each, or null for the player's own eyes. */
export function cameras({ from = [], to = [], lens = [] }) {
  const free = from.filter((f) => f !== 'eyes');
  if (free.length !== to.length) throw stopped('--from and --to go together', 'Say where the camera is and what it looks at: --from 0,20,30 --to 0,0,0');
  if (lens.length > 1 && lens.length !== free.length) throw stopped(`there are ${lens.length} --lens for ${free.length} cameras`, 'Give one for all of them, or one for each --from in the same order.');
  const angles = lens.map(Number);
  if (free.length && angles.some((x) => !(x > 0 && x < 180))) throw stopped('--lens is an angle between 0 and 180 degrees', 'For example: --lens 60');
  let n = 0;
  return from.length ? from.map((f) => (f === 'eyes' ? null : [place(f, 'from'), place(to[n], 'to'), angles[angles.length > 1 ? n++ : (n++, 0)] ?? 60])) : [null];
}

export async function see(argv) {
  const { named, plain } = options(argv, { at: 'many', from: 'many', to: 'many', lens: 'many', size: true, out: true, strip: true, film: false, sound: false, for: true, seed: true, level: true, 'no-words': false, phone: false, late: false, line: true });
  const game = findGame();
  if (plain.length > 1) throw stopped('orc see looks at one play at a time', 'Name only one.');
  if (named.strip !== undefined && named.film) throw stopped('--strip and --film don\'t go together', 'Use one of them.');
  const line = named.line === undefined ? 25 : Number(named.line);
  if (named.line !== undefined && !(named.late && line > 0 && line <= 10000)) throw stopped(named.late ? `--line ${named.line} is no speed` : '--line goes only with --late', 'It is in megabits a second: orc see --late --line 10');
  if (named.sound && !named.film) throw stopped('--sound goes only with --film', 'Write: orc see --film --sound');
  const many = named.strip !== undefined || named.film, time = (k, word) => (word === undefined ? null : /^0+(\.0+)?s?$/.test(word) ? 0 : readSteps(word) ?? (() => { throw stopped(`--${k} ${word} is no time`, 'Write steps, such as 60, or seconds, such as 1.5s.'); })());
  const count = named.strip === undefined ? 0 : Number(named.strip);
  if (named.strip !== undefined && !(Number.isInteger(count) && count >= 2 && count <= 60)) throw stopped('--strip needs a number from 2 to 60', 'For example: --strip 12');
  if (!many && named.for !== undefined) throw stopped('--for is for a strip or a film', 'Use --at TIME to say when the picture is taken.');
  if (time('for', named.for) === 0) throw stopped('--for has to be longer than nothing', 'For example: --for 1s');
  const size = /^(\d+)x(\d+)$/.exec(named.size ?? (named.phone ? '667x331' : named.film ? '640x360' : many ? '480x270' : '1280x720'))?.slice(1).map(Number);
  if (!size || size.some((n) => n < 64 || n > 4096)) throw stopped('--size is written as 1280x720, from 64 to 4096', 'For example: --size 640x360');
  const eyes = cameras(named), moments = [...new Set((named.at ?? []).map((w) => time('at', w)))].sort((a, b) => a - b);
  if (many && (eyes.length > 1 || moments.length > 1)) throw stopped(`a ${named.film ? 'film' : 'strip'} has one beginning and one camera`, 'Several --at or --from are for single pictures: leave --strip or --film away.');
  const pictures = eyes.length * Math.max(1, moments.length);
  if (pictures > 60) throw stopped(`that is ${pictures} pictures`, 'At most 60 in one run.');
  const play = plain.length ? loadPlay(game, plain[0]) : null;
  if (play && named.seed !== undefined) throw stopped('a play says its own seed', 'Write it into its first lines: seed 7');
  if (named.level !== undefined && !(named.level in LEVELS)) throw stopped('a level is low, medium or high', 'For example: --level low');
  if (named.seed !== undefined && !/^\d+$/.test(named.seed)) throw stopped('a seed is a whole number', 'For example: --seed 7');
  if (play && named.level !== undefined) play.level = LEVELS[named.level];
  if (play?.wrong.length) return { verdict: 'fail', problems: badLines(play), lines: [] };

  return inLine(game, 'orc see', async (ended) => {
    const { bytes, module, problems } = await build(game);
    if (!module) return { verdict: 'fail', problems, lines: ['The game doesn\'t build, so there is nothing to see.'] };
    const [width, height] = size, seed = play?.seed ?? BigInt(named.seed ?? 1), level = play ? Object.keys(LEVELS)[play.level] : named.level ?? 'medium';
    const stage = await Stage.open(game, bytes, { width, height, seed, level, ownEnd: named.film, phone: named.phone });
    try { return await look(stage, { game, play, eyes, width, height, count, late: named.late && line, film: named.film, sound: named.sound, plain: named['no-words'], moments, long: time('for', named.for), out: named.out, ended }); } finally { await stage.close(); }
  });
}

async function look(stage, { game, play, eyes, width, height, count, late, film, sound, plain, moments, long, out, ended }) {
  const taken = [], lines = [], empties = [], hints = [], [eye] = eyes, at = moments[0] ?? null;
  let last = null, step = 0, over = false, judged = [];
  let counting = false;
  const finish = async (more = {}) => {
    const problems = [...await stage.problems(), ...(more.problems ?? [])];
    const made = counting ? await stage.do('late') : null;
    if (made) {
      lines.push(`programs made after loading: ${made.length}${made.map((m) => `\n  pipeline ${m.pipeline}, shader ${m.shader}, ${m.characters} characters${m.behind ? ', made behind the game and needed within 20 seconds: for a player it may not be there yet' : ''}${m.meanwhile ? `, until then ${m.meanwhile === 'left out' ? 'what it draws is left out' : 'it is drawn without the effect'}` : ''}`).join('')}`);
      if (made.length) problems.push({ where: 'after loading', what: `${made.length} drawing program${made.length > 1 ? 's were' : ' was'} made only when a picture needed ${made.length > 1 ? 'them' : 'it'}: ${[['left out', 'for a player things are missing meanwhile'], ['like another', 'for a player an effect is missing meanwhile'], [undefined, 'for a player the picture stands still meanwhile']].filter(([how]) => made.some((m) => m.meanwhile === how)).map(([, what]) => what).join(', and ')}`, fix: 'Name the place where it happens with `.place` in `about`, and draw in `draw_place` what will be there. Hair or glass that one sees in the first 20 seconds doesn\'t belong in `.later`: its programs are made behind the loading page only if its model is there.' });
      const lacks = await stage.do('lacks') ?? [], at = (n) => `${(n / STEPS).toFixed(2)}s`;
      if (lacks.length) lines.push(`things and sounds left out because their file was still on the way, on a line of ${late} megabits a second:${lacks.map((l) => `\n  ${l.file}: ${l.things} at once, first at ${at(l.from)}, for ${at(l.steps)} in all`).join('')}`);
      for (const l of lacks) problems.push({ where: `assets/${l.file}`, what: isSound(l.file) ? `a sound was silent at ${at(l.from)}, because its file was still on the way` : `${l.things > 1 ? `${l.things} things were` : 'a thing was'} not drawn at ${at(l.from)}, because the model was still on the way: it blocks and hurts all the same`, fix: 'Call `p.near_place` with the name of its part some seconds before one can see or hear it, and `p.here` while one stands in it: then the picture waits for it. Or put its part earlier in `about`, or take the file out of `.later`.' });
      const stood = await stage.do('stood') ?? [];
      if (stood.length) lines.push(`the picture stood still because the player was in a part that was still on the way, on a line of ${late} megabits a second:${stood.map((s) => `\n  ${s.part}: ${at(s.steps)}, from ${at(s.from)} on`).join('')}`);
      for (const s of stood) problems.push({ where: `the part ${s.part}`, what: `the picture stood still for ${at(s.steps)} at ${at(s.from)}, because the part was still on the way`, fix: `Call \`p.near_place("${s.part}")\` some seconds before \`p.here("${s.part}")\`, put its \`.later\` before the others in \`about\`, or make its files smaller.` });
      more = { ...more, late: made, lacks, stood };
    }
    return { verdict: problems.length ? 'fail' : 'pass', ...more, ...(play && { expected: judged }), problems, ...(hints.length && { hints }), lines };
  };
  const go = async (n) => {
    const r = await stage.do('go', n);
    if (!r) return false;
    step += r.gone;
    over = r.over;
    judged = r.judged;
    return true;
  };
  const take = async () => {
    last = await stage.do('draw');
    if (!last) return null;
    if (last.problem) stage.found.push({ kind: 'game', text: `the game says: ${last.problem}` });
    return plain ? stage.bare() : stage.picture();
  };
  if (!stage.stands) return finish();
  if (play && !await stage.do('start', { seed: String(play.seed), level: play.level, orders: play.orders })) return finish();
  if (sound && !await stage.do('listen')) return finish();
  if (late) {
    await stage.do('loaded', late);
    counting = true;
  }
  if (eyes.length === 1 && eye && !await stage.do('look', ...eye)) return finish();
  const folder = path.join(game, '.orc/see'), file = out ? path.resolve(out) : path.join(folder, film ? 'film.webm' : count ? 'strip.png' : 'picture.png');
  fs.mkdirSync(path.dirname(file), { recursive: true });

  /** One picture in words, `last` being how it was drawn. */
  const tellOf = (file, look, what = `${width} x ${height}, `, numbers = true) => {
    const { camera, drawn } = last;
    lines.push(`${short(game, file)}: ${what}after ${step} steps (${(step / STEPS).toFixed(2)}s)`);
    lines.push(`camera at ${triple(camera.eye)}, looks along ${triple(camera.ahead)}, lens ${round(camera.lens)} degrees`);
    lines.push(`drawn: ${drawn.triangles} triangles in ${drawn.draws} draws and ${drawn.passes} passes, ${drawn.words} words and boxes${lights(drawn.lights)}; ${look.colours} colours without the words, ${Math.round(look.share * 100)}% of it is ${look.most}`);
    if (numbers) lines.push(`numbers: ${Object.entries(last.numbers).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  };
  const missing = () => { const missed = judged.filter((j) => !j.ok); if (missed.length) lines.push(`On the way ${missed.length} expected things did not come true; orc play says which.`); };
  let png = null, look = null;
  if (!film && !count) {
    const several = eyes.length > 1 || moments.length > 1, looks = [], told = new Set(), { dir, name, ext } = path.parse(file);
    for (const until of moments.length ? moments : [play ? Infinity : STEPS]) {
      // In pieces, so that a long play doesn't look like one that hangs.
      while (step < until && !over) if (!await go(Math.min(300, until - step))) return finish();
      if (several && step < until && Number.isFinite(until)) hints.push({ where: `--at ${round(until / STEPS)}s`, what: `the play is over after ${(step / STEPS).toFixed(2)}s, and the last picture is of its end`, fix: 'Take an earlier time.' });
      if (looks.at(-1)?.step === step) continue;
      for (const [i, eye] of eyes.entries()) {
        if (eyes.length > 1 && !await stage.do('look', ...(eye ?? [null, null]))) return finish();
        png = await take();
        if (!png) return finish();
        const to = several ? path.join(dir, `${name}-${(step / STEPS).toFixed(2)}s${eyes.length > 1 ? `-${eye ? `camera${eyes.slice(0, i + 1).filter(Boolean).length}` : 'eyes'}` : ''}${ext}`) : file;
        fs.writeFileSync(to, png);
        look = await stage.colours(plain ? png : await stage.bare());
        // The words are the same for every camera. One whose numbers run on is told once.
        if (!plain && !i) for (const t of await stage.overrun()) {
          const key = t.says.replace(/\d+/g, '0');
          if (told.has(key)) continue;
          told.add(key);
          hints.push({ where: several ? short(game, to) : `the picture after ${step} steps`, what: `the words ${JSON.stringify(t.says.length > 60 ? `${t.says.slice(0, 57)}...` : t.says)} run ${t.over} out of ${t.box ? 'the box they begin in' : 'the picture'}`, fix: `${t.box ? 'Make the box wider, the letters smaller or the words shorter' : 'Move them, or make them smaller or shorter'}. It is measured in hundredths of the picture's shorter side, as the game writes it.` });
        }
        const empty = emptiness(last, look);
        if (empty) empties.push({ where: several ? short(game, to) : `the picture after ${step} steps`, ...empty });
        looks.push({ file: short(game, to), step, seconds: round(step / STEPS), camera: last.camera, drawn: last.drawn, look, numbers: last.numbers });
        // The game's numbers are the same for every camera.
        tellOf(to, look, undefined, i === eyes.length - 1);
      }
    }
    missing();
    return finish({ ...(several ? { looks } : looks[0]), width, height, pictures: looks.length, problems: empties, drawnIn: 'software' });
  } else {
    // How long it is shows only at its end: a play may wait for something. So a strip takes too many and drops some.
    const begin = at ?? 0, most = Math.min(begin + (long ?? Infinity), play ? longest(play) : begin + (long ?? 5 * STEPS));
    const reel = film ? await stage.film({ width, height, rate: STEPS / 2 }) : null, coded = [], all = Math.floor((most - begin) / 2) + 1;
    // The film so far lies there whole at any time: a kill that nobody can hear leaves it, too.
    let kept = 0, saved = 0, halted = false;
    const save = (audio) => { fs.writeFileSync(`${file}.new`, webm(coded, { width, height, long: coded.length * 2000 / STEPS, audio })); move(`${file}.new`, file); [kept, saved] = [coded.length, performance.now()]; };
    const cut = film && new Promise((done) => { ended(() => { if (coded.length) save(); halted = true; done('cut'); }); });
    let whole = most, expected = null;
    if (count && play) {
      // First without pictures, to learn how long it really is.
      while (!over && step < most) if (!await go(Math.min(300, most - step))) return finish();
      whole = step;
      expected = judged;      // the second time ends before the lines after the last step
      // the new game is got ready anew: nothing was counted in it yet
      const counted = counting;
      counting = false;
      if (!await stage.do('again', { seed: String(play.seed), level: play.level, orders: play.orders })) return finish();
      if (counted) {
        if (!await stage.do('loaded', late)) return finish();
        counting = true;
      }
      if (eye && !await stage.do('look', ...eye)) return finish();
      [step, over] = [0, false];
    }
    // The first one is the beginning and the last one the very end.
    const stops = count ? [...new Set(Array.from({ length: count }, (_, i) => Math.round(begin + i * (whole - begin) / (count - 1))))] : null, blank = [];
    /** Takes them all. It gives an answer only when something went wrong. Once it is cut off, it writes and says nothing more. */
    const shoot = async () => {
      if (!await go(0)) return finish();      // files come before the first picture too
      while (step < begin && !over) if (!await go(Math.min(300, begin - step))) return finish();
      if (begin && over) throw stopped(`the play is over after ${(step / STEPS).toFixed(2)}s, and --at is ${(begin / STEPS).toFixed(2)}s`, 'Begin earlier.');
      const began = performance.now();
      for (let n = 0; ; n++) {
        png = await take();
        if (!png) return finish();
        // A film's pictures are too many to look at each one's colours; whether anything was drawn is known of all.
        if (count || !last.drawn.draws) { const e = emptiness(last, count ? await stage.colours(plain ? png : await stage.bare()) : { colours: 1, most: '' }); if (e) blank.push({ step, ...e }); }
        const parts = reel ? await reel.add(png) : [];
        if (halted) return null;
        coded.push(...parts);
        if (!reel) taken.push({ png, step, label: `${step}  ${(step / STEPS).toFixed(2)}s  ${last.numbers.state}` });
        if (film && coded.length && performance.now() - saved > 2000) save();
        if (film && (n === 9 || n % 150 === 149) && n + 1 < all) {
          const each = (performance.now() - began) / (n + 1), left = each * (all - n - 1) / 1000, name = short(game, file);
          tell(`${n + 1} pictures in ${Math.round(each * (n + 1) / 1000)}s: ${play ? 'at most ' : ''}${all - n - 1} more, about ${left < 90 ? `${Math.ceil(left)}s` : `${Math.round(left / 60)} minutes`}. ${name} grows as it goes and can be played whenever you end this.${n === 9 && left > 30 ? ' Quicker: --level low, --size 320x180, or --for 2s.' : ''}`);
        }
        if (count ? n === stops.length - 1 : over || step >= most) break;
        if (!await go(count ? stops[n + 1] - step : Math.min(2, most - step))) return finish();
      }
      look = await stage.colours(plain ? png : await stage.bare());
      if (reel) {
        const parts = await reel.end();
        if (halted) return null;
        coded.push(...parts);
        save();      // the pictures are safe, whatever becomes of the sound
        let audio = null;
        if (sound) {
          const mix = await stage.do('mix', begin, coded.length * 2 / STEPS);
          if (halted) return null;
          if (!mix) { lines.push(`${short(game, file)} is there, all ${coded.length} pictures of it, but without sound`); return finish({ file: short(game, file), pictures: coded.length }); }
          audio = { packets: mix.packets.map((p) => ({ at: p.at, data: Buffer.from(p.data, 'base64') })), codecPrivate: mix.head && Buffer.from(mix.head, 'base64') };
          lines.push(mix.began ? `sound: ${mix.began} begun` : 'sound: nothing is heard in it');
          for (const name of mix.silent) hints.push({ where: `the sound ${name}`, what: 'it could not be made, so the film goes on without it', fix: 'Run: orc sound' });
        }
        save(audio);
        ended(null);      // it is whole now, so there is nothing left to save
      }
      return null;
    };
    // Whoever ends orc often ends its browser in the same moment, and which of the two is heard first is chance.
    const moment = () => new Promise((done) => { setTimeout(done, 500); });
    const early = cut ? await Promise.race([shoot().catch(async (e) => { if (await Promise.race([cut, moment()]) === 'cut') return 'cut'; throw e; }), cut]) : await shoot();
    if (early === 'cut') {
      stage.hangs = true;      // it may be in the middle of a picture: nobody waits for that
      const name = short(game, file);
      lines.push(kept ? `CUT OFF after ${kept} of ${play ? 'at most ' : ''}${all} pictures: ${name} is a film of the first ${(kept * 2 / STEPS).toFixed(2)}s and can be played${sound ? ', without sound: that is mixed at the end' : ''}` : 'CUT OFF before the first picture was ready: there is no film');
      return { verdict: 'void', cut: true, ...(kept && { file: name, width, height }), pictures: kept, problems: [], lines };
    }
    if (early) return early;
    if (expected) judged = expected;
    if (blank.length) empties.push({ where: `${blank.length} of the pictures, first after ${blank[0].step} steps`, what: blank[0].what, fix: blank[0].fix });
    if (reel) taken.length = coded.length;
    else fs.writeFileSync(file, await stage.sheet(taken, { width, height, columns: Math.min(taken.length, Math.ceil(Math.sqrt(taken.length))) }));
  }
  const empty = empties.length ? null : emptiness(last, look), { camera, drawn, numbers } = last;
  tellOf(file, look, `${taken.length} pictures of ${width} x ${height}, ${at ? `from step ${at} (${(at / STEPS).toFixed(2)}s) on, ` : ''}the last one `);
  missing();
  return finish({ file: short(game, file), step, seconds: round(step / STEPS), width, height, pictures: taken.length, camera, drawn, look, numbers, problems: empty ? [{ where: `the picture after ${step} steps`, ...empty }] : empties, drawnIn: 'software' });
}
