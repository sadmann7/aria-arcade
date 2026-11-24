/*
 * The screen, keys and timer, at the addresses src/lib/riscv/devices.ts maps
 * them to. The screen is SCREEN_WIDTH by SCREEN_HEIGHT palette indices, and
 * each palette entry is 0xRRGGBB. Time is counted in instructions retired,
 * so a program behaves the same on the emulator and the gates.
 */
#ifndef DEVICES_H
#define DEVICES_H

#include <stdint.h>

#define SCREEN_WIDTH 320
#define SCREEN_HEIGHT 200
#define SCREEN ((volatile uint8_t *)0xf0000000)
#define PALETTE ((volatile uint32_t *)0xf0010000)

#define KEY_RIGHTARROW 0xae
#define KEY_LEFTARROW 0xac
#define KEY_UPARROW 0xad
#define KEY_DOWNARROW 0xaf
#define KEY_ESCAPE 27
#define KEY_ENTER 13
#define KEY_TAB 9
#define KEY_BACKSPACE 0x7f
#define KEY_RCTRL (0x80 + 0x1d)
#define KEY_RSHIFT (0x80 + 0x36)
#define KEY_RALT (0x80 + 0x38)

uint64_t instructions(void);

/* Says the screen holds a finished frame, for the host to show. */
void present(void);

/* The next key event's key code, setting *pressed, or -1 when none waits. */
int read_key(int *pressed);

#endif
