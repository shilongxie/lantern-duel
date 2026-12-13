// Fractions of a move. The animation, contact checks and ribbons share these beats.
export const kick = {
  high: .46, first: .26, turn: .68, pursuit: .435,
  lift: .495, land: .885
};
export const spinHits = [kick.first, kick.turn];
export const chaseHits = [.22, kick.pursuit, .705];

// Measured from the planted foot, or from the air pose's local origin.
export const boots = [
  {highX:133, high:195, turnX:157, turn:105, airX:136, flying:27},
  {highX:127, high:190, turnX:165, turn:96, airX:151, flying:32},
  {highX:125, high:189, turnX:163, turn:96, airX:153, flying:36}
];

const saturate = x => Math.max(0, Math.min(1,x));
function ease(t) {
  t = saturate(t);
  return t*t*(3-2*t);
}

// Advance on the step, plant the foot during extension, then move only
// after the pivot. Integrate offsets instead of accumulating speed error.
export function stepWeight(p,spin) {
  return ease(p/(spin ? .195 : .32));
}
export function turnWeight(p) {
  return ease((p-.43)/.325);
}

export function turnHeight(p) {
  const t = saturate((p-kick.lift)/(kick.land-kick.lift));
  return 4*54*t*(1-t);
}
