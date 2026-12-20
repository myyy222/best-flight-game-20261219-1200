// Ember Coast Patrol — shared constants, the aircraft card and the mission list.
// One place for every number the rest of the game argues about.

export const VIEW = { width: 1280, height: 720, fovScale: 0.92 };

export const AIRCRAFT = {
  name: "Kestrel K-9",
  callsign: "EMBER 1",
  stallSpeed: 24, // m/s, clean wing
  flapStallSpeed: 19,
  rotateSpeed: 31,
  maxSpeed: 118,
  cruiseSpeed: 62,
  maxThrottleRate: 0.55, // lever travel per second
  engineAccel: 13.5, // m/s^2 at full throttle, sea level
  dragBase: 0.0016,
  dragGear: 0.0011,
  dragFlaps: 0.0016,
  fuelCapacity: 100, // percent on the gauge
  fuelBurnFull: 0.42, // percent per second at full throttle
  fuelBurnIdle: 0.045,
  maxBank: 1.25, // radians of commanded roll
  maxPitch: 0.62,
  turnRate: 0.85, // heading radians per second at full bank, scaled by speed
  pitchRate: 0.9,
  rollRate: 2.6,
  gearSafeSpeed: 58,
  flapSafeSpeed: 52,
  hardLandingSink: 4.6, // m/s downward at touchdown
  crashSink: 8.5,
};

export const AIRFIELD = {
  name: "Ember Field",
  runwayHeading: 0, // radians; the strip runs north (+Z is south, so -Z is the climb-out)
  runwayLength: 980,
  runwayWidth: 46,
  runwayX: 0,
  runwayZ: 0,
  elevation: 12,
  thresholdZ: 430, // south end, where a northbound landing touches down
};

export const WORLD = {
  seaLevel: 0,
  coastX: -2600, // west of this line the land falls into the Ember Sea
  lake: { x: 1750, z: -2100, radius: 620, level: 6 },
  town: { x: -1250, z: -2650, radius: 520, name: "Port Sable" },
  beacon: { x: 2350, z: 1450, name: "Cinder Beacon" },
  farm: { x: 950, z: 2350, name: "Hallow Farm" },
  windBase: 2.4, // m/s from the west on a kind day
};

export const MISSIONS = [
  {
    id: "circuit",
    title: "1 · First Circuit",
    brief:
      "Take off north from Ember Field, climb through the two training rings over the valley, then come back and land on the strip. Gear up after lift-off, gear down before the threshold.",
    objectives: ["Take off", "Thread ring 1", "Thread ring 2", "Land at Ember Field"],
    rings: [
      { x: 60, y: 210, z: -1500, radius: 58, heading: 0 },
      { x: -420, y: 300, z: -2600, radius: 58, heading: -0.5 },
    ],
    cargo: 0,
    fuel: 100,
    wind: 2.4,
    gust: 0.4,
    timePar: 300,
    reward: 400,
  },
  {
    id: "rings",
    title: "2 · Thread the Ember Rings",
    brief:
      "Eight rings are lit from the valley to Port Sable and back along the coast. Thread them in order — the next ring burns amber, the rest wait teal. Fast is good; smooth is faster.",
    objectives: ["Take off", "Thread 8 rings in order", "Land at Ember Field"],
    rings: [
      { x: 40, y: 190, z: -1350, radius: 52, heading: 0 },
      { x: -650, y: 280, z: -2150, radius: 50, heading: -0.7 },
      { x: -1500, y: 240, z: -2850, radius: 50, heading: -1.2 },
      { x: -2150, y: 330, z: -2050, radius: 48, heading: 2.6 },
      { x: -1950, y: 260, z: -950, radius: 48, heading: 3.0 },
      { x: -1050, y: 380, z: -350, radius: 46, heading: 2.2 },
      { x: -250, y: 300, z: 750, radius: 46, heading: 1.4 },
      { x: 30, y: 170, z: 1500, radius: 54, heading: 3.14 },
    ],
    cargo: 0,
    fuel: 100,
    wind: 3.2,
    gust: 0.8,
    timePar: 420,
    reward: 900,
  },
  {
    id: "cargo",
    title: "3 · Coast Cargo",
    brief:
      "Three crates for three drop zones: Port Sable dock, Hallow Farm and Cinder Beacon. Press X over the amber target — a crate keeps your speed, so lead the drop and mind the wind.",
    objectives: ["Take off with 3 crates", "Drop on Port Sable", "Drop on Hallow Farm", "Drop on Cinder Beacon", "Land at Ember Field"],
    rings: [],
    drops: [
      { x: -1250, z: -2650, radius: 150, name: "Port Sable" },
      { x: 950, z: 2350, radius: 150, name: "Hallow Farm" },
      { x: 2350, z: 1450, radius: 150, name: "Cinder Beacon" },
    ],
    cargo: 3,
    fuel: 100,
    wind: 4.0,
    gust: 1.0,
    timePar: 540,
    reward: 1200,
  },
  {
    id: "rescue",
    title: "4 · Beacon Rescue",
    brief:
      "A fishing crew is ashore at Cinder Beacon with a flare up. Make a low pass through the rescue ring to mark them, then race the light home and land before the field goes dark.",
    objectives: ["Take off", "Low pass at Cinder Beacon", "Land at Ember Field"],
    rings: [{ x: 2350, y: 120, z: 1450, radius: 62, heading: 2.15 }],
    cargo: 0,
    fuel: 72,
    wind: 5.0,
    gust: 1.6,
    timePar: 420,
    reward: 1400,
    dusk: true,
  },
  {
    id: "storm",
    title: "5 · Storm Return",
    brief:
      "You are already airborne over the sea with a quarter tank and a front rolling in. Thread the two storm gates if you dare, then put her down on a wet strip in a crosswind. Fuel is the clock.",
    objectives: ["Reach the coast", "Thread 2 storm gates", "Land at Ember Field"],
    rings: [
      { x: -1750, y: 340, z: -1250, radius: 56, heading: 1.5 },
      { x: -650, y: 260, z: 250, radius: 52, heading: 1.9 },
    ],
    cargo: 0,
    fuel: 34,
    wind: 9.5,
    gust: 4.5,
    timePar: 360,
    reward: 2000,
    airborneStart: { x: -3100, y: 520, z: -1900, heading: 1.35, speed: 66 },
    storm: true,
  },
  {
    id: "harbour",
    title: "6 · Harbour Patrol",
    brief:
      "The harbourmaster wants eyes on the water: sweep low past the lighthouse, thread the channel rings over the ferry lane, check the trawler fleet, then bring her home along the coast road.",
    objectives: ["Take off", "Lighthouse pass", "Thread 3 channel rings", "Land at Ember Field"],
    rings: [
      { x: -1880, y: 150, z: -2920, radius: 56, heading: -1.1 },
      { x: -2450, y: 190, z: -2400, radius: 54, heading: 2.5 },
      { x: -2250, y: 230, z: -1450, radius: 54, heading: 2.9 },
      { x: -1450, y: 280, z: -700, radius: 52, heading: 2.2 },
    ],
    cargo: 0,
    fuel: 88,
    wind: 4.6,
    gust: 1.2,
    timePar: 480,
    reward: 1600,
  },
  {
    id: "airshow",
    title: "7 · Pier Airshow",
    brief:
      "Regatta day at Port Sable and the crowd is on the pier. Slalom the balloon gates with your wingmen in formation, smoke on for the low pass, and land to applause — or at least to seagulls.",
    objectives: ["Take off in formation", "Slalom 5 balloon gates", "Low pass at Port Sable", "Land at Ember Field"],
    rings: [
      { x: -350, y: 430, z: -1950, radius: 60, heading: -0.4 },
      { x: -1050, y: 360, z: -2350, radius: 56, heading: -1.0 },
      { x: -1500, y: 380, z: -700, radius: 56, heading: 1.9 },
      { x: -650, y: 300, z: -350, radius: 52, heading: 2.4 },
      { x: 40, y: 210, z: 650, radius: 54, heading: 3.0 },
      { x: -1250, y: 170, z: -2650, radius: 62, heading: -1.4 },
    ],
    cargo: 0,
    fuel: 92,
    wind: 3.0,
    gust: 0.7,
    timePar: 540,
    reward: 1800,
  },
  {
    id: "nightmail",
    title: "8 · Night Mail",
    brief:
      "The last mail of the day, flown after dark: follow the lit coast road to Port Sable, drop the mail crate on the dock lights, and find Ember Field by its runway lamps and the sweeping beacon.",
    objectives: ["Take off after dark", "Drop the mail on Port Sable", "Land by runway lights"],
    rings: [],
    drops: [{ x: -1250, z: -2650, radius: 170, name: "Port Sable" }],
    cargo: 1,
    fuel: 76,
    wind: 2.2,
    gust: 0.5,
    timePar: 480,
    reward: 2200,
    night: true,
  },
];

export const SCORE = {
  ring: 250,
  ringCentred: 150,
  dropHit: 400,
  dropBullseye: 250,
  takeoff: 100,
  landingBase: 500,
  smoothBonus: 300,
  fuelBonusPerPercent: 6,
  timeBonusPerSecond: 2,
};

export function knots(metresPerSecond) {
  return metresPerSecond * 1.94384;
}

export function feet(metres) {
  return metres * 3.28084;
}

export function headingDegrees(headingRad) {
  let deg = (headingRad * 180) / Math.PI;
  deg = ((deg % 360) + 360) % 360;
  return deg;
}

export function compassPoint(deg) {
  const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return points[Math.round(deg / 45) % 8];
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return `${m}:${String(rest).padStart(2, "0")}`;
}
