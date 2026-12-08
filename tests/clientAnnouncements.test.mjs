import test from 'node:test';
import assert from 'node:assert/strict';
import { announcementStatus, formatAmount, ownsAnnouncement, parseMyAnnouncements, parseAnnouncementDetail } from '../src/api/clientAnnouncementsModel.ts';
const current = { id: 3, announcement_code: '01012345678XE', registered_at: '2026-10-30', industry: '건설업', purpose: '필요 면허', business_owner_type: '법인', status: 'CLOSED', progress_step: 4, bids: [], capital_scale: 10 };

test('마감은 완료가 아니며 선정 이후 진행 단계와 취소를 우선한다', () => {
  assert.equal(announcementStatus(current), '진행 중');
  assert.equal(announcementStatus({ status: 'CLOSED', progress_step: 3 }), '전문가 선택');
  assert.equal(announcementStatus({ status: 'CLOSED' }), '마감');
  assert.equal(announcementStatus({ status: 'CLOSED', progress_step: 6 }), '완료');
  assert.equal(announcementStatus({ status: 'CLOSED', progress_step: 7 }), '완료');
  assert.equal(announcementStatus({ status: 'CANCELLED', progress_step: 7 }), '취소');
  assert.equal(announcementStatus({ status: 'UNKNOWN', progress_step: 4 }), '상태 확인 필요');
});
test('숫자 ID나 다른 의뢰 코드로 상세 소유 확인을 통과할 수 없다', () => {
  const list = parseMyAnnouncements({ current_announcement: current, past_announcements: [{ ...current, id: 2, announcement_code: undefined, progress_step: undefined }] });
  assert.equal(ownsAnnouncement(list, current.announcement_code), true);
  assert.equal(ownsAnnouncement(list, '3'), false);
  assert.equal(ownsAnnouncement(list, '2'), false);
  assert.equal(ownsAnnouncement(list, 'OTHER'), false);
});
test('수령 완료 후 이전 의뢰로 이동해도 의뢰 코드로 소유권과 완료 상태를 확인한다', () => {
  const completed = { ...current, progress_step: 6, progress_step_label: '결과물 수령', selection_round: 1 };
  const list = parseMyAnnouncements({ current_announcement: null, past_announcements: [completed] });
  assert.equal(ownsAnnouncement(list, completed.announcement_code), true);
  assert.equal(announcementStatus(list.past_announcements[0]), '완료');
  assert.equal(ownsAnnouncement(list, String(completed.id)), false);
  assert.equal(ownsAnnouncement(list, 'OTHER'), false);
});
test('빈 목록과 잘못된 응답을 구별한다', () => {
  assert.deepEqual(parseMyAnnouncements({ current_announcement: null, past_announcements: [] }), { current_announcement: null, past_announcements: [] });
  for (const value of [null, {}, { current_announcement: null }, { current_announcement: {}, past_announcements: [] }]) assert.throws(() => parseMyAnnouncements(value));
});
test('다른 코드의 상세 응답과 잘못된 입찰 금액은 표시하지 않는다', () => {
  const detail = { ...current, client_info: {} };
  assert.equal(parseAnnouncementDetail(detail, current.announcement_code).announcement_code, current.announcement_code);
  assert.throws(() => parseAnnouncementDetail(detail, 'OTHER'));
  assert.throws(() => parseAnnouncementDetail({ ...detail, bids: [{ bid_amount: 'invalid', final_amount: null }] }, current.announcement_code));
});
test('미제공 금액을 0으로 만들지 않고 자본금 단위를 유지한다', () => {
  assert.equal(formatAmount(null), '미제공');
  assert.equal(formatAmount(0), '0원');
  assert.equal(formatAmount(2, '억원'), '2억원');
  assert.equal(formatAmount(2500000), '2,500,000원');
});


test('프로필 ID를 입찰 ID와 별도로 보존하고 잘못된 ID를 거절한다', () => {
  const bid = { bid_id: 21, expert_id: 8, bid_amount: 300000, final_amount: 280000 };
  const detail = { ...current, client_info: {}, bids: [bid] };
  const parsed = parseAnnouncementDetail(detail, current.announcement_code);
  assert.equal(parsed.bids[0].expert_id, 8);
  assert.equal(parsed.bids[0].bid_id, 21);
  for (const expert_id of [0, -1, 1.5, '8']) {
    assert.throws(() => parseAnnouncementDetail({ ...detail, bids: [{ ...bid, expert_id }] }, current.announcement_code));
  }
  const { expert_id, ...legacyBid } = bid;
  assert.doesNotThrow(() => parseMyAnnouncements({ current_announcement: { ...current, bids: [legacyBid] }, past_announcements: [] }));
});


test('공개 상세보기용 사용자 ID와 프로필 ID를 구분하고 없는 사용자 ID를 추정하지 않는다', () => {
  const bid = { bid_id: 21, expert_id: 8, expert_user_id: 91, bid_amount: 300000, final_amount: 280000 };
  const detail = { ...current, client_info: {}, bids: [bid] };
  const parsed = parseAnnouncementDetail(detail, current.announcement_code);
  assert.equal(parsed.bids[0].expert_user_id, 91);
  assert.equal(parsed.bids[0].expert_id, 8);
  for (const expert_user_id of [null, 0, -1, 1.5, '91']) {
    assert.throws(() => parseAnnouncementDetail({ ...detail, bids: [{ ...bid, expert_user_id }] }, current.announcement_code));
  }
  const { expert_user_id, ...oldBid } = bid;
  const old = parseAnnouncementDetail({ ...detail, bids: [oldBid] }, current.announcement_code);
  assert.equal(old.bids[0].expert_user_id, undefined);
});


test('프로필이 없어도 유효한 사용자 ID로 상세보기할 수 있다', () => {
  const detail = { ...current, client_info: {}, bids: [{ expert_id: null, expert_user_id: 91, bid_amount: 300000, final_amount: null }] };
  assert.equal(parseAnnouncementDetail(detail, current.announcement_code).bids[0].expert_user_id, 91);
});
