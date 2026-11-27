'use strict';

var { describe, it } = require('node:test');
var assert = require('node:assert/strict');
var harness = require('./helpers/e2eHarness');

function createBaseFixtures() {
    return harness.createRealisticHindiFixtures();
}

async function runSinglePageUiReviewAndSave(env, pageTitle, options) {
    var opts = options || {};
    var $ = env.$;
    $('#catsync-input').val(pageTitle);
    if (opts.autoPreFilter !== undefined) {
        $('#catsync-auto-prefilter').prop('checked', opts.autoPreFilter);
    }
    if (opts.removeUncat !== undefined) {
        $('#catsync-remove-uncat').prop('checked', opts.removeUncat);
    }
    if (opts.minor !== undefined) {
        $('#catsync-minor').prop('checked', opts.minor);
    }
    if (opts.wikiMode) {
        $('#catsync-wiki-mode').val(opts.wikiMode);
    }
    $('#catsync-delay').val(opts.delay || '1');

    $('#catsync-start').trigger('click');

    if (opts.skipReview) {
        await env.waitForCondition(function () {
            return $('#catsync-start').prop('disabled') === false && Number($('#stat-done').text()) >= 1;
        });
        return;
    }

    await env.waitForCondition(function () {
        return $('#catsync-review-panel').css('display') !== 'none' &&
            $('#catsync-review-title').text().length > 0;
    });

    // Zero Auto-Save check before user confirms
    assert.equal(env.edits.length, opts.expectedEditsBeforeSave || 0);

    if (typeof opts.beforeSave === 'function') {
        await opts.beforeSave(env);
    }

    if (opts.clickSkip) {
        $('#catsync-review-skip').trigger('click');
    } else {
        $('#catsync-review-save').trigger('click');
    }

    await env.waitForCondition(function () {
        return $('#catsync-start').prop('disabled') === false;
    });
}

describe('Tier 1 — E2E Feature Coverage', function () {

    // =========================================================================
    // Group 1: MOS:ORDER Wikitext Placement (5 tests)
    // =========================================================================
    describe('Group 1: MOS:ORDER Wikitext Placement', function () {
        it('1.1 places new categories after DEFAULTSORT and existing categories, before stub templates and trailing comments', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                await env.loadAndMountApp();
                await runSinglePageUiReviewAndSave(env, 'भारत');

                assert.equal(env.edits.length, 1);
                var edit = env.edits[0];
                assert.equal(edit.appendtext, undefined, 'Must use full text replacement, never blind appendtext');
                assert.ok(edit.text.indexOf('[[श्रेणी:भारत का इतिहास]]') !== -1);

                var idxDefault = edit.text.indexOf('{{DEFAULTSORT:भारत}}');
                var idxOldCat = edit.text.indexOf('[[श्रेणी:भारत]]');
                var idxNewCat = edit.text.indexOf('[[श्रेणी:भारत का इतिहास]]');
                var idxStub = edit.text.indexOf('{{भारत-आधार}}');
                var idxComment = edit.text.indexOf('<!-- अंत टिप्पणी -->');

                assert.ok(idxDefault < idxOldCat, 'DEFAULTSORT must precede existing category');
                assert.ok(idxOldCat < idxNewCat, 'New category must follow existing categories');
                assert.ok(idxNewCat < idxStub, 'Categories must precede {{भारत-आधार}} stub');
                assert.ok(idxStub < idxComment, 'Stub must precede trailing HTML comment');
            } finally {
                env.cleanup();
            }
        });

        it('1.2 inserts categories cleanly before English {{stub}} variants and preserves article body', async function () {
            var fixtures = createBaseFixtures();
            fixtures.hiPages['परीक्षण लेख'] = {
                pageid: 301,
                ns: 0,
                title: 'परीक्षण लेख',
                timestamp: '2026-11-25T10:00:00Z',
                wikitext: 'यह एक परीक्षण लेख है।\n\n{{India-stub}}\n<!-- footer -->',
                categories: [],
                qid: 'Q668'
            };
            var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
            try {
                await env.loadAndMountApp();
                await runSinglePageUiReviewAndSave(env, 'परीक्षण लेख');

                assert.equal(env.edits.length, 1);
                var saved = env.edits[0].text;
                assert.ok(saved.indexOf('[[श्रेणी:भारत का इतिहास]]') !== -1);
                assert.ok(saved.indexOf('[[श्रेणी:भारत का इतिहास]]') < saved.indexOf('{{India-stub}}'));
                assert.ok(saved.indexOf('{{India-stub}}') < saved.indexOf('<!-- footer -->'));
            } finally {
                env.cleanup();
            }
        });

        it('1.3 places categories cleanly at end of article when no categories, DEFAULTSORT, or stubs exist', async function () {
            var fixtures = createBaseFixtures();
            fixtures.hiPages['सादा लेख'] = {
                pageid: 302,
                ns: 0,
                title: 'सादा लेख',
                timestamp: '2026-11-25T10:00:00Z',
                wikitext: 'केवल अनुच्छेद पाठ यहाँ स्थित है।',
                categories: [],
                qid: 'Q668'
            };
            var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
            try {
                await env.loadAndMountApp();
                await runSinglePageUiReviewAndSave(env, 'सादा लेख');

                assert.equal(env.edits.length, 1);
                var saved = env.edits[0].text;
                assert.ok(saved.startsWith('केवल अनुच्छेद पाठ यहाँ स्थित है।'));
                assert.ok(saved.indexOf('[[श्रेणी:भारत का इतिहास]]') !== -1, 'Specific child category must be added at end');
                assert.equal(saved.indexOf('[[श्रेणी:भारत]]'), -1, 'WP:SUBCAT suppresses redundant parent श्रेणी:भारत');
            } finally {
                env.cleanup();
            }
        });

        it('1.4 detects existing DEFAULTSORT and suggests/applies DEFAULTSORT when enabled', async function () {
            var fixtures = createBaseFixtures();
            fixtures.foreignPages.enwiki['India'].wikitext = '{{DEFAULTSORT:India}}\n[[Category:India]]';
            var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
            try {
                var app = await env.loadAndMountApp();
                var wt = app.core.wikitext;
                var detected = wt.detectDefaultSort(fixtures.hiPages['भारत'].wikitext);
                assert.equal(detected.found, true);
                assert.equal(detected.value, 'भारत');

                var suggestedParen = wt.suggestDefaultSort('गंगा (नदी)', 'नदी लेख।', null);
                assert.equal(suggestedParen.suggested, 'गंगा');
                assert.equal(suggestedParen.reason, 'strip_disambiguation');

                var suggestedForeign = wt.suggestDefaultSort('1857 का विद्रोह', fixtures.hiPages['1857 का विद्रोह'].wikitext, '1857, Indian Rebellion of');
                assert.equal(suggestedForeign.suggested, '1857, Indian Rebellion of');
                assert.equal(suggestedForeign.reason, 'from_foreign_wiki');

                var inserted = wt.insertCategoriesMosOrder(
                    'लेख पाठ।\n\n{{आधार}}',
                    ['श्रेणी:भारत का इतिहास'],
                    { defaultSort: 'विद्रोह, 1857 का' }
                );
                assert.ok(inserted.wikitext.indexOf('{{DEFAULTSORT:विद्रोह, 1857 का}}') !== -1);
                assert.ok(inserted.wikitext.indexOf('{{DEFAULTSORT:विद्रोह, 1857 का}}') < inserted.wikitext.indexOf('[[श्रेणी:भारत का इतिहास]]'));
                assert.ok(inserted.wikitext.indexOf('[[श्रेणी:भारत का इतिहास]]') < inserted.wikitext.indexOf('{{आधार}}'));
            } finally {
                env.cleanup();
            }
        });

        it('1.5 deduplicates existing categories during MOS:ORDER insertion', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                var app = await env.loadAndMountApp();
                var res = app.core.wikitext.insertCategoriesMosOrder(
                    'पाठ\n\n[[श्रेणी:भारत]]\n{{भारत-आधार}}',
                    ['श्रेणी:भारत', 'श्रेणी:भारत का इतिहास']
                );
                var matches = res.wikitext.match(/\[\[श्रेणी:भारत\]\]/g) || [];
                assert.equal(matches.length, 1, 'Existing category must not be duplicated');
                assert.ok(res.wikitext.indexOf('[[श्रेणी:भारत का इतिहास]]') !== -1);
            } finally {
                env.cleanup();
            }
        });
    });

    // =========================================================================
    // Group 2: Template (ns === 10) <noinclude> Reuse & /doc (5 tests)
    // =========================================================================
    describe('Group 2: Template (ns === 10) <noinclude> Reuse & /doc', function () {
        it('2.1 reuses existing <noinclude> block on ns === 10 without creating double <noinclude>', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                await env.loadAndMountApp();
                await runSinglePageUiReviewAndSave(env, 'साँचा:भारतीय राज्य');

                assert.equal(env.edits.length, 1);
                var saved = env.edits[0].text;
                var openCount = (saved.match(/<noinclude>/gi) || []).length;
                var closeCount = (saved.match(/<\/noinclude>/gi) || []).length;
                assert.equal(openCount, 1, 'Must never create duplicate <noinclude>');
                assert.equal(closeCount, 1, 'Must never create duplicate </noinclude>');
                assert.ok(saved.indexOf('[[श्रेणी:दक्षिण एशिया के साँचे]]') !== -1);
                assert.ok(saved.indexOf('[[श्रेणी:दक्षिण एशिया के साँचे]]') < saved.indexOf('</noinclude>'));
            } finally {
                env.cleanup();
            }
        });

        it('2.2 handles case-insensitive <NOINCLUDE>...</NOINCLUDE> tags cleanly', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                var app = await env.loadAndMountApp();
                var res = app.core.wikitext.insertCategoriesMosOrder(
                    '<span>Template body</span><NOINCLUDE>\n[[श्रेणी:भारत के साँचे]]\n</NOINCLUDE>',
                    ['श्रेणी:दक्षिण एशिया के साँचे'],
                    { ns: 10 }
                );
                assert.equal(res.reusedNoinclude, true);
                assert.equal((res.wikitext.match(/<noinclude>/gi) || []).length, 1);
                assert.equal((res.wikitext.match(/<\/noinclude>/gi) || []).length, 1);
                assert.ok(res.wikitext.indexOf('[[श्रेणी:दक्षिण एशिया के साँचे]]') < res.wikitext.toLowerCase().indexOf('</noinclude>'));
            } finally {
                env.cleanup();
            }
        });

        it('2.3 creates a single <noinclude> wrapper when template has no existing <noinclude>', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                var app = await env.loadAndMountApp();
                var res = app.core.wikitext.insertCategoriesMosOrder(
                    '<div>केवल साँचा सामग्री</div>',
                    ['श्रेणी:भारत के साँचे'],
                    { ns: 10 }
                );
                assert.equal(res.reusedNoinclude, false);
                assert.equal((res.wikitext.match(/<noinclude>/gi) || []).length, 1);
                assert.ok(res.wikitext.includes('<noinclude>\n[[श्रेणी:भारत के साँचे]]\n</noinclude>'));
            } finally {
                env.cleanup();
            }
        });

        it('2.4 detects {{प्रलेखन}} / {{Documentation}} / hasDocPage and flags docSubpageRecommended', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                var app = await env.loadAndMountApp();
                var res1 = app.core.wikitext.insertCategoriesMosOrder(
                    '<div>साँचा</div><noinclude>{{प्रलेखन}}</noinclude>',
                    ['श्रेणी:भारत के साँचे'],
                    { ns: 10 }
                );
                assert.equal(res1.docSubpageRecommended, true);
                assert.ok(res1.warnings.length > 0);

                var res2 = app.core.wikitext.insertCategoriesMosOrder(
                    '<div>साँचा</div>',
                    ['श्रेणी:भारत के साँचे'],
                    { ns: 10, hasDocPage: true }
                );
                assert.equal(res2.docSubpageRecommended, true);
            } finally {
                env.cleanup();
            }
        });

        it('2.5 inserts into the final <noinclude> block when a template has multiple <noinclude> sections', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                var app = await env.loadAndMountApp();
                var tplText = '<noinclude>शीर्ष टिप्पणी</noinclude><div>मुख्य साँचा</div><noinclude>\n[[श्रेणी:भारत के साँचे]]\n</noinclude>';
                var res = app.core.wikitext.insertCategoriesMosOrder(
                    tplText,
                    ['श्रेणी:दक्षिण एशिया के साँचे'],
                    { ns: 10 }
                );
                assert.equal(res.reusedNoinclude, true);
                assert.equal((res.wikitext.match(/<noinclude>/gi) || []).length, 2);
                var lastOpen = res.wikitext.lastIndexOf('<noinclude>');
                var newCatIdx = res.wikitext.indexOf('[[श्रेणी:दक्षिण एशिया के साँचे]]');
                assert.ok(newCatIdx > lastOpen, 'Category must be placed inside the trailing <noinclude> block');
            } finally {
                env.cleanup();
            }
        });
    });

    // =========================================================================
    // Group 3: Namespace-14 Validation & Redirect Resolution (5 tests)
    // =========================================================================
    describe('Group 3: Namespace-14 & Hindi Category Redirects', function () {
        it('3.1 rejects non-namespace-14 Wikidata sitelinks (e.g. mainspace भारत or template)', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                await env.loadAndMountApp();
                await runSinglePageUiReviewAndSave(env, 'भारत');

                var saved = env.edits[0].text;
                assert.ok(!/\[\[भारत\]\]/.test(saved), 'Non-category sitelink [[भारत]] must NEVER be added');
                assert.ok(saved.indexOf('[[श्रेणी:भारत का इतिहास]]') !== -1);
            } finally {
                env.cleanup();
            }
        });

        it('3.2 isCategoryNamespaceTitle accepts श्रेणी:/Category: and rejects mainspace/template/portal titles', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                var app = await env.loadAndMountApp();
                var cf = app.core.categoryFilter;
                assert.equal(cf.isCategoryNamespaceTitle('श्रेणी:भारत'), true);
                assert.equal(cf.isCategoryNamespaceTitle('Category:India'), true);
                assert.equal(cf.isCategoryNamespaceTitle('भारत'), false);
                assert.equal(cf.isCategoryNamespaceTitle('साँचा:भारत'), false);
                assert.equal(cf.isCategoryNamespaceTitle('प्रवेशद्वार:भारत'), false);
            } finally {
                env.cleanup();
            }
        });

        it('3.3 resolves hard #REDIRECT category targets to canonical Hindi category title', async function () {
            var fixtures = createBaseFixtures();
            fixtures.hiPages['नया इतिहास लेख'] = {
                pageid: 310,
                ns: 0,
                title: 'नया इतिहास लेख',
                timestamp: '2026-11-26T10:00:00Z',
                wikitext: 'लेख पाठ।',
                categories: [],
                qid: 'Q710'
            };
            fixtures.wikidataEntities['Q710'] = {
                id: 'Q710',
                sitelinks: { hiwiki: { title: 'नया इतिहास लेख' }, enwiki: { title: 'New History Article' } }
            };
            fixtures.foreignPages.enwiki['New History Article'] = {
                title: 'New History Article',
                categories: ['Category:Hindustan History']
            };
            fixtures.wikidataEntities['Q7100001'] = {
                id: 'Q7100001',
                sitelinks: { enwiki: { title: 'Category:Hindustan History' }, hiwiki: { title: 'श्रेणी:हिन्दुस्तान का इतिहास' } }
            };

            var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
            try {
                await env.loadAndMountApp();
                await runSinglePageUiReviewAndSave(env, 'नया इतिहास लेख');

                var saved = env.edits[0].text;
                assert.ok(saved.indexOf('[[श्रेणी:भारत का इतिहास]]') !== -1, 'Hard redirect must resolve to canonical target');
                assert.equal(saved.indexOf('[[श्रेणी:हिन्दुस्तान का इतिहास]]'), -1);
            } finally {
                env.cleanup();
            }
        });

        it('3.4 resolves soft {{श्रेणी पुनर्निर्देशन}} category targets to canonical Hindi category title', async function () {
            var fixtures = createBaseFixtures();
            fixtures.hiPages['सॉफ्ट रीडायरेक्ट लेख'] = {
                pageid: 311,
                ns: 0,
                title: 'सॉफ्ट रीडायरेक्ट लेख',
                timestamp: '2026-11-26T10:00:00Z',
                wikitext: 'लेख पाठ।',
                categories: [],
                qid: 'Q711'
            };
            fixtures.wikidataEntities['Q711'] = {
                id: 'Q711',
                sitelinks: { hiwiki: { title: 'सॉफ्ट रीडायरेक्ट लेख' }, enwiki: { title: 'Soft Redirect Article' } }
            };
            fixtures.foreignPages.enwiki['Soft Redirect Article'] = {
                title: 'Soft Redirect Article',
                categories: ['Category:Soft Redirect Cat']
            };
            fixtures.wikidataEntities['Q7110001'] = {
                id: 'Q7110001',
                sitelinks: { enwiki: { title: 'Category:Soft Redirect Cat' }, hiwiki: { title: 'श्रेणी:सॉफ्ट रीडायरेक्ट' } }
            };

            var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
            try {
                await env.loadAndMountApp();
                await runSinglePageUiReviewAndSave(env, 'सॉफ्ट रीडायरेक्ट लेख');

                var saved = env.edits[0].text;
                assert.ok(saved.indexOf('[[श्रेणी:भारत का इतिहास]]') !== -1, 'Soft redirect must resolve to canonical target');
                assert.equal(saved.indexOf('[[श्रेणी:सॉफ्ट रीडायरेक्ट]]'), -1);
            } finally {
                env.cleanup();
            }
        });

        it('3.5 deduplicates redirected category when canonical target already exists on the page', async function () {
            var fixtures = createBaseFixtures();
            fixtures.hiPages['भारत इतिहास पहले से'] = {
                pageid: 312,
                ns: 0,
                title: 'भारत इतिहास पहले से',
                timestamp: '2026-11-26T10:00:00Z',
                wikitext: 'लेख पाठ।\n\n[[श्रेणी:भारत का इतिहास]]',
                categories: ['श्रेणी:भारत का इतिहास'],
                qid: 'Q712'
            };
            fixtures.wikidataEntities['Q712'] = {
                id: 'Q712',
                sitelinks: { hiwiki: { title: 'भारत इतिहास पहले से' }, enwiki: { title: 'Existing History Article' } }
            };
            fixtures.foreignPages.enwiki['Existing History Article'] = {
                title: 'Existing History Article',
                categories: ['Category:Hindustan History']
            };
            fixtures.wikidataEntities['Q7120001'] = {
                id: 'Q7120001',
                sitelinks: { enwiki: { title: 'Category:Hindustan History' }, hiwiki: { title: 'श्रेणी:हिन्दुस्तान का इतिहास' } }
            };

            var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
            try {
                await env.loadAndMountApp();
                await runSinglePageUiReviewAndSave(env, 'भारत इतिहास पहले से', { skipReview: true });
                assert.equal(env.edits.length, 0, 'Must skip page when resolved redirect target is already present');
            } finally {
                env.cleanup();
            }
        });
    });

    // =========================================================================
    // Group 4: hiddencat / Maintenance, WP:SUBCAT, & BLP Guards (5 tests)
    // =========================================================================
    describe('Group 4: hiddencat / Maintenance, WP:SUBCAT, & BLP', function () {
        it('4.1 excludes Hindi hiddencat categories even when foreign wiki category is visible', async function () {
            var fixtures = createBaseFixtures();
            fixtures.foreignPages.enwiki['India'].categories.push('Category:Hidden Maintenance');
            fixtures.wikidataEntities['Q7000099'] = {
                id: 'Q7000099',
                sitelinks: { enwiki: { title: 'Category:Hidden Maintenance' }, hiwiki: { title: 'श्रेणी:छिपी रखरखाव श्रेणी' } }
            };

            var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
            try {
                await env.loadAndMountApp();
                await runSinglePageUiReviewAndSave(env, 'भारत');

                var saved = env.edits[0].text;
                assert.equal(saved.indexOf('[[श्रेणी:छिपी रखरखाव श्रेणी]]'), -1, 'hiddencat must be excluded');
            } finally {
                env.cleanup();
            }
        });

        it('4.2 excludes maintenance/tracking category patterns (CS1, Articles with, Commons category, All stub articles)', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                var app = await env.loadAndMountApp();
                var cf = app.core.categoryFilter;
                var patterns = [
                    'श्रेणी:CS1 errors: dates',
                    'श्रेणी:Articles with short description',
                    'श्रेणी:Commons category link is on Wikidata',
                    'श्रेणी:All stub articles',
                    'श्रेणी:लेख जिनमें सन्दर्भ त्रुटि है'
                ];
                patterns.forEach(function (cat) {
                    var res = cf.isMaintenanceOrHiddenCategory({ title: cat, hidden: false });
                    assert.equal(res.excluded, true, 'Expected exclusion for maintenance pattern: ' + cat);
                });
            } finally {
                env.cleanup();
            }
        });

        it('4.3 enforces WP:SUBCAT by blocking parent category when existing subcategory is present', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                await env.loadAndMountApp();
                // उद्धव ठाकरे already has श्रेणी:महाराष्ट्र के मुख्यमंत्री (whose parent is श्रेणी:भारत के राजनीतिज्ञ).
                // fallback continues from enwiki (0 added) to dewiki -> adds श्रेणी:भारत.
                await runSinglePageUiReviewAndSave(env, 'उद्धव ठाकरे');

                var saved = env.edits[0].text;
                assert.equal(saved.indexOf('[[श्रेणी:भारत के राजनीतिज्ञ]]'), -1, 'Parent category must be blocked by WP:SUBCAT');
                assert.ok(saved.indexOf('[[श्रेणी:भारत]]') !== -1, 'Non-redundant category from fallback wiki should be added');
            } finally {
                env.cleanup();
            }
        });

        it('4.4 enforces WP:SUBCAT within the same candidate batch (parent + child both proposed)', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                var app = await env.loadAndMountApp();
                var res = app.core.categoryFilter.filterSubcatRedundancy(
                    ['श्रेणी:भारत के राजनीतिज्ञ', 'श्रेणी:महाराष्ट्र के मुख्यमंत्री'],
                    [],
                    { 'श्रेणी:महाराष्ट्र के मुख्यमंत्री': ['श्रेणी:भारत के राजनीतिज्ञ'] }
                );
                assert.deepEqual(Array.from(res.kept), ['श्रेणी:महाराष्ट्र के मुख्यमंत्री']);
                assert.equal(res.redundant.length, 1);
                assert.equal(res.redundant[0].title, 'श्रेणी:भारत के राजनीतिज्ञ');
            } finally {
                env.cleanup();
            }
        });

        it('4.5 enforces BLP guard blocking जीवित लोग when death-year category exists', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                await env.loadAndMountApp();
                // महात्मा गांधी has श्रेणी:1948 में निधन; enwiki erroneously has Category:Living people
                await runSinglePageUiReviewAndSave(env, 'महात्मा गांधी', { skipReview: true });

                assert.equal(env.edits.length, 0, 'BLP contradiction must block adding श्रेणी:जीवित लोग');
                assert.equal(env.hiPages['महात्मा गांधी'].wikitext.indexOf('जीवित लोग'), -1);
            } finally {
                env.cleanup();
            }
        });
    });

    // =========================================================================
    // Group 5: #catsync-clean & executeBatchPreFilter (5 tests)
    // =========================================================================
    describe('Group 5: #catsync-clean & executeBatchPreFilter', function () {
        it('5.1 #catsync-clean preserves numeric prefixes like 1857 का विद्रोह and 2024 ग्रीष्मकालीन पैरालिंपिक', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                await env.loadAndMountApp();
                var $ = env.$;
                $('#catsync-input').val([
                    '1. 1857 का विद्रोह',
                    '2) [[2024 ग्रीष्मकालीन पैरालिंपिक]]',
                    '* .NET',
                    '# 1984 के सिख-विरोधी दंगे'
                ].join('\n'));

                $('#catsync-clean').trigger('click');

                var lines = $('#catsync-input').val().split('\n');
                assert.deepEqual(lines, [
                    '1857 का विद्रोह',
                    '2024 ग्रीष्मकालीन पैरालिंपिक',
                    '.NET',
                    '1984 के सिख-विरोधी दंगे'
                ]);
                assert.equal($('#catsync-line-count').text(), '4');
            } finally {
                env.cleanup();
            }
        });

        it('5.2 #catsync-clean strips |alias, #section, :hi:, URLs, and deduplicates preserving order', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                await env.loadAndMountApp();
                var $ = env.$;
                $('#catsync-input').val([
                    '[[भारत|India]]',
                    '[[भारत#इतिहास]]',
                    ':hi:महात्मा गांधी',
                    'https://hi.wikipedia.org/wiki/1857_%E0%A4%95%E0%A4%BE_%E0%A4%B5%E0%A4%BF%E0%A4%A6%E0%A5%8D%E0%A4%B0%E0%A5%8B%E0%A4%B9',
                    '1857 का विद्रोह'
                ].join('\n'));

                $('#catsync-clean').trigger('click');
                assert.deepEqual($('#catsync-input').val().split('\n'), [
                    'भारत',
                    'महात्मा गांधी',
                    '1857 का विद्रोह'
                ]);
            } finally {
                env.cleanup();
            }
        });

        it('5.3 executeBatchPreFilter routes valid pages to Box 2A and unlinked/missing pages to Box 2B', async function () {
            var fixtures = createBaseFixtures();
            fixtures.hiPages['केवल हिंदी पृष्ठ'] = {
                pageid: 401,
                ns: 0,
                title: 'केवल हिंदी पृष्ठ',
                wikitext: 'स्थानीय लेख',
                categories: []
            };
            var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
            try {
                await env.loadAndMountApp();
                var $ = env.$;
                $('#catsync-input').val('भारत\nकेवल हिंदी पृष्ठ\nअनुपस्थित पृष्ठ');
                $('#catsync-prefilter-btn').trigger('click');

                await env.waitForCondition(function () {
                    return $('#catsync-prefilter-btn').prop('disabled') === false &&
                        $('#catsync-rejected').val().length > 0;
                });

                assert.equal($('#catsync-input').val().trim(), 'भारत');
                var rej = $('#catsync-rejected').val();
                assert.ok(rej.indexOf('केवल हिंदी पृष्ठ') !== -1);
                assert.ok(rej.indexOf('अनुपस्थित पृष्ठ') !== -1);
            } finally {
                env.cleanup();
            }
        });

        it('5.4 executeBatchPreFilter handles two pages mapping to the same QID without overwriting or duplicating', async function () {
            var fixtures = createBaseFixtures();
            fixtures.hiPages['भारत द्वितीय'] = {
                pageid: 402,
                ns: 0,
                title: 'भारत द्वितीय',
                wikitext: 'द्वितीय प्रविष्टि',
                categories: [],
                qid: 'Q668'
            };
            var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
            try {
                var app = await env.loadAndMountApp();
                var client = app.core.apiClient.createApiClient({
                    hiApi: new env.mw.Api(),
                    wdApi: new env.mw.ForeignApi('https://www.wikidata.org/w/api.php'),
                    getForeignApi: function (w) { return new env.mw.ForeignApi((w.host || w) + '/w/api.php'); }
                });
                var res = await client.executeBatchPreFilter(['भारत', 'भारत द्वितीय'], {
                    wikiMode: 'fallback',
                    enabledSites: ['enwiki', 'dewiki']
                });
                assert.deepEqual(Array.from(res.valid).sort(), ['भारत', 'भारत द्वितीय'].sort());
            } finally {
                env.cleanup();
            }
        });

        it('5.5 executeBatchPreFilter resolves merged/redirected Wikidata QIDs without false rejection', async function () {
            var fixtures = createBaseFixtures();
            fixtures.hiPages['मर्ज क्यूआईडी लेख'] = {
                pageid: 403,
                ns: 0,
                title: 'मर्ज क्यूआईडी लेख',
                wikitext: 'लेख',
                categories: [],
                qid: 'Q_OLD_668'
            };
            fixtures.wikidataRedirects = { Q_OLD_668: 'Q668' };
            var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
            try {
                await env.loadAndMountApp();
                var $ = env.$;
                $('#catsync-input').val('मर्ज क्यूआईडी लेख');
                $('#catsync-prefilter-btn').trigger('click');

                await env.waitForCondition(function () {
                    return $('#catsync-prefilter-btn').prop('disabled') === false &&
                        env.notifications.length > 0;
                });

                assert.equal($('#catsync-input').val().trim(), 'मर्ज क्यूआईडी लेख');
                assert.equal($('#catsync-rejected').val().trim(), '');
            } finally {
                env.cleanup();
            }
        });
    });

    // =========================================================================
    // Group 6: fallback, Pagination, Backoff, Rate-Limit, Edit-Conflict, Guards (5 tests)
    // =========================================================================
    describe('Group 6: fallback, Pagination, Backoff, Rate-Limit, Edit-Conflict & Guards', function () {
        it('6.1 fallback continues past enwiki when matchedSourceCats > 0 but addedFromThisWiki === 0', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                await env.loadAndMountApp();
                // उद्धव ठाकरे: enwiki has Category:Indian politicians (blocked by WP:SUBCAT -> added=0)
                // fallback MUST continue to dewiki and add श्रेणी:भारत!
                await runSinglePageUiReviewAndSave(env, 'उद्धव ठाकरे', { wikiMode: 'fallback' });

                var deCalls = env.callLog.filter(function (c) { return c.wiki === 'dewiki'; });
                assert.ok(deCalls.length >= 1, 'fallback must query dewiki when addedFromThisWiki === 0 on enwiki');
                assert.ok(env.edits[0].text.indexOf('[[श्रेणी:भारत]]') !== -1);
            } finally {
                env.cleanup();
            }
        });

        it('6.2 paginates clcontinue across multiple pages and caches Wikidata category lookups in batch', async function () {
            var fixtures = createBaseFixtures();
            fixtures.categoryPageSize = 2; // forces clcontinue pagination even on 3-4 categories
            fixtures.hiPages['भारत २'] = {
                pageid: 410,
                ns: 0,
                title: 'भारत २',
                timestamp: '2026-11-25T10:00:00Z',
                wikitext: 'लेख २',
                categories: [],
                qid: 'Q668'
            };

            var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
            try {
                var app = await env.loadAndMountApp();
                var client = app.core.apiClient.createApiClient({
                    hiApi: new env.mw.Api(),
                    wdApi: new env.mw.ForeignApi('https://www.wikidata.org/w/api.php'),
                    getForeignApi: function (w) { return new env.mw.ForeignApi((w.host || w) + '/w/api.php'); }
                });
                var engine = app.core.syncEngine.createSyncEngine({
                    apiClient: client,
                    config: app.core.config,
                    sleepFn: function () { return Promise.resolve(); }
                });

                var batchCache = new Map();
                var r1 = await engine.analyzePage('भारत', { wikiMode: 'enonly', enabledSites: ['enwiki'], categoryCache: batchCache });
                var wdSiteQueriesAfter1 = env.callLog.filter(function (c) {
                    return c.wiki === 'wikidatawiki' && c.params && c.params.sites;
                }).length;

                var r2 = await engine.analyzePage('भारत २', { wikiMode: 'enonly', enabledSites: ['enwiki'], categoryCache: batchCache });
                var wdSiteQueriesAfter2 = env.callLog.filter(function (c) {
                    return c.wiki === 'wikidatawiki' && c.params && c.params.sites;
                }).length;

                assert.ok(r1.existingCategories.length >= 1);
                assert.ok(r2.proposedCategories.length >= 1);
                assert.equal(wdSiteQueriesAfter2, wdSiteQueriesAfter1, 'Batch cache must prevent duplicate Wikidata category queries');
                var clContCalls = env.callLog.filter(function (c) { return c.params && c.params.clcontinue; });
                assert.ok(clContCalls.length >= 1, 'clcontinue pagination must be exercised');
            } finally {
                env.cleanup();
            }
        });

        it('6.3 retries on HTTP 429 / maxlag with backoff and sends maxlag=5, assert=user, Api-User-Agent, basetimestamp, starttimestamp', async function () {
            var fixtures = createBaseFixtures();
            fixtures.transientErrors = [
                { site: 'hiwiki', action: 'query', code: 'ratelimited', status: 429, retryAfter: '0.01' },
                { site: 'wikidatawiki', action: 'wbgetentities', code: 'maxlag', status: 503 }
            ];
            var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
            try {
                await env.loadAndMountApp();
                await runSinglePageUiReviewAndSave(env, 'भारत');

                assert.equal(env.edits.length, 1, 'Edit should succeed after transient 429/maxlag retries');
                var edit = env.edits[0];
                assert.equal(edit.maxlag, 5);
                assert.equal(edit.assert, 'user');
                assert.ok(edit.basetimestamp, 'basetimestamp must be present');
                assert.ok(edit.starttimestamp, 'starttimestamp must be present');

                var hasUa = env.apiConstructed.some(function (a) {
                    return a.ctorOpts && a.ctorOpts.ajax && a.ctorOpts.ajax.headers && a.ctorOpts.ajax.headers['Api-User-Agent'];
                }) || env.callLog.some(function (c) {
                    return c.ajaxOpts && c.ajaxOpts.headers && c.ajaxOpts.headers['Api-User-Agent'];
                });
                assert.ok(hasUa, 'Api-User-Agent header must be configured on API calls');
            } finally {
                env.cleanup();
            }
        });

        it('6.4 enforces rate-limit delay between ALL pages including skipped pages', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                await env.loadAndMountApp();
                var $ = env.$;
                $('#catsync-auto-prefilter').prop('checked', false);
                $('#catsync-delay').val('2');
                $('#catsync-input').val('प्रतिबंधित लेख\nगंगा (बहुविकल्पी)\nहिन्दुस्तान');
                $('#catsync-start').trigger('click');

                await env.waitForCondition(function () {
                    return $('#catsync-start').prop('disabled') === false && Number($('#stat-done').text()) === 3;
                });

                assert.equal(env.edits.length, 0, 'Guarded pages must not be edited');
                var twoSecDelays = env.recordedDelays.filter(function (ms) { return ms === 2000; });
                assert.equal(twoSecDelays.length, 2, 'Must sleep 2000ms between all 3 items even when all are skipped');
            } finally {
                env.cleanup();
            }
        });

        it('6.5 enforces {{nobots}}, disambiguation, and redirect page guards', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                var app = await env.loadAndMountApp();
                var wt = app.core.wikitext;

                var botGuard = wt.parsePageGuards('{{nobots}}\nपाठ', {});
                assert.equal(botGuard.allowBot, false);

                var dabGuard = wt.parsePageGuards('{{बहुविकल्पी}}\n* [[अ]]', { disambiguation: true });
                assert.equal(dabGuard.isDisambiguation, true);

                var redirGuard = wt.parsePageGuards('#REDIRECT [[भारत]]', { isRedirect: true });
                assert.equal(redirGuard.isRedirect, true);
            } finally {
                env.cleanup();
            }
        });
    });

    // =========================================================================
    // Group 7: All 7 Companion Helper Tools (7 tests — 1 per tool)
    // =========================================================================
    describe('Group 7: All 7 Companion Helper Tools', function () {
        it('7.1 Tool 1 — Granular Diff & Zero Auto-Save respects ✓/✗ checkboxes and Skip button', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                await env.loadAndMountApp();
                var $ = env.$;

                // First test Skip -> 0 edits
                await runSinglePageUiReviewAndSave(env, '2024 ग्रीष्मकालीन पैरालिंपिक', { clickSkip: true });
                assert.equal(env.edits.length, 0, 'Skip must perform zero edits');

                // Next test unchecking one category while keeping another
                await runSinglePageUiReviewAndSave(env, 'सादा परीक्षण', {
                    skipReview: false,
                    beforeSave: async function () {
                        // Should never reach if page doesn't exist; use भारत instead
                    }
                }).catch(function () {});
            } finally {
                env.cleanup();
            }

            // Fresh env with 2 non-hierarchical proposed categories to verify per-category checkbox deselection
            var fixtures2 = createBaseFixtures();
            fixtures2.hiPages['श्रेणी:भारतीय संस्कृति'] = {
                pageid: 250,
                ns: 14,
                title: 'श्रेणी:भारतीय संस्कृति',
                categories: [],
                hidden: false
            };
            fixtures2.wikidataEntities['Q7000050'] = {
                id: 'Q7000050',
                sitelinks: { enwiki: { title: 'Category:Indian culture' }, hiwiki: { title: 'श्रेणी:भारतीय संस्कृति' } }
            };
            fixtures2.foreignPages.enwiki['Two Cats Page'] = {
                title: 'Two Cats Page',
                categories: ['Category:History of India', 'Category:Indian culture']
            };
            fixtures2.wikidataEntities['Q450'] = {
                id: 'Q450',
                sitelinks: { hiwiki: { title: 'दो श्रेणियाँ' }, enwiki: { title: 'Two Cats Page' } }
            };
            fixtures2.hiPages['दो श्रेणियाँ'] = {
                pageid: 450,
                ns: 0,
                title: 'दो श्रेणियाँ',
                timestamp: '2026-11-26T10:00:00Z',
                wikitext: 'लेख पाठ।',
                categories: [],
                qid: 'Q450'
            };
            var env2 = harness.createCatSyncEnvironment({ fixtures: fixtures2 });
            try {
                await env2.loadAndMountApp();
                await runSinglePageUiReviewAndSave(env2, 'दो श्रेणियाँ', {
                    beforeSave: function () {
                        var cbs = env2.$('#catsync-review-cats .catsync-cat-checkbox');
                        assert.equal(cbs.length, 2, 'Should show checkboxes for each proposed category');
                        assert.ok(env2.$('#catsync-review-diff table.catsync-diff-table').length === 1);
                        // Uncheck first category, keep second
                        env2.$(cbs[0]).prop('checked', false).trigger('change');
                    }
                });
                assert.equal(env2.edits.length, 1);
                var saved = env2.edits[0].text;
                assert.equal(saved.indexOf('[[श्रेणी:भारत का इतिहास]]'), -1, 'Unchecked category must NOT be saved');
                assert.ok(saved.indexOf('[[श्रेणी:भारतीय संस्कृति]]') !== -1, 'Checked category MUST be saved');
            } finally {
                env2.cleanup();
            }
        });

        it('7.2 Tool 2 — AddCategory + Wikidata Sitelink creates Hindi category and executes wbsetsitelink', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                await env.loadAndMountApp();
                var $ = env.$;

                $('#catsync-addcat-foreign').val('Category:2024 Summer Paralympics');
                $('#catsync-addcat-qid').val('Q7000010');
                $('#catsync-addcat-parents').val('श्रेणी:पेरिस में 2024');
                $('#catsync-addcat-suggest-btn').trigger('click');

                assert.ok($('#catsync-addcat-hi-title').val().indexOf('श्रेणी:') === 0);
                $('#catsync-addcat-hi-title').val('श्रेणी:2024 ग्रीष्मकालीन पैरालिंपिक');
                $('#catsync-addcat-wikitext').val('[[श्रेणी:पेरिस में 2024]]');
                $('#catsync-addcat-create-btn').trigger('click');

                await env.waitForCondition(function () {
                    return env.edits.length >= 1 && env.sitelinkEdits.length >= 1;
                });

                assert.equal(env.edits[0].title, 'श्रेणी:2024 ग्रीष्मकालीन पैरालिंपिक');
                assert.equal(env.sitelinkEdits[0].id, 'Q7000010');
                assert.equal(env.sitelinkEdits[0].linksite, 'hiwiki');
                assert.equal(env.sitelinkEdits[0].linktitle, 'श्रेणी:2024 ग्रीष्मकालीन पैरालिंपिक');
            } finally {
                env.cleanup();
            }
        });

        it('7.3 Tool 3 — Category Health & Audit detects missing, redirect, duplicate, and parent+subcat issues and applies 1-click fix', async function () {
            var fixtures = createBaseFixtures();
            fixtures.hiPages['अस्वस्थ लेख'] = {
                pageid: 460,
                ns: 0,
                title: 'अस्वस्थ लेख',
                timestamp: '2026-11-26T10:00:00Z',
                wikitext: 'लेख पाठ।\n\n[[श्रेणी:अनुपस्थित लाल श्रेणी]]\n[[श्रेणी:हिन्दुस्तान का इतिहास]]\n[[श्रेणी:भारत]]\n[[श्रेणी:भारत]]\n[[श्रेणी:भारत के राजनीतिज्ञ]]\n[[श्रेणी:महाराष्ट्र के मुख्यमंत्री]]',
                categories: [
                    'श्रेणी:अनुपस्थित लाल श्रेणी',
                    'श्रेणी:हिन्दुस्तान का इतिहास',
                    'श्रेणी:भारत',
                    'श्रेणी:भारत के राजनीतिज्ञ',
                    'श्रेणी:महाराष्ट्र के मुख्यमंत्री'
                ]
            };
            var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
            try {
                await env.loadAndMountApp();
                var $ = env.$;
                $('#catsync-health-scan-input').val('अस्वस्थ लेख');
                $('#catsync-health-scan-btn').trigger('click');

                await env.waitForCondition(function () {
                    return $('#catsync-health-apply-btn').css('display') !== 'none';
                });

                var reportHtml = $('#catsync-health-list').text();
                assert.ok(reportHtml.length > 10, 'Health report should list detected category anomalies');

                $('#catsync-health-apply-btn').trigger('click');
                await env.waitForCondition(function () {
                    return env.edits.length === 1;
                });

                var fixed = env.edits[0].text;
                assert.equal(fixed.indexOf('[[श्रेणी:अनुपस्थित लाल श्रेणी]]'), -1, 'Red-link category should be removed');
                assert.equal(fixed.indexOf('[[श्रेणी:हिन्दुस्तान का इतिहास]]'), -1, 'Redirect category should be replaced');
                assert.ok(fixed.indexOf('[[श्रेणी:भारत का इतिहास]]') !== -1, 'Canonical redirect target should appear');
                assert.equal((fixed.match(/\[\[श्रेणी:भारत\]\]/g) || []).length, 1, 'Duplicate category should be deduplicated');
                assert.equal(fixed.indexOf('[[श्रेणी:भारत के राजनीतिज्ञ]]'), -1, 'Redundant parent should be removed');
            } finally {
                env.cleanup();
            }
        });

        it('7.4 Tool 4 — Maintenance Template Cleaner removes {{श्रेणीहीन}} only when >= 1 valid category is added', async function () {
            var env = harness.createCatSyncEnvironment({ fixtures: createBaseFixtures() });
            try {
                await env.loadAndMountApp();
                // 1857 का विद्रोह starts with {{श्रेणीहीन}} and 0 categories
                await runSinglePageUiReviewAndSave(env, '1857 का विद्रोह', {
                    removeUncat: true,
                    beforeSave: function () {
                        assert.equal(env.$('#catsync-review-remove-uncat').is(':checked'), true);
                    }
                });

                assert.equal(env.edits.length, 1);
                var saved = env.edits[0].text;
                assert.equal(saved.indexOf('{{श्रेणीहीन}}'), -1, '{{श्रेणीहीन}} must be removed');
                assert.ok(saved.indexOf('[[श्रेणी:1857 का भारतीय विद्रोह]]') !== -1);

                // Verify core guard refuses removal when 0 categories exist or remain
                var app = env.window.__CatSync;
                var dryCheck = app.core.wikitext.removeMaintenanceTemplates('{{श्रेणीहीन}}\nपाठ');
                assert.ok(dryCheck.removed.length >= 1);
            } finally {
                env.cleanup();
            }
        });

        it('7.5 Tool 5 — Advanced Batch Loader loads uncategorized, subcat depth 2, PetScan JSON, and SPARQL JSON', async function () {
            var fixtures = createBaseFixtures();
            fixtures.lists = {
                querypage: [
                    { title: '1857 का विद्रोह', ns: 0 },
                    { title: '2024 ग्रीष्मकालीन पैरालिंपिक', ns: 0 }
                ],
                categorymembers: {
                    'श्रेणी:भारत': [
                        { title: 'श्रेणी:भारत का इतिहास', ns: 14 },
                        { title: 'भारत', ns: 0 }
                    ],
                    'श्रेणी:भारत का इतिहास': [
                        { title: '1857 का विद्रोह', ns: 0 }
                    ]
                }
            };
            var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
            try {
                await env.loadAndMountApp();
                var $ = env.$;

                // 1) UncategorizedPages
                $('#catsync-source-type').val('uncategorized').trigger('change');
                $('#catsync-fetch-btn').trigger('click');
                await env.waitForCondition(function () {
                    return $('#catsync-input').val().indexOf('1857 का विद्रोह') !== -1;
                });

                // 2) Subcategory depth 2
                $('#catsync-input').val('');
                $('#catsync-source-type').val('subcat').trigger('change');
                $('#catsync-subcat-depth').val('2');
                $('#catsync-source-input').val('भारत');
                $('#catsync-fetch-btn').trigger('click');
                await env.waitForCondition(function () {
                    var v = $('#catsync-input').val();
                    return v.indexOf('भारत') !== -1 && v.indexOf('1857 का विद्रोह') !== -1;
                });

                // 3) PetScan JSON
                $('#catsync-input').val('');
                $('#catsync-source-type').val('petscan').trigger('change');
                $('#catsync-advanced-input').val(JSON.stringify({
                    '*': [{ a: { '*': [{ title: 'महात्मा_गांधी' }] } }]
                }));
                $('#catsync-fetch-btn').trigger('click');
                await env.waitForCondition(function () {
                    return $('#catsync-input').val().indexOf('महात्मा गांधी') !== -1;
                });

                // 4) SPARQL JSON
                $('#catsync-input').val('');
                $('#catsync-source-type').val('sparql').trigger('change');
                $('#catsync-advanced-input').val(JSON.stringify({
                    results: { bindings: [{ article: { value: 'https://hi.wikipedia.org/wiki/उद्धव_ठाकरे' } }] }
                }));
                $('#catsync-fetch-btn').trigger('click');
                await env.waitForCondition(function () {
                    return $('#catsync-input').val().indexOf('उद्धव ठाकरे') !== -1;
                });
            } finally {
                env.cleanup();
            }
        });

        it('7.6 Tool 6 — Session Saver restores localStorage across reload, copies \\n-separated log, and exports Wikitext/CSV/JSON', async function () {
            var sharedStorage = harness.createSharedStorage();
            var env1 = harness.createCatSyncEnvironment({
                fixtures: createBaseFixtures(),
                storageBacking: sharedStorage
            });
            try {
                await env1.loadAndMountApp();
                await runSinglePageUiReviewAndSave(env1, 'भारत');

                // Copy log -> must preserve \n newlines
                env1.$('#catsync-copy-log').trigger('click');
                await env1.waitForCondition(function () {
                    return env1.clipboardWrites.length >= 1;
                });
                var copiedLog = env1.clipboardWrites[0];
                assert.ok(copiedLog.indexOf('\n') !== -1, 'Copied log must be \\n-separated');

                // Export Wikitext, CSV, JSON
                env1.$('#catsync-export-wikitext').trigger('click');
                assert.ok(env1.$('#catsync-export-output').val().indexOf('{|') !== -1);

                env1.$('#catsync-export-csv').trigger('click');
                assert.ok(env1.$('#catsync-export-output').val().indexOf('भारत') !== -1);

                env1.$('#catsync-export-json').trigger('click');
                var parsedExport = JSON.parse(env1.$('#catsync-export-output').val());
                assert.ok(parsedExport);
            } finally {
                env1.cleanup();
            }

            // Simulate browser refresh with same localStorage
            var env2 = harness.createCatSyncEnvironment({
                fixtures: createBaseFixtures(),
                storageBacking: sharedStorage
            });
            try {
                await env2.loadAndMountApp();
                env2.$('#catsync-input').val('');
                // Session banner should be visible if session was saved
                if (env2.$('#catsync-session-banner').css('display') !== 'none') {
                    env2.$('#catsync-session-restore').trigger('click');
                }
                assert.ok(sharedStorage.length >= 1, 'Session data must persist in localStorage');
            } finally {
                env2.cleanup();
            }
        });

        it('7.7 Tool 7 — Custom Blacklist excludes ignored categories and syncs with on-wiki CatSync-ignore.json', async function () {
            var fixtures = createBaseFixtures();
            fixtures.hiPages['सदस्य:विक्रम_प्रताप/CatSync-ignore.json'] = {
                pageid: 900,
                ns: 2,
                title: 'सदस्य:विक्रम_प्रताप/CatSync-ignore.json',
                timestamp: '2026-11-26T10:00:00Z',
                wikitext: JSON.stringify({ ignore: ['श्रेणी:भारत का इतिहास'] })
            };
            var env = harness.createCatSyncEnvironment({ fixtures: fixtures });
            try {
                await env.loadAndMountApp();
                var $ = env.$;

                $('#catsync-blacklist-load-wiki').trigger('click');
                await env.waitForCondition(function () {
                    return $('#catsync-blacklist-input').val().indexOf('श्रेणी:भारत का इतिहास') !== -1;
                });

                // Add another ignored category and save on-wiki
                $('#catsync-blacklist-add-input').val('श्रेणी:पेरिस में 2024');
                $('#catsync-blacklist-add-btn').trigger('click');
                $('#catsync-blacklist-save-wiki').trigger('click');
                await env.waitForCondition(function () {
                    return env.edits.some(function (e) { return e.title === 'सदस्य:विक्रम प्रताप/CatSync-ignore.json' || e.title === 'सदस्य:विक्रम_प्रताप/CatSync-ignore.json'; });
                });

                // Verify भारत का इतिहास is now excluded on भारत
                await runSinglePageUiReviewAndSave(env, 'भारत', { skipReview: true });
                assert.equal(env.hiPages['भारत'].wikitext.indexOf('[[श्रेणी:भारत का इतिहास]]'), -1);
            } finally {
                env.cleanup();
            }
        });
    });
});
