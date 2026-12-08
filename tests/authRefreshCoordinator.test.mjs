import test from 'node:test';
import assert from 'node:assert/strict';
import { createRefreshCoordinator } from '../src/api/authRefreshCoordinator.ts';
function fixture(refresh) {
  let state = { accessToken: 'old', refreshToken: 'refresh-old', sessionId: 'session' };
  let calls = 0, expired = 0;
  const coordinator = createRefreshCoordinator({
    read: () => state,
    refresh: async token => { calls++; assert.equal(token, 'refresh-old'); return refresh(); },
    save: tokens => { state = { ...state, ...tokens }; },
    expire: () => { expired++; state = {}; },
  });
  return { ...coordinator, get state() { return state; }, set state(value) { state = value; },
    get calls() { return calls; }, get expired() { return expired; } };
}
const pair = { accessToken: 'new', refreshToken: 'refresh-new' };
test('동시 401은 한 번 갱신하며 두 토큰을 교체하고 늦은 401은 새 토큰을 사용한다', async () => {
  const f = fixture(async () => pair);
  assert.deepEqual(await Promise.all(Array.from({ length: 8 }, () => f.recover('old', 'session'))), Array(8).fill('new'));
  assert.equal(f.calls, 1);
  assert.equal(f.state.refreshToken, 'refresh-new');
  assert.equal(await f.recover('old', 'session'), 'new');
  assert.equal(f.calls, 1);
});
test('refresh 만료·거부는 세션을 종료한다', async () => {
  for (const status of [401, 403]) {
    const f = fixture(async () => { throw { status }; });
    assert.equal(await f.recover('old', 'session'), undefined);
    assert.equal(f.expired, 1);
  }
});
test('네트워크·서버 장애는 토큰을 지우지 않으며 다시 시도할 수 있다', async () => {
  const f = fixture(async () => { throw { status: 503 }; });
  await assert.rejects(f.recover('old', 'session'));
  await assert.rejects(f.recover('old', 'session'));
  assert.equal(f.calls, 2);
  assert.equal(f.expired, 0);
  assert.equal(f.state.accessToken, 'old');
});
test('로그아웃 또는 새 로그인 뒤 도착한 갱신 응답은 세션을 되살리거나 덮어쓰지 않는다', async () => {
  for (const replacement of [{}, { accessToken: 'other', refreshToken: 'other-refresh', sessionId: 'other-session' }]) {
    let finish;
    const f = fixture(() => new Promise(resolve => { finish = resolve; }));
    const result = f.recover('old', 'session');
    f.state = replacement;
    finish(pair);
    assert.equal(await result, undefined);
    assert.deepEqual(f.state, replacement);
    assert.equal(f.expired, 0);
  }
});
test('이전 세션의 재시도 오류는 새 계정을 로그아웃시키지 않는다', async () => {
  const f = fixture(async () => pair);
  f.state = { accessToken: 'old', sessionId: 'new-session' };
  assert.equal(await f.recover('old', 'session'), undefined);
  f.expire('old', 'session');
  assert.equal(f.calls, 0);
  assert.equal(f.expired, 0);
});
test('refresh token이 없으면 해당 세션만 종료한다', async () => {
  const f = fixture(async () => pair);
  f.state = { accessToken: 'old', sessionId: 'session' };
  assert.equal(await f.recover('old', 'session'), undefined);
  assert.equal(f.expired, 1);
});
test('다른 탭이 먼저 갱신하면 잠금 획득 후 저장된 토큰을 재사용한다', async () => {
  let state = { accessToken: 'old', refreshToken: 'refresh-old', sessionId: 'session' };
  const f = createRefreshCoordinator({ read: () => state,
    lock: async operation => { state = { ...state, ...pair }; return operation(); },
    refresh: () => assert.fail('중복 갱신'), save: () => assert.fail('중복 저장'), expire: () => assert.fail('삭제'),
  });
  assert.equal(await f.recover('old', 'session'), 'new');
});
