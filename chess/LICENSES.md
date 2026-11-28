# Лицензии сторонних компонентов

| Компонент | Версия | Где | Лицензия |
|---|---|---|---|
| chess.js (jhlywa) | 1.4.0 (npm) | `vendor/chess.js` (ESM-сборка `dist/esm/chess.js`) | BSD-2-Clause, текст: `vendor/chess.js.LICENSE.txt` |
| Stockfish.js (Nathan Rugg), Stockfish 19, сборка lite single-threaded | 19.0.1 (npm `stockfish`) | `vendor/stockfish/stockfish-19-lite-single.js` + `.wasm` | GPL-3.0, текст: `vendor/stockfish/Copying.txt`. Исходники: https://github.com/nmrugg/stockfish.js и https://github.com/official-stockfish/Stockfish |
| Фигуры cburnett (Colin M.L. Burnett) | из lichess-org/lila `public/piece/cburnett` | `img/pieces/*.svg` | GPLv2+ (также доступны под CC BY-SA 3.0 / GFDL / BSD на Wikimedia Commons). Автор: Colin M.L. Burnett |
| База задач Lichess | `lichess_db_puzzle.csv.zst`, выборка 2026-11-28 | `data/puzzles/*.json` | CC0 (public domain), https://database.lichess.org/ |
| Названия дебютов lichess-org/chess-openings | master, 2026-11-28 | `data/openings.json` | CC0, https://github.com/lichess-org/chess-openings |

Stockfish распространяется по GPL-3.0: при публикации приложения исходный код движка доступен по ссылкам выше, файлы движка не изменялись.

Иконки приложения (`icons/`) сгенерированы скриптом `tools/make_icons.py` (глиф коня из шрифта Segoe UI Symbol, отрисован в растр).
