#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct point {
  int x, y;
  const char *name;
};

static const struct point corners[] = {
    {0, 0, "origin"}, {320, 0, "right"}, {0, 200, "down"}, {-7, -9, "back"}};

static int counter = 12;
static int scratch[64];

static int fib(int n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }

static int primes(int limit) {
  char *composite = calloc((size_t)limit, 1);
  int count = 0;
  for (int i = 2; i < limit; i++) {
    if (composite[i]) continue;
    count++;
    for (int j = i * i; j < limit; j += i) composite[j] = 1;
  }
  return count;
}

static void sort(int *values, int length) {
  for (int i = 1; i < length; i++) {
    int value = values[i], j = i;
    for (; j > 0 && values[j - 1] > value; j--) values[j] = values[j - 1];
    values[j] = value;
  }
}

static const char *kind(int value) {
  switch (value % 6) {
    case 0: return "zero";
    case 1: return "one";
    case 2: return "two";
    case 3: return "three";
    case 4: return "four";
    default: return "five";
  }
}

static int twice(int value) { return value * 2; }
static int square(int value) { return value * value; }

int main(void) {
  printf("fib(12) = %d\n", fib(12));
  printf("primes below 200: %d\n", primes(200));

  unsigned seed = 1;
  for (int i = 0; i < 16; i++) {
    seed = seed * 1103515245u + 12345u;
    scratch[i] = (int)(seed >> 16) % 1000 - 500;
  }
  sort(scratch, 16);
  for (int i = 1; i < 16; i++)
    if (scratch[i - 1] > scratch[i]) return 1;
  printf("sorted %d to %d\n", scratch[0], scratch[15]);

  volatile int n = -100, d = 7, low = INT_MIN;
  printf("%d / %d = %d rem %d\n", n, d, n / d, n % d);
  printf("%d / %d = %d rem %d\n", low, -d, low / -d, low % -d);
  volatile unsigned un = 4000000000u, ud = 3u;
  printf("%u / %u = %u rem %u\n", un, ud, un / ud, un % ud);
  volatile long long big = (long long)123456789 * n + 1;
  volatile long long by = -3;
  printf("%lld, %llx, %lld rem %lld\n", big, big, big / by, big % by);
  volatile unsigned long long ubig = 0xfedcba9876543210ull;
  printf("%u rem %u\n", (unsigned)(ubig / 1000000000000ull),
         (unsigned)(ubig % (unsigned)d));
  char size[8];
  int needed = snprintf(0, 0, "%d", n * 1000);
  snprintf(size, sizeof size, "%d", needed);
  printf("snprintf needs %s\n", size);

  struct point copy = corners[3];
  copy.x += counter++;
  printf("%s at (%d, %d), %s at (%d, %d)\n", corners[1].name, corners[1].x,
         corners[1].y, copy.name, copy.x, copy.y);

  int (*steps[])(int) = {twice, square, twice};
  int value = 3;
  for (int i = 0; i < 3; i++) value = steps[i](value);
  printf("twice, square, twice 3: %d, %s\n", value, kind(value));

  char text[32];
  snprintf(text, sizeof text, "[%5d|%-4x|%04d]", 42, 255, -7);
  printf("%s %d %s\n", text, (int)strlen(text),
         strcmp(text, "[   42|ff  |-007]") == 0 ? "same" : "different");

  memmove(text + 2, text, 8);
  text[10] = 0;
  printf("%s %d\n", text, atoi(" -1234x") + counter);
  return 0;
}
