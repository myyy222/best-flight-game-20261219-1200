// Ember Coast Patrol — game flow: title, briefing, flying, debrief.
// Owns the mission state, scoring, crates, particles and the camera, and
// hands each frame to the renderer and the instrument panel.

import { AIRCRAFT, AIRFIELD, MISSIONS, SCORE, WORLD } from "./config.js";
import { SoundDeck } from "./audio.js";
import { drawCockpit, drawHud } from "./hud.js";
import { Input } from "./input.js";
import { gradeLanding, newAircraft, stepFlight } from "./physics.js";
import { PALETTES, Renderer, basisFrom } from "./render.js";
import { angleWrap, clamp, distance2D } from "./random.js";
import { shotPose } from "./shots.js";
import { balloonPoses, boatPoses, carPoses, wingmanPoses } from "./traffic.js";
import { COAST_ROAD, groundHeightAt, terrainHeight } from "./world.js";

const canvas = document.getElementById("sky");
const panel = document.getElementById("panel");
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const sound = new SoundDeck();

const params = new URLSearchParams(location.search);
const shot = shotPose(params.get("shot") ?? "");

class Game {
  constructor() {
    this.screen = "title"; // title | briefing | flying | debrief | crashed
    this.missionIndex = 0;
    this.unlocked = Number(localStorage.getItem("ember-unlocked") ?? 1);
    this.best = JSON.parse(localStorage.getItem("ember-best") ?? "{}");
    this.time = 0;
    this.elapsed = 0;
    this.score = 0;
    this.paused = false;
    this.cameraMode = "chase"; // chase | cockpit | orbit
    this.paletteName = "golden";
    this.message = "";
    this.messageUntil = 0;
    this.crates = [];
    this.particles = [];
    this.trails = [];
    this.wingmen = [];
    this.boats = [];
    this.balloons = [];
    this.cargo = 0;
    this.ringIndex = 0;
    this.dropIndex = 0;
    this.objectiveIndex = 0;
    this.windNow = WORLD.windBase;
    this.warningAt = 0;
    this.debrief = null;
    this.plane = newAircraft(null);
    this.rings = [];
    this.loadMission(0, true);
    if (shot) this.applyShot(shot);
    else this.showTitle();
  }

  get mission() {
    return MISSIONS[this.missionIndex];
  }

  loadMission(index, parked = false) {
    this.missionIndex = clamp(index, 0, MISSIONS.length - 1);
    const mission = this.mission;
    this.rings = mission.rings.map((ring) => ({ ...ring }));
    this.ringIndex = 0;
    this.dropIndex = 0;
    this.objectiveIndex = mission.airborneStart ? 1 : 0;
    this.cargo = mission.cargo;
    this.crates = [];
    this.particles = [];
    this.trails = [];
    this.score = 0;
    this.elapsed = 0;
    this.debrief = null;
    this.plane = newAircraft(mission.airborneStart ?? null);
    this.plane.fuel = mission.fuel;
    this.paletteName = mission.storm
      ? "storm"
      : mission.night
        ? "night"
        : mission.dusk
          ? "dusk"
          : "golden";
    this.cameraMode = "chase";
    if (parked) {
      this.plane.x = 120;
      this.plane.z = 372;
      this.plane.heading = -0.5;
      this.plane.y = AIRFIELD.elevation + 2.2;
    }
  }

  applyShot(pose) {
    this.loadMission(pose.mission ?? 0, pose.screen === "title");
    this.paletteName = pose.palette ?? this.paletteName;
    this.cameraMode = pose.camera ?? "chase";
    if (pose.screen === "title") {
      this.screen = "title";
      this.showTitle();
      return;
    }
    this.screen = "flying";
    Object.assign(this.plane, pose.plane);
    this.plane.onGround = false;
    this.plane.airborneOnce = true;
    this.plane.verticalSpeed = pose.plane.pitch * pose.plane.speed;
    this.ringIndex = pose.ringIndex ?? 0;
    this.dropIndex = pose.dropIndex ?? 0;
    this.objectiveIndex = pose.objectiveIndex ?? 0;
    this.score = pose.score ?? 0;
    this.elapsed = pose.elapsed ?? 0;
    if (pose.cargo !== undefined) this.cargo = pose.cargo;
    if (pose.fallingCrate) this.crates.push({ ...pose.fallingCrate, landed: false });
    this.windNow = this.mission.wind;
    this.say(pose.message ?? "", 9999);
    this.time = pose.time ?? 42.5;
    if (pose.trails) this.seedTrails(pose.trails);
    panel.classList.remove("show");
  }

  say(message, seconds = 3.4) {
    this.message = message;
    this.messageUntil = this.time + seconds;
  }

  currentTarget() {
    if (this.ringIndex < this.rings.length) {
      const ring = this.rings[this.ringIndex];
      return { x: ring.x, z: ring.z, name: `RING ${this.ringIndex + 1}` };
    }
    const drops = this.mission.drops ?? [];
    if (this.dropIndex < drops.length) {
      const drop = drops[this.dropIndex];
      return { x: drop.x, z: drop.z, name: drop.name.toUpperCase() };
    }
    return { x: AIRFIELD.runwayX, z: AIRFIELD.runwayZ, name: "EMBER FIELD" };
  }

  showTitle() {
    this.screen = "title";
    const cards = MISSIONS.map((mission, i) => {
      const locked = i >= this.unlocked;
      const done = this.best[mission.id];
      return `<div class="mission ${locked ? "locked" : ""} ${done ? "done" : ""}">
        <b>${mission.title}</b>${done ? ` · best ${done.toLocaleString("en-US")}` : locked ? " · locked" : ""}
        <br>${mission.brief.split(".")[0]}.</div>`;
    }).join("");
    panel.innerHTML = `
      <h2>Ember Field · Est. 1962</h2>
      <h1>EMBER <em>COAST</em> PATROL</h1>
      <p>Fly the <b>Kestrel K-9</b> over one small, stubborn stretch of coast —
      thread the rings, drop the crates, answer the flare, and bring her home
      on the fuel you have.</p>
      <div class="missions">${cards}</div>
      <p class="keys"><b>1–8</b> choose a mission · <b>Enter</b> fly the next sortie<br>
      <b>W/S</b> throttle · <b>←→↑↓</b> / mouse fly · <b>A/D</b> bank · <b>Q/E</b> rudder ·
      <b>G</b> gear · <b>F</b> flaps · <b>X</b> drop · <b>C</b> camera</p>`;
    panel.classList.add("show");
  }

  showBriefing() {
    this.screen = "briefing";
    const mission = this.mission;
    panel.innerHTML = `
      <h2>Sortie briefing</h2>
      <h1 style="font-size:32px">${mission.title}</h1>
      <p>${mission.brief}</p>
      <p>Fuel <b>${mission.fuel}%</b> · Wind <b>${Math.round(mission.wind * 1.94)} kt from the west</b>
      ${mission.cargo ? `· Crates <b>${mission.cargo}</b>` : ""} · Par <b>${Math.floor(mission.timePar / 60)}:${String(mission.timePar % 60).padStart(2, "0")}</b></p>
      <p class="keys"><b>Enter</b> — start engines &nbsp;·&nbsp; <b>Esc</b> — back to the board</p>`;
    panel.classList.add("show");
  }

  startSortie() {
    this.loadMission(this.missionIndex);
    this.screen = "flying";
    this.paused = false;
    panel.classList.remove("show");
    sound.unlock();
    this.say(
      this.mission.airborneStart ? "STORM FRONT — GET HER HOME" : "CLEARED FOR TAKEOFF, EMBER 1",
      4,
    );
  }

  finishSortie(crashed, reason) {
    const plane = this.plane;
    const landing = gradeLanding(plane.lastTouchdown, plane.damage);
    let bonus = 0;
    if (!crashed) {
      bonus += landing.points;
      bonus += Math.round(plane.fuel) * SCORE.fuelBonusPerPercent;
      bonus += Math.max(0, this.mission.timePar - Math.floor(this.elapsed)) * SCORE.timeBonusPerSecond;
      bonus += this.mission.reward;
    }
    this.score += bonus;
    this.debrief = { crashed, reason, landing, bonus };
    this.screen = crashed ? "crashed" : "debrief";
    if (!crashed) {
      sound.fanfare();
      const id = this.mission.id;
      if (!this.best[id] || this.score > this.best[id]) this.best[id] = this.score;
      this.unlocked = Math.max(this.unlocked, Math.min(MISSIONS.length, this.missionIndex + 2));
      localStorage.setItem("ember-best", JSON.stringify(this.best));
      localStorage.setItem("ember-unlocked", String(this.unlocked));
    }
    panel.innerHTML = crashed
      ? `<h2>Sortie lost</h2>
         <div class="grade" style="color:#ff5a4e">✕</div>
         <p>${reason}</p>
         <p class="big">${this.score.toLocaleString("en-US")} pts</p>
         <p class="keys"><b>R</b> — fly it again &nbsp;·&nbsp; <b>Esc</b> — mission board</p>`
      : `<h2>Sortie complete · ${this.mission.title}</h2>
         <div class="grade">${landing.grade}</div>
         <p>Landing: ${landing.note}. Fuel remaining ${Math.round(plane.fuel)}%,
         airframe ${Math.round(100 - plane.damage)}%, time ${Math.floor(this.elapsed / 60)}:${String(Math.floor(this.elapsed % 60)).padStart(2, "0")}.</p>
         <p class="big">${this.score.toLocaleString("en-US")} pts</p>
         <p class="keys"><b>Enter</b> — next sortie &nbsp;·&nbsp; <b>R</b> — fly it again &nbsp;·&nbsp; <b>Esc</b> — mission board</p>`;
    panel.classList.add("show");
  }

  handleKeys() {
    if (input.wasPressed("m")) {
      sound.unlock();
      this.say(sound.toggleMute() ? "SOUND OFF" : "SOUND ON", 1.6);
    }
    if (this.screen === "title") {
      for (let i = 0; i < MISSIONS.length; i += 1) {
        if (input.wasPressed(String(i + 1)) && i < this.unlocked) {
          this.loadMission(i, true);
          this.showBriefing();
        }
      }
      if (input.wasPressed("enter") || input.wasPressed("click")) {
        const next = Math.min(this.unlocked - 1, MISSIONS.length - 1);
        this.loadMission(next, true);
        this.showBriefing();
      }
      return;
    }
    if (this.screen === "briefing") {
      if (input.wasPressed("enter") || input.wasPressed("click")) this.startSortie();
      if (input.wasPressed("escape")) {
        this.loadMission(this.missionIndex, true);
        this.showTitle();
      }
      return;
    }
    if (this.screen === "debrief" || this.screen === "crashed") {
      if (input.wasPressed("r")) this.startSortie();
      if (input.wasPressed("enter") && this.screen === "debrief") {
        this.loadMission(Math.min(this.missionIndex + 1, MISSIONS.length - 1), true);
        this.showBriefing();
      }
      if (input.wasPressed("escape")) {
        this.loadMission(this.missionIndex, true);
        this.showTitle();
      }
      return;
    }
    // Flying.
    if (input.wasPressed("p")) this.paused = !this.paused;
    if (input.wasPressed("c")) {
      this.cameraMode = this.cameraMode === "chase" ? "cockpit" : this.cameraMode === "cockpit" ? "orbit" : "chase";
      this.say(`CAMERA — ${this.cameraMode.toUpperCase()}`, 1.6);
    }
    if (input.wasPressed("g")) {
      this.plane.gearDown = !this.plane.gearDown;
      this.say(this.plane.gearDown ? "GEAR DOWN — THREE GREENS" : "GEAR UP", 2);
      sound.gearClunk(this.plane.gearDown);
    }
    if (input.wasPressed("f")) {
      this.plane.flaps = (this.plane.flaps + 1) % 3;
      this.say(`FLAPS ${this.plane.flaps}`, 1.6);
      sound.tone(420, 0.14, "triangle", 0.07);
    }
    if (input.wasPressed("x")) this.dropCrate();
    if (input.wasPressed("r")) this.startSortie();
    if (input.wasPressed("escape")) {
      this.loadMission(this.missionIndex, true);
      this.showTitle();
    }
  }

  dropCrate() {
    const plane = this.plane;
    if (this.cargo <= 0) {
      this.say("NO CRATES ABOARD", 1.8);
      return;
    }
    if (plane.onGround) {
      this.say("AIRBORNE FIRST, EMBER 1", 1.8);
      return;
    }
    this.cargo -= 1;
    const basis = basisFrom(plane.heading, plane.pitch, plane.roll);
    this.crates.push({
      x: plane.x,
      y: plane.y - 2,
      z: plane.z,
      vx: basis.f.x * plane.speed * 0.92,
      vy: plane.verticalSpeed - 2,
      vz: basis.f.z * plane.speed * 0.92,
      landed: false,
    });
    this.say("CRATE AWAY", 2.2);
    sound.dropWhistle();
  }

  updateCrates(dt) {
    for (const crate of this.crates) {
      if (crate.landed) continue;
      crate.vy = Math.max(crate.vy - 9.81 * dt * 0.55, -13); // parachute drag
      crate.vx += (this.windNow - crate.vx) * dt * 0.25;
      crate.x += crate.vx * dt;
      crate.y += crate.vy * dt;
      crate.z += crate.vz * dt;
      const ground = groundHeightAt(crate.x, crate.z);
      if (crate.y <= ground + 1.4) {
        crate.y = ground + 1.4;
        crate.landed = true;
        const drops = this.mission.drops ?? [];
        const drop = drops[this.dropIndex];
        if (drop) {
          const dist = distance2D(crate.x, crate.z, drop.x, drop.z);
          if (dist <= drop.radius) {
            const bullseye = dist <= drop.radius * 0.35;
            const points = SCORE.dropHit + (bullseye ? SCORE.dropBullseye : 0);
            this.score += points;
            this.say(`${drop.name.toUpperCase()} DELIVERED +${points}${bullseye ? " — BULLSEYE" : ""}`, 3.6);
            sound.chime(bullseye);
            this.dropIndex += 1;
            this.objectiveIndex = Math.min(this.mission.objectives.length - 1, this.objectiveIndex + 1);
          } else {
            this.say(`CRATE DOWN ${Math.round(dist)} m FROM ${drop.name.toUpperCase()}`, 3.6);
            sound.warning();
            if (this.cargo === 0) this.say("OUT OF CRATES — BRING HER HOME", 4);
          }
        }
      }
    }
  }

  checkRings(previous) {
    if (this.ringIndex >= this.rings.length) return;
    const ring = this.rings[this.ringIndex];
    const basis = basisFrom(ring.heading, 0, 0);
    const plane = this.plane;
    const before = (previous.x - ring.x) * basis.f.x + (previous.z - ring.z) * basis.f.z;
    const after = (plane.x - ring.x) * basis.f.x + (plane.z - ring.z) * basis.f.z;
    if (before === 0 || Math.sign(before) === Math.sign(after)) return;
    const t = Math.abs(before) / (Math.abs(before) + Math.abs(after));
    const crossX = previous.x + (plane.x - previous.x) * t;
    const crossY = previous.y + (plane.y - previous.y) * t;
    const crossZ = previous.z + (plane.z - previous.z) * t;
    const offCentre = Math.hypot(crossX - ring.x, crossY - ring.y, crossZ - ring.z);
    if (offCentre <= ring.radius) {
      const centred = offCentre <= ring.radius * 0.38;
      const points = SCORE.ring + (centred ? SCORE.ringCentred : 0);
      this.score += points;
      this.ringIndex += 1;
      this.say(
        this.ringIndex >= this.rings.length
          ? `ALL RINGS THREADED +${points} — COME HOME`
          : `RING ${this.ringIndex} THREADED +${points}${centred ? " — CENTRED" : ""}`,
        3.4,
      );
      sound.chime(centred);
      if (this.mission.id !== "rings") {
        this.objectiveIndex = Math.min(this.mission.objectives.length - 1, this.objectiveIndex + 1);
      } else if (this.ringIndex >= this.rings.length) {
        this.objectiveIndex = 2;
      }
    } else if (offCentre <= ring.radius * 1.7) {
      this.say("MISSED THE RING — COME AROUND", 2.8);
      sound.warning();
    }
  }

  // Wingtip ribbons: white vapour in a hard bank, ember smoke at the airshow.
  trailStyle() {
    return this.mission.id === "airshow"
      ? { colour: "rgba(255,122,77,1)", alpha: 0.42 }
      : { colour: "rgba(255,252,246,1)", alpha: 0.34 };
  }

  wingtip(right) {
    const plane = this.plane;
    const basis = basisFrom(plane.heading, plane.pitch, plane.roll);
    return {
      x: plane.x + basis.r.x * right + basis.u.x * 1.05 - basis.f.x * 0.4,
      y: plane.y + basis.r.y * right + basis.u.y * 1.05 - basis.f.y * 0.4,
      z: plane.z + basis.r.z * right + basis.u.z * 1.05 - basis.f.z * 0.4,
    };
  }

  seedTrails(length = 70) {
    // Lay a ribbon behind each wingtip along the turn the pose is flying,
    // so a frozen screenshot shows the same trails live flight would.
    const plane = this.plane;
    const style = this.trailStyle();
    this.trails = [-7.6, 7.6].map((right) => {
      const points = [];
      for (let i = length; i >= 0; i -= 1) {
        const back = i * plane.speed * 0.045;
        const turn = plane.roll * back * 0.012;
        const heading = plane.heading + turn;
        const basis = basisFrom(heading, plane.pitch, plane.roll);
        points.push({
          x: plane.x - Math.sin(heading) * back + basis.r.x * right,
          y: plane.y - Math.sin(plane.pitch) * back + basis.u.y * 1.05 + Math.sin(i * 0.35) * 0.4,
          z: plane.z + Math.cos(heading) * back + basis.r.z * right,
        });
      }
      return { points, ...style };
    });
  }

  updateTrails() {
    const plane = this.plane;
    const laying =
      this.screen === "flying" &&
      !plane.onGround &&
      (Math.abs(plane.roll) > 0.34 || this.mission.id === "airshow" || plane.y > 620);
    if (!laying) {
      for (const trail of this.trails) trail.points.shift();
      this.trails = this.trails.filter((trail) => trail.points.length > 2);
      return;
    }
    if (this.trails.length !== 2) {
      const style = this.trailStyle();
      this.trails = [-7.6, 7.6].map(() => ({ points: [], ...style }));
    }
    [-7.6, 7.6].forEach((right, i) => {
      this.trails[i].points.push(this.wingtip(right));
      if (this.trails[i].points.length > 90) this.trails[i].points.shift();
    });
  }

  spawnParticles(dt) {
    const plane = this.plane;
    if (this.screen !== "flying" || plane.onGround) return;
    const basis = basisFrom(plane.heading, plane.pitch, plane.roll);
    const emit = (right, colour, alpha, size, life) => {
      this.particles.push({
        x: plane.x + basis.r.x * right - basis.f.x * 5,
        y: plane.y + basis.r.y * right - basis.f.y * 5,
        z: plane.z + basis.r.z * right - basis.f.z * 5,
        vx: -basis.f.x * 6,
        vy: 0.6,
        vz: -basis.f.z * 6,
        life,
        alpha,
        size,
        colour,
      });
    };
    if (plane.damage > 38 && Math.random() < dt * 26) {
      emit(0, plane.damage > 70 ? "rgba(40,36,34,1)" : "rgba(120,116,112,1)", 0.4, 2.6, 1);
    }
    if (plane.y > 620 && plane.speed > 52 && Math.random() < dt * 30) {
      emit(-7.4, "rgba(255,252,246,1)", 0.32, 1.7, 1);
      emit(7.4, "rgba(255,252,246,1)", 0.32, 1.7, 1);
    }
    for (const particle of this.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.z += particle.vz * dt;
      particle.size += dt * 3.2;
      particle.life -= dt * 0.55;
    }
    this.particles = this.particles.filter((particle) => particle.life > 0).slice(-260);
  }

  update(dt) {
    this.handleKeys();
    if (shot) return; // frozen pose for the entry screenshots
    this.time += dt;
    if (this.screen !== "flying" || this.paused) {
      sound.update(this.plane, false);
      return;
    }
    this.elapsed += dt;
    const plane = this.plane;
    const previous = { x: plane.x, y: plane.y, z: plane.z };
    const wasOnGround = plane.onGround;
    const events = stepFlight(plane, input.controls(), dt, {
      wind: this.mission.wind,
      gust: this.mission.gust,
      time: this.time,
    });
    this.windNow = Math.abs(plane.windX);
    for (const event of events) {
      if (event === "liftoff" && wasOnGround) {
        this.score += SCORE.takeoff;
        this.objectiveIndex = Math.max(this.objectiveIndex, 1);
        this.say("AIRBORNE — GEAR UP WHEN READY", 3);
      }
      if (event === "touchdown") {
        sound.thump(plane.lastTouchdown.sink > AIRCRAFT.hardLandingSink);
        if (plane.lastTouchdown.onStrip && this.objectivesMet()) {
          this.finishSortie(false);
          return;
        }
        if (plane.lastTouchdown.onStrip) this.say("DOWN SAFE — OBJECTIVES REMAIN, OR R TO RESTART", 3.6);
      }
      if (event === "hard-landing") this.say("HARD ARRIVAL — AIRFRAME HURT", 3);
      if (event === "belly-landing") this.say("BELLY LANDING — THAT WILL COST", 3.4);
      if (event === "rough-ground") this.say("ROUGH GROUND — MIND THE GEAR", 3);
      if (event === "fuel-empty") this.say("TANKS DRY — GLIDE HER HOME", 4);
      if (event === "crash") {
        this.finishSortie(true, "The Kestrel came down too hard and the coast kept her. The crew walked away; the aeroplane did not.");
        return;
      }
    }
    if (plane.damage >= 100) {
      this.finishSortie(true, "Too much bent metal. Ember 1 is down and the sortie is over.");
      return;
    }
    if (plane.stalled && this.time > this.warningAt) {
      this.warningAt = this.time + 1.4;
      sound.warning();
      this.say("STALL — NOSE DOWN, POWER UP", 1.5);
    }
    this.checkRings(previous);
    this.updateCrates(dt);
    this.spawnParticles(dt);
    this.updateTrails();
    sound.update(plane, true);
    // Ditching in the sea ends the sortie kindly but firmly.
    if (!plane.onGround && plane.y <= 3 && plane.x < WORLD.coastX) {
      this.finishSortie(true, "A textbook ditching in the Ember Sea. The fishing fleet has you; the Kestrel is a reef now.");
    }
  }

  objectivesMet() {
    if (this.ringIndex < this.rings.length) return false;
    const drops = this.mission.drops ?? [];
    if (this.dropIndex < drops.length) return false;
    return true;
  }

  cameraFor() {
    const plane = this.plane;
    if (this.screen === "title" || this.screen === "briefing" || this.cameraMode === "orbit") {
      const angle = this.time * 0.07 + 2.4;
      const focus = this.screen === "flying" ? plane : { x: 120, y: AIRFIELD.elevation + 3, z: 372 };
      const radius = this.screen === "flying" ? 34 : 46;
      return {
        x: focus.x + Math.sin(angle) * radius,
        y: focus.y + 11,
        z: focus.z + Math.cos(angle) * radius,
        heading: Math.atan2(focus.x - (focus.x + Math.sin(angle) * radius), -((focus.z) - (focus.z + Math.cos(angle) * radius))),
        pitch: -0.16,
        roll: 0,
      };
    }
    if (this.cameraMode === "cockpit") {
      const basis = basisFrom(plane.heading, plane.pitch, plane.roll);
      return {
        x: plane.x + basis.f.x * 2.4 + basis.u.x * 1.55,
        y: plane.y + basis.f.y * 2.4 + basis.u.y * 1.55,
        z: plane.z + basis.f.z * 2.4 + basis.u.z * 1.55,
        heading: plane.heading,
        pitch: plane.pitch - 0.035,
        roll: plane.roll,
      };
    }
    // Chase: behind, above and a touch to starboard, so the Kestrel shows
    // her flank and the world swings gently as she banks.
    const back = 20 + plane.speed * 0.065;
    const basis = basisFrom(plane.heading, plane.pitch * 0.55, 0);
    return {
      x: plane.x - basis.f.x * back + basis.r.x * 5.2,
      y: plane.y - basis.f.y * back + 6.4,
      z: plane.z - basis.f.z * back + basis.r.z * 5.2,
      heading: plane.heading - 0.1,
      pitch: plane.pitch * 0.72 - 0.05,
      roll: plane.roll * 0.55,
    };
  }

  draw() {
    const palette = PALETTES[this.paletteName];
    const plane = this.plane;
    const dark = this.paletteName === "dusk" || this.paletteName === "night";
    // Living traffic, recomputed from the clock each frame.
    this.wingmen = this.screen === "flying" ? wingmanPoses(plane, this.time) : [];
    this.boats = boatPoses(this.time);
    this.balloons = balloonPoses(this.time);
    renderer.setCamera(this.cameraFor());
    renderer.drawSky(palette, this.time);
    renderer.drawClouds(palette, this.time, this.mission.wind);
    renderer.drawTerrain(palette, plane);
    renderer.drawWater(palette, this.time);
    renderer.drawCloudShadows(this.time, this.mission.wind);
    renderer.drawRoadsRiverAndBridge(palette, dark);
    renderer.drawRunway(this.time, dark);
    renderer.drawScenery(palette, plane, dark);
    renderer.drawTurbines(this.time);
    renderer.drawBoats(this.boats, this.time);
    renderer.drawBalloons(this.balloons);
    renderer.drawCars(carPoses(COAST_ROAD, this.time), dark);
    (this.mission.drops ?? []).forEach((drop, i) => {
      renderer.drawDropTarget(drop, i < this.dropIndex ? "done" : i === this.dropIndex ? "next" : "waiting", this.time);
    });
    this.rings.forEach((ring, i) => {
      renderer.drawRing(ring, i < this.ringIndex ? "done" : i === this.ringIndex ? "next" : "waiting", this.time);
    });
    renderer.drawCrates(this.crates);
    renderer.drawTrails(this.trails);
    renderer.drawParticles(this.particles);
    renderer.drawBirds(this.time);
    if (this.cameraMode !== "cockpit" || this.screen !== "flying") {
      // Wingmen first, far one before near, then the Kestrel herself.
      const ordered = [...this.wingmen].sort(
        (a, b) =>
          Math.hypot(b.x - plane.x, b.z - plane.z) - Math.hypot(a.x - plane.x, a.z - plane.z),
      );
      for (const wingman of ordered) renderer.drawAircraft(wingman, this.time);
      renderer.drawAircraft(plane, this.time);
    }
    if (this.mission.storm && this.screen === "flying") renderer.drawRain(this.time, 1);
    if (this.screen === "flying" || this.screen === "debrief" || this.screen === "crashed") {
      if (this.cameraMode === "cockpit" && this.screen === "flying") drawCockpit(renderer.ctx, plane, this);
      drawHud(renderer.ctx, plane, this);
    }
    void terrainHeight;
    void angleWrap;
  }
}

const game = new Game();
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  game.update(dt);
  game.draw();
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.addEventListener("pointerdown", () => sound.unlock(), { once: true });
window.addEventListener("keydown", () => sound.unlock(), { once: true });
