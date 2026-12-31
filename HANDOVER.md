# Farm One (2.0) - handover notes

Name: **Farm One** (Juani, 18 Dec 2026), replacing "Wainono Farm App" in what
users see: page title, sign-in screen, home screen name (manifest), access
request email. Farm data names stay (the "Wainono Station" weather tab,
wainono.geojson): they belong to the Wainono farm, not to the app.

This repo (`juanignacioituarte-prog/farmone`, `C:\dev\farmone`, page
https://juanignacioituarte-prog.github.io/farmone/) is the 2.0 version of the
farm app. It started on 18 Dec 2026 as a full copy of the live app (wainono,
v1.1.111). The live app stays in wainono / `C:\dev\onefarm`; the notes below
this section are the live app's handover, still true here until 2.0 changes
them.

- Remote `origin` = farmone. Remote `wainono` = the live app, fetch only (its
  push address is disabled). A live fix wanted here: `git fetch wainono`, then
  merge or cherry-pick.
- Second computer, once: `git clone https://github.com/juanignacioituarte-prog/farmone.git /c/dev/farmone`

## 2.0 plan (not built yet)

**Kept apart from the live app: DONE 18 Dec 2026 (farmone-guard.js)**
`farmone-guard.js` is the FIRST script of every page except gate.html:
1. No saves: every POST to script.google.com is refused with an Apps
   Script style error, so screens show their normal "not saved" message.
   Reads (GET) still show live data; checked that the scripts' doGet only
   reads. An orange tag "FARM ONE 2.0 TEST - NOT SAVED" shows on the page.
   Remove this part only when no page talks to the live scripts any more.
   SAVING TO FIREBASE (18 Dec 2026, farmone-auth.js `save`): on a farm
   WITHOUT liveSheets, the main script's POSTs are answered from Firestore
   before the guard sees them:
   * farmwalk_load -> farms/<f>/farmwalks/<YYYY-MM-DD> {date, rows[{paddock,
     cover, reason}], count, updatedAt, updatedBy}, in a transaction. Same
     rules as the Apps Script loadFarmwalk: merge touches only the paddocks
     sent (a paddock already there keeps its name and place), remove:true
     drops one, full replace = history editor, no rows left = walk deleted.
   * breaks (the whole list) -> farms/<f>/breaks/<id>; only changed ones are
     written, ids no longer in the list are deleted.
   * feed_settings -> settings/feed (merge) + herds into settings/herds.
   * any other type -> "saving X is not built yet" (fert, out, units,
     paddock edits, herd log, walk order... still to do).
   IRRIGATION MAP (18 Dec 2026, irrigation.html, menu "💧 Irrigation map"):
   draw pivot circles and areas (pivot / roto rainer / other) over the
   paddocks; each paddock's irrigated % = share of its area inside the drawn
   shapes (turf 7.1: shapes unioned, then intersected; >=98 -> 100, <=2 -> 0).
   A % can be set by hand per paddock (overrides). Saved to
   farms/<f>/settings/irrigation {shapes, overrides, pct {name lower: 0..100},
   updatedAt, updatedBy}; workers+ save. No shapes = 100% unless set by hand.
   Wainono's first open pre-sets the 24 red (dryland) paddocks of the paper
   map to 0% (START_DRY in irrigation.html) - Juani still has to draw the
   pivots/roto areas and Save. farmone-auth.js loads pct at enter() as
   FarmOne.irrigation / FarmOne.irrFrac(name); gr.html (in the app's iframe)
   and the app's growth copy (grIrrFrac) mix the irrigated and dryland runs by
   that share, per paddock and in the calibration. With no map saved they fall
   back to gr.html's old per-phone taps (gr_irrigation_class).
   The tag turns blue: "farmwalks and breaks SAVE". Wainono (liveSheets)
   keeps the orange "WAINONO COPY, NOT SAVED" and the guard refuses.
   Emulator test: worker saves all three; viewer gets "your role on this
   farm cannot save" (rules); Wainono refused; the app reads the walk CSV
   and breaks back.
2. Own phone storage: every localStorage key gets the prefix `farmone:`
   (patched on Storage.prototype). So 2.0 starts empty on a phone (sign in
   again) and never touches /wainono/'s drafts, breaks or sign-in.
3. sw.js: caches are named `farmone-v...` and it only deletes `farmone-`
   caches. Live-app fix for the OTHER session: wainono's sw.js deletes every
   cache that is not its own name, so it also deletes Farm One's cache
   (harmless, the page just downloads again); filter by its own prefix.
Not guarded: gate.html (drafting gate remote, its own Firebase project,
controls the real gate). Tested 18 Dec 2026 on localhost: POST refused,
GET works, keys prefixed.

**Farm creator and modules (Juani, 18 Dec 2026)**
Farm One is a simpler app for many farms. A wizard creates a farm: drop the
map (KML / GeoJSON / shapefile -> paddocks, names, areas), basic farm info
(name, herds and cows, residual, rotation, irrigated or dry; location from
the map), then its own database space and its own users (invite by email,
roles). The same wizard (later "Farm management") turns modules on or off
per farm; a module that is off has no tab, menu item or map layer.
Who turns modules on or off: ONLY Juani, as the app owner (Juani, 18 Dec
2026). A farm's own admin cannot. So there is an owner role above every
farm: it creates farms and sets each farm's modules; farm admins manage
their own farm's users and data.
Who sees which farm (Juani, 18 Dec 2026):
- Superuser (Juani): sees and opens ALL farms from the app.
- Every other user sees only the farm(s) they were invited to.
- One person can be invited to more than one farm, so the app needs a
  farm picker (switch farm) for them; with one farm it opens straight in.
- Role per farm (Juani, 18 Dec 2026): a person's role is set on each farm
  on its own (e.g. admin on farm A, normal user on farm B). Each farm keeps
  its own member list with roles.
- Farm roles (Juani, 18 Dec 2026), each one can do everything the one
  below it can:
  * Admin: manages the farm's users and farm configuration, AND does all
    Worker jobs.
  * Worker: farm work - farmwalks, breaks, saving data.
  * Viewer: looks only, changes nothing (e.g. owner, consultant).
  Superuser (Juani) is above all of these, on every farm.
- Today (1.x) there are no real roles: isAdmin() in index.html is two
  hard-coded emails (Juani, Adrian); everyone else signed in is a user.
Split (core AGREED with Juani 18 Dec 2026):
- Core, always on: map and paddocks, FARMWALK measured, BREAKS, Farm
  configuration, users.
- Modules: Estimated covers (growth model), Satellite / NDVI, Partial walks,
  Feed / Plan, Grazing order, Fert, Silage, Print map, Weekly area report,
  Weather, Health & Safety, Roster, Vehicle maintenance, Farm maintenance,
  PKE silo, Pumps, Audio aid for breaks, Cow treatments (treatment.html),
  Drafting gate (gate.html).
- Treatments and Drafting gate added as modules by Juani 18 Dec 2026. Today
  they are separate pages with their own sign-in and data (treatment: two
  Apps Scripts + a published sheet; gate: its own Firebase project). To do:
  bring them INTO the app as modules (same sign-in, same farm, same
  Firebase), like the others.
- How page modules join the app (AGREED with Juani 18 Dec 2026), for
  Treatments, Drafting gate, PKE silo and Pumps:
  * The ⋮ menu shows the module only when it is on for this farm.
  * It opens in the SAME window (not a new tab), with a back button to the
    map, and is told the farm (e.g. treatment.html?farm=<farm>).
  * The page uses Farm One's Firebase sign-in (the same site, so it is
    already signed in) and saves under farms/<farm>/<module>/.
  Why: today PKE and Pumps ask for sign-in and often never finish. The app
  keeps only `auth_email` forever, but their scripts need a Google ID token,
  which lasts 1 hour (`farm_google_token`); and openInNewTab() on a phone
  leaves the home-screen app for the browser (on iPhone it has its own
  storage, and the Google prompt there is often blocked). Firebase renews
  its token by itself, and the same window keeps the home-screen app.
- Some need another one: Fert needs BREAKS; Estimated needs FARMWALK; Grazing
  order needs Estimated; Satellite needs the NDVI sync for that farm's map;
  PKE silo and Pumps need that farm's own sensors / portal.
Database: Juani asked whether Sheets is still right. Advice given: Firebase
(Firestore + Google sign-in): per-farm access rules, offline saving, live
updates, free tier; Sheets kept as an export. DECIDED 18 Dec 2026: Firebase.

**One database for everything (Juani, 18 Dec 2026)**
Today the data is spread over many places (found 18 Dec 2026 in this repo):
- Main Apps Script (`GOOGLE_SCRIPT_URL`, wainono_apps_script.js, the feed
  sync sheet): paddocks, farmwalks, partial walks, breaks, out / out parts,
  units, walk order, herd cows and log, feed settings, fert, silage (bales,
  locations, products, log), farm maintenance jobs, users (auth list).
- A second published sheet (2PACX-1vRBBR...): satellite data, the old out
  list, calibration, feed settings CSV.
- Map: wainono.geojson in Google Cloud Storage (ndvi-exports bucket); NDVI
  from the farm-biomass-sync GitHub Action.
- Own Apps Scripts, each with its own sheet: Health & Safety
  (`HS_GOOGLE_SCRIPT_URL`), Roster (`ROSTER_GOOGLE_SCRIPT_URL`), Vehicle
  maintenance (`VEHICLE_GOOGLE_SCRIPT_URL`).
- Separate pages with their own scripts: pke.html, pump.html, kline.html,
  shed.html and treatment.html (two scripts + a published sheet each).
- gate.html (drafting gate remote): Firebase.
- Settings only on the phone: audio and map settings, plan choices.
Goal: in 2.0 every module of a farm keeps its data in ONE database, inside
that farm's space (farms/<farm>/<module>/...), behind one sign-in and the
farm's own users and roles. A module's data moves there when the module
is rebuilt for 2.0; old sheets become read-only and then an export.
The bound scripts (H&S, Roster, Vehicles) are not in `clasp list`, so
their sheets still have to be found from the script editor.

**Firebase data model (AGREED with Juani 18 Dec 2026)**
Firestore, Google sign-in.
- `farms/<farm>`: farm info (name, location, herds and cows, residual,
  rotation, irrigated or dry) and `modules` ({fert: true, silage: false,
  ...}); only the superuser may change `modules`.
- `farms/<farm>/members/<uid>`: email, name, role (admin / worker /
  viewer).
- `farms/<farm>/paddocks/<id>`: name, area, shape.
- `farms/<farm>/farmwalks/<id>`: date, walked by, cover per paddock.
- `farms/<farm>/breaks/<id>`.
- Later one sub-folder per module: `fert`, `silage`, `roster`, ...
- `invites/<email>`: farm and role; on first Google sign-in the person
  becomes a member of that farm and the invite is removed.
- Superuser: a short list of superuser accounts (Juani) read by the rules.
Rules (enforced by Firebase, not by the app): read a farm only as a member
(or superuser); viewer reads only; worker also writes farm data; admin
also manages members and farm configuration; superuser everything,
including `modules`.
gate.html uses a different Firebase project (drafting-gate, Realtime
Database); Farm One gets its own new project.

**Firebase project (made by Juani 18 Dec 2026)**
- Project `farmone-76b21` (Juani's Google account), console
  https://console.firebase.google.com/project/farmone-76b21/overview
- Web app "Farm One web"; its settings are in `firebase-config.js`
  (not secret).
- Hosting: DECIDED 18 Dec 2026, Farm One moves from GitHub Pages to Firebase
  Hosting, address https://farmone-76b21.web.app (own origin, so no shared
  storage with wainono; allows a private repo for free).
- Publishing: LIVE since 18 Dec 2026. `.github/workflows/firebase-hosting.yml`
  publishes every push to main (about 1 minute); first run succeeded.
  Keyless, no secret in GitHub: Workload Identity Federation, pool `github`,
  provider `github-farmone` (issuer token.actions.githubusercontent.com,
  condition: repository == juanignacioituarte-prog/farmone), which may act
  as service account `github-action-1501451076@farmone-76b21.iam.gserviceaccount.com`
  (roles: Firebase Hosting Admin, Firebase Authentication Admin, Cloud Run
  Viewer, API Keys Viewer). IAM, IAM Credentials and STS APIs are on.
  (`firebase init hosting:github` failed: the IAM API was off, then GitHub
  refused its repo access; the keyless way replaced it.)
- The old GitHub Pages copy (github.io/farmone/) is still published too.
  Turn Pages off once nobody uses that address.
- Sign-in: BUILT 18 Dec 2026, `farmone-auth.js` (ES module, Firebase JS SDK
  10.14.1 from gstatic, the same version as gate.html). It replaced the 1.x
  Google button, the sheet of allowed emails (AUTH_CSV_URL) and the Google
  ID-token sharing (farm_google_token) in index.html. Flow: Google sign-in
  (pop-up; redirect in a home-screen app) -> accept invites/<email> ->
  list my farms (superuser: all; others: collectionGroup members where
  uid == mine) -> open the only / last farm (`farmone:current_farm`), or
  the farm picker; superuser gets "+ New farm" (name only; the wizard
  comes later) -> window.farmOneEnter() sets auth_email / auth_name (the
  1.x code still reads them) and runs init() + loadBreaks().
  window.FarmOne = { user, farm {id,name,role}, farms, isSuper, db, auth,
  F (Firestore functions), switchFarm(), signOut(), createFarm() }.
  Menu: first item "🏠 <farm> (switch farm)", and "Sign out".
  On *.web.app / *.firebaseapp.com, authDomain = the page's own address.
  For that, the OAuth client "Web client (auto created by Google Service)"
  (Google Cloud > Credentials) lists https://farmone-76b21.web.app as an
  origin and https://farmone-76b21.web.app/__/auth/handler as a redirect URI
  (added 18 Dec 2026; without it: Error 400 redirect_uri_mismatch). A new
  address (own domain) needs the same two entries.
  Real sign-in tested by Juani 18 Dec 2026 on web.app: it worked, and he
  created the first farm "Wainono" as superuser.
  SUPERUSERS in farmone-auth.js must match isSuper() in firestore.rules.
- Farm setup wizard: BUILT 18 Dec 2026, `wizard.html?farm=<farm>` (same
  window, back button). Opens after "+ New farm" and from the menu item
  "Farm setup" (superuser, or the farm's admin). 1. Paddocks: drop a KML,
  KMZ (JSZip 3.10.1), GeoJSON or zipped shapefile (shpjs 4.0.4, reads the
  .prj); polygons only (points / lines left out); pick which property is
  the name, edit names, areas computed on the earth (same method as turf);
  saving REPLACES the farm's paddocks (confirm), ids PD_<time36>_<n>, same
  shape as import.html; farms/<farm>.location = average point. 2. Farm
  info: name, info {water, residual, round}, herds and cows -> written to
  settings/feed (customHerds, herdCows, cows, residual, round; merge, the
  1.x herd fields kept) and settings/herds. 3. Modules: superuser only,
  saved to farms/<farm>.modules. The app hides modules that are off
  (applyModules in farmone-auth.js, 18 Dec 2026): CSS on the buttons' ids
  or onclick (MODULE_UI), so buttons drawn later are caught too. No module
  set at all: liveSheets farm (Wainono) keeps everything, other farms have
  everything off. FarmOne.moduleOn(key) for code. Treatments and Drafting
  gate have no app button yet. Tested in the emulators: River Terrace (fert
  + satellite), Wainono (all), a new farm (none).
  Keys: estimated, satellite, partial, feed, grazing_order, fert, silage,
  print_map, area_report, weather, health_safety, roster, vehicles,
  maintenance, pke, pumps, audio_breaks, treatments, drafting_gate.
  Tested in the emulators 18 Dec with the same 12 paddocks as KML, GeoJSON
  and shapefile (areas match the sheet), herds, modules, and the app
  showing the new farm's paddocks and herds.
- NDVI for every farm (18 Dec 2026; plan NDVI-PLAN.md). Juani first chose
  Firebase Cloud Functions, then "keep using github": registering
  farmone-76b21 for Earth Engine offered a commercial plan of NZD 912/month,
  and cross-project roles got complicated. So it runs in the repo
  farm-biomass-sync (C:\dev\farm-biomass-sync), NEW workflow farmone.yml
  (every 3 hours, '15 */3 * * *') running farmone_ndvi.py with the same
  secret GCP_SERVICE_ACCOUNT_KEY as ndvi.yml (Earth Engine project
  ndvi-project-484422). ndvi.yml / the Wainono sheets are NOT changed.
  For every farm with modules.satellite true and paddocks: no NDVI yet -> a
  backfill of up to 12 clear dates in 90 days; else once a day (ndviStatus
  .lastRun older than 20 h) the newest 3 dates (refreshes tile URLs). Same
  maths as fetch_ndvi.py, days mosaicked, plus NDRE (B8A, B5). Writes
  farms/<farm>/ndvi/<YYYY-MM-DD> {date, cloudPc, images, paddocks {<id>:
  {name, ndvi, ndre}}, tiles {ndvi, ndre: {url, createdAt}}} and
  farms/<farm>.ndviStatus. Its service account
  gee-automated-sync@ndvi-project-484422.iam.gserviceaccount.com has "Cloud
  Datastore User" in farmone-76b21 (given 18 Dec). WORKS: first run 18 Dec
  05:50 UTC, River Terrace 11 dates (19 Sep - 13 Dec), 51/51 paddocks,
  NDVI ~0.75 / NDRE ~0.45; the app shows LATEST IMAGERY 13 Dec + NDRE button.
  App: the satellite CSV (PUB1 gid 1426555702) is answered from
  farms/<farm>/ndvi (ndviCsv in farmone-auth.js, newest 15 dates); none ->
  the copy / live sheet as before. NDRE button (#btn-ndre, index.html
  foSetIndex) shows when the farm has NDRE tiles; it swaps the NDVI layer's
  tile url (window.FARMONE_NDRE). Wainono has no modules list, so the job
  skips it until Satellite is ticked for it.
  Leftover: a broken half-deployed Cloud Function ndvi_daily
  (australia-southeast1, no schedule, never runs) - delete it in the Cloud
  console (Cloud Run functions). Blaze is on (Juani, 18 Dec).
- Each farm reads its own data (18 Dec 2026, Juani: River Terrace showed
  Wainono data). installDataRouter in farmone-auth.js answers the 1.x GET
  fetches once a farm is open: main script ?type=paddocks, ?type=breaks and
  the feed settings GET, the farmwalk CSV (gid=470390408) and the Cloud
  geojson come from farms/<farm>/... in the shape the sheet gave. Any other
  live sheet / script / NDVI read: if farms/<farm>.liveSheets is true
  (Wainono; import.html sets it) it goes to the live sheet, read only;
  otherwise it gets an empty answer. Saves are still refused by the guard,
  so nothing is saved yet. A farm with no paddocks shows "This farm has no
  paddocks yet." Phone storage is per farm: "farmone:<farm>:<key>" (the
  guard reads farmone:current_farm when the page loads; opening another
  farm reloads once). Old keys without a farm are left unused.
  Each module moves fully to farms/<farm>/... when it is rebuilt.
- Wainono test copy (Juani, 18 Dec 2026: copy Wainono into Firebase to
  test with real data; core first). `import.html` (superuser only, farm picked on the page) READS
  the live sheets (GET) and writes farms/wainono/: paddocks/<paddockId>
  {name, areaHa, sheetFarmId, geometryType, geometryJson (string: no arrays
  in arrays in Firestore)}, farmwalks/<YYYY-MM-DD> {date, count, rows
  [{paddock, cover, reason}] in walk order}, breaks/<id> (as in the sheet,
  deleted ones with isDeleted), settings/herds {herds, herdCows,
  deletedHerds}, settings/feed (all feed settings), imports/<time> {counts}.
  Run again to refresh (overwrites; nothing is deleted). Emulator test 18
  Dec: 132 paddocks, 17 walks / 974 covers, 2574 breaks, 7 herds, 7 s.
  Juani ran it on the real Firebase on 18 Dec 2026.
  Complete copy (Juani 18 Dec 2026: "copy the complete data set for
  wainono"): import.html also copies every other live read AS IS into
  farms/<farm>/sources/<key> {key, url, kind, size, chunks, copiedAt, sha}
  + chunks/<i> {i, data <= 800000 chars}. Keys: main:<type> (units,
  partial_walk, fert, silage, silage_log, maintenance, walk_order,
  out_parts, out, herd_log), hs:hs_get_all, vm:vm_get_all, ro:get_roster
  and ro:get_roster:<sheet> (each month sheet), csv:PUB1:<gid> (NDVI data
  1426555702, calibration 2878588, legacy out 653318078), csv:PUB2:376904965
  (exclusions). Not copied: auth_list / auth CSV (Firebase members replace
  them), FEED_SETTINGS_CSV (not published), weather (outside service), side
  pages (PKE, Pumps, Treatments, kline, shed, gate). The app answers those
  reads from the copy (sourceKey / readSource in farmone-auth.js) before
  any live read. Emulator test: 22 copied, 0 skipped, 28 s; Wainono made 0
  live sheet reads; fert, vehicles, roster, H&S showed the copied data.
  Raw copies are a bridge: each module gets its own structured data when
  it is rebuilt for 2.0.
- The "Invite Users" menu item (superuser) is still the 1.x sheet list;
  replace it with Firebase invites (invites/<email>).
- Emulator test of the app: `npx -y firebase-tools@14 emulators:start
  --only auth,firestore`, serve the folder, open
  http://localhost:<port>/index.html?emulator=1 and sign in from the
  console with A.signInWithCredential(FarmOne.auth,
  A.GoogleAuthProvider.credential(JSON.stringify({sub, email,
  email_verified: true, name}))).
- Switched on 18 Dec 2026: Authentication > Google; Firestore (Standard,
  `(default)`, australia-southeast1 Sydney, cannot be moved).
- Rules: `firestore.rules`, DEPLOYED 18 Dec 2026 (`firebase deploy --only
  firestore:rules`). Superuser = Juani's email (verified) in isSuper().
  The farm picker reads collectionGroup('members') where uid == my uid, so
  every member document must carry `uid` (and `email`, `role`).
- Tests: `tests/rules.test.mjs` (8 tests, all pass). Run from the repo:
  `npx -y firebase-tools@14 emulators:exec --only firestore "npm --prefix tests test"`
  (firebase-tools 16 wants Java 25; this PC has Java 21, so the emulator
  runs with v14; deploys work with v16). First time: `npm --prefix tests install`.
- Firebase CLI: installed globally on the Zenbook (`npm i -g firebase-tools`),
  logged in as Juani. The other computer needs the same once.
- `firebase.json`: rules + hosting (serves the repo folder, skips notes,
  Apps Script files, board/, tests/). `.firebaserc`: default farmone-76b21.

**Protecting the code (Juani, 18 Dec 2026: keep in the plan, do not build yet)**
No web page can be made copy-proof: what the browser runs, it downloads.
Agreed order, strongest first:
1. Code only for signed-in people: host behind a login gate (e.g.
   Cloudflare Access) so nothing is sent before sign-in.
2. Valuable logic on the server (Apps Script or another backend): growth
   model, fert rules, break sizes. Only results go to the phone.
3. Private repo. Note: on a free GitHub account a private repo loses GitHub
   Pages, so this needs GitHub Pro (about US$4 a month) or another host
   (new web address, Google sign-in set up again).
4. Copyright line and an "all rights reserved" licence in the repo.
Skipped: scrambling the code (obfuscation), it slows copiers little and
makes our own bug fixing harder.
Also: private hides the code, not the website; what was public stays out
there, so change any secret that was ever in the history.

---

# Wainono farm app - handover notes

Everything needed to carry on working on this app from another computer.
Written 2 October 2026, updated 8 December 2026. App version: **v1.1.111**,
service worker cache `wn-farm-v1.1.125`, Apps Script `2026-12-08-a`.

The index of all projects and the rules is `G:\My Drive\Apps\README.md`
(`G:\Mi unidad\Apps\README.md` on the Zenbook).

**Two computers work on this repo: the Zenbook and the TUF A16 (`TUF16`).**
Start every session with `git pull` in `C:\dev\onefarm`; end it with a commit
(files by name) and a push. A push from one computer does not reach the other
until it pulls. The TUF16 has no GitHub login yet, so push from the Zenbook if
a push there fails. Every rule Juani gives goes into this file in the same
commit as the code.

---

## 1. Where things live

| What | Where |
|---|---|
| Repo | `https://github.com/juanignacioituarte-prog/wainono.git` (remote `origin`, branch `main`) |
| Local folder | `C:\dev\onefarm` on each computer. Never in Google Drive: Drive damaged the git records once (3 October 2026) |
| Live app | https://juanignacioituarte-prog.github.io/wainono/index.html |
| Hosting | GitHub Pages, straight off `main`. A push is live in 1-3 minutes |
| Second remote | `onefarm` - a different project, do not push there by accident |

### Files that matter

| File | What it is |
|---|---|
| `index.html` | **The whole app.** One file: HTML, CSS and all the JavaScript. This is the only file to edit for app changes |
| `sw.js` | Service worker. Network first. `CACHE_NAME` must be bumped on every release |
| `wainono_apps_script.js` | The Apps Script for the **feed sync** spreadsheet. Sent to Google with clasp (see section 4) |
| `health_safety_apps_script.js` | Script for the Health & Safety sheet (separate spreadsheet) |
| `vehicle_maintenance_apps_script.js` | Script for the vehicle sheet (separate spreadsheet) |
| `roster_apps_script.js` | Script for the roster sheet |
| `treatment.html`, `TRtreatment.html` | Cow treatment app (own project folder: `G:\My Drive\Apps\cow-treatment`) |
| `shed.html` | Shed cow display log viewer (own project: `G:\My Drive\Apps\shed-cow-display`) |
| `gr.html` | Pasture growth prediction page (own project: `G:\My Drive\Apps\pasture-growth`) |
| `kline.html` | K-line mover: GPS app to shift K-line irrigators (own project: `G:\My Drive\Apps\kline-mover`) |

---

## 2. House rules (learned the hard way)

1. **Only `index.html` on `main` is the app.** The other HTML copies are stale.
2. **Never `git add -A`.** `.env` and `.env.local` sit untracked in the folder
   and must stay out of git. Always stage files by name:
   `git add index.html sw.js`.
3. **Bump the version on every release**: the `v1.1.xx` string in `index.html`
   (it appears twice - use `sed -i "s/v1\.1\.99/v1.1.100/g"`) and `CACHE_NAME`
   in `sw.js`. Without the bump, phones keep the old file.
4. **Never test against the live sheet.** In Farm One, farmone-guard.js
   refuses every POST to `script.google.com`, everywhere (see the 2.0
   section). The old file:// guard (IS_LOCAL_COPY) was removed 18 Dec 2026.
5. **Write simple English** in the app text and in replies. Short sentences.
6. Commit messages: plain English, say what changed and why.

---

## 3. The spreadsheets

The app talks to four separate Google spreadsheets, each with its own Apps
Script web app URL (all of them are in `index.html` near line 2544).

| Spreadsheet | Script URL constant | Used for |
|---|---|---|
| **feed sync** (the main one) | `GOOGLE_SCRIPT_URL` | farmwalks, breaks, paddocks, units, herds, maintenance |
| Health & Safety | `HS_GOOGLE_SCRIPT_URL` | staff, hazards, meetings, incidents |
| Roster | `ROSTER_GOOGLE_SCRIPT_URL` | roster |
| Vehicles | `VEHICLE_GOOGLE_SCRIPT_URL` | vehicles and service logs |

### Tabs in "feed sync"

| Tab | Columns / meaning |
|---|---|
| `Settings` | feed settings, one row per setting |
| `Feed Settings` | older feed settings row |
| `Farmwalks` | `Date | paddock | cover | reason`. **The order of the rows is the walking order** |
| `Paddock Boundaries` | `paddockId | name | farmId | calcArea | geometryType | geometryJson` |
| `walk order` | `paddock`, one per row, the farmwalk route |
| `breaks` (lower case) | every break ever drawn |
| `out` | `paddock | status` - paddocks out of rotation |
| `Units` | farm units (Te Ruahete, Wainono) with their paddocks as JSON |
| `Herds` / `HerdLog` | herd numbers and every change to them |
| `ndvi` | NDVI tile URLs, filled by the sync repo |
| `auth` | who may use the app |
| `maintenance` | one row per maintenance job (see section 5) |
| `maintenance categories` | `category | subcategory` |
| `silage` | one row per silage location (see section 5) |
| `silage products` | `product`, one per row |
| `silage log` | every change of a silage number, append only |

### Reading data: two paths

- **Published CSV** (fast, read only): `MANUAL_MODE_CSV`, `AUTH_CSV_URL` etc.
  These lag **several minutes** behind the sheet. If a change does not show,
  that is usually why - wait, do not "fix" it.
- **Apps Script GET** (live): `?type=...`. Use this to check the truth.

### Apps Script endpoints (feed sync)

GET `?type=`: `breaks`, `units`, `out`, `herd_log`, `paddocks`, `tabs`,
`version`, `walk_order`, `maintenance`, `silage`, `silage_log`, and with no
type, the feed settings.

POST `{type: ...}`: `breaks`, `feed_settings`, `farmwalk_batch`,
`update_paddock_history`, `farmwalk_entry`, `farmwalk_load`, `save_units`,
`save_out`, `herd_log`, `herd_cows`, `paddocks`, `rename_paddock`,
`save_walk_order`, `save_maintenance_job`, `delete_maintenance_job`,
`save_maintenance_categories`, `save_silage_location`, `silage_stock`,
`delete_silage_location`, `save_silage_products`.

`?type=tabs` lists every tab with its live row count. `?type=version` says
which script version is really deployed. Both are the quickest way to check
whether a change landed.

---

## 4. Deploying the Apps Script

**Automatic, with clasp (since 15 Oct 2026).** From Git Bash, after the
change is committed in `C:\dev\onefarm`:

```bash
sh /c/dev/wainono-apps-script/deploy.sh
```

It copies `C:\dev\onefarm\wainono_apps_script.js` to
`C:\dev\wainono-apps-script\Code.js`, runs `clasp push`, then `clasp deploy`
on the SAME deployment the app calls (`AKfycbzRkk...`, so the URL never
changes), and waits until `?type=version` shows the new `SCRIPT_VERSION`.
Script ID `1VXavicL6jY7dY-bsUfoSwrdU1VJZI8Q53KqxgYH95J-2l37xuoU-1EIm`.
`C:\dev\wainono-apps-script` is NOT in the public repo (`.clasp.json`,
`deploy.sh`). clasp 3.4.1 is installed with npm (`npm install -g
@google/clasp`); the Google login is in `~/.clasprc.json`, made by Juani with
`clasp.cmd login`, and it can reach all of Juani's Apps Scripts: never copy
it anywhere. On a new PC: install clasp, Juani runs `clasp.cmd login`, then
`clasp.cmd clone <script ID>` into `C:\dev\wainono-apps-script` and copy
`deploy.sh` (it is short: see the Zenbook/TUF16 copy). The Apps Script API
must be on at https://script.google.com/home/usersettings (it is).

By hand (old way, still works):

1. Open the **feed sync** spreadsheet - Extensions - Apps Script
2. Select all, paste `wainono_apps_script.js` over it, Ctrl+S
3. Deploy - Manage deployments - **pencil** - Version: **New version** - Deploy
   (use the pencil, not "New deployment", so the URL stays the same)
4. Check: `?type=version` must show the `SCRIPT_VERSION` at the top of the file

Bump `SCRIPT_VERSION` (format `YYYY-MM-DD-a`) whenever the file changes, so
"did the paste take?" has an answer.

A POST from a command line needs node, not curl: curl loses the body on the
302 redirect. There is a helper in the scratchpad (`post.js`) that does:

```js
fetch(URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' },
             body: JSON.stringify(payload), redirect: 'follow' })
```

---

## 5. What the app does (sections)

Top buttons: **FARMWALK**, **FEED**, **BREAKS**. The ⋮ menu holds Health &
Safety, Roster, Weather, Vehicle Maintenance, **Farm Maintenance**,
**Silage**, **Print Map**, Farm Configuration (admin only), Audio & Map Settings, Weekly Area
Report.

The app **opens on BREAKS with the plain satellite picture**.

### The FARMWALK bar (v1.1.36, Juani 13 Oct 2026)
Four rows, so real and estimated covers are not mixed up:
- **VIEW** MEASURED / ESTIMATED / SATELLITE: one switch, the view in use is
  lit (`setCoverView`; modes `manual`, `estimate`, `satellite`). ESTIMATED is
  what was called EST. FW.
- **ADD** + Farmwalk (works from any view: goes to MEASURED and starts the
  walk, `farmwalkButton`) and **+ PARTIAL** (the partial walk screen, mode
  `check`, which was called CHECK). The walk date, SAVE FARMWALK and the
  progress appear in this row while a walk is entered.
- **TOOLS** PLAN, HISTORY, GROWTH.
- **FILTER** the unit chips and BREAKS ON/OFF.

### FARMWALK
- Cards per paddock: latest cover, previous, growth, area.
- `+ Farmwalk` starts entry mode. Cards follow the **walk order**, not cover.
- What is typed is kept on the phone (`wn_farmwalk_draft`) **with its date**.
  A draft for another day is never shown as today's walk.
- SAVE FARMWALK sends `farmwalk_load` with `mode:'merge'` - it rewrites only
  the paddocks that phone walked, so two people can walk the same day.
- Rows go into the sheet in walking order.
- HISTORY: every past walk, continue / edit / delete.
- Unit chips (ALL / Te Ruahete / Wainono) filter the list, the map and the
  averages. They work in FARMWALK and in SATELLITE.
- SATELLITE sits inside this bar (next to PLAN and HISTORY).
- BREAKS ON/OFF button shows or hides the breaks on these two screens.

### Where the cover on a map label comes from (v1.1.22, Juani 12 Oct 2026)
- FARMWALK, FEED and PLAN: the farmwalk (`manualModeData`). The label shows the
  measured cover and the walk date ("2586 kgDM · walk 30 Sept").
- **BREAKS and every other screen except SATELLITE: estimated cover = the
  paddock's last walk + the farm average growth of every day since, from
  measured weather.** The label says "≈ 3449 kgDM estimated / walk 30 Sept:
  2586 + est. growth 863 (12 days)". A paddock with no walk above 0 says "not
  walked yet".
- **The newest real cover wins** (Juani, 13 Oct 2026, v1.1.31): the start is
  the paddock's newest real cover, from a full farmwalk OR a partial walk
  (`grLastWalk` reads `FARMWALK_HISTORY` and `PARTIAL_WALKS`; on the same day
  the full walk is kept). Labels say "walk 30 Sept" or "partial walk 13 Oct".
  The break cards (EST. KG/COW) leave out group C partial rows: those measure
  only a grazed strip. FARMWALK itself never changes.
- **Breaks since the walk (Juani, 12 Oct 2026):** if breaks were drawn in the
  paddock after its last walk, it was grazed. **The day after the LAST break
  was drawn it is the residual (`GR_RESIDUAL`), and the est. growth counts
  from the day after that** (Juani, 12 Oct 2026, v1.1.25). On the break day and the
  next day it shows 1500. Label: "last break 6 Oct · 1500 on 7 Oct + est.
  growth 399 (5 days) / walk 30 Sept: 2586 · 3 breaks since". The COVER MAP
  uses the same number. On 12 Oct: 47 paddocks from a break, 60 from a walk.
- **Average growth of a partial walk** (v1.1.44, Juani 13 Oct 2026,
  `partialGrowth`): A and B paddocks, at least 3 days since their start;
  actual per day = (measured - start) / days, estimated per day = (estimate -
  start) / days, both weighted by paddock area. Shown live at the top of
  + PARTIAL (today's corrected estimate) and per date in PARTIAL WALKS (the
  estimate saved with the rows). On 13 Oct: actual 69 / estimated 75 (+9%),
  14 paddocks.
- A saved C row more than **500 above its estimate is not a residual**
  (v1.1.43, `partialIsResidual`): left out of the residual median and the C
  averages, marked "not a residual" in PARTIAL WALKS. (Paddock 39 on 13 Oct
  was saved as C at 2964 while two breaks drawn by mistake were still on the
  map; re-saving it in + PARTIAL now replaces the row as group A.)
- **The residual** (Juani, 13 Oct 2026, v1.1.30) is the **median of the group
  C checks** in the `partial walk` tab from the last 30 days, once there are
  at least 3 (`grUpdateResidual`); until then **1500**. The tab is read when
  the app opens (kept on the phone as `partial_walks_cache`), when CHECK
  opens and after a save. Labels and CHECK say which residual is used and
  where it came from ("1700: median of 3 C checks, last 30 days").
- The break cards' EST. KG/COW use **walk + growth only** (`ignoreBreaks`), on
  the day the break was drawn: a new break is a strip not grazed yet, and the
  1500 rule would give about 0 kg/cow for every second break in a paddock.
- BREAKS with **COVER MAP** on colours each paddock by its estimated cover
  (`getCoverColor`, same scale as FARMWALK); out paddocks keep their reason
  colour, paddocks with no walk stay clear (v1.1.23).
- **📈 EST. FW** in the FARMWALK bar (v1.1.26, Juani 12 Oct 2026): the paddock
  ranking on the estimated cover, like FARMWALK and SATELLITE, with all the
  filters (unit chips, search, sort COVER / GROWTH, BREAKS ON/OFF) and the map
  in estimated-cover colours. Mode `estimate`; `buildEstimatedPaddockData()`
  shapes each paddock like a farmwalk row (cover = estimate, dated today,
  "previous" = what it started from: the walk, or 1500 after a break). The
  farm average at the top is the estimated average ("estimated today").
  Entering a walk is hidden there. GROWTH sort uses the average growth since
  the start, which is about the same for every paddock (one farm figure).
  A stats box at the top (v1.1.31, `buildEstimateStatsBox`): est. average
  cover, growth today and the 7-day average, **pre-grazing = average of the
  top 5 paddocks** (newest real or estimated cover), the residual in use,
  feed above the residual (t DM), and **📋 PARTIAL WALKS**: every partial walk
  by date, measured against the estimate, with the group averages.
  **📈 ACTUAL vs ESTIMATED** (v1.1.32, Juani 13 Oct 2026,
  `growthCompareIntervals`): pairs of real covers of one paddock (full or
  partial walk, group C left out), 5-35 days apart, no break drawn between,
  not a fall of more than 100, ending in the last 60 days. Actual growth per
  day against the app's growth over the same days; one line per pair of
  dates and a total. On 13 Oct: 186 pairs, actual 25 / estimated 28 per day.
  **Regrowth after a grazing is counted too** (v1.1.33, Juani 13 Oct 2026):
  from the residual in use (median of the recent C checks, 1500 until 3) on
  the day after the last break before a real cover, to that cover; 5-35
  days; only when grazed since the cover before. Shown as its own total and
  one line per end date. On 13 Oct: 55 pairs, actual 35 / estimated 30.
  Last column **% diff** = (estimated − actual) ÷ actual, + = estimate too
  high, green under 10% (v1.1.37); also in the per-paddock list.
  Walk-to-walk pairs also tuned the month factors, so the partial walks are
  the fairer test.
- **PLAN wedge: MEASURED / ESTIMATED** switch (v1.1.31, `wedgeSource`, kept in
  `plan_wedge_source`). ESTIMATED draws today's estimated covers (blue bars);
  the demand line and targets are the same as MEASURED. **The Rotation
  Parameters follow the switch** (v1.1.34): on ESTIMATED the farm average
  cover is the estimated one and the farm average growth is the model's
  7-day average from measured weather (in `updateFarmStats`, `planEstimated`).
  The pre-grazing target does not change: it comes from cows, intake, round
  and the residual target, not from the covers.
- **PLAN inputs come from the data** (v1.1.35, Juani 13 Oct 2026; MEASURED and
  ESTIMATED alike; `applyAutoFeedInputs`, run at the start of
  `calculateFeedLogic`). The boxes are grey, read only, with a note of where
  each number came from:
  - Post grazing residual = the residual in use (median of the recent C
    checks, 1500 until 3).
  - Rotation length = feed area / (break area of the last N days / N); N = 4,
    changed in the box under it (`feed_round_days`). Crop breaks left out; a
    PLAN unit counts only its own herds' breaks. With no breaks the old value
    stays.
  - Actual pre-grazing cover = average of the top 5 paddocks in rotation,
    measured or estimated as the wedge shows.
  - Only Avg Daily Intake and In-Shed / Crop Supplement are typed.
- **🎯 CHECK** in the FARMWALK bar (v1.1.27, Juani 13 Oct 2026): a partial
  farmwalk to test the estimate. Groups, from the walks BEFORE today
  (`checkInfo`): **A** not grazed since its last walk, walked 7+ days ago
  (tests growth); **B** last break 7+ days ago (tests residual + growth); **C**
  **24 to 48 hours after the last break** (the 24-hour rule: a break is
  grazed out 24 hours after it is drawn, v1.1.39; the window was cut from 72
  to 48 hours in v1.1.40 so regrowth does not push the residual up, Juani 13
  Oct 2026); tests the residual, measured inside the grazed strip. Always shown in the order
  A, B, C (Juani). **Breaks under 24 hours old are left out when the group
  is chosen** (v1.1.41, `breaksUntil`): by the 24-hour rule they are not
  grazed out yet, so a paddock whose first break since its walk is today is
  still **A** ("Break drawn in the last 24 h: measure the part not grazed
  yet"); one with an older break 24-48 h ago is C. Grey: out, never walked,
  walked under 7 days ago, or a break 2-6 days ago.
  **OTHER** (v1.1.40, Juani): the grey paddocks **in rotation** can be measured
  too, under the OTHER chip (each shows its reason; a tap on it on the map
  opens its box; ALL also shows any that has a cover typed). Saved in the
  partial walk as group **X**; not in the A/B/C averages nor the residual
  median, but as a real cover it does reset that paddock's estimate.
  Out-of-rotation paddocks are left out of + PARTIAL (Juani).
  **High cover moves to A** (v1.1.39, Juani): breaks are sometimes drawn the
  day before the cows go in, and a "cows go in" date was rejected (people
  forget it). So when a cover is typed for a B or C paddock, it is compared
  with the grazed estimate and the not-grazed one (last real cover + growth,
  breaks ignored); if it is closer to not-grazed, the paddock becomes A, is
  compared with the not-grazed estimate and saved as A (so the residual median
  is not spoilt). Not decided when the two estimates are under 300 apart
  (`CHECK_RECLASS_MIN`). The map
  shows the groups (A green, B blue, C orange) and the breaks. A tap on a
  paddock goes to its card (lit up, box open); a tap on a card zooms the map
  to the paddock and shows its label (v1.1.28). Each typed cover shows
  measured − estimate and per day; the top box averages each group.
  **Saved in its own sheet tab, `partial walk`, never in Farmwalks** (Juani,
  13 Oct 2026, v1.1.29): `save_partial_walk` / `?type=partial_walk`. Columns
  date | paddock | cover | group | estimate | start | start date | days | user
  | saved at; one row per paddock per date (a second save replaces it).
  **The last full farmwalk is never modified**; FARMWALK, its average and its
  UNMEASURED marks do not change, and EST. FW / BREAKS keep starting from the
  full walk. (v1.1.27-28 saved into Farmwalks; nothing was ever saved that
  way on the live sheet - checked 13 Oct, newest walk 30 Sept, 106 rows.)
  Typed covers are kept on the phone until saved (`check_walk_draft`). On 13 Oct: A 48, C 9, B 20, grey 52.
- SATELLITE keeps the satellite cover ("≈ ... estimated · satellite <date>").

### Growth from measured weather (v1.1.22)
- The model is a **copy of `Apps\pasture-growth\gr.html`'s** (MODEL constants,
  GDD smoothing, FAO-56 moisture factor, water balance, radiation, month
  calibration from farmwalk pairs). **If gr.html's model changes, change the
  copy in `index.html` too** (`GR_MODEL`, `grBuild`).
- Farm average only (Juani, 12 Oct 2026): irrigated and dryland runs blended by
  area, using gr.html's per-paddock setting `gr_irrigation_class` (same
  website, same browser storage). No NDVI split, so the calibration is the
  flat one: on 12 Oct October = 1.89 from 1,042 walk intervals, the same as
  gr.html's flat figure. gr.html uses its NDVI calibration (1.78) by default,
  so its farm number is about 6% lower.
- Weather: Open-Meteo archive (measured) for 2 years up to 2 days ago, and the
  forecast endpoint's past days for yesterday and today. Read once a day,
  kept in `growth_weather_v1`. The walks: `FARMWALK_HISTORY` (every walk, from
  the same CSV as FARMWALK) plus `fairlie_history.csv` (last season).
- **Growth correction from the LAST walk** (v1.1.48, Juani 13 Oct 2026,
  `grApplyCorrection`; before v1.1.48 it was the last 30 days of pairs):
  the newest walk date (full or partial) with 5 or more pairs sets factor = actual growth / model growth on those pairs,
  weighted by days. Pairs = not grazed between two real covers AND (v1.1.49,
  Juani: "count B, we need them if we stop doing full walks") grazed then
  measured, starting from the residual in use. It stays in use until the next walk or partial walk with
  5+ pairs ("the model was 8% high on 13 Oct, so ×0.93 until the next
  walk"). Kept within ×0.5-×1.5. `GR.daily` = model × factor (used by every
  estimate); `GR.dailyRaw` = the model's own numbers (used by ACTUAL vs
  ESTIMATED, so that table still tests the model). Redone when walks, partial
  walks or breaks load, and after a partial walk is saved. Shown in the
  ESTIMATED stats box, the comparison and the GROWTH page bar. On 13 Oct:
  ×0.93 from 125 pairs (mostly September full walks); the 12 partial-walk
  pairs alone said actual 63 against model 75.
- `estimateCover(name, date)`, `growthOn(date)`, `grLastWalk(name, date)`.
  (The app already had a `lastWalkBefore` for the cards; do not reuse that name.)
- On 12 Oct the model gave 72-100 kgDM/ha/day for early October. That is the
  model's number (gr.html agrees); whether it is too high is a question for
  the pasture growth project.
- **🌱 GROWTH** in the FARMWALK bar, next to SATELLITE, opens `gr.html` inside
  the app with a BACK bar and today's farm average.

### Farm average
Area weighted average of the paddocks walked in the latest walk:
`sum(cover x area) / sum(area)`. Nothing else goes into it - no crop break
area, no device setting. The line under it says which walk, how many paddocks
and how many hectares, so two devices can be compared.

### Farm Configuration (admin)
- **Farm units**: which paddocks belong to which unit.
- **Paddocks out**: the `out` tab. This is the one list of paddocks out of
  rotation (v1.1.15).
  - "Take paddocks out": pick **one or more** paddocks in the list or by
    tapping them on the map, then tap the reason (CROP / SILAGE / OTHER).
    All the picked paddocks go out together, in one save (v1.1.16, Juani
    12 Oct 2026). A second tap takes a paddock off the pick; picked ones are
    yellow on the map and shown as chips with x and CLEAR (`outPicked`,
    `takePickedPaddocksOut`). A tap on a paddock that is already out only
    shows its line in the list (`outFocusName`). The box shows how many
    paddocks are picked and their hectares (v1.1.17).
  - **Reasons are managed in the app** (v1.1.17, Juani 12 Oct 2026): the
    "Reasons" box under it adds a reason with a colour, changes a colour, or
    deletes a reason. Kept in the sheet tab `out reasons` (`reason | color`),
    saved whole with `save_out_reasons`. The list reaches every phone with the
    feed settings read at start-up (`outReasons`) and with `?type=out`
    (`reasons`); the phone keeps a copy in `out_reasons`. Until the tab has a
    list the app uses Crop, Silage, Other. **Other is always kept**: it is the
    fallback for "OUT" and empty. A reason a phone does not know yet keeps its
    own name, in the colour of Other. A reason that paddocks still use cannot
    be deleted. The out tab stores the reason in upper case (`REGRASS`).
    `OUT_STATUSES` is now a `let`, built by `normalizeOutReasons`.
  - Each reason has its own colour on every map, the cards, the map key and
    the list. On every map (FARMWALK, BREAKS and the rest) the label of a
    paddock that is out has a line "OUT: <reason>" in that colour (v1.1.19,
    Juani 12 Oct 2026), from the out tab or an old cover of 0.
  - In BREAKS a paddock that is out is filled in its reason colour (opacity
    0.45), so no break is drawn in it by mistake (v1.1.20, Juani 12 Oct
    2026). Paddocks in rotation stay clear, as before. Defaults: Crop `#d35400`, Silage `#8e44ad`, Other `#e74c3c`.
    Old reasons such as `OUT` or lower case ones count as Other.
  - A paddock on the tab is out in FARMWALK too, whatever its last cover
    (`applyOutTabToWalk`). Before v1.1.15 the tab only counted for paddocks
    with no covers.
  - "Take out of rotation" in the farmwalk now writes to the tab. It no longer
    writes a cover of 0. BRING BACK writes the cover and takes it off the tab.
  - **A cover of 0 is never saved** (Juani, 12 Oct 2026). Typing 0 in a
    farmwalk box clears it and opens "Take out of rotation". SAVE FARMWALK,
    BRING BACK, the walk HISTORY editor and "Update Covers" all refuse 0.
  - Old paddocks out by a cover of 0 in the farmwalk are shown in the list
    with a note. **BACK IN** on one of them asks for a cover and changes the 0
    in its last farmwalk (`restoreZeroCover`, sent as
    `update_paddock_history`). It never adds a cover for today: that would
    look like a walk of one paddock and move the farm average.
  - **BRING BACK in the farmwalk** only opens a box for the cover on the day
    of the walk being entered (Juani, 12 Oct 2026). It does not touch old
    walks.
  - Changing a 0 on a day when only that paddock was walked (Q3 on 26 Sept)
    makes that day count as a walk for growth.
  - `save_out` writes the whole tab, so every change first reads the live
    tab (`?type=out`), makes the change on it, then saves (`changeOutTab`).
- **Paddocks**: rename, merge, split, reshape, add, delete boundaries.
  A merge moves the covers of the parts onto the merged paddock (averaged by
  area). A split gives both halves the parent's covers. A rename moves the
  history, the breaks, the units, the out list and the walk order.
- **Walk order**: the farmwalk route. Arrows, type a place, tap the paddocks
  on the map in order, or copy the order of a past walk.

### Farm Maintenance (⋮ menu)
Jobs on a map: paddock boundaries and hazards are shown, **never breaks**.
- Job buttons are the **categories**; tapping one shows its **sub categories**.
  Every sub category is a button. `＋` adds a category or a sub category and
  saves it to the sheet for everybody.
- POINT / LINE switch: the same buttons drop a pin or draw a line.
- Tap a button, then tap the map. The job is saved at once with your name.
- Open jobs stay on the map. ✓ FIXED moves a job to HISTORY with who fixed it,
  when and what was done. REOPEN puts it back.
- Pins can be dragged to move them. Line jobs have REDRAW.
- Filters by category and sub category, with a SHOW ALL button.
- Guards: a map click is only taken from inside the map, and not within half a
  second of tapping a button (a ghost click used to drop jobs at random).

Job row in the `maintenance` tab:
`id | status | category | sub | title | notes | type | geometry | createdBy |
createdAt | fixedBy | fixedAt | fixNotes`
`status` is `open` or `fixed`. `geometry` is JSON: `{lat,lng}` for a point, a
list of them for a line. One row per job, written by id, so two phones cannot
clash.

### Silage (⋮ menu)
The stock of silage on a map. Paddock boundaries are shown, **never breaks**.
It has nothing to do with Farm Maintenance; it only drops pins the same way.
- A pin is one place. It is **bales** (counted in bales) or a **stack**
  (counted in tons), with a product, a %DM and notes. One pin = one product.
- `＋ NEW LOCATION`, then tap the map. The number is on the pin.
- `＋ ADD`, `− TAKE` and `SET NUMBER` change the number. Each has a note.
- Bales also have an **average kg DM per bale**. Tons of DM: bales x kg DM per
  bale / 1000, and for a stack, tons x %DM / 100.
- Totals per product at the top: bales, tons in stacks, and **t DM on hand**
  (bales and stacks together). A place with silage but no DM figure is left
  out of that total, and the box says how many places are missing.
- `📋 LOG` shows every change, with a filter per location and EXPORT CSV.
- `⚙ Products` is the shared product list. Other feeds can be added there.
- **The sheet owns the numbers**, like the cow numbers: the phone sends
  "add 12" and `applySilageStock` does the sum under the script lock and
  writes the log row. Every change has an id, so a change sent twice on poor
  signal is counted once.
- **Nothing is saved on the phone first.** With no signal the change is
  refused and the box stays open. The phone only keeps a copy to look at
  (`silage_stock_locations`, `silage_stock_products`, `silage_stock_log`).
- The quantity, the product and bales / stack are set when the pin is made.
  `save_silage_location` on an old pin changes only name, %DM, kg DM per
  bale, notes and position, so an old number on a phone can never be written
  back.
- Deleting a pin writes what was left to the log as taken away.
- In the code the names are `silageStock...` and the ids `sgs-...`, because
  the Silage card on the FEED screen (the daily feeding sum) already uses
  `silage...`. The two are not linked.

Row in the `silage` tab:
`id | name | product | form | quantity | dm | notes | lat | lng | createdBy |
createdAt | baleKgDm`. `form` is `bales` or `stack`. `baleKgDm` is empty for a
stack. A sheet made by script `-a` gets the last header cell added by itself.
Row in the `silage log` tab:
`id | timestamp | location id | location | product | form | from | to |
change | user | note`.

### Print Map (⋮ menu)
Print the farm map, all of it or part, with the paddock names, after marking
paddocks in colours (v1.1.18, Juani 12 Oct 2026).
- Tap a colour, then tap paddocks to paint them. A second tap with the same
  colour, or the ERASER, clears one. CLEAR ALL clears every mark.
- Six colours, each with a name typed by the user (e.g. "Regrass"). Next to
  each: how many paddocks and their hectares; under them the total marked.
- The marking map always shows the satellite photo. BACKGROUND only sets the
  printed page: **PLAIN** (no picture, the default), SATELLITE, NDVI (the
  latest NDVI picture, needs SATELLITE > NDVI opened once), COVER (paddocks in
  their last cover colours, as in FARMWALK, with the cover key).
- What is printed: the paddocks that can be seen on the screen, whole, filling
  the page. WHOLE FARM fits the whole farm. Option: area under each name.
- Paper A4 / A3, landscape / portrait. PRINT PREVIEW builds the page in mm
  (`pmOpenSheet`) with its own Leaflet map, shown scaled down on screen; PRINT
  calls the normal print window, which can also save as PDF.
- The page: title, date, the map with names and a scale, and a key with each
  used colour: name, hectares, number of paddocks and their names, and the
  total marked.
- The marks, names and choices are kept **on this device only**
  (`print_map_state`). Nothing goes to the sheet.
- Labels are given their small size before their content, so Leaflet centres
  them on the paddock; otherwise they sat beside it.

### Vehicle Maintenance
Fleet list, service checks with a checklist per vehicle type.
**Service Several** does many vehicles in one go: tick the vehicles (or "all"
for a type), one date, one person, one set of notes. Each vehicle still gets
its own log line, and a tick is only written to a vehicle whose own checklist
has it.

---

## 6. How to test safely

There is no build step. Test a copy, never the live app.

```bash
# Farm One: the guard is always on, so serve the repo folder itself
# (index.html needs farmone-guard.js next to it). Run from the repo folder.
node -e "const h=require('http'),f=require('fs'),p=require('path');h.createServer((q,s)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';f.readFile(p.join(process.cwd(),u),(e,d)=>{if(e){s.writeHead(404);return s.end()}s.writeHead(200,{'Content-Type':u.endsWith('.js')?'text/javascript':'text/html'});s.end(d)})}).listen(8765)"
```

Then open `http://localhost:8765/`. The copy reads real data but refuses every
write, and shows an orange "LOCAL COPY - READ ONLY" tag.

The second PC has no node. There, serve the folder with
`py -3 -m http.server 8765 --directory <folder>` and run the syntax check
below in the browser console (`fetch('index.html')`, then the same loop).
The copy stops at the Google sign-in. For a test, hide `#login-screen`, set
`localStorage.auth_name` to a test name and call `init()` in the console.

To test code that saves, stub `window.fetch` in the browser console so POSTs
return `{status:'success'}` and collect what would have been sent.

**Syntax check before every commit** (there is no linter):

```bash
node -e "
const fs=require('fs');const html=fs.readFileSync('index.html','utf8');
const re=/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;let m,n=0,bad=0;
while((m=re.exec(html))){n++;try{new Function(m[1])}catch(e){bad++;console.log('script',n,e.message)}}
console.log(n+' inline scripts, '+bad+' with errors');"
```

The Apps Script can be tested with a fake sheet: build a small object with
`getRange/getValues/setValues/appendRow/deleteRow`, set `SpreadsheetApp`,
`ContentService` and `LockService` globals, then `eval` the file. There were
working test files for the farmwalk order, the maintenance functions and the
silage functions. The same fake sheet in a hidden iframe, with `fetch` sent to
it, tests a whole screen without touching the live sheet.

---

## 7. Release steps

```bash
cd "<repo>"
sed -i "s/v1\.1\.99/v1.1.100/g" index.html      # both places
sed -i "s/wn-farm-v1\.1\.113/wn-farm-v1.1.114/" sw.js
# syntax check (above), then
git add index.html sw.js                        # never -A
git commit -m "..."
git push origin main
# wait for Pages, then check the live file really changed:
curl -s "https://juanignacioituarte-prog.github.io/wainono/index.html?t=$(date +%s)" | grep -c "someNewFunctionName"
```

If the user says "I cannot see it", the usual cause is a change that was never
pushed, or the version was not bumped.

---

## 8. Traps that cost time before

- **Dates.** New Zealand is UTC+12. `toISOString()` shifts the day. Use
  `toDateInputValue(d)` for date inputs and build sheet dates from timestamps
  (`d/m/yyyy`). A printed date like "3 Sept" parses as year 2001.
- **Published CSV lag.** Minutes behind. Check with `?type=tabs` or a script
  GET instead of guessing.
- **Device caches.** `wn_cached_manual_data`, `wn_cached_farmwalk_csv`,
  `wn_maint_jobs`, `wn_maint_cats`, `wn_walk_order`, `wn_farmwalk_draft`,
  `silage_stock_locations`, `silage_stock_products`, `silage_stock_log`.
  The sheet is the record; a cached cover is only used for 3 days.
- **Per device settings must never change shared numbers.** A phone's "show
  breaks for N days" setting once changed the farm average (2291 on the phone,
  2190 on the computer).
- **Row order in `Farmwalks` is data**, not decoration. Code that deletes and
  re-appends a row moves the paddock to the end of the route. `loadFarmwalk`
  (merge) and `updatePaddockHistory` now change rows **in place**.
- **Paddock names are the key** in every tab except the boundaries. Renaming
  must go through `rename_paddock`, which renames everywhere at once.
- **Leaflet**: after the sidebar changes size, call `map.invalidateSize()`, or
  taps land in the wrong place.
- The browser pane in the desktop app scales its viewport; clicking by
  coordinates is unreliable. Drive the page with JavaScript instead.

---

## 9. Other projects in their own folders

These are separate and have their own notes. They live in
`G:\My Drive\Apps\`. The full list, and what to read first in each, is in
`G:\My Drive\Apps\README.md`:

| Project | Folder |
|---|---|
| Cow treatment app | `Apps\cow-treatment` (ships as `treatment.html` here) |
| Shed cow display | `Apps\shed-cow-display` (ships as `shed.html` here) |
| Pasture growth prediction | `Apps\pasture-growth` (`gr.html`) |
| K-line mover | `Apps\kline-mover` (`kline.html`) |
| LH daily benchmark | `Apps\daily-benchmark` |
| Mineral dispenser (ESP32) | `Apps\mineral-dispenser` |
| Drafting gate (ESP32) | `Apps\drafting-gate` |
| RUC off-road logger (ESP32) | `Apps\ruc-offroad-logger` |
| NDVI sync | repo `juanignacioituarte-prog/farm-biomass-sync` |

ESP32 work uses the installed PlatformIO CLI
(`~/.platformio/penv/Scripts/pio.exe`), board on COM10 on the Zenbook.
Never change the XRP2 reader's DATA FORMAT / OUTPUT MODE settings - the
drafting gate parses that output.

---

## 10. Where the work stopped (2 October 2026)

Everything listed above is live and working. Open points:

- `K4-K5` was merged from K4 and K5 in September. Its covers were moved by
  hand (21 Aug 2432, 3 Sept 2680, 20 Sept 1720). Merges done from now on move
  the history by themselves.
- `U1` and `U2` were not walked on 20 Sept - nobody said whether that was on
  purpose.
- Paddock boundaries are "a bit off" in places (breaks spill outside them).
  The user wanted to fix them; nothing has been done yet.
- Quick buttons used to be kept per device. They are now the sub categories,
  shared through the sheet, so that is settled.

Added 3 October 2026:

- **Silage** section (v1.1.13). It needs Apps Script `2026-10-03-a`: paste the
  script first (section 4), then push the app. With the old script the screen
  says "The Apps Script needs updating".
- kg DM per bale and "t DM on hand" (v1.1.14, script `2026-10-03-b`).
- Silage idea not built: link the stock to the Silage card on the FEED screen
  (take what is fed each day).
- Farm One, 18 Dec 2026: removed old files (`riverterrace-main\`,
  `index viejo.html`, `test.html`, `diff.txt`, `diff_local.txt`,
  `cloud_breaks*.json`, `ANTIGRAVITY_CONTEXT.md`, `check_syntax.js`) and 7
  unused functions in index.html. They are still in wainono.
- There is no `.gitignore`. Add files to git by name only.
- The names with `wainono` in them (repo, live address, cache name, the word in
  the app, the title of this file) stay until Juani says. A farm setup system
  is planned and the names will be handled there.

Added 12 October 2026:

- Paddocks out reworked (v1.1.15, see Farm Configuration). No script change.
- On 12 Oct the out tab had 22 paddocks, all OTHER. Q3, 30a, U1 and U2 were
  out only by a cover of 0 in the farmwalk (26 and 30 Sept). Juani will sort
  these by hand: **do not change the sheet data for them**.

- Paddocks out: several paddocks can be picked and taken out together
  (v1.1.16). No script change.
- Reasons for paddocks out are managed in the app (v1.1.17, Apps Script
  `2026-10-12-a`, new tab `out reasons`). Paste the script before pushing.
- PLAN has a "Farm Area" card: total area, in rotation, out of rotation, out
  for Silage, and the other reasons (`renderPlanAreaCard`, from
  `rotationAreas`, which now also gives `byReason`). It follows the unit
  picked in PLAN. The areas come from the paddock boundaries and the out tab.
- Print Map in the menu (v1.1.18). No script change. Marks stay on the device.
- Map labels of paddocks out say "OUT: <reason>" in FARMWALK and BREAKS too
  (v1.1.19).
- BREAKS: paddocks out are filled in their reason colour (v1.1.20).
- Map labels say where the cover comes from: measured with the walk date in
  FARMWALK; "≈ ... estimated · satellite <date>" in BREAKS and the rest
  (v1.1.21).
- BREAKS uses last walk + estimated growth from measured weather, not the
  satellite (v1.1.22). GROWTH button opens gr.html in the app.
- BREAKS COVER MAP colours paddocks by the estimated cover (v1.1.23).
- Estimated cover after breaks: 1500 + growth since the last break (v1.1.24).
- After a break: 1500 on the day after the last break, growth from the next
  day (v1.1.25).
- EST. FW: paddock ranking on the estimated cover, with all filters (v1.1.26).
- CHECK: partial farmwalk with groups A / B / C to test the estimate, saved
  as a real farmwalk (v1.1.27).
- CHECK: groups in the order A, B, C; card and map paddock linked both ways
  (v1.1.28).
- CHECK saves to the new `partial walk` tab, not Farmwalks (v1.1.29, Apps
  Script `2026-10-13-a`). Paste the script; until then a save is refused.
- Residual = median of the C checks of the last 30 days (3 or more), else
  1500 (v1.1.30). No script change.
- Estimated farmwalk: newest real cover (walk or partial walk) wins; EST. FW
  stats box and partial walks list; PLAN wedge MEASURED / ESTIMATED (v1.1.31).
- EST. FW: ACTUAL vs ESTIMATED growth table (v1.1.32).
- ACTUAL vs ESTIMATED also counts regrowth after a grazing, from the residual
  in use (v1.1.33).
- PLAN: Rotation Parameters follow the MEASURED / ESTIMATED switch (v1.1.34).
- PLAN: residual, rotation length (breaks of the last 4 days, changeable)
  and actual pre-grazing cover are automatic (v1.1.35).
- FARMWALK bar in four rows: VIEW (MEASURED / ESTIMATED / SATELLITE), ADD
  (+ Farmwalk, + PARTIAL), TOOLS, FILTER. EST. FW is now ESTIMATED and CHECK
  is now + PARTIAL (v1.1.36).
- ACTUAL vs ESTIMATED: % diff column (v1.1.37).
- + PARTIAL: paddocks with a break today are in group C (v1.1.38).
- + PARTIAL: C is 24-72 hours after the last break (replaces "today is C");
  a high measured cover moves a B or C paddock to A (v1.1.39).
- + PARTIAL: C is 24-48 hours after the last break; grey paddocks in rotation
  can be measured under OTHER (saved as X) (v1.1.40).
- + PARTIAL: breaks under 24 hours old are left out of the group choice, so a
  paddock first grazed today is A (v1.1.41).
- Growth corrected by actual / model over the last 30 days of walk pairs
  (v1.1.42).
- C rows more than 500 above their estimate are not counted as residuals
  (v1.1.43).
- Partial walk average growth (A + B, by area) against the estimate
  (v1.1.44).
- The growth comparison window is simpler (v1.1.45, button now 📈 GROWTH
  CHECK, Juani 13 Oct 2026 said the old one was confusing): one sentence for
  the last 30 days (measured, estimated, "8% high"), the correction factor in
  plain words, then 1. paddocks NOT grazed between two walks and 2. paddocks
  grazed then measured, one line per date. Columns: Dates, Paddocks, Measured
  kg/day, Estimated kg/day, Estimate is. Under 5 paddocks = grey "(few)".
- The + PARTIAL summary box is two lines only (v1.1.46, Juani 13 Oct 2026):
  Growth: actual · estimated · % (A + B by area); Residual: actual (average of
  today's C checks, outliers left out) · in use · %. The per-group A/B/C lines
  were removed.
- PARTIAL WALKS list: the A/B/C average line per date was removed (v1.1.47,
  Juani said it was confusing). Each date shows the Growth line and the
  paddock table only.
- The growth correction comes from the LAST walk or partial walk with 5+
  clean pairs, kept until the next one (v1.1.48). GROWTH CHECK headline shows
  that walk. On 13 Oct: 8 paddocks, measured 68, model 74, ×0.93.
- The correction also counts grazed-then-measured pairs (B), not only
  not-grazed pairs (v1.1.49). On 13 Oct: 12 paddocks (8 + 4), measured 64,
  model 75, ×0.86 (was ×0.93 without B). Grazed pairs pull it down because
  regrowth is slow in the first days after grazing.
- PARTIAL WALKS list shows the CORRECTED estimate, redone when the list opens
  (v1.1.50, Juani: "it is what I am going to end up using"): today's growth
  correction and residual, from the last real cover before that day, breaks
  drawn 24+ hours before the row was saved. Display only: the estimate saved
  in the "partial walk" sheet is never changed. The original estimate is not
  shown.
- ESTIMATED cards of paddocks measured today (v1.1.51, Juani 13 Oct 2026:
  "many paddocks don't have growth"): growth and previous cover come from
  the real cover before today's (full or partial walk, or the residual the
  day after the last break), i.e. the MEASURED growth, over 3+ days. C
  residual checks still show no growth.
- + PARTIAL help text cut to four lines in Juani's words (v1.1.52): A not
  grazed since last FW / B grazed 7+ days ago / C grazed up to 48 hr ago /
  Grey: do not use.
- **Fert** in the ⋮ menu (v1.1.53, Apps Script `2026-10-15-a`, Juani 15 Oct
  2026). Grazings per paddock since a date (default 1 June, the season
  start; kept per phone). Grass breaks only (no crop breaks, no lines). A
  new round starts after 10 days with no break AND only if the round before
  covered 80% of the paddock area; a round counts once it covers 80%; an
  unfinished round with no break for 30 days is dropped. Round dated by its
  first break. ALL = map coloured by number of grazings; ROUND N = list of
  the paddocks with an Nth grazing and a tick "fert ordered" (map: green
  ordered, orange not). Ticks in the sheet `fert` (paddock | grazed | round |
  user | saved at; grazed = first break date of that grazing; untick deletes
  the row): doPost `save_fert`, doGet `fert`. Deployed with clasp, version 41.
- The Apps Script is now sent to Google with clasp: `sh
  /c/dev/wainono-apps-script/deploy.sh` (15 Oct 2026). No more pasting.
- Fert: a break counts for the map paddock its centre lies in, not the
  name it was saved with (v1.1.54). Breaks saved as "30" are in 30a, "23B"
  in 23, "L8A" in L8, "L3A" in L1; some have no name. Falls back to the
  name when the break has no points or lies outside every paddock.
- Fert: a grazing also counts at 60% once 10 days pass with no break
  (v1.1.55, Juani: 28 was fully grazed but its 50 strip breaks add up to
  69%). A round still counts at once at 80%. A new round starts after 10
  days with no break and 60% covered.
- Fert: the finished-grazing rule went to 50% in v1.1.56 and back to 60% in
  v1.1.57. 33 looked 54% covered in Sept only because "Break 1430" (no
  paddock name, odd shape) had its centre outside 33. Breaks are now placed
  by the paddock holding most sample points (centre + a point halfway
  between each corner and the centre, v1.1.58, away from the fences).
  Check on 15 Oct: every named break since June lands in its own paddock.
- Editing a break's createdAt in the Breaks sheet alone does not stick: a
  phone's copy wins when its lastEditedAt/createdAt is newer, and the next
  sync rewrites the whole sheet. Change lastEditedAt to now as well.
- Fert (v1.1.59, script 2026-10-15-b): ticks showed as not ticked from
  v1.1.55 to v1.1.58 (a helper named `done` hid the ticked list; renamed
  `finished`). Round list: not ordered on top, ordered at the bottom; TICK
  ALL button saves every not-ordered paddock of the round in one POST
  (`save_fert` with `entries`).
- Fert: with a round picked, a tap on a paddock on the map ticks its fert
  for that round, a second tap unticks it (v1.1.60). Not in that round: a
  message only. With ALL: opens the paddock's last round.
- Fert REPORT (v1.1.61, `openFertReport`): the paddocks ticked on one day
  (by savedAt, NZ date; default today; the last 6 tick days as buttons),
  grouped by round (the round today for that grazing), with grazed date, ha,
  who, totals, and COPY AS TEXT.
- Fert saving (v1.1.62, script 2026-10-15-c), after unticks were lost on
  15 Oct: `saveFert` reads the `fert` sheet once and writes it once (TICK ALL
  of 104 took ~70 s holding the lock; unticks sent meanwhile timed out at
  30 s). The app queues every change in `fert_pending` (localStorage), sends
  the queue in one POST, keeps it if the sheet does not answer, shows it on
  top of the sheet's list, and sends it again with the next change or when
  Fert opens (`fertSend`, `fertFlush`, `fertApplyPending`).
- Fert ticks have two dates (v1.1.63, script 2026-10-15-d, sheet `fert`
  columns 6-7): **ordered** = the day of the tick (Juani: the tick is the
  order), kept once set; **spread** = the day it was spread, empty until
  known, picked in the round list (date box on each ticked row; orange when
  empty). Round 1 spread dates come from HawkEye's spread records. The
  REPORT is by order day and shows the spread date.
- Round 1 order and spread dates filled from HawkEye (15 Oct 2026) for the
  99 round-1 ticks: each paddock's Ammo 31 spread goes on its round 1 tick,
  also when it was spread before that grazing (order HE-01610041, 8 Sept:
  36, G1, G2, 29, 31, J2, J5, J6, L2, L9).
- Fert **nitrogen rule** (v1.1.64, `fertNStatus`): at least N days (28,
  changeable, kept per phone in `fert_n_days`) between spreads; a warning
  only. SPREAD ASAP = last grazing not ordered, grazed after the last
  spread (or none), N days passed; else WAITING until last spread + N. The
  button opens the list (`openFertAsap`); rows not ordered show it too.
- Fert date boxes read dd/mm/yyyy (v1.1.65, `dmyDateBox`): the phone's own
  date box showed mm/dd/yyyy and a page cannot change that, so the date is
  text with an invisible date box on top that opens the picker. Only the
  Fert boxes (since, spread, report day); the other date boxes in the app
  are still the phone's own.
- Fert: SPREAD ASAP paddocks are red (#c0392b, `FERT_ASAP_COLOR`) on the
  round map (orange = not ordered, waiting; green = ordered) and first in
  the round list; with ALL they get a red edge (v1.1.66).
- Fert **ORDER LIST** (v1.1.67): ticking a paddock (box, map tap, ADD ALL)
  puts it in an order list kept on the phone (`fert_draft`, blue on the map
  and list); nothing goes to the sheet until SEND ORDER in the list, which
  sets one spreading date for all (ordered = that day). Unticking a paddock
  already sent unticks it in the sheet at once.
- Fert: the red SPREAD ASAP banner and the red edges on the ALL map are
  gone (v1.1.68, Juani); ASAP paddocks show only inside each round (red,
  on top). `openFertAsap` is still in the code but has no button.
- Fert rule **spread within M days after the grazing** (v1.1.69, M = 15,
  changeable, per phone `fert_max_days`): days from the end of the round's
  grazing (its last break, `f.ends`) to today (not ordered) or to the
  spreading date (order list). Over M = purple (#8e44ad) "too close to next
  grazing", below the others in the list; a warning only.
- Fert: paddocks **being grazed now** (a break in the last 3 days,
  `FERT_GRAZING_DAYS`) show in their round in teal (#16a085), with % done
  (v1.1.70, Juani: fert often comes a few days after). A grazing not counted
  yet shows as the next round (`f.grazing`, key = its first break, the same
  key it keeps when it counts); a counted round with a break in the last 3
  days is teal too. They can be ticked / put in the order list.
- Fert: "being grazed" also needs the round's breaks under 90% of the
  paddock (`FERT_GRAZED_COVER`, `f.pcts`, `fertCowsOn`); 90%+ = grazed
  (v1.1.71, Juani). On 15 Oct: 8 paddocks instead of 15.
- Fert: teal (being grazed) rows show the last spread and the N-day check
  (`fertSpreadText`); the order list has a Last spread column, red when
  less than N days before the spreading date, with a count above SEND
  (v1.1.72).
- Fert: paddocks being grazed keep their normal colours; a cow seen from
  above (`FERT_COW_SVG`, `renderFertCows`, called from updateGeoStyles,
  removed outside Fert) sits on each one, and on its list row (v1.1.73).
- Fert (v1.1.74): custom orders, `fertAddCustom`: the order list has "Add
  any paddock" (the button shows even when the list is empty); the order
  goes on the paddock's grazing now / last round, or round 0 "custom" dated
  today when it has none. Paddocks out of rotation (out tab) for any reason
  but silage are left out of Fert's rounds, rules and cows
  (`fertOutNotSilage`); on 15 Oct 28 paddocks (regrass, kale, beet, other).
- Fert: changing the N-day rule now redraws the map too (v1.1.75).
- Fert grazing dates are NZ dates on every computer (v1.1.76,
  `fertNzDay`): ticks are keyed by paddock + grazing date, and a computer
  set to another time zone put early-morning breaks on the day before, so
  on Juani's other computer every ordered paddock showed as not ordered.
- **Break Display Days follow the rotation length** (v1.1.77, Juani 23 Oct
  2026, Audio & Map Settings): days = PLAN's rotation length (`inp-round`,
  from the breaks of the last N days) + an offset, default -2, kept per
  phone (`break_display_offset`; the old fixed `break_display_days` is no
  longer used). Rotation 23, -2 -> breaks of the last 21 days; it changes
  as the rotation length changes.
- BREAKS hover (v1.1.78, `breakHoverLines`): a paddock shows the estimated
  cover, then "last break <date> + est. growth X (N days)" (or the last walk
  / partial walk when no break since), then the paddock area; no residual
  line, no walk line. A break shows its name and area, then its paddock's
  lines. Other modes keep the old tooltip.
- BREAKS: with a herd selected, a note under the herd buttons gives its
  break sizes (AM/PM, Long/Short, or AM only for once a day) with cows and
  m2/cow/day (v1.1.79). The numbers are FEED's, kept by calculateFeedLogic
  in `herdBreakSizes` (a typed size wins over the worked-out one).
- The FARMWALK tab opens on ESTIMATED, not MEASURED (v1.1.80,
  `openFarmwalkTab`); on a FARMWALK view already, it stays. + Farmwalk,
  history and continue-walk still go to MEASURED.
- **Parts of paddocks out** (v1.1.81, Apps Script 2026-10-23-a, Juani 23 Oct
  2026): Farm Configuration > Paddocks out > DRAW A PART OUT uses the break
  drawing tool (mode `out_part`); then the paddock (found by the most sample
  points, changeable) and the reason. Sheet `out parts` (id | paddock |
  status | area ha | vertices | user | saved at), doGet `out_parts`, doPost
  `save_out_part` / `delete_out_part` (BACK IN). The area comes off the
  area in rotation and the feed area (PLAN, `rotationAreas`,
  `outPartsArea`); a paddock out as a whole does not count its parts. Map:
  the reason's colour with a white dashed edge, in FARMWALK, BREAKS, PLAN,
  FEED, PARTIAL and Farm Configuration. Not yet used by Fert or the
  farmwalk average.
- FEED > Grass Management: under Total Used, **Rotation length = area in
  rotation (PLAN, parts out taken off) / total used per day** (v1.1.82).
  Break Display Days now use this rotation length (+ the offset); before
  FEED has worked it out, the last one saved (`grass_rotation_length`),
  then PLAN's `inp-round`.
- Break Display Days offset default is **-5** (v1.1.83); a phone that had
  saved the old default -2 is moved to -5 once; any other saved choice stays.
- BREAKS break hover: the paddock name line is gone (the break name already
  has it) (v1.1.84).
- BREAKS break hover: the break area sits next to its name, no second line;
  the paddock area line is dark and bold (it was too faint) (v1.1.85).
- BREAKS (v1.1.86): each herd button has its break sizes under it, always
  (AM/PM ha, Long/Short, AM only for OAD; All Herds = total ha/day); the
  separate note is gone. The green AREA/DAY box is folded in BREAKS, with a
  "show area/day" link (`breaksAvgOpen`, this visit only). No paddock search
  box in BREAKS.
- BREAKS: the "show area/day" link is gone too; the green box stays hidden
  in BREAKS (v1.1.87).
- Start-up opens straight on BREAKS (v1.1.88): `init()` switches to BREAKS
  before loading the sheets, and again after; before, FARMWALK's layout
  showed until the data loaded.
- Start-up **loading screen** (v1.1.89, `showAppLoading` /
  `appLoadingDone`): "Loading information..." with the step (settings,
  paddocks and farmwalks, farm map, breaks) covers the app until init has
  loaded AND the breaks came from the sheet; 10 s at most.
- Loading screen: only "Loading information...", no step lines (v1.1.90).
- Taps on a break in BREAKS picked the paddock on phones (fixed v1.1.91):
  updateGeoStyles raises every paddock to the front, and `raiseBreakLayers`
  only put the breaks back on top in FARMWALK views; a background redraw
  (e.g. `loadOutParts`) then left the paddocks above the breaks. Now the
  breaks always go back on top, with the out parts between.
- ⋮ menu **🥛 PKE Silo** (v1.1.92, `openPkePage`): pke.html full screen over
  the app in a frame, with ✕ close and "open in new tab".
- PKE Silo opens pke.html in a new tab (v1.1.93): in a frame its Google
  sign-in did not work.
- Silage: **Paddocks locked for silage** list under the pins (v1.1.94,
  `renderSilageLocked`): paddocks out for silage (whole, and drawn parts)
  with ha, last grazing (last grass break drawn in it), days since and
  today's estimated cover; total ha and average cover; oldest first.
- Silage locked list: column "Area (ha)" = the paddock's area, also for a
  drawn part (v1.1.95).
- Silage locked list: tick boxes (and select all), "Selected: n paddocks ·
  X ha", and 🖨 PRINT MAP, which replaces Print Map's marks with the
  selected paddocks in the first colour named "Silage", areas on, and opens
  Print Map (v1.1.96, `silagePrintSelected`).
- Silage map: every paddock locked for silage is shown in the silage colour,
  the ticked ones strong with a white edge; a tap on one ticks / unticks it
  (v1.1.97, `silageLockedNames`). PRINT MAP still prints only the ticked.
- (1 Nov 2026, another session, recorded here) v1.1.98: bringing a paddock
  out for silage back to rotation asks for the mowing date and residual; the
  cut is saved as that day's cover with reason "mown" and Fert counts it as
  a round ("cut"); a backdated cover no longer replaces a newer one.
  v1.1.99: Farm Configuration > Paddocks out has "Bring paddocks back" for
  many at once (cut or not).
- The silage cut ("mown") was never saved (fixed 1 Nov 2026, Apps Script
  `2026-11-01-a`): the Farmwalks tab had only Date | paddock | cover and
  `loadFarmwalk` writes the reason only when there is a 4th column, so the
  reason was dropped and Fert never saw a cut. The script now adds the
  "reason" header when a cover comes with a reason.
- PLAN pre-grazing target counted every herd (fixed 1 Nov 2026, v1.1.100):
  the demand summed all herds but divided by the area of the unit shown, so
  one unit showed a target near 5200 and a huge supplement. It now uses
  `planScopedHerds()`, like the rest of the page.

Added 26 November 2026 (Zenbook):

- **🐄 GRAZING ORDER** (v1.1.101, no script change, Juani 26 Nov 2026): a
  list of every paddock in rotation by last grazing date, the longest since
  on top and the latest grazed at the bottom, so it is the order for the next
  grazings. Columns: #, paddock, last grazing, days since, ha, est. cover.
  Unit chips (ALL + each unit) inside the window; it opens on the unit picked
  in FARMWALK. Buttons: in BREAKS under + NEW BREAK (Juani asked for it
  there), and in FARMWALK > TOOLS. `openGrazingOrder`, `grazingOrderRows`.
  - Last grazing = the last grass break drawn in the paddock (placed with
    `fertBreakPaddock`, no crop breaks, no lines), or a silage cut ("mown"
    cover, `fertCutDates`) if that is later; marked "cut". NZ dates
    (`fertNzDay`).
  - Paddocks out of rotation are left out (count shown): on the out tab, or
    out by an old farmwalk cover of 0 (`walkOutPaddocks`, U1 and U2 on
    26 Nov; Juani: they should not show). A paddock with a part out stays,
    marked "(part out)". Paddocks with no grazing found are on top.
  - Days colour: green under 20, orange 20-29, red 30+.
  - Est. cover is "--" until the growth model has loaded (weather from
    Open-Meteo; the first load can time out at 25 s, then it works).
  - On 26 Nov: 97 paddocks in the list, 34 out (A1-b and O2-b are out for
    KALE, U1 and U2 by a 0 cover). Top: A3 36 days, 8 31 days.
- **Taps on breaks** (v1.1.102, Juani 26 Nov 2026), in the break layer's
  click handler (`renderLayer.on('click')`):
  - **Drawing a break over another break**: a tap on an old break is now a
    point of the new break (`onMapClickForBreak(e)`); before, the old break
    caught the tap and nothing happened. No long-press select while
    drawing. This also works for DRAW A PART OUT (same drawing tool).
  - **Farm Configuration**: a tap on a break no longer jumps to BREAKS
    (`scrollToBreakCard` switched mode). It goes to the paddock under it
    (`getPaddockFromPoint`, then the paddock layer's click), so picking a
    paddock to take out works on paddocks with breaks. The drawn parts out
    do the same in Farm Configuration. In the other screens a tap on a break
    still opens it in BREAKS.
- **A new grazing hides the old one** (v1.1.102, Juani 26 Nov 2026: "if we
  draw a break over another one, hide the previous grazing's breaks for that
  paddock"), `hiddenOldBreakIds`. Per paddock (`fertBreakPaddock`), the grass
  breaks inside Break Display Days are split into grazings by a gap of more
  than 10 days (`FERT_GAP_DAYS`). A break of an earlier grazing is hidden,
  on the map and in the BREAKS list, when a break of a later grazing
  overlaps it by more than 50 m² and 5% of the old break. Breaks of the same
  grazing never hide each other. Crop breaks and lines are never hidden.
  The weekly (historical) view shows everything. AREA/DAY and the other
  numbers still count every break. While a new break is being drawn the old
  ones still show; they go when it is saved. On 26 Nov: 5 hidden (11 x3,
  L2, F8).
- **Paddocks in more than one piece can be reshaped** (v1.1.103, Juani
  26 Nov 2026: RESHAPE refused L1b, "made of more than one piece").
  - L1 was split on 26 Nov 15:55. The cut left a crumb of about 10 m²
    (0.001 ha) on each side, so L1a and L1b were each 2 pieces. K4-K5 (0.90 +
    4.70 ha) and 24 (1.12 + 1.56 ha) really are 2 pieces.
  - `dropSlivers` drops pieces under `SLIVER_HA` (0.01 ha = 100 m²).
    `splitByLine` now uses it, so a split no longer makes crumbs.
  - RESHAPE (`startPaddockReshape`): crumbs are removed when the new shape
    is saved (a confirm says so). With 2+ real pieces it asks which piece
    (numbered, with ha); the other pieces are saved back unchanged
    (`reshapeKeptPieces`). A piece with a hole still cannot be reshaped.
  - The crumbs of L1a and L1b are still in the sheet until each is
    reshaped once. Nothing in the sheet was changed by Claude.
- ⋮ menu **💧 Pumps** (v1.1.103, Juani 26 Nov 2026): opens `pump.html` (the
  flow meter dashboard) in a new tab, under PKE Silo (`openPumpsPage`).
  Both now use `openInNewTab`: the old PKE code passed 'noopener', with
  which `window.open` always returns null, so the app's own tab also went
  to pke.html.
- **One sign-in for the farm pages** (v1.1.104, Juani 26 Nov 2026: PKE Silo
  asked him to sign in while he was in the farm app; he chose to share the
  sign-in, not to trust the saved email). PKE and Pumps send a Google ID
  token that their scripts check; the farm app only kept the email
  (`auth_email`), so they asked Google again.
  - `index.html`, `pke.html` and `pump.html` keep the newest token in
    localStorage `farm_google_token` (`sharedTokenGet` / `sharedTokenSave`;
    valid = more than 1 minute before `exp`; Google tokens last 1 hour).
  - The farm app saves the token at sign-in, and `farmTokenRefresh` asks
    Google for a new one (auto_select, usually no click) 3 s after an
    auto-login start and when the app comes back to the screen, if the saved
    one is old. It calls `google.accounts.id.initialize` again, which
    replaces the sign-in button's setup, so its callback also calls
    `handleCredentialResponse` when nobody is signed in yet. Only runs when
    `auth_email` is set.
  - PKE and Pumps use a valid shared token before asking Google, save any
    token they get, and take a new one from another tab (`storage` event).
    No Apps Script change. Notes in `Apps\pke-silo\NOTES.md` and
    `Apps\pump-monitor\NOTES.md`; both pages are edited there and copied here.
  - If Google cannot sign in without a click, it shows its small "Sign in
    as..." card on the farm app once the token is over 1 hour old.
- Farmwalk covers lost mid-walk (8 Dec 2026, v1.1.105): the draft write to
  the phone (`wn_farmwalk_draft`) failed without a word when storage was
  full, so the covers lived only in memory and a reload lost them.
  `persistFarmwalkDraft` now drops the rebuildable caches
  (`FW_DROPPABLE_CACHES`) and tries again; if it still fails, the progress
  line turns red: "PHONE FULL: NOT KEPT, SAVE NOW". HISTORY > continue walk
  asks before throwing away typed covers that are not saved.
- Each farmwalk cover goes to the sheet as it is typed (8 Dec 2026, v1.1.106,
  Apps Script `2026-12-08-a`): 2 s after the last key, `sendFarmwalkCovers`
  sends the new covers with farmwalk_load `merge`. No signal: they wait
  (retry every 30 s, on return to the app, on the next cover); the progress
  line says "✓ in sheet" or "⚠ n waiting for signal". `fwSentCovers` and
  `fwRemovals` are kept in the draft. A cleared box, or a date change, sends
  `remove: true` for rows this phone sent (new in the script: merge entries
  with remove only delete the row). SAVE FARMWALK still sends the whole walk.
- One walk per day: opening + Farmwalk (or changing the date) on a date that
  has a walk asks "continue that walk?" (`fwAskContinue`); Cancel opens the
  date picker. Not asked from HISTORY > continue walk, or while this phone is
  already walking that date.
- Farmwalk entry screen (8 Dec 2026, v1.1.107): while + Farmwalk is on in
  MEASURED, `body.fw-entry` hides everything but the map, the paddock list
  and the walk controls (Cancel Entry, date, SAVE, progress): the top tabs
  and ⋮, the averages, VIEW / TOOLS / FILTER rows (`fw-hide-on-entry`),
  + PARTIAL, search and sort. Cancel Entry brings them back; the typed
  covers stay (and are already in the sheet).
- The FARMWALK tab opens on MEASURED again (8 Dec 2026, v1.1.108,
  `openFarmwalkTab`); this replaces the ESTIMATED default of v1.1.80.
- The header (▼ part) hides itself when the paddock list is scrolled down
  (8 Dec 2026, v1.1.109, `autoHideHeader` / `setHeaderCollapsed`); back at
  the top, one more pull up (touch 40 px or mouse wheel) shows it again.
  The ▼ arrow still works by hand.
  v1.1.110: on a phone the open header left the list about 30 px, so it
  never scrolled and nothing happened. Now a finger swipe anywhere in the
  panel (`sidebar-content`) decides: up 30 px hides the header, down 40 px
  shows it (in the list only when it is at the top). Not on the ⋮ menu or
  in boxes.
  v1.1.111: the swipe hid the header at once and Juani found it not
  intuitive, so it is gone. On a phone (max-width 768px) the header and the
  list now scroll together in `#sidebar-content` (the list has no scroll of
  its own): scrolling down moves the header away, the top brings it back.
  The computer keeps the scroll / wheel rule.
- `new-look.html` (10 Dec 2026): a copy of the app in the drafting gate style.
  Juani dismissed it for now; it was removed the same day and is in git
  history (commit af1301b) if it is wanted again.

## Growth model per paddock (31 Dec 2026)

- Each paddock has its own growth and soil water: the irrigated and dryland runs mixed by its share on the irrigation map (`grMix`, `paddockGrowthOn`, `paddockSoil` in index.html; the Soil column in gr.html). `estimateCover` and GROWTH CHECK use it. `growthOn` is still the farm average.
- Low ground that holds water: marked on irrigation.html, saved as `settings/irrigation.low`. `FarmOne.waterFrac` counts it as irrigated. Wainono: L9 and 33.
- The correction from the last walk uses only paddocks NOT grazed between the walks when there are 5 or more; grazed ones start from an assumed residual (1500).
- `grFarmAverage` is redone when the areas or the out list arrive. Before, the farm average depended on what loaded first.
- Checked on the 28 Dec 2026 walk (21 ungrazed paddocks): miss 13.8 kg/day against 15.0 before.
- Still open: gr.html and the weather use Wainono's location, boundaries and history for every farm; no limit on cover (U2 over 8000); the month calibration keeps some grazed pairs; gr.html still splits growth by NDVI (link with measured growth 0.13); NDVI covers use the fixed formula because the calibration sheet gives no walks, and cloudy images are not skipped.
