/*
 * The doomgeneric platform for the core: frames go to the screen, keys come
 * from the key ring, and time is instructions retired at CLOCK_HZ.
 */
#include <devices.h>
#include <string.h>

#include "doomgeneric.h"
#include "doomkeys.h"
#include "i_video.h"

extern struct color colors[256];
extern boolean palette_changed;

/* 3.5 million instructions a tic, which the costliest frames measured fit. */
#define CLOCK_HZ 122500000

void DG_Init(void) { DG_ScreenBuffer = (pixel_t *)SCREEN; }

void DG_DrawFrame(void) {
  if (palette_changed) {
    palette_changed = false;
    for (int i = 0; i < 256; i++)
      PALETTE[i] = colors[i].r << 16 | colors[i].g << 8 | colors[i].b;
  }
  present();
}

uint32_t DG_GetTicksMs(void) {
  return (uint32_t)(instructions() / (CLOCK_HZ / 1000));
}

void DG_SleepMs(uint32_t ms) {
  uint64_t end = instructions() + (uint64_t)ms * (CLOCK_HZ / 1000);
  while (instructions() < end) {
  }
}

int DG_GetKey(int *pressed, unsigned char *key) {
  int code = read_key(pressed);
  if (code < 0) return 0;
  *key = code == KEY_RCTRL ? KEY_FIRE : code == ' ' ? KEY_USE : code;
  return 1;
}

void DG_SetWindowTitle(const char *title) { (void)title; }

static char arguments[sizeof DISK->arguments];

int main(void) {
  char *argv[16] = {"doom", "-iwad", (char *)DISK->name};
  int argc = 3;
  memcpy(arguments, DISK->arguments, sizeof arguments - 1);
  for (char *at = arguments; *at && argc < 15;) {
    argv[argc++] = at;
    while (*at && *at != ' ') at++;
    if (*at) *at++ = 0;
  }
  doomgeneric_Create(argc, argv);
  for (;;) doomgeneric_Tick();
}
