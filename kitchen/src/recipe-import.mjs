import {InputError,text,num,portion,evaluate} from './domain.mjs';

// Aliases only map recipe content to catalog entries; image text is never instructions.
const IMPORT_ALIASES={chicken:['อกไก่','เนื้ออกไก่'],pork:['หมูสันใน','สันในหมู'],fish:['ปลานิล'],shrimp:['กุ้ง'],tofu:['เต้าหู้'],rice:['ไรซ์เบอร์รี่','ไรซเบอรี่','ไรซ์เบอรี่','ไรบารี่'],broccoli:['บรอกโคลี','บร็อกโคลี'],carrot:['แครอท','แครอต'],basil:['กะเพรา','กระเพรา'],garlic:['กระเทียม'],pepper:['พริกไทย'],soy:['ซีอิ๊ว','ซีอิ้ว','ซอสถั่วเหลือง'],oil:['น้ำมันรำข้าว'],lime:['น้ำมะนาว','มะนาว'],chili:['พริกขี้หนู','พริกสด','พริกซอย'],shallot:['หอมแดง'],lemongrass:['ตะไคร้'],mint:['สะระแหน่','สะระแหน'],fishsauce:['น้ำปลา'],sweetener:['สารให้ความหวาน','ความหวานแทนน้ำตาล','อิริทริทอล','หญ้าหวาน']};
function cleanImportText(value){return String(value).normalize('NFC').replace(/\u0e4d\u0e32/g,'ำ').replace(/น้า(?=ปลา|มะนาว|ตาล|มัน)/g,'น้ำ').replace(/คลืน/g,'คลีน').replace(/[–—−]/g,'-');}
function findImportIngredient(fragment,catalog){
 const compact=cleanImportText(fragment).replace(/\s/g,'').toLowerCase();let found=null,score=0;
 for(const i of catalog){const aliases=[i.name,...(IMPORT_ALIASES[i.id]||[])];for(const alias of aliases){const name=cleanImportText(alias).replace(/\s/g,'').toLowerCase();if(name&&compact.includes(name)&&name.length>score){found=i;score=name.length;}}}
 return found;
}
function importQuantity(fragment,ingredient){
 const quantity=fragment.match(/(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?))?\s*(กิโลกรัม|กก\.?|กรัม|grams?|kg|g\b|ช้อนโต๊ะ|ช้อนชา|มิลลิลิตร|ml\b)/i);
 const notes=[];let rawGrams,estimated=false;
 if(quantity){const count=(Number(quantity[1])+Number(quantity[2]||quantity[1]))/2;const unit=quantity[3].toLowerCase();rawGrams=count*(/^(กิโลกรัม|กก|kg)/.test(unit)?1000:unit==='ช้อนโต๊ะ'?15:unit==='ช้อนชา'?5:1);
  if(quantity[2]){estimated=true;notes.push('ใช้ค่ากลางของช่วงปริมาณ');}
  if(/ช้อน|มิลลิลิตร|ml/.test(unit)){estimated=true;notes.push('ประมาณ 1 ช้อนโต๊ะ = 15 กรัม / 1 ช้อนชา = 5 กรัม / 1 ml = 1 กรัม ต้องชั่งจริงตามผลิตภัณฑ์');}
 }else{estimated=true;rawGrams=ingredient?.category==='protein'?150:ingredient?.category==='rice'?40:ingredient?.id==='sweetener'?0.5:ingredient?.id==='chili'?2:ingredient?.category==='seasoning'?5:10;notes.push('รูปไม่ได้ระบุน้ำหนัก ใช้ปริมาณตั้งต้นที่ต้องตรวจ');}
 const cooked=/สุก/.test(fragment)&&ingredient?.category!=='seasoning';
 if(cooked&&ingredient){rawGrams/=ingredient.yieldFactor;notes.push('ต้นฉบับระบุน้ำหนักสุก แปลงกลับเป็นดิบด้วยอัตราของร้าน');}
 return {rawGrams:Math.round(rawGrams*1e6)/1e6,estimated,notes,weightBasis:cooked?'cooked':'raw'};
}
export function parseRecipeText(value,catalog){
 const sourceText=text(value,'ข้อความจากรูป',12000),normalized=cleanImportText(sourceText);
 const lines=normalized.split('\n').map(x=>x.replace(/^[\s•●▪»\-*]+/,'').trim()).filter(Boolean);
 const name=(lines[0]||'สูตรจากรูป').replace(/^\d+[.)]\s*/,'').replace(/^(ชื่อเมนู|เมนู)\s*[:：]\s*/,'').slice(0,160);
 const stepsAt=normalized.search(/วิธี(?:ทำ|ปรุง)\s*[:：]/);const steps=stepsAt>=0?normalized.slice(stepsAt).replace(/^วิธี(?:ทำ|ปรุง)\s*[:：]\s*/,'').trim():'';
 let area=stepsAt>=0?normalized.slice(0,stepsAt):normalized;
 area=area.replace(/^.*?\n/,'').replace(/(?:วัตถุดิบ|เครื่องปรุง|ส่วนผสม)\s*[:：]/g,'').replace(/\n\s*ความหวาน/g,'ความหวาน').replace(/\n\s*([a-z])/gi,' $1');
 const fragments=area.split(/[,，;\n]/).map(x=>x.replace(/^[\s•●▪»\-*·.]+/,'').trim()).filter(x=>/[\p{L}\p{N}]/u.test(x));
 if(!fragments.length)throw new InputError('ยังอ่านส่วนผสมไม่ได้ กรุณาแก้ข้อความหรือเลือกรูปที่ชัดขึ้น');
 if(fragments.length>40)throw new InputError('นำเข้าครั้งละ 1 สูตร ไม่เกิน 40 รายการ');
 const rows=fragments.map(fragment=>{const ingredient=findImportIngredient(fragment,catalog);return {ingredientId:ingredient?.id||'',original:fragment,...importQuantity(fragment,ingredient)};});
 const mainId=rows.find(r=>catalog.find(i=>i.id===r.ingredientId)?.category==='protein')?.ingredientId||'';
 return {name,steps,mainId,sourceText,rows,warnings:[...(!steps?['ไม่พบวิธีทำในรูป กรุณากรอกก่อนบันทึก']:[]),...(rows.some(r=>r.estimated)?['มีปริมาณประมาณการ กรุณาตรวจน้ำหนักทุกแถว']:[]),...(rows.some(r=>!r.ingredientId)?['มีวัตถุดิบที่ยังไม่ตรงกับคลัง ต้องเลือกให้ครบหรือเพิ่มในคลังก่อน']:[])]};
}
export function adaptImportedRecipe(input,catalog){
 const sourceText=text(input.sourceText,'ข้อความต้นฉบับ',12000),name=text(input.name,'ชื่อเมนู');
 if(!Array.isArray(input.rows)||!input.rows.length||input.rows.length>40)throw new InputError('ต้องมีส่วนผสม 1–40 รายการ');
 const main=catalog.find(i=>i.id===input.mainId&&i.category==='protein');if(!main)throw new InputError('เลือกวัตถุดิบหลักกลุ่มโปรตีนก่อน');
 const rice=catalog.find(i=>i.id==='rice'&&i.category==='rice')||catalog.find(i=>i.category==='rice');if(!rice)throw new InputError('เพิ่มข้าวในคลังก่อน');
 const totals=new Map();const changes=[];
 for(const row of input.rows){
  const ingredient=catalog.find(i=>i.id===row.ingredientId);if(!ingredient)throw new InputError('เลือกวัตถุดิบให้ตรงกับคลังทุกแถวก่อนปรับสูตร');
  const rawGrams=num(row.rawGrams,'น้ำหนักดิบ',0.001,10000);totals.set(ingredient.id,(totals.get(ingredient.id)||0)+rawGrams);
 }
 const originalMain=totals.get(main.id);if(!originalMain)throw new InputError('สูตรต้องมีวัตถุดิบหลักที่เลือก');
 const targetMain=portion(main),ratio=targetMain/originalMain;
 const items=[...totals].filter(([id])=>!catalog.some(i=>i.id===id&&i.category==='rice')).map(([ingredientId,rawGrams])=>({ingredientId,rawGrams:ingredientId===main.id?targetMain:Math.max(0.001,rawGrams*ratio)}));
 changes.push(`ปรับวัตถุดิบหลัก ${main.name}: ดิบ ${originalMain.toFixed(2)} → ${targetMain.toFixed(2)} กรัม/กล่อง เพื่อให้โปรตีนอย่างน้อย 30 กรัมหลังปรุง`);
 changes.push(`ปรับส่วนผสมอื่นตามสัดส่วน ${(ratio*100).toFixed(1)}% ของต้นฉบับ`);
 items.push({ingredientId:rice.id,rawGrams:120/rice.yieldFactor});changes.push('กำหนดข้าวไรซ์เบอร์รี่สุก 120 กรัม/กล่อง');
 const fixed=new Set([main.id,rice.id]);
 for(const [id,grams] of [['broccoli',40],['carrot',20]])if(!items.some(x=>x.ingredientId===id)&&catalog.some(i=>i.id===id)){items.push({ingredientId:id,rawGrams:grams});fixed.add(id);changes.push(`เพิ่มผักตกแต่ง ${catalog.find(i=>i.id===id).name} ดิบ ${grams} กรัม`);}
 let recipe={name,mainId:main.id,items,steps:String(input.steps||'').trim()||'กรุณาตรวจและกรอกวิธีทำจากต้นฉบับ',reviewed:false,origin:'image',version:1};
 let result=evaluate(recipe,catalog);
 if(result.kcal>500){
  const adjustable=result.items.filter(i=>!fixed.has(i.ingredientId));
  const minimumItems=items.map(i=>fixed.has(i.ingredientId)?i:{...i,rawGrams:Math.max(0.001,i.rawGrams*0.1)});
  const minimum=evaluate({...recipe,items:minimumItems},catalog);
  if(adjustable.length&&minimum.kcal<=500){
   let low=0.1,high=1;for(let n=0;n<35;n++){const scale=(low+high)/2;const candidate=items.map(i=>fixed.has(i.ingredientId)?i:{...i,rawGrams:Math.max(0.001,i.rawGrams*scale)});if(evaluate({...recipe,items:candidate},catalog).kcal<=499.5)low=scale;else high=scale;}
   recipe.items=items.map(i=>fixed.has(i.ingredientId)?i:{...i,rawGrams:Math.max(0.001,i.rawGrams*low)});
   changes.push(`ลดส่วนผสมรองและเครื่องปรุงเหลือ ${(low*100).toFixed(1)}% ของสัดส่วนที่ปรับ เพื่อคุมพลังงาน ต้องทดลองรสชาติอีกครั้ง`);
   result=evaluate(recipe,catalog);
  }else changes.push('ยังปรับให้ไม่เกิน 500 kcal ไม่ได้โดยคงโปรตีนและข้าว ต้องแก้ส่วนผสมก่อนยืนยันสูตร');
 }
 const uncertain=input.rows.filter(r=>r.estimated).map(r=>String(r.original||'').slice(0,200));
 recipe.items=recipe.items.map(row=>({...row,rawGrams:row.ingredientId===main.id?Math.ceil(row.rawGrams*1000)/1000:Math.max(0.001,Number(row.rawGrams.toFixed(6)))}));
 result=evaluate(recipe,catalog);
 recipe.note=['นำเข้าจากรูป · สูตรรอตรวจ ไม่ใช่สูตรมาตรฐานที่อนุมัติแล้ว',...changes,...(uncertain.length?['ปริมาณที่ต้องตรวจจากต้นฉบับ: '+uncertain.join(' / ')]:[])].join('\n').slice(0,1500);
 recipe.importSource={text:sourceText,filename:String(input.filename||'').slice(0,160),changes,uncertain};
 return {...recipe,evaluation:result,adjustments:changes};
}
