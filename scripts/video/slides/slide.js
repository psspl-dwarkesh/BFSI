/* Abhaya Insurance walkthrough slides: builds one slide and drives it with the Web Animations API.
   Every animation is created paused with fill: 'both', so frame 0 is painted before playback starts and
   window.__seek(t) can show any moment exactly. Animations that touch the same element and property are
   always a single animation (layered fills would override each other). */
(() => {
  'use strict';

  const ACCENT = { customer: '#0E7C66', partner: '#275D8C', ops: '#4A4E69', admin: '#5B3E8C', overview: '#0B3C5D' };
  const PORTAL_ORDER = ['customer', 'partner', 'ops', 'admin'];
  const PORTAL_LABEL = {
    customer: 'Customer portal', partner: 'Partner portal', ops: 'Operations portal',
    admin: 'Admin console', overview: 'Platform overview',
  };
  const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
  const IN_OUT = 'cubic-bezier(0.65, 0, 0.35, 1)';
  const SOFT = 'cubic-bezier(0.33, 1, 0.68, 1)';
  const BACK = 'cubic-bezier(0.34, 1.56, 0.64, 1)';

  const SHIELD_D = 'M16 2.5 4.5 6.8v8.4c0 7 4.9 12.5 11.5 14.3 6.6-1.8 11.5-7.3 11.5-14.3V6.8z';
  const ARC_D = 'M10.5 16.5c1.4 2.6 3.3 3.9 5.5 3.9s4.1-1.3 5.5-3.9';

  const params = new URLSearchParams(location.search);
  const HOLD = params.get('hold') === '1';
  const anims = [];

  /* ---------- Data ---------- */

  function readSlide() {
    if (window.__SLIDE__ && typeof window.__SLIDE__ === 'object') return window.__SLIDE__;
    if (params.get('data')) return JSON.parse(params.get('data'));
    return {
      kind: params.get('kind') || 'title',
      eyebrow: params.get('eyebrow') || '',
      heading: params.get('heading') || '',
      sub: params.get('sub') || '',
      items: (params.get('items') || '').split('|').map((s) => s.trim()).filter(Boolean),
      portal: params.get('portal') || 'customer',
      layout: params.get('layout') || undefined,
      duration: Number(params.get('duration')) || 6,
    };
  }

  /** "Label — detail" (em or en dash with spaces) or { label, detail }. */
  function normaliseItem(item) {
    if (item && typeof item === 'object') return { label: String(item.label ?? item.title ?? ''), detail: String(item.detail ?? item.text ?? ''), portal: item.portal };
    const s = String(item ?? '');
    const m = s.match(/^(.*?)\s+[—–]\s+(.*)$/);
    return m ? { label: m[1], detail: m[2] } : { label: s, detail: '' };
  }

  function portalFor(item, i, fallback) {
    if (item.portal && ACCENT[item.portal]) return item.portal;
    if (fallback !== 'overview') return fallback;
    const t = item.label.toLowerCase();
    if (/customer|policyholder/.test(t)) return 'customer';
    if (/partner|hospital|garage|agent|surveyor/.test(t)) return 'partner';
    if (/operation|\bops\b|claims desk/.test(t)) return 'ops';
    if (/admin|governance|console/.test(t)) return 'admin';
    return PORTAL_ORDER[i % PORTAL_ORDER.length];
  }

  /* ---------- DOM helpers ---------- */

  function h(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null && text !== '') el.textContent = text;
    return el;
  }
  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  }
  function markSvg(cls = '') {
    const svg = svgEl('svg', { class: `mark ${cls}`.trim(), viewBox: '0 0 32 32', 'aria-hidden': 'true' });
    svg.append(
      svgEl('path', { class: 'mark__shield', d: SHIELD_D, pathLength: '1' }),
      svgEl('path', { class: 'mark__arc', d: ARC_D, fill: 'none', 'stroke-width': '2.2', 'stroke-linecap': 'round', pathLength: '1' }),
      svgEl('circle', { class: 'mark__dot', cx: '16', cy: '11.5', r: '2.1' }),
    );
    return svg;
  }
  function lockup(cls = '') {
    const el = h('div', `lockup ${cls}`.trim());
    el.append(markSvg(), h('span', 'lockup__name', 'Abhaya Insurance'));
    return el;
  }
  function splitWords(el, text) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    words.forEach((w, i) => {
      if (i) el.append(document.createTextNode(' '));
      el.append(h('span', 'w', w));
    });
    return el;
  }

  /* ---------- Animation helpers ---------- */

  function anim(el, keyframes, start, dur, easing = OUT) {
    if (!el) return null;
    const a = el.animate(keyframes, { delay: Math.max(0, start) * 1000, duration: Math.max(0.01, dur) * 1000, easing, fill: 'both' });
    a.pause();
    anims.push(a);
    return a;
  }
  const rise = (el, t, dist = '1.25rem', dur = 0.9) =>
    anim(el, [{ opacity: 0, transform: `translateY(${dist})` }, { opacity: 1, transform: 'none' }], t, dur);
  const fade = (el, t, dur = 0.6, easing = SOFT) => anim(el, [{ opacity: 0 }, { opacity: 1 }], t, dur, easing);
  const draw = (el, t, dur, easing = IN_OUT) =>
    anim(el, [{ strokeDashoffset: '1', opacity: 0 }, { strokeDashoffset: '0.98', opacity: 1, offset: 0.02 }, { strokeDashoffset: '0', opacity: 1 }], t, dur, easing);
  function words(el, t, step = 0.06) {
    const ws = [...el.querySelectorAll('.w')];
    ws.forEach((w, i) => anim(w, [{ opacity: 0, transform: 'translateY(0.45em)' }, { opacity: 1, transform: 'none' }], t + i * step, 0.85));
    return t + ws.length * step;
  }
  /** Draws the mark's outline, then fills it. The outline fades as the fill lands, so the result matches BrandMark. */
  function drawMark(svg, t, speed = 1, { outline = false } = {}) {
    const shield = svg.querySelector('.mark__shield');
    const arc = svg.querySelector('.mark__arc');
    const dot = svg.querySelector('.mark__dot');
    if (outline) draw(shield, t, 1.5 * speed, IN_OUT);
    else anim(shield, [
      { strokeDashoffset: '1', fillOpacity: 0, strokeOpacity: 1 },
      { strokeDashoffset: '0', fillOpacity: 0, strokeOpacity: 1, offset: 0.62 },
      { strokeDashoffset: '0', fillOpacity: 1, strokeOpacity: 0 },
    ], t, 1.5 * speed, IN_OUT);
    draw(arc, t + 1.0 * speed, 0.6 * speed, OUT);
    anim(dot, [{ opacity: 0, transform: 'scale(0.2)' }, { opacity: 1, transform: 'scale(1)' }], t + 1.25 * speed, 0.5 * speed, BACK);
  }
  /** Appearance times for n items, spread from `from` to `to`; never closer than minGap. */
  function schedule(n, from, to, minGap = 0.22, maxGap = 3) {
    if (n <= 1) return [from];
    const gap = Math.min(maxGap, Math.max(minGap, (to - from) / (n - 1)));
    return Array.from({ length: n }, (_, i) => from + i * gap);
  }
  /**
   * Item times: slide.cues[i] (seconds, when the narration names item i) where given, otherwise the even schedule.
   * Uncued items between cued ones are interpolated; the result is increasing and ends before the slide does.
   */
  function itemTimes(n, cues, from, to, D, minGap = 0.22) {
    const base = schedule(n, from, to, minGap);
    if (!Array.isArray(cues) || !cues.some((c) => Number.isFinite(c))) return base;
    const t = Array.from({ length: n }, (_, i) => (Number.isFinite(cues[i]) ? Math.max(0.3, cues[i]) : null));
    for (let i = 0; i < n; i++) {
      if (t[i] != null) continue;
      let j = i; while (j < n && t[j] == null) j++;
      const prev = i > 0 ? t[i - 1] : null;
      const next = j < n ? t[j] : null;
      for (let k = i; k < j; k++) {
        if (prev != null && next != null) t[k] = prev + ((next - prev) * (k - i + 1)) / (j - i + 1);
        else if (next != null) t[k] = Math.min(base[k], next - minGap * (j - k));
        else t[k] = Math.max(base[k], prev + minGap * (k - i + 1));
      }
      i = j - 1;
    }
    for (let i = 1; i < n; i++) t[i] = Math.max(t[i], t[i - 1] + minGap);
    const last = Math.max(0.3, D - 0.7);
    for (let i = n - 1; i >= 0; i--) t[i] = Math.min(t[i], last - minGap * (n - 1 - i));
    return t.map((x) => Math.max(0.1, x));
  }

  /* ---------- Shared chrome ---------- */

  function chrome(stage, portal, t = 0.05) {
    const bar = h('header', 'chrome');
    bar.append(lockup());
    const tag = h('div', 'portal-tag');
    const dots = h('span', 'portal-tag__dots');
    const list = portal === 'overview' ? PORTAL_ORDER : [portal];
    list.forEach((p) => { const d = h('span', 'portal-tag__dot'); d.style.background = ACCENT[p]; dots.append(d); });
    tag.append(dots, document.createTextNode(PORTAL_LABEL[portal] || PORTAL_LABEL.customer));
    bar.append(tag);
    stage.append(bar);
    fade(bar, t, 0.5);
    return bar;
  }

  function shieldArt(cls, scales, strokeOpacity, arcOpacity) {
    const svg = svgEl('svg', { class: `art ${cls}`, viewBox: '0 0 100 100', 'aria-hidden': 'true' });
    const groups = scales.map((s, i) => {
      const g = svgEl('g', { transform: `translate(50 50) scale(${s}) translate(-16 -16)` });
      const sw = (0.32 / s).toFixed(4);
      const shield = svgEl('path', { class: 'art__shield', d: SHIELD_D, pathLength: '1', 'stroke-width': sw, 'stroke-opacity': strokeOpacity[i] });
      const arc = svgEl('path', { class: 'art__arc', d: ARC_D, pathLength: '1', 'stroke-width': (0.5 / s).toFixed(4), 'stroke-opacity': arcOpacity[i] });
      g.append(shield, arc);
      svg.append(g);
      return { shield, arc };
    });
    return { svg, groups };
  }

  /* ---------- Kinds ---------- */

  function buildTitle(stage, s, D) {
    document.documentElement.classList.add('tone-dark');
    stage.append(h('div', 'bg-dark'));
    const art = shieldArt('', [1.55, 2.25, 2.95], [0.13, 0.085, 0.05], [0.55, 0.32, 0.18]);
    stage.append(art.svg);
    art.groups.forEach((g, i) => {
      draw(g.shield, 0.25 + i * 0.4, 2.6, IN_OUT);
      draw(g.arc, 1.2 + i * 0.4, 1.4, OUT);
    });

    const wrap = h('section', 'title-wrap');
    const lk = lockup();
    wrap.append(lk);
    const eyebrow = s.eyebrow ? h('div', 'eyebrow', s.eyebrow) : null;
    const heading = splitWords(h('h1', 'heading'), s.heading);
    const rule = h('div', 'rule');
    const sub = s.sub ? h('p', 'sub', s.sub) : null;
    if (eyebrow) wrap.append(eyebrow);
    wrap.append(heading, rule);
    if (sub) wrap.append(sub);
    stage.append(wrap);

    drawMark(lk.querySelector('.mark'), 0.15, 0.85);
    fade(lk.querySelector('.lockup__name'), 0.9, 0.7);
    if (eyebrow) rise(eyebrow, 1.05, '0.75rem', 0.8);
    const after = words(heading, 1.2, 0.07);
    anim(rule, [{ transform: 'scaleX(0)', opacity: 0 }, { transform: 'scaleX(0.02)', opacity: 1, offset: 0.05 }, { transform: 'scaleX(1)', opacity: 1 }], after + 0.05, 1.1, IN_OUT);
    if (sub) rise(sub, after + 0.35, '0.75rem', 0.9);
    fitHeading(heading, 4.5, 2.75, 3);
    return D;
  }

  function buildClosing(stage, s, D, portal) {
    document.documentElement.classList.add('tone-dark');
    stage.append(h('div', 'bg-dark'));
    const art = shieldArt('', [2.1, 2.9, 3.7], [0.075, 0.05, 0.03], [0, 0, 0]);
    stage.append(art.svg);
    art.groups.forEach((g, i) => {
      g.arc.remove(); // the arcs would cross the centred wordmark
      draw(g.shield, 0.1 + i * 0.35, 2.4, IN_OUT);
    });

    const wrap = h('section', 'closing-wrap');
    const mark = markSvg();
    wrap.append(mark);
    const eyebrow = s.eyebrow ? h('div', 'eyebrow', s.eyebrow) : null;
    if (eyebrow) wrap.append(eyebrow);
    const heading = splitWords(h('h1', 'heading'), s.heading || 'Abhaya Insurance');
    const rule = h('div', 'rule');
    const sub = s.sub ? h('p', 'sub', s.sub) : null;
    wrap.append(heading, rule);
    if (sub) wrap.append(sub);
    let dots = null;
    if (portal === 'overview') {
      dots = h('div', 'closing-dots');
      PORTAL_ORDER.forEach((p) => { const d = h('span'); d.style.background = ACCENT[p]; dots.append(d); });
      wrap.append(dots);
    }
    stage.append(wrap);

    // Short closings (a few seconds of narration) play the entrance faster so the wordmark is up while it is spoken.
    const k = Math.min(1, Math.max(0.6, D / 5.5));
    drawMark(mark, 0.05, 0.8 * k);
    if (eyebrow) rise(eyebrow, 0.8 * k, '0.6rem', 0.7 * k);
    const after = words(heading, 0.85 * k, 0.07 * k);
    anim(rule, [{ transform: 'scaleX(0)', opacity: 0 }, { transform: 'scaleX(0.05)', opacity: 1, offset: 0.05 }, { transform: 'scaleX(1)', opacity: 1 }], after, 0.9 * k, IN_OUT);
    if (sub) rise(sub, after + 0.2 * k, '0.6rem', 0.8 * k);
    if (dots) [...dots.children].forEach((d, i) => anim(d, [{ opacity: 0, transform: 'scale(0.3)' }, { opacity: 1, transform: 'scale(1)' }], after + 0.5 * k + i * 0.1, 0.5, BACK));

    // Gentle fade to the plain background over the last moments, ending just before the cut.
    const settled = after + 1.1 * k;
    const outStart = Math.min(Math.max(settled, D - 0.9), D - 0.35);
    const outDur = Math.max(0.3, D - 0.04 - outStart);
    anim(wrap, [{ opacity: 1 }, { opacity: 0 }], outStart, outDur, IN_OUT);
    anim(art.svg, [{ opacity: 1 }, { opacity: 0 }], outStart, outDur, IN_OUT);
    fitHeading(heading, 4, 2.75, 2);
    return D;
  }

  function buildSection(stage, s, D, portal) {
    stage.append(h('div', 'section-panel'));
    const divider = h('div', 'section-divider');
    stage.append(divider);
    chrome(stage, portal);

    const n = (String(s.number ?? s.eyebrow ?? '').match(/\d+/) || [])[0];
    let numEl;
    if (n) {
      numEl = h('div', 'section-num');
      numEl.append(h('span', 'section-num__label', 'Section'), document.createTextNode(String(n).padStart(2, '0')));
      stage.append(numEl);
    } else {
      numEl = markSvg('section-mark');
      stage.append(numEl);
    }

    const text = h('section', 'section-text');
    const showEyebrow = s.eyebrow && !/^\s*section\s+\d+\s*$/i.test(s.eyebrow);
    const eyebrow = showEyebrow ? h('div', 'eyebrow', s.eyebrow) : (s.eyebrow ? null : null);
    const heading = splitWords(h('h2', 'heading'), s.heading);
    const rule = h('div', 'rule');
    const sub = s.sub ? h('p', 'sub', s.sub) : null;
    if (eyebrow) text.append(eyebrow);
    text.append(heading, rule);
    if (sub) text.append(sub);
    stage.append(text);

    anim(divider, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], 0.05, 1.1, IN_OUT);
    if (n) rise(numEl, 0.25, '2.5rem', 1.1);
    else drawMark(numEl, 0.2, 0.9, { outline: true });
    if (eyebrow) rise(eyebrow, 0.45, '0.6rem', 0.8);
    const after = words(heading, 0.55, 0.07);
    anim(rule, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], after + 0.05, 1.0, IN_OUT);
    if (sub) rise(sub, after + 0.3, '0.6rem', 0.9);
    fitHeading(heading, 4.5, 2.75, 3);
    return D;
  }

  function buildSummary(stage, s, D, portal) {
    chrome(stage, portal);
    const content = h('section', 'content');
    const eyebrow = s.eyebrow ? h('div', 'eyebrow', s.eyebrow) : null;
    const heading = splitWords(h('h2', 'heading'), s.heading);
    const sub = s.sub ? h('p', 'sub', s.sub) : null;
    if (eyebrow) content.append(eyebrow);
    content.append(heading);
    if (sub) content.append(sub);

    const items = (s.items || []).map(normaliseItem);
    const n = items.length;
    const cols = n <= 2 ? n || 1 : n <= 4 ? 2 : n <= 6 ? 3 : n <= 9 ? 3 : 4;
    const grid = h('div', `grid${n > 6 ? ' is-dense' : ''}`);
    grid.style.setProperty('--cols', String(cols));
    const cards = items.map((it, i) => {
      const card = h('div', 'card');
      const p = portalFor(it, i, portal);
      if (portal === 'overview') card.style.setProperty('--accent', ACCENT[p]);
      const hl = h('div', 'card__hl');
      const tick = svgEl('svg', { class: 'tick', viewBox: '0 0 24 24', 'aria-hidden': 'true' });
      const circle = svgEl('circle', { cx: '12', cy: '12', r: '12' });
      const check = svgEl('path', { d: 'M7.2 12.4l3.1 3.1 6.5-6.8', pathLength: '1' });
      tick.append(circle, check);
      const txt = h('div', 'card__text');
      txt.append(h('div', 'card__label', it.label));
      if (it.detail) txt.append(h('div', 'card__detail', it.detail));
      card.append(hl, tick, txt);
      grid.append(card);
      return { card, hl, circle, check };
    });
    content.append(grid);
    stage.append(content);

    if (eyebrow) rise(eyebrow, 0.1, '0.6rem', 0.7);
    const after = words(heading, 0.2, 0.06);
    if (sub) rise(sub, after + 0.1, '0.6rem', 0.8);

    // Items tick in one by one, the last at about 70% of the slide, so the narration can name each.
    const first = Math.min(after + (sub ? 0.5 : 0.3), Math.max(0.6, D * 0.2));
    const times = itemTimes(n, s.cues, first, Math.max(first, D * 0.7), D);
    const allDone = times[times.length - 1] + 1.2;
    cards.forEach((c, i) => {
      const t = times[i];
      anim(c.card, [{ opacity: 0, transform: 'translateY(0.9rem) scale(0.985)' }, { opacity: 1, transform: 'none' }], t, 0.75);
      anim(c.circle, [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], t + 0.15, 0.5, BACK);
      draw(c.check, t + 0.4, 0.45, OUT);
      // A soft highlight marks the item being named, handing over to the next one.
      const end = i < n - 1 ? times[i + 1] + 0.1 : Math.max(t + 1.2, Math.min(D - 0.3, allDone));
      const span = Math.max(0.5, end - t);
      const inF = Math.min(0.45, 0.25 / span * 1.5);
      const outF = Math.max(inF + 0.01, 1 - Math.min(0.45, 0.45 / span));
      anim(c.hl, [{ opacity: 0 }, { opacity: 1, offset: inF }, { opacity: 1, offset: outF }, { opacity: 0 }], t, span, 'linear');
    });
    fitHeading(heading, 3, 2.25, 2);
    return D;
  }

  function buildDiagram(stage, s, D, portal) {
    chrome(stage, portal);
    const content = h('section', 'content');
    const eyebrow = s.eyebrow ? h('div', 'eyebrow', s.eyebrow) : null;
    const heading = splitWords(h('h2', 'heading'), s.heading);
    const sub = s.sub ? h('p', 'sub', s.sub) : null;
    if (eyebrow) content.append(eyebrow);
    content.append(heading);
    if (sub) content.append(sub);
    const area = h('div', 'diagram');
    content.append(area);
    stage.append(content);

    const items = (s.items || []).map(normaliseItem);
    const layout = s.layout || (portal === 'overview' && items.length >= 3 && items.length <= 6 ? 'ring' : 'flow');

    if (eyebrow) rise(eyebrow, 0.1, '0.6rem', 0.7);
    const after = words(heading, 0.2, 0.06);
    if (sub) rise(sub, after + 0.1, '0.6rem', 0.8);
    fitHeading(heading, 3, 2.25, 2);

    const first = Math.min(after + 0.6, Math.max(0.8, D * 0.2));
    const times = itemTimes(items.length, s.cues, first + (layout === 'ring' ? 0.5 : 0), Math.max(first, D * 0.7), D, 0.35);
    const hubAt = Math.max(0.35, Math.min(first, (times[0] ?? first) - 0.2));
    // Positions depend on layout, so wires are built after fonts and layout settle.
    return () => (layout === 'ring' ? ringLayout(area, items, times, portal, hubAt) : flowLayout(area, items, times, portal));
  }

  function ringLayout(area, items, times, portal, hubAt) {
    const n = items.length;
    const hub = h('div', 'hub');
    const ring = svgEl('svg', { class: 'hub__ring', viewBox: '0 0 100 100', 'aria-hidden': 'true' });
    const disc = h('div', 'hub__disc');
    const mark = markSvg();
    disc.append(mark, h('div', 'hub__name', 'Abhaya Insurance'));
    hub.append(ring, disc);
    area.append(hub);

    const nodes = items.map((it, i) => {
      const p = portalFor(it, i, portal);
      const pos = h('div', 'node-pos');
      const node = h('div', 'node');
      node.style.setProperty('--node', ACCENT[p]);
      node.append(h('div', 'node__label', it.label));
      if (it.detail) node.append(h('div', 'node__detail', it.detail));
      pos.append(node);
      // Clockwise from top left, on an ellipse around the hub.
      const a = (-90 - 180 / n + (360 / n) * i) * Math.PI / 180;
      pos.style.left = `${50 + 36 * Math.cos(a)}%`;
      pos.style.top = `${50 + 40 * Math.sin(a)}%`;
      area.append(pos);
      return { it, p, pos, node };
    });

    // Ring segments in each node's colour.
    const seg = 100 / Math.max(1, n);
    nodes.forEach((nd, i) => {
      const c = svgEl('circle', { cx: '50', cy: '50', r: '47', stroke: ACCENT[nd.p], pathLength: '100', 'stroke-dasharray': `${seg - 1.6} ${100 - seg + 1.6}`, 'stroke-dashoffset': String(-(((i - 1 + n) % n) * seg + 0.8)) });
      ring.append(c);
      anim(c, [{ opacity: 0 }, { opacity: 1 }], times[i] - 0.25, 0.6, SOFT);
    });

    anim(hub, [{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'none' }], hubAt - 0.3, 0.8);
    drawMark(mark, hubAt - 0.2, 0.7);

    const wires = buildWires(area);
    const box = area.getBoundingClientRect();
    const hc = centre(hub.getBoundingClientRect(), box);
    nodes.forEach((nd, i) => {
      const nc = centre(nd.pos.getBoundingClientRect(), box);
      const d = `M${hc.x.toFixed(1)} ${hc.y.toFixed(1)} L${nc.x.toFixed(1)} ${nc.y.toFixed(1)}`;
      const g = svgEl('g');
      g.style.setProperty('--wire', ACCENT[nd.p]);
      const wire = svgEl('path', { class: 'wire', d, pathLength: '1' });
      const pulse = svgEl('path', { class: 'pulse', d, pathLength: '1' });
      g.append(wire, pulse);
      wires.append(g);
      const t = times[i];
      draw(wire, t - 0.35, 0.6, IN_OUT);
      anim(pulse, [{ strokeDashoffset: '0.08', opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.85 }, { strokeDashoffset: '-1', opacity: 0 }], t - 0.2, 1.1, IN_OUT);
      anim(nd.node, [{ opacity: 0, transform: 'scale(0.94)' }, { opacity: 1, transform: 'none' }], t, 0.7);
    });
  }

  function flowLayout(area, items, times, portal) {
    const n = items.length;
    // One row up to eight steps (tighter type past five); longer journeys wrap into two rows.
    const rows = n > 8 ? [items.slice(0, Math.ceil(n / 2)), items.slice(Math.ceil(n / 2))] : [items];
    const flow = h('div', `flow${n > 5 ? ' is-dense' : ''}`);
    const steps = [];
    let k = 0;
    rows.forEach((row) => {
      const r = h('div', 'flow__row');
      r.style.setProperty('--cols', String(rows[0].length));
      row.forEach((it) => {
        const i = k++;
        const p = portalFor(it, i, portal);
        const step = h('div', 'step');
        step.style.setProperty('--node', ACCENT[p]);
        const num = h('div', 'step__num', String(i + 1));
        step.append(num, h('div', 'step__label', it.label));
        if (it.detail) step.append(h('div', 'step__detail', it.detail));
        r.append(step);
        steps.push({ step, num, p });
      });
      flow.append(r);
    });
    area.append(flow);

    const wires = buildWires(area);
    const box = area.getBoundingClientRect();
    steps.forEach((st, i) => {
      const t = times[i];
      anim(st.num, [{ opacity: 0, transform: 'scale(0.4)' }, { opacity: 1, transform: 'none' }], t, 0.6, BACK);
      const rest = [...st.step.children].slice(1);
      rest.forEach((el, j) => rise(el, t + 0.15 + j * 0.08, '0.6rem', 0.7));
      if (i === n - 1) return;
      const a = st.num.getBoundingClientRect();
      const b = steps[i + 1].num.getBoundingClientRect();
      const ca = centre(a, box), cb = centre(b, box);
      const r = a.width / 2;
      const gap = r * 0.45;
      let d, head;
      if (Math.abs(ca.y - cb.y) < 2) {
        const x1 = ca.x + r + gap, x2 = cb.x - r - gap;
        d = `M${x1.toFixed(1)} ${ca.y.toFixed(1)} L${x2.toFixed(1)} ${cb.y.toFixed(1)}`;
        head = `M${(x2 - r * 0.32).toFixed(1)} ${(cb.y - r * 0.32).toFixed(1)} L${x2.toFixed(1)} ${cb.y.toFixed(1)} L${(x2 - r * 0.32).toFixed(1)} ${(cb.y + r * 0.32).toFixed(1)}`;
      } else {
        // Row break: from under the last step's text, across the gap between rows, and down into the next row.
        const sa = st.step.getBoundingClientRect();
        const sb = steps[i + 1].step.getBoundingClientRect();
        const y1 = sa.bottom - box.top + gap, y2 = cb.y - r - gap, my = (sa.bottom + sb.top) / 2 - box.top;
        d = `M${ca.x.toFixed(1)} ${y1.toFixed(1)} L${ca.x.toFixed(1)} ${my.toFixed(1)} L${cb.x.toFixed(1)} ${my.toFixed(1)} L${cb.x.toFixed(1)} ${y2.toFixed(1)}`;
        head = `M${(cb.x - r * 0.32).toFixed(1)} ${(y2 - r * 0.32).toFixed(1)} L${cb.x.toFixed(1)} ${y2.toFixed(1)} L${(cb.x + r * 0.32).toFixed(1)} ${(y2 - r * 0.32).toFixed(1)}`;
      }
      const g = svgEl('g');
      g.style.setProperty('--wire', ACCENT[steps[i + 1].p]);
      const wire = svgEl('path', { class: 'wire', d, pathLength: '1' });
      const arrow = svgEl('path', { class: 'head', d: head });
      const pulse = svgEl('path', { class: 'pulse', d, pathLength: '1' });
      g.append(wire, pulse, arrow);
      wires.append(g);
      const t2 = times[i + 1];
      const dur = Math.max(0.35, Math.min(0.9, t2 - t - 0.35));
      draw(wire, t2 - dur - 0.05, dur, IN_OUT);
      anim(pulse, [{ strokeDashoffset: '0.08', opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.85 }, { strokeDashoffset: '-1', opacity: 0 }], t2 - dur - 0.05, dur + 0.25, IN_OUT);
      fade(arrow, t2 - 0.12, 0.3);
    });
  }

  function buildWires(area) {
    const r = area.getBoundingClientRect();
    const svg = svgEl('svg', { class: 'wires', viewBox: `0 0 ${r.width.toFixed(1)} ${r.height.toFixed(1)}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    area.prepend(svg);
    return svg;
  }
  function centre(r, box) { return { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top }; }

  /** Shrinks a heading (in rem) until it fits in `maxLines`. */
  function fitHeading(el, startRem, minRem, maxLines) {
    fitQueue.push(() => {
      let size = startRem;
      el.style.fontSize = `${size}rem`;
      const lh = () => parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.08;
      while (size > minRem && el.getBoundingClientRect().height > lh() * maxLines + 1) {
        size = Math.round((size - 0.125) * 1000) / 1000;
        el.style.fontSize = `${size}rem`;
      }
    });
  }
  const fitQueue = [];

  /* ---------- Boot ---------- */

  async function boot() {
    const s = readSlide();
    const kind = s.kind || 'title';
    const portal = ACCENT[s.portal] ? s.portal : 'customer';
    const D = Math.max(1, Number(s.duration) || 6);
    const stage = document.getElementById('stage');
    stage.classList.add(`kind-${kind}`);
    stage.dataset.portal = portal;
    document.documentElement.dataset.portal = portal;
    if (HOLD) document.getElementById('sync').classList.add('is-on');

    try {
      await Promise.all([400, 500, 600, 650].map((w) => document.fonts.load(`${w} 1rem "Inter Variable"`)));
    } catch { /* fall back to system fonts */ }

    const builders = { title: buildTitle, closing: buildClosing, section: buildSection, summary: buildSummary, diagram: buildDiagram };
    const late = (builders[kind] || buildTitle)(stage, s, D, portal);
    await document.fonts.ready;
    fitQueue.forEach((f) => f());
    if (typeof late === 'function') late();
    stage.classList.add('is-built');

    window.__fontsOk = document.fonts.check('600 1rem "Inter Variable"');
    window.__start = () => {
      document.getElementById('sync').classList.remove('is-on');
      anims.forEach((a) => a.play());
      return true;
    };
    window.__seek = (t) => {
      document.getElementById('sync').classList.remove('is-on');
      anims.forEach((a) => { a.pause(); a.currentTime = Math.max(0, t) * 1000; });
      return true;
    };
    window.__ready = true;
    if (!HOLD) requestAnimationFrame(() => window.__start());
  }

  boot().catch((err) => { window.__error = String(err && err.stack || err); console.error(err); });
})();
