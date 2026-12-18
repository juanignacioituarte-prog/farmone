/* Farm One 2.0 guard (18 Dec 2026). Load it FIRST, before any other script.
 *
 * 2.0 still has the live farm app's code, which reads and saves to the live
 * Wainono Google Sheets through Apps Script. Until each module moves to
 * Firebase, this file keeps 2.0 away from live data:
 *
 * 1. No saves: every POST to script.google.com is refused with an answer
 *    shaped like the Apps Script's own error, so each screen shows its normal
 *    "not saved" message. (GET only reads in those scripts.) Reads still work.
 * 2. Own phone storage: /farmone/ and /wainono/ are the same browser origin,
 *    so they share localStorage. Here every key gets the "farmone:" prefix,
 *    so 2.0 never reads or changes the live app's drafts, breaks or sign-in.
 *
 * Remove part 1 only when no page here talks to the live scripts any more.
 */
(function () {
    'use strict';

    // ---- 2. own phone storage ----
    // Per farm too (18 Dec 2026): the 1.x code caches farm data on the phone
    // (farmwalk CSV, breaks...), so each farm gets its own keys:
    // "farmone:<farm>:<key>". The farm is the one opened last
    // ("farmone:current_farm", shared by all farms); farmone-auth.js reloads
    // the page when another farm is opened, so this stays right.
    var BASE = 'farmone:';
    var SHARED = { current_farm: 1 };
    var PREFIX = BASE;
    // Patched on Storage.prototype: assigning localStorage.getItem = ... would
    // only save an item called "getItem". sessionStorage is left alone (it is
    // per tab already).
    try {
        var P = Storage.prototype, ls = window.localStorage;
        var get = P.getItem, set = P.setItem, del = P.removeItem;
        var farm = get.call(ls, BASE + 'current_farm');
        if (farm) PREFIX = BASE + farm + ':';
        window.FARMONE_STORAGE_FARM = farm || '';
        var key = function (k) { return (SHARED[k] ? BASE : PREFIX) + k; };
        P.getItem = function (k) { return get.call(this, this === ls ? key(k) : k); };
        P.setItem = function (k, v) { return set.call(this, this === ls ? key(k) : k, v); };
        P.removeItem = function (k) { return del.call(this, this === ls ? key(k) : k); };
    } catch (e) { console.warn('Farm One guard: storage prefix not set', e); }

    // ---- 1. no saves to the live scripts ----
    var realFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
        var url = typeof input === 'string' ? input : ((input && input.url) || String(input || ''));
        var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        if (method !== 'GET' && method !== 'HEAD' && url.indexOf('script.google.com') !== -1) {
            console.warn('Farm One 2.0: refused to save to the live sheet.', init && init.body);
            return Promise.resolve(new Response(
                JSON.stringify({ status: 'error', message: 'Farm One 2.0: saving to the live farm sheet is turned off' }),
                { status: 200, headers: { 'Content-Type': 'application/json' } }
            ));
        }
        return realFetch(input, init);
    };

    window.FARMONE_GUARD = true;
    function tag() {
        if (window.top !== window.self) return;   // only once, not inside frames
        var t = document.createElement('div');
        t.id = 'fo-test-tag';   // farmone-auth.js changes the text once the farm is known
        t.textContent = 'FARM ONE 2.0 TEST - NOT SAVED';
        t.style.cssText = 'position:fixed; bottom:0; left:0; z-index:99999; background:#e67e22; color:#fff; font:bold 10px/1 sans-serif; padding:4px 8px; border-top-right-radius:6px; pointer-events:none;';
        document.body.appendChild(t);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tag);
    else tag();
})();
