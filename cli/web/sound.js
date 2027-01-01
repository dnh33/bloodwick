// Plays what a game asks to be heard (../CONTRACT.md, "Sound"). The game's own module makes the samples, once, in a thread
// beside the page. Without a sound device, or in a browser that refuses, the game goes on in silence and nobody is told:
// nothing here may throw or write to the console.
export const RATE = 48000;
/** At once, at most. The faintest one goes first, and last what is spoken or what the game never wants to lose. */
export const MOST = 24;
/** Seconds a change of loudness takes. A jump would be a click. */
const SOFT = 0.02, FADE = 0.09;
/** Seconds from one room's echo to the next one's. */
const ROOMS = 0.35;
/** Seconds until music and what is around are down when somebody begins to speak, and until they are back: a breath between two sentences
 *  shouldn't lift them. */
const SINKS = 0.12, RISES = 0.6;
/** How loud a voice has to be here for the others to give way. */
const SPOKEN = 0.05;
/** 0 to 1, and all of it for what isn't a number. */
const share = (x) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 1);
/** Seconds until all others have stepped back for a shot or a blow (`hush`), and how long they stay there before they begin to come back. */
const HUSHED = 0.012, STAYS = 0.09;
/** Seconds a sound may come too late. */
const LATE = 0.25;
/** The same for one that stays packed until it is wanted: words a moment late are better than none. */
const UNPACKS = 1;
/** Steps that a sound may lie apart when its step is played again, and still be the same one. */
const ECHO = 12;
/** Steps for which a packed sound stays unpacked after it was last wanted or heard: ten seconds. */
const KEEPS = 600;

/** Three thousandths of a second at an end that isn't silent: cut off in the middle of a wave, a recording ticks. */
export function softened(x) {
  const n = Math.min(144, x.length >> 1), last = x.length - 1;
  if (Math.abs(x[0]) > 0.005) for (let i = 0; i < n; i++) x[i] *= i / n;
  if (Math.abs(x[last]) > 0.005) for (let i = 0; i < n; i++) x[last - i] *= i / n;
}
/** A room's answer with another count of samples a second, and as strong as before: fewer of them have to be larger. */
export function counted(x, channels, rate) {
  const n = x.length / channels, m = Math.floor((n - 1) * rate / RATE), by = RATE / rate, out = new Float32Array(m * channels);
  for (let i = 0; i < m; i++) { const at = Math.floor(i * by), k = i * by - at; for (let c = 0; c < channels; c++) out[i * channels + c] = (x[at * channels + c] * (1 - k) + x[(at + 1) * channels + c] * k) * by; }
  return out;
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

/** A browser makes everything that goes through its compressor louder by about so much, also what is never held down. What goes past it gets the same. */
const MADE_UP = 1.55;
/** For a shot, which goes past what holds loud things down: as it is up to 0.8, and bent softly below 1 from there on, so nothing is ever cut off.
 *  Curve for a WaveShaper that hears a third of it. */
const CEILING = Float32Array.from({ length: 6001 }, (_, i) => { const x = (i - 3000) / 1000, a = Math.abs(x); return a <= 0.8 ? x : Math.sign(x) * (0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2)); });
/** The lines of orc_heard: [{ hold, name, loud, pitch, at, reach, behind }], and for a loop its `key`; `room` beside them, { name, wet, open }, or null, and `mix`,
 *  how loud whole channels are: a Map; `follow`, what sounds already and is told anew; and `soon`, the names of those that will be wanted. */
export function readHeard(text) {
  const out = [], count = new Map(), mix = new Map(), follow = [], soon = [];
  let room = null;
  for (const line of text.split('\n')) {
    const w = line.split(' ');
    if (w[0] === 'room' && w.length === 4) { room = { name: w[1], wet: Number(w[2]), open: Number(w[3]) }; continue; }
    if (w[0] === 'mix' && w.length === 3) { mix.set(w[1], Number(w[2])); continue; }
    if (w[0] === 'soon' && w.length === 2) { soon.push(w[1]); continue; }
    if (!['play', 'hold', 'follow'].includes(w[0]) || (w.length !== 4 && w.length !== 8 && w.length !== 9)) continue;
    const [loud, pitch, x, y, z, reach, behind = 0] = w.slice(2).map(Number), one = { hold: w[0] === 'hold', name: w[1], loud, pitch, at: x === undefined ? null : [x, y, z], reach, behind };
    if (w[0] === 'follow') { follow.push(one); continue; }
    if (one.hold) { const n = count.get(one.name) ?? 0; count.set(one.name, n + 1); one.key = `${one.name} ${n}`; }
    out.push(one);
  }
  return Object.assign(out, { room, mix, follow, soon });
}
/** In a game for several steps are played again, and a picture may make more than one. A step that is played again is heard only in what is new in it: the
 *  rest was heard already, maybe a moment earlier or later. */
export class Retold {
  constructor() { this.once = []; this.begun = new Map(); }
  clear() { this.begun.clear(); }
  /** After each step `k`: `text` is what orc_heard gave, `fresh` whether the step is played for the first time. */
  step(k, text, fresh) {
    for (const line of text.split('\n')) {
      if (line.startsWith('soon ')) this.once.push(line);      // maybe said in this step alone
      if (!line.startsWith('play ')) continue;
      const name = line.split(' ', 2)[1], at = (this.begun.get(name) ?? []).filter((x) => x > k - 60);
      if (fresh || !at.some((x) => Math.abs(x - k) <= ECHO)) { this.once.push(line); at.push(k); }
      this.begun.set(name, at);
    }
  }
  /** What is to be heard now: all that began since the last time, and what the last step says of all else. */
  take(text) {
    const all = [...this.once, ...text.split('\n').filter((l) => l && !/^(play|soon) /.test(l))].join('\n');
    this.once = [];
    return all;
  }
}
/** How a sound at a place comes to the camera's ears. Within a tenth of `reach` it is as loud as it was asked for, there a
 *  tenth, and at twice as far gone: { loud, side: -1 left to 1 right, open: Hz that still get through, room }. `behind` is how much stands between, 0 to 1:
 *  a wall takes the high tones first. What lies at one's back is a little duller, for the ears look ahead. `room` is how loud the room hears it, which is the
 *  same wherever one stands in it: so what is far off is mostly echo. */
export function placed({ eye, ahead, up }, at, reach = 25, behind = 0) {
  reach = Math.max(1, reach || 1);
  const way = at.map((x, i) => x - eye[i]), far = Math.hypot(...way);
  const right = [ahead[1] * up[2] - ahead[2] * up[1], ahead[2] * up[0] - ahead[0] * up[2], ahead[0] * up[1] - ahead[1] * up[0]];
  const side = far > 0.01 ? right.reduce((s, x, i) => s + x * way[i], 0) / far : 0;
  // What is close is on both sides, and nothing is ever in one ear alone.
  const near = reach / 10, there = Math.max(0, Math.min(1, 2 - far / reach)), wall = 1 - 0.6 * behind;
  const back = far > 0.01 ? Math.max(0, -ahead.reduce((s, x, i) => s + x * way[i], 0) / far) * Math.min(1, far) : 0;
  const up_ = far > 0.01 ? up.reduce((s, x, i) => s + x * way[i], 0) / far : 0, front = far > 0.01 ? ahead.reduce((s, x, i) => s + x * way[i], 0) / far : 1;
  return {
    // which way it lies: right, up, back
    toward: [side, up_, -front],
    loud: near / Math.max(near, far) * there * wall, side: Math.max(-1, Math.min(1, side)) * 0.8 * Math.min(1, far / 3), room: Math.min(near, 3) * there * wall,
    open: Math.max(behind ? 250 : 900, 20000 / (1 + far / reach * 3) * (1 - 0.6 * back) * (1 - behind) ** 2),
  };
}
/** A little higher or lower each time, or a row of steps rattles like a machine. The same for the same step. */
export const varied = (step, vary = 0.03) => { const x = Math.sin(step * 12.9898) * 43758.5453; return 1 + ((x - Math.floor(x)) * 2 - 1) * vary; };

export class Sounds {
  /** `list`: what orc_sounds names. One with `packed: true` is asked for when it is wanted, and again whenever it was let go. `make(i)`: a promise of its samples, { samples, channels }, or of a whole { buffer }, or null. It is asked for all of
   *  them, once, when the game asks for its first sound, and for that one first; `used` is told then. Sounds with `preload: true` may be loaded earlier via `preload()`. */
  constructor(list, make, { Context = globalThis.AudioContext, page = globalThis.document, user = globalThis.navigator?.userActivation, session = globalThis.navigator?.audioSession, keep = true, used = () => {}, store, clock = () => performance.now() / 1000 } = {}) {
    const stats = { requested: 0, started: 0, droppedLate: 0, unavailable: 0, byName: Object.create(null), recentDrops: [] }, known = new Set(list.map((s) => s.name));
    Object.assign(this, { list, make, known, stats, clock, opening: new Map(), told: used, used: false, loading: new Map(), failed: new Set(), late: new Map(), packed: new Map(list.flatMap((s, i) => (s.packed ? [[s.name, i]] : []))), stays: new Map(), turn: 0, most: 0, wanting: new Set(), waitingHeld: new Map(), Context, page, user, session, buffers: new Map(), ready: new Map(), held: new Map(), voices: new Set(), youngest: new Map(), ctx: null, camera: null, places: false, rooms: new Map(), room: null, buses: new Map(), wishes: new Map(), mixes: new Map(), of: new Map(list.map((s) => [s.name, s])) });
    // A game that uses M itself can't be unmuted, so it doesn't ask what another game on this address was told.
    this.store = !keep ? null : store ?? (() => { try { return globalThis.localStorage; } catch { return null; } })();
    try { this.off = this.store?.getItem('orc sound') === 'off'; } catch { this.off = false; }
  }
  ofName(name) { return this.stats.byName[name] ??= { requested: 0, started: 0, droppedLate: 0, unavailable: 0 }; }
  count(name, field) { this.stats[field] += 1; this.ofName(name)[field] += 1; }
  drop(name, reason, step, since = null) {
    const field = reason === 'late' || reason === 'hidden' || reason === 'replaced' ? 'droppedLate' : 'unavailable';
    this.count(name, field);
    const waitMs = since !== null && this.ctx ? Math.round(Math.max(0, this.ctx.currentTime - since) * 1000) : 0;
    this.stats.recentDrops.push({ name, reason, step, waitMs });
    if (this.stats.recentDrops.length > 32) this.stats.recentDrops.shift();
  }
  fail(name) {
    this.failed.add(name);
    const l = this.late.get(name);
    this.late.delete(name);
    if (l) this.drop(name, 'unavailable', l.step, l.since);
    for (const [key, w] of this.waitingHeld) if (w.name === name) { this.waitingHeld.delete(key); this.drop(name, 'unavailable', w.step); }
  }
  /** Host playback counts for debugging. Never fed back into the game. */
  report() {
    const byName = Object.create(null);
    for (const [k, v] of Object.entries(this.stats.byName)) byName[k] = { ...v };
    return {
      requested: this.stats.requested,
      started: this.stats.started,
      droppedLate: this.stats.droppedLate,
      unavailable: this.stats.unavailable,
      preloaded: this.list.filter((s) => s.preload).map((s) => s.name),
      // bytes of samples that are held now, and the most there ever were at once
      unpacked: { now: this.weight(), most: Math.max(this.most, this.weight()) },
      byName,
      recentDrops: this.stats.recentDrops.map((d) => ({ ...d })),
    };
  }
  /** How many bytes the samples take that are held now. */
  weight() {
    // many cuts of one file are one buffer
    const all = new Set([...this.buffers.values(), ...[...this.ready.values()].map((r) => r.buffer ?? r.samples)]);
    let n = 0;
    for (const x of all) n += (x.length ?? 0) * (x.numberOfChannels ?? 1) * 4;
    return n;
  }
  /** One that stays packed is wanted now or soon: it is unpacked, or stays so for a while longer. All others are there anyway. */
  want(name) {
    const i = this.packed.get(name);
    if (i === undefined || this.failed.has(name)) return;
    this.stays.set(name, this.turn + KEEPS);
    this.load(i);
  }
  /** In every step: lets go of the packed ones that nobody has wanted or heard for a while. What still sounds holds its samples itself. */
  tidy(step) {
    // games for several tell it only after every second or third step
    this.turn += Math.max(1, step - this.lately || 0);
    this.lately = step;
    for (const [name, until] of this.stays) {
      if (!this.buffers.has(name) && !this.ready.has(name)) continue;      // still being unpacked
      if ([...this.voices, ...this.held.values()].some((v) => v.one.name === name)) { this.stays.set(name, this.turn + KEEPS); continue; }
      if (this.turn < until) continue;
      this.most = Math.max(this.most, this.weight());
      // the voice that `follow` would mean has the samples, too
      for (const held of [this.buffers, this.ready, this.stays, this.youngest]) held.delete(name);
      this.loading.delete(this.packed.get(name));
    }
  }
  load(i) {
    if (this.loading.has(i)) return this.loading.get(i);
    const s = this.list[i];
    const p = Promise.resolve().then(() => this.make(i)).then((made) => {
      if (!made?.samples?.length && !made?.buffer?.length) { this.fail(s.name); return false; }
      this.ready.set(s.name, { ...made, ...s });
      // The very first one was asked for before it was there. A moment later it still belongs to what is seen.
      const l = this.late.get(s.name);
      this.late.delete(s.name);
      if (l) {
        const waited = this.runs ? this.ctx.currentTime - l.since : 0;
        if (this.runs && waited < (s.packed ? UNPACKS : LATE)) {
          if (s.packed) { const its = this.ofName(s.name); its.waitedMs = Math.max(its.waitedMs ?? 0, Math.round(waited * 1000)); }
          if (this.safe(() => this.strike(l.a, l.chance, l.step)) === undefined) this.drop(s.name, 'failed', l.step, l.since);
        } else this.drop(s.name, this.runs ? 'late' : 'locked', l.step, l.since);
      }
      return true;
    }, () => { this.fail(s.name); return false; });
    this.loading.set(i, p);
    return p;
  }
  /** Loads sounds marked `preload: true` before the game begins, without marking sound as used. */
  preload() {
    const want = [];
    for (let i = 0; i < this.list.length; i++) if (this.list[i].preload) want.push(this.load(i));
    return want;
  }
  begins(first) {
    this.used = true;
    const all = this.list.map((s, i) => ({ s, i })), is = ({ s }) => first.has(s.name);
    for (const { i } of [...all.filter(is), ...all.filter((x) => !is(x) && !x.s.packed)]) if (!this.loading.has(i)) { if (this.packed.has(this.list[i].name)) this.want(this.list[i].name); else this.load(i); }
    this.safe(() => this.told());
  }
  /** Whether time goes on for the sounds. In a mix without a device (`mixed`) it always does. */
  get runs() { return !!this.steady || this.ctx?.state === 'running'; }
  safe(work) { try { return work(); } catch { return undefined; } }
  /** From a key or a click, as often as there is one: browsers let sound begin only there, and Safari stops it now and then. */
  wake() {
    this.safe(() => {
      // Escape is a key and allows nothing: a browser would write a warning.
      if (this.user?.hasBeenActive === false) return;
      if (!this.ctx && this.Context) {
        const ctx = new this.Context({ latencyHint: 'interactive' }), end = ctx.createDynamicsCompressor(), out = ctx.createGain();
        out.gain.value = this.off ? 0 : this.whole;
        // Quiet things stay as they are, and many loud ones together don't clip.
        for (const [k, v] of Object.entries({ threshold: -9, knee: 6, ratio: 12, attack: 0.003, release: 0.18 })) end[k].value = v;
        out.connect(end);
        // What all else steps back for keeps its first sharp thousandths of a second: it doesn't go through there.
        const last = this.list.some((s) => s.hush) ? ctx.createWaveShaper?.() : null, hard = last && ctx.createGain();
        if (hard) {
          const third = ctx.createGain();
          third.gain.value = 1 / 3; last.curve = CEILING; hard.gain.value = out.gain.value * MADE_UP;
          end.connect(third); hard.connect(third); third.connect(last); last.connect(ctx.destination);
        } else end.connect(ctx.destination);
        Object.assign(this, { ctx, out, hard });
        this.aloud();
        if (this.list.some((s) => s.echo)) this.house();
      }
      if (this.ctx && !this.runs && !this.page?.hidden && !this.resting) this.ctx.resume()?.then?.(() => this.opened(), () => {});
    });
  }
  /** The first click may begin the game, too, and the sound itself takes a moment to come on. What was asked for meanwhile is played then, if that
   *  moment was short. Its own clock stands still until it runs, so the page's clock counts. */
  opened() {
    if (!this.runs) return;
    const all = [...this.opening];
    this.opening.clear();
    if (all.length) this.safe(() => this.enter(this.entered));      // its echo, too
    for (const [name, o] of all) {
      const waited = this.clock() - o.since;
      if (waited >= LATE) this.drop(name, 'late', o.step);
      else if (this.safe(() => this.strike(o.a, o.chance, o.step, waited)) === undefined) this.drop(name, 'failed', o.step);
    }
  }
  /** One for `opened`. False when nothing is about to come on. */
  waits(a, chance, step) {
    if (!this.ctx || this.page?.hidden || this.resting) return false;
    const had = this.opening.get(a.name);
    if (had) this.drop(a.name, 'replaced', had.step);
    this.opening.set(a.name, { a, chance, since: this.clock(), step });
    return true;
  }
  /** The game's page lets everything stand still, or go on in the middle of the sound. */
  rest(on) { if (this.resting === on) return; this.resting = on; this.sleep(!!this.page?.hidden); }
  sleep(hidden) {
    // The clock of the sounds stands still then, so one that waited would be played much too late.
    if (hidden || this.resting) { for (const [name, l] of this.late) this.drop(name, 'hidden', l.step, l.since); this.late.clear(); for (const [name, o] of this.opening) this.drop(name, 'hidden', o.step); this.opening.clear(); }
    this.safe(() => { if (this.ctx) (hidden || this.resting ? this.ctx.suspend() : this.ctx.resume())?.catch?.(() => {}); });
  }
  /** Only a game with rooms has these: `world` is what the ears get, and can be dulled as a whole; `sent` is what the room gets. */
  house() {
    const { ctx } = this, world = ctx.createBiquadFilter(), sent = ctx.createGain();
    world.type = 'lowpass'; world.Q.value = 0.5; world.frequency.value = 20000;
    world.connect(this.out);
    const hit = this.hard && ctx.createBiquadFilter();
    if (hit) { hit.type = 'lowpass'; hit.Q.value = 0.5; hit.frequency.value = 20000; hit.connect(this.hard); }
    Object.assign(this, { world, sent, hit });
  }
  /** The room one stands in, how much of its echo is heard, and how high the tones are that get through to the ears at all. */
  enter(room) {
    if (!this.world) return;
    const { ctx } = this, now = ctx.currentTime, had = this.room;
    if (Number.isFinite(room?.open) || !room) for (const w of [this.world, this.hit]) w?.frequency.setTargetAtTime(Math.max(60, Math.min(20000, room?.open ?? 20000)), now, 0.06);
    const name = room?.name ?? null;
    if (name && !this.rooms.has(name)) {
      const buffer = this.list.some((s) => s.name === name && s.echo) && this.buffer(name);
      if (!buffer) return;      // still being worked out; it is asked for again in the next step
      const folds = ctx.createConvolver(), gain = ctx.createGain();
      folds.normalize = false; folds.buffer = buffer; gain.gain.value = 0;
      folds.connect(gain); gain.connect(this.world);
      this.rooms.set(name, { folds, gain, on: false });
    }
    if (had !== name) {
      const old = this.rooms.get(had);
      // it rings out where it was, and is taken off when nothing is left: a room that nobody is in costs nothing
      if (old) { old.gain.gain.setTargetAtTime(0, now, ROOMS / 3); old.leaves = now + ROOMS * 3; }
      this.room = name;
    }
    const r = this.rooms.get(name);
    if (r) {
      if (!r.on) { this.sent.connect(r.folds); r.on = true; }
      r.leaves = null;
      r.gain.gain.setTargetAtTime(Math.max(0, Math.min(4, room.wet)), now, ROOMS / 3);
    }
    for (const x of this.rooms.values()) if (x.on && x.leaves && x.leaves < now) { this.sent.disconnect(x.folds); x.on = false; x.leaves = null; }
  }
  /** An iPhone's switch for silence also silences a page, unless the page says that it plays, as a film does. That ends the music of another
   *  app, so a muted game doesn't. A page that has chosen something itself, as for a microphone, keeps it. */
  aloud() { this.safe(() => { const s = this.session, was = this.off ? 'playback' : 'auto'; if (s?.type === was) s.type = this.off ? 'auto' : 'playback'; }); }
  mute(off = !this.off) {
    this.off = off;
    if (this.ctx) this.aloud();
    this.safe(() => this.store?.setItem('orc sound', off ? 'off' : 'on'));
    this.safe(() => { this.levels(off ? 0 : this.whole); });
    return off;
  }
  /** What all sounds of a channel go through, made when the first one needs it. */
  bus(channel) {
    const had = this.buses.get(channel);
    if (had) return had;
    const { ctx } = this, loud = this.wants(channel), gate = (to, x = loud) => { const g = ctx.createGain(); g.gain.value = x; g.connect(to); return g; };
    // What makes the others step back goes past the place where they do.
    const all = { out: this.out, world: this.world, sent: this.sent };
    if (channel.endsWith('!')) Object.assign(all, this.hard && { out: this.hard, world: this.hit });
    else if (this.list.some((s) => s.hush)) { this.rest_ ??= { out: gate(all.out, 1), world: all.world && gate(all.world, 1), sent: all.sent && gate(all.sent, 1) }; Object.assign(all, this.rest_); }
    const b = { loud, out: gate(all.out), world: all.world && gate(all.world), sent: all.sent && gate(all.sent) };
    this.buses.set(channel, b);
    return b;
  }
  /** Everything else steps back at once for this one and comes softly back: as far as it is loud here. */
  hush([left, back], level) {
    const now = this.ctx.currentTime, low = 1 - (1 - left) * Math.min(1, level), had = this.hushed;
    if (level < SPOKEN || !this.rest_) return;
    // Others may still be coming back from the one before, such as another layer of the same shot. Whichever leaves less of them now, counts: a faint
    // one neither lifts them nor keeps them down.
    const still = !had ? 1 : now < had.until ? had.low : 1 - (1 - had.low) * Math.exp((had.until - now) * 3 / had.back);
    if (low >= still) return;
    this.hushed = { low, back, until: now + STAYS };
    for (const g of Object.values(this.rest_)) if (g) { g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(low, now, HUSHED / 3); g.gain.setTargetAtTime(1, now + STAYS, back / 3); }
  }
  /** Whether somebody speaks now, loud enough to be heard from here. A voice is over when its samples are. */
  get spoken() { return [...this.voices, ...this.held.values()].some((v) => v.speech && v.level > SPOKEN && this.given('speech') > 0 && !(v.until <= this.ctx.currentTime)); }
  /** What the game says of a channel and what the player has set. Nothing steps back for a sound that this makes silent. */
  given(channel) { return share(this.mixes.get(channel)) * share(this.wishes.get(channel)) * share(this.player?.(channel)); }
  /** How loud a channel should be: as given, and less under speech. */
  wants(channel) {
    channel = channel.replace('!', '');
    const sinks = this.speaks ? share(this.list.find((s) => s.channel === channel && s.under !== undefined)?.under) : 1;
    return this.given(channel) * sinks;
  }
  /** After every step, and when the player sets something: brings the channels there, softly. */
  balance() {
    this.speaks = this.spoken;
    for (const [channel, b] of this.buses) {
      const loud = this.wants(channel), now = this.ctx.currentTime;
      if (loud === b.loud) continue;
      for (const g of [b.out, b.world, b.sent]) g?.gain.setTargetAtTime(loud, now, (loud < b.loud ? SINKS : RISES) / 3);
      b.loud = loud;
    }
  }
  /** How loud everything is, 0 to 1, for a page with a setting for it; or only one channel: `loud(0.5, 'music')`. */
  loud(volume, channel) {
    if (channel) { this.wishes.set(channel, volume); this.safe(() => this.ctx && this.balance()); return; }
    this.volume = volume;
    this.sets();
  }
  /** What the player chose in the settings: `of(kind)` gives 0 to 1 for `all` and for each channel. It counts beside what the game's own page says, and
   *  neither ever overwrites the other. */
  chosen(of) { this.player = of; this.sets(); this.safe(() => this.ctx && this.balance()); }
  /** How loud it all is, when it isn't muted. */
  get whole() { return 0.9 * (this.volume ?? 1) * (this.player?.('all') ?? 1); }
  levels(loud) { const now = this.ctx?.currentTime; this.out?.gain.setTargetAtTime(loud, now, SOFT); this.hard?.gain.setTargetAtTime(loud * MADE_UP, now, SOFT); }
  sets() { if (!this.off) this.safe(() => { this.levels(this.whole); }); }
  buffer(name) {
    const had = this.buffers.get(name), made = this.ready.get(name);
    if (had || !made) return had;
    this.ready.delete(name);      // whatever happens: one that can't be used isn't tried again at every step
    if (made.buffer) { this.buffers.set(name, made.buffer); return made.buffer; }
    try {
      // What folds has to have the device's own count of samples a second, or the browser refuses it; all else it brings over by itself.
      const its = this.ctx.sampleRate, { samples, channels = 1 } = made.echo && its && its !== RATE ? { samples: counted(made.samples, made.channels, its), channels: made.channels } : made;
      const n = samples.length / channels, b = this.ctx.createBuffer(channels, n, made.echo && its ? its : RATE);
      for (let c = 0; c < channels; c++) { const to = b.getChannelData(c); if (channels === 1) to.set(samples); else for (let i = 0; i < n; i++) to[i] = samples[i * channels + c]; }
      this.buffers.set(name, b);
      return b;
    } catch { this.failed.add(name); return null; }
  }
  begin(name, one, loop) {
    const buffer = this.buffer(name);
    if (!buffer) return null;
    const { ctx } = this, source = ctx.createBufferSource(), gain = ctx.createGain(), dull = ctx.createBiquadFilter();
    // one's own body, and the interface, are heard past the room
    const its = this.of.get(name), near = !this.world || its?.near, ears = !!(its?.ears && one.at && ctx.createPanner), side = ears ? ctx.createPanner() : ctx.createStereoPanner?.(), bus = this.bus((its?.channel ?? 'effects') + (its?.hush ? '!' : '')), to = near ? bus.out : bus.world, room = near ? null : ctx.createGain();
    Object.assign(source, { buffer, loop });
    // Only a part of a file goes round: around it lies more of the same, so it fits wherever unpacking has moved it. If the file ends before the part
    // does, all of it goes round.
    // One of many in a file is cut off where the file ends; its two numbers come rounded, so the last one may seem to reach past it.
    const part = this.list.find((s) => s.name === name && s.long && (!loop || s.from + s.long <= buffer.duration));
    if (part && loop) Object.assign(source, { loopStart: part.from, loopEnd: part.from + part.long });
    // as two ears hear it: also whether it is above, or behind. How loud it is there `placed` says already
    if (ears) Object.assign(side, { panningModel: 'HRTF', distanceModel: 'linear', rolloffFactor: 0 });
    dull.type = 'lowpass';
    gain.gain.value = 0;
    source.connect(dull); dull.connect(gain);
    if (side) { gain.connect(side); side.connect(to); } else gain.connect(to);
    if (room) { room.gain.value = 0; dull.connect(room); room.connect(bus.sent); }
    const v = { source, gain, dull, side, ears, room, one, speech: its?.channel === 'speech', keep: !!its?.keep || its?.channel === 'speech', until: loop ? Infinity : ctx.currentTime + (part?.long ?? buffer.duration ?? Infinity) / Math.max(0.1, Math.min(4, one.pitch)) };
    this.set(v, one, true);
    source.onended = () => { this.voices.delete(v); this.safe(() => (side ?? gain).disconnect()); this.safe(() => room?.disconnect()); };
    if (part && !loop) source.start(0, part.from, part.long); else source.start(0, part ? part.from : 0);
    return v;
  }
  from(one) { return one.at && this.camera ? placed(this.camera, one.at, one.reach, one.behind) : { loud: 1, side: 0, toward: [0, 0, -1], open: 20000, room: 1 }; }
  /** Loudness, pitch and place, softly unless it only begins. */
  set(v, one, first = false) {
    const now = this.ctx.currentTime, p = this.from(one);
    const to = (param, x, soft) => { if (!param || !Number.isFinite(x)) return; if (first) param.value = x; else param.setTargetAtTime(x, now, soft); };
    v.one = one;
    v.level = Math.max(0, Math.min(1, one.loud)) * p.loud || 0;      // no number at all is silence
    // What is struck has to be there at once, and it begins in silence anyway. A loop comes in softly.
    if (first && !one.hold) v.gain.gain.value = v.level; else v.gain.gain.setTargetAtTime(v.level, now, first ? FADE : SOFT);
    if (v.room) { const sent = Math.max(0, Math.min(1, one.loud)) * p.room || 0; if (first && !one.hold) v.room.gain.value = sent; else v.room.gain.setTargetAtTime(sent, now, first ? FADE : SOFT); }
    to(v.source.playbackRate, Math.max(0.1, Math.min(4, one.pitch)), 0.04);
    to(v.dull.frequency, p.open, 0.05);
    if (v.ears) ['positionX', 'positionY', 'positionZ'].forEach((x, i) => to(v.side[x], p.toward[i], 0.03)); else to(v.side?.pan, p.side, 0.05);
  }
  end(v, soft = FADE) {
    this.safe(() => { const now = this.ctx.currentTime; v.gain.gain.setTargetAtTime(0, now, soft); v.room?.gain.setTargetAtTime(0, now, soft); v.source.stop(now + soft * 7); });
  }
  /** After every picture: where one hears from. Asked only by a game that puts sounds at places. */
  look(camera) { if (this.places) this.safe(() => { this.camera = camera(); }); }
  /** After every step of the game: `text` is what orc_heard gave. What goes wrong with one sound leaves the others alone. */
  hear(text, step = 0, camera) {
    this.tidy(step);
    if (!this.used && !text) return;
    const asked = readHeard(text);
    for (const name of asked.soon) this.want(name);
    if (!this.used && asked.length) this.begins(new Set([...asked.map((a) => a.name), asked.room?.name]));
    // before anything is played, also what waited for the sound to come on: where one hears from, and in which room
    this.entered = asked.room;
    if (this.ctx && [...asked, ...asked.follow].some((a) => a.at)) { this.places = true; if (!this.camera) this.look(camera); }
    this.opened();
    for (const [name, o] of this.opening) if (this.clock() - o.since >= LATE) { this.opening.delete(name); this.drop(name, 'locked', o.step); }
    const running = this.runs, { known } = this, still = new Set(), once = new Map();
    if (running) this.safe(() => this.enter(asked.room));
    this.mixes = asked.mix;      // first, so that a sound begins as loud as its channel is
    for (const a of asked) {
      if (a.hold) {
        still.add(a.key);
        const fresh = !this.wanting.has(a.key);
        if (fresh && known.has(a.name)) {
          this.count(a.name, 'requested');
          if (this.failed.has(a.name)) this.drop(a.name, 'unavailable', step);
          else this.waitingHeld.set(a.key, { name: a.name, step });
        }
        if (!running || this.failed.has(a.name)) continue;
        this.safe(() => this.go(a));
        continue;
      }
      // The same twice in a step is one, the louder as it is heard from here.
      const level = running ? (this.safe(() => a.loud * this.from(a).loud) || 0) : a.loud, other = once.get(a.name);
      if (!other || other.level < level) once.set(a.name, { a, level });
    }
    for (const [key, w] of this.waitingHeld) if (!still.has(key)) {
      this.waitingHeld.delete(key);
      this.drop(w.name, running ? 'late' : (this.Context ? 'locked' : 'no-device'), w.step);
    }
    this.wanting = still;
    let n = 0;
    for (const { a } of once.values()) {
      if (!known.has(a.name)) continue;
      this.count(a.name, 'requested');
      if (this.failed.has(a.name)) { this.drop(a.name, running || !this.Context ? 'unavailable' : 'locked', step); continue; }
      if (!running) { const chance = step * 64 + n++; if (!this.waits(a, chance, step)) this.drop(a.name, this.Context ? 'locked' : 'no-device', step); continue; }
      if (this.safe(() => this.strike(a, step * 64 + n++, step)) === undefined) this.drop(a.name, 'failed', step);
    }
    for (const a of asked.follow) this.safe(() => this.follow(a));
    if (running) for (const [key, v] of this.held) if (!still.has(key)) { this.held.delete(key); this.end(v); }
    if (running) this.safe(() => this.balance());
  }
  /** What plays already, or waits for its samples: the youngest of that name is now so loud, so high and there. */
  follow(a) {
    for (const waits of [this.opening.get(a.name), this.late.get(a.name)]) if (waits) { waits.a = { ...waits.a, ...a }; return; }
    const v = this.youngest.get(a.name), now = this.ctx?.currentTime;
    if (!this.voices.has(v) || !this.runs) return;
    const pitch = a.pitch * v.varied, was = v.one.pitch;
    this.set(v, { ...a, pitch });
    if (v.until > now) v.until = now + (v.until - now) * Math.max(0.1, was) / Math.max(0.1, pitch);
  }
  go(a) {
    const had = this.held.get(a.key);
    if (had) return this.set(had, a);
    this.want(a.name);
    const v = this.begin(a.name, a, true);
    if (v) { this.held.set(a.key, v); this.waitingHeld.delete(a.key); this.count(a.name, 'started'); }
  }
  /** `waited`: seconds that it has waited already. */
  strike(a, chance, step = 0, waited = 0) {
    this.want(a.name);
    const other = varied(chance, this.list.find((s) => s.name === a.name)?.vary ?? 0.03), v = this.begin(a.name, { ...a, pitch: a.pitch * other }, false);
    if (!v) {
      if (this.failed.has(a.name)) { this.drop(a.name, 'failed', step); return true; }
      if (!this.buffers.has(a.name)) {
        const prev = this.late.get(a.name);
        if (prev) this.drop(a.name, 'replaced', prev.step, prev.since);
        this.late.set(a.name, { a, chance, since: this.ctx.currentTime - waited, step });
      }
      return true;
    }
    this.count(a.name, 'started');
    v.varied = other;
    this.youngest.set(a.name, v);
    this.voices.add(v);
    const { hush, channel = 'effects' } = this.of.get(a.name) ?? {};
    if (hush && this.given(channel) > 0) this.hush(hush, v.level);
    if (this.voices.size > MOST) { const least = [...this.voices].reduce((x, y) => ((y.keep === x.keep ? y.level < x.level : x.keep) ? y : x)); this.voices.delete(least); this.end(least, 0.01); }
    return true;
  }
  /** The game is over for good. */
  close() { this.late.clear(); this.opening.clear(); this.waitingHeld.clear(); this.safe(() => { for (const v of [...this.held.values(), ...this.voices]) this.end(v); this.held.clear(); this.voices.clear(); }); }
}

/** What a film keeps of its sounds: for each step the lines of orc_heard, and where they were heard from. */
export class SoundLog {
  constructor() { this.steps = []; }
  record(text, step, camera) { this.steps.push({ step, text, camera: text ? camera() : null }); }
}
/** Seconds before the film begins that are played along and cut away, so that loops, echoes and long sounds are in full swing in its first picture. */
const LEAD = 8;
/** The step from which a mix has to play along, so that at `begin` everything sounds that a player would still hear: the loops held then from where they
 *  began, and whatever was struck and is longer than the time since. `made`: a sound's name to its samples or, if it is a file, its buffer. */
export function leads(log, { list, made, begin, rate = 60 }) {
  const least = Math.max(0, begin - LEAD * rate), about = new Map(list.map((s) => [s.name, s]));
  // one that `follow` makes lower is heard for longer
  const lowest = new Map();
  for (const { text } of log.steps) for (const a of readHeard(text).follow) lowest.set(a.name, Math.min(a.pitch, lowest.get(a.name) ?? a.pitch));
  const lasts = (a) => { const m = made.get(a.name), vary = about.get(a.name)?.vary ?? 0.03; return m ? (about.get(a.name)?.long || (m.buffer ? m.buffer.duration : m.samples.length / (m.channels ?? 1) / RATE)) / (Math.max(0.1, Math.min(a.pitch, lowest.get(a.name) ?? a.pitch)) * (1 - vary)) : 0; };
  let from = least, held = new Map();
  for (const { step, text } of log.steps) {
    if (step > begin) break;
    const now = new Map();
    for (const a of readHeard(text)) {
      if (a.hold) now.set(a.key, held.get(a.key) ?? step);
      else if (step + lasts(a) * rate > begin) from = Math.min(from, step);
    }
    held = now;
  }
  return Math.min(from, ...held.values());
}
/** Lets the browser read what it needs to place a sound for two ears, before a mix begins. Chrome never goes on with a mix that begins in the moment
 *  in which it begins to read that, and says nothing: on a busy computer about every fourth one. A quarter of a second between the two is enough. What
 *  comes back has to be held until the mix is over, or the browser forgets what it read. */
async function twoEars() {
  const nap = (ms) => new Promise((done) => setTimeout(done, ms)), ctx = new OfflineAudioContext(2, 128, RATE), panner = ctx.createPanner(), one = ctx.createConstantSource();
  panner.panningModel = 'HRTF'; one.connect(panner).connect(ctx.destination); one.start();
  await nap(250);
  if (!await Promise.race([ctx.startRendering().then(() => true), nap(20000)])) throw Error('the browser didn\'t come back from placing a sound for two ears, which `.ears` in `about` asks for: try it again');
  return [panner];
}
/** The sound of a film, as an AudioBuffer: from step `begin` on, `seconds` long. The same `Sounds` as in a played game does it, on a clock that waits for each
 *  step, so rooms, walls and everything a game can ask for sound as they do there. `made`: a sound's name to its samples or its buffer. */
export async function mixed(log, { list, made, begin, seconds, rate = 60 }) {
  const heads = list.some((s) => s.ears) ? await twoEars() : [];
  const first = leads(log, { list, made, begin, rate }), lead = (begin - first) / rate, frames = Math.max(1, Math.round(seconds * RATE)), skip = Math.round(lead * RATE);
  const ctx = new OfflineAudioContext(2, skip + frames, RATE), s = new Sounds(list.map((one) => ({ ...one, packed: false })), () => null, { Context: function Mix() { return ctx; }, page: null, user: null, session: null, keep: false });
  Object.assign(s, { steady: true, used: true, places: true });
  for (const one of list) if (made.get(one.name)) s.ready.set(one.name, { ...made.get(one.name), ...one }); else s.failed.add(one.name);
  s.wake();
  for (const { step, text, camera } of log.steps) {
    const at = (step - first) / rate;
    if (at < 0 || at * RATE >= skip + frames - 128) continue;
    ctx.suspend(at).then(() => { if (camera) s.camera = camera; s.hear(text, step, () => camera ?? s.camera); }).finally(() => ctx.resume());
  }
  const all = await ctx.startRendering(), out = new AudioBuffer({ length: frames, numberOfChannels: 2, sampleRate: RATE });
  for (let c = 0; c < 2; c++) out.copyToChannel(all.getChannelData(c).subarray(skip, skip + frames), c);
  heads.length = 0;      // held until here, or the browser would forget what it read
  return { buffer: out, began: s.stats.started };
}
/** An AudioBuffer as Opus, for a film: { packets: [{ at (milliseconds), data }], head }. */
export async function opus(buffer) {
  const config = { codec: 'opus', sampleRate: RATE, numberOfChannels: 2, bitrate: 160000 }, packets = [];
  if (!globalThis.AudioEncoder || !(await AudioEncoder.isConfigSupported(config)).supported) throw Error('this browser can\'t write Opus sound');
  let head = null, wrong = null;
  const coder = new AudioEncoder({
    output: (chunk, about) => {
      const d = about?.decoderConfig?.description, b = new Uint8Array(chunk.byteLength);
      if (d && !head) head = d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
      chunk.copyTo(b);
      packets.push({ at: Math.round(chunk.timestamp / 1000), data: b });
    },
    error: (e) => { wrong = e; },
  });
  coder.configure(config);
  const PART = 960, [left, right] = [0, 1].map((c) => buffer.getChannelData(c));
  for (let from = 0; from < buffer.length; from += PART) {
    const n = Math.min(PART, buffer.length - from), data = new Float32Array(n * 2);
    data.set(left.subarray(from, from + n), 0); data.set(right.subarray(from, from + n), n);
    const part = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(from * 1e6 / RATE), data });
    coder.encode(part);
    part.close();
  }
  await coder.flush();
  coder.close();
  if (wrong) throw wrong;
  return { packets, head };
}
