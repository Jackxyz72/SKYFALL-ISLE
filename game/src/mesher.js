// Turning the block grid into triangles: one mesh per chunk, and only the faces that touch air are
// emitted, so the isle draws as a few thousand quads instead of a cube per block. Each vertex carries
// a shade taken from the face it belongs to, which is what gives the blocks their sunlit edges.
import { AIR, ATLAS_COLUMNS, BLOCKS, CHUNK, FACE_SHADE, TILE_PIXELS, WORLD_HEIGHT, WORLD_SIZE } from './config.js';

const TILE_SPAN = 1 / ATLAS_COLUMNS;
const INSET = 0.5 / (ATLAS_COLUMNS * TILE_PIXELS);

/** The six faces of a block, each with two axes whose cross product is its outward normal. */
const FACES = [
  { dir: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0], shade: FACE_SHADE.east, kind: 'side' },
  { dir: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], shade: FACE_SHADE.west, kind: 'side' },
  { dir: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1], shade: FACE_SHADE.top, kind: 'top' },
  { dir: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], shade: FACE_SHADE.bottom, kind: 'bottom' },
  { dir: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], shade: FACE_SHADE.south, kind: 'side' },
  { dir: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0], shade: FACE_SHADE.north, kind: 'side' },
];

/** The four corners of a face, in the order that winds it anticlockwise seen from outside. */
const CORNERS = [[-1, -1, 0, 1], [1, -1, 1, 1], [1, 1, 1, 0], [-1, 1, 0, 0]];

/** Atlas coordinates of a tile, inset half a pixel so no neighbouring tile bleeds in. */
function tileRect(tile) {
  const col = tile % ATLAS_COLUMNS;
  const row = Math.floor(tile / ATLAS_COLUMNS);
  return [
    (col + INSET) * TILE_SPAN,
    (row + INSET) * TILE_SPAN,
    (col + 1 - INSET) * TILE_SPAN,
    (row + 1 - INSET) * TILE_SPAN,
  ];
}

/**
 * Build the geometry of the chunk at (cx, cz): positions, uvs, vertex colours and indices, ready to
 * hand to three.js. Returns null when the chunk holds nothing visible.
 */
export function buildChunkMesh(world, cx, cz) {
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];
  const x0 = cx * CHUNK;
  const z0 = cz * CHUNK;
  const x1 = Math.min(x0 + CHUNK, WORLD_SIZE);
  const z1 = Math.min(z0 + CHUNK, WORLD_SIZE);

  for (let x = x0; x < x1; x += 1) {
    for (let z = z0; z < z1; z += 1) {
      for (let y = 0; y < WORLD_HEIGHT; y += 1) {
        const id = world.get(x, y, z);
        if (id === AIR) continue;
        const tiles = BLOCKS[id].tiles;
        for (const face of FACES) {
          const [dx, dy, dz] = face.dir;
          if (world.solid(x + dx, y + dy, z + dz)) continue;
          const [u0, v0, u1, v1] = tileRect(tiles[face.kind]);
          const base = positions.length / 3;
          const cx0 = x + 0.5 + dx * 0.5;
          const cy0 = y + 0.5 + dy * 0.5;
          const cz0 = z + 0.5 + dz * 0.5;
          for (const [su, sv, tu, tv] of CORNERS) {
            positions.push(
              cx0 + face.u[0] * su * 0.5 + face.v[0] * sv * 0.5,
              cy0 + face.u[1] * su * 0.5 + face.v[1] * sv * 0.5,
              cz0 + face.u[2] * su * 0.5 + face.v[2] * sv * 0.5,
            );
            uvs.push(u0 + tu * (u1 - u0), v0 + tv * (v1 - v0));
            colors.push(face.shade, face.shade, face.shade);
          }
          indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
    }
  }

  if (indices.length === 0) return null;
  return {
    positions: new Float32Array(positions),
    uvs: new Float32Array(uvs),
    colors: new Float32Array(colors),
    indices: new Uint32Array(indices),
  };
}
