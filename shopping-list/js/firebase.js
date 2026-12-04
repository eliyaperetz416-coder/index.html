// ============================================================
// FIREBASE SETUP — shared lists (auth + realtime sync).
// Loaded on demand by auth.js (import('./firebase.js')).
// ============================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect,
  getRedirectResult, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, getFirestore,
  doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, onSnapshot, writeBatch,
  collection, query, where, documentId, arrayUnion, arrayRemove, deleteField, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBL3DPWGO3PIdbGxH8QlvFzx6tGaC2Z3Bk",
  authDomain: "shopping-list-app-2fa25.firebaseapp.com",
  projectId: "shopping-list-app-2fa25",
  storageBucket: "shopping-list-app-2fa25.firebasestorage.app",
  messagingSenderId: "307109384624",
  appId: "1:307109384624:web:d00f77a99b119e581cc675",
};

// Sign-in on iPhone leaves the page and comes back. Safari only lets that work when
// the sign-in helper lives on the same address as the app, so on Firebase Hosting
// (the real app and its preview copies) the app's own address is used for it.
// (Approved by eliya, 2026-12-03.) Elsewhere, e.g. local tests, the default stays.
const onFirebaseHosting = /\.(web\.app|firebaseapp\.com)$/.test(location.hostname);

// The test copy (eliya, 2026-12-04): its own empty Firebase project, so trying new versions
// never touches real people's lists. Used only when the app is opened from its address.
const testConfig = {
  apiKey: "AIzaSyAqhRorFrCKd_VW2yKETGEO_A-AxiHcqMc",
  authDomain: "shoppinglistapp-4c2f1.firebaseapp.com",
  projectId: "shoppinglistapp-4c2f1",
  storageBucket: "shoppinglistapp-4c2f1.firebasestorage.app",
  messagingSenderId: "1047155280003",
  appId: "1:1047155280003:web:d645cc98265bc7935e33b6",
};
export const IS_TEST_COPY = location.hostname.startsWith('shoppinglistapp-4c2f1');
const chosenConfig = IS_TEST_COPY ? testConfig : firebaseConfig;
if (IS_TEST_COPY) document.title = `ניסיון · ${document.title}`;
const fbApp = initializeApp(onFirebaseHosting ? { ...chosenConfig, authDomain: location.hostname } : chosenConfig);
const auth = getAuth(fbApp);
// Keep a copy of the data on the device (IndexedDB), so the app keeps working without a
// connection and syncs when it comes back. Shared between open tabs.
let db;
try {
  db = initializeFirestore(fbApp, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
} catch (err) {
  console.warn('Offline persistence unavailable, continuing without it:', err);
  db = getFirestore(fbApp);
}
const googleProvider = new GoogleAuthProvider();

// Mobile browsers (especially Safari on iOS) frequently fail to complete
// sign-in inside a popup window — the popup opens but the Google button
// inside it doesn't respond. Redirect-based sign-in (leaving the page,
// signing in, then returning) is far more reliable there.
const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

function signInWithGoogle() {
  return isMobile
    ? signInWithRedirect(auth, googleProvider)
    : signInWithPopup(auth, googleProvider);
}

// On page load, check whether we just came back from a redirect-based
// sign-in (mobile flow) so onAuthChange picks up the signed-in user.
getRedirectResult(auth).catch(err => {
  console.error('Redirect sign-in failed:', err);
  window.dispatchEvent(new CustomEvent('firebase-auth-error', { detail: err }));
});

// Expose what the rest of the app needs via window.FB (the app calls window.FB.x at
// call time; the end-to-end tests also replace members of it to simulate failures).
window.FB = {
  auth, db, doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, onSnapshot, writeBatch,
  collection, query, where, documentId, arrayUnion, arrayRemove, deleteField, serverTimestamp,
  signInWithGoogle,
  signOutUser: () => signOut(auth),
  onAuthChange: (cb) => onAuthStateChanged(auth, cb),
};
