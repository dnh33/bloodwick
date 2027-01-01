// The picture and the depth as they are before what one looks through is drawn, for `behind` (behind.wgsl). By itself. After a change:
// node kit/plain/make-shader.mjs

@group(0) @binding(0) var depth_picture: texture_depth_2d;
@group(0) @binding(1) var light_picture: texture_2d<f32>;

struct Copied { @location(0) color: vec4f, @builtin(frag_depth) depth: f32 }

@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0, 0.0, 1.0);
}
@fragment fn fs(@builtin(position) at: vec4f) -> Copied {
  // it is added to black, and leaves the alpha as it is: there stands where the clear things end (clear.blood)
  return Copied(vec4f(textureLoad(light_picture, vec2i(at.xy), 0).rgb, 0.0), textureLoad(depth_picture, vec2i(at.xy), 0));
}
