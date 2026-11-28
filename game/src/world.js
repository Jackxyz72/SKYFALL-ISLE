// The island itself: one 48 x 48 floating slab of grass, dirt, stone, sand and trees with twelve sky
// shards buried in the stone, and the twist that gives the isle its name. Every solid block must keep a
// chain of touching blocks back to the isle's core; cut that chain and the orphaned stone loses its
// hold and falls into the void. The isle also sheds its own rim, a pair of blocks every few seconds.
import {
  AIR, BLOCKS, CHUNK, CORE, CROP, DIRT, ERODE_BLOCKS, ERODE_EVERY, FLOWER,
  GRASS, LEAVES, ORE, SAND, SHARD, SHARD_TOTAL, STONE, SURFACE_Y, WOOD, WORLD_HEIGHT, WORLD_SIZE,
} from './config.js';

const S = WORLD_SIZE;
const H = WORLD_HEIGHT;
const LAYER = S * S;

/** A stable noise value for the island's shape: the same seed always raises the same isle. */
function hash2(x, y, salt) {
  let h = Math.imul(x + salt, 0x27d4eb2d) ^ Math.imul(y + salt * 3, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

function noise2(x, y, salt) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, salt);
  const b = hash2(xi + 1, yi, salt);
  const c = hash2(xi, yi + 1, salt);
  const d = hash2(xi + 1, yi + 1, salt);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

export function createWorld(random) {
  const cells = new Uint8Array(S * H * S);
  const seen = new Uint8Array(cells.length);
  const queue = new Int32Array(cells.length);
  const dirty = new Set();

  const index = (x, y, z) => (y * S + z) * S + x;
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < S && y < H && z < S;
  const get = (x, y, z) => (inside(x, y, z) ? cells[index(x, y, z)] : AIR);
  const solid = (x, y, z) => BLOCKS[get(x, y, z)].solid;

  /** Write a cell during generation, with no mesh bookkeeping. */
  function put(x, y, z, id) {
    if (inside(x, y, z)) cells[index(x, y, z)] = id;
  }

  /** Name a chunk (and its neighbours, across a seam) as needing its mesh rebuilt. */
  function markDirty(x, z) {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    dirty.add(`${cx},${cz}`);
    if (x % CHUNK === 0) dirty.add(`${cx - 1},${cz}`);
    if (x % CHUNK === CHUNK - 1) dirty.add(`${cx + 1},${cz}`);
    if (z % CHUNK === 0) dirty.add(`${cx},${cz - 1}`);
    if (z % CHUNK === CHUNK - 1) dirty.add(`${cx},${cz + 1}`);
  }

  function set(x, y, z, id) {
    if (!inside(x, y, z)) return;
    cells[index(x, y, z)] = id;
    markDirty(x, z);
  }

  /** The topmost solid cell of a column, or -1 when the column is open sky. */
  function topY(x, z) {
    if (x < 0 || z < 0 || x >= S || z >= S) return -1;
    for (let y = H - 1; y >= 0; y -= 1) if (cells[index(x, y, z)] !== AIR) return y;
    return -1;
  }

  const world = {
    cells, size: S, height: H, anchors: [], shards: [], erodeClock: 0, sheds: 0,
    startSolid: 0, solidNow: 0, generation: 0, integrityCache: 100,
    index, inside, get, solid, set, topY, markDirty,
  };

  /** Raise a fresh isle: a bowl of rock with a tapering keel, trees, shards and an unbreakable core. */
  function generate() {
    cells.fill(AIR);
    dirty.clear();
    world.anchors.length = 0;
    world.shards.length = 0;
    world.erodeClock = 0;
    world.sheds = 0;
    const salt = 1000 + Math.floor(random() * 90000);
    const half = (S - 1) / 2;

    for (let x = 0; x < S; x += 1) {
      for (let z = 0; z < S; z += 1) {
        const nx = (x + 0.5 - S / 2) / half;
        const nz = (z + 0.5 - S / 2) / half;
        const rimLine = 0.9 + 0.26 * noise2(x * 0.11, z * 0.11, salt);
        const r = Math.hypot(nx, nz) / 0.98;
        if (r > rimLine) continue;
        const rim = Math.min(1, r / rimLine);
        const roll = noise2(x * 0.085, z * 0.085, salt + 17);
        const top = Math.round(SURFACE_Y + (roll - 0.5) * 6.4 + (1 - rim) * (1 - rim) * 2.6);
        let thickness = Math.round(2 + 11 * (1 - rim * rim) * (0.85 + 0.3 * noise2(x * 0.2, z * 0.2, salt + 41)));
        if (rim < 0.34) {
          thickness += Math.round((1 - rim / 0.34) * 7 * (0.55 + 0.9 * noise2(x * 0.25 + 9, z * 0.25 - 3, salt + 61)));
        }
        thickness = Math.max(1, Math.min(thickness, top + 1));
        const shore = rim > 0.55 && noise2(x * 0.3, z * 0.3, salt + 7) > 0.45;
        for (let i = 0; i < thickness; i += 1) {
          const y = top - i;
          if (y < 0 || y >= H) continue;
          let id = STONE;
          if (i === 0) id = shore ? SAND : GRASS;
          else if (i < 4) id = DIRT;
          put(x, y, z, id);
        }
      }
    }

    // Trees: four to six, spaced apart, on level grass with room for a crown.
    const spots = [];
    for (let attempt = 0; attempt < 500 && spots.length < 6; attempt += 1) {
      const x = 5 + Math.floor(random() * (S - 10));
      const z = 5 + Math.floor(random() * (S - 10));
      const y = topY(x, z);
      if (y < 3 || get(x, y, z) !== GRASS) continue;
      if (spots.some((p) => Math.abs(p[0] - x) < 7 && Math.abs(p[1] - z) < 7)) continue;
      let level = true;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ny = topY(x + dx, z + dz);
        if (ny < 0 || Math.abs(ny - y) > 1) level = false;
      }
      if (!level) continue;
      const trunk = 4 + Math.floor(random() * 3);
      if (y + trunk + 4 >= H) continue;
      for (let i = 1; i <= trunk; i += 1) put(x, y + i, z, WOOD);
      const crown = y + trunk;
      for (let dy = -2; dy <= 2; dy += 1) {
        const radius = dy <= 1 ? 2 : 1;
        for (let dx = -radius; dx <= radius; dx += 1) {
          for (let dz = -radius; dz <= radius; dz += 1) {
            if (dx * dx + dz * dz > radius * radius + 1) continue;
            if (get(x + dx, crown + dy, z + dz) === AIR) put(x + dx, crown + dy, z + dz, LEAVES);
          }
        }
      }
      spots.push([x, z]);
    }

    // Twelve sky shards, spread around the isle and buried three or more blocks into the stone.
    for (let i = 0; i < SHARD_TOTAL; i += 1) {
      for (let attempt = 0; attempt < 600; attempt += 1) {
        const angle = (i / SHARD_TOTAL) * Math.PI * 2 + random() * 0.9;
        const radius = (0.18 + random() * 0.6) * (S / 2);
        const x = Math.round(S / 2 + Math.cos(angle) * radius);
        const z = Math.round(S / 2 + Math.sin(angle) * radius);
        if (x < 3 || z < 3 || x >= S - 3 || z >= S - 3) continue;
        const top = topY(x, z);
        if (top < 5) continue;
        const y = top - 3 - Math.floor(random() * 5);
        if (y < 2 || get(x, y, z) !== STONE) continue;
        put(x, y, z, SHARD);
        world.shards.push({ x, y, z });
        break;
      }
    }

    // Blooms and crops dress the grass tops, so the isle reads as a tended place, not bare stone.
    for (let attempt = 0; attempt < 1400; attempt += 1) {
      const x = 2 + Math.floor(random() * (S - 4));
      const z = 2 + Math.floor(random() * (S - 4));
      const y = topY(x, z);
      if (y < 1 || y + 1 >= H || get(x, y, z) !== GRASS || get(x, y + 1, z) !== AIR) continue;
      put(x, y + 1, z, random() < 0.5 ? FLOWER : CROP);
    }

    // Amber ore glints out of every exposed cliff of the keel.
    for (let attempt = 0; attempt < 900; attempt += 1) {
      const x = 1 + Math.floor(random() * (S - 2));
      const z = 1 + Math.floor(random() * (S - 2));
      const top = topY(x, z);
      if (top < 2) continue;
      const y = 1 + Math.floor(random() * Math.max(1, top - 1));
      if (get(x, y, z) !== STONE) continue;
      const exposed = !solid(x + 1, y, z) || !solid(x - 1, y, z) || !solid(x, y, z + 1)
        || !solid(x, y, z - 1) || !solid(x, y - 1, z);
      if (!exposed) continue;
      put(x, y, z, ORE);
    }

    // The core: nine unbreakable blocks at the bottom of the keel, what the whole isle hangs from.
    const c = S >> 1;
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        const x = c + dx;
        const z = c + dz;
        let low = -1;
        for (let y = 0; y < H; y += 1) if (cells[index(x, y, z)] !== AIR) { low = y; break; }
        if (low < 0) continue;
        put(x, low, z, CORE);
        world.anchors.push(index(x, low, z));
        for (let dx2 = 0; dx2 < 2; dx2 += 1) markDirty(x, z);
      }
    }
    dirty.clear();

    // The yardstick the integrity panel reads: how much of the isle is still standing.
    let standing = 0;
    for (let i = 0; i < cells.length; i += 1) if (cells[i] !== AIR) standing += 1;
    world.startSolid = standing;
    world.solidNow = standing;
    world.generation += 1;

    // A regenerated isle has no mesh yet: every chunk must be rebuilt on the next frame.
    for (let cx = 0; cx < S / CHUNK; cx += 1) {
      for (let cz = 0; cz < S / CHUNK; cz += 1) dirty.add(`${cx},${cz}`);
    }
  }

  /** Percent of the isle's blocks still in place (100 at a fresh isle, lower as the rim sheds). */
  function integrity() {
    let standing = 0;
    for (let i = 0; i < cells.length; i += 1) if (cells[i] !== AIR) standing += 1;
    world.solidNow = standing;
    return world.startSolid > 0 ? (100 * standing) / world.startSolid : 100;
  }

  /** The twist: drop every block whose chain of neighbours no longer reaches the core. */
  function cascade() {
    seen.fill(0);
    let head = 0;
    let tail = 0;
    const visit = (i) => {
      if (seen[i] === 0 && cells[i] !== AIR) {
        seen[i] = 1;
        queue[tail] = i;
        tail += 1;
      }
    };
    for (const anchor of world.anchors) visit(anchor);
    while (head < tail) {
      const i = queue[head];
      head += 1;
      const x = i % S;
      const z = ((i / S) | 0) % S;
      const y = (i / LAYER) | 0;
      if (x > 0) visit(i - 1);
      if (x < S - 1) visit(i + 1);
      if (z > 0) visit(i - S);
      if (z < S - 1) visit(i + S);
      if (y > 0) visit(i - LAYER);
      if (y < H - 1) visit(i + LAYER);
    }
    const fallen = [];
    for (let i = 0; i < cells.length; i += 1) {
      if (cells[i] === AIR || seen[i] !== 0) continue;
      const x = i % S;
      const z = ((i / S) | 0) % S;
      const y = (i / LAYER) | 0;
      fallen.push({ x, y, z, id: cells[i] });
      cells[i] = AIR;
      markDirty(x, z);
    }
    return fallen;
  }

  /** Break a block; the isle may shed more of itself around the cut. */
  function mine(x, y, z) {
    if (!inside(x, y, z)) return null;
    const id = get(x, y, z);
    if (id === AIR || id === CORE) return null;
    set(x, y, z, AIR);
    return { id: id === GRASS ? DIRT : id, crumbled: cascade() };
  }

  /** Set a block into an empty cell; false when the cell is taken or outside the grid. */
  function place(x, y, z, id) {
    if (!inside(x, y, z) || get(x, y, z) !== AIR) return false;
    set(x, y, z, id);
    return true;
  }

  /** The isle's own decay: every few seconds its weathered rim lets go of a block or two. */
  function erode(dt) {
    world.erodeClock += dt;
    if (world.erodeClock < ERODE_EVERY) return null;
    world.erodeClock -= ERODE_EVERY;
    const removed = [];
    for (let n = 0; n < ERODE_BLOCKS; n += 1) {
      for (let attempt = 0; attempt < 80; attempt += 1) {
        const x = 1 + Math.floor(random() * (S - 2));
        const z = 1 + Math.floor(random() * (S - 2));
        const y = Math.floor(random() * H);
        const id = get(x, y, z);
        if (id === AIR || id === CORE || id === SHARD) continue;
        let open = 0;
        if (!solid(x + 1, y, z)) open += 1;
        if (!solid(x - 1, y, z)) open += 1;
        if (!solid(x, y, z + 1)) open += 1;
        if (!solid(x, y, z - 1)) open += 1;
        if (!solid(x, y + 1, z)) open += 1;
        if (!solid(x, y - 1, z)) open += 1;
        if (open < 2) continue;
        removed.push({ x, y, z, id });
        set(x, y, z, AIR);
        world.sheds += 1;
        break;
      }
    }
    return { removed, crumbled: cascade() };
  }

  /** The shards still lying in the stone. */
  function pendingShards() {
    return world.shards.filter((p) => get(p.x, p.y, p.z) === SHARD);
  }

  /** Chunks whose mesh is out of date, and forget them. */
  function takeDirty() {
    const out = [...dirty];
    dirty.clear();
    return out;
  }

  Object.assign(world, { generate, cascade, mine, place, erode, pendingShards, takeDirty, integrity, dims: { S, H } });
  return world;
}
