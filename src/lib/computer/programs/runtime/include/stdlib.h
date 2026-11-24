#ifndef STDLIB_H
#define STDLIB_H

#include <stddef.h>

void *malloc(size_t size);
void *calloc(size_t count, size_t size);
void free(void *pointer);
int abs(int value);
int atoi(const char *text);
_Noreturn void exit(int code);

#endif
