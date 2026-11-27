'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');

var wikitext = require('../../src/core/wikitext');

test('cleanPageList preserves digit-starting titles and strips list bullets, aliases, anchors, URLs', function () {
    var raw = [
        '1. 1857 का विद्रोह',
        '2) 2024 ग्रीष्मकालीन पैरालिंपिक',
        '* [[भारत|India]]',
        '# [[दिल्ली#इतिहास]]',
        '- :hi:कोलकाता',
        'hi:मुम्बई',
        'https://hi.wikipedia.org/wiki/%E0%A4%AA%E0%A5%81%E0%A4%A3%E0%A5%87#भूगोल',
        '1984 के सिख-विरोधी दंगे',
        '.NET',
        'कम्प्यूटर (प्रकार = डिजिटल)',
        '1857 का विद्रोह',
        ''
    ].join('\n');

    var cleaned = wikitext.cleanPageList(raw);
    assert.deepEqual(cleaned, [
        '1857 का विद्रोह',
        '2024 ग्रीष्मकालीन पैरालिंपिक',
        'भारत',
        'दिल्ली',
        'कोलकाता',
        'मुम्बई',
        'पुणे',
        '1984 के सिख-विरोधी दंगे',
        '.NET',
        'कम्प्यूटर (प्रकार = डिजिटल)'
    ]);
});

test('insertCategoriesMosOrder places categories after DEFAULTSORT & existing cats and before stubs & trailing comments', function () {
    var input = [
        'भारत एक देश है।',
        '[[श्रेणी:भारत के बारे में]] <!-- inline? wait no colon -->',
        'यह पाठ [[:श्रेणी:उदाहरण लिंक]] का उल्लेख करता है।',
        '',
        '{{DEFAULTSORT:भारत}}',
        '[[श्रेणी:दक्षिण एशिया]]',
        '',
        '{{भारत-आधार}}',
        '<!-- अंतिम टिप्पणी -->'
    ].join('\n');

    var res = wikitext.insertCategoriesMosOrder(input, ['श्रेणी:भारत', 'श्रेणी:दक्षिण एशिया', 'Category:भारत का इतिहास'], {
        ns: 0
    });

    assert.deepEqual(res.added, ['श्रेणी:भारत', 'श्रेणी:भारत का इतिहास']);
    assert.equal(res.reusedNoinclude, false);

    var idxDefaultSort = res.wikitext.indexOf('{{DEFAULTSORT:भारत}}');
    var idxExistingCat = res.wikitext.indexOf('[[श्रेणी:दक्षिण एशिया]]');
    var idxNewCat = res.wikitext.indexOf('[[श्रेणी:भारत]]');
    var idxStub = res.wikitext.indexOf('{{भारत-आधार}}');
    var idxComment = res.wikitext.indexOf('<!-- अंतिम टिप्पणी -->');

    assert.ok(idxDefaultSort < idxExistingCat);
    assert.ok(idxExistingCat < idxNewCat);
    assert.ok(idxNewCat < idxStub);
    assert.ok(idxStub < idxComment);
});

test('insertCategoriesMosOrder inserts before stub and comment when no existing categories exist', function () {
    var input = 'लेख का मुख्य भाग।\n\n{{इतिहास-आधार}}\n<!-- trailing comment -->';
    var res = wikitext.insertCategoriesMosOrder(input, ['श्रेणी:1857 का भारतीय विद्रोह'], {
        ns: 0,
        defaultSort: '1857 का विद्रोह'
    });

    var idxBody = res.wikitext.indexOf('लेख का मुख्य भाग।');
    var idxDs = res.wikitext.indexOf('{{DEFAULTSORT:1857 का विद्रोह}}');
    var idxCat = res.wikitext.indexOf('[[श्रेणी:1857 का भारतीय विद्रोह]]');
    var idxStub = res.wikitext.indexOf('{{इतिहास-आधार}}');
    var idxComment = res.wikitext.indexOf('<!-- trailing comment -->');

    assert.ok(idxBody < idxDs);
    assert.ok(idxDs < idxCat);
    assert.ok(idxCat < idxStub);
    assert.ok(idxStub < idxComment);
});

test('insertCategoriesMosOrder reuses existing <noinclude> on templates (ns === 10) and flags /doc', function () {
    var tplWithNoinclude = '<div>साँचा</div><noinclude>\n{{प्रलेखन}}\n[[श्रेणी:भारत के साँचे]]\n</noinclude>';
    var res = wikitext.insertCategoriesMosOrder(tplWithNoinclude, ['श्रेणी:दक्षिण एशिया के साँचे'], { ns: 10 });

    assert.equal(res.reusedNoinclude, true);
    assert.equal(res.docSubpageRecommended, true);
    assert.equal(res.warnings.length, 1);
    assert.equal((res.wikitext.match(/<noinclude>/gi) || []).length, 1);
    assert.equal((res.wikitext.match(/<\/noinclude>/gi) || []).length, 1);
    assert.ok(res.wikitext.indexOf('[[श्रेणी:दक्षिण एशिया के साँचे]]') < res.wikitext.indexOf('</noinclude>'));

    var tplWithoutNoinclude = '<div>सरल साँचा</div>';
    var res2 = wikitext.insertCategoriesMosOrder(tplWithoutNoinclude, ['श्रेणी:नए साँचे'], { ns: 10 });
    assert.equal(res2.reusedNoinclude, false);
    assert.equal((res2.wikitext.match(/<noinclude>/gi) || []).length, 1);
    assert.ok(res2.wikitext.includes('<noinclude>\n[[श्रेणी:नए साँचे]]\n</noinclude>'));
});

test('extractExistingCategories ignores inline [[:श्रेणी:...]] and comments', function () {
    var wt = 'देखें [[:श्रेणी:अंग्रेज़ी]] और <!-- [[श्रेणी:टिप्पणी में]] -->\n[[श्रेणी:असली श्रेणी|कुंजी]]';
    var cats = wikitext.extractExistingCategories(wt);
    assert.equal(cats.length, 1);
    assert.equal(cats[0].title, 'श्रेणी:असली श्रेणी');
    assert.equal(cats[0].sortKey, 'कुंजी');
});

test('detectDefaultSort and suggestDefaultSort handle existing, foreign, and parenthetical titles', function () {
    var withDs = 'सामग्री\n{{DEFAULTSORT:गांधी, महात्मा}}';
    assert.deepEqual(wikitext.detectDefaultSort(withDs).value, 'गांधी, महात्मा');
    assert.equal(wikitext.suggestDefaultSort('महात्मा गांधी', withDs, 'Gandhi, Mahatma').suggested, null);

    var withoutDs = 'सामग्री';
    var fromForeign = wikitext.suggestDefaultSort('जवाहरलाल नेहरू', withoutDs, 'नेहरू, जवाहरलाल');
    assert.equal(fromForeign.suggested, 'नेहरू, जवाहरलाल');

    var fromParen = wikitext.suggestDefaultSort('अशोक (सम्राट)', withoutDs, null);
    assert.equal(fromParen.suggested, 'अशोक');
});

test('parsePageGuards enforces {{nobots}}, {{bots|deny=...}}, redirects, and disambiguation', function () {
    assert.equal(wikitext.parsePageGuards('{{nobots}}\nपाठ').allowBot, false);
    assert.equal(wikitext.parsePageGuards('{{bots|deny=all}}\nपाठ').allowBot, false);
    assert.equal(wikitext.parsePageGuards('{{bots|deny=AutoCategorySync,OtherBot}}\nपाठ').allowBot, false);
    assert.equal(wikitext.parsePageGuards('{{bots|allow=OnlyOtherBot}}\nपाठ').allowBot, false);
    assert.equal(wikitext.parsePageGuards('{{bots|allow=AutoCategorySync}}\nपाठ').allowBot, true);
    // Commented {{nobots}} must not block
    assert.equal(wikitext.parsePageGuards('<!-- {{nobots}} -->\nपाठ').allowBot, true);

    assert.equal(wikitext.parsePageGuards('#पुनर्निर्देशन [[भारत]]').isRedirect, true);
    assert.equal(wikitext.parsePageGuards('{{बहुविकल्पी}}\n* [[क]]').isDisambiguation, true);
});

test('removeMaintenanceTemplates and applyHealthFixes safely clean wikitext', function () {
    var wt = '{{श्रेणीहीन}}\n{{Uncategorized|date=Nov 2026}}\nलेख पाठ।\n\n[[श्रेणी:पुरानी श्रेणी]]\n[[श्रेणी:वैध श्रेणी]]\n[[श्रेणी:वैध श्रेणी]]\n[[श्रेणी:लाल कड़ी]]';
    var remRes = wikitext.removeMaintenanceTemplates(wt);
    assert.ok(remRes.removed.indexOf('श्रेणीहीन') !== -1);
    assert.ok(!remRes.wikitext.includes('{{श्रेणीहीन}}'));
    assert.ok(!remRes.wikitext.includes('{{Uncategorized'));

    var fixRes = wikitext.applyHealthFixes(remRes.wikitext, {
        replaceRedirects: [{ from: 'श्रेणी:पुरानी श्रेणी', to: 'श्रेणी:नयी श्रेणी' }],
        removeDuplicates: true,
        removeCategories: ['श्रेणी:लाल कड़ी']
    });
    assert.ok(fixRes.wikitext.includes('[[श्रेणी:नयी श्रेणी]]'));
    assert.ok(!fixRes.wikitext.includes('[[श्रेणी:पुरानी श्रेणी]]'));
    assert.ok(!fixRes.wikitext.includes('[[श्रेणी:लाल कड़ी]]'));
    assert.equal((fixRes.wikitext.match(/\[\[श्रेणी:वैध श्रेणी\]\]/g) || []).length, 1);
});

test('buildEditSummary uses proper Hindi grammar, [[:श्रेणी:...]] links, script page link, DEFAULTSORT, and truncates <= 500 chars cleanly', function () {
    var singleSummary = wikitext.buildEditSummary(
        ['श्रेणी:1857 का भारतीय विद्रोह'],
        ['अंग्रेज़ी'],
        { removedTemplates: ['श्रेणीहीन'], defaultSort: '१८५७ का विद्रोह' }
    );
    assert.equal(
        singleSummary,
        'अंग्रेज़ी विकिपीडिया से 1 श्रेणी जोड़ी गई: [[:श्रेणी:1857 का भारतीय विद्रोह]]; DEFAULTSORT जोड़ा (१८५७ का विद्रोह); साँचा {{श्रेणीहीन}} हटाया ([[सदस्य:विक्रम प्रताप/AutoWikiLinker.js|स्वचालित श्रेणी योजक]])'
    );

    var noCatSummary = wikitext.buildEditSummary([], [], {
        defaultSort: 'भारत',
        healthFixes: ['fix1']
    });
    assert.equal(
        noCatSummary,
        'DEFAULTSORT जोड़ा (भारत); श्रेणी स्वास्थ्य सुधार (1) ([[सदस्य:विक्रम प्रताप/AutoWikiLinker.js|स्वचालित श्रेणी योजक]])'
    );

    var cats = [];
    for (var i = 1; i <= 25; i++) {
        cats.push('श्रेणी:बहुत लंबा भारतीय श्रेणी नाम क्रमांक ' + i);
    }
    var summary = wikitext.buildEditSummary(cats, ['अंग्रेज़ी', 'जर्मन']);
    assert.ok(summary.startsWith('अंग्रेज़ी व जर्मन विकिपीडिया से 25 श्रेणियाँ जोड़ी गईं: [[:'));
    assert.ok(summary.length <= 500, 'Summary length ' + summary.length + ' exceeded 500');
    // Ensure balanced [[ and ]]
    var openCount = (summary.match(/\[\[/g) || []).length;
    var closeCount = (summary.match(/\]\]/g) || []).length;
    assert.equal(openCount, closeCount);
    assert.match(summary, /\.\.\. आदि \(\+\d+ अन्य\) \(\[\[सदस्य:विक्रम प्रताप\/AutoWikiLinker\.js\|स्वचालित श्रेणी योजक\]\]\)$/);
});

test('computeLineDiff produces accurate line-by-line equal/add/remove entries', function () {
    var oldWt = 'पंक्ति 1\nपंक्ति 2\n{{आधार}}';
    var newWt = 'पंक्ति 1\nपंक्ति 2\n[[श्रेणी:भारत]]\n{{आधार}}';
    var diff = wikitext.computeLineDiff(oldWt, newWt);
    var added = diff.filter(function (d) { return d.type === 'add'; });
    assert.equal(added.length, 1);
    assert.equal(added[0].text, '[[श्रेणी:भारत]]');
    assert.equal(added[0].newLineNumber, 3);
    assert.equal(added[0].oldLineNumber, null);
});

test('all src/core/*.js modules have zero DOM/jQuery globals and adhere to @catsync bundler markers', function () {
    var coreDir = path.join(__dirname, '..', '..', 'src', 'core');
    var files = fs.readdirSync(coreDir).filter(function (f) { return f.endsWith('.js'); });
    assert.equal(files.length, 9);

    files.forEach(function (file) {
        var content = fs.readFileSync(path.join(coreDir, file), 'utf8');
        assert.ok(!/\b(window|document|jQuery|\$\()\b/.test(content), file + ' must not reference DOM/jQuery');
        assert.ok(content.includes('/* @catsync-exports-start */') && content.includes('/* @catsync-exports-end */'), file + ' missing export markers');
    });
});
