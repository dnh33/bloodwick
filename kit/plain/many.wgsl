// Every lamp of a picture with `every_lamp`: beside those that `Frame` holds, each point asks which others reach the piece of space it is in.
// Only in the shaders of a game whose `about` says `.every_lamp()`: with_many in many.blood puts it there, and writes the list. After a change: node kit/plain/make-shader.mjs

// Laid out in fours, so that a lamp's place and reach are one read, and whoever is out of its reach reads no more of it. A corner of the pieces,
// seen from the camera, with 1 / their size; how many there are each way, after which they begin again, with the number where the names begin. Then four fours for each lamp, then one
// number for each piece: which name is its first, times 256, and how many it has. Then the names, four to a number.
@group(3) @binding(13) var<storage, read> many: array<vec4u>;
const LISTED_AT = 2u;

struct OneLamp {
  // its light and how big it is, the way it shines and the cosine at the edge of its cone
  light: vec4f,
  aim: vec4f,
  // as in `lamp_more`
  more: vec4f,
}
fn in_cone_of(aim: vec4f, quick: f32, away: vec3f) -> f32 {
  if (quick <= 0.0) { return 1.0; }
  let k = clamp((dot(away, aim.xyz) - aim.w) * quick, 0.0, 1.0);
  return k * k * (3.0 - 2.0 * k);
}
fn listed_word(i: u32) -> u32 { return many[i / 4u][i % 4u]; }
// Which names belong to this place: the first one, and how many. `nebula.w`, the number of lamps in `Frame`, is a half too large where there is a list.
fn listed_here(place: vec3f) -> vec2u {
  if (fract(frame.nebula.w) < 0.25) { return vec2u(0u); }
  let corner = bitcast<vec4f>(many[0]);
  let wide = many[1];
  let at = floor((place - corner.xyz) * corner.w);
  let round = vec3f(wide.xyz);
  let c = min(vec3u(at - round * floor(at / round)), wide.xyz - 1u);
  let piece = listed_word(wide.w - wide.x * wide.y * wide.z + c.x + wide.x * (c.y + wide.y * c.z));
  return vec2u(piece >> 8u, piece & 255u);
}
// Lamp number i for a place: first those of `Frame`, then those that its list names. This is where it stands in there, or in the list.
fn lamp_named(i: u32, own: u32, first: u32) -> u32 {
  if (i < own) { return i; }
  let name = first + i - own;
  return LISTED_AT + 4u * ((listed_word(many[1].w + name / 4u) >> (8u * (name % 4u))) & 255u);
}
// Its place and reach.
fn lamp_place(i: u32, own: u32, k: u32) -> vec4f {
  if (i < own) { return frame.lamps[k * 2u]; }
  return bitcast<vec4f>(many[k]);
}
// The rest of it, only for what it reaches.
fn lamp_rest(i: u32, own: u32, k: u32) -> OneLamp {
  if (i < own) { return OneLamp(frame.lamps[k * 2u + 1u], frame.lamp_aims[k], frame.lamp_more[k]); }
  return OneLamp(bitcast<vec4f>(many[k + 1u]), bitcast<vec4f>(many[k + 2u]), bitcast<vec4f>(many[k + 3u]));
}
