const STREAMS = Object.freeze({ bricks: 1, combat: 2, cards: 3 });
export function createRng(seed) {
  return Object.fromEntries(Object.entries(STREAMS).map(([key, salt]) => [key, (seed ^ salt) >>> 0]));
}
export function random(rng, stream) {
  if (!Object.hasOwn(STREAMS, stream)) throw new Error('Unknown RNG stream: ' + stream);
  rng[stream] = (Math.imul(1664525, rng[stream]) + 1013904223) >>> 0;
  return rng[stream] / 4294967296;
}
