export const PAD_DEADZONE = 0.35;

const emptyPad = Object.freeze({
  connected: false, turn: 0, angle: null, fire: false, start: false,
  a: false, b: false, x: false, up: false, down: false, left: false, right: false
});

function pressed(pad, index) {
  const button = pad.buttons?.[index];
  return !!(button && (button.pressed || button.value > 0.5));
}

export function firstPad(list) {
  if (!list) return null;
  for (const pad of list) if (pad && pad.connected !== false) return pad;
  return null;
}

export function readPad(pad) {
  if (!pad) return emptyPad;
  const lx = pad.axes?.[0] ?? 0, ly = pad.axes?.[1] ?? 0;
  const rx = pad.axes?.[2] ?? 0, ry = pad.axes?.[3] ?? 0;
  const left = pressed(pad, 14) || lx < -PAD_DEADZONE;
  const right = pressed(pad, 15) || lx > PAD_DEADZONE;
  const up = pressed(pad, 12) || ly < -PAD_DEADZONE;
  const down = pressed(pad, 13) || ly > PAD_DEADZONE;
  const mag = Math.hypot(rx, ry);
  return {
    connected: true,
    turn: left === right ? 0 : left ? -1 : 1,
    angle: mag >= PAD_DEADZONE ? Math.atan2(-ry, rx) * 180 / Math.PI : null,
    fire: pressed(pad, 0) || pressed(pad, 7),
    start: pressed(pad, 9),
    a: pressed(pad, 0),
    b: pressed(pad, 1),
    x: pressed(pad, 2),
    up, down, left, right
  };
}
