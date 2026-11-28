// Every tuning number of SKYFALL ISLE in one place: the island's footprint, the blocks it is made of,
// the skydiver's body and reach, and the clock that sheds the isle's rim into the void.

/** The fixed simulation step, in seconds. */
export const STEP = 1 / 60;

/** The island's footprint (cells on x and z) and the height of the cell grid. */
export const WORLD_SIZE = 48;
export const WORLD_HEIGHT = 32;
/** The island's average top surface; it rolls a few blocks above and below this. */
export const SURFACE_Y = 17;
/** Cells one mesh chunk covers on x and z. */
export const CHUNK = 12;

/** Sky shards buried in the stone: the goal. */
export const SHARD_TOTAL = 12;
/** Falling below this height is falling into the void. */
export const VOID_Y = -18;
/** Every ERODE_EVERY seconds the isle sheds ERODE_BLOCKS rim blocks; how fast it dies. */
export const ERODE_EVERY = 2.4;
export const ERODE_BLOCKS = 2;

/** Blocks the arm can reach, in world units. */
export const REACH = 6.5;

/** Atlas tiles: a 4 x 4 grid of 16 px tiles painted by textures.js. */
export const TILE = {
  GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3,
  WOOD_SIDE: 4, WOOD_TOP: 5, LEAVES: 6, SAND: 7,
  SHARD: 8, CORE: 9, ROCK: 10, CLOUD: 11,
  FLOWER: 12, CROP: 13, ORE: 14,
};
export const ATLAS_COLUMNS = 4;
export const TILE_PIXELS = 16;

export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const WOOD = 4;
export const LEAVES = 5;
export const SAND = 6;
export const SHARD = 7;
export const CORE = 8;
export const FLOWER = 9;
export const CROP = 10;
export const ORE = 11;

/** Each block kind: its name, whether it stops a body, its atlas tiles and the dust it breaks into. */
export const BLOCKS = [
  { name: 'Air', solid: false, tiles: null, dust: null },
  { name: 'Grass', solid: true, tiles: { top: TILE.GRASS_TOP, side: TILE.GRASS_SIDE, bottom: TILE.DIRT }, dust: '#6fae4b' },
  { name: 'Dirt', solid: true, tiles: { top: TILE.DIRT, side: TILE.DIRT, bottom: TILE.DIRT }, dust: '#8a5a36' },
  { name: 'Stone', solid: true, tiles: { top: TILE.STONE, side: TILE.STONE, bottom: TILE.STONE }, dust: '#8d929b' },
  { name: 'Wood', solid: true, tiles: { top: TILE.WOOD_TOP, side: TILE.WOOD_SIDE, bottom: TILE.WOOD_TOP }, dust: '#6b4826' },
  { name: 'Leaves', solid: true, tiles: { top: TILE.LEAVES, side: TILE.LEAVES, bottom: TILE.LEAVES }, dust: '#3f7d33' },
  { name: 'Sand', solid: true, tiles: { top: TILE.SAND, side: TILE.SAND, bottom: TILE.SAND }, dust: '#d8c27a' },
  { name: 'Sky Shard', solid: true, tiles: { top: TILE.SHARD, side: TILE.SHARD, bottom: TILE.SHARD }, dust: '#79e9ff' },
  { name: 'Core', solid: true, tiles: { top: TILE.CORE, side: TILE.CORE, bottom: TILE.CORE }, dust: '#8f7dd6' },
  { name: 'Bloom', solid: false, tiles: { top: TILE.FLOWER, side: TILE.FLOWER, bottom: TILE.FLOWER }, dust: '#ff9ad5' },
  { name: 'Crop', solid: false, tiles: { top: TILE.CROP, side: TILE.CROP, bottom: TILE.CROP }, dust: '#e8c765' },
  { name: 'Ore', solid: true, tiles: { top: TILE.ORE, side: TILE.ORE, bottom: TILE.ORE }, dust: '#ffcf6b' },
];

/** How bright each face of a block is drawn: the sun is high and to the west. */
export const FACE_SHADE = { top: 1.0, bottom: 0.42, east: 0.7, west: 0.9, south: 0.94, north: 0.6 };

/** The blocks the arm can place, in hotbar order (keys 1 to 5). */
export const HOTBAR = [DIRT, STONE, SAND, WOOD, LEAVES];
export const START_INVENTORY = { [DIRT]: 24, [STONE]: 24, [SAND]: 12, [WOOD]: 12, [LEAVES]: 16 };

/** The skydiver: a box body in world units, and how hard it moves. */
export const PLAYER = {
  halfWidth: 0.3, height: 1.78, eye: 1.6,
  speed: 5.4, sprint: 8.4, jump: 8.3, gravity: 26, maxFall: 46,
  turn: 0.0022,
};

export const BEST_KEY = 'skyfall-isle-best';
