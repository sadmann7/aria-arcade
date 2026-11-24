#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

extern char __heap_start[];
extern char __heap_end[];

static char *heap = __heap_start;
int errno;

/*
 * The heap only grows, and free does nothing. Each block starts with its
 * size, which realloc needs.
 */
void *malloc(size_t size) {
  size_t room = (size_t)(__heap_end - heap);
  if (size > room) return 0;
  size_t total = ((size + 7) & ~(size_t)7) + 8;
  if (total > room) return 0;
  *(size_t *)heap = size;
  void *block = heap + 8;
  heap += total;
  return block;
}

void *calloc(size_t count, size_t size) {
  if (size && count > (size_t)-1 / size) return 0;
  size_t total = count * size;
  void *block = malloc(total);
  if (block) memset(block, 0, total);
  return block;
}

void *realloc(void *pointer, size_t size) {
  void *block = malloc(size);
  if (block && pointer) {
    size_t old = *(size_t *)((char *)pointer - 8);
    memcpy(block, pointer, old < size ? old : size);
  }
  return block;
}

void free(void *pointer) { (void)pointer; }

int abs(int value) { return value < 0 ? -value : value; }

int atoi(const char *text) { return (int)strtol(text, 0, 10); }

static int digit(char c) {
  if (c >= '0' && c <= '9') return c - '0';
  if (c >= 'a' && c <= 'z') return c - 'a' + 10;
  if (c >= 'A' && c <= 'Z') return c - 'A' + 10;
  return 99;
}

long strtol(const char *text, char **end, int base) {
  const char *at = text;
  while (*at == ' ' || (*at >= '\t' && *at <= '\r')) at++;
  int negative = *at == '-';
  if (*at == '-' || *at == '+') at++;
  if ((base == 0 || base == 16) && at[0] == '0' && (at[1] | 32) == 'x' &&
      digit(at[2]) < 16) {
    at += 2;
    base = 16;
  } else if (base == 0) {
    base = *at == '0' ? 8 : 10;
  }
  const char *start = at;
  unsigned long value = 0;
  for (; digit(*at) < base; at++) value = value * base + digit(*at);
  if (end) *end = (char *)(at == start ? text : at);
  return negative ? -(long)value : (long)value;
}

char *getenv(const char *name) {
  (void)name;
  return 0;
}

int system(const char *command) {
  (void)command;
  return -1;
}

_Noreturn void exit(int code) {
  register int a0 __asm__("a0") = code;
  for (;;) __asm__ volatile("ecall" : : "r"(a0));
}

_Noreturn void abort(void) { exit(134); }

void __assert_fail(const char *expression, const char *file, int line) {
  printf("%s:%d: assertion failed: %s\n", file, line, expression);
  abort();
}
