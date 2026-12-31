// Behind frame.wgsl and the sun's functions. After a change: node kit/plain/make-shader.mjs

// Whether a map of the sun's shadows holds this place. Beyond the last one `sun_shadow_by` says all is lit, which would fill a closed nave with sun.
fn sun_known(rel: vec3f) -> bool {
  let count = u32(sun.maps.x);
  for (var c = 0u; c < count; c++) {
    let k = sun.cascades[c];
    let q = abs(vec2f(dot(rel, k.right.xyz) + k.right.w, dot(rel, k.up.xyz) + k.up.w));
    if (dot(rel, k.depth.xyz) + k.depth.w < 0.999 && max(q.x, q.y) < 0.87) { return true; }
  }
  return count == 0u;
}
