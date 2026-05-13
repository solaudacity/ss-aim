// Firebase初期化と認証・データベース操作
import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  onSnapshot,
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Googleログイン（Calendarスコープ込み）
const provider = new GoogleAuthProvider();
provider.addScope("https://www.googleapis.com/auth/calendar");
provider.addScope("https://www.googleapis.com/auth/calendar.events");
// 毎回consentを要求しないが、初回はスコープ同意が必要
provider.setCustomParameters({ prompt: "consent" });

export const loginWithGoogle = async () => {
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken;
  if (accessToken) {
    localStorage.setItem("sa_gcal_token", accessToken);
    localStorage.setItem("sa_gcal_token_at", String(Date.now()));
  }
  return result.user;
};

export const logout = async () => {
  localStorage.removeItem("sa_gcal_token");
  localStorage.removeItem("sa_gcal_token_at");
  localStorage.removeItem("sa_gcal_id");
  await signOut(auth);
};

export const watchAuth = (cb) => onAuthStateChanged(auth, cb);

// Firestore: ユーザーデータ保存
export const saveUserData = async (uid, data) => {
  await setDoc(
    doc(db, "users", uid),
    { ...data, updatedAt: Date.now() },
    { merge: true }
  );
};

export const loadUserData = async (uid) => {
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data() : null;
};

export const subscribeUserData = (uid, cb) => {
  return onSnapshot(doc(db, "users", uid), (snap) => {
    if (snap.exists()) cb(snap.data());
  });
};
