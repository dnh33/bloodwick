// Ice crystals on a pane or on cold metal: stars that grow from many places, each its own way, until they meet. Worked out from numbers, in
// metres, so nothing repeats. Only in the shaders for things with `frost` (with_frost in plain.blood). After a change:
// node kit/plain/make-shader.mjs

// How much of a line is on a spot this far from its middle, when a spot is so wide: it gets paler and never thinner than that.
fn hairline(off: f32, wide: f32, spot: f32) -> f32 {
  let w = max(wide, spot);
  return (1.0 - smoothstep(0.35 * w, w, off)) * wide / w;
}
// 1 on whole numbers, 0 halfway between them.
fn ridges(v: f32) -> f32 { return abs(fract(v) - 0.5) * 2.0; }
// The stars that grow in squares this wide. `much`: how far the ice has come here.
fn stars(at: vec2f, wide: f32, much: f32, seed: i32, spot: f32) -> f32 {
  let c = vec2i(floor(at / wide));
  let gap = wide * 0.11;
  let small = wide * 0.034;
  // finer than a pixel is no pattern but one even grey
  let see = clamp(1.0 - spot / (vec2f(gap, small) * 0.35), vec2f(0.0), vec2f(1.0));
  var nearest = 9.0;
  var ice = 0.0;
  for (var i = 0; i < 9; i++) {
    let n = vec3i(c + vec2i(i % 3 - 1, i / 3 - 1), seed);
    let to = at - (vec2f(n.xy) + vec2f(chance(n), chance(n + vec3i(911, 0, 0)))) * wide;
    let late = chance(n + vec3i(0, 0, 4096));
    let far = length(to);
    // six arms: the way there, folded into half of one of them
    var turn = (atan2(to.y, to.x + 1e-7) - chance(n + vec3i(0, 577, 0)) * 6.2831853) / 1.0471976;
    turn = abs(turn - round(turn)) * 1.0471976;
    let on = far * vec2f(cos(turn), sin(turn));
    // barbs that leave the arm at 60 degrees, and barbs on these
    let barb = ridges((on.x - on.y * 0.577) / gap + late);
    let hook = ridges((on.y * 1.155 + barb * gap * 0.4) / small);
    let high = max(0.5 + (barb - 0.5) * 0.75 * see.x + (hook - 0.5) * 0.45 * see.y, hairline(on.y, wide * 0.012, spot));
    // those that began first have come furthest, and push their barbs into the others
    let first = far / wide - 0.16 * high + 0.25 * late;
    if (first < nearest) {
      nearest = first;
      // furthest along its arms, so that it is a star from afar too
      let reach = wide * 1.25 * clamp(much * 1.45 - late * 0.45, 0.0, 1.0);
      ice = smoothstep(0.0, 0.35 * wide, reach * (0.68 + 0.6 * high) - on.x - on.y * 0.8) * (0.18 + 0.82 * high) * (0.72 + 0.28 * chance(n + vec3i(77, 0, 0)));
    }
  }
  return ice;
}
struct Frost { cover: f32, high: f32 }
// `much`: 0 none, 1 all of it white. `side`: the way the surface looks, along the thing's own sides. `spot`: metres that a pixel covers.
fn frost_on(within: vec3f, side: vec3f, number: u32, much: f32, spot: f32) -> Frost {
  // laid on from the side that it looks to most
  let s = abs(side);
  var at = within.xy;
  var plane = 0;
  if (s.x > s.y && s.x > s.z) { at = within.zy; plane = 1; } else if (s.y > s.z) { at = within.xz; plane = 2; }
  let shift = f32(number) * 7.31;
  let seed = plane * 64 + i32(number) * 256;
  // bent a little, for nothing grows quite straight
  let wander = vec2f(cloudy(vec3f(at * 7.0, shift)), cloudy(vec3f(at * 7.0, shift + 40.0))) - 0.5;
  let shiver = vec2f(cloudy(vec3f(at * 45.0, shift + 60.0)), cloudy(vec3f(at * 45.0, shift + 80.0))) - 0.5;
  let here = at + wander * 0.03 + shiver * 0.004;
  // some places are colder: there it is further along
  let warm = cloudy(vec3f(at * 2.6, shift + 11.0)) * 0.65 + cloudy(vec3f(at * 7.0, shift + 23.0)) * 0.35;
  let come = clamp(0.16 + much * 0.84 - 0.42 * warm * (1.0 - much), 0.0, 1.0) * clamp(much * 20.0, 0.0, 1.0);
  // big ones, and small ones in what they leave open; on the lowest level the big ones have to do
  var lines = stars(here, 0.11, come, seed, spot);
  var grain = 0.5;
  if (FINER) {
    let little = stars(here + vec2f(3.3, 1.7), 0.045, clamp(come * 1.1 - 0.1, 0.0, 1.0), seed + 32, spot);
    lines = 1.0 - (1.0 - lines) * (1.0 - little * 0.45);
    grain = mix(cloudy(vec3f(at * 900.0, shift)), 0.5, smoothstep(0.0003, 0.0012, spot));
  }
  // in the end a white crust lies over all of it
  let crust = smoothstep(0.35, 1.05, come) * 0.72 * (0.7 + 0.6 * grain);
  let cover = clamp(1.0 - (1.0 - lines) * (1.0 - crust), 0.0, 1.0);
  return Frost(cover, (lines * 0.0006 + crust * grain * 0.0003) * (1.0 - smoothstep(0.0005, 0.003, spot)));
}
