// What you have left, said after every hit (web 11.5.0; Russell, 29 December 2026: "if you take a hit ... Bella tells you how
// much health you have left ... that should be a complete standard rule"). Every mode and every event with lives or
// health says it with these words, so that it always sounds the same.
export const healthLeft = (n) => `${Math.max(0, Math.round(n))} health left.`;
export const livesLeft = (n) => `${n} ${n === 1 ? 'life' : 'lives'} left.`;
