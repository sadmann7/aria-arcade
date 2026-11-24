/*
 * Doom loads at address 0 into 64 MiB of memory. The stack grows down from
 * 0x01ff0000 with 1 MiB to itself, the 64 KiB above it is the console, and
 * the WAD sits on the disk at 0x02000000.
 */
OUTPUT_ARCH(riscv)
ENTRY(_start)

MEMORY
{
  ram (rwx) : ORIGIN = 0, LENGTH = 0x01ff0000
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
  __stack_top = 0x01ff0000;
  __heap_end = __stack_top - 0x100000;
  __console = 0x01ff0000;
  __console_end = 0x02000000;
}
