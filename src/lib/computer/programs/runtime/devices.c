#include <devices.h>

#define TIMER ((volatile uint32_t *)0xf0010400)
#define FRAME ((volatile uint32_t *)0xf0010408)
#define KEY_HEAD ((volatile uint32_t *)0xf0010500)
#define KEY_TAIL ((volatile uint32_t *)0xf0010504)
#define KEY_RING ((volatile uint16_t *)0xf0010600)
#define KEY_RING_SIZE 64

/* Reading the high word on both sides of the low one catches a carry. */
uint64_t instructions(void) {
  uint32_t high, low;
  do {
    high = TIMER[1];
    low = TIMER[0];
  } while (high != TIMER[1]);
  return ((uint64_t)high << 32) | low;
}

int read_key(int *pressed) {
  uint32_t tail = *KEY_TAIL;
  if (tail == *KEY_HEAD) return -1;
  uint16_t event = KEY_RING[tail % KEY_RING_SIZE];
  *KEY_TAIL = tail + 1;
  *pressed = event >> 8;
  return event & 0xff;
}

void present(void) { *FRAME = *FRAME + 1; }
