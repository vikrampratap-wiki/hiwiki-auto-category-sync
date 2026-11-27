'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');
var http = require('http');
var https = require('https');
var { JSDOM } = require('jsdom');
var jQueryFactory = require('jquery');
var mockMwFactory = require('../../mocks/mockMw');

var ROOT_DIR = path.resolve(__dirname, '../../..');
var DIST_BUNDLE_PATH = path.join(ROOT_DIR, 'dist', 'AutoCategorySync.js');
var SRC_INDEX_PATH = path.join(ROOT_DIR, 'src', 'index.js');
var REAL_NODE_SET_TIMEOUT = global.setTimeout.bind(global);
var REAL_NODE_CLEAR_TIMEOUT = global.clearTimeout.bind(global);

function cloneJson(obj) {
    return JSON.parse(JSON.stringify(obj));
}

function normalizeTitle(title) {
    return String(title || '').replace(/_/g, ' ').trim();
}

function toArray(val) {
    if (Array.isArray(val)) {
        return val.map(function (v) { return String(v).trim(); }).filter(Boolean);
    }
    if (typeof val === 'string') {
        return val.split('|').map(function (s) { return s.trim(); }).filter(Boolean);
    }
    return [];
}

/**
 * Installs a strict offline network blocker on Node http/https/fetch so no E2E test
 * can ever make a live HTTP/HTTPS request. Returns a restore() cleanup function.
 */
function installNodeNetworkBlocker() {
    var origHttpRequest = http.request;
    var origHttpGet = http.get;
    var origHttpsRequest = https.request;
    var origHttpsGet = https.get;
    var origGlobalFetch = globalThis.fetch;

    function block(proto, target) {
        var urlHint = typeof target === 'string'
            ? target
            : (target && (target.href || target.hostname || target.host)) || 'unknown';
        throw new Error('OFFLINE_E2E_VIOLATION: Live ' + proto + ' network call blocked: ' + urlHint);
    }

    http.request = function (arg) { return block('http.request', arg); };
    http.get = function (arg) { return block('http.get', arg); };
    https.request = function (arg) { return block('https.request', arg); };
    https.get = function (arg) { return block('https.get', arg); };
    globalThis.fetch = function (arg) { return Promise.reject(new Error('OFFLINE_E2E_VIOLATION: Live global fetch blocked: ' + String(arg))); };

    return function restore() {
        http.request = origHttpRequest;
        http.get = origHttpGet;
        https.request = origHttpsRequest;
        https.get = origHttpsGet;
        globalThis.fetch = origGlobalFetch;
    };
}

/**
 * Creates a persistent in-memory localStorage adapter that survives simulated browser reloads
 * when passed as options.storageBacking.
 */
function createSharedStorage(initialEntries) {
    var map = new Map();
    if (initialEntries && typeof initialEntries === 'object') {
        Object.keys(initialEntries).forEach(function (k) {
            var val = initialEntries[k];
            map.set(k, typeof val === 'string' ? val : JSON.stringify(val));
        });
    }

    return {
        _map: map,
        getItem: function (key) {
            return map.has(key) ? map.get(key) : null;
        },
        setItem: function (key, value) {
            map.set(String(key), String(value));
        },
        removeItem: function (key) {
            map.delete(String(key));
        },
        clear: function () {
            map.clear();
        },
        key: function (index) {
            var keys = Array.from(map.keys());
            return index >= 0 && index < keys.length ? keys[index] : null;
        },
        get length() {
            return map.size;
        },
        dump: function () {
            var out = {};
            map.forEach(function (v, k) { out[k] = v; });
            return out;
        }
    };
}

/**
 * Creates a full offline JSDOM + vm + mock MediaWiki/Wikidata environment.
 */
function createCatSyncEnvironment(options) {
    var opts = options || {};
    var fixtures = opts.fixtures ? cloneJson(opts.fixtures) : mockMwFactory.createRealisticHindiFixtures();
    var storageBacking = opts.storageBacking || createSharedStorage(opts.initialStorage);
    var url = opts.url || 'https://hi.wikipedia.org/wiki/Special:BlankPage/CatSync';

    var pageHtml = opts.html || [
        '<!doctype html>',
        '<html lang="hi">',
        '<head><title>विशेष:खाली पृष्ठ/CatSync - विकिपीडिया</title></head>',
        '<body>',
        '  <div id="mw-navigation"><div id="p-tb"><ul></ul></div></div>',
        '  <h1 id="firstHeading">खाली पृष्ठ</h1>',
        '  <div id="mw-content-text"></div>',
        '</body>',
        '</html>'
    ].join('\n');

    var restoreNetwork = installNodeNetworkBlocker();
    var dom = new JSDOM(pageHtml, {
        url: url,
        pretendToBeVisual: true,
        runScripts: 'outside-only'
    });
    var win = dom.window;
    var doc = win.document;

    // Attach real jQuery bound to JSDOM window
    var $ = jQueryFactory(win);
    win.jQuery = $;
    win.$ = $;

    // Wire shared localStorage so browser-refresh tests share state across reloads
    Object.defineProperty(win, 'localStorage', {
        value: storageBacking,
        configurable: true,
        writable: true
    });

    // Wire clipboard & execCommand spies
    var clipboardWrites = [];
    var execCommandCalls = [];
    var clipboardMode = opts.clipboardMode || 'async'; // 'async' | 'reject' | 'missing'

    if (clipboardMode === 'missing') {
        Object.defineProperty(win.navigator, 'clipboard', {
            value: undefined,
            configurable: true
        });
    } else {
        Object.defineProperty(win.navigator, 'clipboard', {
            value: {
                writeText: function (text) {
                    if (clipboardMode === 'reject') {
                        return Promise.reject(new Error('NotAllowedError: Clipboard permission denied'));
                    }
                    clipboardWrites.push(String(text));
                    return Promise.resolve();
                }
            },
            configurable: true
        });
    }

    doc.execCommand = function (cmd) {
        var active = doc.activeElement;
        var captured = '';
        if (active && typeof active.value === 'string') {
            captured = active.value;
        } else {
            var textareas = doc.querySelectorAll('textarea');
            for (var ti = textareas.length - 1; ti >= 0; ti--) {
                var ta = textareas[ti];
                if (ta.selectionEnd > ta.selectionStart || (ta.style && ta.style.left === '-9999px')) {
                    captured = ta.value;
                    break;
                }
            }
            if (!captured && win.getSelection) {
                captured = String(win.getSelection());
            }
        }
        execCommandCalls.push({ command: cmd, text: captured });
        if (cmd === 'copy' && captured) {
            clipboardWrites.push(captured);
        }
        return opts.execCommandResult !== false;
    };

    // Spy on Blob / URL.createObjectURL / anchor downloads
    var createdDownloads = [];
    if (typeof win.URL === 'function') {
        win.URL.createObjectURL = function (blob) {
            var fakeUrl = 'blob:catsync-mock-' + (createdDownloads.length + 1);
            createdDownloads.push({ url: fakeUrl, blob: blob });
            return fakeUrl;
        };
        win.URL.revokeObjectURL = function () {};
    }

    // Virtual/accelerated timer instrumentation
    var nativeSetTimeout = REAL_NODE_SET_TIMEOUT;
    var nativeClearTimeout = REAL_NODE_CLEAR_TIMEOUT;
    var recordedDelays = [];
    var manualTimers = Boolean(opts.manualTimers);
    var fastTimers = opts.fastTimers !== false;
    var pendingTimers = [];
    var nextTimerId = 1;

    win.setTimeout = function (fn, delay) {
        var ms = Number(delay) || 0;
        var args = Array.prototype.slice.call(arguments, 2);
        if (ms >= 100) {
            recordedDelays.push(ms);
        }
        if (manualTimers && ms >= 100) {
            var id = nextTimerId++;
            var entry = {
                id: id,
                ms: ms,
                cancelled: false,
                run: function () {
                    if (!entry.cancelled) {
                        fn.apply(win, args);
                    }
                }
            };
            pendingTimers.push(entry);
            return id;
        }
        var effectiveMs = (fastTimers && ms >= 100) ? 10 : ms;
        return nativeSetTimeout(function () {
            fn.apply(win, args);
        }, effectiveMs);
    };

    win.clearTimeout = function (id) {
        for (var i = 0; i < pendingTimers.length; i++) {
            if (pendingTimers[i].id === id) {
                pendingTimers[i].cancelled = true;
                pendingTimers.splice(i, 1);
                return;
            }
        }
        return nativeClearTimeout(id);
    };

    // Block XMLHttpRequest
    win.XMLHttpRequest = function BlockedXHR() {
        throw new Error('OFFLINE_E2E_VIOLATION: XMLHttpRequest is disabled in offline E2E tests');
    };

    // Mock window.fetch strictly for PetScan / SPARQL / configured endpoints
    var fetchCalls = [];
    var fetchRoutes = opts.fetchRoutes || {};
    win.fetch = function (reqUrl, fetchOpts) {
        var u = String(reqUrl || '');
        fetchCalls.push({ url: u, options: fetchOpts || null });

        if (opts.onFetch) {
            var customRes = opts.onFetch(u, fetchOpts);
            if (customRes !== undefined) {
                return Promise.resolve(customRes);
            }
        }

        var routeKeys = Object.keys(fetchRoutes);
        for (var i = 0; i < routeKeys.length; i++) {
            var key = routeKeys[i];
            if (u.indexOf(key) !== -1) {
                var spec = fetchRoutes[key];
                if (spec instanceof Error) {
                    return Promise.reject(spec);
                }
                if (typeof spec === 'function') {
                    return Promise.resolve(spec(u, fetchOpts));
                }
                var body = typeof spec.body === 'string' ? spec.body : JSON.stringify(spec.json !== undefined ? spec.json : spec);
                return Promise.resolve({
                    ok: spec.status ? (spec.status >= 200 && spec.status < 300) : true,
                    status: spec.status || 200,
                    headers: {
                        get: function (h) {
                            return (spec.headers && spec.headers[h]) || 'application/json';
                        }
                    },
                    text: function () { return Promise.resolve(body); },
                    json: function () { return Promise.resolve(JSON.parse(body)); }
                });
            }
        }

        return Promise.reject(new Error('OFFLINE_E2E_VIOLATION: Unmocked window.fetch URL blocked: ' + u));
    };

    // Build enhanced stateful MediaWiki + Wikidata mock on top of mockMw.js conventions
    var hiPages = fixtures.hiPages || {};
    var foreignPages = fixtures.foreignPages || {};
    var wdEntities = fixtures.wikidataEntities || {};
    var wdRedirects = fixtures.wikidataRedirects || {};
    var lists = fixtures.lists || {};
    var transientErrors = Array.isArray(fixtures.transientErrors) ? fixtures.transientErrors.slice() : [];
    var curTimestamp = fixtures.curtimestamp || '2026-11-27T15:00:00Z';
    var categoryPageSize = fixtures.categoryPageSize || 50;
    var listPageSize = fixtures.listPageSize || 50;

    var configMap = Object.assign({
        wgUserName: 'विक्रम_प्रताप',
        wgNamespaceNumber: -1,
        wgPageName: 'Special:BlankPage/CatSync',
        wgTitle: 'BlankPage/CatSync',
        wgCanonicalSpecialPageName: 'Blankpage',
        wgServer: 'https://hi.wikipedia.org',
        wgScriptPath: '/w'
    }, fixtures.configValues || {});

    var callLog = [];
    var apiConstructed = [];
    var edits = [];
    var sitelinkEdits = [];
    var notifications = [];
    var portlets = [];

    function maybeShiftTransientError(siteTag, params) {
        if (transientErrors.length === 0) {
            return null;
        }
        var next = transientErrors[0];
        if ((!next.site || next.site === siteTag) && (!next.action || next.action === params.action)) {
            return transientErrors.shift();
        }
        return null;
    }

    function buildApiError(spec) {
        var err = new Error(spec.message || spec.code || 'API Error');
        err.code = spec.code || 'http';
        err.status = spec.status || 0;
        err.error = { code: err.code, info: err.message };
        err.xhr = {
            status: err.status,
            getResponseHeader: function (name) {
                if (String(name).toLowerCase() === 'retry-after' && spec.retryAfter !== undefined) {
                    return String(spec.retryAfter);
                }
                return null;
            }
        };
        if (spec.retryAfter !== undefined) {
            err.retryAfter = spec.retryAfter;
        }
        return err;
    }

    function filterSitelinks(sitelinks, sitefilter) {
        if (!sitelinks || !sitefilter) {
            return sitelinks || {};
        }
        var allowed = toArray(sitefilter);
        var out = {};
        for (var i = 0; i < allowed.length; i++) {
            if (sitelinks[allowed[i]]) {
                out[allowed[i]] = sitelinks[allowed[i]];
            }
        }
        return out;
    }

    function validateAndRecordCall(wiki, method, params, ajaxOpts, ctorOpts) {
        if (ajaxOpts && ajaxOpts.headers) {
            var hKeys = Object.keys(ajaxOpts.headers);
            for (var hi = 0; hi < hKeys.length; hi++) {
                var hVal = String(ajaxOpts.headers[hKeys[hi]] || '');
                if (/[^\x00-\xFF]/.test(hVal)) {
                    throw new TypeError("Failed to execute 'setRequestHeader' on 'XMLHttpRequest': String contains non ISO-8859-1 code point.");
                }
            }
        }
        callLog.push({
            wiki: wiki,
            method: method,
            params: cloneJson(params),
            ajaxOpts: ajaxOpts || null,
            ctorOpts: ctorOpts || null
        });
    }

    function handleHiGet(params, ajaxOpts, ctorOpts) {
        validateAndRecordCall('hiwiki', 'get', params, ajaxOpts, ctorOpts);

        var errSpec = maybeShiftTransientError('hiwiki', params);
        if (errSpec) {
            return Promise.reject(buildApiError(errSpec));
        }

        if (params.action !== 'query') {
            return Promise.resolve({ query: {} });
        }

        // Support raw malformed pages override for testing !pg bugs
        if (fixtures.rawPagesOverride && typeof fixtures.rawPagesOverride === 'function') {
            var override = fixtures.rawPagesOverride(params);
            if (override) {
                return Promise.resolve(override);
            }
        }

        if (params.list) {
            var listKey = params.list;
            var sourceRows = [];
            if (listKey === 'categorymembers') {
                sourceRows = (lists.categorymembers && lists.categorymembers[normalizeTitle(params.cmtitle)]) || [];
                if (params.cmnamespace !== undefined && params.cmnamespace !== 'all') {
                    var cmNs = String(params.cmnamespace);
                    sourceRows = sourceRows.filter(function (r) { return String(r.ns) === cmNs; });
                }
            } else if (listKey === 'embeddedin') {
                sourceRows = (lists.embeddedin && lists.embeddedin[normalizeTitle(params.eititle)]) || [];
                if (params.einamespace !== undefined && params.einamespace !== 'all') {
                    var eiNs = String(params.einamespace);
                    sourceRows = sourceRows.filter(function (r) { return String(r.ns) === eiNs; });
                }
            } else if (listKey === 'backlinks') {
                sourceRows = (lists.backlinks && lists.backlinks[normalizeTitle(params.bltitle)]) || [];
                if (params.blnamespace !== undefined && params.blnamespace !== 'all') {
                    var blNs = String(params.blnamespace);
                    sourceRows = sourceRows.filter(function (r) { return String(r.ns) === blNs; });
                }
            } else if (listKey === 'usercontribs') {
                sourceRows = (lists.usercontribs && lists.usercontribs[params.ucuser]) || [];
                if (params.ucnamespace !== undefined && params.ucnamespace !== 'all') {
                    var ucNs = String(params.ucnamespace);
                    sourceRows = sourceRows.filter(function (r) { return String(r.ns) === ucNs; });
                }
            } else if (listKey === 'allpages') {
                sourceRows = lists.allpages || [];
                if (params.apnamespace !== undefined && params.apnamespace !== 'all') {
                    var apNs = String(params.apnamespace);
                    sourceRows = sourceRows.filter(function (r) {
                        return r.ns === undefined || String(r.ns) === apNs;
                    });
                }
                if (params.apprefix) {
                    sourceRows = sourceRows.filter(function (r) {
                        return r.title && r.title.indexOf(params.apprefix) === 0;
                    });
                }
            } else if (listKey === 'querypage') {
                sourceRows = lists.querypage || [];
            }

            var reqLimit = Number(params.cmlimit || params.eilimit || params.bllimit || params.uclimit || params.aplimit || params.qplimit) || listPageSize;
            var stepSize = Math.min(listPageSize, reqLimit);
            var offset = parseInt(params.cmcontinue || params.eicontinue || params.blcontinue || params.uccontinue || params.apcontinue || params.qpoffset || params._offset || '0', 10) || 0;
            var slice = sourceRows.slice(offset, offset + stepSize);
            var res = { query: {} };
            if (listKey === 'querypage') {
                res.query.querypage = { results: cloneJson(slice) };
            } else {
                res.query[listKey] = cloneJson(slice);
            }

            if (offset + stepSize < sourceRows.length) {
                var nextOffset = String(offset + stepSize);
                var contKey = listKey === 'categorymembers' ? 'cmcontinue'
                    : listKey === 'embeddedin' ? 'eicontinue'
                    : listKey === 'backlinks' ? 'blcontinue'
                    : listKey === 'usercontribs' ? 'uccontinue'
                    : listKey === 'allpages' ? 'apcontinue'
                    : listKey === 'querypage' ? 'qpoffset'
                    : '_offset';
                res.continue = { continue: '-||' };
                res.continue[contKey] = nextOffset;
            }
            return Promise.resolve(res);
        }

        var reqTitles = toArray(params.titles);
        var pages = {};
        var redirectsOut = [];
        var normalizedOut = [];
        var nextContinue = null;

        for (var i = 0; i < reqTitles.length; i++) {
            var rawT = reqTitles[i];
            var lookupT = normalizeTitle(rawT);
            if (lookupT !== rawT) {
                normalizedOut.push({ from: rawT, to: lookupT });
            }

            if (/[<>\[\]|{}]/.test(lookupT)) {
                pages['-' + (i + 1)] = { title: lookupT, invalid: '' };
                continue;
            }

            var pg = hiPages[lookupT] || hiPages[lookupT.replace(/ /g, '_')];
            if (pg && pg.redirect && params.redirects) {
                var target = pg.redirectTo;
                redirectsOut.push({ from: lookupT, to: target });
                pg = hiPages[target] || hiPages[String(target).replace(/ /g, '_')];
                lookupT = target;
            }

            if (!pg) {
                var guessNs = /^(?:श्रेणी|Category):/i.test(lookupT) ? 14 : (/^(?:साँचा|Template):/i.test(lookupT) ? 10 : 0);
                pages['-' + (i + 100)] = { ns: guessNs, title: lookupT, missing: '' };
                continue;
            }

            var allCats = pg.categories || [];
            var catOffset = params.clcontinue ? parseInt(params.clcontinue, 10) : 0;
            var catSlice = allCats.slice(catOffset, catOffset + categoryPageSize);
            if (catOffset + categoryPageSize < allCats.length) {
                nextContinue = { clcontinue: String(catOffset + categoryPageSize), continue: '-||' };
            }

            var pageObj = {
                pageid: pg.pageid || (1000 + i),
                ns: pg.ns !== undefined ? pg.ns : 0,
                title: pg.title,
                categories: catSlice.map(function (c) { return { ns: 14, title: c }; }),
                pageprops: {}
            };

            if (pg.qid) {
                pageObj.pageprops.wikibase_item = pg.qid;
            }
            if (pg.disambiguation) {
                pageObj.pageprops.disambiguation = '';
            }
            if (pg.hidden) {
                pageObj.pageprops.hiddencat = '';
                pageObj.categoryinfo = { hidden: '' };
            } else if (pg.ns === 14) {
                pageObj.categoryinfo = { size: 1, pages: 1, files: 0, subcats: 0 };
            }
            if (pg.redirect) {
                pageObj.redirect = '';
            }
            if (pg.wikitext !== undefined && params.prop && params.prop.indexOf('revisions') !== -1) {
                pageObj.revisions = [{
                    timestamp: pg.timestamp || curTimestamp,
                    slots: { main: { '*': pg.wikitext } }
                }];
            }

            pages[String(pageObj.pageid)] = pageObj;
        }

        var response = {
            curtimestamp: curTimestamp,
            query: { pages: pages }
        };
        if (normalizedOut.length > 0) {
            response.query.normalized = normalizedOut;
        }
        if (redirectsOut.length > 0) {
            response.query.redirects = redirectsOut;
        }
        if (nextContinue) {
            response.continue = nextContinue;
        }
        return Promise.resolve(response);
    }

    function handleHiPost(params, ajaxOpts, ctorOpts) {
        validateAndRecordCall('hiwiki', 'postWithEditToken', params, ajaxOpts, ctorOpts);

        var errSpec = maybeShiftTransientError('hiwiki', params);
        if (errSpec) {
            return Promise.reject(buildApiError(errSpec));
        }

        if (params.action === 'edit') {
            var title = normalizeTitle(params.title);
            var existing = hiPages[title];

            if (params.createonly && existing) {
                return Promise.reject(buildApiError({ code: 'articleexists', message: 'Page already exists' }));
            }

            if (existing && params.basetimestamp && existing.timestamp && params.basetimestamp !== existing.timestamp) {
                return Promise.reject(buildApiError({ code: 'editconflict', message: 'Edit conflict detected' }));
            }

            var newRev = 7000000 + edits.length + 1;
            var ns = /^(?:श्रेणी|Category):/i.test(title) ? 14 : (/^(?:साँचा|Template):/i.test(title) ? 10 : 0);
            var updatedWikitext = params.text !== undefined ? params.text : ((existing ? existing.wikitext : '') + (params.appendtext || ''));
            var extractedCats = [];
            var catRx = /\[\[\s*(?:श्रेणी|Category)\s*:\s*([^\]|]+)(?:\|[^\]]*)?\]\]/gi;
            var m;
            while ((m = catRx.exec(updatedWikitext)) !== null) {
                extractedCats.push('श्रेणी:' + m[1].trim());
            }

            hiPages[title] = Object.assign(existing || { pageid: newRev, ns: ns, title: title }, {
                wikitext: updatedWikitext,
                categories: extractedCats.length > 0 ? extractedCats : (existing ? existing.categories || [] : []),
                timestamp: '2026-11-27T16:00:' + String(edits.length + 10).padStart(2, '0') + 'Z'
            });

            edits.push({
                title: title,
                text: params.text,
                appendtext: params.appendtext,
                summary: params.summary,
                minor: Boolean(params.minor),
                basetimestamp: params.basetimestamp,
                starttimestamp: params.starttimestamp,
                maxlag: params.maxlag,
                assert: params.assert,
                newrevid: newRev
            });

            return Promise.resolve({
                edit: {
                    result: 'Success',
                    pageid: hiPages[title].pageid,
                    title: title,
                    newrevid: newRev
                }
            });
        }

        return Promise.resolve({ result: 'Success' });
    }

    function resolveWdRedirect(qid) {
        var curr = qid;
        var seen = {};
        while (wdRedirects[curr] && !seen[curr]) {
            seen[curr] = true;
            curr = wdRedirects[curr];
        }
        return curr;
    }

    function handleWdGet(params, ajaxOpts, ctorOpts) {
        validateAndRecordCall('wikidatawiki', 'get', params, ajaxOpts, ctorOpts);

        var errSpec = maybeShiftTransientError('wikidatawiki', params);
        if (errSpec) {
            return Promise.reject(buildApiError(errSpec));
        }

        var entitiesOut = {};
        var redirectsOut = {};

        if (params.ids) {
            var reqIds = toArray(params.ids);
            for (var i = 0; i < reqIds.length; i++) {
                var qid = reqIds[i];
                var targetQid = resolveWdRedirect(qid);
                if (targetQid !== qid) {
                    redirectsOut[qid] = { from: qid, to: targetQid };
                }
                var ent = wdEntities[targetQid];
                if (ent) {
                    var copy = cloneJson(ent);
                    copy.sitelinks = filterSitelinks(copy.sitelinks, params.sitefilter);
                    if (targetQid !== qid) {
                        copy.redirects = { from: qid, to: targetQid };
                    }
                    entitiesOut[targetQid] = copy;
                } else {
                    entitiesOut[qid] = { id: qid, missing: '' };
                }
            }
        } else if (params.sites && params.titles) {
            var site = params.sites;
            var reqTitles = toArray(params.titles);
            var allKeys = Object.keys(wdEntities);
            for (var t = 0; t < reqTitles.length; t++) {
                var searchTitle = normalizeTitle(reqTitles[t]);
                var foundEnt = null;
                for (var k = 0; k < allKeys.length; k++) {
                    var candidate = wdEntities[allKeys[k]];
                    if (
                        candidate &&
                        candidate.sitelinks &&
                        candidate.sitelinks[site] &&
                        normalizeTitle(candidate.sitelinks[site].title) === searchTitle
                    ) {
                        foundEnt = cloneJson(candidate);
                        foundEnt.sitelinks = filterSitelinks(foundEnt.sitelinks, params.sitefilter);
                        entitiesOut[foundEnt.id] = foundEnt;
                        break;
                    }
                }
                if (!foundEnt) {
                    entitiesOut['-' + (t + 1)] = { site: site, title: searchTitle, missing: '' };
                }
            }
        }

        var resp = { entities: entitiesOut, success: 1 };
        if (Object.keys(redirectsOut).length > 0) {
            resp.redirects = redirectsOut;
        }
        return Promise.resolve(resp);
    }

    function handleWdPost(params, ajaxOpts, ctorOpts) {
        validateAndRecordCall('wikidatawiki', 'postWithEditToken', params, ajaxOpts, ctorOpts);

        var errSpec = maybeShiftTransientError('wikidatawiki', params);
        if (errSpec) {
            return Promise.reject(buildApiError(errSpec));
        }

        if (params.action === 'wbsetsitelink') {
            var ent = wdEntities[params.id];
            if (!ent) {
                return Promise.reject(buildApiError({ code: 'no-such-entity', message: 'Entity not found: ' + params.id }));
            }
            ent.sitelinks = ent.sitelinks || {};
            ent.sitelinks[params.linksite] = { site: params.linksite, title: params.linktitle };
            sitelinkEdits.push(cloneJson(params));
            return Promise.resolve({ entity: cloneJson(ent), success: 1 });
        }
        return Promise.resolve({ success: 1 });
    }

    function makeForeignApiInstance(endpointUrl, ctorOpts) {
        var site = 'enwiki';
        if (String(endpointUrl).indexOf('wikidata.org') !== -1) {
            apiConstructed.push({ endpoint: endpointUrl, wiki: 'wikidatawiki', ctorOpts: ctorOpts || null });
            return {
                get: function (p, a) { return handleWdGet(p, a, ctorOpts); },
                postWithEditToken: function (p, a) { return handleWdPost(p, a, ctorOpts); },
                postWithToken: function (_t, p, a) { return handleWdPost(p, a, ctorOpts); }
            };
        }
        var match = String(endpointUrl).match(/https?:\/\/([a-z-]+)\.wikipedia\.org/i);
        if (match) {
            site = match[1].toLowerCase() + 'wiki';
        }
        apiConstructed.push({ endpoint: endpointUrl, wiki: site, ctorOpts: ctorOpts || null });

        return {
            get: function (params, ajaxOpts) {
                validateAndRecordCall(site, 'get', params, ajaxOpts, ctorOpts);

                var errSpec = maybeShiftTransientError(site, params);
                if (errSpec) {
                    return Promise.reject(buildApiError(errSpec));
                }

                var reqTitles = toArray(params.titles);
                var sitePages = foreignPages[site] || {};
                var pages = {};
                var nextCont = null;

                for (var i = 0; i < reqTitles.length; i++) {
                    var t = normalizeTitle(reqTitles[i]);
                    var pg = sitePages[t];
                    if (!pg || pg.missing) {
                        pages['-' + (i + 1)] = { ns: 0, title: t, missing: '' };
                        continue;
                    }
                    var allCats = pg.categories || [];
                    var offset = params.clcontinue ? parseInt(params.clcontinue, 10) : 0;
                    var slice = allCats.slice(offset, offset + categoryPageSize);
                    if (offset + categoryPageSize < allCats.length) {
                        nextCont = { clcontinue: String(offset + categoryPageSize), continue: '-||' };
                    }
                    var pgOut = {
                        pageid: 5000 + i,
                        ns: pg.ns !== undefined ? pg.ns : 0,
                        title: pg.title,
                        categories: slice.map(function (c) { return { ns: 14, title: c }; })
                    };
                    if (pg.wikitext !== undefined && params.prop && params.prop.indexOf('revisions') !== -1) {
                        pgOut.revisions = [{
                            timestamp: curTimestamp,
                            slots: { main: { '*': pg.wikitext } }
                        }];
                    }
                    pages[String(5000 + i)] = pgOut;
                }

                var out = { query: { pages: pages } };
                if (nextCont) {
                    out.continue = nextCont;
                }
                return Promise.resolve(out);
            }
        };
    }

    function MockApi(ctorOpts) {
        apiConstructed.push({ endpoint: 'hiwiki', wiki: 'hiwiki', ctorOpts: ctorOpts || null });
        return {
            get: function (p, a) { return handleHiGet(p, a, ctorOpts); },
            postWithEditToken: function (p, a) { return handleHiPost(p, a, ctorOpts); },
            postWithToken: function (_t, p, a) { return handleHiPost(p, a, ctorOpts); }
        };
    }

    function MockForeignApi(endpointUrl, ctorOpts) {
        return makeForeignApiInstance(endpointUrl, ctorOpts);
    }

    function escapeHtml(str) {
        return String(str === undefined || str === null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    var mw = {
        Api: MockApi,
        ForeignApi: MockForeignApi,
        config: {
            get: function (key) {
                return Object.prototype.hasOwnProperty.call(configMap, key) ? configMap[key] : null;
            },
            set: function (key, val) {
                configMap[key] = val;
            }
        },
        util: {
            getUrl: function (pageName, params) {
                var target = '/wiki/' + encodeURIComponent(String(pageName || '').split(' ').join('_'));
                if (params && typeof params === 'object') {
                    var qs = Object.keys(params).map(function (k) {
                        return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
                    }).join('&');
                    if (qs) {
                        target += '?' + qs;
                    }
                }
                return target;
            },
            getParamValue: function (key, targetUrl) {
                if (fixtures.urlParams && Object.prototype.hasOwnProperty.call(fixtures.urlParams, key)) {
                    return fixtures.urlParams[key];
                }
                try {
                    var parsed = new URL(targetUrl || win.location.href);
                    return parsed.searchParams.get(key);
                } catch (_e) {
                    return null;
                }
            },
            addPortletLink: function (portlet, href, text, id, tooltip) {
                var item = { portlet: portlet, href: href, text: text, id: id, tooltip: tooltip };
                portlets.push(item);
                var listEl = doc.querySelector('#' + portlet + ' ul') || doc.querySelector('#' + portlet);
                var li = doc.createElement('li');
                if (id) {
                    li.id = id;
                }
                var a = doc.createElement('a');
                a.href = href;
                a.textContent = text;
                if (tooltip) {
                    a.title = tooltip;
                }
                li.appendChild(a);
                if (listEl) {
                    listEl.appendChild(li);
                }
                return li;
            }
        },
        html: {
            escape: escapeHtml
        },
        notify: function (msg, notifyOpts) {
            notifications.push({ msg: msg, opts: notifyOpts || {} });
            return Promise.resolve();
        },
        loader: {
            using: function (_deps, cb) {
                if (typeof cb === 'function') {
                    cb();
                }
                return Promise.resolve();
            }
        }
    };

    win.mw = mw;

    var origGlobalSetTimeout = null;
    var origGlobalClearTimeout = null;
    var patchedGlobalTimers = false;

    /**
     * Executes dist/AutoCategorySync.js inside the JSDOM vm context (or src/index.js if explicitly requested).
     */
    function loadApp(loadOpts) {
        var lOpts = loadOpts || {};
        var target = lOpts.target || process.env.CATSYNC_E2E_TARGET || 'dist';

        if (lOpts.scriptCode) {
            var vmCtx = dom.getInternalVMContext();
            new vm.Script(lOpts.scriptCode, { filename: lOpts.filename || 'inline-script.js' }).runInContext(vmCtx);
            return win.__CatSync || null;
        }

        if (target === 'dist' && fs.existsSync(DIST_BUNDLE_PATH)) {
            var bundleCode = fs.readFileSync(DIST_BUNDLE_PATH, 'utf8');
            var ctx = dom.getInternalVMContext();
            new vm.Script(bundleCode, { filename: 'dist/AutoCategorySync.js' }).runInContext(ctx);
            return win.__CatSync || null;
        }

        if (target === 'src' || (lOpts.allowSrcFallback && fs.existsSync(SRC_INDEX_PATH))) {
            if (!patchedGlobalTimers) {
                origGlobalSetTimeout = global.setTimeout;
                origGlobalClearTimeout = global.clearTimeout;
                global.setTimeout = win.setTimeout;
                global.clearTimeout = win.clearTimeout;
                patchedGlobalTimers = true;
            }

            var patchMap = {
                window: win,
                document: doc,
                navigator: win.navigator,
                localStorage: win.localStorage,
                jQuery: $,
                $: $,
                mw: mw,
                fetch: win.fetch
            };
            var keys = Object.keys(patchMap);
            var prevDescriptors = {};

            for (var pk = 0; pk < keys.length; pk++) {
                var key = keys[pk];
                prevDescriptors[key] = Object.getOwnPropertyDescriptor(global, key);
                Object.defineProperty(global, key, {
                    value: patchMap[key],
                    configurable: true,
                    writable: true,
                    enumerable: true
                });
            }

            try {
                delete require.cache[require.resolve(SRC_INDEX_PATH)];
                var entry = require(SRC_INDEX_PATH);
                if (entry && typeof entry.bootstrap === 'function' && !win.__CatSync) {
                    entry.bootstrap();
                }
                return win.__CatSync || entry;
            } finally {
                for (var rk = 0; rk < keys.length; rk++) {
                    var rKey = keys[rk];
                    if (prevDescriptors[rKey]) {
                        Object.defineProperty(global, rKey, prevDescriptors[rKey]);
                    } else {
                        delete global[rKey];
                    }
                }
            }
        }

        throw new Error('Missing bundle at ' + DIST_BUNDLE_PATH + ' (run npm run build first)');
    }

    function flushTick() {
        return new Promise(function (resolve) {
            nativeSetTimeout(resolve, 0);
        });
    }

    async function waitForCondition(predicate, timeoutMs) {
        var limit = timeoutMs || 3000;
        var start = Date.now();
        while (Date.now() - start < limit) {
            var val = predicate();
            if (val) {
                return val;
            }
            await flushTick();
        }
        throw new Error('Timed out waiting for E2E condition after ' + limit + 'ms');
    }

    async function loadAndMountApp(loadOpts) {
        var lOpts = loadOpts || {};
        var api = loadApp(lOpts);
        await flushTick();
        await flushTick();
        if (
            !doc.querySelector('#catsync-root') &&
            configMap.wgCanonicalSpecialPageName === 'Blankpage' &&
            (configMap.wgTitle === 'BlankPage/CatSync' || configMap.wgTitle === 'खाली पृष्ठ/CatSync' || /\/CatSync(?:$|[?#&])/.test(win.location.href))
        ) {
            if (api && typeof api.initCatSyncApp === 'function') {
                api.initCatSyncApp({
                    mw: mw,
                    jQuery: $,
                    window: win,
                    document: doc,
                    navigator: win.navigator,
                    localStorage: win.localStorage,
                    fetch: win.fetch
                });
            }
            await flushTick();
        }
        return api;
    }

    function flushNextTimer() {
        if (pendingTimers.length === 0) {
            return false;
        }
        var t = pendingTimers.shift();
        t.run();
        return true;
    }

    function flushAllTimers() {
        var count = 0;
        while (pendingTimers.length > 0) {
            flushNextTimer();
            count++;
        }
        return count;
    }

    function cleanup() {
        if (patchedGlobalTimers) {
            global.setTimeout = origGlobalSetTimeout;
            global.clearTimeout = origGlobalClearTimeout;
            patchedGlobalTimers = false;
        }
        try {
            dom.window.close();
        } catch (_e) {
            // ignore close errors
        }
        restoreNetwork();
    }

    return {
        dom: dom,
        window: win,
        document: doc,
        $: $,
        mw: mw,
        storage: storageBacking,
        hiPages: hiPages,
        foreignPages: foreignPages,
        wdEntities: wdEntities,
        wdRedirects: wdRedirects,
        lists: lists,
        callLog: callLog,
        apiConstructed: apiConstructed,
        edits: edits,
        sitelinkEdits: sitelinkEdits,
        notifications: notifications,
        portlets: portlets,
        clipboardWrites: clipboardWrites,
        execCommandCalls: execCommandCalls,
        createdDownloads: createdDownloads,
        fetchCalls: fetchCalls,
        recordedDelays: recordedDelays,
        pendingTimers: pendingTimers,
        loadApp: loadApp,
        loadAndMountApp: loadAndMountApp,
        flushTick: flushTick,
        waitForCondition: waitForCondition,
        flushNextTimer: flushNextTimer,
        flushAllTimers: flushAllTimers,
        cleanup: cleanup
    };
}

function createRealisticHindiFixtures() {
    var base = mockMwFactory.createRealisticHindiFixtures();
    if (!Array.isArray(base.transientErrors)) {
        base.transientErrors = [];
    }
    return base;
}

module.exports = {
    ROOT_DIR: ROOT_DIR,
    DIST_BUNDLE_PATH: DIST_BUNDLE_PATH,
    SRC_INDEX_PATH: SRC_INDEX_PATH,
    createSharedStorage: createSharedStorage,
    createCatSyncEnvironment: createCatSyncEnvironment,
    installNodeNetworkBlocker: installNodeNetworkBlocker,
    createRealisticHindiFixtures: createRealisticHindiFixtures
};
