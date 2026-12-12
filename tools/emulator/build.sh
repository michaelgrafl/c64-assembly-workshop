#!/bin/sh
# Builds src/emulator/c64.wasm from the vendored floooh/chips headers and c64wasm.c.
# Needs only clang (with the wasm32 target) and wasm-ld (lld). No Emscripten, no libc:
# tools/emulator/libc/ is a tiny freestanding shim.
#
# Usage: sh tools/emulator/build.sh        (from anywhere)
# Env:   CC=clang  WASM_LD=wasm-ld  (override if they live elsewhere)
set -eu
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
out="$root/src/emulator/c64.wasm"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
CC=${CC:-clang}
WASM_LD=${WASM_LD:-wasm-ld}

cflags="--target=wasm32 -std=c11 -O2 -ffreestanding -nostdlib -fno-builtin \
  -mbulk-memory -mnontrapping-fptoint -msign-ext -mmutable-globals \
  -fno-exceptions -fvisibility=hidden -DNDEBUG \
  -isystem $here/libc -I $here/vendor/chips -Wall -Wno-unused-function"

$CC $cflags -c "$here/libc/libc.c" -o "$tmp/libc.o"
$CC $cflags -c "$here/c64wasm.c" -o "$tmp/c64wasm.o"
$WASM_LD --no-entry --strip-all --gc-sections \
  --initial-memory=4194304 --max-memory=4194304 --stack-first -z stack-size=65536 \
  --export-memory "$tmp/c64wasm.o" "$tmp/libc.o" -o "$out"
echo "wrote $out ($(wc -c < "$out") bytes)"
