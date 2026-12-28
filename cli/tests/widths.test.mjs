// `Words.width` in kit/words.blood has the letters' widths written down. Here the browser measures them again, with the
// page's own font and style: whoever changes either of the two sees at once that the kit's numbers no longer hold.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { launch } from '../lib/browser.mjs';

const root = path.join(import.meta.dirname, '../..'), web = path.join(root, 'cli/web');
const blood = fs.readFileSync(path.join(root, 'kit/words.blood'), 'utf8'), html = fs.readFileSync(path.join(web, 'index.html'), 'utf8');
const table = (name) => { const m = blood.match(new RegExp(`const ${name}: \\[u16; (\\d+)\\] = \\[([^\\]]*)\\]`)), all = m[2].split(',').map((n) => n.trim()).filter(Boolean).map(Number); assert.equal(all.length, +m[1]); return all; };
const rule = (name) => { const m = html.match(new RegExp(`#words > \\.${name} \\{[^}]*\\}`)); assert.ok(m, `index.html has a style for .${name}`); return m[0]; };

test('the widths in kit/words.blood are those of the page\'s letters', async () => {
  const wide = [...table('WIDE').map((w, i) => [i + 32, w]), ...table('WIDE_MARKED').map((w, i) => [i + 160, w])];
  const says = ['Take all 8 relics in 60 seconds. Don\'t fall.', 'THE BEAM GOT YOU', 'AVATAR WAVE', 'LALALA KARA', '10.1', 'Größe: 40 %, déjà vu'];
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>@font-face { font-family: Letters; src: url(data:font/ttf;base64,${fs.readFileSync(path.join(web, 'letters.ttf')).toString('base64')}) format("truetype"); font-weight: 600; } #words > * { position: absolute; } ${rule('text')} ${rule('title')}</style><div id="words"></div>`);
    const drawn = await page.evaluate(async (texts) => {
      if (!(await document.fonts.load('600 100px Letters')).length) throw new Error('the font is not there');
      return texts.map((t) => ['text', 'text title'].map((kind) => {
        const e = document.createElement('div');
        e.className = kind; e.style.fontSize = '1000px'; e.textContent = t;
        document.querySelector('#words').append(e);
        return e.getBoundingClientRect().width;
      }));
    }, [...wide.map(([c]) => String.fromCodePoint(c)), ...says]);
    // a thousandth for the rounding; what has no width at all, the soft hyphen, isn't set closer either
    const off = wide.filter(([, w], i) => Math.abs(drawn[i][0] - w) > 1 || (w && Math.abs(drawn[i][1] - (w - 20)) > 1)).map(([c, w]) => `${String.fromCodePoint(c)} (${c}): ${w} in the kit`);
    assert.deepEqual(off, []);
    // the page sets some pairs closer, AV most of all, and a few further apart, LA by 26
    const by = new Map(wide);
    says.forEach((t, i) => {
      const sum = [...t].reduce((s, c) => s + by.get(c.codePointAt(0)), 0), [text] = drawn[wide.length + i];
      assert.ok(sum > text - 27 * (t.length - 1) && sum < text * 1.1, `${t}: ${sum} added up, ${text} drawn`);
    });
  } finally { await browser.close(); }
});
