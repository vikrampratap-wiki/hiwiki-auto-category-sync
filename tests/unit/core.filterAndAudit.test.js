'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');

var categoryFilter = require('../../src/core/categoryFilter');
var healthAudit = require('../../src/core/healthAudit');

test('isCategoryNamespaceTitle strictly accepts ns-14 titles and rejects non-category namespaces', function () {
    assert.equal(categoryFilter.isCategoryNamespaceTitle('श्रेणी:भारत'), true);
    assert.equal(categoryFilter.isCategoryNamespaceTitle('Category:India'), true);
    assert.equal(categoryFilter.isCategoryNamespaceTitle('category : History_of_India'), true);

    assert.equal(categoryFilter.isCategoryNamespaceTitle('भारत'), false);
    assert.equal(categoryFilter.isCategoryNamespaceTitle('साँचा:भारत'), false);
    assert.equal(categoryFilter.isCategoryNamespaceTitle('प्रवेशद्वार:भारत'), false);
    assert.equal(categoryFilter.isCategoryNamespaceTitle('श्रेणी:'), false);
    assert.equal(categoryFilter.isCategoryNamespaceTitle(''), false);
});

test('isMaintenanceOrHiddenCategory excludes hiddencat, maintenance patterns, and custom blacklist', function () {
    assert.equal(categoryFilter.isMaintenanceOrHiddenCategory({ title: 'श्रेणी:गुप्त', hidden: true }).excluded, true);
    assert.equal(categoryFilter.isMaintenanceOrHiddenCategory({ title: 'श्रेणी:CS1 errors: dates', hidden: false }).excluded, true);
    assert.equal(categoryFilter.isMaintenanceOrHiddenCategory({ title: 'श्रेणी:Articles with short description', hidden: false }).excluded, true);
    assert.equal(categoryFilter.isMaintenanceOrHiddenCategory({ title: 'श्रेणी:Commons category link is on Wikidata', hidden: false }).excluded, true);
    assert.equal(categoryFilter.isMaintenanceOrHiddenCategory({ title: 'श्रेणी:All stub articles', hidden: false }).excluded, true);
    assert.equal(categoryFilter.isMaintenanceOrHiddenCategory({ title: 'श्रेणी:लेख जिनमें सन्दर्भ त्रुटि है', hidden: false }).excluded, true);

    // Custom blacklist matching both with and without prefix
    assert.equal(categoryFilter.isMaintenanceOrHiddenCategory({ title: 'श्रेणी:अवांछित श्रेणी' }, ['अवांछित श्रेणी']).excluded, true);
    assert.equal(categoryFilter.isMaintenanceOrHiddenCategory({ title: 'श्रेणी:अवांछित श्रेणी' }, ['श्रेणी:अवांछित श्रेणी']).excluded, true);

    // Valid content category passes
    assert.equal(categoryFilter.isMaintenanceOrHiddenCategory({ title: 'श्रेणी:भारत के राज्य', hidden: false }, ['अवांछित श्रेणी']).excluded, false);
});

test('filterSubcatRedundancy blocks parent categories across multi-hop and cyclic parentMaps', function () {
    var parentMap = {
        'श्रेणी:महाराष्ट्र के मुख्यमंत्री': ['श्रेणी:भारत के राजनीतिज्ञ'],
        'श्रेणी:भारत के राजनीतिज्ञ': ['श्रेणी:भारत के लोग'],
        // Cycle in parentMap must not cause infinite loop
        'श्रेणी:भारत के लोग': ['श्रेणी:लोग', 'श्रेणी:भारत के राजनीतिज्ञ']
    };

    var res = categoryFilter.filterSubcatRedundancy(
        ['श्रेणी:भारत के राजनीतिज्ञ', 'श्रेणी:भारत के लोग', 'श्रेणी:भारतीय राष्ट्रीय कांग्रेस के राजनीतिज्ञ'],
        ['श्रेणी:महाराष्ट्र के मुख्यमंत्री'],
        parentMap
    );

    assert.deepEqual(res.kept, ['श्रेणी:भारतीय राष्ट्रीय कांग्रेस के राजनीतिज्ञ']);
    assert.equal(res.redundant.length, 2);
    assert.equal(res.redundant[0].coveredBy, 'श्रेणी:महाराष्ट्र के मुख्यमंत्री');
});

test('checkBlpConflict blocks living people with death categories and vice-versa', function () {
    var res1 = categoryFilter.checkBlpConflict(['श्रेणी:जीवित लोग', 'श्रेणी:भारतीय नेता'], ['श्रेणी:1948 में निधन']);
    assert.equal(res1.hasConflict, true);
    assert.deepEqual(res1.safeCandidates, ['श्रेणी:भारतीय नेता']);
    assert.equal(res1.blocked[0].title, 'श्रेणी:जीवित लोग');

    var res2 = categoryFilter.checkBlpConflict(['श्रेणी:2024 में निधन'], ['श्रेणी:जीवित लोग']);
    assert.equal(res2.hasConflict, true);
    assert.equal(res2.blocked[0].title, 'श्रेणी:2024 में निधन');

    var res3 = categoryFilter.checkBlpConflict(['श्रेणी:जीवित लोग', 'श्रेणी:2020 में निधन'], []);
    assert.equal(res3.hasConflict, true);
    assert.deepEqual(res3.safeCandidates, ['श्रेणी:2020 में निधन']);
});

test('filterCandidateCategories resolves category redirects, enforces ns-14, and filters policy violations', function () {
    var metaMap = {
        'श्रेणी:हिन्दुस्तान का इतिहास': {
            title: 'श्रेणी:हिन्दुस्तान का इतिहास',
            canonicalTitle: 'श्रेणी:हिन्दुस्तान का इतिहास',
            ns: 14,
            missing: false,
            redirectTarget: 'श्रेणी:भारत का इतिहास',
            hidden: false
        },
        'श्रेणी:भारत का इतिहास': {
            title: 'श्रेणी:भारत का इतिहास',
            canonicalTitle: 'श्रेणी:भारत का इतिहास',
            ns: 14,
            missing: false,
            redirectTarget: null,
            hidden: false
        },
        'श्रेणी:छिपी श्रेणी': {
            title: 'श्रेणी:छिपी श्रेणी',
            ns: 14,
            missing: false,
            hidden: true
        },
        'श्रेणी:लाल कड़ी': {
            title: 'श्रेणी:लाल कड़ी',
            ns: 14,
            missing: true,
            hidden: false
        }
    };

    var res = categoryFilter.filterCandidateCategories({
        candidateTitles: [
            'भारत', // non-ns14 trap
            'Category:हिन्दुस्तान का इतिहास', // redirects -> भारत का इतिहास
            'श्रेणी:छिपी श्रेणी', // hiddencat
            'श्रेणी:लाल कड़ी', // missing
            'श्रेणी:भारत के राजनीतिज्ञ' // redundant parent
        ],
        existingCats: ['श्रेणी:महाराष्ट्र के मुख्यमंत्री'],
        categoryMetaMap: metaMap,
        parentMap: {
            'श्रेणी:महाराष्ट्र के मुख्यमंत्री': ['श्रेणी:भारत के राजनीतिज्ञ']
        },
        pageTitle: 'उद्धव ठाकरे'
    });

    assert.deepEqual(res.accepted, ['श्रेणी:भारत का इतिहास']);
    assert.equal(res.rejected.length, 4);
    assert.deepEqual(
        res.rejected.map(function (r) { return r.code; }).sort(),
        ['hiddencat', 'missing_category', 'not_ns14', 'redundant_parent']
    );
});

test('suggestHindiCategory generates Hindi title and boilerplate wikitext', function () {
    var s1 = categoryFilter.suggestHindiCategory('Category:1948 deaths', ['श्रेणी:1948', 'निधन']);
    assert.equal(s1.suggestedTitle, 'श्रेणी:1948 में निधन');
    assert.equal(s1.boilerplateWikitext, '[[श्रेणी:1948]]\n[[श्रेणी:निधन]]');

    var s2 = categoryFilter.suggestHindiCategory('Category:People from Jaipur', []);
    assert.equal(s2.suggestedTitle, 'श्रेणी:Jaipur के लोग');
});

test('auditPageCategories detects missing, redirected, duplicate, redundant_parent, and blp_conflict issues and generates 1-click fix', function () {
    var wt = [
        'लेख सामग्री।',
        '[[श्रेणी:हिन्दुस्तान का इतिहास]]',
        '[[श्रेणी:अनुपस्थित श्रेणी]]',
        '[[श्रेणी:भारत के राजनीतिज्ञ]]',
        '[[श्रेणी:महाराष्ट्र के मुख्यमंत्री]]',
        '[[श्रेणी:महाराष्ट्र के मुख्यमंत्री]]',
        '[[श्रेणी:जीवित लोग]]',
        '[[श्रेणी:2020 में निधन]]'
    ].join('\n');

    var audit = healthAudit.auditPageCategories({
        wikitext: wt,
        categoryMetaMap: {
            'श्रेणी:हिन्दुस्तान का इतिहास': { title: 'श्रेणी:हिन्दुस्तान का इतिहास', ns: 14, missing: false, redirectTarget: 'श्रेणी:भारत का इतिहास' },
            'श्रेणी:अनुपस्थित श्रेणी': { title: 'श्रेणी:अनुपस्थित श्रेणी', ns: 14, missing: true }
        },
        parentMap: {
            'श्रेणी:महाराष्ट्र के मुख्यमंत्री': ['श्रेणी:भारत के राजनीतिज्ञ']
        }
    });

    var types = audit.issues.map(function (i) { return i.type; });
    assert.ok(types.includes('redirect'));
    assert.ok(types.includes('missing'));
    assert.ok(types.includes('duplicate'));
    assert.ok(types.includes('redundant_parent'));
    assert.ok(types.includes('blp_conflict'));
    assert.equal(audit.fixableCount, 4);

    assert.ok(audit.proposedWikitext.includes('[[श्रेणी:भारत का इतिहास]]'));
    assert.ok(!audit.proposedWikitext.includes('[[श्रेणी:हिन्दुस्तान का इतिहास]]'));
    assert.ok(!audit.proposedWikitext.includes('[[श्रेणी:अनुपस्थित श्रेणी]]'));
    assert.ok(!audit.proposedWikitext.includes('[[श्रेणी:भारत के राजनीतिज्ञ]]'));
    assert.equal((audit.proposedWikitext.match(/\[\[श्रेणी:महाराष्ट्र के मुख्यमंत्री\]\]/g) || []).length, 1);
});
