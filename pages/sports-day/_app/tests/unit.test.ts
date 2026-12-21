import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_EVENTS, EVENT_MAP, type RegistrationRecord } from '../src/data/events';
import { csv, formatWeChatSummary, nextSlot, normalize, rename } from '../src/data/signup';
import { route } from '../src/board';

const testRecord: RegistrationRecord = {
  id: 'family_corn-1', mine: true, childName: '王小星', eventId: 'family_corn', createdAtMs: 1000, updatedAtMs: 2000, version: '1',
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

test('group summaries show totals and names', () => {
  const text = formatWeChatSummary([testRecord]);
  assert.match(text, /剥玉米  1\/5/);
  assert.match(text, /王小星/);
  for (const event of ALL_EVENTS) assert.ok(text.includes(event.name));
});

test('accepts free-form names while rejecting empty text', () => {
  for (const childName of ['张', '星星', '李老师', '小明', '张三爸爸', 'A1', '王星（迟到）', '🌞']) {
    assert.equal(normalize({ ...testRecord, childName }).childName, childName);
  }
  assert.throws(() => normalize({ ...testRecord, childName: ' ' }), /姓名/);
  assert.deepEqual(normalize(testRecord), { eventId: 'family_corn', childName: '王小星' });
});

test('renames only set the child name', () => {
  for (const childName of ['张明', '李婷婷', '欧阳小月', '阿依·米尔', 'Ada Lee'])
    assert.deepEqual(rename(testRecord, childName), { eventId: 'family_corn', childName });
});

test('CSV contains private details, quotes cells and neutralizes spreadsheet formulas', () => {
  const text = csv([{ ...testRecord, childName: ' =SUM("1",2)' }]);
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
  assert.equal(route('#admin').mode, 'preview');
  assert.equal(route('#').mode, 'preview');
  assert.equal(route('#join=' + 'b'.repeat(36)).code, 'b'.repeat(36));
});
