// Living traffic over Ember Coast: two wingmen who form up on the Kestrel,
// fishing boats and a ferry working the harbour, hot-air balloons drifting
// over the valley, cars on the coast road — and the tower's radio chatter.
// Every mover is a pure function of time (and, for the wingmen, of the
// player's own pose), so a frozen screenshot pose shows the same sky twice.

import { WORLD } from "./config.js";
import { basisFrom } from "./render.js";
import { hash2 } from "./random.js";

// Wingman paint schemes: EMBER 2 in teal, EMBER 3 in harvest gold.
export const WINGMAN_PAINT = [
  { body: "#e8f2ee", shade: "#b9d2c8", accent: "#0e7c86", accentDark: "#0a5a62", callsign: "EMBER 2" },
  { body: "#fdf3d8", shade: "#e3cf9e", accent: "#d98a1f", accentDark: "#a8640f", callsign: "EMBER 3" },
];

// Two wingmen in echelon, stepped back and out, bobbing gently in the wash.
// They hold formation on the player so every chase shot has company, and
// they bank and pitch with her through a turn.
export function wingmanPoses(plane, time) {
  const basis = basisFrom(plane.heading, plane.pitch, plane.roll);
  const slots = [
    { right: -21, up: 3.5, forward: 34, phase: 0 },
    { right: 24, up: 7, forward: 54, phase: 2.1 },
  ];
  return slots.map((slot, i) => {
    const bob = Math.sin(time * 1.35 + slot.phase) * 1.1;
    const sway = Math.sin(time * 0.9 + slot.phase * 1.7) * 1.6;
    return {
      x: plane.x + basis.r.x * (slot.right + sway) + basis.u.x * (slot.up + bob) + basis.f.x * slot.forward,
      y: plane.y + basis.r.y * (slot.right + sway) + basis.u.y * (slot.up + bob) + basis.f.y * slot.forward,
      z: plane.z + basis.r.z * (slot.right + sway) + basis.u.z * (slot.up + bob) + basis.f.z * slot.forward,
      heading: plane.heading + Math.sin(time * 0.7 + slot.phase) * 0.02,
      pitch: plane.pitch + Math.sin(time * 1.1 + slot.phase) * 0.015,
      roll: plane.roll * 0.92 + Math.sin(time * 1.5 + slot.phase) * 0.03,
      speed: plane.speed,
      throttle: plane.throttle,
      gearDown: plane.gearDown,
      flaps: plane.flaps,
      propAngle: time * 47 + i * 2.4,
      paint: WINGMAN_PAINT[i],
      callsign: WINGMAN_PAINT[i].callsign,
    };
  });
}

// Harbour and sea traffic: fishing boats heading out, a ferry on the
// Port Sable crossing, and one stubborn trawler working the coast.
const BOAT_LANES = [
  { x0: -2050, z0: -2500, x1: -3600, z1: -3100, speed: 0.011, phase: 0.1, hull: "#b53f16", sail: false, scale: 1 },
  { x0: -3600, z0: -1750, x1: -2100, z1: -2350, speed: 0.009, phase: 0.55, hull: "#14666b", sail: false, scale: 1.25 },
  { x0: -2300, z0: -3300, x1: -3900, z1: -900, speed: 0.007, phase: 0.3, hull: "#e8e4d8", sail: true, scale: 1.5 },
  { x0: -2900, z0: 400, x1: -2250, z1: -1500, speed: 0.01, phase: 0.8, hull: "#d98a1f", sail: false, scale: 0.9 },
  { x0: -2150, z0: -2050, x1: -3300, z1: -1250, speed: 0.012, phase: 0.68, hull: "#7a4a8e", sail: true, scale: 0.8 },
  { x0: -3400, z0: 1500, x1: -2400, z1: -300, speed: 0.006, phase: 0.45, hull: "#3c5a78", sail: false, scale: 1.7 },
];

export function boatPoses(time) {
  return BOAT_LANES.map((lane, i) => {
    const t = (time * lane.speed + lane.phase) % 2;
    const leg = t < 1 ? t : 2 - t;
    const dir = t < 1 ? 1 : -1;
    const x = lane.x0 + (lane.x1 - lane.x0) * leg;
    const z = lane.z0 + (lane.z1 - lane.z0) * leg;
    const heading = Math.atan2((lane.x1 - lane.x0) * dir, -((lane.z1 - lane.z0) * dir));
    return {
      x,
      y: WORLD.seaLevel + 0.8 + Math.sin(time * 1.4 + i * 2.2) * 0.35,
      z,
      heading,
      roll: Math.sin(time * 1.1 + i * 1.6) * 0.045,
      hull: lane.hull,
      sail: lane.sail,
      scale: lane.scale,
    };
  });
}

// Balloons over the valley and the lake: slow circles, striped envelopes.
const BALLOON_ANCHORS = [
  { x: -350, z: -1950, y: 430, radius: 260, period: 210, phase: 0.2, stripes: ["#e85d26", "#fdf3d8", "#14666b"] },
  { x: 650, z: -1250, y: 520, radius: 340, period: 260, phase: 2.4, stripes: ["#d98a1f", "#b53f16", "#fdf3d8"] },
  { x: -1500, z: -700, y: 380, radius: 220, period: 180, phase: 4.1, stripes: ["#14666b", "#2ee6c8", "#fdf3d8"] },
  { x: 1500, z: 650, y: 470, radius: 300, period: 240, phase: 1.2, stripes: ["#7a4a8e", "#ff9e64", "#fdf3d8"] },
];

export function balloonPoses(time) {
  return BALLOON_ANCHORS.map((anchor) => {
    const a = (time / anchor.period) * Math.PI * 2 + anchor.phase;
    return {
      x: anchor.x + Math.cos(a) * anchor.radius,
      y: anchor.y + Math.sin(time * 0.22 + anchor.phase) * 16,
      z: anchor.z + Math.sin(a) * anchor.radius,
      stripes: anchor.stripes,
    };
  });
}

// Cars on the coast road between Ember Field and Port Sable. The road
// polyline lives in world.js; cars simply walk it at a steady pace.
export function carPoses(road, time) {
  const cars = [];
  const lengths = [];
  let total = 0;
  for (let i = 0; i < road.length - 1; i += 1) {
    const len = Math.hypot(road[i + 1].x - road[i].x, road[i + 1].z - road[i].z);
    lengths.push(len);
    total += len;
  }
  const colours = ["#e85d26", "#e8e4d8", "#14666b", "#d98a1f", "#b53f16", "#3c5a78", "#51a06b", "#f3ead8"];
  for (let i = 0; i < 8; i += 1) {
    const dir = i % 2 === 0 ? 1 : -1;
    let s = ((time * (11 + i * 1.7) + i * 613) % total + total) % total;
    if (dir < 0) s = total - s;
    let seg = 0;
    while (seg < lengths.length - 1 && s > lengths[seg]) {
      s -= lengths[seg];
      seg += 1;
    }
    const a = road[seg];
    const b = road[seg + 1];
    const t = lengths[seg] ? s / lengths[seg] : 0;
    const dx = (b.x - a.x) * dir;
    const dz = (b.z - a.z) * dir;
    const len = Math.hypot(dx, dz) || 1;
    // Keep to the correct side of the road, more or less.
    const side = 3.4 * dir;
    cars.push({
      x: a.x + (b.x - a.x) * t + (-dz / len) * side,
      z: a.z + (b.z - a.z) * t + (dx / len) * side,
      heading: Math.atan2(dx, -dz),
      colour: colours[i],
    });
  }
  return cars;
}

// Tower and wingman chatter, rotating by mission so the HUD radio line
// always has something true to say about the sortie in progress.
const RADIO_LINES = {
  circuit: [
    "TOWER: Ember 1, wind 270 at 5, runway 36, cleared takeoff.",
    "EMBER 2: Forming up on your left, boss. Nice morning for it.",
    "TOWER: Traffic is two balloons over the valley, no factor.",
  ],
  rings: [
    "EMBER 3: Amber ring ahead — thread it centred, show-off.",
    "TOWER: Ember flight, coast road traffic reports you low and loud.",
    "EMBER 2: On your wing. Eight rings, no pressure.",
  ],
  cargo: [
    "PORT SABLE: Dock crew standing by for the drop, Ember 1.",
    "EMBER 2: Wind's pushing east — lead that crate.",
    "TOWER: Ferry crossing below you, mind the masts.",
  ],
  rescue: [
    "CINDER BEACON: Flare's up, we can hear you. Come low.",
    "EMBER 3: Light's going, boss. One pass, then home.",
    "TOWER: Field lights on for your return, Ember 1.",
  ],
  storm: [
    "TOWER: Ember 1, front's on the coast, gusts 28. Your call.",
    "EMBER 2: Rough air on the left. Holding formation, barely.",
    "TOWER: Strip is wet, braking poor. Land long and gentle.",
  ],
  harbour: [
    "HARBOURMASTER: Ember 1, ferry's away, keep clear of the channel.",
    "EMBER 3: Lighthouse beam's sweeping — pretty, isn't it?",
    "TOWER: Gulls over the fish dock, hundreds of them.",
  ],
  airshow: [
    "SHOW BOSS: Crowd's on the pier, Ember flight. Give them a show.",
    "EMBER 2: Balloons are your slalom gates. Mind the baskets.",
    "SHOW BOSS: Smoke on for the pass, if you please.",
  ],
  nightmail: [
    "TOWER: Ember 1, night mail's aboard. Field lights full bright.",
    "EMBER 3: Town's lit up like a chart. Follow the coast road home.",
    "TOWER: Beacon sweeping, wind calm. A quiet one tonight.",
  ],
};

export function radioLine(missionId, time) {
  const lines = RADIO_LINES[missionId] ?? RADIO_LINES.circuit;
  const slot = Math.floor(time / 14 + hash2(missionId.length, 3, 5) * 3);
  return lines[((slot % lines.length) + lines.length) % lines.length];
}
