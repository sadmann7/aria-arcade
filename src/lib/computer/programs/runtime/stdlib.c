#include <stdlib.h>
#include <string.h>

extern char __heap_start[];
extern char __stack_top[];

static char *heap = __heap_start;

/* The heap only grows; free does nothing. Leave 4 KiB for the stack. */
void *malloc(size_t size) {
  size_t room = (size_t)(__stack_top - 4096 - heap);
  if (size > room) return 0;
  size = (size + 7) & ~(size_t)7;
  if (size > room) return 0;
  void *block = heap;
  heap += size;
  return block;
}

void *calloc(size_t count, size_t size) {
  if (size && count > (size_t)-1 / size) return 0;
  size_t total = count * size;
  void *block = malloc(total);
  if (block) memset(block, 0, total);
  return block;
}

void free(void *pointer) { (void)pointer; }

int abs(int value) { return value < 0 ? -value : value; }

int atoi(const char *text) {
  int sign = 1, value = 0;
  while (*text == ' ') text++;
  if (*text == '-' || *text == '+') sign = *text++ == '-' ? -1 : 1;
  while (*text >= '0' && *text <= '9') value = value * 10 + (*text++ - '0');
  return sign * value;
}

_Noreturn void exit(int code) {
  register int a0 __asm__("a0") = code;
  for (;;) __asm__ volatile("ecall" : : "r"(a0));
}
