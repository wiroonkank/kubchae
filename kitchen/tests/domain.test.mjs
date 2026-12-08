import test from 'node:test';
import assert from 'node:assert/strict';
import {ingredients} from '../src/data.mjs';
import {portion,evaluate,shopping,validateIngredient,validateRecipe,date} from '../src/domain.mjs';
const all=structuredClone(ingredients);
const main=all.find(x=>x.id==='chicken');
const recipe={name:'ทดสอบอกไก่',mainId:'chicken',steps:'ปรุงตามสูตร',reviewed:true,items:[{ingredientId:'chicken',rawGrams:portion(main)},{ingredientId:'rice',rawGrams:40},{ingredientId:'broccoli',rawGrams:40},{ingredientId:'carrot',rawGrams:20},{ingredientId:'oil',rawGrams:3},{ingredientId:'soy',rawGrams:8}]};
test('cooked main protein, rice, oil and sauce are all accounted for',()=>{
 const e=evaluate(recipe,all);assert.equal(e.riceCooked,120);assert.ok(e.mainProtein>=30);assert.ok(e.protein>e.mainProtein);assert.ok(e.passes);assert.ok(e.kcal<500);
 const withoutOil=evaluate({...recipe,items:recipe.items.filter(x=>x.ingredientId!=='oil')},all);assert.ok(Math.abs(e.kcal-withoutOil.kcal-26.52)<1e-8);
});
test('150 g raw in 100 boxes minus 1 kg stock requires 14 kg purchase',()=>{
 const catalog=structuredClone(all);catalog.find(x=>x.id==='chicken').stock=1000;
 const plan={boxes:100,recipe:{snapshot:{items:[{ingredientId:'chicken',name:'อกไก่',rawGrams:150}]}}};
 assert.equal(shopping([plan],catalog).rows[0].shortage,14000);
});
test('stock is deducted once after combining multiple menus and days',()=>{
 const catalog=structuredClone(all);catalog.find(x=>x.id==='chicken').stock=1000;
 const plan={boxes:10,recipe:{snapshot:{items:[{ingredientId:'chicken',name:'อกไก่',rawGrams:150}]}}};
 const result=shopping([plan,plan],catalog);assert.equal(result.boxes,20);assert.equal(result.rows[0].required,3000);assert.equal(result.rows[0].shortage,2000);
});
test('excess stock never produces negative purchasing quantities',()=>{
 const catalog=structuredClone(all);catalog.find(x=>x.id==='chicken').stock=1e5;
 const result=shopping([{boxes:1,recipe:{snapshot:evaluate(recipe,catalog)}}],catalog);assert.equal(result.rows.find(x=>x.ingredientId==='chicken').shortage,0);
});
test('high calorie recipe cannot be reviewed',()=>{
 const body={...recipe,items:[...recipe.items.filter(x=>x.ingredientId!=='oil'),{ingredientId:'oil',rawGrams:40}]};
 assert.throws(()=>validateRecipe(body,all,'test'),/500/);
});
test('total protein from rice and vegetables cannot substitute for main protein',()=>{
 const r={...recipe,items:recipe.items.map(x=>x.ingredientId==='chicken'?{...x,rawGrams:100}:x)};
 assert.equal(evaluate(r,all).passes,false);assert.throws(()=>validateRecipe(r,all,'test'),/30/);
});
test('rice must use cooked 120 g, not raw 120 g',()=>{
 const r={...recipe,items:recipe.items.map(x=>x.ingredientId==='rice'?{...x,rawGrams:120}:x)};assert.equal(evaluate(r,all).riceCooked,360);assert.equal(evaluate(r,all).passes,false);
});
test('allergen information is aggregated',()=>assert.ok(evaluate(recipe,all).allergens.includes('ถั่วเหลือง')));
test('ingredient quantity and nutrition reject invalid or nonfinite values',()=>{
 for(const stock of [-1,'bad',Infinity,null,''])assert.throws(()=>validateIngredient({...main,stock},'test'));
 assert.throws(()=>validateIngredient({...main,yieldFactor:0},'test'));
});
test('duplicate and unknown ingredients are rejected',()=>{
 assert.throws(()=>evaluate({...recipe,items:[...recipe.items,recipe.items[0]]},all),/ซ้ำ/);
 assert.throws(()=>evaluate({...recipe,items:[{ingredientId:'missing',rawGrams:10}]},all),/ไม่พบ/);
});
test('invalid calendar dates rejected',()=>{assert.equal(date('2026-12-04'),'2026-12-04');for(const day of ['2026-02-30','2026-13-01','tomorrow','2026-1-1'])assert.throws(()=>date(day));});
test('each main protein uses its own yield and nutritional density',()=>{
 for(const main of all.filter(x=>x.category==='protein')){const cooked=portion(main)*main.yieldFactor;assert.ok(cooked*main.protein/100>=30);}
});
