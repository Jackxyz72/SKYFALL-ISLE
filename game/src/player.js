// The skydiver: a box body that walks, sprints, jumps and falls through the block grid, stopped by
// solid cells one axis at a time, plus the look angles and the reach test for the aimed block.
import { PLAYER, REACH } from './config.js';

export function createPlayer(world) {
  const body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: false, walked: 0 };
  const look = { yaw: 0, pitch: -0.08 };
  const HW = PLAYER.halfWidth;

  /** Whether the box standing at (x, y, z) would overlap a solid cell. */
  function hits(x, y, z) {
    const x0 = Math.floor(x - HW + 1e-4);
    const x1 = Math.floor(x + HW - 1e-4);
    const z0 = Math.floor(z - HW + 1e-4);
    const z1 = Math.floor(z + HW - 1e-4);
    const y0 = Math.floor(y + 1e-3);
    const y1 = Math.floor(y + PLAYER.height - 1e-3);
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cz = z0; cz <= z1; cz += 1) {
        for (let cx = x0; cx <= x1; cx += 1) if (world.solid(cx, cy, cz)) return true;
      }
    }
    return false;
  }

  function spawn(x, y, z) {
    body.x = x;
    body.z = z;
    body.y = y;
    body.vx = 0;
    body.vy = 0;
    body.vz = 0;
    body.onGround = false;
    for (let lift = 0; lift < 6 && hits(body.x, body.y, body.z); lift += 1) body.y += 1;
  }

  /** One axis of motion, stopped flush against the first solid cell it meets. */
  function moveAxis(axis, amount) {
    if (amount === 0) return;
    if (axis === 'y') {
      const ny = body.y + amount;
      if (!hits(body.x, ny, body.z)) {
        body.y = ny;
        return;
      }
      if (amount < 0) {
        body.y = Math.floor(ny) + 1 + 1e-4;
        body.onGround = true;
      } else {
        body.y = Math.ceil(ny + PLAYER.height) - PLAYER.height - 1e-4;
      }
      body.vy = 0;
      return;
    }
    const nx = axis === 'x' ? body.x + amount : body.z + amount;
    const test = axis === 'x' ? hits(nx, body.y, body.z) : hits(body.x, body.y, nx);
    if (!test) {
      if (axis === 'x') body.x = nx;
      else body.z = nx;
      return;
    }
    const limit = amount > 0 ? Math.floor(nx + HW) - HW - 1e-4 : Math.floor(nx - HW) + 1 + HW + 1e-4;
    if (axis === 'x') {
      body.x = limit;
      body.vx = 0;
    } else {
      body.z = limit;
      body.vz = 0;
    }
  }

  /** Advance the body one fixed step; `controls` carries forward/strafe/jump/sprint. */
  function update(dt, controls) {
    const speed = controls.sprint ? PLAYER.sprint : PLAYER.speed;
    const sin = Math.sin(look.yaw);
    const cos = Math.cos(look.yaw);
    let wishX = -sin * controls.forward + cos * controls.strafe;
    let wishZ = -cos * controls.forward - sin * controls.strafe;
    const len = Math.hypot(wishX, wishZ);
    if (len > 1) {
      wishX /= len;
      wishZ /= len;
    }
    body.vx = wishX * speed;
    body.vz = wishZ * speed;
    body.walked += len > 0 && body.onGround ? speed * dt : 0;

    if (controls.jump && body.onGround) {
      body.vy = PLAYER.jump;
      body.onGround = false;
    }
    body.vy = Math.max(body.vy - PLAYER.gravity * dt, -PLAYER.maxFall);

    moveAxis('x', body.vx * dt);
    moveAxis('z', body.vz * dt);
    body.onGround = false;
    moveAxis('y', body.vy * dt);
  }

  /** Turn the head by a mouse delta in pixels. */
  function lookBy(dx, dy) {
    look.yaw -= dx * PLAYER.turn;
    look.pitch -= dy * PLAYER.turn;
    const limit = Math.PI / 2 - 0.01;
    look.pitch = Math.max(-limit, Math.min(limit, look.pitch));
    if (look.yaw > Math.PI) look.yaw -= Math.PI * 2;
    if (look.yaw < -Math.PI) look.yaw += Math.PI * 2;
  }

  function eye() {
    return { x: body.x, y: body.y + PLAYER.eye, z: body.z };
  }

  /** The unit vector the head looks along. */
  function direction() {
    const flat = Math.cos(look.pitch);
    return { x: -Math.sin(look.yaw) * flat, y: Math.sin(look.pitch), z: -Math.cos(look.yaw) * flat };
  }

  /** Whether a cell's centre is within arm's reach of the eye. */
  function reaches(x, y, z) {
    const e = eye();
    return Math.hypot(x + 0.5 - e.x, y + 0.5 - e.y, z + 0.5 - e.z) <= REACH;
  }

  /** Whether a cell would overlap the body (so a block is never placed inside the skydiver). */
  function overlaps(x, y, z) {
    return x + 1 > body.x - HW && x < body.x + HW
      && z + 1 > body.z - HW && z < body.z + HW
      && y + 1 > body.y && y < body.y + PLAYER.height;
  }

  return { body, look, spawn, update, lookBy, eye, direction, reaches, overlaps, hits };
}
