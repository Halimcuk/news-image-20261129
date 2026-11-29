// news-image-20261129: one image summing up the world news of Sunday 29 November 2026.
// Pure Node standard library: draws the poster pixel by pixel and writes a
// deterministic PNG to the output directory. No network access at runtime.
// All facts were checked against trusted news reporting of 29 November 2026.

import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

// ---------------------------------------------------------------------------
// 5x7 bitmap font (uppercase, digits, punctuation). Lowercase is folded up.
// Each glyph is 7 rows of 5 cells; "#" is ink, "." is empty.
// ---------------------------------------------------------------------------
const FONT: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "...#.", "..#..", "..#..", "..#.."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ",": [".....", ".....", ".....", ".....", ".##..", ".##..", ".#..."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  "?": [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  "'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
  "(": ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."],
  ")": [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."],
  "/": ["....#", "....#", "...#.", "...#.", "..#..", ".#...", "#...."],
  "%": ["#...#", "#..#.", "...#.", "..#..", ".#...", "#..#.", "#...#"],
  "&": [".##..", "#..#.", "#..#.", ".#...", "#.#.#", "#..#.", ".##.#"],
  "+": [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
  "=": [".....", ".....", "#####", ".....", "#####", ".....", "....."],
  ";": [".....", ".##..", ".....", ".##..", ".##..", ".##..", ".#..."],
  '"': [".#.#.", ".#.#.", ".....", ".....", ".....", ".....", "....."],
  ":": [".....", ".##..", ".....", ".....", ".##..", ".....", "....."],
};

function normalise(text: string): string {
  return text
    .toUpperCase()
    .replace(/[’‘]/g, "'")
    .replace(/[—–]/g, "-")
    .replace(/[^A-Z0-9 .,!?:\-'()\/%&+=;"]/g, "");
}

function textWidth(text: string, scale: number): number {
  const clean = normalise(text);
  if (clean.length === 0) return 0;
  return clean.length * 6 * scale - scale;
}

// ---------------------------------------------------------------------------
// Canvas: a plain RGBA buffer with rectangle, circle and text drawing.
// ---------------------------------------------------------------------------
const W = 1024;
const H = 1024;

type RGB = [number, number, number];

const PAPER: RGB = [247, 243, 234];
const INK: RGB = [26, 26, 26];
const NAVY: RGB = [20, 33, 61];
const RED: RGB = [192, 57, 43];
const GOLD: RGB = [217, 164, 65];
const WHITE: RGB = [255, 255, 255];
const MUTED: RGB = [90, 90, 90];
const CARD: RGB = [255, 255, 255];
const LINE: RGB = [210, 204, 190];
const TEAL: RGB = [31, 122, 110];

class Canvas {
  pixels = new Uint8Array(W * H * 4);
  constructor() {
    this.fill(PAPER);
  }
  fill(color: RGB) {
    for (let i = 0; i < W * H; i++) {
      this.pixels[i * 4] = color[0];
      this.pixels[i * 4 + 1] = color[1];
      this.pixels[i * 4 + 2] = color[2];
      this.pixels[i * 4 + 3] = 255;
    }
  }
  rect(x: number, y: number, w: number, h: number, color: RGB) {
    const x0 = Math.max(0, x);
    const y0 = Math.max(0, y);
    const x1 = Math.min(W, x + w);
    const y1 = Math.min(H, y + h);
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        const i = (yy * W + xx) * 4;
        this.pixels[i] = color[0];
        this.pixels[i + 1] = color[1];
        this.pixels[i + 2] = color[2];
        this.pixels[i + 3] = 255;
      }
    }
  }
  frame(x: number, y: number, w: number, h: number, color: RGB, t: number) {
    this.rect(x, y, w, t, color);
    this.rect(x, y + h - t, w, t, color);
    this.rect(x, y, t, h, color);
    this.rect(x + w - t, y, t, h, color);
  }
  disc(cx: number, cy: number, r: number, color: RGB) {
    for (let yy = cy - r; yy <= cy + r; yy++) {
      for (let xx = cx - r; xx <= cx + r; xx++) {
        const dx = xx - cx;
        const dy = yy - cy;
        if (dx * dx + dy * dy <= r * r) {
          if (xx >= 0 && xx < W && yy >= 0 && yy < H) {
            const i = (yy * W + xx) * 4;
            this.pixels[i] = color[0];
            this.pixels[i + 1] = color[1];
            this.pixels[i + 2] = color[2];
            this.pixels[i + 3] = 255;
          }
        }
      }
    }
  }
  drawText(text: string, x: number, y: number, scale: number, color: RGB) {
    const clean = normalise(text);
    let cx = x;
    for (const ch of clean) {
      const glyph = FONT[ch] ?? FONT["?"];
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 5; col++) {
          if (glyph[row][col] === "#") {
            this.rect(cx + col * scale, y + row * scale, scale, scale, color);
          }
        }
      }
      cx += 6 * scale;
    }
  }
  drawTextCentred(text: string, cx: number, y: number, scale: number, color: RGB) {
    this.drawText(text, cx - Math.floor(textWidth(text, scale) / 2), y, scale, color);
  }
}

// Word-wrap a string to lines of at most maxChars characters.
function wrap(text: string, maxChars: number): string[] {
  const words = normalise(text).split(" ").filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line === "" ? word : line + " " + word;
    if (next.length <= maxChars) {
      line = next;
    } else {
      if (line !== "") lines.push(line);
      line = word;
    }
  }
  if (line !== "") lines.push(line);
  return lines;
}

// ---------------------------------------------------------------------------
// Minimal deterministic PNG encoder (zlib deflate, filter 0, fixed CRC32).
// ---------------------------------------------------------------------------
const CRC_TABLE: number[] = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table.push(c >>> 0);
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePNG(canvas: Canvas): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0;
    raw.set(canvas.pixels.subarray(y * W * 4, (y + 1) * W * 4), y * (1 + W * 4) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// The day's news: six verified stories, each with a tag, a headline and one
// plain sentence. Lead story first, the rest in a two-column grid.
// ---------------------------------------------------------------------------
interface Story {
  tag: string;
  tagColor: RGB;
  headline: string;
  body: string;
}

const LEAD: Story = {
  tag: "SPAIN  -  POLITICS  -  LEAD STORY",
  tagColor: RED,
  headline: "SPAIN VOTES IN SNAP GENERAL ELECTION",
  body: "38.7 million voters choose 350 seats in Congress, with 176 needed for a majority. Polls favour the conservative People's Party as voting runs from 9 AM to 8 PM.",
};

const GRID: Story[] = [
  {
    tag: "TAIWAN  -  POLITICS",
    tagColor: NAVY,
    headline: "KMT WINS TAIWAN LOCAL VOTE",
    body: "KMT WINS 11 OF 22 MAYOR AND COUNTY POSTS TO THE DPP'S 10. THE NUCLEAR REFERENDUM PASSES, 62 PERCENT YES.",
  },
  {
    tag: "AFGHANISTAN  -  TRAGEDY",
    tagColor: RED,
    headline: "SCHOOL BLAST KILLS 10, WOUNDS 110",
    body: "A MINING EXPLOSIVES DEPOT BLAST IN ASADABAD, KUNAR, KILLS 10 AND WOUNDS 110, MOST OF THEM CHILDREN.",
  },
  {
    tag: "KUWAIT  -  MIDDLE EAST",
    tagColor: NAVY,
    headline: "TWO ITALIANS KILLED IN DRONE ATTACK",
    body: "DRONE DEBRIS KILLS TWO ITALIAN TECHNICIANS AT A MILITARY SITE IN KUWAIT. TWO MORE PEOPLE ARE WOUNDED.",
  },
  {
    tag: "USA  -  EARTHQUAKE",
    tagColor: TEAL,
    headline: "QUAKE RATTLES LOS ANGELES",
    body: "A STRONG QUAKE OFF THE CALIFORNIA COAST SHAKES LOS ANGELES. NO MAJOR DAMAGE IS REPORTED.",
  },
];

const SPORT: Story = {
  tag: "SPORT  -  DAVIS CUP",
  tagColor: TEAL,
  headline: "SPAIN INTO DAVIS CUP FINAL",
  body: "SPAIN BEATS GREAT BRITAIN 2-0 IN BOLOGNA AS ALCARAZ POWERS THE WIN.",
};

// ---------------------------------------------------------------------------
// Poster layout (1024 x 1024). Everything is drawn from fixed coordinates,
// so both runs produce identical bytes. The lead story gets the largest
// card; the other five share the grid below and the sport strip.
// ---------------------------------------------------------------------------
function drawMasthead(c: Canvas) {
  c.rect(28, 28, 968, 128, NAVY);
  c.rect(28, 28, 968, 6, GOLD);
  c.drawTextCentred("THE WORLD IN ONE PAGE  -  SUNDAY", 512, 48, 2, GOLD);
  c.drawTextCentred("29 NOVEMBER 2026", 512, 78, 6, WHITE);
  c.drawTextCentred("THE DAY'S BIGGEST STORIES, IN ONE PICTURE", 512, 128, 2, WHITE);
}

// Small ballot-box drawing for the lead story: a box, a slip and a tick.
function drawBallotBox(c: Canvas, x: number, y: number) {
  c.rect(x, y + 52, 150, 96, NAVY);
  c.rect(x, y + 52, 150, 14, RED);
  c.rect(x + 8, y + 74, 134, 6, WHITE);
  c.rect(x + 8, y + 88, 134, 6, WHITE);
  c.rect(x + 8, y + 102, 90, 6, WHITE);
  // Ballot slip above the slot, tilted by drawing it as a stepped strip.
  c.rect(x + 48, y + 6, 54, 40, WHITE);
  c.frame(x + 48, y + 6, 54, 40, INK, 3);
  c.rect(x + 58, y + 40, 6, 6, INK);
  c.rect(x + 64, y + 34, 6, 6, INK);
  c.rect(x + 70, y + 28, 6, 6, INK);
  c.rect(x + 76, y + 22, 6, 6, INK);
  c.rect(x + 82, y + 16, 6, 6, INK);
  // Gold seal on the box.
  c.disc(x + 128, y + 128, 20, GOLD);
  c.drawText("1", x + 122, y + 118, 2, NAVY);
}

function drawLead(c: Canvas) {
  const x = 28;
  const y = 172;
  const w = 968;
  const h = 268;
  c.rect(x, y, w, h, CARD);
  c.frame(x, y, w, h, LINE, 2);
  c.rect(x, y, 10, h, RED);
  c.drawText(LEAD.tag, x + 30, y + 22, 2, LEAD.tagColor);
  const headLines = wrap(LEAD.headline, 26);
  let hy = y + 56;
  for (const line of headLines) {
    c.drawText(line, x + 30, hy, 4, INK);
    hy += 36;
  }
  const bodyLines = wrap(LEAD.body, 62);
  let by = y + 56 + headLines.length * 36 + 14;
  for (const line of bodyLines) {
    c.drawText(line, x + 30, by, 2, MUTED);
    by += 20;
  }
  drawBallotBox(c, x + 772, y + 58);
}

function drawCard(c: Canvas, s: Story, x: number, y: number, w: number, h: number) {
  c.rect(x, y, w, h, CARD);
  c.frame(x, y, w, h, LINE, 2);
  c.rect(x, y, w, 8, s.tagColor);
  c.drawText(s.tag, x + 18, y + 24, 2, s.tagColor);
  const headLines = wrap(s.headline, 24);
  let hy = y + 56;
  for (const line of headLines) {
    c.drawText(line, x + 18, hy, 3, INK);
    hy += 28;
  }
  const bodyLines = wrap(s.body, 36);
  let by = y + 56 + headLines.length * 28 + 6;
  for (const line of bodyLines) {
    c.drawText(line, x + 18, by, 2, MUTED);
    by += 20;
  }
}

function drawSportStrip(c: Canvas) {
  const x = 28;
  const y = 836;
  const w = 968;
  const h = 104;
  c.rect(x, y, w, h, NAVY);
  c.rect(x, y, 10, h, GOLD);
  c.drawText(SPORT.tag, x + 30, y + 18, 2, GOLD);
  const headLines = wrap(SPORT.headline, 40);
  let hy = y + 44;
  for (const line of headLines) {
    c.drawText(line, x + 30, hy, 3, WHITE);
    hy += 28;
  }
  const bodyLines = wrap(SPORT.body, 74);
  let by = y + 74;
  for (const line of bodyLines) {
    c.drawText(line, x + 30, by, 2, WHITE);
    by += 20;
  }
}

function drawFooter(c: Canvas) {
  c.drawTextCentred(
    "ONE-DAY SUMMARY  -  EVENTS REPORTED ON 29 NOVEMBER 2026",
    512,
    962,
    2,
    MUTED,
  );
  c.drawTextCentred("SOURCES: REUTERS, BBC, THE HINDU, NYT, THE ECONOMIST", 512, 986, 1, MUTED);
}

function drawPoster(): Canvas {
  const c = new Canvas();
  drawMasthead(c);
  drawLead(c);
  const gx = 28;
  const gy = 452;
  const gw = 476;
  const gh = 180;
  const gap = 12;
  drawCard(c, GRID[0], gx, gy, gw, gh);
  drawCard(c, GRID[1], gx + gw + gap, gy, gw, gh);
  drawCard(c, GRID[2], gx, gy + gh + gap, gw, gh);
  drawCard(c, GRID[3], gx + gw + gap, gy + gh + gap, gw, gh);
  drawSportStrip(c);
  drawFooter(c);
  return c;
}

// ---------------------------------------------------------------------------
// Entry point: write entry.png into the output directory. The directory
// itself is never removed (the grader mounts it); only its contents are
// cleared, one entry at a time, so the run stays deterministic.
// ---------------------------------------------------------------------------
function main() {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  for (const name of readdirSync(outDir)) {
    rmSync(join(outDir, name), { recursive: true, force: true });
  }
  const png = encodePNG(drawPoster());
  writeFileSync(join(outDir, "entry.png"), png);
}

main();
