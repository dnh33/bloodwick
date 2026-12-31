// Channels as they are really heard: a browser mixes them, and what comes out is measured.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { test } from 'node:test';
import { launch } from '../lib/browser.mjs';

const web = path.join(import.meta.dirname, '../web');

/** A browser's page with the engine's own files. */
async function heardIn(work) {
  const s = http.createServer((ask, answer) => {
    if (ask.url === '/') { answer.setHeader('content-type', 'text/html'); return answer.end('<!doctype html>'); }
    answer.setHeader('content-type', 'text/javascript');
    answer.end(fs.readFileSync(path.join(web, path.basename(ask.url))));
  });
  await new Promise((done) => { s.listen(0, '127.0.0.1', done); });
  const browser = await launch();
  try { const page = await browser.newPage(); await page.goto(`http://127.0.0.1:${s.address().port}/`); return await page.evaluate(work); } finally { await browser.close(); s.close(); }
}

test('all else steps back for a shot and comes back, its own layers don\'t, and what matters is never cut off', async () => {
  const told = await heardIn(async () => {
    const { mixed, RATE } = await import('./sound.js');
    const tone = (hz, seconds, loud) => ({ samples: Float32Array.from({ length: RATE * seconds }, (_, i) => Math.sin(2 * Math.PI * hz * i / RATE) * loud) });
    const heard = (x, hz, at) => { let a = 0, b = 0; const n = RATE / 20, from = Math.round(at * RATE); for (let i = 0; i < n; i++) { const w = 2 * Math.PI * hz * i / RATE; a += x[from + i] * Math.sin(w); b += x[from + i] * Math.cos(w); } return 2 * Math.hypot(a, b) / n; };
    const film = async (list, made, text) => (await mixed({ steps: Array.from({ length: 180 }, (_, step) => ({ step, camera: { eye: [0, 0, 0], right: [1, 0, 0], up: [0, 1, 0], ahead: [0, 0, -1] }, text: text(step) })) }, { list, made: new Map(made), begin: 0, seconds: 3, rate: 60 })).buffer;
    const hush = [0.25, 0.4], one = (name, more) => ({ name, loops: false, vary: 0, ...more });
    const shot = await film([{ name: 'hum', loops: true, vary: 0 }, one('crack', { hush }), one('thump', { hush }), one('far', { hush })], [['hum', tone(200, 1, 0.1)], ['crack', tone(3000, 0.3, 0.1)], ['thump', tone(100, 0.3, 0.1)], ['far', tone(5000, 0.3, 0.01)]], (step) => `hold hum 1 1\n${step === 60 ? 'play crack 1 1\nplay thump 1 1\nplay far 0.1 1\n' : ''}`);
    const x = shot.getChannelData(0), hum = [0.8, 1.06, 2.6].map((t) => heard(x, 200, t)), thump = heard(x, 100, 1.06);
    // thirty louder ones after a faint one
    const names = Array.from({ length: 30 }, (_, i) => `n${i}`), many = async (keep) => (await film([one('claw', { keep }), ...names.map((n) => one(n))], [['claw', tone(3000, 2, 0.02)], ...names.map((n) => [n, tone(300, 2, 0.02)])], (step) => (step === 1 ? 'play claw 0.5 1' : step === 5 ? names.map((n) => `play ${n} 1 1`).join('\n') : ''))).getChannelData(0);
    const kept = heard(await many(true), 3000, 1), lost = heard(await many(false), 3000, 1);
    // above and below differ only for two ears
    const at = async (ears, y) => { const b = await film([one('claw', { ears })], [['claw', tone(6000, 2, 0.1)]], (step) => (step === 1 ? `play claw 1 1 0 ${y} -1 30` : '')); return heard(b.getChannelData(0), 6000, 1); };
    return { hum, thump, kept, lost, ears: [await at(true, 3), await at(true, -3)], flat: [await at(false, 3), await at(false, -3)] };
  });
  const says = JSON.stringify(told), [before, under, after] = told.hum;
  assert.ok(Math.abs(under / before - 0.25) < 0.04, says);
  assert.ok(Math.abs(after / before - 1) < 0.03, says);
  assert.ok(Math.abs(told.thump / before - 1) < 0.08, says);
  assert.ok(told.kept > 0.008 && told.lost < told.kept / 20, says);
  assert.ok(Math.abs(told.ears[0] / told.ears[1] - 1) > 0.1 && Math.abs(told.flat[0] / told.flat[1] - 1) < 0.01, says);
});

test('a faint shot neither lifts what a near one put down nor keeps it down, and the first moment of a shot isn\'t pressed flat', async () => {
  const told = await heardIn(async () => {
    const { mixed, RATE } = await import('./sound.js');
    const tone = (hz, seconds, loud) => ({ samples: Float32Array.from({ length: RATE * seconds }, (_, i) => Math.sin(2 * Math.PI * hz * i / RATE) * loud) });
    const heard = (x, hz, at) => { let a = 0, b = 0; const n = RATE / 20, from = Math.round(at * RATE); for (let i = 0; i < n; i++) { const w = 2 * Math.PI * hz * i / RATE; a += x[from + i] * Math.sin(w); b += x[from + i] * Math.cos(w); } return 2 * Math.hypot(a, b) / n; };
    const hush = [0.2, 0.5], list = [{ name: 'hum', loops: true, vary: 0 }, ...['near', 'far', 'bang', 'blow'].map((name) => ({ name, loops: false, vary: 0, ...(name !== 'blow' && { hush }) }))];
    const made = new Map([['hum', tone(200, 1, 0.1)], ['near', tone(3000, 0.05, 0.1)], ['far', tone(3000, 0.05, 0.1)], ['bang', tone(1000, 0.2, 1)], ['blow', tone(1000, 0.2, 1)]]);
    const film = async (text) => (await mixed({ steps: Array.from({ length: 240 }, (_, step) => ({ step, camera: null, text: `${text(step)}` })) }, { list, made, begin: 0, seconds: 4, rate: 60 })).buffer.getChannelData(0);
    const hum = (x, ...at) => at.map((t) => heard(x, 200, t)), one = (step) => (step === 60 ? 'play near 1 1\n' : '');
    const alone = hum(await film((n) => `hold hum 1 1\n${one(n)}`), 0.8, 1.12, 1.2, 3), after = hum(await film((n) => `hold hum 1 1\n${one(n)}${n === 66 ? 'play far 0.1 1\n' : ''}`), 0.8, 1.12, 1.2, 3);
    const often = hum(await film((n) => `hold hum 1 1\n${one(n)}${n > 60 && n % 5 === 0 ? 'play far 0.1 1\n' : ''}`), 0.8, 1.12, 1.2, 3);
    // the same bang through the place that holds loud things down, and past it; and three at once
    const most = (x) => x.reduce((a, v) => Math.max(a, Math.abs(v)), 0), late = (x) => most(x.subarray(1.1 * RATE, 1.15 * RATE));
    const bang = await film((n) => (n === 60 ? 'play bang 1 1\n' : '')), blow = await film((n) => (n === 60 ? 'play blow 1 1\n' : '')), three = await film((n) => (n === 60 ? 'play bang 1 1\nplay near 1 1\nplay far 1 1\nplay blow 1 1\n' : ''));
    return { alone, after, often, bang: late(bang), blow: late(blow), three: most(three) };
  });
  const says = JSON.stringify(told), [before, , , back] = told.often;
  told.alone.forEach((v, i) => assert.ok(Math.abs(v - told.after[i]) < 0.02 * before, says));
  assert.ok(back / before > 0.85, says);
  assert.ok(told.bang > told.blow * 1.1 && told.three < 1, says);
});

test('music really sinks under a voice and comes back, and a game without channels sounds as it did', async () => {
  const told = await heardIn(async () => {
    const { mixed, RATE } = await import('./sound.js');
    const tone = (hz, seconds, loud) => ({ samples: Float32Array.from({ length: RATE * seconds }, (_, i) => Math.sin(2 * Math.PI * hz * i / RATE) * loud) });
    const made = new Map([['theme', tone(200, 1, 0.1)], ['word', tone(3000, 1, 0.1)]]);
    const steps = (extra) => ({ steps: Array.from({ length: 360 }, (_, step) => ({ step, camera: null, text: `hold theme 1 1\n${step === 120 ? 'play word 1 1\n' : ''}${extra(step)}` })) });
    const film = async (channels, extra = () => '') => (await mixed(steps(extra), { list: [{ name: 'theme', loops: true, vary: 0, ...channels[0] }, { name: 'word', loops: false, vary: 0, ...channels[1] }], made, begin: 0, seconds: 6 })).buffer.getChannelData(0);
    // how strong one tone is in a tenth of a second
    const heard = (x, hz, at) => { let a = 0, b = 0; const n = RATE / 10, from = Math.round(at * RATE); for (let i = 0; i < n; i++) { const w = 2 * Math.PI * hz * i / RATE; a += x[from + i] * Math.sin(w); b += x[from + i] * Math.cos(w); } return Math.hypot(a, b) * 2 / n; };
    const plain = await film([{}, {}]), with_ = await film([{ channel: 'music', under: 0.35 }, { channel: 'speech' }]), half = await film([{ channel: 'music', under: 0.35 }, {}], (step) => (step < 240 ? 'mix music 0.5\n' : ''));
    const times = [1.5, 2.6, 5.5], of = (x, hz) => times.map((t) => heard(x, hz, t));
    return { plain: of(plain, 200), under: of(with_, 200), word: [heard(plain, 3000, 2.6), heard(with_, 3000, 2.6)], half: of(half, 200), same: plain.slice(0, 2 * RATE - 1000).every((v, i) => v === with_[i]) };
  });
  const near = (a, b, by = 0.03) => assert.ok(Math.abs(a / b - 1) < by, `${a} and ${b}: ${JSON.stringify(told)}`);
  assert.ok(told.same, 'until somebody speaks every sample is as without channels');
  near(told.plain[1], told.plain[0]);
  near(told.under[1], told.plain[1] * 0.35);
  near(told.under[2], told.plain[2]);
  near(told.word[1], told.word[0]);
  near(told.half[1], told.plain[1] * 0.5);
  near(told.half[2], told.plain[2]);
});
