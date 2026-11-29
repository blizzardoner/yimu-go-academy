import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createGame, play, groupAt} from '../core.js';

const target = Number(process.env.JOSEKI_TARGET || 15);
const moduleUrl = new URL('../joseki-expanded.js', import.meta.url);

// Linear diagram SGFs are parsed property-by-property, including escaped ] in comments.
function parseDiagram(sgf) {
  const nodes = [];
  let node;
  const token = /(;)|([A-Z]+)((?:\[(?:\\[\s\S]|[^\]\\])*\])+)/g;
  for (const match of sgf.matchAll(token)) {
    if (match[1]) { node = {}; nodes.push(node); continue; }
    assert.ok(node, 'SGF property must belong to a node');
    node[match[2]] = [...match[3].matchAll(/\[((?:\\[\s\S]|[^\]\\])*)\]/g)]
      .map(value => value[1].replace(/\\([\s\S])/g, '$1'));
  }
  const point = value => [...value].map(letter => letter.charCodeAt(0) - 97);
  const setup = ['AB', 'AW'].flatMap((property, i) =>
    (nodes[0][property] || []).map(value => [...point(value), i + 1]));
  const moves = nodes.flatMap(node => ['B', 'W'].flatMap((property, i) =>
    (node[property] || []).map(value => ({x: point(value)[0], y: point(value)[1], color: i + 1}))));
  return {setup, moves};
}
const sortSetup = setup => setup.map(stone => stone.join(',')).sort();
function signature(lesson) {
  // Translation, axis swaps and reflection cannot manufacture a new lesson.
  const variants = [];
  for (const swap of [false, true]) for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const point = (x, y) => swap ? [sx * y, sy * x] : [sx * x, sy * y];
    const all = [...lesson.setup, ...lesson.moves.map(m => [m.x, m.y, m.color])];
    const transformed = all.map(([x,y,c]) => [...point(x,y), c]);
    const minX = Math.min(...transformed.map(p => p[0]));
    const minY = Math.min(...transformed.map(p => p[1]));
    const normalized = transformed.map(([x,y,c]) => [x-minX,y-minY,c]);
    variants.push(JSON.stringify([sortSetup(normalized.slice(0,lesson.setup.length)), normalized.slice(lesson.setup.length)]));
  }
  return variants.sort()[0];
}

test(`expanded corner curriculum exports ${target} evidenced playable studies`, async () => {
  let expanded;
  try { expanded = await import(moduleUrl); }
  catch (error) { assert.fail(`Missing expanded curriculum module: ${error.message}`); }
  const {extraJoseki, extraSources} = expanded;
  assert.equal(extraJoseki.length, target);
  const ledger = JSON.parse(await readFile(new URL('../references/joseki-evidence.json', import.meta.url), 'utf8'));
  assert.equal(ledger.lessons.length, target);
  const sources = new Set(extraSources.map(source => source.url));
  const ids = new Set();
  const signatures = new Set();
  const families = new Set();
  for (const lesson of extraJoseki) {
    assert.match(lesson.id, /^joseki-/);
    assert.ok(!ids.has(lesson.id)); ids.add(lesson.id);
    for (const field of ['title','kicker','description','principle','when','warning','summary','section']) {
      assert.ok(typeof lesson[field] === 'string' && lesson[field].length > 4, `${lesson.id}: ${field}`);
    }
    assert.equal(lesson.size, 19);
    assert.ok(sources.has(lesson.source), `${lesson.id}: registered source`);
    assert.ok(lesson.moves.length >= 3, `${lesson.id}: playable branch, not single-move vocabulary`);
    const shape = signature(lesson);
    assert.ok(!signatures.has(shape), `${lesson.id}: geometric duplicate`); signatures.add(shape);
    let game = createGame(19, lesson.setup, lesson.turn);
    for (const [x,y,c] of lesson.setup) {
      assert.ok(x >= 0 && x <= 9 && y >= 0 && y <= 9, `${lesson.id}: crop setup`);
      assert.ok(groupAt(game.board,19,y*19+x).liberties.length > 0, `${lesson.id}: live setup`);
      assert.ok(c === 1 || c === 2);
    }
    for (const move of lesson.moves) {
      assert.ok(move.x >= 0 && move.x <= 9 && move.y >= 0 && move.y <= 9, `${lesson.id}: crop move`);
      assert.equal(move.color, game.toPlay, `${lesson.id}: alternation`);
      assert.ok(move.note.length >= 12, `${lesson.id}: explanatory note`);
      const result = play(game, move.x, move.y);
      assert.ok(result.ok, `${lesson.id}: ${JSON.stringify(move)} ${result.reason}`);
      game = result.game;
    }
    assert.ok(lesson.quiz.choices.length >= 3);
    assert.ok(lesson.quiz.correct >= 0 && lesson.quiz.correct < lesson.quiz.choices.length);
    assert.ok(lesson.quiz.explanation.length > 12);
    const evidence = ledger.lessons.find(record => record.id === lesson.id);
    assert.ok(evidence, `${lesson.id}: SGF evidence`);
    assert.equal(evidence.url, lesson.source);
    families.add(evidence.family);
    let reconstructedSetup;
    let reconstructedMoves = [];
    for (const fragment of evidence.fragments) {
      assert.match(fragment.diagramSGFurl, /^https:\/\/senseis\.xmp\.net\/diagrams\/.*\.sgf$/);
      assert.equal(fragment.branchPath, 'main');
      const parsed = parseDiagram(fragment.downloadedSGF);
      if (!reconstructedSetup) reconstructedSetup = parsed.setup;
      else {
        let prior = createGame(19, reconstructedSetup, reconstructedMoves[0].color);
        for (const move of reconstructedMoves) {
          assert.equal(move.color, prior.toPlay);
          const next = play(prior, move.x, move.y); assert.ok(next.ok); prior = next.game;
        }
        const actual = prior.board.flatMap((c,i) => c ? [[i%19,Math.floor(i/19),c]] : []);
        assert.deepEqual(sortSetup(parsed.setup), sortSetup(actual), `${lesson.id}: diagram continuation exact position`);
      }
      reconstructedMoves.push(...parsed.moves.slice(fragment.moveStart, fragment.moveEnd));
    }
    assert.deepEqual(sortSetup(lesson.setup), sortSetup(reconstructedSetup), `${lesson.id}: SGF setup match`);
    assert.deepEqual(lesson.moves.map(({x,y,color}) => ({x,y,color})), reconstructedMoves, `${lesson.id}: SGF chronological match`);
  }
  if (target === 15) {
    assert.ok(families.has('3-3') && families.has('3-4') && families.has('4-4'));
    assert.ok(extraJoseki.filter(lesson => lesson.moves.length >= 6).length >= 8);
    const {joseki} = await import('../content.js');
    const addedIds = new Set(extraJoseki.map(l=>l.id));
    const old = new Set(joseki.filter(l=>!addedIds.has(l.id)).map(signature));
    for (const lesson of extraJoseki) assert.ok(!old.has(signature(lesson)), `${lesson.id}: duplicates existing study`);
  }
});
