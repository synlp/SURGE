(() => {
  'use strict';

  function init() {
    const get = id => document.getElementById(id);
    const panel = get('family-panel');
    const catalog = window.SURGE_CATALOG;
    if (!panel || !catalog?.events?.length) return;

    const grid = get('family-grid');
    const years = get('catalog-years');
    const period = get('catalog-period');
    const readout = get('family-readout');
    const details = get('catalog-matches');
    const list = get('match-list');
    const previous = get('match-prev');
    const next = get('match-next');
    const familyButtons = Array.from(panel.querySelectorAll('button.family-key[data-family]'));
    const pageSize = 5;
    const ns = 'http://www.w3.org/2000/svg';
    const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    const month = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
    const share = new Intl.NumberFormat('en-GB', { style: 'percent', maximumFractionDigits: 1 });
    const events = [...catalog.events].sort((a, b) =>
      b.start.localeCompare(a.start) || a.title.localeCompare(b.title, 'en') || a.id.localeCompare(b.id));
    function countByYear(records) {
      const counts = new Map();
      for (const event of records) {
        const year = event.start.slice(0, 4);
        counts.set(year, (counts.get(year) || 0) + 1);
      }
      return counts;
    }
    const yearCounts = countByYear(events);
    const calendarYears = [...yearCounts.keys()].sort();
    const largestYear = Math.max(...yearCounts.values());
    const svg = document.createElementNS(ns, 'svg');
    const rows = Math.ceil(events.length / 27);
    svg.setAttribute('viewBox', '0 0 270 ' + rows * 10);
    svg.setAttribute('width', '270');
    svg.setAttribute('height', rows * 10);
    svg.setAttribute('focusable', 'false');
    svg.style.cssText = 'display:block;width:100%;height:auto';
    grid.setAttribute('aria-hidden', 'true');
    readout.setAttribute('aria-live', 'polite');
    readout.setAttribute('aria-atomic', 'true');
    panel.classList.add('enhanced');

    function node(tag, className, text) {
      const el = document.createElement(tag);
      if (className) el.className = className;
      if (text !== undefined) el.textContent = text;
      return el;
    }
    const dateLabel = start => date.format(new Date(start + 'T00:00:00Z'));
    const eventCount = n => n + (n === 1 ? ' event' : ' events');
    let year = 'all', family = null, page = 0, pickedId = null;
    let inYear = events, matches = events;

    const yearButtons = ['all', ...calendarYears].map(value => {
      const all = value === 'all';
      const count = all ? events.length : yearCounts.get(value);
      const button = node('button', 'year-key');
      button.type = 'button';
      button.dataset.year = value;
      button.style.setProperty('--bar', (all ? 0 : 100 * count / largestYear) + '%');
      const label = all ? 'All years' : value;
      button.append(node('span', 'year-label', label), node('span', 'year-count', count));
      button.addEventListener('click', () => {
        year = value;
        renderYear();
      });
      return button;
    });
    years.replaceChildren(...yearButtons);
    const families = familyButtons.map(button => {
      button.disabled = false;
      const style = getComputedStyle(button);
      const familyEvents = events.filter(event => event.family === button.dataset.family);
      const item = {
        id: button.dataset.family, label: button.dataset.label, button,
        total: familyEvents.length, byYear: countByYear(familyEvents),
        color: style.getPropertyValue('--family').trim() || style.color
      };
      button.addEventListener('click', () => chooseFamily(item === family ? null : item));
      return item;
    });

    function renderPage() {
      const pages = Math.max(1, Math.ceil(matches.length / pageSize));
      const lastPicked = svg.querySelector('.is-picked');
      if (lastPicked) lastPicked.classList.remove('is-picked');
      if (pickedId) svg.querySelector('[data-event-id="' + CSS.escape(pickedId) + '"]')?.classList.add('is-picked');
      previous.disabled = page === 0;
      next.disabled = page >= pages - 1;
      get('match-page').textContent = 'Page ' + (page + 1) + ' of ' + pages;
      if (!details.open) {
        list.replaceChildren();
        return;
      }
      const items = matches.slice(page * pageSize, (page + 1) * pageSize).map(event => {
        const item = node('li', event.id === pickedId ? 'is-picked' : '');
        const link = node('a', '', event.title);
        link.href = 'https://synlp.github.io/SURGE/live/event.html?id=' + encodeURIComponent(event.id);
        const time = node('time', '', dateLabel(event.start));
        time.dateTime = event.start;
        item.append(link, time);
        return item;
      });
      list.replaceChildren(...items);
    }

    function chooseFamily(selected, eventId = null) {
      family = selected;
      matches = family ? inYear.filter(event => event.family === family.id) : inYear;
      pickedId = eventId;
      const index = pickedId ? matches.findIndex(event => event.id === pickedId) : 0;
      page = Math.floor(Math.max(0, index) / pageSize);
      for (const item of families) item.button.setAttribute('aria-pressed', String(family === item));
      const caption = get('year-caption');
      if (caption) caption.textContent = (family ? family.label : 'Observation windows') + ' by start year';
      for (const button of yearButtons) {
        const value = button.dataset.year;
        const all = value === 'all';
        const total = all ? events.length : yearCounts.get(value);
        const count = family ? (all ? family.total : (family.byYear.get(value) || 0)) : total;
        button.querySelector('.year-count').textContent = count;
        button.style.setProperty('--family-share', 100 * count / total + '%');
        if (family) button.style.setProperty('--year-color', family.color);
        else button.style.removeProperty('--year-color');
        const scope = all ? 'All years' : value;
        const denominator = family ? total : events.length;
        const description = scope + (family ? ', ' + family.label : '') + ', ' + count + ' of ' +
          eventCount(denominator) + ' (' + share.format(count / denominator) + ')';
        button.setAttribute('aria-label', description);
        button.title = description;
      }
      for (const cell of svg.querySelectorAll('[data-family]')) {
        const muted = Boolean(family && family.id !== cell.dataset.family);
        cell.toggleAttribute('data-muted', muted);
        cell.setAttribute('opacity', muted ? '0.15' : '1');
      }
      readout.textContent = family
        ? family.label + ' · ' + matches.length + ' of ' + eventCount(inYear.length) + ' (' + share.format(matches.length / inYear.length) + ')'
        : 'One square per event. Pick a family or click a square.';
      get('match-label').textContent = 'Browse ' + eventCount(matches.length) + (family ? ' · ' + family.label : '');
      renderPage();
    }

    function renderYear(eventId = null) {
      inYear = year === 'all' ? events : events.filter(event => event.start.startsWith(year + '-'));
      for (const button of yearButtons) button.setAttribute('aria-pressed', String(button.dataset.year === year));
      const displayed = [];
      for (const item of families) {
        const familyEvents = inYear.filter(event => event.family === item.id);
        const count = familyEvents.length;
        item.button.querySelector('b').textContent = count;
        item.button.dataset.count = count;
        item.button.disabled = count === 0;
        item.button.setAttribute('aria-label', item.label + ', ' + eventCount(count));
        if (!count && family === item) family = null;
        for (const event of familyEvents) displayed.push({ event, item });
      }
      const cells = document.createDocumentFragment();
      for (let i = 0; i < events.length; i++) {
        const square = document.createElementNS(ns, 'rect');
        square.setAttribute('class', 'catalog-cell');
        square.setAttribute('x', (i % 27) * 10 + 1);
        square.setAttribute('y', Math.floor(i / 27) * 10 + 1);
        square.setAttribute('width', '8');
        square.setAttribute('height', '8');
        if (i < displayed.length) {
          const { event, item } = displayed[i];
          square.dataset.family = item.id;
          square.dataset.eventId = event.id;
          square.setAttribute('fill', item.color);
          const tip = document.createElementNS(ns, 'title');
          tip.textContent = event.title + ' · Window starts ' + dateLabel(event.start);
          square.append(tip);
        } else {
          square.setAttribute('data-empty', '');
          square.setAttribute('fill', '#e4e9f0');
          square.setAttribute('pointer-events', 'none');
        }
        cells.append(square);
      }
      svg.replaceChildren(cells);
      const periodLabel = period.querySelector('a') || period;
      periodLabel.textContent = year === 'all'
        ? events.length + ' browsable events · ' + month.format(new Date(catalog.asOf)) + ' snapshot'
        : inYear.length + (inYear.length === 1 ? ' event window' : ' event windows') + ' starting in ' + year;
      if (year === catalog.asOf.slice(0, 4) && inYear.length) {
        periodLabel.append(', through ' + dayMonth.format(new Date(inYear[0].start + 'T00:00:00Z')));
      }
      chooseFamily(family, eventId);
    }

    for (const link of document.querySelectorAll('[data-locate-id]')) {
      const event = events.find(record => record.id === link.dataset.locateId);
      if (!event) continue;
      link.dataset.ready = '';
      link.addEventListener('click', click => {
        if (click.ctrlKey || click.metaKey || click.shiftKey || click.altKey) return;
        year = event.start.slice(0, 4);
        family = families.find(item => item.id === event.family);
        details.open = true;
        renderYear(event.id);
      });
    }
    svg.addEventListener('click', ev => {
      const cell = ev.target.closest('rect[data-event-id]');
      if (!cell) return;
      let nextFamily = family;
      if (family && family.id !== cell.dataset.family) nextFamily = families.find(item => item.id === cell.dataset.family);
      details.open = true;
      chooseFamily(nextFamily, cell.dataset.eventId);
    });
    details.addEventListener('toggle', renderPage);
    previous.addEventListener('click', () => { pickedId = null; page--; renderPage(); });
    next.addEventListener('click', () => { pickedId = null; page++; renderPage(); });
    panel.addEventListener('keydown', ev => {
      if (ev.key === 'Escape' && family) chooseFamily(null);
    });
    grid.replaceChildren(svg);
    grid.hidden = false;
    renderYear();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
