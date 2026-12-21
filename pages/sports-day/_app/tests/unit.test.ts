import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_EVENTS, EVENT_MAP, type RegistrationRecord } from '../src/data/events';
import { csv, familyName, formatWeChatSummary, nextSlot, normalize, rename } from '../src/data/signup';
import { route } from '../src/board';

const testRecord: RegistrationRecord = {
  id: 'family_corn-1', mine: true, participantName: '小星一家（爸爸）', childName: '小星',
  participantRole: 'family', eventId: 'family_corn', note: '测试备注', createdAtMs: 1000, updatedAtMs: 2000, version: '1',
};

test('all capped events have distinct, reusable seats; the whole-class event stays unlimited', () => {
  for (const event of ALL_EVENTS) {
    const ids = new Set<string>();
    for (let i = 0; i < (event.maxSlots ?? 201); i++) {
      const key = nextSlot(event, ids, () => String(i));
      assert.equal(ids.has(key), false);
      ids.add(key);
    }
    if (event.maxSlots !== null) {
      assert.throws(() => nextSlot(event, ids, () => ''), /名额/);
      const free = [...ids][0];
      ids.delete(free);
      assert.equal(nextSlot(event, ids, () => ''), free);
    }
  }
});

test('group summaries keep names, roles and event counts, excluding private notes', () => {
  const text = formatWeChatSummary([testRecord, {
    ...testRecord, eventId: 'pk_snake', participantName: '示例老师', participantRole: 'teacher',
  }]);
  assert.match(text, /小星一家（爸爸）/);
  assert.match(text, /【教师队】示例老师/);
  assert.doesNotMatch(text, /测试备注/);
  for (const event of ALL_EVENTS) assert.ok(text.includes(event.name));
});

test('validates names, roles, limits and removes untrusted extra fields', () => {
  assert.throws(() => normalize({ ...testRecord, childName: ' \t ' }), /称呼/);
  assert.throws(() => normalize({ ...testRecord, note: 'a'.repeat(41) }), /备注/);
  assert.throws(() => normalize({ ...testRecord, participantRole: 'teacher' }), /身份/);
  const clean = normalize({ ...testRecord, note: ' \r  试  试\n 一下 ' });
  assert.equal(clean.note, '试 试 一下');
  assert.equal('mine' in clean, false);
});

test('renames leave custom parent titles and family companions intact', () => {
  assert.equal(rename(testRecord, '小月').participantName, familyName('小月', '爸爸'));
  assert.equal(familyName('小星', '全家'), '小星一家');
  assert.equal(rename({ ...testRecord, eventId: 'pk_tug', participantRole: 'parent', participantName: '小熊爸爸' }, '小月').participantName, '小熊爸爸');
  assert.equal(rename({ ...testRecord, eventId: 'pk_tug', participantRole: 'parent', participantName: '小星爸爸' }, '小月').participantName, '小月爸爸');
});

test('CSV contains private details, quotes cells and neutralizes spreadsheet formulas', () => {
  const text = csv([{ ...testRecord, note: ' =SUM("1",2)' }]);
  assert.ok(text.startsWith('\ufeff'));
  assert.ok(text.includes(EVENT_MAP.family_corn.name));
  assert.ok(text.includes('"\u0027 =SUM(""1"",2)"'));
  assert.ok(!text.includes('family_corn-1'));
});

test('an incomplete invitation never opens the practice store', () => {
  assert.equal(route('#join=oops').mode, 'class');
  assert.equal(route('#join=oops').code, undefined);
  assert.equal(route('#join').mode, 'class');
  assert.equal(route('#join=' + 'b'.repeat(36) + '?from=groupmessage').code, 'b'.repeat(36));
  assert.equal(route('#join=' + 'b'.repeat(36) + '&from=groupmessage').code, 'b'.repeat(36));
  assert.equal(route('#admin').mode, 'admin');
  assert.equal(route('#').mode, 'preview');
  assert.equal(route('#join=' + 'b'.repeat(36)).code, 'b'.repeat(36));
});
