import {readdir,readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const violations=[];
let files=0;
async function check(directory) {
  for(const item of await readdir(path.join(root,directory),{withFileTypes:true})) {
    const relative=path.join(directory,item.name);
    if(item.isDirectory()){if(!['node_modules','dist','public'].includes(item.name))await check(relative);continue;}
    if(!item.name.endsWith('.css')||['tokens.css','font.css'].includes(item.name))continue;
    files++;
    const text=await readFile(path.join(root,relative),'utf8');
    const css=text.replace(/\/\*[\s\S]*?\*\//g,'');
    if(relative.split(path.sep).join('/')!=='apps/admin/src/style.css' && /[^{}]*\.sidebar\b[^{}]*\{/.test(css)) {
      violations.push(relative+': shared sidebar layout belongs to apps/admin/src/style.css, not a feature stylesheet');
    }
    for(const match of css.matchAll(/(?<![-\w])font-size\s*:\s*\d+(?:\.\d+)?px/g)) {
      violations.push(relative+': '+match[0]+' — use a semantic token from tokens.css');
    }
  }
}
for(const directory of ['apps','packages'])await check(directory);
// Control sizes are a contract with docs/frontend/ui-scale.md.
const tokens=(await readFile(path.join(root,'packages/ui/styles/tokens.css'),'utf8')).replace(/\/\*[\s\S]*?\*\//g,'');
const block=(source,start)=>{const open=source.indexOf('{',source.indexOf(start));return open<0?'':source.slice(open+1,source.indexOf('}',open));};
const declared=(css,name)=>css.split(';').map(part=>part.trim()).find(part=>part.startsWith(name+':'))?.slice(name.length+1).trim();
const desktop=block(tokens,':root');
for(const [name,value] of [['--control-height','36px'],['--control-compact','28px'],['--control-touch','48px'],['--pager-size','32px'],['--table-head-font','var(--fs-body)'],['--table-cell-font','var(--fs-small)']]){
  const found=declared(desktop,name);
  if(found!==value)violations.push(`packages/ui/styles/tokens.css: ${name} must be ${value} (found ${found||'none'})`);
}
const phone=block(tokens.slice(tokens.indexOf('@media (max-width: 760px)')),':root');
for(const name of ['--control-height','--control-compact','--pager-size'])if(declared(phone,name)!=='44px')violations.push(`packages/ui/styles/tokens.css: ${name} must be 44px on phones`);
if(violations.length){console.error(violations.join('\n'));process.exitCode=1;}
else console.log('PASS: '+files+' stylesheets use shared typography tokens; control sizes match the scale contract.');
