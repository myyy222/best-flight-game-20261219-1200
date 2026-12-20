// Deterministic screenshot poses: ?shot=cover|cockpit|coast|dusk|title
// freezes the game in a composed moment so the entry's screenshots are real
// renders of this exact code, reproducible by anyone who opens the page.
// Wingmen, boats, balloons, cars and wingtip trails are all pure functions
// of the pose and its clock, so the same sky appears every time.

export function shotPose(name) {
  switch (name) {
    case "cover":
      // Golden-hour chase shot: banked in formation over the Ember Sea,
      // sun glitter below, the lighthouse ring ahead and Port Sable beyond,
      // wingtip vapour streaming off both tips.
      return {
        mission: 5,
        camera: "chase",
        palette: "golden",
        time: 42.5,
        trails: 50,
        plane: {
          x: -2020, y: 232, z: -1420, heading: -0.24, pitch: 0.03, roll: -0.38,
          speed: 66, throttle: 0.8, gearDown: false, flaps: 0, fuel: 86, damage: 0,
        },
        ringIndex: 1,
        objectiveIndex: 2,
        score: 1150,
        elapsed: 96,
        message: "CHANNEL RING — FERRY LANE CLEAR",
      };
    case "cockpit":
      // Final approach at dusk from the left seat: strip ahead under its
      // lamps, gear and flaps down, every gauge lit warm.
      return {
        mission: 0,
        camera: "cockpit",
        palette: "dusk",
        time: 63.25,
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
      // Low over Port Sable harbour with a crate away under its parachute:
      // cranes, container rows, fishing boats and the drop target lit below.
      return {
        mission: 2,
        camera: "chase",
        palette: "day",
        time: 118.75,
        trails: 38,
        plane: {
          x: -800, y: 245, z: -1920, heading: -0.74, pitch: -0.03, roll: 0.34,
          speed: 58, throttle: 0.66, gearDown: false, flaps: 0, fuel: 78, damage: 6,
        },
        ringIndex: 0,
        dropIndex: 0,
        objectiveIndex: 1,
        score: 640,
        elapsed: 168,
        cargo: 2,
        message: "CRATE AWAY — PORT SABLE",
        fallingCrate: { x: -1060, y: 172, z: -2280, vx: -18, vy: -9, vz: -22 },
      };
    case "dusk":
      // Last light over the beacon headland, rescue ring burning amber,
      // town windows and the lighthouse beam coming on behind.
      return {
        mission: 3,
        camera: "chase",
        palette: "dusk",
        time: 205.5,
        trails: 46,
        plane: {
          x: 1860, y: 205, z: 1040, heading: 2.08, pitch: -0.04, roll: 0.36,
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
