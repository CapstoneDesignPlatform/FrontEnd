import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { AxiosError } from 'axios';
const cacheDir = await mkdtemp(join(tmpdir(), 'capdi-ai-contract-'));
const vite = await createServer({ configFile:false, envFile:false, cacheDir, optimizeDeps:{noDiscovery:true,include:[]}, server:{middlewareMode:true,hmr:false,watch:null,ws:false} });
test.after(async()=>{ await vite.close(); await rm(cacheDir,{recursive:true}); });
const admin = await vite.ssrLoadModule('/src/api/admin/expertApi.ts');
const { userInstance } = await vite.ssrLoadModule('/src/api/instance.ts');
const detail={userId:71,expertProfileId:8,email:'synthetic@example.test',expertField:null,verificationStatus:'PENDING',reviewVersion:4,reviewDocumentsCurrent:true,createdAt:null,updatedAt:null};
const result=(status, fields=[])=>({userId:71,fileId:90,documentType:'CERTIFICATE',reviewVersion:4,ocrRevision:3,analyzedAt:'2026-12-07T10:00:00',status,provider:'TEST',fields});
function setup(t, response, expectedStatus=200) {
 const priorWindow=globalThis.window; globalThis.window={location:{origin:'http://localhost:5173'},localStorage:{getItem:()=> 'synthetic-admin-token',setItem:()=>{},removeItem:()=>{}},sessionStorage:{removeItem:()=>{}},dispatchEvent:()=>true};
 t.after(()=>{globalThis.window=priorWindow;});
 const previousAdapter=userInstance.defaults.adapter;
 t.after(()=>{userInstance.defaults.adapter=previousAdapter;});
 userInstance.defaults.adapter=async config=>{
  assert.equal(config.method,'post'); assert.equal(config.url,'/admin/experts/71/files/90/document-verification/ai-assist');
  assert.equal(config.baseURL,'/api'); assert.equal(config.headers.Authorization,'Bearer synthetic-admin-token');
  assert.deepEqual(config.params,{expectedVersion:4}); assert.equal(config.data,null);
  if(response instanceof Error) throw response;
  return {data:{success:true,data:response},headers:{},config,status:expectedStatus,statusText:'OK'};
 };
}
for (const status of ['NOT_CONFIGURED','NOT_NEEDED','COMPLETED','FAILED','INPUT_TOO_LARGE']) test(`AI analysis accepts ${status} without changing review state`,async t=>{
 const payload=result(status); setup(t,payload);
 const actual=await admin.requestExpertDocumentAiAssist(detail,90);
 assert.equal(actual.status,status); assert.equal(actual.reviewVersion,4); assert.equal(detail.verificationStatus,'PENDING');
});
test('AI response keeps rejected hallucination candidates null and preserves evidence disposition',async t=>{
 const payload=result('COMPLETED',[{field:'businessNumber',value:null,evidence:'not found in OCR',evidenceStatus:'REJECTED',comparisonStatus:'UNVERIFIABLE'}]); setup(t,payload);
 const actual=await admin.requestExpertDocumentAiAssist(detail,90); assert.equal(actual.fields[0].value,null); assert.equal(actual.fields[0].evidenceStatus,'REJECTED');
});
test('AI response rejects mismatched file, review version, or OCR revision shape',async t=>{
 const previousAdapter=userInstance.defaults.adapter;
 for(const payload of [{...result('COMPLETED'),fileId:91},{...result('COMPLETED'),reviewVersion:3},{...result('COMPLETED'),ocrRevision:-1}]) {
  const prior=globalThis.window; globalThis.window={localStorage:{getItem:()=>null},location:{origin:'http://localhost:5173'},sessionStorage:{removeItem(){}}};
  userInstance.defaults.adapter=async config=>({data:{success:true,data:payload},headers:{},config,status:200,statusText:'OK'});
  await assert.rejects(admin.requestExpertDocumentAiAssist(detail,90)); globalThis.window=prior;
 }
 userInstance.defaults.adapter=previousAdapter;
});
test('AI result is current only when user, file, reviewVersion, and OCR revision all match',async()=>{
 const analysis=result('COMPLETED');
 assert.equal(admin.isAiDocumentAnalysisCurrent(analysis,detail,90,3),true);
 for(const stale of [{...analysis,userId:72},{...analysis,fileId:91},{...analysis,reviewVersion:3},{...analysis,ocrRevision:2}])
  assert.equal(admin.isAiDocumentAnalysisCurrent(stale,detail,90,3),false);
});
test('AI 409 is propagated for stale result invalidation and is never retried',async t=>{
 const prior=globalThis.window; globalThis.window={location:{origin:'http://localhost:5173'},localStorage:{getItem:()=> 'synthetic-admin-token'},sessionStorage:{removeItem(){}}}; t.after(()=>{globalThis.window=prior;});
 let calls=0; const previousAdapter=userInstance.defaults.adapter;
 t.after(()=>{userInstance.defaults.adapter=previousAdapter;});
 userInstance.defaults.adapter=async config=>{calls++; throw new AxiosError('conflict','ERR_BAD_REQUEST',config,{}, {status:409,data:{},headers:{},config});};
 await assert.rejects(admin.requestExpertDocumentAiAssist(detail,90),e=>e.response?.status===409); assert.equal(calls,1);
});
test('AI request refuses stale or absent expectedVersion before HTTP',async()=>{
 await assert.rejects(admin.requestExpertDocumentAiAssist({...detail,reviewVersion:undefined},90));
 await assert.rejects(admin.requestExpertDocumentAiAssist({...detail,reviewDocumentsCurrent:false},90));
});
