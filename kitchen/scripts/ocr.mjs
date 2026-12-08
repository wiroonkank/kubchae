import {createWorker} from 'tesseract.js';
import {createRequire} from 'node:module';
import {mkdir,copyFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url);
let enginePromise,queue=Promise.resolve();
async function engine(){
 if(!enginePromise)enginePromise=(async()=>{
  const folder=fileURLToPath(new URL('../.local/ocr/',import.meta.url));await mkdir(folder,{recursive:true});
  for(const lang of ['tha','eng']){const data=require('@tesseract.js-data/'+lang);await copyFile(join(data.langPath,lang+'.traineddata.gz'),join(folder,lang+'.traineddata.gz'));}
  const worker=await createWorker('tha+eng',1,{langPath:folder,cachePath:folder,gzip:true});
  await worker.setParameters({preserve_interword_spaces:'1'});return worker;
 })().catch(error=>{enginePromise=null;throw error;});
 return enginePromise;
}
export function recognizeImage(bytes){
 const job=queue.then(async()=>{const worker=await engine();const {data}=await worker.recognize(Buffer.from(bytes));return {text:data.text,confidence:data.confidence,source:'local-ocr'};});
 queue=job.catch(()=>{});return job;
}
export async function closeOcr(){if(enginePromise){await (await enginePromise).terminate();enginePromise=null;}}
