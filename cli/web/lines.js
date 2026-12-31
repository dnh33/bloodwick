// Lines from browser to browser (WebRTC), without a server between them. What each has to know of the other goes another way: as a text that people copy,
// or through somebody whom both are already joined with. Whoever is at the other end is known by the certificate (`print`), which nobody can borrow.
import { candidates, fromSdp, toSdp } from './codes.js';

/** Tells a browser how its address looks from outside. Cloudflare says that it is free: developers.cloudflare.com/realtime/turn/faq. */
export const STUN = 'stun:stun.cloudflare.com:3478';
/** So many bytes go in one piece, so many may lie in the browser at once, and so many may wait for somebody who doesn't take them. */
const PIECE = 16000, LIES = 1 << 20, WAITS = 48e6;
const GATHERS = 4000, QUIET = 400, AGAIN = 2000;

/** A line that is open. All comes in its order. Give it `hears(bytes)`, `stirs(more)` for each piece of a long one, and `ends()`; `most`: the longest message that the other one may send. */
class Line {
  constructor(pc, channel, print) {
    Object.assign(this, { pc, channel, print, hears: () => {}, stirs: () => {}, ends: () => {}, most: 1 << 16, queue: [], waiting: 0, parts: [], long: 0, over: false });
    channel.bufferedAmountLowThreshold = LIES / 4;
    channel.onbufferedamountlow = () => this.pours();
    channel.onmessage = ({ data }) => this.gets(data);
    channel.onclose = () => this.end();
    pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.end(); });
  }
  gets(data) {
    if (this.over) return;
    const b = data instanceof ArrayBuffer ? new Uint8Array(data) : null;
    if (!b?.length || (!b[0] && b.length === 1) || (this.long += b.length - 1) > this.most) { this.end(); return; }
    this.parts.push(b.subarray(1));
    this.stirs(!b[0]);
    if (!b[0]) return;                                // more of it comes
    const whole = this.parts.length === 1 ? this.parts[0].slice() : new Uint8Array(this.long);
    if (this.parts.length > 1) { let at = 0; for (const p of this.parts) { whole.set(p, at); at += p.length; } }
    this.parts = []; this.long = 0;
    if (whole.length) this.hears(whole);
  }
  send(bytes) {
    if (this.over || this.closing) return;
    for (let at = 0; at < bytes.length; at += PIECE) {
      const part = bytes.subarray(at, at + PIECE), b = new Uint8Array(part.length + 1);
      b[0] = at + PIECE >= bytes.length ? 1 : 0; b.set(part, 1);
      this.queue.push(b); this.waiting += b.length;
    }
    if (this.waiting > WAITS) this.end(); else this.pours();
  }
  pours() {
    if (this.over || this.channel.readyState !== 'open') return;
    let n = 0;
    try { while (n < this.queue.length && this.channel.bufferedAmount < LIES) { this.channel.send(this.queue[n]); this.waiting -= this.queue[n++].length; } } catch { this.end(); return; }
    if (n) this.queue.splice(0, n);
  }
  /** What was sent before still goes out. */
  close() { if (this.over || this.closing) return; this.closing = true; this.pours(); try { this.channel.close(); } catch { /* it is */ } setTimeout(() => this.end(), 1000); }
  end() { if (this.over) return; this.over = true; this.queue = []; this.parts = []; this.pc.close(); this.ends(); }
}

export class Lines {
  /** `stun`: the address of a public helper, or null for none: then only machines in one home, or with an address of their own, find each other. */
  static async make({ stun = STUN } = {}) {
    if (!globalThis.RTCPeerConnection) throw new Error('this browser, or something in it, allows no lines from browser to browser');
    const l = new Lines();
    l.certificate = await RTCPeerConnection.generateCertificate({ name: 'ECDSA', namedCurve: 'P-256' });
    l.how = { iceServers: stun ? [{ urls: stun }] : [], certificates: [l.certificate] };
    const one = l.begins(null);
    l.me = fromSdp((await one.pc.createOffer()).sdp).print;
    one.drop();
    return l;
  }
  begins(print) {
    const pc = new RTCPeerConnection(this.how), channel = pc.createDataChannel('orc', { negotiated: true, id: 0 });
    channel.binaryType = 'arraybuffer';
    const one = { print, pc, drop() { this.dropped = true; clearInterval(this.again); pc.close(); return this; } };
    one.open = new Promise((done) => { channel.onopen = () => { clearInterval(one.again); done(one.line = new Line(pc, channel, one.print)); }; });
    return one;
  }
  /** Waits for the places. `hurries`: a game waits for it, so a helper that didn't answer before isn't waited for again. Some browsers say only after many seconds that there are no more, so it is enough when none has come for a while, and the one
   *  that others outside see is among them. */
  gathers(pc, hurries) {
    return new Promise((done) => {
      let quiet = null, seen = !this.how.iceServers.length || (hurries && this.mute);
      const ends = () => { clearTimeout(quiet); clearTimeout(most); done(); }, most = setTimeout(() => { this.mute ||= !seen; ends(); }, GATHERS);
      const looks = () => { if (pc.iceGatheringState === 'complete' || pc.connectionState === 'closed') ends(); };
      pc.addEventListener('icegatheringstatechange', looks);
      pc.addEventListener('icecandidate', ({ candidate }) => {
        if (!candidate?.candidate) return;
        if (candidate.type === 'srflx') { seen = true; this.mute = false; }
        clearTimeout(quiet);
        if (seen) quiet = setTimeout(ends, QUIET);
      });
      looks();
    });
  }
  /** Its places, too: all that come within some seconds. */
  async knows(one, made, hurries) {
    const all = this.gathers(one.pc, hurries);
    await one.pc.setLocalDescription(made);
    await all;
    if (one.dropped) throw new Error('it was dropped');
    one.known = fromSdp(one.pc.localDescription.sdp);
    return one;
  }
  /** Begins one: { known } goes to the other, `answered` gets what comes back, `open` is the line. `print`: whom it is for, if one knows. */
  async calls(print = null) {
    const one = this.begins(print);
    one.answered = async (known) => {
      if (one.taken || (one.print && one.print !== known.print)) return false;
      one.taken = true; one.print = known.print;
      await one.pc.setRemoteDescription({ type: 'answer', sdp: toSdp(known, false) });
      return true;
    };
    return this.knows(one, await one.pc.createOffer(), !!print);
  }
  /** Answers one: { known } has to come to whoever called. */
  async answers(known, hurries = false) {
    const one = this.begins(known.print);
    try {
      await one.pc.setRemoteDescription({ type: 'offer', sdp: toSdp({ ...known, places: [] }, true) });
      await this.knows(one, await one.pc.createAnswer(), hurries);
    } catch (e) { one.drop(); throw e; }
    // Until people have copied the answer minutes can go by. A browser gives a place up after some fifteen seconds, so it hears of them again and again, each
    // time by another number, or it wouldn't listen. That also keeps the way through one's own router open.
    let round = 0;
    const tries = () => { for (const c of candidates(known, round++)) one.pc.addIceCandidate(c).catch(() => {}); };
    tries();
    one.again = setInterval(tries, AGAIN);
    return one;
  }
}
