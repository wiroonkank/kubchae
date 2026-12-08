import './build.mjs';
import {DatabaseSync} from 'node:sqlite';
import {mkdir,readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {ingredients} from '../src/data.mjs';
import {recognizeImage} from './ocr.mjs';
const {default:worker}=await import('../src/worker.mjs');

await mkdir(new URL('../.local/',import.meta.url),{recursive:true});
const qa=process.argv.includes('--qa');
const db=new DatabaseSync(new URL(qa?'../.local/qa.sqlite':'../.local/kitchen.sqlite',import.meta.url));
db.exec(await readFile(new URL('../schema.sql',import.meta.url),'utf8'));
const insert=db.prepare('INSERT OR IGNORE INTO ingredients(id,data) VALUES (?,?)');
for(const item of ingredients)insert.run(item.id,JSON.stringify(item));
class Statement{
 constructor(sql,params=[]){this.sql=sql;this.params=params;}
 bind(...params){return new Statement(this.sql,params);}
 async all(){return {results:db.prepare(this.sql).all(...this.params)};}
 async first(){return db.prepare(this.sql).get(...this.params)||null;}
 async run(){return db.prepare(this.sql).run(...this.params);}
}
const env={LOCAL_DEV:true,RECIPE_OCR:recognizeImage,DB:{prepare:sql=>new Statement(sql),async batch(statements){db.exec('BEGIN');try{const result=[];for(const s of statements)result.push(await s.run());db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}}};
const port=Number(process.env.PORT||(qa?8788:8787));
createServer(async(req,res)=>{
 try{
  const chunks=[];let length=0;const limit=req.url==='/api/import/image'?3*1024*1024:100000;for await(const c of req){length+=c.length;if(length>limit){res.writeHead(413,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:'ไฟล์หรือข้อมูลใหญ่เกินกำหนด'}));return;}chunks.push(c);}
  const request=new Request(`http://127.0.0.1:${port}${req.url}`,{method:req.method,headers:req.headers,...(req.method!=='GET'&&req.method!=='HEAD'?{body:Buffer.concat(chunks)}:{})});
  const response=await worker.fetch(request,env);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch(error){console.error(error.message);res.writeHead(500);res.end('Local server error');}
}).listen(port,'127.0.0.1',()=>console.log(`I wish health kitchen: http://127.0.0.1:${port} (local only, AI requires Cloudflare)`));
