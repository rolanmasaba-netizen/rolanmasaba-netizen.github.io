// Обёртка над Stockfish 19 lite single-threaded (WASM, без SharedArrayBuffer).
let worker = null;
let ready = null;
let listeners = [];
let queue = Promise.resolve();
let currentOpts = {};

function send(cmd) { worker.postMessage(cmd); }

function waitFor(pred) {
  return new Promise((resolve) => {
    const fn = (line) => { if (pred(line)) { listeners = listeners.filter((f) => f !== fn); resolve(line); } };
    listeners.push(fn);
  });
}

export function initEngine() {
  if (ready) return ready;
  ready = new Promise((resolve, reject) => {
    try {
      worker = new Worker('vendor/stockfish/stockfish-19-lite-single.js');
    } catch (e) { reject(e); return; }
    worker.onmessage = (ev) => {
      const line = typeof ev.data === 'string' ? ev.data : String(ev.data);
      for (const fn of listeners.slice()) fn(line);
    };
    worker.onerror = (e) => { console.warn('engine error', e.message || e); };
    const t = setTimeout(() => reject(new Error('Движок не загрузился')), 30000);
    waitFor((l) => l === 'uciok').then(() => {
      send('isready');
      return waitFor((l) => l === 'readyok');
    }).then(() => { clearTimeout(t); resolve(); });
    send('uci');
  });
  return ready;
}

async function setOptions(opts) {
  for (const [k, v] of Object.entries(opts)) {
    if (currentOpts[k] === v) continue;
    send(`setoption name ${k} value ${v}`);
    currentOpts[k] = v;
  }
  send('isready');
  await waitFor((l) => l === 'readyok');
}

function parseInfo(line) {
  const m = {};
  const mp = line.match(/ multipv (\d+)/); m.multipv = mp ? +mp[1] : 1;
  const d = line.match(/ depth (\d+)/); m.depth = d ? +d[1] : 0;
  const cp = line.match(/ score cp (-?\d+)/); if (cp) m.cp = +cp[1];
  const mt = line.match(/ score mate (-?\d+)/); if (mt) m.mate = +mt[1];
  const pv = line.match(/ pv (.+)$/); m.pv = pv ? pv[1].trim().split(/\s+/) : [];
  m.bound = / (upperbound|lowerbound)/.test(line);
  return m;
}

// Анализ позиции. Оценка — с точки зрения стороны, чей ход.
export function analyse(fen, { depth = 12, movetime = 0, multipv = 1, options = {} } = {}) {
  const job = queue.then(async () => {
    await initEngine();
    await setOptions(Object.assign({ MultiPV: multipv, UCI_LimitStrength: 'false', 'Skill Level': 20 }, options));
    const lines = {};
    const onInfo = (l) => {
      if (l.startsWith('info') && l.includes(' pv ') && l.includes(' score ')) {
        const i = parseInfo(l);
        if (!i.bound) lines[i.multipv] = i;
      }
    };
    listeners.push(onInfo);
    send('position fen ' + fen);
    send(movetime ? `go movetime ${movetime}` : `go depth ${depth}`);
    const bm = await waitFor((l) => l.startsWith('bestmove'));
    listeners = listeners.filter((f) => f !== onInfo);
    const best = bm.split(/\s+/)[1];
    const arr = Object.values(lines).sort((a, b) => a.multipv - b.multipv);
    return { bestmove: best && best !== '(none)' ? best : null, lines: arr };
  });
  queue = job.catch(() => {});
  return job;
}

// Ход движка заданной силы.
export function playMove(fen, { elo = 1500, movetime = 400 } = {}) {
  const limit = elo >= 1320;
  const opts = limit
    ? { UCI_LimitStrength: 'true', UCI_Elo: Math.min(3190, Math.round(elo)), 'Skill Level': 20, MultiPV: 1 }
    : { UCI_LimitStrength: 'false', 'Skill Level': 0, MultiPV: 1 };
  const job = queue.then(async () => {
    await initEngine();
    await setOptions(opts);
    send('position fen ' + fen);
    send(limit ? `go movetime ${movetime}` : `go depth ${Math.max(1, Math.round((elo - 500) / 200))}`);
    const bm = await waitFor((l) => l.startsWith('bestmove'));
    const best = bm.split(/\s+/)[1];
    return best && best !== '(none)' ? best : null;
  });
  queue = job.catch(() => {});
  return job;
}

export function newGame() {
  queue = queue.then(async () => { await initEngine(); send('ucinewgame'); send('isready'); await waitFor((l) => l === 'readyok'); });
  return queue;
}

// Шансы на победу (формула Lichess), cp с точки зрения белых → [-1..1]
export function winChance(cp) {
  return 2 / (1 + Math.exp(-0.00368208 * cp)) - 1;
}
export function scoreToCp(line) {
  if (!line) return 0;
  if (line.mate != null) return line.mate > 0 ? 10000 - line.mate * 10 : -10000 - line.mate * 10;
  return line.cp || 0;
}
