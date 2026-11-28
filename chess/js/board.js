// Лёгкая доска: тап-тап и перетаскивание, точки ходов, подсветка, превращение, разворот, стрелки.
// Логика правил — снаружи (chess.js). Доска получает экземпляр Chess через setGame().

const FILES = 'abcdefgh';
const PIECE_NAMES = { p: 'P', n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' };

export function pieceSrc(color, type) {
  return `img/pieces/${color}${PIECE_NAMES[type]}.svg`;
}

export class Board {
  constructor(el, opts = {}) {
    this.el = el;
    this.opts = Object.assign({ orientation: 'w', movable: 'w', onMove: null, coords: true }, opts);
    this.game = null;
    this.selected = null;
    this.lastMove = null;
    this.marks = {};       // square -> css class (hint, good, bad)
    this.arrows = [];      // [{from,to,color}]
    this.drag = null;
    this.locked = false;
    this._build();
  }

  _build() {
    this.el.classList.add('board');
    this.el.innerHTML = '';
    this.grid = document.createElement('div');
    this.grid.className = 'board-grid';
    this.el.appendChild(this.grid);
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('class', 'board-arrows');
    this.svg.setAttribute('viewBox', '0 0 8 8');
    this.el.appendChild(this.svg);
    this.squares = {};
    for (let i = 0; i < 64; i++) {
      const sq = document.createElement('div');
      sq.className = 'sq';
      this.grid.appendChild(sq);
    }
    this.el.addEventListener('pointerdown', (e) => this._down(e));
    this.el.addEventListener('pointermove', (e) => this._move(e));
    this.el.addEventListener('pointerup', (e) => this._up(e));
    this.el.addEventListener('pointercancel', () => this._cancelDrag());
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  setGame(game, lastMove = null) {
    this.game = game;
    this.lastMove = lastMove;
    this.selected = null;
    this.render();
  }

  setOrientation(c) { this.opts.orientation = c; this.render(); }
  flip() { this.setOrientation(this.opts.orientation === 'w' ? 'b' : 'w'); }
  setMovable(m) { this.opts.movable = m; this.selected = null; this.render(); }
  setMarks(m) { this.marks = m || {}; this.render(); }
  setArrows(a) { this.arrows = a || []; this._renderArrows(); }

  _sqAt(idx) {
    // idx 0..63 in display order (top-left first)
    const r = Math.floor(idx / 8), c = idx % 8;
    if (this.opts.orientation === 'w') return FILES[c] + (8 - r);
    return FILES[7 - c] + (r + 1);
  }
  _xy(sq) {
    const f = FILES.indexOf(sq[0]), rk = +sq[1];
    return this.opts.orientation === 'w' ? [f, 8 - rk] : [7 - f, rk - 1];
  }

  _canMove() {
    if (!this.game || this.locked) return false;
    const m = this.opts.movable;
    if (!m) return false;
    if (this.game.isGameOver()) return false;
    return m === 'both' || m === this.game.turn();
  }

  _dests(from) {
    if (!this._canMove()) return [];
    try { return this.game.moves({ square: from, verbose: true }); } catch { return []; }
  }

  render() {
    if (!this.game) return;
    const check = this.game.inCheck() ? this.game.turn() : null;
    const dests = this.selected ? this._dests(this.selected) : [];
    const destSet = new Map(dests.map((m) => [m.to, m]));
    const cells = this.grid.children;
    for (let i = 0; i < 64; i++) {
      const sq = this._sqAt(i);
      const cell = cells[i];
      const f = FILES.indexOf(sq[0]), rk = +sq[1];
      const light = (f + rk) % 2 === 1;
      let cls = 'sq ' + (light ? 'light' : 'dark');
      if (this.lastMove && (this.lastMove.from === sq || this.lastMove.to === sq)) cls += ' last';
      if (this.selected === sq) cls += ' sel';
      if (this.marks[sq]) cls += ' ' + this.marks[sq];
      const p = this.game.get(sq);
      if (check && p && p.type === 'k' && p.color === check) cls += ' check';
      if (destSet.has(sq)) cls += p ? ' dest-cap' : ' dest';
      cell.className = cls;
      cell.dataset.sq = sq;
      let html = '';
      if (p && !(this.drag && this.drag.active && this.drag.from === sq)) {
        html += `<img class="pc" src="${pieceSrc(p.color, p.type)}" alt="" draggable="false">`;
      }
      if (this.opts.coords) {
        const r = Math.floor(i / 8), c = i % 8;
        if (c === 0) html += `<span class="co rk">${sq[1]}</span>`;
        if (r === 7) html += `<span class="co fl">${sq[0]}</span>`;
      }
      cell.innerHTML = html;
    }
    this._renderArrows();
  }

  _renderArrows() {
    const parts = ['<defs>'];
    const colors = { g: '#3fbf5f', r: '#e05252', b: '#4a90e2', y: '#e0b030' };
    for (const k in colors) parts.push(`<marker id="ah-${k}-${this._uid()}" markerWidth="4" markerHeight="4" refX="2.2" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 z" fill="${colors[k]}"/></marker>`);
    parts.push('</defs>');
    for (const a of this.arrows) {
      const [x1, y1] = this._xy(a.from), [x2, y2] = this._xy(a.to);
      const cx1 = x1 + 0.5, cy1 = y1 + 0.5, cx2 = x2 + 0.5, cy2 = y2 + 0.5;
      const dx = cx2 - cx1, dy = cy2 - cy1, len = Math.hypot(dx, dy) || 1;
      const ex = cx2 - (dx / len) * 0.35, ey = cy2 - (dy / len) * 0.35;
      const k = a.color || 'g';
      parts.push(`<line x1="${cx1}" y1="${cy1}" x2="${ex}" y2="${ey}" stroke="${colors[k]}" stroke-width="0.16" stroke-linecap="round" opacity="0.85" marker-end="url(#ah-${k}-${this._uid()})"/>`);
    }
    this.svg.innerHTML = parts.join('');
  }
  _uid() { if (!this.__uid) this.__uid = Math.random().toString(36).slice(2, 8); return this.__uid; }

  _squareFromPoint(x, y) {
    const r = this.grid.getBoundingClientRect();
    const c = Math.floor(((x - r.left) / r.width) * 8);
    const rr = Math.floor(((y - r.top) / r.height) * 8);
    if (c < 0 || c > 7 || rr < 0 || rr > 7) return null;
    return this._sqAt(rr * 8 + c);
  }

  _ownPiece(sq) {
    const p = this.game && this.game.get(sq);
    if (!p) return false;
    const m = this.opts.movable;
    return (m === 'both' ? this.game.turn() : m) === p.color && p.color === this.game.turn();
  }

  _down(e) {
    if (!this._canMove()) return;
    const sq = this._squareFromPoint(e.clientX, e.clientY);
    if (!sq) return;
    e.preventDefault();
    if (this.selected && this.selected !== sq) {
      const ok = this._dests(this.selected).some((m) => m.to === sq);
      if (ok) { this._tryMove(this.selected, sq); return; }
    }
    if (this._ownPiece(sq)) {
      const wasSelected = this.selected === sq;
      this.selected = sq;
      const p = this.game.get(sq);
      this.drag = { from: sq, startX: e.clientX, startY: e.clientY, active: false, wasSelected, piece: p, pointerId: e.pointerId };
      try { this.el.setPointerCapture(e.pointerId); } catch {}
      this.render();
    } else {
      this.selected = null;
      this.render();
    }
  }

  _move(e) {
    const d = this.drag;
    if (!d) return;
    if (!d.active) {
      if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 6) return;
      d.active = true;
      const size = this.grid.getBoundingClientRect().width / 8;
      const ghost = document.createElement('img');
      ghost.className = 'pc-ghost';
      ghost.src = pieceSrc(d.piece.color, d.piece.type);
      ghost.style.width = ghost.style.height = size * 1.15 + 'px';
      document.body.appendChild(ghost);
      d.ghost = ghost; d.size = size;
      this.render();
    }
    e.preventDefault();
    d.ghost.style.transform = `translate(${e.clientX - d.size * 0.575}px, ${e.clientY - d.size * 0.85}px)`;
    const over = this._squareFromPoint(e.clientX, e.clientY);
    [...this.grid.children].forEach((c) => c.classList.toggle('hover', c.dataset.sq === over));
  }

  _up(e) {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    if (d.ghost) d.ghost.remove();
    if (d.active) {
      const to = this._squareFromPoint(e.clientX, e.clientY);
      if (to && to !== d.from && this._dests(d.from).some((m) => m.to === to)) {
        this._tryMove(d.from, to);
        return;
      }
      this.render();
    } else if (d.wasSelected) {
      this.selected = null;
      this.render();
    }
  }

  _cancelDrag() {
    if (this.drag && this.drag.ghost) this.drag.ghost.remove();
    this.drag = null;
    this.render();
  }

  async _tryMove(from, to) {
    const moves = this._dests(from).filter((m) => m.to === to);
    if (!moves.length) return;
    let promo;
    if (moves[0].promotion) {
      promo = await this._askPromotion(to, moves[0].color);
      if (!promo) { this.selected = null; this.render(); return; }
    }
    this.selected = null;
    if (this.opts.onMove) this.opts.onMove({ from, to, promotion: promo });
  }

  _askPromotion(to, color) {
    return new Promise((resolve) => {
      const ov = document.createElement('div');
      ov.className = 'promo';
      const box = document.createElement('div');
      box.className = 'promo-box';
      for (const t of ['q', 'r', 'b', 'n']) {
        const b = document.createElement('button');
        b.innerHTML = `<img src="${pieceSrc(color, t)}" alt="${t}">`;
        b.onclick = (ev) => { ev.stopPropagation(); ov.remove(); resolve(t); };
        box.appendChild(b);
      }
      ov.appendChild(box);
      ov.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      ov.onclick = () => { ov.remove(); resolve(null); };
      this.el.appendChild(ov);
    });
  }
}

export function uciToMove(uci) {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined };
}
export function moveToUci(m) {
  return m.from + m.to + (m.promotion || '');
}
