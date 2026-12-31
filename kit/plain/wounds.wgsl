// Marks on a figure (kit.Mark with `on`): they lie on the body as it was made, at rest, so they go along with the skin wherever its joints carry it,
// bend where it bends, and never fall on what an arm passes by. Each corner says where it is at rest, and each pixel looks through the marks of its
// own body, few as they are. Only in the shader that lights figures while one of them has marks (wounded_text in wounds.blood). Behind stain.wgsl.
// After a change: node kit/plain/make-shader.mjs

struct OnBody { color: vec4f, more: vec2f }

// Where a corner is on the resting body, metres, and which way is out there. `first`: where the resting joints of this part begin, in rows.
fn at_rest(first: u32, joints: vec4u, weights: vec4f, corner: vec3f, normal: vec3f, size: f32) -> mat2x3f {
  var r = FigureRows(vec4f(0.0), vec4f(0.0), vec4f(0.0));
  for (var k = 0u; k < 4u; k++) {
    let at = first + joints[k] * 3u;
    r.a += figure_looks[at] * weights[k];
    r.b += figure_looks[at + 1u] * weights[k];
    r.c += figure_looks[at + 2u] * weights[k];
  }
  return mat2x3f(figure_place(r, corner) * size, figure_normal(r, normal));
}
// All marks of one body at this place of it, the later ones on top: colour and how much is covered, how rough and how high, each already as much
// as it covers. `rest.w`: which figure it is. `spot`: metres that a pixel covers.
fn wounds_at(rest: vec4f, out_there: vec3f, spot: f32) -> OnBody {
  var all = OnBody(vec4f(0.0), vec2f(0.0));
  let own = figure_looks[u32(rest.w + 0.5) * 3u + 2u];
  let first = u32(own.x);
  for (var i = 0u; i < u32(own.y); i++) {
    let at = first + i * 5u;
    let mid = figure_looks[at];
    let right = figure_looks[at + 1u];
    let up = figure_looks[at + 2u];
    let how = figure_looks[at + 3u];
    let to = rest.xyz - mid.xyz;
    let out_ = cross(right.xyz, up.xyz);
    let p = vec2f(dot(to, right.xyz), dot(to, up.xyz));
    let off = abs(dot(to, out_)) / how.x;
    if (abs(p.x) >= right.w || abs(p.y) >= up.w || off >= 1.0) { continue; }
    let faces = smoothstep(0.10, 0.40, dot(out_there, out_)) * (1.0 - smoothstep(0.75, 1.0, off));
    if (faces <= 0.0) { continue; }
    let paint = figure_looks[at + 4u];
    let which = u32(mid.w);
    // it ran while the body stood as it did when it was hit, and stays so
    let lies = stained(which, p, vec2f(right.w, up.w), vec2f(0.0, -1.0), 1.0, spot, how.y, select(0.0, how.z, which == BLOOD), 1.0 - fract(mid.w) / 0.9, paint.rgb, u32(paint.w) * 97u);
    let cover = lies.cover * faces * how.w;
    all = OnBody(all.color * (1.0 - cover) + vec4f(lies.color * cover, cover), all.more * (1.0 - cover) + vec2f(lies.rough, lies.high) * cover);
  }
  return all;
}
