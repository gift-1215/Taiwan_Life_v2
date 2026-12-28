// The only file that talks to Firebase. It is fetched when somebody wants to sign in, not before.
// These values are no secret: every visitor's browser needs them. firebase/firestore.rules decides who may read or write what.
import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, browserLocalPersistence, browserPopupRedirectResolver, deleteUser, indexedDBLocalPersistence, initializeAuth, onAuthStateChanged, reauthenticateWithPopup, signInWithPopup, signOut } from 'firebase/auth';
import { deleteDoc, doc, getDoc, getFirestore, serverTimestamp, setDoc } from 'firebase/firestore/lite';

const app = initializeApp({
  apiKey: 'AIzaSyD_f7xhuDCUOwQ-pXEZchVor54hJ5Gql3U',
  authDomain: 'taiwan-life-7af15.firebaseapp.com',
  projectId: 'taiwan-life-7af15',
  appId: '1:621379797313:web:087ebf11e5ae2337dca1c0',
});
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] }), base = getFirestore(app);
const google = new GoogleAuthProvider(), place = uid => doc(base, 'saves', uid);
auth.languageCode = 'zh-TW'; google.setCustomParameters({ prompt: 'select_account' });

const who = user => user ? { uid: user.uid, email: user.email } : null;
export const watchUser = tell => onAuthStateChanged(auth, user => tell(who(user)));
// A window of its own: the site is not on Firebase's own hosting, where a redirect would lose the sign-in in most browsers.
export const signIn = async () => who((await signInWithPopup(auth, google, browserPopupRedirectResolver)).user);
export const leave = () => signOut(auth);

export async function read(uid) {
  const found = await getDoc(place(uid)); if (!found.exists()) return null;
  const { save, revision, savedAt } = found.data(); return { save, revision, at: savedAt?.toMillis?.() ?? 0 };
}
// Refused by the rules unless revision is exactly one more than what is there, so no device can write over news it has not seen.
export async function write(uid, { save, homes, photos, rank }, revision) {
  try { await setDoc(place(uid), { save, homes, photos, rank, revision, savedAt: serverTimestamp() }); return true; }
  catch (error) { if (error.code === 'permission-denied') return false; throw error; }
}
export async function erase(uid) {
  await reauthenticateWithPopup(auth.currentUser, google, browserPopupRedirectResolver);
  await deleteDoc(place(uid)); await deleteUser(auth.currentUser);
}
