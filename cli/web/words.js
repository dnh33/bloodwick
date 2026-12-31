// The text and boxes on top of the picture, as `orc_words` writes them (CONTRACT.md). Only as plain text, never as HTML.
import { LARGER } from './comfort.js';
import { GameError } from './game.js';

const CORNERS = { tl: [0, 0], t: [0.5, 0], tr: [1, 0], l: [0, 0.5], c: [0.5, 0.5], r: [1, 0.5], bl: [0, 1], b: [0.5, 1], br: [1, 1] };
const BOX = /^box (tl|tr|bl|br|[tlcrb]) (-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) ([0-9a-fA-F]{8})$/;
const TEXT = /^text (tl|tr|bl|br|[tlcrb]) (-?[\d.]+) (-?[\d.]+) ([\d.]+) ([0-9a-fA-F]{8}) (.*)$/;

export function readWords(text) {
  return text.split('\n').filter(Boolean).map((line) => {
    let m = BOX.exec(line);
    if (m) return { corner: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5], round: +m[6], colour: `#${m[7]}` };
    m = TEXT.exec(line);
    if (m) return { corner: m[1], x: +m[2], y: +m[3], size: +m[4], colour: `#${m[5]}`, says: m[6] };
    throw new GameError(`orc_words wrote a line that can't be read: ${JSON.stringify(line)}`, 'Write `box CORNER X Y W H ROUND RRGGBBAA` or `text CORNER X Y SIZE RRGGBBAA the words`.');
  });
}

/** What a box is for tell its height and its colour: a low one is a bar or a mark, and other things lie on a high dark one.
 *  Never its width, for a bar that runs out would change its looks on the way. */
export const kindOf = (w) => (w.h <= 3 ? 'strip' : w.h >= 5 && bright(w) < 90 ? 'panel' : 'box');
const bright = ({ colour }) => { const [r, g, b] = [1, 3, 5].map((k) => parseInt(colour.slice(k, k + 2), 16)); return r * 0.3 + g * 0.59 + b * 0.11; };
/** The dark ground of a text: one of its size. It lies below the texts beside it (`show`), or the ground of one line would hide the feet of the line above. Dark texts get
 *  none, for they stand on something bright of the game's. */
function under(e, much) {
  const g = e.cloneNode(true), dark = `rgb(8 10 15 / ${much.toFixed(3)})`;
  g.setAttribute('aria-hidden', 'true');
  Object.assign(g.style, { color: 'transparent', textShadow: 'none', background: dark, boxShadow: `0 0 0 0.16em ${dark}` });
  return g;
}

/** Shows them in `place`. Nothing changes on the page while the words stay the same. */
export class Words {
  constructor(place) { this.place = place; this.shown = ''; }
  /** `room`: how many dots at some corners belong to something else, as thumbs on a phone: { br: 116 }. */
  room = null;
  /** What the player chose (comfort.js): how many times as large the texts are where there is room, and a dark ground behind each. */
  letters = 1;
  ground = false;
  /** Each text as large as asked for, or the next size down, where it would leave the picture or run into another one that it keeps clear of at
   *  its own size. So nothing gets harder to read by it. */
  grows(texts, width, height) {
    // measured at their own size, all at once; the rest is reckoned
    for (const t of texts) { const r = t.e.getBoundingClientRect(); Object.assign(t, { x: r.x + r.width * t.right, y: r.y + r.height * t.down, w: r.width, h: r.height, step: LARGER.indexOf(this.letters) }); }
    const box = (t, k) => [t.x - t.w * k * t.right, t.y - t.h * k * t.down, t.x + t.w * k * (1 - t.right), t.y + t.h * k * (1 - t.down)], now = (t) => box(t, LARGER[t.step]);
    // a line's height has a tenth of air above its letters and below them
    const meet = ([a, b, c, d], [e, f, g, h]) => a < g && e < c && b + (d - b) * 0.1 < h - (h - f) * 0.1 && f + (h - f) * 0.1 < d - (d - b) * 0.1, inside = ([a, b, c, d]) => a >= 0 && b >= 0 && c <= width && d <= height;
    for (let again = true; again;) {
      again = false;
      const less = (t) => { if (t.step) { t.step -= 1; again = true; } };
      texts.forEach((t, i) => {
        if (t.step && !inside(now(t)) && inside(box(t, 1))) less(t);
        for (const o of texts.slice(i + 1)) if ((t.step || o.step) && meet(now(t), now(o)) && !meet(box(t, 1), box(o, 1))) { less(t); less(o); }
      });
    }
    for (const t of texts) for (const e of t.both) e.style.fontSize = `${t.size * LARGER[t.step]}px`;
  }
  clear() { this.place.replaceChildren(); this.shown = ''; }
  show(text, width, height) {
    const room = this.room, key = `${width} ${height} ${room ? Object.values(room) : ''} ${this.letters} ${this.ground} ${text}`, large = [];
    if (key === this.shown) return;
    const unit = Math.min(width, height) / 100;
    this.place.style.setProperty('--unit', `${unit}px`);
    const all = [];      // in the order of the game, for what comes later lies on top
    let row = 0;         // where the next ground goes: before the texts that follow each other without a box between them
    for (const w of readWords(text)) {
      const [right, down] = CORNERS[w.corner], e = document.createElement('div'), s = e.style;
      // Inwards from an edge; from a middle to the right and down.
      const aside = room?.[w.corner] ?? 0;
      if (right === 1) s.right = `${w.x * unit + aside}px`; else s.left = right ? `calc(50% + ${w.x * unit}px)` : `${w.x * unit + aside}px`;
      if (down === 1) s.bottom = `${w.y * unit}px`; else s.top = down ? `calc(50% + ${w.y * unit}px)` : `${w.y * unit}px`;
      s.transform = `translate(${right === 0.5 ? -50 : 0}%, ${down === 0.5 ? -50 : 0}%)`;
      if (w.says === undefined) Object.assign(s, { width: `${w.w * unit}px`, height: `${w.h * unit}px`, borderRadius: `${(kindOf(w) === 'strip' ? Math.max(w.round, w.h / 2) : w.round) * unit}px`, backgroundColor: w.colour }), e.className = kindOf(w);
      else { Object.assign(s, { fontSize: `${w.size * unit}px`, color: w.colour }); e.className = w.size >= 7 ? 'text title' : 'text'; e.textContent = w.says; }
      all.push(e);
      if (w.says === undefined) { row = all.length; continue; }
      const both = [e];
      if (this.ground && bright(w) >= 90) { both.push(under(e, parseInt(w.colour.slice(7), 16) / 255 * 0.8)); all.splice(row++, 0, both[1]); }
      if (this.letters > 1) large.push({ e, both, size: w.size * unit, right, down });
    }
    this.place.replaceChildren(...all);
    if (large.length) this.grows(large, width, height);
    this.shown = key;      // last, so that a line that can't be read is told again
  }
}
