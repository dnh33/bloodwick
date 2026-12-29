// Gamepads: read once a picture, and told as if they were keys (keys.js). Only what a browser knows as a standard gamepad: of any other nobody
// knows which button is which, and a throttle that lies in its middle would turn the view for ever.
import { BUTTONS } from './keys.js';

const DEAD = 0.15;                   // of a stick's way; worn ones don't come back to the middle
const ON = 0.5, OFF = 0.35;          // a stick as a key: two limits, or it would flutter between them
const PULL = 0.3;                    // of a trigger's way
export const TURN = [3, 2];          // radians a second at the end of the right stick's way, across and up

/** A stick that is even in all directions: 0 in the middle, 1 at its end, and finer near the middle. */
export function smooth(x, y) {
  const far = Math.hypot(x, y);
  if (!(far > DEAD)) return [0, 0];
  const much = Math.min(1, (far - DEAD) / (1 - DEAD - 0.05)) ** 1.8;
  return [x / far * much, y / far * much];
}

export class Pads {
  /** `ask` gives what navigator.getGamepads gives. */
  constructor(ask) { this.ask = ask; this.down = new Set(); this.look = [0, 0]; this.sony = false; this.there = false; }
  /** What changed since the last time: { pressed, released }. `look` is the right stick, right and up, -1 to 1. With `asleep` nothing is held. */
  poll(asleep = false) {
    let all = [];
    // a page in somebody else's frame may not ask
    try { all = asleep ? [] : [...this.ask() ?? []].filter((p) => p?.connected !== false && p?.mapping === 'standard'); } catch { /* as if there were none */ }
    const now = new Set();
    let look = [0, 0];
    this.there = all.length > 0;
    for (const p of all) {
      BUTTONS.forEach((name, i) => { const b = p.buttons[i]; if (b && (b.pressed || b.value > PULL)) now.add(name); });
      const [x = 0, y = 0, u = 0, v = 0] = p.axes, way = (name, much) => { if (much > (this.down.has(name) ? OFF : ON)) now.add(name); };
      way('PadStickLeft', -x); way('PadStickRight', x); way('PadStickUp', -y); way('PadStickDown', y);
      const [a, b] = smooth(u, v);
      if (a || b) look = [a, -b];
      if (a || b || p.buttons.some((k) => k.pressed)) this.sony = /054c|sony|dualshock|dualsense|playstation/i.test(p.id);
    }
    const pressed = [...now].filter((c) => !this.down.has(c)), released = [...this.down].filter((c) => !now.has(c));
    this.down = now;
    this.look = look;
    return { pressed, released };
  }
}
