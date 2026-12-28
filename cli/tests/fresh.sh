#!/usr/bin/env bash
# orc on a computer that has nothing: a bare Debian with Node, without Rust, clang, a linker or a browser. It takes what is
# committed here, not what lies around. Needs podman and about 500 MB of downloads.
# Usage: cli/tests/fresh.sh
set -euo pipefail
root="$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)"
git -C "$root" archive HEAD | podman run --rm -i --cpus 4 --memory 6g docker.io/library/node:24-bookworm-slim bash -euc '
  mkdir /orc && tar -x -C /orc && cd /orc
  for c in rustc clang wasm-ld chromium ffmpeg git unzip; do if command -v $c; then echo "this image has $c, so it proves nothing"; exit 2; fi; done
  orc() { node /orc/cli/orc.mjs "$@"; }
  echo "== bare"; orc doctor >/tmp/bare.txt && exit 1 || test $? = 1; cat /tmp/bare.txt; grep -q "^WRONG  git: " /tmp/bare.txt
  # README names Git as needed, so it comes from the system before orc brings the rest.
  { apt-get update && apt-get install -y git; } >/tmp/git.log 2>&1 || { tail -20 /tmp/git.log; exit 1; }
  # What --install names for the browser needs root and the package lists: here it is run as it says.
  echo "== install"; orc doctor --install || {
    test $? = 1; fix="$(orc doctor --json | node -e "let s=\"\";process.stdin.on(\"data\",d=>s+=d).on(\"end\",()=>console.log(JSON.parse(s).problems[0].fix))")"
    echo "it says: $fix"; case "$fix" in "Run: sudo "*) eval "${fix#Run: sudo }" >/tmp/deps.log 2>&1 || { tail -20 /tmp/deps.log; exit 1; } ;; *) exit 1 ;; esac
  }
  echo "== after"; orc doctor
  if [ -f /orc/cli/tests/fresh-game.sh ]; then bash -euo pipefail /orc/cli/tests/fresh-game.sh; fi
'
