import { initializeApp } from "firebase/app";
import { getAuth, signInWithPopup, GoogleAuthProvider, signOut } from "firebase/auth";
import { getDatabase, ref, push, set, get, onValue, serverTimestamp } from "firebase/database";

const firebaseConfig = {
  apiKey: process.env.REACT_APP_FIREBASE_API_KEY,
  authDomain: process.env.REACT_APP_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID,
  appId: process.env.REACT_APP_FIREBASE_APP_ID,
  messagingSenderId: process.env.REACT_APP_FIREBASE_MESSAGING_SENDER_ID,
  databaseURL: process.env.REACT_APP_FIREBASE_DATABASE_URL,
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });

const ALLOWED_DOMAINS = ['@columbia.edu', '@barnard.edu'];

// Database layout (see database.rules.json):
//   pending/<uid>/<id>   a student's submitted CSV, waiting for the grader
//   status/<uid>/<id>    the grader's verdict, readable only by that student
//   submissions/<id>     scored entries shown on the leaderboard
//   hidden/...           test labels and submitter emails; nobody can read these

export const signInWithGoogle = async () => {
  const { user } = await signInWithPopup(auth, provider);
  if (!ALLOWED_DOMAINS.some((d) => user.email.endsWith(d))) {
    await signOut(auth);
    throw new Error('Only Columbia University and Barnard College emails are allowed');
  }
  return user;
};

export const logOut = () => signOut(auth);

// Upload a predictions CSV for grading. Returns the submission id.
export const submitPredictions = async ({ teamName, modelName, description, csv }) => {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first');
  const newRef = push(ref(database, `pending/${user.uid}`));
  await set(newRef, {
    teamName,
    modelName,
    description,
    email: user.email,
    csv,
    submittedAt: serverTimestamp(),
  });
  return newRef.key;
};

// Calls back with this student's grading results, newest first.
export const watchMyResults = (uid, callback) =>
  onValue(ref(database, `status/${uid}`), (snap) => {
    const rows = Object.entries(snap.val() || {}).map(([id, v]) => ({ id, ...v }));
    rows.sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
    callback(rows);
  });

// Calls back with how many of this student's submissions are still waiting.
export const watchMyPending = (uid, callback) =>
  onValue(ref(database, `pending/${uid}`), (snap) => callback(Object.keys(snap.val() || {}).length));

export const getLeaderboardData = async () => {
  const snapshot = await get(ref(database, 'submissions'));
  return Object.entries(snapshot.val() || {})
    .map(([id, value]) => ({ id, ...value }))
    .sort((a, b) => (b.metrics?.superAccuracy || 0) - (a.metrics?.superAccuracy || 0));
};

export { auth, database, app };
