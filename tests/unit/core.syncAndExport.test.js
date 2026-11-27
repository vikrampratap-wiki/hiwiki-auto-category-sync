'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');

var mockMwMod = require('../mocks/mockMw');
var apiClientMod = require('../../src/core/apiClient');
var syncEngineMod = require('../../src/core/syncEngine');
var sessionStoreMod = require('../../src/core/sessionStore');
var exportersMod = require('../../src/core/exporters');

test('syncEngine.analyzePage enforces Zero Auto-Save, ns-14 check, maintenance filter, WP:SUBCAT, and BLP guard', async function () {
    var env = mockMwMod.createMockMw();
    var client = apiClientMod.createApiClient({
        hiApi: env.hiApi,
        wdApi: env.wdApi,
        getForeignApi: env.getForeignApi,
        sleepFn: async function () {}
    });
    var engine = syncEngineMod.createSyncEngine({ apiClient: client, sleepFn: async function () {} });

    // 1. महात्मा गांधी: enwiki has Living people + Indian independence activists; page has 1948 में निधन -> Living people BLOCKED
    var gandhi = await engine.analyzePage('महात्मा गांधी', { wikiMode: 'enonly' });
    assert.ok(gandhi.rejectedCategories.some(function (r) { return r.code === 'blp_conflict'; }));
    assert.ok(gandhi.warnings.length > 0);
    assert.equal(env.callLog.filter(function (c) { return c.method === 'postWithEditToken'; }).length, 0);

    // 2. उद्धव ठाकरे: already has महाराष्ट्र के मुख्यमंत्री; enwiki proposes भारत के राजनीतिज्ञ -> WP:SUBCAT blocked, fallback continues to dewiki!
    var uddhav = await engine.analyzePage('उद्धव ठाकरे', { wikiMode: 'fallback' });
    assert.ok(uddhav.rejectedCategories.some(function (r) { return r.code === 'redundant_parent'; }));
    // Fallback mode continued to dewiki (Kategorie:Indien -> श्रेणी:भारत)!
    assert.ok(uddhav.proposedCategories.some(function (c) { return c.title === 'श्रेणी:भारत' && c.sourceSite === 'dewiki'; }));

    // 3. भारत: enwiki has Mainpage Trap (ns=0) & CS1 errors: dates -> both rejected; History of India -> accepted
    var bharat = await engine.analyzePage('भारत', { wikiMode: 'enonly' });
    assert.deepEqual(bharat.proposedCategories.map(function (c) { return c.title; }), ['श्रेणी:भारत का इतिहास']);
    assert.ok(bharat.rejectedCategories.some(function (r) { return r.code === 'not_ns14' && r.title === 'भारत'; }));
    assert.ok(bharat.rejectedCategories.some(function (r) { return r.code === 'maintenance_pattern'; }));
    // Zero Auto-Save confirmed
    assert.equal(env.callLog.filter(function (c) { return c.method === 'postWithEditToken'; }).length, 0);
});

test('syncEngine fallback mode continues when matchedSourceCats > 0 but addedFromThisWiki === 0 (BUG-10)', async function () {
    var fixtures = mockMwMod.createRealisticHindiFixtures();
    // Create page that already has श्रेणी:भारत, enwiki ONLY has Category:India (already present),
    // dewiki has Kategorie:Geschichte Indiens -> श्रेणी:भारत का इतिहास
    fixtures.hiPages['परीक्षण फ़ॉलबैक'] = {
        pageid: 888,
        ns: 0,
        title: 'परीक्षण फ़ॉलबैक',
        timestamp: '2026-11-27T10:00:00Z',
        wikitext: 'लेख।\n[[श्रेणी:भारत]]',
        categories: ['श्रेणी:भारत'],
        qid: 'Q888'
    };
    fixtures.wikidataEntities['Q888'] = {
        id: 'Q888',
        sitelinks: {
            hiwiki: { title: 'परीक्षण फ़ॉलबैक' },
            enwiki: { title: 'Fallback En Only' },
            dewiki: { title: 'Fallback De' }
        }
    };
    fixtures.foreignPages.enwiki['Fallback En Only'] = {
        title: 'Fallback En Only',
        categories: ['Category:India']
    };
    fixtures.foreignPages.dewiki['Fallback De'] = {
        title: 'Fallback De',
        categories: ['Kategorie:Geschichte Indiens']
    };

    var env = mockMwMod.createMockMw(fixtures);
    var client = apiClientMod.createApiClient({
        hiApi: env.hiApi,
        wdApi: env.wdApi,
        getForeignApi: env.getForeignApi,
        sleepFn: async function () {}
    });
    var engine = syncEngineMod.createSyncEngine({ apiClient: client, sleepFn: async function () {} });

    var res = await engine.analyzePage('परीक्षण फ़ॉलबैक', { wikiMode: 'fallback' });
    assert.equal(res.status, 'ready');
    assert.deepEqual(res.proposedCategories.map(function (c) { return c.title; }), ['श्रेणी:भारत का इतिहास']);
    assert.equal(res.proposedCategories[0].sourceSite, 'dewiki');
});

test('syncEngine supports extended Indic wikis (bnwiki) when enabledSites includes them', async function () {
    var env = mockMwMod.createMockMw();
    var client = apiClientMod.createApiClient({
        hiApi: env.hiApi,
        wdApi: env.wdApi,
        getForeignApi: env.getForeignApi,
        sleepFn: async function () {}
    });
    var engine = syncEngineMod.createSyncEngine({ apiClient: client, sleepFn: async function () {} });

    var res = await engine.analyzePage('भारत', {
        wikiMode: 'combined',
        enabledSites: ['bnwiki']
    });
    assert.deepEqual(res.proposedCategories.map(function (c) { return c.title; }), ['श्रेणी:भारत का इतिहास']);
    assert.equal(res.proposedCategories[0].sourceSite, 'bnwiki');
});

test('syncEngine.saveAnalyzedPage respects userSelection, removes {{श्रेणीहीन}} safely, and preserves MOS:ORDER', async function () {
    var env = mockMwMod.createMockMw();
    var client = apiClientMod.createApiClient({
        hiApi: env.hiApi,
        wdApi: env.wdApi,
        getForeignApi: env.getForeignApi,
        sleepFn: async function () {}
    });
    var engine = syncEngineMod.createSyncEngine({ apiClient: client, sleepFn: async function () {} });

    var analysis = await engine.analyzePage('1857 का विद्रोह', { wikiMode: 'enonly' });
    assert.deepEqual(analysis.maintenanceTemplatesFound, ['श्रेणीहीन']);
    assert.equal(analysis.missingInHindi.length, 1);

    var saveRes = await engine.saveAnalyzedPage(analysis, {
        selectedCategories: ['श्रेणी:1857 का भारतीय विद्रोह'],
        removeMaintenanceTemplates: true,
        applyHealthFixes: false,
        minor: false
    });
    assert.equal(saveRes.result, 'Success');

    var savedText = env.hiPages['1857 का विद्रोह'].wikitext;
    assert.ok(!savedText.includes('{{श्रेणीहीन}}'));
    assert.ok(savedText.indexOf('[[श्रेणी:1857 का भारतीय विद्रोह]]') < savedText.indexOf('{{इतिहास-आधार}}'));

    var editCall = env.callLog.find(function (c) { return c.method === 'postWithEditToken'; });
    assert.equal(editCall.params.assert, 'user');
    assert.equal(editCall.params.basetimestamp, '2026-11-21T08:00:00Z');
    assert.equal(editCall.params.minor, undefined);
    assert.ok(editCall.params.summary.indexOf('अंग्रेज़ी विकिपीडिया से 1 श्रेणी जोड़ी गई: [[:श्रेणी:1857 का भारतीय विद्रोह]]') === 0);
    assert.ok(editCall.params.summary.indexOf('[[सदस्य:विक्रम प्रताप/AutoWikiLinker.js|स्वचालित श्रेणी योजक]]') !== -1);
});

test('syncEngine.runBatch enforces rate-limit sleep across ALL pages including skipped/blocked and respects Zero Auto-Save', async function () {
    var env = mockMwMod.createMockMw();
    var sleepDurations = [];
    var client = apiClientMod.createApiClient({
        hiApi: env.hiApi,
        wdApi: env.wdApi,
        getForeignApi: env.getForeignApi,
        sleepFn: async function () {}
    });
    var engine = syncEngineMod.createSyncEngine({
        apiClient: client,
        sleepFn: async function (ms) { sleepDurations.push(ms); }
    });

    // 4 pages: blocked ({{nobots}}), redirect, disambig, valid ready
    var summary = await engine.runBatch(
        ['प्रतिबंधित लेख', 'हिन्दुस्तान', 'गंगा (बहुविकल्पी)', '1857 का विद्रोह'],
        { wikiMode: 'enonly', delaySec: 2, dryRun: true }
    );

    assert.equal(summary.total, 4);
    assert.equal(summary.done, 4);
    assert.equal(summary.edited, 0);
    // Sleep must happen between every item (4 items -> 3 delays) even when skipped/blocked/dryRun!
    assert.deepEqual(sleepDurations, [2000, 2000, 2000]);
    assert.equal(env.callLog.filter(function (c) { return c.method === 'postWithEditToken'; }).length, 0);

    // Live batch with confirmSave callback: 1 approved, 1 error
    var liveSleeps = [];
    var liveEngine = syncEngineMod.createSyncEngine({
        apiClient: client,
        sleepFn: async function (ms) { liveSleeps.push(ms); }
    });
    var origFetch = client.fetchPageFullData;
    client.fetchPageFullData = async function (t) {
        if (t === 'त्रुटि पृष्ठ') {
            throw new Error('simulated failure');
        }
        return origFetch(t);
    };
    var liveSummary = await liveEngine.runBatch(
        ['1857 का विद्रोह', 'त्रुटि पृष्ठ'],
        { wikiMode: 'enonly', delaySec: 1, dryRun: false },
        {
            confirmSave: async function (analysis) {
                return {
                    selectedCategories: analysis.proposedCategories.map(function (c) { return c.title; }),
                    removeMaintenanceTemplates: false,
                    applyHealthFixes: false,
                    minor: true
                };
            }
        }
    );
    assert.equal(liveSummary.edited, 1);
    assert.equal(liveSummary.errors, 1);
    assert.deepEqual(liveSleeps, [1000]);
});

test('sessionStore persists and restores queue, progress, missingFrequency, and blacklist safely', function () {
    var storage = mockMwMod.createMockLocalStorage();
    var store = sessionStoreMod.createSessionStore(storage);

    assert.equal(store.loadSession(), null);
    var ok = store.saveSession({
        queue: ['भारत', '1857 का विद्रोह'],
        rejected: ['अज्ञात [पृष्ठ अनुपस्थित]'],
        processed: ['भारत'],
        settings: { wikiMode: 'fallback', delaySec: 3 },
        missingFrequency: { 'Category:2024 Summer Paralympics': 2 }
    });
    assert.equal(ok, true);

    var restored = store.loadSession();
    assert.deepEqual(restored.queue, ['भारत', '1857 का विद्रोह']);
    assert.equal(restored.missingFrequency['Category:2024 Summer Paralympics'], 2);

    store.saveBlacklist(['श्रेणी:अनदेखी १', 'श्रेणी:अनदेखी १', 'श्रेणी:अनदेखी २']);
    assert.deepEqual(store.loadBlacklist(), ['श्रेणी:अनदेखी १', 'श्रेणी:अनदेखी २']);

    store.clearSession();
    assert.equal(store.loadSession(), null);

    // Graceful failure on QuotaExceededError
    var failingStore = sessionStoreMod.createSessionStore(mockMwMod.createMockLocalStorage({ throwOnSet: true }));
    assert.equal(failingStore.saveSession({ queue: ['भारत'] }), false);
});

test('exporters format newline-separated logs, Wikitext tables, RFC-4180 CSV, and JSON', function () {
    var logText = exportersMod.formatPlainTextLog([
        { text: 'पंक्ति १' },
        'पंक्ति २',
        { text: 'पंक्ति ३' }
    ]);
    assert.equal(logText, 'पंक्ति १\nपंक्ति २\nपंक्ति ३');

    var results = [
        {
            canonicalTitle: 'भारत, "देश"',
            status: 'ready',
            proposedCategories: [
                { title: 'श्रेणी:भारत का इतिहास', sourceWiki: 'अंग्रेजी', selected: true }
            ],
            missingInHindi: [{ foreignTitle: 'Category:Missing' }]
        }
    ];
    var missingFreq = { 'Category:Missing': 3 };

    var wtTable = exportersMod.exportAsWikitextTable(results, missingFreq);
    assert.ok(wtTable.includes('{| class="wikitable sortable"'));
    assert.ok(wtTable.includes('[[:श्रेणी:भारत का इतिहास]]'));
    assert.ok(wtTable.includes('Category:Missing || 3'));

    var csv = exportersMod.exportAsCsv(results, missingFreq, { bom: true });
    assert.ok(csv.startsWith('\uFEFFtitle,status'));
    assert.ok(csv.includes('"भारत, ""देश"""'));

    var json = exportersMod.exportAsJson({ processed: new Set(['भारत']) });
    var parsed = JSON.parse(json);
    assert.deepEqual(parsed.processed, ['भारत']);
});

test('syncEngine runBatch batches QID prefetching, supports Dry Run concurrency, and preserves deterministic order', async function () {
    var env = mockMwMod.createMockMw();
    var client = apiClientMod.createApiClient({
        hiApi: env.hiApi,
        wdApi: env.wdApi,
        getForeignApi: env.getForeignApi,
        sleepFn: async function () {}
    });
    var engine = syncEngineMod.createSyncEngine({ apiClient: client, sleepFn: async function () {} });

    var analyzedOrder = [];
    var summary = await engine.runBatch(
        ['भारत', '1857 का विद्रोह', 'मात्मा गांधी'], // Note: 3rd page is missing
        {
            wikiMode: 'combined',
            enabledSites: ['enwiki', 'bnwiki'],
            delaySec: 0,
            dryRun: true,
            concurrency: 2
        },
        {
            onPageAnalyzed: function (analysis) {
                analyzedOrder.push(analysis.canonicalTitle || analysis.title);
            }
        }
    );

    assert.equal(summary.total, 3);
    assert.equal(summary.done, 3);
    assert.equal(summary.edited, 0);
    assert.deepEqual(analyzedOrder, ['भारत', '1857 का विद्रोह', 'मात्मा गांधी']);
    assert.equal(summary.results[1].status, 'ready');
    assert.equal(summary.results[2].status, 'skipped');
    assert.equal(env.callLog.filter(function (c) { return c.method === 'postWithEditToken'; }).length, 0);

    var wdBatchEntityQueries = env.callLog.filter(function (c) {
        return c.wiki === 'wikidatawiki' && c.params && c.params.action === 'wbgetentities' && c.params.ids;
    });
    assert.equal(wdBatchEntityQueries.length, 1, 'runBatch should batch all QID entity fetches into 1 wbgetentities request per chunk');
});
