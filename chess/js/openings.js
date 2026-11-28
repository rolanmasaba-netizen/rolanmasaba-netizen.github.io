import { Chess } from '../vendor/chess.js';
import { Board } from './board.js';
import { h, toast, sleep, fenKey, modal } from './util.js';
import { REPERTOIRES } from './data/repertoires.js';
import * as S from './store.js';

const DAY = 86400e3;
const DEF = { cards: {}, my: { w: [], b: [] }, newPerDay: 8, newToday: {} };

export function openState() { return S.load('open', DEF); }

export function allReps() {
  const st = openState();
  const reps = REPERTOIRES.map((r) => ({ ...r, preset: true }));
  for (const c of ['w', 'b']) {
    if (st.my[c] && st.my[c].length) reps.push({ id: 'my-' + c, color: c, name: `Мои линии за ${c === 'w' ? 'белых' : 'чёрных'}`, about: 'Линии, которые ты добавил сам.', lines: st.my[c], preset: false });
  }
  return reps;
}

// Позиции, где ходит пользователь: [{key, san, ply}]
export function lineCards(rep, line) {
  const g = new Chess();
  const out = [];
  const moves = line.moves.split(' ');
  moves.forEach((san, ply) => {
    const turn = g.turn();
    const key = fenKey(g.fen());
    const m = g.move(san);
    if (turn === rep.color) out.push({ key: rep.id + '|' + key, san: m.san, ply });
  });
  return out;
}

function sm2(card, q) {
  const now = Date.now();
  card.ef = card.ef || 2.5;
  if (q < 3) {
    card.reps = 0; card.iv = 0; card.lapses = (card.lapses || 0) + 1; card.due = now + 10 * 60e3;
  } else {
    card.reps = (card.reps || 0) + 1;
    card.iv = card.reps === 1 ? 1 : card.reps === 2 ? 3 : Math.round((card.iv || 1) * card.ef);
    card.ef = Math.max(1.3, card.ef + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
    card.due = now + card.iv * DAY;
  }
  card.last = now;
  return card;
}

export function repStats(rep, st = openState()) {
  const now = Date.now();
  const keys = new Set();
  for (const l of rep.lines) for (const c of lineCards(rep, l)) keys.add(c.key);
  let due = 0, fresh = 0, learned = 0;
  for (const k of keys) {
    const c = st.cards[k];
    if (!c) fresh++;
    else { if (c.due <= now) due++; if (c.reps >= 2) learned++; }
  }
  return { total: keys.size, due, fresh, learned };
}

export function totalDue() {
  const st = openState();
  let due = 0, fresh = 0;
  for (const r of allReps()) { const s = repStats(r, st); due += s.due; fresh += s.fresh; }
  return { due, fresh };
}

let namesP = null;
async function openingNames() {
  if (!namesP) namesP = fetch('data/openings.json').then((r) => r.json()).then((rows) => { const m = new Map(); for (const [eco, name, mv] of rows) m.set(mv, eco + ' ' + name); return m; });
  return namesP;
}
export async function openingName(sans) {
  try {
    const m = await openingNames();
    for (let i = sans.length; i > 0; i--) { const n = m.get(sans.slice(0, i).join(' ')); if (n) return n; }
  } catch {}
  return '';
}

export function mount(root) {
  let view = null; // 'list' | 'drill' | 'learn' | 'build'
  const wrap = h('div', {});
  root.appendChild(wrap);

  function clear() { wrap.innerHTML = ''; }

  // ---------- Список ----------
  function showList() {
    view = 'list'; clear();
    const st = openState();
    const today = S.today();
    const newLeft = Math.max(0, st.newPerDay - (st.newToday[today] || 0));
    wrap.appendChild(h('p', { class: 'muted' }, `Повторение с интервалами: ошибки возвращаются через 10 минут, верные ходы — через 1, 3, 7… дней. Новых позиций сегодня можно: ${newLeft}.`));
    for (const rep of allReps()) {
      const s = repStats(rep, st);
      wrap.appendChild(h('div', { class: 'card' },
        h('h3', {}, rep.name),
        h('p', { class: 'muted' }, rep.about || ''),
        h('div', { class: 'row small-row' },
          h('span', { class: 'pill' + (s.due ? ' warn' : '') }, `на повтор: ${s.due}`),
          h('span', { class: 'pill' }, `новых: ${s.fresh}`),
          h('span', { class: 'pill' }, `выучено: ${s.learned}/${s.total}`)),
        h('div', { class: 'row' },
          h('button', { class: 'btn primary', onclick: () => startDrill(rep) }, 'Тренировать'),
          h('button', { class: 'btn', onclick: () => showLines(rep) }, 'Изучить линии'))));
    }
    wrap.appendChild(h('div', { class: 'row' }, h('button', { class: 'btn', onclick: showBuilder }, '+ Добавить свою линию')));
  }

  // ---------- Линии репертуара ----------
  function showLines(rep) {
    view = 'lines'; clear();
    const st = openState();
    wrap.appendChild(h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: showList }, '← Назад'), h('h3', { class: 'grow' }, rep.name)));
    rep.lines.forEach((line, i) => {
      const cards = lineCards(rep, line);
      const due = cards.filter((c) => st.cards[c.key] && st.cards[c.key].due <= Date.now()).length;
      const learned = cards.filter((c) => st.cards[c.key] && st.cards[c.key].reps >= 1).length;
      wrap.appendChild(h('div', { class: 'card' },
        h('h4', {}, line.name || `Линия ${i + 1}`),
        h('p', { class: 'moves' }, fmtMoves(line.moves.split(' '))),
        line.idea ? h('p', { class: 'idea' }, line.idea) : null,
        h('div', { class: 'row small-row' }, h('span', { class: 'pill' }, `${learned}/${cards.length} позиций`), due ? h('span', { class: 'pill warn' }, `на повтор ${due}`) : null),
        h('div', { class: 'row' },
          h('button', { class: 'btn', onclick: () => showLearn(rep, line) }, 'Посмотреть'),
          h('button', { class: 'btn primary', onclick: () => startDrill(rep, line) }, 'Тренировать'),
          !rep.preset ? h('button', { class: 'btn danger small', onclick: () => deleteMine(rep.color, i, rep) }, 'Удалить') : null)));
    });
  }

  async function deleteMine(color, i) {
    const ok = await modal('Удалить линию?', 'Её позиции пропадут из тренировки.', [{ t: 'Удалить', v: 1, cls: 'danger' }, { t: 'Отмена', v: 0 }]);
    if (!ok) return;
    const st = openState(); st.my[color].splice(i, 1); S.save('open', st);
    const rep = allReps().find((r) => r.id === 'my-' + color);
    rep ? showLines(rep) : showList();
  }

  // ---------- Просмотр линии ----------
  function showLearn(rep, line) {
    view = 'learn'; clear();
    const moves = line.moves.split(' ');
    const g = new Chess();
    let ply = 0;
    const boardEl = h('div', {});
    const status = h('div', { class: 'status' });
    const movesEl = h('p', { class: 'moves' });
    wrap.append(h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => showLines(rep) }, '← Назад'), h('h3', { class: 'grow' }, line.name || 'Линия')), boardEl, status,
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => go(0) }, '⏮'), h('button', { class: 'btn', onclick: () => go(ply - 1) }, '◀'),
        h('button', { class: 'btn primary', onclick: () => go(ply + 1) }, '▶'), h('button', { class: 'btn', onclick: () => go(moves.length) }, '⏭')),
      movesEl, line.idea ? h('p', { class: 'idea' }, line.idea) : null,
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => startDrill(rep, line) }, 'Тренировать эту линию')));
    const board = new Board(boardEl, { orientation: rep.color, movable: null });
    function go(n) {
      n = Math.max(0, Math.min(moves.length, n));
      g.reset(); let last = null;
      for (let i = 0; i < n; i++) last = g.move(moves[i]);
      ply = n;
      board.setGame(g, last);
      board.setArrows(ply < moves.length ? [arrowFor(g, moves[ply], g.turn() === rep.color ? 'g' : 'r')] : []);
      status.textContent = ply < moves.length ? `${g.turn() === rep.color ? 'Твой ход' : 'Ход соперника'}: ${moveNo(ply)}${moves[ply]}` : 'Конец линии';
      movesEl.innerHTML = '';
      moves.forEach((m, i) => movesEl.appendChild(h('span', { class: 'mv' + (i === ply - 1 ? ' cur' : ''), onclick: () => go(i + 1) }, (i % 2 === 0 ? (i / 2 + 1) + '.' : '') + m + ' ')));
    }
    go(0);
  }

  // ---------- Тренировка ----------
  function pickLine(rep) {
    const st = openState();
    const now = Date.now();
    const today = S.today();
    const newLeft = Math.max(0, st.newPerDay - (st.newToday[today] || 0));
    let best = null, bestScore = -1;
    rep.lines.forEach((line) => {
      const cards = lineCards(rep, line);
      let due = 0, fresh = 0;
      for (const c of cards) { const k = st.cards[c.key]; if (!k) fresh++; else if (k.due <= now) due++; }
      const score = due * 10 + (newLeft > 0 ? Math.min(fresh, 3) : 0) + Math.random();
      if ((due || (fresh && newLeft > 0)) && score > bestScore) { bestScore = score; best = line; }
    });
    return best;
  }

  function startDrill(rep, forced) {
    const line = forced || pickLine(rep);
    if (!line) {
      modal('Всё повторено!', 'Позиций на повтор сейчас нет, и лимит новых на сегодня исчерпан. Можно потренировать любую линию вне расписания.', [{ t: 'Случайная линия', v: 1 }, { t: 'Назад', v: 0 }])
        .then((v) => { if (v) startDrill(rep, rep.lines[Math.floor(Math.random() * rep.lines.length)]); });
      return;
    }
    view = 'drill'; clear();
    const moves = line.moves.split(' ');
    const g = new Chess();
    let ply = 0, last = null, mistakes = 0, wrongHere = false;
    const graded = new Set();
    const book = new Map();
    for (const l of rep.lines) { const gg = new Chess(); for (const san of l.moves.split(' ')) { const k = fenKey(gg.fen()); const t = gg.turn(); const mm = gg.move(san); if (t === rep.color) { if (!book.has(k)) book.set(k, new Set()); book.get(k).add(mm.san); } } }
    const boardEl = h('div', {});
    const status = h('div', { class: 'status' });
    const title = h('div', { class: 'muted' }, `${rep.name} · ${line.name || ''}`);
    const btnHint = h('button', { class: 'btn' }, 'Подсказка');
    const btnNext = h('button', { class: 'btn primary', style: 'display:none' }, 'Следующая линия →');
    const ideaEl = h('p', { class: 'idea', style: 'display:none' }, line.idea || '');
    wrap.append(h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: showList }, '← Назад'), title), boardEl, status,
      h('div', { class: 'row' }, btnHint, btnNext), ideaEl);
    const board = new Board(boardEl, { orientation: rep.color, movable: null, onMove });
    board.setGame(g);
    api.drillBoard = board; api.drillGame = g; api.drillExpected = () => moves[ply];

    function setStatus(t, c = '') { status.className = 'status ' + c; status.textContent = t; }

    async function advance() {
      while (ply < moves.length && g.turn() !== rep.color) {
        board.setMovable(null);
        await sleep(ply === 0 ? 300 : 450);
        last = g.move(moves[ply]); ply++;
        board.setGame(g, last);
      }
      if (ply >= moves.length) return end();
      wrongHere = false;
      const card = openState().cards[rep.id + '|' + fenKey(g.fen())];
      setStatus(card ? 'Твой ход по репертуару' : 'Новая позиция — сделай ход (или нажми «Подсказка»)');
      board.setMovable(rep.color);
    }

    function grade(q) {
      const key = rep.id + '|' + fenKey(g.fen());
      if (graded.has(key)) return;
      graded.add(key);
      const st = openState();
      const isNew = !st.cards[key];
      st.cards[key] = sm2(st.cards[key] || {}, q);
      if (isNew) { const t = S.today(); st.newToday = { [t]: (st.newToday[t] || 0) + 1 }; }
      S.save('open', st);
      S.bump('drill');
    }

    function onMove(mv) {
      const t = new Chess(g.fen());
      const played = t.move(mv);
      const expected = moves[ply];
      if (played.san === expected) {
        const isNew = !openState().cards[rep.id + '|' + fenKey(g.fen())];
        grade(wrongHere ? 1 : isNew ? 3 : 5);
        last = g.move(mv); ply++;
        board.setArrows([]); board.setMarks({ [last.to]: 'good' });
        board.setGame(g, last);
        setStatus('Верно!', 'good');
        advance();
        return;
      }
      const alt = book.get(fenKey(g.fen()));
      if (alt && alt.has(played.san)) {
        setStatus(`${played.san} — тоже ход из репертуара, но сейчас тренируем линию с ${expected}.`);
        board.setArrows([arrowFor(g, expected, 'g')]);
        return;
      }
      mistakes++;
      if (!wrongHere) { wrongHere = true; grade(1); }
      board.setArrows([arrowFor(g, expected, 'g')]);
      board.setMarks({ [played.to]: 'bad' });
      setStatus(`Не по репертуару. Нужно: ${expected}. Сыграй его.`, 'bad');
      board.render();
    }

    function end() {
      board.setMovable(null);
      setStatus(mistakes ? `Линия пройдена, ошибок: ${mistakes}. Они вернутся через 10 минут.` : 'Линия пройдена без ошибок! ✔', mistakes ? '' : 'good');
      ideaEl.style.display = line.idea ? '' : 'none';
      btnHint.style.display = 'none';
      btnNext.style.display = '';
    }

    btnHint.onclick = () => {
      if (ply >= moves.length) return;
      if (!wrongHere) { wrongHere = true; grade(1); }
      board.setArrows([arrowFor(g, moves[ply], 'b')]);
      setStatus(`Подсказка: ${moves[ply]}`);
    };
    btnNext.onclick = () => startDrill(rep);
    advance();
  }

  // ---------- Конструктор своих линий ----------
  async function showBuilder() {
    view = 'build'; clear();
    const g = new Chess();
    const hist = [];
    const boardEl = h('div', {});
    const nameEl = h('div', { class: 'status' }, 'Начальная позиция');
    const movesEl = h('p', { class: 'moves' });
    const colorSel = h('select', { class: 'sel' }, h('option', { value: 'w' }, 'Я играю белыми'), h('option', { value: 'b' }, 'Я играю чёрными'));
    const title = h('input', { class: 'inp', placeholder: 'Название линии (необязательно)' });
    wrap.append(h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: showList }, '← Назад'), h('h3', { class: 'grow' }, 'Своя линия')),
      h('p', { class: 'muted' }, 'Сыграй ходы за обе стороны с начальной позиции. Позиции, где ходит твой цвет, попадут в тренировку.'),
      boardEl, nameEl, movesEl,
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: undo }, '↶ Отменить'), h('button', { class: 'btn', onclick: () => { g.reset(); hist.length = 0; upd(); } }, 'Сначала'),
        h('button', { class: 'btn', onclick: () => board.flip() }, '⇅')),
      h('div', { class: 'panel' }, colorSel, title, h('button', { class: 'btn primary', onclick: saveLine }, 'Сохранить в репертуар')));
    const board = new Board(boardEl, { movable: 'both', onMove: (mv) => { const m = g.move(mv); hist.push(m.san); upd(m); } });
    colorSel.onchange = () => board.setOrientation(colorSel.value);
    async function upd(last) {
      board.setGame(g, last || null);
      movesEl.textContent = fmtMoves(hist);
      nameEl.textContent = hist.length ? (await openingName(hist)) || 'Название не найдено' : 'Начальная позиция';
    }
    function undo() { g.undo(); hist.pop(); upd(); }
    function saveLine() {
      const c = colorSel.value;
      if (hist.length < 2) { toast('Сыграй хотя бы пару ходов'); return; }
      const st = openState();
      const moves = hist.join(' ');
      if (st.my[c].some((l) => l.moves === moves)) { toast('Такая линия уже есть'); return; }
      // проверка конфликтов: в одной позиции — один ход
      const rep = { id: 'my-' + c, color: c, lines: [...st.my[c], { moves }] };
      const map = new Map();
      for (const l of rep.lines) for (const cd of lineCards(rep, l)) { if (map.has(cd.key) && map.get(cd.key) !== cd.san) { toast(`Конфликт: в одной позиции у тебя уже другой ход (${map.get(cd.key)})`, 3500); return; } map.set(cd.key, cd.san); }
      openingName(hist).then((n) => {
        st.my[c].push({ name: title.value.trim() || n || 'Моя линия', moves, idea: '' });
        S.save('open', st);
        toast('Линия сохранена');
        showList();
      });
    }
    upd();
  }

  const api = {
    show() { if (view === 'list' || !view) showList(); },
    showList, startDrill, allReps,
  };
  showList();
  return api;
}

function moveNo(ply) { return Math.floor(ply / 2) + 1 + (ply % 2 ? '…' : '.'); }
export function fmtMoves(sans) { return sans.map((m, i) => (i % 2 === 0 ? (i / 2 + 1) + '.' : '') + m).join(' '); }
function arrowFor(g, san, color) {
  const t = new Chess(g.fen());
  const m = t.move(san);
  return { from: m.from, to: m.to, color };
}
