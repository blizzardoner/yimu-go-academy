import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, mkdtemp, mkdir, copyFile, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {createGame, play} from '../core.js';
import {parseSgf, extractArchive} from '../archive-ingest.js';

test('SGF preserves chronology, variations and escaped property values', () => {
  const root = parseSgf('(;SZ[19]C[hello\\] world\\\nline]AB[aa][bb];B[pd]C[1](;W[dd]C[2])(;W[pp]C[3];B[dp]C[4]))');
  assert.deepEqual(root.properties.AB, ['aa', 'bb']);
  assert.deepEqual(root.properties.C, ['hello] worldline']);
  assert.deepEqual(root.children[0].properties.B, ['pd']);
  assert.deepEqual(root.children[0].children.map(n => n.properties.C[0]), ['2', '3']);
  assert.deepEqual(root.children[0].children[1].children[0].properties.B, ['dp']);
  for (const text of ['(;B[aa]', '(;B[aa])garbage', '(;B[aa])(;B[bb])', '(B[aa])', '(;B[aa];[bad])']) {
    assert.throws(() => parseSgf(text), SyntaxError);
  }
});

test('leaf records preserve full chronology and OGS provenance, not prefixes', () => {
  const {records, stats} = extractArchive(parseSgf('(;SZ[19];B[pd]C[1](;W[nc]C[2])(;W[qc]C[3];B[qd]C[4]))'));
  assert.equal(records.length, 2);
  assert.deepEqual(records[1].sequence, [[15, 3, 1], [16, 2, 2], [16, 3, 1]]);
  assert.deepEqual(records[1].nodeIds, [1, 3, 4]);
  assert.equal(records[1].finalNodeId, 4);
  assert.equal(records[1].source, 'https://online-go.com/joseki/4');
  assert.equal(records[1].family, '星位');
  assert.equal(records[1].terminal, 'snapshot-leaf');
  assert.equal(records[1].variationType, '资料分支');
  assert.equal(records[1].complexity, '短变化');
  assert.equal(records[1].captureCount, 0);
  assert.match(records[1].id, /^archive-4/);
  assert.match(records[1].title, /^星位 · .*Q16.*R17.*R16/);
  assert.equal(new Set(records.map(r => r.title)).size, 2);
  assert.equal(stats.candidateLeaves, 2);
  assert.equal(stats.accepted, 2);
  assert.equal(stats.nodeCount, 5);
  assert.equal(stats.maxDepth, 3);
});

test('a rejected move poisons every descendant leaf without stitching or cropping', () => {
  const cases = [
    ['W[ot]C[2]', 'outOfBoard'], ['W[tt]C[2]', 'outOfBoard'],
    ['W[]C[2]', 'pass'], ['W[abc]C[2]', 'malformedPoint'],
    ['W[Aa]C[2]', 'malformedPoint'], ['W[pd]C[2]', 'illegalPlay'],
    ['B[qc]C[2]', 'nonAlternation'], ['W[qc]C[not-id]', 'missingNodeId'],
    ['W[qc]C[2]BM[1]', 'badOrTrick'], ['W[qc]C[2]N[trick]', 'badOrTrick'],
    ['W[qc]C[2]AB[aa]', 'unsupportedSetup'], ['W[qc]C[2]SZ[13]', 'unsupportedBoard'],
    ['W[qc][rd]C[2]', 'malformedMove'], ['W[qc]B[rd]C[2]', 'malformedMove'],
  ];
  for (const [move, reason] of cases) {
    const {records, stats} = extractArchive(parseSgf(`(;B[pd]C[1](;${move}(;B[rd]C[3])(;B[re]C[4]))(;W[aa]C[5]))`));
    assert.equal(records.length, 1, move);
    assert.deepEqual(records[0].sequence, [[15, 3, 1], [0, 0, 2]]);
    assert.equal(stats.candidateLeaves, 3, move);
    assert.equal(stats.accepted, 1, move);
    assert.equal(stats.rejected, 2, move);
    assert.deepEqual(stats.rejectionCounts, {[reason]: 2}, move);
    assert.equal(stats.maxDepth, 3, move);
    assert.equal(stats.deduplicated, 0, move);
  }
  assert.equal(extractArchive(parseSgf('(;B[pd]C[1];B[qc]C[2])')).records.length, 0);
  assert.equal(extractArchive(parseSgf('(;W[pd]C[1])')).records.length, 0);
  assert.equal(extractArchive(parseSgf('(;C[root])')).stats.rejectionCounts.emptySequence, 1);
});

test('legal capturing branches carry actual core prisoner counts', () => {
  const {records} = extractArchive(parseSgf('(;B[ba]C[1];W[aa]C[2];B[ab]C[3])'));
  assert.equal(records.length, 1);
  assert.equal(records[0].captureCount, 1);
  assert.deepEqual(records[0].sequence, [[1, 0, 1], [0, 0, 2], [0, 1, 1]]);
});

const symmetries = [
  (x, y) => [x, y], (x, y) => [18 - y, x],
  (x, y) => [18 - x, 18 - y], (x, y) => [y, 18 - x],
  (x, y) => [18 - x, y], (x, y) => [x, 18 - y],
  (x, y) => [y, x], (x, y) => [18 - y, 18 - x],
];
function sgfPath(sequence, firstId = 1) {
  return `(${sequence.map(([x, y, color], i) => `;${color === 1 ? 'B' : 'W'}[${String.fromCharCode(97 + x, 97 + y)}]C[${firstId + i}]`).join('')})`;
}
function geometricKey(sequence) {
  return symmetries.map(transform => JSON.stringify(sequence.map(([x, y, c]) => [...transform(x, y), c]))).sort()[0];
}

test('symmetry and duplicate paths do not inflate counts; chronology and originals survive', () => {
  const sequence = [[16, 3, 1], [15, 2, 2], [13, 4, 1]];
  const variations = symmetries.map((f, i) => sgfPath(sequence.map(([x, y, c]) => [...f(x, y), c]), 10 * i + 1));
  variations.push(sgfPath(sequence, 101));
  // Same final stones, different chronological choices are real distinct branches.
  const reordered = [sequence[2], sequence[1], sequence[0]];
  variations.push(sgfPath(reordered, 201));
  const result = extractArchive(parseSgf(`(;${variations.join('')})`));
  assert.equal(result.records.length, 2);
  assert.equal(result.stats.candidateLeaves, 10);
  assert.equal(result.stats.deduplicated, 8);
  assert.equal(result.stats.rejected, 0);
  assert.deepEqual(result.records[0].sequence, sequence);
  assert.deepEqual(result.records[1].sequence, reordered);
  assert.notEqual(geometricKey(sequence), geometricKey(reordered));
});

test('IDs and branch-identifying titles remain distinct and stable with reused OGS IDs', () => {
  const a = sgfPath([[15, 3, 1], [14, 2, 2]], 1);
  const b = sgfPath([[15, 3, 1], [16, 2, 2]], 1);
  const first = extractArchive(parseSgf(`(;${a}${b})`)).records;
  const reversed = extractArchive(parseSgf(`(;${b}${a})`)).records;
  assert.equal(new Set(first.map(r => r.id)).size, 2);
  assert.equal(new Set(first.map(r => r.title)).size, 2);
  assert.deepEqual(first.map(r => r.id), reversed.map(r => r.id).reverse());
});

test('pinned cache importer writes reproducible archive and refuses mutated source', async () => {
  const {importArchive} = await import('../scripts/import-archive.js');
  const directory = await mkdtemp(join(process.env.TMPDIR || 'D:/hermes/cache/scratch', 'go-archive-'));
  try {
    await mkdir(join(directory, 'references'));
    await copyFile(new URL('../references/josekle-dictionary.sgf', import.meta.url), join(directory, 'references/josekle-dictionary.sgf'));
    await copyFile(new URL('../references/Josekle-LICENSE.txt', import.meta.url), join(directory, 'references/Josekle-LICENSE.txt'));
    const meta = await importArchive({directory});
    const text = await readFile(join(directory, 'joseki-archive.js'), 'utf8');
    const artifact = await import(pathToFileURL(join(directory, 'joseki-archive.js')));
    assert.ok(artifact.archiveRecords.length > 1000);
    assert.deepEqual(artifact.archiveMeta, meta);
    assert.equal(meta.stats.accepted, artifact.archiveRecords.length);
    assert.equal(meta.stats.candidateLeaves, meta.stats.accepted + meta.stats.rejected + meta.stats.deduplicated);
    assert.equal(meta.sourceCommit, '48ed049434b573e05dd0978286982b0c5301285f');
    assert.equal(meta.sourceDate, '2022-02-12T19:40:28Z');
    assert.equal(meta.sha256, createHash('sha256').update(await readFile(join(directory, 'references/josekle-dictionary.sgf'))).digest('hex'));
    assert.match(meta.sourceUrl, /48ed049434b573e05dd0978286982b0c5301285f\/sgf\/dictionary.sgf$/);
    assert.equal(meta.license, 'MIT');
    assert.match(meta.licenseText, /Copyright \(c\) 2022 Michiaki Yamada and contributors/);
    assert.deepEqual(JSON.parse(await readFile(join(directory, 'references/archive-metadata.json'), 'utf8')), meta);
    assert.ok(Buffer.byteLength(text) < 3_000_000);
    await importArchive({directory});
    assert.equal(await readFile(join(directory, 'joseki-archive.js'), 'utf8'), text);
    await writeFile(join(directory, 'references/josekle-dictionary.sgf'), '(;B[aa]C[1])');
    await assert.rejects(importArchive({directory}), /hash|SHA|snapshot/i);
    assert.equal(await readFile(join(directory, 'joseki-archive.js'), 'utf8'), text);
    assert.equal(await readFile(join(directory, 'references/josekle-dictionary.sgf'), 'utf8'), '(;B[aa]C[1])');
  } finally { await rm(directory, {recursive: true, force: true}); }
});

test('SGF empty nodes are legal and keep variation ancestry', () => {
  assert.deepEqual(parseSgf('(; )'), {properties: {}, children: []});
  const root = parseSgf('(; ;B[pd]C[1]; (;W[qc]C[2]))');
  assert.deepEqual(root.children[0].children[0].properties, {});
  assert.deepEqual(extractArchive(root).records[0].sequence, [[15, 3, 1], [16, 2, 2]]);
});

test('every shipped branch replays legally and matches an unmodified chronological source leaf', async () => {
  const {archiveRecords: records, archiveMeta: meta} = await import('../joseki-archive.js');
  const root = parseSgf(await readFile(new URL('../references/josekle-dictionary.sgf', import.meta.url), 'utf8'));
  const sourceLeaves = new Map();
  let nodeCount = 0;
  let leaves = 0;
  let maxDepth = 0;
  function visit(node, sequence, nodeIds) {
    nodeCount++;
    const p = node.properties;
    if (p.B || p.W) {
      const point = (p.B ?? p.W)[0];
      sequence = [...sequence, [point.charCodeAt(0) - 97, point.charCodeAt(1) - 97, p.B ? 1 : 2]];
      nodeIds = [...nodeIds, Number(p.C[0])];
    }
    maxDepth = Math.max(maxDepth, sequence.length);
    if (!node.children.length) {
      leaves++;
      sourceLeaves.set(JSON.stringify({sequence, nodeIds}), nodeIds.at(-1));
    }
    for (const child of node.children) visit(child, sequence, nodeIds);
  }
  visit(root, [], []);
  assert.ok(records.length >= 1001);
  assert.equal(meta.recordCount, records.length);
  assert.equal(meta.stats.nodeCount, nodeCount);
  assert.equal(meta.stats.candidateLeaves, leaves);
  assert.equal(meta.stats.maxDepth, maxDepth);
  assert.equal(leaves, records.length + meta.stats.rejected + meta.stats.deduplicated);
  assert.equal(Object.values(meta.stats.rejectionCounts).reduce((a, b) => a + b, 0), meta.stats.rejected);
  const ids = new Set();
  const titles = new Set();
  const geometry = new Set();
  let capturing = 0;
  for (const record of records) {
    const sourceKey = JSON.stringify({sequence: record.sequence, nodeIds: record.nodeIds});
    assert.ok(sourceLeaves.has(sourceKey), record.id);
    assert.equal(record.finalNodeId, sourceLeaves.get(sourceKey));
    assert.equal(record.source, `https://online-go.com/joseki/${record.finalNodeId}`);
    assert.equal(record.nodeIds.length, record.sequence.length);
    assert.equal(record.terminal, 'snapshot-leaf');
    assert.equal(record.variationType, '资料分支');
    assert.ok(['星位', '小目', '三三', '高目', '目外', '其他'].includes(record.family));
    assert.ok(['短变化', '中等变化', '长变化'].includes(record.complexity));
    assert.ok(!ids.has(record.id)); ids.add(record.id);
    assert.ok(!titles.has(record.title)); titles.add(record.title);
    const key = geometricKey(record.sequence);
    assert.ok(!geometry.has(key), record.id); geometry.add(key);
    let game = createGame(19);
    for (const [x, y, color] of record.sequence) {
      assert.equal(game.toPlay, color, record.id);
      const result = play(game, x, y);
      assert.ok(result.ok, `${record.id}: ${result.reason}`);
      game = result.game;
    }
    assert.equal(record.captureCount, game.captures[1] + game.captures[2]);
    if (record.captureCount) capturing++;
  }
  assert.equal(meta.captureBranches, capturing);
  assert.deepEqual(extractArchive(root).records, records);
});
