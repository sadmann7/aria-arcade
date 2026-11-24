#!/bin/sh
# Builds the programs the emulator and gate core tests run, into bin/. Each C
# program also runs natively, and its output is what the tests expect.
# Needs clang and lld 21 with the RISC-V target, and a host C compiler.
set -eu
cd "$(dirname "$0")"
PATH="/usr/lib/llvm-21/bin:/opt/homebrew/opt/llvm/bin:$PATH"

target="--target=riscv32-unknown-elf -march=rv32i -mabi=ilp32"
flags="$target -mno-relax -nostdlib -nostdlibinc -ffreestanding -fno-pic"
link="-fuse-ld=lld -Wl,-T,runtime/link.ld -Wl,--gc-sections -Wl,--build-id=none"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

rm -rf bin
mkdir -p bin/rv32ui bin/c bin/screen

for source in riscv-tests/rv32ui/*.S; do
  name=$(basename "$source" .S)
  clang $flags -I env -I riscv-tests/macros/scalar $link \
    "$source" -o "$tmp/$name.elf"
  llvm-objcopy -O binary "$tmp/$name.elf" "bin/rv32ui/$name.bin"
done

runtime="runtime/start.S runtime/string.c runtime/stdio.c runtime/stdlib.c runtime/arith.c runtime/devices.c"

compile() {
  source=$1
  folder=$2
  name=$(basename "$source" .c)
  clang $flags -O2 -Wall -Wextra -Werror -fno-builtin -ffunction-sections \
    -fdata-sections -I runtime/include $link $runtime "$source" \
    -o "$tmp/$name.elf"
  llvm-objcopy -O binary "$tmp/$name.elf" "bin/$folder/$name.bin"
  llvm-objdump -d --no-show-raw-insn "$tmp/$name.elf" > "$tmp/$name.s"
  if grep -qE '^ +[0-9a-f]+:[[:space:]]+(mul|div|rem|csr)' "$tmp/$name.s"; then
    echo "$name uses instructions outside rv32i" >&2
    exit 1
  fi
}

for source in c/*.c; do
  compile "$source" c
  cc -O2 -Wall -Werror "$source" -o "$tmp/$name"
  "$tmp/$name" > "bin/c/$name.txt"
done

# Programs that use the screen, keys or timer can't run natively.
for source in screen/*.c; do
  compile "$source" screen
done
