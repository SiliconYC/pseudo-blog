import {
  EVENT_CATEGORIES, EVENT_MAP, VALIDATION_LIMITS,
  type RegistrationInput, type RegistrationRecord, type SportsEvent,
} from './events';

export class SignupError extends Error {}

export const FULL = '最后一个名额刚被报走了，看看其他项目吧。';
export const STALE = '这条报名刚刚有变动，请刷新名单后再试。';
export const CLOSED = '报名已截止，请联系老师。';

export function cleanText(value: string) {
  return value.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().replace(/\s+/g, ' ');
}

export function fullName(value: string) {
  const name = cleanText(value);
  const format = /^[\p{Script=Han}]+(?:·[\p{Script=Han}]+)*$|^[A-Za-z]+(?:[ '-][A-Za-z]+)+$/u;
  if (name.length < 2 || name.length > VALIDATION_LIMITS.childNameMax || !format.test(name)
    || /^(.)\1$|^小.$|爸爸|妈妈|爷爷|奶奶|外公|外婆|姥姥|姥爷|家长|老师|教师|宝宝|宝贝|一家|全家|小名|昵称|备注|父亲|母亲|舅舅|姑姑|姨妈|叔叔|阿姨|哥哥|姐姐|监护人|爹地|妈咪|爸$|妈$/.test(name)) {
    throw new SignupError('请只填写孩子全名，例如「王明轩」');
  }
  return name;
}

export function normalize(input: RegistrationInput): RegistrationInput {
  const event = EVENT_MAP[input.eventId];
  if (!event) throw new SignupError('请重新选择项目。');
  return { eventId: event.id, childName: fullName(input.childName) };
}

export function rename(record: RegistrationRecord, next: string): RegistrationInput {
  return normalize({ eventId: record.eventId, childName: next });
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
  return [record.childName, EVENT_MAP[record.eventId].name]
    .some((value) => value.toLocaleLowerCase().includes(term.trim().toLocaleLowerCase()));
}

export function eventSummary(records: RegistrationRecord[], event: SportsEvent) {
  const list = groupByEvent(records, event);
  const count = event.maxSlots === null
    ? '已确认 ' + list.length + ' 人'
    : list.length + '/' + event.maxSlots + ' ' + event.unit;
  return { count };
}

export function formatWeChatSummary(records: RegistrationRecord[]) {
  const lines = ['阳光田园亲子运动会 · 报名接龙'];
  for (const category of EVENT_CATEGORIES) {
    lines.push('', '🌱 ' + category.title);
    for (const event of category.events) {
      const { count } = eventSummary(records, event);
      lines.push(event.name + '  ' + count);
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
    ['运动项目', '孩子全名', '报名时间（北京时间）', '更新时间（北京时间）'],
    ...records.map((r) => [
      EVENT_MAP[r.eventId].name, r.childName,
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
