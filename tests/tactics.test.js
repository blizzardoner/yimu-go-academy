import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, groupAt, play} from '../core.js';
import {lessons as curriculumLessons} from '../content.js';
const originalLessons=curriculumLessons.filter(l=>l.section==='规则入门');

let tacticsLessons;
test('the new tactical teaching module exists', async () => {
  const module = await import('../tactics.js').catch(() => null);
  assert.ok(module, 'Missing tactics.js: implement the original tactical lesson batch');
  tacticsLessons = module.tacticsLessons;
});

function diagramKey(setup) {
  return Array.from({length: 8}, (_, transform) => {
    const points = setup.map(([x, y, color]) => {
      if (transform >= 4) x = 8 - x;
      for (let rotation = 0; rotation < transform % 4; rotation++) [x, y] = [8 - y, x];
      return [x, y, color];
    });
    const minX = Math.min(...points.map(point => point[0]));
    const minY = Math.min(...points.map(point => point[1]));
    return JSON.stringify(points.map(([x, y, color]) => [x - minX, y - minY, color])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]));
  }).sort()[0];
}
const index = ([x, y]) => y * 9 + x;
const group = (game, point) => groupAt(game.board, 9, index(point));
const lesson = id => tacticsLessons.find(item => item.id === id);
function position(id) {
  const item = lesson(id);
  assert.ok(item, `Missing lesson ${id}`);
  const before = createGame(item.size, item.setup, item.turn);
  const result = play(before, ...item.answer);
  assert.equal(result.ok, true, `${id}: ${result.reason}`);
  return {before, after: result.game};
}
function connected(game, points) {
  const string = group(game, points[0]).stones;
  for (const point of points) assert.ok(string.includes(index(point)));
}

test('original lesson batches have complete playable teaching records', () => {
  assert.ok(Array.isArray(tacticsLessons));
  const tactical = tacticsLessons.filter(item => item.section === '战术：吃子与救棋');
  assert.equal(tactical.length, 8);
  const ids = tacticsLessons.map(item => item.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const item of tacticsLessons) {
    assert.ok(!originalLessons.some(original => original.id === item.id));
    assert.equal(item.size, 9);
    assert.ok([1, 2].includes(item.turn));
    for (const key of ['title', 'kicker', 'description', 'task', 'explanation', 'hint']) {
      assert.equal(typeof item[key], 'string');
      assert.ok(item[key].length > 5, `${item.id}: ${key} lacks explanation`);
    }
    assert.ok(item.paragraphs.length >= 2);
    for (const paragraph of item.paragraphs) {
      assert.ok(typeof paragraph === 'string' && paragraph.length >= 65,
        `${item.id}: substantive paragraphs required`);
      assert.match(paragraph, /[\u4e00-\u9fff]/);
    }
    const game = createGame(item.size, item.setup, item.turn);
    for (const [x, y] of item.setup) {
      assert.ok(group(game, [x, y]).liberties.length > 0, `${item.id}: zero-liberty setup`);
    }
    if (item.answer === null) {
      assert.ok(item.quiz && item.quiz.question.length > 5);
      assert.ok(item.quiz.choices.length >= 3);
      assert.ok(Number.isInteger(item.quiz.correct));
      assert.ok(item.quiz.correct >= 0 && item.quiz.correct < item.quiz.choices.length);
      assert.ok(item.quiz.explanation.length >= 30);
    } else {
      assert.equal(item.answer.length, 2);
      assert.equal(play(game, ...item.answer).ok, true, item.id);
    }
  }
});

test('simultaneous capture removes two different white strings', () => {
  const {before, after} = position('tact-double-capture');
  assert.equal(group(before, [3, 4]).liberties.length, 1);
  assert.equal(group(before, [4, 3]).liberties.length, 1);
  assert.ok(!group(before, [3, 4]).stones.includes(index([4, 3])));
  assert.equal(after.board[index([3, 4])], 0);
  assert.equal(after.board[index([4, 3])], 0);
  assert.equal(after.captures[1], 2);
});

test('capture-to-save opens a new liberty for the existing threatened stone', () => {
  const {before, after} = position('tact-capture-rescue');
  assert.equal(group(before, [3, 4]).liberties.length, 1);
  assert.equal(after.board[index([3, 3])], 0);
  assert.equal(after.captures[1], 1);
  assert.equal(after.board[index([3, 4])], 1);
  assert.equal(group(after, [3, 4]).liberties.length, 2);
});

test('edge escape moves inward and frees the two-stone string from atari', () => {
  const {before, after} = position('tact-edge-escape');
  assert.equal(group(before, [0, 4]).liberties.length, 1);
  connected(after, [[0, 4], [0, 5], [1, 5]]);
  assert.equal(group(after, [0, 4]).liberties.length, 2);
});

test('rescue connection joins the threatened stone to its support string', () => {
  const {before, after} = position('tact-connect-rescue');
  assert.equal(group(before, [5, 2]).liberties.length, 1);
  connected(after, [[5, 2], [5, 3], [5, 4], [6, 4]]);
  assert.ok(group(after, [5, 2]).liberties.length >= 3);
});

test('ladder lesson proves only the first chase and the hypothetical extension', () => {
  const {before, after} = position('tact-ladder-first');
  assert.equal(group(before, [4, 4]).liberties.length, 2);
  assert.deepEqual(group(after, [4, 4]).liberties, [index([5, 5])]);
  assert.equal(after.captures[1], 0);
  const reply = play(after, 5, 5);
  assert.equal(reply.ok, true);
  assert.deepEqual(new Set(group(reply.game, [4, 4]).liberties),
    new Set([[5, 6], [6, 5]].map(index)));
});

test('net restriction occupies an exit but does not claim or produce a capture', () => {
  const {before, after} = position('tact-net-restriction');
  assert.equal(group(before, [3, 3]).liberties.length, 3);
  assert.equal(group(after, [3, 3]).liberties.length, 2);
  assert.equal(after.captures[1], 0);
  assert.equal(after.board[index([5, 3])], 1);
  connected(after, [[5, 3], [5, 4]]);
});

test('cut-atari denies the remaining shared connection and leaves both whites in atari', () => {
  const {before, after} = position('tact-cut-atari');
  for (const point of [[3, 4], [4, 3]]) {
    assert.equal(group(before, point).liberties.length, 2);
    assert.equal(group(after, point).liberties.length, 1);
  }
  assert.equal(after.board[index([3, 3])], 1);
  assert.ok(!group(after, [3, 4]).stones.includes(index([4, 3])));
  connected(after, [[4, 4], [4, 5], [3, 5]]);
  assert.equal(after.captures[1], 0);
});

test('avoid self-atari contrasts a legal one-liberty mistake with a three-liberty extension', () => {
  const {before, after} = position('tact-avoid-self-atari');
  assert.equal(group(before, [6, 5]).liberties.length, 2);
  const cramped = play(before, 7, 5);
  assert.equal(cramped.ok, true);
  assert.equal(group(cramped.game, [6, 5]).liberties.length, 1);
  connected(after, [[6, 5], [6, 6]]);
  assert.equal(group(after, [6, 5]).liberties.length, 3);
});

test('complete inventory has sixteen unique lessons, eight per section, and at least ten interactive', () => {
  assert.equal(tacticsLessons.length, 16);
  assert.equal(tacticsLessons.filter(item => item.section === '棋形：连接与效率').length, 8);
  assert.ok(tacticsLessons.filter(item => item.answer !== null).length >= 10);
  for (const item of tacticsLessons) {
    assert.ok(item.id.startsWith(item.section === '战术：吃子与救棋' ? 'tact-' : 'shape-'));
  }
  const diagrams = tacticsLessons.map(item => JSON.stringify([...item.setup].sort()));
  assert.equal(new Set(diagrams).size, 16, 'No repeated setup used to inflate lesson count');
  const canonical = tacticsLessons.map(item => diagramKey(item.setup));
  assert.equal(new Set(canonical).size, 16, 'No translated, rotated or mirrored lesson duplicates');
  const originalKeys = new Set(originalLessons.filter(item => item.setup.length)
    .map(item => diagramKey(item.setup)));
  for (const [i, key] of canonical.entries()) {
    assert.ok(!originalKeys.has(key), `${tacticsLessons[i].id}: copied original diagram`);
  }
});

test('solid versus diagonal exercise joins the two separate strings at the upper common point', () => {
  const {before, after} = position('shape-solid-diagonal');
  assert.ok(!group(before, [2, 2]).stones.includes(index([3, 3])));
  connected(after, [[2, 2], [3, 2], [3, 3]]);
  assert.equal(group(after, [2, 2]).liberties.length, 5);
});

test('protect cutting point bridges two two-stone strings with the other common point occupied', () => {
  const {before, after} = position('shape-protect-cut');
  assert.equal(before.board[index([3, 6])], 2);
  assert.ok(!group(before, [2, 5]).stones.includes(index([4, 6])));
  connected(after, [[2, 5], [3, 5], [4, 5], [4, 6], [4, 7]]);
  assert.equal(after.captures[1], 0);
});

test('filling the tiger-mouth centre joins all three arms, without treating the mouth as an eye', () => {
  const {before, after} = position('shape-tiger-vital');
  for (const point of [[5, 2], [4, 3], [5, 4]]) {
    assert.equal(group(before, point).stones.length, 1);
  }
  connected(after, [[5, 2], [4, 3], [5, 4], [5, 3]]);
  assert.ok(group(after, [5, 3]).liberties.length >= 3);
});

test('one-space jump quiz identifies a real empty gap and separate strings', () => {
  const item = lesson('shape-jump-gap');
  assert.ok(item, 'Missing one-space jump lesson');
  assert.equal(item.answer, null);
  const game = createGame(9, item.setup, item.turn);
  assert.equal(game.board[index([2, 3])], 0);
  assert.ok(!group(game, [2, 2]).stones.includes(index([2, 4])));
  assert.equal(item.quiz.correct, 1);
});

test('small-knight quiz describes non-solid support rather than guaranteed connection', () => {
  const item = lesson('shape-knight-gap');
  assert.ok(item, 'Missing small-knight lesson');
  assert.equal(item.answer, null);
  const game = createGame(9, item.setup, item.turn);
  assert.ok(!group(game, [5, 5]).stones.includes(index([6, 3])));
  for (const point of [[5, 4], [6, 4]]) assert.equal(game.board[index(point)], 0);
  assert.equal(item.quiz.correct, 2);
});

test('empty-triangle quiz checks actual seven liberties against eight in an open straight string', () => {
  const item = lesson('shape-empty-triangle');
  assert.ok(item, 'Missing empty triangle lesson');
  const game = createGame(9, item.setup, item.turn);
  assert.equal(item.answer, null);
  assert.equal(group(game, [2, 5]).stones.length, 3);
  assert.equal(group(game, [2, 5]).liberties.length, 7);
  const straight = createGame(9, [[2, 6, 1], [3, 6, 1], [4, 6, 1]]);
  assert.equal(group(straight, [2, 6]).liberties.length, 8);
  assert.equal(item.quiz.correct, 1);
});

test('extend-and-support connects the threatened endpoint to the vertical support string', () => {
  const {before, after} = position('shape-extend-support');
  assert.equal(group(before, [5, 6]).liberties.length, 1);
  connected(after, [[5, 6], [6, 6], [6, 5], [6, 4]]);
  assert.equal(group(after, [5, 6]).liberties.length, 6);
});

test('shared-liberty quiz distinguishes eight per-string occurrences from six distinct points', () => {
  const item = lesson('shape-shared-liberties');
  assert.ok(item, 'Missing shared liberties lesson');
  assert.equal(item.answer, null);
  const game = createGame(9, item.setup, item.turn);
  const first = group(game, [1, 1]);
  const second = group(game, [2, 2]);
  assert.equal(first.liberties.length + second.liberties.length, 8);
  assert.equal(new Set([...first.liberties, ...second.liberties]).size, 6);
  assert.equal(first.liberties.filter(point => second.liberties.includes(point)).length, 2);
  assert.equal(item.quiz.correct, 0);
});
