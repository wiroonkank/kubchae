import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import worker from '../src/worker.mjs';
import {ingredients} from '../src/data.mjs';

async function setup(local=true){
 const db=new DatabaseSync(':memory:');db.exec(await readFile(new URL('../schema.sql',import.meta.url),'utf8'));
 for(const i of ingredients)db.prepare('INSERT INTO ingredients VALUES (?,?)').run(i.id,JSON.stringify(i));
 const wrap=(sql,params=[])=>({bind(...values){return wrap(sql,values);},async all(){return {results:db.prepare(sql).all(...params)};},async first(){return db.prepare(sql).get(...params)||null;},async run(){return db.prepare(sql).run(...params);}});
 const env={LOCAL_DEV:local,ADMIN_PASSWORD:'test-only-password',SESSION_SECRET:'test-only-session-secret',DB:{prepare:wrap}};
 async function call(path,method='GET',body,headers={}){return worker.fetch(new Request('https://kitchen.test'+path,{method,headers:{'Content-Type':'application/json',...(method!=='GET'?{Origin:'https://kitchen.test'}:{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})}),env);}
 return {db,env,call};
}
test('public shell works while production API requires login',async()=>{
 const {call}=await setup(false);assert.equal((await call('/')).status,200);assert.equal((await call('/api/state')).status,401);assert.equal((await call('/domain.mjs')).headers.get('content-type'),'text/javascript; charset=utf-8');
});
test('session authentication and cross-origin writes',async()=>{
 const {call}=await setup(false);const logged=await call('/api/login','POST',{password:'test-only-password'});assert.equal(logged.status,200);const cookie=logged.headers.get('set-cookie').split(';')[0];
 assert.equal((await call('/api/state','GET',undefined,{Cookie:cookie})).status,200);
 assert.equal((await call('/api/state','GET',undefined,{Cookie:cookie+'tamper'})).status,401);
 assert.equal((await call('/api/ingredients','POST',ingredients[0],{Origin:'https://evil.test',Cookie:cookie})).status,403);
});
test('login rate limit is backed by database',async()=>{
 const {call}=await setup(false);for(let i=0;i<8;i++)assert.equal((await call('/api/login','POST',{password:'wrong'})).status,401);assert.equal((await call('/api/login','POST',{password:'wrong'})).status,429);
});
test('recipe to production plan to shopping, with stable snapshots',async()=>{
 const {call}=await setup();const stock={...ingredients[0],stock:1000};assert.equal((await call('/api/ingredients','POST',stock)).status,200);
 const ideas=await (await call('/api/suggest','POST',{mainId:'chicken',mode:'starter'})).json();assert.equal(ideas.recipes.length,3);
 const draft={...ideas.recipes[0],reviewed:false};let saved=await (await call('/api/recipes','POST',draft)).json();
 assert.equal((await call('/api/plans','POST',{day:'2026-12-04',boxes:100,recipeId:saved.id})).status,400);
 saved=await (await call('/api/recipes','POST',{...saved,reviewed:true})).json();assert.equal(saved.reviewed,true);
 const response=await call('/api/plans','POST',{day:'2026-12-04',boxes:100,recipeId:saved.id});assert.equal(response.status,200);const plan=await response.json();
 const result=await (await call('/api/shopping?from=2026-12-04&to=2026-12-10')).json();assert.equal(result.boxes,100);assert.ok(result.rows.find(x=>x.ingredientId==='chicken').shortage>0);
 await call('/api/recipes','POST',{...saved,name:'สูตรปรับชื่อ'});
 const state=await (await call('/api/state')).json();assert.equal(state.plans[0].recipe.name,draft.name);assert.equal(state.plans[0].recipe.version,2);
 await call('/api/plans/'+plan.id,'DELETE');assert.equal((await (await call('/api/shopping?from=2026-12-04&to=2026-12-10')).json()).boxes,0);
});
test('AI is explicitly unavailable instead of returning fake AI suggestions locally',async()=>{const {call}=await setup();assert.equal((await call('/api/suggest','POST',{mainId:'chicken',mode:'ai'})).status,503);});
test('AI output uses catalog nutrients and normalizes protein and rice',async()=>{
 const {call,env}=await setup();env.AI={run:async()=>({response:JSON.stringify({recipes:[{name:'ไก่นึ่ง',mainId:'chicken',steps:'นึ่งและเสิร์ฟ',items:[{ingredientId:'chicken',rawGrams:1},{ingredientId:'rice',rawGrams:200},{ingredientId:'broccoli',rawGrams:40}],kcal:1}]})})};
 const response=await call('/api/suggest','POST',{mainId:'chicken',mode:'ai'});assert.equal(response.status,200);const result=await response.json();assert.equal(result.source,'ai');assert.equal(result.recipes[0].evaluation.riceCooked,120);assert.ok(result.recipes[0].evaluation.mainProtein>=30);assert.ok(result.recipes[0].evaluation.kcal>1);
});
test('invalid generated ingredients are rejected',async()=>{
 const {call,env}=await setup();env.AI={run:async()=>({response:JSON.stringify({recipes:[{name:'bad',steps:'bad',items:[{ingredientId:'invented',rawGrams:5}]}]})})};assert.equal((await call('/api/suggest','POST',{mainId:'chicken',mode:'ai'})).status,502);
});
test('invalid boxes and dates do not create production plans',async()=>{
 const {call}=await setup();for(const boxes of [0,-1,1.5,'bad'])assert.equal((await call('/api/plans','POST',{boxes,day:'2026-12-04',recipeId:'none'})).status,400);
 assert.equal((await call('/api/shopping?from=2026-12-10&to=2026-12-04')).status,400);
});
test('image recipe endpoints preserve source when saving a draft',async()=>{
 const {call}=await setup();const sourceText='ยำอกไก่\nวัตถุดิบ: อกไก่ต้มสุก 150 กรัม, หอมแดง 10 กรัม, น้ำปลา 1 ช้อนโต๊ะ\nวิธีทำ: ผสมให้เข้ากัน';
 const parsed=await (await call('/api/import/parse','POST',{sourceText})).json();assert.equal(parsed.mainId,'chicken');
 const response=await call('/api/import/adapt','POST',parsed);assert.equal(response.status,200);const adapted=await response.json();
 const saved=await (await call('/api/recipes','POST',adapted)).json();assert.equal(saved.origin,'image');assert.equal(saved.reviewed,false);assert.equal(saved.importSource.text,sourceText);
});
test('image uploads require authentication, valid PNG and bounded dimensions',async()=>{
 const {env}=await setup();let called=false;env.RECIPE_OCR=async()=>{called=true;return {text:'สูตรทดสอบ',confidence:90,source:'local-ocr'};};
 const bytes=Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,10,0,0,0,10]);
 const request=payload=>new Request('https://kitchen.test/api/import/image',{method:'POST',headers:{Origin:'https://kitchen.test','Content-Type':'image/png'},body:payload});
 const result=await worker.fetch(request(bytes),env);assert.equal(result.status,200);assert.ok(called);assert.equal((await result.json()).text,'สูตรทดสอบ');
 assert.equal((await worker.fetch(request(new Uint8Array(24)),env)).status,400);
 const huge=bytes.slice();new DataView(huge.buffer).setUint32(16,5000);assert.equal((await worker.fetch(request(huge),env)).status,400);
 env.LOCAL_DEV=false;assert.equal((await worker.fetch(request(bytes),env)).status,401);
});
