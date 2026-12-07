import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
const cacheDir=await mkdtemp(join(tmpdir(),'capdi-client-detail-excel-'));
const vite=await createServer({configFile:false,envFile:false,cacheDir,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false,watch:null,ws:false}});
after(async()=>{await vite.close();await rm(cacheDir,{recursive:true});});
const {userInstance}=await vite.ssrLoadModule('/src/api/instance.ts');
const {downloadClientDetailExcel}=await vite.ssrLoadModule('/src/api/admin/excelApi.ts');
test('Admin client detail Excel requests the backend detail export contract',async()=>{
 const originalGet=userInstance.get, originalWindow=globalThis.window, originalDocument=globalThis.document;
 let request, fileName;
 globalThis.window={URL:{createObjectURL:()=> 'blob:detail',revokeObjectURL:()=>{}}};
 globalThis.document={body:{appendChild:()=>{}},createElement:()=>({click(){},remove(){},set href(v){},set download(v){fileName=v;}})};
 userInstance.get=async(url,config)=>{request={url,config};return {status:200,data:new Blob(['xlsx']),headers:{'content-type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','content-disposition':'attachment; filename="client-123.xlsx"'}};};
 try{await downloadClientDetailExcel(123);assert.equal(request.url,'/admin/excel/clients/123');assert.equal(request.config.responseType,'blob');assert.equal(fileName,'client-123.xlsx');}
 finally{userInstance.get=originalGet;if(originalWindow===undefined)delete globalThis.window;else globalThis.window=originalWindow;if(originalDocument===undefined)delete globalThis.document;else globalThis.document=originalDocument;}
});
