#!/bin/sh
# Builds the programs the emulator and gate core tests run, into bin/ and
# doom/bin/. Each C program also runs natively, and its output is what the
# tests expect.
# Needs clang and lld 21 with the RISC-V target, and a host C compiler.
set -eu
cd "$(dirname "$0")"
PATH="/usr/lib/llvm-21/bin:/opt/homebrew/opt/llvm/bin:$PATH"

target="--target=riscv32-unknown-elf -march=rv32i -mabi=ilp32"
flags="$target -mno-relax -nostdlib -nostdlibinc -ffreestanding -fno-pic"
link="-fuse-ld=lld -Wl,-T,runtime/link.ld -Wl,--gc-sections -Wl,--build-id=none"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# An estimate that's too big would hang a division, so the check has a limit.
cc -O2 -Wall -Werror check/arith.c -o "$tmp/arith"
timeout 120 "$tmp/arith"

rm -rf bin doom/bin
mkdir -p bin/rv32ui bin/c bin/zmmul bin/screen doom/bin

for source in riscv-tests/rv32ui/*.S; do
  name=$(basename "$source" .S)
  clang $flags -I env -I riscv-tests/macros/scalar $link \
    "$source" -o "$tmp/$name.elf"
  llvm-objcopy -O binary "$tmp/$name.elf" "bin/rv32ui/$name.bin"
done

runtime="runtime/start.S runtime/ctype.c runtime/string.c runtime/stdio.c runtime/stdlib.c runtime/arith.c runtime/devices.c"

# Compiles a program with the runtime for an -march, failing if it uses an
# instruction outside it.
compile() {
  source=$1
  folder=$2
  march=${3:-rv32i}
  outside=${4:-mul|div|rem|csr}
  name=$(basename "$source" .c)
  clang $flags -march=$march -O2 -Wall -Wextra -Werror -fno-builtin \
    -ffunction-sections -fdata-sections -I runtime/include $link $runtime \
    "$source" -o "$tmp/$name.elf"
  llvm-objcopy -O binary "$tmp/$name.elf" "bin/$folder/$name.bin"
  llvm-objdump -d --no-show-raw-insn "$tmp/$name.elf" > "$tmp/$name.s"
  if grep -qE "^ +[0-9a-f]+:[[:space:]]+($outside)" "$tmp/$name.s"; then
    echo "$name uses instructions outside $march" >&2
    exit 1
  fi
}

for source in c/*.c; do
  compile "$source" c
  compile "$source" zmmul rv32i_zmmul "div|rem|csr"
  cc -O2 -Wall -Werror "$source" -o "$tmp/$name"
  "$tmp/$name" > "bin/c/$name.txt"
done

# Programs that use the screen, keys or timer can't run natively.
for source in screen/*.c; do
  compile "$source" screen
done

# Doom is doomgeneric with doomgeneric.patch, built with multiply but no
# divide. The runtime keeps -fno-builtin so memcpy can't become a call to
# itself.
mkdir -p "$tmp/doom"
cp doom/doomgeneric/*.c doom/doomgeneric/*.h "$tmp/doom"
patch -s -d "$tmp/doom" -p1 < doom/doomgeneric.patch
doom="--target=riscv32-unknown-elf -march=rv32i_zmmul -mabi=ilp32 -mno-relax
  -nostdlib -nostdlibinc -ffreestanding -fno-pic -O2 -ffunction-sections
  -fdata-sections -I runtime/include -ffile-prefix-map=$tmp/doom=doom"
for source in $runtime; do
  clang $doom -fno-builtin -Wall -Wextra -Werror -c "$source" \
    -o "$tmp/doom/runtime-$(basename "$source").o"
done
for source in "$tmp"/doom/*.c doom/doom.c; do
  clang $doom -w -DCMAP256 -DDOOMGENERIC_RESX=320 -DDOOMGENERIC_RESY=200 \
    -I "$tmp/doom" -c "$source" -o "$tmp/doom/$(basename "$source").o"
done
clang $doom -fuse-ld=lld -Wl,-T,doom/link.ld -Wl,--gc-sections \
  -Wl,--build-id=none "$tmp"/doom/*.o -o "$tmp/doom.elf"
llvm-objcopy -O binary "$tmp/doom.elf" doom/bin/doom.bin
llvm-objdump -d --no-show-raw-insn "$tmp/doom.elf" > "$tmp/doom.s"
if grep -qE '^ +[0-9a-f]+:[[:space:]]+(div|rem|csr)' "$tmp/doom.s"; then
  echo "doom uses instructions outside rv32i_zmmul" >&2
  exit 1
fi
llvm-nm -n "$tmp/doom.elf" > doom/bin/doom.sym
