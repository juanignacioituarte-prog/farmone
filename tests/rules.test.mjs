// Tests for ../firestore.rules. Run from the repo folder:
//   firebase emulators:exec --only firestore "npm --prefix tests test"
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import {
    initializeTestEnvironment, assertSucceeds, assertFails,
} from '@firebase/rules-unit-testing';
import {
    doc, getDoc, setDoc, updateDoc, deleteDoc, collectionGroup, query, where, getDocs, writeBatch,
} from 'firebase/firestore';

let env;
const JUANI = { email: 'juanignacioituarte@gmail.com', email_verified: true };
const user = (email) => ({ email, email_verified: true });

before(async () => {
    env = await initializeTestEnvironment({
        projectId: 'farmone-rules-test',
        firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
    });
});
after(async () => { await env.cleanup(); });

beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await setDoc(doc(db, 'farms/a'), { name: 'Farm A', modules: { fert: true } });
        await setDoc(doc(db, 'farms/b'), { name: 'Farm B', modules: {} });
        await setDoc(doc(db, 'farms/a/members/adm'), { uid: 'adm', email: 'adm@x.nz', role: 'admin' });
        await setDoc(doc(db, 'farms/a/members/wrk'), { uid: 'wrk', email: 'wrk@x.nz', role: 'worker' });
        await setDoc(doc(db, 'farms/a/members/vw'), { uid: 'vw', email: 'vw@x.nz', role: 'viewer' });
        await setDoc(doc(db, 'farms/b/members/wrk'), { uid: 'wrk', email: 'wrk@x.nz', role: 'admin' });
        await setDoc(doc(db, 'farms/a/paddocks/p1'), { name: 'W5' });
        await setDoc(doc(db, 'invites/new@x.nz'), { farm: 'a', role: 'worker' });
    });
});

const as = (uid, token) => env.authenticatedContext(uid, token).firestore();

test('strangers and people of other farms see nothing', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'farms/a')));
    await assertFails(getDoc(doc(as('zz', user('zz@x.nz')), 'farms/a')));
    await assertFails(getDoc(doc(as('adm', user('adm@x.nz')), 'farms/b')));
    await assertFails(getDoc(doc(as('adm', user('adm@x.nz')), 'farms/b/members/wrk')));
});

test('viewer reads only', async () => {
    const db = as('vw', user('vw@x.nz'));
    await assertSucceeds(getDoc(doc(db, 'farms/a')));
    await assertSucceeds(getDoc(doc(db, 'farms/a/paddocks/p1')));
    await assertFails(setDoc(doc(db, 'farms/a/farmwalks/w1'), { date: '2026-12-18' }));
    await assertFails(updateDoc(doc(db, 'farms/a'), { name: 'x' }));
});

test('worker saves farm data, not farm info or members', async () => {
    const db = as('wrk', user('wrk@x.nz'));
    await assertSucceeds(setDoc(doc(db, 'farms/a/farmwalks/w1'), { date: '2026-12-18' }));
    await assertSucceeds(setDoc(doc(db, 'farms/a/fert/spreads/list/s1'), { kg: 40 }));
    await assertFails(updateDoc(doc(db, 'farms/a'), { name: 'x' }));
    await assertFails(setDoc(doc(db, 'farms/a/members/vw'), { uid: 'vw', email: 'vw@x.nz', role: 'admin' }));
});

test('role is per farm: worker on A, admin on B', async () => {
    const db = as('wrk', user('wrk@x.nz'));
    await assertFails(updateDoc(doc(db, 'farms/a'), { name: 'x' }));
    await assertSucceeds(updateDoc(doc(db, 'farms/b'), { name: 'B2' }));
});

test('admin: users and farm info, worker jobs, but never modules', async () => {
    const db = as('adm', user('adm@x.nz'));
    await assertSucceeds(updateDoc(doc(db, 'farms/a'), { name: 'A2' }));
    await assertFails(updateDoc(doc(db, 'farms/a'), { modules: { fert: true, silage: true } }));
    await assertSucceeds(setDoc(doc(db, 'farms/a/breaks/b1'), { paddock: 'W5' }));
    await assertSucceeds(updateDoc(doc(db, 'farms/a/members/vw'), { role: 'worker' }));
    await assertFails(updateDoc(doc(db, 'farms/a/members/vw'), { role: 'boss' }));
    await assertSucceeds(setDoc(doc(db, 'invites/joe@x.nz'), { farm: 'a', role: 'viewer' }));
    await assertFails(setDoc(doc(db, 'invites/joe@x.nz'), { farm: 'b', role: 'viewer' }));
    await assertFails(setDoc(doc(db, 'farms/c'), { name: 'C' }));
});

test('superuser: every farm, creates farms, sets modules', async () => {
    const db = as('juani', JUANI);
    await assertSucceeds(getDoc(doc(db, 'farms/b/paddocks/none')));
    await assertSucceeds(setDoc(doc(db, 'farms/c'), { name: 'C', modules: {} }));
    await assertSucceeds(updateDoc(doc(db, 'farms/a'), { modules: { fert: false } }));
    // same email but not verified: not the superuser
    await assertFails(getDoc(doc(as('fake', { email: JUANI.email, email_verified: false }), 'farms/a')));
});

test('invite: join with the invited role only, then remove the invite', async () => {
    const db = as('new', user('new@x.nz'));
    await assertFails(setDoc(doc(db, 'farms/a/members/new'), { uid: 'new', email: 'new@x.nz', role: 'admin' }));
    await assertFails(setDoc(doc(db, 'farms/b/members/new'), { uid: 'new', email: 'new@x.nz', role: 'worker' }));
    await assertSucceeds(getDoc(doc(db, 'invites/new@x.nz')));
    const b = writeBatch(db);
    b.set(doc(db, 'farms/a/members/new'), { uid: 'new', email: 'new@x.nz', role: 'worker' });
    b.delete(doc(db, 'invites/new@x.nz'));
    await assertSucceeds(b.commit());
    await assertSucceeds(getDoc(doc(db, 'farms/a/paddocks/p1')));
    // someone else cannot use that invite
    await assertFails(setDoc(doc(as('evil', user('evil@x.nz')), 'farms/a/members/evil'),
        { uid: 'evil', email: 'new@x.nz', role: 'worker' }));
});

test('farm picker: I can list my own farms', async () => {
    const db = as('wrk', user('wrk@x.nz'));
    const snap = await assertSucceeds(getDocs(query(collectionGroup(db, 'members'), where('uid', '==', 'wrk'))));
    if (snap.size !== 2) throw new Error('expected 2 farms, got ' + snap.size);
    await assertFails(getDocs(query(collectionGroup(db, 'members'), where('uid', '==', 'adm'))));
});
