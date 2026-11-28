// The three.js side of SKYFALL ISLE: the sky dome, the clouds, satellite isles and birds that give the
// void its scale and motion, one mesh per chunk rebuilt only when a block in it changes, a beacon of
// light over every sky shard, a waterfall spilling off the rim, debris falling from the shedding edge,
// the aimed-block outline, and a small pool of dust for every block that leaves the isle.
import * as THREE from '../vendor/three.min.js';
import { BLOCKS } from './config.js';
import { buildChunkMesh } from './mesher.js';
import { createAtlasCanvas } from './textures.js';
import { MODE_TITLE } from './game.js';
import { CHUNK, WORLD_SIZE } from './config.js';

const DUST_MAX = 420;
const DUST_PER_BLOCK = 5;
const FOG_COLOR = 0x9dc2df;
/** How many loose blocks tumble off the rim at any moment. */
const DEBRIS_MAX = 30;
/** How many birds circle the isle. */
const BIRD_COUNT = 15;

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

/** A cluster of boxes: the satellite isles and the clouds are both just loose piles of them. */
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

/** A satellite isle: a grass cap over a tapering keel of rock. */
function satellite(materials, scale) {
  const group = blockPile(materials.rock, [
    [0, 0, 0, 15, 2.6, 12],
    [0, -2.2, 0, 11, 2.4, 9],
    [1, -4.4, 0, 7, 2.6, 6],
    [0, -6.4, 0, 3.4, 2.4, 3],
  ], 0.24);
  const cap = blockPile([materials.turf], [
    [0, 1.5, 0, 14.2, 1.0, 11.2],
    [-4, 1.6, 3, 4, 1.2, 4],
  ], 0.24);
  group.add(cap);
  group.scale.setScalar(scale);
  return group;
}

/** The backdrop: satellite isles drifting on both sides and clouds above and below the hero isle. */
function addBackdrop(scene) {
  const rock = new THREE.MeshBasicMaterial({ color: 0x5c6d86, fog: true });
  const darkRock = new THREE.MeshBasicMaterial({ color: 0x46536a, fog: true });
  const turf = new THREE.MeshBasicMaterial({ color: 0x4f9a3a, fog: true });
  const cloud = new THREE.MeshBasicMaterial({ color: 0xdde8f6, fog: true, transparent: true, opacity: 0.9 });
  const materials = { rock, darkRock, turf, cloud };

  const farIsles = [
    { at: [-78, 6, -58], scale: 1.45, dark: true },
    { at: [72, 2, -86], scale: 1.15 },
    { at: [60, 18, 76], scale: 0.95, dark: true },
    { at: [-66, 24, 82], scale: 0.8 },
    { at: [-48, -6, -20], scale: 0.62 },
    { at: [46, -10, 30], scale: 0.55, dark: true },
    { at: [12, 30, -64], scale: 0.7 },
    { at: [-36, 34, 6], scale: 0.5, dark: true },
    { at: [30, -18, -40], scale: 0.45 },
  ];
  for (const isle of farIsles) {
    const pile = satellite(isle.dark ? { rock: darkRock, turf } : materials, isle.scale);
    pile.position.set(...isle.at);
    scene.add(pile);
  }

  const clouds = [
    [-40, 34, -30], [30, 40, -50], [70, 30, 10], [-70, 38, 40], [10, 46, 70], [96, 42, 66],
    [-24, 44, 12], [52, 36, 34],
    [-30, -26, -18], [26, -30, -36], [-48, -34, 26], [58, -24, 44], [8, -38, 4], [-12, -20, 54],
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

/** A flock of birds circling the isle, wings beating: small dark chevrons against the sky. */
function addBirds(scene) {
  const material = new THREE.MeshBasicMaterial({ color: 0x2f3f55, fog: true });
  const wingGeometry = new THREE.BoxGeometry(0.9, 0.08, 0.3);
  const birds = [];
  for (let i = 0; i < BIRD_COUNT; i += 1) {
    const group = new THREE.Group();
    const left = new THREE.Mesh(wingGeometry, material);
    const right = new THREE.Mesh(wingGeometry, material);
    left.position.x = -0.42;
    right.position.x = 0.42;
    group.add(left, right);
    const flock = i % 3;
    birds.push({
      group,
      left,
      right,
      angle: (i / BIRD_COUNT) * Math.PI * 2 + flock * 0.4,
      radius: 24 + flock * 7 + (i % 4) * 2.2,
      height: 26 + flock * 4 + (i % 3),
      spin: 0.12 + flock * 0.03,
      phase: i * 1.7,
      bob: 1.4 + flock * 0.5,
    });
    scene.add(group);
  }
  const center = WORLD_SIZE / 2;
  return function updateBirds(dt, clock) {
    for (const bird of birds) {
      bird.angle += bird.spin * dt;
      bird.group.position.set(
        center + Math.cos(bird.angle) * bird.radius,
        bird.height + Math.sin(bird.angle * 1.3 + bird.phase) * bird.bob,
        center + Math.sin(bird.angle) * bird.radius,
      );
      bird.group.rotation.y = -bird.angle + Math.PI / 2;
      const flap = Math.sin(clock * 7 + bird.phase) * 0.55;
      bird.left.rotation.z = flap;
      bird.right.rotation.z = -flap;
    }
  };
}

/** Light over the shards: every shard gets a spinning crystal and a beacon; the nearest one blazes. */
function addShardBeacons(scene) {
  const crystalGeometry = new THREE.OctahedronGeometry(0.46, 0);
  const shellGeometry = new THREE.OctahedronGeometry(0.95, 0);
  const beamGeometry = new THREE.CylinderGeometry(0.34, 0.62, 1, 12, 1, true);
  const ringGeometry = new THREE.RingGeometry(0.7, 1.5, 20);
  const markers = new Map();

  return function updateBeacons(world, run, clock, dt) {
    const pending = world.pendingShards();
    const keep = new Set();
    const near = run.nearestPos;
    for (const p of pending) {
      const key = `${p.x},${p.y},${p.z}`;
      keep.add(key);
      let marker = markers.get(key);
      if (!marker) {
        const group = new THREE.Group();
        const crystal = new THREE.Mesh(crystalGeometry, new THREE.MeshBasicMaterial({ color: 0xa9f7ff, fog: false }));
        const shell = new THREE.Mesh(shellGeometry, new THREE.MeshBasicMaterial({
          color: 0x63e6ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
        }));
        crystal.add(shell);
        const beamMaterial = new THREE.MeshBasicMaterial({
          color: 0x8df0ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending,
          depthWrite: false, side: THREE.DoubleSide, fog: false,
        });
        const beam = new THREE.Mesh(beamGeometry, beamMaterial);
        const ringMaterial = new THREE.MeshBasicMaterial({
          color: 0x9ff4ff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending,
          depthWrite: false, side: THREE.DoubleSide, fog: false,
        });
        const ring = new THREE.Mesh(ringGeometry, ringMaterial);
        ring.rotation.x = -Math.PI / 2;
        group.add(crystal, beam, ring);
        scene.add(group);
        marker = { group, crystal, beam, ring, beamMaterial, ringMaterial };
        markers.set(key, marker);
      }
      const top = Math.max(world.topY(p.x, p.z) ?? -1, p.y);
      const isNear = near !== null && near !== undefined && near.x === p.x && near.y === p.y && near.z === p.z;
      const hover = top + (isNear ? 3.6 : 2.5) + Math.sin(clock * 1.8 + p.x * 0.7) * 0.22;
      marker.crystal.position.set(p.x + 0.5, hover, p.z + 0.5);
      marker.crystal.rotation.y += dt * (isNear ? 2.4 : 1.2);
      marker.crystal.rotation.z = Math.sin(clock * 0.9 + p.z) * 0.22;
      const pulse = 1 + Math.sin(clock * 2.4 + p.x) * 0.12;
      marker.crystal.scale.setScalar(isNear ? 1.5 * pulse : 0.62 * pulse);
      marker.crystal.material.color.setHex(isNear ? 0xd6feff : 0x8fe9f7);
      const height = isNear ? 42 : 9;
      marker.beam.scale.set(isNear ? 1.4 : 0.6, height, isNear ? 1.4 : 0.6);
      marker.beam.position.set(p.x + 0.5, hover + height / 2, p.z + 0.5);
      marker.beamMaterial.opacity = isNear ? 0.4 : 0.05;
      marker.ring.position.set(p.x + 0.5, top + 0.06, p.z + 0.5);
      marker.ring.scale.setScalar((isNear ? 1.2 : 0.7) * pulse);
      marker.ringMaterial.opacity = isNear ? 0.5 : 0.16;
    }
    for (const [key, marker] of markers) {
      if (keep.has(key)) continue;
      scene.remove(marker.group);
      marker.beamMaterial.dispose();
      marker.ringMaterial.dispose();
      markers.delete(key);
    }
  };
}

/** The waterfall: a river across the turf and a column of water spilling off the rim into the void. */
function addWaterfall(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const water = new THREE.MeshBasicMaterial({ color: 0x63c9e8, transparent: true, opacity: 0.7, fog: true });
  const foam = new THREE.MeshBasicMaterial({ color: 0xd6f4ff, transparent: true, opacity: 0.85, fog: true });
  const streamGeometry = new THREE.BoxGeometry(1.35, 1.0, 1.2);
  const segments = [];
  for (let i = 0; i < 20; i += 1) {
    const mesh = new THREE.Mesh(streamGeometry, i < 2 ? foam : water);
    group.add(mesh);
    segments.push(mesh);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 1.6), foam);
  const river = [];
  for (let i = 0; i < 4; i += 1) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.5 - i * 0.12, 0.16, 1.6), water);
    group.add(slab);
    river.push(slab);
  }
  group.add(mouth);

  let placedFor = -1;
  let anchor = { x: 37, top: 17, z: 26, open: 1 };
  function place(world) {
    let best = null;
    for (let x = world.size - 3; x >= world.size / 2; x -= 1) {
      for (let z = Math.floor(world.size / 2) - 9; z <= world.size / 2 + 9; z += 1) {
        if (world.topY(x, z) < 0) continue;
        const y = world.topY(x, z);
        if (world.solid(x + 1, y, z) || !world.solid(x, y, z)) continue;
        if (world.get(x, y, z) !== 1 && world.get(x, y, z) !== 6) continue;
        if (!best || y > best.top) best = { x, z, top: y };
      }
    }
    anchor = best ?? { x: Math.floor(world.size / 2), z: Math.floor(world.size / 2), top: world.topY(Math.floor(world.size / 2), Math.floor(world.size / 2)) };
    placedFor = world.generation;
  }

  return function updateWaterfall(world, clock) {
    if (placedFor !== world.generation) place(world);
    const { x, z, top } = anchor;
    group.position.set(x + 1.05, top, z + 0.5);
    mouth.position.set(0, 0.1, 0);
    river.forEach((slab, i) => {
      slab.position.set(-(i + 1) * 1.35, 0.24, 0);
      slab.visible = top > 0;
    });
    for (let i = 0; i < segments.length; i += 1) {
      const drop = (i * 0.95 + clock * 4.4) % 19;
      segments[i].position.set(
        Math.sin((drop + i) * 0.6 + clock) * 0.12,
        -0.5 - drop,
        Math.sin(drop * 0.35 + clock * 1.5) * 0.1,
      );
    }
  };
}

/** Loose blocks forever tumbling off the rim: the isle is visibly shedding even between sheds. */
function addDebris(scene) {
  const geometry = new THREE.BoxGeometry(0.52, 0.52, 0.52);
  const materials = [
    new THREE.MeshBasicMaterial({ color: 0x8a5a36, fog: true }),
    new THREE.MeshBasicMaterial({ color: 0x8d929b, fog: true }),
    new THREE.MeshBasicMaterial({ color: 0xd8c27a, fog: true }),
    new THREE.MeshBasicMaterial({ color: 0x4f9a3a, fog: true }),
  ];
  const pieces = [];
  for (let i = 0; i < DEBRIS_MAX; i += 1) {
    const mesh = new THREE.Mesh(geometry, materials[i % materials.length]);
    mesh.visible = false;
    scene.add(mesh);
    pieces.push({ mesh, vy: 0, spin: 0, live: false });
  }
  const rim = [];
  let rimFor = -1;
  function collectRim(world) {
    rim.length = 0;
    for (let x = 1; x < world.size - 1; x += 2) {
      for (let z = 1; z < world.size - 1; z += 2) {
        const y = world.topY(x, z);
        if (y < 2) continue;
        if (world.solid(x + 1, y, z) && world.solid(x - 1, y, z) && world.solid(x, y, z + 1) && world.solid(x, y, z - 1)) continue;
        rim.push({ x, y, z });
      }
    }
    rimFor = world.generation;
  }
  let spawnClock = 0;
  return function updateDebris(world, dt, clock) {
    if (rimFor !== world.generation) collectRim(world);
    spawnClock += dt;
    if (spawnClock > 0.1 && rim.length > 0) {
      spawnClock = 0;
      const piece = pieces.find((p) => !p.live);
      if (piece) {
        const spot = rim[Math.floor(Math.random() * rim.length)];
        piece.live = true;
        piece.mesh.visible = true;
        piece.mesh.position.set(spot.x + 0.5 + (Math.random() - 0.5) * 1.4, spot.y + 0.2, spot.z + 0.5 + (Math.random() - 0.5) * 1.4);
        piece.vy = -1 - Math.random() * 2;
        piece.spin = (Math.random() - 0.5) * 3;
      }
    }
    for (const piece of pieces) {
      if (!piece.live) continue;
      piece.vy -= 9 * dt;
      piece.mesh.position.y += piece.vy * dt;
      piece.mesh.position.x += Math.sin(clock * 2 + piece.spin * 5) * 0.4 * dt;
      piece.mesh.rotation.x += piece.spin * dt;
      piece.mesh.rotation.y += piece.spin * 0.7 * dt;
      if (piece.mesh.position.y < -34) {
        piece.live = false;
        piece.mesh.visible = false;
      }
    }
  };
}

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(FOG_COLOR, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOG_COLOR, 52, 210);
  addSky(scene);
  addBackdrop(scene);
  const updateBirds = addBirds(scene);
  const updateBeacons = addShardBeacons(scene);
  const updateWaterfall = addWaterfall(scene);
  const updateDebris = addDebris(scene);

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

  const projected = new THREE.Vector3();
  /** Where a world point lands on the canvas, for the floating callouts; null when behind the head. */
  function project(x, y, z) {
    projected.set(x, y, z).project(camera);
    if (projected.z > 1) return null;
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    return { x: (projected.x * 0.5 + 0.5) * width, y: (-projected.y * 0.5 + 0.5) * height };
  }

  /** Paint one frame of `game`, advancing the dust by `dt`. */
  function draw(game, dt) {
    clock += dt;
    const { world, player, run } = game;
    sync(world);
    stepDust(dt);
    updateBirds(dt, clock);
    updateWaterfall(world, clock);
    updateDebris(world, dt, clock);
    updateBeacons(world, run, clock, dt);

    if (run.mode === MODE_TITLE) {
      // The title screen holds the hero isle large and low in the frame so the name sits on its rim.
      const angle = (run.titleAngle ?? 0.7) + clock * 0.03;
      const radius = 34;
      const center = WORLD_SIZE / 2;
      camera.position.set(center + Math.cos(angle) * radius, 27, center + Math.sin(angle) * radius);
      camera.lookAt(center, 12.5, center);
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

  return { draw, burst, sync, resize, project };
}
