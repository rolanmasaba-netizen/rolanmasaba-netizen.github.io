/* Общий набор эффектов демо-сайтов (template2): Motion (vanilla, js/motion.js 12.23.25) + компоненты Kokonut UI, перенесённые на чистый JS/CSS.
   Kokonut UI (https://kokonutui.com, MIT, kokonut-labs) написан на React + Tailwind + motion/react;
   здесь — ванильные порты: Gradient Button, Slide Text Button, Dynamic Text (режим decode),
   Particle Button, Background Paths. Без JS страница работает как раньше. */
(function () {
  var M = window.Motion;
  if (!M) return;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var EASE = [0.23, 1, 0.32, 1];

  var css = document.createElement('style');
  css.textContent = [
    /* полоса прогресса прокрутки */
    '.rate{transition:none!important}.rate:hover{transform:none}',
    /* .slides в шаблоне без размеров: при transform фото схлопывались (зелёный экран) — растягиваем на весь hero */
    '.hero .slides{position:absolute;inset:0;transform-origin:50% 100%}',
    '.kk-progress{position:fixed;left:0;right:0;top:0;height:3px;z-index:60;background:var(--grad);transform-origin:0 50%;transform:scaleX(0);pointer-events:none}',
    /* Gradient Button — цвета от темы сайта (--main, --dark) */
    '.kk-grad{position:relative;overflow:hidden;border:2px solid transparent!important;background:linear-gradient(#fff,color-mix(in srgb,var(--main) 6%,#fff)) padding-box,linear-gradient(180deg,color-mix(in srgb,var(--main) 75%,#fff),color-mix(in srgb,var(--main) 45%,#fff),color-mix(in srgb,var(--main) 20%,#fff)) border-box!important;box-shadow:inset 0 0 10px color-mix(in srgb,var(--main) 25%,transparent),0 10px 30px rgba(0,0,0,.25);backdrop-filter:none!important;}',
    '.kk-grad:active{transform:scale(.97)}',
    '.kk-grad .kk-t{background:linear-gradient(180deg,var(--dark),var(--main));-webkit-background-clip:text;background-clip:text;color:transparent}',
    '.kk-grad::after{content:"";position:absolute;inset:0;background:linear-gradient(120deg,transparent 30%,rgba(255,255,255,.75) 50%,transparent 70%);transform:translateX(-120%);transition:transform .6s cubic-bezier(.23,1,.32,1);pointer-events:none}',
    '.kk-grad:hover::after{transform:translateX(120%)}',
    /* Slide Text Button */
    '.kk-slide{display:inline-grid;overflow:hidden;vertical-align:bottom}',
    '.kk-slide>span{grid-area:1/1;transition:transform .2s cubic-bezier(.77,0,.175,1)}',
    '.kk-slide>span+span{transform:translateY(110%)}',
    'a:hover>.kk-slide>span:first-child,a:focus-visible>.kk-slide>span:first-child{transform:translateY(-110%)}',
    'a:hover>.kk-slide>span+span,a:focus-visible>.kk-slide>span+span{transform:none}',
    /* Dynamic Text (decode) */
    '.kk-dyn{display:inline-block;white-space:nowrap}',
    '.kk-dyn .c{display:inline-block}',
    '.kk-dyn .c.s{opacity:.55}',
    /* Particle Button */
    '.kk-pb{position:relative}',
    '.kk-pb .kk-lab{display:inline-flex;align-items:center;gap:8px}',
    '.kk-spin{width:18px;height:18px;border-radius:50%;border:2.5px solid currentColor;border-right-color:transparent;animation:kkspin .7s linear infinite}',
    '@keyframes kkspin{to{transform:rotate(360deg)}}',
    '.kk-burst{position:absolute;inset:-60px;pointer-events:none;z-index:3}',
    /* Background Paths */
    '.final canvas.kk-paths{position:absolute;inset:0;width:100%;height:100%;z-index:1;pointer-events:none;-webkit-mask-image:linear-gradient(90deg,transparent,#000 15%,#000 85%,transparent);mask-image:linear-gradient(90deg,transparent,#000 15%,#000 85%,transparent)}'
  ].join('\n');
  document.head.appendChild(css);

  /* ---------- Motion: полоса прогресса и параллакс первого экрана ---------- */
  if (!reduce) {
    var bar = document.createElement('div');
    bar.className = 'kk-progress'; bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
    M.scroll(M.animate(bar, { scaleX: [0, 1] }, { ease: 'linear' }));

    var hero = $('.hero'), slides = $('.hero .slides');
    if (hero && slides) {
      M.scroll(M.animate(slides, { y: [0, 120], scale: [1, 1.2] }, { ease: 'linear' }),
        { target: hero, offset: ['start start', 'end start'] });
    }

    /* Motion-жесты: пружинящие карточки (hover — курсор, press — палец/клик) */
    var spring = { type: 'spring', stiffness: 400, damping: 18 };
    M.hover('.dish, .rate, .gallery > *', function (el) {
      M.animate(el, { scale: 1.04 }, spring);
      return function () { M.animate(el, { scale: 1 }, spring); };
    });
    M.press('.dish, .rate, .gallery > *, .kk-grad', function (el) {
      M.animate(el, { scale: 0.96 }, { type: 'spring', stiffness: 600, damping: 25 });
      return function () { M.animate(el, { scale: 1 }, spring); };
    });

    /* лента фото: при появлении — веер с пружиной */
    M.inView('.strip', function (el) {
      M.animate(el.querySelectorAll('button'), { opacity: [0, 1], y: [30, 0], rotate: [-6, 0] },
        { delay: M.stagger(0.06), type: 'spring', stiffness: 220, damping: 18 });
    }, { amount: 0.2 });
  }

  /* ---------- Kokonut: Gradient Button — «Что попробовать» на первом экране ---------- */
  var g = $('.hero .btn-glass');
  if (g) { g.classList.add('kk-grad'); g.innerHTML = '<span class="kk-t">' + g.innerHTML + '</span>'; }

  /* ---------- Kokonut: Slide Text Button — «Позвонить» в меню: при наведении выезжает номер ---------- */
  var nc = $('nav .nav-call'), ph = (window.PHONE || '').trim();
  if (nc && ph) {
    var a = nc.textContent;
    nc.setAttribute('aria-label', a.replace(/^[^0-9A-Za-zА-Яа-яЁё]+/, '') + ' ' + ph);
    nc.innerHTML = '<span class="kk-slide" aria-hidden="true"><span>' + a + '</span><span>' + ph + '</span></span>';
  }

  /* ---------- Kokonut: Dynamic Text (decode) — подпись под названием ---------- */
  // слова задаются в data/<slug>.json → fx.words (только из атрибутов карточки 2ГИС)
  var WORDS = (window.FX && window.FX.words) || [];
  var k = $('.hero .kicker');
  if (k && !reduce && WORDS.length > 1) {
    k.setAttribute('aria-label', WORDS.join(', '));
    var box = document.createElement('span'); box.className = 'kk-dyn'; box.setAttribute('aria-hidden', 'true');
    k.textContent = ''; k.appendChild(box);
    var GLYPHS = 'абвгдежзиклмнопрстуфхцчшщэюя0123456789';
    var paint = function (word, locked) {
      box.innerHTML = word.split('').map(function (ch, i) {
        if (ch === ' ') return '<span class="c">&nbsp;</span>';
        return i < locked ? '<span class="c">' + ch + '</span>'
          : '<span class="c s">' + GLYPHS[Math.floor(Math.random() * GLYPHS.length)] + '</span>';
      }).join('');
    };
    var wi = 0;
    var decode = function (word, done) {
      var locked = 0, t0 = performance.now(), dur = 60 * word.length;
      (function tick() {
        var p = Math.min(1, (performance.now() - t0) / dur);
        locked = Math.floor(p * word.length);
        paint(word, locked);
        if (p < 1) setTimeout(tick, 50); else { paint(word, word.length); done && done(); }
      })();
    };
    paint(WORDS[0], WORDS[0].length);
    setTimeout(function loop() {
      wi = (wi + 1) % WORDS.length;
      decode(WORDS[wi], function () { setTimeout(loop, 2800); });
    }, 4200); // после вступления первого экрана (Anime.js)
  }

  /* ---------- Kokonut: Particle Button — «Скопировать номер» ---------- */
  var cp = $('#copy');
  if (cp) {
    var orig = cp.innerHTML;
    cp.classList.add('kk-pb');
    cp.addEventListener('click', function () {
      if (cp.dataset.busy) return; cp.dataset.busy = 1;
      var swap = function (html) {
        return M.animate(cp, { opacity: [1, 0], y: [0, -8], filter: ['blur(0px)', 'blur(2px)'] }, { duration: 0.15, ease: EASE })
          .then(function () {
            cp.innerHTML = html;
            return M.animate(cp, { opacity: [0, 1], y: [8, 0], filter: ['blur(2px)', 'blur(0px)'] }, { duration: 0.2, ease: EASE });
          });
      };
      swap('<span class="kk-lab"><span class="kk-spin"></span>Копируем…</span>').then(function () {
        setTimeout(function () {
          swap('<span class="kk-lab"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path class="kk-chk" d="M5 12.5l4.5 4.5L19 7.5"/></svg>Номер скопирован</span>').then(function () {
            var p = cp.querySelector('.kk-chk');
            if (p && !reduce) {
              var L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L;
              M.animate(p, { strokeDashoffset: [L, 0] }, { duration: 0.3, delay: 0.08, ease: EASE });
              burst(cp);
            }
            setTimeout(function () { swap(orig).then(function () { delete cp.dataset.busy; }); }, 1600);
          });
        }, 350);
      });
    });
  }
  function burst(host) {
    var c = document.createElement('canvas'); c.className = 'kk-burst';
    host.appendChild(c);
    var r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    c.width = r.width * dpr; c.height = r.height * dpr;
    var ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    var cs = getComputedStyle(document.documentElement);
    var cols = [cs.getPropertyValue('--main').trim() || '#2f6b4f', cs.getPropertyValue('--accent').trim() || '#e3a548', '#fff'];
    var cx = r.width / 2, cy = r.height / 2, parts = [];
    for (var i = 0; i < 18; i++) {
      var a = Math.random() * Math.PI * 2, v = 0.25 + Math.random() * 0.35;
      parts.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.25, s: 3 + Math.random() * 4, c: cols[i % 3], rot: Math.random() * 6 });
    }
    var t0 = performance.now(), last = t0, LIFE = 650, G = 0.0016, DRAG = 0.0022;
    (function frame(now) {
      var dt = now - last; last = now; var t = (now - t0) / LIFE;
      ctx.clearRect(0, 0, r.width, r.height);
      if (t >= 1) { c.remove(); return; }
      parts.forEach(function (p) {
        p.vx *= 1 - DRAG * dt; p.vy = p.vy * (1 - DRAG * dt) + G * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 0.01;
        ctx.save(); ctx.globalAlpha = 1 - t * t; ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6); ctx.restore();
      });
      requestAnimationFrame(frame);
    })(t0);
  }

  /* ---------- Kokonut: Background Paths — линии в финальном блоке, отталкиваются от курсора ---------- */
  var fin = $('.final');
  if (fin && !reduce) {
    var cv = document.createElement('canvas'); cv.className = 'kk-paths'; cv.setAttribute('aria-hidden', 'true');
    fin.insertBefore(cv, fin.firstChild.nextSibling);
    var cx2 = cv.getContext('2d'), W = 0, H = 0, D = 1, mouse = { x: -9999, y: -9999 }, start = 0, running = false;
    var LAYERS = [{ w: 1, o: .16 }, { w: 1.25, o: .26 }, { w: 1.5, o: .4 }], N = 42, S = 64, ANG = -8 * Math.PI / 180;
    var size = function () { var b = fin.getBoundingClientRect(); D = window.devicePixelRatio || 1; W = b.width; H = b.height; cv.width = W * D; cv.height = H * D; };
    fin.addEventListener('pointermove', function (e) { var b = fin.getBoundingClientRect(); mouse.x = e.clientX - b.left; mouse.y = e.clientY - b.top; });
    fin.addEventListener('pointerleave', function () { mouse.x = mouse.y = -9999; });
    window.addEventListener('resize', size);
    var draw = function (now) {
      if (!running) return;
      cx2.setTransform(D, 0, 0, D, 0, 0); cx2.clearRect(0, 0, W, H);
      var time = (now - start) / 1000;
      for (var i = 0; i < N; i++) {
        var L = LAYERS[i % 3], prog = Math.max(0, Math.min(1, (now - start - i * 40) / 1400));
        prog = 1 - Math.pow(1 - prog, 3); // cubic ease-out
        if (prog <= 0) continue;
        var base = (i / (N - 1)) * (H * 1.6) - H * 0.3;
        cx2.beginPath();
        var last = Math.floor(S * prog);
        for (var j = 0; j <= last; j++) {
          var u = j / S, x = u * W;
          var y = base + Math.tan(ANG) * x + Math.sin(u * 6 + i * 0.35 + time * 0.6) * (10 + (i % 7) * 2);
          var dx = x - mouse.x, dy = y - mouse.y, d = Math.sqrt(dx * dx + dy * dy);
          if (d < 150) y += (dy >= 0 ? 1 : -1) * 56 * (1 - d / 150);
          j ? cx2.lineTo(x, y) : cx2.moveTo(x, y);
        }
        cx2.strokeStyle = 'rgba(255,255,255,' + L.o + ')'; cx2.lineWidth = L.w; cx2.stroke();
      }
      requestAnimationFrame(draw);
    };
    M.inView(fin, function () {
      size(); start = performance.now(); running = true; requestAnimationFrame(draw);
      return function () { running = false; };
    }, { amount: 0.1 });
  }
})();
