(() => {
  'use strict';

  if (new URLSearchParams(window.location.search).get('view') === 'explore') return;

  const svgNS = 'http://www.w3.org/2000/svg';
  const dayFormat = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  });
  const countFormat = new Intl.NumberFormat('en-US');
  const accent = 'var(--case-accent, var(--blue, #2454a6))';
  const step = 10;
  const base = 42;

  function addShape(parent, name, attributes) {
    const shape = document.createElementNS(svgNS, name);
    for (const [key, value] of Object.entries(attributes)) shape.setAttribute(key, value);
    parent.append(shape);
    return shape;
  }

  function render(card, series) {
    const plot = card.querySelector('.case-plot');
    const reading = card.querySelector('.case-reading');
    if (!plot || !reading || !series?.days?.length) return;
    const days = series.days;
    const dates = days.map(day => dayFormat.format(new Date(day.date.slice(0, 10) + 'T00:00:00Z')));
    const observed = day => Number.isFinite(day.posts) && day.posts >= 0;
    const peakPosts = Number.isFinite(series.peakPosts) ? series.peakPosts :
      Math.max(...days.filter(observed).map(day => day.posts));
    let peakIndex = days.findIndex(day => observed(day) && day.date === series.peakDate);
    if (peakIndex < 0) peakIndex = Math.max(0, days.findIndex(day => observed(day) && day.posts === peakPosts));

    const title = card.querySelector('h3,h2')?.textContent.trim() || 'this event';
    plot.setAttribute('role', 'slider');
    plot.setAttribute('aria-label', 'Day in ' + title + ', UTC post counts');
    plot.setAttribute('aria-description', 'Use the left and right arrow keys to change day. Home and End jump to the first and last day. Escape returns to the peak.');
    plot.setAttribute('aria-orientation', 'horizontal');
    plot.setAttribute('aria-valuemin', '1');
    plot.setAttribute('aria-valuemax', String(days.length));
    plot.tabIndex = 0;
    plot.style.touchAction = 'pan-y';
    reading.setAttribute('aria-live', 'off');
    const start = card.querySelector('.case-start');
    const end = card.querySelector('.case-end');
    if (start) start.textContent = dates[0];
    if (end) end.textContent = dates[dates.length - 1];

    const svg = addShape(plot, 'svg', {
      class: 'case-plot-svg', width: '100%', height: 48, viewBox: '0 0 ' + days.length * step + ' 48',
      preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false'
    });
    svg.style.display = 'block';
    const cursor = addShape(svg, 'rect', {
      class: 'case-cursor', y: 0, width: step, height: 48, fill: accent, 'fill-opacity': .1
    });
    const bars = days.map((day, index) => {
      const missing = !observed(day);
      const peak = !missing && day.posts === peakPosts;
      const height = missing ? 4 : Math.max(1, day.posts / (peakPosts || 1) * (base - 2));
      return addShape(svg, 'rect', {
        class: 'case-bar' + (missing ? ' is-missing' : peak ? ' is-peak' : ''),
        x: index * step + 1.3, y: base - height, width: step - 2.6, height,
        fill: missing ? 'none' : accent, 'fill-opacity': peak ? 1 : .47,
        stroke: missing ? '#7b8697' : 'none', 'stroke-width': 1,
        'vector-effect': 'non-scaling-stroke'
      });
    });
    const marker = addShape(svg, 'rect', {
      class: 'case-marker', y: 45, width: step - 2, height: 2, fill: 'var(--ink, #14213d)'
    });
    let selected = -1;

    function select(index) {
      index = Math.min(days.length - 1, Math.max(0, index));
      if (selected === index) return;
      if (selected >= 0) bars[selected].classList.remove('is-selected');
      selected = index;
      const day = days[index];
      const detail = observed(day) ?
        countFormat.format(day.posts) + (day.posts === 1 ? ' post' : ' posts') +
          (day.posts === peakPosts ? ' · Peak day' : '') : 'Incomplete day';
      const value = dates[index] + ' · ' + detail;
      bars[index].classList.add('is-selected');
      cursor.setAttribute('x', index * step);
      marker.setAttribute('x', index * step + 1);
      plot.setAttribute('aria-valuenow', index + 1);
      plot.setAttribute('aria-valuetext', value);
      reading.textContent = value;
    }

    function selectAt(x) {
      const bounds = svg.getBoundingClientRect();
      if (bounds.width) select(Math.floor((x - bounds.left) / bounds.width * days.length));
    }

    plot.addEventListener('keydown', event => {
      const targets = { ArrowLeft: selected - 1, ArrowRight: selected + 1,
        Home: 0, End: days.length - 1, Escape: peakIndex };
      if (!Object.hasOwn(targets, event.key)) return;
      event.preventDefault();
      select(targets[event.key]);
    });

    let pointer = null;
    plot.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, scrubbing: event.pointerType !== 'touch' };
      if (pointer.scrubbing) {
        plot.setPointerCapture(pointer.id);
        selectAt(event.clientX);
      }
    });
    plot.addEventListener('pointermove', event => {
      if (!pointer || pointer.id !== event.pointerId) return;
      if (!pointer.scrubbing) {
        const dx = Math.abs(event.clientX - pointer.x);
        const dy = Math.abs(event.clientY - pointer.y);
        if (Math.max(dx, dy) < 5) return;
        if (dy > dx) { pointer = null; return; }
        pointer.scrubbing = true;
        plot.setPointerCapture(event.pointerId);
      }
      selectAt(event.clientX);
    });
    plot.addEventListener('pointerup', event => {
      if (pointer?.id !== event.pointerId) return;
      selectAt(event.clientX);
      pointer = null;
    });
    plot.addEventListener('pointercancel', event => {
      if (pointer?.id === event.pointerId) pointer = null;
    });
    select(peakIndex);
  }

  for (const card of document.querySelectorAll('article[data-case-id]')) {
    render(card, window.SURGE_CASES?.[card.dataset.caseId]);
  }
})();
