import { Chess } from '../vendor/chess.js';
import { Board, uciToMove } from './board.js';
import { h, toast, sleep, clamp, modal, download, PIECE_RU } from './util.js';
import { analyse, playMove, newGame, winChance, scoreToCp, initEngine } from './engine.js';
import * as S from './store.js';

const SET_DEF = { elo: 700, color: 'w', coach: true };
const GAMES_DEF = { list: [], cur: null };

export function gamesState() { return S.load('games', GAMES_DEF); }

// Ход движка нужной силы. Ниже 1320 Stockfish не умеет ограничивать силу — добавляем «человеческие» ошибки.
export async function engineMove(fen, elo) {
  const g = new Chess(fen);
  const legal = g.moves({ verbose: true });
  if (!legal.length) return null;
  if (elo >= 1320) return playMove(fen, { elo, movetime: Math.round(250 + (elo - 1320) / 3) });
  const depth = clamp(Math.round((elo - 300) / 150), 1, 6);
  const res = await analyse(fen, { depth, multipv: 4 });
  const lines = res.lines.filter((l) => l.pv && l.pv.length);
  const pBad = clamp((1320 - elo) / 1800, 0.05, 0.45);
  const r = Math.random();
  // мат в 1 не пропускаем почти никогда
  if (lines[0] && lines[0].mate === 1 && Math.random() < 0.9) return lines[0].pv[0];
  if (r < pBad * 0.3) { const m = legal[Math.floor(Math.random() * legal.length)]; return m.from + m.to + (m.promotion || ''); }
  if (r < pBad && lines.length > 1) return lines[1 + Math.floor(Math.random() * (lines.length - 1))].pv[0];
  return (lines[0] && lines[0].pv[0]) || res.bestmove;
}

// Оценка позиции с точки зрения белых (в «сантипешках», мат = ±10000)
export async function evalWhite(fen, depth = 11) {
  const g = new Chess(fen);
  if (g.isCheckmate()) return { cp: g.turn() === 'w' ? -10000 : 10000, best: null, pv: [] };
  if (g.isDraw() || g.isStalemate()) return { cp: 0, best: null, pv: [] };
  const res = await analyse(fen, { depth });
  const l = res.lines[0];
  const cp = scoreToCp(l);
  return { cp: g.turn() === 'w' ? cp : -cp, best: res.bestmove, pv: l ? l.pv : [], mate: l ? l.mate : null };
}

// Объяснение ошибки для новичка: что соперник может сделать после нашего хода.
export function explainBlunder(fenAfter, evalAfter, userColor) {
  const g = new Chess(fenAfter);
  const reply = evalAfter.pv && evalAfter.pv[0];
  if (!reply) return 'Этот ход ухудшает позицию.';
  const mateFor = evalAfter.mate;
  let m;
  try { m = g.move(uciToMove(reply)); } catch { return 'Этот ход ухудшает позицию.'; }
  if (mateFor != null && mateFor > 0) {
    return mateFor === 1 ? `Соперник ставит мат: ${m.san}! Проверяй шахи соперника перед ходом.` : `Соперник ставит мат в ${mateFor} хода (начиная с ${m.san}). Следи за безопасностью короля.`;
  }
  if (m.captured) {
    const defended = g.isAttacked(m.to, userColor);
    const what = PIECE_RU[m.captured];
    return defended
      ? `Соперник выигрывает материал: ${m.san} — берёт ${what} на ${m.to}. Посчитай размены: нападающих больше, чем защитников.`
      : `Ты подставил ${what} на ${m.to} — ${['p', 'r'].includes(m.captured) ? 'она не защищена' : 'он не защищён'}! Соперник просто берёт: ${m.san}. Проверь, что фигура защищена.`;
  }
  if (m.san.includes('+')) return `У соперника сильный шах ${m.san} — после него ты теряешь материал. Проверяй шахи соперника!`;
  return `У соперника сильный ответ ${m.san} (угроза). Перед ходом спроси себя: что он нападёт следующим ходом?`;
}

function classify(drop) {
  if (drop >= 0.3) return { sym: '??', cls: 'blunder', ru: 'зевок' };
  if (drop >= 0.2) return { sym: '?', cls: 'mistake', ru: 'ошибка' };
  if (drop >= 0.1) return { sym: '?!', cls: 'inacc', ru: 'неточность' };
  return null;
}

function moveAccuracy(wpBefore, wpAfter) { // win% 0..100 с точки зрения ходившего
  const d = Math.max(0, wpBefore - wpAfter);
  return clamp(103.1668 * Math.exp(-0.04354 * d) - 3.1669, 0, 100);
}

export function mount(root) {
  const set = S.load('settings', SET_DEF);
  const wrap = h('div', {});
  root.appendChild(wrap);
  let api = {};

  // ---------- Экран настройки/игры ----------
  let game = null, board = null, userColor = 'w', elo = set.elo, token = 0, thinking = false, prevEval = null, over = false;
  let statusEl, evalPromise = null;

  function showSetup() {
    wrap.innerHTML = '';
    const s = S.load('settings', SET_DEF);
    const eloOut = h('b', {}, s.elo);
    const slider = h('input', { type: 'range', min: 400, max: 2800, step: 50, value: s.elo, class: 'range' });
    slider.oninput = () => { eloOut.textContent = slider.value; };
    const colorSel = h('div', { class: 'seg' });
    let color = s.color;
    for (const [v, t] of [['w', 'Белыми'], ['b', 'Чёрными'], ['r', 'Случайно']]) {
      const b = h('button', { class: 'btn' + (color === v ? ' on' : ''), onclick: () => { color = v; [...colorSel.children].forEach((c) => c.classList.remove('on')); b.classList.add('on'); } }, t);
      colorSel.appendChild(b);
    }
    const coach = h('input', { type: 'checkbox', checked: s.coach });
    const cur = gamesState().cur;
    wrap.append(
      h('div', { class: 'card' },
        h('h3', {}, 'Партия против Stockfish'),
        h('label', { class: 'lbl' }, 'Сила соперника: ≈', eloOut),
        slider,
        h('p', { class: 'muted small' }, 'Ниже 1320 движок специально ошибается, чтобы играть как человек этого уровня. Начни с силы чуть выше своего рейтинга.'),
        h('label', { class: 'lbl' }, 'Цвет'), colorSel,
        h('label', { class: 'chk' }, coach, ' Тренер: предупреждать о зевках и давать вернуть ход'),
        h('div', { class: 'row' },
          h('button', { class: 'btn primary', onclick: () => {
            const st = { elo: +slider.value, color, coach: coach.checked };
            S.save('settings', st);
            const c = color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : color;
            startGame(c, st.elo, null);
          } }, 'Начать партию'),
          cur ? h('button', { class: 'btn', onclick: () => startGame(cur.color, cur.elo, cur.pgn) }, 'Продолжить партию') : null)),
      historyEl());
  }

  function historyEl() {
    const gs = gamesState();
    const box = h('div', { class: 'card' }, h('h3', {}, 'История партий'));
    if (!gs.list.length) { box.appendChild(h('p', { class: 'muted' }, 'Пока нет сыгранных партий.')); return box; }
    for (const gm of gs.list.slice().reverse().slice(0, 30)) {
      const res = gm.result === '1/2-1/2' ? 'ничья' : (gm.result === '1-0') === (gm.color === 'w') ? 'победа' : 'поражение';
      box.appendChild(h('div', { class: 'list-item', onclick: () => showAnalysis(gm) },
        h('span', { class: 'pill ' + (res === 'победа' ? 'ok' : res === 'ничья' ? '' : 'warn') }, res),
        h('span', { class: 'grow' }, ` ${gm.color === 'w' ? 'белыми' : 'чёрными'} · ≈${gm.elo} · ${new Date(gm.date).toLocaleDateString('ru-RU')}`),
        gm.an ? h('span', { class: 'muted small' }, `точность ${gm.an.acc}%`) : h('span', { class: 'muted small' }, 'анализ →')));
    }
    box.appendChild(h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => download('partii.pgn', gs.list.map((x) => x.pgn).join('\n\n'), 'application/x-chess-pgn') }, 'Скачать все PGN')));
    return box;
  }

  function saveCur() {
    const gs = gamesState();
    gs.cur = over ? null : { pgn: game.pgn(), color: userColor, elo };
    S.save('games', gs);
  }

  async function startGame(color, e, pgn) {
    userColor = color; elo = e; over = false; token++;
    game = new Chess();
    if (pgn) { try { game.loadPgn(pgn); } catch { game = new Chess(); } }
    wrap.innerHTML = '';
    const boardEl = h('div', {});
    statusEl = h('div', { class: 'status' }, '');
    const hdr = h('div', { class: 'row' }, h('span', { class: 'muted grow' }, `Stockfish ≈${elo} · ты играешь ${userColor === 'w' ? 'белыми' : 'чёрными'}`));
    wrap.append(hdr, boardEl, statusEl,
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: takeback }, '↶ Вернуть ход'),
        h('button', { class: 'btn', onclick: () => board.flip() }, '⇅'),
        h('button', { class: 'btn danger', onclick: resign }, 'Сдаться')),
      h('p', { class: 'moves', id: 'play-moves' }));
    board = new Board(boardEl, { orientation: userColor, movable: null, onMove: onUserMove });
    const hist = game.history({ verbose: true });
    board.setGame(game, hist[hist.length - 1] || null);
    api.board = board; api.game = game;
    renderMoves();
    statusEl.textContent = 'Загрузка движка…';
    try { await initEngine(); if (!pgn) await newGame(); } catch (err) { statusEl.textContent = 'Движок не загрузился: ' + err.message; return; }
    saveCur();
    turn();
  }

  function renderMoves() {
    const el = wrap.querySelector('#play-moves');
    if (el) el.textContent = game.history().map((m, i) => (i % 2 === 0 ? (i / 2 + 1) + '.' : '') + m).join(' ');
  }

  async function turn() {
    if (checkOver()) return;
    if (game.turn() === userColor) {
      statusEl.className = 'status';
      statusEl.textContent = 'Твой ход';
      board.setMovable(userColor);
      if (S.load('settings', SET_DEF).coach) evalPromise = evalWhite(game.fen(), 10);
      return;
    }
    board.setMovable(null);
    thinking = true;
    statusEl.textContent = 'Движок думает…';
    const my = token;
    const t0 = Date.now();
    const uci = await engineMove(game.fen(), elo).catch(() => null);
    const wait = 450 - (Date.now() - t0);
    if (wait > 0) await sleep(wait);
    thinking = false;
    if (my !== token) return;
    if (!uci) { statusEl.textContent = 'Движок не ответил'; return; }
    const m = game.move(uciToMove(uci));
    board.setGame(game, m);
    api.lastEngineMove = m.san;
    renderMoves(); saveCur();
    turn();
  }

  async function onUserMove(mv) {
    if (thinking || over) return;
    const fenBefore = game.fen();
    const m = game.move(mv);
    board.setGame(game, m);
    board.setArrows([]);
    renderMoves(); saveCur();
    const coach = S.load('settings', SET_DEF).coach;
    if (coach && !game.isGameOver() && evalPromise) {
      board.setMovable(null);
      statusEl.textContent = 'Тренер смотрит ход…';
      const my = token;
      const before = await evalPromise.catch(() => null);
      const after = await evalWhite(game.fen(), 10).catch(() => null);
      if (my !== token) return;
      if (before && after) {
        const sgn = userColor === 'w' ? 1 : -1;
        const wb = winChance(before.cp * sgn), wa = winChance(after.cp * sgn);
        if (wb - wa >= 0.3 && wa < 0.6) {
          // ход соперника после нашего: оценка после с т.з. соперника
          const pvEval = { pv: after.pv, mate: after.mate }; // mate — с т.з. соперника (его ход)
          const msg = explainBlunder(game.fen(), pvEval, userColor);
          const bestSan = before.best ? new Chess(fenBefore).move(uciToMove(before.best)).san : null;
          const v = await modal('Осторожно: зевок!', h('div', {}, h('p', {}, msg), bestSan ? h('p', { class: 'muted' }, `Лучше было: ${bestSan}`) : null),
            [{ t: 'Вернуть ход', v: 1 }, { t: 'Играть дальше', v: 0 }]);
          if (my !== token) return;
          if (v === 1) { game.undo(); board.setGame(game, lastMove()); renderMoves(); saveCur(); turn(); return; }
        }
      }
    }
    turn();
  }

  function lastMove() { const hh = game.history({ verbose: true }); return hh[hh.length - 1] || null; }

  function takeback() {
    if (over) return;
    token++; thinking = false;
    let n = 0;
    if (game.turn() !== userColor && game.history().length) { game.undo(); n++; }
    if (game.history().length && game.turn() === userColor) { game.undo(); n++; }
    if (!n) { toast('Нечего возвращать'); return; }
    board.setGame(game, lastMove()); board.setArrows([]);
    renderMoves(); saveCur();
    turn();
  }

  async function resign() {
    if (over) return;
    const v = await modal('Сдаться?', 'Партия будет записана как поражение.', [{ t: 'Сдаться', v: 1, cls: 'danger' }, { t: 'Отмена', v: 0 }]);
    if (v) finishGame(userColor === 'w' ? '0-1' : '1-0', 'Ты сдался');
  }

  function checkOver() {
    if (!game.isGameOver()) return false;
    let res = '1/2-1/2', why = 'Ничья';
    if (game.isCheckmate()) { res = game.turn() === 'w' ? '0-1' : '1-0'; why = game.turn() === userColor ? 'Мат. Ты проиграл' : 'Мат! Ты выиграл'; }
    else if (game.isStalemate()) why = 'Пат — ничья';
    else if (game.isThreefoldRepetition()) why = 'Троекратное повторение — ничья';
    else if (game.isInsufficientMaterial()) why = 'Недостаточно материала — ничья';
    finishGame(res, why);
    return true;
  }

  function finishGame(result, why) {
    over = true; token++;
    board.setMovable(null);
    game.setHeader('Event', 'Тренировка против Stockfish');
    game.setHeader('Date', S.today().replace(/-/g, '.'));
    game.setHeader('White', userColor === 'w' ? 'Я' : `Stockfish ~${elo}`);
    game.setHeader('Black', userColor === 'b' ? 'Я' : `Stockfish ~${elo}`);
    game.setHeader('Result', result);
    const pgn = game.pgn();
    const gs = gamesState();
    const rec = { id: Date.now(), date: Date.now(), color: userColor, elo, result, pgn };
    gs.list.push(rec); if (gs.list.length > 100) gs.list.shift();
    gs.cur = null; S.save('games', gs);
    S.bump('games');
    statusEl.className = 'status ' + (why.includes('выиграл') ? 'good' : '');
    statusEl.textContent = why + '. ';
    statusEl.appendChild(h('button', { class: 'btn primary small', onclick: () => showAnalysis(rec) }, 'Анализ партии'));
    statusEl.appendChild(h('button', { class: 'btn small', onclick: showSetup }, 'Новая партия'));
  }

  // ---------- Анализ ----------
  async function showAnalysis(rec) {
    token++;
    wrap.innerHTML = '';
    const g = new Chess();
    try { g.loadPgn(rec.pgn); } catch { toast('PGN не читается'); return; }
    const moves = g.history({ verbose: true });
    const fens = [moves.length ? moves[0].before : g.fen(), ...moves.map((m) => m.after)];
    const progress = h('div', { class: 'status' }, 'Анализ…');
    const boardEl = h('div', {});
    const evalBar = h('div', { class: 'evalbar' }, h('div', { class: 'evalfill' }));
    const info = h('div', { class: 'an-info' });
    const listEl = h('div', { class: 'an-moves' });
    const sumEl = h('div', { class: 'an-sum' });
    wrap.append(h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: showSetup }, '← Назад'), h('span', { class: 'grow muted' }, `${rec.result} · ≈${rec.elo}`),
      h('button', { class: 'btn small', onclick: () => { navigator.clipboard && navigator.clipboard.writeText(rec.pgn).then(() => toast('PGN скопирован'), () => download('partiya.pgn', rec.pgn)); } }, 'PGN')),
      progress, sumEl, evalBar, boardEl, info,
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => sel(cur - 1) }, '◀'), h('button', { class: 'btn', onclick: () => sel(cur + 1) }, '▶'),
        h('button', { class: 'btn', onclick: () => jumpMistake() }, 'Следующая ошибка')),
      listEl);
    const b = new Board(boardEl, { orientation: rec.color, movable: null });
    const view = new Chess();
    let cur = 0;
    let an = rec.an;
    if (!an) {
      const ev = [], best = [], pvs = [], mates = [];
      for (let i = 0; i < fens.length; i++) {
        progress.textContent = `Анализ: ${i + 1}/${fens.length}`;
        const e = await evalWhite(fens[i], 11);
        ev.push(e.cp); best.push(e.best); pvs.push((e.pv || []).slice(0, 2)); mates.push(e.mate ?? null);
        if (!wrap.contains(progress)) return; // ушли со страницы
      }
      an = { ev, best, pvs, mates };
      // классификация
      const marks = [];
      let accSum = 0, accN = 0;
      const cnt = { blunder: 0, mistake: 0, inacc: 0 };
      for (let i = 0; i < moves.length; i++) {
        const sgn = moves[i].color === 'w' ? 1 : -1;
        const wb = winChance(ev[i] * sgn), wa = winChance(ev[i + 1] * sgn);
        const isBest = best[i] && best[i] === moves[i].from + moves[i].to + (moves[i].promotion || '');
        const c = isBest ? null : classify(wb - wa);
        marks.push(c ? c.cls : '');
        if (moves[i].color === rec.color) {
          accSum += moveAccuracy((wb + 1) * 50, (wa + 1) * 50); accN++;
          if (c) cnt[c.cls]++;
        }
      }
      an.marks = marks; an.cnt = cnt; an.acc = accN ? Math.round(accSum / accN) : 0;
      const gs = gamesState();
      const r = gs.list.find((x) => x.id === rec.id);
      if (r) { r.an = an; S.save('games', gs); }
      rec.an = an;
    }
    progress.textContent = '';
    progress.style.display = 'none';
    sumEl.innerHTML = '';
    sumEl.append(h('span', { class: 'pill ok' }, `точность ${an.acc}%`), h('span', { class: 'pill blunder' }, `?? ${an.cnt.blunder}`), h('span', { class: 'pill mistake' }, `? ${an.cnt.mistake}`), h('span', { class: 'pill inacc' }, `?! ${an.cnt.inacc}`));
    listEl.innerHTML = '';
    moves.forEach((m, i) => {
      const mk = an.marks[i];
      const sym = { blunder: '??', mistake: '?', inacc: '?!' }[mk] || '';
      listEl.appendChild(h('span', { class: `mv ${mk}`, 'data-i': i + 1, onclick: () => sel(i + 1) }, (i % 2 === 0 ? (i / 2 + 1) + '.' : '') + m.san + sym));
    });
    function sel(i) {
      cur = clamp(i, 0, moves.length);
      view.load(fens[cur]);
      b.setGame(view, cur ? moves[cur - 1] : null);
      const e = an.ev[cur];
      const pct = clamp(50 + winChance(e) * 50, 2, 98);
      evalBar.firstChild.style.width = pct + '%';
      [...listEl.children].forEach((c) => c.classList.toggle('cur', +c.dataset.i === cur));
      info.innerHTML = '';
      const evTxt = Math.abs(e) >= 9000 ? (e > 0 ? 'мат у белых' : 'мат у чёрных') : (e > 0 ? '+' : '') + (e / 100).toFixed(1);
      info.appendChild(h('div', { class: 'muted' }, `Оценка: ${evTxt}`));
      const arrows = [];
      if (cur > 0) {
        const m = moves[cur - 1];
        const mk = an.marks[cur - 1];
        const bestUci = an.best[cur - 1];
        if (mk && bestUci) {
          const bm = new Chess(fens[cur - 1]).move(uciToMove(bestUci));
          arrows.push({ from: bm.from, to: bm.to, color: 'g' });
          const c = { blunder: 'Зевок', mistake: 'Ошибка', inacc: 'Неточность' }[mk];
          info.appendChild(h('p', { class: 'an-' + mk }, `${c}: ${m.san}. Лучше: ${bm.san}.`));
          if (m.color === rec.color && (mk === 'blunder' || mk === 'mistake')) {
            const evalAfter = { pv: an.pvs[cur], mate: an.mates[cur] };
            info.appendChild(h('p', {}, explainBlunder(fens[cur], evalAfter, rec.color)));
          }
        } else if (bestUci && !mk) info.appendChild(h('p', { class: 'muted' }, `${m.san} — хороший ход.`));
      }
      b.setArrows(arrows);
    }
    function jumpMistake() {
      for (let i = cur + 1; i <= moves.length; i++) if (an.marks[i - 1] && moves[i - 1].color === rec.color) return sel(i);
      toast('Больше ошибок нет');
    }
    sel(0);
    api.analysis = an;
  }

  api.show = () => {};
  api.showSetup = showSetup;
  showSetup();
  return api;
}
