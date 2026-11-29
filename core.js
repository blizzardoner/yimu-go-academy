// Pure Go rules. Coordinates are zero-based, with y=0 at the top.
// Capture, suicide and simple ko: https://britgo.org/intro/intro2.html
export function createGame(size = 9, setup = [], turn = 1) {
  if (!Number.isInteger(size) || size < 1 || size > 25) {
    throw new RangeError('棋盘尺寸必须是 1 到 25 的整数');
  }
  if (turn !== 1 && turn !== 2) throw new RangeError('执棋方必须是黑棋或白棋');
  if (!Array.isArray(setup)) throw new RangeError('初始棋子必须是坐标数组');
  const board = Array(size * size).fill(0);
  for (const stone of setup) {
    if (!Array.isArray(stone) || stone.length !== 3) {
      throw new RangeError('初始棋子格式必须是 [x, y, color]');
    }
    const [x, y, color] = stone;
    if (!onBoard(size, x, y) || (color !== 1 && color !== 2)) {
      throw new RangeError('初始棋子的坐标或颜色无效');
    }
    if (board[y * size + x] !== 0) throw new RangeError('初始棋子位置重复');
    board[y * size + x] = color;
  }
  return {
    size, board, toPlay: turn,
    captures: {1: 0, 2: 0}, passes: 0, previousBoard: null,
  };
}

function onBoard(size, x, y) {
  return Number.isInteger(x) && Number.isInteger(y) &&
    x >= 0 && y >= 0 && x < size && y < size;
}

function neighbors(size, index) {
  const x = index % size;
  const y = Math.floor(index / size);
  const result = [];
  if (x > 0) result.push(index - 1);
  if (x < size - 1) result.push(index + 1);
  if (y > 0) result.push(index - size);
  if (y < size - 1) result.push(index + size);
  return result;
}

export function groupAt(board, size, index) {
  const color = board[index];
  if (color !== 1 && color !== 2) return {stones: [], liberties: []};
  const stones = new Set([index]);
  const liberties = new Set();
  const pending = [index];
  while (pending.length) {
    for (const next of neighbors(size, pending.pop())) {
      if (board[next] === 0) liberties.add(next);
      else if (board[next] === color && !stones.has(next)) {
        stones.add(next);
        pending.push(next);
      }
    }
  }
  return {stones: [...stones], liberties: [...liberties]};
}

export function play(game, x, y) {
  if (!onBoard(game.size, x, y)) {
    return {ok: false, reason: '落子位置超出棋盘'};
  }
  if (game.board[y * game.size + x] !== 0) {
    return {ok: false, reason: '这里已有棋子'};
  }
  const board = [...game.board];
  const index = y * game.size + x;
  const captures = {...game.captures};
  board[index] = game.toPlay;
  for (const next of neighbors(game.size, index)) {
    if (board[next] !== 3 - game.toPlay) continue;
    const group = groupAt(board, game.size, next);
    if (group.liberties.length === 0) {
      for (const stone of group.stones) board[stone] = 0;
      captures[game.toPlay] += group.stones.length;
    }
  }
  if (groupAt(board, game.size, index).liberties.length === 0) {
    return {ok: false, reason: '禁入点：不能自杀'};
  }
  if (game.previousBoard && game.previousBoard.length === board.length &&
      board.every((color, point) => color === game.previousBoard[point])) {
    return {ok: false, reason: '打劫：不能立即回提'};
  }
  return {ok: true, game: {
    ...game, board, toPlay: 3 - game.toPlay,
    captures, passes: 0, previousBoard: [...game.board],
  }};
}

// Area rules do not award a prisoner for passing. Two passes invite scoring;
// the caller decides whether to finish or resume to settle disputed stones.
export function pass(game) {
  return {
    ...game, board: [...game.board], captures: {...game.captures},
    toPlay: 3 - game.toPlay, passes: game.passes + 1,
    previousBoard: [...game.board],
  };
}

// Basic area count, NOT BGA territory-plus-prisoners scoring or dead-group AI.
// All stones on the supplied board count; callers must settle dead stones.
// White includes komi. Winner is 1 (black), 2 (white), or 0 (draw).
export function areaScore(game, komi = 7.5) {
  const {board, size} = game;
  let black = board.filter(color => color === 1).length;
  let white = board.filter(color => color === 2).length + komi;
  let neutral = 0;
  const visited = new Set();
  for (let index = 0; index < board.length; index++) {
    if (board[index] !== 0 || visited.has(index)) continue;
    const pending = [index];
    const boundary = new Set();
    let points = 0;
    visited.add(index);
    while (pending.length) {
      points++;
      for (const next of neighbors(size, pending.pop())) {
        if (board[next] !== 0) boundary.add(board[next]);
        else if (!visited.has(next)) {
          visited.add(next);
          pending.push(next);
        }
      }
    }
    if (boundary.size === 1 && boundary.has(1)) black += points;
    else if (boundary.size === 1 && boundary.has(2)) white += points;
    else neutral += points;
  }
  return {black, white, neutral,
    winner: black === white ? 0 : black > white ? 1 : 2,
    margin: Math.abs(black - white)};
}

export function coordinate(size, x, y) {
  if (!Number.isInteger(size) || size < 1 || size > 25 || !onBoard(size, x, y)) {
    throw new RangeError('棋盘尺寸或坐标无效');
  }
  return `${'ABCDEFGHJKLMNOPQRSTUVWXYZ'[x]}${size - y}`;
}

// raw is a parsed version-one object, not a JSON string; ids is an array or Set.
// Preserve exact string IDs and first-seen order, never coerce or trim IDs.
export function validateProgress(raw, ids) {
  const empty = {version: 1, completed: [], review: [], last: null};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.version !== 1) {
    return empty;
  }
  const allowed = new Set(ids);
  const valid = id => typeof id === 'string' && allowed.has(id);
  const clean = values => Array.isArray(values) ? [...new Set(values.filter(valid))] : [];
  return {version: 1, completed: clean(raw.completed), review: clean(raw.review),
    last: valid(raw.last) ? raw.last : null};
}
