export function randomUUID() { return crypto.randomUUID(); }
export function randomInt(a: number, b?: number) {
  const low = b === undefined ? 0 : a;
  const span = (b ?? a) - low;
  if (span <= 0 || span > 2 ** 32) throw new RangeError('range');
  const buffer = new Uint32Array(1);
  do { crypto.getRandomValues(buffer); } while (buffer[0] >= Math.floor(2 ** 32 / span) * span);
  return low + buffer[0] % span;
}