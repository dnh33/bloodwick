// The bench's memory: everything on the table and, while Claude works, what it has written so far. It goes into the browser at
// once and into the page's own database every few seconds, so an update, a closed window or another device goes on from there.
const NOW = 'work/now', PICTURE = 'work/picture', ME = Math.random().toString(36).slice(2, 10), ALIVE = 12000;
const local = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* the database still has it */ } } };
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

export class Checkpoint {
  /** read(): the state as plain data; `doing` in it is the step Claude is at, or null. place: whose table it is, where several share one browser. */
  constructor(read, place = '') {
    this.read = read; this.here = `bench${place}`; this.seen = `bench-picture${place}`; this.db = new Promise((ok) => { this.haveDb = ok; }); this.db.then((d) => { this.store = d; });
    addEventListener('pagehide', () => { if (this.on) local.set(this.here, { ...this.state(), left: true }); }); setInterval(() => { if (this.on && this.read().doing) this.save(); }, 4000);
  }
  state() { return { ...JSON.parse(JSON.stringify(this.read())), at: Date.now(), by: ME }; }
  /** Cheap to call for every word that comes in. */
  save(now) {
    if (!this.on) return; const t = Date.now(); if (now || t - (this.near ?? 0) > 500) { this.near = t; local.set(this.here, this.state()); } else this.later ??= setTimeout(() => { this.later = null; this.save(); }, 500);
    if (!this.store) return; if (this.writing || (!now && t - (this.far ?? 0) < 3500)) { this.again = true; this.soon ??= setTimeout(() => { this.soon = null; if (this.again) this.push(); }, 3500); return; } this.push();
  }
  async push() { if (!this.store || !this.on) return; if (this.writing) { this.again = true; return; } this.again = false; this.writing = true; this.far = Date.now(); try { await this.store.doc(NOW).set(this.state()); } catch { /* the next one may go through */ } this.writing = false; }
  picture(url) { local.set(this.seen, url); this.db.then((d) => d?.doc(PICTURE).set({ url: url ?? '' })).catch(() => {}); }

  /** What was on the table last, from whichever place is newer. Nothing is written before this has answered. */
  async last() {
    const here = local.get(this.here), db = await Promise.race([this.db, wait(here ? 2500 : 7000)]); let far = null; if (db) far = await Promise.race([db.doc(NOW).get().then((d) => (d.exists ? d.data() : null)).catch(() => null), wait(5000)]);
    const best = far && (far.at ?? 0) > (here?.at ?? 0) + (here?.by === far.by ? 1e9 : 0) ? far : here ?? far; return best ? JSON.parse(JSON.stringify(best)) : null;
  }
  async lastPicture() { const here = local.get(this.seen); if (here) return here; const d = await this.store?.doc(PICTURE).get().catch(() => null); return d?.exists ? d.data().url || null : null; }
  /** Another window may still be at it: true once nobody has been for a while, false when that window finished. */
  async free(old, tell) {
    if (old.left || old.by === ME) return true; const from = Date.now(); let at = old.at, told = false;
    while (Date.now() - at < ALIVE) { if (!told && Date.now() - from > 1500) { told = true; tell(); } await wait(2000); const d = this.store && await this.store.doc(NOW).get().catch(() => null), x = d?.exists ? d.data() : null; if (x && x.by === old.by) { if (!x.doing) return false; at = Math.max(at, x.at); old.doing = JSON.parse(JSON.stringify(x.doing)); old.log = x.log; } }
    return true;
  }
}
