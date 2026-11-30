#include <ctype.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>

static uint32_t seed = 7;

static uint32_t next(void) {
  seed ^= seed << 13;
  seed ^= seed >> 17;
  seed ^= seed << 5;
  return seed;
}

static uint32_t mix(uint32_t hash, uint32_t value) {
  return ((hash << 5) | (hash >> 27)) ^ value;
}

int main(void) {
  uint32_t hash = 0;
  for (int i = 0; i < 16; i++) {
    volatile uint32_t n = next() >> (next() & 31), d = next() >> (next() & 31);
    if (!d) d = 3;
    volatile int32_t sn = (int32_t)next() >> (next() & 31),
                     sd = (int32_t)next() >> (next() & 31);
    if (!sd) sd = -5;
    hash = mix(mix(hash, n / d), n % d);
    hash = mix(mix(hash, (uint32_t)(sn / sd)), (uint32_t)(sn % sd));
  }
  printf("32-bit division: %08x\n", hash);

  hash = 0;
  for (int i = 0; i < 8; i++) {
    volatile uint64_t n = ((uint64_t)next() << 32 | next()) >> (next() & 63);
    volatile uint64_t d = ((uint64_t)next() << 32 | next()) >> (next() & 63);
    if (!d) d = 11;
    volatile int64_t sn = (int64_t)((uint64_t)next() << 32 | next()) >>
                          (next() & 63);
    volatile int64_t sd = (int64_t)next() << 4;
    if (!sd) sd = 9;
    uint64_t q = n / d, r = n % d, sq = (uint64_t)(sn / sd),
             sr = (uint64_t)(sn % sd);
    hash = mix(mix(hash, (uint32_t)q), (uint32_t)(q >> 32));
    hash = mix(mix(hash, (uint32_t)r), (uint32_t)(r >> 32));
    hash = mix(mix(hash, (uint32_t)sq), (uint32_t)(sq >> 32));
    hash = mix(mix(hash, (uint32_t)sr), (uint32_t)(sr >> 32));
  }
  printf("64-bit division: %08x\n", hash);

  printf("[%.3d] [%.8s] [%o] [%5.2d] [%-6.3s]\n", 7, "STARTAN3XYZ", 8, 4,
         "doomguy");

  int a = 0, b = 0, c = 0;
  int read = sscanf(" 0x1f", " 0x%x", &a);
  read += sscanf("017", "%i", &b);
  read += sscanf("-42 rest", "%d", &c);
  printf("sscanf %d: %d %d %d\n", read, a, b, c);
  printf("strtol %d %d %d\n", (int)strtol("  -0x10", 0, 0),
         (int)strtol("0755", 0, 0), (int)strtol("+99z", 0, 10));

  printf("strcasecmp %d %d, strncasecmp %d\n",
         strcasecmp("E1M1", "e1m1") == 0, strcasecmp("A", "b") < 0,
         strncasecmp("DEMO1", "demo2", 4) == 0);
  const char *path = "/doom/freedoom1.wad";
  printf("strrchr %s, strstr %s, %s\n", strrchr(path, '/'),
         strstr(path, "doom1"), strstr(path, "nope") ? "found" : "none");

  char *copy = strdup("Freedoom");
  copy = realloc(copy, 32);
  strcat(copy, ": ");
  volatile size_t keep = 7;
  strncat(copy, "Phase 1 and more", keep);
  printf("%s, %d\n", copy, (int)strlen(copy));
  for (char *at = copy; *at; at++) *at = (char)toupper(*at);
  printf("%s %d %d %d\n", copy, !!isspace('\t'), !!isdigit('x'),
         !!isalpha('Q'));
  return 0;
}
