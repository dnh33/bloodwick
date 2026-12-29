// What is thinner than a pixel, as hair and lashes are: a card draws it in one picture and not in the next, and it shimmers.
// So its ribbon is turned flat to the eye, as wide as it looks from there, and drawn half a pixel wider on each side, which is in
// every picture, and counts as much as it really covers (Persson's way with wires). Three short passes over all ribbons do it after all else: how much
// of each pixel they cover together, the nearest of them for depth and movement, and the light of that nearest one alone,
// laid over what is behind as far as the ribbons cover it. No order is needed and no pixel is lit twice.
// Behind frame.wgsl. After a change: node kit/plain/make-shader.mjs

// `place`: where the corner goes. `across`: from the middle of the ribbon to it, in pixels of the light. `half_`: half of what
// the ribbon is wide, in the same.
struct Thin { place: vec3f, across: vec2f, half_: f32 }

// `mid`: the middle of the ribbon, `side` from there to this corner, `normal` of this corner.
// `turn`: how far its flat side is turned from that, as models.blood says it.
fn thinned(mid: vec3f, side: vec3f, normal: vec3f, turn: f32) -> Thin {
  let view = frame.eye.xyz - mid;
  let deep = max(dot(mid - frame.eye.xyz, frame.ahead.xyz), 0.02);
  // metres that one pixel of the light is wide there
  let pixel = 2.0 * deep * length(frame.up.xyz) * frame.size.w;
  let size = length(side);
  // across the ribbon's own run and across the look at it; one seen from its end keeps its side
  let s = side / max(size, 1e-9);
  let up = normalize(normal - s * dot(normal, s) + vec3f(1e-9));
  let flat_ = up * cos(turn * 6.2831853) + cross(s, up) * sin(turn * 6.2831853);
  var way = cross(cross(flat_, s), view);
  if (dot(way, way) <= 1e-9 * dot(view, view)) { way = s; }
  way = normalize(way);
  // as wide as it was made to look from here, and nothing from behind: turned to the eye it would be thicker than its maker meant
  let out = dot(flat_, view);
  let beside = dot(s, view);
  let half_ = size / pixel * max(out, 0.0) / max(sqrt(out * out + beside * beside), 1e-9);
  let place = mid + way * (half_ + 0.5) * pixel;
  let a = frame.matrix * vec4f(place, 1.0);
  let b = frame.matrix * vec4f(mid, 1.0);
  return Thin(place, (a.xy / a.w - b.xy / b.w) * 0.5 * frame.size.xy, half_);
}
// How much of a pixel a thin thing covers whose middle runs `off` pixels beside its middle.
fn thin_cover(off: f32, half_: f32) -> f32 { return clamp(half_ + 0.5 - off, 0.0, min(2.0 * half_, 1.0)); }
// Less than this isn't worth a place in the depth.
const FAINT = 0.02;
// The normal a ribbon is lit with. `view`: to the eye. A round strand has its normals all round it, so one that shows its
// back gets those of its near side (a normal that looks away mirrors the whole sky, pale); and where it is thinner than a
// few pixels only their middle is left.
fn thin_normal(normal: vec3f, side: vec3f, view: vec3f, half_: f32) -> vec3f {
  let v = normalize(view);
  var n = normalize(normal);
  n -= v * (2.0 * min(dot(n, v), 0.0));
  let s = normalize(side);
  let flat_ = n - s * dot(n, s);
  if (dot(flat_, flat_) < 1e-8) { return n; }
  return normalize(mix(n, flat_, clamp(1.5 - half_, 0.0, 1.0)));
}
