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

export const TREES = scatter(101, 1750, (rng) => {
  const x = -2400 + rng() * 6800;
  const z = -4600 + rng() * 8200;
  const h = terrainHeight(x, z);
  if (h < 15 || h > 340) return null;
  if (isOnRunway(x, z, 120)) return null;
  if (distance2D(x, z, WORLD.town.x, WORLD.town.z) < 400) return null;
  if (distance2D(x, z, WORLD.lake.x, WORLD.lake.z) < WORLD.lake.radius + 50) return null;
  const grove = fbm(x * 0.0011 + 20, z * 0.0011, 3, 53);
  if (grove < 0.5 && rng() > 0.3) return null;
  // Pines on the high ground, round oaks in the valley, a few turned amber.
  const kind = h > 150 || grove > 0.68 ? "pine" : rng() > 0.86 ? "amber" : "oak";
  return { x, z, y: h, scale: 0.75 + rng() * 1.05, hue: rng(), kind };
});

export const BUILDINGS = scatter(202, 270, (rng) => {
  const angle = rng() * Math.PI * 2;
  const radius = Math.pow(rng(), 0.62) * 430;
  const x = WORLD.town.x + Math.cos(angle) * radius;
  const z = WORLD.town.z + Math.sin(angle) * radius * 0.8;
  const h = terrainHeight(x, z);
  if (h < 8) return null;
  const tall = radius < 140 && rng() > 0.45;
  return {
    x,
    z,
    y: h,
    w: 15 + rng() * (tall ? 20 : 27),
    d: 15 + rng() * (tall ? 20 : 27),
    height: tall ? 34 + rng() * 44 : 10 + rng() * 22,
    rot: Math.floor(rng() * 4) * (Math.PI / 2) + (rng() - 0.5) * 0.18,
    tone: rng(),
    roof: tall ? "flat" : rng() > 0.35 ? "gable" : "flat",
    roofTone: rng(),
  };
});

// The coast road: Ember Field to Port Sable, then on up the shore.
export const COAST_ROAD = [
  { x: 210, z: 520 },
  { x: -180, z: 60 },
  { x: -520, z: -620 },
  { x: -820, z: -1380 },
  { x: -1030, z: -2050 },
  { x: -1180, z: -2520 },
  { x: -1420, z: -2980 },
  { x: -1750, z: -3520 },
  { x: -1980, z: -4200 },
];

// The Ember River, out of Lake Ember and down to the sea past the field.
export const RIVER = [
  { x: 1480, z: -1960 },
  { x: 980, z: -1420 },
  { x: 560, z: -820 },
  { x: 330, z: -260 },
  { x: -60, z: 420 },
  { x: -620, z: 980 },
  { x: -1250, z: 1420 },
  { x: -1900, z: 1780 },
  { x: -2520, z: 2050 },
];

// Wind turbines on the ridge west of the lake, turning in the sea breeze.
export const TURBINES = [
  { x: 820, z: -3050 },
  { x: 1120, z: -3280 },
  { x: 1430, z: -3450 },
  { x: 560, z: -2820 },
  { x: 1750, z: -3560 },
].map((spot, i) => ({ ...spot, y: terrainHeight(spot.x, spot.z), phase: i * 1.37 }));

// Port Sable harbour: the lighthouse on the mole, cranes and container rows.
export const LIGHTHOUSE = { x: -1880, z: -2920 };
export const HARBOUR = {
  quay: { x: -1720, z: -2620, w: 330, d: 90, rot: 0.5 },
  cranes: [
    { x: -1790, z: -2680, rot: 0.5 },
    { x: -1660, z: -2560, rot: 0.5 },
  ],
  containers: scatter(404, 46, (rng) => {
    const along = (rng() - 0.5) * 280;
    const across = (rng() - 0.5) * 60;
    const cos = Math.cos(0.5);
    const sin = Math.sin(0.5);
    return {
      x: -1720 + along * cos - across * sin,
      z: -2620 + along * sin + across * cos,
      y: 9,
      w: 24,
      d: 10,
      height: 8 + Math.floor(rng() * 3) * 8,
      rot: 0.5,
      tone: rng(),
      container: true,
    };
  }),
};

export const FARM_BUILDINGS = [
  { x: WORLD.farm.x - 90, z: WORLD.farm.z + 40, w: 54, d: 30, height: 17, rot: 0.2, tone: 0.15, barn: true },
  { x: WORLD.farm.x + 70, z: WORLD.farm.z - 60, w: 34, d: 28, height: 13, rot: -0.1, tone: 0.6 },
  { x: WORLD.farm.x + 150, z: WORLD.farm.z + 90, w: 22, d: 22, height: 26, rot: 0, tone: 0.85, silo: true },
];

export const CLOUDS = scatter(303, 140, (rng) => {
  const x = -5600 + rng() * 11800;
  const z = -6600 + rng() * 12400;
  return {
    x,
    z,
    y: 720 + rng() * 640,
    scale: 80 + rng() * 230,
    puffs: 5 + Math.floor(rng() * 5),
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
  const field = Math.floor(fbm(x * 0.0009 - 12, z * 0.0009 + 5, 2, 71) * 7);
  if (height < 95 && patch > 0.58) {
    // A patchwork of worked fields: wheat, pasture, plough and lavender.
    const crops = [
      [186, 162, 72],
      [122, 168, 74],
      [202, 134, 64],
      [96, 152, 82],
      [196, 182, 98],
      [142, 122, 168],
      [168, 96, 58],
    ];
    const crop = crops[field % crops.length];
    // Plough stripes across each field, read from the air as texture.
    const stripe = 0.92 + 0.08 * Math.sin((x + z) * 0.045);
    return crop.map((v) => Math.round(v * stripe));
  }
  if (patch > 0.55) return [46, 98, 54]; // pine forest floor
  const t = clamp((height - 10) / 260, 0, 1);
  const mottle = 0.94 + patch * 0.12;
  return [
    Math.round((92 + t * 44 - patch * 18) * mottle),
    Math.round((152 - t * 36) * mottle),
    Math.round((70 + t * 28) * mottle),
  ];
}
