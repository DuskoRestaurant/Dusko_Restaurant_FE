import {readdir,readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const violations=[];
let files=0;
async function check(directory) {
  for(const item of await readdir(path.join(root,directory),{withFileTypes:true})) {
    const relative=path.join(directory,item.name);
    if(item.isDirectory()){await check(relative);continue;}
    if(!item.name.endsWith('.css')||['tokens.css','font.css'].includes(item.name))continue;
    files++;
    const text=await readFile(path.join(root,relative),'utf8');
    const css=text.replace(/\/\*[\s\S]*?\*\//g,'');
    if(relative.split(path.sep).join('/')!=='src/style.css' && /[^{}]*\.sidebar\b[^{}]*\{/.test(css)) {
      violations.push(relative+': shared sidebar layout belongs to src/style.css, not a feature stylesheet');
    }
    for(const match of css.matchAll(/(?<![-\w])font-size\s*:\s*\d+(?:\.\d+)?px/g)) {
      violations.push(relative+': '+match[0]+' — use a semantic token from tokens.css');
    }
  }
}
for(const directory of ['src','staff-app/src','customer-web/src'])await check(directory);
if(violations.length){console.error(violations.join('\n'));process.exitCode=1;}
else console.log('PASS: '+files+' stylesheets use shared typography tokens.');
