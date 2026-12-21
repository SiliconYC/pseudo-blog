import {
  EVENT_CATEGORIES, EVENT_MAP, ROLE_LABELS, VALIDATION_LIMITS,
  type RegistrationInput, type RegistrationRecord, type SportsEvent,
} from './events';
import type { Companion } from '../utils/localProfile';

export class SignupError extends Error {}

export const FULL = '最后一个名额刚被报走了，看看其他项目吧。';
export const STALE = '这条报名刚刚有变动，请刷新名单后再试。';
export const CLOSED = '报名已截止，请联系老师。';

export function cleanText(value: string) {
  return value.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().replace(/\s+/g, ' ');
}

export function familyName(name: string, companion: Companion) {
  return name ? name + '一家' + (companion === '全家' ? '' : '（' + companion + '）') : '';
}

export function normalize(input: RegistrationInput): RegistrationInput {
  const event = EVENT_MAP[input.eventId];
  const { participantRole: role } = input;
  const valid = event?.allowRoleChoice ? role === 'teacher' || role === 'parent' : role === event?.defaultRole;
  if (!event || !valid) throw new SignupError('请重新选择项目和身份。');
  const childName = cleanText(input.childName);
  const participantName = cleanText(input.participantName);
  const note = cleanText(input.note);
  if (!childName || !participantName) throw new SignupError('请先填写称呼。');
  if (childName.length > VALIDATION_LIMITS.childNameMax || participantName.length > VALIDATION_LIMITS.participantNameMax) {
    throw new SignupError('称呼太长了，请用简短的小名。');
  }
  if (note.length > VALIDATION_LIMITS.noteMax) throw new SignupError('备注最多 40 个字。');
  return { eventId: event.id, childName, participantName, participantRole: role, note };
}

export function rename(record: RegistrationRecord, next: string): RegistrationInput {
  const name = cleanText(next);
  const participantName = record.participantRole === 'child'
    ? name
    : record.participantName.startsWith(record.childName)
      ? name + record.participantName.slice(record.childName.length)
      : record.participantName;
  return normalize({ ...record, childName: name, participantName });
}

export function groupByEvent(records: RegistrationRecord[], event: SportsEvent) {
  return records.filter((r) => r.eventId === event.id);
}

export function nextSlot(event: SportsEvent, ids: Set<string>, randomId: () => string) {
  if (event.maxSlots === null) return event.id + '-' + randomId();
  for (let i = 1; i <= event.maxSlots; i++) {
    const id = event.id + '-' + i;
    if (!ids.has(id)) return id;
  }
  throw new SignupError(FULL);
}

export function match(record: RegistrationRecord, term: string) {
  return [record.participantName, record.childName, record.note, EVENT_MAP[record.eventId].name]
    .some((value) => value.toLocaleLowerCase().includes(term.trim().toLocaleLowerCase()));
}

export function eventSummary(records: RegistrationRecord[], event: SportsEvent) {
  const list = groupByEvent(records, event);
  const names = list.map((r) => {
    const prefix = event.allowRoleChoice ? '【' + ROLE_LABELS[r.participantRole] + '】' : '';
    return prefix + r.participantName;
  });
  const count = event.maxSlots === null
    ? '已确认 ' + list.length + ' 人'
    : list.length + '/' + event.maxSlots + ' ' + event.unit;
  return { names: names.join('、'), count };
}

export function formatWeChatSummary(records: RegistrationRecord[]) {
  const lines = ['阳光田园亲子运动会 · 报名接龙'];
  for (const category of EVENT_CATEGORIES) {
    lines.push('', '🌱 ' + category.title);
    for (const event of category.events) {
      const { names, count } = eventSummary(records, event);
      lines.push(event.name + '  ' + count + '  ' + (names || '（待报名）'));
    }
  }
  return lines.join('\n');
}

function csvCell(text: string) {
  const safe = /^[\s\u200b-\u200f\ufeff]*[=+\-@\t\r\n＝＋－＠]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}

export function csv(records: RegistrationRecord[]) {
  const time = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'medium', hour12: false,
  });
  const rows = [
    ['运动项目', '报名身份', '小名或称呼', '接龙展示', '备注', '报名时间（北京时间）', '更新时间（北京时间）'],
    ...records.map((r) => [
      EVENT_MAP[r.eventId].name, ROLE_LABELS[r.participantRole], r.childName, r.participantName, r.note,
      time.format(r.createdAtMs), time.format(r.updatedAtMs),
    ]),
  ];
  return '\ufeff' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export function downloadCsv(records: RegistrationRecord[]) {
  const blob = new Blob([csv(records)], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = '阳光田园亲子运动会-报名-' + new Date().toISOString().slice(0, 10) + '.csv';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const input = document.createElement('textarea');
    input.value = text;
    input.style.cssText = 'position:fixed;left:0;top:0;opacity:0';
    // 模态框打开时，框外的元素不能获取焦点。
    (document.querySelector('dialog[open]') ?? document.body).append(input);
    try {
      input.focus();
      input.select();
      input.setSelectionRange(0, text.length);
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      input.remove();
    }
  }
}
