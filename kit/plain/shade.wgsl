// The shadow pass: only where the corners are. Behind frame.wgsl, bend.wgsl and the sun's CAST_WGSL. After a change: node kit/plain/make-shader.mjs

@vertex fn vs(@builtin(vertex_index) vertex: u32, @location(0) corner: vec3f, @location(1) normal: vec3f, @location(4) shine: vec4f, @location(5) x: vec4f, @location(6) y: vec4f, @location(7) z: vec4f,
  @location(10) much: vec4f, @location(11) more: vec4f, @location(12) how: vec4f) -> @builtin(position) vec4f {
  let c = vec4f(bent(vertex, corner, normal, much, more, how, max(-shine.r, 0.0)).place, 1.0);
  return shadow_place(vec3f(dot(x, c), dot(y, c), dot(z, c)));
}
