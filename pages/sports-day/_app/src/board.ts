import { EVENT_MAP, type RegistrationInput, type RegistrationRecord } from './data/events';
import { CLOSED, normalize, nextSlot, SignupError, STALE } from './data/signup';

export type Change = { record: RegistrationRecord; input?: RegistrationInput };
export type Snapshot = { records: RegistrationRecord[]; open: boolean; synced: boolean };
export type Observe = (state: Snapshot) => void;
export interface Board {
  watch: (update: Observe, error: (error: unknown) => void) => () => void;
  create: (input: RegistrationInput) => Promise<void>;
  change: (changes: Change[]) => Promise<void>;
  manage?: { setOpen: (open: boolean) => Promise<void>; leave: () => Promise<void>; code: string };
}

export type Mode = 'preview' | 'class' | 'admin';
export type Route = { mode: Mode; code?: string };
export function route(hash: string): Route {
  const value = hash.slice(1);
  if (value === 'admin') return { mode: 'admin' };
  if (value === 'join' || value.startsWith('join=')) {
    // 一些分享应用把来源参数追加到了 URL 片段之后。
    const code = new URLSearchParams(value.split('?')[0]).get('join') ?? '';
    return { mode: 'class', code: /^[a-f0-9]{36}$/.test(code) ? code : undefined };
  }
  return { mode: 'preview' };
}

// 公开入口使用隔离的体验数据。正式链接不降级到本机存储。
const previewKey = 'sunny_sports_practice_v2';
export function previewBoard(): Board {
  let notify: Observe | undefined;
  const read = (): RegistrationRecord[] => {
    try {
      const entries = JSON.parse(localStorage.getItem(previewKey) || '[]');
      return Array.isArray(entries) ? entries.filter((r) => r && Object.hasOwn(EVENT_MAP, r.eventId)) : [];
    } catch {
      return [];
    }
  };
  const refresh = () => notify?.({ records: read(), open: true, synced: true });
  function commit(records: RegistrationRecord[]) {
    try {
      localStorage.setItem(previewKey, JSON.stringify(records));
    } catch {
      throw new SignupError('浏览器禁用了本机存储，试填无法保存。');
    }
    refresh();
  }
  return {
    watch(update) {
      notify = update;
      refresh();
      window.addEventListener('storage', refresh);
      return () => window.removeEventListener('storage', refresh);
    },
    async create(input) {
      const value = normalize(input);
      const all = read();
      const id = nextSlot(EVENT_MAP[value.eventId], new Set(all.map((r) => r.id)), () =>
        crypto.getRandomValues(new Uint32Array(4)).join(''));
      const now = Date.now();
      commit([...all, { ...value, id, mine: true, createdAtMs: now, updatedAtMs: now, version: String(now) }]);
    },
    async change(changes) {
      const all = read();
      for (const { record, input } of changes) {
        const i = all.findIndex((r) => r.id === record.id && r.version === record.version);
        if (i < 0) throw new SignupError(STALE);
        if (!input) all.splice(i, 1);
        else all[i] = { ...all[i], ...normalize(input), updatedAtMs: Date.now(), version: String(Date.now()) };
      }
      commit(all);
    },
  };
}

export function explain(error: unknown): string {
  if (error instanceof SignupError) return error.message;
  const code = (error as { code?: string })?.code;
  if (code === 'permission-denied') return '没有操作权限或报名状态已变化，请刷新后再试。';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '登录已取消。';
  if (code === 'auth/popup-blocked') return '浏览器拦截了登录窗口，请在系统浏览器里打开。';
  return '暂时无法连接报名服务，请检查网络后重试。';
}

export function requireOpen(open: boolean, admin: boolean) {
  if (!open && !admin) throw new SignupError(CLOSED);
}
