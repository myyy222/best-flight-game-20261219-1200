// The Kestrel's flight model: arcade-honest. Throttle, drag, lift and gravity
// argue every frame; stall, gear, flaps, fuel and damage all have teeth.

import { AIRCRAFT, AIRFIELD } from "./config.js";
import { angleWrap, clamp } from "./random.js";
import { groundHeightAt, isOnRunway } from "./world.js";

export function newAircraft(start) {
  const plane = {
    x: 0,
    y: AIRFIELD.elevation + 2.2,
    z: AIRFIELD.thresholdZ - 60,
    heading: 0, // north, down the strip
    pitch: 0,
    roll: 0,
    speed: 0,
    verticalSpeed: 0,
    throttle: 0,
    gearDown: true,
    flaps: 0, // 0, 1, 2
    fuel: 100,
    damage: 0, // 0..100
    onGround: true,
    airborneOnce: false,
    stalled: false,
    propAngle: 0,
    gForce: 1,
    windX: 0,
    windZ: 0,
    lastTouchdown: null,
  };
  if (start) {
    plane.x = start.x;
    plane.y = start.y;
    plane.z = start.z;
    plane.heading = start.heading;
    plane.speed = start.speed;
    plane.throttle = 0.72;
    plane.gearDown = false;
    plane.onGround = false;
    plane.airborneOnce = true;
  }
  return plane;
}

export function forwardVector(plane) {
  const cp = Math.cos(plane.pitch);
  return {
    x: Math.sin(plane.heading) * cp,
    y: Math.sin(plane.pitch),
    z: -Math.cos(plane.heading) * cp,
  };
}

export function stallSpeedNow(plane) {
  const base = plane.flaps > 0 ? AIRCRAFT.flapStallSpeed : AIRCRAFT.stallSpeed;
  const bankLoad = 1 / Math.max(0.35, Math.cos(plane.roll));
  return base * Math.sqrt(bankLoad) * (1 + plane.damage / 400);
}

export function stepFlight(plane, controls, dt, weather) {
  const events = [];
  const ac = AIRCRAFT;

  // --- Controls answer at every speed, but authority grows with airflow.
  plane.throttle = clamp(plane.throttle + controls.throttle * ac.maxThrottleRate * dt, 0, 1);
  const authority = clamp(plane.speed / 46, 0.18, 1);
  const targetRoll = controls.roll * ac.maxBank;
  plane.roll += clamp(targetRoll - plane.roll, -ac.rollRate * dt, ac.rollRate * dt);
  if (!plane.onGround) {
    plane.pitch = clamp(plane.pitch + controls.pitch * ac.pitchRate * authority * dt, -ac.maxPitch, ac.maxPitch);
    if (Math.abs(controls.pitch) < 0.05) plane.pitch *= Math.pow(0.55, dt); // gentle self-level
  } else {
    // On the strip the nose stays down until rotation speed, then it lifts.
    const canRotate = plane.speed > ac.rotateSpeed * 0.82;
    plane.pitch = canRotate
      ? clamp(plane.pitch + controls.pitch * ac.pitchRate * 0.7 * dt, -0.05, 0.34)
      : Math.max(0, plane.pitch - dt * 0.4);
  }
  const turnAuthority = clamp(plane.speed / 55, 0, 1);
  if (!plane.onGround) {
    plane.heading = angleWrap(
      plane.heading + Math.sin(plane.roll) * ac.turnRate * turnAuthority * dt + controls.rudder * 0.22 * dt,
    );
  } else if (plane.speed > 2) {
    plane.heading = angleWrap(plane.heading + controls.rudder * 0.35 * dt * clamp(plane.speed / 18, 0, 1));
  }
  plane.gForce = 1 / Math.max(0.3, Math.cos(plane.roll)) + Math.abs(controls.pitch) * 0.6;

  // --- Energy: engine against drag, gravity along the flight path.
  const engine = plane.fuel > 0 ? plane.throttle * ac.engineAccel * (1 - plane.damage / 260) : 0;
  let dragCoef = ac.dragBase;
  if (plane.gearDown) dragCoef += ac.dragGear;
  dragCoef += plane.flaps * ac.dragFlaps;
  dragCoef += Math.abs(plane.roll) * 0.00035;
  const drag = dragCoef * plane.speed * plane.speed;
  const gravityAlongPath = -9.81 * Math.sin(plane.pitch) * (plane.onGround ? 0 : 1);
  let accel = engine - drag + gravityAlongPath;
  if (plane.onGround) {
    accel -= controls.brake ? 7.5 : 0.55; // rolling resistance, then brakes
    if (plane.speed <= 0.05 && engine < 1.2) accel = Math.min(accel, 0);
  }
  plane.speed = clamp(plane.speed + accel * dt, 0, ac.maxSpeed + 30);

  // --- Fuel burns whether you are clever or not.
  if (plane.fuel > 0) {
    const burn = ac.fuelBurnIdle + plane.throttle * plane.throttle * ac.fuelBurnFull;
    plane.fuel = Math.max(0, plane.fuel - burn * dt);
    if (plane.fuel === 0) events.push("fuel-empty");
  }

  // --- Lift, stall and the vertical story.
  const stall = stallSpeedNow(plane);
  plane.stalled = !plane.onGround && plane.speed < stall;
  const fwd = forwardVector(plane);
  let climb = fwd.y * plane.speed;
  if (!plane.onGround) {
    const liftRatio = clamp(plane.speed / (stall * 1.55), 0, 1);
    climb -= (1 - liftRatio) * 11; // sinking toward the stall
    if (plane.stalled) {
      climb -= 7;
      plane.pitch = Math.max(-0.45, plane.pitch - dt * 0.55); // nose drops, as it should
      events.push("stall");
    }
    climb += plane.flaps * 0.7 * liftRatio;
  }
  plane.verticalSpeed = plane.onGround ? 0 : climb;

  // --- Weather pushes the aeroplane around.
  const gust = Math.sin(weather.time * 0.9 + plane.x * 0.001) * weather.gust;
  plane.windX = weather.wind + gust;
  plane.windZ = Math.cos(weather.time * 0.63) * weather.gust * 0.6;
  const windEffect = plane.onGround ? 0.12 : 1;

  plane.x += (fwd.x * plane.speed + plane.windX * windEffect) * dt;
  plane.z += (fwd.z * plane.speed + plane.windZ * windEffect) * dt;
  plane.y += plane.verticalSpeed * dt;
  plane.propAngle += dt * (6 + plane.throttle * 46 + plane.speed * 0.12);

  // --- The ground always collects its debt.
  const ground = groundHeightAt(plane.x, plane.z);
  const gearHeight = plane.gearDown ? 2.2 : 1.1;
  if (plane.y <= ground + gearHeight) {
    const sink = -plane.verticalSpeed;
    const wasAirborne = !plane.onGround;
    plane.y = ground + gearHeight;
    if (wasAirborne && plane.airborneOnce) {
      const onStrip = isOnRunway(plane.x, plane.z, 4);
      const aligned = Math.abs(angleWrap(plane.heading)) < 0.32 || Math.abs(angleWrap(plane.heading - Math.PI)) < 0.32;
      plane.lastTouchdown = { sink, speed: plane.speed, onStrip, aligned, gearDown: plane.gearDown };
      events.push("touchdown");
      if (!plane.gearDown) {
        plane.damage = Math.min(100, plane.damage + 34);
        events.push("belly-landing");
      }
      if (sink > ac.crashSink || Math.abs(plane.roll) > 0.85) {
        plane.damage = 100;
        events.push("crash");
      } else if (sink > ac.hardLandingSink) {
        plane.damage = Math.min(100, plane.damage + 18 + (sink - ac.hardLandingSink) * 6);
        events.push("hard-landing");
      } else if (!onStrip && plane.speed > 26) {
        plane.damage = Math.min(100, plane.damage + 12);
        events.push("rough-ground");
      }
    }
    plane.onGround = true;
    plane.verticalSpeed = 0;
    if (plane.speed < 9) plane.roll *= Math.pow(0.2, dt);
    if (controls.pitch <= 0) plane.pitch = Math.max(0, plane.pitch - dt * 0.8);
  } else if (plane.y > ground + gearHeight + 1.5) {
    if (plane.onGround && plane.speed > ac.rotateSpeed * 0.8) events.push("liftoff");
    plane.onGround = false;
    plane.airborneOnce = true;
  }
  if (plane.onGround && plane.speed > ac.rotateSpeed && plane.pitch > 0.1) {
    plane.onGround = false;
    plane.airborneOnce = true;
    plane.y += 1.2;
    events.push("liftoff");
  }

  // Overspeeding the gear or flaps bends things.
  if (plane.gearDown && plane.speed > ac.gearSafeSpeed + 14) {
    plane.damage = Math.min(100, plane.damage + dt * 2.2);
    events.push("gear-overspeed");
  }
  if (plane.flaps > 0 && plane.speed > ac.flapSafeSpeed + 16) {
    plane.damage = Math.min(100, plane.damage + dt * 2.6);
    events.push("flap-overspeed");
  }
  return events;
}

export function gradeLanding(touchdown, damage) {
  if (!touchdown) return { grade: "—", points: 0, note: "No touchdown recorded." };
  let points = 500;
  const notes = [];
  if (touchdown.sink < 1.2) {
    points += 300;
    notes.push("greased it on");
  } else if (touchdown.sink < 2.6) {
    points += 170;
    notes.push("a tidy arrival");
  } else if (touchdown.sink < 4.6) {
    points += 40;
    notes.push("firm, but honest");
  } else {
    points -= 220;
    notes.push("the gear will remember that");
  }
  if (!touchdown.onStrip) {
    points -= 260;
    notes.push("off the strip");
  }
  if (!touchdown.aligned) {
    points -= 140;
    notes.push("crossed up at touchdown");
  }
  if (!touchdown.gearDown) {
    points -= 320;
    notes.push("wheels were still in the wells");
  }
  points -= Math.round(damage * 2);
  const grade = points >= 760 ? "S" : points >= 620 ? "A" : points >= 460 ? "B" : points >= 280 ? "C" : "D";
  return { grade, points: Math.max(0, points), note: notes.join(" · ") };
}
