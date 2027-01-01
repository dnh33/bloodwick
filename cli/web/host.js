// Plays the command stream of packages/render/commands.blood on the browser's WebGPU. It knows nothing about games. Each command is
// little-endian 32-bit words: code, how many words follow, and those words; object numbers are the game's own, 0 is the
// screen. A stream that makes no sense is refused with a reason and never guessed at.
export const FORMATS = [null, 'rgba8unorm', 'rgba8unorm-srgb', 'rgba16float', 'depth32float', 'r8unorm', 'rg16float', 'r16float'];
export const COMPARE = ['always', 'less', 'greater', 'greater-equal', 'equal'];
export const SHAPES = ['float32x2', 'float32x3', 'float32x4', 'uint32', 'uint8x4', 'unorm16x4', 'snorm16x2'];
export const NAMES = [, 'buffer', 'free', 'write_buffer', 'texture', , 'write_texture', 'sampler', 'shader', 'layout', 'group', 'pipeline', 'pass', 'use_pipeline', 'use_group', 'vertices', 'indices', 'draw', 'draw_indexed', 'end_pass', 'view', 'write_from_result', 'drop_result'];
const LEAST = [, 3, 1, 3, 7, , 7, 5, 2, 1, 2, 13, 3, 1, 2, 3, 2, 4, 5, 0, 4, 8, 1];      // the fewest words after each code
const IN_PASS = (op) => op >= 13 && op <= 19;
// Of one picture so many passes are timed; and so many pictures may be on their way back from the card.
const TIMED = 128, AWAY = 4;

export class StreamError extends Error {
  constructor(what, fix = 'Look at the calls of `Commands` in the game\'s drawing code that lead to it.') { super(what); this.name = 'StreamError'; this.fix = fix; }
}
const bad = (what, fix) => { throw new StreamError(what, fix); };
// What a shader's first lines say about a drawing program that a game may want by surprise, as `until` in kit/plain/plain.blood writes them.
const UNTIL = /^\/\/ until (\d+) is made: (?:nothing|([\d or]+?))(?: without ([\d ]+?))?(?: unless ([\d ]+))?\n/;
const MADE_BEHIND = 20;      // seconds of play in which a slow card may still be busy with the programs made behind the game

export class Host {
  /** `canvas` may be missing: then everything is made and nothing shown. `onProblem({ kind, text, line?, near? })`. */
  constructor(device, canvas, onProblem = () => {}) {
    this.device = device;
    this.onProblem = onProblem;
    this.screenFormat = navigator.gpu.getPreferredCanvasFormat();
    this.context = canvas?.getContext('webgpu');
    this.context?.configure({ device, format: this.screenFormat, alphaMode: 'opaque' });
    this.objects = new Map();
    this.results = new Map();      // finished jobs that the game copies pictures from, by their number
    this.looking = [];             // answers of the shader compiler that are still to come
    this.runId = 0;
    device.addEventListener('uncapturederror', ({ error }) => onProblem({ kind: 'card', text: error.message }));
    this.clock = null;      // while passes are timed: see `time`
    this.aside = null;      // while pipelines are made side by side: the promises of those that are still to come
    this.asked = this.made = 0;      // how many were asked for that way, and how many of them are there: the loading page shows it
    this.skips = false;     // what draws with a program that isn't there yet is left out, rather than waited for
    this.late = null;       // once the loading page is gone: a list of the programs that a picture had to wait for
    this.shown = false;     // whether anything was drawn yet
    this.goes = false;      // the page sets it once the game is open: no picture waits for a program any more whose shader says what to do meanwhile
    this.until = new Map(); // what those shaders say: for a program's number [{ others, without, unless }]
    this.named = new Set(); // the groups that only such programs read rightly
    this.behind = null;     // the last of the programs that are made one after the other while the game goes on
    this.seconds = null;    // for the tools: how long the game has been played. One of those that is drawn with too soon after it was asked for goes into `late`
  }
  /** From now on the card says how long each pass took, and `told(passes)` hears it for a picture a little later: for each
   *  pass { targets: [ids of textures], depth: id or 0, layer, mip, width, height, draws, triangles, ms }, `ms` being null
   *  where the card said nothing that can be. `time(null)` ends it. False when this card or this device can't time: the
   *  device needs the feature 'timestamp-query'. */
  time(told) {
    const { device } = this;
    if (this.clock) { this.clock.ended = true; this.clock = null; }
    if (!told) return true;
    if (!device.features?.has('timestamp-query')) return false;
    const set = device.createQuerySet({ type: 'timestamp', count: TIMED * 2 });
    const resolve = device.createBuffer({ size: TIMED * 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
    this.clock = { set, resolve, told, free: [], away: 0, ended: false };
    return true;
  }
  keep(ticket, bytes) { this.results.set(ticket, bytes); }
  get(id, kind) {
    const o = this.objects.get(id);
    if (!o) bad(`it uses the ${kind ?? 'object'} ${id}, and there is none`, 'Make it before it is used, in the same picture or an earlier one, and don\'t free it before.');
    if (kind && o.kind !== kind) bad(`it uses object ${id} as a ${kind}, and it is a ${o.kind}`, 'Two things have got the same number, or a number went to the wrong place.');
    return o;
  }
  put(id, o) {
    if (!id || id >= 1 << 20) bad(`the object number ${id} is out of range`, 'Numbers go from 1 to 1048575; 0 is the screen.');
    if (this.objects.has(id)) bad(`the object number ${id} is taken by a ${this.objects.get(id).kind}`, 'Free the old one first, or make it only once and not in every picture.');
    this.objects.set(id, o);
  }
  free(id) {
    const o = this.get(id);
    o.buffer?.destroy();
    if (o.own) o.texture.destroy();
    this.objects.delete(id);
  }
  /** The texts of all shaders there are, for the tools. */
  shaders() { return [...this.objects.values()].filter((o) => o.kind === 'shader').map((o) => o.code); }
  /** Frees all that a game made. The next one gives the same numbers again. */
  clear() {
    this.runId += 1;
    this.shown = false;
    for (const id of [...this.objects.keys()]) this.free(id);
    this.late = null;
    this.until.clear();
    this.named.clear();
    this.results.clear();
    this.looking.length = 0;
  }
  format(code) { return code === 0 ? this.screenFormat : FORMATS[code] ?? bad(`there is no texture format ${code}`); }
  layer(id, layer, mip = 0) {
    const o = this.get(id, 'texture');
    if (!o.texture || layer >= o.texture.depthOrArrayLayers || mip >= o.texture.mipLevelCount) bad(`texture ${id} has no layer ${layer} of size ${mip}`);
    return o.texture.createView({ dimension: '2d', baseArrayLayer: layer, arrayLayerCount: 1, baseMipLevel: mip, mipLevelCount: 1 });
  }
  shader(id, code) {
    const module = this.device.createShaderModule({ code }), gen = this.runId;
    this.put(id, { kind: 'shader', module, code });
    for (let at = 0, said; (said = UNTIL.exec(code.slice(at, at + 200))); at += said[0].length) {
      const [, of, ...lists] = said, [others, without, unless] = lists.map((text) => text?.match(/\d+/g)?.map(Number) ?? []);
      this.until.set(+of, [...this.until.get(+of) ?? [], { others, without, unless }]);
      for (const g of without) this.named.add(g);
    }
    this.looking.push(module.getCompilationInfo().then(({ messages }) => {
      if (gen !== this.runId) return;
      for (const m of messages) if (m.type === 'error') this.onProblem({ kind: 'shader', text: m.message, line: m.lineNum, near: code.split('\n')[m.lineNum - 1]?.trim() ?? '' });
    }));
  }
  /** Plays one picture's commands and says what it drew. `stream` is four-byte aligned. */
  run(stream) {
    const { device } = this, drawn = { passes: 0, draws: 0, instances: 0, triangles: 0 };
    const w = new Uint32Array(stream.buffer, stream.byteOffset, stream.length >> 2), f = new Float32Array(stream.buffer, stream.byteOffset, stream.length >> 2);
    const encoder = device.createCommandEncoder();
    let pass = null, screen = null, op = 0, timed = null, skipping = false;
    // While another program stands in for one that isn't there yet, it can't read the groups that were made for that one (`without`). In their place it gets
    // `under`, the last group of this pass that every program reads; `top` is the one that the game set.
    let without = [], top = [], under = [];
    const bind = (slot) => {
      const other = without.includes(top[slot]) ? under[slot] ?? bad(`what stands in for a program that isn't there yet has no group ${slot}`, 'Set the group that it reads before the one that only the new program reads.') : top[slot];
      pass.setBindGroup(slot, this.get(other, 'group').group);
    };
    // a picture is timed only while there is room for it to come back, so that nothing piles up on a slow card
    const clock = this.clock?.away < AWAY ? this.clock : null, passes = [];
    const unused = [];      // programs that came with this picture and that it hasn't drawn with
    const count = (vertices, instances) => {
      drawn.draws += 1;
      drawn.instances += instances;
      drawn.triangles += Math.floor(vertices / 3) * instances;
      if (timed) { timed.draws += 1; timed.triangles += Math.floor(vertices / 3) * instances; }
    };
    try {
      for (let p = 0; p < w.length;) {
        op = w[p];
        const n = w[p + 1], a = p + 2, id = w[a];
        if (!NAMES[op]) bad(`there is no command ${op}`, 'The game and this orc are of different versions, or bytes were written past the end of a command.');
        if (!(n >= LEAST[op]) || a + n > w.length) bad('it is cut off');
        if (IN_PASS(op) !== !!pass) bad(pass ? 'it stands inside a pass' : 'it stands outside a pass', pass ? 'Make and write things before `pass`, or after `end_pass`.' : 'Draw between `pass` and `end_pass`.');
        p = a + n;
        const payload = (at) => { if (w[at] > (a + n - at - 1) * 4) bad('its bytes are cut off'); return stream.subarray((at + 1) * 4, (at + 1) * 4 + w[at]); };
        switch (op) {
          case 1: this.put(id, { kind: 'buffer', buffer: device.createBuffer({ size: w[a + 1], usage: w[a + 2] | GPUBufferUsage.COPY_DST }) }); break;
          case 2: this.free(id); break;
          case 3: {
            const data = payload(a + 2), { buffer } = this.get(id, 'buffer');
            if (w[a + 1] + data.length > buffer.size) bad(`it writes ${data.length} bytes at ${w[a + 1]} into buffer ${id}, which has ${buffer.size}`, 'Make the buffer bigger, or write less.');
            // Whole words, with the zeros that the command was filled up with.
            device.queue.writeBuffer(buffer, w[a + 1], stream, (a + 3) * 4, (data.length + 3) & ~3);
            break;
          }
          case 4: {
            const [, width, height, layers, mips, format, usage] = w.subarray(a, a + 7);
            if (!width || !height || !layers || !mips) bad(`texture ${id} is ${width} x ${height} with ${layers} layers and ${mips} sizes`, 'None of them may be 0.');
            const texture = device.createTexture({ size: [width, height, layers], mipLevelCount: mips, format: this.format(format), usage: usage | GPUTextureUsage.COPY_DST });
            this.put(id, { kind: 'texture', texture, own: true, view: texture.createView({ dimension: layers > 1 ? '2d-array' : '2d' }) });
            break;
          }
          case 6: device.queue.writeTexture({ texture: this.get(id, 'texture').texture, mipLevel: w[a + 1], origin: [0, 0, w[a + 2]] }, payload(a + 6), { bytesPerRow: w[a + 5], rowsPerImage: w[a + 4] }, [w[a + 3], w[a + 4], 1]); break;
          case 7: {
            const filter = w[a + 1] ? 'linear' : 'nearest', wrap = w[a + 2] ? 'repeat' : 'clamp-to-edge';
            this.put(id, { kind: 'sampler', sampler: device.createSampler({ magFilter: filter, minFilter: filter, mipmapFilter: filter, addressModeU: wrap, addressModeV: wrap, addressModeW: wrap, maxAnisotropy: w[a + 4] || 1, ...(w[a + 3] && { compare: COMPARE[w[a + 3] - 1] ?? bad(`there is no comparison ${w[a + 3] - 1}`) }) }) });
            break;
          }
          case 8: this.shader(id, new TextDecoder().decode(payload(a + 1))); break;
          case 9: {
            const entries = Array.from(w.subarray(a + 1, p), (k, binding) => ({
              binding,
              visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
              ...(k < 2 ? { buffer: { type: k ? 'read-only-storage' : 'uniform' } }
                : k < 6 ? { texture: { sampleType: k & 1 ? 'depth' : 'float', viewDimension: k > 3 ? '2d-array' : '2d' } }
                : k < 8 ? { sampler: { type: k === 6 ? 'filtering' : 'comparison' } } : bad(`there is no binding of kind ${k}`)),
            }));
            this.put(id, { kind: 'layout', layout: device.createBindGroupLayout({ entries }) });
            break;
          }
          case 10: {
            if (n % 2) bad('half a binding');
            const entries = Array.from({ length: (n - 2) / 2 }, (_, binding) => {
              const k = w[a + 2 + 2 * binding], what = w[a + 3 + 2 * binding];
              return { binding, resource: k < 2 ? { buffer: this.get(what, 'buffer').buffer } : k < 6 ? this.get(what, 'texture').view : this.get(what, 'sampler').sampler };
            });
            this.put(id, { kind: 'group', group: device.createBindGroup({ layout: this.get(w[a + 1], 'layout').layout, entries }) });
            break;
          }
          case 11: {
            const shader = w[a + 1], asked = this.pipeline(w.subarray(a + 1, p));
            // which one: its number, its shader's number and how long that shader's text is
            const which = { pipeline: id, shader, characters: this.get(shader, 'shader').code.length };
            // Once there are pictures, one that comes is made where it is first drawn with. What this picture doesn't draw with, it doesn't wait for.
            if (this.shown && !this.aside) {
              const o = { kind: 'pipeline', asked, pipeline: null, which };
              this.put(id, o);
              unused.push(o);
            } else {
              this.put(id, Object.assign(this.making(asked), { which }));
              this.late?.push(which);
            }
            break;
          }
          case 12: {
            let q = a + 2;
            if (n < 3 + id * 8 || (w[q + id * 8] && n < 7 + id * 8)) bad('it is cut off');
            const colorAttachments = [];
            for (let i = 0; i < id; i++, q += 8) {
              if (!w[q] && !this.context) bad('there is no screen here');
              colorAttachments.push({ view: w[q] ? this.layer(w[q], w[q + 1], w[q + 2]) : (screen ??= this.context.getCurrentTexture().createView()), loadOp: w[q + 3] ? 'clear' : 'load', storeOp: 'store', clearValue: [...f.subarray(q + 4, q + 8)] });
            }
            const depthStencilAttachment = !w[q] ? undefined : w[q] === 2 ? { view: this.layer(w[q + 1], w[q + 2]), depthReadOnly: true }
              : { view: this.layer(w[q + 1], w[q + 2]), depthLoadOp: w[q + 3] ? 'clear' : 'load', depthStoreOp: 'store', depthClearValue: f[q + 4] };
            timed = null;
            // Each pass by itself, also one that the stream gives no timer: the shadows of the lamps are among those.
            if (clock && passes.length < TIMED) {
              const c = a + 2, targets = [];
              for (let i = 0; i < id; i++) targets.push(w[c + i * 8]);
              const depth = w[q] ? w[q + 1] : 0, layer = id ? w[c + 1] : w[q] ? w[q + 2] : 0, mip = id ? w[c + 2] : 0;
              const of = id ? w[c] : depth, texture = of ? this.objects.get(of)?.texture : this.context?.canvas;
              timed = { targets, depth, layer, mip, width: Math.max(1, (texture?.width ?? 1) >> mip), height: Math.max(1, (texture?.height ?? 1) >> mip), draws: 0, triangles: 0, ms: null };
              passes.push(timed);
            }
            const timestampWrites = timed ? { querySet: clock.set, beginningOfPassWriteIndex: passes.length * 2 - 2, endOfPassWriteIndex: passes.length * 2 - 1 } : undefined;
            pass = encoder.beginRenderPass({ colorAttachments, depthStencilAttachment, ...(timestampWrites && { timestampWrites }) });
            drawn.passes += 1;
            [without, top, under] = [[], [], []];
            break;
          }
          case 13: {
            const o = this.get(id, 'pipeline');
            skipping = this.skips && !o.pipeline;
            if (skipping) break;
            const other = this.goes && !o.pipeline && !o.fails ? this.instead(o, id) : null;
            if (other) this.wants(o);
            const were = without;
            without = other?.without ?? [];
            if (were.length || without.length) top.forEach((g, slot) => { if (were.includes(g) !== without.includes(g)) bind(slot); });
            if (other) {
              skipping = !other.pipeline;
              if (other.pipeline) pass.setPipeline(other.pipeline);
              break;
            }
            if (!o.pipeline) {
              o.pipeline = device.createRenderPipeline(o.asked);
              this.late?.push(this.told(o));
            } else if (o.behind && this.seconds && this.seconds() - o.since < MADE_BEHIND) this.late?.push({ ...this.told(o), behind: true });
            o.behind = false;
            pass.setPipeline(o.pipeline);
            break;
          }
          case 14:
            top[id] = w[a + 1];
            if (!this.named.has(w[a + 1])) under[id] = w[a + 1];
            bind(id);
            break;
          case 15: pass.setVertexBuffer(id, this.get(w[a + 1], 'buffer').buffer, w[a + 2]); break;
          case 16: pass.setIndexBuffer(this.get(id, 'buffer').buffer, 'uint32', w[a + 1]); break;
          case 17: if (!skipping) { pass.draw(id, w[a + 1], w[a + 2], w[a + 3]); count(id, w[a + 1]); } break;
          case 18: if (!skipping) { pass.drawIndexed(id, w[a + 1], w[a + 2], w[a + 3] | 0, w[a + 4]); count(id, w[a + 1]); } break;
          case 19: pass.end(); pass = null; break;
          case 20: {
            const { texture } = this.get(w[a + 1], 'texture');
            this.put(id, { kind: 'texture', view: this.layer(w[a + 1], w[a + 3], w[a + 2]), texture });
            break;
          }
          case 21: {
            const kept = this.results.get(w[a + 6]) ?? bad(`there is no job result ${w[a + 6]}`);
            device.queue.writeTexture({ texture: this.get(id, 'texture').texture, mipLevel: w[a + 1], origin: [0, 0, w[a + 2]] }, kept, { offset: w[a + 7], bytesPerRow: w[a + 5], rowsPerImage: w[a + 4] }, [w[a + 3], w[a + 4], 1]);
            break;
          }
          case 22: this.results.delete(id); break;
        }
      }
      op = 0;
      if (pass) bad('the last pass never ends', 'Call `end_pass`.');
    } catch (e) {
      if (e instanceof StreamError && op) e.message = `the drawing command ${NAMES[op] ?? op} can't be followed: ${e.message}`;
      throw e;
    }
    let back = null;
    if (passes.length) {
      back = clock.free.pop() ?? device.createBuffer({ size: TIMED * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
      encoder.resolveQuerySet(clock.set, 0, passes.length * 2, clock.resolve, 0);
      encoder.copyBufferToBuffer(clock.resolve, 0, back, 0, passes.length * 16);
    }
    device.queue.submit([encoder.finish()]);
    if (back) this.readClock(clock, back, passes);
    if (drawn.draws) this.shown = true;
    for (const o of unused) if (!o.pipeline) this.makeBehind(o);
    return drawn;
  }
  readClock(clock, back, passes) {
    clock.away += 1;
    back.mapAsync(GPUMapMode.READ).then(() => {
      const t = new BigInt64Array(back.getMappedRange(0, passes.length * 16));
      // nanoseconds; a card may give an end before its beginning, and then it says nothing
      passes.forEach((p, i) => { const ns = Number(t[i * 2 + 1] - t[i * 2]); p.ms = t[i * 2] > 0n && ns >= 0 && ns < 1e10 ? ns / 1e6 : null; });
      back.unmap();
      clock.free.push(back);
      clock.away -= 1;
      if (!clock.ended) clock.told(passes);
    }, () => { clock.away -= 1; });
  }
  pipeline(w) {
    const [shader, depthOn, compare, depthWrite, bias, cull, clockwise, blend, fragment, layouts, targets, slots] = w;
    let p = 12;
    const bindGroupLayouts = Array.from({ length: layouts }, () => this.get(w[p++], 'layout').layout);
    const mix = blend === 2 ? { srcFactor: 'one', dstFactor: 'one' } : { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' };
    const colors = Array.from({ length: targets }, () => ({ format: this.format(w[p++]), ...(blend && { blend: { color: mix, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } }) }));
    const buffers = Array.from({ length: slots }, () => {
      const [arrayStride, perInstance, count] = [w[p++], w[p++], w[p++]];
      const attributes = Array.from({ length: count }, () => ({ shaderLocation: w[p++], offset: w[p++], format: SHAPES[w[p++]] ?? bad('there is no such vertex shape') }));
      return { arrayStride, stepMode: perInstance ? 'instance' : 'vertex', attributes };
    });
    if (p !== w.length) bad('it is cut off');
    const { module } = this.get(shader, 'shader');
    return {
      layout: this.device.createPipelineLayout({ bindGroupLayouts }),
      vertex: { module, entryPoint: 'vs', buffers },
      primitive: { topology: 'triangle-list', frontFace: clockwise ? 'cw' : 'ccw', cullMode: cull ? 'back' : 'none' },
      ...(depthOn && { depthStencil: { format: 'depth32float', depthWriteEnabled: !!depthWrite, depthCompare: COMPARE[compare] ?? bad(`there is no comparison ${compare}`), depthBias: bias | 0, depthBiasSlopeScale: Math.sign(bias | 0) * 2 } }),
      ...(fragment && { fragment: { module, entryPoint: 'fs', targets: colors } }),
    };
  }
  /** Asked for in the usual way, pipelines are made one after another, and a large one takes a card's driver seconds the first time.
   *  Behind the loading page (`sideBySide`) they are made all at once instead. One that is drawn with before it is there is made as usual. */
  making(asked) {
    const o = { kind: 'pipeline', asked, pipeline: this.aside ? null : this.device.createRenderPipeline(asked) };
    // One that fails is asked for once more in the usual way, so that its fault is told like all others.
    if (this.aside) { this.asked += 1; this.aside.push(this.device.createRenderPipelineAsync(asked).then((made) => { o.pipeline ??= made; }, () => { o.pipeline ??= this.device.createRenderPipeline(asked); }).finally(() => { this.made += 1; })); }
    return o;
  }
  /** One after the other, so that the card always has room for the pictures. One that is drawn with before its turn comes is made there and then. */
  makeBehind(o) {
    o.behind = true;
    o.since = this.seconds?.() ?? 0;
    const gen = this.runId;
    this.behind = Promise.resolve(this.behind).then(() => (gen === this.runId ? this.comes(o) : null));
  }
  /** Makes it beside the game, once. */
  comes(o) {
    const gen = this.runId, wanted = () => gen === this.runId && !o.pipeline;
    return o.coming ??= wanted() ? this.device.createRenderPipelineAsync(o.asked).then((made) => { o.pipeline ??= made; }, () => { if (wanted()) o.pipeline = this.device.createRenderPipeline(o.asked); }).catch(() => { o.fails = true; /* a picture that needs it asks again, and tells the fault */ }) : null;
  }
  /** A picture wants to draw with it, and it isn't there yet. It doesn't wait for its turn any more. */
  wants(o) {
    this.comes(o);
    if (o.told) return;
    o.told = true;
    this.late?.push(this.told(o));
  }
  /** What a picture draws with until this program, of that number, is there, as its shader says: { pipeline, without }, where `without` are the groups that the
   *  other one can't read. It stays the same one, so that things change once and not twice. `pipeline` is null when the drawing is left out. Null alone when the
   *  picture has to wait: nothing else would look right. */
  instead(o, id) {
    if (o.instead) return o.instead;
    const there = (n) => this.objects.get(n)?.pipeline;
    for (const { others, without, unless } of this.until.get(id) ?? []) {
      if (unless.some(there)) continue;
      const by = others.find(there);
      if (by || !others.length) return o.instead = { pipeline: by ? there(by) : null, without };
    }
    return null;
  }
  /** Which one a picture wanted too early, and what a player sees until it is there. Nothing said means that the picture stands still, as it always does where
   *  nobody makes programs beside the game. */
  told(o) {
    const other = (this.goes || this.seconds) && o.which ? this.instead(o, o.which.pipeline) : null;
    return other ? { ...o.which, meanwhile: other.pipeline ? 'like another' : 'left out' } : o.which;
  }
  sideBySide(on) { this.aside = on ? this.aside ?? [] : null; }
  /** When all pipelines that were asked for side by side are there. */
  async ready() { while (this.aside?.length) await Promise.all(this.aside.splice(0)); }
  /** When the card is done with everything and the shader compiler has said all it has to say. */
  async done() {
    try {
      await Promise.all(this.looking.splice(0));
      await this.behind;
      await this.device.queue.onSubmittedWorkDone();
    } catch (e) { throw Object.assign(new Error(`the browser's graphics process stopped: ${e.message}`), { kind: 'card', fix: 'Run: orc doctor. If it passes, a shader or a very big buffer of the game brings the process down.' }); }
  }
}
