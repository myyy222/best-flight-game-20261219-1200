// Keyboard and mouse, folded into one controls object the flight model reads.
// Mouse steering is relative to the screen centre, like holding a stick.

import { clamp } from "./random.js";

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseActive = false;
    this.mouseDown = false;
    this.pressed = new Set(); // edge-triggered, cleared each frame by the game
    window.addEventListener("keydown", (event) => {
      const key = event.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
      if (!event.repeat) this.pressed.add(key);
      this.keys.add(key);
    });
    window.addEventListener("keyup", (event) => this.keys.delete(event.key.toLowerCase()));
    window.addEventListener("blur", () => this.keys.clear());
    canvas.addEventListener("pointermove", (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      this.mouseY = clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
      this.mouseActive = true;
    });
    canvas.addEventListener("pointerdown", () => {
      this.mouseDown = true;
      this.pressed.add("click");
    });
    window.addEventListener("pointerup", () => {
      this.mouseDown = false;
    });
    canvas.addEventListener("pointerleave", () => {
      this.mouseActive = false;
    });
  }

  down(...keys) {
    return keys.some((key) => this.keys.has(key));
  }

  wasPressed(key) {
    return this.pressed.has(key);
  }

  endFrame() {
    this.pressed.clear();
  }

  controls() {
    let pitch = 0;
    let roll = 0;
    let rudder = 0;
    let throttle = 0;
    if (this.down("arrowup")) pitch += 1; // up arrow climbs, arcade-style
    if (this.down("arrowdown")) pitch -= 1;
    if (this.down("arrowleft", "a")) roll -= 1;
    if (this.down("arrowright", "d")) roll += 1;
    if (this.down("q")) rudder -= 1;
    if (this.down("e")) rudder += 1;
    if (this.down("w", "shift")) throttle += 1;
    if (this.down("s", "control")) throttle -= 1;
    if (this.mouseActive && Math.abs(this.mouseX) > 0.08) roll += this.mouseX * 1.15;
    if (this.mouseActive && Math.abs(this.mouseY) > 0.1) pitch += -this.mouseY * 1.05;
    if (this.mouseDown) throttle += 0.8;
    return {
      pitch: clamp(pitch, -1, 1),
      roll: clamp(roll, -1, 1),
      rudder,
      throttle: clamp(throttle, -1, 1),
      brake: this.down("b", " "),
    };
  }
}
