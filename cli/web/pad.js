// Gamepads: read once a picture, and told as if they were keys (keys.js). Only what a browser knows as a standard gamepad: of any other nobody
// knows which button is which, and a throttle that lies in its middle would turn the view for ever.
import { BUTTONS } from './keys.js';

const DEAD = 0.27;                   // of a stick's way: a worn one rests this far from the middle (Microsoft's own limits are 0.24 and 0.27)
const ON = 0.5, OFF = 0.35;          // a stick as a key: two limits, or it would flutter between them
const PULL = 0.3;                    // of a trigger's way
export const TURN = [3, 2];          // radians a second at the end of the right stick's way, across and up

/** A stick that is even in all directions: 0 in the middle, 1 at its end. `fine` above 1 makes it slower near the middle. */
export function smooth(x, y, fine = 1) {
  const far = Math.hypot(x, y);
  if (!(far > DEAD)) return [0, 0];
  const much = Math.min(1, (far - DEAD) / (1 - DEAD - 0.05)) ** fine;
  return [x / far * much, y / far * much];
}

export class Pads {
  /** `ask` gives what navigator.getGamepads gives. */
  constructor(ask) { this.ask = ask; this.down = new Set(); this.look = [0, 0]; this.walk = [0, 0]; this.sony = false; this.there = false; this.plays = false; }
  /** What changed since the last time: { pressed, released }. `look` is the right stick, right and up, -1 to 1, and `walk` the left one. `plays`: somebody has
   *  it in his hands, which a stick that rests a little beside its middle doesn't say. With `asleep` nothing is held. */
  poll(asleep = false) {
    let all = [];
    // a page in somebody else's frame may not ask
    try { all = asleep ? [] : [...this.ask() ?? []].filter((p) => p?.connected !== false && p?.mapping === 'standard'); } catch { /* as if there were none */ }
    const now = new Set();
    let look = [0, 0], walk = [0, 0];
    this.there = all.length > 0;
    this.plays = false;
    for (const p of all) {
      BUTTONS.forEach((name, i) => { const b = p.buttons[i]; if (b && (b.pressed || b.value > PULL)) now.add(name); });
      const [x = 0, y = 0, u = 0, v = 0] = p.axes, way = (name, much) => { if (much > (this.down.has(name) ? OFF : ON)) now.add(name); };
      way('PadStickLeft', -x); way('PadStickRight', x); way('PadStickUp', -y); way('PadStickDown', y);
      const [a, b] = smooth(u, v, 1.8), [c, d] = smooth(x, y);
      if (a || b) look = [a, -b];
      if (c || d) walk = [c, -d];
      if (now.size || Math.hypot(u, v) > ON) this.plays = true;
      if (a || b || c || d || p.buttons.some((k) => k.pressed)) this.sony = /054c|sony|dualshock|dualsense|playstation/i.test(p.id);
    }
    const pressed = [...now].filter((c) => !this.down.has(c)), released = [...this.down].filter((c) => !now.has(c));
    this.down = now;
    this.look = look;
    this.walk = walk;
    return { pressed, released };
  }
  /** How far the left stick pushes what has these keys, 0 to 1. */
  far(codes) {
    const [x, y] = this.walk, ways = { PadStickLeft: -x, PadStickRight: x, PadStickUp: y, PadStickDown: -y };
    return codes.reduce((most, c) => Math.max(most, ways[c] ?? 0), 0);
  }
}
