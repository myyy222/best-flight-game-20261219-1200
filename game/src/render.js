// Software-3D renderer on a 2D canvas: heightfield terrain, sea and lake,
// runway, town, rings and the Kestrel herself, all projected by hand.
// No library, no assets — every pixel is drawn from the world model.

import { AIRFIELD, VIEW, WORLD } from "./config.js";
import { clamp, hash2, lerp } from "./random.js";
import { BUILDINGS, CLOUDS, FARM_BUILDINGS, FIELD_LIGHTS, TREES, biomeColour, terrainHeight } from "./world.js";

export const PALETTES = {
  day: {
    skyTop: "#2e6fb7", skyMid: "#7db8dd", horizon: "#f6d9a8", fog: [214, 220, 205],
    sun: "#fff3c4", sunDir: { x: -0.55, y: 0.62, z: -0.45 }, ambient: 0.62, sea: "#1d6f8e",
  },
  golden: {
    skyTop: "#33549e", skyMid: "#7d9fd0", horizon: "#ffc98a", fog: [232, 205, 168],
    sun: "#ffe9b0", sunDir: { x: -0.78, y: 0.34, z: -0.38 }, ambient: 0.55, sea: "#256d8c",
  },
  dusk: {
    skyTop: "#2b2a5e", skyMid: "#8a5a8e", horizon: "#ff9e64", fog: [198, 150, 140],
    sun: "#ffd9a0", sunDir: { x: -0.9, y: 0.13, z: -0.25 }, ambient: 0.42, sea: "#274b74",
  },
  storm: {
    skyTop: "#3c4a5a", skyMid: "#6d7f8f", horizon: "#b9c2bd", fog: [168, 178, 176],
    sun: "#e8ece4", sunDir: { x: -0.4, y: 0.55, z: -0.4 }, ambient: 0.5, sea: "#2c5a6e",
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
      const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 260);
      glow.addColorStop(0, "rgba(255,244,200,0.95)");
      glow.addColorStop(0.18, "rgba(255,214,140,0.55)");
      glow.addColorStop(1, "rgba(255,200,120,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(sun.x - 270, sun.y - 270, 540, 540);
      ctx.beginPath();
      ctx.arc(sun.x, sun.y, 30, 0, Math.PI * 2);
      ctx.fillStyle = palette.sun;
      ctx.fill();
    }
    void time;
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
      ctx.fillStyle = `rgba(${Math.round(lerp(255, palette.fog[0], fogT))},${Math.round(lerp(250, palette.fog[1], fogT))},${Math.round(lerp(246, palette.fog[2], fogT))},0.66)`;
      for (let i = 0; i < cloud.puffs; i += 1) {
        const jitter = hash2(cloud.seed, i, 3) - 0.5;
        const jitterY = hash2(cloud.seed, i, 9) - 0.5;
        const rx = base * (0.55 + hash2(cloud.seed, i, 5) * 0.6);
        ctx.beginPath();
        ctx.ellipse(p.x + jitter * base * 1.5, p.y + jitterY * base * 0.34, rx, rx * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(120,130,160,0.18)";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + base * 0.16, base * 0.95, base * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawTerrain(palette, focus) {
    const step = 115;
    const extent = 3450;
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
        tris.push({ projected, depth, fill: this.fogColour(rgb, depth, palette) });
      }
    }
    tris.sort((a, b) => b.depth - a.depth);
    for (const tri of tris) this.polygon(tri.projected, tri.fill, tri.fill, 1.1);
  }

  drawWater(palette, time) {
    const ctx = this.ctx;
    // The Ember Sea: one vast sheet west of the coast, with sun glitter.
    const seaY = WORLD.seaLevel + 0.4;
    const sea = [
      { x: WORLD.coastX + 500, y: seaY, z: this.camera.z - 9000 },
      { x: WORLD.coastX - 14000, y: seaY, z: this.camera.z - 9000 },
      { x: WORLD.coastX - 14000, y: seaY, z: this.camera.z + 9000 },
      { x: WORLD.coastX + 500, y: seaY, z: this.camera.z + 9000 },
    ];
    ctx.save();
    ctx.globalAlpha = 0.94;
    this.worldPolygon(sea, palette.sea);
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
    // Glitter flecks on both waters.
    ctx.fillStyle = "rgba(255,240,200,0.5)";
    for (let i = 0; i < 46; i += 1) {
      const gx = WORLD.coastX - 200 - hash2(i, 4, 2) * 5200;
      const gz = this.camera.z - 4200 + hash2(i, 8, 2) * 8400 + Math.sin(time * 0.7 + i) * 30;
      const p = this.project({ x: gx, y: seaY + 0.6, z: gz });
      if (p && p.z < 7000) ctx.fillRect(p.x, p.y, Math.max(1.5, 26 * p.scale), 1.6);
    }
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
    const walls = building.barn
      ? [168, 74, 52]
      : building.silo
        ? [196, 198, 200]
        : [196 + tone * 40, 178 + tone * 30, 156 + tone * 26];
    const roof = building.barn ? [96, 58, 48] : [112 + tone * 30, 84 + tone * 22, 70];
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
    if (dusk && drawn.length) {
      // Lit windows: a warm sprinkle on the town at last light.
      const centre = this.project({ x, y: y + height * 0.55, z });
      if (centre && centre.z < 3200) {
        this.ctx.fillStyle = "rgba(255,196,96,0.9)";
        const n = 3 + Math.floor(tone * 5);
        for (let i = 0; i < n; i += 1) {
          const wx = centre.x + (hash2(Math.round(x), i, 4) - 0.5) * w * centre.scale * 0.8;
          const wy = centre.y + (hash2(Math.round(z), i, 6) - 0.5) * height * centre.scale * 0.7;
          this.ctx.fillRect(wx, wy, Math.max(1.4, 2.4 * centre.scale), Math.max(1.4, 3 * centre.scale));
        }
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
    const buildings = [...BUILDINGS, ...FARM_BUILDINGS, ...hangars]
      .map((b) => ({ b, d: Math.hypot(b.x - focus.x, b.z - focus.z) }))
      .filter((entry) => entry.d < 5600)
      .sort((a, b) => b.d - a.d);
    for (const { b } of buildings) this.drawBox(b, palette, dusk);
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
    // Pine trees as layered cones, far ones first.
    const trees = TREES.map((tree) => ({ tree, d: Math.hypot(tree.x - focus.x, tree.z - focus.z) }))
      .filter((entry) => entry.d < 3400)
      .sort((a, b) => b.d - a.d);
    for (const { tree } of trees) {
      const base = this.project({ x: tree.x, y: tree.y, z: tree.z });
      const top = this.project({ x: tree.x, y: tree.y + 17 * tree.scale, z: tree.z });
      if (!base || !top) continue;
      const half = Math.max(1.2, 6.4 * tree.scale * base.scale);
      const green = tree.hue > 0.7 ? "#3f7a3c" : tree.hue > 0.35 ? "#2e6338" : "#27543a";
      ctx.fillStyle = this.fogColour([70, 52, 38], base.z, palette);
      ctx.fillRect(base.x - half * 0.12, top.y + (base.y - top.y) * 0.78, half * 0.24, (base.y - top.y) * 0.22);
      ctx.fillStyle = this.fogColour(
        green === "#3f7a3c" ? [63, 122, 60] : green === "#2e6338" ? [46, 99, 56] : [39, 84, 58],
        base.z,
        palette,
      );
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(base.x + half, base.y);
      ctx.lineTo(base.x - half, base.y);
      ctx.closePath();
      ctx.fill();
      const midY = top.y + (base.y - top.y) * 0.45;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y + (base.y - top.y) * 0.22);
      ctx.lineTo(base.x + half * 0.72, midY + (base.y - top.y) * 0.3);
      ctx.lineTo(base.x - half * 0.72, midY + (base.y - top.y) * 0.3);
      ctx.closePath();
      ctx.fill();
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
    const cream = "#f3ead8";
    const creamShade = "#d8cbb2";
    const ember = "#e85d26";
    const emberDark = "#b53f16";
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
      ctx.fillText("K-9", 0, 0);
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
