import test from 'node:test';
import assert from 'node:assert/strict';
import {ingredients} from '../src/data.mjs';
import {parseRecipeText,adaptImportedRecipe} from '../src/recipe-import.mjs';
import {validateRecipe} from '../src/domain.mjs';
const source='1. ยําอกไก่ฉีกคลืน\n\n» วัตถุดิบ: อกไก่ตัมสุกฉีก 150 กรัม, หอมแดงซอย, ตะไคร้ซอย, ใบสะระแหน่, พริกขี้หนูซอย\n\n» เครื่องปรุง: น้าปลา Goodlife สูตรลดโซเดียม 1-1.5 ช้อนโต๊ะ, น้ามะนาว 1.5 ช้อนโต๊ะ, สารให้\nความหวานแทนน้าตาล 0 แคลอรีเล็กน้อย (ตามชอบ)\n\n» วิธีทํา: ผสมน้าปลา น้ามะนาว และสารให้ความหวานให้เข้ากัน ใส่ไก่ฉีกและผักสมุนไพรลงคลุก\nเคล้าให้ทั่ว เสิร์ฟทันที';
test('Thai OCR recipe preserves cooked weight and all ingredients',()=>{
 const parsed=parseRecipeText(source,ingredients);assert.equal(parsed.name,'ยำอกไก่ฉีกคลีน');assert.equal(parsed.mainId,'chicken');assert.equal(parsed.rows.length,8);assert.ok(parsed.rows.every(r=>r.ingredientId));
 assert.equal(parsed.rows[0].weightBasis,'cooked');assert.equal(parsed.rows[0].rawGrams,200);assert.equal(parsed.rows[0].estimated,false);
 assert.equal(parsed.rows.find(r=>r.ingredientId==='fishsauce').rawGrams,18.75);
 assert.equal(parsed.rows.find(r=>r.ingredientId==='lime').rawGrams,22.5);
 assert.ok(parsed.rows.find(r=>r.ingredientId==='shallot').estimated);
 assert.ok(parsed.rows.find(r=>r.ingredientId==='sweetener').rawGrams>0);
});
test('adapt image recipe to store standard without pretending missing weights are known',()=>{
 const parsed=parseRecipeText(source,ingredients),r=adaptImportedRecipe(parsed,ingredients);assert.equal(r.reviewed,false);assert.equal(r.origin,'image');assert.ok(r.evaluation.mainProtein>=30);assert.equal(r.evaluation.riceCooked,120);assert.ok(r.evaluation.passes);
 assert.ok(Math.abs(r.items.find(x=>x.ingredientId==='lime').rawGrams-15)<1e-6);assert.ok(Math.abs(r.items.find(x=>x.ingredientId==='fishsauce').rawGrams-12.5)<1e-6);assert.ok(r.items.some(x=>x.ingredientId==='broccoli'));assert.ok(r.items.some(x=>x.ingredientId==='carrot'));
 assert.equal(r.importSource.text,source);assert.ok(r.importSource.uncertain.length>0);
 const saved=validateRecipe(r,ingredients,'imported');assert.equal(saved.origin,'image');assert.equal(saved.importSource.text,source);
});
test('unmatched ingredients remain visible and block adaptation',()=>{
 const parsed=parseRecipeText('เมนูไก่\nวัตถุดิบ: อกไก่ 150 กรัม, ผักที่ไม่มีในคลัง 20 กรัม\nวิธีทำ: ต้ม',ingredients);assert.equal(parsed.rows.length,2);assert.equal(parsed.rows[1].ingredientId,'');assert.throws(()=>adaptImportedRecipe(parsed,ingredients),/ทุกแถว/);
});
test('raw grams are not converted as cooked and exact units stay exact',()=>{
 const p=parseRecipeText('ไก่ต้ม\nวัตถุดิบ: อกไก่ดิบ 0.2 กิโลกรัม, พริกสด 2 กรัม\nวิธีทำ: ต้มให้สุก',ingredients);assert.equal(p.rows[0].rawGrams,200);assert.equal(p.rows[0].weightBasis,'raw');assert.equal(p.rows[1].rawGrams,2);
});
test('adjust oil when possible while preserving main protein and rice',()=>{
 const p=parseRecipeText('ไก่ผัด\nวัตถุดิบ: อกไก่ดิบ 150 กรัม, น้ำมันรำข้าว 60 กรัม\nวิธีทำ: ผัด',ingredients);const r=adaptImportedRecipe(p,ingredients);assert.ok(r.evaluation.passes);assert.ok(r.evaluation.kcal<500);assert.ok(r.items.find(x=>x.ingredientId==='oil').rawGrams<50);assert.ok(r.adjustments.some(x=>x.startsWith('ลดส่วนผสม')));
});
test('impossible calorie target remains a failing draft rather than dropping required protein',()=>{
 const catalog=structuredClone(ingredients);catalog.find(x=>x.id==='chicken').kcal=500;
 const r=adaptImportedRecipe(parseRecipeText(source,catalog),catalog);assert.equal(r.evaluation.passes,false);assert.ok(r.evaluation.mainProtein>=30);assert.equal(r.evaluation.riceCooked,120);assert.equal(r.reviewed,false);
});
test('missing main ingredient and empty OCR are rejected',()=>{
 assert.throws(()=>parseRecipeText('',ingredients));const p=parseRecipeText('ผักต้ม\nวัตถุดิบ: บรอกโคลี 40 กรัม\nวิธีทำ: ต้ม',ingredients);assert.throws(()=>adaptImportedRecipe(p,ingredients),/โปรตีน/);
});
test('OCR bullet dots do not become phantom ingredients',()=>{
 const parsed=parseRecipeText(source.replaceAll('»','.'),ingredients);assert.equal(parsed.rows.length,8);assert.ok(parsed.rows.every(r=>r.ingredientId));
});
