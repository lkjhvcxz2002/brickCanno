import test from 'node:test';
import assert from 'node:assert/strict';
import { firstPad, readPad } from '../dist/game/gamepad.mjs';
import { cooldownFill } from '../dist/ui/render.mjs';

function pad(overrides = {}) {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const axes = [0, 0, 0, 0];
  for (const [index, value] of Object.entries(overrides.buttons ?? {})) {
    buttons[index] = { pressed: !!value, value: value === true ? 1 : Number(value) || 0 };
  }
  if (overrides.axes) Object.assign(axes, overrides.axes);
  return { connected: true, buttons, axes };
}

test('cooldown fill is empty while cooling and full when ready', () => {
  assert.equal(cooldownFill(1, 1), 0);
  assert.equal(cooldownFill(0.25, 1), 0.75);
  assert.equal(cooldownFill(0, 1), 1);
  assert.equal(cooldownFill(-0.2, 1), 1);
});

test('standard pad maps turn, point aim, fire and menu buttons', () => {
  assert.equal(firstPad([null, pad()]).connected, true);
  const idle = readPad(pad());
  assert.equal(idle.turn, 0);
  assert.equal(idle.angle, null);
  assert.equal(idle.fire, false);

  const turning = readPad(pad({ axes: { 0: -0.8 } }));
  assert.equal(turning.turn, -1);
  const dpad = readPad(pad({ buttons: { 15: true } }));
  assert.equal(dpad.turn, 1);

  const pointing = readPad(pad({ axes: { 2: 0, 3: -1 } }));
  assert.ok(Math.abs(pointing.angle - 90) < 1e-6);
  const right = readPad(pad({ axes: { 2: 1, 3: 0 } }));
  assert.ok(Math.abs(right.angle - 0) < 1e-6);

  assert.equal(readPad(pad({ buttons: { 0: true } })).fire, true);
  assert.equal(readPad(pad({ buttons: { 7: 0.9 } })).fire, true);
  assert.equal(readPad(pad({ buttons: { 9: true } })).start, true);
  assert.equal(readPad(pad({ buttons: { 1: true } })).b, true);
  assert.equal(readPad(pad({ buttons: { 2: true } })).x, true);
  assert.equal(readPad(null).connected, false);
});
