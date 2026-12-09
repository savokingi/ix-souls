import { lerp, smooth } from "./math.js";

export const WAKE_DURATION = 3.6;
export const HOME_DURATION = 4.2;

export function wakePose(t) {
  return {
    sleep: 1 - smooth(0.4, 1.35, t),
    stretch: Math.sin(Math.PI * smooth(1.0, 2.25, t)) * 0.85,
    walk: 80 * smooth(2.1, WAKE_DURATION, t),
    camera: smooth(0.85, WAKE_DURATION, t),
    zoom: lerp(1.9, 1, smooth(0.85, WAKE_DURATION, t)),
  };
}

// Position is a complete approach, take-off, landing, then passage through the window.
export function homePose(t, startX, home) {
  const entryDirection = startX > home.x ? -1 : 1,
    approach = home.x - entryDirection * 46;
  let x = lerp(startX, approach, smooth(0, 0.95, t)),
    y = home.y;
  let motion = "ground",
    depth = 0,
    opacity = 1,
    anticipation = 0;
  if (t > 0.95 && t < 1.4)
    anticipation = Math.sin(Math.PI * smooth(0.95, 1.4, t)) * 0.3;
  if (t >= 1.4 && t < 2.2) {
    const u = (t - 1.4) / 0.8;
    motion = "air";
    x = lerp(approach, home.x - entryDirection * 2, smooth(0, 1, u));
    y = home.y - 29 * smooth(0, 1, u) - Math.sin(Math.PI * u) * 52;
  } else if (t >= 2.2) {
    x = lerp(
      home.x - entryDirection * 2,
      home.x + entryDirection * 31,
      smooth(2.2, 3.7, t),
    );
    y = home.y - 29 - 5 * smooth(2.2, 3.7, t);
    depth = smooth(2.2, 3.7, t);
    opacity = 1 - smooth(3.15, 3.8, t);
  }
  return {
    x,
    y,
    motion,
    depth,
    opacity,
    anticipation,
    entryDirection,
    dir:
      t < 0.95 && Math.abs(approach - startX) > 1
        ? Math.sign(approach - startX)
        : entryDirection,
    done: t >= HOME_DURATION,
  };
}
