// node scripts/import-archive.js [--verify-source]
// Offline rebuild uses the verified cache; a missing cache downloads pinned files.
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {resolve, join} from 'node:path';
import {parseSgf, extractArchive} from '../archive-ingest.js';

const sourceCommit = '48ed049434b573e05dd0978286982b0c5301285f';
const sourceDate = '2022-02-12T19:40:28Z';
const baseUrl = `https://raw.githubusercontent.com/okonomichiyaki/josekle/${sourceCommit}`;
const sourceUrl = `${baseUrl}/sgf/dictionary.sgf`;
const sha256 = 'bb21aa0139b45f42732b3a364d0646b494cf82122efef82c19ab4999fa0c3911';
const sourceBlob = '4984158f08dcd868d8e9886b2e0bbe621bf7c609';
const licenseUrl = `${baseUrl}/LICENSE`;
const licenseSha256 = 'bf92c01b73fdfa3d026f9fb0e4cb331554d4d8c154dbbd6f63deaab8be0c0086';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

async function pinnedCache(path, url, expectedHash, verifySource) {
  let cached;
  try { cached = await readFile(path); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (cached && hash(cached) !== expectedHash) throw new Error(`Snapshot SHA256 mismatch: ${path}; refusing to overwrite cache`);
  if (!cached || verifySource) {
    const response = await fetch(url, {signal: AbortSignal.timeout(60_000)});
    if (!response.ok) throw new Error(`Download failed (${response.status}): ${url}`);
    const downloaded = Buffer.from(await response.arrayBuffer());
    if (hash(downloaded) !== expectedHash) throw new Error(`Downloaded snapshot SHA256 mismatch: ${url}`);
    if (cached && !cached.equals(downloaded)) throw new Error(`Remote snapshot differs from cache: ${path}`);
    if (!cached) { await writeFile(path, downloaded); cached = downloaded; }
  }
  return cached;
}

export async function importArchive({directory = fileURLToPath(new URL('../', import.meta.url)), verifySource = false} = {}) {
  const references = join(directory, 'references');
  await mkdir(references, {recursive: true});
  const sgf = await pinnedCache(join(references, 'josekle-dictionary.sgf'), sourceUrl, sha256, verifySource);
  const license = await pinnedCache(join(references, 'Josekle-LICENSE.txt'), licenseUrl, licenseSha256, verifySource);
  const blob = createHash('sha1').update(`blob ${sgf.length}\0`).update(sgf).digest('hex');
  if (blob !== sourceBlob) throw new Error('Snapshot Git blob mismatch');
  const {records, stats} = extractArchive(parseSgf(sgf.toString('utf8')));
  if (stats.candidateLeaves !== stats.accepted + stats.rejected + stats.deduplicated) throw new Error('Archive counters do not reconcile');
  if (records.length < 1001) throw new Error(`Only ${records.length} clean branches; additional real data required`);
  if (new Set(records.map(record => record.id)).size !== records.length) throw new Error('Archive identifier collision');
  const familyCounts = {};
  const complexityCounts = {};
  const depthCounts = {};
  for (const record of records) {
    familyCounts[record.family] = (familyCounts[record.family] ?? 0) + 1;
    complexityCounts[record.complexity] = (complexityCounts[record.complexity] ?? 0) + 1;
    depthCounts[record.sequence.length] = (depthCounts[record.sequence.length] ?? 0) + 1;
  }
  const meta = {
    schemaVersion: 1, name: 'Josekle / OGS 定式资料分支快照', recordCount: records.length,
    sourceUrl, sourceRepository: 'https://github.com/okonomichiyaki/josekle',
    sourceCommit, sourceDate, sourceBlob, sha256, sourceBytes: sgf.length,
    sourceCommitApi: `https://api.github.com/repos/okonomichiyaki/josekle/commits/${sourceCommit}`,
    scraperUrl: `${baseUrl}/sgf/scrape.rb`,
    license: 'MIT', licenseFile: 'references/Josekle-LICENSE.txt', licenseUrl, licenseSha256,
    licenseText: license.toString('utf8'), boardSize: 19,
    terminal: 'snapshot-leaf', variationType: '资料分支',
    sourceCategories: ['GOOD', 'IDEAL'],
    duplicatePolicy: 'Chronological colored move sequences modulo the eight 19×19 board symmetries; first original path retained, no transformed records added.',
    complexityPolicy: '短变化 ≤10手；中等变化 11–20手；长变化 ≥21手（长度分类，不是难度评级）。',
    limitations: [
      '2022 年 Josekle 批量缓存的 OGS GOOD / IDEAL 分支；源抓取器排除了 variation_label="_"。不是实时 OGS 或现代定式全集。',
      '每条记录是快照中的一条完整根到叶路径。叶子可能是中间局面或抓取深度截断，不等于 OGS 的 Joseki: Done 标签，不宣称全部为完整定式。',
      '快照只保留落子和数字 OGS 节点 ID，没有分类标签、完成标签或专业评注；只用源抓取器的筛选规则说明来源，未复制 OGS 评论。',
      '源文件未声明 SZ，按 SGF 默认 19 路解释。完整原始坐标保留，不裁切或镜像扩充；pass / ot 哨兵 / 越界所在整条路径剔除。',
      '所有保留路径通过本应用真实棋规（提子、禁自杀、简单劫）校验。此校验保证合法落子，不评价局部双方最优、定式平衡或当前流行程度。',
      'sourceDate 是 SGF 最后提交时间，不是可证实的 OGS 抓取时间；节点链接按历史 ID 生成，不保证 OGS 页面长期不变。',
    ],
    stats, familyCounts, complexityCounts, depthCounts,
    captureBranches: records.filter(record => record.captureCount > 0).length,
    minAcceptedDepth: Math.min(...records.map(record => record.sequence.length)),
    maxAcceptedDepth: Math.max(...records.map(record => record.sequence.length)),
  };
  const module = `// Generated by scripts/import-archive.js from a pinned MIT-licensed snapshot.\nexport const archiveMeta = ${JSON.stringify(meta, null, 2)};\nexport const archiveRecords = [\n${records.map(record => JSON.stringify(record)).join(',\n')}\n];\n`;
  if (Buffer.byteLength(module) >= 3_000_000) throw new Error('Archive exceeds the 3 MB budget');
  await writeFile(join(directory, 'joseki-archive.js'), module);
  await writeFile(join(references, 'archive-metadata.json'), `${JSON.stringify(meta, null, 2)}\n`);
  return meta;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  if (args.some(arg => arg !== '--verify-source')) throw new Error('Usage: node scripts/import-archive.js [--verify-source]');
  const meta = await importArchive({verifySource: args.includes('--verify-source')});
  console.log(JSON.stringify({recordCount: meta.recordCount, sha256: meta.sha256, sourceCommit: meta.sourceCommit, ...meta.stats, familyCounts: meta.familyCounts}));
}
