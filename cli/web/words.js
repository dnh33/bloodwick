// The text and boxes on top of the picture, as `orc_words` writes them (CONTRACT.md). Only as plain text, never as HTML.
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
export const kindOf = ({ h, colour }) => {
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(colour.slice(k, k + 2), 16));
  return h <= 3 ? 'strip' : h >= 5 && r * 0.3 + g * 0.59 + b * 0.11 < 90 ? 'panel' : 'box';
};

/** Shows them in `place`. Nothing changes on the page while the words stay the same. */
export class Words {
  constructor(place) { this.place = place; this.shown = ''; }
  /** `room`: how many dots at some corners belong to something else, as thumbs on a phone: { br: 116 }. */
  room = null;
  clear() { this.place.replaceChildren(); this.shown = ''; }
  show(text, width, height) {
    const room = this.room, key = `${width} ${height} ${room ? Object.values(room) : ''} ${text}`;
    if (key === this.shown) return;
    const unit = Math.min(width, height) / 100;
    this.place.style.setProperty('--unit', `${unit}px`);
    this.place.replaceChildren(...readWords(text).map((w) => {
      const [right, down] = CORNERS[w.corner], e = document.createElement('div'), s = e.style;
      // Inwards from an edge; from a middle to the right and down.
      const aside = room?.[w.corner] ?? 0;
      if (right === 1) s.right = `${w.x * unit + aside}px`; else s.left = right ? `calc(50% + ${w.x * unit}px)` : `${w.x * unit + aside}px`;
      if (down === 1) s.bottom = `${w.y * unit}px`; else s.top = down ? `calc(50% + ${w.y * unit}px)` : `${w.y * unit}px`;
      s.transform = `translate(${right === 0.5 ? -50 : 0}%, ${down === 0.5 ? -50 : 0}%)`;
      if (w.says === undefined) Object.assign(s, { width: `${w.w * unit}px`, height: `${w.h * unit}px`, borderRadius: `${(kindOf(w) === 'strip' ? Math.max(w.round, w.h / 2) : w.round) * unit}px`, backgroundColor: w.colour }), e.className = kindOf(w);
      else { Object.assign(s, { fontSize: `${w.size * unit}px`, color: w.colour }); e.className = w.size >= 7 ? 'text title' : 'text'; e.textContent = w.says; }
      return e;
    }));
    this.shown = key;      // last, so that a line that can't be read is told again
  }
}
