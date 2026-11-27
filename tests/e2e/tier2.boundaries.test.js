'use strict';

var { describe, it } = require('node:test');
var assert = require('node:assert/strict');
var harness = require('./helpers/e2eHarness');

describe('Tier 2 — Boundary & Corner Cases', function () {
    it('B1 handles empty inputs gracefully across clean, prefilter, start, fetch, copy-log, and exports', async function () {
        var env = harness.createCatSyncEnvironment();
        try {
            await env.loadAndMountApp();
            var $ = env.$;

            $('#catsync-input').val('   \n  \n');
            $('#catsync-clean').trigger('click');
            assert.equal($('#catsync-input').val(), '');
            assert.equal($('#catsync-line-count').text(), '0');

            $('#catsync-prefilter-btn').trigger('click');
            await env.flushTick();
            assert.equal($('#catsync-prefilter-btn').prop('disabled'), false);

            $('#catsync-fetch-btn').trigger('click');
            await env.flushTick();
            assert.equal($('#catsync-fetch-btn').prop('disabled'), false);

            $('#catsync-auto-prefilter').prop('checked', false);
            $('#catsync-start').trigger('click');
            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false;
            });
            assert.equal(env.edits.length, 0);

            $('#catsync-copy-log').trigger('click');
            $('#catsync-export-csv').trigger('click');
            $('#catsync-export-json').trigger('click');
            await env.flushTick();
            assert.ok(env.notifications.length >= 1);
        } finally {
            env.cleanup();
        }
    });

    it('B2 truncates edit summary strictly <= 500 chars without ever splitting a [[...]] wikilink', async function () {
        var env = harness.createCatSyncEnvironment();
        try {
            var app = await env.loadAndMountApp();
            var wt = app.core.wikitext;

            var manyCats = [];
            for (var i = 1; i <= 30; i++) {
                manyCats.push('श्रेणी:भारत के ऐतिहासिक एवं सांस्कृतिक विषय संख्या ' + i + ' परीक्षण');
            }

            var summary = wt.buildEditSummary(manyCats, ['अंग्रेज़ी', 'जर्मन']);
            assert.ok(summary.length <= 500, 'Summary length ' + summary.length + ' exceeds 500');
            assert.ok(summary.indexOf('अंग्रेज़ी व जर्मन विकिपीडिया से 30 श्रेणियाँ जोड़ी गईं: [[:') === 0, 'Must use logical Hindi grammar and source attribution');
            assert.ok(summary.indexOf('([[सदस्य:विक्रम प्रताप/AutoWikiLinker.js|स्वचालित श्रेणी योजक]])') !== -1, 'Must credit AutoWikiLinker.js script page');

            // Balanced [[ and ]] check: no half-truncated wikilink
            var openLinks = (summary.match(/\[\[/g) || []).length;
            var closeLinks = (summary.match(/\]\]/g) || []).length;
            assert.equal(openLinks, closeLinks, 'Truncated summary must not split [[...]] tokens');
            assert.ok(openLinks >= 2);
        } finally {
            env.cleanup();
        }
    });

    it('B3 batches >50 titles (125 titles -> 50+50+25) and paginates >500 categories via clcontinue', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        var titles125 = [];
        for (var i = 1; i <= 125; i++) {
            var t = 'बैच पृष्ठ ' + i;
            titles125.push(t);
            fixtures.hiPages[t] = {
                pageid: 2000 + i,
                ns: 0,
                title: t,
                timestamp: '2026-11-26T10:00:00Z',
                wikitext: 'लेख ' + i,
                categories: [],
                qid: 'Q668'
            };
        }

        // Page with 520 existing categories (including श्रेणी:भारत का इतिहास at index 515!)
        var cats520 = [];
        for (var c = 1; c <= 519; c++) {
            cats520.push('श्रेणी:विशाल श्रेणी ' + c);
        }
        cats520.splice(514, 0, 'श्रेणी:भारत का इतिहास');
        fixtures.hiPages['विशाल लेख'] = {
            pageid: 3000,
            ns: 0,
            title: 'विशाल लेख',
            timestamp: '2026-11-26T10:00:00Z',
            wikitext: '520 श्रेणियों वाला लेख।\n\n' + cats520.map(function (x) { return '[[' + x + ']]'; }).join('\n'),
            categories: cats520,
            qid: 'Q668'
        };
        fixtures.categoryPageSize = 500; // forces 2 pages (500 + 20) via clcontinue

        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            var app = await env.loadAndMountApp();
            var client = app.core.apiClient.createApiClient({
                hiApi: new env.mw.Api(),
                wdApi: new env.mw.ForeignApi('https://www.wikidata.org/w/api.php'),
                getForeignApi: function (w) { return new env.mw.ForeignApi((w.host || w) + '/w/api.php'); }
            });

            var pre = await client.executeBatchPreFilter(titles125, {
                wikiMode: 'enonly',
                enabledSites: ['enwiki']
            });
            assert.equal(pre.valid.length, 125, 'All 125 titles across 3 batches must validate');

            var hiQueryCalls = env.callLog.filter(function (call) {
                return call.wiki === 'hiwiki' && call.params && call.params.ppprop === 'wikibase_item' && call.params.titles;
            });
            assert.equal(hiQueryCalls.length, 3, '125 titles must be split into 3 batches of <= 50');

            // Verify >500 categories clcontinue pagination finds श्रेणी:भारत का इतिहास at #515
            var pageData = await client.fetchPageFullData('विशाल लेख');
            assert.equal(pageData.categories.length, 520, 'Must paginate all 520 categories via clcontinue');
            assert.ok(pageData.categories.indexOf('श्रेणी:भारत का इतिहास') !== -1);
        } finally {
            env.cleanup();
        }
    });

    it('B4 resolves multi-hop merged Wikidata QID redirect chains in both pre-filter and analysis', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        fixtures.hiPages['शृंखला क्यूआईडी लेख'] = {
            pageid: 3100,
            ns: 0,
            title: 'शृंखला क्यूआईडी लेख',
            timestamp: '2026-11-26T10:00:00Z',
            wikitext: 'लेख सामग्री।',
            categories: [],
            qid: 'Q_CHAIN_1'
        };
        fixtures.wikidataRedirects = {
            Q_CHAIN_1: 'Q_CHAIN_2',
            Q_CHAIN_2: 'Q668'
        };

        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            await env.loadAndMountApp();
            var $ = env.$;
            $('#catsync-input').val('शृंखला क्यूआईडी लेख');
            $('#catsync-delay').val('1');
            $('#catsync-start').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none';
            });

            assert.equal($('#catsync-rejected').val().trim(), '', 'Merged QID chain must NOT be rejected');
            assert.ok($('#catsync-review-cats').text().indexOf('श्रेणी:भारत') !== -1);
            $('#catsync-review-save').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false;
            });
            assert.equal(env.edits.length, 1);
        } finally {
            env.cleanup();
        }
    });

    it('B5 preserves digit-prefixed and colon-containing Hindi titles through clean and workflow', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        fixtures.hiPages['2001: अ स्पेस ओडिसी'] = {
            pageid: 3200,
            ns: 0,
            title: '2001: अ स्पेस ओडिसी',
            timestamp: '2026-11-26T10:00:00Z',
            wikitext: 'विज्ञान कथा चलचित्र।',
            categories: [],
            qid: 'Q191529'
        };
        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            await env.loadAndMountApp();
            var $ = env.$;
            $('#catsync-input').val([
                '1. 1857 का विद्रोह',
                '2) 2024 ग्रीष्मकालीन पैरालिंपिक',
                '* 1984 के सिख-विरोधी दंगे',
                '- .NET',
                '[[2001: अ स्पेस ओडिसी|स्पेस ओडिसी]]'
            ].join('\n'));
            $('#catsync-clean').trigger('click');

            assert.deepEqual($('#catsync-input').val().split('\n'), [
                '1857 का विद्रोह',
                '2024 ग्रीष्मकालीन पैरालिंपिक',
                '1984 के सिख-विरोधी दंगे',
                '.NET',
                '2001: अ स्पेस ओडिसी'
            ]);
        } finally {
            env.cleanup();
        }
    });

    it('B6 strips |alias, #section, leading colon, underscores, and full Wikipedia URLs cleanly', async function () {
        var env = harness.createCatSyncEnvironment();
        try {
            var app = await env.loadAndMountApp();
            var wt = app.core.wikitext;
            var cleaned = wt.cleanPageList([
                '[[भारत|India]]',
                '[[भारत#भूगोल]]',
                '[[:श्रेणी:भारत|भारत]]',
                'महात्मा_गांधी#जीवनी',
                'https://hi.wikipedia.org/wiki/2024_%E0%A4%97%E0%A5%8D%E0%A4%B0%E0%A5%80%E0%A4%B7%E0%A5%8D%E0%A4%AE%E0%A4%95%E0%A4%BE%E0%A4%B2%E0%A5%80%E0%A4%A8_%E0%A4%AA%E0%A5%88%E0%A4%B0%E0%A4%BE%E0%A4%B2%E0%A4%BF%E0%A4%82%E0%A4%AA%E0%A4%BF%E0%A4%95#परिचय'
            ].join('\n'));

            assert.deepEqual(Array.from(cleaned), [
                'भारत',
                'श्रेणी:भारत',
                'महात्मा गांधी',
                '2024 ग्रीष्मकालीन पैरालिंपिक'
            ]);
        } finally {
            env.cleanup();
        }
    });

    it('B7 handles !pg (null/undefined), invalid titles, missing pages, and wgUserName: null without TypeError', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        fixtures.configValues = { wgUserName: null };
        fixtures.rawPagesOverride = function (params) {
            if (params.titles && String(params.titles).indexOf('अवैध<शीर्षक>') !== -1) {
                return {
                    query: {
                        pages: {
                            '0': null,
                            '-1': { title: 'अवैध<शीर्षक>', invalid: '' },
                            '-2': { title: 'अनुपस्थित लेख', missing: '' }
                        }
                    }
                };
            }
            return null;
        };

        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            var app = await env.loadAndMountApp();
            var client = app.core.apiClient.createApiClient({
                hiApi: new env.mw.Api(),
                wdApi: new env.mw.ForeignApi('https://www.wikidata.org/w/api.php'),
                getForeignApi: function (w) { return new env.mw.ForeignApi((w.host || w) + '/w/api.php'); }
            });

            var res = await client.executeBatchPreFilter(['अवैध<शीर्षक>', 'अनुपस्थित लेख'], {
                wikiMode: 'enonly',
                enabledSites: ['enwiki']
            });
            assert.equal(res.valid.length, 0);
            assert.equal(res.rejected.length, 2);

            // Logged-out user clicking load-my must warn gracefully without calling ucuser=null
            env.$('#catsync-load-my').trigger('click');
            await env.flushTick();
            assert.equal(env.$('#catsync-load-my').prop('disabled'), false);
            var ucNullCalls = env.callLog.filter(function (c) {
                return c.params && c.params.list === 'usercontribs' && c.params.ucuser === null;
            });
            assert.equal(ucNullCalls.length, 0, 'Must never send ucuser=null when logged out');
        } finally {
            env.cleanup();
        }
    });

    it('B8 handles {{nobots}}, {{bots|deny=all}}, {{bots|deny=AutoCategorySync}}, vs {{bots|allow=all}} accurately', async function () {
        var env = harness.createCatSyncEnvironment();
        try {
            var app = await env.loadAndMountApp();
            var wt = app.core.wikitext;

            assert.equal(wt.parsePageGuards('{{nobots}}', {}).allowBot, false);
            assert.equal(wt.parsePageGuards('{{bots|deny=all}}', {}).allowBot, false);
            assert.equal(wt.parsePageGuards('{{bots|deny=AutoCategorySync,SomeBot}}', {}).allowBot, false);
            assert.equal(wt.parsePageGuards('{{bots|deny=OtherBot}}', {}).allowBot, true);
            assert.equal(wt.parsePageGuards('{{bots|allow=all}}', {}).allowBot, true);
        } finally {
            env.cleanup();
        }
    });

    it('B9 blocks all BLP contradiction directions (living+death existing, death+living candidate, both in same batch)', async function () {
        var env = harness.createCatSyncEnvironment();
        try {
            var app = await env.loadAndMountApp();
            var cf = app.core.categoryFilter;

            var c1 = cf.checkBlpConflict(['श्रेणी:जीवित लोग'], ['श्रेणी:1948 में निधन']);
            assert.equal(c1.hasConflict, true);
            assert.equal(c1.safeCandidates.indexOf('श्रेणी:जीवित लोग'), -1);

            var c2 = cf.checkBlpConflict(['श्रेणी:1948 में निधन'], ['श्रेणी:जीवित लोग']);
            assert.equal(c2.hasConflict, true);
            assert.equal(c2.safeCandidates.indexOf('श्रेणी:1948 में निधन'), -1);

            var c3 = cf.checkBlpConflict(['श्रेणी:जीवित लोग', 'श्रेणी:1948 में निधन'], []);
            assert.equal(c3.hasConflict, true);
            assert.equal(c3.safeCandidates.indexOf('श्रेणी:जीवित लोग'), -1);
        } finally {
            env.cleanup();
        }
    });

    it('B10 unlocks #catsync-start and mutating buttons if autoPreFilter throws an unrecoverable error', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        // Inject 6 consecutive fatal errors (exceeding retry cap) during pre-filter
        for (var i = 0; i < 6; i++) {
            fixtures.transientErrors.push({
                site: 'wdApi',
                code: 'internal_api_error',
                status: 500,
                message: 'Simulated fatal Wikidata error'
            });
        }
        // Also target wikidatawiki specifically so both hiwiki/wd queries fail cleanly
        fixtures.transientErrors = [];
        for (var j = 0; j < 6; j++) {
            fixtures.transientErrors.push({
                site: 'wikidatawiki',
                action: 'wbgetentities',
                code: 'fatal_wd_error',
                status: 500,
                message: 'Fatal Wikidata outage'
            });
        }

        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            await env.loadAndMountApp();
            var $ = env.$;
            $('#catsync-auto-prefilter').prop('checked', true);
            $('#catsync-input').val('भारत');
            $('#catsync-start').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false &&
                    $('#catsync-log').text().indexOf('त्रुटि') !== -1;
            }, 5000);

            assert.equal($('#catsync-start').prop('disabled'), false, '#catsync-start must ALWAYS unlock on autoPreFilter error');
            assert.equal($('#catsync-prefilter-btn').prop('disabled'), false);
            assert.equal($('#catsync-clean').prop('disabled'), false);
            assert.equal($('#catsync-stop').css('display'), 'none');
        } finally {
            env.cleanup();
        }
    });

    it('B11 falls back to document.execCommand("copy") when navigator.clipboard rejects or is unavailable', async function () {
        // Case 1: navigator.clipboard.writeText rejects
        var env1 = harness.createCatSyncEnvironment({ clipboardMode: 'reject' });
        try {
            await env1.loadAndMountApp();
            env1.$('#catsync-input').val('गैरमौजूद पृष्ठ');
            env1.$('#catsync-auto-prefilter').prop('checked', false);
            env1.$('#catsync-start').trigger('click');
            await env1.waitForCondition(function () {
                return env1.$('#catsync-start').prop('disabled') === false && Number(env1.$('#stat-done').text()) === 1;
            });

            env1.$('#catsync-copy-log').trigger('click');
            await env1.waitForCondition(function () {
                return env1.execCommandCalls.length >= 1;
            });
            assert.equal(env1.execCommandCalls[0].command, 'copy');
            assert.ok(env1.clipboardWrites[0].indexOf('\n') !== -1);
        } finally {
            env1.cleanup();
        }

        // Case 2: navigator.clipboard is undefined
        var env2 = harness.createCatSyncEnvironment({ clipboardMode: 'missing' });
        try {
            await env2.loadAndMountApp();
            env2.$('#catsync-export-json').trigger('click');
            env2.$('#catsync-export-copy-btn').trigger('click');
            await env2.waitForCondition(function () {
                return env2.execCommandCalls.length >= 1;
            });
            assert.equal(env2.execCommandCalls[0].command, 'copy');
            assert.ok(env2.clipboardWrites.length >= 1);
        } finally {
            env2.cleanup();
        }
    });

    it('B12 detects editconflict on basetimestamp mismatch without overwriting concurrent edits', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            await env.loadAndMountApp();
            var $ = env.$;
            $('#catsync-input').val('भारत');
            $('#catsync-delay').val('1');
            $('#catsync-start').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none';
            });

            // Simulate concurrent editor modifying भारत while user is reviewing Diff
            env.hiPages['भारत'].timestamp = '2026-11-27T15:59:59Z';
            env.hiPages['भारत'].wikitext = 'अन्य संपादक द्वारा बदला गया पाठ।\n\n[[श्रेणी:भारत]]';

            $('#catsync-review-save').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false &&
                    $('#catsync-log').text().indexOf('त्रुटि') !== -1;
            });

            assert.equal(env.edits.length, 0, 'editconflict must abort save without overwriting concurrent edit');
            assert.ok(env.hiPages['भारत'].wikitext.indexOf('अन्य संपादक द्वारा बदला गया पाठ') !== -1);
        } finally {
            env.cleanup();
        }
    });
});
