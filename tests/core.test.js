import test from 'node:test';
import assert from 'node:assert/strict';

import * as core from '../core.js';

test('createGame returns an empty default game', () => {
  assert.equal(typeof core.createGame, 'function');
  assert.deepEqual(core.createGame(), {
    size: 9, board: Array(81).fill(0), toPlay: 1,
    captures: {1: 0, 2: 0}, passes: 0, previousBoard: null,
  });
});

test('createGame places setup tuples without sharing mutable state', () => {
  const setup = [[0, 0, 1], [2, 1, 2]];
  const game = core.createGame(3, setup, 2);
  assert.deepEqual(game.board, [1, 0, 0, 0, 0, 2, 0, 0, 0]);
  assert.equal(game.toPlay, 2);
  game.board[0] = 0;
  assert.deepEqual(setup, [[0, 0, 1], [2, 1, 2]]);
  assert.equal(core.createGame(3, setup).board[0], 1);
});

test('groupAt finds orthogonal strings and distinct liberties without row wrap', () => {
  assert.equal(typeof core.groupAt, 'function');
  const board = [1, 1, 0, 1, 0, 2, 0, 2, 1];
  const before = structuredClone(board);
  const group = core.groupAt(board, 3, 0);
  assert.deepEqual(group.stones.sort((a, b) => a - b), [0, 1, 3]);
  assert.deepEqual(group.liberties.sort((a, b) => a - b), [2, 4, 6]);
  assert.deepEqual(core.groupAt(board, 3, 8), {stones: [8], liberties: []});
  assert.deepEqual(core.groupAt(board, 3, 4), {stones: [], liberties: []});
  assert.deepEqual(core.groupAt([0, 0, 1, 1, 0, 0, 0, 0, 0], 3, 2),
    {stones: [2], liberties: [1, 5]});
  assert.deepEqual(board, before);
});

function freezeGame(game) {
  Object.freeze(game.board);
  Object.freeze(game.captures);
  if (game.previousBoard) Object.freeze(game.previousBoard);
  return Object.freeze(game);
}

test('play places a stone immutably, alternates turns and resets passes', () => {
  assert.equal(typeof core.play, 'function');
  const original = freezeGame({...core.createGame(3), passes: 1});
  const result = core.play(original, 1, 2);
  assert.equal(result.ok, true);
  assert.deepEqual(result.game, {
    size: 3, board: [0, 0, 0, 0, 0, 0, 0, 1, 0], toPlay: 2,
    captures: {1: 0, 2: 0}, passes: 0, previousBoard: original.board,
  });
  assert.notEqual(result.game.board, original.board);
  assert.notEqual(result.game.captures, original.captures);
  assert.notEqual(result.game.previousBoard, original.board);
  assert.equal(core.play(result.game, 2, 2).game.board[8], 2);
  assert.equal(original.board[7], 0);
});

test('play rejects occupied points without changing any state', () => {
  const game = freezeGame(core.createGame(3, [[1, 1, 2]]));
  assert.deepEqual(core.play(game, 1, 1), {ok: false, reason: '这里已有棋子'});
  assert.equal(game.board[4], 2);
  assert.equal(game.toPlay, 1);
});

test('play rejects out-of-range and noninteger coordinates', () => {
  const game = freezeGame(core.createGame(3));
  for (const [x, y] of [[-1, 0], [3, 0], [0, -1], [0, 3], [0.5, 0],
    [0, 0.5], [NaN, 0], [0, Infinity], ['1', 0], [null, 0]]) {
    assert.deepEqual(core.play(game, x, y), {ok: false, reason: '落子位置超出棋盘'});
  }
  assert.deepEqual(game.board, Array(9).fill(0));
});

test('play captures entire adjacent enemy strings for either color', () => {
  for (const color of [1, 2]) {
    const enemy = 3 - color;
    const game = freezeGame({...core.createGame(3,
      [[0, 0, enemy], [1, 0, enemy], [0, 1, color], [1, 1, color]], color),
      captures: {1: 4, 2: 6}});
    const result = core.play(game, 2, 0);
    assert.equal(result.ok, true);
    assert.deepEqual(result.game.board, [0, 0, color, color, color, 0, 0, 0, 0]);
    assert.equal(result.game.captures[color], game.captures[color] + 2);
    assert.equal(result.game.captures[enemy], game.captures[enemy]);
    assert.deepEqual(result.game.previousBoard, game.board);
    assert.equal(game.board[0], enemy);
  }
  const simultaneous = freezeGame(core.createGame(5,
    [[2, 1, 2], [1, 2, 2], [2, 0, 1], [1, 1, 1], [3, 1, 1],
      [0, 2, 1], [1, 3, 1]]));
  const result = core.play(simultaneous, 2, 2);
  assert.equal(result.ok, true);
  assert.equal(result.game.board[7], 0);
  assert.equal(result.game.board[11], 0);
  assert.equal(result.game.captures[1], 2);
});

test('play rejects single-stone and connected-string suicide after captures', () => {
  const single = freezeGame(core.createGame(3,
    [[1, 0, 2], [0, 1, 2], [2, 1, 2], [1, 2, 2]]));
  assert.deepEqual(core.play(single, 1, 1), {ok: false, reason: '禁入点：不能自杀'});
  const connected = freezeGame(core.createGame(3,
    [[0, 0, 1], [1, 0, 2], [1, 1, 2], [0, 2, 2]]));
  assert.deepEqual(core.play(connected, 0, 1), {ok: false, reason: '禁入点：不能自杀'});
  assert.equal(connected.board[0], 1);
  const ring = freezeGame(core.createGame(3,
    [[0, 0, 2], [1, 0, 2], [2, 0, 2], [0, 1, 2], [2, 1, 2],
      [0, 2, 2], [1, 2, 2], [2, 2, 2]]));
  const result = core.play(ring, 1, 1);
  assert.equal(result.ok, true, 'capturing first creates liberties');
  assert.deepEqual(result.game.board, [0, 0, 0, 0, 1, 0, 0, 0, 0]);
  assert.equal(result.game.captures[1], 8);
});

function koPosition() {
  return core.createGame(5, [[2, 2, 2], [1, 2, 1], [3, 2, 1], [2, 3, 1],
    [1, 1, 2], [3, 1, 2], [2, 0, 2]]);
}

test('simple ko forbids immediate repetition but permits delayed recapture', () => {
  const original = freezeGame(koPosition());
  const capture = core.play(original, 2, 1);
  assert.equal(capture.ok, true);
  const game = freezeGame(capture.game);
  assert.equal(game.board[12], 0);
  assert.equal(game.captures[1], 1);
  assert.deepEqual(core.play(game, 2, 2), {ok: false, reason: '打劫：不能立即回提'});
  assert.equal(game.captures[2], 0);
  const threat = core.play(game, 0, 4);
  assert.equal(threat.ok, true);
  const reply = core.play(threat.game, 4, 4);
  assert.equal(reply.ok, true);
  const recapture = core.play(reply.game, 2, 2);
  assert.equal(recapture.ok, true);
  assert.equal(recapture.game.board[7], 0);
  assert.equal(recapture.game.board[12], 2);
  assert.deepEqual(recapture.game.captures, {1: 1, 2: 1});
});

test('pass advances an immutable turn without prisoners and replaces ko history', () => {
  assert.equal(typeof core.pass, 'function');
  const original = freezeGame(core.play(koPosition(), 2, 1).game);
  const once = core.pass(original);
  assert.deepEqual(once, {...original, toPlay: 1, passes: 1,
    previousBoard: original.board});
  assert.notEqual(once.board, original.board);
  assert.notEqual(once.captures, original.captures);
  assert.notEqual(once.previousBoard, original.board);
  const twice = core.pass(freezeGame(once));
  assert.equal(twice.passes, 2);
  assert.equal(twice.toPlay, 2);
  const resumed = core.play(twice, 2, 2);
  assert.equal(resumed.ok, true, 'a pass updates simple ko; no superko');
  assert.equal(resumed.game.passes, 0, 'UI may score after two passes or resume');
  assert.deepEqual(original.captures, {1: 1, 2: 0});
});

test('areaScore counts stones and komi, ignores prisoners, reports color or draw', () => {
  assert.equal(typeof core.areaScore, 'function');
  const game = freezeGame({...core.createGame(3,
    [[0, 0, 1], [1, 0, 1], [2, 0, 1], [0, 1, 1], [1, 1, 2],
      [2, 1, 2], [0, 2, 2], [1, 2, 2], [2, 2, 2]]),
    captures: {1: 100, 2: 50}});
  assert.deepEqual(core.areaScore(game),
    {black: 4, white: 12.5, neutral: 0, winner: 2, margin: 8.5});
  assert.deepEqual(core.areaScore(game, -2),
    {black: 4, white: 3, neutral: 0, winner: 1, margin: 1});
  assert.deepEqual(core.areaScore(core.createGame(2,
    [[0, 0, 1], [1, 0, 1], [0, 1, 2], [1, 1, 2]]), 0),
    {black: 2, white: 2, neutral: 0, winner: 0, margin: 0});
});

test('areaScore floods empty regions by boundary color including board edges', () => {
  const walls = [];
  for (let y = 0; y < 5; y++) walls.push([1, y, 1], [3, y, 2]);
  const game = freezeGame(core.createGame(5, walls));
  assert.deepEqual(core.areaScore(game, 0),
    {black: 10, white: 10, neutral: 5, winner: 0, margin: 0});
  assert.deepEqual(core.areaScore(core.createGame(3), 0),
    {black: 0, white: 0, neutral: 9, winner: 0, margin: 0});
  assert.deepEqual(core.areaScore(core.createGame(3, [[1, 1, 1]]), 0),
    {black: 9, white: 0, neutral: 0, winner: 1, margin: 9});
  assert.deepEqual(core.areaScore(core.createGame(3, [[1, 1, 2]])),
    {black: 0, white: 16.5, neutral: 0, winner: 2, margin: 16.5});
  assert.deepEqual(core.areaScore(core.createGame(3, [[0, 0, 1], [2, 2, 2]]), 0),
    {black: 1, white: 1, neutral: 7, winner: 0, margin: 0});
  assert.deepEqual(game.board, core.createGame(5, walls).board);
});

test('coordinate uses skipped-I columns and bottom-up rows on Go boards', () => {
  assert.equal(typeof core.coordinate, 'function');
  for (const size of [9, 13, 19]) {
    assert.equal(core.coordinate(size, 0, 0), `A${size}`);
    assert.equal(core.coordinate(size, 0, size - 1), 'A1');
    assert.equal(core.coordinate(size, 7, size - 1), 'H1');
    assert.equal(core.coordinate(size, 8, size - 1), 'J1');
    assert.equal(core.coordinate(size, size - 1, size - 1),
      ({9: 'J1', 13: 'N1', 19: 'T1'})[size]);
    const labels = new Set();
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) labels.add(core.coordinate(size, x, y));
    }
    assert.equal(labels.size, size * size);
  }
});

test('validateProgress returns fresh empty version-one progress for invalid data', () => {
  assert.equal(typeof core.validateProgress, 'function');
  for (const raw of [null, undefined, false, 7, 'bad json', [], {},
    {version: '1'}, {version: 2}, {version: 1, completed: 'a', review: {}, last: 3}]) {
    assert.deepEqual(core.validateProgress(raw, ['a']),
      {version: 1, completed: [], review: [], last: null});
  }
  const first = core.validateProgress(null, ['a']);
  first.completed.push('a');
  assert.deepEqual(core.validateProgress(null, ['a']).completed, []);
});

test('validateProgress strictly filters and deduplicates IDs without mutation', () => {
  const raw = Object.freeze({version: 1,
    completed: Object.freeze(['b', 'a', 'b', 'unknown', 1, '1', ' a', null, {}]),
    review: Object.freeze(['a', 'a', 'c', 'unknown', false]), last: 'c', extra: true});
  const ids = new Set(['a', 'b', 'c', '1']);
  const result = core.validateProgress(raw, ids);
  assert.deepEqual(result, {version: 1, completed: ['b', 'a', '1'],
    review: ['a', 'c'], last: 'c'});
  result.completed.push('c');
  assert.equal(raw.completed.length, 9);
  assert.equal(ids.size, 4);
  assert.equal(core.validateProgress({...raw, last: ' c'}, ids).last, null);
  assert.equal(core.validateProgress({...raw, last: 1}, ids).last, null);
  assert.deepEqual(core.validateProgress({...raw, version: 2}, ids),
    {version: 1, completed: [], review: [], last: null});
  assert.deepEqual(core.validateProgress({version: 1, completed: ['a'],
    review: 'a', last: 'a'}, ['a']),
    {version: 1, completed: ['a'], review: [], last: 'a'});
});

test('createGame rejects malformed dimensions, turns and setup stones', () => {
  for (const size of [0, -1, 2.5, NaN, Infinity, '9', 26]) {
    assert.throws(() => core.createGame(size), RangeError);
  }
  for (const turn of [0, 3, '1', null]) {
    assert.throws(() => core.createGame(3, [], turn), RangeError);
  }
  for (const setup of [null, {}, [[3, 0, 1]], [[-1, 0, 1]], [[0, 3, 1]],
    [[0, 0, 0]], [[0, 0, 3]], [[0, 0, '1']], [[0.5, 0, 1]],
    [[0, 0]], [[0, 0, 1, 7]], [[0, 0, 1], [0, 0, 2]]]) {
    assert.throws(() => core.createGame(3, setup), RangeError);
  }
});

test('coordinate rejects points or board sizes that cannot have Go notation', () => {
  for (const args of [[9, -1, 0], [9, 9, 0], [9, 0, 9], [9, 0.5, 0],
    [9, 0, -1], [9, '1', 0], [9, 0, NaN], [0, 0, 0], [26, 0, 0],
    ['9', 0, 0], [9.5, 0, 0]]) {
    assert.throws(() => core.coordinate(...args), RangeError);
  }
});
