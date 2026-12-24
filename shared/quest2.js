// What a Level 2 room has found together: rune stones, the mask of Thor, lost bells and campfires. Without a database it lives as long as the room.
import { ALTAR, BELLS, CAMPS, PEAK, RUNES } from './rock.js';

const REACH = 9; // metres. Generous, because messages arrive a little late and climbers can fly.
const near = (p, q, r = REACH) => Math.hypot(p.x - q.x, p.z - q.z) < r && (q.y === undefined || Math.abs(p.y - q.y) < r + 3);
// Progress comes from a player's own save, so look at every part of it.
export function createQuest(q) {
  const camp = Number.isInteger(q?.camp) && CAMPS[q.camp] ? q.camp : 0, mask = q?.mask === true;
  return { camp, runes: [0, 1, 2].map((i) => mask || q?.runes?.[i] === true), mask, bells: new Set(Array.isArray(q?.bells) ? q.bells.slice(0, 200).filter((i) => Number.isInteger(i) && BELLS[i]) : []) };
}
export const packQuest = (q) => ({ ...q, bells: [...q.bells] });
// Somebody says they found something. True when it is new and they really stand beside it.
export function find(q, p, k, i) {
  if (k === 'rune') { if (!RUNES[i] || q.runes[i] || !near(p, RUNES[i])) return false; return (q.runes[i] = true); }
  if (k === 'mask') { if (q.mask || !q.runes.every(Boolean) || !near(p, ALTAR)) return false; return (q.mask = true); }
  if (k === 'bell') { if (!Number.isInteger(i) || !BELLS[i] || q.bells.has(i) || !near(p, BELLS[i])) return false; q.bells.add(i); return true; }
  if (k === 'camp') { if (!Number.isInteger(i) || !CAMPS[i] || !near(p, CAMPS[i], 14)) return false; q.camp = Math.max(q.camp, i); return true; }
  return k === 'ring' && near(p, PEAK) && p.y > 400;
}
