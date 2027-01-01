// The light inside a thing that light goes into, for a surface of the game's own: ice, thick glass, a jelly. Behind own.wgsl and behind.wgsl, only
// in the shaders of a game whose surface asks for it (with_own in plain.blood). After a change: node kit/plain/make-shader.mjs

// How many places along the way are looked at.
const LIT_PLACES = 4;
struct Lit {
  // All the light that turns towards the eye along the way, for a thing that throws 1 of it aside in each metre, evenly.
  haze: vec3f,
  // Which way it goes there, on the whole, 1 long where all of it comes from one side and shorter where it comes from many.
  flows: vec3f,
  // The light at four places on the way, and how many metres in these are. What was swallowed on the way there and back to the eye is taken off.
  at: array<vec3f, LIT_PLACES>,
  far: array<f32, LIT_PLACES>,
}
// The way that light takes inside, where it comes in through a surface with this normal.
fn way_inside(o: Own, normal: vec3f, bends: f32) -> vec3f { return refract(-o.view, normalize(normal), 1.0 / max(bends, 1.0)); }
// A way in the world, as the thing itself has it: what lies in it goes along when it turns.
fn along_own(o: Own, way: vec3f) -> vec3f { return vec3f(dot(way, o.sides[0]), dot(way, o.sides[1]), dot(way, o.sides[2])); }

// What comes from everywhere to a side that looks that way.
fn from_around(o: Own, normal: vec3f) -> vec3f {
  if (frame.room_low.w > 0.5) { return room_shade(o.place - sun.eye.xyz, normal); }
  return ambient_from(normal);
}
// How many metres of the way from q to a light lie in the thing. `under`: how deep q lies below the surface, `left`: metres of the thing that are
// left behind q as one looks.
fn inside_to(o: Own, way: vec3f, to: vec3f, under: f32, left: f32) -> f32 {
  let long = length(to);
  let up = dot(to, o.even);
  let on = dot(to, way);
  var part = 1.0;
  if (up > under) { part = under / up; }
  if (on > left) { part = min(part, left / on); }
  return long * part;
}
// The light of the lamps and of the sun along a way into the thing. `way`: one long, from way_inside. `deep`: how many metres it goes on.
// `swallow`: how much of red, green and blue is lost in a metre. A lamp may stand before the thing, behind it or in it. Lamps throw the shadow
// here of what stands in a clear thing; in one that is drawn solid only the shadow on its surface counts.
fn lit_within(o: Own, way: vec3f, deep: f32, swallow: vec3f) -> Lit {
  var out: Lit;
  // nobody sees further than this
  let reach = clamp(min(deep, 3.0 / max(min(swallow.r, min(swallow.g, swallow.b)), 0.01)), 0.001, 6.0);
  let sinks = max(-dot(way, o.even), 0.02);
  for (var k = 0; k < LIT_PLACES; k++) { let s = f32(k) / f32(LIT_PLACES - 1); out.far[k] = reach * s * mix(0.35, 1.0, s); }
  let place = o.place - sun.eye.xyz;
  let looks = select(3, 1, LEVEL == 0u);
  var all = 1e-6;
  for (var i = 0u; i < u32(frame.nebula.w); i++) {
    let lamp = frame.lamps[i * 2u];
    let to = lamp.xyz - place;
    // A lamp fades out as its reach ends at the surface, also for what lies deeper in and nearer to it: of a long list only the lamps near the
    // surface are known here (many.blood), and the others would end at a straight edge
    let near = clamp(1.0 - pow(dot(to, to) / (lamp.w * lamp.w), 2.0), 0.0, 1.0);
    if (near <= 0.0) { continue; }
    let light = frame.lamps[i * 2u + 1u];
    let more = frame.lamp_more[i];
    // the light wanders on its way, so near a lamp it is no point any more
    let soft = 0.0025 + light.w * light.w + more.y * more.y;
    let b = dot(to, way);
    let h = sqrt(max(dot(to, to) - b * b, 0.0) + soft);
    let first = atan(-b / h);
    let wide = atan((reach - b) / h) - first;
    let before = dot(to, o.even) > 0.0;
    var open = near;
    if (more.x >= 0.0 && !CLEAR && before) { open *= mix(1.0, lamp_open(u32(more.x), place + o.even * (0.02 + 0.012 * length(to))), more.z); }
    if (open <= 0.0) { continue; }
    for (var k = 0; k < looks + LIT_PLACES; k++) {
      // first the haze, at places that lie closer where the lamp is nearer (Kulla and Fajardo), then the four
      let even_ = k >= looks;
      let t = select(clamp(b + h * tan(first + wide * (f32(k) + 0.5) / f32(looks)), 0.0, reach), out.far[max(k - looks, 0)], even_);
      let q = place + way * t;
      let from_ = lamp.xyz - q;
      let far2 = dot(from_, from_);
      let left = clamp(1.0 - pow(far2 / (lamp.w * lamp.w), 2.0), 0.0, 1.0);
      if (left <= 0.0) { continue; }
      let away = -from_ / sqrt(far2 + 1e-6);
      // more of it goes on nearly as it came than back
      let on = max(dot(away, -way), 0.0);
      var come = light.rgb * (in_cone(i, away) * left * left * open * (0.45 + 1.9 * on * on)) * exp(-swallow * (t + inside_to(o, way, from_, t * sinks, max(deep - t, 0.0))));
      if (CLEAR && LEVEL > 0u && more.x >= 0.0) { come *= mix(1.0, lamp_open(u32(more.x), q), more.z); }
      if (even_) { out.at[k - looks] += come / (far2 + soft); } else { let much = come * (wide / (h * f32(looks))); out.haze += much; let weight = dot(much, vec3f(0.33)); all += weight; out.flows += away * weight; }
    }
  }
  if (dot(o.sunlight, o.sunlight) > 0.0) {
    let on = max(dot(o.to_sun, way), 0.0);
    let come = o.sunlight * (0.45 + 1.9 * on * on);
    var last = vec3f(0.0);
    for (var k = 0; k < LIT_PLACES; k++) {
      let t = out.far[k];
      let here = come * exp(-swallow * (t + inside_to(o, way, o.to_sun * 1000.0, t * sinks, max(deep - t, 0.0))));
      out.at[k] += here;
      if (k > 0) { out.haze += (last + here) * 0.5 * (t - out.far[k - 1]); }
      last = here;
    }
    let weight = dot(out.haze, vec3f(0.33));
    out.flows -= o.to_sun * max(weight - all, 0.0);
    all = max(weight, all);
  }
  out.flows /= all;
  return out;
}
// The light at one place on the way, so many metres in.
fn lit_at(l: Lit, far: f32) -> vec3f {
  var got = l.at[0];
  for (var k = 1; k < LIT_PLACES; k++) { got = mix(got, l.at[k], clamp((far - l.far[k - 1]) / max(l.far[k] - l.far[k - 1], 1e-4), 0.0, 1.0)); }
  return got;
}
