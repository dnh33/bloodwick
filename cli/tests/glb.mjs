// Makes small .glb files for the tests: `glb([{ name, points, triangles, normals, at, colour, uv, picture }], change)`. `uv` has a pair for each point, `picture` is a PNG.
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => a.map((x, i) => x - b[i]);
/** `skin`: { color, rough, relief }, pictures (PNG or JPEG) that lie on every side of the part from edge to edge. */
export function glb(parts, change = () => {}) {
  const json = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: parts.map((_, i) => i) }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] }, bins = [];
  const put = (array, type, more = {}) => { const b = Buffer.from(array.buffer, array.byteOffset, array.byteLength), at = bins.reduce((n, x) => n + x.length, 0); bins.push(b, Buffer.alloc((4 - b.length % 4) % 4)); json.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: b.length }); json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType: array instanceof Uint32Array ? 5125 : 5126, count: array.length / { VEC3: 3, VEC2: 2, SCALAR: 1 }[type], type, ...more }); return json.accessors.length - 1; };
  parts.forEach((p, i) => {
    // Each triangle with corners of its own, so that its edges are hard.
    const points = p.triangles.flatMap((t) => t.map((k) => p.points[k])), normals = p.normals ?? p.triangles.flatMap((t) => { const [a, b, c] = t.map((k) => p.points[k]), n = cross(sub(b, a), sub(c, a)), l = Math.hypot(...n) || 1; return Array(3).fill(n.map((x) => x / l)); });
    const attributes = { POSITION: put(Float32Array.from(points.flat()), 'VEC3', { min: [0, 1, 2].map((k) => Math.min(...points.map((q) => q[k]))), max: [0, 1, 2].map((k) => Math.max(...points.map((q) => q[k]))) }) };
    if (p.normals !== null) attributes.NORMAL = put(Float32Array.from(normals.flat()), 'VEC3');
    if (p.uv) attributes.TEXCOORD_0 = put(Float32Array.from(p.triangles.flatMap((t) => t.flatMap((k) => p.uv[k]))), 'VEC2');
    const material = { ...(p.stuff && { name: p.stuff }), pbrMetallicRoughness: { baseColorFactor: p.colour ?? [0.8, 0.2, 0.1, 1] } };
    if (p.skin) {
      const lo = [0, 1, 2].map((k) => Math.min(...points.map((q) => q[k]))), hi = [0, 1, 2].map((k) => Math.max(...points.map((q) => q[k])));
      attributes.TEXCOORD_0 = put(Float32Array.from(points.flatMap((q, k) => { const n = normals[k].map(Math.abs), away = n.indexOf(Math.max(...n)); return [0, 1, 2].filter((x) => x !== away).map((x) => (q[x] - lo[x]) / (hi[x] - lo[x])); })), 'VEC2');
      json.images ??= []; json.textures ??= [];
      const lay = (picture) => { if (!picture) return undefined; const at = bins.reduce((n, x) => n + x.length, 0); bins.push(picture, Buffer.alloc((4 - picture.length % 4) % 4)); json.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: picture.length }); json.images.push({ bufferView: json.bufferViews.length - 1 }); json.textures.push({ source: json.images.length - 1 }); return { index: json.textures.length - 1 }; };
      Object.assign(material.pbrMetallicRoughness, { baseColorTexture: lay(p.skin.color), metallicRoughnessTexture: lay(p.skin.rough) }); material.normalTexture = lay(p.skin.relief);
    }
    json.materials.push(material);
    if (p.picture) {
      const at = bins.reduce((n, x) => n + x.length, 0); bins.push(p.picture, Buffer.alloc((4 - p.picture.length % 4) % 4));
      json.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: p.picture.length });
      (json.images ??= []).push({ mimeType: 'image/png', bufferView: json.bufferViews.length - 1 });
      (json.textures ??= []).push({ source: json.images.length - 1 });
      json.materials.at(-1).pbrMetallicRoughness.baseColorTexture = { index: json.textures.length - 1 };
    }
    json.meshes.push({ name: p.name, primitives: [{ attributes, indices: put(Uint32Array.from(points, (_, k) => k), 'SCALAR'), material: i }] });
    json.nodes.push({ name: p.name, mesh: i, ...(p.at && { translation: p.at }), ...(p.scale && { scale: p.scale }) });
  });
  json.buffers.push({ byteLength: bins.reduce((n, x) => n + x.length, 0) });
  change(json);
  const pad = (b, fill) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4, fill)]), text = pad(Buffer.from(JSON.stringify(json)), 32), bin = pad(Buffer.concat(bins), 0), u32 = (...n) => { const b = Buffer.alloc(n.length * 4); n.forEach((x, k) => b.writeUInt32LE(x, k * 4)); return b; };
  return Buffer.concat([u32(0x46546c67, 2, 28 + text.length + bin.length, text.length, 0x4e4f534a), text, u32(bin.length, 0x004e4942), bin]);
}
/** A block from `lo` to `hi`, its faces outward. The first two triangles are its front (-z). */
export function block([x0, y0, z0], [x1, y1, z1], more = {}) {
  const points = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  return { name: 'block', points, triangles: [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [3, 7, 6], [3, 6, 2], [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5]], ...more };
}
