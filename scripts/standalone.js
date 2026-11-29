import {readFile,writeFile} from 'node:fs/promises';
const style=await readFile('styles.css','utf8');
const modules=await Promise.all(['core.js','curriculum.js','tactics.js','life.js','strategy.js','joseki-expanded.js','joseki-archive.js','archive-learning.js','archive-ui.js','content.js','learning.js','app.js'].map(async name=>{
 const text=await readFile(name,'utf8');
 return name==='learning.js'?text.replace('export function canComplete','export function checkComplete'):text;
}));
const code=modules.map(text=>text.replace(/^import .*;\r?\n/gm,'').replace(/^export /gm,'').replace(/^if\('serviceWorker'.*$/gm,'')).join('\n');
let html=await readFile('index.html','utf8');
html=html.replace(/<link rel="manifest"[^>]*>/,'').replace(/<link rel="(?:apple-touch-icon|icon)"[^>]*>/g,'');
html=html.replace('<link rel="stylesheet" href="./styles.css">',`<style>${style}</style>`).replace('<script type="module" src="./app.js"></script>',`<script>(()=>{${code.replaceAll('</script','<\\/script')}\n})();</script>`);
await writeFile('一目棋院.html',html);
console.log('Created self-contained 一目棋院.html (no server required)');
