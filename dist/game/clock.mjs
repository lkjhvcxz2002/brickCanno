import { STEP_MS, MAX_STEPS_PER_FRAME } from './config.mjs';

// The caller supplies timestamps and one current run. No browser or game state is owned here.
export function createClock({ step, isRunning, onDrop = () => {}, getSpeed = () => 1 }) {
  let last = null, acc = 0;
  function reset() { last = null; acc = 0; }
  function frame(now) {
    if (!isRunning()) { reset(); return 0; }
    if (last === null) { last = now; return 0; }
    const speed = Number(getSpeed()) || 1;
    acc += Math.max(0, now - last) * speed;
    last = now;
    const cap = MAX_STEPS_PER_FRAME * STEP_MS;
    if (acc > cap) {
      onDrop(acc - cap);
      acc = cap;
    }
    let steps = 0;
    while (acc + 1e-8 >= STEP_MS && steps < MAX_STEPS_PER_FRAME && isRunning()) {
      acc = Math.max(0, acc - STEP_MS);
      step();
      steps++;
    }
    if (!isRunning()) reset();
    return steps;
  }
  return { frame, reset };
}
