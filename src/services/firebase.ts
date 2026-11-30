
import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInAnonymously,
  updateProfile,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  type Auth,
  type User
} from "firebase/auth";
import { getFirestore, doc, updateDoc, getDoc, setDoc, serverTimestamp, addDoc, collection, onSnapshot, initializeFirestore, deleteDoc, type Firestore } from "firebase/firestore";
import { getStorage, ref, uploadBytes, getDownloadURL, type FirebaseStorage } from "firebase/storage";
import { getAnalytics, isSupported } from "firebase/analytics";
import { Course, Section, Invoice, StaffMember, Student } from "../types";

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
  console.error("[Firebase src] Startup initialization error:", error);
  throw error;
}

export { auth, db, storage };

export const analytics = typeof window !== 'undefined'
  ? isSupported()
      .then((yes) => (yes ? getAnalytics(app) : null))
      .catch((error) => {
        console.warn("[Firebase src] Analytics unavailable:", error);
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

export const syncUserProfile = async (user: User | null) => {
  if (!user) return null;

  const userEmail = user.email?.toLowerCase() || '';
  const userName = user.displayName?.toLowerCase() || '';
  
  const isSuperAdmin = (userEmail && ADMIN_EMAILS.some(e => userEmail.includes(e.toLowerCase()))) || 
                       userName === "дмитро васильович" || 
                       userName === "dmitry vasilievich" ||
                       userEmail === "dmitry.vasilievich@gmail.com";
  const isAnonymousAdmin = user.isAnonymous;
  const determinedRole = (isSuperAdmin || isAnonymousAdmin) ? 'admin' : 'student';

  const userRef = doc(db, "users", user.uid);
  let userSnap;

  try {
    userSnap = await getDoc(userRef);
  } catch (e) {
    console.error("Помилка доступу до профілю:", e);
    return {
      uid: user.uid,
      email: user.email,
      role: determinedRole
    };
  }

  if (!userSnap.exists()) {
    const userData = {
      uid: user.uid,
      email: user.email || 'anonymous',
      displayName: user.isAnonymous ? "Тимчасовий Адмін" : user.displayName,
      photoURL: user.photoURL,
      role: determinedRole,
      createdAt: serverTimestamp(),
      lastLogin: serverTimestamp()
    };
    try {
      await setDoc(userRef, userData);
    } catch (e) {
      console.error("Error creating user profile", e);
    }
    return userData;
  } else {
    const existingData = userSnap.data();
    const updates: any = {
      lastLogin: serverTimestamp()
    };

    if (user.displayName) updates.displayName = user.displayName;
    if (user.photoURL) updates.photoURL = user.photoURL;

    // Force admin role if they match supreme conditions
    if (isSuperAdmin && existingData.role !== 'admin') {
      updates.role = 'admin';
    }

    try {
      if (Object.keys(updates).length > 0) {
        await updateDoc(userRef, updates);
      }
    } catch (e) {
      console.warn("Could not update user", e);
    }
    return { ...existingData, ...updates };
  }
};

export const registerWithEmail = async (email: string, password: string, name: string, remember: boolean = true) => {
  await setAuthPersistence(remember);
  const result = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(result.user, { displayName: name });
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
    const downloadURL = await getDownloadURL(snapshot.ref);
    return downloadURL;
  } catch (error) {
    console.error("Error uploading file:", error);
    throw error;
  }
};

const cleanForFirestore = (obj: any): any => {
  if (Array.isArray(obj)) {
    return obj.map(cleanForFirestore);
  } else if (obj !== null && typeof obj === 'object') {
    const result: any = {};
    for (const [key, value] of Object.entries(obj)) {
      if (value !== undefined) {
        result[key] = cleanForFirestore(value);
      }
    }
    return result;
  }
  return obj;
};

export const saveCourseToDB = async (course: Course) => {
  try {
    if (!course.id) {
      throw new Error("Course ID is missing");
    }
    const dataToSave = cleanForFirestore({
      ...course,
      updatedAt: serverTimestamp()
    });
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
  } catch (e: any) {
    console.error("Error deleting course:", e);
    throw e;
  }
};

export const saveInvoiceToDB = async (invoice: Partial<Invoice>) => {
  try {
    const invoicesRef = collection(db, "invoices");
    if (invoice.id) {
      const invRef = doc(db, "invoices", invoice.id);
      await setDoc(invRef, { ...invoice, updatedAt: serverTimestamp() }, { merge: true });
      return invoice.id;
    } else {
      const docRef = await addDoc(invoicesRef, {
        ...invoice,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      return docRef.id;
    }
  } catch (e) {
    console.error("Error saving invoice:", e);
    throw e;
  }
};

export const updateInvoiceInDB = async (id: string, updates: Partial<Invoice>) => {
  try {
    const invRef = doc(db, "invoices", id);
    await updateDoc(invRef, {
      ...updates,
      updatedAt: serverTimestamp()
    });
  } catch (e) {
    console.error("Error updating invoice:", e);
    throw e;
  }
};

export const deleteInvoice = async (invoiceId: string) => {
  try {
    const invRef = doc(db, "invoices", invoiceId);
    await deleteDoc(invRef);
    return true;
  } catch (e: any) {
    console.error("Error deleting invoice:", e);
    throw e;
  }
};

export const subscribeToCourses = (callback: (courses: Course[]) => void) => {
  const q = collection(db, "courses");
  return onSnapshot(q, (snapshot) => {
    const courses = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Course));
    callback(courses);
  }, (error) => {
    console.error("Subscription Error:", error);
  });
};

export const saveStaffMember = async (staff: StaffMember) => {
  try {
    const staffRef = doc(db, "staff", staff.id);
    await setDoc(staffRef, { ...staff, updatedAt: serverTimestamp() }, { merge: true });
    return true;
  } catch (e) {
    console.error("Error saving staff member:", e);
    throw e;
  }
};

export const deleteStaffMember = async (staffId: string) => {
  try {
    const staffRef = doc(db, "staff", staffId);
    await deleteDoc(staffRef);
    return true;
  } catch (e) {
    console.error("Error deleting staff member:", e);
    throw e;
  }
};

export const subscribeToStaff = (callback: (staff: StaffMember[]) => void) => {
  const q = collection(db, "staff");
  return onSnapshot(q, (snapshot) => {
    const staff = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as StaffMember));
    callback(staff.sort((a, b) => a.name.localeCompare(b.name)));
  }, (error) => {
    console.error("Staff Subscription Error:", error);
  });
};

export const saveStudent = async (student: Student) => {
  try {
    const studentRef = doc(db, "students", student.id);
    await setDoc(studentRef, { ...student, updatedAt: serverTimestamp() }, { merge: true });
    return true;
  } catch (e) {
    console.error("Error saving student:", e);
    throw e;
  }
};

export const deleteStudent = async (studentId: string) => {
  try {
    const studentRef = doc(db, "students", studentId);
    await deleteDoc(studentRef);
    return true;
  } catch (e) {
    console.error("Error deleting student:", e);
    throw e;
  }
};

export const subscribeToStudents = (callback: (students: Student[]) => void) => {
  const q = collection(db, "students");
  return onSnapshot(q, (snapshot) => {
    const students = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Student));
    callback(students.sort((a, b) => (a.name || '').localeCompare(b.name || '')));
  }, (error) => {
    console.error("Students Subscription Error:", error);
  });
};
export const subscribeToStudent = (studentId: string, callback: (student: Student | null) => void) => {
  const docRef = doc(db, "students", studentId);
  return onSnapshot(docRef, (snap) => {
    if (snap.exists()) {
      callback({ id: snap.id, ...snap.data() } as Student);
    } else {
      callback(null);
    }
  }, (error) => {
    console.error("Student Profile Subscription Error:", error);
  });
};
