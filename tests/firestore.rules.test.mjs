// Запуск (потрібні Node 18+ і Java для емулятора):
//   npm i -D @firebase/rules-unit-testing
//   npx firebase-tools emulators:exec --only firestore,storage "node --test tests/"
import { readFileSync } from 'node:fs';
import { test, before, after } from 'node:test';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, addDoc, query, where, getDocs } from 'firebase/firestore';

let env;
const ADMIN_EMAIL = 'dmitry.vasilievich@gmail.com';

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'magic-lash-rules-test',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
after(async () => env.cleanup());

const seed = async (fn) => env.withSecurityRulesDisabled(async ctx => fn(ctx.firestore()));
const as = (uid, token = {}) => env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true, ...token }).firestore();
const anon = () => env.authenticatedContext('anon1', { firebase: { sign_in_provider: 'anonymous' } }).firestore();

test('seed roles', async () => {
  await env.clearFirestore();
  await seed(async db => {
    await setDoc(doc(db, 'users/admin1'), { uid: 'admin1', email: 'admin1@example.com', role: 'admin' });
    await setDoc(doc(db, 'users/staff1'), { uid: 'staff1', email: 'staff1@example.com', role: 'specialist' });
    await setDoc(doc(db, 'users/stud1'), { uid: 'stud1', email: 'stud1@example.com', role: 'student' });
    await setDoc(doc(db, 'invoices/INV1'), { studentId: 'stud1', status: 'partial', paid: 100, total: 500, payments: [] });
    await setDoc(doc(db, 'invoices/INV2'), { studentId: 'other', status: 'paid', paid: 500, total: 500, payments: [] });
    await setDoc(doc(db, 'students/stud1'), { id: 'stud1', name: 'S', enrolledCourses: [], totalPaid: 0, totalDue: 0, status: 'active' });
  });
});

test('анонім не стає адміном і нічого не пише', async () => {
  const db = anon();
  await assertFails(setDoc(doc(db, 'courses/c1'), { title: 'x' }));
  await assertFails(setDoc(doc(db, 'users/anon1'), { uid: 'anon1', email: 'anonymous', role: 'admin' }));
  await assertFails(getDocs(collection(db, 'invoices')));
});

test('студент не може призначити собі admin', async () => {
  const db = as('stud1');
  await assertFails(updateDoc(doc(db, 'users/stud1'), { role: 'admin' }));
  await assertFails(setDoc(doc(db, 'users/newbie'), { uid: 'newbie', email: 'stud1@example.com', role: 'admin' }));
});

test('новий користувач створює профіль лише як student', async () => {
  const db = as('fresh1');
  await assertFails(setDoc(doc(db, 'users/fresh1'), { uid: 'fresh1', email: 'fresh1@example.com', role: 'specialist' }));
  await assertSucceeds(setDoc(doc(db, 'users/fresh1'), { uid: 'fresh1', email: 'fresh1@example.com', role: 'student' }));
});

test('стартовий адмін: тільки з підтвердженою поштою', async () => {
  const unverified = env.authenticatedContext('x1', { email: ADMIN_EMAIL, email_verified: false }).firestore();
  await assertFails(setDoc(doc(unverified, 'skills/s1'), { title: 't' }));
  const verified = env.authenticatedContext('x2', { email: ADMIN_EMAIL, email_verified: true }).firestore();
  await assertSucceeds(setDoc(doc(verified, 'skills/s1'), { title: 't' }));
});

test('рахунки: студент бачить лише свої', async () => {
  const db = as('stud1');
  await assertSucceeds(getDocs(query(collection(db, 'invoices'), where('studentId', '==', 'stud1'))));
  await assertFails(getDocs(collection(db, 'invoices')));
  await assertFails(getDoc(doc(db, 'invoices/INV2')));
});

test('рахунки: студент може подати лише unpaid-заявку, але не поставити paid', async () => {
  const db = as('stud1');
  await assertSucceeds(setDoc(doc(db, 'invoices/INV-NEW1'), { studentId: 'stud1', status: 'unpaid', paid: 0, total: 300, payments: [] }));
  await assertFails(setDoc(doc(db, 'invoices/INV-NEW2'), { studentId: 'stud1', status: 'paid', paid: 300, total: 300, payments: [] }));
  await assertFails(setDoc(doc(db, 'invoices/INV-NEW3'), { studentId: 'other', status: 'unpaid', paid: 0, total: 300, payments: [] }));
  await assertFails(updateDoc(doc(db, 'invoices/INV1'), { paid: 500, status: 'paid' }));
  await assertFails(deleteDoc(doc(db, 'invoices/INV1')));
});

test('адмін керує рахунками, співробітник тільки читає', async () => {
  await assertSucceeds(updateDoc(doc(as('admin1'), 'invoices/INV1'), { paid: 200 }));
  await assertSucceeds(getDocs(collection(as('staff1'), 'invoices')));
  await assertFails(updateDoc(doc(as('staff1'), 'invoices/INV1'), { paid: 300 }));
});

test('студент: профіль — лише контактні поля', async () => {
  const db = as('stud1');
  await assertSucceeds(updateDoc(doc(db, 'students/stud1'), { phone: '+90500', updatedAt: new Date() }));
  await assertFails(updateDoc(doc(db, 'students/stud1'), { enrolledCourses: ['c1'] }));
  await assertFails(updateDoc(doc(db, 'students/stud1'), { totalPaid: 999 }));
});

test('співробітник: курси й база знань так, видалення та команда ні', async () => {
  const db = as('staff1');
  await assertSucceeds(setDoc(doc(db, 'courses/c1'), { title: 'x' }));
  await assertSucceeds(setDoc(doc(db, 'knowledgeBase/k1'), { title: 'x' }));
  await assertFails(deleteDoc(doc(db, 'courses/c1')));
  await assertFails(setDoc(doc(db, 'staff/st1'), { name: 'x' }));
  await assertFails(setDoc(doc(db, 'skills/s2'), { title: 'x' }));
});

test('журнал ARI: дописувати можна, змінювати чи читати чужим — ні', async () => {
  const db = as('staff1');
  const ref = await assertSucceeds(addDoc(collection(db, 'auditLog'), { actorUid: 'staff1', action: 'NAVIGATE', status: 'executed' }));
  await assertFails(addDoc(collection(db, 'auditLog'), { actorUid: 'someone-else', action: 'X', status: 'executed' }));
  await assertFails(updateDoc(ref, { status: 'rejected' }));
  await assertFails(getDocs(collection(db, 'auditLog')));
  await assertSucceeds(getDocs(collection(as('admin1'), 'auditLog')));
});

test('невідомі колекції закриті', async () => {
  await assertFails(setDoc(doc(as('admin1'), 'secrets/x'), { a: 1 }));
});
