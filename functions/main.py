"""Farm One 2.0 - NDVI for every farm (Juani, 18 Dec 2026).

Same Earth Engine maths as farm-biomass-sync (GitHub Actions, fetch_ndvi.py):
Sentinel-2 COPERNICUS/S2_SR_HARMONIZED, last 90 days, CLOUDY_PIXEL_PERCENTAGE
< 40, mean of normalizedDifference(B8, B4) per paddock at 10 m, and a
getMapId tile layer (red-yellow-green). Added: images of the same day are
mosaicked (a farm can sit on two Sentinel-2 tiles), and NDRE (B8A, B5), which
keeps working at higher covers where NDVI goes flat. See NDVI-PLAN.md.

Which farms: every farm with modules.satellite == true and paddocks saved.
Nothing is set up by hand for a new farm:
  - ndvi_daily: every day 18:00 UTC, all farms, the newest 3 dates (this also
    refreshes the tile URLs, which expire).
  - ndvi_new_farm: when a farm doc changes (the wizard writes the farm's
    location after saving paddocks, and modules when Satellite is ticked) and
    the farm has satellite on, paddocks, and no NDVI yet: a first backfill of
    up to 12 dates in the last 90 days, once.

Writes (Admin SDK, rules do not apply):
  farms/<farm>/ndvi/<YYYY-MM-DD> {date, cloudPc, images, paddocks {<paddockId>:
      {name, ndvi, ndre}}, tiles {ndvi: {url, createdAt}, ndre: {...}}, updatedAt}
  farms/<farm>.ndviStatus {lastRun, lastScene, dates, error, backfillAt}
The app reads farms/<farm>/ndvi through installDataRouter (farmone-auth.js).

Earth Engine sign-in: the function's own service account (no key file), on
the Earth Engine project EE_PROJECT (default farmone-76b21, which must be
registered for Earth Engine, and the service account needs the roles
Earth Engine Resource Writer + Service Usage Consumer). See HANDOVER.md.
"""
import json
import os
import traceback
from datetime import datetime, timedelta, timezone

import ee
import google.auth
from firebase_admin import firestore, initialize_app
from firebase_functions import firestore_fn, options, scheduler_fn

initialize_app()
REGION = "australia-southeast1"   # same as the Firestore database (triggers must match)
options.set_global_options(region=REGION, memory=options.MemoryOption.GB_1)

EE_PROJECT = os.environ.get("EE_PROJECT", "farmone-76b21")
DAYS = 90
MAX_CLOUD = 40
DAILY_DATES = 3
BACKFILL_DATES = 12
NDVI_VIS = {"min": 0, "max": 1, "palette": ["red", "yellow", "green"]}
NDRE_VIS = {"min": 0.15, "max": 0.55, "palette": ["red", "yellow", "green"]}

_ee_ready = False


def ee_init():
    global _ee_ready
    if _ee_ready:
        return
    creds, _ = google.auth.default(scopes=[
        "https://www.googleapis.com/auth/earthengine",
        "https://www.googleapis.com/auth/cloud-platform",
    ])
    ee.Initialize(creds, project=EE_PROJECT)
    _ee_ready = True


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def paddock_collection(db, farm):
    """The farm's paddocks as an Earth Engine FeatureCollection (same GeoJSON
    the wizard and import.html save: geometryType + geometryJson)."""
    features = []
    for d in db.collection(f"farms/{farm}/paddocks").stream():
        p = d.to_dict() or {}
        try:
            coords = json.loads(p.get("geometryJson") or "[]")
        except ValueError:
            continue
        if not coords:
            continue
        features.append({
            "type": "Feature",
            "geometry": {"type": p.get("geometryType") or "MultiPolygon", "coordinates": coords},
            "properties": {"paddockId": d.id, "name": p.get("name") or ""},
        })
    if not features:
        return None
    return ee.FeatureCollection({"type": "FeatureCollection", "features": features})


def run_farm(db, farm, max_dates):
    """NDVI + NDRE for the newest `max_dates` clear days of one farm."""
    ee_init()
    farm_ref = db.document(f"farms/{farm}")
    fc = paddock_collection(db, farm)
    if fc is None:
        print(f"{farm}: no paddocks")
        return 0
    end = datetime.now(timezone.utc)
    start = end - timedelta(days=DAYS)
    col = (ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
           .filterBounds(fc)
           .filterDate(start.strftime("%Y-%m-%d"), (end + timedelta(days=1)).strftime("%Y-%m-%d"))
           .filter(ee.Filter.lt("CLOUDY_PIXEL_PERCENTAGE", MAX_CLOUD)))
    days = (col.aggregate_array("system:time_start")
            .map(lambda t: ee.Date(t).format("YYYY-MM-dd")).distinct().getInfo()) or []
    days = sorted(days, reverse=True)[:max_dates]
    if not days:
        print(f"{farm}: no clear image in {DAYS} days")
        farm_ref.set({"ndviStatus": {"lastRun": now_iso(), "error": None, "note": f"no clear image in {DAYS} days"}}, merge=True)
        return 0
    for day in days:
        d0 = ee.Date(day)
        imgs = col.filterDate(d0, d0.advance(1, "day"))
        img = imgs.mosaic()
        ndvi = img.normalizedDifference(["B8", "B4"]).rename("ndvi")
        ndre = img.normalizedDifference(["B8A", "B5"]).rename("ndre")
        stats = ndvi.addBands(ndre).reduceRegions(collection=fc, reducer=ee.Reducer.mean(), scale=10).getInfo()
        cloud = imgs.aggregate_mean("CLOUDY_PIXEL_PERCENTAGE").getInfo()
        count = imgs.size().getInfo()
        paddocks = {}
        for f in stats.get("features", []):
            pr = f.get("properties", {})
            paddocks[pr.get("paddockId")] = {"name": pr.get("name"), "ndvi": pr.get("ndvi"), "ndre": pr.get("ndre")}
        created = now_iso()
        tiles = {
            "ndvi": {"url": ndvi.getMapId(NDVI_VIS)["tile_fetcher"].url_format, "createdAt": created},
            "ndre": {"url": ndre.getMapId(NDRE_VIS)["tile_fetcher"].url_format, "createdAt": created},
        }
        db.document(f"farms/{farm}/ndvi/{day}").set({
            "date": day, "cloudPc": cloud, "images": count, "paddocks": paddocks,
            "tiles": tiles, "updatedAt": created,
        }, merge=True)
        print(f"{farm}: {day} {len(paddocks)} paddocks, cloud {cloud}")
    farm_ref.set({"ndviStatus": {"lastRun": now_iso(), "lastScene": days[0], "dates": len(days), "error": None, "note": None}}, merge=True)
    return len(days)


def satellite_farms(db):
    for snap in db.collection("farms").stream():
        d = snap.to_dict() or {}
        if (d.get("modules") or {}).get("satellite") is True:
            yield snap.id


@scheduler_fn.on_schedule(schedule="0 18 * * *", timezone="Etc/UTC", timeout_sec=1800)
def ndvi_daily(event: scheduler_fn.ScheduledEvent) -> None:
    db = firestore.client()
    failed = []
    for farm in satellite_farms(db):
        try:
            run_farm(db, farm, DAILY_DATES)
        except Exception as e:   # one bad farm must not stop the others
            traceback.print_exc()
            failed.append(farm)
            db.document(f"farms/{farm}").set({"ndviStatus": {"lastRun": now_iso(), "error": str(e)[:500]}}, merge=True)
    if failed:
        raise RuntimeError("NDVI failed for: " + ", ".join(failed))   # shows as a failed run in the logs


@firestore_fn.on_document_written(document="farms/{farm}", timeout_sec=540)
def ndvi_new_farm(event: firestore_fn.Event[firestore_fn.Change[firestore_fn.DocumentSnapshot]]) -> None:
    after = event.data.after if event.data else None
    if after is None or not after.exists:
        return
    d = after.to_dict() or {}
    if (d.get("modules") or {}).get("satellite") is not True:
        return
    st = d.get("ndviStatus") or {}
    if st.get("lastScene") or st.get("backfillAt"):
        return   # already has NDVI, or a backfill already started
    farm = event.params["farm"]
    db = firestore.client()
    if not list(db.collection(f"farms/{farm}/paddocks").limit(1).stream()):
        return   # no paddocks yet: the wizard's save writes the farm again later

    ref = db.document(f"farms/{farm}")

    @firestore.transactional
    def claim(tx):
        cur = (ref.get(transaction=tx).to_dict() or {}).get("ndviStatus") or {}
        if cur.get("lastScene") or cur.get("backfillAt"):
            return False
        tx.set(ref, {"ndviStatus": {"backfillAt": now_iso()}}, merge=True)
        return True

    if not claim(db.transaction()):
        return
    try:
        run_farm(db, farm, BACKFILL_DATES)
    except Exception as e:
        traceback.print_exc()
        ref.set({"ndviStatus": {"lastRun": now_iso(), "error": str(e)[:500]}}, merge=True)
