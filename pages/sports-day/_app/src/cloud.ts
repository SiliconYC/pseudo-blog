import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence, connectAuthEmulator, getAuth,
  indexedDBLocalPersistence, initializeAuth, inMemoryPersistence,
  signInAnonymously, type User,
} from 'firebase/auth';
import {
  collection, connectFirestoreEmulator, disableNetwork, enableNetwork, doc, getFirestore, onSnapshot,
  runTransaction, serverTimestamp, type DocumentData, type Firestore, Timestamp,
} from 'firebase/firestore';
import config from './firebase.web.json';
import { EVENT_MAP, type RegistrationInput, type RegistrationRecord } from './data/events';
import { nextSlot, normalize, SignupError, STALE } from './data/signup';
import { requireOpen, type Board, type Change, type Route } from './board';

declare const __EMULATOR__: boolean;

function services() {
  const name = 'sunny-family';
  const existing = getApps().some((app) => app.name === name);
  const app = existing ? getApp(name) : initializeApp(__EMULATOR__ ? {
    projectId: 'demo-sports-day', apiKey: 'demo-key', appId: 'demo-app', authDomain: 'localhost',
  } : config, name);
  // 家长无需第三方登录弹窗，移动端也无需在首屏探测 Google 登录 iframe。
  const auth = existing ? getAuth(app) : initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence],
  });
  const db = getFirestore(app);
  if (__EMULATOR__ && !existing) {
    connectAuthEmulator(auth, 'http://127.0.0.1:19099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 18080);
  }
  return { auth, db };
}

let authPending: Promise<unknown> | undefined;
export async function connect(route: Route): Promise<Board> {
  const code = route.code;
  if (!code) throw new SignupError('班级链接不完整，请重新打开老师分享的链接。');
  const { auth, db } = services();
  await auth.authStateReady();
  if (!auth.currentUser) {
    authPending ??= signInAnonymously(auth).finally(() => { authPending = undefined; });
    await authPending;
  }
  if (!/^[a-f0-9]{36}$/.test(code) || !auth.currentUser) {
    throw new SignupError('班级链接无效，请联系老师。');
  }
  return firebaseBoard(db, auth.currentUser, code);
}

function version(value: Timestamp) {
  return value.seconds + '.' + value.nanoseconds;
}

export function firebaseBoard(db: Firestore, user: User, code: string): Board {
  const day = doc(db, 'days', code);
  const entries = collection(day, 'entries');
  const roster = collection(day, 'roster');
  let active = false;
  const cards = new Map<string, DocumentData>();
  let publish = () => {};
  const pending = new Map<string, () => void>();
  const base = 'projects/' + db.app.options.projectId + '/databases/(default)/documents';
  const host = __EMULATOR__ ? 'http://127.0.0.1:18080' : 'https://firestore.googleapis.com';
  const endpoint = host + '/v1/' + base;
  const path = base + '/days/' + code;
  const uncertain = '尚未确认报名结果，请联网后核对名单。';

  // 用服务端时间与推送版本对齐，防止迟到的响应覆盖较新的名单。
  function accept(id: string, data: DocumentData) {
    if (cards.get(id)?.updatedAt.toMillis() > data.updatedAt.toMillis()) return;
    cards.set(id, data);
    publish();
  }

  function readTime(value: string) {
    return Timestamp.fromMillis(Date.parse(value));
  }

  async function reserve(id: string, input: RegistrationInput, token: string) {
    const childName = { stringValue: input.childName };
    const card = { childName, eventId: { stringValue: input.eventId } };
    const writes = ['entries', 'roster'].map((collection, i) => ({
      update: {
        name: path + '/' + collection + '/' + id,
        fields: i ? card : { ownerId: { stringValue: user.uid }, childName, card: { mapValue: { fields: card } } },
      },
      currentDocument: { exists: false },
      updateTransforms: ['createdAt', 'updatedAt'].map(field => ({
        fieldPath: (i ? '' : 'card.') + field, setToServerValue: 'REQUEST_TIME',
      })),
    }));
    const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8500);
    const confirmed = () => cards.get(id)?.childName === input.childName;
    // 推送先到时，无需等迟到的 HTTP 回执。
    pending.set(id, () => { if (confirmed()) controller.abort(); });
    try {
      const result = await fetch(endpoint + ':commit', {
        method: 'POST', headers, body: JSON.stringify({ writes }), signal: controller.signal,
      });
      if (result.status === 409) {
        // 另一端可能正以同名提交。先读回冲突席位，再决定是否换席。
        if (!cards.has(id)) {
          const current = await fetch(host + '/v1/' + path + '/roster/' + id, {
            headers, signal: controller.signal, cache: 'no-store',
          });
          if (!current.ok) throw new SignupError(uncertain);
          const { fields } = await current.json();
          accept(id, {
            eventId: fields.eventId.stringValue, childName: fields.childName.stringValue,
            createdAt: readTime(fields.createdAt.timestampValue), updatedAt: readTime(fields.updatedAt.timestampValue),
          });
        }
        return confirmed();
      }
      if (result.status === 403) throw new SignupError('未能报名，请核对活动是否已截止。');
      if (!result.ok) throw new SignupError(uncertain);
      const body = await result.json();
      const stamp = readTime(body.writeResults[1].transformResults[0].timestampValue);
      accept(id, { ...input, createdAt: stamp, updatedAt: stamp });
      return true;
    } catch (error) {
      if (confirmed()) return true;
      if (error instanceof SignupError) throw error;
      throw new SignupError(uncertain);
    } finally {
      pending.delete(id);
      clearTimeout(timer);
    }
  }

  const cardFor = (input: RegistrationInput, createdAt: unknown) => ({
    eventId: input.eventId, childName: input.childName,
    createdAt, updatedAt: serverTimestamp(),
  });

  async function apply(changes: Change[]) {
    await runTransaction(db, async (tx) => {
      const snapshots = await Promise.all(changes.map(({ record }) => tx.get(doc(roster, record.id))));
      changes.forEach(({ record, input }, i) => {
        const data = snapshots[i].data();
        if (!data || data.childName !== record.childName || version(data.updatedAt) !== record.version) {
          throw new SignupError(STALE);
        }
        const shared = snapshots[i].ref;
        const personal = doc(entries, record.id);
        if (input) {
          const clean = normalize(input);
          const card = cardFor(clean, data.createdAt);
          // 只读共享接龙的姓名和版本，不读取或改写其他浏览器的匿名标识。
          tx.update(personal, { childName: clean.childName, card });
          tx.set(shared, card);
        } else {
          tx.delete(personal);
          tx.delete(shared);
        }
      });
    });
  }

  return {
    watch(update, error) {
      let hasRoster = false;
      const fresh = [false, false];
      let hasBoard = false;
      let stopped = false;
      let connected = false;
      let reconnect: number | undefined;
      // 曾经在线却持续只收到缓存时，重建推送连接，不清空已确认的名单或输入。
      function checkConnection(synced: boolean) {
        if (synced) {
          connected = true;
          clearTimeout(reconnect);
          reconnect = undefined;
        } else if (connected && reconnect === undefined && navigator.onLine) {
          reconnect = window.setTimeout(() => {
            if (stopped || !navigator.onLine || fresh.every(Boolean)) return;
            connected = false;
            void disableNetwork(db).then(() => enableNetwork(db)).catch(fail);
          }, 1800);
        }
      }
      publish = () => {
        if (stopped || !hasBoard || !hasRoster) return;
        const records: RegistrationRecord[] = [];
        for (const [id, card] of cards) {
          records.push({
            id, eventId: card.eventId, createdAtMs: card.createdAt.toMillis(),
            updatedAtMs: card.updatedAt.toMillis(), version: version(card.updatedAt),
            childName: card.childName ?? '', mine: false,
          });
        }
        records.sort((a, b) => a.createdAtMs - b.createdAtMs || a.id.localeCompare(b.id));
        const synced = fresh.every(Boolean);
        checkConnection(synced);
        update({ records, open: active, synced });
      };
      const options = { includeMetadataChanges: true };
      const fail = (reason: unknown) => {
        if (!stopped) error(reason);
        stopped = true;
      };
      const unsubs = [
        onSnapshot(day, options, (snapshot) => {
          if (snapshot.metadata.hasPendingWrites) return;
          if (!snapshot.exists() && !snapshot.metadata.fromCache) {
            fail(new SignupError('班级链接已失效，请联系老师获取新链接。'));
            return;
          }
          hasBoard = snapshot.exists();
          active = snapshot.data()?.open === true;
          fresh[0] = !snapshot.metadata.fromCache;
          publish();
        }, fail),
        onSnapshot(roster, options, (snapshot) => {
          if (snapshot.metadata.hasPendingWrites) return;
          // 仅合入有变化的席位，避免推送暂时落后时抹去刚确认的报名。
          for (const change of snapshot.docChanges()) {
            const item = change.doc;
            if (change.type === 'removed') {
              if ((cards.get(item.id)?.updatedAt.toMillis() ?? 0) <= item.data().updatedAt.toMillis()) cards.delete(item.id);
            } else if (!cards.has(item.id) || cards.get(item.id)!.updatedAt.toMillis() <= item.data().updatedAt.toMillis()) {
              cards.set(item.id, item.data());
              pending.get(item.id)?.();
            }
          }
          hasRoster = true;
          fresh[1] = !snapshot.metadata.fromCache;
          publish();
        }, fail),
      ];
      return () => {
        stopped = true;
        clearTimeout(reconnect);
        unsubs.forEach((unsubscribe) => unsubscribe());
      };
    },

    async create(input) {
      requireOpen(active);
      const clean = normalize(input);
      const event = EVENT_MAP[clean.eventId];
      const randomId = doc(roster).id;
      // 两份记录一次提交且只能新建。冲突时才尝试下一席。
      const occupied = new Set(cards.keys());
      const token = await new Promise<string>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new SignupError('连接超时，未提交报名。')), 6000);
        user.getIdToken().then(resolve, reject).finally(() => clearTimeout(timeout));
      });
      for (;;) {
        if ([...cards.values()].some(c => c.eventId === clean.eventId && c.childName === clean.childName)) return;
        const id = nextSlot(event, occupied, () => randomId);
        if (await reserve(id, clean, token)) return;
        if (event.maxSlots === null) throw new SignupError(uncertain);
        occupied.add(id);
      }
    },

    async change(changes) {
      requireOpen(active);
      // 每项双写会在服务端双向检查 getAfter，分批留出规则文档读取额度。
      for (let start = 0; start < changes.length; start += 8) {
        try {
          const batch = changes.slice(start, start + 8);
          await apply(batch);
          for (const { record, input } of batch) {
            const current = cards.get(record.id);
            if (!input && current && version(current.updatedAt) === record.version) cards.delete(record.id);
          }
          publish();
        } catch (error) {
          if (start) throw new SignupError('前 ' + start + ' 项已处理。请核对最新名单后继续处理其余项目。');
          throw error;
        }
      }
    },
  };
}
