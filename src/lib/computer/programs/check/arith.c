/*
 * Checks the runtime's division helpers on the host against its own
 * division: edge cases, then millions of random operands of every width.
 * The reciprocal path needs multiply, so it's built as if for Zmmul.
 */
#include <stdint.h>
#include <stdio.h>

#define __riscv_zmmul 1
#define __mulsi3 check_mulsi3
#define __muldi3 check_muldi3
#define __udivsi3 check_udivsi3
#define __umodsi3 check_umodsi3
#define __divsi3 check_divsi3
#define __modsi3 check_modsi3
#define __udivdi3 check_udivdi3
#define __umoddi3 check_umoddi3
#define __divdi3 check_divdi3
#define __moddi3 check_moddi3
#include "../runtime/arith.c"

static uint64_t state = 0x9e3779b97f4a7c15ull;
static int failures;

static uint64_t next(void) {
  state ^= state << 13;
  state ^= state >> 7;
  state ^= state << 17;
  return state;
}

static void check32(uint32_t n, uint32_t d) {
  if (!d) return;
  if (check_udivsi3(n, d) != n / d || check_umodsi3(n, d) != n % d) {
    if (failures++ < 10) printf("%u / %u\n", n, d);
  }
  int32_t sn = (int32_t)n, sd = (int32_t)d;
  if (sn == INT32_MIN && sd == -1) return;
  if (check_divsi3(sn, sd) != sn / sd || check_modsi3(sn, sd) != sn % sd) {
    if (failures++ < 10) printf("%d / %d\n", sn, sd);
  }
}

static void check64(uint64_t n, uint64_t d) {
  if (!d) return;
  if (check_udivdi3(n, d) != n / d || check_umoddi3(n, d) != n % d) {
    if (failures++ < 10)
      printf("%llu / %llu\n", (unsigned long long)n, (unsigned long long)d);
  }
  int64_t sn = (int64_t)n, sd = (int64_t)d;
  if (sn == INT64_MIN && sd == -1) return;
  if (check_divdi3(sn, sd) != sn / sd || check_moddi3(sn, sd) != sn % sd) {
    if (failures++ < 10)
      printf("%lld / %lld\n", (long long)sn, (long long)sd);
  }
}

int main(void) {
  static const uint32_t edges[] = {0, 1, 2, 3, 7, 10, 0x7fff, 0x8000, 0xffff,
                                   0x10000, 0x7fffffff, 0x80000000,
                                   0x80000001, 0xfffffffe, 0xffffffff};
  int count = sizeof edges / sizeof edges[0];
  for (int i = 0; i < count; i++)
    for (int j = 0; j < count; j++) {
      check32(edges[i], edges[j]);
      check64((uint64_t)edges[i] << 32 | edges[j], edges[j]);
      check64((uint64_t)edges[i] << 16, edges[j]);
    }
  for (int bit = 0; bit < 32; bit++)
    for (int k = -2; k <= 2; k++) {
      uint32_t d = (1u << bit) + (uint32_t)k;
      check32(0xffffffff, d);
      check64(((uint64_t)d << 32) - 1, d);
    }
  for (long i = 0; i < 20000000; i++) {
    uint64_t r = next();
    uint32_t n = (uint32_t)next() >> (r & 31);
    uint32_t d = (uint32_t)next() >> ((r >> 5) & 31);
    check32(n, d);
    uint64_t wide = next() >> ((r >> 10) & 63);
    check64(wide, d);
    check64(wide, next() >> ((r >> 16) & 63));
    check64((uint64_t)d << 16 | (r >> 48), (uint32_t)next() >> ((r >> 22) & 31));
  }
  if (failures) {
    printf("%d divisions came out wrong\n", failures);
    return 1;
  }
  return 0;
}
