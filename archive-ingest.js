import {coordinate, createGame, play} from './core.js';

// Browser-safe SGF tree reader; original coordinates and move order are retained.
export function parseSgf(text) {
  let pos = 0;
  const fail = () => { throw new SyntaxError(`Invalid SGF at ${pos}`); };
  const space = () => { while (/\s/.test(text[pos] ?? '') && pos < text.length) pos++; };
  function value() {
    pos++;
    let result = '';
    while (pos < text.length) {
      const ch = text[pos++];
      if (ch === ']') return result;
      if (ch !== '\\') { result += ch; continue; }
      if (pos >= text.length) fail();
      const escaped = text[pos++];
      if (escaped === '\r' || escaped === '\n') {
        if (text[pos] === (escaped === '\r' ? '\n' : '\r')) pos++;
      } else result += escaped;
    }
    fail();
  }
  function tree() {
    space();
    if (text[pos++] !== '(') fail();
    let root = null;
    let tail = null;
    space();
    while (text[pos] === ';') {
      pos++;
      const node = {properties: {}, children: []};
      space();
      while (/[A-Z]/.test(text[pos] ?? '') && pos < text.length) {
        let key = '';
        while (/[A-Z]/.test(text[pos] ?? '') && pos < text.length) key += text[pos++];
        if (Object.hasOwn(node.properties, key)) fail();
        space();
        const values = [];
        while (text[pos] === '[') { values.push(value()); space(); }
        if (!values.length) fail();
        node.properties[key] = values;
      }
      if (tail) tail.children.push(node); else root = node;
      tail = node;
    }
    if (!root) fail();
    while (text[pos] === '(') { tail.children.push(tree()); space(); }
    if (text[pos++] !== ')') fail();
    return root;
  }
  const root = tree();
  space();
  if (pos !== text.length) fail();
  return root;
}

function familyOf([x, y]) {
  const near = [Math.min(x, 18 - x) + 1, Math.min(y, 18 - y) + 1].sort((a, b) => a - b).join('-');
  return {'4-4': '星位', '3-4': '小目', '3-3': '三三', '4-5': '高目', '3-5': '目外'}[near] ?? '其他';
}

// Canonical keys are ONLY for duplicate detection: records keep the source geometry.
function geometryKey(sequence) {
  const variants = [];
  for (let reflected = 0; reflected < 2; reflected++) {
    for (let rotations = 0; rotations < 4; rotations++) {
      variants.push(JSON.stringify(sequence.map(([x, y, color]) => {
        if (reflected) x = 18 - x;
        for (let step = 0; step < rotations; step++) [x, y] = [18 - y, x];
        return [x, y, color];
      })));
    }
  }
  return variants.sort()[0];
}

function sequenceId(sequence) {
  let hash = 0xcbf29ce484222325n;
  for (const ch of JSON.stringify(sequence)) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(ch.charCodeAt(0))) * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, '0');
}

export function extractArchive(root) {
  const records = [];
  const seen = new Set();
  const stats = {nodeCount: 0, candidateLeaves: 0, accepted: 0, rejected: 0, deduplicated: 0,
    rejectionCounts: {}, maxDepth: 0};
  function visit(node, sequence, nodeIds, game, rejection, depth) {
    stats.nodeCount++;
    const p = node.properties;
    const color = p.B ? 1 : p.W ? 2 : 0;
    if (color) depth++;
    stats.maxDepth = Math.max(stats.maxDepth, depth);
    if (!rejection) {
      const annotations = [p.C, p.N, p.CATEGORY, p.TAGS].flat().filter(Boolean).join(' ');
      if (p.BM || p.DO || /\b(bad|mistake|trick|doubtful|questionable)\b|恶手|悪手|坏棋|骗着|陷阱/i.test(annotations)) rejection = 'badOrTrick';
      else if (p.SZ && (p.SZ.length !== 1 || p.SZ[0] !== '19')) rejection = 'unsupportedBoard';
      else if (['AB', 'AW', 'AE', 'PL', 'HA'].some(key => p[key])) rejection = 'unsupportedSetup';
      else if (p.GM && (p.GM.length !== 1 || p.GM[0] !== '1')) rejection = 'unsupportedBoard';
      else if (color) {
        const values = p.B ?? p.W;
        const point = values[0];
        if ((p.B && p.W) || values.length !== 1) rejection = 'malformedMove';
        else if (point === '') rejection = 'pass';
        else if (!/^[a-z]{2}$/.test(point)) rejection = 'malformedPoint';
        else if (!/^[a-s]{2}$/.test(point)) rejection = 'outOfBoard';
        else if (color !== game.toPlay) rejection = 'nonAlternation';
        else if (p.C?.length !== 1 || !/^[1-9]\d*$/.test(p.C[0]) || !Number.isSafeInteger(Number(p.C[0]))) rejection = 'missingNodeId';
        else {
          const x = point.charCodeAt(0) - 97;
          const y = point.charCodeAt(1) - 97;
          const result = play(game, x, y);
          if (!result.ok) rejection = 'illegalPlay';
          else {
            game = result.game;
            sequence = [...sequence, [x, y, color]];
            nodeIds = [...nodeIds, Number(p.C[0])];
          }
        }
      }
    }
    if (node.children.length) {
      for (const child of node.children) visit(child, sequence, nodeIds, game, rejection, depth);
      return;
    }
    stats.candidateLeaves++;
    if (!sequence.length && !rejection) rejection = 'emptySequence';
    if (rejection) {
      stats.rejected++;
      stats.rejectionCounts[rejection] = (stats.rejectionCounts[rejection] ?? 0) + 1;
      return;
    }
    const key = geometryKey(sequence);
    if (seen.has(key)) { stats.deduplicated++; return; }
    seen.add(key);
    const finalNodeId = nodeIds.at(-1);
    const family = familyOf(sequence[0]);
    records.push({id: `archive-${finalNodeId}-${sequenceId(sequence)}`, family,
      title: `${family} · ${sequence.map(([x, y, c]) => `${c === 1 ? '黑' : '白'}${coordinate(19, x, y)}`).join('→')}`,
      sequence, nodeIds, finalNodeId, source: `https://online-go.com/joseki/${finalNodeId}`,
      complexity: sequence.length <= 10 ? '短变化' : sequence.length <= 20 ? '中等变化' : '长变化',
      terminal: 'snapshot-leaf', variationType: '资料分支', captureCount: game.captures[1] + game.captures[2]});
    stats.accepted++;
  }
  visit(root, [], [], createGame(19), null, 0);
  return {records, stats};
}
