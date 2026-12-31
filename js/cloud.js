// Accounts on the public website. Nothing here loads unless the site was built with an account service
// configured (window.SITE_CONFIG.firebase): the trainer itself never needs an account.
// Sign-in is by Google or by a link sent to an email address; no password is ever asked for or stored.
// A signed-in visitor's progress is kept in documents that only they can read: users/<their id>/docs/<name>,
// each holding { json, t } (the saved value as text, and when it was saved).

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const EMAIL_KEY = 'chess-trainer-signin-email';
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

// Accounts are on only when the site also says who runs it and how to reach them (its privacy page shows both):
// a site that keeps people's data has to name who is responsible for it.
export const configured = () => {
  const c = globalThis.SITE_CONFIG;
  return Boolean(globalThis.__cloudForTest || (c && c.firebase && c.firebase.apiKey && c.owner && c.contact));
};

// Resolves the account service, or null when there is none or it cannot be reached (the trainer then carries on
// with this browser's own storage). The service: { user, needEmail, linkError, signInGoogle, sendLink, finishLink,
// signOut, deleteAccount, ref }.
export async function openCloud() {
  if (globalThis.__cloudForTest) return globalThis.__cloudForTest;
  if (!configured()) return null;
  let A; let F; let auth; let db;
  try {
    const [appMod, authMod, fsMod] = await withTimeout(Promise.all([import(`${SDK}firebase-app.js`), import(`${SDK}firebase-auth.js`), import(`${SDK}firebase-firestore-lite.js`)]), 12000);
    A = authMod; F = fsMod;
    const app = appMod.initializeApp(globalThis.SITE_CONFIG.firebase);
    auth = A.getAuth(app); db = F.getFirestore(app);
  } catch { return null; }

  const here = () => `${location.origin}${location.pathname}`;
  const savedEmail = () => { try { return localStorage.getItem(EMAIL_KEY) || ''; } catch { return ''; } };
  const forgetEmail = () => { try { localStorage.removeItem(EMAIL_KEY); } catch { /* nothing kept */ } };
  const finish = async (email, link) => {
    await A.signInWithEmailLink(auth, email, link);
    forgetEmail();
    try { history.replaceState(null, '', here()); } catch { /* the address keeps the used link: harmless */ }
  };

  // The page was opened from a sign-in link: finish it, or ask for the address when the link was opened on another device.
  let needEmail = false; let linkError = null; let arrived = false;
  try {
    if (A.isSignInWithEmailLink(auth, location.href)) {
      const email = savedEmail();
      if (email) { await finish(email, location.href); arrived = true; } else needEmail = true;
    } else {
      const back = await A.getRedirectResult(auth).catch(() => null); // returning from Google by redirect
      if (back && back.user) arrived = true;
    }
  } catch (e) { linkError = e; }

  const fbUser = await new Promise((resolve) => {
    let done = false;
    const off = A.onAuthStateChanged(auth, (u) => { if (!done) { done = true; off(); resolve(u); } }, () => { if (!done) { done = true; resolve(null); } });
    setTimeout(() => { if (!done) { done = true; resolve(auth.currentUser); } }, 8000);
  });
  const uid = fbUser ? fbUser.uid : null;
  const docRef = (name) => F.doc(db, 'users', uid, 'docs', name);

  return {
    user: fbUser ? { uid, email: fbUser.email || '', name: fbUser.displayName || '' } : null,
    needEmail, linkError, arrived,
    // Google: a window. Where windows do not exist, the whole page goes there and comes back. A window that was only
    // blocked is reported instead: Safari loses the sign-in on the way back when the page goes there itself.
    async signInGoogle() {
      const provider = new A.GoogleAuthProvider();
      try { await A.signInWithPopup(auth, provider); } catch (e) {
        if (e && e.code === 'auth/operation-not-supported-in-this-environment') { await A.signInWithRedirect(auth, provider); return; }
        throw e;
      }
    },
    async sendLink(email) {
      await A.sendSignInLinkToEmail(auth, email, { url: here(), handleCodeInApp: true });
      try { localStorage.setItem(EMAIL_KEY, email); } catch { /* he will be asked for it again */ }
    },
    // Finishes an email sign-in: with the page's own address, or with a link pasted from the email.
    async finishLink(email, link) { await finish(email || savedEmail(), link || location.href); },
    async signOut() { await A.signOut(auth); },
    // Removes every saved document, then the account itself.
    async deleteAccount() {
      const snap = await F.getDocs(F.collection(db, 'users', uid, 'docs'));
      for (const d of snap.docs) await F.deleteDoc(d.ref);
      await A.deleteUser(auth.currentUser);
    },
    ref(name) {
      const r = docRef(name);
      return {
        async get() {
          const s = await F.getDoc(r);
          const d = s.exists() ? s.data() : null;
          return { exists: Boolean(d), data: () => (d ? JSON.parse(d.json) : undefined), t: d ? d.t || 0 : 0, metadata: { fromCache: false } };
        },
        async set(value, t) { await F.setDoc(r, { json: JSON.stringify(value), t: t || Date.now() }); },
        async delete() { await F.deleteDoc(r); },
      };
    },
  };
}
