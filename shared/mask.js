import { heightAt, ceilingAt, pushOut, ABYSS_Y } from './world.js';

export const RETURN_AFTER = 20;

export function tossMask(from, x, y, z, yaw) {
  return { from, x, y:y+1.45, z, vx:8*Math.sin(yaw), vy:3, vz:8*Math.cos(yaw), age:0, landed:false };
}

function blocked(x,y,z) {
  const q = {x,y,z};
  pushOut(q,.17);
  return q.x !== x || q.z !== z || y < heightAt(x,z)+.12 || y > ceilingAt(x,z)-.12;
}

// Check the short reach from the climber to the mask, including thin obstacles.
export function withinReach(drop,x,y,z) {
  const dx = x-drop.x, dy = y+1.15-drop.y, dz = z-drop.z;
  if (Math.hypot(dx,dz) > (drop.landed ? 1.85 : 1.05) || Math.abs(dy)>1.45) return false;
  for (let i=1; i<8; i++) {
    const u=i/8;
    if (blocked(drop.x+dx*u,drop.y+dy*u,drop.z+dz*u)) return false;
  }
  return true;
}

// The server checks catches on each substep. Clients predict the same arc.
export function advanceMask(d,dt,players=[]) {
  d.age+=dt;
  if (d.age>=RETURN_AFTER || d.y<ABYSS_Y+1) return d.from;
  while (!d.landed && dt>0) {
    const t = Math.min(dt,1/90);
    dt-=t;
    d.vy-=17*t;
    const x=d.x+d.vx*t, z=d.z+d.vz*t;
    if (blocked(x,d.y,z)) d.vx=d.vz=0;
    else { d.x=x; d.z=z; }
    const ground=heightAt(d.x,d.z)+.36;
    d.y+=d.vy*t;
    if (d.y>=ceilingAt(d.x,d.z)-.2) { d.y=ceilingAt(d.x,d.z)-.2; d.vy=0; }
    if (d.y<=ground) { d.y=ground; d.landed=true; }
    for (const p of players) {
      if (p.id===d.from || !p.s || p.s[4]==='dead') continue;
      if (withinReach(d,p.s[0],p.s[1],p.s[2])) return p.id;
    }
    if (!d.landed && blocked(d.x,d.y,d.z)) return d.from;
  }
  return null;
}
