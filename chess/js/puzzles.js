import { Chess } from '../vendor/chess.js';
import { Board, uciToMove, moveToUci } from './board.js';
import { h, toast, sleep, themeRu, FILTER_THEMES, clamp } from './util.js';
import * as S from './store.js';

const DEF = { r: 800, rd: 250, hist: [], themes: {}, seen: [], fails: {}, total: 0, solved: 0, filter: '' };
const shards = new Map();
let index = null;

export function puzState() { return S.load('puz', DEF); }

async function loadIndex() {
  if (!index) index = await (await fetch('data/puzzles/index.json')).json();
  return index;
}
async function loadShard(band) {
  if (shards.has(band)) return shards.get(band);
  const p = fetch(`data/puzzles/r${String(band).padStart(4, '0')}.json`).then((r) => r.json()).then((rows) =>
    rows.map(([id, fen, moves, rating, themes]) => ({ id, fen, moves: moves.split(' '), rating, themes: themes ? themes.split(' ') : [], band })));
  shards.set(band, p);
  p.catch(() => shards.delete(band));
  return p;
}

// Glicko-1: игрок против задачи (RD задачи считаем 80)
const Q = Math.log(10) / 400;
const g = (rd) => 1 / Math.sqrt(1 + (3 * Q * Q * rd * rd) / (Math.PI * Math.PI));
export function glicko(r, rd, rj, s, rdj = 80) {
  const gj = g(rdj);
  const E = 1 / (1 + Math.pow(10, (-gj * (r - rj)) / 400));
  const d2 = 1 / (Q * Q * gj * gj * E * (1 - E));
  const denom = 1 / (rd * rd) + 1 / d2;
  const r2 = r + (Q / denom) * gj * (s - E);
  const rd2 = Math.max(60, Math.sqrt(1 / denom));
  return { r: r2, rd: rd2 };
}

async function pickPuzzle(st, theme, retryId) {
  const idx = await loadIndex();
  const bands = Object.keys(idx.bands).map(Number).sort((a, b) => a - b);
  if (retryId) {
    const f = st.fails[retryId];
    const list = await loadShard(f.band);
    const p = list.find((x) => x.id === retryId);
    if (p) return p;
  }
  const seen = new Set(st.seen);
  const target = st.r;
  for (const width of [100, 200, 350, 700, 2000]) {
    const near = bands.filter((b) => b + 100 > target - width && b < target + width);
    const pool = [];
    for (const b of near) {
      const list = await loadShard(b);
      for (const p of list) {
        if (Math.abs(p.rating - target) > width || seen.has(p.id)) continue;
        if (theme && !p.themes.includes(theme)) continue;
        pool.push(p);
      }
    }
    if (pool.length) return pool[Math.floor(Math.random() * pool.length)];
  }
  return null;
}

export function dueFails(st) {
  const now = Date.now();
  return Object.entries(st.fails).filter(([, f]) => f.due <= now).map(([id]) => id);
}

export function mount(root) {
  const st = puzState();
  const info = h('div', { class: 'pz-info' });
  const status = h('div', { class: 'status' }, 'Загрузка…');
  const boardEl = h('div', {});
  const themeSel = h('select', { class: 'sel', 'aria-label': 'Тема' },
    h('option', { value: '' }, 'Все темы (по рейтингу)'),
    ...FILTER_THEMES.map((t) => h('option', { value: t }, themeRu(t))));
  themeSel.value = st.filter || '';
  const btnHint = h('button', { class: 'btn' }, 'Подсказка');
  const btnSol = h('button', { class: 'btn' }, 'Решение');
  const btnNext = h('button', { class: 'btn primary' }, 'Дальше →');
  const btnRetry = h('button', { class: 'btn' }, 'Ещё раз');
  const btnFails = h('button', { class: 'btn small' }, 'Повторить ошибки');
  const tagsEl = h('div', { class: 'tags' });
  root.append(
    h('div', { class: 'panel row wrap' }, themeSel, btnFails),
    info, boardEl, status,
    h('div', { class: 'row' }, btnHint, btnSol, btnRetry, btnNext),
    tagsEl,
  );

  let game, board, puz = null, step = 0, failed = false, done = false, hinted = false, retryMode = false, userColor = 'w', last = null;

  board = new Board(boardEl, { movable: null, onMove: onUserMove });

  function renderInfo() {
    const s = puzState();
    const fails = dueFails(s).length;
    btnFails.textContent = `Повторить ошибки (${fails})`;
    btnFails.disabled = !fails;
    info.innerHTML = '';
    info.append(
      h('span', { class: 'big' }, Math.round(s.r)),
      h('span', { class: 'muted' }, ` ±${Math.round(s.rd)} · рейтинг задач`),
      h('span', { class: 'muted right' }, puz ? `задача ${puz.rating}${retryMode ? ' · повтор' : ''}` : ''),
    );
  }

  function setStatus(text, cls = '') { status.className = 'status ' + cls; status.textContent = text; }

  async function next(retryId) {
    const s = puzState();
    setStatus('Загрузка задачи…');
    btnNext.disabled = true;
    try {
      puz = await pickPuzzle(s, themeSel.value, retryId);
    } catch (e) {
      setStatus('Не удалось загрузить задачи: ' + e.message, 'bad');
      return;
    }
    btnNext.disabled = false;
    if (!puz) { setStatus('Нет подходящих задач — смени тему.', 'bad'); return; }
    retryMode = !!retryId;
    start();
  }

  async function start() {
    game = new Chess(puz.fen);
    step = 0; failed = false; done = false; hinted = false; last = null;
    userColor = game.turn() === 'w' ? 'b' : 'w';
    board.setOrientation(userColor);
    board.setMarks({}); board.setArrows([]);
    board.setMovable(null);
    board.setGame(game);
    tagsEl.innerHTML = '';
    btnRetry.style.display = 'none';
    btnHint.disabled = btnSol.disabled = false;
    renderInfo();
    setStatus(userColor === 'w' ? 'Ход соперника…' : 'Ход соперника…');
    await sleep(600);
    playOpp();
    setStatus(`Твой ход: ${userColor === 'w' ? 'белые' : 'чёрные'}. Найди лучший ход!`);
    board.setMovable(userColor);
  }

  function playOpp() {
    const m = game.move(uciToMove(puz.moves[step]));
    last = m; step++;
    board.setGame(game, m);
  }

  async function onUserMove(mv) {
    if (done) return;
    const expected = puz.moves[step];
    const test = new Chess(game.fen());
    const played = test.move(mv);
    const uci = moveToUci(played);
    const ok = uci === expected || (test.isCheckmate() && step === puz.moves.length - 1);
    if (ok) {
      const m = game.move(mv); step++; last = m;
      board.setMarks({ [m.to]: 'good' }); board.setArrows([]);
      board.setGame(game, m);
      if (step >= puz.moves.length) return finish(true);
      board.setMovable(null);
      setStatus('Верно! Продолжай…', 'good');
      await sleep(450);
      playOpp();
      board.setMarks({});
      board.setMovable(userColor);
    } else {
      // показать ошибочный ход и откатить
      const m = game.move(mv);
      board.setGame(game, m);
      board.setMarks({ [m.to]: 'bad' });
      board.setMovable(null);
      if (!failed) { failed = true; record(false); }
      setStatus('Неверно. ' + (test.isCheckmate() ? '' : 'Проверь: что может ответить соперник?'), 'bad');
      await sleep(800);
      game.undo();
      board.setMarks({});
      board.setGame(game, last);
      board.setMovable(userColor);
      btnRetry.style.display = '';
    }
  }

  function record(win) {
    const s = puzState();
    if (!retryMode) {
      if (!s.hist.length) s.hist.push([Date.now(), Math.round(s.r)]);
      const res = glicko(s.r, s.rd, puz.rating, win ? 1 : 0);
      const delta = Math.round(res.r - s.r);
      s.r = res.r; s.rd = res.rd;
      s.hist.push([Date.now(), Math.round(s.r)]);
      if (s.hist.length > 1000) s.hist.splice(0, s.hist.length - 1000);
      for (const t of puz.themes) {
        const e = s.themes[t] || (s.themes[t] = { n: 0, ok: 0 });
        e.n++; if (win) e.ok++;
      }
      s.total++; if (win) s.solved++;
      s.seen.push(puz.id);
      if (s.seen.length > 20000) s.seen.splice(0, s.seen.length - 20000);
      toast(`${win ? 'Решено' : 'Ошибка'}: ${delta >= 0 ? '+' : ''}${delta}`);
    }
    // очередь повторов: ошибка → через 1 день (затем 3, 7); решено при повторе → убрать
    if (!win) {
      const f = s.fails[puz.id] || { band: puz.band, n: 0 };
      f.n++; f.due = Date.now() + (retryMode ? 24 : 12) * 3600e3; // первый повтор — завтра
      s.fails[puz.id] = f;
    } else if (retryMode && s.fails[puz.id]) {
      delete s.fails[puz.id];
    }
    S.save('puz', s);
    S.bump('puz');
    renderInfo();
  }

  function finish(win) {
    done = true;
    board.setMovable(null);
    if (!failed) record(!hinted);
    if (hinted && !failed) toast('С подсказкой — задача не засчитана как решённая');
    setStatus(failed || hinted ? 'Задача пройдена (с ошибкой — вернётся на повтор).' : 'Отлично! Задача решена ✔', failed || hinted ? '' : 'good');
    tagsEl.innerHTML = '';
    for (const t of puz.themes) tagsEl.appendChild(h('span', { class: 'tag' }, themeRu(t)));
    tagsEl.appendChild(h('a', { class: 'tag link', href: `https://lichess.org/training/${puz.id}`, target: '_blank', rel: 'noopener' }, 'lichess ↗'));
    btnHint.disabled = btnSol.disabled = true;
  }

  btnHint.onclick = () => {
    if (done || !puz) return;
    const mv = uciToMove(puz.moves[step]);
    if (!hinted) { hinted = true; board.setMarks({ [mv.from]: 'hint' }); setStatus('Подсказка: ходи этой фигурой (задача не засчитается как решённая).'); }
    else board.setArrows([{ from: mv.from, to: mv.to, color: 'b' }]);
  };
  btnSol.onclick = async () => {
    if (done || !puz) return;
    if (!failed) { failed = true; record(false); }
    board.setMovable(null);
    while (step < puz.moves.length) {
      const m = game.move(uciToMove(puz.moves[step])); step++;
      board.setArrows([{ from: m.from, to: m.to, color: 'b' }]);
      board.setGame(game, m);
      await sleep(700);
    }
    board.setArrows([]);
    finish(false);
  };
  btnRetry.onclick = () => { if (puz) { const keep = failed; start().then(() => { failed = keep; }); } };
  btnNext.onclick = () => next();
  btnFails.onclick = () => { const ids = dueFails(puzState()); if (ids.length) next(ids[0]); };
  themeSel.onchange = () => { const s = puzState(); s.filter = themeSel.value; S.save('puz', s); next(); };

  renderInfo();
  next();
  return {
    show() { renderInfo(); },
    startTheme(t) { themeSel.value = t; const s = puzState(); s.filter = t; S.save('puz', s); next(); },
    get board() { return board; },
    get puzzle() { return puz; },
    get step() { return step; },
  };
}

export { loadIndex };
