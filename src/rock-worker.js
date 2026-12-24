import { meshChunk } from '../shared/rock-mesh.js';
// Builds pieces of land beside the game, so the picture never stops for it.
const lands = { 1: () => import('../shared/land1.js').then((m) => m.LAND1), 2: () => import('../shared/rock.js').then((m) => m.LAND2) }; let land = null;
onmessage = async ({ data: { which, x, y, z, size, plants } }) => {
  land ??= lands[which](); const m = meshChunk(await land, x, y, z, size, plants);
  postMessage({ m }, m ? [m.pos.buffer, m.nor.buffer, m.info.buffer, m.idx.buffer, m.grass.buffer] : []);
};
