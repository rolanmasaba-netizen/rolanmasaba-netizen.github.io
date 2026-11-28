export function $(sel, root = document) { return root.querySelector(sel); }

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.appendChild(typeof kid === 'string' || typeof kid === 'number' ? document.createTextNode(String(kid)) : kid);
  }
  return el;
}

let toastTimer = null;
export function toast(msg, ms = 2200) {
  let t = document.getElementById('toast');
  if (!t) { t = h('div', { id: 'toast' }); document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

export const fenKey = (fen) => fen.split(' ').slice(0, 4).join(' ');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export const PIECE_RU = { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя', k: 'короля' };
export const PIECE_RU_NOM = { p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь', k: 'король' };

export const THEMES_RU = {
  mateIn1: 'Мат в 1 ход', mateIn2: 'Мат в 2 хода', mateIn3: 'Мат в 3 хода', mate: 'Мат',
  backRankMate: 'Мат по последней горизонтали', smotheredMate: 'Спёртый мат', hangingPiece: 'Висящая фигура',
  fork: 'Вилка', pin: 'Связка', skewer: 'Линейный удар', discoveredAttack: 'Вскрытое нападение',
  doubleCheck: 'Двойной шах', trappedPiece: 'Ловля фигуры', deflection: 'Отвлечение', attraction: 'Завлечение',
  sacrifice: 'Жертва', promotion: 'Превращение пешки', advancedPawn: 'Продвинутая пешка', defensiveMove: 'Защитный ход',
  quietMove: 'Тихий ход', exposedKing: 'Открытый король', kingsideAttack: 'Атака на короля',
  capturingDefender: 'Уничтожение защитника', intermezzo: 'Промежуточный ход', xRayAttack: 'Рентген',
  zugzwang: 'Цугцванг', clearance: 'Освобождение линии', interference: 'Перекрытие', endgame: 'Эндшпиль',
  rookEndgame: 'Ладейный эндшпиль', pawnEndgame: 'Пешечный эндшпиль', queenEndgame: 'Ферзевый эндшпиль',
  bishopEndgame: 'Слоновый эндшпиль', knightEndgame: 'Коневый эндшпиль', queenRookEndgame: 'Ферзь и ладья',
  opening: 'Дебют', middlegame: 'Миттельшпиль', crushing: 'Решающий перевес', advantage: 'Преимущество',
  equality: 'Уравнять игру', short: 'Короткая (2 хода)', long: 'Длинная (3 хода)', oneMove: 'В один ход',
  veryLong: 'Очень длинная', anastasiaMate: 'Мат Анастасии', arabianMate: 'Арабский мат', bodenMate: 'Мат Бодена',
  doubleBishopMate: 'Мат двумя слонами', dovetailMate: 'Мат «ласточкин хвост»', hookMate: 'Мат «крюк»',
  enPassant: 'Взятие на проходе', castling: 'Рокировка', underPromotion: 'Слабое превращение',
  attackingF2F7: 'Атака на f2/f7', killBoxMate: 'Мат «коробка»', vukovicMate: 'Мат Вуковича',
};
export const themeRu = (t) => THEMES_RU[t] || t;

// Основные темы для фильтра (порядок важен — сначала то, что нужно новичку)
export const FILTER_THEMES = ['hangingPiece', 'mateIn1', 'mateIn2', 'fork', 'pin', 'backRankMate', 'skewer',
  'discoveredAttack', 'trappedPiece', 'mateIn3', 'smotheredMate', 'promotion', 'advancedPawn', 'deflection',
  'attraction', 'capturingDefender', 'sacrifice', 'doubleCheck', 'kingsideAttack', 'defensiveMove', 'quietMove',
  'intermezzo', 'endgame', 'pawnEndgame', 'rookEndgame', 'opening', 'middlegame'];

export function download(name, text, type = 'application/json') {
  const blob = new Blob([text], { type });
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

export function modal(title, body, buttons = [{ t: 'OK' }]) {
  return new Promise((resolve) => {
    const ov = h('div', { class: 'modal' });
    const box = h('div', { class: 'modal-box' }, h('h3', {}, title), typeof body === 'string' ? h('p', {}, body) : body);
    const row = h('div', { class: 'row' });
    buttons.forEach((b, i) => row.appendChild(h('button', { class: 'btn ' + (b.cls || (i === 0 ? 'primary' : '')), onclick: () => { ov.remove(); resolve(b.v ?? i); } }, b.t)));
    box.appendChild(row); ov.appendChild(box); document.body.appendChild(ov);
  });
}
