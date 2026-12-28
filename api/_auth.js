// Person codes for the North Ave Bakery menu hub.
// Codes live ONLY in the Vercel env var NAB_PINS, e.g. {"Sam":"1234","Jon":"5678"}.
// They are never stored in this (public) repository.
export const OWNERS = ['Sam', 'Andreia', 'Enrique'];
export const PEOPLE = ['Sam', 'Andreia', 'Enrique', 'Jon', 'Luis'];
function pins() {
  try { return JSON.parse(process.env.NAB_PINS || '{}'); } catch { return {}; }
}
export const codesOn = () => Object.keys(pins()).length > 0;
export function checkPin(who, pin) {
  if (!PEOPLE.includes(who)) return false;
  const p = pins();
  if (!codesOn()) return true; // codes not set up yet: name only
  return typeof p[who] === 'string' && p[who] === String(pin || '');
}
