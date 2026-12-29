// 3D bin packing: the thesis' randomised packer, built on @strauteka/space-utilization.
export { pack, boxes, compareResults, betterResult, stackingVariations } from './pack.js';
export { rotationsFor } from './rotations.js';
export { loadingSequence, loadingSteps } from './loading.js';
export { buildPallets, palletItem, expandPallets } from './pallets.js';
// Lower level: one packing attempt on a Bin, to combine with your own strategy.
export { packOnce } from './packer.js';
export { seededRandom } from './random.js';
// The core moved to @strauteka/space-utilization in 0.2.0. These re-exports keep 0.1.x imports
// working; import them from @strauteka/space-utilization instead.
export { Bin, Cargo, Space, DEFAULT_STACK_CONFIG, ROTATIONS, UPRIGHT_ROTATIONS, rotate, volume, fits, } from '../space/index.js';
// Whole layers of each box type, for one or a few types (0.5.0).
export { packLayers, bestPattern, LAYER_PLAN_MAX_TYPES } from './layers.js';
