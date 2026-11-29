import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";

const here = import.meta.dirname;
const root = resolve(here, "../../../..");
const cache = join(root, ".cache", "linux-grid");
const output = join(root, "public", "linux-grid", "engine");
const staging = join(cache, "engine-staging");

const v86Version = "0.5.494";
const v86Commit = "3d290f2fcdde31e41a70374fc87fc6ba19bc6849";

const artifacts = {
  v86Tarball: {
    file: `v86-${v86Version}.tgz`,
    url: `https://registry.npmjs.org/v86/-/v86-${v86Version}.tgz`,
    sha256: "dca62ce13eed80cb3733251103c3770d3ef6e778bdff73cde429b885efef95d4",
  },
  seabios: {
    file: "seabios.bin",
    url: `https://raw.githubusercontent.com/copy/v86/${v86Commit}/bios/seabios.bin`,
    sha256: "73e3f359102e3a9982c35fce98eb7cd08f18303ac7f1ba6ebfbe6cdc1c244d98",
  },
  vgabios: {
    file: "vgabios.bin",
    url: `https://raw.githubusercontent.com/copy/v86/${v86Commit}/bios/vgabios.bin`,
    sha256: "a4bc0d80cc3ca028c73dafa8fee396b8d054ce87ebd8abfbd31b06b437607880",
  },
  seabiosLicense: {
    file: "SEABIOS-LICENSE.txt",
    url: `https://raw.githubusercontent.com/copy/v86/${v86Commit}/bios/COPYING.LESSER`,
    sha256: "a853c2ffec17057872340eee242ae4d96cbf2b520ae27d903e1b2fef1a5f9d1c",
  },
  buildrootKernel: {
    file: "buildroot-bzimage.bin",
    url: "https://i.copy.sh/buildroot-bzimage.bin",
    sha256: "7befbaea31e249d9a518c4b95fa42b2a193d0e3de46250d617cbdeb866ee28b0",
  },
};

function sha256(data) {
  return createHash("sha256").update(data).digest("hex");
}

function downloadFile(url, destination) {
  execFileSync(
    "curl",
    ["-fsSL", "--http1.1", "--retry", "3", "-o", destination, url],
    { stdio: "inherit" },
  );
}

// A file only reaches its final path after its SHA-256 checksum matches.
function ensureVerifiedFile({ path, url, expectedSha256 }) {
  if (existsSync(path)) {
    if (sha256(readFileSync(path)) === expectedSha256) return;
    rmSync(path);
  }
  const partial = `${path}.part`;
  rmSync(partial, { force: true });
  try {
    downloadFile(url, partial);
    const digest = sha256(readFileSync(partial));
    if (digest !== expectedSha256) {
      throw new Error(`Checksum mismatch for ${path}: ${digest}`);
    }
    renameSync(partial, path);
  } finally {
    rmSync(partial, { force: true });
  }
}

function replaceDirectory(sourceDir, targetDir) {
  const previous = `${targetDir}.previous`;
  rmSync(previous, { recursive: true, force: true });
  const hadTarget = existsSync(targetDir);
  if (hadTarget) renameSync(targetDir, previous);
  try {
    renameSync(sourceDir, targetDir);
  } catch (error) {
    if (hadTarget) renameSync(previous, targetDir);
    throw error;
  }
  rmSync(previous, { recursive: true, force: true });
}

function extractTarEntry(tarball, entry) {
  return execFileSync("tar", ["-xOzf", tarball, entry], {
    maxBuffer: 64 * 1024 * 1024,
  });
}

mkdirSync(cache, { recursive: true });
rmSync(staging, { recursive: true, force: true });
mkdirSync(staging, { recursive: true });
mkdirSync(dirname(output), { recursive: true });

for (const entry of Object.values(artifacts)) {
  ensureVerifiedFile({
    path: join(cache, entry.file),
    url: entry.url,
    expectedSha256: entry.sha256,
  });
}

const tarballPath = join(cache, artifacts.v86Tarball.file);
writeFileSync(
  join(staging, "libv86.mjs"),
  extractTarEntry(tarballPath, "package/build/libv86.mjs"),
);
writeFileSync(
  join(staging, "v86.wasm"),
  extractTarEntry(tarballPath, "package/build/v86.wasm"),
);
writeFileSync(
  join(staging, "V86-LICENSE.txt"),
  extractTarEntry(tarballPath, "package/LICENSE"),
);

copyFileSync(join(cache, artifacts.seabios.file), join(staging, "seabios.bin"));
copyFileSync(join(cache, artifacts.vgabios.file), join(staging, "vgabios.bin"));
copyFileSync(
  join(cache, artifacts.seabiosLicense.file),
  join(staging, "SEABIOS-LICENSE.txt"),
);
copyFileSync(
  join(cache, artifacts.buildrootKernel.file),
  join(staging, "buildroot-bzimage.bin"),
);
copyFileSync(join(here, "LICENSE"), join(staging, "LICENSE"));

writeFileSync(
  join(staging, "LINUX-LICENSE.txt"),
  [
    "Buildroot x86 Linux kernel & BusyBox initramfs (buildroot-bzimage.bin)",
    "",
    "Source provenance:",
    `- Upstream binary: ${artifacts.buildrootKernel.url}`,
    `- SHA-256: ${artifacts.buildrootKernel.sha256}`,
    `- v86 Buildroot build scripts: https://github.com/copy/v86/tree/${v86Commit}/tools/docker/buildroot`,
    "- Linux kernel upstream source: https://www.kernel.org/",
    "- BusyBox upstream source: https://busybox.net/",
    "- Buildroot upstream source: https://buildroot.org/",
    "",
    "License: GNU General Public License, version 2 (GPL-2.0).",
    "See LICENSE in this directory for the complete GPL-2.0 text.",
    "",
  ].join("\n"),
);

writeFileSync(
  join(staging, "engine.json"),
  `${JSON.stringify(
    {
      v86: {
        version: v86Version,
        commit: v86Commit,
        license: "BSD-2-Clause",
      },
      bios: {
        seabios: "seabios.bin",
        vgabios: "vgabios.bin",
        license: "LGPL-3.0",
      },
      kernel: {
        image: "buildroot-bzimage.bin",
        sha256: artifacts.buildrootKernel.sha256,
        license: "GPL-2.0",
      },
      licenses: [
        "LICENSE",
        "V86-LICENSE.txt",
        "SEABIOS-LICENSE.txt",
        "LINUX-LICENSE.txt",
      ],
    },
    null,
    2,
  )}\n`,
);

replaceDirectory(staging, output);
console.log(`v86 and Buildroot Linux are ready in ${output}.`);
