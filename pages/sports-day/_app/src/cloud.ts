import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserSessionPersistence, browserLocalPersistence, connectAuthEmulator, getAuth, GoogleAuthProvider,
  indexedDBLocalPersistence, initializeAuth, inMemoryPersistence, setPersistence,
  signInAnonymously, signInWithPopup, signOut, type Auth,
} from 'firebase/auth';
import {
  collection, connectFirestoreEmulator, doc, getDocFromServer, getFirestore, onSnapshot, query,
  runTransaction, serverTimestamp, where, type DocumentData, type Firestore, type Timestamp,
} from 'firebase/firestore';
import config from './firebase.web.json';
import { EVENT_MAP, type RegistrationInput, type RegistrationRecord } from './data/events';
import { nextSlot, normalize, SignupError, STALE } from './data/signup';
import { requireOpen, type Board, type Change, type Route } from './board';

declare const __EMULATOR__: boolean;

function services(admin: boolean) {
  // 管理员与家长使用独立的身份缓存，老师登录和退出不会改动本机的家庭记录。
  const name = admin ? 'sunny-organizer' : 'sunny-family';
  const existing = getApps().some((app) => app.name === name);
  const app = existing ? getApp(name) : initializeApp(__EMULATOR__ ? {
    projectId: 'demo-sports-day', apiKey: 'demo-key', appId: 'demo-app', authDomain: 'localhost',
  } : config, name);
  // 家长无需第三方登录弹窗，移动端也无需在首屏探测 Google 登录 iframe。
  const auth = existing || admin ? getAuth(app) : initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence],
  });
  const db = getFirestore(app);
  if (__EMULATOR__ && !existing) {
    connectAuthEmulator(auth, 'http://127.0.0.1:19099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 18080);
  }
  return { auth, db };
}

export async function managerLogin() {
  const { auth } = services(true);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  await signInWithPopup(auth, provider);
}

let authPending: Promise<unknown> | undefined;
export async function connect(route: Route): Promise<Board | null> {
  const admin = route.mode === 'admin';
  const { auth, db } = services(admin);
  let code = route.code;
  await auth.authStateReady();
  if (admin) {
    await setPersistence(auth, browserSessionPersistence);
    if (!auth.currentUser) return null;
    try {
      code = (await getDocFromServer(doc(db, 'settings', 'organizer'))).data()?.code;
    } catch (error) {
      if ((error as { code?: string }).code !== 'permission-denied') throw error;
      await signOut(auth);
      throw new SignupError('这个 Google 账号没有管理权限，请使用活动管理员的账号。');
    }
  } else {
    if (!code) throw new SignupError('班级链接不完整，请重新打开老师分享的链接。');
    if (!auth.currentUser) {
      authPending ??= signInAnonymously(auth).finally(() => { authPending = undefined; });
      await authPending;
    }
  }
  if (!code || !/^[a-f0-9]{36}$/.test(code) || !auth.currentUser) {
    throw new SignupError('班级链接无效，请联系老师。');
  }
  return firebaseBoard(db, auth.currentUser.uid, code, admin ? auth : undefined);
}

function version(value: Timestamp) {
  return value.seconds + '.' + value.nanoseconds;
}

export function firebaseBoard(db: Firestore, uid: string, code: string, admin?: Auth): Board {
  const day = doc(db, 'days', code);
  const entries = collection(day, 'entries');
  const roster = collection(day, 'roster');
  let active = false;
  let currentIds = new Set<string>();

  const cardFor = (input: RegistrationInput, createdAt: unknown) => ({
    eventId: input.eventId, participantName: input.participantName, participantRole: input.participantRole,
    createdAt, updatedAt: serverTimestamp(),
  });

  async function apply(changes: Change[]) {
    await runTransaction(db, async (tx) => {
      const snapshots = await Promise.all(changes.map(({ record }) => tx.get(doc(entries, record.id))));
      changes.forEach(({ record, input }, i) => {
        const data = snapshots[i].data();
        if (!data || version(data.card.updatedAt) !== record.version) throw new SignupError(STALE);
        const personal = snapshots[i].ref;
        const shared = doc(roster, record.id);
        if (input) {
          const clean = normalize(input);
          const card = cardFor(clean, data.card.createdAt);
          tx.set(personal, { ownerId: data.ownerId, childName: clean.childName, note: clean.note, card });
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
      let publicCards: Map<string, DocumentData> | undefined;
      let privateEntries: Map<string, DocumentData> | undefined;
      const fresh = [false, false, false];
      let hasBoard = false;
      let stopped = false;
      const publish = () => {
        if (stopped || !hasBoard || !publicCards || !privateEntries) return;
        const records: RegistrationRecord[] = [];
        currentIds = new Set(publicCards.keys());
        for (const [id, card] of publicCards) {
          const entry = privateEntries.get(id);
          // 分开订阅的两份快照可能先后抵达，绝不把旧备注拼给后来占到同一名额的人。
          const own = entry && version(entry.card.updatedAt) === version(card.updatedAt) ? entry : undefined;
          if (admin && !own) return;
          records.push({
            id, eventId: card.eventId, participantName: card.participantName,
            participantRole: card.participantRole, createdAtMs: card.createdAt.toMillis(),
            updatedAtMs: card.updatedAt.toMillis(), version: version(card.updatedAt),
            childName: own?.childName ?? '', note: own?.note ?? '', mine: own?.ownerId === uid,
          });
        }
        records.sort((a, b) => a.createdAtMs - b.createdAtMs || a.id.localeCompare(b.id));
        update({ records, open: active, synced: fresh.every(Boolean) });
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
          publicCards = new Map(snapshot.docs.map((item) => [item.id, item.data()]));
          fresh[1] = !snapshot.metadata.fromCache;
          publish();
        }, fail),
        onSnapshot(admin ? entries : query(entries, where('ownerId', '==', uid)), options, (snapshot) => {
          if (snapshot.metadata.hasPendingWrites) return;
          privateEntries = new Map(snapshot.docs.map((item) => [item.id, item.data()]));
          fresh[2] = !snapshot.metadata.fromCache;
          publish();
        }, fail),
      ];
      return () => {
        stopped = true;
        unsubs.forEach((unsubscribe) => unsubscribe());
      };
    },

    async create(input) {
      requireOpen(active, Boolean(admin));
      const clean = normalize(input);
      const event = EVENT_MAP[clean.eventId];
      const randomId = doc(roster).id;
      // 并发下 Firestore 会重放事务。只读拟占用的空位，冲突时再试下一席。
      await runTransaction(db, async (tx) => {
        const occupied = new Set(currentIds);
        let id = nextSlot(event, occupied, () => randomId);
        while (event.maxSlots !== null && (await tx.get(doc(roster, id))).exists()) {
          occupied.add(id);
          id = nextSlot(event, occupied, () => randomId);
        }
        const card = cardFor(clean, serverTimestamp());
        tx.set(doc(entries, id), { ownerId: uid, childName: clean.childName, note: clean.note, card });
        tx.set(doc(roster, id), card);
      });
    },

    async change(changes) {
      requireOpen(active, Boolean(admin));
      // 每项双写会在服务端双向检查 getAfter，分批留出规则文档读取额度。
      for (let start = 0; start < changes.length; start += 8) {
        try {
          await apply(changes.slice(start, start + 8));
        } catch (error) {
          if (start) throw new SignupError('前 ' + start + ' 项已处理。请核对最新名单后继续处理其余项目。');
          throw error;
        }
      }
    },

    manage: admin ? {
      code,
      async setOpen(open) {
        await runTransaction(db, async (tx) => {
          const snapshot = await tx.get(day);
          if (!snapshot.exists()) throw new SignupError('未找到活动。');
          tx.update(day, { open });
        });
      },
      leave: () => signOut(admin),
    } : undefined,
  };
}
