'use strict';

var { describe, it } = require('node:test');
var assert = require('node:assert/strict');
var harness = require('./helpers/e2eHarness');

describe('Tier 5 — Adversarial Coverage Hardening', function () {

    it('T5.1 resists XSS/HTML injection across page titles, categories, PetScan items, logs, and helper panels', async function () {
        var xssBadTitle = '<img src=x onerror="window.__xssTitle=1">भारत परीक्षण';
        var validTitle = 'XSS परीक्षण लेख';
        var xssCat = 'श्रेणी:<script>window.__xssCat=1</script>परीक्षण श्रेणी';
        var xssForeign = 'Category:<svg onload="window.__xssForeign=1">Missing XSS';

        var fixtures = harness.createRealisticHindiFixtures();
        fixtures.hiPages[validTitle] = {
            pageid: 901,
            ns: 0,
            title: validTitle,
            timestamp: '2026-11-27T10:00:00Z',
            wikitext: 'परीक्षण पाठ\n[[श्रेणी:गलत श्रेणी]]\n[[श्रेणी:गलत श्रेणी]]',
            categories: ['श्रेणी:गलत श्रेणी'],
            qid: 'Q9901'
        };
        fixtures.hiPages[xssCat] = {
            pageid: 902,
            ns: 14,
            title: xssCat,
            categories: [],
            hidden: false
        };
        fixtures.hiPages['श्रेणी:गलत श्रेणी'] = {
            pageid: 903,
            ns: 14,
            title: 'श्रेणी:गलत श्रेणी',
            missing: true
        };
        fixtures.wikidataEntities['Q9901'] = {
            id: 'Q9901',
            sitelinks: {
                hiwiki: { title: validTitle },
                enwiki: { title: 'XSS Test Article' }
            }
        };
        fixtures.foreignPages.enwiki['XSS Test Article'] = {
            title: 'XSS Test Article',
            categories: ['Category:XSS Cat', xssForeign]
        };
        fixtures.wikidataEntities['Q9902'] = {
            id: 'Q9902',
            sitelinks: {
                enwiki: { title: 'Category:XSS Cat' },
                hiwiki: { title: xssCat }
            }
        };

        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            await env.loadAndMountApp();
            var $ = env.$;

            $('#catsync-auto-prefilter').prop('checked', false);
            $('#catsync-blacklist-add-input').val('<script>window.__xssChip=1</script>');
            $('#catsync-blacklist-add-btn').trigger('click');

            // Include both an invalid XSS title (logged as invalid) and a valid article with XSS categories
            $('#catsync-input').val(xssBadTitle + '\n' + validTitle);
            $('#catsync-start').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none';
            });

            // Verify zero executable HTML tags injected anywhere inside interactive panels
            assert.equal($('#catsync-log img, #catsync-log script, #catsync-log svg').length, 0);
            assert.equal($('#catsync-review-panel img, #catsync-review-panel script, #catsync-review-panel svg').length, 0);
            assert.equal($('#catsync-addcat-list img, #catsync-addcat-list script, #catsync-addcat-list svg').length, 0);
            assert.equal($('#catsync-health-list img, #catsync-health-list script').length, 0);
            assert.equal($('#catsync-blacklist-chips script').length, 0);
            assert.equal(env.window.__xssTitle, undefined);
            assert.equal(env.window.__xssCat, undefined);
            assert.equal(env.window.__xssForeign, undefined);
            assert.equal(env.window.__xssChip, undefined);

            $('#catsync-review-skip').trigger('click');
            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false && Number($('#stat-done').text()) === 2;
            });
        } finally {
            env.cleanup();
        }
    });

    it('T5.2 handles mutual cycle and diamond DAG in WP:SUBCAT without annihilating all candidates or infinite looping', async function () {
        var env = harness.createCatSyncEnvironment();
        try {
            var app = await env.loadAndMountApp();
            var cf = app.core.categoryFilter;

            // Mutual cycle between two candidates: A -> [B] and B -> [A]
            var cycleRes = cf.filterSubcatRedundancy(
                ['श्रेणी:चक्र क', 'श्रेणी:चक्र ख'],
                [],
                {
                    'श्रेणी:चक्र क': ['श्रेणी:चक्र ख'],
                    'श्रेणी:चक्र ख': ['श्रेणी:चक्र क']
                }
            );
            assert.equal(Array.from(cycleRes.kept).length, 1, 'Mutual cycle must keep surviving candidate rather than dropping both');

            // Diamond DAG: Child -> [Mid1, Mid2], Mid1 -> [Root], Mid2 -> [Root]
            var diamondRes = cf.filterSubcatRedundancy(
                ['श्रेणी:मूल', 'श्रेणी:उपशाखा'],
                [],
                {
                    'श्रेणी:उपशाखा': ['श्रेणी:मध्य १', 'श्रेणी:मध्य २'],
                    'श्रेणी:मध्य १': ['श्रेणी:मूल'],
                    'श्रेणी:मध्य २': ['श्रेणी:मूल']
                }
            );
            assert.deepEqual(Array.from(diamondRes.kept), ['श्रेणी:उपशाखा']);
            assert.equal(diamondRes.redundant[0].title, 'श्रेणी:मूल');
        } finally {
            env.cleanup();
        }
    });

    it('T5.3 blocks BLP contradictions using Devanagari numerals (१९४८ में निधन) as well as ASCII digits', async function () {
        var env = harness.createCatSyncEnvironment();
        try {
            var app = await env.loadAndMountApp();
            var cf = app.core.categoryFilter;
            var ha = app.core.healthAudit;

            var blp = cf.checkBlpConflict(['श्रेणी:जीवित लोग', 'श्रेणी:भारतीय लेखक'], ['श्रेणी:१९४८ में निधन']);
            assert.equal(blp.hasConflict, true);
            assert.deepEqual(Array.from(blp.safeCandidates), ['श्रेणी:भारतीय लेखक']);
            assert.equal(blp.blocked[0].title, 'श्रेणी:जीवित लोग');

            var audit = ha.auditPageCategories({
                wikitext: 'लेख।\n[[श्रेणी:जीवित लोग]]\n[[श्रेणी:१९४८ में निधन]]',
                categoryMetaMap: {},
                parentMap: {}
            });
            assert.ok(audit.issues.some(function (i) { return i.type === 'blp_conflict'; }));
        } finally {
            env.cleanup();
        }
    });

    it('T5.4 recovers gracefully from corrupt localStorage, corrupt CatSync-ignore.json, and malformed PetScan/SPARQL payloads', async function () {
        var badStorage = harness.createSharedStorage({
            catsync_session_v6: '{corrupt_json_payload',
            catsync_blacklist_v6: '{"not": "an_array"}'
        });
        var fixtures = harness.createRealisticHindiFixtures();
        fixtures.hiPages['सदस्य:विक्रम_प्रताप/CatSync-ignore.json'] = {
            pageid: 950,
            ns: 2,
            title: 'सदस्य:विक्रम_प्रताप/CatSync-ignore.json',
            wikitext: '{invalid json on wiki!!!',
            categories: []
        };

        var env = harness.createCatSyncEnvironment({
            fixtures: fixtures,
            storageBacking: badStorage,
            fetchRoutes: {
                'petscan.wmcloud.org': { body: '{malformed petscan', status: 200 }
            }
        });

        try {
            await env.loadAndMountApp();
            var $ = env.$;

            assert.equal($('#catsync-session-banner').css('display'), 'none');
            assert.equal($('#catsync-blacklist-input').val(), '');

            // Corrupt on-wiki JSON config should not throw unhandled error
            $('#catsync-blacklist-load-wiki').trigger('click');
            await env.waitForCondition(function () {
                return env.notifications.length >= 1;
            });

            // Malformed PetScan response must re-enable #catsync-fetch-btn via finally
            $('#catsync-source-type').val('petscan').trigger('change');
            $('#catsync-source-input').val('https://petscan.wmcloud.org/?psid=bad');
            $('#catsync-fetch-btn').trigger('click');
            await env.waitForCondition(function () {
                return $('#catsync-fetch-btn').prop('disabled') === false &&
                    env.notifications.some(function (n) { return n.opts && n.opts.type === 'error'; });
            });
            assert.equal($('#catsync-fetch-btn').text(), 'सूची में जोड़ें');
        } finally {
            env.cleanup();
        }
    });

    it('T5.5 ignores inline [[:श्रेणी:...]] links and commented/nowiki categories, and escapes Wikitext/CSV special characters', async function () {
        var env = harness.createCatSyncEnvironment();
        try {
            var app = await env.loadAndMountApp();
            var wt = app.core.wikitext;
            var exp = app.core.exporters;

            var sample = [
                'लेख में [[:श्रेणी:भारत|भारत श्रेणी]] का उल्लेख है।',
                '<!-- [[श्रेणी:भारत]] -->',
                '<nowiki>[[श्रेणी:भारत]]</nowiki>',
                '',
                '{{भारत-आधार}}'
            ].join('\n');

            assert.equal(wt.extractExistingCategories(sample).length, 0);
            var ins = wt.insertCategoriesMosOrder(sample, ['श्रेणी:भारत'], { ns: 0 });
            assert.deepEqual(Array.from(ins.added), ['श्रेणी:भारत']);
            assert.ok(ins.wikitext.indexOf('[[श्रेणी:भारत]]\n\n{{भारत-आधार}}') !== -1);
            assert.ok(ins.wikitext.indexOf('<!-- [[श्रेणी:भारत]] -->') !== -1);

            var adversarialResults = [{
                title: 'शीर्षक | पाइप, "उद्धरण"\nनई पंक्ति',
                status: 'skipped',
                skipReason: 'त्रुटि "विशेष", | पाइप',
                proposedCategories: [{ title: 'श्रेणी:क, ख', sourceWiki: 'अंग्रेजी', selected: true }],
                missingInHindi: ['Category:"Test", | Pipe']
            }];

            var wikiTable = exp.exportAsWikitextTable(adversarialResults, {});
            assert.ok(wikiTable.indexOf('{{!}}') !== -1, 'Pipe inside table cell must be escaped to {{!}}');

            var csv = exp.exportAsCsv(adversarialResults, {}, { bom: false });
            assert.ok(csv.indexOf('"शीर्षक | पाइप, ""उद्धरण""\nनई पंक्ति"') !== -1, 'CSV must follow RFC-4180 quoting');
        } finally {
            env.cleanup();
        }
    });

    it('T5.6 prevents duplicate runs on double-click and isolates mid-batch editconflict without halting remaining pages', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        fixtures.transientErrors = [
            { site: 'hiwiki', action: 'edit', code: 'editconflict', message: 'Edit conflict' }
        ];
        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            await env.loadAndMountApp();
            var $ = env.$;

            $('#catsync-auto-prefilter').prop('checked', false);
            $('#catsync-delay').val('1');
            $('#catsync-input').val('भारत\n2024 ग्रीष्मकालीन पैरालिंपिक');

            // Double-click start rapidly
            $('#catsync-start').trigger('click');
            $('#catsync-start').trigger('click');

            // Page 1: भारत -> Save (hits mocked editconflict)
            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none' &&
                    $('#catsync-review-title').text().indexOf('भारत') !== -1;
            });
            $('#catsync-review-save').trigger('click');

            // Page 2: 2024 ग्रीष्मकालीन पैरालिंपिक -> must still open cleanly and save!
            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none' &&
                    $('#catsync-review-title').text().indexOf('2024') !== -1;
            });
            $('#catsync-review-save').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false && Number($('#stat-done').text()) === 2;
            });

            assert.equal(env.edits.length, 1, 'Only second page succeeds after first editconflict');
            assert.equal(env.edits[0].title, '2024 ग्रीष्मकालीन पैरालिंपिक');
            assert.equal($('#stat-skipped').text(), '1');
            assert.equal($('#stat-edited').text(), '1');
        } finally {
            env.cleanup();
        }
    });

    it('T5.7 recovers transparently from persistent Wikidata wdqs1017 maxlag during live batch prefilter and sync', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            var app = await env.loadAndMountApp();
            var $ = env.$;

            // Wrap ForeignApi so every www.wikidata.org GET with maxlag rejects with real wdqs1017 error
            var OrigForeign = env.mw.ForeignApi;
            env.mw.ForeignApi = function (url, ctorOpts) {
                var inst = new OrigForeign(url, ctorOpts);
                if (String(url).indexOf('wikidata.org') !== -1) {
                    var origGet = inst.get;
                    inst.get = function (params, ajaxOpts) {
                        if (params && params.maxlag !== undefined) {
                            return Promise.reject({
                                code: 'maxlag',
                                error: { code: 'maxlag', info: 'Waiting for wdqs1017: 6.5666666666667 seconds lagged.' }
                            });
                        }
                        return origGet(params, ajaxOpts);
                    };
                }
                return inst;
            };

            // Re-init app with wrapped mw.ForeignApi
            $('#mw-content-text').empty();
            app.initCatSyncApp({
                mw: env.mw,
                jQuery: $,
                window: env.window,
                document: env.document,
                navigator: env.window.navigator,
                localStorage: env.window.localStorage,
                fetch: env.window.fetch
            });

            $('#catsync-input').val('भारत');
            $('#catsync-delay').val('1');
            $('#catsync-start').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none';
            });
            $('#catsync-review-save').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false && Number($('#stat-done').text()) === 1;
            });

            assert.equal(env.edits.length, 1, 'Sync must complete despite persistent wdqs1017 lag on Wikidata');
            assert.equal(env.edits[0].maxlag, 5, 'Write edit must still send maxlag=5');
        } finally {
            env.cleanup();
        }
    });

    it('T5.8 separates Main Tool and Companion Helpers into two tabs shown only when requested', async function () {
        var env = harness.createCatSyncEnvironment();
        try {
            await env.loadAndMountApp();
            var $ = env.$;

            // Initially Part 1 (Main Tool) is visible and Part 2 (Companion Helpers) is hidden
            assert.notEqual($('#catsync-panel-main').css('display'), 'none');
            assert.equal($('#catsync-panel-helpers').css('display'), 'none');
            assert.equal($('#catsync-tab-main').attr('aria-selected'), 'true');
            assert.equal($('#catsync-tab-helpers').attr('aria-selected'), 'false');

            // Clicking Tab 2 reveals Companion Helpers and hides Main Tool
            $('#catsync-tab-helpers').trigger('click');
            assert.equal($('#catsync-panel-main').css('display'), 'none');
            assert.notEqual($('#catsync-panel-helpers').css('display'), 'none');
            assert.equal($('#catsync-tab-helpers').attr('aria-selected'), 'true');

            // Clicking back button restores Main Tool and hides Companion Helpers
            $('#catsync-back-main-btn').trigger('click');
            assert.notEqual($('#catsync-panel-main').css('display'), 'none');
            assert.equal($('#catsync-panel-helpers').css('display'), 'none');

            // Running a page with missing category updates the helpers badge count
            $('#catsync-auto-prefilter').prop('checked', false);
            $('#catsync-input').val('1857 का विद्रोह');
            $('#catsync-start').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none';
            });
            assert.notEqual($('#catsync-helpers-badge').css('display'), 'none');
            assert.equal($('#catsync-helpers-badge').text(), '1');

            $('#catsync-review-skip').trigger('click');
            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false;
            });
        } finally {
            env.cleanup();
        }
    });

    it('T5.9 Logical Dry Run & Details Table: fast zero-delay scan renders interactive table rows, inline diff, selective row save, and Save All Ready', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        fixtures.hiPages['परीक्षण तालिका'] = {
            pageid: 951,
            ns: 0,
            title: 'परीक्षण तालिका',
            timestamp: '2026-11-27T11:00:00Z',
            wikitext: 'तालिका परीक्षण लेख।',
            categories: [],
            qid: 'Q951'
        };
        fixtures.wikidataEntities['Q951'] = {
            id: 'Q951',
            sitelinks: {
                hiwiki: { title: 'परीक्षण तालिका' },
                enwiki: { title: 'Test Table En' },
                bnwiki: { title: 'Test Table Bn' }
            }
        };
        fixtures.foreignPages.enwiki['Test Table En'] = {
            title: 'Test Table En',
            categories: ['Category:India']
        };
        fixtures.foreignPages.bnwiki['Test Table Bn'] = {
            title: 'Test Table Bn',
            categories: ['বিষয়শ্রেণী:ভারতের ইতিহাস']
        };

        var env = harness.createCatSyncEnvironment({
            manualTimers: true,
            fixtures: fixtures
        });
        try {
            await env.loadAndMountApp();
            var $ = env.$;

            $('.catsync-wiki-checkbox[value="bnwiki"]').prop('checked', true);
            $('#catsync-wiki-mode').val('combined');
            $('#catsync-auto-prefilter').prop('checked', false);
            $('#catsync-auto-trim').prop('checked', true);
            $('#catsync-dryrun').prop('checked', true);
            $('#catsync-delay').val('5');
            $('#catsync-input').val('परीक्षण तालिका\nभारत');
            $('#catsync-start').trigger('click');

            // Logical Dry Run must finish scanning immediately without arming 5s manualTimers
            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false && Number($('#stat-done').text()) === 2;
            });

            assert.equal(env.pendingTimers.length, 0, 'Dry Run scan must not block on multi-second edit delays');
            assert.equal(env.edits.length, 0, 'Dry Run scan must never perform live wiki edits');

            // Results Details Table populated with both ready rows; Box 2A keeps unsaved ready pages
            assert.notEqual($('#catsync-results-wrap').css('display'), 'none');
            var rows = $('#catsync-results-tbody tr.catsync-result-row');
            assert.equal(rows.length, 2);
            assert.equal(rows.eq(0).attr('data-status'), 'ready');
            assert.equal(rows.eq(1).attr('data-status'), 'ready');
            assert.notEqual($('#catsync-save-all-ready-btn').css('display'), 'none');
            assert.ok($('#catsync-input').val().indexOf('परीक्षण तालिका') !== -1, 'Dry Run must keep unsaved ready page in Box 2A');

            // Toggle inline Diff on Row 1 and uncheck one category before saving Row 1
            rows.eq(0).find('.catsync-row-diff-btn').trigger('click');
            var diffRow = rows.eq(0).next('tr.catsync-diff-row');
            assert.equal(diffRow.length, 1);
            assert.equal(diffRow.find('.catsync-diff-table').length, 1);
            assert.equal(rows.eq(0).find('.catsync-row-diff-btn').text(), 'अंतर छिपाएँ');

            var chksRow1 = rows.eq(0).find('.catsync-row-cat-chk');
            assert.equal(chksRow1.length, 2);
            chksRow1.eq(1).prop('checked', false).trigger('change');
            assert.equal(diffRow.text().indexOf('श्रेणी:भारत का इतिहास'), -1, 'Unchecked category must disappear from live inline diff');

            // Save Row 1 directly from Details Table
            rows.eq(0).find('.catsync-row-save-btn').trigger('click');
            await env.waitForCondition(function () {
                return env.edits.length === 1 &&
                    $('#catsync-results-tbody tr.catsync-result-row').eq(0).attr('data-status') === 'saved';
            });

            assert.equal(env.edits[0].title, 'परीक्षण तालिका');
            assert.ok(env.edits[0].text.indexOf('[[श्रेणी:भारत]]') !== -1);
            assert.equal(env.edits[0].text.indexOf('[[श्रेणी:भारत का इतिहास]]'), -1);

            var updatedRow1 = $('#catsync-results-tbody tr.catsync-result-row').eq(0);
            assert.equal(updatedRow1.attr('data-status'), 'saved');
            assert.equal(updatedRow1.attr('data-done'), '1');
            assert.equal($('#catsync-input').val().indexOf('परीक्षण तालिका'), -1, 'Saved page should now trim from Box 2A');
            assert.ok($('#catsync-input').val().indexOf('भारत') !== -1, 'Second unsaved page remains in Box 2A');

            // Save remaining ready row via Save All Ready button
            $('#catsync-save-all-ready-btn').trigger('click');
            await env.waitForCondition(function () {
                return env.edits.length === 2 &&
                    $('#catsync-results-tbody tr.catsync-result-row[data-status="saved"]').length === 2 &&
                    $('#catsync-save-all-ready-btn').css('display') === 'none';
            });
            assert.equal(env.edits[1].title, 'भारत');

            // Clear done rows hides empty table cleanly
            $('#catsync-clear-done-rows-btn').trigger('click');
            assert.equal($('#catsync-results-tbody tr.catsync-result-row').length, 0);
            assert.equal($('#catsync-results-wrap').css('display'), 'none');
        } finally {
            env.cleanup();
        }
    });
});
