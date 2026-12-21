/* KHI Alert: 3D Scout Mode.
   Adds a "3D view" button and a guided "Scout Mode" tour on top of the existing map.
   Load AFTER app.js:  <script src="scout.js"></script>
   Uses these globals from app.js: map, A, hid, drawMap, drawList, typeInfo, tn, iconSvg, ago, esc, toast, act. */
(function () {
  'use strict';
  if (typeof map === 'undefined' || typeof maplibregl === 'undefined') return;

  var STYLE_3D = 'https://tiles.openfreemap.org/styles/liberty'; // free vector style, no API key
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var mapEl = map.getContainer(), rasterStyle = null, is3d = false, tour = [], idx = 0, right = 0, asked = 0, prevMin = '';
  var S = (function () { try { return JSON.parse(localStorage.getItem('khi.scout')) || { xp: 0, tours: 0 }; } catch (e) { return { xp: 0, tours: 0 }; } })();
  function save() { try { localStorage.setItem('khi.scout', JSON.stringify(S)); } catch (e) {} }

  /* ---------- what each stop teaches. General safety only; no phone numbers. ---------- */
  var KB = {
    flood: { fact: 'Floodwater can hide open manholes, potholes and fallen wires.', tip: 'Do not wade through it. Take a higher, drier lane.',
      q: 'What can floodwater hide?', a: 'Open manholes and live wires', w: ['Only harmless mud', 'Nothing at all'] },
    gutter: { fact: 'Overflowing sewage can carry germs that cause stomach illness and skin infections.', tip: 'Keep children and food away. Wash hands and feet if you touch it.',
      q: 'Why is an overflowing gutter a health problem?', a: 'The dirty water can spread disease', w: ['It only smells bad', 'It cools the street'] },
    manhole: { fact: 'An open manhole is very hard to see at night or under floodwater.', tip: 'Keep a safe distance, warn people nearby, then report it. Never go close in the dark.',
      q: 'What should you do about a missing manhole cover?', a: 'Keep away, warn others, then report it', w: ['Look inside to check', 'Jump over it'] },
    garbage: { fact: 'Garbage heaps block drains, which makes flooding worse, and attract pests.', tip: 'Do not burn it. The smoke is harmful to breathe.',
      q: 'How can a garbage heap make flooding worse?', a: 'It blocks the drains', w: ['It soaks up all the rain', 'It makes water flow faster'] },
    road: { fact: 'Dug-up roads are dangerous for bikes, prams and wheelchair users, especially after dark.', tip: 'Slow down, take another route, and keep to the safe edge.',
      q: 'Who is most at risk on a dug-up road?', a: 'Riders, older people and wheelchair users', w: ['Nobody', 'Only truck drivers'] },
    power: { fact: 'A power cut can also stop water pumps and switch off streetlights.', tip: 'Keep a torch charged and avoid unlit lanes at night.',
      q: 'What else can a power cut affect?', a: 'Water pumps and streetlights', w: ['Only televisions', 'Nothing else'] },
    light: { fact: 'Broken streetlights make lanes feel and be less safe, especially for women and older people.', tip: 'After dark, prefer lit routes and walk with a friend if you can.',
      q: 'Why does a dead streetlight matter?', a: 'People cannot see hazards or feel safe', w: ['It only looks untidy', 'It makes lanes quieter'] },
    wire: { fact: 'A fallen or exposed wire can electrify water and the ground around it.', tip: 'Stay far away. Never touch it or anything touching it. Keep others back and tell the electricity company.',
      q: 'You see a live wire on the ground. What do you do?', a: 'Stay far away and report it', w: ['Move it with a stick', 'Step over it quickly'] },
    block: { fact: 'Blocked lanes can stop ambulances and fire engines from getting through.', tip: 'Keep emergency routes clear and report anything that blocks them.',
      q: 'Why report a blocked lane?', a: 'Emergency vehicles may need to pass', w: ['It is never important', 'Only cars are affected'] },
    _: { fact: 'Reports confirmed by several neighbours give offices solid evidence to act on.', tip: 'Keep a safe distance from anything that looks dangerous.',
      q: 'When should you press "Still there"?', a: 'Only when you can see the problem yourself', w: ['Always, to earn points', 'Never'] }
  };

  /* ---------- 3D map ---------- */
  function addBuildings() {
    try {
      if (map.getLayer('building-3d') || map.getLayer('khi-3d')) return;
      var src = map.getStyle().sources, key = Object.keys(src).filter(function (k) { return src[k].type === 'vector'; })[0];
      if (!key) return;
      map.addLayer({ id: 'khi-3d', type: 'fill-extrusion', source: key, 'source-layer': 'building', minzoom: 14,
        paint: { 'fill-extrusion-color': '#d8d2c4', 'fill-extrusion-opacity': 0.9,
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0] } });
    } catch (e) { console.warn('3D buildings unavailable', e); }
  }
  function enter3D(done) {
    if (is3d) { if (done) done(); return; }
    rasterStyle = rasterStyle || map.getStyle();
    map.setMaxPitch(70);
    var finished = false;
    var timer = setTimeout(function () { // style did not load: keep the flat map but still tilt it
      if (finished) return; finished = true;
      map.setStyle(rasterStyle); is3d = true; label();
      map.easeTo({ pitch: 55, duration: reduce ? 0 : 800 });
      toast('3D buildings could not load. Showing a tilted map instead.');
      if (done) done();
    }, 9000);
    map.once('style.load', function () {
      if (finished) return; finished = true; clearTimeout(timer);
      addBuildings(); is3d = true; label();
      map.easeTo({ pitch: 62, bearing: -20, duration: reduce ? 0 : 900 });
      if (done) done();
    });
    map.setStyle(STYLE_3D);
  }
  function exit3D() {
    if (!is3d) return;
    is3d = false; label();
    map.setStyle(rasterStyle);
    map.easeTo({ pitch: 0, bearing: 0, duration: reduce ? 0 : 700 });
  }

  /* ---------- UI shell ---------- */
  var css = document.createElement('style');
  css.textContent =
    '.sc-ctl{position:absolute;top:10px;left:10px;z-index:4;display:flex;gap:8px;flex-wrap:wrap}' +
    '.sc-btn{min-height:40px;padding:0 14px;border:0;border-radius:12px;background:#0F5C63;color:#fff;font:800 14px Nunito,system-ui,sans-serif;cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,.25)}' +
    '.sc-btn.gold{background:#F2A900;color:#1F2933}.sc-btn.ghost{background:#E5E0D5;color:#1F2933;box-shadow:none}.sc-btn.green{background:#2E8B57}' +
    '.sc-btn:focus-visible{outline:3px solid #FFD15C;outline-offset:2px}.sc-btn[disabled]{opacity:.55;cursor:default}' +
    '.sc-panel{position:absolute;left:10px;right:10px;bottom:10px;z-index:5;max-width:560px;max-height:64%;overflow:auto;background:#fff;color:#1F2933;border-radius:16px;padding:14px;box-shadow:0 8px 28px rgba(0,0,0,.3);font:600 14px/1.45 Nunito,system-ui,sans-serif;display:flex;flex-direction:column;gap:10px}' +
    '.sc-panel[hidden]{display:none}.sc-top{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13px}' +
    '.sc-xp{background:#F2A900;border-radius:20px;padding:3px 12px;font-weight:800}.sc-x{border:0;background:#E5E0D5;border-radius:10px;width:34px;height:34px;font-size:18px;cursor:pointer}' +
    '.sc-title{display:flex;gap:10px;align-items:center;font-size:17px;font-weight:800}' +
    '.sc-box{border-radius:12px;padding:10px 12px}.sc-fact{background:#EAF3F4}.sc-tip{background:#FFF4D6}' +
    '.sc-opts{display:flex;flex-direction:column;gap:8px}.sc-opt{min-height:44px;text-align:left;border:2px solid #E5E0D5;border-radius:12px;background:#FAF7F0;padding:8px 12px;font:700 14px Nunito,system-ui,sans-serif;color:#1F2933;cursor:pointer}' +
    '.sc-opt.ok{border-color:#2E8B57;background:#E3F4EA}.sc-opt.no{border-color:#D64545;background:#FBE7E7}.sc-opt:focus-visible{outline:3px solid #F2A900}' +
    '.sc-row{display:flex;gap:8px;flex-wrap:wrap}.sc-fb{font-weight:800}' +
    '@media(prefers-reduced-motion:reduce){.sc-panel{scroll-behavior:auto}}';
  document.head.appendChild(css);

  var ctl = document.createElement('div'); ctl.className = 'sc-ctl';
  var b3 = btn('3D view', 'sc-btn'), bs = btn('Scout Mode', 'sc-btn gold');
  ctl.appendChild(b3); ctl.appendChild(bs); mapEl.appendChild(ctl);
  var panel = document.createElement('div'); panel.className = 'sc-panel'; panel.hidden = true;
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Scout Mode tour'); panel.setAttribute('aria-live', 'polite');
  mapEl.appendChild(panel);
  function btn(t, c) { var b = document.createElement('button'); b.type = 'button'; b.className = c; b.textContent = t; return b; }
  function label() { b3.textContent = is3d ? 'Flat map' : '3D view'; }
  b3.onclick = function () { is3d ? (closeTour(), exit3D()) : enter3D(); };
  bs.onclick = startTour;
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) closeTour(); });

  /* ---------- tour ---------- */
  function startTour() {
    if (typeof A === 'undefined' || !A.length) { toast('No alerts to explore yet. Add or wait for some first.'); return; }
    var c = map.getCenter();
    tour = A.slice().sort(function (p, q) {
      return Math.hypot(p.lng - c.lng, p.lat - c.lat) - Math.hypot(q.lng - c.lng, q.lat - c.lat);
    }).slice(0, 6).map(function (a) { return { a: a, done: false }; });
    idx = 0; right = 0; asked = 0;
    prevMin = mapEl.style.minHeight; mapEl.style.minHeight = '680px'; map.resize();
    bs.disabled = true;
    enter3D(function () { show(); });
  }
  function closeTour() {
    panel.hidden = true; bs.disabled = false;
    mapEl.style.minHeight = prevMin; map.resize();
  }
  function fly(a) {
    var o = { center: [a.lng, a.lat], zoom: 18, pitch: 65, bearing: (idx * 55) % 360 - 30 };
    if (reduce) map.jumpTo(o); else map.flyTo(Object.assign(o, { speed: 0.9 }));
  }
  function el(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }
  function show() {
    var st = tour[idx], a = st.a, info = typeInfo(a.slug), kb = KB[a.slug] || KB._;
    try { hid = a.id; drawMap(); drawList(); } catch (e) {}
    fly(a);
    panel.hidden = false; panel.innerHTML = '';

    var top = el('div', 'sc-top');
    top.appendChild(el('span', '', 'Stop ' + (idx + 1) + ' of ' + tour.length));
    top.appendChild(el('span', 'sc-xp', 'Scout XP ' + S.xp));
    var x = el('button', 'sc-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close Scout Mode'); x.onclick = closeTour;
    top.appendChild(x); panel.appendChild(top);

    var title = el('div', 'sc-title');
    var ic = el('span', 'al-icon'); ic.style.background = info.c; ic.style.color = info.tc; ic.innerHTML = iconSvg(info.icon);
    title.appendChild(ic); title.appendChild(el('span', '', tn(a.slug))); panel.appendChild(title);
    panel.appendChild(el('div', '', a.gali + ' · ' + a.confirms + ' confirmed · reported ' + ago(a.created_at) + ' · ' + Math.round(a.freshness * 100) + '% fresh'));

    var f = el('div', 'sc-box sc-fact'); f.appendChild(el('b', '', 'Did you know? ')); f.appendChild(document.createTextNode(kb.fact)); panel.appendChild(f);
    var t = el('div', 'sc-box sc-tip'); t.appendChild(el('b', '', 'Stay safe: ')); t.appendChild(document.createTextNode(kb.tip + ' Report to: ' + info.o + '.')); panel.appendChild(t);

    panel.appendChild(el('b', '', 'Quick quiz: ' + kb.q));
    var opts = [kb.a].concat(kb.w).sort(function () { return Math.random() - 0.5; });
    var box = el('div', 'sc-opts'), fb = el('div', 'sc-fb');
    opts.forEach(function (o) {
      var b = el('button', 'sc-opt', o); b.type = 'button';
      b.onclick = function () {
        if (st.done) return; st.done = true; asked++;
        var ok = o === kb.a;
        if (ok) { right++; S.xp += 10; save(); }
        b.classList.add(ok ? 'ok' : 'no');
        box.querySelectorAll('.sc-opt').forEach(function (n) { if (n.textContent === kb.a) n.classList.add('ok'); n.disabled = true; });
        fb.textContent = ok ? 'Correct! +10 Scout XP' : 'Not quite. The safe answer is highlighted.';
        top.querySelector('.sc-xp').textContent = 'Scout XP ' + S.xp;
      };
      box.appendChild(b);
    });
    panel.appendChild(box); panel.appendChild(fb);

    var row = el('div', 'sc-row');
    var still = el('button', 'sc-btn green', 'Still there (I can see it)'); still.type = 'button';
    still.onclick = function () { act(a, 'still_there'); };
    var back = el('button', 'sc-btn ghost', 'Back'); back.type = 'button'; back.disabled = idx === 0;
    back.onclick = function () { idx--; show(); };
    var next = el('button', 'sc-btn', idx < tour.length - 1 ? 'Next stop' : 'Finish'); next.type = 'button';
    next.onclick = function () { if (idx < tour.length - 1) { idx++; show(); } else finish(); };
    row.appendChild(still); row.appendChild(back); row.appendChild(next); panel.appendChild(row);
    panel.appendChild(el('div', '', 'Pressing "Still there" only works when you are really near the alert. Quiz XP stays on this device; real points come from confirmations.'));
  }
  function finish() {
    S.tours++; save(); panel.innerHTML = '';
    var top = el('div', 'sc-top'); top.appendChild(el('b', '', 'Tour complete')); top.appendChild(el('span', 'sc-xp', 'Scout XP ' + S.xp));
    var x = el('button', 'sc-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.onclick = closeTour; top.appendChild(x); panel.appendChild(top);
    panel.appendChild(el('div', 'sc-title', 'Shabash, Scout!'));
    panel.appendChild(el('div', '', 'You visited ' + tour.length + ' stops and answered ' + right + ' of ' + asked + ' quiz questions correctly. Tours completed: ' + S.tours + '.'));
    panel.appendChild(el('div', 'sc-box sc-tip', 'Next step: go to a real problem near you, confirm it with "Still there", and your neighbours get a fresher map.'));
    var row = el('div', 'sc-row');
    var again = el('button', 'sc-btn', 'Tour again'); again.type = 'button'; again.onclick = function () { closeTour(); startTour(); };
    var done = el('button', 'sc-btn ghost', 'Back to map'); done.type = 'button'; done.onclick = closeTour;
    row.appendChild(again); row.appendChild(done); panel.appendChild(row);
  }
})();
