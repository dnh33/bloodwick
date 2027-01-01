// A game in any web page, as a picture or a video stands there:
//
//   <script type="module" src="game/embed.js"></script>
//   <orc-scene src="game/"><img src="cover.jpg" alt="The chair in a kitchen"></orc-scene>
//
// What stands between the tags is seen until the game draws, and stays where it can't. The game loads when the visitor comes near it, one after
// the other where there are several, and rests while nobody sees it. It runs in a frame, so nothing of it and of the page gets in each other's way.
//
//   src     the folder that `orc publish` wrote, on this site or on another one
//   label   what the frame is called for whoever hears the page read (else "3D scene")
//   quiet   the mouse, fingers and keys stay with the page: for a scene that only its buttons and sliders move
//
//   scene.set({ wood: 'walnut' })   what a page may set (`Values` in cli/CONTRACT.md); at any time, also before the game is there.
//                                   A promise of what was left out: [{ name, why }]
//   scene.values()                  all of them, with what each may be and is now
//   scene.numbers()                 what the game says of itself
//   scene.pause(), scene.play()     beside the resting by itself
//   scene.state                     'waiting', 'loading', 'playing' or 'failed', and as an attribute of the same name, for styles
//   events                          'progress' (detail: 0 to 1), 'ready', 'failed' (detail: why)
//
// A game that stopped with a button to go on, as one does that saves and was played further in another tab, has failed, too. But then the frame
// is seen in place of what stands between the tags, and after a click there it loads and is 'ready' once more.
//
// A game on another site has to name this one: .listens_to("https://www.example.com"). It stands by itself and needs no other file.
const ASKS = 250, LOOKS = 2000, ANSWERS = 5000, SILENT = 8000;

const looks = globalThis.document && new CSSStyleSheet();
looks?.replaceSync(`
  :host { display: block; position: relative; overflow: hidden; aspect-ratio: 16 / 9; }
  :host([hidden]) { display: none; }
  iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; opacity: 0; pointer-events: none; }
  :host([state="playing"]) iframe, :host([bare]) iframe { opacity: 1; pointer-events: auto; }
  :host([quiet]) iframe { pointer-events: none; }
  :host([asks]) iframe { opacity: 1; pointer-events: auto; }
  .cover { position: absolute; inset: 0; transition: opacity 0.4s, visibility 0.4s; }
  :host([state="playing"]) .cover, :host([bare]) .cover, :host([asks]) .cover { opacity: 0; visibility: hidden; }
  ::slotted(img), ::slotted(picture), ::slotted(video) { display: block; width: 100%; height: 100%; object-fit: cover; }
  @media (prefers-reduced-motion: reduce) { .cover { transition: none; } }`);

// Two games that begin at once wait for the same graphics driver, and both come later than one after the other.
let turn = Promise.resolve();
/** Waits until nobody else is loading. Gives what says that this one is done. */
function mine() {
  let done;
  const before = turn, me = new Promise((d) => { done = d; });
  turn = before.then(() => me);
  return before.then(() => done);
}

export class Scene extends (globalThis.HTMLElement ?? class {}) {
  static observedAttributes = ['src', 'label', 'quiet'];
  #frame = null; #site = ''; #asked = 0; #open = new Map(); #free = null; #watch = null; #timer = 0; #from = 0;
  #near = false; #seen = false; #paused = false; #rests = false; #wants = null; #given = {}; #sent = null; #busy = false; #since = null; #turns = 0; #mute = false; #state = 'waiting'; #last = -1;

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' }), cover = document.createElement('div');
    root.adoptedStyleSheets = [looks];
    cover.className = 'cover';
    cover.append(document.createElement('slot'));
    root.append(cover);
  }
  get state() { return this.#state; }
  get src() { return this.getAttribute('src') ?? ''; }
  set src(to) { this.setAttribute('src', to); }

  connectedCallback() {
    addEventListener('message', this);
    addEventListener('pageshow', this);
    // near: half a screen away. seen: any of it.
    this.#watch = [new IntersectionObserver((all) => { if (all.at(-1).isIntersecting) { this.#near = true; this.#begin(); } }, { rootMargin: '50%' }),
      new IntersectionObserver((all) => { this.#seen = all.at(-1).isIntersecting; this.#rest(); })];
    for (const w of this.#watch) w.observe(this);
  }
  disconnectedCallback() {
    removeEventListener('message', this);
    removeEventListener('pageshow', this);
    for (const w of this.#watch ?? []) w.disconnect();
    this.#near = this.#seen = false;
    this.#end();
    this.#is('waiting');
  }
  attributeChangedCallback(name, was, now) {
    if (was === now) return;
    if (name === 'src') this.#given = {};
    if (name === 'src' && this.#frame) { this.#end(); this.#is('waiting'); }
    if (name === 'src' && this.#near) this.#begin();
    if (this.#frame) this.#names();
  }
  #names() {
    this.#frame.title = this.getAttribute('label') || '3D scene';
    // `inert` would keep it from being read aloud, too
    this.#frame.tabIndex = this.hasAttribute('quiet') ? -1 : 0;
  }

  async #begin() {
    if (this.#frame || !this.src) return;
    let at;
    try { at = new URL(this.src, document.baseURI); } catch { this.#fails(`"${this.src}" is no address`); return; }
    if (!/^https?:$/.test(at.protocol) || !/^https?:$/.test(location.protocol)) { this.#fails('a scene and its page need a web address: open them over http, not as a file'); return; }
    const frame = this.#frame = document.createElement('iframe');
    this.#site = at.origin;
    this.#names();
    frame.allow = 'autoplay; fullscreen; gamepad; clipboard-write';
    this.#is('loading');
    const free = await mine();
    if (this.#frame !== frame) { free(); return; }      // taken away meanwhile, or another address
    this.#free = free;
    this.#from = performance.now();
    frame.src = at.href;
    // each time it loads, also when the game does so by itself
    frame.onload = () => { clearTimeout(this.#timer); this.#look(frame); };
    this.shadowRoot.append(frame);
    this.#look(frame);
  }
  #end() {
    clearTimeout(this.#timer);
    this.#frame?.remove();
    this.#frame = null;
    this.#free?.();
    this.#free = null;
    // Whoever moves the scene to another place in the page gets a new game there, as it was set.
    this.#anew();
    this.#since = null;
    this.#mute = false;
    this.removeAttribute('bare');
    this.removeAttribute('asks');
    for (const done of [...this.#open.values()]) done(null);
  }
  /** The next game that begins here knows nothing yet: it is set as this one was. */
  #anew() {
    // the newest counts: what waits, before that what is on its way, before that what it had taken
    const all = { ...this.#given, ...this.#sent, ...this.#wants?.all };
    if (Object.keys(all).length) this.#wants = { all, done: this.#wants?.done ?? [] };
    this.#rests = false;
    this.#last = -1;
  }
  #is(state) { this.#state = state; if (this.isConnected || this.hasAttribute('state')) this.setAttribute('state', state); }
  #tell(name, detail) { this.dispatchEvent(new CustomEvent(name, { detail })); }
  #fails(why) {
    if (this.#state === 'failed') return;
    this.#is('failed');
    this.removeAttribute('asks');
    this.#send();      // whoever waits for an answer gets that one
    this.#free?.();
    this.#free = null;
    // The game says itself what is wrong, and what whoever sees it can do. Where the page has nothing of its own to show, that is seen.
    if (this.#frame && !this.firstElementChild) this.setAttribute('bare', '');
    this.#tell('failed', why);
  }

  /** Asks how far the game is, until it plays and now and then afterwards: the graphics card may be lost. */
  async #look(frame) {
    const turn = ++this.#turns, said = await this.#ask({ ask: 'state' }, this.#state === 'playing' ? ANSWERS : 1000);
    if (this.#frame !== frame || turn !== this.#turns) return;
    const is = said?.state;
    if (is) {
      // Another page than before: somebody clicked its button to go on, or it loaded itself anew, as it does to go back to earlier progress.
      if (this.#since !== null && is.since !== this.#since) { this.#anew(); this.#is('loading'); }
      this.#since = is.since;
      this.#mute = false;
      this.#from = performance.now();      // silence counts from here: a first picture may keep a game busy for seconds
    }
    this.#send();
    if (is) {
      if (is.is === 'failed') { this.#fails(is.why); if (!is.asks) return; }
      // The game waits for the visitor, such as for a keyboard on a phone: that has to be seen and touched, and nobody else waits for it.
      this.toggleAttribute('asks', is.asks === true);
      if (is.asks) { this.#free?.(); this.#free = null; }
      if (is.is === 'loading' && is.part !== this.#last) this.#tell('progress', this.#last = is.part);
      if (is.is === 'playing' && this.#state !== 'playing') {
        this.removeAttribute('bare');
        this.#is('playing');
        this.#free?.();
        this.#free = null;
        this.#tell('progress', 1);
        this.#tell('ready');
      }
      // what the game says counts, for a word to it may come late or never
      if (is.is === 'playing') { this.#rests = is.rests === true; this.#rest(); }
    } else if (this.#state === 'loading' && performance.now() - this.#from > SILENT) {
      // A game that doesn't listen to this site, or an older one. It is shown as it is, with its own page for the wait.
      this.setAttribute('bare', '');
      this.#mute = true;
      this.#free?.();
      this.#free = null;
    }
    this.#timer = setTimeout(() => this.#look(frame), this.#state !== 'loading' || this.hasAttribute('bare') ? LOOKS : ASKS);
  }
  /** One question, and its answer; null when none comes. Before the frame has loaded, the browser may note that the site doesn't match: that is
   *  this question, held back because nobody it is meant for is there yet. */
  #ask(what, wait = ANSWERS) {
    const to = this.#frame?.contentWindow;
    if (!to) return Promise.resolve(null);
    return new Promise((done) => {
      const id = ++this.#asked, end = (answer) => { clearTimeout(late); this.#open.delete(id); done(answer); }, late = setTimeout(end, wait, null);
      this.#open.set(id, end);
      to.postMessage({ orc: 1, id, ...what }, this.#site);
    });
  }
  handleEvent({ type, source, origin, data }) {
    if (type === 'pageshow') { this.#rest(); return; }
    // only this frame, only from its own site
    if (!this.#frame || source !== this.#frame.contentWindow || origin !== this.#site || data?.orc !== 1) return;
    this.#open.get(data.id)?.(data);
  }

  #rest() {
    const rest = this.#paused || !this.#seen;
    if (this.#state !== 'playing' || rest === this.#rests) return;
    this.#rests = rest;
    this.#ask({ rest });      // #look sees whether it does
  }
  pause() { this.#paused = true; this.#rest(); }
  play() { this.#paused = false; this.#rest(); }

  /** While one message is on its way the next ones wait, and of many for one value only the last goes. */
  set(wants) {
    const now = this.#wants ??= { all: {}, done: [] };
    Object.assign(now.all, wants);
    const said = new Promise((done) => { now.done.push([Object.keys(wants ?? {}), done]); });
    this.#send();
    return said;
  }
  async #send() {
    if (this.#busy) return;
    this.#busy = true;
    while (this.#wants && (this.#frame || this.#state === 'failed')) {      // with nobody there it waits for #look
      if (this.#state === 'failed') { for (const [, done] of this.#wants.done) done([{ name: '', why: 'the scene has failed' }]); this.#wants = null; break; }
      const { all, done } = this.#wants;
      this.#wants = null;
      this.#sent = all;
      const refused = (await this.#ask({ set: all }, 1000))?.refused;
      this.#sent = null;
      if (refused) { const out = new Set(refused.map((r) => r.name)); for (const [k, v] of Object.entries(all)) if (!out.has(k)) this.#given[k] = v; for (const [names, d] of done) d(refused.filter((r) => !r.name || names.includes(r.name))); continue; }
      this.#wants = { all: { ...all, ...this.#wants?.all }, done: [...done, ...(this.#wants?.done ?? [])] };
      // Nobody waits for a game that says nothing. It still gets the values if it does answer one day.
      if (this.#mute) for (const [, d] of this.#wants.done.splice(0)) d([{ name: '', why: 'the game does not answer: maybe it does not listen to this site' }]);
      if (!this.#frame?.isConnected && this.#state !== 'failed') break;
      await new Promise((d) => { setTimeout(d, this.#mute ? LOOKS : 50); });
    }
    this.#busy = false;
  }
  async values() { return (await this.#ask({ ask: 'values' }))?.values ?? null; }
  async numbers() { return (await this.#ask({ ask: 'numbers' }))?.numbers ?? null; }
}
if (globalThis.customElements && !customElements.get('orc-scene')) customElements.define('orc-scene', Scene);
