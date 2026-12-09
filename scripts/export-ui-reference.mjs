import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const output=path.resolve(root,process.argv[2]||'../output/ui-scale/Bo_kich_thuoc_Dusko.html');
let html=await readFile(path.join(root,'tools/ui-reference.html'),'utf8');
const fontRoot=path.join(root,'node_modules/@fontsource-variable/inter');
let font=await readFile(path.join(fontRoot,'index.css'),'utf8');
const fontFiles=[...font.matchAll(/url\(["']?([^)"']+\.woff2)["']?\)/g)];
for(const match of fontFiles){
  const data=await readFile(path.join(fontRoot,match[1]));
  font=font.replaceAll(match[0],'url(data:font/woff2;base64,'+data.toString('base64')+')');
}
const styles=await Promise.all(['packages/ui/styles/tokens.css','packages/ui/styles/foundation.css'].map(file=>readFile(path.join(root,file),'utf8')));
html=html.replace('</head>','<style>'+font+'\n'+styles.join('\n')+'</style></head>');
html=html.replace(/^\s*import [^;]+;\s*$/gm,'').replace('<script type="module">','<script>');
await mkdir(path.dirname(output),{recursive:true});
await writeFile(output,html);
console.log(output);
