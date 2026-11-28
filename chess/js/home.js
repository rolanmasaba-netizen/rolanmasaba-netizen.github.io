import { h, toast, themeRu, download, modal } from './util.js';
import * as S from './store.js';
import { puzState, dueFails } from './puzzles.js';
import { totalDue } from './openings.js';
import { gamesState } from './play.js';

export function mount(root, app) {
  const wrap = h('div', {});
  root.appendChild(wrap);

  function render() {
    wrap.innerHTML = '';
    const act = S.load('act', {})[S.today()] || {};
    const p = puzState();
    const od = totalDue();
    const gs = gamesState();
    const streak = S.streak();

    // План на сегодня (для начинающего)
    const drillGoal = Math.max(1, Math.min(10, od.due + Math.min(od.fresh, 8)));
    const plan = [
      { t: 'Задачи', goal: 15, have: act.puz || 0, sub: 'короткие тактики около твоего рейтинга', go: () => app.go('puzzles') },
      { t: 'Дебюты', goal: drillGoal, have: act.drill || 0, sub: od.due ? `на повтор ${od.due} позиций` : 'выучи новые позиции', go: () => app.go('openings') },
      { t: 'Партия', goal: 1, have: act.games || 0, sub: 'против движка, с тренером, затем разбор ошибок', go: () => app.go('play') },
      { t: 'Основы', goal: 1, have: (act.basics || 0) + (act.end || 0), sub: 'матовый узор или эндшпиль', go: () => app.go('learn') },
    ];
    const done = plan.filter((x) => x.have >= x.goal).length;
    const planBox = h('div', { class: 'card' },
      h('div', { class: 'row' }, h('h3', { class: 'grow' }, 'План на сегодня'), h('span', { class: 'pill' + (streak ? ' ok' : '') }, `🔥 серия: ${streak} дн.`)),
      h('p', { class: 'muted small' }, `Выполнено ${done} из ${plan.length}. Около 25–30 минут в день — этого достаточно для роста.`),
      ...plan.map((x) => h('div', { class: 'plan-item' + (x.have >= x.goal ? ' done' : ''), onclick: x.go },
        h('div', { class: 'grow' }, h('b', {}, `${x.have >= x.goal ? '✔ ' : ''}${x.t}: ${Math.min(x.have, x.goal)}/${x.goal}`), h('div', { class: 'muted small' }, x.sub)),
        h('div', { class: 'bar' }, h('div', { style: `width:${Math.min(100, (x.have / x.goal) * 100)}%` })))));

    // Рейтинг задач — график
    const chart = ratingChart(p.hist);
    const ratingBox = h('div', { class: 'card' },
      h('div', { class: 'row' }, h('h3', { class: 'grow' }, 'Рейтинг в задачах'), h('span', { class: 'big' }, Math.round(p.r))),
      chart,
      h('p', { class: 'muted small' }, `Решено ${p.solved} из ${p.total}${p.total ? ` (${Math.round((p.solved / p.total) * 100)}%)` : ''} · ошибок на повтор: ${Object.keys(p.fails).length} (сегодня ${dueFails(p).length})`));

    // Темы
    const rows = Object.entries(p.themes).filter(([t]) => !['short', 'long', 'oneMove', 'veryLong', 'middlegame', 'opening', 'endgame', 'crushing', 'advantage', 'mate', 'equality'].includes(t))
      .map(([t, e]) => ({ t, n: e.n, ok: e.ok, acc: e.ok / e.n }));
    const enough = rows.filter((r) => r.n >= 5).sort((a, b) => a.acc - b.acc);
    const weak = new Set(enough.slice(0, 3).map((r) => r.t));
    const themeBox = h('div', { class: 'card' }, h('h3', {}, 'Точность по темам'));
    if (!enough.length) themeBox.appendChild(h('p', { class: 'muted' }, 'Реши хотя бы 30–50 задач — здесь появятся твои слабые темы.'));
    for (const r of enough.slice(0, 14)) {
      themeBox.appendChild(h('div', { class: 'theme-row' + (weak.has(r.t) ? ' weak' : ''), onclick: () => app.goPuzzles(r.t) },
        h('span', { class: 'grow' }, (weak.has(r.t) ? '⚠ ' : '') + themeRu(r.t)),
        h('span', { class: 'muted small' }, `${r.ok}/${r.n}`),
        h('div', { class: 'bar' }, h('div', { style: `width:${Math.round(r.acc * 100)}%` })),
        h('b', { class: 'pct' }, Math.round(r.acc * 100) + '%')));
    }
    if (weak.size) themeBox.appendChild(h('p', { class: 'muted small' }, 'Нажми на тему, чтобы решать задачи только на неё.'));

    // Партии и дебюты
    let w = 0, d = 0, l = 0;
    for (const g of gs.list) { if (g.result === '1/2-1/2') d++; else if ((g.result === '1-0') === (g.color === 'w')) w++; else l++; }
    const miscBox = h('div', { class: 'card' }, h('h3', {}, 'Прогресс'),
      h('div', { class: 'stats' },
        stat('Партий', gs.list.length), stat('+ / = / −', `${w}/${d}/${l}`),
        stat('Дебюты на повтор', od.due), stat('Новых позиций', od.fresh)));

    // Данные
    const fileInp = h('input', { type: 'file', accept: 'application/json,.json', style: 'display:none' });
    fileInp.onchange = async () => {
      const f = fileInp.files[0]; if (!f) return;
      try { S.importAll(JSON.parse(await f.text())); toast('Прогресс загружен'); render(); } catch (e) { toast('Ошибка: ' + e.message); }
    };
    const dataBox = h('div', { class: 'card' }, h('h3', {}, 'Данные'),
      h('p', { class: 'muted small' }, 'Прогресс хранится только на этом устройстве. Делай резервную копию — например, раз в неделю.'),
      h('div', { class: 'row wrap' },
        h('button', { class: 'btn', onclick: () => download(`shakhmaty-progress-${S.today()}.json`, JSON.stringify(S.exportAll())) }, 'Экспорт'),
        h('button', { class: 'btn', onclick: () => fileInp.click() }, 'Импорт'),
        h('button', { class: 'btn danger small', onclick: async () => { if (await modal('Сбросить весь прогресс?', 'Это нельзя отменить. Сначала сделай экспорт.', [{ t: 'Сбросить', v: 1, cls: 'danger' }, { t: 'Отмена', v: 0 }])) { S.resetAll(); render(); } } }, 'Сброс')),
      fileInp);
    wrap.append(planBox, ratingBox, themeBox, miscBox, dataBox);
  }

  render();
  return { show: render };
}

function stat(label, val) { return h('div', { class: 'stat' }, h('b', {}, String(val)), h('span', { class: 'muted small' }, label)); }

function ratingChart(hist) {
  const W = 340, H = 120, P = 26;
  if (!hist || hist.length < 2) return h('p', { class: 'muted' }, 'График появится после первых задач.');
  const pts = hist.slice(-200);
  const rs = pts.map((p) => p[1]);
  let lo = Math.min(...rs), hi = Math.max(...rs);
  if (hi - lo < 100) { const m = (hi + lo) / 2; lo = m - 50; hi = m + 50; }
  const x = (i) => P + (i / (pts.length - 1)) * (W - P - 6);
  const y = (r) => 6 + (1 - (r - lo) / (hi - lo)) * (H - 22);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
  const svg = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="График рейтинга">
    <line x1="${P}" y1="${y(hi)}" x2="${W - 6}" y2="${y(hi)}" class="grid"/><line x1="${P}" y1="${y(lo)}" x2="${W - 6}" y2="${y(lo)}" class="grid"/>
    <text x="2" y="${y(hi) + 4}" class="ax">${Math.round(hi)}</text><text x="2" y="${y(lo) + 4}" class="ax">${Math.round(lo)}</text>
    <path d="${d}" class="line"/><circle cx="${x(pts.length - 1)}" cy="${y(rs[rs.length - 1])}" r="3" class="dot"/>
    <text x="${P}" y="${H - 2}" class="ax">последние ${pts.length} задач</text></svg>`;
  return h('div', { html: svg });
}
