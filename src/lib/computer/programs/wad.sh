#!/bin/sh
# Downloads Freedoom's first episode for Doom, checks it, and puts the WAD in
# public/computer/doom gzipped, where the page and the tests read it. The
# result is checked in, so this only needs running to change the version.
set -eu
cd "$(dirname "$0")/../../../.."
version=0.13.0
sha256=3f9b264f3e3ce503b4fb7f6bdcb1f419d93c7b546f4df3e874dd878db9688f59
url="https://github.com/freedoom/freedoom/releases/download/v$version/freedoom-$version.zip"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

curl -fsSL "$url" -o "$tmp/freedoom.zip"
echo "$sha256  $tmp/freedoom.zip" | sha256sum -c --quiet
mkdir -p public/computer/doom
unzip -p "$tmp/freedoom.zip" "freedoom-$version/freedoom1.wad" \
  > "$tmp/freedoom1.wad"
gzip -9 -n -c "$tmp/freedoom1.wad" > public/computer/doom/freedoom1.wad.gz
unzip -p "$tmp/freedoom.zip" "freedoom-$version/COPYING.txt" \
  > public/computer/doom/FREEDOOM-LICENSE.txt
