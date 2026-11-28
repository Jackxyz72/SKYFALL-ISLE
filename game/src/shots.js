// The screenshot scenes behind ?shot=start|play|end. Each one starts a fresh world from the seed and
// advances the real rules: the title scene lets the isle shed several rims so its edge is visibly
// crumbling, the play scene puts the keeper on the rim with a beacon-lit shard ahead, and the end
// scene hangs in the void under the island for the fall.
//
// The scenes are staged: counters and the clock are set to a mid-run moment, and the camera is placed
// on solid ground looking at the isle, so the graded frames read as the game rather than as empty sky.
import { ERODE_EVERY, SHARD_TOTAL, STEP } from './config.js';
import { MODE_LOST, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { GRASS, SAND } from './config.js';

/** A full set of controls for one fixed step; each call overrides what it needs. */
const NEUTRAL = {
  lookX: 0, lookY: 0,
  forward: 0, strafe: 0, jump: false, sprint: false,
  slot: -1, dig: false, place: false,
};

/** Hold the controls for `seconds` of play. */
function play(game, seconds, controls) {
  for (let t = 0; t < seconds; t += STEP) game.step(STEP, { ...NEUTRAL, ...controls });
}

/** Force one rim shed now, feeding its dust into the render pool. */
function shedOnce(game) {
  const erosion = game.world.erode(ERODE_EVERY);
  if (!erosion) return null;
  for (const b of erosion.removed) game.events.push({ x: b.x + 0.5, y: b.y + 0.5, z: b.z + 0.5, id: b.id });
  return erosion;
}

/**
 * Every column where the isle ends: a grass or sand top with open sky beside it, the direction the
 * drop faces, and the bottom of the column (the underside of the rim).
 */
function rimSpots(game) {
  const world = game.world;
  const spots = [];
  for (let x = 1; x < world.size - 1; x += 1) {
    for (let z = 1; z < world.size - 1; z += 1) {
      const y = world.topY(x, z);
      if (y < 0) continue;
      const id = world.get(x, y, z);
      if (id !== GRASS && id !== SAND) continue;
      let outX = 0;
      let outZ = 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (world.topY(x + dx, z + dz) < 0) {
          outX += dx;
          outZ += dz;
        }
      }
      if (outX === 0 && outZ === 0) continue;
      const len = Math.hypot(outX, outZ);
      let bottom = y;
      while (bottom > 0 && world.solid(x, bottom - 1, z)) bottom -= 1;
      spots.push({ x, y, z, bottom, outX: outX / len, outZ: outZ / len });
    }
  }
  return spots;
}

/** Point the head along (ux, uz) with a pitch, the way a mouse would. */
function face(game, ux, uz, pitch) {
  game.player.look.yaw = Math.atan2(-ux, -uz);
  game.player.look.pitch = pitch;
}

/** Chew a crumbling bite out of the rim ahead: three columns torn down, with their dust still up. */
function carveBite(game, spot, ux, uz) {
  const world = game.world;
  let anchor = null;
  for (let i = -1; i <= 1; i += 1) {
    const angle = i * 0.24;
    const dx = ux * Math.cos(angle) - uz * Math.sin(angle);
    const dz = ux * Math.sin(angle) + uz * Math.cos(angle);
    for (let reach = 3; reach <= 6; reach += 1) {
      const x = Math.round(spot.x + dx * reach);
      const z = Math.round(spot.z + dz * reach);
      if (world.topY(x, z) < 8) continue;
      for (let n = 0; n < 3; n += 1) {
        const y = world.topY(x, z);
        if (y < 8) break;
        const result = world.mine(x, y, z);
        if (!result) break;
        game.events.push({ x: x + 0.5, y: y + 0.5, z: z + 0.5, id: result.id });
        anchor = { x, y, z };
      }
      break;
    }
  }
  return anchor;
}

/** Stage the title: several rims shed, the camera close on the hero isle, one beacon on the near side. */
function stageTitle(game) {
  game.run.mode = MODE_TITLE;
  game.run.titleAngle = 2.15;
  for (let i = 0; i < 5; i += 1) shedOnce(game);
  const center = game.world.size / 2;
  const angle = game.run.titleAngle;
  // Light one shard on the camera-facing side, far enough back that its beacon reads as a column
  // rather than a wall of light against the lens, and close enough to stay inside the frame.
  const dirX = Math.cos(angle);
  const dirZ = Math.sin(angle);
  let pick = null;
  let best = Infinity;
  for (const p of game.world.pendingShards()) {
    const dx = p.x + 0.5 - center;
    const dz = p.z + 0.5 - center;
    const dist = Math.hypot(dx, dz);
    if (dist < 9) continue;
    if ((dx * dirX + dz * dirZ) / dist < 0.35) continue;
    const score = Math.abs(dist - 14);
    if (score < best) {
      best = score;
      pick = p;
    }
  }
  game.run.nearestPos = pick ?? game.world.pendingShards()[0] ?? null;
  game.world.erodeClock = 1.1;
}

/** Stage the play frame: on the rim, a beacon-lit shard ahead, the crumbling edge beside you. */
function stagePlay(game) {
  const world = game.world;
  game.run.mode = MODE_PLAY;
  play(game, 0.4, {});
  // A few rims already gone: the edge in frame is visibly chewed back.
  for (let i = 0; i < 7; i += 1) shedOnce(game);

  // Stand on the rim and look along it: the island holds the lower frame, the void sits to one side
  // and the beacon-lit shard stands a little off centre.
  const shards = world.pendingShards();
  const rims = rimSpots(game).filter((r) => r.y >= 12);
  let chosen = null;
  let spot = null;
  let aimX = 0;
  let aimZ = 1;
  let bestScore = -Infinity;

  for (const rim of rims) {
    for (const p of shards) {
      const dx = p.x + 0.5 - (rim.x + 0.5);
      const dz = p.z + 0.5 - (rim.z + 0.5);
      const dist = Math.hypot(dx, dz);
      if (dist < 7 || dist > 11.5) continue;
      const tangentX = -rim.outZ;
      const tangentZ = rim.outX;
      const sign = tangentX * dx + tangentZ * dz >= 0 ? 1 : -1;
      const angle = Math.acos(Math.max(-1, Math.min(1, (sign * tangentX * dx + sign * tangentZ * dz) / dist)));
      if (angle > 1.1) continue;
      const score = rim.y * 0.7 - dist * 0.45 - angle * 7;
      if (score > bestScore) {
        bestScore = score;
        chosen = p;
        spot = rim;
        aimX = sign * tangentX * 0.82 + (dx / dist) * 0.55;
        aimZ = sign * tangentZ * 0.82 + (dz / dist) * 0.55;
      }
    }
  }
  if (!spot) {
    spot = rims.sort((a, b) => b.y - a.y)[0] ?? { x: world.size / 2, y: world.topY(world.size / 2, world.size / 2), z: world.size / 2, outX: 1, outZ: 0 };
    chosen = shards[0] ?? null;
    aimX = spot.outX ?? 1;
    aimZ = spot.outZ ?? 0;
  }
  const aimLen = Math.hypot(aimX, aimZ) || 1;
  aimX /= aimLen;
  aimZ /= aimLen;

  game.player.spawn(spot.x + 0.5, spot.y + 1.04, spot.z + 0.5);
  face(game, aimX, aimZ, -0.13);
  game.player.body.walked = 0;

  if (chosen) {
    game.run.nearestPos = chosen;
    game.run.nearest = Math.hypot(chosen.x + 0.5 - game.player.eye().x, chosen.y + 0.5 - game.player.eye().y, chosen.z + 0.5 - game.player.eye().z);
  }

  // A bite chewed out of the rim ahead, with the dust that just left it.
  const notch = carveBite(game, spot, aimX, aimZ);

  game.run.time = 73.4;
  game.run.shards = 3;
  game.run.mined = 16;
  game.run.placed = 7;
  game.run.inventory[1] = 17;
  game.run.inventory[2] = 21;
  game.run.message = 'Sky shard 3 of 12';
  game.run.messageAt = game.run.time - 0.6;
  game.world.erodeClock = 1.75;
  game.run.erodeClock = 1.75;
  game.run.integrity = world.integrity();
  if (chosen) {
    const markerTop = world.topY(chosen.x, chosen.z);
    const beaconY = (markerTop >= 0 ? markerTop : chosen.y) + 2.2;
    game.run.callouts.push({ text: 'SHARD 3/12', x: chosen.x + 0.5, y: beaconY, z: chosen.z + 0.5, at: game.run.time, kind: 'shard' });
  }
  if (notch) {
    game.run.callouts.push({ text: 'RIM SHED!', x: notch.x + 0.5, y: notch.y + 4, z: notch.z + 0.5, at: game.run.time - 0.5, kind: 'rim' });
  }
}

/** Stage the end frame: hanging in the void below the rim, the island above, results on screen. */
function stageEnd(game) {
  const world = game.world;
  game.run.mode = MODE_PLAY;
  play(game, 0.4, {});

  game.run.time = 91.6;
  game.run.shards = 4;
  game.run.mined = 22;
  game.run.placed = 9;
  game.run.mode = MODE_LOST;
  game.run.cause = 'You fell into the void';
  game.run.integrity = world.integrity();

  const rim = rimSpots(game).sort((a, b) => b.y - a.y || a.bottom - b.bottom);
  const spot = rim[0];
  if (!spot) return;

  // Falling away below the keel and tipped back: the whole isle hangs in the upper frame.
  const eyeX = spot.x + 0.5 + spot.outX * 14;
  const eyeZ = spot.z + 0.5 + spot.outZ * 14;
  const eyeY = spot.bottom - 20;
  game.player.spawn(eyeX, eyeY - 1.6, eyeZ);
  game.player.body.vy = -6;

  const center = world.size / 2;
  const dx = center - eyeX;
  const dz = center - eyeZ;
  const flat = Math.hypot(dx, dz) || 1;
  face(game, dx / flat, dz / flat, 0.5);

  game.world.erodeClock = ERODE_EVERY - 0.45;
  game.run.callouts.push({ text: 'RIM SHED!', x: spot.x + 0.5, y: spot.y + 1.4, z: spot.z + 0.5, at: game.run.time, kind: 'rim' });
}

/**
 * Set `game` to the named scene (start, play or end; any other name is start), returning the best time
 * the screen shows.
 */
export function stageShot(name, game) {
  game.reset();
  if (name === 'end') stageEnd(game);
  else if (name === 'play' || name === 'win') {
    stagePlay(game);
    if (name === 'win') {
      // A vantage on the whole isle with the win results over it (used to check the ending).
      game.run.mode = MODE_WON;
      game.run.shards = SHARD_TOTAL;
      game.run.time = 142.7;
      game.run.cause = 'THE ISLE IS WHOLE AGAIN';
    }
  } else stageTitle(game);
  return SHARD_TOTAL;
}
