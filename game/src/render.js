// Software-3D renderer on a 2D canvas: heightfield terrain, sea and lake,
// runway, town, rings and the Kestrel herself, all projected by hand.
// No library, no assets — every pixel is drawn from the world model.

import { AIRFIELD, VIEW, WORLD } from "./config.js";
import { clamp, hash2, lerp } from "./random.js";
import {
  BUILDINGS,
  CLOUDS,
  COAST_ROAD,
  FARM_BUILDINGS,
  FIELD_LIGHTS,
  HARBOUR,
  LIGHTHOUSE,
  RIVER,
  TREES,
  TURBINES,
  biomeColour,
  terrainHeight,
} from "./world.js";

export const PALETTES = {
  day: {
    skyTop: "#2e6fb7", skyMid: "#7db8dd", horizon: "#f6d9a8", fog: [214, 220, 205],
    sun: "#fff3c4", sunDir: { x: -0.55, y: 0.62, z: -0.45 }, ambient: 0.62, sea: "#1d6f8e", seaDeep: "#1a6482",
  },
  golden: {
    skyTop: "#33549e", skyMid: "#7d9fd0", horizon: "#ffc98a", fog: [232, 205, 168],
    sun: "#ffe9b0", sunDir: { x: -0.78, y: 0.34, z: -0.38 }, ambient: 0.55, sea: "#256d8c", seaDeep: "#205f7c",
  },
  dusk: {
    skyTop: "#2b2a5e", skyMid: "#8a5a8e", horizon: "#ff9e64", fog: [198, 150, 140],
    sun: "#ffd9a0", sunDir: { x: -0.9, y: 0.13, z: -0.25 }, ambient: 0.42, sea: "#274b74", seaDeep: "#21405f",
  },
  storm: {
    skyTop: "#3c4a5a", skyMid: "#6d7f8f", horizon: "#b9c2bd", fog: [168, 178, 176],
    sun: "#e8ece4", sunDir: { x: -0.4, y: 0.55, z: -0.4 }, ambient: 0.5, sea: "#2c5a6e", seaDeep: "#264e60",
  },
  night: {
    skyTop: "#0a1230", skyMid: "#1d2c52", horizon: "#5a4a72", fog: [52, 58, 86],
    sun: "#f4f0e2", sunDir: { x: 0.45, y: 0.72, z: -0.35 }, ambient: 0.34, sea: "#12283e", seaDeep: "#0e2033",
  },
};

export function basisFrom(heading, pitch, roll) {
  const cp = Math.cos(pitch);
  const f = { x: Math.sin(heading) * cp, y: Math.sin(pitch), z: -Math.cos(heading) * cp };
  const r0 = { x: Math.cos(heading), y: 0, z: Math.sin(heading) };
  const u0 = {
    x: r0.y * f.z - r0.z * f.y,
    y: r0.z * f.x - r0.x * f.z,
    z: r0.x * f.y - r0.y * f.x,
  };
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const r = { x: r0.x * cr - u0.x * sr, y: r0.y * cr - u0.y * sr, z: r0.z * cr - u0.z * sr };
  const u = { x: r0.x * sr + u0.x * cr, y: r0.y * sr + u0.y * cr, z: r0.z * sr + u0.z * cr };
  return { f, r, u };
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = VIEW.width;
    this.height = VIEW.height;
    this.focal = this.height * VIEW.fovScale;
    this.camera = { x: 0, y: 100, z: 600, heading: 0, pitch: 0, roll: 0 };
    this.basis = basisFrom(0, 0, 0);
  }

  setCamera(camera) {
    this.camera = camera;
    this.basis = basisFrom(camera.heading, camera.pitch, camera.roll);
  }

  project(p) {
    const dx = p.x - this.camera.x;
    const dy = p.y - this.camera.y;
    const dz = p.z - this.camera.z;
    const { f, r, u } = this.basis;
    const zc = dx * f.x + dy * f.y + dz * f.z;
    if (zc < 2.5) return null;
    const xc = dx * r.x + dy * r.y + dz * r.z;
    const yc = dx * u.x + dy * u.y + dz * u.z;
    return {
      x: this.width / 2 + (xc / zc) * this.focal,
      y: this.height / 2 - (yc / zc) * this.focal,
      z: zc,
      scale: this.focal / zc,
    };
  }

  polygon(points, fill, stroke = null, lineWidth = 1) {
    const ctx = this.ctx;
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  worldPolygon(worldPoints, fill, stroke = null, lineWidth = 1) {
    const pts = worldPoints.map((p) => this.project(p));
    if (pts.some((p) => !p)) return false;
    this.polygon(pts, fill, stroke, lineWidth);
    return true;
  }

  fogColour(rgb, depth, palette) {
    const t = clamp(1 - Math.exp(-depth / 5200), 0, 0.92);
    const r = Math.round(lerp(rgb[0], palette.fog[0], t));
    const g = Math.round(lerp(rgb[1], palette.fog[1], t));
    const b = Math.round(lerp(rgb[2], palette.fog[2], t));
    return `rgb(${r},${g},${b})`;
  }

  drawSky(palette, time) {
    const ctx = this.ctx;
    const grad = ctx.createLinearGradient(0, 0, 0, this.height * 0.72);
    grad.addColorStop(0, palette.skyTop);
    grad.addColorStop(0.55, palette.skyMid);
    grad.addColorStop(1, palette.horizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);
    // Sun disc and glow, placed by its world direction.
    const sunPoint = {
      x: this.camera.x + palette.sunDir.x * 9000,
      y: this.camera.y + palette.sunDir.y * 9000,
      z: this.camera.z + palette.sunDir.z * 9000,
    };
    const sun = this.project(sunPoint);
    if (sun) {
      const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 300);
      glow.addColorStop(0, "rgba(255,244,200,0.95)");
      glow.addColorStop(0.18, "rgba(255,214,140,0.5)");
      glow.addColorStop(1, "rgba(255,200,120,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(sun.x - 310, sun.y - 310, 620, 620);
      ctx.beginPath();
      ctx.arc(sun.x, sun.y, 30, 0, Math.PI * 2);
      ctx.fillStyle = palette.sun;
      ctx.fill();
      // A soft lens flare stepping across the frame from the sun.
      if (palette.ambient > 0.4) {
        for (const [t, r, alpha] of [[0.35, 26, 0.1], [0.62, 44, 0.07], [0.9, 18, 0.12]]) {
          const fx = sun.x + (this.width / 2 - sun.x) * t * 1.6;
          const fy = sun.y + (this.height / 2 - sun.y) * t * 1.6;
          ctx.beginPath();
          ctx.arc(fx, fy, r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255,226,170,${alpha})`;
          ctx.fill();
        }
      }
    }
    // Stars prick through at dusk and take over at night; the moon rides
    // where the sun would be, small and bright.
    if (palette.ambient < 0.46) {
      const strength = clamp((0.46 - palette.ambient) * 6, 0, 1);
      for (let i = 0; i < 190; i += 1) {
        const sx = hash2(i, 17, 3) * this.width;
        const sy = hash2(i, 29, 3) * this.height * 0.52;
        const twinkle = 0.55 + 0.45 * Math.sin(time * 2.2 + i * 1.93);
        ctx.fillStyle = `rgba(255,250,235,${0.75 * strength * twinkle})`;
        const r = hash2(i, 41, 3) > 0.92 ? 1.9 : 1.1;
        ctx.fillRect(sx, sy, r, r);
      }
    }
    // A haze band sits on the horizon so distant ground melts into sky.
    const haze = ctx.createLinearGradient(0, this.height * 0.34, 0, this.height * 0.62);
    haze.addColorStop(0, "rgba(255,240,214,0)");
    haze.addColorStop(1, `rgba(${palette.fog[0]},${palette.fog[1]},${palette.fog[2]},0.34)`);
    ctx.fillStyle = haze;
    ctx.fillRect(0, this.height * 0.34, this.width, this.height * 0.28);
  }

  drawClouds(palette, time, wind) {
    const ctx = this.ctx;
    const sorted = CLOUDS.map((cloud) => {
      const x = cloud.x + ((time * wind * cloud.drift) % 1200);
      const p = this.project({ x, y: cloud.y, z: cloud.z });
      return { cloud, p };
    })
      .filter((entry) => entry.p && entry.p.z < 11000)
      .sort((a, b) => b.p.z - a.p.z);
    for (const { cloud, p } of sorted) {
      const base = cloud.scale * p.scale;
      if (base < 6) continue;
      const fogT = clamp(p.z / 10000, 0, 0.75);
      const warm = palette.ambient < 0.58; // golden hour and dusk gild the tops
      const tint = (r, g, b, alpha) =>
        `rgba(${Math.round(lerp(r, palette.fog[0], fogT))},${Math.round(lerp(g, palette.fog[1], fogT))},${Math.round(lerp(b, palette.fog[2], fogT))},${alpha})`;
      // Shadowed belly first, then the lit body, then bright crowns — three
      // passes give each cloud a top, a middle and an underside.
      const passes = [
        { dy: 0.17, colour: tint(112, 122, 158, 0.5), shrink: 0.96 },
        { dy: 0.05, colour: tint(warm ? 255 : 252, warm ? 226 : 250, warm ? 204 : 246, 0.78), shrink: 1 },
        { dy: -0.13, colour: tint(255, warm ? 240 : 254, warm ? 214 : 250, 0.9), shrink: 0.72 },
      ];
      for (const pass of passes) {
        ctx.fillStyle = pass.colour;
        for (let i = 0; i < cloud.puffs; i += 1) {
          const jitter = hash2(cloud.seed, i, 3) - 0.5;
          const jitterY = hash2(cloud.seed, i, 9) - 0.5;
          const rx = base * (0.55 + hash2(cloud.seed, i, 5) * 0.62) * pass.shrink;
          ctx.beginPath();
          ctx.ellipse(
            p.x + jitter * base * 1.55,
            p.y + jitterY * base * 0.32 + base * pass.dy,
            rx,
            rx * 0.38,
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
    }
  }

  // Cloud shadows drift over the ground, tying sky to terrain.
  drawCloudShadows(time, wind) {
    const ctx = this.ctx;
    for (const cloud of CLOUDS) {
      const x = cloud.x + ((time * wind * cloud.drift) % 1200) + cloud.y * 0.55;
      const z = cloud.z + cloud.y * 0.3;
      const ground = Math.max(terrainHeight(x, z), 0);
      const p = this.project({ x, y: ground + 1.5, z });
      if (!p || p.z > 6500) continue;
      const rx = cloud.scale * 1.25 * p.scale;
      if (rx < 8) continue;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx, rx * 0.34, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(24,44,40,0.16)";
      ctx.fill();
    }
  }

  drawTerrain(palette, focus) {
    const step = 96;
    const extent = 3840;
    const cells = Math.floor((extent * 2) / step);
    const originX = Math.round((focus.x - extent) / step) * step;
    const originZ = Math.round((focus.z - extent) / step) * step;
    const heights = new Float32Array((cells + 1) * (cells + 1));
    for (let j = 0; j <= cells; j += 1) {
      for (let i = 0; i <= cells; i += 1) {
        heights[j * (cells + 1) + i] = terrainHeight(originX + i * step, originZ + j * step);
      }
    }
    const sun = palette.sunDir;
    const tris = [];
    for (let j = 0; j < cells; j += 1) {
      for (let i = 0; i < cells; i += 1) {
        const x0 = originX + i * step;
        const z0 = originZ + j * step;
        const h00 = heights[j * (cells + 1) + i];
        const h10 = heights[j * (cells + 1) + i + 1];
        const h01 = heights[(j + 1) * (cells + 1) + i];
        const h11 = heights[(j + 1) * (cells + 1) + i + 1];
        const corners = [
          { x: x0, y: h00, z: z0 },
          { x: x0 + step, y: h10, z: z0 },
          { x: x0 + step, y: h11, z: z0 + step },
          { x: x0, y: h01, z: z0 + step },
        ];
        const projected = corners.map((c) => this.project(c));
        if (projected.some((p) => !p)) continue;
        const depth = projected.reduce((sum, p) => sum + p.z, 0) / 4;
        if (depth > 7800) continue;
        const cx = x0 + step / 2;
        const cz = z0 + step / 2;
        const ch = (h00 + h10 + h01 + h11) / 4;
        const slope = clamp(Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00), Math.abs(h11 - h10)) / step, 0, 1);
        const nx = (h00 + h01 - h10 - h11) / (2 * step);
        const nz = (h00 + h10 - h01 - h11) / (2 * step);
        const inv = 1 / Math.sqrt(nx * nx + nz * nz + 1);
        const diffuse = Math.max(0, (nx * sun.x + sun.y + nz * sun.z) * inv);
        const shade = palette.ambient + diffuse * (1 - palette.ambient);
        const base = biomeColour(ch, slope, cx, cz);
        const rgb = base.map((v) => clamp(Math.round(v * shade * 1.18), 0, 255));
        // Hedgerow-dark edges on low worked land read as field boundaries.
        const edge = ch < 110 && slope < 0.3 ? rgb.map((v) => Math.round(v * 0.78)) : rgb;
        tris.push({
          projected,
          depth,
          fill: this.fogColour(rgb, depth, palette),
          edge: this.fogColour(edge, depth, palette),
        });
      }
    }
    tris.sort((a, b) => b.depth - a.depth);
    for (const tri of tris) this.polygon(tri.projected, tri.fill, tri.edge, 1.1);
  }

  drawWater(palette, time) {
    const ctx = this.ctx;
    // The Ember Sea west of the coast, drawn as a grid of tiles so the
    // sheet survives whichever way the camera is pointing, with a gentle
    // checker of depth shading so the water has grain at altitude.
    const seaY = WORLD.seaLevel + 0.4;
    ctx.save();
    ctx.globalAlpha = 0.96;
    const tile = 760;
    const originX = Math.floor((WORLD.coastX - 6800) / tile) * tile;
    const originZ = Math.floor((this.camera.z - 6800) / tile) * tile;
    for (let gx = originX; gx < WORLD.coastX - 40; gx += tile) {
      for (let gz = originZ; gz < this.camera.z + 6800; gz += tile) {
        const checker = (Math.round(gx / tile) + Math.round(gz / tile)) % 2 === 0;
        this.worldPolygon(
          [
            { x: gx, y: seaY, z: gz },
            { x: gx + tile, y: seaY, z: gz },
            { x: gx + tile, y: seaY, z: gz + tile },
            { x: gx, y: seaY, z: gz + tile },
          ],
          checker ? palette.sea : palette.seaDeep ?? palette.sea,
          checker ? palette.sea : palette.seaDeep ?? palette.sea,
          1.2,
        );
      }
    }
    ctx.restore();
    // Lake Ember disc.
    const lakePts = [];
    for (let i = 0; i < 28; i += 1) {
      const a = (i / 28) * Math.PI * 2;
      lakePts.push({
        x: WORLD.lake.x + Math.cos(a) * WORLD.lake.radius * 0.94,
        y: WORLD.lake.level,
        z: WORLD.lake.z + Math.sin(a) * WORLD.lake.radius * 0.94,
      });
    }
    ctx.save();
    ctx.globalAlpha = 0.92;
    this.worldPolygon(lakePts, "#2b7fa3");
    ctx.restore();
    // Wave bands rolling in toward the beach.
    ctx.strokeStyle = "rgba(220,242,248,0.28)";
    for (let band = 0; band < 7; band += 1) {
      const bx = WORLD.coastX - 130 - band * 210 - ((time * 26 + band * 60) % 210);
      ctx.lineWidth = 2;
      ctx.beginPath();
      let started = false;
      for (let z = this.camera.z - 5200; z <= this.camera.z + 5200; z += 420) {
        const p = this.project({ x: bx + Math.sin(z * 0.0016 + band) * 90, y: seaY + 0.5, z });
        if (!p) continue;
        if (!started) {
          ctx.moveTo(p.x, p.y);
          started = true;
        } else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
    // Foam where the sea meets the sand, following the heightfield contour.
    ctx.strokeStyle = "rgba(255,252,240,0.85)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    let foamStarted = false;
    for (let z = this.camera.z - 5600; z <= this.camera.z + 5600; z += 160) {
      let fx = WORLD.coastX;
      for (let x = WORLD.coastX + 500; x > WORLD.coastX - 1100; x -= 80) {
        if (terrainHeight(x, z) < 1.6) {
          fx = x;
          break;
        }
      }
      const p = this.project({ x: fx, y: seaY + 0.7, z });
      if (!p) continue;
      if (!foamStarted) {
        ctx.moveTo(p.x, p.y);
        foamStarted = true;
      } else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    // Sun glitter: a bright path under the sun, flecks elsewhere.
    for (let i = 0; i < 130; i += 1) {
      const lane = hash2(i, 4, 2);
      const gx = WORLD.coastX - 160 - lane * lane * 5600;
      const gz = this.camera.z - 4600 + hash2(i, 8, 2) * 9200 + Math.sin(time * 0.9 + i * 2.7) * 36;
      const p = this.project({ x: gx, y: seaY + 0.6, z: gz });
      if (!p || p.z > 7500) continue;
      const sparkle = 0.35 + 0.65 * Math.abs(Math.sin(time * 2.4 + i * 3.1));
      ctx.fillStyle = `rgba(255,240,200,${0.55 * sparkle})`;
      ctx.fillRect(p.x, p.y, Math.max(1.5, 30 * p.scale), 1.7);
    }
    // Lake glitter to match.
    ctx.fillStyle = "rgba(255,244,210,0.45)";
    for (let i = 0; i < 26; i += 1) {
      const a = hash2(i, 12, 4) * Math.PI * 2;
      const r = Math.sqrt(hash2(i, 13, 4)) * WORLD.lake.radius * 0.85;
      const p = this.project({
        x: WORLD.lake.x + Math.cos(a) * r,
        y: WORLD.lake.level + 0.5,
        z: WORLD.lake.z + Math.sin(a) * r,
      });
      if (p && p.z < 7000) ctx.fillRect(p.x, p.y, Math.max(1.4, 22 * p.scale), 1.5);
    }
  }

  // A ribbon along a ground polyline: roads, the river, taxiway paint.
  drawGroundRibbon(points, width, colour, lift = 1.1) {
    const ctx = this.ctx;
    const left = [];
    const right = [];
    for (let i = 0; i < points.length; i += 1) {
      const a = points[Math.max(0, i - 1)];
      const b = points[Math.min(points.length - 1, i + 1)];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const px = (-dz / len) * (width / 2);
      const pz = (dx / len) * (width / 2);
      const y = Math.max(terrainHeight(points[i].x, points[i].z), 0) + lift;
      left.push(this.project({ x: points[i].x + px, y, z: points[i].z + pz }));
      right.push(this.project({ x: points[i].x - px, y, z: points[i].z - pz }));
    }
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < points.length; i += 1) {
      if (!left[i] || !right[i]) continue;
      if (!started) {
        ctx.moveTo(left[i].x, left[i].y);
        started = true;
      } else ctx.lineTo(left[i].x, left[i].y);
    }
    for (let i = points.length - 1; i >= 0; i -= 1) {
      if (!left[i] || !right[i]) continue;
      ctx.lineTo(right[i].x, right[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  }

  drawRoadsRiverAndBridge(palette, dusk) {
    // The river first, sunk into its valley, then the coast road over it.
    this.drawGroundRibbon(RIVER, 40, palette.ambient < 0.4 ? "#16324a" : "#2e7496", 0.7);
    this.drawGroundRibbon(RIVER, 22, palette.ambient < 0.4 ? "#1d425f" : "#3d8cae", 0.9);
    this.drawGroundRibbon(COAST_ROAD, 17, "#4a4d52", 1.2);
    // Centreline dashes and, after dark, a string of road lamps.
    const ctx = this.ctx;
    for (let i = 0; i < COAST_ROAD.length - 1; i += 1) {
      const a = COAST_ROAD[i];
      const b = COAST_ROAD[i + 1];
      const steps = Math.floor(Math.hypot(b.x - a.x, b.z - a.z) / 90);
      for (let s = 0; s < steps; s += 1) {
        const t = (s + 0.5) / steps;
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        const y = Math.max(terrainHeight(x, z), 0);
        const p = this.project({ x, y: y + 1.6, z });
        if (!p || p.z > 6000) continue;
        if (s % 2 === 0) {
          ctx.fillStyle = "rgba(244,240,226,0.85)";
          ctx.fillRect(p.x - 1.4 * p.scale, p.y, Math.max(1.2, 2.8 * p.scale), Math.max(1, 1.4 * p.scale));
        }
        if (dusk && s % 3 === 0) {
          const lamp = this.project({ x: x + 11, y: y + 9, z });
          if (lamp) {
            ctx.beginPath();
            ctx.arc(lamp.x, lamp.y, clamp(2.2 * lamp.scale, 1, 4.5), 0, Math.PI * 2);
            ctx.fillStyle = "#ffd98a";
            ctx.fill();
            ctx.beginPath();
            ctx.arc(lamp.x, lamp.y, clamp(7 * lamp.scale, 2.5, 13), 0, Math.PI * 2);
            ctx.fillStyle = "rgba(255,214,140,0.18)";
            ctx.fill();
          }
        }
      }
    }
    // A little stone bridge where the road crosses the river's lower reach.
    const bridge = { x: -620, z: 980 };
    const by = Math.max(terrainHeight(bridge.x, bridge.z), 0);
    this.drawBox(
      { x: bridge.x, z: bridge.z, y: by - 2, w: 90, d: 20, height: 7, rot: 0.72, tone: 0.3 },
      palette,
      dusk,
    );
  }

  drawRunway(time, dusk) {
    const ctx = this.ctx;
    const y = AIRFIELD.elevation + 0.35;
    const hw = AIRFIELD.runwayWidth / 2;
    const hl = AIRFIELD.runwayLength / 2;
    // Apron and taxiway first, then the strip itself.
    this.worldPolygon(
      [
        { x: hw + 8, y: y - 0.1, z: 180 },
        { x: hw + 190, y: y - 0.1, z: 180 },
        { x: hw + 190, y: y - 0.1, z: 430 },
        { x: hw + 8, y: y - 0.1, z: 430 },
      ],
      "#5d6166",
    );
    this.worldPolygon(
      [
        { x: -hw, y, z: -hl },
        { x: hw, y, z: -hl },
        { x: hw, y, z: hl },
        { x: -hw, y, z: hl },
      ],
      "#3c4046",
    );
    // Edge lines and centreline dashes.
    const line = (x0, z0, x1, z1, width, colour) => {
      const dx = x1 - x0;
      const dz = z1 - z0;
      const len = Math.hypot(dx, dz) || 1;
      const px = (-dz / len) * (width / 2);
      const pz = (dx / len) * (width / 2);
      this.worldPolygon(
        [
          { x: x0 + px, y: y + 0.12, z: z0 + pz },
          { x: x0 - px, y: y + 0.12, z: z0 - pz },
          { x: x1 - px, y: y + 0.12, z: z1 - pz },
          { x: x1 + px, y: y + 0.12, z: z1 + pz },
        ],
        colour,
      );
    };
    line(-hw + 1.6, -hl + 6, -hw + 1.6, hl - 6, 1.1, "#e8e4d8");
    line(hw - 1.6, -hl + 6, hw - 1.6, hl - 6, 1.1, "#e8e4d8");
    for (let z = -hl + 90; z < hl - 90; z += 72) line(0, z, 0, z + 38, 1.5, "#f4f0e2");
    // Threshold piano keys, both ends.
    for (const end of [1, -1]) {
      for (let i = -3; i <= 3; i += 1) {
        if (i === 0) continue;
        line(i * 6.2, end * (hl - 14), i * 6.2, end * (hl - 58), 3.4, "#f4f0e2");
      }
      const num = this.project({ x: 0, y: y + 0.4, z: end * (hl - 108) });
      if (num && num.z < 2600) {
        ctx.save();
        ctx.translate(num.x, num.y);
        ctx.scale(1, 0.55);
        ctx.font = `800 ${Math.max(9, 34 * num.scale)}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(244,240,226,0.92)";
        ctx.fillText(end > 0 ? "36" : "18", 0, 0);
        ctx.restore();
      }
    }
    // Touchdown zone marks.
    for (const side of [-1, 1]) {
      line(side * 9, hl - 190, side * 9, hl - 150, 2.6, "#f4f0e2");
      line(side * 9, hl - 300, side * 9, hl - 268, 2.6, "#f4f0e2");
    }
    // Edge lights, brighter as the light fails.
    for (const light of FIELD_LIGHTS) {
      const p = this.project(light);
      if (!p || p.z > 5200) continue;
      const r = clamp(2.6 * p.scale, 1.1, 5.5) * (dusk ? 1.5 : 1);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = light.colour;
      ctx.fill();
      if (dusk) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,214,140,0.16)";
        ctx.fill();
      }
    }
    void time;
  }

  drawBox(building, palette, dusk) {
    const { x, z, y, w, d, height, rot, tone } = building;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const corner = (lx, ly, lz) => ({
      x: x + lx * cos - lz * sin,
      y: y + ly,
      z: z + lx * sin + lz * cos,
    });
    const hw = w / 2;
    const hd = d / 2;
    const containerColours = [
      [181, 63, 22],
      [20, 102, 107],
      [217, 138, 31],
      [60, 90, 120],
      [122, 74, 142],
      [81, 160, 107],
    ];
    const walls = building.container
      ? containerColours[Math.floor(tone * containerColours.length) % containerColours.length]
      : building.barn
        ? [168, 74, 52]
        : building.silo
          ? [196, 198, 200]
          : tone > 0.78
            ? [214, 196, 178]
            : tone > 0.55
              ? [198, 160, 138]
              : tone > 0.3
                ? [186, 176, 160]
                : [172, 150, 140];
    const roofTones = [
      [150, 74, 52],
      [96, 104, 116],
      [122, 84, 62],
      [74, 96, 92],
      [168, 110, 70],
    ];
    const roof = building.barn
      ? [96, 58, 48]
      : building.container
        ? walls.map((v) => Math.round(v * 0.82))
        : roofTones[Math.floor((building.roofTone ?? tone) * roofTones.length) % roofTones.length];
    // A soft shadow thrown away from the sun grounds every building.
    if (!building.container) {
      const sx = -palette.sunDir.x * height * 0.9;
      const sz = -palette.sunDir.z * height * 0.9;
      const shadowPts = [
        corner(-hw, 0.4, -hd),
        corner(hw, 0.4, -hd),
        corner(hw + sx, 0.4, hd + sz),
        corner(-hw + sx, 0.4, hd + sz),
      ].map((p) => this.project(p));
      if (shadowPts.every(Boolean)) this.polygon(shadowPts, "rgba(20,36,32,0.20)");
    }
    const faces = [
      { pts: [corner(-hw, 0, -hd), corner(hw, 0, -hd), corner(hw, height, -hd), corner(-hw, height, -hd)], shade: 0.82 },
      { pts: [corner(hw, 0, -hd), corner(hw, 0, hd), corner(hw, height, hd), corner(hw, height, -hd)], shade: 0.62 },
      { pts: [corner(hw, 0, hd), corner(-hw, 0, hd), corner(-hw, height, hd), corner(hw, height, hd)], shade: 0.94 },
      { pts: [corner(-hw, 0, hd), corner(-hw, 0, -hd), corner(-hw, height, -hd), corner(-hw, height, hd)], shade: 0.72 },
      { pts: [corner(-hw, height, -hd), corner(hw, height, -hd), corner(hw, height, hd), corner(-hw, height, hd)], shade: 1.08, roof: true },
    ];
    const drawn = faces
      .map((face) => {
        const projected = face.pts.map((p) => this.project(p));
        if (projected.some((p) => !p)) return null;
        const depth = projected.reduce((s, p) => s + p.z, 0) / 4;
        return { ...face, projected, depth };
      })
      .filter(Boolean)
      .sort((a, b) => b.depth - a.depth);
    for (const face of drawn) {
      const base = face.roof ? roof : walls;
      const rgb = base.map((v) => clamp(Math.round(v * face.shade * (palette.ambient + 0.45)), 0, 255));
      this.polygon(face.projected, this.fogColour(rgb, face.depth, palette));
    }
    // A gabled roof for the houses: two slabs meeting at a ridge.
    if (building.roof === "gable" && drawn.length) {
      const ridge = height + Math.min(w, d) * 0.34;
      const slabs = [
        [corner(-hw, height, -hd), corner(hw, height, -hd), corner(hw, ridge, 0), corner(-hw, ridge, 0)],
        [corner(hw, height, hd), corner(-hw, height, hd), corner(-hw, ridge, 0), corner(hw, ridge, 0)],
        [corner(-hw, height, hd), corner(-hw, height, -hd), corner(-hw, ridge, 0)],
        [corner(hw, height, -hd), corner(hw, height, hd), corner(hw, ridge, 0)],
      ];
      slabs.forEach((slab, i) => {
        const pts = slab.map((p) => this.project(p));
        if (pts.some((p) => !p)) return;
        const depth = pts.reduce((s, p) => s + p.z, 0) / pts.length;
        const shade = [0.86, 1.05, 0.95, 0.95][i];
        const rgb = roof.map((v) => clamp(Math.round(v * shade * (palette.ambient + 0.5)), 0, 255));
        this.polygon(pts, this.fogColour(rgb, depth, palette));
      });
    }
    // Windows on the two broad faces: dark glass by day, warm lamps by night.
    if (!building.container && !building.silo && drawn.length) {
      const centre = this.project({ x, y: y + height * 0.55, z });
      if (centre && centre.z < 3400 && height > 11) {
        const cols = clamp(Math.floor(w / 11), 2, 6);
        const rows = clamp(Math.floor(height / 11), 1, 7);
        for (let c = 0; c < cols; c += 1) {
          for (let r = 0; r < rows; r += 1) {
            const lit = hash2(Math.round(x) + c * 7, Math.round(z) + r * 13, 4) > (dusk ? 0.42 : 0.9);
            if (!dusk && hash2(Math.round(x) + c, Math.round(z) + r, 8) > 0.82) continue;
            const wx = centre.x + ((c + 0.5) / cols - 0.5) * w * centre.scale * 0.82;
            const wy = centre.y + ((r + 0.5) / rows - 0.5) * height * centre.scale * 0.78;
            const ww = Math.max(1.3, 3.1 * centre.scale);
            const wh = Math.max(1.6, 4.2 * centre.scale);
            this.ctx.fillStyle = lit ? "rgba(255,200,100,0.95)" : "rgba(38,58,78,0.82)";
            this.ctx.fillRect(wx - ww / 2, wy - wh / 2, ww, wh);
            if (lit && dusk) {
              this.ctx.fillStyle = "rgba(255,190,90,0.22)";
              this.ctx.fillRect(wx - ww, wy - wh, ww * 2, wh * 2);
            }
          }
        }
      }
    }
  }

  // Port Sable's working harbour: quay, gantry cranes, and the striped
  // lighthouse on the mole sweeping its beam across the water after dark.
  drawHarbourAndLighthouse(palette, dusk) {
    const ctx = this.ctx;
    const quay = HARBOUR.quay;
    this.drawBox(
      { x: quay.x, z: quay.z, y: 2, w: quay.w, d: quay.d, height: 7, rot: quay.rot, tone: 0.2, container: true },
      palette,
      dusk,
    );
    for (const crane of HARBOUR.cranes) {
      const baseY = 9;
      const top = this.project({ x: crane.x, y: baseY + 52, z: crane.z });
      const footA = this.project({ x: crane.x - 16, y: baseY, z: crane.z - 10 });
      const footB = this.project({ x: crane.x + 16, y: baseY, z: crane.z + 10 });
      const jibEnd = this.project({ x: crane.x - 58, y: baseY + 46, z: crane.z - 34 });
      const hook = this.project({ x: crane.x - 52, y: baseY + 18, z: crane.z - 30 });
      if (!top || !footA || !footB || !jibEnd || top.z > 6500) continue;
      ctx.strokeStyle = "#c8552a";
      ctx.lineWidth = clamp(2.6 * top.scale, 1.6, 7);
      ctx.beginPath();
      ctx.moveTo(footA.x, footA.y);
      ctx.lineTo(top.x, top.y);
      ctx.lineTo(footB.x, footB.y);
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(jibEnd.x, jibEnd.y);
      ctx.stroke();
      if (hook) {
        ctx.strokeStyle = "rgba(30,34,40,0.8)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(jibEnd.x, jibEnd.y);
        ctx.lineTo(hook.x, hook.y);
        ctx.stroke();
        ctx.fillStyle = "#14666b";
        const s = clamp(9 * hook.scale, 2.5, 20);
        ctx.fillRect(hook.x - s / 2, hook.y, s, s * 0.55);
      }
    }
    // The lighthouse: red and white bands, gallery, lamp room, sweeping beam.
    const lx = LIGHTHOUSE.x;
    const lz = LIGHTHOUSE.z;
    const baseY = Math.max(terrainHeight(lx, lz), 2);
    const bands = ["#e8e4d8", "#c23b22", "#e8e4d8", "#c23b22", "#e8e4d8"];
    bands.forEach((colour, i) => {
      const y0 = baseY + i * 11;
      const wBottom = 17 - i * 1.6;
      const wTop = 17 - (i + 1) * 1.6;
      const pts = [
        this.project({ x: lx - wBottom / 2, y: y0, z: lz }),
        this.project({ x: lx + wBottom / 2, y: y0, z: lz }),
        this.project({ x: lx + wTop / 2, y: y0 + 11, z: lz }),
        this.project({ x: lx - wTop / 2, y: y0 + 11, z: lz }),
      ];
      if (pts.some((p) => !p)) return;
      this.polygon(pts, colour);
    });
    const lampY = baseY + 58;
    const lamp = this.project({ x: lx, y: lampY, z: lz });
    if (lamp && lamp.z < 9000) {
      ctx.fillStyle = "#232a33";
      const s = clamp(10 * lamp.scale, 3, 26);
      ctx.fillRect(lamp.x - s / 2, lamp.y - s * 0.7, s, s * 0.8);
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y - s * 0.32, Math.max(2, s * 0.22), 0, Math.PI * 2);
      ctx.fillStyle = "#ffe9a8";
      ctx.fill();
      if (dusk) {
        // The beam sweeps the harbour and the sea in turn.
        const sweep = performance.now() / 2600;
        for (const dir of [0, Math.PI]) {
          const a = sweep + dir;
          const end = this.project({
            x: lx + Math.sin(a) * 1500,
            y: lampY - 26,
            z: lz - Math.cos(a) * 1500,
          });
          if (!end) continue;
          const grad = ctx.createLinearGradient(lamp.x, lamp.y, end.x, end.y);
          grad.addColorStop(0, "rgba(255,233,168,0.5)");
          grad.addColorStop(1, "rgba(255,233,168,0)");
          ctx.fillStyle = grad;
          const spread = clamp(46 * end.scale, 6, 90);
          ctx.beginPath();
          ctx.moveTo(lamp.x, lamp.y - s * 0.32);
          ctx.lineTo(end.x, end.y - spread);
          ctx.lineTo(end.x, end.y + spread);
          ctx.closePath();
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(lamp.x, lamp.y - s * 0.32, s * 1.5, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,233,168,0.2)";
        ctx.fill();
      }
    }
  }

  // Landmarks that make the town read as a place: church spire, water tower.
  drawChurchAndWaterTower(palette, dusk) {
    const ctx = this.ctx;
    const church = { x: WORLD.town.x + 60, z: WORLD.town.z - 40 };
    const cy = terrainHeight(church.x, church.z);
    this.drawBox(
      { x: church.x, z: church.z, y: cy, w: 30, d: 52, height: 24, rot: 0.3, tone: 0.85, roof: "gable", roofTone: 0.3 },
      palette,
      dusk,
    );
    this.drawBox(
      { x: church.x - 8, z: church.z - 30, y: cy, w: 17, d: 17, height: 52, rot: 0.3, tone: 0.8 },
      palette,
      dusk,
    );
    const spireBase = this.project({ x: church.x - 8, y: cy + 52, z: church.z - 30 });
    const spireTop = this.project({ x: church.x - 8, y: cy + 86, z: church.z - 30 });
    if (spireBase && spireTop && spireBase.z < 6500) {
      const half = clamp(11 * spireBase.scale, 2, 30);
      ctx.beginPath();
      ctx.moveTo(spireBase.x - half, spireBase.y);
      ctx.lineTo(spireTop.x, spireTop.y);
      ctx.lineTo(spireBase.x + half, spireBase.y);
      ctx.closePath();
      ctx.fillStyle = "#3f5a66";
      ctx.fill();
      ctx.strokeStyle = "#ffd98a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(spireTop.x, spireTop.y - 9);
      ctx.lineTo(spireTop.x, spireTop.y + 2);
      ctx.moveTo(spireTop.x - 4, spireTop.y - 5);
      ctx.lineTo(spireTop.x + 4, spireTop.y - 5);
      ctx.stroke();
    }
    const tower = { x: 320, z: 640 };
    const ty = terrainHeight(tower.x, tower.z);
    for (const [dx, dz] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) {
      const foot = this.project({ x: tower.x + dx, y: ty, z: tower.z + dz });
      const top = this.project({ x: tower.x + dx * 0.55, y: ty + 42, z: tower.z + dz * 0.55 });
      if (!foot || !top) continue;
      ctx.strokeStyle = "#5d6166";
      ctx.lineWidth = clamp(1.8 * foot.scale, 1.2, 5);
      ctx.beginPath();
      ctx.moveTo(foot.x, foot.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();
    }
    const tank = this.project({ x: tower.x, y: ty + 54, z: tower.z });
    if (tank && tank.z < 6500) {
      const rx = clamp(19 * tank.scale, 3, 52);
      ctx.beginPath();
      ctx.ellipse(tank.x, tank.y, rx, rx * 0.72, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#b9c4c9";
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(tank.x, tank.y - rx * 0.55, rx * 0.94, rx * 0.3, 0, Math.PI, 0);
      ctx.fillStyle = "#8fa0a8";
      ctx.fill();
      ctx.fillStyle = "#14666b";
      ctx.font = `800 ${clamp(9 * tank.scale, 5, 24)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("EMBER", tank.x, tank.y + 3);
    }
  }

  // Wind turbines turning on the ridge, boats in the harbour, balloons over
  // the valley and cars on the coast road — the coast going about its day.
  drawTurbines(time) {
    const ctx = this.ctx;
    for (const turbine of TURBINES) {
      const base = this.project({ x: turbine.x, y: turbine.y, z: turbine.z });
      const hub = this.project({ x: turbine.x, y: turbine.y + 74, z: turbine.z });
      if (!base || !hub || base.z > 8000) continue;
      ctx.strokeStyle = "#e8ecec";
      ctx.lineWidth = clamp(2.4 * base.scale, 1.4, 6);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(hub.x, hub.y);
      ctx.stroke();
      const blade = clamp(34 * hub.scale, 4, 92);
      ctx.lineWidth = clamp(1.7 * hub.scale, 1.1, 4.5);
      for (let i = 0; i < 3; i += 1) {
        const a = time * 1.15 + turbine.phase + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(hub.x, hub.y);
        ctx.lineTo(hub.x + Math.cos(a) * blade, hub.y + Math.sin(a) * blade);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(hub.x, hub.y, Math.max(1.8, 2.6 * hub.scale), 0, Math.PI * 2);
      ctx.fillStyle = "#f4f6f6";
      ctx.fill();
    }
  }

  drawBoats(boats, time) {
    const ctx = this.ctx;
    const sorted = [...boats].sort((a, b) => {
      const pa = this.project(a);
      const pb = this.project(b);
      return (pb?.z ?? 0) - (pa?.z ?? 0);
    });
    for (const boat of sorted) {
      const p = this.project(boat);
      if (!p || p.z > 8500) continue;
      const s = boat.scale * p.scale;
      const hullW = clamp(30 * s, 3, 110);
      const hullH = clamp(7 * s, 1.6, 24);
      // Wake trailing behind.
      ctx.beginPath();
      ctx.moveTo(p.x - hullW * 0.4, p.y + hullH * 0.7);
      ctx.lineTo(p.x - hullW * 2.4, p.y + hullH * 1.5);
      ctx.lineTo(p.x - hullW * 0.4, p.y + hullH * 1.15);
      ctx.closePath();
      ctx.fillStyle = "rgba(240,250,252,0.4)";
      ctx.fill();
      // Hull with a raised bow.
      ctx.beginPath();
      ctx.moveTo(p.x - hullW / 2, p.y);
      ctx.lineTo(p.x + hullW / 2, p.y - hullH * 0.55);
      ctx.lineTo(p.x + hullW * 0.36, p.y + hullH * 0.75);
      ctx.lineTo(p.x - hullW * 0.38, p.y + hullH * 0.75);
      ctx.closePath();
      ctx.fillStyle = boat.hull;
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillRect(p.x - hullW * 0.3, p.y - hullH * 1.15, hullW * 0.34, hullH * 0.85);
      if (boat.sail) {
        const mastH = clamp(38 * s, 5, 130);
        ctx.strokeStyle = "#5d4a34";
        ctx.lineWidth = clamp(1.6 * s, 1, 4);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - hullH * 0.4);
        ctx.lineTo(p.x, p.y - mastH);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - mastH);
        ctx.lineTo(p.x, p.y - hullH * 0.6);
        ctx.lineTo(p.x + hullW * 0.52, p.y - hullH * 0.6);
        ctx.closePath();
        ctx.fillStyle = "rgba(253,248,236,0.96)";
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - mastH * 0.92);
        ctx.lineTo(p.x, p.y - hullH * 0.6);
        ctx.lineTo(p.x - hullW * 0.4, p.y - hullH * 0.6);
        ctx.closePath();
        ctx.fillStyle = "rgba(232,93,38,0.92)";
        ctx.fill();
      } else {
        const mastH = clamp(20 * s, 3, 66);
        ctx.strokeStyle = "#3c4046";
        ctx.lineWidth = clamp(1.5 * s, 1, 4);
        ctx.beginPath();
        ctx.moveTo(p.x + hullW * 0.18, p.y - hullH);
        ctx.lineTo(p.x + hullW * 0.18, p.y - mastH);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(p.x + hullW * 0.18, p.y - mastH, Math.max(1.4, 1.8 * s), 0, Math.PI * 2);
        ctx.fillStyle = Math.sin(time * 3 + boat.x) > 0 ? "#ffd98a" : "#ff8a5c";
        ctx.fill();
      }
    }
  }

  drawBalloons(balloons) {
    const ctx = this.ctx;
    for (const balloon of balloons) {
      const p = this.project(balloon);
      if (!p || p.z > 9000) continue;
      const r = clamp(26 * p.scale, 4, 96);
      // Striped envelope, clipped to the balloon's round silhouette.
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 0.86, r, 0, 0, Math.PI * 2);
      ctx.clip();
      const stripeW = (r * 1.72) / 5;
      for (let i = 0; i < 5; i += 1) {
        ctx.fillStyle = balloon.stripes[i % balloon.stripes.length];
        ctx.fillRect(p.x - r * 0.86 + i * stripeW, p.y - r, stripeW + 1, r * 2);
      }
      const shade = ctx.createLinearGradient(p.x - r, 0, p.x + r, 0);
      shade.addColorStop(0, "rgba(20,30,60,0.34)");
      shade.addColorStop(0.45, "rgba(255,255,255,0.16)");
      shade.addColorStop(1, "rgba(20,30,60,0.3)");
      ctx.fillStyle = shade;
      ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      ctx.restore();
      ctx.strokeStyle = "rgba(60,44,30,0.75)";
      ctx.lineWidth = Math.max(1, r * 0.03);
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.42, p.y + r * 0.82);
      ctx.lineTo(p.x - r * 0.2, p.y + r * 1.42);
      ctx.moveTo(p.x + r * 0.42, p.y + r * 0.82);
      ctx.lineTo(p.x + r * 0.2, p.y + r * 1.42);
      ctx.stroke();
      ctx.fillStyle = "#8a5a34";
      ctx.fillRect(p.x - r * 0.24, p.y + r * 1.42, r * 0.48, r * 0.34);
    }
  }

  drawCars(cars, dusk) {
    const ctx = this.ctx;
    for (const car of cars) {
      const y = Math.max(terrainHeight(car.x, car.z), 0);
      const p = this.project({ x: car.x, y: y + 2.2, z: car.z });
      if (!p || p.z > 5500) continue;
      const w = clamp(7.5 * p.scale, 2, 26);
      const h = w * 0.42;
      ctx.fillStyle = car.colour;
      ctx.beginPath();
      ctx.roundRect(p.x - w / 2, p.y - h, w, h, h * 0.3);
      ctx.fill();
      ctx.fillStyle = "rgba(30,48,66,0.9)";
      ctx.beginPath();
      ctx.roundRect(p.x - w * 0.3, p.y - h * 1.55, w * 0.6, h * 0.62, h * 0.28);
      ctx.fill();
      if (dusk) {
        ctx.beginPath();
        ctx.arc(p.x + w * 0.5, p.y - h * 0.45, Math.max(1.2, w * 0.09), 0, Math.PI * 2);
        ctx.fillStyle = "#ffe9a8";
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(p.x + w * 0.95, p.y - h * 0.3, w * 0.55, h * 0.4, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,233,168,0.2)";
        ctx.fill();
      }
    }
  }

  drawScenery(palette, focus, dusk) {
    const ctx = this.ctx;
    // Hangars and the tower beside the apron.
    const hangars = [
      { x: 150, z: 330, y: AIRFIELD.elevation, w: 74, d: 52, height: 21, rot: 0, tone: 0.4 },
      { x: 152, z: 238, y: AIRFIELD.elevation, w: 64, d: 46, height: 18, rot: 0, tone: 0.7 },
      { x: 108, z: 430, y: AIRFIELD.elevation, w: 17, d: 17, height: 38, rot: 0, tone: 0.9 },
    ];
    const buildings = [...BUILDINGS, ...FARM_BUILDINGS, ...hangars, ...HARBOUR.containers]
      .map((b) => ({ b, d: Math.hypot(b.x - focus.x, b.z - focus.z) }))
      .filter((entry) => entry.d < 6000)
      .sort((a, b) => b.d - a.d);
    for (const { b } of buildings) this.drawBox(b, palette, dusk);
    this.drawHarbourAndLighthouse(palette, dusk);
    this.drawChurchAndWaterTower(palette, dusk);
    // Tower cab glass.
    const cab = this.project({ x: 108, y: AIRFIELD.elevation + 40, z: 430 });
    if (cab && cab.z < 4000) {
      ctx.fillStyle = dusk ? "#ffd98a" : "#9fd4e8";
      const s = Math.max(2, 13 * cab.scale);
      ctx.fillRect(cab.x - s / 2, cab.y - s / 3, s, s * 0.62);
    }
    // Beacon tower on the headland, flare and all.
    const beaconBase = terrainHeight(WORLD.beacon.x, WORLD.beacon.z);
    this.drawBox(
      { x: WORLD.beacon.x, z: WORLD.beacon.z, y: beaconBase, w: 15, d: 15, height: 44, rot: 0.4, tone: 0.2 },
      palette,
      dusk,
    );
    const lamp = this.project({ x: WORLD.beacon.x, y: beaconBase + 47, z: WORLD.beacon.z });
    if (lamp && lamp.z < 8000) {
      const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 280);
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, clamp(7 * lamp.scale, 2, 9) * pulse + 2, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,110,70,0.9)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, clamp(26 * lamp.scale, 6, 34), 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,110,70,0.14)";
      ctx.fill();
    }
    // Trees far ones first: pines as layered cones on the high ground,
    // round oaks in the valley, a few turned amber for the season.
    const trees = TREES.map((tree) => ({ tree, d: Math.hypot(tree.x - focus.x, tree.z - focus.z) }))
      .filter((entry) => entry.d < 3800)
      .sort((a, b) => b.d - a.d);
    for (const { tree } of trees) {
      const height = (tree.kind === "pine" ? 18 : 13.5) * tree.scale;
      const base = this.project({ x: tree.x, y: tree.y, z: tree.z });
      const top = this.project({ x: tree.x, y: tree.y + height, z: tree.z });
      if (!base || !top) continue;
      const half = Math.max(1.2, 6.6 * tree.scale * base.scale);
      // Ground shadow first, thrown away from the sun.
      ctx.beginPath();
      ctx.ellipse(
        base.x - palette.sunDir.x * half * 1.5,
        base.y + half * 0.12,
        half * 1.25,
        half * 0.34,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = "rgba(20,40,30,0.22)";
      ctx.fill();
      ctx.fillStyle = this.fogColour([70, 52, 38], base.z, palette);
      ctx.fillRect(base.x - half * 0.11, top.y + (base.y - top.y) * 0.74, half * 0.22, (base.y - top.y) * 0.26);
      if (tree.kind === "pine") {
        const greens = [[63, 122, 60], [46, 99, 56], [36, 80, 54]];
        const rgb = greens[tree.hue > 0.7 ? 0 : tree.hue > 0.35 ? 1 : 2];
        for (const [lift, spread] of [[0, 1], [0.3, 0.74], [0.58, 0.46]]) {
          const tierTopY = top.y + (base.y - top.y) * lift;
          const tierBaseY = top.y + (base.y - top.y) * (lift + 0.52);
          ctx.fillStyle = this.fogColour(
            rgb.map((v) => Math.round(v * (0.86 + lift * 0.4))),
            base.z,
            palette,
          );
          ctx.beginPath();
          ctx.moveTo(top.x, tierTopY);
          ctx.lineTo(base.x + half * spread, tierBaseY);
          ctx.lineTo(base.x - half * spread, tierBaseY);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        const canopy =
          tree.kind === "amber"
            ? [[196, 120, 44], [222, 152, 58], [168, 92, 36]]
            : [[74, 138, 66], [96, 158, 74], [56, 116, 58]];
        const cy = top.y + (base.y - top.y) * 0.42;
        const r = half * 1.12;
        canopy.forEach((rgb, i) => {
          ctx.beginPath();
          ctx.arc(
            base.x + (i - 1) * r * 0.44,
            cy + (i === 1 ? -r * 0.3 : r * 0.08),
            r * (i === 1 ? 0.78 : 0.62),
            0,
            Math.PI * 2,
          );
          ctx.fillStyle = this.fogColour(rgb, base.z, palette);
          ctx.fill();
        });
      }
    }
  }

  drawRing(ring, state, time) {
    const ctx = this.ctx;
    const basis = basisFrom(ring.heading, 0, 0);
    const points = [];
    for (let i = 0; i <= 44; i += 1) {
      const a = (i / 44) * Math.PI * 2;
      const p = {
        x: ring.x + (basis.r.x * Math.cos(a)) * ring.radius,
        y: ring.y + Math.sin(a) * ring.radius,
        z: ring.z + (basis.r.z * Math.cos(a)) * ring.radius,
      };
      points.push(this.project(p));
    }
    if (points.some((p) => !p)) return;
    const depth = points[0].z;
    const colours = {
      next: ["rgba(255,179,64,0.28)", "#ffb340", "#fff1cf"],
      done: ["rgba(81,255,158,0.10)", "rgba(81,255,158,0.55)", "rgba(81,255,158,0.7)"],
      waiting: ["rgba(46,230,200,0.12)", "rgba(46,230,200,0.75)", "rgba(190,255,244,0.85)"],
    }[state];
    const pulse = state === "next" ? 1 + Math.sin(time * 4.2) * 0.16 : 1;
    const width = clamp(3.4 * points[0].scale, 2.2, 15) * pulse;
    ctx.lineJoin = "round";
    for (const [colour, w] of [
      [colours[0], width * 3.1],
      [colours[1], width],
      [colours[2], width * 0.38],
    ]) {
      ctx.beginPath();
      points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = colour;
      ctx.lineWidth = w;
      ctx.stroke();
    }
    // Chevrons on the next ring point the way through.
    if (state === "next" && depth < 4200) {
      const centre = this.project(ring);
      if (centre) {
        const s = clamp(ring.radius * centre.scale, 8, 90);
        ctx.strokeStyle = "rgba(255,241,207,0.95)";
        ctx.lineWidth = Math.max(2, s * 0.07);
        for (const offset of [-0.34, 0, 0.34]) {
          ctx.beginPath();
          ctx.moveTo(centre.x - s * 0.34, centre.y + s * offset - s * 0.2);
          ctx.lineTo(centre.x, centre.y + s * offset);
          ctx.lineTo(centre.x + s * 0.34, centre.y + s * offset - s * 0.2);
          ctx.stroke();
        }
      }
    }
  }

  drawDropTarget(drop, state, time) {
    const ctx = this.ctx;
    const ground = terrainHeight(drop.x, drop.z);
    const colour = state === "next" ? "#ffb340" : state === "done" ? "#51ff9e" : "#2ee6c8";
    for (const radiusScale of [1, 0.62, 0.3]) {
      const pts = [];
      for (let i = 0; i <= 36; i += 1) {
        const a = (i / 36) * Math.PI * 2;
        pts.push(
          this.project({
            x: drop.x + Math.cos(a) * drop.radius * radiusScale,
            y: ground + 1.2,
            z: drop.z + Math.sin(a) * drop.radius * radiusScale,
          }),
        );
      }
      if (pts.some((p) => !p)) continue;
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = colour;
      ctx.globalAlpha = radiusScale === 1 ? 0.95 : 0.65;
      ctx.lineWidth = clamp(2.6 * pts[0].scale, 1.6, 9);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // A light pillar so the zone reads from altitude.
    const base = this.project({ x: drop.x, y: ground + 2, z: drop.z });
    const top = this.project({ x: drop.x, y: ground + 190 + Math.sin(time * 2) * 12, z: drop.z });
    if (base && top && base.z < 9000) {
      const grad = ctx.createLinearGradient(0, top.y, 0, base.y);
      grad.addColorStop(0, "rgba(255,179,64,0)");
      grad.addColorStop(1, state === "next" ? "rgba(255,179,64,0.4)" : "rgba(46,230,200,0.25)");
      ctx.fillStyle = grad;
      const w = clamp(drop.radius * 0.55 * base.scale, 3, 130);
      ctx.beginPath();
      ctx.moveTo(base.x - w, base.y);
      ctx.lineTo(top.x - w * 0.24, top.y);
      ctx.lineTo(top.x + w * 0.24, top.y);
      ctx.lineTo(base.x + w, base.y);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawCrates(crates) {
    for (const crate of crates) {
      const p = this.project(crate);
      if (!p) continue;
      const s = clamp(3.2 * p.scale, 2, 26);
      this.ctx.fillStyle = "#c98d4b";
      this.ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      this.ctx.strokeStyle = "#7a5326";
      this.ctx.lineWidth = Math.max(1, s * 0.12);
      this.ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s);
      if (!crate.landed) {
        // Parachute canopy above the falling crate.
        this.ctx.beginPath();
        this.ctx.arc(p.x, p.y - s * 1.5, s * 1.25, Math.PI, 0);
        this.ctx.fillStyle = "#ff7a4d";
        this.ctx.fill();
        this.ctx.strokeStyle = "rgba(255,247,232,0.8)";
        this.ctx.lineWidth = 1;
        for (const dx of [-1, 0, 1]) {
          this.ctx.beginPath();
          this.ctx.moveTo(p.x + dx * s * 1.2, p.y - s * 1.5);
          this.ctx.lineTo(p.x, p.y - s / 2);
          this.ctx.stroke();
        }
      }
    }
  }

  drawParticles(particles) {
    const ctx = this.ctx;
    for (const particle of particles) {
      const p = this.project(particle);
      if (!p) continue;
      const r = clamp(particle.size * p.scale, 1, 42);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = particle.colour;
      ctx.globalAlpha = clamp(particle.life, 0, 1) * particle.alpha;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // Wingtip contrails and airshow smoke: ribbons of past positions,
  // fading and widening behind the aircraft that laid them.
  drawTrails(trails) {
    const ctx = this.ctx;
    for (const trail of trails) {
      if (trail.points.length < 2) continue;
      for (let i = 1; i < trail.points.length; i += 1) {
        const a = this.project(trail.points[i - 1]);
        const b = this.project(trail.points[i]);
        if (!a || !b) continue;
        const age = i / trail.points.length;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = trail.colour;
        ctx.globalAlpha = age * trail.alpha;
        ctx.lineWidth = clamp((0.3 + (1 - age) * 1.5) * b.scale, 1, 8);
        ctx.lineCap = "round";
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  drawAircraft(plane, time) {
    const ctx = this.ctx;
    const basis = basisFrom(plane.heading, plane.pitch, plane.roll);
    const toWorld = (right, up, forward) => ({
      x: plane.x + basis.r.x * right + basis.u.x * up + basis.f.x * forward,
      y: plane.y + basis.r.y * right + basis.u.y * up + basis.f.y * forward,
      z: plane.z + basis.r.z * right + basis.u.z * up + basis.f.z * forward,
    });
    const P = (right, up, forward) => this.project(toWorld(right, up, forward));
    const quad = (a, b, c, d, fill) => {
      const pts = [P(...a), P(...b), P(...c), P(...d)];
      if (pts.some((p) => !p)) return;
      this.polygon(pts, fill);
    };
    const tri = (a, b, c, fill) => {
      const pts = [P(...a), P(...b), P(...c)];
      if (pts.some((p) => !p)) return;
      this.polygon(pts, fill);
    };
    const paint = plane.paint ?? {};
    const cream = paint.body ?? "#f3ead8";
    const creamShade = paint.shade ?? "#d8cbb2";
    const ember = paint.accent ?? "#e85d26";
    const emberDark = paint.accentDark ?? "#b53f16";
    const teal = "#14666b";

    // Cowling, spinner and the blurred prop disc.
    quad([-0.66, 0.78, 5.6], [0.66, 0.78, 5.6], [0.66, -0.66, 5.6], [-0.66, -0.66, 5.6], teal);
    const hub = P(0, 0.06, 6.15);
    if (hub) {
      const radius = 2.55 * hub.scale;
      ctx.beginPath();
      ctx.ellipse(hub.x, hub.y, radius, radius * 0.94, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(30,34,40,0.20)";
      ctx.fill();
      ctx.strokeStyle = "rgba(30,34,40,0.4)";
      ctx.lineWidth = Math.max(1.4, radius * 0.045);
      ctx.stroke();
      for (let blade = 0; blade < 3; blade += 1) {
        const a = plane.propAngle + (blade * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(hub.x, hub.y);
        ctx.lineTo(hub.x + Math.cos(a) * radius, hub.y + Math.sin(a) * radius * 0.94);
        ctx.strokeStyle = "rgba(24,26,30,0.72)";
        ctx.lineWidth = Math.max(2, radius * 0.09);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(hub.x + Math.cos(a) * radius * 0.96, hub.y + Math.sin(a) * radius * 0.9, Math.max(1.6, radius * 0.05), 0, Math.PI * 2);
        ctx.fillStyle = "#ffb340";
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(hub.x, hub.y, Math.max(2.5, radius * 0.13), 0, Math.PI * 2);
      ctx.fillStyle = ember;
      ctx.fill();
    }
    // Tailplane and fin first — they sit furthest from a chase camera.
    quad([-3.4, 0.55, -5.4], [3.4, 0.55, -5.4], [2.7, 0.55, -6.6], [-2.7, 0.55, -6.6], ember);
    tri([0, 0.6, -4.6], [0, 2.9, -6.1], [0, 0.6, -6.7], ember);
    tri([0, 2.9, -6.1], [0, 2.2, -5.2], [0, 0.6, -6.7], emberDark);
    // Fuselage: a tapered body built from ring sections.
    const sections = [
      { f: 5.6, w: 0.62, top: 0.72, bottom: -0.62 },
      { f: 4.2, w: 0.95, top: 1.02, bottom: -0.92 },
      { f: 1.8, w: 1.05, top: 1.18, bottom: -0.98 },
      { f: -1.6, w: 0.92, top: 1.02, bottom: -0.84 },
      { f: -4.4, w: 0.55, top: 0.72, bottom: -0.5 },
      { f: -6.4, w: 0.2, top: 0.42, bottom: -0.16 },
    ];
    for (let i = 0; i < sections.length - 1; i += 1) {
      const a = sections[i];
      const b = sections[i + 1];
      quad([-a.w, a.top, a.f], [a.w, a.top, a.f], [b.w, b.top, b.f], [-b.w, b.top, b.f], cream);
      quad([a.w, a.top, a.f], [a.w, a.bottom, a.f], [b.w, b.bottom, b.f], [b.w, b.top, b.f], creamShade);
      quad([-a.w, a.bottom, a.f], [-a.w, a.top, a.f], [-b.w, b.top, b.f], [-b.w, b.bottom, b.f], "#c9b995");
      quad([-a.w, a.bottom, a.f], [a.w, a.bottom, a.f], [b.w, b.bottom, b.f], [-b.w, b.bottom, b.f], "#a08c68");
    }
    // Ember cheatline along both flanks.
    for (const side of [-1, 1]) {
      quad(
        [side * 1.0, 0.18, 4.4],
        [side * 1.08, 0.18, 1.6],
        [side * 0.6, 0.3, -4.4],
        [side * 0.98, 0.52, 4.4],
        ember,
      );
    }
    // Main wing with dihedral, aileron shading and ember tips.
    for (const side of [-1, 1]) {
      quad(
        [side * 0.7, 0.32, 2.5],
        [side * 7.6, 1.05, 1.1],
        [side * 7.6, 1.05, -0.7],
        [side * 0.7, 0.32, -1.1],
        cream,
      );
      quad(
        [side * 6.4, 0.94, 1.32],
        [side * 7.6, 1.05, 1.1],
        [side * 7.6, 1.05, -0.7],
        [side * 6.4, 0.94, -0.52],
        ember,
      );
      quad(
        [side * 0.7, 0.28, -1.1],
        [side * 7.6, 1.0, -0.7],
        [side * 7.6, 0.92, -0.86],
        [side * 0.7, 0.2, -1.3],
        creamShade,
      );
      if (plane.flaps > 0) {
        const droop = plane.flaps * 0.22;
        quad(
          [side * 1.1, 0.3, -1.15],
          [side * 3.6, 0.55, -0.95],
          [side * 3.6, 0.55 - droop, -1.7],
          [side * 1.1, 0.3 - droop, -1.9],
          teal,
        );
      }
    }
    // Canopy bubble with a sky glint.
    quad([-0.62, 1.05, 2.9], [0.62, 1.05, 2.9], [0.78, 1.62, 1.4], [-0.78, 1.62, 1.4], "#274b63");
    quad([-0.78, 1.62, 1.4], [0.78, 1.62, 1.4], [0.55, 1.3, -0.6], [-0.55, 1.3, -0.6], "#35637f");
    quad([-0.4, 1.66, 1.9], [0.05, 1.68, 1.9], [-0.15, 1.6, 0.9], [-0.55, 1.58, 0.9], "rgba(210,240,255,0.75)");
    // Gear legs and wheels when the wheels are down.
    if (plane.gearDown) {
      for (const side of [-1, 1]) {
        const top = P(side * 1.15, -0.7, 1.5);
        const wheel = P(side * 1.45, -2.05, 1.5);
        if (top && wheel) {
          ctx.strokeStyle = "#4a4f57";
          ctx.lineWidth = Math.max(2, 0.16 * wheel.scale);
          ctx.beginPath();
          ctx.moveTo(top.x, top.y);
          ctx.lineTo(wheel.x, wheel.y);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(wheel.x, wheel.y, Math.max(3, 0.42 * wheel.scale), Math.max(4, 0.55 * wheel.scale), 0, 0, Math.PI * 2);
          ctx.fillStyle = "#22252a";
          ctx.fill();
          ctx.beginPath();
          ctx.arc(wheel.x, wheel.y, Math.max(1.4, 0.18 * wheel.scale), 0, Math.PI * 2);
          ctx.fillStyle = "#c8ccd2";
          ctx.fill();
        }
      }
      const tailWheel = P(0, -0.85, -5.9);
      if (tailWheel) {
        ctx.beginPath();
        ctx.arc(tailWheel.x, tailWheel.y, Math.max(2, 0.3 * tailWheel.scale), 0, Math.PI * 2);
        ctx.fillStyle = "#22252a";
        ctx.fill();
      }
    }
    // Navigation lights: red port, green starboard, white strobe aft.
    const lights = [
      { at: P(-7.6, 1.05, 0.2), colour: "#ff4b3e" },
      { at: P(7.6, 1.05, 0.2), colour: "#3eff7a" },
    ];
    if (Math.sin(time * 6) > 0.72) lights.push({ at: P(0, 0.5, -6.7), colour: "#ffffff" });
    for (const light of lights) {
      if (!light.at) continue;
      const r = clamp(0.32 * light.at.scale, 2, 8);
      ctx.beginPath();
      ctx.arc(light.at.x, light.at.y, r * 2.6, 0, Math.PI * 2);
      ctx.fillStyle = light.colour + "33";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(light.at.x, light.at.y, r, 0, Math.PI * 2);
      ctx.fillStyle = light.colour;
      ctx.fill();
    }
    // Registration on the fin, readable in a chase shot.
    const reg = P(0, 1.55, -6.05);
    if (reg && reg.z < 90) {
      ctx.save();
      ctx.translate(reg.x, reg.y);
      ctx.rotate(-plane.roll * 0.9);
      ctx.font = `800 ${clamp(0.62 * reg.scale, 6, 22)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = "#fff7e8";
      ctx.fillText(plane.callsign ? plane.callsign.replace("EMBER ", "E-") : "K-9", 0, 0);
      ctx.restore();
    }
  }

  drawRain(time, intensity) {
    const ctx = this.ctx;
    ctx.strokeStyle = "rgba(210,228,240,0.4)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 150 * intensity; i += 1) {
      const x = hash2(i, Math.floor(time * 9), 1) * this.width;
      const y = hash2(i, Math.floor(time * 9), 2) * this.height;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 7, y + 26);
    }
    ctx.stroke();
  }

  drawBirds(time) {
    const ctx = this.ctx;
    ctx.strokeStyle = "rgba(30,42,56,0.75)";
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 7; i += 1) {
      const bx = this.camera.x - 500 + i * 90 + Math.sin(time * 0.24 + i) * 160;
      const by = 330 + Math.sin(time * 0.8 + i * 1.7) * 26;
      const bz = this.camera.z - 1500 - i * 130;
      const p = this.project({ x: bx, y: by, z: bz });
      if (!p || p.z > 4200) continue;
      const flap = Math.sin(time * 7 + i * 2.1) * 7 * p.scale;
      const wing = clamp(15 * p.scale, 3, 22);
      ctx.beginPath();
      ctx.moveTo(p.x - wing, p.y + flap);
      ctx.quadraticCurveTo(p.x - wing * 0.3, p.y - wing * 0.24, p.x, p.y);
      ctx.quadraticCurveTo(p.x + wing * 0.3, p.y - wing * 0.24, p.x + wing, p.y + flap);
      ctx.stroke();
    }
  }
}
