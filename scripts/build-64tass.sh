#!/bin/sh
# Builds 64tass from its official source release into .toolchain/64tass/ (gitignored), so the
# assembler cross-check (src/assembler/tass64.test.ts) can run without a system package.
# Needs: curl, unzip, a C compiler (cc) and make.
#
#   sh scripts/build-64tass.sh        # → .toolchain/64tass/bin/64tass
set -eu

VERSION=1.60.3243
URL="https://downloads.sourceforge.net/project/tass64/source/64tass-$VERSION-src.zip"
# SHA-256 of the zip as downloaded on 2026-12-12 (project page: https://sourceforge.net/projects/tass64/).
SHA256=9d83be3d23a2c55e085b7c7a7856c2f96080447ea120a6a8c21a217ed76427f0

ROOT=$(cd "$(dirname "$0")/.." && pwd)
DEST="$ROOT/.toolchain/64tass"
BIN="$DEST/bin/64tass"

if [ -x "$BIN" ] && "$BIN" --version 2>/dev/null | grep -q "$VERSION"; then
  echo "64tass $VERSION already built: $BIN"
  exit 0
fi

WORK="$DEST/build"
rm -rf "$WORK"
mkdir -p "$WORK" "$DEST/bin"

echo "Downloading $URL"
curl -fsSL -o "$WORK/src.zip" "$URL"
echo "$SHA256  $WORK/src.zip" | sha256sum -c -

unzip -q "$WORK/src.zip" -d "$WORK"
make -C "$WORK/64tass-$VERSION-src" -j4 >/dev/null
cp "$WORK/64tass-$VERSION-src/64tass" "$BIN"
rm -rf "$WORK"

"$BIN" --version
echo "Built $BIN"
