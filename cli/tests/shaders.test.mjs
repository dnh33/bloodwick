// What `orc check` says about shader maths that cards answer differently, and that the engine's own shaders have none of it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { shaky } from '../lib/shaders.mjs';
import { game } from './kit.mjs';

const said = (body, before = '') => shaky(`${before}fn f(x: f32, n: vec3f, v: vec3f) -> f32 {\n${body}\n}`).map((s) => `${s.line} ${/^\w+/.exec(s.what)[0]}`);

test('edges the wrong way round, plainly written, by a sign, or behind a name', () => {
  assert.deepEqual(said('return smoothstep(1.15, .35, x);'), ['2 smoothstep']);
  assert.deepEqual(said('return smoothstep(0.03, -0.03, x);'), ['2 smoothstep']);
  assert.deepEqual(said('return smoothstep(0.5, 0.5, x);'), ['2 smoothstep']);
  assert.deepEqual(said('let far = 2.0;\nreturn smoothstep(far * 1.5, far, x);'), ['3 smoothstep']);
  assert.deepEqual(said('return smoothstep(FAR, 1.0, x);', 'const FAR = 4.0;\n'), ['3 smoothstep']);
  assert.match(shaky('fn f(x: f32) -> f32 { return smoothstep(0.44, 0.34, x); }')[0].fix, /1\.0 - smoothstep\(0\.34, 0\.44, x\)/);
});

test('a power, a root or an angle of what rounding can push over the end', () => {
  assert.deepEqual(said('return pow(1.0 - abs(dot(n, v)), 5.0);'), ['2 pow']);
  assert.deepEqual(said('return sqrt(1.0 - dot(n, v) * dot(n, v));'), ['2 sqrt']);
  assert.deepEqual(said('let c = sin(x);\nreturn sqrt(c);'), ['3 sqrt']);
  assert.deepEqual(said('return acos(dot(n, v));'), ['2 acos']);
});

test('what is right, or can\'t be told from the text, is left alone', () => {
  for (const fine of [
    'return 1.0 - smoothstep(0.35, 1.15, x);', 'return smoothstep(x, 0.0, 1.0);', 'return pow(x, 2.0);', 'return pow(max(1.0 - x, 0.0), 5.0);',
    'return pow(clamp(1.0 - dot(n, v), 0.0, 1.0), 5.0);', 'return pow(saturate(dot(n, v)), 2.0);', 'return sqrt(x * x + 1.0);', 'return acos(clamp(dot(n, v), -1.0, 1.0));', 'return sqrt(dot(v, v)) + pow(dot(n - v, n - v), 0.5) + log(dot( v.xz, v.xz ));',
    'let k = clamp(x, 0.0, 1.0);\nreturn sqrt(1.0 - k);', 'var far = 4.0;\nfar = 0.0;\nreturn smoothstep(far, 1.0, x);', '// smoothstep(1.0, 0.0, x)\nreturn 0.0;', 'return min(x, 1.0) + sqrt(min(x, 1.0));',
  ]) assert.deepEqual(said(fine), [], fine);
  assert.deepEqual(said('return smoothstep(x, 1.0, 0.5);', 'const x = 4.0;\n'), [], 'a parameter hides a constant of its name');
});

test('a loop that comes after a discard, by itself or through what is called', () => {
  const late = (text) => shaky(text).map((s) => `${s.line} ${s.what.slice(0, 22)}`), loop = 'fn sum(x: f32) -> f32 { var s = 0.0; for (var i = 0; i < 4; i++) { s += x; } return s; }\n', main = (body, name = 'fs') => `@fragment fn ${name}(p: P) -> @location(0) vec4f { ${body} }`;
  assert.deepEqual(late(main('if (p.x < 0.0) { discard; }\nfor (var i = 0; i < 4; i++) { }\nreturn p.c;')), ['2 a loop after `discard`']);
  assert.deepEqual(late(main('var i = 0; if (p.x < 0.0) { discard; }\nwhile i < 4 { i++; }\nreturn p.c;')), ['2 a loop after `discard`']);
  assert.deepEqual(late(loop + main('if (p.x < 0.0) { discard; }\nreturn vec4f(sum(p.x));')), ['3 a loop after `discard`']);
  assert.deepEqual(late(`${loop}fn cut(x: f32) { if (x < 0.0) { discard; } }\n${main('cut(p.x);\nlet a = sum(p.x); return vec4f(a);')}`), ['4 a loop after `discard`']);
  for (const fine of [
    loop + main('let a = sum(p.x); if (p.x < 0.0) { discard; } return vec4f(a);'), loop + main('if (p.x < 0.0) { discard; } return p.c;'),
    `${loop}fn seen(p: P) -> vec4f { return vec4f(sum(p.x)); }\n${main('let c = seen(p); if (p.x < 0.0) { discard; } return c;')}`, `${main('if (p.x < 0.0) { discard; } return p.c;')}\n${main('for (var i = 0; i < 4; i++) { } return p.c;', 'other')}`,
  ]) assert.deepEqual(late(fine), [], fine);
});

test('the engine\'s own shaders have none of it', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url)), found = [];
  for (const folder of ['kit', 'packages', 'starters']) for (const f of fs.readdirSync(path.join(root, folder), { recursive: true }).filter((n) => n.endsWith('.wgsl')))
    for (const s of shaky(fs.readFileSync(path.join(root, folder, f), 'utf8'))) found.push(`${folder}/${f}:${s.line} ${s.what}`);
  assert.deepEqual(found, []);
});
