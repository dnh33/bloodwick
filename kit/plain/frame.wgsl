// What every step of a picture knows. Stands before the other texts. Places are relative to the camera in metres, depth
// is reversed (0 is far away), light is linear and may be brighter than 1. After a change: node kit/plain/make-shader.mjs

struct Frame {
  matrix: mat4x4f,
  // to the picture's right and upper edge and to its middle, one metre ahead; right.w: the level, 0 low to 2 high;
  // up.w: whether the picture is a film; horizon.w: how high a polished floor lies above the camera; sky.w: how much of the vivid tone curve (tone.wgsl); ahead.w: how thick the low mist is at its level, sun.w: that level above the camera, sun_color.w: 1 / how high it is
  right: vec4f,
  up: vec4f,
  ahead: vec4f,
  sun: vec4f,
  sun_color: vec4f,
  sky: vec4f,
  horizon: vec4f,
  // stars, 1.73 / how far one sees, share of the light from everywhere, seconds
  more: vec4f,
  // exposure, how much the glow counts, clouds, nebula
  tone: vec4f,
  // its colour, and how many lamps there are
  nebula: vec4f,
  // width and height of the light, which may be larger than the screen, and one divided by each
  size: vec4f,
  // the water's colour, and how high its waves go; its height above the camera, whether there is any, how clear it is; the last: how
  // much the film's lens is a true one
  sea: vec4f,
  sea_at: vec4f,
  // two for each lamp: its place and reach, its light and how big it is
  lamps: array<vec4f, 32>,
  // --- the indoor painter
  // for each lamp: which shadow cube it has (-1 none), how large its flame is, how much of its shadows shows, and how quickly the edge of its cone
  // fades (0: it has none and shines all around)
  lamp_more: array<vec4f, 16>,
  // the way each one shines, and the cosine at the edge of its cone
  lamp_aims: array<vec4f, 16>,
  // where the middle of each cube is, and how near it begins: four of flames, then twelve smaller ones of lamps with `casts`
  cubes: array<vec4f, 16>,
  // the camera of the picture before, for places relative to its own eye, and this one, both without the shake
  before: mat4x4f,
  steady: mat4x4f,
  // how far the eye moved since, and the number of the picture (0: there is none before it)
  moved: vec4f,
  // how far this picture is shifted, in clip space; z: pixels of a shadow cube's side, w: how much the sun's shafts count
  shake: vec4f,
  // the room: its two corners and where its mirror stands; low.w: whether there is one, mid.w: 1 while the mirror itself is drawn, or what a polished floor
  // mirrors; high.w: whether that is being drawn (1), or there to be read (2)
  room_low: vec4f,
  room_high: vec4f,
  room_mid: vec4f,
  // the eye of this view: the camera, the mirror's middle, or the camera as a polished floor mirrors it; w: how much that floor mirrors
  eye: vec4f,
  // the air in the room: how thick, how much it throws light on ahead, how uneven, looks along a ray
  air: vec4f,
  // sharp at so many metres, how wide open the lens is, how long the shutter, how grainy the film
  film: vec4f,
  // dark corners, colour fringes, how colourful, how hard
  grade: vec4f,
  cool: vec4f,
  warm: vec4f,
  // looks into a shadow, rays for the light that walls give back, steps of each, steps of a mirror ray
  work: vec4f,
  // width and height of the screen, and one divided by each
  screen: vec4f,
  // two lamps that look closely at one place, two for each: which way, and which cube is its (-1 none); its right, and how wide it sees
  closes: array<vec4f, 4>,
  // the shadows of what nobody sees, four for each: its flame and how deep it is (0 none); which way, and how large the flame is; its
  // right, and how wide it sees; how near it begins, how far round the eye nothing gets darker, and which layer is its
  shades: array<vec4f, 8>,
  // what the game tells its own surfaces (own.wgsl)
  tells: array<vec4f, 2>,
  // how dark the small shadows are where things touch, whether shine is calmed and made whole (1), how wet the polished floor is, and
  // how far one looks into the air, metres
  finer: vec4f,
  // the sun's own look at one place: from where, and which layer is its and one more (0: there is none); which way, and how wide it sees; its right,
  // and how large the sun is there
  sun_close: array<vec4f, 3>,
  // one for each stuff: the layer of its picture and one more, 0 for none; how many pictures go on a metre; what brings the
  // picture to a mean brightness of 1 (laid.wgsl)
  laid: array<vec4f, 16>,
}
@group(0) @binding(0) var<uniform> frame: Frame;

// How much of a lamp's light goes this way, one long and away from it: 1 for one without a cone.
fn in_cone(lamp: u32, away: vec3f) -> f32 {
  let quick = frame.lamp_more[lamp].w;
  if (quick <= 0.0) { return 1.0; }
  let k = clamp((dot(away, frame.lamp_aims[lamp].xyz) - frame.lamp_aims[lamp].w) * quick, 0.0, 1.0);
  return k * k * (3.0 - 2.0 * k);
}
