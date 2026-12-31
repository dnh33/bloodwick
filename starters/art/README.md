# Remaking the models and the music

For models of your own game read [docs/looks.md](../../docs/looks.md): `sculpt.mjs`, `surfaces.mjs`, `jpeg.mjs` and the example `milestone.mjs` lie in every game as `engine/art/`.

The games use the finished files in their own `assets/` folders. Only whoever changes them needs what is described here.

## Music
Node and ffmpeg: `node starters/art/music.mjs`, or with `slipstream` or `sun-court` behind it. Notes, instruments and the
room around them are numbers in that one file. If a piece gets longer or shorter, `.loop_part` in the game's `about` needs
the new length, which the script prints.

## Sun Court
Needs nothing but Node: `node starters/art/courier.mjs` and `node starters/art/court.mjs`, or with names behind it
for only some of the models (`court.mjs terrace pad`). Together they take about 15 seconds. The shapes are formulas in
metres; `sculpt.mjs` makes triangles of them, works out how much of the sky each place sees, and bakes the courier's fur,
wool and leather into pictures (`jpeg.mjs` writes them). Stone, tiles, sand, wood and brass are large, so they have colours in
their corners and a surface that repeats over them (`surfaces.mjs`).

## Slipstream

Use a separate checkout of [Bloodshot](https://github.com/anomalyco/bloodshot) at
`ee299a0ba59cfd6c7579005c0f724c6f5e64d5a6` with its packages installed and Blood 0.0.23.
Copy `forge.blood` into `src/examples/studies/foundry/` there. In that checkout run
`blood build bloodshot.forge.main -o target/forge`. Only geometry and GLB export run on the CPU.

From this repository run `node starters/art/space.mjs "$BLOODSHOT/target/forge"` with
`BLOODSHOT` set to the other checkout. This overwrites the matching models.

Then lay the surfaces on those that have no pictures of their own for them:

```sh
node starters/art/surfaces.mjs starters/space/assets/kestrel.glb kestrel_0=hull kestrel_3=steel kestrel_7=brass
node starters/art/surfaces.mjs starters/space/assets/lock.glb lock_0=hull lock_1=steel lock_2=brass lock_4=hull
node starters/art/surfaces.mjs starters/space/assets/cinder.glb cinder_0=grit
```

The gas giant stays smooth, for it is far away, and says so in its file (`orc model giant.glb --plain "why"`).

For a byte-for-byte rebuild put `cjpeg` from libjpeg-turbo 3.2.1 on the path.
Only the model baker uses it. The reference Linux x86-64 build uses these SHA-256 hashes.

| File | SHA-256 |
| --- | --- |
| `cjpeg` | `b98b51e7c59ad1c10bbaaa1df7e2202f8ebcf7ebe426778b8a52fde2647fe409` |
| `libjpeg.so.8` | `48fc7b690f980fc7c3401d6e532b8c80f25f6b7cf688997ab471e110a09f49ef` |

The baker keeps the original texture sizes. It uses full chroma (4:4:4), the integer
DCT and optimized Huffman tables. It keeps PNG wherever that is smaller.

| Model | Colour quality | Normal | Packed surface |
| --- | --- | --- | --- |
| Kestrel and gate frame | 91 | PNG | PNG |
| Gas giant and rings | 88 | — | — |
| Shale | 88 | 94 | 88 |
| Breccia and Slate | 94 | 94 | 88 |
| Flint, Basalt and Schist | PNG | 94 | 88 |

The planet's faint atmospheric glow stays lossless to avoid bands on the night side.

The recipes give dimensions in metres. The three angles are pitch, yaw and roll in radians,
applied in that order. Each finish is an sRGB hex colour followed by roughness, metallic
and emission. Parts sharing a finish share a mesh. The builder passes these numbers to
Bloodshot in a temporary binary file, removes identity matrices and can add linear vertex
colours. It embeds no external artwork.

Slipstream uses Node 22.2 or newer for the PNG checksums. The panels in `panels.mjs` are
separate high-resolution Bloodshot models in texel units. `relief.mjs` samples their front
faces and bakes the colour, OpenGL normal and packed surface maps into the game models.
The red channel holds occlusion, green holds roughness and blue holds metallic. The game
never loads the high-resolution meshes.

For the near rock, `shale.mjs` takes two samples of the same radial surface. An 80 by 48
grid carries the silhouette and large fractures. A 768 by 768 bake carries the small
chips, dust and ore. Bloodshot repeats the last meridian so that the texture wraps.

The gas giant has fixed lighting. The planet and rings cast shadows on each other in
`giant.mjs`, baked for a sun at (0.96, 0.53, -0.16) and an axial tilt of 0.40 radians
around X followed by 0.29 around Z. Rebuild the maps if the light or tilt changes.

The belt uses six sculpts. Reserve Shale and Breccia for the closest passes,
Slate and Flint for the middle distance, Basalt and Schist for the far belt
(480 and 396 triangles). Cinder is a 20-triangle fragment for particle fields.
