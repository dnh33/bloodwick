// Plays what a game asks to be heard (../CONTRACT.md, "Sound"). The game's own module makes the samples, once, in a thread
// beside the page. Without a sound device, or in a browser that refuses, the game goes on in silence and nobody is told:
// nothing here may throw or write to the console.
export const RATE = 48000;
/** At once, at most. The faintest one goes first. */
export const MOST = 24;
/** Seconds a change of loudness takes. A jump would be a click. */
const SOFT = 0.02, FADE = 0.09;
/** Seconds a sound may come too late. */
const LATE = 0.25;

/** Three thousandths of a second at an end that isn't silent: cut off in the middle of a wave, a recording ticks. */
export function softened(x) {
  const n = Math.min(144, x.length >> 1), last = x.length - 1;
  if (Math.abs(x[0]) > 0.005) for (let i = 0; i < n; i++) x[i] *= i / n;
  if (Math.abs(x[last]) > 0.005) for (let i = 0; i < n; i++) x[last - i] *= i / n;
}
/** A sound file as an AudioBuffer, with all its channels. It needs no key and no sound device, so the tools hear with it the same as the page. One reader
 *  for all files: browsers count them. `bytes` are gone after it. One that sounds `once` comes and goes softly. */
let reader = null;
export async function decoded(bytes, once) {
  reader ??= new OfflineAudioContext(1, 1, RATE);
  const whole = await reader.decodeAudioData(bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer : bytes.slice().buffer);
  if (once) for (let c = 0; c < whole.numberOfChannels; c++) softened(whole.getChannelData(c));
  return whole;
}

/** The lines of orc_heard: [{ hold, name, loud, pitch, at, reach }], and for a loop its `key`. */
export function readHeard(text) {
  const out = [], count = new Map();
  for (const line of text.split('\n')) {
    const w = line.split(' ');
    if ((w[0] !== 'play' && w[0] !== 'hold') || (w.length !== 4 && w.length !== 8)) continue;
    const [loud, pitch, x, y, z, reach] = w.slice(2).map(Number), one = { hold: w[0] === 'hold', name: w[1], loud, pitch, at: x === undefined ? null : [x, y, z], reach };
    if (one.hold) { const n = count.get(one.name) ?? 0; count.set(one.name, n + 1); one.key = `${one.name} ${n}`; }
    out.push(one);
  }
  return out;
}
/** How a sound at a place comes to the camera's ears. Within a tenth of `reach` it is as loud as it was asked for, there a
 *  tenth, and at twice as far gone: { loud, side: -1 left to 1 right, open: Hz that still get through }. */
export function placed({ eye, ahead, up }, at, reach = 25) {
  reach = Math.max(1, reach || 1);
  const way = at.map((x, i) => x - eye[i]), far = Math.hypot(...way);
  const right = [ahead[1] * up[2] - ahead[2] * up[1], ahead[2] * up[0] - ahead[0] * up[2], ahead[0] * up[1] - ahead[1] * up[0]];
  const side = far > 0.01 ? right.reduce((s, x, i) => s + x * way[i], 0) / far : 0;
  // What is close is on both sides, and nothing is ever in one ear alone.
  const near = reach / 10;
  return { loud: near / Math.max(near, far) * Math.max(0, Math.min(1, 2 - far / reach)), side: Math.max(-1, Math.min(1, side)) * 0.8 * Math.min(1, far / 3), open: Math.max(900, 20000 / (1 + far / reach * 3)) };
}
/** A little higher or lower each time, or a row of steps rattles like a machine. The same for the same step. */
export const varied = (step, vary = 0.03) => { const x = Math.sin(step * 12.9898) * 43758.5453; return 1 + ((x - Math.floor(x)) * 2 - 1) * vary; };

export class Sounds {
  /** `list`: what orc_sounds names. `make(i)`: a promise of its samples, { samples, channels }, or of a whole { buffer }, or null. It is asked for all of
   *  them, once, when the game asks for its first sound, and for that one first; `used` is told then. */
  constructor(list, make, { Context = globalThis.AudioContext, page = globalThis.document, user = globalThis.navigator?.userActivation, keep = true, used = () => {}, store } = {}) {
    Object.assign(this, { list, make, told: used, used: false, late: new Map(), Context, page, user, buffers: new Map(), ready: new Map(), held: new Map(), voices: new Set(), ctx: null, camera: null, places: false });
    // A game that uses M itself can't be unmuted, so it doesn't ask what another game on this address was told.
    this.store = !keep ? null : store ?? (() => { try { return globalThis.localStorage; } catch { return null; } })();
    try { this.off = this.store?.getItem('orc sound') === 'off'; } catch { this.off = false; }
  }
  begins(first) {
    this.used = true;
    const all = this.list.map((s, i) => ({ s, i })), is = ({ s }) => first.has(s.name);
    for (const { s, i } of [...all.filter(is), ...all.filter((x) => !is(x))]) Promise.resolve().then(() => this.make(i)).then((made) => {
      if (!made?.samples?.length && !made?.buffer?.length) return;
      this.ready.set(s.name, { ...made, ...s });
      // The very first one was asked for before it was there. A moment later it still belongs to what is seen.
      const l = this.late.get(s.name);
      this.late.delete(s.name);
      if (l && this.ctx?.state === 'running' && this.ctx.currentTime - l.since < LATE) this.strike(l.a, l.chance);
    }).catch(() => {});
    this.safe(() => this.told());
  }
  safe(work) { try { return work(); } catch { return undefined; } }
  /** From a key or a click, as often as there is one: browsers let sound begin only there, and Safari stops it now and then. */
  wake() {
    this.safe(() => {
      // Escape is a key and allows nothing: a browser would write a warning.
      if (this.user?.hasBeenActive === false) return;
      if (!this.ctx && this.Context) {
        const ctx = new this.Context({ latencyHint: 'interactive' }), end = ctx.createDynamicsCompressor(), out = ctx.createGain();
        out.gain.value = this.off ? 0 : 0.9 * (this.volume ?? 1);
        // Quiet things stay as they are, and many loud ones together don't clip.
        for (const [k, v] of Object.entries({ threshold: -9, knee: 6, ratio: 12, attack: 0.003, release: 0.18 })) end[k].value = v;
        out.connect(end);
        end.connect(ctx.destination);
        Object.assign(this, { ctx, out });
      }
      if (this.ctx && this.ctx.state !== 'running' && !this.page?.hidden && !this.resting) this.ctx.resume()?.catch?.(() => {});
    });
  }
  /** The game's page lets everything stand still, or go on in the middle of the sound. */
  rest(on) { if (this.resting === on) return; this.resting = on; this.sleep(!!this.page?.hidden); }
  sleep(hidden) { this.safe(() => { if (this.ctx) (hidden || this.resting ? this.ctx.suspend() : this.ctx.resume())?.catch?.(() => {}); }); }
  mute(off = !this.off) {
    this.off = off;
    this.safe(() => this.store?.setItem('orc sound', off ? 'off' : 'on'));
    this.safe(() => this.out?.gain.setTargetAtTime(off ? 0 : 0.9 * (this.volume ?? 1), this.ctx.currentTime, SOFT));
    return off;
  }
  /** How loud everything is, 0 to 1, for a page with a setting for it. */
  loud(volume) { this.volume = volume; if (!this.off) this.safe(() => this.out?.gain.setTargetAtTime(0.9 * volume, this.ctx.currentTime, SOFT)); }
  buffer(name) {
    const had = this.buffers.get(name), made = this.ready.get(name);
    if (had || !made) return had;
    this.ready.delete(name);      // whatever happens: one that can't be used isn't tried again at every step
    if (made.buffer) { this.buffers.set(name, made.buffer); return made.buffer; }
    const { samples, channels = 1 } = made, n = samples.length / channels, b = this.ctx.createBuffer(channels, n, RATE);
    for (let c = 0; c < channels; c++) { const to = b.getChannelData(c); if (channels === 1) to.set(samples); else for (let i = 0; i < n; i++) to[i] = samples[i * channels + c]; }
    this.buffers.set(name, b);
    return b;
  }
  begin(name, one, loop) {
    const buffer = this.buffer(name);
    if (!buffer) return null;
    const { ctx } = this, source = ctx.createBufferSource(), gain = ctx.createGain(), dull = ctx.createBiquadFilter(), side = ctx.createStereoPanner?.();
    Object.assign(source, { buffer, loop });
    // Only a part of a file goes round: around it lies more of the same, so it fits wherever unpacking has moved it. If the file ends before the part
    // does, all of it goes round.
    const part = loop && this.list.find((s) => s.name === name && s.from + s.long <= buffer.duration);
    if (part) Object.assign(source, { loopStart: part.from, loopEnd: part.from + part.long });
    dull.type = 'lowpass';
    gain.gain.value = 0;
    source.connect(dull); dull.connect(gain);
    if (side) { gain.connect(side); side.connect(this.out); } else gain.connect(this.out);
    const v = { source, gain, dull, side, one };
    this.set(v, one, true);
    source.onended = () => { this.voices.delete(v); this.safe(() => (side ?? gain).disconnect()); };
    source.start(0, part ? part.from : 0);
    return v;
  }
  from(one) { return one.at && this.camera ? placed(this.camera, one.at, one.reach) : { loud: 1, side: 0, open: 20000 }; }
  /** Loudness, pitch and place, softly unless it only begins. */
  set(v, one, first = false) {
    const now = this.ctx.currentTime, p = this.from(one);
    const to = (param, x, soft) => { if (!param || !Number.isFinite(x)) return; if (first) param.value = x; else param.setTargetAtTime(x, now, soft); };
    v.one = one;
    v.level = Math.max(0, Math.min(1, one.loud)) * p.loud || 0;      // no number at all is silence
    // What is struck has to be there at once, and it begins in silence anyway. A loop comes in softly.
    if (first && !one.hold) v.gain.gain.value = v.level; else v.gain.gain.setTargetAtTime(v.level, now, first ? FADE : SOFT);
    to(v.source.playbackRate, Math.max(0.1, Math.min(4, one.pitch)), 0.04);
    to(v.dull.frequency, p.open, 0.05);
    to(v.side?.pan, p.side, 0.05);
  }
  end(v, soft = FADE) {
    this.safe(() => { const now = this.ctx.currentTime; v.gain.gain.setTargetAtTime(0, now, soft); v.source.stop(now + soft * 7); });
  }
  /** After every picture: where one hears from. Asked only by a game that puts sounds at places. */
  look(camera) { if (this.places) this.safe(() => { this.camera = camera(); }); }
  /** After every step of the game: `text` is what orc_heard gave. What goes wrong with one sound leaves the others alone. */
  hear(text, step, camera) {
    if (!this.used && !text) return;
    const asked = readHeard(text);
    if (!this.used && asked.length) this.begins(new Set(asked.map((a) => a.name)));
    if (!this.ctx || this.ctx.state !== 'running') return;
    const still = new Set(), once = new Map();
    if (asked.some((a) => a.at)) { this.places = true; if (!this.camera) this.look(camera); }
    for (const a of asked) {
      if (a.hold) { still.add(a.key); this.safe(() => this.go(a)); continue; }
      // The same twice in a step is one, the louder as it is heard from here.
      const level = this.safe(() => a.loud * this.from(a).loud) || 0, other = once.get(a.name);
      if (!other || other.level < level) once.set(a.name, { a, level });
    }
    let n = 0;
    for (const { a } of once.values()) this.safe(() => this.strike(a, step * 64 + n++));
    for (const [key, v] of this.held) if (!still.has(key)) { this.held.delete(key); this.end(v); }
  }
  go(a) {
    const had = this.held.get(a.key);
    if (had) return this.set(had, a);
    const v = this.begin(a.name, a, true);
    if (v) this.held.set(a.key, v);
  }
  strike(a, chance) {
    const v = this.begin(a.name, { ...a, pitch: a.pitch * varied(chance, this.list.find((s) => s.name === a.name)?.vary ?? 0.03) }, false);
    if (!v) { if (!this.buffers.has(a.name)) this.late.set(a.name, { a, chance, since: this.ctx.currentTime }); return; }
    this.voices.add(v);
    if (this.voices.size > MOST) { const least = [...this.voices].reduce((x, y) => (y.level < x.level ? y : x)); this.voices.delete(least); this.end(least, 0.01); }
  }
  /** The game is over for good. */
  close() { this.late.clear(); this.safe(() => { for (const v of [...this.held.values(), ...this.voices]) this.end(v); this.held.clear(); this.voices.clear(); }); }
}
