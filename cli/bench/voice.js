// The call. The ways, best first: the browser's own recognition (Chrome or Edge on claude.ai), Claude's dictation (the desktop
// app's main window), the page's own ear on the plain microphone (an installed app), and typing, which always works.
import { own } from './own.js';

const NO_MIC = { deaf: false, start: () => Promise.reject(Error('none')), stop() {} };

export class Voice {
  constructor({ heard, partial, state, notice, step, nowhere }) { Object.assign(this, { heard, partial, state, notice, nowhere });
    this.mic = own.mic?.({ step, begin: () => clearTimeout(this.quiet), part: (t) => this.partial(`${this.pieces} ${t}`.trim()), piece: (t) => { if (this.on && this.way === 'mic') { if (t) this.piece(t, 650); else if (this.pieces) this.quiet = setTimeout(() => this.send(), 650); } } }) ?? NO_MIC;
    this.on = false; this.muted = false; this.lost = 0; this.pieces = ''; this.speaking = false; this.ways = []; }

  async ready() {
    const use = (n) => (globalThis.claude ? globalThis.claude.use(n).catch(() => null) : Promise.resolve(null)), [d, t, p, app] = await Promise.all([use('dictation'), use('tts'), use('permissions'), use('desktop')]);
    this.dictation = d; this.tts = t; const Rec = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition; const inApp = !!(app?.fs || app?.window), given = (document.permissionsPolicy ?? document.featurePolicy)?.allowsFeature?.('microphone') === true;
    let may = Rec && !inApp ? 'prompt' : 'unavailable', mic = own.mic && navigator.mediaDevices?.getUserMedia && globalThis.AudioWorkletNode ? 'prompt' : 'unavailable'; const state = async (n) => { const x = await p.state(n); return x?.state ?? x; }; this.may = p?.state ? state : async () => null;
    if (p?.state) { if (may !== 'unavailable') may = await state('speech').catch(() => may); if (mic !== 'unavailable' && !inApp) { mic = await state('microphone').catch(() => mic); if (mic === 'unavailable' && given) mic = 'prompt'; }      // the window's own word counts more
      }
    this.ways = [...(Rec && may !== 'unavailable' && may !== 'denied' ? ['speech'] : []), ...(d ? ['dictation'] : []), ...(mic !== 'unavailable' && mic !== 'denied' ? ['mic'] : [])]; this.Rec = Rec; this.known = true; if (!this.ways.length) this.nowhere(!!t);
    if (d) { d.onPartial(({ text }) => { if (this.way === 'dictation') this.part(text); }); d.onFinal(({ text }) => { if (this.way === 'dictation') this.piece(text); }); d.onState(({ state, reason }) => { if (this.way !== 'dictation' || !this.on) return; if (state === 'idle' && reason !== 'stopped') this.end(reason === 'viewer_stopped' ? null : 'Listening ended. Press Call to go on.'); }); }
    if (t) t.onState?.(({ state }) => { this.speaking = state === 'speaking'; this.tell(); });
    return this.ways;
  }
  tell() { this.state(!this.on ? 'off' : this.speaking ? 'speaking' : this.muted ? 'muted' : 'listening'); }

  /** Straight from a click. */
  call() {
    if (this.on) return this.end(); if (!this.known) return this.notice('One moment, looking for the microphone.'); this.way = this.ways[0]; if (!this.way) return this.nowhere(!!this.tts);
    this.on = true; this.muted = false; this.begin(); this.tell();
  }
  begin() {
    if (this.way === 'speech') return this.listen(); if (this.way === 'dictation') return this.dictation.start().catch((e) => this.failed(e?.code));
    this.mic.deaf = false; this.mic.start().then(() => { if (!this.on || this.way !== 'mic') this.mic.stop(); }, (e) => this.failed(e?.name === 'NotAllowedError' ? 'not-allowed' : e?.name === 'NotFoundError' ? 'none' : e?.message));
  }
  async failed(code) {
    if (this.way === 'mic') {
      if (code === 'none') return this.end('No microphone is plugged in, or Windows keeps it from this app.');
      if (code !== 'not-allowed') return this.end(`The speech recogniser did not load (${code}). Press Call to try again; typing works.`);
      const may = await this.may('microphone').catch(() => null); if (may === 'granted' || may === 'prompt') return this.end('Press Call once more. If nothing happens, let the app use the microphone in Windows under Settings, Privacy, Microphone.');
      this.ways = []; this.end(); return this.nowhere(!!this.tts);
    }
    const next = this.ways[this.ways.indexOf(this.way) + 1]; if (next === 'mic' && code !== 'dismissed' && await this.may('microphone').catch(() => null) !== 'denied') { this.ways = this.ways.filter((w) => w !== this.way); if (!this.on) return; this.way = 'mic'; this.begin(); return this.tell(); }
    if (this.way === 'dictation') { this.ways = this.ways.filter((w) => w !== 'dictation' || code === 'dismissed'); this.end(code === 'dismissed' ? null : 'The microphone is not allowed here. Typing works.'); return; }
    this.ways = this.ways.filter((w) => w !== 'speech'); this.end(this.ways.length ? 'Press Call once more: it will listen in another way.' : 'The microphone is not allowed here. Typing works. If the page has just loaded again, press Call once more.');
  }
  listen() {
    if (!this.on || this.muted || this.speaking || this.rec || this.way !== 'speech') return; const r = this.rec = new this.Rec(); r.continuous = true; r.interimResults = true; r.lang = navigator.language?.startsWith('en') ? navigator.language : 'en-US'; let done = 0; const from = performance.now();
    r.onresult = (e) => { let part = ''; for (let i = Math.max(e.resultIndex, done); i < e.results.length; i++) { const x = e.results[i]; if (x.isFinal) { done = i + 1; this.lost = 0; this.piece(x[0].transcript); } else part += x[0].transcript; } if (part) this.part(part); };
    r.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture' || e.error === 'language-not-supported' || (e.error === 'network' && ++this.lost > 1)) { r.dead = true; this.rec = null; this.failed(e.error); } };
    r.onend = () => { if (this.rec === r) this.rec = null; if (!r.dead && this.on) setTimeout(() => this.listen(), performance.now() - from < 800 ? 900 : 120); };      // Chrome ends it now and then
    try { r.start(); } catch { this.rec = null; setTimeout(() => this.listen(), 600); }
  }
  part(text) { clearTimeout(this.quiet); this.partial((this.pieces + ' ' + text).trim()); this.quiet = setTimeout(() => this.send(text), 2600); }      // a guess that never settles still counts
  piece(text, wait = 1300) { this.pieces = (this.pieces + ' ' + text).trim(); this.partial(this.pieces); clearTimeout(this.quiet); this.quiet = setTimeout(() => this.send(), wait); }
  send(rest = '') { clearTimeout(this.quiet); const text = (this.pieces + ' ' + rest).trim(); this.pieces = ''; if (rest && this.rec) { const r = this.rec; this.rec = null; r.onresult = null; r.abort(); this.listen(); } this.partial(''); if (text) this.heard(text); }
  mute() { this.muted = !this.muted; if (this.way === 'dictation') { if (this.muted) this.dictation.stop().catch(() => {}); else this.dictation.start().catch((e) => this.failed(e?.code)); } else if (this.way === 'mic') this.mic.deaf = this.muted || this.speaking; else if (this.muted) { this.rec?.abort(); this.rec = null; } else this.listen(); this.tell(); }

  /** Claude's voice. While it speaks the page doesn't listen, or it would hear itself. */
  async say(text) {
    if (!(this.on || this.aloud) || !this.tts || (this.on && this.way === 'dictation')) return; if (this.way === 'mic') this.mic.deaf = true; const mine = this.turn = {}; this.speaking = true; if (this.rec) { const r = this.rec; this.rec = null; r.onend = null; r.abort(); } this.tell();
    try { await this.tts.speak(text.slice(0, 1900), { rate: 1.08 }); } catch (e) { if (e?.code === 'not_granted') this.tts = null; }
    if (this.turn !== mine) return; this.speaking = false; if (this.on) { this.tell(); if (this.way === 'mic') setTimeout(() => { this.mic.deaf = this.muted || this.speaking; }, 250); setTimeout(() => this.listen(), 150); }
  }
  hush() { if (this.speaking) { this.tts?.stop?.(); this.speaking = false; this.turn = null; if (this.way === 'mic') this.mic.deaf = this.muted; this.tell(); this.listen(); } }
  end(why) { this.on = false; clearTimeout(this.quiet); this.pieces = ''; this.partial(''); if (this.rec) { const r = this.rec; this.rec = null; r.onend = null; r.abort(); } if (this.way === 'dictation') this.dictation?.stop().catch(() => {}); this.mic.stop(); this.tts?.stop?.(); this.speaking = false; this.tell(); if (why) this.notice(why); }
}
