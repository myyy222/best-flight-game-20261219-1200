// The Ember Coast itself: one analytic heightfield every system agrees on —
// renderer, collision, cargo and the minimap all ask terrainHeight().

import { AIRFIELD, WORLD } from "./config.js";
import { clamp, distance2D, fbm, mulberry32, smoothstep } from "./random.js";

function flattenToward(height, x, z, cx, cz, inner, outer, target) {
  const d = distance2D(x, z, cx, cz);
  const t = smoothstep(inner, outer, d);
  return target + (height - target) * t;
}

export function terrainHeight(x, z) {
  // Rolling farmland hills, growing into the Cinder ridge in the east.
  let h = 26 + fbm(x * 0.00042 + 3.1, z * 0.00042 - 1.7, 4, 11) * 150;
  h += fbm(x * 0.0016, z * 0.0016, 3, 23) * 34;
  const ridge = smoothstep(1400, 4200, x);
  h += ridge * ridge * (320 + fbm(x * 0.0009, z * 0.0009 + 8, 4, 37) * 420);
  const north = smoothstep(-2600, -5200, z);
  h += north * 180 * fbm(x * 0.0007 + 9, z * 0.0007, 3, 41);
  // The coast: land shelves down through the beach into the Ember Sea.
  const coast = smoothstep(WORLD.coastX + 700, WORLD.coastX - 900, x);
  h = h * (1 - coast) + (-16) * coast;
  // Lake Ember sits in its own bowl north-east of the field.
  const lakeD = distance2D(x, z, WORLD.lake.x, WORLD.lake.z);
  const lakeT = smoothstep(WORLD.lake.radius * 0.72, WORLD.lake.radius * 1.25, lakeD);
  h = (WORLD.lake.level - 7) * (1 - lakeT) + h * lakeT;
  // Worked land is flat land: airfield, town, farm and beacon headland.
  h = flattenToward(h, x, z, WORLD.town.x, WORLD.town.z, 330, 780, 14);
  h = flattenToward(h, x, z, WORLD.farm.x, WORLD.farm.z, 300, 720, 30);
  h = flattenToward(h, x, z, WORLD.beacon.x, WORLD.beacon.z, 240, 640, 68);
  // The strip and its apron: a long flat shelf along the runway centreline.
  const along = Math.abs(z - AIRFIELD.runwayZ);
  const across = Math.abs(x - AIRFIELD.runwayX);
  const stripT = Math.max(smoothstep(150, 560, across), smoothstep(760, 1350, along));
  h = AIRFIELD.elevation * (1 - stripT) + h * stripT;
  return h;
}

export function terrainNormal(x, z) {
  const e = 14;
  const hx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const hz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  const inv = 1 / Math.sqrt(hx * hx + hz * hz + 4 * e * e);
  return { x: -hx * inv, y: 2 * e * inv, z: -hz * inv };
}

export function isOnRunway(x, z, margin = 0) {
  return (
    Math.abs(x - AIRFIELD.runwayX) <= AIRFIELD.runwayWidth / 2 + margin &&
    Math.abs(z - AIRFIELD.runwayZ) <= AIRFIELD.runwayLength / 2 + margin
  );
}

export function groundHeightAt(x, z) {
  if (isOnRunway(x, z, 6)) return AIRFIELD.elevation;
  return Math.max(terrainHeight(x, z), WORLD.seaLevel);
}

// ---- Scenery placement (seeded once, shared by renderer and minimap) ----

function scatter(seed, count, place) {
  const rng = mulberry32(seed);
  const out = [];
  let guard = count * 30;
  while (out.length < count && guard > 0) {
    guard -= 1;
    const item = place(rng);
    if (item) out.push(item);
  }
  return out;
}

export const TREES = scatter(101, 900, (rng) => {
  const x = -2400 + rng() * 6800;
  const z = -4600 + rng() * 8200;
  const h = terrainHeight(x, z);
  if (h < 16 || h > 330) return null;
  if (isOnRunway(x, z, 120)) return null;
  if (distance2D(x, z, WORLD.town.x, WORLD.town.z) < 430) return null;
  if (distance2D(x, z, WORLD.lake.x, WORLD.lake.z) < WORLD.lake.radius + 60) return null;
  const grove = fbm(x * 0.0011 + 20, z * 0.0011, 3, 53);
  if (grove < 0.52 && rng() > 0.25) return null;
  return { x, z, y: h, scale: 0.75 + rng() * 0.9, hue: rng() };
});

export const BUILDINGS = scatter(202, 150, (rng) => {
  const angle = rng() * Math.PI * 2;
  const radius = Math.pow(rng(), 0.6) * 400;
  const x = WORLD.town.x + Math.cos(angle) * radius;
  const z = WORLD.town.z + Math.sin(angle) * radius * 0.8;
  const h = terrainHeight(x, z);
  if (h < 8) return null;
  return {
    x,
    z,
    y: h,
    w: 16 + rng() * 26,
    d: 16 + rng() * 26,
    height: 12 + rng() * (radius < 150 ? 46 : 24),
    rot: Math.floor(rng() * 4) * (Math.PI / 2) + (rng() - 0.5) * 0.2,
    tone: rng(),
  };
});

export const FARM_BUILDINGS = [
  { x: WORLD.farm.x - 90, z: WORLD.farm.z + 40, w: 54, d: 30, height: 17, rot: 0.2, tone: 0.15, barn: true },
  { x: WORLD.farm.x + 70, z: WORLD.farm.z - 60, w: 34, d: 28, height: 13, rot: -0.1, tone: 0.6 },
  { x: WORLD.farm.x + 150, z: WORLD.farm.z + 90, w: 22, d: 22, height: 26, rot: 0, tone: 0.85, silo: true },
];

export const CLOUDS = scatter(303, 90, (rng) => {
  const x = -5200 + rng() * 11000;
  const z = -6200 + rng() * 11600;
  return {
    x,
    z,
    y: 780 + rng() * 560,
    scale: 85 + rng() * 185,
    puffs: 4 + Math.floor(rng() * 4),
    seed: Math.floor(rng() * 100000),
    drift: 0.6 + rng() * 0.8,
  };
});

export const FIELD_LIGHTS = (() => {
  const lights = [];
  for (let i = 0; i <= 16; i += 1) {
    const z = -AIRFIELD.runwayLength / 2 + (i / 16) * AIRFIELD.runwayLength;
    lights.push({ x: -AIRFIELD.runwayWidth / 2 - 4, z, y: AIRFIELD.elevation + 1.2, colour: "#ffd98a" });
    lights.push({ x: AIRFIELD.runwayWidth / 2 + 4, z, y: AIRFIELD.elevation + 1.2, colour: "#ffd98a" });
  }
  for (let i = -3; i <= 3; i += 1) {
    lights.push({ x: i * 7, z: AIRFIELD.thresholdZ + 8, y: AIRFIELD.elevation + 1.2, colour: "#51ff9e" });
    lights.push({ x: i * 7, z: -AIRFIELD.thresholdZ - 8, y: AIRFIELD.elevation + 1.2, colour: "#ff5a4e" });
  }
  return lights;
})();

export function biomeColour(height, slope, x, z) {
  // Returns [r,g,b] before fog and sunlight. Slope 0 = flat, 1 = cliff.
  const patch = fbm(x * 0.004 + 40, z * 0.004, 2, 67);
  if (height < 2.5) return [196, 178, 128]; // wet sand
  if (height < 9) return [214, 196, 140]; // dry beach
  if (slope > 0.55) return [118, 106, 98]; // bare rock
  if (height > 470) return [238, 242, 246]; // snow cap
  if (height > 360) return [150, 142, 132]; // high scree
  const field = Math.floor(fbm(x * 0.0009 - 12, z * 0.0009 + 5, 2, 71) * 5);
  if (height < 90 && patch > 0.62) {
    const crops = [
      [176, 158, 74],
      [128, 164, 76],
      [196, 132, 66],
      [104, 150, 84],
      [188, 176, 96],
    ];
    return crops[field % crops.length];
  }
  if (patch > 0.55) return [52, 104, 58]; // pine forest floor
  const t = clamp((height - 10) / 260, 0, 1);
  return [
    Math.round(96 + t * 40 - patch * 18),
    Math.round(150 - t * 34),
    Math.round(72 + t * 26),
  ];
}
