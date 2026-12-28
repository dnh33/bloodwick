// Light becomes colours of the screen: glow and exposure, then a tone curve. With a film (up.w): the lens' colour fringes and dark
// corners, the curve of the film, its colours. Behind frame.wgsl and tone.wgsl. After a change: node kit/plain/make-shader.mjs

@group(1) @binding(0) var light: texture_2d<f32>;
@group(1) @binding(1) var glow: texture_2d<f32>;
@group(1) @binding(2) var smooth_: sampler;

struct Spot {
  @builtin(position) at: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vs(@builtin(vertex_index) i: u32) -> Spot {
  // one triangle over the whole picture; uv from the top left
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Spot(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}

fn on_screen(c: vec3f) -> vec3f { return select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c < vec3f(0.0031308)); }

// AgX by Troy Sobotka, in the short form of Benjamin Wrensch (MIT, see THIRD-PARTY-NOTICES.md): bright colours lose their colour
// slowly, as on film.
fn agx(c: vec3f) -> vec3f {
  let into = mat3x3f(vec3f(0.842479062253094, 0.0423282422610123, 0.0423756549057051), vec3f(0.0784335999999992, 0.878468636469772, 0.0784336), vec3f(0.0792237451477643, 0.0791661274605434, 0.879142973793104));
  let back = mat3x3f(vec3f(1.19687900512017, -0.0528968517574562, -0.0529716355144438), vec3f(-0.0980208811401368, 1.15190312990417, -0.0980434501171241), vec3f(-0.0990297440797205, -0.0989611768448433, 1.15107367264116));
  var v = into * max(c, vec3f(1e-10));
  v = clamp((log2(v) + 12.47393) / 16.5, vec3f(0.0), vec3f(1.0));
  let v2 = v * v;
  let v4 = v2 * v2;
  v = 15.5 * v4 * v2 - 40.14 * v4 * v + 31.96 * v4 - 6.868 * v2 * v + 0.4298 * v2 + 0.1191 * v - 0.00232;
  // harder and more colourful than the bare curve, which is made to be graded
  v = pow(max(v, vec3f(0.0)), vec3f(frame.grade.w));
  let grey = dot(v, vec3f(0.2126, 0.7152, 0.0722));
  v = grey + (v - grey) * frame.grade.z;
  return pow(max(back * v, vec3f(0.0)), vec3f(2.2));
}
@fragment fn fs(s: Spot) -> @location(0) vec4f {
  let off = s.uv - 0.5;
  let out = dot(off, off);
  if (frame.up.w < 0.5) {
    // no film: the curve of tone.wgsl, and a little darker towards the corners, so that the eye stays in the middle
    let lit = textureSampleLevel(light, smooth_, s.uv, 0.0).rgb + textureSampleLevel(glow, smooth_, s.uv, 0.0).rgb * frame.tone.y;
    let shown = on_screen(clamp(toned(clamp(lit * frame.tone.x * (1.0 - 0.45 * out), vec3f(0.0), vec3f(60000.0)), frame.sky.w), vec3f(0.0), vec3f(1.0)));
    return vec4f(shown, dot(shown, vec3f(0.299, 0.587, 0.114)));
  }
  let split = off * out * frame.grade.y;
  var c = vec3f(textureSampleLevel(light, smooth_, s.uv + split, 0.0).r, textureSampleLevel(light, smooth_, s.uv, 0.0).g, textureSampleLevel(light, smooth_, s.uv - split, 0.0).b);
  // light that strays in the glass
  c += textureSampleLevel(glow, smooth_, s.uv, 0.0).rgb * frame.tone.y;
  let wide = off * vec2f(frame.screen.x / frame.screen.y * 0.75, 1.0);
  let dark = 1.0 / (1.0 + dot(wide, wide) * frame.grade.x);
  c = agx(min(c * frame.tone.x * dark * dark, vec3f(60000.0)));
  // cool in the shade and warm in the light
  let y = dot(c, vec3f(0.2126, 0.7152, 0.0722));
  c *= mix(mix(vec3f(1.0), frame.cool.rgb, frame.cool.w), mix(vec3f(1.0), frame.warm.rgb, frame.warm.w), smoothstep(0.0, 0.45, sqrt(max(y, 0.0))));
  let done = on_screen(clamp(c, vec3f(0.0), vec3f(1.0)));
  return vec4f(done, dot(done, vec3f(0.299, 0.587, 0.114)));
}
