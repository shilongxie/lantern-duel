// Fractions of a move. The animation, contact checks and ribbons share these beats.
export const kick = {
  high: .46, vault: .41, takeoff: .17, touchdown: .775,
  pivot: .45, lift: .532, turn: .711, land: .90, pursuit: .435
};
// Compress the first leap into the first part of the two-hit sequence.
export const opener = kick.pivot / kick.touchdown;
kick.first = kick.vault * opener;
export const spinHits = [kick.first, kick.turn];
export const chaseHits = [.22, kick.pursuit, .705];

// Measured from the planted foot, or from the air pose's local origin.
export const boots = [
  {vaultX:143, vault:92, peak:100, highX:133, high:195, turnX:157, turn:105, airX:136, flying:27},
  {vaultX:159, vault:80, peak:103, highX:127, high:190, turnX:165, turn:96, airX:151, flying:32},
  {vaultX:158, vault:68, peak:120, highX:125, high:189, turnX:163, turn:96, airX:153, flying:36}
];

const saturate = x => Math.max(0, Math.min(1,x));
function ease(t) {
  t = saturate(t);
  return t*t*(3-2*t);
}

// Advance on the step, plant the foot during extension, then move only
// after the pivot. Integrate offsets instead of accumulating speed error.
export function stepWeight(p,vault) {
  return vault ? ease((p-.085)/.37) : ease(p/.32);
}
export function turnWeight(p) {
  return ease((p-kick.pivot)/.30);
}

export function vaultHeight(id,p) {
  const t = saturate((p-kick.takeoff)/(kick.touchdown-kick.takeoff));
  return 4*boots[id].peak*t*(1-t);
}

export function turnHeight(p) {
  const t = saturate((p-kick.lift)/(kick.land-kick.lift));
  return 4*54*t*(1-t);
}
