// What a picture costs on this computer, for whoever wants to know. It watches the pictures for some seconds, then writes over
// the game what they took, pass by pass, and into the console so that it can be copied. Nothing in the game changes meanwhile.
const SETTLE = 60, SECONDS = 6, FEWEST = 30;

export class Bench {
  /** `host` plays the pictures. `sharp()` gives the size the light is worked out in, or nothing. */
  constructor(host, sharp = () => []) {
    this.host = host;
    this.sharp = sharp;
    this.page = null;
    this.run = null;
  }
  /** Begins to measure, or takes away what it wrote. */
  toggle() {
    if (this.page) this.close(); else this.start();
  }
  start() {
    this.close();
    const run = this.run = { wait: SETTLE, from: 0, between: [], own: [], timed: 0, passes: new Map() };
    this.timing = this.host.time((passes) => this.heard(run, passes));
    this.say('Measuring. Stay where you are for a few seconds.');
  }
  close() {
    if (this.run) this.host.time(null);
    this.run = null;
    this.page?.remove();
    this.page = null;
  }
  /** After each picture: the milliseconds since the one before, those this side spent on it, and what the host drew. */
  picture(between, own, drawn) {
    const run = this.run;
    if (!run) return;
    // a hidden or stalled page says nothing about the computer
    if (!(between > 0 && between < 1500)) return;
    // the first pictures still make things that later ones don't have to
    if (run.wait > 0) { run.wait -= 1; if (!run.wait) run.from = performance.now(); return; }
    run.between.push(between);
    run.own.push(own);
    run.drawn = drawn;
    if (performance.now() - run.from >= SECONDS * 1000 && run.between.length >= FEWEST) this.end();
  }
  /** The card's times for the passes of one picture. */
  heard(run, passes) {
    if (run !== this.run || run.wait > 0 || passes.some((p) => p.ms === null)) return;
    run.timed += 1;
    for (const p of passes) {
      const key = `${p.targets.join(' ')} ${p.depth} ${p.width} ${p.height}`;
      const row = run.passes.get(key) ?? run.passes.set(key, { pass: p, passes: 0, draws: 0, triangles: 0, ms: 0 }).get(key);
      row.passes += 1;
      row.draws += p.draws;
      row.triangles += p.triangles;
      row.ms += p.ms;
    }
  }
  end() {
    const run = this.run;
    this.run = null;
    this.host.time(null);
    const text = this.report(run);
    this.say(`${text}\n\nF9 takes this away.`);
    console.log(text);
    globalThis.orcBench = text;
  }
  report({ between, own, drawn, timed, passes }) {
    const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
    const sorted = [...between].sort((a, b) => a - b), most = sorted[Math.floor(sorted.length * 0.95)];
    const [wide, high] = this.sharp(), canvas = this.host.context?.canvas;
    const lines = [
      `BENCHMARK   screen ${canvas?.width} x ${canvas?.height}${wide ? `, light ${wide} x ${high}` : ''}, ${between.length} pictures`,
      `${(1000 / mean(between)).toFixed(1)} pictures a second: ${mean(between).toFixed(1)} ms each, 95 of 100 within ${most.toFixed(1)} ms`,
      `processor       ${mean(own).toFixed(1)} ms a picture (the game and its drawing commands)`,
    ];
    const rows = [...passes.values()].sort((a, b) => b.ms - a.ms), all = rows.reduce((s, r) => s + r.ms, 0) / (timed || 1);
    if (!this.timing || !timed) {
      lines.push('graphics card   no times: this browser or card does not give them (\'timestamp-query\')');
      if (drawn) lines.push(`drawn each picture: ${drawn.passes} passes, ${drawn.draws} draws, ${(drawn.triangles / 1e6).toFixed(2)} M triangles`);
      return lines.join('\n');
    }
    lines.push(`graphics card   ${all.toFixed(1)} ms a picture, the sum of its passes (timed in ${timed} pictures)`, '',
      '      ms  share  passes  draws  triangles  drawn into');
    const cell = (x, wide) => String(x).padStart(wide);
    for (const r of rows) {
      const { pass: p } = r, into = p.targets.length ? (p.targets.includes(0) ? 'the screen' : `${p.targets.length} picture${p.targets.length > 1 ? 's' : ''}`) : 'depth only (shadows)';
      lines.push(`${cell((r.ms / timed).toFixed(2), 8)}${cell(`${Math.round(100 * r.ms / timed / (all || 1))}%`, 7)}${cell(Math.round(r.passes / timed), 8)}${cell(Math.round(r.draws / timed), 7)}${cell(`${(r.triangles / timed / 1e6).toFixed(2)} M`, 11)}  ${into} ${p.width} x ${p.height}  [${[...p.targets, ...(p.depth ? [`d${p.depth}`] : [])].join(' ')}]`);
    }
    return lines.join('\n');
  }
  say(text) {
    if (!this.page) {
      this.page = document.createElement('div');
      this.page.id = 'bench';
      this.page.style.cssText = 'position:fixed;left:12px;top:12px;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);overflow:auto;white-space:pre;padding:12px 16px;border-radius:8px;background:#000d;color:#e8e4da;font:13px/1.5 ui-monospace,Consolas,monospace;user-select:text';
      document.body.append(this.page);
    }
    this.page.textContent = text;
  }
}
