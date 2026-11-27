'use strict';

var { describe, it } = require('node:test');
var assert = require('node:assert/strict');
var harness = require('./helpers/e2eHarness');

describe('Tier 3 — Cross-Feature Combinations', function () {
    it('C1 combines fallback + WP:SUBCAT + BLP: skips blocked enwiki categories and falls through to dewiki', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        fixtures.hiPages['संयुक्त नीति परीक्षण'] = {
            pageid: 501,
            ns: 0,
            title: 'संयुक्त नीति परीक्षण',
            timestamp: '2026-11-26T10:00:00Z',
            wikitext: 'दिवंगत राजनेता जीवनी।\n\n[[श्रेणी:1948 में निधन]]\n[[श्रेणी:महाराष्ट्र के मुख्यमंत्री]]\n\n{{जीवनी-आधार}}',
            categories: ['श्रेणी:1948 में निधन', 'श्रेणी:महाराष्ट्र के मुख्यमंत्री'],
            qid: 'Q501'
        };
        fixtures.wikidataEntities['Q501'] = {
            id: 'Q501',
            sitelinks: {
                hiwiki: { title: 'संयुक्त नीति परीक्षण' },
                enwiki: { title: 'Combined Policy Subject' },
                dewiki: { title: 'Combined Policy Subject DE' }
            }
        };
        fixtures.foreignPages.enwiki['Combined Policy Subject'] = {
            title: 'Combined Policy Subject',
            // Living people blocked by BLP; Indian politicians blocked by WP:SUBCAT -> addedFromThisWiki = 0
            categories: ['Category:Living people', 'Category:Indian politicians']
        };
        fixtures.foreignPages.dewiki['Combined Policy Subject DE'] = {
            title: 'Combined Policy Subject DE',
            categories: ['Kategorie:Indien']
        };

        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            await env.loadAndMountApp();
            var $ = env.$;
            $('#catsync-wiki-mode').val('fallback');
            $('#catsync-input').val('संयुक्त नीति परीक्षण');
            $('#catsync-delay').val('1');
            $('#catsync-start').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none';
            });

            var warningsText = $('#catsync-review-warnings').text();
            assert.ok(warningsText.length > 0, 'BLP / SUBCAT warnings should surface in review panel');
            $('#catsync-review-save').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false;
            });

            assert.equal(env.edits.length, 1);
            var saved = env.edits[0].text;
            assert.equal(saved.indexOf('[[श्रेणी:जीवित लोग]]'), -1, 'BLP must block जीवित लोग');
            assert.equal(saved.indexOf('[[श्रेणी:भारत के राजनीतिज्ञ]]'), -1, 'WP:SUBCAT must block parent');
            assert.ok(saved.indexOf('[[श्रेणी:भारत]]') !== -1, 'fallback must proceed to dewiki and add श्रेणी:भारत');
            assert.ok(saved.indexOf('[[श्रेणी:भारत]]') < saved.indexOf('{{जीवनी-आधार}}'), 'MOS:ORDER must hold');
        } finally {
            env.cleanup();
        }
    });

    it('C2 combines template <noinclude> reuse + {{श्रेणीहीन}} removal + Health Audit redirect fix + /doc warning', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        fixtures.hiPages['साँचा:संयुक्त साँचा'] = {
            pageid: 502,
            ns: 10,
            title: 'साँचा:संयुक्त साँचा',
            timestamp: '2026-11-26T10:00:00Z',
            wikitext: '<div>साँचा सामग्री</div><noinclude>\n{{प्रलेखन}}\n{{श्रेणीहीन}}\n[[श्रेणी:हिन्दुस्तान का इतिहास]]\n</noinclude>',
            categories: ['श्रेणी:हिन्दुस्तान का इतिहास'],
            qid: 'Q999001'
        };

        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            await env.loadAndMountApp();
            var $ = env.$;
            $('#catsync-input').val('साँचा:संयुक्त साँचा');
            $('#catsync-remove-uncat').prop('checked', true);
            $('#catsync-delay').val('1');
            $('#catsync-start').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none';
            });

            assert.ok($('#catsync-review-warnings').text().indexOf('doc') !== -1 || $('#catsync-review-warnings').text().indexOf('प्रलेखन') !== -1);
            $('#catsync-review-remove-uncat').prop('checked', true).trigger('change');
            $('#catsync-review-apply-health').prop('checked', true).trigger('change');
            $('#catsync-review-save').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false;
            });

            assert.equal(env.edits.length, 1);
            var saved = env.edits[0].text;
            assert.equal((saved.match(/<noinclude>/gi) || []).length, 1, 'Must reuse single <noinclude>');
            assert.equal(saved.indexOf('{{श्रेणीहीन}}'), -1, '{{श्रेणीहीन}} must be removed');
            assert.equal(saved.indexOf('[[श्रेणी:हिन्दुस्तान का इतिहास]]'), -1, 'Redirected category must be replaced');
            assert.ok(saved.indexOf('[[श्रेणी:भारत का इतिहास]]') !== -1, 'Canonical redirect target must appear');
            assert.ok(saved.indexOf('[[श्रेणी:दक्षिण एशिया के साँचे]]') !== -1, 'Synced template category must appear');
        } finally {
            env.cleanup();
        }
    });

    it('C3 combines executeBatchPreFilter + merged Wikidata QID + localStorage session restore across reload', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        fixtures.hiPages['मर्ज लेख'] = {
            pageid: 503,
            ns: 0,
            title: 'मर्ज लेख',
            timestamp: '2026-11-26T10:00:00Z',
            wikitext: 'लेख।',
            categories: [],
            qid: 'Q_MERGED_1'
        };
        fixtures.hiPages['बिना कड़ी लेख'] = {
            pageid: 504,
            ns: 0,
            title: 'बिना कड़ी लेख',
            timestamp: '2026-11-26T10:00:00Z',
            wikitext: 'केवल हिंदी।',
            categories: []
        };
        fixtures.wikidataRedirects = { Q_MERGED_1: 'Q191529' };

        var sharedStorage = harness.createSharedStorage();
        var env1 = harness.createCatSyncEnvironment({
            fixtures: fixtures,
            storageBacking: sharedStorage
        });
        try {
            await env1.loadAndMountApp();
            var $ = env1.$;
            $('#catsync-input').val('मर्ज लेख\nबिना कड़ी लेख');
            $('#catsync-prefilter-btn').trigger('click');

            await env1.waitForCondition(function () {
                return $('#catsync-prefilter-btn').prop('disabled') === false &&
                    $('#catsync-rejected').val().indexOf('बिना कड़ी लेख') !== -1;
            });

            assert.equal($('#catsync-input').val().trim(), 'मर्ज लेख');
        } finally {
            env1.cleanup();
        }

        // Simulate browser refresh with shared localStorage
        var env2 = harness.createCatSyncEnvironment({
            fixtures: fixtures,
            storageBacking: sharedStorage
        });
        try {
            await env2.loadAndMountApp();
            var $2 = env2.$;
            await env2.waitForCondition(function () {
                return $2('#catsync-session-banner').css('display') !== 'none';
            });
            $2('#catsync-session-restore').trigger('click');

            assert.equal($2('#catsync-input').val().trim(), 'मर्ज लेख');
            assert.ok($2('#catsync-rejected').val().indexOf('बिना कड़ी लेख') !== -1);
        } finally {
            env2.cleanup();
        }
    });

    it('C4 runs full PetScan/SPARQL -> clean -> prefilter -> granular diff -> save -> Wikitext/CSV/JSON export pipeline', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        var env = harness.createCatSyncEnvironment({
            fixtures: fixtures,
            fetchRoutes: {
                'petscan.wmcloud.org': {
                    json: {
                        '*': [{
                            a: {
                                '*': [
                                    { title: '1857_का_विद्रोह', n: 0 },
                                    { title: '2024_ग्रीष्मकालीन_पैरालिंपिक', n: 0 }
                                ]
                            }
                        }]
                    }
                }
            }
        });

        try {
            await env.loadAndMountApp();
            var $ = env.$;

            // Step 1: PetScan URL load
            $('#catsync-source-type').val('petscan').trigger('change');
            $('#catsync-source-input').val('https://petscan.wmcloud.org/?psid=99999&format=json');
            $('#catsync-fetch-btn').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-input').val().indexOf('1857 का विद्रोह') !== -1;
            });

            // Step 2: Add noisy alias line & clean
            $('#catsync-input').val($('#catsync-input').val() + '\n1. [[भारत|India]]');
            $('#catsync-clean').trigger('click');
            assert.ok($('#catsync-input').val().indexOf('1857 का विद्रोह') !== -1);
            assert.ok($('#catsync-input').val().indexOf('भारत') !== -1);

            // Step 3: Pre-filter
            $('#catsync-prefilter-btn').trigger('click');
            await env.waitForCondition(function () {
                return $('#catsync-prefilter-btn').prop('disabled') === false &&
                    env.notifications.length >= 2;
            });

            // Step 4: Run batch with minor=true and review each item
            $('#catsync-minor').prop('checked', true);
            $('#catsync-auto-prefilter').prop('checked', false);
            $('#catsync-delay').val('1');
            $('#catsync-start').trigger('click');

            // Review page 1 (1857 का विद्रोह) -> Save
            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none';
            });
            $('#catsync-review-save').trigger('click');

            // Review page 2 (2024 ग्रीष्मकालीन पैरालिंपिक) -> Save
            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none' &&
                    $('#catsync-review-title').text().indexOf('2024') !== -1;
            });
            $('#catsync-review-save').trigger('click');

            // Review page 3 (भारत) -> Skip
            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none' &&
                    $('#catsync-review-title').text().indexOf('भारत') !== -1;
            });
            $('#catsync-review-skip').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false && Number($('#stat-done').text()) === 3;
            });

            assert.equal(env.edits.length, 2);
            assert.equal(env.edits[0].minor, true);

            // Step 5: Export Wikitext, CSV, JSON
            $('#catsync-export-wikitext').trigger('click');
            var wtOut = $('#catsync-export-output').val();
            assert.ok(wtOut.indexOf('{|') !== -1 && wtOut.indexOf('1857 का विद्रोह') !== -1);

            $('#catsync-export-csv').trigger('click');
            var csvOut = $('#catsync-export-output').val();
            assert.ok(csvOut.indexOf('2024 ग्रीष्मकालीन पैरालिंपिक') !== -1);

            $('#catsync-export-json').trigger('click');
            var jsonOut = JSON.parse($('#catsync-export-output').val());
            assert.ok(jsonOut.results && jsonOut.results.length === 3);
        } finally {
            env.cleanup();
        }
    });

    it('C5 combines custom blacklist + on-wiki JSON + AddCategory + wbsetsitelink -> re-sync', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        fixtures.hiPages['सदस्य:विक्रम_प्रताप/CatSync-ignore.json'] = {
            pageid: 901,
            ns: 2,
            title: 'सदस्य:विक्रम_प्रताप/CatSync-ignore.json',
            timestamp: '2026-11-26T10:00:00Z',
            wikitext: JSON.stringify({ ignore: ['श्रेणी:पेरिस में 2024'] })
        };

        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            await env.loadAndMountApp();
            var $ = env.$;

            // 1. Load ignore list from wiki (blocks श्रेणी:पेरिस में 2024)
            $('#catsync-blacklist-load-wiki').trigger('click');
            await env.waitForCondition(function () {
                return $('#catsync-blacklist-input').val().indexOf('श्रेणी:पेरिस में 2024') !== -1;
            });

            // 2. Create missing Hindi category for Category:2024 Summer Paralympics (Q7000010) via Tool 2
            $('#catsync-addcat-foreign').val('Category:2024 Summer Paralympics');
            $('#catsync-addcat-qid').val('Q7000010');
            $('#catsync-addcat-hi-title').val('श्रेणी:2024 ग्रीष्मकालीन पैरालिंपिक');
            $('#catsync-addcat-wikitext').val('[[श्रेणी:पेरिस में 2024]]');
            $('#catsync-addcat-create-btn').trigger('click');

            await env.waitForCondition(function () {
                return env.edits.length === 1 && env.sitelinkEdits.length === 1;
            });

            // 3. Now sync 2024 ग्रीष्मकालीन पैरालिंपिक:
            // - श्रेणी:पेरिस में 2024 must be excluded by custom blacklist
            // - श्रेणी:2024 ग्रीष्मकालीन पैरालिंपिक (newly created & linked!) must be proposed & added!
            $('#catsync-input').val('2024 ग्रीष्मकालीन पैरालिंपिक');
            $('#catsync-delay').val('1');
            $('#catsync-start').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none';
            });

            var reviewText = $('#catsync-review-cats').text();
            assert.equal(reviewText.indexOf('श्रेणी:पेरिस में 2024'), -1, 'Blacklisted category must be excluded');
            assert.ok(reviewText.indexOf('श्रेणी:2024 ग्रीष्मकालीन पैरालिंपिक') !== -1, 'Newly created & linked category must be proposed');

            $('#catsync-review-save').trigger('click');
            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false;
            });

            assert.ok(env.hiPages['2024 ग्रीष्मकालीन पैरालिंपिक'].wikitext.indexOf('[[श्रेणी:2024 ग्रीष्मकालीन पैरालिंपिक]]') !== -1);
        } finally {
            env.cleanup();
        }
    });

    it('C6 combines extended Indic wikis (bnwiki/mrwiki) + batch Wikidata cache + clcontinue + rate-limit delay', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        fixtures.categoryPageSize = 1;
        fixtures.hiPages['मराठी विषय'] = {
            pageid: 510,
            ns: 0,
            title: 'मराठी विषय',
            timestamp: '2026-11-26T10:00:00Z',
            wikitext: 'मराठी संबंधित लेख।',
            categories: [],
            qid: 'Q510'
        };
        fixtures.wikidataEntities['Q510'] = {
            id: 'Q510',
            sitelinks: {
                hiwiki: { title: 'मराठी विषय' },
                mrwiki: { title: 'महाराष्ट्र' }
            }
        };
        fixtures.foreignPages.mrwiki = {
            'महाराष्ट्र': {
                title: 'महाराष्ट्र',
                categories: ['वर्ग:भारत', 'वर्ग:भारताचे राजकारणी']
            }
        };
        fixtures.wikidataEntities['Q7000001'].sitelinks.mrwiki = { title: 'वर्ग:भारत' };
        fixtures.wikidataEntities['Q7000008'].sitelinks.mrwiki = { title: 'वर्ग:भारताचे राजकारणी' };

        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            await env.loadAndMountApp();
            var $ = env.$;

            // Enable bnwiki and mrwiki in #catsync-wiki-selector
            $('.catsync-wiki-checkbox[value="bnwiki"]').prop('checked', true);
            $('.catsync-wiki-checkbox[value="mrwiki"]').prop('checked', true);
            $('#catsync-wiki-mode').val('combined');
            $('#catsync-delay').val('1');
            $('#catsync-input').val('मराठी विषय\nप्रतिबंधित लेख');
            $('#catsync-start').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none';
            });
            $('#catsync-review-save').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false && Number($('#stat-done').text()) === 2;
            });

            var saved = env.hiPages['मराठी विषय'].wikitext;
            assert.ok(saved.indexOf('[[श्रेणी:भारत]]') !== -1);
            assert.ok(saved.indexOf('[[श्रेणी:भारत के राजनीतिज्ञ]]') !== -1);
            assert.ok(env.recordedDelays.some(function (d) { return d === 1000; }), 'Rate-limit delay must fire between pages');
        } finally {
            env.cleanup();
        }
    });

    it('C7 combines DEFAULTSORT suggestion + MOS:ORDER + stub/comment placement + 500-char summary truncation', async function () {
        var fixtures = harness.createRealisticHindiFixtures();
        var catNames = [];
        for (var i = 1; i <= 18; i++) {
            var hiC = 'श्रेणी:दीर्घ श्रेणी नाम परीक्षण विषय क्रमांक ' + i;
            var enC = 'Category:Long Test Topic ' + i;
            catNames.push(enC);
            fixtures.hiPages[hiC] = {
                pageid: 6000 + i,
                ns: 14,
                title: hiC,
                categories: [],
                hidden: false
            };
            fixtures.wikidataEntities['Q8000' + i] = {
                id: 'Q8000' + i,
                sitelinks: { enwiki: { title: enC }, hiwiki: { title: hiC } }
            };
        }
        fixtures.hiPages['दीर्घ लेख परीक्षण'] = {
            pageid: 520,
            ns: 0,
            title: 'दीर्घ लेख परीक्षण',
            timestamp: '2026-11-26T10:00:00Z',
            wikitext: 'लेख का मुख्य पाठ।\n\n{{भारत-आधार}}\n<!-- अंतिम टिप्पणी -->',
            categories: [],
            qid: 'Q520'
        };
        fixtures.wikidataEntities['Q520'] = {
            id: 'Q520',
            sitelinks: { hiwiki: { title: 'दीर्घ लेख परीक्षण' }, enwiki: { title: 'Long Article Test' } }
        };
        fixtures.foreignPages.enwiki['Long Article Test'] = {
            title: 'Long Article Test',
            categories: catNames
        };

        var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
        try {
            await env.loadAndMountApp();
            var $ = env.$;
            $('#catsync-defaultsort-auto').prop('checked', true);
            $('#catsync-input').val('दीर्घ लेख परीक्षण');
            $('#catsync-delay').val('1');
            $('#catsync-start').trigger('click');

            await env.waitForCondition(function () {
                return $('#catsync-review-panel').css('display') !== 'none';
            });

            // Enable DEFAULTSORT if checkbox exists and verify summary truncation
            var dsCb = $('#catsync-review-apply-defaultsort');
            if (!dsCb.prop('disabled')) {
                dsCb.prop('checked', true).trigger('change');
            }
            var summaryPreview = $('#catsync-review-summary').text();
            assert.ok(summaryPreview.length <= 500, 'Preview summary must be <= 500 chars');

            $('#catsync-review-save').trigger('click');
            await env.waitForCondition(function () {
                return $('#catsync-start').prop('disabled') === false;
            });

            assert.equal(env.edits.length, 1);
            assert.ok(env.edits[0].summary.length <= 500);
            assert.ok(env.edits[0].summary.indexOf('[[सदस्य:विक्रम प्रताप/AutoWikiLinker.js|स्वचालित श्रेणी योजक]]') !== -1);
            var saved = env.edits[0].text;
            assert.ok(saved.indexOf('[[श्रेणी:दीर्घ श्रेणी नाम परीक्षण विषय क्रमांक 1]]') < saved.indexOf('{{भारत-आधार}}'));
            assert.ok(saved.indexOf('{{भारत-आधार}}') < saved.indexOf('<!-- अंतिम टिप्पणी -->'));
        } finally {
            env.cleanup();
        }
    });
});
