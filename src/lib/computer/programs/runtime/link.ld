/*
 * Programs load at address 0 into 64 KiB of memory. The stack grows down
 * from 0xf000, the heap leaves it 4 KiB, and the 4 KiB above it is the
 * console that putchar writes.
 */
OUTPUT_ARCH(riscv)
ENTRY(_start)

MEMORY
{
  ram (rwx) : ORIGIN = 0, LENGTH = 0xf000
}

SECTIONS
{
  .text : { *(.text.init) *(.text .text.*) } > ram
  .rodata : { *(.rodata .rodata.* .srodata .srodata.*) } > ram
  .data : { *(.data .data.* .sdata .sdata.*) } > ram
  .bss (NOLOAD) : {
    . = ALIGN(4);
    __bss_start = .;
    *(.bss .bss.* .sbss .sbss.* COMMON)
    . = ALIGN(4);
    __bss_end = .;
  } > ram
  __heap_start = ALIGN(16);
  __stack_top = 0xf000;
  __heap_end = __stack_top - 4096;
  __console = 0xf000;
  __console_end = 0x10000;
}
