// The marks of one body, looked through by each of its pixels, few as they are: for a figure (wounds.wgsl) and for a thing (worn.wgsl). Behind stain.wgsl.
// `body_marks` is where they lie: whoever takes this in says which buffer that is. After a change: node kit/plain/make-shader.mjs

struct OnBody { color: vec4f, more: vec2f }

// All marks of one body at this place of it, the later ones on top: colour and how much is covered, how rough and how high, each already as much
// as it covers. `rest`: the place on the body as it was made, metres; `out_there`: which way is out; `spot`: metres that a pixel covers.
fn marks_on(first: u32, many: u32, rest: vec3f, out_there: vec3f, spot: f32) -> OnBody {
  var all = OnBody(vec4f(0.0), vec2f(0.0));
  for (var i = 0u; i < many; i++) {
    let at = first + i * 5u;
    let mid = body_marks[at];
    let right = body_marks[at + 1u];
    let up = body_marks[at + 2u];
    let how = body_marks[at + 3u];
    let to = rest - mid.xyz;
    let out_ = cross(right.xyz, up.xyz);
    let p = vec2f(dot(to, right.xyz), dot(to, up.xyz));
    let off = abs(dot(to, out_)) / how.x;
    if (abs(p.x) >= right.w || abs(p.y) >= up.w || off >= 1.0) { continue; }
    let faces = smoothstep(0.10, 0.40, dot(out_there, out_)) * (1.0 - smoothstep(0.75, 1.0, off));
    if (faces <= 0.0) { continue; }
    let paint = body_marks[at + 4u];
    let which = u32(mid.w);
    // it ran while the body stood as it did when it was hit, and stays so
    let lies = stained(which, p, vec2f(right.w, up.w), vec2f(0.0, -1.0), 1.0, spot, how.y, select(0.0, how.z, which == BLOOD), 1.0 - fract(mid.w) / 0.9, paint.rgb, u32(paint.w) * 97u);
    let cover = lies.cover * faces * how.w;
    all = OnBody(all.color * (1.0 - cover) + vec4f(lies.color * cover, cover), all.more * (1.0 - cover) + vec2f(lies.rough, lies.high) * cover);
  }
  return all;
}
