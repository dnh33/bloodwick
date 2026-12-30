#!/usr/bin/env bash
# Puts the example together as the folder of a game (cli/CONTRACT.md) in build/striders, and builds it for the browser.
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
to=build/striders
rm -rf "$to"
mkdir -p "$to/engine/kit" "$to/engine/figure"
cp -r figure/example/game figure/example/plays "$to/"
# without their own folders: those are packages and examples
cp kit/*.blood "$to/engine/kit/"
cp figure/*.blood "$to/engine/figure/"
cp -r packages/render packages/model packages/sun "$to/engine/"
rm "$to"/engine/*/*_tests.blood
cat >"$to/workspace.blood" <<'W'
Workspace {
    toolchain: "0.0.26"
    members: ["game", "engine/*"]
}
W
cd "$to"
BLOOD_CPU=-mno-simd128 "$blood" build game --release --emit cdylib --target wasm32-unknown-unknown -o game.wasm
echo "Built $to/game.wasm, $(wc -c <game.wasm) bytes"
