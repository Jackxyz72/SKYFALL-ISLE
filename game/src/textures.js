// The island's own art, painted in code: one 64 x 64 atlas of 16 px tiles for every block face.
// Nothing is loaded: each tile is a few hundred pixels of seeded noise, so the look is ours and the
// game stays one offline folder.
import { ATLAS_COLUMNS, TILE, TILE_PIXELS } from './config.js';

const SIZE = ATLAS_COLUMNS * TILE_PIXELS;

/** A stable per-pixel random: the same tile is painted the same way on every visit. */
function hash(x, y) {
  let h = Math.imul(x + 0x2f6b, 0x85ebca6b) ^ Math.imul(y + 0x1d3a, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2545f491);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** `base` lightened or darkened by `delta`, as a CSS colour. */
function rgb(base, delta) {
  const c = base.map((v) => Math.max(0, Math.min(255, Math.round(v + delta))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** Granite-green turf, speckled with clover and dry blades. */
function grassTop(set) {
  for (let y = 0; y < TILE_PIXELS; y += 1) {
    for (let x = 0; x < TILE_PIXELS; x += 1) {
      const n = hash(x, y) * 0.6 + hash(x >> 1, y >> 1) * 0.4;
      set(x, y, rgb([79, 154, 58], -16 + n * 34));
      if (hash(x + 71, y + 19) > 0.94) set(x, y, rgb([116, 190, 78], 0));
    }
  }
}

/** A dirt cliff under a ragged cap of turf: the face the island shows the void. */
function grassSide(set) {
  for (let y = 0; y < TILE_PIXELS; y += 1) {
    for (let x = 0; x < TILE_PIXELS; x += 1) {
      const cap = 3 + Math.floor(hash(x, 5) * 3);
      if (y < cap) set(x, y, rgb([79, 154, 58], -14 + hash(x, y) * 26));
      else if (y < cap + 1 && hash(x + 3, y) > 0.5) set(x, y, rgb([79, 154, 58], -18 + hash(x, y) * 18));
      else set(x, y, rgb([138, 90, 54], -20 + hash(x, y) * 36));
    }
  }
}

function dirt(set) {
  for (let y = 0; y < TILE_PIXELS; y += 1) {
    for (let x = 0; x < TILE_PIXELS; x += 1) {
      const n = hash(x, y) * 0.7 + hash(x >> 1, y >> 1) * 0.3;
      set(x, y, rgb([138, 90, 54], -20 + n * 36));
      if (hash(x + 31, y + 7) > 0.9) set(x, y, rgb([104, 68, 40], 0));
    }
  }
}

function stone(set) {
  for (let y = 0; y < TILE_PIXELS; y += 1) {
    for (let x = 0; x < TILE_PIXELS; x += 1) {
      const n = hash(x, y) * 0.6 + hash(x >> 1, y >> 1) * 0.4;
      set(x, y, rgb([123, 127, 135], -14 + n * 28));
      if (hash(x + 13, y + 41) > 0.93) set(x, y, rgb([88, 92, 101], 0));
      if ((x + y * 3) % 13 === 0) set(x, y, rgb([100, 104, 112], 0));
    }
  }
}

/** Bark: vertical grain, a warmer line every few columns. */
function woodSide(set) {
  for (let y = 0; y < TILE_PIXELS; y += 1) {
    for (let x = 0; x < TILE_PIXELS; x += 1) {
      const grain = hash(x, 3) * 12 + hash(x, y) * 10;
      set(x, y, rgb([104, 70, 42], -14 + grain));
      if (x % 5 === 0) set(x, y, rgb([84, 55, 32], 0));
      if (hash(x + 9, y + 2) > 0.95) set(x, y, rgb([132, 96, 60], 0));
    }
  }
}

/** End grain: rings around the trunk's heart. */
function woodTop(set) {
  for (let y = 0; y < TILE_PIXELS; y += 1) {
    for (let x = 0; x < TILE_PIXELS; x += 1) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      const ring = Math.sin(d * 1.9) * 10;
      set(x, y, rgb([158, 118, 76], -10 + ring + hash(x, y) * 8));
    }
  }
}

/** Leaves: clumped canopy with dark gaps between the sprays. */
function leaves(set) {
  for (let y = 0; y < TILE_PIXELS; y += 1) {
    for (let x = 0; x < TILE_PIXELS; x += 1) {
      const n = hash(x, y) * 0.5 + hash(x >> 1, y >> 1) * 0.5;
      if (n < 0.28) set(x, y, rgb([26, 64, 26], 0));
      else if (n > 0.78) set(x, y, rgb([86, 154, 66], 0));
      else set(x, y, rgb([46, 108, 42], -10 + n * 26));
    }
  }
}

function sand(set) {
  for (let y = 0; y < TILE_PIXELS; y += 1) {
    for (let x = 0; x < TILE_PIXELS; x += 1) {
      const n = hash(x, y) * 0.7 + hash(x >> 1, y >> 1) * 0.3;
      set(x, y, rgb([214, 194, 126], -12 + n * 26));
      if (hash(x + 5, y + 23) > 0.92) set(x, y, rgb([164, 146, 92], 0));
    }
  }
}

/** A sky shard: a bright crystal core in a dark teal shell, cut in facets. */
function shard(set) {
  for (let y = 0; y < TILE_PIXELS; y += 1) {
    for (let x = 0; x < TILE_PIXELS; x += 1) {
      const d = Math.hypot(x - 7.5, y - 7.5) / 8.5;
      if (d > 0.94) set(x, y, rgb([22, 78, 96], 0));
      else if ((x + y) % 5 === 0 || (x - y + 32) % 7 === 0) set(x, y, rgb([176, 252, 255], 0));
      else set(x, y, rgb([70, 208, 236], -20 + (1 - d) * 46 + hash(x, y) * 10));
    }
  }
}

/** The isle's core: black basalt veined with violet light. */
function core(set) {
  for (let y = 0; y < TILE_PIXELS; y += 1) {
    for (let x = 0; x < TILE_PIXELS; x += 1) {
      const vein = (x * 3 + y * 5) % 17 < 2 || (x * 7 - y * 2 + 64) % 23 < 2;
      if (vein) set(x, y, rgb([132, 108, 214], hash(x, y) * 40));
      else set(x, y, rgb([38, 36, 52], -8 + hash(x, y) * 20));
    }
  }
}

/** Distant isle rock: cool grey-blue so far shapes read as silhouettes. */
function rock(set) {
  for (let y = 0; y < TILE_PIXELS; y += 1) {
    for (let x = 0; x < TILE_PIXELS; x += 1) {
      const n = hash(x, y) * 0.6 + hash(x >> 1, y >> 1) * 0.4;
      set(x, y, rgb([92, 104, 122], -12 + n * 26));
    }
  }
}

/** A bloom: pink and white petals on a dark green stalk. */
function flower(set) {
  for (let y = 0; y < TILE_PIXELS; y += 1) {
    for (let x = 0; x < TILE_PIXELS; x += 1) {
      set(x, y, rgb([72, 132, 52], -12 + hash(x, y) * 18));
    }
  }
  for (let y = 2; y < 10; y += 1) set(7 + (y % 3 === 0 ? 1 : 0), y, rgb([88, 150, 62], 0));
  for (let y = 3; y < 9; y += 1) {
    for (let x = 3; x < 12; x += 1) {
      const d = Math.hypot(x - 7.5, y - 4.5);
      if (d > 3.4) continue;
      if (d < 1.1) set(x, y, rgb([255, 244, 190], 0));
      else set(x, y, rgb([245, 130, 196], -18 + hash(x, y) * 34));
    }
  }
  if (hash(3, 11) > 0.4) set(3, 11, rgb([180, 226, 120], 0));
  if (hash(12, 10) > 0.4) set(12, 10, rgb([180, 226, 120], 0));
}

/** A crop: golden stalks in rows, ready to harvest. */
function crop(set) {
  for (let y = 0; y < TILE_PIXELS; y += 1) {
    for (let x = 0; x < TILE_PIXELS; x += 1) {
      set(x, y, rgb([96, 74, 40], -10 + hash(x, y) * 16));
    }
  }
  for (let stalk = 1; stalk < TILE_PIXELS; stalk += 4) {
    for (let y = 1; y < 13; y += 1) {
      set(stalk, y, rgb([164, 196, 84], -12 + hash(stalk, y) * 22));
      if (y < 6 && (y + stalk) % 3 === 0) set(stalk + 1, y, rgb([206, 168, 70], 0));
    }
  }
  for (let x = 0; x < TILE_PIXELS; x += 1) {
    if (hash(x, 14) > 0.4) set(x, 13 + (x % 2), rgb([226, 190, 82], -10 + hash(x, 15) * 20));
  }
}

/** Ore: warm amber veins glinting out of dark rock. */
function ore(set) {
  for (let y = 0; y < TILE_PIXELS; y += 1) {
    for (let x = 0; x < TILE_PIXELS; x += 1) {
      const n = hash(x, y) * 0.6 + hash(x >> 1, y >> 1) * 0.4;
      set(x, y, rgb([92, 96, 108], -12 + n * 26));
      const vein = (x * 5 + y * 3) % 19 < 3 || (Math.hypot(x - 10, y - 6) < 2.6);
      if (vein) set(x, y, rgb([246, 176, 62], -14 + hash(x, y) * 34));
      if (Math.hypot(x - 3, y - 12) < 1.6) set(x, y, rgb([255, 214, 120], 0));
    }
  }
}

function cloud(set) {
  for (let y = 0; y < TILE_PIXELS; y += 1) {
    for (let x = 0; x < TILE_PIXELS; x += 1) {
      const n = hash(x, y) * 0.5 + hash(x >> 1, y >> 1) * 0.5;
      set(x, y, rgb([226, 234, 248], -10 + n * 18));
    }
  }
}

const PAINTERS = {
  [TILE.GRASS_TOP]: grassTop,
  [TILE.GRASS_SIDE]: grassSide,
  [TILE.DIRT]: dirt,
  [TILE.STONE]: stone,
  [TILE.WOOD_SIDE]: woodSide,
  [TILE.WOOD_TOP]: woodTop,
  [TILE.LEAVES]: leaves,
  [TILE.SAND]: sand,
  [TILE.SHARD]: shard,
  [TILE.CORE]: core,
  [TILE.ROCK]: rock,
  [TILE.CLOUD]: cloud,
  [TILE.FLOWER]: flower,
  [TILE.CROP]: crop,
  [TILE.ORE]: ore,
};

/** Paint the whole block atlas onto a canvas, one tile per entry of TILE. */
export function createAtlasCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  for (const id of Object.values(TILE)) {
    const col = id % ATLAS_COLUMNS;
    const row = Math.floor(id / ATLAS_COLUMNS);
    const originX = col * TILE_PIXELS;
    const originY = row * TILE_PIXELS;
    const set = (x, y, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(originX + x, originY + y, 1, 1);
    };
    PAINTERS[id](set);
  }
  return canvas;
}
