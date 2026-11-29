(() => {
  'use strict';

  const { weeks, source } = window.REPLAY_DATA;
  const colors = ['#c8651b', '#2454a6', '#6e4aa6'];
  const sentiments = [
    { key: 'positive', label: 'Positive', color: '#287455' },
    { key: 'neutral', label: 'Neutral', color: '#68768d' },
    { key: 'negative', label: 'Negative', color: '#b95b1a' }
  ];
  const $ = id => document.getElementById(id);
  const count = new Intl.NumberFormat('en-GB');
  const percent = new Intl.NumberFormat('en-GB', { style: 'percent', maximumFractionDigits: 1 });
  const dateFormat = options => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options });
  const shortDate = dateFormat({ day: 'numeric', month: 'short' });
  const stamp = dateFormat({ day: 'numeric', month: 'short', year: 'numeric' });
  const number = n => Number.isFinite(n) ? count.format(n) : '—';
  const change = n => Number.isFinite(n) && n !== 0 ? (n > 0 ? '+' : '−') + number(Math.abs(n)) : number(n);
  const direction = n => !Number.isFinite(n) ? 'missing' : n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
  const metrics = Array.from(document.querySelectorAll('[data-metric]'));
  const tabs = Array.from(document.querySelectorAll('[data-tab]'));
  const slider = $('day-slider');
  const panel = $('tab-body');
  const weekSelect = $('week-select');
  const legend = $('event-keys');
  const example = $('replay-example');
  let week = weeks[0], dayIndex = 3, eventIndex = 1, metric = 'posts', tab = 'activity';
  let playTimer = null;
  let binDay, binIndex = 0;

  function element(tag, className, content) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (content !== undefined) el.textContent = content;
    return el;
  }

  function renderKeys() {
    const keys = week.events.map((event, index) => {
      const button = element('button', 'event-key');
      button.type = 'button';
      button.style.setProperty('--series', colors[index % colors.length]);
      button.append(element('span', 'key-name', event.name), element('span', 'key-posts'), element('span', 'key-delta'));
      button.addEventListener('click', () => select(dayIndex, index));
      return button;
    });
    legend.replaceChildren(...keys);
  }

  function showActivity(day) {
    const restoreFocus = panel.contains(document.activeElement) && document.activeElement.matches('.bin');
    const chart = element('div', 'bin-chart');
    chart.setAttribute('role', 'group');
    chart.setAttribute('aria-label', 'Six-hour intervals in UTC. Use the left and right arrow keys to explore.');
    const reading = element('p', 'bin-reading evidence-note');
    reading.setAttribute('aria-live', 'polite');
    const maximum = Math.max(1, ...day.bins.filter(Number.isFinite));
    const ranges = source.hours.map((hour, i) => hour + ':00–' + (source.hours[i + 1] || '24') + ':00 UTC');
    function highlight(index, focus) {
      binIndex = index;
      Array.from(chart.children).forEach((button, i) => {
        button.setAttribute('aria-pressed', String(i === index));
        button.tabIndex = i === index ? 0 : -1;
      });
      const value = day.bins[index];
      let share = 'Daily share unavailable';
      if (day.posts === 0) share = 'No posts recorded that day';
      if (Number.isFinite(value) && day.posts > 0) share = percent.format(value / day.posts) + ' of daily posts';
      reading.replaceChildren(element('span', 'bin-summary', ranges[index] + ' · ' + share + '.'));
      const labels = day.binSentiment?.[index];
      if (labels && sentiments.every(s => Number.isFinite(labels[s.key]))) {
        const counts = sentiments.map(s => number(labels[s.key]) + ' ' + s.key).join(', ');
        reading.append(' ', element('span', 'bin-labels', 'Model labels · ' + counts + '.'));
      }
      if (focus) chart.children[index].focus({ preventScroll: true });
    }
    day.bins.forEach((value, i) => {
      const bin = element('button', 'bin');
      bin.type = 'button';
      const rail = element('span', 'bin-rail');
      const fill = element('span', 'bin-fill');
      fill.style.height = (Number.isFinite(value) ? 100 * value / maximum : 0) + '%';
      rail.setAttribute('aria-hidden', 'true');
      rail.append(fill);
      bin.title = ranges[i] + ' · ' + (Number.isFinite(value) ? number(value) + ' posts' : 'No count');
      bin.setAttribute('aria-label', bin.title);
      bin.append(element('span', 'bin-value', number(value)), rail, element('span', 'bin-label', source.hours[i] + ':00'));
      bin.addEventListener('click', () => { stop(); highlight(i, true); });
      bin.addEventListener('keydown', ev => {
        const n = day.bins.length;
        const target = { ArrowLeft: (i + n - 1) % n, ArrowRight: (i + 1) % n, Home: 0, End: n - 1 }[ev.key];
        if (target === undefined) return;
        ev.preventDefault();
        stop();
        highlight(target, true);
      });
      chart.append(bin);
    });
    panel.replaceChildren(chart, reading);
    highlight(binIndex, restoreFocus);
  }

  function showSentiment(day) {
    const s = day.sentiment;
    if (!s || !s.annotated) {
      const message = s ? 'The model assigned no sentiment labels to this day’s posts.' : 'The archive has no complete sentiment counts for this day.';
      panel.replaceChildren(element('p', 'evidence-note', message));
      return;
    }
    const track = element('div', 'sent-track');
    track.setAttribute('aria-hidden', 'true');
    const list = element('ul', 'sent-list');
    sentiments.forEach(({ key, label, color }) => {
      const share = s[key] / s.annotated;
      const segment = element('span');
      segment.style.width = (100 * share) + '%';
      segment.style.backgroundColor = color;
      const row = element('li');
      row.style.setProperty('--sent', color);
      row.title = number(s[key]) + ' labelled posts';
      row.append(element('span', '', label), ' ', element('b', '', percent.format(share)));
      track.append(segment);
      list.append(row);
    });
    const coverage = Number.isFinite(day.posts) && day.posts > 0
      ? number(s.annotated) + ' of ' + number(day.posts) + ' observed posts (' + percent.format(s.annotated / day.posts) + ')'
      : number(s.annotated) + ' observed posts';
    panel.replaceChildren(track, list, element('p', 'evidence-note', 'The model labelled ' + coverage + '. Shares use labelled posts.'));
  }

  function showPlace(event) {
    const place = window.REPLAY_PLACES[event.category];
    if (!place) {
      panel.replaceChildren(element('p', 'evidence-note', 'Location context is unavailable for this event.'));
      return;
    }
    const row = element('div', 'place-row');
    if (place.map) {
      const map = element('img');
      map.src = place.map;
      map.alt = '';
      row.append(map);
    }
    const copy = element('div', 'place-copy');
    const link = element('a', '', 'Official event source');
    link.href = place.href;
    copy.append(element('strong', '', place.label), element('span', '', place.role), link);
    row.append(copy);
    panel.replaceChildren(row, element('p', 'evidence-note', 'This location describes the event. The public counts include no author locations.'));
  }

  function renderTab() {
    const event = week.events[eventIndex];
    const day = event.days[dayIndex];
    if (day !== binDay) {
      binDay = day;
      const peak = Math.max(...day.bins.filter(Number.isFinite));
      binIndex = Math.max(0, day.bins.indexOf(peak));
    }
    tabs.forEach(button => {
      const active = button.dataset.tab === tab;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    panel.setAttribute('aria-labelledby', 'tab-' + tab);
    if (tab === 'activity') showActivity(day);
    if (tab === 'sentiment') showSentiment(day);
    if (tab === 'place') showPlace(event);
  }

  function dayReading() {
    const rows = week.events.map(e => ({ name: e.name, ...e.days[dayIndex] }));
    const leaders = field => {
      const observed = rows.filter(row => Number.isFinite(row[field]));
      const maximum = Math.max(...observed.map(row => row[field]));
      return observed.filter(row => row[field] === maximum);
    };
    const volume = leaders('posts'), rise = leaders('delta');
    if (!volume.length) return 'The archive has no complete daily totals for these events.';
    const subject = volume.map(e => e.name).join(' and ');
    const volumeText = subject + (volume.length > 1 ? ' shared the lead with ' : ' drew the most discussion with ') + number(volume[0].posts) + ' posts';
    if (!rise.length) return volumeText + '.';
    if (rise[0].delta <= 0) return volumeText + ', with no recorded increase across the featured events.';
    if (rise.length === 1 && volume.length === 1 && rise[0] === volume[0]) {
      return volumeText + ' and the largest daily gain (' + change(rise[0].delta) + ').';
    }
    const gainers = rise.map(e => e.name).join(' and ');
    return volumeText + ', while ' + gainers + (rise.length > 1 ? ' shared' : ' recorded') + ' the largest daily gain (' + change(rise[0].delta) + ').';
  }

  function syncPlay() {
    const playing = playTimer !== null;
    $('play').setAttribute('aria-pressed', String(playing));
    $('play-text').textContent = playing ? 'Pause' : 'Play week';
    $('play-icon').textContent = playing ? 'Ⅱ' : '▶';
  }

  function stop() {
    if (playTimer === null) return;
    clearInterval(playTimer);
    playTimer = null;
    syncPlay();
  }

  function select(day, index = eventIndex) {
    stop();
    dayIndex = day;
    eventIndex = index;
    render();
  }

  const plot = window.createReplayPlot($('plot'), select);
  function renderPlot() {
    if (!example || example.open) plot.render({ week, dayIndex, eventIndex, metric });
  }

  function render() {
    const event = week.events[eventIndex], day = event.days[dayIndex];
    const date = new Date(week.dates[dayIndex] + 'T00:00:00Z');
    const dayTitle = shortDate.format(date);
    weekSelect.value = week.id;
    slider.max = week.dates.length - 1;
    slider.value = dayIndex;
    slider.setAttribute('aria-valuetext', stamp.format(date));
    slider.style.setProperty('--progress', (100 * dayIndex / Math.max(1, week.dates.length - 1)) + '%');
    $('day-label').textContent = dayTitle;
    $('prev').disabled = dayIndex === 0;
    $('next').disabled = dayIndex === week.dates.length - 1;
    metrics.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.metric === metric)));
    $('plot-desc').textContent = metric === 'posts' ? 'Daily posts in the public archive' : 'Change in observed posts since the previous day';
    renderPlot();
    Array.from(legend.children).forEach((key, i) => {
      const row = week.events[i].days[dayIndex];
      key.setAttribute('aria-pressed', String(i === eventIndex));
      key.setAttribute('aria-label', week.events[i].name + ', ' + number(row.posts) + ' posts, daily change ' + change(row.delta));
      key.children[1].textContent = number(row.posts);
      key.children[2].textContent = change(row.delta);
      key.children[2].dataset.direction = direction(row.delta);
    });
    $('detail').style.setProperty('--series', colors[eventIndex % colors.length]);
    $('detail-date').textContent = stamp.format(date);
    $('detail-name').textContent = event.name;
    $('detail-posts').textContent = number(day.posts);
    $('detail-delta').textContent = change(day.delta);
    $('detail-delta').dataset.direction = direction(day.delta);
    $('event-link').href = event.href;
    $('source-data').href = event.sourceUrl;
    $('day-reading').textContent = dayReading();
    renderTab();
    $('announce').textContent = dayTitle + ', ' + event.name + ', ' + number(day.posts) + ' observed posts.';
  }

  weeks.forEach(w => {
    const option = element('option', '', w.title);
    option.value = w.id;
    weekSelect.append(option);
  });
  if (example) {
    function revealReplay() {
      if (location.hash === '#replay' || location.hash === '#replay-example') example.open = true;
    }
    example.addEventListener('toggle', () => {
      if (example.open) requestAnimationFrame(renderPlot);
      else stop();
    });
    window.addEventListener('hashchange', revealReplay);
    // A second click on the same fragment does not trigger hashchange.
    document.querySelectorAll('a[href="#replay"], a[href="#replay-example"]').forEach(link => {
      link.addEventListener('click', ev => {
        if (!ev.ctrlKey && !ev.metaKey && !ev.shiftKey && !ev.altKey) example.open = true;
      });
    });
    revealReplay();
  }
  weekSelect.addEventListener('change', () => {
    const previousEvent = week.events[eventIndex].id;
    week = weeks.find(w => w.id === weekSelect.value);
    renderKeys();
    select(Math.min(dayIndex, week.dates.length - 1), Math.max(0, week.events.findIndex(e => e.id === previousEvent)));
  });
  metrics.forEach(button => button.addEventListener('click', () => {
    metric = button.dataset.metric;
    render();
  }));
  tabs.forEach((button, i) => {
    button.addEventListener('click', () => { tab = button.dataset.tab; renderTab(); });
    button.addEventListener('keydown', ev => {
      const index = { ArrowLeft: (i + tabs.length - 1) % tabs.length, ArrowRight: (i + 1) % tabs.length, Home: 0, End: tabs.length - 1 }[ev.key];
      if (index === undefined) return;
      ev.preventDefault();
      tabs[index].focus();
      tabs[index].click();
    });
  });
  slider.addEventListener('input', () => select(Number(slider.value)));
  $('prev').addEventListener('click', () => select(Math.max(0, dayIndex - 1)));
  $('next').addEventListener('click', () => select(Math.min(week.dates.length - 1, dayIndex + 1)));
  $('play').addEventListener('click', () => {
    if (playTimer !== null) { stop(); return; }
    if (dayIndex === week.dates.length - 1) { dayIndex = 0; render(); }
    playTimer = setInterval(() => {
      dayIndex++;
      render();
      if (dayIndex === week.dates.length - 1) stop();
    }, 1350);
    syncPlay();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  $('method-copy').textContent = 'These three event archives contain posts from X. ' + source.method + ' Sentiment comes from model labels.';
  renderKeys();
  render();
})();
