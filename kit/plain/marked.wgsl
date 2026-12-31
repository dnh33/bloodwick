// What thing.wgsl reads of the marks (marks.wgsl), whose picture stands in the place of `sky_seen`: colour and how much it covers in the first half;
// how rough, how high in millimetres, and the sky in the second. Each number is already as much as it covers. Only in the shaders that light a
// picture with marks (with_marks in marks.blood). After a change: node kit/plain/make-shader.mjs

fn marks_beside(at: vec2f) -> vec2i { return vec2i(at) + select(vec2i(0, i32(frame.size.y)), vec2i(i32(frame.size.x), 0), frame.size.x < frame.size.y); }
