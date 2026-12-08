export function createRecipeImporter({api,getState,showDialog,editRecipe,notify}){
 let uploadUrl='',filename='',sourceDraft=null,readVersion=0;
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const get=s=>document.querySelector(s);
 const preview=()=>uploadUrl?`<img class="import-preview" src="${uploadUrl}" alt="รูปสูตรอาหารที่เลือก">`:'';
 function open(){readVersion++;uploadUrl='';filename='';sourceDraft=null;showSource('');}
 function showSource(sourceText){
  showDialog('นำเข้าสูตรจากรูป',`<form id="image-import-source"><div class="import-steps"><b>1. อ่านรูป</b><span>2. ตรวจวัตถุดิบ</span><span>3. ปรับสูตรและบันทึก</span></div><div class="import-upload" id="image-import-upload"><span class="import-upload-icon">▧</span><b>เลือกรูปสูตรอาหาร</b><p>รองรับ PNG, JPG, WebP · ครั้งละ 1 สูตร<br>ลากรูปมาวาง หรือวางภาพจากคลิปบอร์ดได้</p><input id="recipe-image-file" type="file" accept="image/png,image/jpeg,image/webp" aria-label="เลือกรูปสูตรอาหาร"></div><div id="import-image-preview">${preview()}</div><p id="image-import-status" role="status" class="form-help">อ่านข้อความได้ในเครื่องนี้ ไม่ต้องส่งรูปออกไปภายนอกในโหมดทดลอง</p><label>ข้อความที่อ่านจากรูป <span class="muted">(แก้ไขหรือวางข้อความเองได้)</span><textarea id="image-import-text" name="sourceText" rows="8" maxlength="12000" placeholder="ชื่อเมนู\nวัตถุดิบ: …\nเครื่องปรุง: …\nวิธีทำ: …" required>${esc(sourceText)}</textarea></label><div class="note">ตรวจตัวเลข หน่วย และคำว่า “ดิบ / สุก” ก่อนดำเนินการ รูปอาจมีส่วนที่อ่านคลาดเคลื่อน หากไม่ระบุน้ำหนัก ระบบจะทำเครื่องหมายว่าต้องประมาณการ</div><div class="actions"><button type="button" id="image-import-cancel">ยกเลิก</button><button type="submit" class="primary" id="image-import-next">ตรวจวัตถุดิบ</button></div></form>`);
 }
 async function loadFile(file){
  const version=++readVersion;if(!file)return;
  if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw new Error('เลือกรูป PNG, JPG หรือ WebP');
  if(file.size>12*1024*1024)throw new Error('ไฟล์ต้นฉบับใหญ่เกิน 12 MB กรุณาครอปเฉพาะสูตร');
  filename=file.name||'ภาพจากคลิปบอร์ด.png';
  const status=get('#image-import-status'),next=get('#image-import-next'),picker=get('#recipe-image-file');
  status.textContent='กำลังเตรียมรูปและอ่านข้อความภาษาไทย…';next.disabled=true;picker.disabled=true;
  try{
   const bitmap=await createImageBitmap(file);const canvas=document.createElement('canvas');
   let scale=Math.min(2,2200/Math.max(bitmap.width,bitmap.height));
   async function imageBlob(){canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));}
   let blob=await imageBlob();if(blob?.size>3*1024*1024){scale=Math.min(scale,1200/Math.max(bitmap.width,bitmap.height));blob=await imageBlob();}
   bitmap.close();if(!blob||blob.size>3*1024*1024)throw new Error('รูปยังใหญ่เกินกำหนด กรุณาครอปให้เล็กลง');
   if(version!==readVersion)return;uploadUrl=canvas.toDataURL('image/png');get('#import-image-preview').innerHTML=preview();
   const response=await fetch('/api/import/image',{method:'POST',headers:{'Content-Type':'image/png'},body:blob});
   const result=await response.json();if(!response.ok)throw new Error(result.error||'อ่านรูปไม่สำเร็จ');
   if(version!==readVersion)return;
   if(!result.text?.trim())throw new Error('ยังไม่พบข้อความ กรุณาเลือกรูปที่คมชัดขึ้น');
   get('#image-import-text').value=result.text;status.textContent='อ่านข้อความแล้ว ตรวจและแก้ไขได้ก่อนกด “ตรวจวัตถุดิบ”';notify('อ่านข้อความจากรูปแล้ว');
  }catch(error){if(version===readVersion){status.textContent=error.message+' — สามารถพิมพ์หรือวางข้อความสูตรแทนได้';notify(error.message,true);}}
  finally{if(version===readVersion){next.disabled=false;picker.disabled=false;}}
 }
 function showReview(parsed){
  sourceDraft=parsed;const catalog=getState().ingredients;
  showDialog('ตรวจส่วนผสมจากรูป',`<form id="image-import-review"><div class="import-steps"><span>1. อ่านรูปแล้ว</span><b>2. ตรวจวัตถุดิบ</b><span>3. ปรับสูตรและบันทึก</span></div>${parsed.warnings.length?`<div class="notice">${parsed.warnings.map(esc).join('<br>')}</div>`:''}<div class="form-grid"><label>ชื่อเมนู<input name="name" value="${esc(parsed.name)}" maxlength="160" required></label><label>วัตถุดิบหลัก<select name="mainId" required><option value="">เลือกโปรตีนหลัก</option>${catalog.filter(i=>i.category==='protein').map(i=>`<option value="${esc(i.id)}" ${i.id===parsed.mainId?'selected':''}>${esc(i.name)}</option>`).join('')}</select></label></div><p class="form-help">น้ำหนักดิบของสูตรต้นฉบับ ก่อนระบบปรับเป็นต่อกล่อง หากต้นฉบับเป็นน้ำหนักสุก ระบบแปลงกลับเป็นดิบแล้ว</p><div class="table-wrap import-table"><table><thead><tr><th>จากรูป / จับคู่กับคลัง</th><th>น้ำหนักดิบ (g)</th></tr></thead><tbody>${parsed.rows.map((row,index)=>`<tr class="import-ingredient-row" data-index="${index}"><td><div class="import-original">${esc(row.original)}</div><select aria-label="จับคู่วัตถุดิบ ${index+1}" required><option value="">ยังไม่พบ — เลือกวัตถุดิบให้ตรง</option>${catalog.map(i=>`<option value="${esc(i.id)}" ${i.id===row.ingredientId?'selected':''}>${esc(i.name)}</option>`).join('')}</select><small class="${row.estimated?'import-uncertain':'muted'}">${row.estimated?'ประมาณการ · ':''}${esc(row.notes.join(' · '))}</small></td><td><input type="number" aria-label="น้ำหนักดิบต้นฉบับ ${index+1}" min="0.001" max="10000" step="any" value="${row.rawGrams}" required></td></tr>`).join('')}</tbody></table></div><label>วิธีทำ<textarea name="steps" maxlength="5000" required>${esc(parsed.steps)}</textarea></label><div class="note">ระบบจะปรับปริมาณโปรตีนหลักและส่วนผสมตามสัดส่วน กำหนดข้าวสุก 120 กรัม เพิ่มผักตกแต่ง และตรวจพลังงาน 500 kcal อีกครั้ง วัตถุดิบที่ไม่พบต้องเพิ่มในคลังก่อน หรือเลือกชนิดที่ตรงกัน</div><div class="actions"><button type="button" id="image-import-back">กลับไปแก้ข้อความ</button><button class="primary" type="submit">ปรับตามมาตรฐานร้าน</button></div></form>`);
 }
 async function run(button,action){const label=button?.textContent;if(button){button.disabled=true;button.textContent='กำลังทำงาน…';}try{await action();}catch(error){notify(error.message,true);}finally{if(button?.isConnected){button.disabled=false;button.textContent=label;}}}
 document.addEventListener('change',event=>{if(event.target.id==='recipe-image-file')loadFile(event.target.files[0]).catch(e=>notify(e.message,true));});
 document.addEventListener('paste',event=>{if(!get('#editor').open||!get('#image-import-source'))return;const item=[...(event.clipboardData?.items||[])].find(i=>i.type.startsWith('image/'));if(item){event.preventDefault();loadFile(item.getAsFile()).catch(e=>notify(e.message,true));}});
 document.addEventListener('dragover',event=>{if(event.target.closest('#image-import-upload'))event.preventDefault();});
 document.addEventListener('drop',event=>{if(!event.target.closest('#image-import-upload'))return;event.preventDefault();if(get('#recipe-image-file')?.disabled)return;loadFile(event.dataTransfer.files[0]).catch(e=>notify(e.message,true));});
 document.addEventListener('click',event=>{
  if(event.target.closest('#image-import-cancel')){readVersion++;get('#editor').close();}
  if(event.target.closest('#image-import-back')){showSource(sourceDraft.sourceText);}
 });
 document.addEventListener('submit',event=>{
  const form=event.target,formId=form.getAttribute('id');if(!['image-import-source','image-import-review'].includes(formId))return;event.preventDefault();
  run(event.submitter,async()=>{
   if(formId==='image-import-source'){const parsed=await api('import/parse',{method:'POST',body:{sourceText:form.elements.sourceText.value}});showReview(parsed);}
   else{const rows=[...form.querySelectorAll('.import-ingredient-row')].map(el=>({...sourceDraft.rows[Number(el.dataset.index)],ingredientId:el.querySelector('select').value,rawGrams:Number(el.querySelector('input').value)}));const adapted=await api('import/adapt',{method:'POST',body:{sourceText:sourceDraft.sourceText,filename,name:form.elements.name.value,mainId:form.elements.mainId.value,steps:form.elements.steps.value,rows}});get('#editor').close();editRecipe(adapted,true);notify('ปรับสูตรแล้ว ตรวจส่วนผสมและบันทึกเป็นสูตรร่างได้เลย');}
  });
 });
 return {open};
}
