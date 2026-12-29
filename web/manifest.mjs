export const containerPresets = [
  { id: '20-standard', label: '20 ft Standard', length: 5900, width: 2352, height: 2395 },
  { id: '40-standard', label: '40 ft Standard', length: 12032, width: 2352, height: 2395 },
  { id: '40-high-cube', label: '40 ft High Cube', length: 12032, width: 2352, height: 2698 },
  { id: '45-high-cube', label: '45 ft High Cube', length: 13556, width: 2352, height: 2700 },
];
export const defaultContainer = containerPresets[1];
export const legacyContainerId = '40-high-cube';
export const containerLimits = { minSide: 100, maxSide: 30000 };
export const dimensions = ['length', 'width', 'height'];

export function resolveContainer(selection) {
  if (typeof selection === 'string') return containerPresets.find(preset => preset.id === selection);
  if (!selection || !dimensions.every(side => Number.isInteger(selection[side]) &&
    selection[side] >= containerLimits.minSide && selection[side] <= containerLimits.maxSide)) return undefined;
  const { length, width, height } = selection;
  return { id: 'custom', label: 'Custom size', length, width, height };
}

export const limits = Object.freeze({ types: 28, quantity: 4000, minSide: 50, maxSide: 30000 });
export const palette = [
  '#6BC6A0', '#EBBA57', '#A893DD', '#EA9073', '#65AEE2', '#ED8CAD',
  '#C6D858', '#62CAC9', '#CF8259', '#7C91EB', '#D67ECE', '#9CC774',
  '#7994AC', '#F6A549', '#4BAEBD', '#ED6471',
];
export const demo = {
  types: [
    { id: 'large', code: 'BX-01', name: 'Large box', length: 600, width: 480, height: 450, color: palette[0] },
    { id: 'medium', code: 'BX-02', name: 'Medium box', length: 500, width: 400, height: 350, color: palette[1] },
    { id: 'small', code: 'BX-03', name: 'Small box', length: 400, width: 300, height: 300, color: palette[2] },
    { id: 'long', code: 'BX-04', name: 'Long box', length: 750, width: 400, height: 400, color: palette[3] },
  ],
  order: [{ id: 'large', quantity: 240 }, { id: 'medium', quantity: 230 },
    { id: 'small', quantity: 240 }, { id: 'long', quantity: 180 }],
  container: defaultContainer.id,
};
