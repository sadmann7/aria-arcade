#include <stdint.h>
#include <stdio.h>

extern char __console[];
extern char __console_end[];

static char *cursor = __console;

/* The last byte of the console stays zero, so its text always ends. */
int putchar(int c) {
  if (cursor < __console_end - 1) *cursor++ = (char)c;
  return (unsigned char)c;
}

int puts(const char *text) {
  while (*text) putchar(*text++);
  putchar('\n');
  return 0;
}

struct sink {
  int console;
  char *to;
  size_t size;
  size_t length;
};

static void emit(struct sink *sink, char c) {
  if (sink->console)
    putchar(c);
  else if (sink->length + 1 < sink->size)
    sink->to[sink->length] = c;
  sink->length++;
}

static void number(struct sink *sink, unsigned long long value, unsigned base,
                   int upper, int negative, int width, char pad) {
  const char *digits = upper ? "0123456789ABCDEF" : "0123456789abcdef";
  char text[24];
  int length = 0;
  for (; value > UINT32_MAX; value /= base) text[length++] = digits[value % base];
  for (uint32_t low = (uint32_t)value; length == 0 || low;) {
    uint32_t next = low / base;
    text[length++] = digits[low - next * base];
    low = next;
  }
  if (negative) {
    if (pad == '0') emit(sink, '-');
    width--;
  }
  for (; width > length; width--) emit(sink, pad);
  if (negative && pad != '0') emit(sink, '-');
  while (length) emit(sink, text[--length]);
}

static int format(struct sink *sink, const char *spec, va_list args) {
  for (; *spec; spec++) {
    if (*spec != '%') {
      emit(sink, *spec);
      continue;
    }
    spec++;
    char pad = ' ';
    int left = 0, width = 0, longs = 0;
    for (;; spec++) {
      if (*spec == '0')
        pad = '0';
      else if (*spec == '-')
        left = 1;
      else
        break;
    }
    for (; *spec >= '0' && *spec <= '9'; spec++)
      width = width * 10 + (*spec - '0');
    for (; *spec == 'l' || *spec == 'z'; spec++)
      if (*spec == 'l') longs++;
    size_t start = sink->length;
    switch (*spec) {
      case 'd':
      case 'i': {
        long long value =
            longs > 1 ? va_arg(args, long long) : va_arg(args, int);
        unsigned long long magnitude =
            value < 0 ? 0ull - (unsigned long long)value : value;
        number(sink, magnitude, 10, 0, value < 0, left ? 0 : width, pad);
        break;
      }
      case 'u':
      case 'x':
      case 'X': {
        unsigned long long value = longs > 1
                                       ? va_arg(args, unsigned long long)
                                       : va_arg(args, unsigned);
        number(sink, value, *spec == 'u' ? 10 : 16, *spec == 'X', 0,
               left ? 0 : width, pad);
        break;
      }
      case 'p':
        emit(sink, '0');
        emit(sink, 'x');
        number(sink, (uintptr_t)va_arg(args, void *), 16, 0, 0, 0, ' ');
        break;
      case 'c':
        emit(sink, (char)va_arg(args, int));
        break;
      case 's': {
        const char *text = va_arg(args, const char *);
        if (!text) text = "(null)";
        int length = 0;
        while (text[length]) length++;
        if (!left)
          for (; width > length; width--) emit(sink, ' ');
        while (*text) emit(sink, *text++);
        break;
      }
      case '%':
        emit(sink, '%');
        break;
      default:
        return -1;
    }
    if (left)
      for (size_t used = sink->length - start; (int)used < width; used++)
        emit(sink, ' ');
  }
  return (int)sink->length;
}

int vsnprintf(char *to, size_t size, const char *spec, va_list args) {
  struct sink sink = {0, to, size, 0};
  int length = format(&sink, spec, args);
  if (size) to[sink.length < size ? sink.length : size - 1] = 0;
  return length;
}

int snprintf(char *to, size_t size, const char *spec, ...) {
  va_list args;
  va_start(args, spec);
  int length = vsnprintf(to, size, spec, args);
  va_end(args);
  return length;
}

int sprintf(char *to, const char *spec, ...) {
  va_list args;
  va_start(args, spec);
  int length = vsnprintf(to, SIZE_MAX, spec, args);
  va_end(args);
  return length;
}

int printf(const char *spec, ...) {
  struct sink sink = {1, 0, 0, 0};
  va_list args;
  va_start(args, spec);
  int length = format(&sink, spec, args);
  va_end(args);
  return length;
}
