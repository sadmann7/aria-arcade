/*
 * The multiply and divide helpers clang calls on a core with no M extension,
 * which libgcc or compiler-rt would supply. Shift-and-add keeps them free of
 * the operators they implement. With Zmmul's multiply, as Doom has, division
 * multiplies by the divisor's reciprocal instead.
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

/* The index of the highest set bit of a nonzero word. */
static int top32(uint32_t n) {
  int top = 0;
  for (int step = 16; step; step >>= 1)
    if (n >> step) {
      n >>= step;
      top += step;
    }
  return top;
}

static int top64(uint64_t n) {
  return n >> 32 ? 32 + top32((uint32_t)(n >> 32)) : top32((uint32_t)n);
}

#if __riscv_zmmul
static uint32_t high(uint32_t a, uint32_t b) {
  return (uint32_t)(((uint64_t)a * b) >> 32);
}

/* 2^40 / (257 + i), from below 2^31 / D for D in [(256 + i) / 512, ...). */
#define R(i) (uint32_t)(0x10000000000ull / (257 + (i)))
#define R4(i) R(i), R(i + 1), R(i + 2), R(i + 3)
#define R16(i) R4(i), R4(i + 4), R4(i + 8), R4(i + 12)
#define R64(i) R16(i), R16(i + 16), R16(i + 32), R16(i + 48)
static const uint32_t reciprocals[256] = {R64(0), R64(64), R64(128),
                                          R64(192)};

/*
 * 2^63 / d for d with its top bit set, from below by at most 7. Each Newton
 * step overshoots by at most 2 from truncation, and backing off 4 keeps the
 * estimate under, so a quotient from it is never too big.
 */
static uint32_t reciprocal(uint32_t d) {
  uint32_t y = reciprocals[(d >> 23) & 0xff];
  for (int step = 0; step < 2; step++) {
    uint32_t error = 0x80000000u - high(d, y);
    y = y + high(y, error << 1) - 4;
  }
  return y;
}
#endif

static uint32_t divide32(uint32_t n, uint32_t d, uint32_t *remainder) {
  if (!d) {
    *remainder = n;
    return UINT32_MAX;
  }
  if (n < d) {
    *remainder = n;
    return 0;
  }
#if __riscv_zmmul
  int shift = 31 - top32(d);
  uint32_t quotient = high(n, reciprocal(d << shift)) >> (31 - shift);
  uint32_t rest = n - quotient * d;
  for (; rest >= d; rest -= d) quotient++;
  *remainder = rest;
  return quotient;
#else
  /* One step per bit of the quotient, the divisor lined up under n's top. */
  uint32_t quotient = 0;
  int shift = top32(n) - top32(d);
  for (d <<= shift; shift >= 0; shift--, d >>= 1) {
    quotient <<= 1;
    if (n >= d) {
      n -= d;
      quotient |= 1;
    }
  }
  *remainder = n;
  return quotient;
#endif
}

static uint64_t divide64(uint64_t n, uint64_t d, uint64_t *remainder) {
  if (!d) {
    *remainder = n;
    return UINT64_MAX;
  }
  if (!(n >> 32) && !(d >> 32)) {
    uint32_t rest;
    uint64_t quotient = divide32((uint32_t)n, (uint32_t)d, &rest);
    *remainder = rest;
    return quotient;
  }
#if __riscv_zmmul
  if (!(d >> 32) && (n >> 32) < d) {
    int shift = 31 - top32((uint32_t)d);
    uint32_t normal = (uint32_t)d << shift;
    uint64_t scaled = n << shift;
    uint32_t y = reciprocal(normal);
    uint64_t product = (uint64_t)(uint32_t)(scaled >> 32) * y +
                       high((uint32_t)scaled, y);
    uint32_t quotient = (uint32_t)(product >> 31);
    uint64_t rest = scaled - (uint64_t)quotient * normal;
    for (; rest >= normal; rest -= normal) quotient++;
    *remainder = rest >> shift;
    return quotient;
  }
#endif
  uint64_t quotient = 0;
  if (n >= d) {
    int shift = top64(n) - top64(d);
    for (d <<= shift; shift >= 0; shift--, d >>= 1) {
      quotient <<= 1;
      if (n >= d) {
        n -= d;
        quotient |= 1;
      }
    }
  }
  *remainder = n;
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
