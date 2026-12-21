import { after, before, beforeEach, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc, collection, setDoc, getDoc, getDocs, deleteDoc, serverTimestamp, writeBatch, updateDoc, where, query,
  type Firestore,
} from 'firebase/firestore';
import { ALL_EVENTS, type SportsEvent } from '../src/data/events';

const code = 'd'.repeat(36);
const base = 'days/' + code;
const key = 'relay_crawl-1';
const email = 'organizer@example.test';
const organizer = { email, email_verified: true, firebase: { sign_in_provider: 'google.com', identities: {} } } as const;
let env: RulesTestEnvironment;
let alice: Firestore;
let bob: Firestore;
let manager: Firestore;

before(async () => {
  process.env.no_grpc_proxy = '127.0.0.1,localhost';
  if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:18080') throw Error('仅可运行于本机模拟器');
  env = await initializeTestEnvironment({
    projectId: 'demo-sports-day',
    firestore: { rules: await readFile('firestore.rules', 'utf8') },
  });
  alice = env.authenticatedContext('alice').firestore() as unknown as Firestore;
  bob = env.authenticatedContext('bob').firestore() as unknown as Firestore;
  manager = env.authenticatedContext('manager', organizer).firestore() as unknown as Firestore;
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore;
    await setDoc(doc(db, base), { open: true });
    await setDoc(doc(db, 'settings/organizer'), { email, code });
  });
});
after(async () => env?.cleanup());

const entry = (db: Firestore, id = key) => doc(db, base, 'entries', id);
const publicCard = (db: Firestore, id = key) => doc(db, base, 'roster', id);
const card = (event?: SportsEvent) => ({
  eventId: event?.id ?? 'relay_crawl',
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
});

function signup(db: Firestore, id = key, options: Record<string, unknown> = {}, shared: Record<string, unknown> = {}, event?: SportsEvent) {
  const data = { ...card(event), childName: options.childName ?? '王小星', ...shared };
  const batch = writeBatch(db);
  batch.set(entry(db, id), { ownerId: 'alice', childName: '王小星', card: data, ...options });
  batch.set(publicCard(db, id), data);
  return batch.commit();
}
function remove(db: Firestore) {
  const batch = writeBatch(db);
  batch.delete(entry(db));
  batch.delete(publicCard(db));
  return batch.commit();
}

test('signed-out users, invalid links and global listing have no access', async () => {
  const guest = env.unauthenticatedContext().firestore() as unknown as Firestore;
  await assertFails(getDocs(collection(guest, base, 'roster')));
  await assertFails(signup(guest));
  await assertFails(getDocs(collection(alice, 'days')));
  await assertFails(getDocs(collection(alice, 'days', 'e'.repeat(36), 'roster')));
  await assertFails(setDoc(doc(alice, 'days', code), { open: true }));
  await assertFails(setDoc(doc(alice, 'other/path'), { open: true }));
});

test('owners can see their details, the class can only read public cards', async () => {
  await assertSucceeds(signup(alice));
  await assertSucceeds(getDoc(entry(alice)));
  await assertSucceeds(getDocs(query(collection(alice, base, 'entries'), where('ownerId', '==', 'alice'))));
  await assertSucceeds(getDoc(publicCard(bob)));
  await assertFails(getDoc(entry(bob)));
  await assertFails(getDocs(collection(alice, base, 'entries')));
  await assertFails(getDocs(query(collection(bob, base, 'entries'), where('ownerId', '==', 'alice'))));
  await assertFails(remove(bob));
  await assertFails(signup(bob, key, { ownerId: 'bob' }));
  await assertSucceeds(remove(alice));
  await assertSucceeds(signup(bob, key, { ownerId: 'bob' }));
});

test('every event permits the exact prescribed slots, including the last one', async () => {
  for (const childName of ['乐乐', '小明', '张明妈妈', '王老师', '林', 'A-1']) {
    await assertSucceeds(signup(alice, key, { childName }));
    await assertSucceeds(remove(alice));
  }
  await assertSucceeds(signup(alice, key, { childName: '张明' }));
  await assertSucceeds(remove(alice));
  await assertSucceeds(signup(alice, key, { childName: 'Ada Lee' }));
  await assertSucceeds(remove(alice));
  for (const event of ALL_EVENTS) {
    if (event.maxSlots === null) {
      await assertSucceeds(signup(alice, event.id + '-' + 'A'.repeat(20), {}, {}, event));
      await assertFails(signup(alice, event.id + '-1', {}, {}, event));
    } else {
      await assertSucceeds(signup(alice, event.id + '-' + event.maxSlots, {}, {}, event));
      await assertFails(signup(alice, event.id + '-' + (event.maxSlots + 1), {}, {}, event));
    }
  }
});

test('rejects invalid roles, oversized values, spoofed owners, dates, unknown keys and private fields on the public card', async () => {
  for (const bad of [{ ownerId: 'bob' }, { childName: ' ' }, { childName: 'x'.repeat(129) },
    { note: '' }, { relationship: '爸爸' }, { isAdmin: true }]) {
    await assertFails(signup(alice, key, bad));
  }
  for (const bad of [{ eventId: 'invalid' }, { participantName: '王小星' }, {childName: '另一人'}, { participantRole: 'teacher' },
    { createdAt: new Date(0) }, { updatedAt: new Date(0) }, { note: '泄露' }, { ownerId: 'alice' }]) {
    await assertFails(signup(alice, key, {}, bad));
  }
  await assertFails(signup(alice, 'X'.repeat(200)));
  await assertFails(signup(alice, 'relay_seed-1'));
});

test('one-sided writes, owner transfers and post-deadline edits are blocked', async () => {
  await assertFails(setDoc(publicCard(alice), card()));
  await assertFails(setDoc(entry(alice), { childName: '小星', ownerId: 'alice', note: '', card: card() }));
  await assertSucceeds(signup(alice));
  const old = (await getDoc(publicCard(alice))).data()!;
  const updated = { ...old, updatedAt: serverTimestamp() };
  await assertFails(updateDoc(entry(alice), { note: '试图单独改备注' }));
  await assertFails(deleteDoc(publicCard(alice)));
  await assertFails(deleteDoc(entry(alice)));
  await assertFails(signup(alice, key, { ownerId: 'bob' }, updated));
  await assertSucceeds(signup(alice, key, {}, updated));
  await assertFails(updateDoc(doc(alice, base), { open: false }));
  await assertFails(updateDoc(doc(manager, base), { open: false }));
  await env.withSecurityRulesDisabled(async ctx => {
    await updateDoc(doc(ctx.firestore() as unknown as Firestore, base), { open: false });
  });
  await assertFails(remove(alice));
  await assertFails(signup(alice, 'relay_cart-1', {}, { eventId: 'relay_cart' }));
  await assertFails(remove(manager));
});

test('former organizer credentials grant no special access', async () => {
  await assertSucceeds(signup(alice));
  for (const token of [{ ...organizer, email_verified: false }, { ...organizer, email: 'other@example.test' },
    { ...organizer, firebase: { sign_in_provider: 'password', identities: {} } } as const]) {
    const other = env.authenticatedContext('other', token).firestore() as unknown as Firestore;
    await assertFails(getDoc(doc(other, 'settings/organizer')));
    await assertFails(getDoc(entry(other)));
    await assertFails(updateDoc(doc(other, 'settings/organizer'), { email: token.email }));
  }
  await assertFails(getDoc(doc(manager, 'settings/organizer')));
  await assertFails(getDocs(collection(manager, base, 'entries')));
  await assertFails(updateDoc(doc(manager, 'settings/organizer'), { code: 'abc' }));
});

test('shared editing is opt-in, protects private IDs and stops at closing time', async () => {
  await assertSucceeds(signup(alice));
  const enable = async (open: boolean) => env.withSecurityRulesDisabled(async ctx => {
    await updateDoc(doc(ctx.firestore() as unknown as Firestore, base), { sharedEdits: true, open });
  });
  await assertFails(updateDoc(doc(bob, base), { sharedEdits: true }));
  await assertFails(remove(bob));
  await enable(true);
  await assertFails(getDoc(entry(bob)));
  const old = (await getDoc(publicCard(bob))).data()!;
  const updated = { ...old, childName: '李四', updatedAt: serverTimestamp() };
  await assertFails(signup(bob, key, { ownerId: 'bob', childName: '李四' }, updated));
  await assertFails(deleteDoc(entry(bob)));
  const batch = writeBatch(bob);
  batch.update(entry(bob), { childName: '李四', card: updated });
  batch.set(publicCard(bob), updated);
  await assertSucceeds(batch.commit());
  await enable(false);
  await assertFails(remove(bob));
  await enable(true);
  await assertSucceeds(remove(bob));
});
