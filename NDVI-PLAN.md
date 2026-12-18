# NDVI for every farm: plan (18 Dec 2026)

## Recommendation
Move today's Earth Engine logic from `farm-biomass-sync` (GitHub Actions) into a **Python Cloud Function (2nd gen) in farmone-76b21, region australia-southeast1**:

- A **daily scheduled function** at 18:00 UTC lists every farm where `modules.satellite == true` that has paddocks. It queues one task per farm.
- A **task function** does the Earth Engine work for one farm and writes `farms/<farm>/ndvi/<YYYY-MM-DD>`.
- **Firestore triggers** queue a **backfill task (last 90 days)** for a farm as soon as it has both satellite turned on and paddocks saved. Nothing has to be set up by hand for a new farm.
- The app's data router answers the old `DATA_CSV_URL` fetch from Firestore in the same CSV shape, so `loadCSV` does not change.

Keep Earth Engine and the same maths as today: S2_SR_HARMONIZED, the last 90 days, CLOUDY_PIXEL_PERCENTAGE < 40, the newest 3 scenes, mean of normalizedDifference(B8,B4) at 10 m, and getMapId with a red-yellow-green palette. Two more steps follow:
- Add a **red-edge index (NDRE)** in the same pass, because NDVI flattens out across 1500-3000 kgDM/ha.
- Add a **calibrated "estimated cover kgDM/ha" layer** as the main map.
- Phase 2 replaces the tile URLs, which expire, with PNG pictures stored in Firebase Storage.

## How it works
**One task per farm** (Cloud Tasks queue `ndvi`, handler `ndvi_farm(farm, days)`):
1. Read `farms/<farm>/paddocks`. Build an ee.FeatureCollection from geometryType and geometryJson, keeping paddockId and name.
2. Get the scenes, as today. Improvement: mosaic all images that share a date, because a farm can sit across two Sentinel-2 tiles.
3. For each scene date, run a single reduceRegions on a stack of bands (NDVI, NDRE). Call getMapId, clipped to the paddocks.
4. Write one document per date (merge, so history builds up):
   `farms/<farm>/ndvi/2026-12-16 = {date, sceneIds, cloudPc, paddocks:{<paddockId>:{name, ndvi, ndre}}, tiles:{ndvi:{url,createdAt}, ndre:{...}, cover:{...}}, updatedAt}`
5. Write `farms/<farm>.ndviStatus = {lastRun, lastScene, error}` so a failure shows up.

**Daily schedule:** `on_schedule("0 18 * * *")` queues `ndvi_farm(farm, 90)` for each farm with satellite on. One bad farm cannot block the others. Each run also refreshes the tile URLs for the newest 3 dates.

**New farm:** `on_document_written("farms/{farm}")` and `on_document_created("farms/{farm}/paddocks/{id}")`. If satellite is on, paddocks exist and there is no ndvi yet, they queue a task named `backfill-<farm>-<YYYYMMDDHH>`, delayed 3 minutes. The wizard saves many paddocks at once, and Cloud Tasks refuses a second task with the same name, so the farm gets one backfill. The backfill takes every clear scene in 90 days. Firestore triggers must be in the database's region (australia-southeast1), and Cloud Functions, Scheduler and Tasks are all available there.

**App:** in `installDataRouter` (farmone-auth.js), add `answers.ndvi()` for fetches whose URL contains `gid=1426555702`. Other gids of that sheet are different data. It reads `farms/<farm>/ndvi` ordered by date, newest first, limited to about 15 documents. It returns `paddock_name,date(dd/mm/yyyy),ndvi_mean,cloud_pc,map_id` rows, using the current paddock name. pickSceneTimestamp, the growth estimate and calibration keep working. Firestore rules: farm members can read `ndvi`, and only the function (Admin SDK) writes it. Wainono stays on the live sheet (`liveSheets`) until its Firestore numbers match.

**Tile URLs expire.** Google documents no lifetime for getMapId URLs. In practice they stop after hours to days, and every view also uses Earth Engine compute. The daily refresh keeps the newest dates working, but older dates lose their map. **Phase 2:** for each scene and layer, the function calls `getThumbURL` (farm bounding box, about 1024-2048 px) and saves `farms/<farm>/ndvi/<date>-<layer>.png` to Firebase Storage. The document stores `png:{url, bounds}`, and `updateMapTile` uses `L.imageOverlay(url, bounds)`. These pictures are permanent, cost nothing from Earth Engine to view, and can be cached offline.

## Better layers for 1500-3000 kgDM/ha
NDVI saturates in dense pasture. With the app's own formula (cover = 331.62·e^(2.4555·NDVI)), the whole 1500-3000 range is squeezed into NDVI 0.62-0.90, so any noise moves the estimate by hundreds of kg. Published work says the same: NDVI saturates around 3 t DM/ha (Remote Sensing 2025). Red-edge and SWIR information adds accuracy, and Sentinel-2 models with more bands reach about ±250-500 kgDM/ha (south-east Australian ryegrass; Remote Sensing 2023/2025). Punalekar et al. 2018 (UK, Sentinel-2) also found the red-edge bands important for biomass. I found no NZ paper that tests NDRE or CIre directly.

| Index (S2 bands) | Behaviour at 1500-3000 |
|---|---|
| NDVI (B8,B4) | saturates; poor above about 2500 |
| WDRVI (0.1·B8−B4)/(0.1·B8+B4) | stretches the high end; still red-band based |
| EVI / EVI2, MSAVI2 | help with bare soil (low covers); less help at the top |
| **NDRE (B8A−B5)/(B8A+B5)** | close to linear further up; 20 m pixels |
| **CIre B7/B5 − 1** | the most linear with green biomass and LAI; noisier |

**Recommendation:**
1. Add **NDRE** as a second layer (palette red-yellow-green, min 0.15, max 0.55; set the final values from data).
2. Make the **main product a calibrated "estimated cover kgDM/ha" layer**: cover = a + b·NDRE (or a·e^(b·NDRE)). Fit it per farm from the farmwalk measurements the app already has, matched to scenes within ±3 days. Store the fit at `farms/<farm>/settings/ndviCalibration {index, a, b, r2, n, fittedAt}`, refit weekly, and fall back to the NDVI formula until there are about 20 pairs.
3. Keep CIre in the stored numbers (free) to compare after a season.

**Cover colour scale (5 classes in steps of 500):** `<1500 #a6611a`, `1500-2000 #dfc27d`, `2000-2500 #a6d96a`, `2500-3000 #1a9641`, `>3000 #00441b`. In Earth Engine: `cover.subtract(1500).divide(500).floor().clamp(-1,3)` drawn with min −1, max 3 and those 5 colours. The bands are discrete, so 1500/2000/2500/3000 are easy to tell apart and match the farmwalk thresholds.

## Earth Engine access
- **Option 1 (quickest):** reuse the existing service-account JSON key, stored in Secret Manager.
- **Option 2 (keyless):** register farmone-76b21 for Earth Engine and enable `earthengine.googleapis.com`. Give the function's runtime service account `roles/earthengine.writer` and `roles/serviceusage.serviceUsageConsumer`. Then call `ee.Initialize(google.auth.default(...), project='farmone-76b21')`.
- **Rules and pricing:**
  - Noncommercial use is free. Since 27 Apr 2026 it has a monthly quota: 150 EECU-hours on the Community tier, or 1000 on the Contributor tier, which needs billing on but is not charged. Noncommercial status is re-verified yearly.
  - A working farm business is arguably commercial use. Commercial use is pay-as-you-go at about US$0.40 per EECU-hour, and switching to commercial cannot be undone.
  - This job is estimated at **under 10 EECU-hours a month for 20 farms**, which is a few dollars on commercial pricing.

## Cost (about 20 farms) and settings
- Blaze plan required.
- Functions: about 20 tasks a day × about 30 s × 1 GiB, roughly 18k GiB-s a month. That is inside the free tier.
- Cloud Scheduler: 1 job (3 free). Cloud Tasks and Firestore: free usage.
- Cloud Build, Artifact Registry and Storage PNGs: cents.
- **Total: about US$0-1 a month, plus Earth Engine:** US$0 if noncommercial, about US$2-5 if commercial.
- Settings: python312, 1 GiB. Task timeout 1800 s, scheduler 300 s. Retry tasks twice.

## Build steps
1. Owner: switch to Blaze and set a budget alert (for example NZ$10).
2. Decide the Earth Engine route. For Option 2: register the project and grant the roles.
3. Add `functions/` (main.py, requirements.txt: firebase-functions, firebase-admin, earthengine-api, google-auth) and `"functions": {"source":"functions","runtime":"python312"}` in firebase.json.
4. Deploy from the laptop: `firebase deploy --only functions`. The CLI enables Cloud Functions, Run, Build, Artifact Registry, Eventarc, Pub/Sub, Scheduler, Tasks and Secret Manager.
5. Run the task for Wainono and compare with the sheet, then River Terrace.
6. Add the router `answers.ndvi()` and the read rule, then publish Hosting.
7. Switch Wainono to Firestore and turn off the `farm-biomass-sync` cron.
8. Add NDRE, then calibration and the cover layer, then the PNG overlays and a layer picker (NDVI / NDRE / Cover).
9. Optional CI: a separate `functions.yml`. The Hosting-only GitHub service account would need about these roles: `cloudfunctions.developer`, `run.admin`, `iam.serviceAccountUser` (on the runtime service account), `artifactregistry.admin`, `cloudscheduler.admin`, `cloudtasks.admin`, `eventarc.admin` and `secretmanager.viewer`. Manual deploys are safer at first.

## Open questions for the owner
1. Which Google Cloud project owns the current Earth Engine service account, and is it commercial or noncommercial?
2. Is the app commercial use? This decides the Earth Engine tier and cost.
3. Option 1 (reuse the key) or Option 2 (keyless)?
4. How much history to keep (90 days? a season)?
5. Add a per-paddock cloud mask (the SCL band) instead of the whole-tile 40% cutoff?
6. Should the "partial grazing" Gemini script, which reads the Wainono sheet's map_id, move to Firestore too?
