// Surface pictures of the game's own (kit.Covering), laid on from the sides at their true size: what lies there is known in metres of the
// thing itself, so nothing needs places in a picture. Unlike laid.wgsl it changes nothing: no tint, no spots, no other place of the picture,
// for this is what the game wants to be seen. Between frame.wgsl and thing.wgsl, whose pictures it reads. After a change:
// node kit/plain/make-shader.mjs

struct Covered {
  color: vec3f,
  // how closed in, how rough, how much metal
  more: vec3f,
  // how it leans, along the thing's own sides, and how much of the thing's own way out is left
  lean: vec3f,
  out_: f32,
}
// `often`: pictures for each metre, below 0 when the picture's height runs along `long`. `right` and `down`: how `at` changes from
// pixel to pixel. `side`: the way out of it. All along the thing's own sides.
fn covered_on(often: f32, at: vec3f, right: vec3f, down: vec3f, side: vec3f, long: vec3f) -> Covered {
  let dots = vec2f(textureDimensions(color_picture));
  // a picture that is twice as high as wide shows twice as many metres that way
  let many = abs(often) * vec2f(1.0, dots.x / dots.y);
  let has_lean = textureDimensions(normal_picture).x > 1u;
  let has_more = textureDimensions(surface_picture).x > 1u;
  let a = abs(side);
  // round things go over from one side to the next in a narrow band, or a board's grain would be blurred there
  var w = a * a * a * a;
  w *= w;
  w /= w.x + w.y + w.z;
  w = select(w, vec3f(0.0), w < vec3f(0.02));
  w /= w.x + w.y + w.z;
  var out = Covered(vec3f(0.0), vec3f(0.0), vec3f(0.0), 0.0);
  for (var i = 0u; i < 3u; i++) {
    if (w[i] <= 0.0) { continue; }
    var n = vec3f(0.0);
    n[i] = select(-1.0, 1.0, side[i] >= 0.0);
    // the picture stands upright on what is upright, and lies with its top ahead on what lies
    var up = select(vec3f(0.0, 1.0, 0.0), vec3f(0.0, 0.0, -1.0), i == 1u);
    if (often < 0.0 && long[i] < 0.5) { up = long; }
    // never the wrong way round, whichever side one looks at
    let across = cross(up, n);
    let uv = vec2f(dot(at, across), -dot(at, up)) * many + 0.5;
    let gx = vec2f(dot(right, across), -dot(right, up)) * many;
    let gy = vec2f(dot(down, across), -dot(down, up)) * many;
    out.color += textureSampleGrad(color_picture, pictures, uv, gx, gy).rgb * w[i];
    if (has_more) { out.more += textureSampleGrad(surface_picture, pictures, uv, gx, gy).rgb * w[i]; }
    if (has_lean) {
      let t = textureSampleGrad(normal_picture, pictures, uv, gx, gy).xyz * 2.0 - 1.0;
      out.lean += (across * t.x + up * t.y) * w[i];
      out.out_ += max(t.z, 0.05) * w[i];
    }
  }
  if (!has_lean) { out.out_ = 1.0; }
  return out;
}
