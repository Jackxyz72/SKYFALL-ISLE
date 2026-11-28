// The three.js side of SKYFALL ISLE: the sky dome, the clouds and far isles that give the void its
// scale, one mesh per chunk rebuilt only when a block in it changes, the aimed-block outline, and a
// small pool of dust for every block that leaves the isle.
import * as THREE from '../vendor/three.min.js';
import { ATLAS_COLUMNS, BLOCKS, TILE_PIXELS } from './config.js';
import { buildChunkMesh } from './mesher.js';
import { createAtlasCanvas } from './textures.js';
import { MODE_TITLE } from './game.js';
import { CHUNK, PLAYER, WORLD_SIZE } from './config.js';

const DUST_MAX = 420;
const DUST_PER_BLOCK = 5;
const FOG_COLOR = 0x9dc2df;

/** A sky dome painted by hand: deep space overhead, a warm haze at the horizon, dark below the isle. */
function addSky(scene) {
  const geometry = new THREE.SphereGeometry(320, 32, 20);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const overhead = new THREE.Color('#0b1734');
  const upper = new THREE.Color('#4d86bd');
  const horizon = new THREE.Color('#f3c9a2');
  const below = new THREE.Color('#241d3d');
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const t = position.getY(i) / 320;
    if (t >= 0.45) color.copy(overhead);
    else if (t >= 0.1) color.copy(upper).lerp(overhead, (t - 0.1) / 0.35);
    else if (t >= 0) color.copy(horizon).lerp(upper, t / 0.1);
    else color.copy(horizon).lerp(below, Math.min(1, -t / 0.16));
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const dome = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  dome.position.y = 10;
  scene.add(dome);
}

/** A cluster of boxes: the far isles and the clouds are both just loose piles of them. */
function blockPile(material, boxes, spin) {
  const group = new THREE.Group();
  for (const [x, y, z, sx, sy, sz] of boxes) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = spin;
    group.add(mesh);
  }
  return group;
}

/** The backdrop: three small isles drifting in the haze and a few clouds between them. */
function addBackdrop(scene) {
  const rock = new THREE.MeshBasicMaterial({ color: 0x5c6d86, fog: true });
  const darkRock = new THREE.MeshBasicMaterial({ color: 0x46536a, fog: true });
  const cloud = new THREE.MeshBasicMaterial({ color: 0xdde8f6, fog: true, transparent: true, opacity: 0.9 });

  const farIsles = [
    { at: [-86, 4, -64], scale: 1.5, rock },
    { at: [78, -2, -96], scale: 1.1, rock: darkRock },
    { at: [64, 16, 84], scale: 0.85, rock },
    { at: [-72, 20, 88], scale: 0.7, rock: darkRock },
  ];
  for (const isle of farIsles) {
    const boxes = [
      [0, 0, 0, 20, 3.2, 16],
      [2, -3.4, 1, 12, 3.4, 9],
      [-1, -6.6, 0, 7, 3.6, 6],
      [0, -9.8, 0, 3, 3.4, 3],
      [-7, 1.4, -4, 5, 1.6, 5],
      [6, 0.9, 5, 4, 1.2, 4],
    ];
    const pile = blockPile(isle.rock, boxes, 0.3);
    pile.position.set(...isle.at);
    pile.scale.setScalar(isle.scale);
    scene.add(pile);
  }

  const clouds = [
    [-40, 34, -30], [30, 40, -50], [70, 30, 10], [-70, 38, 40], [10, 46, 70], [96, 42, 66],
  ];
  for (const [x, y, z] of clouds) {
    const boxes = [
      [0, 0, 0, 14, 2.4, 9],
      [5, 1.2, 2, 9, 2, 7],
      [-6, 0.8, -2, 8, 1.8, 8],
      [1, 2.2, -1, 7, 1.4, 6],
    ];
    const pile = blockPile(cloud, boxes, 0.15);
    pile.position.set(x, y, z);
    scene.add(pile);
  }
}

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(FOG_COLOR, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOG_COLOR, 52, 210);
  addSky(scene);
  addBackdrop(scene);

  const camera = new THREE.PerspectiveCamera(74, 16 / 9, 0.06, 620);
  camera.rotation.order = 'YXZ';

  const atlas = new THREE.CanvasTexture(createAtlasCanvas());
  atlas.magFilter = THREE.NearestFilter;
  atlas.minFilter = THREE.NearestFilter;
  atlas.generateMipmaps = false;
  atlas.flipY = false;
  atlas.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true, fog: true });

  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
    new THREE.LineBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.9 }),
  );
  outline.visible = false;
  scene.add(outline);

  // Dust: one Points cloud whose particles are parked below the world while they are unused.
  const dustPositions = new Float32Array(DUST_MAX * 3);
  const dustColors = new Float32Array(DUST_MAX * 3);
  const dustVelocity = new Float32Array(DUST_MAX * 3);
  const dustLife = new Float32Array(DUST_MAX);
  for (let i = 0; i < DUST_MAX; i += 1) dustPositions[i * 3 + 1] = -9999;
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  dustGeometry.setAttribute('color', new THREE.BufferAttribute(dustColors, 3));
  const dust = new THREE.Points(
    dustGeometry,
    new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, sizeAttenuation: true }),
  );
  dust.frustumCulled = false;
  scene.add(dust);
  let dustCursor = 0;
  const scratchColor = new THREE.Color();

  const chunks = new Map();
  let clock = 0;

  function rebuildChunk(world, cx, cz) {
    const key = `${cx},${cz}`;
    const data = buildChunkMesh(world, cx, cz);
    const existing = chunks.get(key);
    if (!data) {
      if (existing) {
        scene.remove(existing);
        existing.geometry.dispose();
        chunks.delete(key);
      }
      return;
    }
    let mesh = existing;
    if (!mesh) {
      mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
      chunks.set(key, mesh);
      scene.add(mesh);
    }
    const geometry = mesh.geometry;
    geometry.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
    geometry.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
    geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
    geometry.computeBoundingSphere();
  }

  /** Rebuild the chunks the world says have changed. */
  function sync(world) {
    for (const key of world.takeDirty()) {
      const [cx, cz] = key.split(',').map(Number);
      if (cx < 0 || cz < 0 || cx * CHUNK >= WORLD_SIZE || cz * CHUNK >= WORLD_SIZE) continue;
      rebuildChunk(world, cx, cz);
    }
  }

  /** A handful of dust where a block used to be. */
  function burst(x, y, z, id) {
    const hex = BLOCKS[id] && BLOCKS[id].dust ? BLOCKS[id].dust : '#c8c8c8';
    scratchColor.set(hex);
    for (let n = 0; n < DUST_PER_BLOCK; n += 1) {
      const i = dustCursor;
      dustCursor = (dustCursor + 1) % DUST_MAX;
      dustPositions[i * 3] = x + (Math.random() - 0.5) * 0.7;
      dustPositions[i * 3 + 1] = y + (Math.random() - 0.5) * 0.7;
      dustPositions[i * 3 + 2] = z + (Math.random() - 0.5) * 0.7;
      dustVelocity[i * 3] = (Math.random() - 0.5) * 2.4;
      dustVelocity[i * 3 + 1] = 3 + Math.random() * 3;
      dustVelocity[i * 3 + 2] = (Math.random() - 0.5) * 2.4;
      dustLife[i] = 0.7 + Math.random() * 0.5;
      const tint = 0.75 + Math.random() * 0.45;
      dustColors[i * 3] = scratchColor.r * tint;
      dustColors[i * 3 + 1] = scratchColor.g * tint;
      dustColors[i * 3 + 2] = scratchColor.b * tint;
    }
    dustGeometry.attributes.color.needsUpdate = true;
  }

  function stepDust(dt) {
    let alive = false;
    for (let i = 0; i < DUST_MAX; i += 1) {
      if (dustLife[i] <= 0) continue;
      dustLife[i] -= dt;
      alive = true;
      if (dustLife[i] <= 0) {
        dustPositions[i * 3 + 1] = -9999;
        continue;
      }
      dustVelocity[i * 3 + 1] -= 15 * dt;
      dustPositions[i * 3] += dustVelocity[i * 3] * dt;
      dustPositions[i * 3 + 1] += dustVelocity[i * 3 + 1] * dt;
      dustPositions[i * 3 + 2] += dustVelocity[i * 3 + 2] * dt;
    }
    if (alive) dustGeometry.attributes.position.needsUpdate = true;
  }

  function resize() {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  /** Paint one frame of `game`, advancing the dust by `dt`. */
  function draw(game, dt) {
    clock += dt;
    const { world, player, run } = game;
    sync(world);
    stepDust(dt);

    if (run.mode === MODE_TITLE) {
      // The title screen drifts around the isle so the whole floating slab stays in view.
      const angle = clock * 0.055 - 0.9;
      const radius = 52;
      const center = WORLD_SIZE / 2;
      camera.position.set(center + Math.cos(angle) * radius, 30, center + Math.sin(angle) * radius);
      camera.lookAt(center, 13, center);
    } else {
      const eye = player.eye();
      const bob = run.mode === 'play' ? Math.sin(player.body.walked * 2.6) * 0.035 : 0;
      camera.position.set(eye.x, eye.y + bob, eye.z);
      camera.rotation.set(player.look.pitch, player.look.yaw, 0);
    }

    if (run.target) {
      outline.position.set(run.target.x + 0.5, run.target.y + 0.5, run.target.z + 0.5);
      outline.visible = true;
    } else {
      outline.visible = false;
    }

    renderer.render(scene, camera);
  }

  return { draw, burst, sync, resize };
}
