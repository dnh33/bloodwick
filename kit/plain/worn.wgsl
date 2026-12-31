// Marks that a thing wears (kit.Worn): they lie on it as it was made, before its joints and poses move it, and `within` says that place to every pixel.
// Only in the shaders that light things with such marks (with_worn in worn.blood). Behind on_body.wgsl. After a change: node kit/plain/make-shader.mjs

// First for each thing, in the order of their buffer, where its marks begin, 16 times, and how many there are; behind that the marks.
@group(0) @binding(2) var<storage, read> body_marks: array<vec4f>;

fn worn_by(thing: u32) -> f32 { return body_marks[thing >> 2u][thing & 3u]; }
// What it wears here, on top of the marks of the room: `mark` and `on_marks` as they were read from their picture.
fn worn_at(own: f32, within: vec3f, place: vec3f, out_: vec3f) -> OnBody {
  let which = u32(own + 0.5);
  let x = dpdx(within);
  let y = dpdy(within);
  // the way out as it was made, out of the triangle itself: joints and poses have turned the normal, and nothing says how much
  let flat_ = cross(x, y);
  let side = sign(dot(cross(dpdx(place), dpdy(place)), out_));
  return marks_on(which >> 4u, which & 15u, within, flat_ * side / max(length(flat_), 1e-20), max(length(x), length(y)));
}
