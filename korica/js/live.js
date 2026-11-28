/* Общий набор эффектов демо-сайтов (template2) — «живые» анимации на Anime.js 3.2.2 (локальный файл js/anime.min.js).
   Контент виден и без JS: стартовые состояния задаются только здесь, прямо перед анимацией.
   При prefers-reduced-motion ничего не анимируем. */
(function () {
  if (!window.anime) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };

  // CSS-«reveal» шаблона анимирует те же блоки — отключаем его для блоков, которые ведёт Anime.js
  var st = document.createElement('style');
  st.textContent =
    '.reveal{transform:none!important;transition:none!important}' +
    'h1 .ch{display:inline-block;will-change:transform}' +
    '.leaf{position:absolute;pointer-events:none;font-size:22px;opacity:0;z-index:1;filter:drop-shadow(0 4px 8px rgba(0,0,0,.25))}' +
    '.hero{overflow:hidden}' +
    '.eyebrow,.dish,.try li,.gallery>*,.rv,.chip,.rate{will-change:transform,opacity}';
  document.head.appendChild(st);

  /* 1. Первый экран: буквы названия, подзаголовок, кнопки */
  var h1 = $('.hero h1');
  if (h1) {
    var txt = h1.textContent;
    h1.setAttribute('aria-label', txt);
    // буквы внутри слов, слова через обычный пробел — длинное название может переноситься
    h1.innerHTML = txt.split(' ').map(function (w) {
      return '<span style="white-space:nowrap" aria-hidden="true">' + w.split('').map(function (c) {
        return '<span class="ch">' + c + '</span>';
      }).join('') + '</span>';
    }).join(' ');
    anime.timeline({ easing: 'easeOutExpo' })
      .add({ targets: '.hero .badge', opacity: [0, 1], translateY: [-14, 0], duration: 600 })
      .add({ targets: '.hero h1 .ch', opacity: [0, 1], translateY: [60, 0], rotate: [12, 0],
             delay: anime.stagger(70), duration: 1100 }, '-=300')
      .add({ targets: '.hero .kicker', opacity: [0, 1], letterSpacing: ['0.4em', '0.06em'], duration: 900 }, '-=800')
      .add({ targets: '.hero .lead', opacity: [0, 1], translateY: [20, 0], duration: 800 }, '-=600')
      .add({ targets: '.hero .btns .btn', opacity: [0, 1], translateY: [24, 0], scale: [.9, 1],
             delay: anime.stagger(120), duration: 800, easing: 'easeOutElastic(1, .7)' }, '-=500');
  }

  /* 2. Листики, плывущие по первому экрану */
  var hero = $('.hero');
  if (hero) {
    var FX = window.FX || {};
    (FX.leaves || ['🌿', '🍃', '🌱', '🍃', '🌿']).forEach(function (e, i) {
      var l = document.createElement('span');
      l.className = 'leaf'; l.textContent = e; l.setAttribute('aria-hidden', 'true');
      l.style.left = (8 + i * 19) + '%'; l.style.top = '-30px';
      hero.appendChild(l);
      (function fall() {
        anime({
          targets: l,
          translateY: [0, hero.offsetHeight + 60],
          translateX: function () { return anime.random(-60, 60); },
          rotate: function () { return anime.random(-180, 180); },
          opacity: [{ value: .85, duration: 600 }, { value: .85, duration: 4000 }, { value: 0, duration: 800 }],
          duration: anime.random(7000, 11000), delay: i * 1300 + anime.random(0, 1500), easing: 'linear',
          complete: function () { fall(); }
        });
      })();
    });
  }

  /* 3. Счётчики рейтингов: 0 → 4,9 */
  function countUp(el) {
    var target = parseFloat(el.textContent.replace(',', '.'));
    if (isNaN(target)) return;
    var o = { v: 0 };
    anime({ targets: o, v: target, duration: 1600, easing: 'easeOutCubic',
      update: function () { el.textContent = o.v.toFixed(1).replace('.', ','); } });
  }

  /* 4. Появление блоков при прокрутке */
  // Блок запускается, когда виден на экране, или сразу, если уже остался выше экрана
  // (переход по ссылке меню «перепрыгивает» блоки — они не должны остаться невидимыми).
  var pending = [];
  var once = function (el, fn, thr) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) return;
    fn.prep && fn.prep();
    var done = false, go = function () { if (done) return; done = true; io.disconnect(); fn(); };
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting || e.boundingClientRect.bottom < 0) go(); });
    }, { threshold: thr || .15 });
    io.observe(el);
    pending.push({ el: el, go: go });
  };
  var sweep = function () {
    pending = pending.filter(function (p) { if (p.el.getBoundingClientRect().bottom < 0) { p.go(); return false; } return true; });
  };
  window.addEventListener('scroll', function () { clearTimeout(sweep.t); sweep.t = setTimeout(sweep, 120); }, { passive: true });
  var hide = function (sel) { $$(sel).forEach(function (x) { x.style.opacity = 0; }); };

  // рейтинги
  var rt = function () {
    anime({ targets: '.ratings .rate', opacity: [0, 1], translateY: [40, 0], delay: anime.stagger(150), duration: 900, easing: 'easeOutBack' });
    $$('.ratings .num').forEach(countUp);
  };
  rt.prep = function () { hide('.ratings .rate'); };
  once($('.ratings'), rt, .3);

  // заголовки разделов
  // (наблюдаем за h2: надзаголовок в некоторых блоках скрыт шаблоном через display:none)
  $$('section h2').forEach(function (h) {
    var eb = h.parentNode.querySelector('.eyebrow');
    var f = function () {
      if (eb) anime({ targets: eb, opacity: [0, 1], translateX: [-30, 0], duration: 700, easing: 'easeOutQuad' });
      anime({ targets: h, opacity: [0, 1], translateY: [24, 0], duration: 900, delay: 120, easing: 'easeOutExpo' });
    };
    f.prep = function () { if (eb) eb.style.opacity = 0; h.style.opacity = 0; };
    once(h, f, .5);
  });

  // карточки блюд — волной, с лёгким наклоном
  var ds = function () {
    anime({ targets: '.dishes .dish', opacity: [0, 1], translateY: [70, 0], rotate: function (el, i) { return [i % 2 ? 4 : -4, 0]; },
      scale: [.92, 1], delay: anime.stagger(110), duration: 1000, easing: 'easeOutElastic(1, .8)' });
  };
  ds.prep = function () { hide('.dishes .dish'); };
  once($('.dishes'), ds);

  // «Что хвалят гости» — иконки подпрыгивают
  var tr = function () {
    anime.timeline()
      .add({ targets: '.try li', opacity: [0, 1], translateX: [-40, 0], delay: anime.stagger(100), duration: 700, easing: 'easeOutCubic' })
      .add({ targets: '.try .ico2', scale: [0, 1], rotate: [-90, 0], delay: anime.stagger(100), duration: 900, easing: 'easeOutElastic(1, .5)' }, 0);
  };
  tr.prep = function () { hide('.try li'); };
  once($('.try'), tr);

  // галерея — из центра сетки
  var gl = function () {
    anime({ targets: '.gallery > *', opacity: [0, 1], scale: [.6, 1], delay: anime.stagger(80, { from: 'center' }), duration: 900, easing: 'easeOutBack' });
  };
  gl.prep = function () { hide('.gallery > *'); };
  once($('.gallery'), gl);

  // отзывы — по очереди слева/справа
  var rv = function () {
    anime({ targets: '.reviews .rv', opacity: [0, 1], translateX: function (el, i) { return [i % 2 ? 50 : -50, 0]; },
      delay: anime.stagger(120), duration: 900, easing: 'easeOutQuart' });
    anime({ targets: '.reviews .av', scale: [0, 1], delay: anime.stagger(120, { start: 300 }), duration: 800, easing: 'easeOutElastic(1, .6)' });
  };
  rv.prep = function () { hide('.reviews .rv'); };
  once($('.reviews'), rv);

  // особенности — «рассыпаются» чипы
  var ch = function () {
    anime({ targets: '.chips .chip', opacity: [0, 1], scale: [0, 1], translateY: [20, 0], delay: anime.stagger(50, { from: 'first' }), duration: 700, easing: 'easeOutBack' });
  };
  ch.prep = function () { hide('.chips .chip'); };
  once($('.chips'), ch, .3);

  // финальный блок
  var fn = function () {
    anime({ targets: '.final h2, .final p, .final .btn', opacity: [0, 1], translateY: [30, 0], delay: anime.stagger(150), duration: 900, easing: 'easeOutExpo' });
  };
  fn.prep = function () { hide('.final h2, .final p, .final .btn'); };
  once($('.final'), fn, .3);

  /* 5. Пружинящие карточки под пальцем/курсором — теперь в js/kokonut.js (Motion hover/press) */

  /* 6. Кнопка «Позвонить» мягко «дышит» */
  anime({ targets: '.fab .btn-main, .nav-call', scale: [1, 1.05], direction: 'alternate', loop: true, duration: 1400, easing: 'easeInOutSine', delay: 2500 });
})();
