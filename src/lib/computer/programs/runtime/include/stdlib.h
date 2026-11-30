#ifndef STDLIB_H
#define STDLIB_H

#include <stddef.h>

void *malloc(size_t size);
void *calloc(size_t count, size_t size);
void *realloc(void *pointer, size_t size);
void free(void *pointer);
int abs(int value);
int atoi(const char *text);
long strtol(const char *text, char **end, int base);
char *getenv(const char *name);
int system(const char *command);
_Noreturn void exit(int code);
_Noreturn void abort(void);

#endif
