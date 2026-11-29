import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, play, groupAt } from '../core.js';

const curriculum = () => import('../content.js');
const text = value => assert.ok(typeof value === 'string' && value.trim().length > 0);
const point = (value, size) => {
  assert.ok(Array.isArray(value) && value.length === 2);
  for (const n of value) assert.ok(Number.isInteger(n) && n >= 0 && n < size);
};
const setup = item => {
  const occupied = new Set();
  for (const [x, y, color] of item.setup) {
    point([x, y], item.size);
    assert.ok(color === 1 || color === 2);
    assert.ok(!occupied.has(`${x},${y}`), `${item.id}: duplicate setup point`);
    occupied.add(`${x},${y}`);
  }
  return occupied;
};
const quiz = value => {
  text(value.question);
  assert.ok(value.choices.length >= 2);
  value.choices.forEach(text);
  assert.equal(new Set(value.choices).size, value.choices.length);
  assert.ok(Number.isInteger(value.correct) && value.correct >= 0 && value.correct < value.choices.length);
  text(value.explanation);
};

test('beginner lessons offer coherent explanations and actionable exercises', async () => {
  const { lessons } = await curriculum();
  assert.ok(lessons.length >= 10);
  assert.equal(new Set(lessons.map(item => item.id)).size, lessons.length);
  for (const item of lessons) {
    ['id', 'title', 'kicker', 'description', 'task', 'explanation', 'hint'].forEach(key => text(item[key]));
    assert.equal(item.size, 9);
    assert.ok(item.turn === 1 || item.turn === 2);
    assert.ok(item.paragraphs.length >= 2);
    item.paragraphs.forEach(text);
    const occupied = setup(item);
    if (item.answer === null) quiz(item.quiz);
    else {
      point(item.answer, item.size);
      assert.ok(!occupied.has(item.answer.join(',')), `${item.id}: answer is occupied`);
    }
  }
});

test('corner study alternates legal coordinates and cites a registered public reference', async () => {
  const { lessons, joseki, sources } = await curriculum();
  assert.ok(Array.isArray(joseki) && joseki.length >= 20);
  assert.ok(Array.isArray(sources) && sources.length >= 2);
  const urls = new Set(sources.map(source => {
    text(source.title);
    assert.equal(new URL(source.url).protocol, 'https:');
    return source.url;
  }));
  const all = [...lessons, ...joseki];
  assert.equal(new Set(all.map(item => item.id)).size, all.length);
  for (const item of joseki) {
    ['id', 'title', 'kicker', 'description', 'principle', 'when', 'warning', 'summary'].forEach(key => text(item[key]));
    assert.equal(item.size, 19);
    assert.ok(item.turn === 1 || item.turn === 2);
    const occupied = setup(item);
    assert.ok(item.moves.length > 0);
    let color = item.turn;
    for (const move of item.moves) {
      point([move.x, move.y], 19);
      assert.equal(move.color, color, `${item.id}: wrong alternating color`);
      assert.ok(!occupied.has(`${move.x},${move.y}`), `${item.id}: occupied move`);
      occupied.add(`${move.x},${move.y}`);
      color = 3 - color;
      text(move.note);
    }
    quiz(item.quiz);
    assert.ok(urls.has(item.source), `${item.id}: unregistered source`);
  }
});

test('every setup is live and every teaching move is legal under the real Go core', async () => {
  const { lessons, joseki } = await curriculum();
  for (const item of [...lessons, ...joseki]) {
    let game = createGame(item.size, item.setup, item.turn);
    for (const [x, y] of item.setup) {
      assert.ok(groupAt(game.board, item.size, y * item.size + x).liberties.length > 0, `${item.id}: setup contains a zero-liberty string`);
    }
    const moves = item.moves ?? (item.answer === null ? [] : [{x: item.answer[0], y: item.answer[1], color: item.turn}]);
    for (const move of moves) {
      assert.equal(game.toPlay, move.color);
      const result = play(game, move.x, move.y);
      assert.equal(result.ok, true, `${item.id}: ${move.x},${move.y}: ${result.reason}`);
      game = result.game;
    }
  }
});

test('capture and saving exercises achieve the advertised tactical outcomes', async () => {
  const { lessons } = await curriculum();
  const outcome = id => {
    const lesson = lessons.find(item => item.id === id);
    return play(createGame(lesson.size, lesson.setup, lesson.turn), ...lesson.answer).game;
  };
  for (const [id, captured] of [['liberties', 1], ['group', 2], ['edge-capture', 1]]) {
    const game = outcome(id);
    assert.equal(game.captures[1], captured, id);
  }
  const saved = outcome('save-atari');
  const string = groupAt(saved.board, 9, 3 * 9 + 3);
  assert.equal(string.stones.length, 2);
  assert.equal(string.liberties.length, 3);
  const connected = outcome('connection');
  assert.equal(groupAt(connected.board, 9, 4 * 9 + 2).stones.length, 3);
  const cut = outcome('cut');
  assert.equal(groupAt(cut.board, 9, 3 * 9 + 3).stones.length, 3);
  assert.equal(groupAt(cut.board, 9, 3 * 9 + 2).stones.length, 1);
  assert.equal(groupAt(cut.board, 9, 2 * 9 + 3).stones.length, 1);
});

test('two-eye safety and the ko restriction match the teaching explanations', async () => {
  const { lessons } = await curriculum();
  const eyes = lessons.find(item => item.id === 'two-eyes');
  const alive = play(createGame(9, eyes.setup, eyes.turn), ...eyes.answer).game;
  for (const x of [3, 5]) assert.equal(play(alive, x, 3).ok, false, 'White cannot fill a true eye');
  assert.equal(groupAt(alive.board, 9, 2 * 9 + 2).stones.length, eyes.setup.length + 1);
  const ko = lessons.find(item => item.id === 'ko');
  const taken = play(createGame(9, ko.setup, ko.turn), ...ko.answer).game;
  assert.equal(taken.captures[1], 1);
  assert.equal(groupAt(taken.board, 9, 4 * 9 + 3).liberties.length, 1);
  const recapture = play(taken, 3, 3);
  assert.equal(recapture.ok, false);
  assert.match(recapture.reason, /劫/);
});
