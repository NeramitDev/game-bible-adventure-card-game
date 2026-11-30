/**
 * Pure deterministic Mulberry32 PRNG step.
 * Never call Math.random() inside src/domain/*.
 */
export function nextRng(state: number): { value: number; nextState: number } {
  const nextState = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(nextState ^ (nextState >>> 15), 1 | nextState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  return { value, nextState };
}

export function nextRngInt(
  state: number,
  maxExclusive: number
): { value: number; nextState: number } {
  if (maxExclusive <= 0) {
    return { value: 0, nextState: state };
  }
  const { value, nextState } = nextRng(state);
  return { value: Math.floor(value * maxExclusive), nextState };
}

export function shuffleWithRng<T>(
  items: readonly T[],
  rngState: number
): { shuffled: T[]; nextRngState: number } {
  const arr = [...items];
  let state = rngState;
  for (let i = arr.length - 1; i > 0; i--) {
    const step = nextRngInt(state, i + 1);
    state = step.nextState;
    const j = step.value;
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return { shuffled: arr, nextRngState: state };
}
