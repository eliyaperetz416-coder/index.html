// Security drills (eliya, 2026-12-04): "a hacker tries to break in" and "an intruder is
// already inside". Every scenario runs five times, each round with a different list,
// attacker and code, against the real rules in the emulator.
//   npm run test:rules
import { test, before, beforeEach, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc, getDocs, collection, query, where,
  writeBatch, arrayUnion, arrayRemove, serverTimestamp, deleteField,
} from 'firebase/firestore';

const ROUNDS = 5;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomCode = () => Array.from({ length: 8 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-drills',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
after(async () => { await env.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); });

const as = (uid) => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();

// One round's world: a family list (owner + member) with items, history, a template and
// a code, plus the owner's private first-run answers.
async function world(round) {
  const w = { owner: `owner${round}`, member: `member${round}`, list: `list${round}`, code: randomCode(), attacker: `attacker${round}` };
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'lists', w.list), {
      name: 'בית', code: w.code, ownerUid: w.owner, members: [w.owner, w.member], schemaVersion: 2,
      memberNames: { [w.owner]: 'אמא', [w.member]: 'דני' }, createdAt: new Date(),
    });
    await setDoc(doc(db, 'joinCodes', w.code), { listId: w.list, createdBy: w.owner, createdAt: new Date() });
    await setDoc(doc(db, 'lists', w.list, 'items', 'i1'), { name: 'חלב', catKey: 'dairy', bought: false, boughtAt: null, createdAt: 1, createdBy: w.owner });
    await setDoc(doc(db, 'lists', w.list, 'history', '2026-12'), { entries: [{ name: 'לחם', catKey: 'bakery', timestamp: 1 }] });
    await setDoc(doc(db, 'lists', w.list, 'templates', 't1'), { name: 'שבת', items: [], createdBy: w.owner, createdAt: 1 });
    await setDoc(doc(db, 'users', w.owner), { name: 'אמא', consentAt: new Date(), consentVersion: '2026-12-04', marketing: false });
  });
  return w;
}

function joinBatch(db, uid, listId, code, extra = {}) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'lists', listId, 'joins', uid), { code, at: serverTimestamp() });
  batch.update(doc(db, 'lists', listId), { members: arrayUnion(uid), ...extra });
  return batch.commit();
}

const item = (uid, over = {}) => ({ name: 'x', catKey: 'other', bought: false, boughtAt: null, createdAt: 1, createdBy: uid, ...over });

for (let round = 1; round <= ROUNDS; round++) {
  // ================= Drill 2: a hacker from outside tries to get in =================
  test(`hacker ${round}/5: without signing in, nothing at all can be read or written`, async () => {
    const w = await world(round);
    const db = anon();
    await assertFails(getDoc(doc(db, 'lists', w.list)));
    await assertFails(getDocs(collection(db, 'lists', w.list, 'items')));
    await assertFails(getDoc(doc(db, 'joinCodes', w.code)));
    await assertFails(getDoc(doc(db, 'users', w.owner)));
    await assertFails(setDoc(doc(db, 'lists', w.list, 'items', 'evil'), item('x')));
  });

  test(`hacker ${round}/5: signed in, cannot find, list or guess other people's lists`, async () => {
    const w = await world(round);
    const db = as(w.attacker);
    await assertFails(getDoc(doc(db, 'lists', w.list)));
    await assertFails(getDocs(collection(db, 'lists')));
    await assertFails(getDocs(query(collection(db, 'lists'), where('code', '==', w.code))));
    await assertFails(getDocs(query(collection(db, 'lists'), where('members', 'array-contains', w.owner))));
    await assertFails(getDocs(collection(db, 'joinCodes')));
    // Guessing codes: 30 random tries find nothing (32^8 possible codes).
    let found = 0;
    for (let i = 0; i < 30; i++) if ((await getDoc(doc(db, 'joinCodes', randomCode()))).exists()) found++;
    if (found) throw new Error(`a random code hit a list ${found} times`);
  });

  test(`hacker ${round}/5: cannot sneak into a list without its current code`, async () => {
    const w = await world(round);
    const db = as(w.attacker);
    await assertFails(updateDoc(doc(db, 'lists', w.list), { members: arrayUnion(w.attacker) }));
    await assertFails(joinBatch(db, w.attacker, w.list, randomCode()));
    await assertFails(joinBatch(db, w.attacker, w.list, w.code, { ownerUid: w.attacker }));
    await assertFails(joinBatch(db, w.attacker, w.list, w.code, { members: arrayUnion(w.attacker, 'friend') }));
    await assertFails(setDoc(doc(db, 'lists', w.list, 'joins', w.member), { code: w.code, at: serverTimestamp() }));
  });

  test(`hacker ${round}/5: cannot read anyone's private data or write into other lists`, async () => {
    const w = await world(round);
    const db = as(w.attacker);
    await assertFails(getDoc(doc(db, 'users', w.owner)));
    await assertFails(getDocs(collection(db, 'users')));
    await assertFails(setDoc(doc(db, 'users', w.owner), { name: 'פורץ', consentAt: new Date(), consentVersion: 'x', marketing: true }));
    for (const sub of ['items', 'history', 'templates', 'joins']) await assertFails(getDocs(collection(db, 'lists', w.list, sub)));
    await assertFails(setDoc(doc(db, 'lists', w.list, 'items', 'evil'), item(w.attacker)));
    await assertFails(deleteDoc(doc(db, 'lists', w.list, 'items', 'i1')));
    await assertFails(deleteDoc(doc(db, 'lists', w.list)));
    await assertFails(deleteDoc(doc(db, 'joinCodes', w.code)));
  });

  test(`hacker ${round}/5: cannot create junk: fake owners, forged authors, huge or odd data`, async () => {
    const w = await world(round);
    const db = as(w.attacker);
    const list = (over) => ({ name: 'x', code: randomCode(), ownerUid: w.attacker, members: [w.attacker], schemaVersion: 2, createdAt: serverTimestamp(), ...over });
    await assertFails(setDoc(doc(db, 'lists', `fake${round}`), list({ ownerUid: w.owner })));
    await assertFails(setDoc(doc(db, 'lists', `fake${round}`), list({ members: [w.attacker, w.owner] })));
    await assertFails(setDoc(doc(db, 'lists', `fake${round}`), list({ admin: true })));
    await assertFails(setDoc(doc(db, 'lists', `fake${round}`), list({ name: 'x'.repeat(101) })));
    // In their own list: still no forged author, no giant or odd items.
    await assertSucceeds(setDoc(doc(db, 'lists', `own${round}`), list({})));
    await assertFails(setDoc(doc(db, 'lists', `own${round}`, 'items', 'a'), item(w.owner)));
    await assertFails(setDoc(doc(db, 'lists', `own${round}`, 'items', 'b'), item(w.attacker, { name: 'x'.repeat(201) })));
    await assertFails(setDoc(doc(db, 'lists', `own${round}`, 'items', 'c'), item(w.attacker, { script: '<script>' })));
    await assertFails(setDoc(doc(db, 'lists', `own${round}`, 'items', 'x'.repeat(65)), item(w.attacker)));
    // A code can never be pointed at someone else's list.
    await assertFails(setDoc(doc(db, 'joinCodes', randomCode()), { listId: w.list, createdBy: w.attacker, createdAt: serverTimestamp() }));
  });

  // ================= Drill 3: an intruder is already inside the list =================
  test(`intruder ${round}/5: what a member CAN do (the damage to watch for)`, async () => {
    const w = await world(round);
    const db = as(w.member);
    // A member shares the list, so they can change its contents. This is the blast radius.
    await assertSucceeds(deleteDoc(doc(db, 'lists', w.list, 'items', 'i1')));
    await assertSucceeds(updateDoc(doc(db, 'lists', w.list), { name: 'נפרץ' }));
    await assertSucceeds(setDoc(doc(db, 'lists', w.list, 'history', '2026-12'), { entries: [] }));
    await assertSucceeds(deleteDoc(doc(db, 'lists', w.list, 'templates', 't1')));
  });

  test(`intruder ${round}/5: a member cannot take over, lock others out or reach beyond the list`, async () => {
    const w = await world(round);
    const db = as(w.member);
    const ref = doc(db, 'lists', w.list);
    await assertFails(updateDoc(ref, { ownerUid: w.member }));
    await assertFails(updateDoc(ref, { code: randomCode() }));
    await assertFails(updateDoc(ref, { members: arrayRemove(w.owner) }));
    await assertFails(updateDoc(ref, { members: [w.member] }));
    await assertFails(updateDoc(ref, { [`memberNames.${w.owner}`]: 'גנב' }));
    await assertFails(deleteDoc(ref));
    await assertFails(deleteDoc(doc(db, 'joinCodes', w.code)));
    await assertFails(deleteDoc(doc(db, 'lists', w.list, 'history', '2026-12')));
    await assertFails(getDoc(doc(db, 'users', w.owner)));
  });

  test(`intruder ${round}/5: the owner removes them; their access ends at once`, async () => {
    const w = await world(round);
    const owner = as(w.owner);
    await assertSucceeds(updateDoc(doc(owner, 'lists', w.list), { members: arrayRemove(w.member), [`memberNames.${w.member}`]: deleteField() }));
    const db = as(w.member);
    await assertFails(getDoc(doc(db, 'lists', w.list)));
    await assertFails(getDocs(collection(db, 'lists', w.list, 'items')));
    await assertFails(setDoc(doc(db, 'lists', w.list, 'items', 'back'), item(w.member)));
    await assertFails(updateDoc(doc(db, 'lists', w.list), { members: arrayUnion(w.member) }));
  });

  test(`intruder ${round}/5: once the code is replaced, the old code does not let them back`, async () => {
    const w = await world(round);
    const owner = as(w.owner);
    await assertSucceeds(updateDoc(doc(owner, 'lists', w.list), { members: arrayRemove(w.member) }));
    const fresh = randomCode();
    const batch = writeBatch(owner);
    batch.update(doc(owner, 'lists', w.list), { code: fresh });
    batch.delete(doc(owner, 'joinCodes', w.code));
    batch.set(doc(owner, 'joinCodes', fresh), { listId: w.list, createdBy: w.owner, createdAt: serverTimestamp() });
    await assertSucceeds(batch.commit());
    await assertFails(joinBatch(as(w.member), w.member, w.list, w.code));
    await assertFails(setDoc(doc(as(w.member), 'joinCodes', w.code), { listId: w.list, createdBy: w.member, createdAt: serverTimestamp() }));
  });

  test(`intruder ${round}/5: removing is for the owner only, one person at a time, never the owner`, async () => {
    const w = await world(round);
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'lists', w.list), { members: [w.owner, w.member, w.attacker] });
    });
    // A member cannot remove someone else, not even with a "names" trick.
    await assertFails(updateDoc(doc(as(w.attacker), 'lists', w.list), { members: arrayRemove(w.member) }));
    await assertFails(updateDoc(doc(as(w.attacker), 'lists', w.list), { [`memberNames.${w.member}`]: deleteField() }));
    const owner = as(w.owner);
    await assertFails(updateDoc(doc(owner, 'lists', w.list), { members: [w.owner] }));             // two at once
    await assertFails(updateDoc(doc(owner, 'lists', w.list), { members: arrayRemove(w.owner) }));  // the owner
    await assertFails(updateDoc(doc(owner, 'lists', w.list), { members: [w.owner, w.member, 'newcomer'] }));
    // While removing someone, the owner may drop only that person's name.
    await assertFails(updateDoc(doc(owner, 'lists', w.list), { members: arrayRemove(w.attacker), [`memberNames.${w.member}`]: 'x' }));
    await assertSucceeds(updateDoc(doc(owner, 'lists', w.list), { members: arrayRemove(w.attacker), [`memberNames.${w.attacker}`]: deleteField() }));
  });
}

// ============ 2026-12-21 hack test: holes found and closed (each 5x) ============
for (let round = 1; round <= ROUNDS; round++) {
  test(`closed ${round}/5: someone taken out of the list cannot come back with the old code`, async () => {
    const w = await world(round);
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'lists', w.list, 'joins', w.member), { code: w.code, at: new Date() });
    });
    // The owner takes them out and replaces the code in one step.
    const owner = as(w.owner);
    const newCode = randomCode();
    const batch = writeBatch(owner);
    batch.update(doc(owner, 'lists', w.list), { members: arrayRemove(w.member), [`memberNames.${w.member}`]: deleteField(), code: newCode });
    batch.delete(doc(owner, 'joinCodes', w.code));
    batch.set(doc(owner, 'joinCodes', newCode), { listId: w.list, createdBy: w.owner, createdAt: serverTimestamp() });
    await assertSucceeds(batch.commit());
    await assertFails(joinBatch(as(w.member), w.member, w.list, w.code));
    // Even if the old code were still registered somewhere, only the current code opens the list.
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'joinCodes', w.code), { listId: w.list, createdBy: w.owner, createdAt: new Date() });
    });
    await assertFails(joinBatch(as(w.member), w.member, w.list, w.code));
    await assertSucceeds(joinBatch(as(w.attacker), w.attacker, w.list, newCode)); // the new code works
  });

  test(`closed ${round}/5: a member cannot stuff the list or its history with junk`, async () => {
    const w = await world(round);
    const db = as(w.member);
    await assertFails(updateDoc(doc(db, 'lists', w.list), { junk: 'x'.repeat(900000) }));
    await assertFails(updateDoc(doc(db, 'lists', w.list), { name: 'בית', extra: 1 }));
    const bucket = doc(db, 'lists', w.list, 'history', '2026-12');
    await assertFails(setDoc(bucket, { entries: [{ evil: 'x'.repeat(100000) }] }));
    await assertFails(setDoc(bucket, { entries: arrayUnion({ name: 'x'.repeat(5000), catKey: 'other', timestamp: 2 }) }, { merge: true }));
    await assertFails(setDoc(bucket, { entries: arrayUnion({ name: 'a', catKey: 'other', timestamp: 2, evil: 1 }) }, { merge: true }));
    await assertFails(setDoc(doc(db, 'lists', w.list, 'history', '2026-11'), { entries: [{ name: 'a', catKey: 'x', timestamp: 1 }, { name: 'b', catKey: 'x', timestamp: 2 }] }));
    // Normal use still works: tick (add one purchase), untick (remove it), rename, own name.
    const entry = { itemId: 'i1', name: 'חלב', catKey: 'dairy', timestamp: 2 };
    await assertSucceeds(setDoc(bucket, { entries: arrayUnion(entry) }, { merge: true }));
    await assertSucceeds(setDoc(bucket, { entries: arrayRemove(entry) }, { merge: true }));
    await assertSucceeds(setDoc(doc(db, 'lists', w.list, 'history', '2027-01'), { entries: arrayUnion(entry) }, { merge: true }));
    await assertSucceeds(updateDoc(doc(db, 'lists', w.list), { name: 'בית חדש' }));
    await assertSucceeds(updateDoc(doc(db, 'lists', w.list), { [`memberNames.${w.member}`]: 'דני' }));
  });

  test(`closed ${round}/5: the agreement date cannot be faked; changing the name keeps it`, async () => {
    const w = await world(round);
    const db = as(w.attacker);
    const ref = doc(db, 'users', w.attacker);
    const base = { name: 'א', consentVersion: '2026-12-04', marketing: false };
    await assertFails(setDoc(ref, { ...base, consentAt: new Date('2001-01-01') }));
    await assertFails(setDoc(ref, { ...base, consentAt: serverTimestamp(), marketing: true, marketingAt: new Date('2001-01-01') }));
    await assertSucceeds(setDoc(ref, { ...base, consentAt: serverTimestamp(), marketing: true, marketingAt: serverTimestamp() }));
    const saved = (await getDoc(ref)).data();
    await assertSucceeds(setDoc(ref, { ...saved, name: 'שם חדש' }));
    await assertFails(setDoc(ref, { ...saved, name: 'שם', consentAt: new Date('2001-01-01') }));
  });
}
