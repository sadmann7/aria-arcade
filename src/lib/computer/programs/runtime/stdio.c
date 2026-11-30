#include <devices.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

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
                   int upper, int negative, int width, int precision,
                   char pad) {
  const char *digits = upper ? "0123456789ABCDEF" : "0123456789abcdef";
  char text[24];
  int length = 0;
  for (; value > UINT32_MAX; value /= base) text[length++] = digits[value % base];
  for (uint32_t low = (uint32_t)value; length == 0 || low;) {
    uint32_t next = low / base;
    text[length++] = digits[low - next * base];
    low = next;
  }
  while (length < precision && length < (int)sizeof text) text[length++] = '0';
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
    int left = 0, width = 0, precision = -1, longs = 0;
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
    if (*spec == '.')
      for (precision = 0, spec++; *spec >= '0' && *spec <= '9'; spec++)
        precision = precision * 10 + (*spec - '0');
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
        number(sink, magnitude, 10, 0, value < 0, left ? 0 : width, precision,
               pad);
        break;
      }
      case 'u':
      case 'o':
      case 'x':
      case 'X': {
        unsigned long long value = longs > 1
                                       ? va_arg(args, unsigned long long)
                                       : va_arg(args, unsigned);
        number(sink, value, *spec == 'u' ? 10 : *spec == 'o' ? 8 : 16,
               *spec == 'X', 0, left ? 0 : width, precision, pad);
        break;
      }
      case 'p':
        emit(sink, '0');
        emit(sink, 'x');
        number(sink, (uintptr_t)va_arg(args, void *), 16, 0, 0, 0, -1, ' ');
        break;
      case 'c':
        emit(sink, (char)va_arg(args, int));
        break;
      case 's': {
        const char *text = va_arg(args, const char *);
        if (!text) text = "(null)";
        int length = 0;
        while (text[length] && length != precision) length++;
        if (!left)
          for (; width > length; width--) emit(sink, ' ');
        for (int i = 0; i < length; i++) emit(sink, text[i]);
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

int vprintf(const char *spec, va_list args) {
  struct sink sink = {1, 0, 0, 0};
  return format(&sink, spec, args);
}

/*
 * The console is stdout and stderr, and the only file that opens is the
 * disk, for reading.
 */
struct FILE {
  int console;
  size_t at;
};

static FILE console = {1, 0};
static FILE disk = {0, 0};
FILE *stdin = &console;
FILE *stdout = &console;
FILE *stderr = &console;

FILE *fopen(const char *path, const char *mode) {
  const char *name = strrchr(path, '/');
  name = name ? name + 1 : path;
  if (strchr(mode, 'w') || strchr(mode, 'a') || strchr(mode, '+')) return 0;
  if (!DISK->size || strcmp(name, (const char *)DISK->name)) return 0;
  disk.at = 0;
  return &disk;
}

int fclose(FILE *file) {
  (void)file;
  return 0;
}

size_t fread(void *to, size_t size, size_t count, FILE *file) {
  if (file->console || !size) return 0;
  size_t left = (DISK->size - file->at) / size;
  if (count > left) count = left;
  memcpy(to, DISK->data + file->at, count * size);
  file->at += count * size;
  return count;
}

size_t fwrite(const void *from, size_t size, size_t count, FILE *file) {
  if (!file->console) return 0;
  const char *text = from;
  for (size_t i = 0; i < size * count; i++) putchar(text[i]);
  return count;
}

int fseek(FILE *file, long offset, int whence) {
  long base = whence == SEEK_CUR   ? (long)file->at
              : whence == SEEK_END ? (long)DISK->size
                                   : 0;
  if (file->console || base + offset < 0 || base + offset > (long)DISK->size)
    return -1;
  file->at = (size_t)(base + offset);
  return 0;
}

long ftell(FILE *file) { return file->console ? -1 : (long)file->at; }

int remove(const char *path) {
  (void)path;
  return -1;
}

int rename(const char *from, const char *to) {
  (void)from;
  (void)to;
  return -1;
}

int mkdir(const char *path, int mode) {
  (void)path;
  (void)mode;
  return -1;
}

int fflush(FILE *file) {
  (void)file;
  return 0;
}

int fputc(int c, FILE *file) {
  return file->console ? putchar(c) : EOF;
}

int putc(int c, FILE *file) { return fputc(c, file); }

int fputs(const char *text, FILE *file) {
  if (!file->console) return EOF;
  while (*text) putchar(*text++);
  return 0;
}

int vfprintf(FILE *file, const char *spec, va_list args) {
  return file->console ? vprintf(spec, args) : -1;
}

int fprintf(FILE *file, const char *spec, ...) {
  va_list args;
  va_start(args, spec);
  int length = vfprintf(file, spec, args);
  va_end(args);
  return length;
}

static int value(char c) {
  if (c >= '0' && c <= '9') return c - '0';
  if ((c | 32) >= 'a' && (c | 32) <= 'f') return (c | 32) - 'a' + 10;
  return 99;
}

static int space(char c) { return c == ' ' || (c >= '\t' && c <= '\r'); }

/* Reads %d, %i, %o and %x into ints, matching the text between them. */
int sscanf(const char *text, const char *spec, ...) {
  va_list args;
  va_start(args, spec);
  int matched = 0;
  for (; *spec; spec++) {
    if (space(*spec)) {
      while (space(*text)) text++;
      continue;
    }
    if (*spec != '%') {
      if (*text++ != *spec) break;
      continue;
    }
    spec++;
    while (space(*text)) text++;
    int negative = *text == '-';
    if (*text == '-' || *text == '+') text++;
    int base = *spec == 'x' ? 16 : *spec == 'o' ? 8 : 10;
    if (*spec == 'i' && text[0] == '0') {
      base = (text[1] | 32) == 'x' ? 16 : 8;
      if (base == 16) text += 2;
    }
    if (value(*text) >= base) break;
    unsigned number = 0;
    for (; value(*text) < base; text++) number = number * base + value(*text);
    *va_arg(args, int *) = negative ? -(int)number : (int)number;
    matched++;
  }
  va_end(args);
  return matched;
}
