// Credentials are read only from environment; they are never written or logged.
import './bundle.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
const token=process.env.CLOUDFLARE_API_TOKEN,accountId=process.env.CLOUDFLARE_ACCOUNT_ID;
if(!token||!accountId)throw new Error('Set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in your environment before deployment.');
const root=new URL('../',import.meta.url),name='iwishhealth-kitchen';
async function request(path,method='GET',body){
 const form=body instanceof FormData;
 const response=await fetch('https://api.cloudflare.com/client/v4'+path,{method,headers:{Authorization:`Bearer ${token}`,...(form?{}:{'Content-Type':'application/json'})},...(body?{body:form?body:JSON.stringify(body)}:{})});
 const payload=await response.json();if(!response.ok||!payload.success)throw new Error(`Cloudflare ${method} ${path}: ${JSON.stringify(payload.errors)}`);return payload.result;
}
const databases=await request(`/accounts/${accountId}/d1/database?name=${name}`);
let database=databases.find(d=>d.name===name);
if(!database)database=await request(`/accounts/${accountId}/d1/database`,'POST',{name,primary_location_hint:'apac'});
await writeFile(new URL('deployment.json',root),JSON.stringify({accountId,databaseId:database.uuid,workerName:name},null,2));
await request(`/accounts/${accountId}/d1/database/${database.uuid}/query`,'POST',{sql:await readFile(new URL('dist/init.sql',root),'utf8')});
let credentials;
try{credentials=JSON.parse(await readFile(new URL('access-private.txt',root),'utf8'));}
catch(error){if(error.code!=='ENOENT')throw error;credentials={password:randomBytes(12).toString('base64url'),sessionSecret:randomBytes(32).toString('hex')};await writeFile(new URL('access-private.txt',root),JSON.stringify(credentials,null,2));}
const metadata={main_module:'worker.mjs',compatibility_date:'2026-12-04',bindings:[{type:'d1',name:'DB',id:database.uuid},{type:'ai',name:'AI'},{type:'secret_text',name:'ADMIN_PASSWORD',text:credentials.password},{type:'secret_text',name:'SESSION_SECRET',text:credentials.sessionSecret}],observability:{enabled:true,head_sampling_rate:1,traces:{enabled:true,head_sampling_rate:0.1}}};
const form=new FormData();form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}));form.append('worker.mjs',new Blob([await readFile(new URL('dist/worker.mjs',root),'utf8')],{type:'application/javascript+module'}),'worker.mjs');
await request(`/accounts/${accountId}/workers/scripts/${name}`,'PUT',form);
await request(`/accounts/${accountId}/workers/scripts/${name}/subdomain`,'POST',{enabled:true,previews_enabled:false});
const subdomain=await request(`/accounts/${accountId}/workers/subdomain`);
console.log(`Published: https://${name}.${subdomain.subdomain}.workers.dev`);
console.log('The generated shop password is in access-private.txt (keep private).');
