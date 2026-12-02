/* =====================================================================
   ACER Innovation Symposium 2027 — project renderer
   Builds the project cards, jumper, manifest tables, zone lists and
   booth counters from js/projects-data.js. Runs synchronously before
   main.js and universe.js, which read the rendered .stage elements.
   No need to edit this file to change project content.
   ===================================================================== */
(function () {
  'use strict';

  var doc = document;
  if (typeof PROJECT_GROUPS === 'undefined') return;

  function el(tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  // Flatten and normalise: one entry per project, in page order
  var all = [];
  PROJECT_GROUPS.forEach(function (g) {
    (g.projects || []).forEach(function (p, i) {
      var zone = PROJECT_ZONES[p.zone] || { name: '', location: '' };
      all.push({
        group: g,
        sn: i + 1,
        index: all.length,
        title: p.title || '',
        shortTitle: p.shortTitle || p.title || '',
        unit: p.unit || '',
        description: (p.description || '').trim(),
        catKey: PROJECT_CATEGORIES[p.category] ? p.category : 'ops',
        catLabel: PROJECT_CATEGORIES[p.category] || p.category || '',
        zoneKey: p.zone,
        zoneName: zone.name,
        location: zone.location,
        tags: (p.tags || []).filter(Boolean)
      });
    });
  });
  var total = all.length;

  /* ---------- Project journey (cards; each .stage gets a planet) ---------- */
  function badge(mod, text) { return el('span', 'badge badge--' + mod, text); }

  function renderCard(p) {
    var stage = el('div', 'stage');
    stage.setAttribute('data-project', p.index);
    stage.setAttribute('data-cat', p.catKey);
    stage.setAttribute('data-side', p.index % 2 === 0 ? 'left' : 'right');

    var card = el('article', 'pcard hud cat-' + p.catKey);
    card.setAttribute('aria-label', p.group.cardLabel + ' ' + p.sn + ': ' + p.title);

    card.appendChild(el('p', 'pcard__tag', p.group.cardTag));

    var sn = el('p', 'pcard__sn'); sn.appendChild(el('span', null, 'S/N'));
    sn.appendChild(doc.createTextNode(' ' + p.sn));
    card.appendChild(sn);
    if (p.unit) {
      var unit = el('p', 'pcard__unit'); unit.appendChild(el('span', null, 'Unit'));
      unit.appendChild(doc.createTextNode(' ' + p.unit));
      card.appendChild(unit);
    }

    card.appendChild(el('h4', 'pcard__title', p.title));
    if (p.description) card.appendChild(el('p', 'pcard__desc', p.description));

    var badges = el('div', 'pcard__badges');
    badges.appendChild(badge('cat', p.catLabel));
    if (p.location) badges.appendChild(badge('loc', p.location));
    if (p.zoneName) badges.appendChild(badge('zone', p.zoneName));
    card.appendChild(badges);

    if (p.tags.length) {
      var tags = el('ul', 'pcard__tags');
      tags.setAttribute('aria-label', 'Tags');
      p.tags.forEach(function (t) { tags.appendChild(el('li', 'tag', t)); });
      card.appendChild(tags);
    }

    stage.appendChild(card);
    return stage;
  }

  /* Group heading = a full-screen "chapter" snap stop. Each letter is its
     own span so it can animate in when the chapter snaps into view; the
     heading keeps the plain text as its accessible name. */
  function renderChapter(g, no, count) {
    var ch = el('div', 'chapter');
    ch.setAttribute('data-chapter', no);
    var inner = el('div', 'chapter__inner');

    var eyebrow = el('p', 'chapter__eyebrow');
    eyebrow.appendChild(el('span', null, 'Sector ' + pad2(no)));
    inner.appendChild(eyebrow);

    var h = el('h3', 'chapter__title');
    h.setAttribute('aria-label', g.heading);
    var ci = 0;
    g.heading.split(/\s+/).forEach(function (word) {
      var w = el('span', 'chapter__word');
      w.setAttribute('aria-hidden', 'true');
      Array.prototype.forEach.call(word, function (c) {
        var s = el('span', 'chapter__char', c);
        s.style.setProperty('--i', ci++);
        w.appendChild(s);
      });
      h.appendChild(w);
      h.appendChild(doc.createTextNode(' '));
    });
    inner.appendChild(h);

    inner.appendChild(el('p', 'chapter__meta', count + (count === 1 ? ' Project' : ' Projects') + ' · ' + g.cardTag));
    var scan = el('span', 'chapter__scan'); scan.setAttribute('aria-hidden', 'true');
    inner.appendChild(scan);
    ch.appendChild(inner);
    return ch;
  }

  var journey = doc.getElementById('journey');
  if (journey) {
    var frag = doc.createDocumentFragment();
    var lastGroup = null, chapterNo = 0;
    all.forEach(function (p) {
      if (p.group !== lastGroup) {
        var count = all.filter(function (q) { return q.group === p.group; }).length;
        frag.appendChild(renderChapter(p.group, ++chapterNo, count));
        lastGroup = p.group;
      }
      frag.appendChild(renderCard(p));
    });
    journey.textContent = '';
    journey.appendChild(frag);
  }

  /* ---------- Jumper (progress count + mini orbit) ---------- */
  var orbit = doc.getElementById('jumper-orbit');
  if (orbit) {
    orbit.textContent = '';
    all.forEach(function (p) {
      var b = el('button', 'cat-' + p.catKey);
      b.type = 'button';
      b.setAttribute('data-jump', p.index);
      b.setAttribute('aria-label', 'Go to project ' + (p.index + 1) + ' of ' + total + ': ' + p.shortTitle);
      b.style.setProperty('--a', (p.index * 360 / Math.max(total, 1)) + 'deg');
      orbit.appendChild(b);
    });
  }
  var totalEl = doc.getElementById('jumper-total');
  if (totalEl) totalEl.textContent = pad2(total);

  /* ---------- Manifest tables ---------- */
  var manifest = doc.getElementById('manifest');
  if (manifest) {
    manifest.textContent = '';
    PROJECT_GROUPS.forEach(function (g) {
      var rows = all.filter(function (p) { return p.group === g; });
      if (!rows.length) return;
      var hasUnit = rows.some(function (p) { return p.unit; });
      var cols = ['S/N'].concat(hasUnit ? ['Unit'] : [], [g.titleColumn || 'Project Title', 'Category', 'Location']);

      var wrap = el('div', 'table-wrap hud reveal');
      var table = el('table');
      table.appendChild(el('caption', null, g.heading));
      var thead = el('thead'), hr = el('tr');
      cols.forEach(function (c) { var th = el('th', null, c); th.scope = 'col'; hr.appendChild(th); });
      thead.appendChild(hr); table.appendChild(thead);
      var tbody = el('tbody');
      rows.forEach(function (p) {
        var tr = el('tr');
        var cells = [p.sn].concat(hasUnit ? [p.unit] : [], [p.title, p.catLabel, p.location]);
        cells.forEach(function (v) { tr.appendChild(el('td', null, String(v))); });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      wrap.appendChild(table);
      manifest.appendChild(wrap);
    });
  }

  /* ---------- Exhibition zone lists + counts ---------- */
  Object.keys(PROJECT_ZONES).forEach(function (z) {
    var inZone = all.filter(function (p) { return p.zoneKey === z; });
    var list = doc.querySelector('[data-zone-panel="' + z + '"] ul');
    if (list) {
      list.textContent = '';
      inZone.forEach(function (p) { list.appendChild(el('li', null, p.shortTitle)); });
    }
    var count = doc.querySelector('.zone[data-zone="' + z + '"] .zone__count');
    if (count) count.textContent = inZone.length;
  });

  /* ---------- "By the numbers" booth counters ---------- */
  Array.prototype.forEach.call(doc.querySelectorAll('[data-count-group]'), function (c) {
    var id = c.getAttribute('data-count-group');
    var n = id === 'all' ? total : all.filter(function (p) { return p.group.id === id; }).length;
    c.setAttribute('data-target', n);
    c.textContent = n;
  });
})();
