import assert from "node:assert/strict";
import test from "node:test";
import {
  checkKakaoCallback,
  createCodeChallenge,
  createKakaoAuthorization,
  parsePendingKakaoLogin,
  randomUrlSafeString,
} from "../src/app/utils/kakaoOAuth.ts";

const pending = {
  state: "state-value",
  nonce: "nonce-value-0123456789",
  codeVerifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk",
  next: null,
};

test("code_challenge는 code_verifier의 SHA-256을 패딩 없는 base64url로 적는다", async () => {
  // RFC 7636 부록 B의 예시 값
  assert.equal(
    await createCodeChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
    "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
  );
});

test("임의 문자열은 요청한 길이이고 허용된 문자만 쓰며 매번 다르다", () => {
  const first = randomUrlSafeString(64);

  assert.match(first, /^[A-Za-z0-9._~-]{64}$/);
  assert.notEqual(first, randomUrlSafeString(64));
  assert.equal(randomUrlSafeString(1).length, 1);
});

test("인가 요청 주소에 필요한 값을 넣고, code_verifier와 scope는 넣지 않는다", async () => {
  const { url, pending: created } = await createKakaoAuthorization({
    clientId: "rest-key",
    redirectUri: "http://localhost:5173/oauth/callback/kakao",
    next: "/client/company-info",
  });
  const parsed = new URL(url);
  const params = parsed.searchParams;

  assert.equal(parsed.origin + parsed.pathname, "https://kauth.kakao.com/oauth/authorize");
  assert.equal(params.get("response_type"), "code");
  assert.equal(params.get("client_id"), "rest-key");
  assert.equal(params.get("redirect_uri"), "http://localhost:5173/oauth/callback/kakao");
  assert.equal(params.get("state"), created.state);
  assert.equal(params.get("nonce"), created.nonce);
  assert.equal(params.get("code_challenge"), await createCodeChallenge(created.codeVerifier));
  assert.equal(params.get("code_challenge_method"), "S256");
  assert.equal(params.has("scope"), false);
  assert.equal(url.includes(created.codeVerifier), false);

  assert.match(created.codeVerifier, /^[A-Za-z0-9._~-]{43,128}$/);
  assert.ok(created.nonce.length >= 16 && created.nonce.length <= 128);
  assert.equal(created.next, "/client/company-info");
  assert.deepEqual(parsePendingKakaoLogin(JSON.parse(JSON.stringify(created))), created);
});

test("로그인 시도마다 state, nonce, code_verifier를 새로 만든다", async () => {
  const options = { clientId: "rest-key", redirectUri: "http://localhost:5173/oauth/callback/kakao" };
  const first = (await createKakaoAuthorization(options)).pending;
  const second = (await createKakaoAuthorization(options)).pending;

  assert.notEqual(first.state, second.state);
  assert.notEqual(first.nonce, second.nonce);
  assert.notEqual(first.codeVerifier, second.codeVerifier);
  assert.equal(first.next, null);
});

test("돌아온 state가 저장한 값과 같을 때만 인가 코드를 쓴다", () => {
  assert.deepEqual(
    checkKakaoCallback({ code: "auth-code", state: "state-value", error: null }, pending),
    { ok: true, code: "auth-code", pending },
  );
  for (const [query, saved] of [
    [{ code: "auth-code", state: "other", error: null }, pending],
    [{ code: "auth-code", state: null, error: null }, pending],
    [{ code: "auth-code", state: "state-value", error: null }, null],
  ]) {
    assert.deepEqual(checkKakaoCallback(query, saved), { ok: false, reason: "invalid-state" });
  }
});

test("사용자가 취소했거나 코드가 없으면 취소로 처리한다", () => {
  assert.deepEqual(
    checkKakaoCallback({ code: null, state: "state-value", error: "access_denied" }, pending),
    { ok: false, reason: "cancelled" },
  );
  assert.deepEqual(
    checkKakaoCallback({ code: null, state: "state-value", error: null }, pending),
    { ok: false, reason: "cancelled" },
  );
});

test("형식이 맞지 않는 저장 값은 쓰지 않는다", () => {
  assert.deepEqual(parsePendingKakaoLogin({ ...pending, next: 5 }), pending);
  for (const saved of [
    null,
    "x",
    {},
    { ...pending, state: "" },
    { ...pending, nonce: "short" },
    { ...pending, codeVerifier: "too-short" },
    { ...pending, codeVerifier: `${"a".repeat(42)}!` },
  ]) {
    assert.equal(parsePendingKakaoLogin(saved), null, JSON.stringify(saved));
  }
});
