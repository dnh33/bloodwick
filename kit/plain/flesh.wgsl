// What one sees where a limb came off: flesh with its skin and fat round it, bone, and the blood on the skin beside it. Only in the shader of the
// flesh that package figure closes a cut with (flesh_text in cuts.blood). Behind stuff.wgsl. After a change: node kit/plain/make-shader.mjs

struct Raw { color: vec3f, rough: f32, high: f32, cover: f32 }

// `spot`: across the cut from its middle, in widths of it; then how far out, 0 to 1, or for blood how far from the cut; then which of the three.
fn raw_at(spot: vec4f, pixel: f32) -> Raw {
  // finer than a pixel would only flicker
  let fine = 1.0 - smoothstep(0.02, 0.10, pixel);
  let q = vec3f(spot.xy, 0.0);
  let r = spot.z;
  if (spot.w > 1.5) {
    // blood: a wet collar with a torn edge, and runs along the skin
    var round = normalize(spot.xy + vec2f(1e-5));
    round += (vec2f(cloudy(vec3f(round * 4.0, r * 3.0)), cloudy(vec3f(round * 4.0, r * 3.0 + 9.0))) - 0.5) * 0.30;
    let torn = cloudy(vec3f(round * 2.6, r * 0.7) + 40.0);
    let runs = cloudy(vec3f(round * 7.5, r * 0.25) + 11.0);
    let grain = mix(0.5, cloudy(vec3f(round * 26.0, r * 9.0)), fine);
    let much = 0.12 + 0.50 * torn + 0.80 * smoothstep(0.48, 0.78, runs) + 0.12 * (grain - 0.5) - r;
    let thick = smoothstep(0.0, 0.22, much);
    return Raw(mix(vec3f(0.17, 0.010, 0.007), vec3f(0.048, 0.0016, 0.0014), thick), mix(0.42, 0.15, thick), 0.0, step(0.0, much));
  }
  if (spot.w > 0.5) {
    // bone: a hard pale wall, and dark spongy marrow within
    let smear = smoothstep(0.34, 0.60, cloudy(q * 5.0 + 3.0 + r));
    let pores = mix(0.5, cloudy(q * 38.0), fine);
    let wall = vec3f(0.42, 0.30, 0.185) * (0.75 + 0.4 * pores);
    let marrow = vec3f(0.17, 0.020, 0.012) * (0.4 + 1.2 * pores);
    let inside = 1.0 - smoothstep(0.42, 0.60, r);
    let c = mix(mix(wall, marrow, inside), vec3f(0.10, 0.004, 0.003), smear * 0.80);
    return Raw(c, mix(0.42, 0.18, max(smear, inside)), -0.0008 * inside * pores, 1.0);
  }
  // muscles lie in bundles with pale skins between them, and their fibres are cut across
  let warp = vec3f(cloudy(q * 4.3 + 9.0), cloudy(q * 4.3 + 27.0), 0.5) - 0.5;
  let turned = q * 2.7 + 0.9 * warp;
  let bundle = pieces(turned + 20.0);
  let small_ = pieces(q * 11.0 + 50.0);
  let seam = 1.0 - smoothstep(0.02, 0.09, bundle.y);
  let thread = (1.0 - smoothstep(0.02, 0.12, small_.y)) * fine;
  // turned away from the noise's own squares
  let askew = vec3f(q.x * 0.81 - q.y * 0.59, q.x * 0.59 + q.y * 0.81, 0.4) + warp * 0.12;
  let grain = mix(0.5, 0.5 * cloudy(askew * 23.0) + 0.5 * cloudy(askew.yxz * 51.0), fine);
  var c = mix(vec3f(0.075, 0.0030, 0.0028), vec3f(0.165, 0.0085, 0.0068), bundle.z) * (0.72 + 0.56 * grain);
  c = mix(c, c * 1.35 + vec3f(0.012, 0.002, 0.0015), thread * 0.5);
  c = mix(c, vec3f(0.24, 0.062, 0.048), seam * 0.45);
  // blood stands in the hollows
  let pool = smoothstep(0.44, 0.64, cloudy(q * 2.9 + 31.0));
  c = mix(c, vec3f(0.050, 0.0016, 0.0014), pool * 0.80);
  // under the skin a thin yellow layer in small lumps, and the skin's own pale edge
  let lumps = mix(0.5, cloudy(q * 17.0 + 7.0), fine);
  let edge = r + 0.05 * (cloudy(q * 6.0 + 2.0) - 0.5);
  let fat = smoothstep(0.875, 0.905, edge);
  c = mix(c, vec3f(0.27, 0.088, 0.034) * (0.45 + 0.9 * lumps), fat * (0.78 - 0.60 * pool));
  c = mix(c, vec3f(0.17, 0.028, 0.020), smoothstep(0.945, 0.965, r) * 0.85);
  let high = 0.0010 * cloudy(q * 5.0 + 60.0);
  return Raw(c, mix(mix(0.44, 0.32, grain), 0.16, pool), high, 1.0);
}
