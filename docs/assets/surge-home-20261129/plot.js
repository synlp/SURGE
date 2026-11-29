(() => {
  'use strict';

  const svgNamespace = 'http://www.w3.org/2000/svg';
  const colors = ['#c8651b', '#2454a6', '#6e4aa6'];
  const chartHeight = 216;
  const paper = '#fff';
  const ink = '#14213d';
  const muted = '#5d677c';
  const font = 'Inter, ui-sans-serif, system-ui, sans-serif';
  const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const longDate = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const number = new Intl.NumberFormat('en-US');

  function make(parent, name, attrs, text) {
    const node = document.createElementNS(svgNamespace, name);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  }

  function tickScale(values) {
    const low = Math.min(0, ...values);
    const high = Math.max(0, ...values);
    const roughStep = Math.max(1, (high - low) / 3.7);
    const power = Math.pow(10, Math.floor(Math.log10(roughStep)));
    const step = Math.max(1, Math.ceil(power * [1, 2, 2.5, 5, 10].find(n => n * power >= roughStep)));
    const bottom = Math.floor(low / step) * step;
    const top = Math.max(bottom + step, Math.ceil(high / step) * step);
    const ticks = [];
    for (let value = bottom; value <= top; value += step) ticks.push(value);
    return { bottom, top, ticks };
  }

  function axisLabel(value) {
    const abs = Math.abs(value);
    if (abs < 1000) return String(value).replace('-', '−');
    const unit = abs >= 1000000 ? 1000000 : 1000;
    const size = Number((abs / unit).toFixed(2));
    return (value < 0 ? '−' : '') + size + (unit === 1000 ? 'k' : 'm');
  }

  function segments(points) {
    const result = [];
    let part = [];
    for (const point of points) {
      if (point) {
        part.push(point);
      } else if (part.length) {
        result.push(part);
        part = [];
      }
    }
    if (part.length) result.push(part);
    return result;
  }

  function pathFor(points) {
    return points.map(([x, y], index) => (index ? 'L' : 'M') + x.toFixed(2) + ',' + y.toFixed(2)).join(' ');
  }

  window.createReplayPlot = function createReplayPlot(element, callback) {
    const svg = document.createElementNS(svgNamespace, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.style.cssText = 'display:block;width:100%;height:216px;overflow:visible;font-variant-numeric:tabular-nums;';
    element.replaceChildren(svg);
    element.tabIndex = 0;
    element.setAttribute('role', 'slider');
    element.setAttribute('aria-orientation', 'horizontal');
    element.setAttribute('aria-label', 'Replay date');
    element.setAttribute('aria-description', 'Left and right change day. Up and down switch event. Home and End go to the first and last days.');
    element.style.touchAction = 'pan-y';
    element.style.cursor = 'crosshair';
    let state, layout, pointer, revision = 0;

    function draw() {
      if (!state) return;
      const { week, dayIndex, eventIndex, metric } = state;
      const dates = week.dates.map(d => new Date(d + 'T12:00:00Z'));
      const width = Math.max(160, Math.round(svg.getBoundingClientRect().width));
      svg.setAttribute('viewBox', '0 0 ' + width + ' ' + chartHeight);
      const left = width < 450 ? 35 : 42;
      const right = width - (width < 450 ? 14 : 22);
      const top = 24, bottom = chartHeight - 31;
      const series = week.events.map(event => event.days.map(day => day?.[metric]));
      const scale = tickScale(series.flat().filter(Number.isFinite));
      const x = i => dates.length > 1 ? left + (right - left) * i / (dates.length - 1) : (left + right) / 2;
      const y = value => bottom - (value - scale.bottom) * (bottom - top) / (scale.top - scale.bottom);
      const lines = series.map(values => values.map((value, i) => Number.isFinite(value) ? [x(i), y(value)] : null));
      layout = { width, left, right, top, bottom, lines };
      svg.replaceChildren();
      const grid = make(svg, 'g', { 'font-family': font, 'font-size': 11, fill: muted });
      for (const tick of scale.ticks) {
        const py = y(tick);
        make(grid, 'line', {
          x1: left, x2: right, y1: py, y2: py, stroke: tick === 0 ? '#8c98ad' : '#d8dee9',
          'stroke-width': 1, 'stroke-dasharray': tick === 0 ? '0' : '3 5'
        });
        make(grid, 'text', { x: left - 8, y: py + 3.5, 'text-anchor': 'end' }, axisLabel(tick));
      }
      for (let i = 0; i < dates.length; i++) {
        if (width < 380 && i % 2 && i !== dayIndex) continue;
        const active = i === dayIndex;
        const label = width < 450 ? String(dates[i].getUTCDate()) : shortDate.format(dates[i]);
        make(grid, 'text', { x: x(i), y: bottom + 20, 'text-anchor': 'middle', fill: active ? ink : muted,
          'font-weight': active ? 700 : 400 }, label);
      }

      const cursorX = x(dayIndex);
      const activeColor = colors[eventIndex % colors.length];
      for (const part of segments(lines[eventIndex])) {
        if (part.length < 2) continue;
        const firstX = part[0][0], lastX = part[part.length - 1][0];
        make(svg, 'path', { d: pathFor(part) + 'L' + lastX + ',' + y(0) + ' L' + firstX + ',' + y(0) + ' Z',
          fill: activeColor, 'fill-opacity': 0.075 });
      }
      make(svg, 'line', { x1: cursorX, x2: cursorX, y1: top - 2, y2: bottom,
        stroke: muted, 'stroke-width': 1, 'stroke-dasharray': '3 3' });

      // Draw the selected trajectory last so its stroke stays legible at crossings.
      const order = lines.map((_, i) => i).filter(i => i !== eventIndex).concat(eventIndex);
      for (const i of order) {
        const color = colors[i % colors.length];
        for (const part of segments(lines[i])) {
          make(svg, 'path', { d: pathFor(part), stroke: color, 'stroke-width': i === eventIndex ? 2.8 : 2.1,
            'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' });
          for (const [px, py] of part) {
            make(svg, 'circle', { cx: px, cy: py, r: i === eventIndex ? 2.8 : 2.1, fill: paper, stroke: color, 'stroke-width': 1.45 });
          }
        }
      }
      for (const i of order) {
        const point = lines[i][dayIndex];
        if (!point) continue;
        const active = i === eventIndex;
        make(svg, 'circle', { cx: point[0], cy: point[1], r: active ? 5.6 : 4,
          fill: active ? colors[i % colors.length] : paper, stroke: active ? paper : colors[i % colors.length],
          'stroke-width': active ? 2.3 : 1.7 });
      }
      const pillWidth = 60;
      const pillX = Math.max(0, Math.min(width - pillWidth, cursorX - pillWidth / 2));
      make(svg, 'rect', { x: pillX, y: 1, width: pillWidth, height: 18, rx: 3, fill: ink });
      make(svg, 'text', { x: pillX + pillWidth / 2, y: 14, fill: paper, 'font-family': font,
        'font-size': 11, 'font-weight': 600, 'text-anchor': 'middle' }, shortDate.format(dates[dayIndex]).toUpperCase());
      const event = week.events[eventIndex];
      const value = series[eventIndex][dayIndex];
      const reading = Number.isFinite(value) ? number.format(value) + (metric === 'delta' ? ' posts change' : ' posts') : 'no complete count';
      element.setAttribute('aria-valuemin', '1');
      element.setAttribute('aria-valuemax', String(dates.length));
      element.setAttribute('aria-valuenow', String(dayIndex + 1));
      element.setAttribute('aria-valuetext', longDate.format(dates[dayIndex]) + ', ' + event.name + ', ' + reading);
    }

    function render(next) {
      state = next;
      revision++;
      draw();
    }
    function select(day, event) {
      if (!state) return;
      const d = Math.max(0, Math.min(day, state.week.dates.length - 1));
      const e = event === undefined ? state.eventIndex : Math.max(0, Math.min(event, state.week.events.length - 1));
      if (d === state.dayIndex && e === state.eventIndex) return;
      const previous = revision;
      callback(d, event === undefined ? undefined : e);
      if (previous === revision) render({ ...state, dayIndex: d, eventIndex: e });
    }
    function pick(ev, hitTest, dragging) {
      if (!layout || !state) return;
      const rect = svg.getBoundingClientRect();
      const px = (ev.clientX - rect.left) * layout.width / rect.width;
      const py = (ev.clientY - rect.top) * chartHeight / rect.height;
      if (!dragging && (px < layout.left - 5 || px > layout.right + 5 || py < 0 || py > layout.bottom + 26)) return;
      const n = state.week.dates.length;
      const pos = Math.max(0, Math.min(n - 1, (px - layout.left) * (n - 1) / (layout.right - layout.left)));
      const idx = Math.round(pos);
      let event, nearest = ev.pointerType === 'touch' ? 20 : 12;
      if (hitTest) {
        for (let i = 0; i < layout.lines.length; i++) {
          const row = layout.lines[i], a = row[Math.floor(pos)], b = row[Math.ceil(pos)];
          if (!a || !b) continue;
          const expected = a[1] + (b[1] - a[1]) * (pos - Math.floor(pos));
          const distance = Math.abs(py - expected);
          if (distance < nearest || (distance === nearest && i === state.eventIndex)) {
            nearest = distance; event = i;
          }
        }
      }
      select(idx, event);
    }
    function down(ev) {
      if (!ev.isPrimary || ev.button !== 0) return;
      pointer = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, moved: false, vertical: false };
      element.setPointerCapture(ev.pointerId);
      if (ev.pointerType !== 'touch') {
        element.focus({ preventScroll: true });
        pick(ev, true, false);
      }
    }
    function move(ev) {
      if (!pointer || ev.pointerId !== pointer.id) {
        if (!pointer && ev.pointerType === 'mouse') pick(ev, false, false);
        return;
      }
      const dx = Math.abs(ev.clientX - pointer.x), dy = Math.abs(ev.clientY - pointer.y);
      if (!pointer.moved && Math.max(dx, dy) > 5) {
        pointer.moved = true;
        pointer.vertical = ev.pointerType === 'touch' && dy > dx;
      }
      if (pointer.moved && !pointer.vertical) pick(ev, false, true);
    }
    function up(ev) {
      if (!pointer || ev.pointerId !== pointer.id) return;
      if (!pointer.vertical) pick(ev, !pointer.moved, pointer.moved);
      pointer = null;
    }
    function cancel(ev) { if (pointer?.id === ev.pointerId) pointer = null; }
    function key(ev) {
      if (!state || ev.altKey || ev.ctrlKey || ev.metaKey) return;
      switch (ev.key) {
        case 'ArrowLeft': select(state.dayIndex - 1); break;
        case 'ArrowRight': select(state.dayIndex + 1); break;
        case 'Home': select(0); break;
        case 'End': select(state.week.dates.length - 1); break;
        case 'ArrowUp': select(state.dayIndex, state.eventIndex - 1); break;
        case 'ArrowDown': select(state.dayIndex, state.eventIndex + 1); break;
        default: return;
      }
      ev.preventDefault();
    }
    const listeners = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: cancel, lostpointercapture: cancel, keydown: key };
    for (const [name, fn] of Object.entries(listeners)) element.addEventListener(name, fn);
    const observer = new ResizeObserver(() => {
      if (Math.round(svg.getBoundingClientRect().width) !== layout?.width) draw();
    });
    observer.observe(element);
    return { render, destroy() {
      observer.disconnect();
      for (const [name, fn] of Object.entries(listeners)) element.removeEventListener(name, fn);
      element.replaceChildren();
    } };
  };
})();
