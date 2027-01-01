// What lies behind a thing that one looks through (kit.Thing's `clear`), for a surface of the game's own. Behind own.wgsl, only in the shaders
// of a game that has one. After a change: node kit/plain/make-shader.mjs

struct Behind {
  // The light that comes from there, without the haze between it and the eye that lies before the surface.
  color: vec3f,
  // Metres from the surface to what lies there, along the way that the light takes: how much water or ice one looks through. At most 1000.
  deep: f32,
  // Where that is in the world.
  place: vec3f,
  // Metres until the thing itself ends on that way: 0 at its edge. 1000 where nobody knows, as with a shape that has no other side.
  thick: f32,
}

// What the picture shows at `uv` behind the place `at`, which counts from the eye.
fn shown_at(uv: vec2f, at: vec3f) -> vec3f {
  // in the shader of clear things the picture stands where the others read how much of the sky is seen
  let there = textureSampleLevel(sky_seen, soft_, uv, 0.0).rgb;
  if ((frame.more.y <= 0.0 && frame.ahead.w <= 0.0) || dot(at, at) < 1e-8) { return there; }
  // the haze before the surface is laid on afterwards, with all the rest
  let haze = haze_at(at);
  return max(there - haze_color(normalize(at)) * haze, vec3f(0.0)) / max(1.0 - haze, 0.02);
}
// Where in the picture a place is, and how far ahead.
fn seen_from(at: vec3f) -> vec3f {
  let c = frame.matrix * vec4f(at, 1.0);
  return vec3f(c.xy / max(c.w, 0.0001) * vec2f(0.5, -0.5) + 0.5, max(c.w, 0.0001));
}

// The way from the eye through a place in the picture, as long as it is to one metre ahead.
fn ray_of(uv: vec2f) -> vec3f {
  // the picture is shaken by less than a pixel, to smooth it: of a thin sheet at a flat angle even that counts
  let q = (uv * 2.0 - 1.0) * vec2f(1.0, -1.0) - frame.shake.xy;
  return frame.ahead.xyz + frame.right.xyz * q.x + frame.up.xyz * q.y;
}

// What one sees through the surface where its normal is `normal`. `bends`: how much slower light is in it, 1.33 water, 1.31 ice, 1 not bent at all.
// Only solid things are seen, the sky, hair and the sea: no other clear thing, no glass, sign, smoke or flame. On what isn't clear, and
// wherever `o.clear` is 0 from the start, there is nothing: black, 0 metres deep.
fn behind(o: Own, normal: vec3f, bends: f32) -> Behind {
  if (!CLEAR) { return Behind(vec3f(0.0), 0.0, o.place, 1000.0); }
  let look = -o.view;
  let at = look * o.far;
  let first = seen_from(at);
  let ahead = first.z;
  let straight = first.xy;
  var uv = straight;
  var aside = vec2f(0.0);
  var inside = look;
  let n = normalize(normal);
  let facing = dot(o.view, n);
  if (bends > 1.0 && facing > 0.01) {
    var way = refract(look, n, 1.0 / bends);
    inside = way;
    // as long as it is to what stands straight behind, if that lay even with the surface, and a little more
    let even = clamp(o.far * (far_at(straight) / ahead - 1.0) * facing / max(-dot(way, n), 0.01), 0.0, 24.0);
    // Past the edge of the picture nothing is known, so towards it light is bent less, evenly: never further than six tenths of the way there,
    // or a whole strip beside the edge would show the same last row
    let aim = seen_from(at + way * even).xy;
    let shift = abs(aim - straight);
    let room = 0.6 * select(1.0 - straight, straight, aim < straight);
    let fits = room / (shift + room + 1e-6);
    way = normalize(mix(look, way, clamp(min(fits.x, fits.y), 0.0, 1.0)));
    let long = even * 1.25 + 0.02;
    // Along the bent way, in steps that get longer, until it goes into something, or behind it, or behind what stands before the surface, or
    // out of the picture. `near`: the last place before that, and `uv` where it is seen
    let steps = select(12, 7, LEVEL == 0u);
    var near = 0.0;
    var next = 0.0;
    var halves = 0;
    // 0 to 1: how surely it went behind something
    var hides = 0.0;
    for (var i = 1; i <= steps && halves < 7; i++) {
      let k = f32(i) / f32(steps);
      let to = select(long * k * k, (near + next) * 0.5, halves > 0);
      let here = seen_from(at + way * to);
      let stands = far_at(here.xy);
      if (all(here.xy > vec2f(0.0)) && all(here.xy < vec2f(1.0)) && stands > ahead && stands >= here.z) { near = to; uv = here.xy; }
      else { next = to; halves = max(halves, 1); let least = 0.02 + ahead * 0.002 + (next - near) * 2.0; hides = select(smoothstep(least, least * 3.0, here.z - stands), 1.0, stands <= ahead); }
      // from here on it is halved: the same loop goes on for that, whatever `i` was
      if (halves > 0) { halves += 1; i = 0; }
    }
    // What is hidden can't be known. As far as the way would go on behind that edge, so far one looks back from it: the ground there goes on
    // without a seam, and nothing is drawn out into streaks
    if (hides > 0.0) {
      let back = uv - seen_from(at + way * max(even, next)).xy;
      let here = clamp(uv + (back + normalize(back + vec2f(1e-7)) * frame.size.zw * 1.5) * hides, vec2f(0.0), vec2f(1.0));
      if (far_at(here) > ahead) { aside = (here - uv) * 0.35; uv = here; }
    }
  }
  let there = far_at(uv);
  let found = ray_of(uv) * min(there, 1e5);
  let deep = clamp(length(found - at), 0.0, 1000.0);
  var color = shown_at(uv, at);
  // what is only guessed is shown soft, or its edge would be ragged
  if (any(aside != vec2f(0.0))) {
    let across = vec2f(-aside.y, aside.x) * 0.5;
    for (var i = 0; i < 4; i++) {
      let to = uv + aside * (f32(i & 1) * 2.0 - 1.0) + across * (f32(i >> 1u) * 2.0 - 1.0);
      color += select(shown_at(uv, at), shown_at(clamp(to, vec2f(0.0), vec2f(1.0)), at), far_at(to) > ahead);
    }
    color *= 0.2;
  }
  // Where it ends stands in the alpha of the picture behind, as metres ahead. Each look there says how deep below this surface the other side
  // lies, and so how long the bent way would be to there if that side were even with this one: of a sheet the first is right already. Where
  // it slopes, two more say how fast that changes, and with that where it ends.
  var thick = 1000.0;
  let ends = textureSampleLevel(sky_seen, soft_, straight, 0.0).a;
  if (ends > 0.0) {
    let sinks = max(-dot(inside, o.even), 0.01);
    thick = max(ends / ahead - 1.0, 0.0) * o.far * clamp(dot(o.view, o.even), 0.0, 1.0) / sinks;
    var went = 0.0;
    for (var i = 0; i < 2; i++) {
      let here = seen_from(at + inside * thick).xy;
      if (any(here < vec2f(0.0)) || any(here > vec2f(1.0))) { break; }
      let end = textureSampleLevel(sky_seen, soft_, here, 0.0).a;
      // past its outline: the way comes out of a side that isn't seen
      if (end <= 0.0) { thick *= 0.5; break; }
      let goes = max(-dot(ray_of(here) * end - at, o.even), 0.0) / sinks - thick;
      // how much of the first correction was still missing; of a small one that can't be told, so it counts for less the smaller it was
      let missing = clamp(goes * went / (went * went + 0.01 * thick * thick + 1e-8), 0.0, 0.75);
      thick = max(thick + goes / (1.0 - missing), 0.0);
      went = goes;
    }
  }
  return Behind(color, select(deep, 0.0, there <= ahead), found + sun.eye.xyz, thick);
}
// What stands straight behind a pixel, or nothing where nothing is clear.
fn straight_behind(pixel: vec2f, at: vec3f) -> vec3f {
  if (!CLEAR) { return vec3f(0.0); }
  return shown_at(pixel * frame.size.zw, at);
}
