import { defaultContainer } from './manifest.mjs';
import { createCargoRenderer } from './cargo-renderer.mjs';

const views = {
  iso: { yaw: .29, pitch: .54 },
  top: { yaw: 0, pitch: Math.PI / 2 },
  side: { yaw: 0, pitch: 0 },
};
const corners = (x, y, z, l, w, h) => [
  [x, y, z], [x + l, y, z], [x + l, y + w, z], [x, y + w, z],
  [x, y, z + h], [x + l, y, z + h], [x + l, y + w, z + h], [x, y + w, z + h],
];
const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 5], [2, 6], [3, 7],
  [4, 5], [5, 6], [6, 7], [7, 4]];
const rgb = color => [1, 3, 5].map(offset => Number.parseInt(color.slice(offset, offset + 2), 16));
const meters = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
function tone(color, ratio, light = 0) {
  return rgb(color).map(value => Math.round(Math.min(255, value * ratio + light)));
}

function prepareCanvas(ctx, width, height, ratio) {
  const { canvas } = ctx;
  if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
  if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

function path(ctx, points, close = false) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  if (close) ctx.closePath();
}

function line(ctx, a, b) {
  path(ctx, [a, b]);
  ctx.stroke();
}

export function createViewer(canvas, floorCanvas, cargoCanvas, onPreset) {
  const ctx = canvas.getContext('2d');
  const floor = floorCanvas.getContext('2d');
  let yaw = views.iso.yaw;
  let pitch = views.iso.pitch;
  let zoom = 1;
  let frameVisible = true;
  let boxes = [];
  let hidden = new Set();
  let cut = 100;
  let mode = 'iso';
  let container = defaultContainer;
  let animation = 0;
  const pointers = new Map();
  let lastPosition;
  let lastDistance;

  const schedule = () => {
    if (!animation) animation = requestAnimationFrame(draw);
  };
  const drawCargo = createCargoRenderer(cargoCanvas, schedule);

  function draw() {
    animation = 0;
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    prepareCanvas(ctx, width, height, ratio);
    prepareCanvas(floor, width, height, ratio);
    const { length: L, width: W, height: H } = container;
    const frame = corners(0, 0, 0, L, W, H);
    const c = Math.cos(yaw), s = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const rotate = ([x, y, z]) => {
      const across = c * x - s * y;
      const away = s * x + c * y;
      return [across, sp * away - cp * z, cp * away + sp * z];
    };
    const transformed = frame.map(rotate);
    const xs = transformed.map(p => p[0]);
    const ys = transformed.map(p => p[1]);
    const maxX = Math.max(...xs), minX = Math.min(...xs);
    const maxY = Math.max(...ys), minY = Math.min(...ys);
    const scale = zoom * Math.min(Math.max(1, width - (width < 450 ? 60 : 130)) / (maxX - minX),
      Math.max(1, height - (width < 450 ? 88 : 91)) / (maxY - minY));
    const centerX = width / 2 - (maxX + minX) * scale / 2;
    const centerY = height / 2 - 6 - (maxY + minY) * scale / 2;
    const screen = ([x, y, depth]) => [centerX + x * scale, centerY + y * scale, depth];
    const projected = point => screen(rotate(point));
    const framePoints = transformed.map(screen);

    if (pitch > .015) {
      const floorSpan = Math.max(L, W);
      const floorStep = Math.min(400, floorSpan / 8);
      const margin = Math.min(width < 450 ? 800 : 1600, floorSpan / 3);
      floor.strokeStyle = 'rgba(144,191,164,.14)';
      floor.lineWidth = .65;
      const minY = -margin, maxY = W + margin;
      for (let x = -margin; x <= L + margin; x += floorStep) line(floor, projected([x, minY, 0]), projected([x, maxY, 0]));
      for (let y = minY; y <= maxY; y += floorStep) line(floor, projected([-margin, y, 0]), projected([L + margin, y, 0]));
    }

    if (frameVisible) {
      path(floor, framePoints.slice(0, 4), true);
      floor.fillStyle = 'rgba(116,162,131,.10)';
      floor.fill();
      floor.strokeStyle = '#a9c9b48a';
      floor.lineWidth = .9;
      floor.setLineDash([4, 5]);
      for (const [a, b] of edges) line(floor, framePoints[a], framePoints[b]);
      floor.setLineDash([]);
    }

    const fronts = [
      [s * cp > 0 ? [1, 2, 6, 5] : [0, 3, 7, 4], 'end', Math.abs(s * cp)],
      [c * cp > 0 ? [3, 2, 6, 7] : [0, 1, 5, 4], 'side', Math.abs(c * cp)],
      [[4, 5, 6, 7], 'top', sp],
    ].filter(([, , extent]) => extent > 1e-8);
    const faces = [];
    const paints = new Map();
    for (const box of boxes) {
      if (hidden.has(box.id) || box.z >= H * cut / 100) continue;
      const p = corners(box.x, box.y, box.z, box.length, box.width, box.height).map(projected);
      if (!paints.has(box.color)) {
        paints.set(box.color, {
          end: tone(box.color, .69, 3), side: tone(box.color, .89, 3), top: tone(box.color, .99, 16),
        });
      }
      const fill = paints.get(box.color);
      for (const [indices, name] of fronts) {
        faces.push({ points: indices.map(index => p[index]), color: fill[name] });
      }
    }
    drawCargo(faces, width, height, ratio, width > 650 ? .85 : .65, Math.hypot(L, W, H));

    if (frameVisible) {
      ctx.strokeStyle = '#bfdcc5ad';
      ctx.lineWidth = .95;
      const nearX = s > 0 ? [1, 2, 6, 5] : [0, 3, 7, 4];
      const nearY = c > 0 ? [3, 2, 6, 7] : [0, 1, 5, 4];
      for (const face of [nearX, nearY, [4, 5, 6, 7]]) {
        path(ctx, face.map(index => framePoints[index]), true);
        ctx.stroke();
      }
      if (zoom < 1.15) {
        const offset = Math.min(500, W * .22);
        const d = mode === 'side' ? 0 : c >= 0 ? W + offset : -offset;
        const below = mode === 'side' ? -H * .17 : -H * .055;
        const a = projected([0, d, below]);
        const b = projected([L, d, below]);
        if (Math.abs(a[0] - b[0]) > 100) {
          ctx.strokeStyle = '#a6c4b06f';
          line(ctx, a, b);
          for (const [x, y] of [a, b]) line(ctx, [x - 3, y + 3], [x + 3, y - 3]);
          const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
          const label = meters.format(L / 1000) + ' m';
          ctx.font = '10px Inter, sans-serif';
          const labelWidth = ctx.measureText(label).width + 10;
          ctx.fillStyle = '#20352d';
          ctx.fillRect(x - labelWidth / 2, y - 7, labelWidth, 14);
          ctx.fillStyle = '#d4e3d7';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, x, y);
        }
      }
    }

    const axisOrigin = [width - 33, height - 32];
    ctx.font = '8px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [end, label, color] of [
      [[1, 0, 0], 'X', '#e2b37f'], [[0, 1, 0], 'Y', '#92d0a6'], [[0, 0, 1], 'Z', '#a7afe4'],
    ]) {
      const [x, y] = rotate(end);
      if (Math.hypot(x, y) < .08) continue;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      const tip = [axisOrigin[0] + x * 15, axisOrigin[1] + y * 15];
      line(ctx, axisOrigin, tip);
      ctx.fillText(label, axisOrigin[0] + x * 22, axisOrigin[1] + y * 22);
    }
  }

  function preset(view) {
    mode = view;
    ({ yaw, pitch } = views[view]);
    zoom = 1;
    onPreset(mode);
    schedule();
  }

  function zoomBy(factor) {
    zoom = Math.max(.55, Math.min(4, zoom * factor));
    schedule();
  }

  function orbit(dx, dy) {
    yaw -= dx * .009;
    pitch = Math.max(.04, Math.min(Math.PI / 2, pitch + dy * .009));
    mode = 'orbit';
    onPreset(mode);
    schedule();
  }

  new ResizeObserver(schedule).observe(canvas);
  document.fonts?.ready.then(schedule);
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, [event.clientX, event.clientY]);
    lastPosition = [event.clientX, event.clientY];
    lastDistance = null;
  });
  canvas.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    const position = [event.clientX, event.clientY];
    pointers.set(event.pointerId, position);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (lastDistance && distance) zoomBy(distance / lastDistance);
      lastDistance = distance;
    } else if (pointers.size === 1 && lastPosition) {
      orbit(position[0] - lastPosition[0], position[1] - lastPosition[1]);
    }
    lastPosition = position;
  });
  function release(event) {
    pointers.delete(event.pointerId);
    lastPosition = pointers.values().next().value;
    lastDistance = null;
  }
  canvas.addEventListener('lostpointercapture', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', event => {
    if (document.activeElement !== canvas && !event.ctrlKey) return;
    event.preventDefault();
    zoomBy(event.deltaY < 0 ? 1.12 : 1 / 1.12);
  }, { passive: false });
  canvas.addEventListener('keydown', event => {
    const actions = {
      ArrowLeft: () => orbit(-12, 0), ArrowRight: () => orbit(12, 0),
      ArrowUp: () => orbit(0, 12), ArrowDown: () => orbit(0, -12),
      '+': () => zoomBy(1.2), '=': () => zoomBy(1.2), '-': () => zoomBy(1 / 1.2), Home: () => preset('iso'),
    };
    if (actions[event.key]) {
      event.preventDefault();
      actions[event.key]();
    }
  });
  return {
    preset,
    zoomBy,
    setContainer(value) { container = value; schedule(); },
    setFrame(visible) { frameVisible = visible; schedule(); },
    setCut(percent) { cut = percent; schedule(); },
    setHidden(value) { hidden = value; schedule(); },
    setBoxes(positions, colors) {
      boxes = positions.map(box => ({ ...box, color: colors.get(box.id) ?? '#8CB19A' }));
      schedule();
    },
  };
}
