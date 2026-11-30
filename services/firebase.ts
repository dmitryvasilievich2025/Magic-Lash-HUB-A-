
import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { 
  getAuth, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signOut, 
  createUserWithEmailAndPassword, 
  sendEmailVerification,
  signInWithEmailAndPassword, 
  signInAnonymously,
  updateProfile,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  type Auth,
  type User 
} from "firebase/auth";
import { 
  getFirestore, 
  doc, 
  updateDoc, 
  getDoc, 
  setDoc, 
  serverTimestamp, 
  addDoc, 
  collection, 
  onSnapshot, 
  initializeFirestore, 
  deleteDoc, 
  FieldValue,
  type Firestore
} from "firebase/firestore";
import { getStorage, ref, uploadBytes, getDownloadURL, type FirebaseStorage } from "firebase/storage";
import { getAnalytics, isSupported } from "firebase/analytics";
import { Course, Section, Invoice, Student } from "../types";

const firebaseConfig = {
  apiKey: "AIzaSyDWcDmZizbykQ-rRue9nV6Vi8XlZyRRdXk",
  authDomain: "magic-lash-hub-ai.firebaseapp.com",
  projectId: "magic-lash-hub-ai",
  storageBucket: "magic-lash-hub-ai.firebasestorage.app",
  messagingSenderId: "499356348838",
  appId: "1:499356348838:web:13645ccc786c91c80adf67",
  measurementId: "G-W6EVJDPMQ0"
};

let app: FirebaseApp;
let auth: Auth;
let db: Firestore;
let storage: FirebaseStorage;

try {
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  auth = getAuth(app);
  try {
    db = initializeFirestore(app, {
      experimentalForceLongPolling: true,
    });
  } catch {
    db = getFirestore(app);
  }
  storage = getStorage(app);
} catch (error) {
  console.error("[Firebase] Startup initialization error:", error);
  throw error;
}

export { auth, db, storage };

export const analytics = typeof window !== 'undefined'
  ? isSupported()
      .then((yes) => (yes ? getAnalytics(app) : null))
      .catch((error) => {
        console.warn("[Firebase] Analytics unavailable:", error);
        return null;
      })
  : null;

const googleProvider = new GoogleAuthProvider();

const ADMIN_EMAILS = [
  'dmitry.vasilievich@gmail.com',
  'mgmstudio.is@gmail.com',
  'mglstudio.is@gmail.com',
  'mgstudio.is@gmail.com'
];

export const setAuthPersistence = async (remember: boolean) => {
  try {
    const mode = remember ? browserLocalPersistence : browserSessionPersistence;
    await setPersistence(auth, mode);
  } catch (error) {
    console.error("Persistence error:", error);
  }
};

// Стартові адміни: лише ПІДТВЕРДЖЕНА пошта і точний збіг (не includes, не displayName).
// Те саме правило продубльоване у firestore.rules — вирішує сервер, а не цей масив.
export const isBootstrapAdmin = (user: User | null): boolean =>
  !!user && !user.isAnonymous && user.emailVerified === true &&
  !!user.email && ADMIN_EMAILS.includes(user.email.toLowerCase());

export type UserRoleValue = 'guest' | 'student' | 'specialist' | 'admin';

export const syncUserProfile = async (user: User | null) => {
  if (!user) return null;

  // Анонімний вхід — це гість: без профілю в базі й без прав.
  if (user.isAnonymous) {
    return { uid: user.uid, email: 'anonymous', displayName: 'Гість', role: 'guest' as UserRoleValue };
  }

  const bootstrap = isBootstrapAdmin(user);
  const userRef = doc(db, "users", user.uid);
  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (e) {
    console.error("Помилка доступу до профілю:", e);
    return { uid: user.uid, email: user.email, role: (bootstrap ? 'admin' : 'student') as UserRoleValue };
  }

  if (!userSnap.exists()) {
    // Нові акаунти завжди student; стартовий адмін отримує admin лише завдяки підтвердженій пошті.
    const userData = {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName,
      photoURL: user.photoURL,
      role: (bootstrap ? 'admin' : 'student') as UserRoleValue,
      createdAt: serverTimestamp(),
      lastLogin: serverTimestamp()
    };
    try { await setDoc(userRef, userData); } catch (e) { console.error("Error creating user profile", e); }
    return userData;
  }

  const existingData = userSnap.data();
  const updates: any = { lastLogin: serverTimestamp() };
  if (user.displayName) updates.displayName = user.displayName;
  if (user.photoURL) updates.photoURL = user.photoURL;
  if (bootstrap && existingData.role !== 'admin') updates.role = 'admin';

  try {
    await updateDoc(userRef, updates);
  } catch (e) {
    console.warn("Could not update user", e);
  }
  // Роль, яку бачить інтерфейс, береться з бази (її змінює тільки адмін), а не з клієнта.
  const effectiveRole = (bootstrap ? 'admin' : existingData.role) as UserRoleValue;
  return { ...existingData, ...updates, role: effectiveRole };
};

// ─── Керування доступом (лише адмін; правила Firestore це перевіряють) ──────
export interface AppUserRecord { uid: string; email: string; displayName?: string; role: UserRoleValue; }

export const subscribeToUsers = (callback: (users: AppUserRecord[]) => void) =>
  onSnapshot(collection(db, "users"), (snap) => {
    callback(
      snap.docs
        .map(d => ({ ...(d.data() as AppUserRecord), uid: d.id }))
        .sort((a, b) => (a.email || '').localeCompare(b.email || ''))
    );
  }, (error) => {
    console.error("Users Subscription Error:", error);
    callback([]);
  });

export const setUserRole = async (uid: string, role: UserRoleValue) => {
  await updateDoc(doc(db, "users", uid), { role });
};

export const registerWithEmail = async (email: string, password: string, name: string, remember: boolean = true) => {
  await setAuthPersistence(remember);
  const result = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(result.user, { displayName: name });
  try { await sendEmailVerification(result.user); } catch (e) { console.warn('Не вдалося надіслати лист підтвердження', e); }
  const profile = await syncUserProfile(result.user);
  return { user: result.user, profile };
};

export const loginWithEmail = async (email: string, password: string, remember: boolean = true) => {
  await setAuthPersistence(remember);
  const result = await signInWithEmailAndPassword(auth, email, password);
  const profile = await syncUserProfile(result.user);
  return { user: result.user, profile };
};

export const loginAnonymously = async () => {
  await setAuthPersistence(false);
  const result = await signInAnonymously(auth);
  const profile = await syncUserProfile(result.user);
  return { user: result.user, profile };
};

export const loginWithGoogle = async (remember: boolean = true) => {
  try {
    await setAuthPersistence(remember);
    googleProvider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(auth, googleProvider);
    const profile = await syncUserProfile(result.user);
    return { user: result.user, profile };
  } catch (error: any) {
    console.error("Помилка входу:", error);
    if (error.code !== 'auth/popup-closed-by-user') {
      throw error;
    }
    return null;
  }
};

export const logout = () => signOut(auth);

export const uploadFile = async (file: File | Blob, path: string): Promise<string> => {
  try {
    const storageRef = ref(storage, path);
    const snapshot = await uploadBytes(storageRef, file);
    return await getDownloadURL(snapshot.ref);
  } catch (error) {
    console.error("Error uploading file:", error);
    throw error;
  }
};

/**
 * Очищує об'єкт перед збереженням у Firestore.
 * Використовує WeakSet для запобігання рекурсивним циклам (circular structure) 
 * та ігнорує системні DOM елементи.
 */
const cleanForFirestore = (obj: any, visited = new WeakSet()): any => {
  if (obj === null || typeof obj !== 'object') return obj;
  if (visited.has(obj)) return null;

  // Якщо це спеціальний об'єкт Firestore (наприклад, FieldValue), повертаємо його як є
  if (obj instanceof FieldValue || obj.constructor?.name === 'FieldValue' || obj._methodName) {
    return obj;
  }

  // Ігноруємо HTML елементи (які часто мають циклічні посилання через властивості типу 'src')
  if (typeof HTMLElement !== 'undefined' && obj instanceof HTMLElement) return null;
  if (obj.nodeName && obj.nodeType) return null;

  visited.add(obj);

  if (Array.isArray(obj)) {
    return obj.map(item => cleanForFirestore(item, visited));
  }

  const result: any = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined && typeof value !== 'function') {
      result[key] = cleanForFirestore(value, visited);
    }
  }
  return result;
};

export const saveCourseToDB = async (course: Course) => {
  try {
    if (!course.id) throw new Error("Course ID is missing");
    const dataToSave = cleanForFirestore({ ...course, updatedAt: serverTimestamp() });
    const courseRef = doc(db, "courses", course.id);
    await setDoc(courseRef, dataToSave, { merge: true });
    return true;
  } catch (e: any) {
    console.error("Firestore Error:", e);
    throw e;
  }
};

export const deleteCourseFromDB = async (courseId: string) => {
  try {
    const courseRef = doc(db, "courses", courseId);
    await deleteDoc(courseRef);
    return true;
  } catch (e: any) { console.error(e); throw e; }
};

export const saveInvoiceToDB = async (invoice: Partial<Invoice>) => {
  try {
    const invoicesRef = collection(db, "invoices");
    const data = cleanForFirestore({ ...invoice, updatedAt: serverTimestamp() });
    if (invoice.id) {
      const invRef = doc(db, "invoices", invoice.id);
      await setDoc(invRef, data, { merge: true });
      return invoice.id;
    } else {
      const docRef = await addDoc(invoicesRef, { ...data, createdAt: serverTimestamp() });
      return docRef.id;
    }
  } catch (e) { console.error(e); throw e; }
};

export const updateInvoiceInDB = async (id: string, updates: Partial<Invoice>) => {
  try {
    const invRef = doc(db, "invoices", id);
    await updateDoc(invRef, cleanForFirestore({ ...updates, updatedAt: serverTimestamp() }));
  } catch (e) { console.error(e); throw e; }
};

export const subscribeToCourses = (callback: (courses: Course[]) => void) => {
  const q = collection(db, "courses");
  return onSnapshot(q, (snapshot) => {
    const courses = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Course));
    callback(courses);
  }, (error) => { console.error("Subscription Error:", error); });
};

export const deleteInvoiceFromDB = async (invoiceId: string) => {
  try {
    await deleteDoc(doc(db, "invoices", invoiceId));
    return true;
  } catch (e: any) { console.error(e); throw e; }
};

export const saveStudentToDB = async (student: Partial<Student> & { id: string }) => {
  try {
    const dataToSave = cleanForFirestore({ ...student, updatedAt: serverTimestamp() });
    await setDoc(doc(db, "students", student.id), dataToSave, { merge: true });
    return true;
  } catch (e: any) {
    console.error("Firestore Student Save Error:", e);
    throw e;
  }
};

export const deleteStudentFromDB = async (studentId: string) => {
  try {
    await deleteDoc(doc(db, "students", studentId));
    return true;
  } catch (e: any) { console.error(e); throw e; }
};

export const subscribeToStudents = (callback: (students: Student[]) => void) => {
  const q = collection(db, "students");
  return onSnapshot(q, (snapshot) => {
    const students = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Student));
    callback(students);
  }, (error) => { console.warn("Students subscription error:", error); });
};
