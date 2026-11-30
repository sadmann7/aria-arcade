export type VmRuntimeKind = "v86" | "demo";

export interface LinuxVmCallbacks {
  onSerialBytes: (bytes: Uint8Array) => void;
  onVgaWrite?: (row: number, col: number, charCode: number) => void;
  onVgaResize?: (cols: number, rows: number) => void;
  onReady?: () => void;
  onError?: (message: string) => void;
}

export interface LinuxVmHandle {
  kind: VmRuntimeKind;
  sendInput: (text: string) => void;
  destroy: () => Promise<void>;
}

const DEMO_BOOT_LINES: readonly string[] = [
  "SeaBIOS (version rel-1.16.2-demo)",
  "early console in extract_kernel",
  "input_data: 0x0140d069",
  "input_len: 0x004e4244",
  "output: 0x01000000",
  "output_len: 0x007a0d84",
  "kernel_total_size: 0x00909000",
  "needed_size: 0x00909000",
  "Decompressing Linux... Parsing ELF... done.",
  "Booting the kernel.",
  "Linux version 5.6.15-demo (buildroot) (gcc 8.4.0) #16 i686 GNU/Linux",
  "x86/fpu: x87 FPU will use FXSAVE",
  "BIOS-provided physical RAM map:",
  "BIOS-e820: [mem 0x0000000000000000-0x000000000009fbff] usable",
  "BIOS-e820: [mem 0x000000000009fc00-0x000000000009ffff] reserved",
  "BIOS-e820: [mem 0x00000000000f0000-0x00000000000fffff] reserved",
  "BIOS-e820: [mem 0x0000000000100000-0x0000000002ffffff] usable",
  "BIOS-e820: [mem 0x0000000003000000-0x0000000003ffffff] reserved",
  "printk: bootconsole [earlyser0] enabled",
  "Notice: NX (Execute Disable) protection cannot be enabled: non-PAE kernel!",
  "DMI not present or invalid.",
  "tsc: Detected 1000.000 MHz processor",
  "last_pfn = 0x3000 max_arch_pfn = 0x100000",
  "initial memory mapped: [mem 0x00000000-0x01bfffff]",
  "RAMDISK: [mem 0x02a00000-0x02ffffff]",
  "Zone ranges:",
  "  DMA      [mem 0x0000000000001000-0x0000000000ffffff]",
  "  Normal   [mem 0x0000000001000000-0x0000000002ffffff]",
  "Movable zone start for each node",
  "Early memory node ranges",
  "  node   0: [mem 0x0000000000001000-0x000000000009efff]",
  "  node   0: [mem 0x0000000000100000-0x0000000002ffffff]",
  "Initmem setup node 0 [mem 0x0000000000001000-0x0000000002ffffff]",
  "Built 1 zonelists, mobility grouping on. Total pages: 12190",
  "Kernel command line: tsc=reliable mitigations=off console=ttyS0 console=tty0",
  "Dentry cache hash table entries: 8192 (order: 3, 32768 bytes, linear)",
  "Inode-cache hash table entries: 4096 (order: 2, 16384 bytes, linear)",
  "mem auto-init: stack:off, heap alloc:off, heap free:off",
  "Initializing HighMem for node 0 (00000000:00000000)",
  "Memory: 41920K/48764K available (4055K kernel code, 1131K rwdata)",
  "virtual kernel memory layout:",
  "    fixmap  : 0xffd36000 - 0xfffff000   (2852 kB)",
  "    vmalloc : 0xc3800000 - 0xffd34000   ( 965 MB)",
  "    lowmem  : 0xc0000000 - 0xc3000000   (  48 MB)",
  "      .init : 0xc1511000 - 0xc1795000   (2576 kB)",
  "      .data : 0xc13f5f80 - 0xc1510d20   (1131 kB)",
  "      .text : 0xc1000000 - 0xc13f5f80   (4055 kB)",
  "Checking if this processor honours the WP bit even in supervisor mode...Ok.",
  "SLUB: HWalign=64, Order=0-3, MinObjects=0, CPUs=1, Nodes=1",
  "NR_IRQS: 16, nr_irqs: 16, preallocated irqs: 16",
  "random: crng done (trusting CPU's manufacturer)",
  "Console: colour VGA+ 80x25",
  "printk: console [tty0] enabled",
  "Calibrating delay loop (skipped) preset value.. 2000.00 BogoMIPS",
  "pid_max: default: 32768 minimum: 301",
  "Mount-cache hash table entries: 1024 (order: 0, 4096 bytes, linear)",
  "Mountpoint-cache hash table entries: 1024 (order: 0, 4096 bytes, linear)",
  "CPU: Intel Pentium III (Katmai) (family: 0x6, model: 0x7, stepping: 0x3)",
  "Performance Events: p6 PMU driver.",
  "clocksource: jiffies: mask: 0xffffffff max_cycles: 0xffffffff",
  "futex hash table entries: 256 (order: -1, 3072 bytes, linear)",
  "NET: Registered protocol family 16",
  "PCI: PCI BIOS revision 2.10 entry at 0xfd130, last bus=0",
  "PCI: Using configuration type 1 for base access",
  "SCSI subsystem initialized",
  "PCI: Probing PCI hardware",
  "PCI: Probing PCI hardware (bus 00)",
  "pci 0000:00:01.1: legacy IDE quirk: reg 0x10: [io  0x01f0-0x01f7]",
  "pci 0000:00:01.1: legacy IDE quirk: reg 0x14: [io  0x03f6]",
  "pci 0000:00:01.1: legacy IDE quirk: reg 0x18: [io  0x0170-0x0177]",
  "pci 0000:00:01.1: legacy IDE quirk: reg 0x1c: [io  0x0376]",
  "pci 0000:00:02.0: vgaarb: setting as boot VGA device",
  "vgaarb: loaded",
  "clocksource: Switched to clocksource tsc",
  "NET: Registered protocol family 2",
  "tcp_listen_portaddr_hash hash table entries: 512 (order: 0, 4096 bytes)",
  "TCP established hash table entries: 1024 (order: 0, 4096 bytes)",
  "TCP bind hash table entries: 1024 (order: 0, 4096 bytes)",
  "TCP: Hash tables configured (established 1024 bind 1024)",
  "UDP hash table entries: 256 (order: 0, 4096 bytes, linear)",
  "NET: Registered protocol family 1",
  "RPC: Registered named UNIX socket transport module.",
  "RPC: Registered udp transport module.",
  "RPC: Registered tcp transport module.",
  "Trying to unpack rootfs image as initramfs...",
  "Freeing initrd memory: 6144K",
  "workingset: timestamp_bits=30 max_order=14 bucket_order=0",
  "9p: Installing v9fs 9p2000 file system support",
  "io scheduler mq-deadline registered",
  "Serial: 8250/16550 driver, 4 ports, IRQ sharing disabled",
  "00:00: ttyS0 at I/O 0x03f8 (irq = 4, base_baud = 115200) is a 16550A",
  "Non-volatile memory driver v1.3",
  "Uniform Multi-Platform E-IDE driver",
  "piix 0000:00:01.1: IDE controller (0x8086:0x7010 rev 0x00)",
  "ne2k-pci.c:v1.03 9/22/2003 D. Becker/P. Gortmaker",
  "ne2k-pci 0000:00:05.0: found PCI INT A -> IRQ 10",
  "ne2k-pci 0000:00:05.0 eth0: RealTek RTL-8029 found at 0xc000, IRQ 10",
  "i8042: PNP: No PS/2 controller found.",
  "i8042: Probing ports directly.",
  "serio: i8042 KBD port at 0x60,0x64 irq 1",
  "serio: i8042 AUX port at 0x60,0x64 irq 12",
  "NET: Registered protocol family 10",
  "input: AT Translated Set 2 keyboard as /devices/platform/i8042/serio0/input",
  "Segment Routing with IPv6",
  "NET: Registered protocol family 17",
  "9pnet: Installing 9P2000 support",
  "sched_clock: Marking stable (1172326217, 18485301)",
  "Freeing unused kernel image (initmem) memory: 2576K",
  "Write protecting kernel text and read-only data: 4920k",
  "Run /init as init process",
  "Demo Kernel Shell active (run pnpm setup:linux for real v86 x86 Linux).",
  "~% ",
];

function encodeAscii(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) {
    bytes[i] = text.charCodeAt(i) & 0xff;
  }
  return bytes;
}

function executeDemoCommand(rawCommand: string): string {
  const cmd = rawCommand.trim();
  if (!cmd) return "";
  if (cmd === "uname -a" || cmd === "uname") {
    return "Linux demo-kernel 5.6.15 #16 i686 GNU/Linux\r\n";
  }
  if (cmd === "ls" || cmd === "ls /") {
    return "bin      init     linuxrc  opt      root     shm      usr\r\ndev      lib      media    proc     run      sys      var\r\netc      lib32    mnt      pts      sbin     tmp\r\n";
  }
  if (cmd === "cat /proc/cpuinfo" || cmd.startsWith("cat /proc/cpuinfo")) {
    return [
      "processor\t: 0",
      "vendor_id\t: GenuineIntel",
      "cpu family\t: 6",
      "model name\t: Pentium III (Katmai) [Demo Shell]",
      "cpu MHz\t\t: 1000.000",
      "cache size\t: 6144 KB",
      "",
    ].join("\r\n");
  }
  if (cmd === "free -m" || cmd === "free") {
    return [
      "              total        used        free      shared  buff/cache   available",
      "Mem:             41           3          33           5           5          32",
      "Swap:             0           0           0",
      "",
    ].join("\r\n");
  }
  if (cmd.startsWith("dmesg")) {
    return `${DEMO_BOOT_LINES.slice(8, 16).join("\r\n")}\r\n`;
  }
  if (cmd === "pwd") return "/root\r\n";
  if (cmd === "whoami") return "root\r\n";
  if (cmd === "id") return "uid=0(root) gid=0(root) groups=0(root)\r\n";
  if (cmd === "clear") return "\x1b[H\x1b[2J";
  if (cmd.startsWith("echo ")) return `${cmd.slice(5)}\r\n`;
  if (cmd === "help") {
    return "Commands: uname -a, ls /, cat /proc/cpuinfo, free -m, dmesg, pwd, id, echo, clear\r\n";
  }
  return `sh: ${cmd.split(/\s+/)[0]}: not found\r\n`;
}

export function createDemoShell(callbacks: LinuxVmCallbacks): LinuxVmHandle {
  let lineBuffer = "";
  let isDestroyed = false;

  const emit = (text: string) => {
    if (isDestroyed) return;
    callbacks.onSerialBytes(encodeAscii(text));
  };

  const boot = () => {
    lineBuffer = "";
    callbacks.onVgaResize?.(80, 25);
    emit(DEMO_BOOT_LINES.join("\r\n"));
    callbacks.onReady?.();
  };

  const handleChar = (char: string) => {
    if (char === "\r" || char === "\n") {
      emit("\r\n");
      const output = executeDemoCommand(lineBuffer);
      lineBuffer = "";
      if (output) emit(output);
      emit("~% ");
      return;
    }
    if (char === "\x7f" || char === "\b") {
      if (lineBuffer.length > 0) {
        lineBuffer = lineBuffer.slice(0, -1);
        emit("\b \b");
      }
      return;
    }
    if (char === "\x03") {
      lineBuffer = "";
      emit("^C\r\n~% ");
      return;
    }
    if (char === "\x0c") {
      lineBuffer = "";
      emit("\x1b[H\x1b[2J~% ");
      return;
    }
    if (char >= " " && char <= "~") {
      lineBuffer += char;
      emit(char);
    }
  };

  queueMicrotask(() => {
    if (!isDestroyed) boot();
  });

  return {
    kind: "demo",
    sendInput: (text: string) => {
      if (isDestroyed) return;
      for (const char of text) {
        handleChar(char);
      }
    },
    destroy: async () => {
      isDestroyed = true;
    },
  };
}
