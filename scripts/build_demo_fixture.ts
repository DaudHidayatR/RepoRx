declare const Bun: { write(path: string, data: Uint8Array): Promise<number> };
// Deterministic demo fixture builder — P2-B.
// Produces public/demo-repository.zip: STORE (no compression), fixed timestamps,
// fixed order, so the ZIP is byte-stable across machines and runs.
// Expected findings (exactly 8): GHA-001, GHA-002, GHA-004, SEC-002, DOC-002, DOC-003, REP-002, DEP-002.
const FILES = [
  ['.github/workflows/build.yml',
`name: Build

on:
  push:
    branches: [main]

permissions: write-all

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Build
        run: npm run build
`],
  ['.github/workflows/release.yml',
`name: Release

on:
  release:
    types: [published]

jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - uses: third-party/example-action@v4
      - name: Announce
        run: echo "Released \${{ github.event.pull_request.title }}"
`],
  ['src/config.ts',
`// Demo application configuration. All values below are synthetic.
export const APP_NAME = "reporx-demo";
export const FEATURE_FLAGS = { newUi: true };
export const MAX_UPLOAD_BYTES = 5_000_000;
`],
  ['Dockerfile',
`FROM node:latest
WORKDIR /app
COPY . .
RUN chmod -R 777 /app
USER node
CMD ["node", "server.js"]
`],
  ['package.json',
`{
  "name": "reporx-demo-repository",
  "version": "1.0.0",
  "private": true,
  "description": "Synthetic repository for RepoRx demonstration. Contains no real credentials.",
  "scripts": { "build": "tsc", "start": "node server.js" },
  "dependencies": {
    "left-pad": "*"
  }
}
`],
  ['package-lock.json',
`{
  "name": "reporx-demo-repository",
  "version": "1.0.0",
  "lockfileVersion": 3,
  "requires": true,
  "packages": {
    "": { "name": "reporx-demo-repository", "version": "1.0.0", "dependencies": { "left-pad": "*" } },
    "node_modules/left-pad": { "version": "1.3.0", "resolved": "https://registry.npmjs.org/left-pad/-/left-pad-1.3.0.tgz", "integrity": "sha512-XI5MPzVNApjAyhQzphX8BkmKsKUxD4LdyK24iZeQGinBN9yTQT3bFlCBy/aVx2HrNcqQGsdot8yNrjeoFkctbA==", "dev": false }
  }
}
`],
  ['.github/dependabot.yml',
`version: 2
updates:
  - package-ecosystem: npm
    directory: "/"
    schedule: { interval: weekly }
`],
  ['SECURITY.md',
`# Security Policy

This is a synthetic demo repository. Report issues by opening a GitHub issue.
`],
  ['.env',
`# Synthetic demo values. These are intentionally invalid for real providers.
REPORX_SYNTHETIC_TEST_SECRET=ghp_DEMO0000000000000000000000000000000000
FEATURE_FLAG_X=disabled
`],
  ['README.md',
`# RepoRx Demo Repository

This is a **synthetic** repository bundled with RepoRx for demonstration.

It contains controlled, fake security issues and no live credentials.
Any token-shaped value here is intentionally invalid (see the DEMO prefix).
`],
] as const;

const encoder = new TextEncoder();
// DOS date/time: 2026-01-01 00:00:00 -> (year-1980)<<9|1<<5, time 0
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5);
const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function u16(v: number): number[] { return [v & 255, (v >>> 8) & 255]; }
function u32(v: number): number[] { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }

export function buildDemoZip(): Uint8Array<ArrayBuffer> {
  const local: number[] = [], central: number[] = [], offsets: number[] = [];
  FILES.forEach(([name, body], i) => {
    const nameBytes = encoder.encode(name), data = encoder.encode(body), crc = crc32(data);
    const lfh = [0x50, 0x4b, 3, 4, ...u16(20), ...u16(0), ...u16(0), ...u16(DOS_DATE), ...u16(0),
      ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nameBytes.length), ...u16(0)];
    offsets[i] = local.length;
    local.push(...lfh, ...nameBytes, ...data);
    central.push(0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(DOS_DATE), ...u16(0),
      ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nameBytes.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offsets[i]), ...nameBytes);
  });
  const cdOffset = local.length, cdSize = central.length;
  const eocd = [0x50, 0x4b, 5, 6, ...u16(0), ...u16(0), ...u16(FILES.length), ...u16(FILES.length), ...u32(cdSize), ...u32(cdOffset), ...u16(0)];
  const all = [...local, ...central, ...eocd];
  const out = new Uint8Array(new ArrayBuffer(all.length));
  out.set(all);
  return out;
}

// Direct-run mode: `bun scripts/build_demo_fixture.ts`
if (import.meta.main) {
  const zip = buildDemoZip();
  await Bun.write(new URL('../public/demo-repository.zip', import.meta.url).pathname, zip);
  console.log('public/demo-repository.zip written,', zip.length, 'bytes');
}

