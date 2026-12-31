/* Farm One 2.0 - sign-in, invites and the farm picker (18 Dec 2026).
 *
 * Firebase Auth (Google) replaces the 1.x sign-in (Google button + a sheet of
 * allowed emails). Who sees which farm is decided by the Firestore rules
 * (firestore.rules), not here; this file only shows what the rules allow.
 *
 * After sign-in:
 *   1. An invite for my email (invites/<email>) is accepted: I become a member
 *      of that farm with the invited role, and the invite is deleted.
 *   2. My farms are listed: the superuser sees every farm, others the farms
 *      where they are a member (collectionGroup 'members', uid == mine).
 *   3. No farm: a message (superuser: "create the first farm").
 *      One farm, or the last farm used: it opens straight away.
 *      More: the farm picker.
 *   4. window.farmOneEnter({ email, name, farm }) in index.html opens the app.
 *
 * window.FarmOne gives the rest of the app: user, farm {id, name, role},
 * isSuper, db, auth, switchFarm(), signOut().
 *
 * Testing on localhost: add ?emulator=1 to use the Auth and Firestore
 * emulators (firebase emulators:start --only auth,firestore).
 */
const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';
const [{ initializeApp }, A, F] = await Promise.all([
    import(SDK + 'firebase-app.js'),
    import(SDK + 'firebase-auth.js'),
    import(SDK + 'firebase-firestore.js'),
]);

// Must match isSuper() in firestore.rules.
const SUPERUSERS = ['juanignacioituarte@gmail.com'];
const LAST_FARM_KEY = 'current_farm';   // stored as farmone:current_farm (guard prefix)

const cfg = Object.assign({}, window.FARMONE_FIREBASE_CONFIG);
// On our own Firebase address, sign in through the same address: the
// redirect sign-in then works in a home-screen app and in Safari.
if (/\.(web\.app|firebaseapp\.com)$/.test(location.hostname)) cfg.authDomain = location.hostname;
const app = initializeApp(cfg);
const auth = A.getAuth(app);
const useEmulator = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]emulator=1/.test(location.search);
const db = useEmulator
    ? F.getFirestore(app)
    : F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
if (useEmulator) {
    A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    F.connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

const FarmOne = window.FarmOne = {
    // (Re)reads the farm's saved irrigation map. Called on entering a farm and
    // each time GROWTH opens, so a map saved meanwhile is used at once.
    async loadIrrigation() {
        if (!FarmOne.farm) return null;
        try {
            const ir = await F.getDoc(F.doc(db, `farms/${FarmOne.farm.id}/settings/irrigation`));
            FarmOne.irrigation = ir.exists() && ir.data().pct ? ir.data().pct : null;
            FarmOne.lowGround = (ir.exists() && ir.data().low) || [];
        } catch (e) { console.warn('Farm One: irrigation map not read', e); }
        return FarmOne.irrigation;
    },
    // Low ground that holds water (marked on the irrigation map).
    isLow(name) { return (FarmOne.lowGround || []).includes(String(name == null ? '' : name).trim().toLowerCase()); },
    // The share the growth model uses: low ground does not dry out, so it
    // grows as an irrigated paddock does, whatever its irrigated %.
    waterFrac(name) { const f = FarmOne.irrFrac(name); return f != null && FarmOne.isLow(name) ? 1 : f; },
    // Irrigated share 0..1 of a paddock from the irrigation map, or null.
    irrFrac(name) {
        const p = FarmOne.irrigation;
        if (!p) return null;
        const v = p[String(name == null ? '' : name).trim().toLowerCase()];
        return v == null ? 1 : Math.max(0, Math.min(100, Number(v) || 0)) / 100;
    },
    auth, db, F, user: null, farm: null, farms: [], isSuper: false,
    signIn, signOut, switchFarm, createFarm, moduleOn: (key) => !!FarmOne.farm && moduleOn(FarmOne.farm, key),
};

// ---------------- screen ----------------
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function show(html) {
    const box = $('fo-login-box');
    if (box) box.innerHTML = html;
    const ls = $('login-screen');
    if (ls) ls.style.display = 'flex';
}
const BTN = 'display:block; width:260px; margin:8px auto; padding:12px 14px; border-radius:8px; border:1px solid #ccc; background:#fff; font-size:15px; cursor:pointer;';
const BTN_GREEN = BTN + 'background:#27ae60; color:#fff; border-color:#27ae60; font-weight:bold;';
const SMALL = 'font-size:13px; color:#7f8c8d; margin:6px 0;';

function showSignIn(msg) {
    show(`<button id="fo-signin" style="${BTN}">
            <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="" style="width:18px; vertical-align:middle; margin-right:8px;">
            Sign in with Google</button>
          ${msg ? `<p style="${SMALL} color:#c0392b;">${esc(msg)}</p>` : ''}`);
    $('fo-signin').onclick = () => signIn();
}
function showBusy(text) { show(`<p style="${SMALL}">${esc(text)}</p>`); }

function showNoFarm() {
    const email = FarmOne.user.email;
    show(`<p style="font-weight:bold; margin:0 0 6px;">No farm yet</p>
          <p style="${SMALL}">Signed in as <b>${esc(email)}</b>.</p>
          <p style="${SMALL}">Ask your farm's admin to invite this email, then open the app again.</p>
          <button id="fo-retry" style="${BTN}">Check again</button>
          <button id="fo-out" style="${BTN}">Sign out</button>`);
    $('fo-retry').onclick = () => afterSignIn(FarmOne.user);
    $('fo-out').onclick = () => signOut();
}

function showPicker() {
    const rows = FarmOne.farms.map((f, i) => `<button data-i="${i}" class="fo-farm" style="${BTN}">
            <b>${esc(f.name)}</b><br><span style="font-size:12px; color:#7f8c8d;">${esc(f.role)}</span></button>`).join('');
    show(`<p style="font-weight:bold; margin:0 0 6px;">Choose a farm</p>
          ${rows || `<p style="${SMALL}">There are no farms yet.</p>`}
          ${FarmOne.isSuper ? `<button id="fo-new" style="${BTN_GREEN}">+ New farm</button>` : ''}
          <p style="${SMALL}">${esc(FarmOne.user.email)}</p>
          <button id="fo-out" style="${BTN}">Sign out</button>`);
    document.querySelectorAll('.fo-farm').forEach((b) => { b.onclick = () => enter(FarmOne.farms[+b.dataset.i]); });
    if ($('fo-new')) $('fo-new').onclick = () => showNewFarm();
    $('fo-out').onclick = () => signOut();
}

// Superuser only (the rules refuse anyone else). The full farm wizard (map,
// herds, modules) is wizard.html: a new farm opens there.
function showNewFarm() {
    show(`<p style="font-weight:bold; margin:0 0 6px;">New farm</p>
          <input id="fo-farm-name" placeholder="Farm name" style="width:240px; padding:10px; font-size:15px; border:1px solid #ccc; border-radius:8px;">
          <button id="fo-create" style="${BTN_GREEN}">Create farm</button>
          <button id="fo-back" style="${BTN}">Back</button>
          <p id="fo-msg" style="${SMALL}"></p>`);
    $('fo-back').onclick = () => showPicker();
    $('fo-create').onclick = async () => {
        const name = $('fo-farm-name').value.trim();
        if (!name) { $('fo-msg').textContent = 'Type the farm name.'; return; }
        $('fo-create').disabled = true;
        // A new farm opens in the setup wizard (paddocks, farm info, modules).
        try {
            const farm = await createFarm(name);
            try { localStorage.setItem(LAST_FARM_KEY, farm.id); } catch (e) {}
            location.href = 'wizard.html?farm=' + encodeURIComponent(farm.id) + (useEmulator ? '&emulator=1' : '');
        }
        catch (e) { $('fo-msg').textContent = 'Not created: ' + e.message; $('fo-create').disabled = false; }
    };
}

// ---------------- sign-in ----------------
function standalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}
async function signIn() {
    const provider = new A.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
        // A home-screen app cannot use pop-ups well: go to Google and back.
        if (standalone()) return await A.signInWithRedirect(auth, provider);
        await A.signInWithPopup(auth, provider);
    } catch (e) {
        if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
            return A.signInWithRedirect(auth, provider);
        }
        if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') {
            showSignIn('Sign-in did not work: ' + (e.code || e.message));
        }
    }
}
async function signOut() {
    try { localStorage.removeItem(LAST_FARM_KEY); localStorage.removeItem('auth_email'); localStorage.removeItem('auth_name'); } catch (e) {}
    await A.signOut(auth);
    location.reload();
}
function switchFarm() {
    try { localStorage.removeItem(LAST_FARM_KEY); } catch (e) {}
    location.reload();
}

// ---------------- farms ----------------
function slug(name) {
    return name.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 40) || 'farm';
}
async function createFarm(name) {
    let id = slug(name);
    for (let n = 2; (await F.getDoc(F.doc(db, 'farms', id))).exists(); n++) id = slug(name) + '-' + n;
    await F.setDoc(F.doc(db, 'farms', id), {
        name, modules: {}, createdBy: FarmOne.user.email, createdAt: F.serverTimestamp(),
    });
    const farm = { id, name, role: 'superuser' };
    FarmOne.farms.push(farm);
    return farm;
}

async function acceptInvite(user, email) {
    const invRef = F.doc(db, 'invites', email);
    let inv;
    try { inv = await F.getDoc(invRef); } catch (e) { return; }
    if (!inv.exists()) return;
    const { farm, role } = inv.data();
    const b = F.writeBatch(db);
    b.set(F.doc(db, 'farms', farm, 'members', user.uid), {
        uid: user.uid, email, name: user.displayName || email, role, joinedAt: F.serverTimestamp(),
    });
    b.delete(invRef);
    await b.commit();
}

async function listFarms(user) {
    if (FarmOne.isSuper) {
        const snap = await F.getDocs(F.collection(db, 'farms'));
        return snap.docs.map((d) => ({ id: d.id, name: d.data().name || d.id, role: 'superuser' }));
    }
    const snap = await F.getDocs(F.query(F.collectionGroup(db, 'members'), F.where('uid', '==', user.uid)));
    const farms = await Promise.all(snap.docs.map(async (m) => {
        const id = m.ref.parent.parent.id;
        let name = id;
        try { const f = await F.getDoc(F.doc(db, 'farms', id)); if (f.exists()) name = f.data().name || id; } catch (e) {}
        return { id, name, role: m.data().role };
    }));
    return farms;
}

async function afterSignIn(user) {
    FarmOne.user = user;
    const email = (user.email || '').toLowerCase();
    FarmOne.isSuper = user.emailVerified && SUPERUSERS.includes(email);
    showBusy('Loading your farms...');
    try {
        if (!FarmOne.isSuper) await acceptInvite(user, email);
        FarmOne.farms = (await listFarms(user)).sort((a, b) => a.name.localeCompare(b.name));
    } catch (e) {
        console.error('Farm One: farms not loaded', e);
        show(`<p style="${SMALL} color:#c0392b;">Could not load your farms (${esc(e.code || e.message)}).</p>
              <button id="fo-retry" style="${BTN}">Try again</button><button id="fo-out" style="${BTN}">Sign out</button>`);
        $('fo-retry').onclick = () => afterSignIn(user);
        $('fo-out').onclick = () => signOut();
        return;
    }
    const last = localStorage.getItem(LAST_FARM_KEY);
    const lastFarm = FarmOne.farms.find((f) => f.id === last);
    if (lastFarm) return enter(lastFarm);
    if (FarmOne.farms.length === 1 && !FarmOne.isSuper) return enter(FarmOne.farms[0]);
    if (FarmOne.farms.length === 0 && !FarmOne.isSuper) return showNoFarm();
    showPicker();
}

// ---------------- data: each farm reads its own Firebase data ----------------
/* The 1.x screens still fetch the live Wainono sheets. Once a farm is open,
 * those reads (GET) are answered here instead (18 Dec 2026):
 *   core -> from farms/<farm>/... in Firebase, in the shape the sheet gave:
 *     main script ?type=paddocks, ?type=breaks, feed settings (no type),
 *     the farmwalk CSV, and the Cloud paddock geojson (fallback).
 *   sources -> other sheet reads (fert, silage, roster, H&S, vehicles, the
 *     NDVI / calibration / exclusions CSVs, ...) that import.html copied as
 *     is into farms/<farm>/sources/<key> (see sourceKey). The saved text is
 *     given back exactly as the sheet gave it. Each one is read from Firebase
 *     once per page visit, then kept in memory.
 *   anything else from the live sheets / scripts / NDVI bucket, or a source
 *   not copied yet, or one Firebase could not read:
 *     farm.liveSheets true (Wainono, set by import.html) -> the live sheet,
 *     read only; otherwise an empty answer, so the farm shows nothing that
 *     is not its own.
 * Saves (POST) are still refused by farmone-guard.js. */
const LIVE = {
    script: 'https://script.google.com/macros/s/AKfycbzRkkZ9pxJnFYiBpbLdgy_WXoG_itdfnjL199NvOLLxCGrPfh2drA1lcCVditsKxbe2/exec',
    farmwalkCsvGid: 'gid=470390408',
    farmwalkCsvDoc: '2PACX-1vQ1OhQkUXzp_TuFwnePsBSp2XlHE7Pw165eReEsOUyLwSldUuvviIdx-M8j0bbII2SYc7trwpjfM6aA',
    geojson: 'https://storage.googleapis.com/ndvi-exports/wainono.geojson',
    hs: 'https://script.google.com/macros/s/AKfycbxMYjvvuAoNrqzQSECZ_Jit2hN7L1uRyAQCmg1qzusXeRmZiZ4DLoOCxJCsorPBNcRu/exec',
    ro: 'https://script.google.com/macros/s/AKfycbx_qBldXyEMoIev8kxT8mCOZGSZBTlnymEsBA6pMLiJGboKVBYEryrMJDSzIdeIdlVUfA/exec',
    vm: 'https://script.google.com/macros/s/AKfycbwLagHHxQCqTaKWmW9XaopIPBwWAVmL9Z_bk0v22eFEvIuz7ucY9oHNOEdVdDpaRkZ_cA/exec',
    pub1: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRBBRftvApfrkHKVQh9FV1qsYVy3Y2whaHKfyAWJ5Ymbc1cTcw7IzB4epF8h_-rN1dxD-N7bdaJyp1V/pub',
    pub2: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ1OhQkUXzp_TuFwnePsBSp2XlHE7Pw165eReEsOUyLwSldUuvviIdx-M8j0bbII2SYc7trwpjfM6aA/pub',
};
// The farms/<farm>/sources/<key> doc that holds a copy of this GET, or null.
// paddocks, breaks, feed settings and the farmwalk CSV are not sources: they
// are answered from their own structured data above.
function sourceKey(url) {
    const q = url.indexOf('?');
    const baseUrl = q < 0 ? url : url.slice(0, q);
    const params = new URLSearchParams(q < 0 ? '' : url.slice(q + 1));
    const scripts = { main: LIVE.script, hs: LIVE.hs, ro: LIVE.ro, vm: LIVE.vm };
    for (const [prefix, b] of Object.entries(scripts)) {
        if (baseUrl !== b) continue;
        const type = params.get('type');
        if (!type) return null;
        if (prefix === 'main' && ['paddocks', 'breaks', 'feed_settings'].includes(type)) return null;
        if (prefix === 'ro' && type === 'get_roster' && params.get('sheetName')) {
            return 'ro:get_roster:' + params.get('sheetName').replace(/\//g, '_');
        }
        return prefix + ':' + type;
    }
    const pubs = { PUB1: LIVE.pub1, PUB2: LIVE.pub2 };
    for (const [name, b] of Object.entries(pubs)) {
        if (baseUrl !== b) continue;
        const gid = params.get('gid');
        if (!gid || (name === 'PUB2' && gid === '470390408')) return null;
        return 'csv:' + name + ':' + gid;
    }
    return null;
}
const jsonRes = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } });
const textRes = (t) => new Response(t, { status: 200, headers: { 'Content-Type': 'text/csv' } });
const csvCell = (v) => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

function installDataRouter(farmId, liveSheets) {
    const base = `farms/${farmId}`;
    const all = async (sub) => (await F.getDocs(F.collection(db, `${base}/${sub}`))).docs;
    const answers = {
        async paddocks() {
            const paddocks = (await all('paddocks')).map((d) => {
                const p = d.data();
                let geometry = [];
                try { geometry = JSON.parse(p.geometryJson || '[]'); } catch (e) {}
                return { paddockId: d.id, name: p.name, farmId: p.sheetFarmId || farmId, calcArea: p.areaHa || 0, geometryType: p.geometryType || 'MultiPolygon', geometry };
            });
            return jsonRes({ status: 'success', paddocks });
        },
        async geojson() {
            const features = (await all('paddocks')).map((d) => {
                const p = d.data();
                let coordinates = [];
                try { coordinates = JSON.parse(p.geometryJson || '[]'); } catch (e) {}
                return { type: 'Feature', properties: { name: p.name, calcArea: p.areaHa || 0, paddockId: d.id }, geometry: { type: p.geometryType || 'MultiPolygon', coordinates } };
            });
            return jsonRes({ type: 'FeatureCollection', features });
        },
        async breaks() {
            const breaks = (await all('breaks')).map((d) => d.data())
                .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
            return jsonRes({ status: 'success', breaks });
        },
        async feed() {
            const d = await F.getDoc(F.doc(db, `${base}/settings/feed`));
            return jsonRes(d.exists() ? d.data() : {});
        },
        async farmwalkCsv() {
            const walks = (await all('farmwalks')).map((d) => d.data()).sort((a, b) => String(a.date).localeCompare(String(b.date)));
            const lines = ['Date,paddock,cover,reason'];
            walks.forEach((w) => {
                const [y, m, dd] = String(w.date).split('-').map(Number);
                const date = `${dd}/${m}/${y}`;
                (w.rows || []).forEach((r) => lines.push([date, r.paddock, r.cover, r.reason].map(csvCell).join(',')));
            });
            return textRes(lines.join('\n') + '\n');
        },
    };
    // The satellite CSV the 1.x screens expect (paddock_name, date dd/mm/yyyy,
    // ndvi_mean, cloud_pc, map_id), newest 15 dates; null when the farm has none.
    const ndviCsv = async () => {
        const snap = await F.getDocs(F.query(F.collection(db, `${base}/ndvi`), F.orderBy('date', 'desc'), F.limit(15)));
        if (snap.empty) return null;
        const lines = ['paddock_name,date,ndvi_mean,cloud_pc,map_id'];
        const ndre = {};   // ndvi tile url -> ndre tile url, for the NDRE button
        snap.docs.forEach((d) => {
            const n = d.data();
            const [y, m, dd] = String(n.date).split('-');
            const date = `${dd}/${m}/${y}`;
            const url = (n.tiles && n.tiles.ndvi && n.tiles.ndvi.url) || '';
            if (url && n.tiles.ndre && n.tiles.ndre.url) ndre[url] = n.tiles.ndre.url;
            Object.values(n.paddocks || {}).forEach((p) => {
                lines.push([p.name, date, p.ndvi == null ? '' : p.ndvi, n.cloudPc == null ? '' : n.cloudPc, url].map(csvCell).join(','));
            });
        });
        window.FARMONE_NDRE = ndre;
        const btn = document.getElementById('btn-ndre');
        if (btn && Object.keys(ndre).length) btn.style.display = '';
        return lines.join('\n') + '\n';
    };
    // key -> Promise of { kind, text } or null (no copy). Read once per visit.
    const sourceCache = new Map();
    const readSource = (key) => {
        if (!sourceCache.has(key)) {
            sourceCache.set(key, (async () => {
                const docId = key.replace(/\//g, '_');
                const meta = await F.getDoc(F.doc(db, `${base}/sources/${docId}`));
                if (!meta.exists()) return null;
                const chunks = (await F.getDocs(F.collection(db, `${base}/sources/${docId}/chunks`)))
                    .docs.map((d) => d.data()).sort((a, b) => a.i - b.i);
                return { kind: meta.data().kind, text: chunks.map((c) => c.data || '').join('') };
            })().catch((e) => {
                sourceCache.delete(key);   // try again on the next read
                throw e;
            }));
        }
        return sourceCache.get(key);
    };
    // ---------------- saving (18 Dec 2026) ----------------
    /* The 1.x screens save by POSTing to the main Apps Script. For a farm that
     * does not use the live sheets, these saves go to farms/<farm>/ instead,
     * answered in the shape the script gave:
     *   farmwalk_load {date d/m/yyyy, entries [{paddock, cover, reason, remove}],
     *     mode 'merge' or full replace} -> farmwalks/<YYYY-MM-DD> {date, rows, count}
     *     (same rules as loadFarmwalk in the Apps Script: merge only touches the
     *     paddocks sent, changes them in place, remove:true drops one; full
     *     replace is the history editor; no rows left deletes the walk)
     *   breaks {breaks: the whole list} -> breaks/<id>, writing only what
     *     changed and deleting ids that are gone (the script rewrote the tab)
     *   feed_settings {...} -> settings/feed (merged) and settings/herds
     * Anything else is refused, as before (the guard's message).
     * Wainono (liveSheets) stays read-only: its saves are refused by the guard.
     * The Firestore rules decide who may write (worker and up). */
    const keyOf = (v) => String(v == null ? '' : v).trim().toLowerCase().replace(/\s+/g, ' ');
    const okRes = (o) => jsonRes(Object.assign({ status: 'success' }, o || {}));
    const errRes = (m) => jsonRes({ status: 'error', message: m });
    const isoDay = (nz) => {
        const p = String(nz || '').trim().split('/').map(Number);
        if (p.length !== 3 || p.some((x) => !x)) return null;
        return `${p[2]}-${String(p[1]).padStart(2, '0')}-${String(p[0]).padStart(2, '0')}`;
    };
    const saveFarmwalk = async (body) => {
        const day = isoDay(body.date);
        if (!day) return errRes('Missing date');
        if (!Array.isArray(body.entries)) return errRes('Payload entries must be array');
        const ref = F.doc(db, `${base}/farmwalks/${day}`);
        return F.runTransaction(db, async (tx) => {
            const cur = await tx.get(ref);
            let rows = cur.exists() ? (cur.data().rows || []).slice() : [];
            const before = rows.length;
            let removed = 0, updated = 0, added = 0;
            if (body.mode === 'merge') {
                body.entries.forEach((e) => {
                    if (!e || !e.paddock) return;
                    const k = keyOf(e.paddock);
                    const i = rows.findIndex((r) => keyOf(r.paddock) === k);
                    if (e.remove) { if (i >= 0) { rows.splice(i, 1); removed++; } return; }
                    const row = { paddock: String(e.paddock), cover: Number(e.cover) || 0, reason: e.reason ? String(e.reason) : '' };
                    // a paddock already in this walk keeps its name and place
                    if (i >= 0) { row.paddock = rows[i].paddock; rows[i] = row; updated++; } else { rows.push(row); added++; }
                });
            } else {
                removed = before;
                rows = body.entries.filter((e) => e && e.paddock && !e.remove)
                    .map((e) => ({ paddock: String(e.paddock), cover: Number(e.cover) || 0, reason: e.reason ? String(e.reason) : '' }));
                added = rows.length;
            }
            if (rows.length) {
                tx.set(ref, { date: day, rows, count: rows.length, updatedAt: F.serverTimestamp(), updatedBy: (FarmOne.user && FarmOne.user.email) || '' });
            } else if (cur.exists()) {
                tx.delete(ref);
            }
            return okRes({ replaced: removed, removed, updated, added });
        });
    };
    const saveBreaks = async (body) => {
        if (!Array.isArray(body.breaks)) return errRes('Payload breaks must be array');
        const col = F.collection(db, `${base}/breaks`);
        const have = new Map((await F.getDocs(col)).docs.map((d) => [d.id, JSON.stringify(d.data())]));
        const ops = [];
        const keep = new Set();
        body.breaks.forEach((b) => {
            if (!b || b.id == null) return;
            const id = String(b.id).replace(/\//g, '_');
            keep.add(id);
            const data = JSON.parse(JSON.stringify(b));   // drops undefined values Firestore refuses
            if (have.get(id) !== JSON.stringify(data)) ops.push(['set', id, data]);
        });
        have.forEach((_, id) => { if (!keep.has(id)) ops.push(['del', id]); });
        for (let i = 0; i < ops.length; i += 400) {
            const batch = F.writeBatch(db);
            ops.slice(i, i + 400).forEach(([op, id, data]) => (op === 'set' ? batch.set(F.doc(col, id), data) : batch.delete(F.doc(col, id))));
            await batch.commit();
        }
        return okRes({ count: keep.size, written: ops.length });
    };
    const saveFeed = async (body) => {
        const s = Object.assign({}, body);
        delete s.type; delete s.herdEdit; delete s.deleteHerds;
        const data = JSON.parse(JSON.stringify(s));
        await F.setDoc(F.doc(db, `${base}/settings/feed`), data, { merge: true });
        if (Array.isArray(data.customHerds) || data.herdCows) {
            const h = {};
            if (Array.isArray(data.customHerds)) h.herds = data.customHerds;
            if (data.herdCows) h.herdCows = data.herdCows;
            await F.setDoc(F.doc(db, `${base}/settings/herds`), h, { merge: true });
        }
        return okRes();
    };
    const save = (raw) => {
        let body;
        try { body = JSON.parse(typeof raw === 'string' ? raw : ''); } catch (e) { body = null; }
        const type = body && body.type;
        const run = { farmwalk_load: saveFarmwalk, breaks: saveBreaks, feed_settings: saveFeed }[type];
        if (!run) return Promise.resolve(errRes('Farm One 2.0: saving "' + (type || '?') + '" is not built yet'));
        return run(body).catch((e) => {
            console.error('Farm One: could not save ' + type, e);
            const m = e && e.code === 'permission-denied' ? 'your role on this farm cannot save' : ((e && (e.code || e.message)) || 'error');
            return errRes('Not saved: ' + m);
        });
    };
    const tag = document.getElementById('fo-test-tag');
    if (tag) {
        tag.textContent = liveSheets ? 'FARM ONE 2.0 - WAINONO COPY, NOT SAVED' : 'FARM ONE 2.0 TEST - farmwalks and breaks SAVE';
        if (!liveSheets) tag.style.background = '#2980b9';
    }

    const realFetch = window.fetch;
    window.fetch = function (input, init) {
        const url = typeof input === 'string' ? input : ((input && input.url) || String(input || ''));
        const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        if (method === 'POST' && !liveSheets && url.startsWith(LIVE.script)) return save(init && init.body);
        if (method !== 'GET') return realFetch(input, init);
        let which = null;
        if (url.startsWith(LIVE.script)) {
            const type = (url.match(/[?&]type=([^&]+)/) || [])[1];
            if (type === 'paddocks') which = 'paddocks';
            else if (type === 'breaks') which = 'breaks';
            else if (!type || type === 'feed_settings') which = 'feed';
        } else if (url.includes(LIVE.farmwalkCsvDoc) && url.includes(LIVE.farmwalkCsvGid)) which = 'farmwalkCsv';
        else if (url.startsWith(LIVE.geojson)) which = 'geojson';
        if (which) {
            return answers[which]().catch((e) => {
                console.error('Farm One: could not read ' + which + ' from Firebase', e);
                return jsonRes({ status: 'error', message: 'Farm One: ' + which + ' not readable: ' + (e.code || e.message) });
            });
        }
        const fallback = () => {
            const live = /^https:\/\/(script\.google\.com|docs\.google\.com\/spreadsheets|storage\.googleapis\.com\/ndvi-exports)/.test(url);
            if (live && !liveSheets) {
                // Not this farm's data: answer empty.
                return Promise.resolve(/output=csv|\.csv(\?|$)/.test(url)
                    ? textRes('')
                    : jsonRes({ status: 'error', message: 'Farm One: not set up for this farm yet' }));
            }
            return realFetch(input, init);
        };
        const viaSource = () => {
            const key = sourceKey(url);
            if (key) {
                return readSource(key).then((src) => {
                    if (!src) return fallback();
                    return new Response(src.text, { status: 200, headers: { 'Content-Type': src.kind === 'text' ? 'text/csv' : 'application/json' } });
                }, (e) => {
                    console.error('Farm One: could not read source ' + key + ' from Firebase', e);
                    return fallback();
                });
            }
            return fallback();
        };
        // NDVI (the satellite CSV): from farms/<farm>/ndvi, written by the
        // NDVI Cloud Function (functions/main.py). A farm with no NDVI there
        // yet (e.g. Wainono until the function runs for it) uses its copy or
        // the live sheet as before.
        if (url.startsWith(LIVE.pub1) && /[?&]gid=1426555702(&|$)/.test(url)) {
            return ndviCsv().then((csv) => (csv == null ? viaSource() : textRes(csv)), (e) => {
                console.error('Farm One: could not read NDVI from Firebase', e);
                return viaSource();
            });
        }
        return viaSource();
    };
}

// ---------------- modules: hide the ones that are off ----------------
/* farms/<farm>.modules is set in wizard.html (superuser only). A module that
 * is off loses its buttons and menu items (18 Dec 2026). The 1.x screens
 * draw some buttons later (e.g. GRAZING ORDER in BREAKS), so this is CSS on
 * the button's id or onclick, which also catches those.
 * No module set at all: a farm that still reads the live sheets (Wainono)
 * keeps everything; any other farm has every module off until it is set.
 * Treatments and Drafting gate have no button in the app yet. */
const MODULE_UI = {
    estimated: ['#fw-view-estimate', '#wedge-src-estimated', '[onclick*="openGrowthPage"]'],
    satellite: ['#btn-ndvi', '#btn-ndre', '#fw-view-satellite', '#pm-bg-ndvi'],
    partial: ['#btn-check'],
    feed: ['#btn-mode-feed', '#btn-plan'],
    grazing_order: ['[onclick*="openGrazingOrder"]'],
    fert: ['[onclick*="switchDashboardMode(\'fert\')"]'],
    silage: ['[onclick*="switchDashboardMode(\'silage\')"]'],
    print_map: ['[onclick*="switchDashboardMode(\'print_map\')"]'],
    area_report: ['[onclick*="switchDashboardMode(\'weekly_report\')"]'],
    weather: ['[onclick*="switchDashboardMode(\'weather\')"]'],
    health_safety: ['[onclick*="switchDashboardMode(\'health_safety\')"]'],
    roster: ['[onclick*="switchDashboardMode(\'roster\')"]'],
    vehicles: ['[onclick*="switchDashboardMode(\'vehicle_maintenance\')"]'],
    maintenance: ['[onclick*="switchDashboardMode(\'maintenance\')"]'],
    pke: ['[onclick*="openPkePage"]'],
    pumps: ['[onclick*="openPumpsPage"]'],
    audio_breaks: ['[onclick*="switchDashboardMode(\'audio_settings\')"]'],
};
function moduleOn(farm, key) {
    const m = farm.modules || {};
    if (!Object.keys(m).length) return farm.liveSheets === true;
    return m[key] === true;
}
function applyModules(farm) {
    const off = Object.keys(MODULE_UI).filter((k) => !moduleOn(farm, k));
    let st = document.getElementById('fo-modules-off');
    if (!st) { st = document.createElement('style'); st.id = 'fo-modules-off'; document.head.appendChild(st); }
    st.textContent = off.length ? off.flatMap((k) => MODULE_UI[k]).join(',\n') + ' { display: none !important; }' : '';
    farm.modulesOff = off;
}

// The phone storage is per farm (farmone-guard.js), fixed when the page loads.
// Opening another farm saves it as the current one and reloads, once.
async function enter(farm) {
    const flag = 'farmone_reload_' + farm.id;   // stops a reload loop if storage fails
    if (window.FARMONE_STORAGE_FARM !== farm.id) {
        try { localStorage.setItem(LAST_FARM_KEY, farm.id); } catch (e) {}
        if (!sessionStorage.getItem(flag)) { sessionStorage.setItem(flag, '1'); location.reload(); return; }
    } else sessionStorage.removeItem(flag);
    FarmOne.farm = farm;
    try { localStorage.setItem(LAST_FARM_KEY, farm.id); } catch (e) {}
    let farmDoc = {};
    try { const d = await F.getDoc(F.doc(db, 'farms', farm.id)); farmDoc = d.exists() ? d.data() : {}; } catch (e) {}
    farm.liveSheets = farmDoc.liveSheets === true;
    farm.modules = farmDoc.modules || {};
    // Irrigated share of each paddock, from the irrigation map (irrigation.html):
    // farms/<farm>/settings/irrigation.pct {paddock name lower case: 0..100}.
    // null when the farm has no irrigation map yet (GR then uses its old
    // per-phone irrigated / dryland taps).
    await FarmOne.loadIrrigation();
    installDataRouter(farm.id, farm.liveSheets);
    applyModules(farm);
    const u = FarmOne.user;
    const info = { email: (u.email || '').toLowerCase(), name: u.displayName || u.email, farm, isSuper: FarmOne.isSuper };
    window.dispatchEvent(new CustomEvent('farmone:ready', { detail: info }));
    if (typeof window.farmOneEnter === 'function') window.farmOneEnter(info);
}

// ---------------- start ----------------
showBusy('Starting...');
A.getRedirectResult(auth).catch((e) => showSignIn('Sign-in did not work: ' + (e.code || e.message)));
A.onAuthStateChanged(auth, (user) => {
    if (!user) return showSignIn();
    if (FarmOne.user && FarmOne.user.uid === user.uid && FarmOne.farm) return;   // token refresh
    afterSignIn(user);
});
