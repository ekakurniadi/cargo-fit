import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { demo, defaultContainer, resolveContainer, legacyContainerId } from './web/manifest.mjs';
import { optimize, validatePlacements } from './web/engine/solve.mjs';

const sample = JSON.parse(readFileSync(new URL('./web/demo.json', import.meta.url)));
const items = demo.order.map(row => ({...demo.types.find(t => t.id === row.id), ...row}));
assert.equal(validatePlacements(sample.boxes, items, defaultContainer).length, sample.boxes.length);
assert.equal(sample.boxes.reduce((sum, box) => sum + box.length * box.width * box.height, 0), sample.volume);
assert.equal(resolveContainer(legacyContainerId).label, '40 ft High Cube');
assert.equal(resolveContainer('40-standard'), defaultContainer);
assert.equal(resolveContainer({ length: 99, width: 500, height: 500 }), undefined);

const box = { id: 'cube', length: 500, width: 500, height: 500 };
const order = [{ ...box, quantity: 3 }];
const bin = resolveContainer({ length: 1000, width: 500, height: 500 });
assert.equal(optimize(order, { container: bin }).boxes.length, 2);
const placement = (x, z) => ({ ...box, x, y: 0, z });
const floor = placement(0, 0);
assert.deepEqual(validatePlacements([floor, placement(20, 0), placement(600, 0)], order, bin), [floor]);
const tall = { ...bin, height: 1000 };
assert.equal(validatePlacements([floor, placement(125, 500)], order, tall).length, 2);
assert.equal(validatePlacements([floor, placement(126, 500)], order, tall).length, 1);
console.log('Sample load, presets, bounds, overlap and support checks passed.');
