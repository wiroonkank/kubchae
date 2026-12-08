import {mkdir,readFile,writeFile} from 'node:fs/promises';
await mkdir(new URL('../generated/',import.meta.url),{recursive:true});
const assets={};for(const file of ['index.html','app.js','image-import.js','style.css'])assets['/'+file]=await readFile(new URL('../public/'+file,import.meta.url),'utf8');
assets['/domain.mjs']=await readFile(new URL('../src/domain.mjs',import.meta.url),'utf8');
await writeFile(new URL('../generated/assets.mjs',import.meta.url),'export default '+JSON.stringify(assets)+';\n');
console.log('Built kitchen app assets.');
