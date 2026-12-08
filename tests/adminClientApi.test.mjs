import test from "node:test";
import assert from "node:assert/strict";
import { after } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "vite";

const cacheDir = await mkdtemp(join(tmpdir(), "capdi-admin-client-api-test-"));
const vite = await createServer({
  configFile: false,
  envFile: false,
  cacheDir,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
});
after(async () => {
  await vite.close();
  await rm(cacheDir, { recursive: true });
});

const { userInstance } = await vite.ssrLoadModule("/src/api/instance.ts");
const { getClientList } = await vite.ssrLoadModule("/src/api/admin/clientApi.ts");
const { downloadClientListExcel } = await vite.ssrLoadModule("/src/api/admin/excelApi.ts");

test("관리자 회원 목록은 서버 검색어와 페이지 범위를 전달한다", async () => {
  const originalGet = userInstance.get;
  let request;
  userInstance.get = async (url, config) => {
    request = { url, config };
    return { data: { data: { content: [], totalElements: 0, totalPages: 0 } } };
  };

  try {
    await getClientList("  capdi  ", 2, 10);
    assert.equal(request.url, "/admin/clients");
    assert.deepEqual(request.config.params, { keyword: "capdi", page: 2, size: 10 });
  } finally {
    userInstance.get = originalGet;
  }
});

test("검색어가 없으면 공백 대신 undefined를 보내고 기본 페이지를 사용한다", async () => {
  const originalGet = userInstance.get;
  let request;
  userInstance.get = async (url, config) => {
    request = { url, config };
    return { data: { data: { content: [] } } };
  };

  try {
    await getClientList("  ");
    assert.deepEqual(request.config.params, { keyword: undefined, page: 0, size: 20 });
  } finally {
    userInstance.get = originalGet;
  }
});

test("회원 Excel은 화면 검색어를 보내고 서버 파일명과 XLSX MIME을 사용한다", async () => {
  const originalGet = userInstance.get;
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  let request;
  let downloadedName;
  let createdBlob;
  globalThis.window = {
    URL: {
      createObjectURL: (blob) => { createdBlob = blob; return "blob:client-export"; },
      revokeObjectURL: () => {},
    },
  };
  globalThis.document = {
    body: { appendChild: () => {} },
    createElement: () => ({
      click: () => {},
      remove: () => {},
      set href(value) { this.url = value; },
      set download(value) { downloadedName = value; },
    }),
  };
  userInstance.get = async (url, config) => {
    request = { url, config };
    return {
      status: 200,
      data: new Blob(["synthetic-xlsx"]),
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": "attachment; filename=\"admin-clients.xlsx\"",
      },
    };
  };

  try {
    await downloadClientListExcel("  acme  ");
    assert.equal(request.url, "/admin/excel/clients?keyword=acme");
    assert.equal(request.config.responseType, "blob");
    assert.equal(downloadedName, "admin-clients.xlsx");
    assert.match(createdBlob.type, /application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet/);
  } finally {
    userInstance.get = originalGet;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  }
});

test("회원 Excel은 HTTP 권한·오류 응답을 파일로 저장하지 않는다", async () => {
  const originalGet = userInstance.get;
  let createCount = 0;
  const originalWindow = globalThis.window;
  globalThis.window = { URL: { createObjectURL: () => { createCount += 1; return "blob:should-not-create"; }, revokeObjectURL: () => {} } };
  userInstance.get = async () => ({ status: 403, data: new Blob(["forbidden"]), headers: { "content-type": "application/json" } });
  try {
    await assert.rejects(downloadClientListExcel(), /HTTP 403/);
    assert.equal(createCount, 0);
  } finally {
    userInstance.get = originalGet;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});
