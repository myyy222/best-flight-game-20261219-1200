// Deterministic screenshot poses: ?shot=cover|cockpit|coast|title freezes the
// game in a composed moment so the entry's screenshots are real renders of
// this exact code, reproducible by anyone who opens the page.

export function shotPose(name) {
  switch (name) {
    case "cover":
      // Golden-hour chase shot: banked over the valley, amber ring ahead,
      // Ember Field's strip below the left wing, town and coast beyond.
      return {
        mission: 1,
        camera: "chase",
        palette: "golden",
        plane: {
          x: -415, y: 296, z: -1620, heading: -0.34, pitch: 0.04, roll: -0.36,
          speed: 64, throttle: 0.78, gearDown: false, flaps: 0, fuel: 86, damage: 0,
        },
        ringIndex: 1,
        objectiveIndex: 1,
        score: 1150,
        elapsed: 96,
        message: "RING 2 — THREAD IT CENTRED",
      };
    case "cockpit":
      // Final approach from the left seat: strip ahead, PAPI-bright threshold,
      // gear and flaps down, every gauge lit.
      return {
        mission: 0,
        camera: "cockpit",
        palette: "day",
        plane: {
          x: 14, y: 128, z: 1480, heading: 0.03, pitch: -0.09, roll: 0.05,
          speed: 39, throttle: 0.34, gearDown: true, flaps: 2, fuel: 64, damage: 0,
        },
        ringIndex: 2,
        objectiveIndex: 3,
        score: 900,
        elapsed: 214,
        message: "FINAL — GEAR DOWN, THREE GREENS",
      };
    case "coast":
      // Low over Port Sable with a crate away and the drop target lit below.
      return {
        mission: 2,
        camera: "chase",
        palette: "day",
        plane: {
          x: -980, y: 235, z: -2180, heading: -0.72, pitch: -0.03, roll: 0.3,
          speed: 58, throttle: 0.66, gearDown: false, flaps: 0, fuel: 78, damage: 6,
        },
        ringIndex: 0,
        dropIndex: 0,
        objectiveIndex: 1,
        score: 640,
        elapsed: 168,
        cargo: 2,
        message: "CRATE AWAY — PORT SABLE",
        fallingCrate: { x: -1085, y: 168, z: -2330, vx: -18, vy: -9, vz: -22 },
      };
    case "dusk":
      // Last light over the beacon headland, rescue ring burning amber.
      return {
        mission: 3,
        camera: "chase",
        palette: "dusk",
        plane: {
          x: 1860, y: 205, z: 1040, heading: 2.08, pitch: -0.04, roll: 0.3,
          speed: 61, throttle: 0.82, gearDown: false, flaps: 0, fuel: 41, damage: 12,
        },
        ringIndex: 0,
        objectiveIndex: 1,
        score: 1520,
        elapsed: 301,
        message: "FLARE SIGHTED — MAKE THE PASS",
      };
    case "title":
      return { mission: 0, camera: "orbit", palette: "golden", screen: "title" };
    default:
      return null;
  }
}
