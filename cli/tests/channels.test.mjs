// Channels as they are really heard: a browser mixes them, and what comes out is measured.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { test } from 'node:test';
import { launch } from '../lib/browser.mjs';

const web = path.join(import.meta.dirname, '../web');

test('music really sinks under a voice and comes back, and a game without channels sounds as it did', async () => {
  const s = http.createServer((ask, answer) => {
    if (ask.url === '/') { answer.setHeader('content-type', 'text/html'); return answer.end('<!doctype html>'); }
    answer.setHeader('content-type', 'text/javascript');
    answer.end(fs.readFileSync(path.join(web, path.basename(ask.url))));
  });
  await new Promise((done) => { s.listen(0, '127.0.0.1', done); });
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${s.address().port}/`);
    const told = await page.evaluate(async () => {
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
  } finally { await browser.close(); s.close(); }
});
