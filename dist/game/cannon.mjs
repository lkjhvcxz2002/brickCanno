import { FIELD, DT, TURN_SPEED, clamp } from './config.mjs';

export function createCannon() {
  return { x: FIELD.cannonX, y: FIELD.cannonY, angle: 90, direction: 1, cooldown: 0 };
}
export function turnCannon(cannon, turn) {
  if (!turn) return;
  cannon.angle = clamp(cannon.angle + turn * TURN_SPEED * DT, 5, 175);
}
export function aimCannon(cannon, angle) {
  if (angle == null || !Number.isFinite(angle)) return;
  cannon.angle = clamp(angle, 5, 175);
}
export function rotateToward(cannon, targetAngle) {
  const goal = clamp(targetAngle, 5, 175);
  const delta = goal - cannon.angle;
  const step = TURN_SPEED * DT;
  if (Math.abs(delta) <= step) cannon.angle = goal;
  else cannon.angle += Math.sign(delta) * step;
}
export function angleTo(cannon, x, y) {
  return Math.atan2(cannon.y - y, x - cannon.x) * 180 / Math.PI;
}
export function volleyAngles(angle, count) {
  if (count === 1) return [clamp(angle, 5, 175)];
  const width = Math.min(100, 6 * (count - 1));
  const start = clamp(angle - width / 2, 5, 175 - width);
  return Array.from({ length: count }, (_, i) => start + width * i / (count - 1));
}
