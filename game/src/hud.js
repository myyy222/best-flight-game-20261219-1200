// The pilot's instruments: HUD tapes, compass, artificial horizon, gauges,
// mission card and minimap — plus the lit cockpit panel for the inside view.

import { AIRFIELD, MISSIONS, WORLD, compassPoint, feet, formatClock, headingDegrees, knots } from "./config.js";
import { clamp } from "./random.js";
import { radioLine } from "./traffic.js";

const INK = "#fff7e8";
const AMBER = "#ffb340";
const TEAL = "#2ee6c8";
const RED = "#ff5a4e";
const PANEL = "rgba(8,16,26,0.62)";

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,179,64,0.4)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function text(ctx, value, x, y, size, colour = INK, align = "left", weight = 700) {
  ctx.font = `${weight} ${size}px "Avenir Next", "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = colour;
  ctx.fillText(value, x, y);
}

function tape(ctx, x, y, w, h, value, step, format, label, colour) {
  panel(ctx, x, y, w, h, 10);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.clip();
  const centre = y + h / 2;
  const pxPerUnit = h / (step * 4.4);
  const first = Math.floor((value - step * 2.4) / step) * step;
  for (let v = first; v < value + step * 2.6; v += step) {
    const ty = centre - (v - value) * pxPerUnit;
    if (ty < y + 8 || ty > y + h - 36 || Math.abs(ty - centre) < 27) continue;
    ctx.strokeStyle = "rgba(255,247,232,0.55)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + w - 16, ty);
    ctx.lineTo(x + w - 5, ty);
    ctx.stroke();
    text(ctx, format(v), x + w - 21, ty + 5, 14, "rgba(255,247,232,0.85)", "right", 600);
  }
  ctx.restore();
  // Current-value window in the middle of the tape.
  ctx.beginPath();
  ctx.roundRect(x + 5, centre - 19, w - 10, 38, 7);
  ctx.fillStyle = "rgba(10,20,32,0.92)";
  ctx.fill();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  text(ctx, format(Math.round(value)), x + w / 2, centre + 8, 24, colour, "center", 800);
  text(ctx, label, x + w / 2, y + h - 11, 12, "rgba(255,247,232,0.75)", "center", 700);
}

function compass(ctx, plane) {
  const w = 430;
  const x = 640 - w / 2;
  const y = 16;
  panel(ctx, x, y, w, 52, 12);
  const heading = headingDegrees(plane.heading);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, 52, 12);
  ctx.clip();
  for (let deg = Math.floor((heading - 62) / 5) * 5; deg < heading + 66; deg += 5) {
    const wrapped = ((deg % 360) + 360) % 360;
    const tx = 640 + (deg - heading) * 3.4;
    const major = wrapped % 30 === 0;
    ctx.strokeStyle = major ? INK : "rgba(255,247,232,0.45)";
    ctx.lineWidth = major ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(tx, y + (major ? 26 : 32));
    ctx.lineTo(tx, y + 42);
    ctx.stroke();
    if (major) {
      const label = wrapped % 90 === 0 ? compassPoint(wrapped) : String(wrapped / 10).padStart(2, "0");
      text(ctx, label, tx, y + 21, 15, wrapped === 0 ? AMBER : INK, "center", 800);
    }
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(640, y + 44);
  ctx.lineTo(632, y + 58);
  ctx.lineTo(648, y + 58);
  ctx.closePath();
  ctx.fillStyle = AMBER;
  ctx.fill();
  text(ctx, `${String(Math.round(heading)).padStart(3, "0")}°`, 640, y + 84, 19, AMBER, "center", 800);
}

function horizon(ctx, plane) {
  const cx = 640;
  const cy = 360;
  // Pitch ladder, rolling with the aircraft.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll);
  ctx.strokeStyle = "rgba(255,247,232,0.8)";
  ctx.lineWidth = 2;
  for (const deg of [-20, -10, 10, 20]) {
    const offset = (deg * Math.PI) / 180 - plane.pitch;
    const y = -offset * 430;
    if (Math.abs(y) > 150) continue;
    const half = deg % 20 === 0 ? 62 : 42;
    ctx.beginPath();
    ctx.moveTo(-half, y);
    ctx.lineTo(-half * 0.36, y);
    ctx.moveTo(half * 0.36, y);
    ctx.lineTo(half, y);
    if (deg < 0) {
      ctx.moveTo(-half, y);
      ctx.lineTo(-half, y + 9);
      ctx.moveTo(half, y);
      ctx.lineTo(half, y + 9);
    }
    ctx.stroke();
    text(ctx, String(Math.abs(deg)), -half - 8, y + 5, 13, "rgba(255,247,232,0.8)", "right", 600);
  }
  ctx.restore();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - 58, cy);
  ctx.lineTo(cx - 18, cy);
  ctx.lineTo(cx - 18, cy + 10);
  ctx.moveTo(cx + 58, cy);
  ctx.lineTo(cx + 18, cy);
  ctx.lineTo(cx + 18, cy + 10);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fillStyle = AMBER;
  ctx.fill();
  // Bank pointer arc.
  ctx.strokeStyle = "rgba(255,247,232,0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 128, Math.PI * 1.22, Math.PI * 1.78);
  ctx.stroke();
  const bankAngle = -Math.PI / 2 - plane.roll;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(bankAngle) * 118, cy + Math.sin(bankAngle) * 118);
  ctx.lineTo(cx + Math.cos(bankAngle) * 136, cy + Math.sin(bankAngle) * 136);
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.4;
  ctx.stroke();
}

function gauge(ctx, x, y, w, label, fraction, valueText, colour, dangerBelow = null) {
  panel(ctx, x, y, w, 58, 10);
  text(ctx, label, x + 12, y + 21, 12.5, "rgba(255,247,232,0.78)", "left", 700);
  text(ctx, valueText, x + w - 12, y + 23, 16, colour, "right", 800);
  ctx.beginPath();
  ctx.roundRect(x + 12, y + 32, w - 24, 13, 6);
  ctx.fillStyle = "rgba(255,247,232,0.16)";
  ctx.fill();
  const danger = dangerBelow !== null && fraction < dangerBelow;
  ctx.beginPath();
  ctx.roundRect(x + 12, y + 32, Math.max(8, (w - 24) * clamp(fraction, 0, 1)), 13, 6);
  ctx.fillStyle = danger ? RED : colour;
  ctx.fill();
}

function annunciators(ctx, plane, game) {
  const items = [
    { label: plane.gearDown ? "GEAR ▼" : "GEAR ▲", colour: plane.gearDown ? "#51ff9e" : "rgba(255,247,232,0.55)" },
    { label: `FLAPS ${plane.flaps}`, colour: plane.flaps ? AMBER : "rgba(255,247,232,0.55)" },
    { label: `THR ${Math.round(plane.throttle * 100)}%`, colour: TEAL },
  ];
  if (plane.stalled) items.push({ label: "STALL", colour: RED, blink: true });
  if (plane.fuel < 18) items.push({ label: "FUEL LOW", colour: RED, blink: true });
  if (plane.damage > 55) items.push({ label: "DAMAGE", colour: RED, blink: true });
  if (game.cargo > 0) items.push({ label: `CRATES ${game.cargo}`, colour: AMBER });
  let x = 640 - items.length * 62;
  for (const item of items) {
    const blinkOff = item.blink && Math.sin(game.time * 7) < -0.25;
    panel(ctx, x, 648, 116, 34, 8);
    text(ctx, item.label, x + 58, 671, 15, blinkOff ? "rgba(255,90,78,0.25)" : item.colour, "center", 800);
    x += 124;
  }
}

function radioAndFlightData(ctx, plane, game) {
  // The tower and your wingmen, one line at a time, under the mission card.
  const cardBottom = 16 + 86 + game.mission.objectives.length * 22;
  panel(ctx, 22, cardBottom + 10, 458, 34, 9);
  text(ctx, "◉", 38, cardBottom + 32, 13, TEAL, "left", 800);
  text(ctx, radioLine(game.mission.id, game.time), 58, cardBottom + 32, 11.8, "rgba(207,227,238,0.95)", "left", 600);
  // G load and angle of attack, the two numbers that keep wings attached.
  const gLoad = 1 / Math.max(0.35, Math.cos(plane.roll)) + plane.pitch * 0.8;
  const aoa = clamp(7.5 + (30 - plane.speed) * 0.18 + plane.pitch * 9, 0, 18);
  panel(ctx, 26, 478, 104, 44, 10);
  text(ctx, "G", 40, 496, 11.5, "rgba(255,247,232,0.75)", "left", 700);
  text(ctx, gLoad.toFixed(1), 116, 512, 16, gLoad > 3.2 ? RED : TEAL, "right", 800);
  panel(ctx, 140, 478, 104, 44, 10);
  text(ctx, "AoA", 154, 496, 11.5, "rgba(255,247,232,0.75)", "left", 700);
  text(ctx, `${aoa.toFixed(0)}°`, 230, 512, 16, aoa > 13 ? RED : AMBER, "right", 800);
}

function missionCard(ctx, game) {
  const mission = game.mission;
  panel(ctx, 22, 16, 364, 86 + mission.objectives.length * 22, 14);
  text(ctx, mission.title.toUpperCase(), 40, 44, 15, AMBER, "left", 800);
  text(ctx, `SORTIE ${game.missionIndex + 1}/${MISSIONS.length}`, 368, 62, 11, "rgba(255,247,232,0.6)", "right", 700);
  text(ctx, `SCORE ${game.score.toLocaleString("en-US")}`, 368, 44, 13.5, TEAL, "right", 800);
  let y = 72;
  mission.objectives.forEach((objective, i) => {
    const done = i < game.objectiveIndex;
    const current = i === game.objectiveIndex;
    const mark = done ? "✓" : current ? "▸" : "·";
    const colour = done ? "#51ff9e" : current ? INK : "rgba(255,247,232,0.5)";
    text(ctx, `${mark} ${objective}`, 40, y, 15, colour, "left", current ? 800 : 600);
    y += 22;
  });
  text(ctx, `TIME ${formatClock(game.elapsed)}  ·  PAR ${formatClock(mission.timePar)}`, 40, 78 + mission.objectives.length * 22, 13, "rgba(255,247,232,0.75)", "left", 600);
  if (game.message && game.time < game.messageUntil) {
    const alpha = clamp((game.messageUntil - game.time) / 0.6, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    panel(ctx, 390, 118, 500, 46, 12);
    text(ctx, game.message, 640, 148, 20, AMBER, "center", 800);
    ctx.restore();
  }
}

function minimap(ctx, plane, game) {
  const cx = 1152;
  const cy = 122;
  const radius = 96;
  const scale = radius / 4300;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(10,26,34,0.78)";
  ctx.fill();
  ctx.clip();
  // Sea to the west, lake to the north-east, coast between.
  const seaX = cx + (WORLD.coastX - plane.x) * scale;
  ctx.fillStyle = "rgba(37,109,140,0.9)";
  ctx.fillRect(cx - radius, cy - radius, Math.max(0, seaX - (cx - radius)), radius * 2);
  ctx.fillStyle = "rgba(84,140,82,0.55)";
  ctx.fillRect(seaX, cy - radius, radius * 2, radius * 2);
  const lakeX = cx + (WORLD.lake.x - plane.x) * scale;
  const lakeY = cy + (WORLD.lake.z - plane.z) * scale;
  ctx.beginPath();
  ctx.arc(lakeX, lakeY, WORLD.lake.radius * scale, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(43,127,163,0.95)";
  ctx.fill();
  const plot = (x, z, colour, r, label = null) => {
    const px = cx + (x - plane.x) * scale;
    const py = cy + (z - plane.z) * scale;
    if (Math.hypot(px - cx, py - cy) > radius - 4) return;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
    if (label) text(ctx, label, px + (px > cx + 34 ? -7 : 7), py + 4, 11, INK, px > cx + 34 ? "right" : "left", 700);
  };
  plot(WORLD.town.x, WORLD.town.z, "#ffd98a", 4, "Port Sable");
  plot(WORLD.farm.x, WORLD.farm.z, "#cfe39a", 3.4, "Farm");
  plot(WORLD.beacon.x, WORLD.beacon.z, "#ff8a5c", 4, "Beacon");
  // Runway as a pale strip.
  const rx = cx + (AIRFIELD.runwayX - plane.x) * scale;
  const rz = cy + (AIRFIELD.runwayZ - plane.z) * scale;
  ctx.fillStyle = "#f4f0e2";
  ctx.fillRect(rx - 2.4, rz - (AIRFIELD.runwayLength / 2) * scale, 4.8, AIRFIELD.runwayLength * scale);
  text(ctx, "Ember Fld", rx + 8, rz + 4, 11, INK, "left", 700);
  // Rings and drop zones still to fly.
  game.rings.forEach((ring, i) => {
    if (i < game.ringIndex) return;
    plot(ring.x, ring.z, i === game.ringIndex ? AMBER : TEAL, i === game.ringIndex ? 5.5 : 3.6);
  });
  (game.mission.drops ?? []).forEach((drop, i) => {
    if (i < game.dropIndex) return;
    plot(drop.x, drop.z, i === game.dropIndex ? AMBER : TEAL, 5);
  });
  // Living traffic on the chart: wingmen, boats and balloons.
  for (const wingman of game.wingmen ?? []) plot(wingman.x, wingman.z, "#ffffff", 3.2);
  for (const boat of game.boats ?? []) plot(boat.x, boat.z, "#bfe6f2", 2.6);
  for (const balloon of game.balloons ?? []) plot(balloon.x, balloon.z, "#ff9e64", 3);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255,179,64,0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, "N", cx, cy - radius + 17, 14, AMBER, "center", 800);
  // Own ship: an arrow at the centre, turned to heading.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.heading);
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(8, 10);
  ctx.lineTo(0, 5);
  ctx.lineTo(-8, 10);
  ctx.closePath();
  ctx.fillStyle = AMBER;
  ctx.fill();
  ctx.strokeStyle = "#7a4a08";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
  // Range and bearing to the current target.
  const target = game.currentTarget();
  if (target) {
    const dist = Math.hypot(target.x - plane.x, target.z - plane.z);
    const bearing = headingDegrees(Math.atan2(target.x - plane.x, -(target.z - plane.z)));
    panel(ctx, cx - 96, cy + radius + 10, 192, 36, 9);
    text(ctx, `▸ ${target.name}  ${(dist / 1000).toFixed(1)} km  ${String(Math.round(bearing)).padStart(3, "0")}°`, cx, cy + radius + 33, 13.5, AMBER, "center", 800);
  }
}

export function drawHud(ctx, plane, game) {
  compass(ctx, plane);
  horizon(ctx, plane);
  tape(ctx, 26, 252, 104, 216, knots(plane.speed), 20, (v) => String(v), "KNOTS", TEAL);
  tape(ctx, 1150, 252, 104, 216, feet(plane.y - AIRFIELD.elevation), 200, (v) => String(v), "ALT FT", AMBER);
  // Vertical speed readout under the altimeter.
  const vsi = Math.round(feet(plane.verticalSpeed) * 60);
  panel(ctx, 1150, 478, 104, 44, 10);
  text(ctx, "VSI", 1164, 496, 11.5, "rgba(255,247,232,0.75)", "left", 700);
  text(ctx, `${vsi > 0 ? "+" : ""}${vsi}`, 1240, 512, 16, vsi < -700 ? RED : TEAL, "right", 800);
  gauge(ctx, 26, 560, 196, "FUEL", plane.fuel / 100, `${Math.round(plane.fuel)}%`, AMBER, 0.18);
  gauge(ctx, 26, 626, 196, "AIRFRAME", 1 - plane.damage / 100, `${Math.round(100 - plane.damage)}%`, TEAL, 0.45);
  gauge(ctx, 1058, 560, 196, "THROTTLE", plane.throttle, `${Math.round(plane.throttle * 100)}%`, TEAL);
  gauge(
    ctx,
    1058,
    626,
    196,
    "WIND",
    clamp(game.windNow / 14, 0, 1),
    `${Math.round(knots(game.windNow))} kt W`,
    AMBER,
  );
  missionCard(ctx, game);
  radioAndFlightData(ctx, plane, game);
  minimap(ctx, plane, game);
  if (game.cameraMode !== "cockpit") annunciators(ctx, plane, game);
  if (game.paused) {
    panel(ctx, 520, 306, 240, 76, 14);
    text(ctx, "PAUSED", 640, 342, 30, AMBER, "center", 800);
    text(ctx, "P to fly on", 640, 368, 15, INK, "center", 600);
  }
}

// ---- Cockpit: glareshield, six lit gauges, yoke and canopy frame ----

function roundGauge(ctx, cx, cy, r, label, fraction, valueText, colour, needleFrom = -2.25, needleTo = 2.25) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "#10161f";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,214,140,0.75)";
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 5, 0, Math.PI * 2);
  ctx.fillStyle = "#1b2534";
  ctx.fill();
  for (let i = 0; i <= 10; i += 1) {
    const a = needleFrom + (i / 10) * (needleTo - needleFrom) - Math.PI / 2;
    ctx.strokeStyle = i % 5 === 0 ? INK : "rgba(255,247,232,0.5)";
    ctx.lineWidth = i % 5 === 0 ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 13), cy + Math.sin(a) * (r - 13));
    ctx.lineTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7));
    ctx.stroke();
  }
  const needle = needleFrom + clamp(fraction, 0, 1) * (needleTo - needleFrom) - Math.PI / 2;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(needle) * r * 0.18, cy - Math.sin(needle) * r * 0.18);
  ctx.lineTo(cx + Math.cos(needle) * (r - 15), cy + Math.sin(needle) * (r - 15));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = "#e8e4d8";
  ctx.fill();
  text(ctx, label, cx, cy + r * 0.52, 11.5, "rgba(255,247,232,0.8)", "center", 700);
  text(ctx, valueText, cx, cy + r * 0.78, 14, colour, "center", 800);
}

function attitudeBall(ctx, cx, cy, r, plane) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll);
  const pitchOffset = plane.pitch * r * 1.5;
  ctx.fillStyle = "#3d7ab8";
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchOffset, r * 3.2, r * 1.6);
  ctx.fillStyle = "#8a5a34";
  ctx.fillRect(-r * 1.6, pitchOffset, r * 3.2, r * 1.6);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r, pitchOffset);
  ctx.lineTo(r, pitchOffset);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255,214,140,0.75)";
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy);
  ctx.lineTo(cx - r * 0.2, cy);
  ctx.lineTo(cx - r * 0.2, cy + r * 0.16);
  ctx.moveTo(cx + r * 0.62, cy);
  ctx.lineTo(cx + r * 0.2, cy);
  ctx.lineTo(cx + r * 0.2, cy + r * 0.16);
  ctx.stroke();
  text(ctx, "ATTITUDE", cx, cy + r * 0.78, 11.5, "rgba(255,247,232,0.85)", "center", 700);
}

export function drawCockpit(ctx, plane, game) {
  // Canopy frame pillars and the glareshield.
  ctx.fillStyle = "#232a33";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(120, 0);
  ctx.lineTo(300, 720);
  ctx.lineTo(0, 720);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1280, 0);
  ctx.lineTo(1160, 0);
  ctx.lineTo(980, 720);
  ctx.lineTo(1280, 720);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(0, 0, 1280, 34);
  const shield = ctx.createLinearGradient(0, 470, 0, 720);
  shield.addColorStop(0, "#2b333e");
  shield.addColorStop(0.25, "#1d242e");
  shield.addColorStop(1, "#12181f");
  ctx.fillStyle = shield;
  ctx.beginPath();
  ctx.moveTo(150, 720);
  ctx.lineTo(235, 512);
  ctx.quadraticCurveTo(640, 452, 1045, 512);
  ctx.lineTo(1130, 720);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255,179,64,0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Warm instrument backlight wash.
  const wash = ctx.createRadialGradient(640, 620, 60, 640, 620, 560);
  wash.addColorStop(0, "rgba(255,190,90,0.20)");
  wash.addColorStop(1, "rgba(255,190,90,0)");
  ctx.fillStyle = wash;
  ctx.fillRect(150, 450, 980, 270);

  const gy = 592;
  const r = 57;
  roundGauge(ctx, 372, gy, r, "KNOTS", knots(plane.speed) / 220, String(Math.round(knots(plane.speed))), TEAL);
  attitudeBall(ctx, 506, gy, r, plane);
  roundGauge(ctx, 640, gy, r, "ALT FT", (feet(plane.y - AIRFIELD.elevation) % 1000) / 1000, String(Math.round(feet(plane.y - AIRFIELD.elevation))), AMBER);
  roundGauge(ctx, 774, gy, r, "HEADING", headingDegrees(plane.heading) / 360, `${String(Math.round(headingDegrees(plane.heading))).padStart(3, "0")}°`, INK);
  roundGauge(ctx, 908, gy, r, "FUEL %", plane.fuel / 100, String(Math.round(plane.fuel)), plane.fuel < 18 ? RED : AMBER);
  roundGauge(ctx, 438, 672, 31, "RPM", plane.throttle, `${Math.round(plane.throttle * 100)}`, TEAL);
  roundGauge(ctx, 842, 672, 31, "VSI", clamp(0.5 + plane.verticalSpeed / 24, 0, 1), String(Math.round(feet(plane.verticalSpeed) * 60)), TEAL);
  // Annunciator lamps row.
  const lamps = [
    { label: "GEAR", on: plane.gearDown, colour: "#51ff9e" },
    { label: "FLAP", on: plane.flaps > 0, colour: AMBER },
    { label: "STALL", on: plane.stalled, colour: RED },
    { label: "FUEL", on: plane.fuel < 18, colour: RED },
  ];
  lamps.forEach((lamp, i) => {
    const x = 552 + i * 62;
    ctx.beginPath();
    ctx.roundRect(x, 500, 54, 24, 5);
    ctx.fillStyle = lamp.on ? lamp.colour : "rgba(255,247,232,0.12)";
    ctx.fill();
    text(ctx, lamp.label, x + 27, 517, 12, lamp.on ? "#14202c" : "rgba(255,247,232,0.5)", "center", 800);
  });
  // Yoke, turning with the bank.
  ctx.save();
  ctx.translate(640, 716);
  ctx.rotate(plane.roll * 0.75);
  ctx.strokeStyle = "#0d1117";
  ctx.lineWidth = 17;
  ctx.beginPath();
  ctx.moveTo(-118, -34);
  ctx.quadraticCurveTo(0, 26, 118, -34);
  ctx.stroke();
  ctx.strokeStyle = "#39434f";
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(-118, -34);
  ctx.quadraticCurveTo(0, 26, 118, -34);
  ctx.stroke();
  ctx.fillStyle = "#232a33";
  ctx.beginPath();
  ctx.roundRect(-34, -16, 68, 34, 9);
  ctx.fill();
  text(ctx, "K-9", 0, 7, 16, AMBER, "center", 800);
  ctx.restore();
  void game;
}
