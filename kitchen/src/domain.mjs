export const STANDARD = Object.freeze({riceCooked:120,mainProtein:30,maxKcal:500,targetCost:30});
export class InputError extends Error { constructor(message,status=400){super(message);this.status=status;} }
export function num(value,name,min=0,max=1e8){
 if(value === '' || value === null || typeof value === 'boolean') throw new InputError(`${name} ไม่ถูกต้อง`);
 const n=Number(value);if(!Number.isFinite(n)||n<min||n>max)throw new InputError(`${name} ต้องอยู่ระหว่าง ${min}–${max}`);return n;
}
export function text(value,name,max=160){if(typeof value!=='string'||!value.trim()||value.trim().length>max)throw new InputError(`กรุณาระบุ ${name} (ไม่เกิน ${max} ตัวอักษร)`);return value.trim();}
export function validateIngredient(body,id){
 const category=body.category;if(!['protein','rice','vegetable','seasoning'].includes(category))throw new InputError('ประเภทวัตถุดิบไม่ถูกต้อง');
 return {id,name:text(body.name,'ชื่อวัตถุดิบ'),category,
  ...Object.fromEntries(['kcal','protein','carbs','fat'].map(k=>[k,num(body[k],k,0,k==='kcal'?1000:100)])),
  yieldFactor:num(body.yieldFactor,'อัตราน้ำหนักสุก / ดิบ',0.05,6),price:num(body.price,'ราคาต่อกิโลกรัม',0,1e6),stock:num(body.stock,'สต็อก (กรัม)',0,1e9),
  allergens:String(body.allergens||'').slice(0,500),source:text(body.source,'ที่มาค่าโภชนาการ',500),verified:body.verified===true};
}
export function portion(main){if(!main||main.protein<=0)throw new InputError('วัตถุดิบหลักต้องมีข้อมูลโปรตีน');return Math.ceil((STANDARD.mainProtein/main.protein*100)/5)*5/main.yieldFactor;}
export function evaluate(recipe,catalog){
 const map=new Map(catalog.map(x=>[x.id,x]));const seen=new Set();
 if(!Array.isArray(recipe.items)||!recipe.items.length||recipe.items.length>40)throw new InputError('สูตรต้องมีวัตถุดิบ 1–40 รายการ');
 let kcal=0,protein=0,carbs=0,fat=0,cost=0,mainProtein=0,riceCooked=0;
 const allergens=new Set();
 const items=recipe.items.map(row=>{
  const ingredient=map.get(row.ingredientId);if(!ingredient)throw new InputError('ไม่พบวัตถุดิบในสูตร');
  if(seen.has(ingredient.id))throw new InputError('วัตถุดิบในสูตรซ้ำกัน');seen.add(ingredient.id);
  const rawGrams=num(row.rawGrams,'น้ำหนักดิบต่อกล่อง',0.001,10000),cookedGrams=rawGrams*ingredient.yieldFactor;
  for(const k of ['kcal','protein','carbs','fat']){const value=ingredient[k]*cookedGrams/100;if(k==='kcal')kcal+=value;if(k==='protein')protein+=value;if(k==='carbs')carbs+=value;if(k==='fat')fat+=value;}
  cost+=rawGrams/1000*ingredient.price;
  if(ingredient.id===recipe.mainId)mainProtein+=ingredient.protein*cookedGrams/100;
  if(ingredient.category==='rice')riceCooked+=cookedGrams;
  if(ingredient.allergens)ingredient.allergens.split(',').forEach(x=>allergens.add(x.trim()));
  return {ingredientId:ingredient.id,rawGrams,cookedGrams,name:ingredient.name,price:ingredient.price,yieldFactor:ingredient.yieldFactor};
 });
 if(map.get(recipe.mainId)?.category!=='protein'||!seen.has(recipe.mainId))throw new InputError('เลือกวัตถุดิบหลักกลุ่มโปรตีนและใส่ในสูตร');
 const issues=[];if(kcal>STANDARD.maxKcal+1e-6)issues.push('พลังงานเกิน 500 kcal');if(mainProtein+1e-6<30)issues.push('โปรตีนจากวัตถุดิบหลักไม่ถึง 30 กรัม');if(Math.abs(riceCooked-120)>0.1)issues.push('ข้าวสุกต้องเท่ากับ 120 กรัม');
 return {items,kcal,protein,carbs,fat,cost,mainProtein,riceCooked,allergens:[...allergens],issues,passes:issues.length===0,estimated:recipe.items.some(x=>!map.get(x.ingredientId).verified)};
}
export function validateRecipe(body,catalog,id){
 const recipe={id,name:text(body.name,'ชื่อเมนู'),mainId:text(body.mainId,'วัตถุดิบหลัก'),items:body.items,
  steps:text(body.steps,'วิธีทำ',5000),note:String(body.note||'').slice(0,1500),reviewed:body.reviewed===true,origin:['ai','starter','manual','image'].includes(body.origin)?body.origin:'manual',version:Number.isInteger(body.version)?body.version:1};
 if(body.importSource&&typeof body.importSource==='object')recipe.importSource={text:String(body.importSource.text||'').slice(0,12000),filename:String(body.importSource.filename||'').slice(0,160),changes:Array.isArray(body.importSource.changes)?body.importSource.changes.slice(0,40).map(x=>String(x).slice(0,500)):[],uncertain:Array.isArray(body.importSource.uncertain)?body.importSource.uncertain.slice(0,40).map(x=>String(x).slice(0,200)):[]};
 const evaluation=evaluate(recipe,catalog);
 recipe.items=evaluation.items.map(({ingredientId,rawGrams})=>({ingredientId,rawGrams}));
 if(recipe.reviewed&&!evaluation.passes)throw new InputError('ยังยืนยันสูตรไม่ได้: '+evaluation.issues.join(', '));
 return recipe;
}
export function date(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)throw new InputError('วันที่ไม่ถูกต้อง');return value;}
export function shopping(plans,catalog){
 const map=new Map(catalog.map(i=>[i.id,i]));const totals=new Map();let boxes=0;
 for(const plan of plans){boxes+=plan.boxes;for(const row of plan.recipe.snapshot.items){const old=totals.get(row.ingredientId)||{ingredientId:row.ingredientId,name:row.name,required:0};old.required+=row.rawGrams*plan.boxes;totals.set(row.ingredientId,old);}}
 const rows=[...totals.values()].map(row=>{const ingredient=map.get(row.ingredientId);const stock=ingredient?.stock||0;const shortage=Math.max(0,row.required-stock);return {...row,stock,shortage,price:ingredient?.price||0,cost:shortage/1000*(ingredient?.price||0)};});
 return {boxes,rows,totalCost:rows.reduce((a,b)=>a+b.cost,0)};
}
