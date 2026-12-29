import {
  containerLimits, containerPresets, demo, dimensions, legacyContainerId, limits, palette, resolveContainer,
} from './manifest.mjs';
import { createViewer } from './viewer.mjs';

const $ = id => document.getElementById(id);
const num = new Intl.NumberFormat('en-US');
const boxCount = value => num.format(value) + (value === 1 ? ' box' : ' boxes');
const decimal = (number, digits = 1) => new Intl.NumberFormat('en-US', {
  maximumFractionDigits: digits, minimumFractionDigits: digits,
}).format(number);
const sizeLabel = type => [type.length, type.width, type.height].map(mm => num.format(mm / 10)).join(' × ');
const volume = type => type.length * type.width * type.height / 1e9;
const endpoint = new URL('./api/workspace', import.meta.url);
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const emptyResult = { boxes: [], volume: 0 };
let state = structuredClone(demo);
let token = null;
let revision = 0;
let persisted = JSON.stringify(state);
let writeQueue = Promise.resolve();
let snapshot = null;
let activeRun = null;
let changed = false;
let editedId = null;
let deleteId = null;
let toastTimer;
let hidden = new Set();
let ready = false;

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
function icon(name) {
  const element = make('i', 'ico i-' + name);
  element.setAttribute('aria-hidden', 'true');
  return element;
}
function iconButton(name, label, handler, className = '') {
  const element = make('button', 'icon-button ' + className);
  element.type = 'button';
  element.title = label;
  element.setAttribute('aria-label', label);
  element.append(icon(name));
  element.addEventListener('click', handler);
  return element;
}
function chip(color) {
  const dot = make('span', 'chip-color');
  dot.style.setProperty('--swatch', color);
  dot.setAttribute('aria-hidden', 'true');
  return dot;
}
function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4200);
}
function status(message, isError = false) {
  $('order-status').textContent = message;
  $('order-status').classList.toggle('error', isError);
}
function typeCell(type, dimensions = false) {
  const wrap = make('div', 'type-info');
  const text = make('div');
  const name = make('b', '', type.name);
  name.title = type.name;
  text.append(name);
  if (dimensions) text.append(make('small', '', sizeLabel(type) + ' cm'));
  wrap.append(chip(type.color), text);
  return wrap;
}
function addCell(row, content, className) {
  const cell = make('td', className);
  cell.append(content);
  row.append(cell);
  return cell;
}
function emptyRow(target, columns, message) {
  const row = make('tr');
  addCell(row, message).colSpan = columns;
  target.append(row);
}
const matchedTypes = new Map();
const updateTypeIndex = () => {
  matchedTypes.clear();
  for (const type of state.types) matchedTypes.set(type.id, type);
};
const totalOrder = () => state.order.reduce((sum, row) => sum + row.quantity, 0);
const cargo = () => state.order.map(row => ({ ...matchedTypes.get(row.id), quantity: row.quantity }));
const selectedContainer = () => resolveContainer(state.container);
const inputSignature = (rows, container = selectedContainer()) => JSON.stringify([
  container.id, container.length, container.width, container.height,
  rows.map(({ id, length, width, height, quantity }) => [id, length, width, height, quantity]),
]);
const backupCode = () => Array.from(crypto.getRandomValues(new Uint8Array(12)),
  byte => byte.toString(16).padStart(2, '0')).join('');
const hashToken = () => {
  const params = new URLSearchParams(location.hash.slice(1));
  const value = params.get('workspace') ?? params.get('ruang'); // Legacy workspace links
  return tokenPattern.test(value ?? '') ? value : null;
};

async function workspaceRequest(method, access, value) {
  const response = await fetch(endpoint, {
    method,
    headers: {
      ...(access ? { Authorization: 'Bearer ' + access } : {}),
      ...(value ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(value ? { body: JSON.stringify(value) } : {}),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Could not save the workspace.');
  return result;
}
function save(value = state) {
  const content = JSON.stringify(value);
  const task = writeQueue.then(async () => {
    if (content === persisted) return;
    const result = await workspaceRequest(token ? 'PUT' : 'POST', token, { ...JSON.parse(content), revision });
    if (result.token) {
      token = result.token;
      try { history.replaceState(null, '', '#workspace=' + token); }
      catch { location.hash = 'workspace=' + token; }
    }
    revision = result.revision;
    persisted = content;
  });
  writeQueue = task.catch(() => {});
  return task;
}
function orderChanged(message = 'The load has changed. Optimize it again.') {
  changed = snapshot?.signature !== inputSignature(cargo());
  renderResult();
  status(changed ? message : 'Your load is ready.');
  save().catch(error => status(error.message, true));
}
function updateOrderTotal() {
  $('order-total').textContent = boxCount(totalOrder());
  $('optimize').disabled = !ready || Boolean(activeRun) || totalOrder() === 0;
}
function renderPlan() {
  const list = $('order-list');
  list.replaceChildren();
  for (const row of state.order) {
    const type = matchedTypes.get(row.id);
    const wrap = make('div', 'order-row');
    const input = make('input', 'quantity');
    input.type = 'number';
    input.inputMode = 'numeric';
    input.min = '1';
    input.max = String(limits.quantity);
    input.step = '1';
    input.value = row.quantity;
    input.setAttribute('aria-label', 'Quantity for ' + type.name);
    input.addEventListener('change', () => {
      const value = input.valueAsNumber;
      if (!Number.isSafeInteger(value) || value < 1 || totalOrder() - row.quantity + value > limits.quantity) {
        input.value = row.quantity;
        status('Enter a positive whole number. The load limit is ' + num.format(limits.quantity) + ' boxes.', true);
        return;
      }
      if (value === row.quantity) return;
      row.quantity = value;
      orderChanged();
      updateOrderTotal();
    });
    const remove = iconButton('x', 'Remove ' + type.name + ' from the load', () => {
      state.order = state.order.filter(item => item.id !== row.id);
      renderPlan();
      orderChanged();
    }, 'remove');
    wrap.append(typeCell(type, true), input, remove);
    list.append(wrap);
  }
  if (!state.order.length) list.append(make('p', 'empty-text', 'Add a box type to start planning your load.'));
  const used = new Set(state.order.map(item => item.id));
  const available = state.types.filter(type => !used.has(type.id));
  const picker = $('order-type');
  const placeholder = make('option', '', available.length ? 'Select a box type…' : state.types.length ?
    'All box types added' : 'Create a box type first');
  placeholder.value = '';
  picker.replaceChildren(placeholder);
  for (const type of available) {
    const option = make('option', '', type.code + ' · ' + type.name);
    option.value = type.id;
    picker.append(option);
  }
  picker.disabled = !available.length;
  $('add-order').disabled = !available.length;
  $('clear-order').hidden = !state.order.length;
  updateOrderTotal();
}
function renderMaster() {
  const table = $('master-list');
  table.replaceChildren();
  for (const type of state.types) {
    const row = make('tr');
    addCell(row, typeCell(type));
    addCell(row, type.code);
    addCell(row, sizeLabel(type));
    addCell(row, decimal(volume(type), 3) + ' m³');
    const actions = addCell(row, '');
    actions.append(
      iconButton('pencil', 'Edit ' + type.name, () => openTypeDialog(type)),
      iconButton('trash-2', 'Delete ' + type.name, () => {
        deleteId = type.id;
        $('delete-error').textContent = '';
        $('delete-description').textContent = type.name + ' (' + type.code + ') will also be removed from the current load if it is in use.';
        $('delete-dialog').showModal();
      }, 'remove'),
    );
    table.append(row);
  }
  if (!state.types.length) emptyRow(table, 5, 'No box types yet. Select Add box type to create one.');
  $('new-type').disabled = state.types.length >= limits.types;
}
function renderResult() {
  const container = selectedContainer();
  const result = snapshot?.result;
  const rows = (snapshot?.input ?? []).map(item => ({
    ...item, ...matchedTypes.get(item.id), length: item.length, width: item.width, height: item.height,
  }));
  const count = new Map();
  for (const box of result?.boxes ?? []) count.set(box.id, (count.get(box.id) ?? 0) + 1);
  const requested = rows.reduce((total, row) => total + row.quantity, 0);
  const packed = result?.boxes.length ?? 0;
  const rate = (result?.volume ?? 0) * 100 / (container.length * container.width * container.height);
  $('util-value').textContent = result ? decimal(rate) + '%' : '—';
  $('util-bar').style.width = rate + '%';
  $('util-meter').setAttribute('aria-valuenow', String(rate));
  $('volume-value').textContent = result ? decimal(result.volume / 1e9, 2) : '—';
  $('packed-value').textContent = result ? num.format(packed) : '—';
  $('packed-sub').textContent = result ? 'Out of ' + boxCount(requested) + ' requested' : 'Boxes inside the container';
  $('packed-value').nextElementSibling.textContent = packed === 1 ? 'box' : 'boxes';
  $('unpacked-value').nextElementSibling.textContent = requested - packed === 1 ? 'box' : 'boxes';
  $('unpacked-value').textContent = result ? num.format(requested - packed) : '—';
  $('unpacked-sub').textContent = result && requested === packed && requested ? 'All boxes fit' : 'Remaining from the load list';
  $('view-status').textContent = changed && result ? 'PREVIOUS RESULT' : container.label.toUpperCase();
  $('stage-message').hidden = Boolean(packed);
  $('stage-message').textContent = activeRun ? 'Calculating layout…' :
    !totalOrder() ? 'Add boxes to see the layout.' :
    result && !changed ? 'None of the boxes fit in this container.' : 'Optimize the load to see the layout.';
  $('download').disabled = !result || changed || !rows.length;
  const legend = $('legend');
  const table = $('results-list');
  legend.replaceChildren();
  table.replaceChildren();
  for (const type of rows) {
    const loaded = count.get(type.id) ?? 0;
    const left = type.quantity - loaded;
    if (loaded) {
      const filter = make('button');
      filter.type = 'button';
      filter.append(chip(type.color), type.name);
      filter.title = num.format(loaded) + ' of ' + num.format(type.quantity) + ' packed';
      filter.setAttribute('aria-pressed', String(!hidden.has(type.id)));
      filter.addEventListener('click', () => {
        if (!hidden.delete(type.id)) hidden.add(type.id);
        filter.setAttribute('aria-pressed', String(!hidden.has(type.id)));
        viewer.setHidden(hidden);
      });
      legend.append(filter);
    } else {
      const entry = make('span', 'legend-unpacked');
      entry.append(chip(type.color), type.name, make('small', '', '0 packed'));
      legend.append(entry);
    }
    const row = make('tr');
    addCell(row, typeCell(type));
    addCell(row, sizeLabel(type));
    addCell(row, num.format(type.quantity));
    addCell(row, num.format(loaded));
    addCell(row, num.format(left), left ? 'remain' : undefined);
    addCell(row, decimal(volume(type) * loaded, 2) + ' m³');
    table.append(row);
  }
  if (!rows.length) emptyRow(table, 6, 'Load results will appear here.');
  viewer.setBoxes(result?.boxes ?? [], new Map(rows.map(type => [type.id, type.color])));
}

function openTypeDialog(type) {
  editedId = type?.id ?? null;
  $('type-dialog-title').textContent = type ? 'Edit box type' : 'Add box type';
  $('type-error').textContent = '';
  const form = $('type-form');
  form.reset();
  const used = new Set(state.types.filter(row => row.id !== editedId).map(row => row.color.toUpperCase()));
  let color = type?.color ?? palette.find(color => !used.has(color));
  while (!color || used.has(color)) {
    color = '#' + backupCode().slice(0, 6).toUpperCase();
  }
  for (const index of ['name', 'code']) form.elements.namedItem(index).value = type?.[index] ?? '';
  for (const index of ['length', 'width', 'height']) form.elements.namedItem(index).value = type ? type[index] / 10 : '';
  const picker = form.elements.color;
  picker.value = color;
  const swatches = $('swatches');
  swatches.replaceChildren();
  function updateSelection() {
    for (const button of swatches.children) {
      button.setAttribute('aria-pressed', String(button.dataset.color === picker.value.toUpperCase()));
    }
  }
  for (const entry of palette) {
    const button = make('button', 'swatch');
    button.type = 'button';
    button.dataset.color = entry;
    button.setAttribute('aria-label', 'Color ' + entry);
    button.style.setProperty('--swatch', entry);
    button.disabled = used.has(entry);
    button.addEventListener('click', () => { picker.value = entry; updateSelection(); });
    swatches.append(button);
  }
  picker.oninput = updateSelection;
  updateSelection();
  $('type-dialog').showModal();
}
function showPage(page) {
  const master = page === 'master';
  $('master-page').hidden = !master;
  $('plan-page').hidden = master;
  $('container-picker').hidden = master;
  $('container-picker').open = false;
  for (const [id, active] of [['nav-plan', !master], ['nav-master', master]]) {
    $(id).classList.toggle('is-active', active);
    if (active) $(id).setAttribute('aria-current', 'page');
    else $(id).removeAttribute('aria-current');
  }
}
async function applyMaster(next, button, errorBox, dialog, notice) {
  button.disabled = true;
  try {
    await save(next);
    state = next;
    updateTypeIndex();
    renderMaster();
    renderPlan();
    changed = snapshot?.signature !== inputSignature(cargo());
    renderResult();
    if (changed) status('Box types changed. Optimize the load again.');
    dialog.close();
    toast(notice);
  } catch (error) {
    errorBox.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

async function solve(input, container, signal, onProgress) {
  const { optimizeSteps } = await import('./engine/solve.mjs');
  signal.throwIfAborted();
  const steps = optimizeSteps(input, { container });
  let step = steps.next();
  while (!step.done) {
    onProgress(step.value);
    await new Promise(resolve => setTimeout(resolve, 20));
    signal.throwIfAborted();
    step = steps.next();
  }
  return step.value;
}
async function run({ persist = false } = {}) {
  const input = cargo();
  const container = selectedContainer();
  const signature = inputSignature(input, container);
  const saving = persist ? save().then(() => null, error => error) : Promise.resolve(null);
  activeRun?.abort();
  activeRun = new AbortController();
  const { signal } = activeRun;
  updateOrderTotal();
  $('optimize').querySelector('span').textContent = 'Calculating layout…';
  renderResult();
  status('Comparing packing layouts…');
  try {
    const result = input.length ? await solve(input, container, signal,
      value => status('Calculating layout · ' + value + '%')) : emptyResult;
    const saveError = await saving;
    if (signal.aborted) return;
    if (signature !== inputSignature(cargo())) {
      status('The load has changed. Optimize it again.');
      return;
    }
    snapshot = { result, input, signature };
    changed = false;
    hidden = new Set();
    viewer.setHidden(hidden);
    viewer.setCut(100);
    $('layer').value = 100;
    $('layer-label').textContent = '100%';
    status(saveError ? saveError.message : input.length ? 'Load optimized · ' + result.engine : 'Your load list is empty.', Boolean(saveError));
  } catch (error) {
    if (!signal.aborted) status(error.message + ' Please try again.', true);
  } finally {
    if (!signal.aborted) {
      activeRun = null;
      $('optimize').querySelector('span').textContent = 'Optimize load';
      updateOrderTotal();
      renderResult();
    }
  }
}

const viewer = createViewer($('viewer'), $('viewer-floor'), $('viewer-cargo'), view => {
  for (const button of document.querySelectorAll('[data-view]')) {
    button.setAttribute('aria-pressed', String(button.dataset.view === view));
  }
});

const containerPicker = $('container-picker');
const containerTrigger = $('container-trigger');
const containerDialog = $('container-dialog');
const containerFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
const dimensionLabel = container => dimensions.map(side => containerFormat.format(container[side] / 1000)).join(' × ') + ' m';

function renderContainer() {
  const container = selectedContainer();
  $('container-name').textContent = container.label;
  $('container-dimensions').textContent = dimensionLabel(container);
  containerTrigger.setAttribute('aria-label', 'Choose a container, ' + container.label);
  $('capacity-value').textContent = decimal(volume(container), 2);
  viewer.setContainer(container);

  const options = $('container-options');
  options.replaceChildren();
  for (const preset of [...containerPresets, { id: 'custom', label: 'Custom size' }]) {
    const custom = preset.id === 'custom';
    const selected = preset.id === container.id;
    const button = make('button', 'equipment-option');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(selected));
    const copy = make('span');
    copy.append(make('b', '', preset.label), make('small', '',
      custom ? selected ? dimensionLabel(container) : 'Enter the inside dimensions' : dimensionLabel(preset)));
    button.append(icon(custom ? 'pencil' : 'container'), copy);
    if (selected) button.append(icon('check'));
    button.onclick = () => {
      containerPicker.open = false;
      containerTrigger.focus();
      if (custom) openContainerDialog();
      else chooseContainer(preset.id);
    };
    const item = make('li');
    item.append(button);
    options.append(item);
  }
}

function chooseContainer(selection) {
  if (JSON.stringify(state.container) === JSON.stringify(selection)) return;
  state.container = selection;
  snapshot = null;
  changed = false;
  renderContainer();
  run({ persist: true });
}

function openContainerDialog() {
  const container = selectedContainer();
  const form = $('container-form');
  form.reset();
  $('container-error').textContent = '';
  if (container.id === 'custom') {
    for (const side of dimensions) {
      form.elements.namedItem(side).value = containerFormat.format(container[side] / 1000);
    }
  }
  containerDialog.showModal();
}

containerPicker.addEventListener('keydown', event => {
  if (event.key === 'Escape' && containerPicker.open) {
    event.preventDefault();
    containerPicker.open = false;
    containerTrigger.focus();
    return;
  }
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  event.preventDefault();
  containerPicker.open = true;
  const buttons = [...$('container-options').querySelectorAll('button')];
  if (!buttons.length) return;
  const index = buttons.indexOf(document.activeElement);
  const next = event.key === 'ArrowDown' ? index + 1 : index < 0 ? buttons.length - 1 : index - 1;
  buttons[(next + buttons.length) % buttons.length].focus();
});
document.addEventListener('click', event => {
  if (!containerPicker.contains(event.target)) containerPicker.open = false;
});
containerPicker.addEventListener('focusout', event => {
  if (event.relatedTarget && !containerPicker.contains(event.relatedTarget)) containerPicker.open = false;
});
containerDialog.addEventListener('close', () => containerTrigger.focus());
$('apply-container').onclick = event => {
  event.preventDefault();
  const form = event.currentTarget.form;
  if (!form.reportValidity()) return;
  const custom = Object.fromEntries(dimensions.map(side => {
    const value = form.elements.namedItem(side).value.trim();
    const meters = /^(?:\d{1,2}(?:[.,]\d{1,3})?|[.,]\d{1,3})$/.test(value) ? Number(value.replace(',', '.')) : NaN;
    return [side, Math.round(meters * 1000)];
  }));
  if (!resolveContainer(custom)) {
    $('container-error').textContent = 'Enter dimensions from ' + containerFormat.format(containerLimits.minSide / 1000) +
      '–' + containerFormat.format(containerLimits.maxSide / 1000) + ' m with up to three decimal places.';
    return;
  }
  containerDialog.close();
  chooseContainer(custom);
};

for (const button of document.querySelectorAll('[data-view]')) button.onclick = () => viewer.preset(button.dataset.view);
$('zoom-in').onclick = () => viewer.zoomBy(1.16);
$('zoom-out').onclick = () => viewer.zoomBy(1 / 1.16);
$('reset-view').onclick = () => viewer.preset('iso');

const visualization = $('visualization');
const viewerDialog = $('viewer-dialog');
const fullscreenButton = $('fullscreen-view');
const viewerPosition = document.createComment('Container view position');

function updateFullscreen() {
  const expanded = document.fullscreenElement === visualization || viewerDialog.open;
  const label = expanded ? 'Exit fullscreen' : 'Fullscreen';
  visualization.classList.toggle('is-expanded', expanded);
  fullscreenButton.title = label;
  fullscreenButton.setAttribute('aria-label', label);
  fullscreenButton.firstElementChild.classList.toggle('i-maximize', !expanded);
  fullscreenButton.firstElementChild.classList.toggle('i-minimize', expanded);
}

document.addEventListener('fullscreenchange', updateFullscreen);
viewerDialog.addEventListener('close', () => {
  viewerPosition.replaceWith(visualization);
  updateFullscreen();
  fullscreenButton.focus({ preventScroll: true });
});
fullscreenButton.onclick = async () => {
  if (document.fullscreenElement === visualization) {
    await document.exitFullscreen();
    return;
  }
  if (viewerDialog.open) {
    viewerDialog.close();
    return;
  }
  if (document.fullscreenEnabled && visualization.requestFullscreen) {
    try {
      await visualization.requestFullscreen();
      return;
    } catch {
      // Use the viewport when the browser declines native fullscreen.
    }
  }
  visualization.replaceWith(viewerPosition);
  viewerDialog.append(visualization);
  viewerDialog.showModal();
  updateFullscreen();
  fullscreenButton.focus({ preventScroll: true });
};

$('toggle-frame').onclick = event => {
  const button = event.currentTarget;
  const visible = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(visible));
  viewer.setFrame(visible);
};
$('layer').oninput = event => {
  $('layer-label').textContent = event.target.value + '%';
  viewer.setCut(Number(event.target.value));
};
$('nav-plan').onclick = () => showPage('plan');
$('nav-master').onclick = () => showPage('master');
$('brand-home').onclick = event => { event.preventDefault(); showPage('plan'); };
$('add-order').onclick = () => {
  const id = $('order-type').value;
  if (!id) { $('order-type').focus(); return; }
  if (totalOrder() >= limits.quantity) {
    status('The load limit is ' + num.format(limits.quantity) + ' boxes.', true);
    return;
  }
  state.order.push({ id, quantity: 1 });
  renderPlan();
  orderChanged();
  [...document.querySelectorAll('.quantity')].at(-1)?.select();
};
$('clear-order').onclick = () => {
  $('clear-dialog').showModal();
};
$('confirm-clear').onclick = () => {
  $('clear-dialog').close();
  state.order = [];
  renderPlan();
  snapshot = null;
  changed = false;
  renderResult();
  status('Your load list is empty.');
  save().catch(error => status(error.message, true));
};
$('optimize').onclick = () => run({ persist: true });
$('new-type').onclick = () => openTypeDialog();
for (const button of document.querySelectorAll('[data-close]')) button.onclick = () => $(button.dataset.close).close();
// The published sandbox blocks form submission before the submit event.
$('save-type').onclick = event => {
  event.preventDefault();
  const button = event.currentTarget;
  const form = button.form;
  if (!form.reportValidity()) return;
  const name = form.elements.name.value.trim();
  const code = form.elements.code.value.trim().toUpperCase();
  const color = form.elements.color.value.toUpperCase();
  const duplicate = state.types.filter(type => type.id !== editedId);
  const errorBox = $('type-error');
  if (!name) { errorBox.textContent = 'Enter a name for this box type.'; return; }
  if (duplicate.some(type => type.code.toUpperCase() === code)) { errorBox.textContent = 'Another box type already uses that code.'; return; }
  if (duplicate.some(type => type.color.toUpperCase() === color)) { errorBox.textContent = 'Choose a different color for each box type.'; return; }
  const type = { id: editedId ?? backupCode(), name, code, color };
  for (const side of ['length', 'width', 'height']) type[side] = Math.round(form.elements.namedItem(side).valueAsNumber * 10);
  const types = editedId ? state.types.map(row => row.id === editedId ? type : row) : [...state.types, type];
  applyMaster({ ...state, types }, button, errorBox, $('type-dialog'), 'Box type saved.');
};
$('confirm-delete').onclick = event => applyMaster({
  ...state,
  types: state.types.filter(row => row.id !== deleteId),
  order: state.order.filter(row => row.id !== deleteId),
}, event.currentTarget, $('delete-error'), $('delete-dialog'), 'Box type deleted.');
$('download').onclick = () => {
  if (!snapshot || changed) return;
  const counts = new Map();
  for (const box of snapshot.result.boxes) counts.set(box.id, (counts.get(box.id) ?? 0) + 1);
  const rows = [['Code', 'Box type', 'Length (cm)', 'Width (cm)', 'Height (cm)', 'Requested', 'Packed', 'Remaining', 'Packed volume (m³)']];
  for (const row of snapshot.input) {
    const type = matchedTypes.get(row.id) ?? row;
    const count = counts.get(row.id) ?? 0;
    rows.push([type.code, type.name, type.length / 10, type.width / 10, type.height / 10,
      row.quantity, count, row.quantity - count, (volume(type) * count).toFixed(3)]);
  }
  const escaped = field => {
    const value = String(field);
    return '"' + (/^[\s=+@-]/.test(value) ? "'" : '') + value.replaceAll('"', '""') + '"';
  };
  const csv = rows.map(row => row.map(escaped).join(',')).join('\r\n');
  $('csv-content').value = csv;
  $('copy-csv').textContent = 'Copy';
  $('csv-dialog').showModal();
  $('csv-content').select();
};

$('copy-csv').onclick = async () => {
  const value = $('csv-content');
  value.select();
  try {
    await navigator.clipboard.writeText(value.value);
    $('copy-csv').textContent = 'Copied';
  } catch {
    $('copy-csv').textContent = document.execCommand('copy') ? 'Copied' : 'Copy manually';
  }
};

async function init() {
  const access = hashToken();
  let loadError;
  if (access) {
    status('Opening workspace…');
    try {
      const data = await workspaceRequest('GET', access);
      const selection = data.container ?? legacyContainerId;
      state = { types: data.types, order: data.order, container: resolveContainer(selection) ? selection : legacyContainerId };
      persisted = JSON.stringify(state);
      token = access;
      revision = data.revision;
    } catch (error) {
      loadError = error;
    }
  }
  ready = true;
  updateTypeIndex();
  renderContainer();
  renderPlan();
  renderMaster();
  if (token && JSON.stringify(state) !== JSON.stringify(demo)) {
    await run();
    return;
  }
  try {
    const input = cargo();
    const signature = inputSignature(input);
    const result = await fetch(new URL('./demo.json', import.meta.url)).then(response => response.json());
    if (activeRun || signature !== inputSignature(cargo())) return;
    snapshot = { result, input, signature };
    changed = false;
    renderResult();
    status(loadError?.message ?? '', Boolean(loadError));
  } catch {
    renderResult();
    status('Could not load the example. Select Optimize load to see the layout.', true);
  }
}
init();
