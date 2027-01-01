// What a game's own surface is told and what it may change (kit.Game's `surface`). Only in the shaders of a game that has one, right before the
// game's own text (with_own in plain.blood). After a change: node kit/plain/make-shader.mjs

struct Own {
  // --- What it is told.
  // The number that the thing gave in `own`, and its `seed`; the level, 0 low to 2 high.
  which: u32,
  seed: u32,
  level: u32,
  // Where in the world, metres; and the same measured from the thing's middle along its own sides, for what is to go along with it.
  place: vec3f,
  within: vec3f,
  // Where this point lies in the thing's pictures: what a model's file gives its corners, or `m.uv(corner, u, v)` on a shape of the game's
  // own. Boxes, balls and the like have 0 everywhere, and a model's part without any says nothing by it.
  uv: vec2f,
  // The thing's own three sides in the world, one long each: `within` counts along them.
  sides: mat3x3f,
  // The way to the eye, how many metres away that is, and how many metres of the surface one pixel covers. What is finer than that
  // has to fade away before it flickers.
  view: vec3f,
  far: f32,
  pixel: f32,
  // The surface without any relief, one long. `normal` below has the relief.
  even: vec3f,
  // The way to the sun, and its light as it arrives here, shadows taken off.
  to_sun: vec3f,
  sunlight: vec3f,
  // Seconds of the game, and the eight numbers of `Picture.tells`.
  time: f32,
  tells: array<vec4f, 2>,
  // On ground that keeps what happens to it: the number that the game's `mark` left here, between corners in between. Elsewhere 0.
  mark: f32,
  // --- What it may change. It begins as the thing's stuff, pictures and colour made it.
  color: vec3f,
  // 0 a mirror, 1 chalk; 1 for bare metal
  rough: f32,
  metal: f32,
  normal: vec3f,
  // Metres that it stands out here, on top of the normal: relief without working out a slope. It begins at 0.
  high: f32,
  // How much of the light from everywhere comes in, 0 to 1.
  open: f32,
  // Light that it gives by itself, 1 is white in the sun. It begins as the thing's glow.
  glow: vec3f,
  // On a clear thing (`Thing.clear`), and 0 everywhere else, also where such a thing is drawn as a solid one, as in mirrors: how much of it one
  // looks through, 1 water, 0 foam. The rest is paint, `color` in the light. And the light that comes through it: at first what stands
  // straight behind, as it is. `behind` (behind.wgsl) tells it bent, and how deep it lies.
  clear: f32,
  through: vec3f,
  // 1: light wanders in it and comes out blue past the edge of its shade, as in snow.
  soft: f32,
}
