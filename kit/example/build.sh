#!/usr/bin/env bash
# Puts the example together as the folder of a game (cli/CONTRACT.md) in build/example, and builds it for the browser.
# The compiler and the linker are those of `orc doctor --install`; BLOOD names another compiler or a script around it,
# which then has to know its own linker.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
data="$HOME/.local/share" blood=blood exe=
case "$(uname -s)" in MINGW* | MSYS*) data="$(cygpath "${LOCALAPPDATA:-$HOME/AppData/Local}")" blood=bin/blood.exe exe=.exe ;; esac      # Git's bash on Windows
tools="${ORC_HOME:-${XDG_DATA_HOME:-$data}/orc-blood}"
if [ -z "${BLOOD:-}" ]; then
  BLOOD="$tools/blood-0.0.26/$blood"
  llvm=("$tools"/llvm-*/bin)
  [ -x "$BLOOD" ] && [ -x "${llvm[0]}/wasm-ld$exe" ] || { echo "build: there is no Blood 0.0.26 with its linker in $tools. Run: node cli/orc.mjs doctor --install" >&2; exit 1; }
  export BLOOD_WASM_LD="${llvm[0]}/wasm-ld$exe" BLOOD_CC="${llvm[0]}/clang$exe" BLOOD_TOOLCHAIN=local BLOOD_CALLS=off
  export BLOOD_HOME="$tools/blood-home" BLOOD_CACHE_DIR="$tools/cache/blood-0.0.26" BLOOD_PKG_CACHE="$tools/packages/blood-0.0.26"
  mkdir -p "$BLOOD_CACHE_DIR"
fi
blood="$(realpath "$BLOOD")"
node kit/plain/make-shader.mjs --check
to=build/example
rm -rf "$to"
mkdir -p "$to/engine"
cp -r kit/example/game kit/example/plays "$to/"
# without its own folders: they are packages and an example
mkdir "$to/engine/kit" && cp kit/*.blood "$to/engine/kit/"
cp -r kit/plain packages/render packages/model packages/texture packages/sun packages/lens "$to/engine/"
# what texture fetches: Blood's own package image
cp package.lock "$to/"
# without its own example and sample file
mkdir "$to/engine/figure" && cp figure/*.blood "$to/engine/figure/"
mkdir "$to/engine/echo" && cp echo/*.blood "$to/engine/echo/"
rm "$to"/engine/*/*_tests.blood
cat >"$to/workspace.blood" <<'W'
Workspace {
    toolchain: "0.0.26"
    members: ["game", "engine/*"]
}
W
cd "$to"
# once for a computer; after that it is there already
"$blood" pkg fetch --offline >/dev/null 2>&1 || "$blood" pkg fetch
BLOOD_CPU=-mno-simd128 "$blood" build game --release --emit cdylib --target wasm32-unknown-unknown -o game.wasm
echo "Built $to/game.wasm, $(wc -c <game.wasm) bytes"
