#include <devices.h>
#include <stdlib.h>

#define SIZE 12
#define TICKS_PER_PIXEL 400

static const uint32_t colors[] = {0x000000, 0xf4b400, 0x3fb8af, 0xe8505b,
                                  0x7c83fd};

static void fill(int x, int y, uint8_t color) {
  volatile uint8_t *row = SCREEN + y * SCREEN_WIDTH + x;
  for (int r = 0; r < SIZE; r++, row += SCREEN_WIDTH)
    for (int c = 0; c < SIZE; c++) row[c] = color;
}

static void move(int *at, int *speed, int limit) {
  *at += *speed;
  if (*at < 0 || *at > limit) {
    *speed = -*speed;
    *at += 2 * *speed;
  }
}

int main(void) {
  for (int i = 0; i < 5; i++) PALETTE[i] = colors[i];
  int x = 0, y = 0, dx = 1, dy = 1, color = 1;
  uint32_t last = (uint32_t)instructions();
  fill(x, y, (uint8_t)color);
  present();
  for (;;) {
    int pressed, key, redraw = 0;
    while ((key = read_key(&pressed)) >= 0) {
      if (!pressed) continue;
      if (key == KEY_ESCAPE) exit(0);
      if (key == KEY_LEFTARROW) dx = -1;
      if (key == KEY_RIGHTARROW) dx = 1;
      if (key == KEY_UPARROW) dy = -1;
      if (key == KEY_DOWNARROW) dy = 1;
      if (key == ' ') color = color % 4 + 1, redraw = 1;
    }
    uint32_t steps = ((uint32_t)instructions() - last) / TICKS_PER_PIXEL;
    if (!steps && !redraw) continue;
    last += steps * TICKS_PER_PIXEL;
    fill(x, y, 0);
    if (steps > SCREEN_WIDTH) steps = SCREEN_WIDTH;
    for (; steps; steps--) {
      move(&x, &dx, SCREEN_WIDTH - SIZE);
      move(&y, &dy, SCREEN_HEIGHT - SIZE);
    }
    fill(x, y, (uint8_t)color);
    present();
  }
}
