import * as Home from './home.js';
import * as Puzzles from './puzzles.js';
import * as Openings from './openings.js';
import * as Play from './play.js';
import * as Learn from './learn.js';

const VIEWS = {
  home: { title: 'Сегодня', mod: Home },
  puzzles: { title: 'Задачи', mod: Puzzles },
  openings: { title: 'Дебюты', mod: Openings },
  play: { title: 'Партия', mod: Play },
  learn: { title: 'Учёба', mod: Learn },
};
const mounted = {};

const app = {
  go(name) { if (location.hash !== '#' + name) location.hash = name; else show(name); },
  goPuzzles(theme) {
    app.go('puzzles');
    setTimeout(() => mounted.puzzles && mounted.puzzles.startTheme(theme), 0);
  },
  views: mounted,
};
window.chessApp = app; // для отладки и тестов

function show(name) {
  if (!VIEWS[name]) name = 'home';
  for (const k of Object.keys(VIEWS)) {
    const sec = document.getElementById('v-' + k);
    sec.hidden = k !== name;
    document.querySelector(`.tab[data-v="${k}"]`).classList.toggle('on', k === name);
  }
  document.getElementById('title').textContent = VIEWS[name].title;
  const sec = document.getElementById('v-' + name);
  if (!mounted[name]) mounted[name] = VIEWS[name].mod.mount(sec, app);
  else if (mounted[name].show) mounted[name].show();
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', () => show(location.hash.slice(1)));
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => app.go(t.dataset.v)));
show(location.hash.slice(1) || 'home');

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
}
