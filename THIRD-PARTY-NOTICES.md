# Third-party notices

Parts of ORC BLOOD are taken over from works by others and written anew in Blood. They keep the licence of the original: our own "MIT or Apache 2.0" doesn't cover them. This file goes with every copy of them, also inside a finished game. Whoever adds such a part adds it here in the same commit.

| Taken over from | Where | Licence |
|---|---|---|
| libm 0.2.16 (from musl and FreeBSD msun) | only in the git history of `packages/basis/trig.blood`, `packages/basis/trig_consts.blood` | MIT, with the Sun Microsystems notices below |
| FreeBSD msun, 64-bit sine and arccosine (Sun Microsystems) | `packages/model/math.blood`, and the git history of `packages/basis/trig.blood` (`sin_f64`) | Sun's permissive notice |
| Godot 4.7.2: clip import, sampling, mixing, cross-fades and key thinning | `packages/model/clips.blood`, `packages/model/pose.blood`, `packages/model/player.blood`, `packages/model/math.blood` | MIT |
| xxhash-rust 0.8.21 (XXH3 by Yann Collet) | only in the git history of `packages/basis/xxh3.blood`, `packages/basis/xxh3_secret.blood` | BSL-1.0 |
| PBR Neutral tone mapper (Khronos Group, ToneMapping), rewritten with other names | `kit/plain/tone.wgsl` | Apache-2.0, its text is in `LICENSE-APACHE` |
| ORC BLOOD 0.10.0 at commit `200274c`: the order in which files are asked for, and its tests | `kit/plain/order.blood`, `kit/plain/order_tests.blood`, the made-up model in `kit/plain/ready_tests.blood` | MIT or Apache-2.0, as all of this |
| Barlow Semi Condensed SemiBold, a font | `cli/web/letters.ttf` | SIL Open Font License 1.1 |
| Hash without Sine by David Hoskins | only in the git history of `kit/plain/sky.wgsl` | MIT |
| Blood 0.0.23 (`blood guide effects`, earlier example in git history) | `docs/blood.md` | MIT |
| AgX by Troy Sobotka, in Benjamin Wrensch's "Minimal AgX Implementation" (three.js uses the same curve) | `agx` in `kit/plain/develop.wgsl` | MIT |
| AMD FidelityFX CAS (contrast adaptive sharpening), in a short form | `fs` in `kit/plain/print.wgsl` | MIT |
| MJP (TheRealMJP): Catmull-Rom weights for reading a picture with a few looks | `old_at` in `kit/plain/settle.wgsl` | MIT |
| Brian Karis, "Physically Based Shading on Mobile": how much a surface mirrors of what is all around | `mirror_share` in `kit/plain/thing.wgsl` | free to use, no attribution asked |
| Sander, Nehab and Barczak, "Fast triangle reordering for vertex locality and reduced overdraw" (2007): the method as the paper tells it, no code of theirs | `kit/plain/meshes.blood` | our own code, MIT or Apache-2.0 |
| Bloodshot at commit `90a73d9`: distances to simple shapes, points strewn in cells and broken faces, written anew in Python and as a shader | `smax` to `flakes` in `cli/maker/kit.py`, the fine details in `cli/maker/surf.js`. It never gets into a game | MIT |
| Human Base Meshes 1.4.1 (Blender Studio), the realistic man and woman, sculpted by Dan Ulrich | the bodies in `cli/maker/form.glb` | CC0-1.0 |
| MHR, the Momentum Human Rig (Meta Platforms, Inc. and affiliates): where joints are, how much each moves the skin, and shapes of heads | the joints, weights and shapes in `cli/maker/form.glb` | Apache-2.0, its text is in `LICENSE-APACHE` |

Not in this repo, but inside every game: Blood's standard library and its package `image` (MIT, Anomaly; the notices come with the compiler). The compiler fetches `image`, and `package.lock` pins it.

Not in this repo and in no game: what `orc make` fetches from its makers at its first run and only uses, each with its own licence: Pyodide, NumPy, Manifold, meshoptimizer and three.js. `cli/lib/maker.mjs` names the versions.

## libm

```text
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

The crate's own notes on its copyright holders:

```text
This Rust library contains the following copyrights:

    Copyright (c) 2018 Jorge Aparicio

Portions of this software are derived from third-party works licensed under
terms compatible with the above MIT license:

* musl libc https://www.musl-libc.org/. This library contains the following
  copyright:

      Copyright © 2005-2020 Rich Felker, et al.

* The CORE-MATH project https://core-math.gitlabpages.inria.fr/. CORE-MATH
  routines are available under the MIT license on a per-file basis.

The musl libc COPYRIGHT file also includes the following notice relevant to
math portions of the library:

------------------------------------------------------------------------------
Much of the math library code (src/math/* and src/complex/*) is
Copyright © 1993,2004 Sun Microsystems or
Copyright © 2003-2011 David Schultz or
Copyright © 2003-2009 Steven G. Kargl or
Copyright © 2003-2009 Bruce D. Evans or
Copyright © 2008 Stephen L. Moshier or
Copyright © 2017-2018 Arm Limited
and labelled as such in comments in the individual source files. All
have been licensed under extremely permissive terms.
------------------------------------------------------------------------------

Copyright notices are retained in src/* files where relevant.
```

The functions ported to `packages/basis/trig.blood` also carry these notices, which must be preserved:

For `sinf` (FreeBSD /usr/src/lib/msun/src/s_sinf.c), `cosf` (FreeBSD /usr/src/lib/msun/src/s_cosf.c), `tanf` (FreeBSD /usr/src/lib/msun/src/s_tanf.c), `k_sinf` (FreeBSD /usr/src/lib/msun/src/k_sinf.c):

```text
/*
 * Conversion to float by Ian Lance Taylor, Cygnus Support, ian@cygnus.com.
 * Optimized by Bruce D. Evans.
 */
/*
 * ====================================================
 * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
 *
 * Developed at SunPro, a Sun Microsystems, Inc. business.
 * Permission to use, copy, modify, and distribute this
 * software is freely granted, provided that this notice
 * is preserved.
 * ====================================================
 */
```

For `atanf` (FreeBSD /usr/src/lib/msun/src/s_atanf.c):

```text
/*
 * Conversion to float by Ian Lance Taylor, Cygnus Support, ian@cygnus.com.
 */
/*
 * ====================================================
 * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
 *
 * Developed at SunPro, a Sun Microsystems, Inc. business.
 * Permission to use, copy, modify, and distribute this
 * software is freely granted, provided that this notice
 * is preserved.
 * ====================================================
 */
```

For `rem_pio2f` (FreeBSD /usr/src/lib/msun/src/e_rem_pio2f.c), `k_cosf` (FreeBSD /usr/src/lib/msun/src/k_cosf.c):

```text
/*
 * Conversion to float by Ian Lance Taylor, Cygnus Support, ian@cygnus.com.
 * Debugged and optimized by Bruce D. Evans.
 */
/*
 * ====================================================
 * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
 *
 * Developed at SunPro, a Sun Microsystems, Inc. business.
 * Permission to use, copy, modify, and distribute this
 * software is freely granted, provided that this notice
 * is preserved.
 * ====================================================
 */
```

For `k_tanf` (FreeBSD /usr/src/lib/msun/src/k_tan.c):

```text
/*
 * ====================================================
 * Copyright 2004 Sun Microsystems, Inc.  All Rights Reserved.
 *
 * Permission to use, copy, modify, and distribute this
 * software is freely granted, provided that this notice
 * is preserved.
 * ====================================================
 */
```

## FreeBSD msun, 64-bit sine and arccosine

```text
Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.

Developed at SunSoft, a Sun Microsystems, Inc. business.
Permission to use, copy, modify, and distribute this
software is freely granted, provided that this notice
is preserved.
```

## Godot

```text
Copyright (c) 2014-present Godot Engine contributors (see AUTHORS.md).
Copyright (c) 2007-2014 Juan Linietsky, Ariel Manzur.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## xxhash-rust

Copyright of the Rust crate: Douman (DoumanAsh). XXH3 and xxHash: Copyright Yann Collet.

```text
Boost Software License - Version 1.0 - August 17th, 2003

Permission is hereby granted, free of charge, to any person or organization
obtaining a copy of the software and accompanying documentation covered by
this license (the "Software") to use, reproduce, display, distribute,
execute, and transmit the Software, and to prepare derivative works of the
Software, and to permit third-parties to whom the Software is furnished to
do so, all subject to the following:

The copyright notices in the Software and this entire statement, including
the above license grant, this restriction and the following disclaimer,
must be included in all copies of the Software, in whole or in part, and
all derivative works of the Software, unless such copies or derivative
works are solely in the form of machine-executable object code generated by
a source language processor.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE, TITLE AND NON-INFRINGEMENT. IN NO EVENT
SHALL THE COPYRIGHT HOLDERS OR ANYONE DISTRIBUTING THE SOFTWARE BE LIABLE
FOR ANY DAMAGES OR OTHER LIABILITY, WHETHER IN CONTRACT, TORT OR OTHERWISE,
ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
DEALINGS IN THE SOFTWARE.
```

## Blood

```text
MIT License

Copyright (c) 2026 Anomaly

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Hash without Sine

By David Hoskins, MIT. It made the stars of the small picture: `chance` in `kit/plain/sky.wgsl`, and its copy in `kit/plain/shader.blood`, up to commit 890382c. Later versions have a function of our own; the notice stays because the old one is in the history.

```text
MIT License

Copyright (c) 2014 David Hoskins

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Barlow

The letters of the words on top of the picture: `cli/web/letters.ttf`, which is BarlowSemiCondensed-SemiBold.ttf, unchanged. It stays under the SIL Open Font License and goes along with every published game.

```text
Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

## AgX

The view transform AgX is Troy Sobotka's (https://github.com/sobotka/AgX). `agx` in `kit/plain/develop.wgsl`, and its copy in `kit/plain/shader.blood`, take the matrices and the curve from Benjamin Wrensch's "Minimal AgX Implementation" (https://iolite-engine.com/blog_posts/minimal_agx_implementation).

```text
MIT License

Copyright (c) 2024 Missing Deadlines (Benjamin Wrensch)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## AMD FidelityFX CAS

The sharpening in `kit/plain/print.wgsl`, and in its copy in `kit/plain/shader.blood`, follows the CAS of AMD (https://github.com/GPUOpen-Effects/FidelityFX-CAS), written anew and shorter.

```text
Copyright (c) 2017-2019 Advanced Micro Devices, Inc. All rights reserved.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Catmull-Rom weights

The four weights in `old_at` of `kit/plain/settle.wgsl`, and of its copy in `kit/plain/shader.blood`, are those of MJP's gist "Tex2DCatmullRom" (https://gist.github.com/TheRealMJP/c83b8c0f46b63f3a88a5986f4fa982b1).

```text
MIT License

Copyright (c) 2019 MJP

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## A mirror's share of the surroundings

`mirror_share` in `kit/plain/thing.wgsl`, and its copy in `kit/plain/shader.blood`, is the short form that Brian Karis gives in "Physically Based Shading on Mobile" (https://www.unrealengine.com/en-US/blog/physically-based-shading-on-mobile), for Unreal Engine 4. The post says:

> Epic Games, Inc. gives you permission to use, copy, modify, and distribute the code samples in this article as you see fit with no attribution required.

## Bloodshot

```text
MIT License

Copyright (c) 2026 Anomaly

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Sound recordings in The Grey Hunt

`docs/examples/grey-hunt/assets/gun.wav` is made of the Free Firearm Sound Library by Still North Media (Ben Jaszczak, Brian Nelson, Kevin Heras, Matthew Nanney), its boom and roar of two shots recorded by cedarstudios and AnthonyChan0 on Freesound, and the touch of its empty shell on the floor of one by beansqueso31. `docs/examples/grey-hunt/assets/creature.wav`, `docs/examples/grey-hunt/assets/self.wav`, `docs/examples/grey-hunt/assets/tone.mp3` and `docs/examples/grey-hunt/assets/panic.mp3` are made of recordings of Freesound, and `docs/examples/grey-hunt/CREDITS.md` names each with who made it. All of them were given to everybody under CC0 1.0 Universal (https://creativecommons.org/publicdomain/zero/1.0/), which asks for no notice; this one says whom we thank.

## Human Base Meshes and MHR

`cli/maker/form.glb` is what `human()` in `orc make` begins with. A game never holds this file, only the figures made out of it, and those hold changed parts of both works.

**Human Base Meshes 1.4.1**, "Body Male - Realistic" and "Body Female - Realistic", by Blender Studio, sculpted by Dan Ulrich, are given to everyone under CC0 1.0 (<https://creativecommons.org/publicdomain/zero/1.0/>). Changed here: the first step of refinement only, turned and put on the ground, both faces made into others, the numbers rounded, and masks added for hair, brows, beard, lips and nails.

**MHR** (<https://github.com/facebookresearch/MHR>), Copyright (c) Meta Platforms, Inc. and affiliates, is licensed under the Apache License, Version 2.0. You may not use it except in compliance with the License, whose text is in `LICENSE-APACHE`. Unless required by applicable law or agreed to in writing, it is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. Changed here, by the makers of Bloodwick: no form of a body was taken. The joints were fitted to the two bodies above, renamed and fewer; the weights were carried over to those bodies, spread wider under the arms, and eyelids were added; twelve shapes of heads were carried over, made coarser and rounded.
