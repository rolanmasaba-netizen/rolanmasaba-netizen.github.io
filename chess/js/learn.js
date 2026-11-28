// Раздел «Учёба»: основы (матовые узоры, «не зевай»), эндшпили против Stockfish.
import { Chess } from '../vendor/chess.js';
import { Board, uciToMove } from './board.js';
import { h, toast, sleep, modal } from './util.js';
import { analyse } from './engine.js';
import { evalWhite } from './play.js';
import { ENDGAMES } from './data/endgames.js';
import { MATES, DEFENSE, TIPS } from './data/basics.js';
import * as S from './store.js';

const GOAL_RU = { mate: 'Цель: поставить мат', promote: 'Цель: провести пешку в ферзи', draw: 'Цель: сделать ничью' };

export function mount(root, app) {
  const wrap = h('div', {});
  root.appendChild(wrap);
  const api = {};

  function showMenu() {
    wrap.innerHTML = '';
    const bd = S.load('basics', { done: {} }).done;
    const ed = S.load('end', { done: {} }).done;
    const tipsBox = h('div', { class: 'card' }, h('h3', {}, 'Не зевай фигуры!'),
      h('p', { class: 'muted' }, 'На уровне до 1000 партии решают зевки. Эти привычки дают больше всего очков:'),
      h('ol', { class: 'tips' }, ...TIPS.map((t) => h('li', {}, h('b', {}, t.t), ' — ', t.d))),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => app.goPuzzles('hangingPiece') }, 'Задачи: висящая фигура'),
        h('button', { class: 'btn', onclick: () => app.goPuzzles('mateIn1') }, 'Задачи: мат в 1')));
    const matesBox = h('div', { class: 'card' }, h('h3', {}, 'Матовые узоры'), h('p', { class: 'muted' }, 'Найди мат в 1 ход. Узнавай эти картинки в своих партиях.'));
    const grid = h('div', { class: 'grid2' });
    for (const m of [...MATES, ...DEFENSE]) grid.appendChild(h('button', { class: 'tile' + (bd[m.id] ? ' done' : ''), onclick: () => showExercise(m, !!DEFENSE.includes(m)) }, (bd[m.id] ? '✔ ' : '') + m.title));
    matesBox.appendChild(grid);
    matesBox.appendChild(h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => app.goPuzzles('backRankMate') }, 'Задачи: мат по последней'), h('button', { class: 'btn', onclick: () => app.goPuzzles('smotheredMate') }, 'Спёртый мат')));
    const endBox = h('div', { class: 'card' }, h('h3', {}, 'Эндшпиль против Stockfish'), h('p', { class: 'muted' }, 'Сначала базовые маты, потом пешечные окончания, потом ладейные. Движок защищается в полную силу.'));
    for (const e of ENDGAMES) {
      endBox.appendChild(h('div', { class: 'list-item', onclick: () => showEndgame(e) },
        h('span', { class: 'pill' + (ed[e.id] ? ' ok' : '') }, ed[e.id] ? '✔' : 'ур. ' + e.level),
        h('span', { class: 'grow' }, ' ' + e.title), h('span', { class: 'muted small' }, GOAL_RU[e.goal].replace('Цель: ', ''))));
    }
    wrap.append(tipsBox, matesBox, endBox);
  }

  // ---------- Упражнение из «Основ» ----------
  function showExercise(ex, isDefense) {
    wrap.innerHTML = '';
    const g = new Chess(ex.fen);
    const user = g.turn();
    const boardEl = h('div', {});
    const status = h('div', { class: 'status' }, isDefense ? 'Найди защиту' : 'Мат в 1 ход');
    wrap.append(h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: showMenu }, '← Назад'), h('h3', { class: 'grow' }, ex.title)),
      h('p', { class: 'idea' }, ex.text), boardEl, status,
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => { g.load(ex.fen); b.setGame(g); b.setMovable(user); b.setMarks({}); status.textContent = 'Попробуй ещё'; } }, 'Заново'),
        h('button', { class: 'btn', onclick: hint }, 'Подсказка')));
    const b = new Board(boardEl, { orientation: user, movable: user, onMove });
    b.setGame(g);
    api.exBoard = b; api.exGame = g;
    function mateMoves() { return g.moves().filter((s) => { const c = new Chess(g.fen()); c.move(s); return c.isCheckmate(); }); }
    function hint() {
      if (!isDefense) { const s = mateMoves()[0]; if (s) { const m = new Chess(g.fen()).move(s); b.setMarks({ [m.from]: 'hint' }); } }
      else status.textContent = 'Подсказка: защити пешку f7 ферзём или прогони ферзя пешкой.';
    }
    async function onMove(mv) {
      const m = g.move(mv);
      b.setGame(g, m); b.setMovable(null);
      if (!isDefense) {
        if (g.isCheckmate()) return success('Мат! ✔');
        status.className = 'status bad'; status.textContent = 'Это не мат. Посмотри на поля вокруг короля.';
        await sleep(900); g.undo(); b.setGame(g); b.setMovable(user);
        return;
      }
      // защита: у соперника нет мата в 1 и мы не теряем материал (оценка движка)
      const mates = g.moves().filter((s) => { const c = new Chess(g.fen()); c.move(s); return c.isCheckmate(); });
      if (mates.length) {
        status.className = 'status bad'; status.textContent = `Нет! После ${mates[0]} — мат.`;
        await sleep(1200); g.undo(); b.setGame(g); b.setMovable(user); return;
      }
      status.className = 'status'; status.textContent = 'Проверяю…';
      const e = await evalWhite(g.fen(), 12).catch(() => null);
      const mine = e ? (user === 'w' ? e.cp : -e.cp) : 0;
      if (mine < -150) {
        status.className = 'status bad'; status.textContent = 'Мата нет, но ты теряешь материал. Найди ход лучше.';
        await sleep(1400); g.undo(); b.setGame(g); b.setMovable(user); return;
      }
      success('Отличная защита! ✔');
    }
    function success(t) {
      status.className = 'status good'; status.textContent = t;
      const st = S.load('basics', { done: {} }); st.done[ex.id] = true; S.save('basics', st);
      S.bump('basics');
    }
  }

  // ---------- Эндшпиль ----------
  function showEndgame(e) {
    wrap.innerHTML = '';
    const g = new Chess(e.fen);
    const user = e.side || g.turn();
    let userMoves = 0, promoted = false, over = false, token = 0, thinking = false;
    const boardEl = h('div', {});
    const status = h('div', { class: 'status' });
    wrap.append(h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => { token++; showMenu(); } }, '← Назад'), h('h3', { class: 'grow' }, e.title)),
      h('p', { class: 'goal' }, GOAL_RU[e.goal] + (e.goal === 'draw' ? ` (продержись ${e.hold} ходов)` : '')),
      h('p', { class: 'idea' }, e.text), boardEl, status,
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: restart }, 'Заново'), h('button', { class: 'btn', onclick: hint }, 'Подсказка'),
        h('button', { class: 'btn', onclick: () => b.flip() }, '⇅')));
    const b = new Board(boardEl, { orientation: user, movable: null, onMove });
    api.endBoard = b; api.endGame = g;
    function setStatus(t, c = '') { status.className = 'status ' + c; status.textContent = t; }
    function restart() { token++; g.load(e.fen); userMoves = 0; promoted = false; over = false; thinking = false; b.setArrows([]); b.setGame(g); go(); }
    async function hint() {
      if (over || g.turn() !== user) return;
      setStatus('Думаю…');
      const r = await analyse(g.fen(), { depth: 16 });
      if (r.bestmove) { const m = uciToMove(r.bestmove); b.setArrows([{ from: m.from, to: m.to, color: 'b' }]); }
      setStatus('Подсказка — синяя стрелка');
    }
    function finish(ok, t) {
      over = true; b.setMovable(null);
      setStatus(t, ok ? 'good' : 'bad');
      if (ok) { const st = S.load('end', { done: {} }); st.done[e.id] = true; S.save('end', st); }
      S.bump('end');
    }
    function check() {
      if (g.isCheckmate()) { const userWon = g.turn() !== user; finish(userWon, userWon ? 'Мат! Задание выполнено ✔' : 'Тебе поставили мат.'); return true; }
      if (g.isDraw() || g.isStalemate()) {
        if (e.goal === 'draw') finish(true, 'Ничья! Ты удержал позицию ✔');
        else finish(false, g.isStalemate() ? 'Пат — это ничья! Всегда оставляй королю соперника свободное поле.' : 'Ничья — а нужно было выиграть. Попробуй ещё.');
        return true;
      }
      return false;
    }
    async function go() {
      if (over || check()) return;
      if (g.turn() === user) { b.setMovable(user); setStatus('Твой ход'); return; }
      b.setMovable(null); thinking = true; setStatus('Соперник думает…');
      const my = token;
      const r = await analyse(g.fen(), { movetime: 700 }).catch(() => null);
      await sleep(250);
      if (my !== token) return;
      thinking = false;
      if (!r || !r.bestmove) { setStatus('Движок не ответил'); return; }
      const m = g.move(uciToMove(r.bestmove));
      b.setGame(g, m);
      if (m.promotion && e.goal === 'draw') return finish(false, 'Соперник провёл ферзя. Попробуй ещё — держи оппозицию.');
      if (promoted && e.goal === 'promote') {
        const hasQ = g.board().flat().some((p) => p && p.color === user && p.type === 'q');
        if (hasQ) return finish(true, 'Пешка стала ферзём и в безопасности ✔');
        promoted = false;
      }
      if (check()) return;
      go();
    }
    function onMove(mv) {
      if (over || thinking) return;
      const m = g.move(mv); userMoves++;
      b.setArrows([]); b.setGame(g, m);
      if (m.promotion) promoted = true;
      if (check()) return;
      if (e.goal === 'draw' && userMoves >= e.hold) return finish(true, `Ты продержался ${e.hold} ходов — позиция удержана ✔`);
      if (e.goal !== 'draw' && userMoves > 60) return finish(false, 'Слишком долго — попробуй найти план быстрее.');
      go();
    }
    b.setGame(g);
    go();
  }

  api.show = () => {};
  api.showMenu = showMenu;
  showMenu();
  return api;
}
