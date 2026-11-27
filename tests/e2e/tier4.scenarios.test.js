'use strict';

var { describe, it } = require('node:test');
var assert = require('node:assert/strict');
var harness = require('./helpers/e2eHarness');

describe('Tier 4 — Realistic End-to-End Hindi Wikipedia User Workflows', function () {
    it('Scenario 1: Portlet navigation (ns 0 & ns 100) + ?targetpage= + list clean + review + {{श्रेणीहीन}} removal', async function () {
        // Part A: Visiting mainspace article (ns: 0) registers t-catsync and t-catsync-current
        var articleEnv = harness.createCatSyncEnvironment({
            url: 'https://hi.wikipedia.org/wiki/1857_%E0%A4%95%E0%A4%BE_%E0%A4%B5%E0%A4%BF%E0%A4%A6%E0%A5%8D%E0%A4%B0%E0%A5%8B%E0%A4%B9',
            fixtures: Object.assign(harness.createRealisticHindiFixtures(), {
                configValues: {
                    wgNamespaceNumber: 0,
                    wgPageName: '1857_का_विद्रोह',
                    wgTitle: '1857 का विद्रोह',
                    wgCanonicalSpecialPageName: null
                }
            })
        });
        try {
            await articleEnv.loadAndMountApp();
            assert.ok(articleEnv.document.querySelector('#t-catsync'), 't-catsync portlet must appear');
            var curLink = articleEnv.document.querySelector('#t-catsync-current a');
            assert.ok(curLink, 't-catsync-current portlet must appear on ns=0');
            assert.ok(curLink.getAttribute('href').indexOf('targetpage=') !== -1);
            assert.equal(articleEnv.document.querySelector('#catsync-root'), null, 'Full UI must not mount outside Special:BlankPage/CatSync');
        } finally {
            articleEnv.cleanup();
        }

        // Part B: Visiting Portal (ns: 100) also registers t-catsync-current
        var portalEnv = harness.createCatSyncEnvironment({
            url: 'https://hi.wikipedia.org/wiki/प्रवेशद्वार:भारत',
            fixtures: Object.assign(harness.createRealisticHindiFixtures(), {
                configValues: {
                    wgNamespaceNumber: 100,
                    wgPageName: 'प्रवेशद्वार:भारत',
                    wgTitle: 'भारत',
                    wgCanonicalSpecialPageName: null
                }
            })
        });
        try {
            await portalEnv.loadAndMountApp();
            assert.ok(portalEnv.document.querySelector('#t-catsync-current'), 't-catsync-current must appear on Portal ns=100');
        } finally {
            portalEnv.cleanup();
        }

        // Part C: Opening Special:BlankPage/CatSync?targetpage=1857 का विद्रोह -> full user workflow
        var catSyncEnv = harness.createCatSyncEnvironment({
            url: 'https://hi.wikipedia.org/wiki/Special:BlankPage/CatSync?targetpage=' + encodeURIComponent('1857 का विद्रोह')
        });
        try {
            await catSyncEnv.loadAndMountApp();
            var $ = catSyncEnv.$;

            assert.equal($('#catsync-input').val().trim(), '1857 का विद्रोह');

            // User appends a noisy numbered line for 2024 ग्रीष्मकालीन पैरालिंपिक and cleans
            $('#catsync-input').val($('#catsync-input').val() + '\n2. [[2024 ग्रीष्मकालीन पैरालिंपिक|पैरालिंपिक]]');
            $('#catsync-clean').trigger('click');
            assert.deepEqual($('#catsync-input').val().split('\n'), [
                '1857 का विद्रोह',
                '2024 ग्रीष्मकालीन पैरालिंपिक'
            ]);

            $('#catsync-remove-uncat').prop('checked', true);
            $('#catsync-delay').val('1');
            $('#catsync-start').trigger('click');

            // Review page 1: 1857 का विद्रोह -> verify {{श्रेणीहीन}} removal + MOS:ORDER
            await catSyncEnv.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none' &&
                    $('#catsync-review-title').text().indexOf('1857') !== -1;
            });
            assert.equal(catSyncEnv.edits.length, 0, 'Zero Auto-Save must hold before confirmation');
            $('#catsync-review-save').trigger('click');

            // Review page 2: 2024 ग्रीष्मकालीन पैरालिंपिक
            await catSyncEnv.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none' &&
                    $('#catsync-review-title').text().indexOf('2024') !== -1;
            });
            $('#catsync-review-save').trigger('click');

            await catSyncEnv.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false && Number($('#stat-done').text()) === 2;
            });

            assert.equal(catSyncEnv.edits.length, 2);
            var revoltText = catSyncEnv.hiPages['1857 का विद्रोह'].wikitext;
            assert.equal(revoltText.indexOf('{{श्रेणीहीन}}'), -1);
            assert.ok(revoltText.indexOf('[[श्रेणी:1857 का भारतीय विद्रोह]]') < revoltText.indexOf('{{इतिहास-आधार}}'));
        } finally {
            catSyncEnv.cleanup();
        }
    });

    it('Scenario 2: Biographies (महात्मा गांधी & उद्धव ठाकरे) enforce BLP + WP:SUBCAT + fallback across wikis', async function () {
        var env = harness.createCatSyncEnvironment();
        try {
            await env.loadAndMountApp();
            var $ = env.$;

            $('#catsync-wiki-mode').val('fallback');
            $('#catsync-input').val('महात्मा गांधी\nउद्धव ठाकरे');
            $('#catsync-delay').val('1');
            $('#catsync-start').trigger('click');

            // महात्मा गांधी is skipped automatically because only Living people (BLP-blocked) was matched;
            // उद्धव ठाकरे opens review panel with श्रेणी:भारत from dewiki fallback!
            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none' &&
                    $('#catsync-review-title').text().indexOf('उद्धव ठाकरे') !== -1;
            });

            assert.equal($('#catsync-review-cats').text().indexOf('श्रेणी:भारत के राजनीतिज्ञ'), -1, 'WP:SUBCAT blocks parent');
            assert.ok($('#catsync-review-cats').text().indexOf('श्रेणी:भारत') !== -1, 'dewiki fallback category proposed');
            $('#catsync-review-save').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false && Number($('#stat-done').text()) === 2;
            });

            assert.equal(env.edits.length, 1);
            assert.equal(env.hiPages['महात्मा गांधी'].wikitext.indexOf('जीवित लोग'), -1);
            assert.ok(env.hiPages['उद्धव ठाकरे'].wikitext.indexOf('[[श्रेणी:भारत]]') !== -1);
        } finally {
            env.cleanup();
        }
    });

    it('Scenario 3: Template maintenance & Health Audit (red-link + redirect + duplicate + <noinclude> reuse + /doc)', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        fixtures.hiPages['साँचा:प्रलेखन परीक्षण'] = {
            pageid: 710,
            ns: 10,
            title: 'साँचा:प्रलेखन परीक्षण',
            timestamp: '2026-11-26T10:00:00Z',
            wikitext: '<div>साँचा</div><noinclude>\n{{प्रलेखन}}\n[[श्रेणी:हिन्दुस्तान का इतिहास]]\n[[श्रेणी:भारत के साँचे]]\n[[श्रेणी:भारत के साँचे]]\n[[श्रेणी:गायब लाल श्रेणी]]\n</noinclude>',
            categories: ['श्रेणी:हिन्दुस्तान का इतिहास', 'श्रेणी:भारत के साँचे', 'श्रेणी:गायब लाल श्रेणी'],
            qid: 'Q999001'
        };

        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            await env.loadAndMountApp();
            var $ = env.$;

            // Step 1: Run Tool 3 Health Audit scan & 1-click fix
            $('#catsync-health-scan-input').val('साँचा:प्रलेखन परीक्षण');
            $('#catsync-health-scan-btn').trigger('click');
            await env.waitForCondition(function () {
                return $('#catsync-health-apply-btn').css('display') !== 'none';
            });
            $('#catsync-health-apply-btn').trigger('click');
            await env.waitForCondition(function () {
                return env.edits.length === 1;
            });

            // Step 2: Run sync on same template -> reuses <noinclude> and warns about /doc
            $('#catsync-input').val('साँचा:प्रलेखन परीक्षण');
            $('#catsync-delay').val('1');
            $('#catsync-start').trigger('click');
            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none';
            });
            assert.ok($('#catsync-review-warnings').text().length > 0);
            $('#catsync-review-save').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false;
            });

            var finalText = env.hiPages['साँचा:प्रलेखन परीक्षण'].wikitext;
            assert.equal((finalText.match(/<noinclude>/gi) || []).length, 1);
            assert.equal(finalText.indexOf('[[श्रेणी:गायब लाल श्रेणी]]'), -1);
            assert.equal(finalText.indexOf('[[श्रेणी:हिन्दुस्तान का इतिहास]]'), -1);
            assert.ok(finalText.indexOf('[[श्रेणी:भारत का इतिहास]]') !== -1);
            assert.ok(finalText.indexOf('[[श्रेणी:दक्षिण एशिया के साँचे]]') !== -1);
        } finally {
            env.cleanup();
        }
    });

    it('Scenario 4: UncategorizedPages loader -> Missing category creation (AddCategory + wbsetsitelink) -> Log copy & CSV/Wikitext export', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        fixtures.lists = {
            querypage: [
                { title: '2024 ग्रीष्मकालीन पैरालिंपिक', ns: 0 }
            ]
        };

        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            await env.loadAndMountApp();
            var $ = env.$;

            // Load from Special:UncategorizedPages
            $('#catsync-source-type').val('uncategorized').trigger('change');
            $('#catsync-fetch-btn').trigger('click');
            await env.waitForCondition(function () {
                return $('#catsync-input').val().indexOf('2024 ग्रीष्मकालीन पैरालिंपिक') !== -1;
            });

            // Run sync & save available category
            $('#catsync-delay').val('1');
            $('#catsync-start').trigger('click');
            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none';
            });
            $('#catsync-review-save').trigger('click');
            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false;
            });

            // Missing category Category:2024 Summer Paralympics should appear in Tool 2 list
            assert.ok($('#catsync-addcat-list').text().indexOf('Category:2024 Summer Paralympics') !== -1);
            var pickBtn = $('#catsync-addcat-list button').first();
            if (pickBtn.length) {
                pickBtn.trigger('click');
            } else {
                $('#catsync-addcat-foreign').val('Category:2024 Summer Paralympics');
            }
            $('#catsync-addcat-qid').val('Q7000010');
            $('#catsync-addcat-hi-title').val('श्रेणी:2024 ग्रीष्मकालीन पैरालिंपिक');
            $('#catsync-addcat-wikitext').val('[[श्रेणी:पेरिस में 2024]]');
            $('#catsync-addcat-create-btn').trigger('click');

            await env.waitForCondition(function () {
                return env.sitelinkEdits.length === 1;
            });

            // Copy log and export CSV + Wikitext
            $('#catsync-copy-log').trigger('click');
            await env.waitForCondition(function () {
                return env.clipboardWrites.length >= 1;
            });
            assert.ok(env.clipboardWrites[0].indexOf('\n') !== -1);

            $('#catsync-export-csv').trigger('click');
            assert.ok($('#catsync-export-output').val().indexOf('2024 ग्रीष्मकालीन पैरालिंपिक') !== -1);
            $('#catsync-export-wikitext').trigger('click');
            assert.ok($('#catsync-export-output').val().indexOf('{|') !== -1);
        } finally {
            env.cleanup();
        }
    });

    it('Scenario 5: Multi-wiki Indic sync (bnwiki + mrwiki) + Custom Blacklist (CatSync-ignore.json) + Dry-Run mode', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        fixtures.hiPages['सदस्य:विक्रम_प्रताप/CatSync-ignore.json'] = {
            pageid: 902,
            ns: 2,
            title: 'सदस्य:विक्रम_प्रताप/CatSync-ignore.json',
            timestamp: '2026-11-26T10:00:00Z',
            wikitext: JSON.stringify({ ignore: ['श्रेणी:भारत का इतिहास'] })
        };
        fixtures.hiPages['बांग्ला-हिंदी संगम'] = {
            pageid: 720,
            ns: 0,
            title: 'बांग्ला-हिंदी संगम',
            timestamp: '2026-11-26T10:00:00Z',
            wikitext: 'सांस्कृतिक लेख।',
            categories: [],
            qid: 'Q720'
        };
        fixtures.wikidataEntities['Q720'] = {
            id: 'Q720',
            sitelinks: {
                hiwiki: { title: 'बांग्ला-हिंदी संगम' },
                bnwiki: { title: 'ভারত' }
            }
        };
        fixtures.wikidataEntities['Q7000001'].sitelinks.bnwiki = { title: 'বিষয়শ্রেণী:ভারত' };
        fixtures.foreignPages.bnwiki['ভারত'].categories.push('বিষয়শ্রেণী:ভারত');

        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            await env.loadAndMountApp();
            var $ = env.$;

            $('#catsync-blacklist-load-wiki').trigger('click');
            await env.waitForCondition(function () {
                return $('#catsync-blacklist-input').val().indexOf('श्रेणी:भारत का इतिहास') !== -1;
            });

            $('.catsync-wiki-checkbox[value="bnwiki"]').prop('checked', true);
            $('#catsync-wiki-mode').val('combined');
            $('#catsync-dryrun').prop('checked', true);
            $('#catsync-input').val('बांग्ला-हिंदी संगम');
            $('#catsync-delay').val('1');
            $('#catsync-start').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false && Number($('#stat-done').text()) === 1;
            });

            assert.equal(env.edits.length, 0, 'Dry-run mode must never perform live wiki edits');
            var logText = $('#catsync-log').text();
            assert.ok(logText.indexOf('श्रेणी:भारत') !== -1, 'Dry-run should log valid Indic wiki category');
            assert.equal(logText.indexOf('श्रेणी:भारत का इतिहास'), -1, 'Blacklisted category must remain excluded');
        } finally {
            env.cleanup();
        }
    });

    it('Scenario 6: Mid-batch #catsync-stop aborts inter-page sleep cleanly and localStorage restores remaining queue on reload', async function () {
        var sharedStorage = harness.createSharedStorage();
        var env1 = harness.createCatSyncEnvironment({
            manualTimers: true,
            storageBacking: sharedStorage
        });
        try {
            await env1.loadAndMountApp();
            var $ = env1.$;

            $('#catsync-auto-prefilter').prop('checked', false);
            $('#catsync-auto-trim').prop('checked', true);
            $('#catsync-delay').val('10');
            $('#catsync-input').val('भारत\n1857 का विद्रोह\n2024 ग्रीष्मकालीन पैरालिंपिक');
            $('#catsync-start').trigger('click');

            // Confirm page 1 (भारत)
            await env1.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none';
            });
            $('#catsync-review-save').trigger('click');

            // Wait until the 10-second inter-page timer is armed, then click Stop!
            await env1.waitForCondition(function () {
                return env1.pendingTimers.length === 1;
            });
            $('#catsync-stop').trigger('click');

            await env1.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false;
            });

            assert.equal(env1.edits.length, 1, 'Only page 1 should have been edited before stop');
            assert.equal($('#stat-done').text(), '1');
        } finally {
            env1.cleanup();
        }

        // Reload in fresh JSDOM instance and restore session
        var env2 = harness.createCatSyncEnvironment({ storageBacking: sharedStorage });
        try {
            await env2.loadAndMountApp();
            var $2 = env2.$;
            await env2.waitForCondition(function () {
                return $2('#catsync-session-banner').css('display') !== 'none';
            });
            $2('#catsync-session-restore').trigger('click');

            var restoredQueue = $2('#catsync-input').val();
            assert.equal(restoredQueue.indexOf('भारत\n'), -1, 'Completed page should have been auto-trimmed');
            assert.ok(restoredQueue.indexOf('1857 का विद्रोह') !== -1);
            assert.ok(restoredQueue.indexOf('2024 ग्रीष्मकालीन पैरालिंपिक') !== -1);
        } finally {
            env2.cleanup();
        }
    });

    it('Scenario 7: User recovers cleanly after autoPreFilter API failure and retries without reloading page', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        for (var i = 0; i < 5; i++) {
            fixtures.transientErrors.push({
                site: 'hiwiki',
                action: 'query',
                code: 'service_unavailable',
                status: 503,
                message: 'Temporary API outage'
            });
        }

        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            await env.loadAndMountApp();
            var $ = env.$;

            $('#catsync-auto-prefilter').prop('checked', true);
            $('#catsync-input').val('भारत');
            $('#catsync-delay').val('1');
            $('#catsync-start').trigger('click');

            // First attempt fails during autoPreFilter -> UI must unlock cleanly
            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false &&
                    $('#catsync-log').text().indexOf('त्रुटि') !== -1;
            }, 5000);

            assert.equal($('#catsync-start').prop('disabled'), false);

            // Transient fault queue is now drained -> user clicks Start again without reloading!
            $('#catsync-start').trigger('click');
            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none';
            });
            $('#catsync-review-save').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false && env.edits.length === 1;
            });

            assert.equal(env.edits.length, 1, 'Retry after autoPreFilter failure must succeed cleanly');
        } finally {
            env.cleanup();
        }
    });
});
