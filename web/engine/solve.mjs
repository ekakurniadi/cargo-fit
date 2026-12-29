import { defaultContainer } from '../manifest.mjs';
import { Container, Item, PackingService } from './vendor/eb/index.mjs';
import { pack, packLayers, boxes } from './vendor/st/index.js';

const axes = [['x', 'length'], ['y', 'width'], ['z', 'height']];
const sizeOf = ({ length, width, height }) => [length, width, height].sort((a, b) => a - b).join(',');
const volumeOf = ({ length, width, height }) => length * width * height;

function overlap(a, b, axis, size) {
  return Math.min(a[axis] + a[size], b[axis] + b[size]) - Math.max(a[axis], b[axis]);
}

export function validatePlacements(placements, items, container) {
  const byId = new Map(items.map(item => [item.id, {
    size: sizeOf(item), remaining: item.quantity,
  }]));
  const verified = [];
  const bays = new Map();
  const bayLength = 300;
  const lowToHigh = [...placements].sort((a, b) => a.z - b.z || a.x - b.x || a.y - b.y);
  for (const box of lowToHigh) {
    const item = byId.get(box.id);
    if (!item?.remaining || item.size !== sizeOf(box)) continue;
    const inBounds = axes.every(([axis, size]) => Number.isInteger(box[axis]) &&
      Number.isInteger(box[size]) && box[size] > 0 &&
      box[axis] >= 0 && box[axis] + box[size] <= container[size]);
    if (!inBounds) continue;
    const firstBay = Math.floor(box.x / bayLength);
    const lastBay = Math.floor((box.x + box.length - 1) / bayLength);
    const nearby = new Set();
    for (let bay = firstBay; bay <= lastBay; bay++) {
      for (const other of bays.get(bay) ?? []) nearby.add(other);
    }
    let intersects = false;
    let support = 0;
    let supportsCenter = false;
    const centerX = box.x + box.length / 2;
    const centerY = box.y + box.width / 2;
    for (const other of nearby) {
      const length = overlap(box, other, 'x', 'length');
      const width = overlap(box, other, 'y', 'width');
      if (length <= 0 || width <= 0) continue;
      const top = other.z + other.height;
      if (top > box.z) {
        intersects = true;
        break;
      }
      if (top === box.z) {
        support += length * width;
        supportsCenter ||= centerX >= other.x && centerX <= other.x + other.length &&
          centerY >= other.y && centerY <= other.y + other.width;
      }
    }
    if (intersects || (box.z > 0 && (!supportsCenter || support * 4 < box.length * box.width * 3))) continue;
    verified.push(box);
    item.remaining--;
    for (let bay = firstBay; bay <= lastBay; bay++) {
      if (!bays.has(bay)) bays.set(bay, []);
      bays.get(bay).push(box);
    }
  }
  return verified;
}

function strautekaPlacements(result) {
  return (result?.placements ?? []).flatMap(placement => [...boxes(placement)].map(box => ({
    id: box.id, x: box.x, y: box.z, z: box.y,
    length: box.length, width: box.width, height: box.height,
  })));
}

function ebPlacements(container, items) {
  const bin = new Container('container', container.length, container.width, container.height);
  const cargo = items.map(item => new Item(item.id, item.length, item.width, item.height, item.quantity));
  return PackingService.packSingle(bin, cargo).algorithmPackingResults[0].packedItems.map(box => ({
    id: box.id, x: box.coordX, y: box.coordZ, z: box.coordY,
    length: box.packDimX, width: box.packDimZ, height: box.packDimY,
  }));
}

const swapFootprint = value => ({ ...value, length: value.width, width: value.length });

function mixedPlacements(container, items, first, quantity, swapped, minSide) {
  // Give part of one type a head start, then let all remaining types compete for space.
  const firstId = 'first:' + first.id;
  const ordered = items.map(item => ({
    ...item, priority: 2, quantity: item.quantity - (item.id === first.id ? quantity : 0),
  })).filter(item => item.quantity > 0);
  ordered.push({ ...first, id: firstId, quantity, priority: 1 });
  const result = pack({
    container: swapped ? swapFootprint(container) : container,
    items: ordered,
    options: { attempts: 14, timeLimitMs: 160, seed: 13, stacking: { minSpaceSide: minSide - 1 } },
  });
  return strautekaPlacements(result).map(box => {
    const id = box.id === firstId ? first.id : box.id;
    // Rotate placements from the swapped container back into its original floor dimensions.
    return swapped ? { ...swapFootprint(box), id, x: box.y, y: container.width - box.x - box.length } : { ...box, id };
  });
}

export function* optimizeSteps(items, { container = defaultContainer, diagnostics = false } = {}) {
  const binVolume = volumeOf(container);
  const sortedBin = [container.length, container.width, container.height].sort((a, b) => a - b);
  const input = items.filter(item => [item.length, item.width, item.height].sort((a, b) => a - b)
    .every((size, index) => size <= sortedBin[index])).map(item => ({
      ...item, quantity: Math.min(item.quantity, Math.floor(binVolume / volumeOf(item))),
    }));
  const possibleVolume = Math.min(binVolume, input.reduce((sum, item) => sum + volumeOf(item) * item.quantity, 0));
  const inputCount = input.reduce((sum, item) => sum + item.quantity, 0);
  const candidates = [];
  let best = { boxes: [], volume: 0, height: 0, engine: 'Strauteka' };
  let bestCoverage = 0;

  function consider(engine, compute) {
    try {
      const positions = compute();
      const boxes = validatePlacements(positions, input, container);
      const volume = boxes.reduce((sum, box) => sum + volumeOf(box), 0);
      const height = boxes.reduce((top, box) => Math.max(top, box.z + box.height), 0);
      const coverage = new Set(boxes.map(box => box.id)).size;
      if (diagnostics) candidates.push({ engine, volume, count: boxes.length, rawCount: positions.length });
      if (volume > best.volume || (volume === best.volume &&
        (coverage > bestCoverage || (coverage === bestCoverage && height < best.height)))) {
        best = { boxes, volume, height, engine };
        bestCoverage = coverage;
      }
    } catch (error) {
      if (diagnostics) candidates.push({ engine, error: error.message });
    }
  }

  if (inputCount) {
    yield 15;
    const minSide = Math.min(...input.flatMap(item => [item.length, item.width, item.height]));
    if (input.length <= 6 && minSide >= 100) {
      consider('Strauteka · Layers', () => strautekaPlacements(packLayers({
        items: input, container, options: { attempts: 8, timeLimitMs: 350 },
      })));
    }
    yield 34;
    if (best.volume < possibleVolume && inputCount <= 1350 && input.length <= 16) {
      consider('EB-AFIT', () => ebPlacements(container, input));
    }
    const variants = [
      { layers: false, fitTolerance: 0 },
      { layers: true, fitTolerance: 0 },
      { layers: true, tallestFirst: true, fitTolerance: 25 },
      { layers: false, fitTolerance: 25 },
      { layers: false, fitTolerance: 50, stacking: { disableMerge: true } },
      { layers: true, fitTolerance: 50, stacking: { disableMerge: true } },
    ];
    for (const [index, strategy] of variants.entries()) {
      if (best.volume === possibleVolume) break;
      yield 50 + index * 7;
      consider('Strauteka · Blocks', () => strautekaPlacements(pack({
        items: input, container,
        options: { ...strategy, attempts: input.length > 14 ? 14 : 28, timeLimitMs: 420, stopWhenAllPacked: true,
          seed: 13 + index, stacking: { minSpaceSide: minSide, ...strategy.stacking } },
      })));
    }
    if (input.length > 1 && best.volume < possibleVolume && bestCoverage < input.length) {
      const startingTypes = input.toSorted((a, b) => volumeOf(b) * b.quantity - volumeOf(a) * a.quantity).slice(0, 4);
      for (const [index, first] of startingTypes.entries()) {
        if (best.volume === possibleVolume) break;
        yield 93 + index;
        const quantity = Math.min(first.quantity, Math.max(1, Math.floor(binVolume / (10 * volumeOf(first)))));
        for (const swapped of [true, false]) {
          consider('Strauteka · Mixed blocks', () => mixedPlacements(container, input, first, quantity, swapped, minSide));
        }
      }
    }
    if (!best.boxes.length && input.length) {
      // Every input here has at least one fitting rotation; keep a basic placement available.
      const item = input.toSorted((a, b) => volumeOf(b) - volumeOf(a))[0];
      const sortedAxes = axes.toSorted((a, b) => container[a[1]] - container[b[1]]);
      const sortedSides = [item.length, item.width, item.height].sort((a, b) => a - b);
      consider('Basic placement', () => [{ id: item.id, x: 0, y: 0, z: 0, ...Object.fromEntries(
        sortedAxes.map(([, size], index) => [size, sortedSides[index]]),
      ) }]);
    }
  }
  return { ...best, ...(diagnostics ? { candidates } : {}) };
}

export function optimize(items, options) {
  const steps = optimizeSteps(items, options);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}
