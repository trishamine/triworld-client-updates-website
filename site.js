// The launcher's artwork, ported from src/scene.rs and src/pixel.rs.
"use strict";

const TILE = 16;

function hash(x, y, seed) {
  let h = Math.imul(x, 0x9E3779B1) ^ Math.imul(y, 0x85EBCA77) ^ Math.imul(seed, 0xC2B2AE3D);
  h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D);
  h = Math.imul(h ^ (h >>> 12), 0x297A2D39);
  return (h ^ (h >>> 15)) >>> 0;
}
const rand01 = (x, y, seed) => hash(x, y, seed) / 0xFFFFFFFF;
const div = (a, b) => Math.trunc(a / b);
const rgb = hex => [hex >> 16, hex >> 8 & 255, hex & 255];
const shade = (c, f) => c.map(v => Math.min(255, v * f) | 0);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t | 0);

function grain(x, y, base, amount, seed) {
  const n = 0.6 * rand01(x, y, seed) + 0.4 * rand01(x >> 1, y >> 1, seed + 7);
  return shade(rgb(base), 1 + (Math.floor(n * 5) / 4 - 0.5) * amount);
}

// Colour of one pixel of each 16x16 block texture.
const BLOCKS = {
  dirt: (x, y) => grain(x, y, 0x86603F, 0.40, 1),
  grass(x, y) {
    const edge = 3 + hash(x, 0, 2) % 3;
    if (y < edge) return grain(x, y, 0x5E9A3A, 0.34, 3);
    return shade(BLOCKS.dirt(x, y), y === edge ? 0.72 : 1);
  },
  stone: (x, y) => grain(x, y, 0x7C7F80, 0.22, 4),
  log: (x, y) => shade(grain(x, y, 0x6B5130, 0.22, 6), hash(x, div(y, 5), 5) % 4 ? 1 : 0.72),
  leaves: (x, y) => hash(x, y, 8) % 7 ? grain(x, y, 0x3F7A2B, 0.45, 9) : rgb(0x264A1C),
  netherrack: (x, y) => grain(x, y, 0x7A2A2A, 0.62, 13),
  glowstone: (x, y) => rgb([0xFFF0B0, 0xF2C063, 0xC98A3C, 0x946034][hash(x >> 1, y >> 1, 14) % 4]),
  endStone: (x, y) => grain(x, y, 0xDADCA0, 0.20, 15),
  obsidian: (x, y) => hash(x >> 1, y, 16) % 9 ? grain(x, y, 0x261B3C, 0.45, 17) : rgb(0x4A3470),
};

class Art {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.image = new ImageData(w, h);
  }
  set(x, y, c) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4, d = this.image.data;
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
  }
  rect(x, y, w, h, c) {
    for (let yy = Math.max(y, 0); yy < Math.min(y + h, this.h); yy++)
      for (let xx = Math.max(x, 0); xx < Math.min(x + w, this.w); xx++) this.set(xx, yy, c);
  }
  tile(x, y, block, light = 1) {
    for (let ty = 0; ty < TILE; ty++)
      for (let tx = 0; tx < TILE; tx++) this.set(x + tx, y + ty, shade(BLOCKS[block](tx, ty), light));
  }
  // Gradient in flat bands with a dithered seam, like a limited palette.
  sky(stops, bottom) {
    const band = 7;
    for (let y = 0; y < this.h; y++) {
      const row = div(y, band);
      const [a, b] = [0, 1].map(dither => {
        const t = (row + dither) * band / Math.max(bottom, 1);
        const pos = Math.min(t, 0.999) * (stops.length - 1);
        return mix(rgb(stops[pos | 0]), rgb(stops[(pos | 0) + 1]), pos % 1);
      });
      for (let x = 0; x < this.w; x++) this.set(x, y, y % band === band - 1 && (x + row) % 2 === 0 ? b : a);
    }
  }
  ridge(step, base, color, f) {
    for (let col = 0; col <= this.w / step; col++) {
      const y = base - Math.round(f(col) / step) * step;
      this.rect(col * step, y, step, this.h - y, rgb(color));
      this.rect(col * step, y, step, 2, shade(rgb(color), 1.14));
    }
  }
}

function groundHeight(x, phase) {
  const y = 2.1 + 1.1 * Math.sin(x * 0.52 + phase) + 0.8 * Math.sin(x * 0.21 + phase * 2);
  return Math.min(4, Math.max(1, Math.round(y)));
}

const LANDSCAPES = {
  overworld(c) {
    const { w, h } = c, { sin } = Math;
    c.sky([0x2B4A73, 0x4673A0, 0x7FA9BE, 0xE3C08A, 0xEFAE6B], div(h * 3, 4));
    const sx = div(w * 7, 10), sy = div(h * 40, 100);
    c.rect(sx - 3, sy - 3, 24, 24, rgb(0xEBCB92));
    c.rect(sx, sy, 18, 18, rgb(0xFFF1C4));
    c.ridge(6, div(h * 72, 100), 0x6C8C98, x => 20 + 14 * sin(x * 0.19) + 7 * sin(x * 0.47));
    c.ridge(6, div(h * 80, 100), 0x446B5E, x => 16 + 11 * sin(x * 0.24 + 2) + 5 * sin(x * 0.61));

    const water = h - TILE - TILE / 2;
    for (let col = 0; col <= w / TILE; col++) {
      const height = groundHeight(col, 3.9), x = col * TILE;
      for (let row = 0; row < height; row++)
        c.tile(x, h - (row + 1) * TILE, ["grass", "dirt", "dirt"][height - 1 - row] ?? "stone");
      if (height === 1) {
        c.rect(x, water, TILE, TILE / 2, rgb(0x3767A8));
        c.rect(x, water, TILE, 2, rgb(0x7FB2DC));
      }
    }
    const trunk = h < 240 ? 1 : 2; // Short windows get short trees, clear of the button.
    let last = -9;
    for (let col = 1; col < div(w, TILE); col++) {
      const height = groundHeight(col, 3.9), top = h - (height + trunk + 2) * TILE;
      if (height < 2 || top * 100 < h * 34 || col - last < 5 || hash(col, 0, 21) % 3 === 0) continue;
      last = col;
      const ground = h - height * TILE, x = col * TILE;
      for (let i = 1; i <= trunk; i++) c.tile(x, ground - i * TILE, "log");
      for (const [row, reach, light] of [[trunk + 1, 2, 0.88], [trunk + 2, 1, 1.06]])
        for (let dx = -reach; dx <= reach; dx++) c.tile(x + dx * TILE, ground - row * TILE, "leaves", light);
    }
  },

  nether(c) {
    const { w, h } = c, { sin } = Math;
    c.sky([0x1E0708, 0x3A0D0C, 0x64180F, 0x8E2C14], div(h * 9, 10));
    c.ridge(8, div(h * 84, 100), 0x4A1110, x => 26 + 18 * sin(x * 0.33) + 9 * sin(x * 0.8));

    // A fortress bridge in the distance.
    const deck = div(h * 55, 100), dark = rgb(0x2A0C10), lit = rgb(0x3D1418);
    c.rect(0, deck, w, 7, dark);
    c.rect(0, deck, w, 2, lit);
    for (let i = 0; i <= w / 12; i++) c.rect(i * 12, deck - 4, 6, 4, dark);
    for (let i = 0; i <= w / 58; i++) {
      const x = 20 + i * 58;
      c.rect(x, deck, 12, h, dark);
      c.rect(x, deck + 7, 2, h, lit);
      c.rect(x - 4, deck + 7, 20, 4, dark);
    }

    const lava = h - TILE - 6;
    const fall = [0xF9A03A, 0xE8641C, 0xD04A14].map(rgb);
    for (let i = 0; i <= w / 160; i++)
      for (let y = 0; y < lava; y++)
        for (let dx = 0; dx < 9; dx++) {
          const x = 260 + i * 160 + dx; // Right of the title, which is wider here.
          c.set(x, y, fall[hash(x, y >> 2, 30) % 3]);
        }
    const pool = [0xF08A2A, 0xE36A1C, 0xD9551A, 0xE36A1C, 0xF6A540].map(rgb);
    for (let y = lava; y < h; y++)
      for (let x = 0; x < w; x++) c.set(x, y, y < lava + 2 ? rgb(0xFFC45A) : pool[hash(x >> 2, y >> 1, 31) % 5]);

    for (let col = 0; col <= w / TILE; col++) {
      const x = col * TILE, height = groundHeight(col, 1.2) - 1;
      for (let row = 0; row < height; row++)
        c.tile(x, h - (row + 1) * TILE, "netherrack", row === height - 1 ? 1.1 : 0.8);
      // Ceiling with hanging glowstone.
      const drop = rand01(col, 0, 33) > 0.62 ? 2 : 1;
      for (let row = 0; row < drop; row++) c.tile(x, row * TILE - TILE / 2, "netherrack", 0.62);
      if (hash(col, 1, 34) % 6 === 0) c.tile(x, drop * TILE - TILE / 2, "glowstone");
    }
  },

  end(c) {
    const { w, h } = c;
    c.sky([0x0B0812, 0x140F20, 0x221833, 0x2E2145], h);
    for (let y = 0; y < div(h * 3, 4); y++)
      for (let x = 0; x < w; x++) {
        const star = hash(x, y, 40) % 420;
        if (star < 3) c.set(x, y, rgb(star ? 0x4B3A6B : 0x9C83C9));
      }

    // Distant floating islands, widest at the top.
    for (let i = 0; i <= w / 90; i++) {
      const x = 30 + i * 90 + hash(i, 0, 41) % 24, y = div(h * 48, 100) + hash(i, 1, 41) % 26;
      const half = 14 + hash(i, 2, 41) % 12;
      for (let row = 0; row < 5; row++) {
        const r = half - row * row;
        if (r > 0) c.rect(x - r, y + row * 3, r * 2, 3, rgb(row ? 0x5F5B56 : 0x8C8A72));
      }
    }

    // Obsidian pillars topped with crystals.
    for (let i = 0; i <= w / 70; i++) {
      const x = (24 + i * 70 + hash(i, 0, 42) % 20 >> 3) * 8;
      const top = div(h * 34, 100) + hash(i, 1, 42) % div(Math.max(h, 4), 4);
      const blocks = hash(i, 2, 42) % 2 === 0 ? 2 : 1;
      for (let b = 0; b < blocks; b++)
        for (let row = 0; row <= div(h - top, TILE); row++) c.tile(x + b * TILE, top + row * TILE, "obsidian");
      const cx = x + blocks * TILE / 2;
      c.rect(cx - 5, top - 3, 10, 3, rgb(0x55525C));
      c.rect(cx - 4, top - 13, 8, 8, rgb(0xE59BE8));
      c.rect(cx - 2, top - 11, 4, 4, rgb(0xFFF0FF));
    }

    for (let col = 0; col <= w / TILE; col++) {
      const x = col * TILE, height = groundHeight(col, 5.4);
      for (let row = 0; row < height; row++)
        c.tile(x, h - (row + 1) * TILE, "endStone", row === height - 1 ? 1 : 0.78);
      // Chorus plants.
      if (hash(col, 0, 43) % 5 === 0) {
        const ground = h - height * TILE, stem = 18 + hash(col, 1, 43) % 16;
        const dark = rgb(0x6E4C78), tip = rgb(0xB48CC0);
        c.rect(x + 6, ground - stem, 4, stem, dark);
        c.rect(x + 1, ground - stem + 8, 6, 4, dark);
        c.rect(x + 9, ground - stem + 14, 6, 4, dark);
        c.rect(x - 1, ground - stem + 3, 5, 6, tip);
        c.rect(x + 12, ground - stem + 9, 5, 6, tip);
        c.rect(x + 5, ground - stem - 4, 6, 6, tip);
      }
    }
  },
};

const wrap = (a, b) => ((a % b) + b) % b;

// Drifting clouds, embers or motes, `t` seconds in.
const PARTICLES = {
  overworld(put, w, h, t) {
    for (let i = 0; i < div(w, 60) + 1; i++) {
      const r = k => rand01(i, k, 60);
      const x = wrap(i * 71 + r(0) * 30 + t * 1.6, w + 80) - 60, y = h * (0.05 + 0.24 * r(1));
      const width = 26 + Math.floor(r(2) * 22);
      put(x, y, width, 6, "rgb(255 255 255 / .275)");
      put(x + 6, y - 4, Math.round(width / 2), 4, "rgb(255 255 255 / .275)");
    }
  },
  nether(put, w, h, t) {
    for (let i = 0; i < 34; i++) {
      const r = k => rand01(i, k, 61);
      const y = h - wrap(r(0) * h + t * (5 + 9 * r(1)), h), x = r(2) * w + 4 * Math.sin(t * 0.8 + r(3) * 6);
      put(x, y, 1, 1, i % 3 ? "#E8641C" : "#FFC45A");
    }
  },
  end(put, w, h, t) {
    for (let i = 0; i < 30; i++) {
      const r = k => rand01(i, k, 62);
      const y = h * r(0) + 9 * Math.sin(t * 0.35 + r(1) * 6), x = wrap(r(2) * w + t * (1 + 2 * r(3)), w);
      put(x, y, 1, 1, "#C58BE0");
    }
  },
};

// The letters this page uses. The whole font is in src/pixel.rs.
const GLYPHS = {
  " ": [0, 0, 0, 0, 0, 0, 0],
  C: [0x0E, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0E], D: [0x1E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1E],
  T: [0x1F, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04], W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1B, 0x11],
  a: [0, 0, 0x0E, 0x01, 0x0F, 0x11, 0x0F], d: [0x01, 0x01, 0x0F, 0x11, 0x11, 0x11, 0x0F],
  e: [0, 0, 0x0E, 0x11, 0x1F, 0x10, 0x0E], f: [0x06, 0x08, 0x1E, 0x08, 0x08, 0x08, 0x08],
  i: [0x10, 0, 0x10, 0x10, 0x10, 0x10, 0x10], l: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x08],
  n: [0, 0, 0x1E, 0x11, 0x11, 0x11, 0x11], o: [0, 0, 0x0E, 0x11, 0x11, 0x11, 0x0E],
  r: [0, 0, 0x16, 0x19, 0x10, 0x10, 0x10], s: [0, 0, 0x0F, 0x10, 0x0E, 0x01, 0x1E],
  t: [0x08, 0x08, 0x1E, 0x08, 0x08, 0x08, 0x06], w: [0, 0, 0x11, 0x11, 0x15, 0x15, 0x0A],
};

// Shows an element's text in the pixel font and keeps the words for screen readers.
function pixelText(el) {
  const text = el.textContent;
  let x = 0, path = "";
  for (const letter of text) {
    const rows = GLYPHS[letter], used = rows.reduce((a, b) => a | b);
    rows.forEach((row, y) => {
      for (let i = 0; i < 5; i++) if (row >> (4 - i) & 1) path += `M${x + i} ${y}h1v1h-1z`;
    });
    x += (used ? 5 - Math.min(4, Math.log2(used & -used)) : 3) + 1;
  }
  const words = Object.assign(document.createElement("span"), { className: "hidden", textContent: text });
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${x - 1} 7`);
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `<path d="${path}"/>`;
  el.replaceChildren(words, svg);
  return { el, svg, columns: x - 1 };
}

const root = document.documentElement;
const land = document.getElementById("land"), air = document.getElementById("air");
const texts = [...document.querySelectorAll("[data-pixel]")].map(pixelText);
const picker = [...document.querySelectorAll(".worlds input")];
const still = matchMedia("(prefers-reduced-motion: reduce)");
let world = "overworld", drawn = "";

// Whole screen pixels, so the art stays sharp at any zoom.
const snap = size => Math.max(1, Math.floor(size * devicePixelRatio + 0.4)) / devicePixelRatio;

function layout() {
  for (const { el, svg, columns } of texts) {
    // A probe turns the CSS size, which can be a clamp(), into pixels.
    const probe = Object.assign(document.createElement("i"), { style: "position:absolute;width:var(--s)" });
    el.append(probe);
    const u = snap(probe.getBoundingClientRect().width);
    probe.remove();
    svg.style.width = columns * u + "px";
    svg.style.height = 7 * u + "px";
    svg.style.setProperty("--u", u + "px");
  }

  const { width, height } = land.parentElement.getBoundingClientRect();
  const u = snap(Math.max(3, height / 270));
  const w = Math.ceil(width / u), h = Math.ceil(height / u);
  const key = [world, w, h, u].join();
  if (key === drawn) return;
  drawn = key;
  for (const canvas of [land, air]) {
    canvas.width = w;
    canvas.height = h;
    canvas.style.width = w * u + "px";
    canvas.style.height = h * u + "px";
  }
  const art = new Art(w, h);
  LANDSCAPES[world](art);
  land.getContext("2d").putImageData(art.image, 0, 0);
  animate();
}

function animate() {
  const ctx = air.getContext("2d"), { width, height } = air;
  ctx.clearRect(0, 0, width, height);
  const put = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), Math.floor(y), w, h);
  };
  PARTICLES[world](put, width, height, still.matches ? 40 : performance.now() / 1000);
}

function choose(name) {
  world = name;
  root.dataset.world = name;
  layout();
}

const icons = { overworld: "grass", nether: "netherrack", end: "endStone" };
for (const input of picker) {
  const art = new Art(TILE, TILE);
  art.tile(0, 0, icons[input.value]);
  input.nextElementSibling.getContext("2d").putImageData(art.image, 0, 0);
  input.addEventListener("change", () => {
    choose(input.value);
    try { localStorage.setItem("world", input.value); } catch {}
  });
}

let saved;
try { saved = localStorage.getItem("world"); } catch {}
const start = picker.find(input => input.value === saved) ?? picker[0];
start.checked = true;
choose(start.value);

new ResizeObserver(layout).observe(land.parentElement);
addEventListener("resize", layout);
setInterval(() => { if (!document.hidden && !still.matches) animate(); }, 80);
