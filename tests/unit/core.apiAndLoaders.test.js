'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');

var mockMwMod = require('../mocks/mockMw');
var apiClientMod = require('../../src/core/apiClient');
var batchLoadersMod = require('../../src/core/batchLoaders');

test('apiClient injects maxlag=5, Api-User-Agent, and paginates clcontinue completely', async function () {
    var fixtures = mockMwMod.createRealisticHindiFixtures();
    fixtures.categoryPageSize = 2;
    fixtures.hiPages['बड़ा लेख'] = {
        pageid: 999,
        ns: 0,
        title: 'बड़ा लेख',
        timestamp: '2026-11-27T10:00:00Z',
        wikitext: 'बहुत बड़ा लेख।',
        categories: ['श्रेणी:क', 'श्रेणी:ख', 'श्रेणी:ग', 'श्रेणी:घ', 'श्रेणी:ङ'],
        qid: 'Q668'
    };

    var env = mockMwMod.createMockMw(fixtures);
    var client = apiClientMod.createApiClient({
        hiApi: env.hiApi,
        wdApi: env.wdApi,
        getForeignApi: env.getForeignApi,
        sleepFn: async function () {}
    });

    var pageData = await client.fetchPageFullData('बड़ा लेख');
    assert.deepEqual(pageData.categories, ['श्रेणी:क', 'श्रेणी:ख', 'श्रेणी:ग', 'श्रेणी:घ', 'श्रेणी:ङ']);
    assert.equal(pageData.basetimestamp, '2026-11-27T10:00:00Z');
    assert.ok(pageData.starttimestamp);

    assert.ok(env.callLog.length >= 3);
    env.callLog.forEach(function (c) {
        assert.equal(c.params.maxlag, 5);
        assert.ok(c.ajaxOpts && c.ajaxOpts.headers['Api-User-Agent'].includes('AutoCategorySync'));
        assert.ok(/^[\x20-\x7E]+$/.test(c.ajaxOpts.headers['Api-User-Agent']), 'Api-User-Agent must contain strictly printable ASCII/ISO-8859-1 chars');
    });

    // Passing non-ISO-8859-1 Unicode in userAgent option must sanitize cleanly so XMLHttpRequest.setRequestHeader never throws
    var unicodeClient = apiClientMod.createApiClient({
        hiApi: env.hiApi,
        wdApi: env.wdApi,
        getForeignApi: env.getForeignApi,
        userAgent: 'AutoCategorySync/6.0 (सदस्य:विक्रम प्रताप/AutoWikiLinker.js)',
        sleepFn: async function () {}
    });
    var pg2 = await unicodeClient.fetchPageFullData('भारत');
    assert.equal(pg2.title, 'भारत');
});

test('apiClient retries HTTP 429 and maxlag with exponential backoff, and rejects editconflict immediately', async function () {
    var fixtures = mockMwMod.createRealisticHindiFixtures();
    fixtures.transientErrors = [
        { site: 'hiwiki', code: 'maxlag', message: 'Waiting for replication lag' },
        { site: 'hiwiki', status: 429, message: 'Too many requests' }
    ];
    var env = mockMwMod.createMockMw(fixtures);
    var sleepCalls = [];
    var client = apiClientMod.createApiClient({
        hiApi: env.hiApi,
        wdApi: env.wdApi,
        getForeignApi: env.getForeignApi,
        baseRetryDelayMs: 100,
        maxRetries: 3,
        sleepFn: async function (ms) { sleepCalls.push(ms); }
    });

    var pg = await client.fetchPageFullData('भारत');
    assert.equal(pg.title, 'भारत');
    assert.deepEqual(sleepCalls, [100, 200]);

    // Edit conflict via stale basetimestamp must NOT succeed and must NOT retry
    var sleepBeforeEdit = sleepCalls.length;
    await assert.rejects(
        function () {
            return client.editPage({
                title: 'भारत',
                text: 'अद्यतन',
                basetimestamp: '1999-01-01T00:00:00Z',
                starttimestamp: '2026-11-27T15:00:00Z',
                summary: 'test',
                minor: false
            });
        },
        function (err) { return err.code === 'editconflict'; }
    );
    assert.equal(sleepCalls.length, sleepBeforeEdit);
});

test('apiClient.executeBatchPreFilter safely handles !pg, invalid, shared QIDs without overwrite/duplication, and merged QIDs', async function () {
    var fixtures = mockMwMod.createRealisticHindiFixtures();
    fixtures.hiPages['पृष्ठ १'] = { pageid: 301, ns: 0, title: 'पृष्ठ १', qid: 'Q668', wikitext: 'क' };
    fixtures.hiPages['पृष्ठ २'] = { pageid: 302, ns: 0, title: 'पृष्ठ २', qid: 'Q668', wikitext: 'ख' };
    fixtures.hiPages['मर्ज लेख'] = { pageid: 303, ns: 0, title: 'मर्ज लेख', qid: 'Q_OLD_MERGED', wikitext: 'ग' };
    fixtures.wikidataRedirects = { 'Q_OLD_MERGED': 'Q668' };

    var env = mockMwMod.createMockMw(fixtures);
    // Inject a null/undefined page entry inside custom wrapped hiApi.get to test !pg safety
    var origGet = env.hiApi.get;
    env.hiApi.get = async function (params, ajaxOpts) {
        var res = await origGet(params, ajaxOpts);
        if (res && res.query && res.query.pages) {
            res.query.pages['null_slot'] = undefined;
        }
        return res;
    };

    var client = apiClientMod.createApiClient({
        hiApi: env.hiApi,
        wdApi: env.wdApi,
        getForeignApi: env.getForeignApi,
        sleepFn: async function () {}
    });

    var res = await client.executeBatchPreFilter(
        ['पृष्ठ १', 'पृष्ठ २', 'मर्ज लेख', 'अनुपस्थित पृष्ठ', 'अमान्य[शीर्षक'],
        { wikiMode: 'fallback', enabledSites: ['enwiki', 'dewiki'] }
    );

    assert.deepEqual(res.valid, ['पृष्ठ १', 'पृष्ठ २', 'मर्ज लेख']);
    assert.equal(res.titleToQid['पृष्ठ १'], 'Q668');
    assert.equal(res.titleToQid['पृष्ठ २'], 'Q668');
    assert.equal(res.titleToQid['मर्ज लेख'], 'Q668');
    assert.equal(res.rejected.length, 2);
});

test('fetchWikidataCategoryMappings uses in-memory batch cache to avoid duplicate queries', async function () {
    var env = mockMwMod.createMockMw();
    var client = apiClientMod.createApiClient({
        hiApi: env.hiApi,
        wdApi: env.wdApi,
        getForeignApi: env.getForeignApi,
        sleepFn: async function () {}
    });

    var cache = new Map();
    var r1 = await client.fetchWikidataCategoryMappings('enwiki', ['Category:India', 'Category:Mainpage Trap'], cache);
    assert.equal(r1['Category:India'].hiTitle, 'श्रेणी:भारत');
    assert.equal(r1['Category:India'].isNs14, true);
    assert.equal(r1['Category:Mainpage Trap'].hiTitle, 'भारत');
    assert.equal(r1['Category:Mainpage Trap'].isNs14, false);

    var wdCallsAfterFirst = env.callLog.filter(function (c) { return c.wiki === 'wikidatawiki'; }).length;
    assert.equal(wdCallsAfterFirst, 1);

    // Second call with overlapping categories must hit cache cleanly
    var r2 = await client.fetchWikidataCategoryMappings('enwiki', ['Category:India', 'Category:Mainpage Trap'], cache);
    assert.equal(r2['Category:India'].hiTitle, 'श्रेणी:भारत');
    var wdCallsAfterSecond = env.callLog.filter(function (c) { return c.wiki === 'wikidatawiki'; }).length;
    assert.equal(wdCallsAfterSecond, 1);
});

test('apiClient builds and executes AddCategory, wbsetsitelink, and user ignore JSON config', async function () {
    var env = mockMwMod.createMockMw();
    var client = apiClientMod.createApiClient({
        hiApi: env.hiApi,
        wdApi: env.wdApi,
        getForeignApi: env.getForeignApi,
        sleepFn: async function () {}
    });

    var createPayload = client.buildCreateCategoryPayload('2024 ग्रीष्मकालीन पैरालिंपिक', '[[श्रेणी:पैरालिंपिक]]', 'नई श्रेणी');
    assert.equal(createPayload.title, 'श्रेणी:2024 ग्रीष्मकालीन पैरालिंपिक');
    assert.equal(createPayload.assert, 'user');
    assert.equal(createPayload.createonly, true);

    var createRes = await client.createCategory('2024 ग्रीष्मकालीन पैरालिंपिक', '[[श्रेणी:पैरालिंपिक]]', 'नई श्रेणी');
    assert.equal(createRes.result, 'Success');

    var defaultCreatePayload = client.buildCreateCategoryPayload('2024 ग्रीष्मकालीन पैरालिंपिक', '[[श्रेणी:पैरालिंपिक]]');
    assert.ok(defaultCreatePayload.summary.indexOf('[[सदस्य:विक्रम प्रताप/AutoWikiLinker.js|स्वचालित श्रेणी योजक]]') !== -1);

    var linkPayload = client.buildAddSitelinkPayload('Q7000010', 'hiwiki', 'श्रेणी:2024 ग्रीष्मकालीन पैरालिंपिक');
    assert.equal(linkPayload.action, 'wbsetsitelink');
    assert.equal(linkPayload.assert, 'user');
    assert.ok(linkPayload.summary.indexOf('[[सदस्य:विक्रम प्रताप/AutoWikiLinker.js|स्वचालित श्रेणी योजक]]') !== -1);
    var linkRes = await client.addWikidataSitelink('Q7000010', 'hiwiki', 'श्रेणी:2024 ग्रीष्मकालीन पैरालिंपिक');
    assert.equal(linkRes.success, 1);

    // User ignore config round-trip
    assert.deepEqual(await client.loadUserIgnoreConfig('विक्रम_प्रताप'), []);
    await client.saveUserIgnoreConfig('विक्रम_प्रताप', ['श्रेणी:अवांछित', 'श्रेणी:परीक्षण']);
    var loaded = await client.loadUserIgnoreConfig('विक्रम_प्रताप');
    assert.deepEqual(loaded, ['श्रेणी:अवांछित', 'श्रेणी:परीक्षण']);

    // Soft and hard category redirect metadata detection
    var catMeta = await client.fetchCategoryMetadataBatch(['श्रेणी:हिन्दुस्तान का इतिहास', 'श्रेणी:सॉफ्ट रीडायरेक्ट']);
    assert.equal(catMeta['श्रेणी:हिन्दुस्तान का इतिहास'].redirectTarget, 'श्रेणी:भारत का इतिहास');
    assert.equal(catMeta['श्रेणी:सॉफ्ट रीडायरेक्ट'].redirectTarget, 'श्रेणी:भारत का इतिहास');
});

test('batchLoaders supports pagination, template colon regex, logged-out guard, uncategorized, subcat BFS, PetScan, SPARQL', async function () {
    var fixtures = mockMwMod.createRealisticHindiFixtures();
    fixtures.listPageSize = 2;
    fixtures.lists = {
        categorymembers: {
            'श्रेणी:भारत': [
                { ns: 0, title: 'भारत' },
                { ns: 14, title: 'श्रेणी:भारत के राज्य' },
                { ns: 0, title: 'दिल्ली' }
            ],
            'श्रेणी:भारत के राज्य': [
                { ns: 0, title: 'महाराष्ट्र' },
                { ns: 14, title: 'श्रेणी:महाराष्ट्र के जिले' },
                // Cycle back to root category!
                { ns: 14, title: 'श्रेणी:भारत' }
            ],
            'श्रेणी:महाराष्ट्र के जिले': [
                { ns: 0, title: 'पुणे जिला' }
            ]
        },
        embeddedin: {
            'साँचा:Foo: Bar': [{ ns: 0, title: 'पृष्ठ क' }]
        },
        querypage: [
            { ns: 0, title: 'अवर्गीकृत लेख १' },
            { ns: 0, title: 'अवर्गीकृत लेख २' },
            { ns: 0, title: 'अवर्गीकृत लेख ३' }
        ]
    };

    var env = mockMwMod.createMockMw(fixtures);
    var client = apiClientMod.createApiClient({
        hiApi: env.hiApi,
        wdApi: env.wdApi,
        getForeignApi: env.getForeignApi,
        sleepFn: async function () {}
    });
    var loaders = batchLoadersMod.createBatchLoaders(client);

    // Paginated category load
    var catRes = await loaders.loadFromSource({ sourceType: 'cat', input: 'भारत', ns: '0', limit: 10 });
    assert.deepEqual(catRes.titles, ['भारत', 'दिल्ली']);

    // Template with colon in name must STILL get 'साँचा:' prefix
    var tplRes = await loaders.loadFromSource({ sourceType: 'transclude', input: 'Foo: Bar', ns: '0', limit: 10 });
    assert.deepEqual(tplRes.titles, ['पृष्ठ क']);

    // Logged-out user loader guard
    await assert.rejects(
        function () { return loaders.loadFromSource({ sourceType: 'user', input: '', ns: '0', limit: 10 }); },
        /सदस्य नाम/
    );

    // Uncategorizedpages paginated
    var uncatRes = await loaders.loadFromSource({ sourceType: 'uncategorized', ns: '0', limit: 10 });
    assert.deepEqual(uncatRes.titles, ['अवर्गीकृत लेख १', 'अवर्गीकृत लेख २', 'अवर्गीकृत लेख ३']);

    // Subcat BFS depth 1 vs depth 2 (cycle-safe!)
    var depth1 = await loaders.loadFromSource({ sourceType: 'subcat', input: 'भारत', ns: '0', limit: 20, depth: 1 });
    assert.deepEqual(depth1.titles, ['भारत', 'दिल्ली', 'महाराष्ट्र']);

    var depth2 = await loaders.loadFromSource({ sourceType: 'subcat', input: 'भारत', ns: '0', limit: 20, depth: 2 });
    assert.deepEqual(depth2.titles, ['भारत', 'दिल्ली', 'महाराष्ट्र', 'पुणे जिला']);

    // Pure PetScan & SPARQL parsers
    var psTitles = batchLoadersMod.parsePetScanJson({
        '*': [{ a: { '*': [{ title: '1857_का_विद्रोह', namespace: 0 }, { title: 'भारत', namespace: 14 }] } }]
    });
    assert.deepEqual(psTitles, ['1857 का विद्रोह', 'श्रेणी:भारत']);

    var spTitles = batchLoadersMod.parseSparqlJson({
        head: { vars: ['item', 'article'] },
        results: {
            bindings: [
                {
                    item: { type: 'uri', value: 'http://www.wikidata.org/entity/Q668' },
                    article: { type: 'uri', value: 'https://hi.wikipedia.org/wiki/%E0%A4%AD%E0%A4%BE%E0%A4%B0%E0%A4%A4' }
                }
            ]
        }
    });
    assert.deepEqual(spTitles, ['भारत']);
});

test('apiClient bypasses persistent wdqs1017 maxlag on read-only GET while keeping maxlag=5 on edits', async function () {
    var fixtures = mockMwMod.createRealisticHindiFixtures();
    var env = mockMwMod.createMockMw(fixtures);
    var origWdGet = env.wdApi.get;
    var wdGetAttempts = 0;

    env.wdApi.get = function (params, ajaxOpts) {
        wdGetAttempts++;
        if (params && params.maxlag !== undefined) {
            return Promise.reject({
                code: 'maxlag',
                error: { code: 'maxlag', info: 'Waiting for wdqs1017: 6.5666666666667 seconds lagged.' }
            });
        }
        return origWdGet(params, ajaxOpts);
    };

    var origHiPost = env.hiApi.postWithEditToken;
    var writeLagCalls = 0;
    var writeSleeps = [];
    env.hiApi.postWithEditToken = function (params, ajaxOpts) {
        writeLagCalls++;
        if (writeLagCalls === 1) {
            return Promise.reject({
                code: 'maxlag',
                error: { code: 'maxlag', info: 'Waiting for db1102: 6.2 seconds lagged.' }
            });
        }
        return origHiPost(params, ajaxOpts);
    };

    var client = apiClientMod.createApiClient({
        hiApi: env.hiApi,
        wdApi: env.wdApi,
        getForeignApi: env.getForeignApi,
        baseRetryDelayMs: 50,
        maxRetries: 3,
        sleepFn: async function (ms) { writeSleeps.push(ms); }
    });

    // First read triggers wdqs1017 bypass without stalling; second read skips maxlag immediately during 60s window
    var ent1 = await client.fetchWikidataEntitiesByQids(['Q668'], 'enwiki');
    var ent2 = await client.fetchWikidataCategoryMappings('enwiki', ['Category:India'], new Map());
    assert.ok(ent1.Q668 && ent1.Q668.sitelinks.enwiki);
    assert.equal(ent2['Category:India'].hiTitle, 'श्रेणी:भारत');
    assert.equal(wdGetAttempts, 3, 'First call tries maxlag=5 then bypasses; second skips maxlag automatically');

    // Write edits must still enforce maxlag=5 and wait out parsed lag seconds cleanly
    var editRes = await client.editPage({
        title: 'भारत',
        text: 'अद्यतन पाठ',
        basetimestamp: '2026-11-20T10:00:00Z',
        starttimestamp: '2026-11-27T15:00:00Z',
        summary: 'test',
        minor: false
    });
    assert.equal(editRes.result, 'Success');
    assert.ok(writeSleeps[0] >= 6500 && writeSleeps[0] <= 10000);
    var editLog = env.callLog.filter(function (c) { return c.method === 'postWithEditToken'; });
    assert.equal(editLog[0].params.maxlag, 5);
});

test('apiClient caches Hindi category metadata across calls, invalidates on createCategory, and prefetchBatchContext reuses hintEntities', async function () {
    var fixtures = mockMwMod.createRealisticHindiFixtures();
    var env = mockMwMod.createMockMw(fixtures);
    var client = apiClientMod.createApiClient({
        hiApi: env.hiApi,
        wdApi: env.wdApi,
        getForeignApi: env.getForeignApi,
        sleepFn: async function () {}
    });

    var m1 = await client.fetchCategoryMetadataBatch(['श्रेणी:भारत', 'श्रेणी:भारत अनिर्मित कैश']);
    assert.equal(m1['श्रेणी:भारत'].missing, false);
    assert.equal(m1['श्रेणी:भारत अनिर्मित कैश'].missing, true);
    var hiCallsAfterFirst = env.callLog.filter(function (c) {
        return c.wiki === 'hiwiki' && c.params && c.params.prop && String(c.params.prop).indexOf('categoryinfo') !== -1;
    }).length;
    assert.equal(hiCallsAfterFirst, 1);

    // Second fetch for same categories must serve purely from catMetaCache
    var m2 = await client.fetchCategoryMetadataBatch(['श्रेणी:भारत']);
    assert.equal(m2['श्रेणी:भारत'].missing, false);
    var hiCallsAfterSecond = env.callLog.filter(function (c) {
        return c.wiki === 'hiwiki' && c.params && c.params.prop && String(c.params.prop).indexOf('categoryinfo') !== -1;
    }).length;
    assert.equal(hiCallsAfterSecond, 1, 'Cached category metadata must not issue a second hiwiki request');

    // createCategory must invalidate catMetaCache entry
    await client.createCategory('श्रेणी:भारत अनिर्मित कैश', '[[श्रेणी:भारत]]', 'नई श्रेणी');
    fixtures.hiPages['श्रेणी:भारत अनिर्मित कैश'] = {
        pageid: 9991,
        ns: 14,
        title: 'श्रेणी:भारत अनिर्मित कैश',
        timestamp: '2026-11-27T12:00:00Z',
        wikitext: '[[श्रेणी:भारत]]',
        categories: ['श्रेणी:भारत']
    };
    var m3 = await client.fetchCategoryMetadataBatch(['श्रेणी:भारत अनिर्मित कैश']);
    assert.equal(m3['श्रेणी:भारत अनिर्मित कैश'].missing, false, 'createCategory must clear missing cache entry');

    // Pre-Filter + prefetchBatchContext reuse hintEntities without duplicate wbgetentities requests
    var pre = await client.executeBatchPreFilter(['भारत'], { wikiMode: 'enonly', enabledSites: ['enwiki'] });
    assert.ok(pre.entitiesByQid && pre.entitiesByQid.Q668, 'executeBatchPreFilter should expose entitiesByQid');
    var wdCountBeforePrefetch = env.callLog.filter(function (c) { return c.wiki === 'wikidatawiki'; }).length;

    var pf = await client.prefetchBatchContext(['भारत', '1857 का विद्रोह'], 'enwiki', pre.entitiesByQid);
    assert.equal(pf.titleToQid['भारत'], 'Q668');
    assert.ok(pf.entitiesByQid.Q191529 && pf.entitiesByQid.Q668);

    var wdIdsQueriesAfterPrefetch = env.callLog.filter(function (c) {
        return c.wiki === 'wikidatawiki' && c.params && c.params.ids;
    });
    var lastWdQuery = wdIdsQueriesAfterPrefetch[wdIdsQueriesAfterPrefetch.length - 1];
    assert.ok(lastWdQuery && Array.isArray(lastWdQuery.params.ids));
    assert.equal(lastWdQuery.params.ids.indexOf('Q668'), -1, 'prefetchBatchContext should skip QID already cached from Pre-Filter');
    assert.ok(env.callLog.filter(function (c) { return c.wiki === 'wikidatawiki'; }).length === wdCountBeforePrefetch + 1);
});
