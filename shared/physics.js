// Level 1 movement: the shared rock physics on the first mountain.
import { LAND1 } from './land1.js';
import { animRock, createClimber, stepRock } from './rock-physics.js';

export { CLIMB_STEP, POWER_COST, spend, thrown, struck, shock } from './rock-physics.js';
export const createPlayer = (camp = 0, slot = 0) => createClimber(LAND1, camp, slot);
export const step = (s, input, dt) => stepRock(s, input, dt, LAND1);
export const animOf = animRock;
