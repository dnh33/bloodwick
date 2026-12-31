// Marks on a figure (kit.BodyMark): they lie on the body as it was made, at rest, so they go along with the skin wherever its joints carry it,
// bend where it bends, and never fall on what an arm passes by. Each corner says where it is at rest, and each pixel looks through the marks of its
// own body, few as they are. Only in the shader that lights figures while one of them has marks (wounded_text in wounds.blood). Behind on_body.wgsl.
// After a change: node kit/plain/make-shader.mjs

// Where a corner is on the resting body, metres, and which way is out there. `first`: where the resting joints of this part begin, in rows.
fn at_rest(first: u32, joints: vec4u, weights: vec4f, corner: vec3f, normal: vec3f, size: f32) -> mat2x3f {
  var r = FigureRows(vec4f(0.0), vec4f(0.0), vec4f(0.0));
  for (var k = 0u; k < 4u; k++) {
    let at = first + joints[k] * 3u;
    r.a += figure_looks[at] * weights[k];
    r.b += figure_looks[at + 1u] * weights[k];
    r.c += figure_looks[at + 2u] * weights[k];
  }
  return mat2x3f(figure_place(r, corner) * size, figure_normal(r, normal));
}
// The marks of one figure at this place of it. `rest.w`: which figure it is.
fn wounds_at(rest: vec4f, out_there: vec3f, spot: f32) -> OnBody {
  let own = figure_looks[u32(rest.w + 0.5) * 3u + 2u];
  return marks_on(u32(own.x), u32(own.y), rest.xyz, out_there, spot);
}
