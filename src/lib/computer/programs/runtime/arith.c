/*
 * The multiply and divide helpers clang calls on a core with no M extension,
 * which libgcc or compiler-rt would supply. Shift-and-add keeps them free of
 * the operators they implement.
 */
#include <stdint.h>

uint32_t __mulsi3(uint32_t a, uint32_t b) {
  uint32_t product = 0;
  for (; b; b >>= 1, a <<= 1)
    if (b & 1) product += a;
  return product;
}

uint64_t __muldi3(uint64_t a, uint64_t b) {
  uint64_t product = 0;
  for (; b; b >>= 1, a <<= 1)
    if (b & 1) product += a;
  return product;
}

static uint32_t divide32(uint32_t n, uint32_t d, uint32_t *remainder) {
  if (!d) {
    *remainder = n;
    return UINT32_MAX;
  }
  uint32_t quotient = 0, rest = 0;
  int top = 0;
  for (int step = 16; step; step >>= 1)
    if (n >> (top + step)) top += step;
  for (int bit = top; bit >= 0; bit--) {
    rest = (rest << 1) | ((n >> bit) & 1);
    if (rest >= d) {
      rest -= d;
      quotient |= 1u << bit;
    }
  }
  *remainder = rest;
  return quotient;
}

static uint64_t divide64(uint64_t n, uint64_t d, uint64_t *remainder) {
  if (!d) {
    *remainder = n;
    return UINT64_MAX;
  }
  uint64_t quotient = 0, rest = 0;
  int top = 0;
  for (int step = 32; step; step >>= 1)
    if (n >> (top + step)) top += step;
  for (int bit = top; bit >= 0; bit--) {
    rest = (rest << 1) | ((n >> bit) & 1);
    if (rest >= d) {
      rest -= d;
      quotient |= 1ull << bit;
    }
  }
  *remainder = rest;
  return quotient;
}

uint32_t __udivsi3(uint32_t n, uint32_t d) {
  uint32_t rest;
  return divide32(n, d, &rest);
}

uint32_t __umodsi3(uint32_t n, uint32_t d) {
  uint32_t rest;
  divide32(n, d, &rest);
  return rest;
}

int32_t __divsi3(int32_t n, int32_t d) {
  uint32_t rest;
  uint32_t q = divide32(n < 0 ? -(uint32_t)n : (uint32_t)n,
                        d < 0 ? -(uint32_t)d : (uint32_t)d, &rest);
  return (int32_t)((n < 0) != (d < 0) ? -q : q);
}

int32_t __modsi3(int32_t n, int32_t d) {
  uint32_t rest;
  divide32(n < 0 ? -(uint32_t)n : (uint32_t)n,
           d < 0 ? -(uint32_t)d : (uint32_t)d, &rest);
  return (int32_t)(n < 0 ? -rest : rest);
}

uint64_t __udivdi3(uint64_t n, uint64_t d) {
  uint64_t rest;
  return divide64(n, d, &rest);
}

uint64_t __umoddi3(uint64_t n, uint64_t d) {
  uint64_t rest;
  divide64(n, d, &rest);
  return rest;
}

int64_t __divdi3(int64_t n, int64_t d) {
  uint64_t rest;
  uint64_t q = divide64(n < 0 ? -(uint64_t)n : (uint64_t)n,
                        d < 0 ? -(uint64_t)d : (uint64_t)d, &rest);
  return (int64_t)((n < 0) != (d < 0) ? -q : q);
}

int64_t __moddi3(int64_t n, int64_t d) {
  uint64_t rest;
  divide64(n < 0 ? -(uint64_t)n : (uint64_t)n,
           d < 0 ? -(uint64_t)d : (uint64_t)d, &rest);
  return (int64_t)(n < 0 ? -rest : rest);
}
