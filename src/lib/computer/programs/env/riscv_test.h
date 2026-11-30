/*
 * A bare environment for the official riscv-tests: no CSRs, traps or tohost,
 * which the gate core doesn't have. A test ends at `ecall` with gp at 1 when
 * it passes, or at (case << 1) | 1 for the first case that failed.
 */
#ifndef RISCV_TEST_H
#define RISCV_TEST_H

#define RVTEST_RV32U
#define RVTEST_RV64U
#define TESTNUM gp

#define RVTEST_CODE_BEGIN \
  .section .text.init;    \
  .align 2;               \
  .globl _start;          \
_start:

#define RVTEST_CODE_END

#define RVTEST_PASS \
  li TESTNUM, 1;    \
  li a0, 0;         \
  ecall

#define RVTEST_FAIL          \
1:                           \
  beqz TESTNUM, 1b;          \
  sll TESTNUM, TESTNUM, 1;   \
  or TESTNUM, TESTNUM, 1;    \
  mv a0, TESTNUM;            \
  ecall

#define EXTRA_DATA

#define RVTEST_DATA_BEGIN \
  EXTRA_DATA              \
  .align 4;               \
  .global begin_signature; \
begin_signature:

#define RVTEST_DATA_END \
  .align 4;             \
  .global end_signature; \
end_signature:

#endif
