// Which block the arm points at: a walk of the grid along the look ray (Amanatides and Woo), one cell
// at a time, stopping at the first solid cell and reporting the face it was entered through, which is
// where a placed block goes.
export function pickCell(world, origin, dir, maxDistance) {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);

  const stepX = dir.x > 0 ? 1 : dir.x < 0 ? -1 : 0;
  const stepY = dir.y > 0 ? 1 : dir.y < 0 ? -1 : 0;
  const stepZ = dir.z > 0 ? 1 : dir.z < 0 ? -1 : 0;

  const deltaX = stepX === 0 ? Infinity : Math.abs(1 / dir.x);
  const deltaY = stepY === 0 ? Infinity : Math.abs(1 / dir.y);
  const deltaZ = stepZ === 0 ? Infinity : Math.abs(1 / dir.z);

  let maxX = stepX === 0 ? Infinity : (stepX > 0 ? x + 1 - origin.x : origin.x - x) * deltaX;
  let maxY = stepY === 0 ? Infinity : (stepY > 0 ? y + 1 - origin.y : origin.y - y) * deltaY;
  let maxZ = stepZ === 0 ? Infinity : (stepZ > 0 ? z + 1 - origin.z : origin.z - z) * deltaZ;

  let face = { x: 0, y: 1, z: 0 };
  let travelled = 0;

  for (let guard = 0; guard < 256; guard += 1) {
    if (world.solid(x, y, z)) return { x, y, z, face };
    if (maxX < maxY && maxX < maxZ) {
      x += stepX;
      travelled = maxX;
      maxX += deltaX;
      face = { x: -stepX, y: 0, z: 0 };
    } else if (maxY < maxZ) {
      y += stepY;
      travelled = maxY;
      maxY += deltaY;
      face = { x: 0, y: -stepY, z: 0 };
    } else {
      z += stepZ;
      travelled = maxZ;
      maxZ += deltaZ;
      face = { x: 0, y: 0, z: -stepZ };
    }
    if (travelled > maxDistance) return null;
  }
  return null;
}
