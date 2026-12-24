export const WEB_RANGE = 40;

export function validPoint(a, x, y, z, tolerance = 0) {
  if (!a || ![a.x, a.y, a.z].every(Number.isFinite)) return false;
  return Math.hypot(a.x - x, a.y - y - 1, a.z - z) <= WEB_RANGE + tolerance;
}

// A hit is a world-space point, never a preselected scenery socket.
export function attachWeb(s, point) {
  if (!validPoint(point, s.x, s.y, s.z) || s.web || s.dead || s.tumble > 0 ||
      s.tired || s.stamina < 9 || !['air', 'ground'].includes(s.mode)) return false;
  const { x, y, z } = point;
  const dx = x - s.x, dz = z - s.z, h = y - s.y - 1;
  const horizontal = Math.hypot(dx, dz), length = Math.hypot(horizontal, h);
  if (length < .55) return false;
  if (point.target) {
    s.web = { point: { x, y, z }, target: point.target };
    s.events.push('webcast');
    return true;
  }
  const high = Math.min(1, Math.max(0, h / 4));
  s.web = { point: { x, y, z }, length, lift: high, speed: 10 + 11 * high };
  // Pull toward the shot. A low cast skims the ground instead of giving
  // the same upward boost as a high swing. Vertical casts need no heading.
  if (horizontal > .01) {
    const boost = Math.max(0, 8 + 5 * high - (dx * s.vx + dz * s.vz) / horizontal) * Math.min(1, horizontal / 2);
    s.vx += boost * dx / horizontal;
    s.vz += boost * dz / horizontal;
  }
  if (s.mode === 'ground') s.vy = 3.8 + high * 6.2;
  else if (h > 0) s.vy = Math.max(s.vy, high * 6);
  else s.vy -= Math.min(6, -h);
  s.mode = 'air'; s.braced = false; s.launched = true;
  s.ground = s.wantJump = 0;
  s.events.push('webcast');
  return true;
}

// Only a deliberate release of a scenery web gets a kick. Broken strands
// and actor tethers detach without changing either player's momentum.
export function releaseWeb(s, yaw) {
  const web = s.web;
  s.web = null;
  if (!web || web.target || s.mode !== 'air' || s.stamina <= 0 || s.dead) return;
  s.vx += 5 * Math.sin(yaw);
  s.vz += 5 * Math.cos(yaw);
  // Keep a fast ascent intact without stacking unlimited vertical speed.
  s.vy += Math.min(5.5, Math.max(0, 22 - s.vy));
}

// Reel along the strand while preserving sideways speed for the swing.
// Ease into the last metre so a vertical shot can hold Bruno near a branch.
export function reelWeb(s, dt) {
  const { point, speed } = s.web;
  const x = point.x - s.x, y = point.y - s.y - 1, z = point.z - s.z;
  const d = Math.hypot(x, y, z);
  if (d < .55) return;
  const inward = (x * s.vx + y * s.vy + z * s.vz) / d;
  const desired = Math.min(speed, Math.max(0, (d - 1.25) * 5));
  // Bleed excess sideways momentum close to the anchor to prevent tight
  // loops. Release earlier to keep the full launch speed.
  const tangent = Math.sqrt(Math.max(0, s.vx ** 2 + s.vy ** 2 + s.vz ** 2 - inward ** 2));
  const keep = 1 - (1 - Math.exp(-12 * dt)) * Math.max(0, 1 - d / 7);
  const trim = Math.max(0, tangent - 4) * (1 - keep) / (tangent || 1);
  s.vx -= trim * (s.vx - x * inward / d);
  s.vy -= trim * (s.vy - y * inward / d);
  s.vz -= trim * (s.vz - z * inward / d);
  const change = Math.min(85 * dt, desired - inward);
  const k = (desired < speed ? change : Math.max(0, change)) / d;
  s.vx += x * k; s.vy += y * k; s.vz += z * k;
}

// The web can pull but cannot push. Clamp the radial component only,
// retaining the tangential velocity when the player lets go.
export function constrainWeb(s) {
  const w = s.web, a = w.point;
  const dx = s.x - a.x, dy = s.y + 1 - a.y, dz = s.z - a.z;
  const d = Math.hypot(dx, dy, dz);
  if (d > WEB_RANGE + 1 || d < .55) { s.web = null; return; }
  w.length = Math.max(1.25, Math.min(d, w.length));
  if (d > w.length) {
    // A moving target can run away or teleport. Never teleport the player.
    if (d - w.length > 1.5) { s.web = null; return; }
    const k = Math.max(-.42 / d, w.length / d - 1);
    s.x += dx * k; s.y += dy * k; s.z += dz * k;
    const radial = Math.max(0, (dx * s.vx + dy * s.vy + dz * s.vz) / (d * d));
    s.vx -= dx * radial; s.vy -= dy * radial; s.vz -= dz * radial;
  }
}
