'use strict';

/* @catsync-imports-start */
var config = require('./config');
var wikitextMod = require('./wikitext');
var categoryFilter = require('./categoryFilter');
/* @catsync-imports-end */

function lookupCatMeta(categoryMetaMap, normTitle) {
    if (!categoryMetaMap) {
        return null;
    }
    if (Object.prototype.hasOwnProperty.call(categoryMetaMap, normTitle)) {
        return categoryMetaMap[normTitle];
    }
    var keys = Object.keys(categoryMetaMap);
    for (var i = 0; i < keys.length; i++) {
        if (categoryFilter.normalizeCategoryTitle(keys[i]) === normTitle) {
            return categoryMetaMap[keys[i]];
        }
    }
    return null;
}

function auditPageCategories(input) {
    var opts = input || {};
    var text = typeof opts.wikitext === 'string' ? opts.wikitext : '';
    var categoryMetaMap = opts.categoryMetaMap || {};
    var parentMap = opts.parentMap || {};

    var extracted = wikitextMod.extractExistingCategories(text);
    var issues = [];

    var counts = Object.create(null);
    var uniqueCats = [];
    for (var i = 0; i < extracted.length; i++) {
        var norm = categoryFilter.normalizeCategoryTitle(extracted[i].title);
        if (!norm) {
            continue;
        }
        if (!Object.prototype.hasOwnProperty.call(counts, norm)) {
            counts[norm] = 0;
            uniqueCats.push(norm);
        }
        counts[norm]++;
    }

    var replaceRedirects = [];
    var removeCategories = [];
    var hasDuplicates = false;

    // 1. Check duplicates, missing (red-link), redirects
    for (var u = 0; u < uniqueCats.length; u++) {
        var cat = uniqueCats[u];
        if (counts[cat] > 1) {
            hasDuplicates = true;
            issues.push({
                type: 'duplicate',
                category: cat,
                message: 'डुप्लीकेट श्रेणी (' + counts[cat] + ' बार प्रयुक्त): ' + cat,
                autoFixable: true
            });
        }

        var meta = lookupCatMeta(categoryMetaMap, cat);
        if (meta) {
            if (meta.missing === true) {
                issues.push({
                    type: 'missing',
                    category: cat,
                    message: 'अनुपस्थित लाल-कड़ी श्रेणी: ' + cat,
                    autoFixable: true
                });
                removeCategories.push(cat);
            } else if (meta.redirectTarget) {
                var targetNorm = categoryFilter.normalizeCategoryTitle(meta.redirectTarget);
                if (targetNorm && targetNorm !== cat) {
                    issues.push({
                        type: 'redirect',
                        category: cat,
                        target: targetNorm,
                        message: 'पुनर्निर्देशित श्रेणी: ' + cat + ' -> ' + targetNorm,
                        autoFixable: true
                    });
                    replaceRedirects.push({ from: cat, to: targetNorm });
                }
            }
        }
    }

    // 2. Check parent + subcat redundancy among active non-missing categories
    var activeUnique = uniqueCats.filter(function (c) {
        return removeCategories.indexOf(c) === -1;
    });
    var subcatCheck = categoryFilter.filterSubcatRedundancy(activeUnique, [], parentMap);
    for (var r = 0; r < subcatCheck.redundant.length; r++) {
        var red = subcatCheck.redundant[r];
        issues.push({
            type: 'redundant_parent',
            category: red.title,
            coveredBy: red.coveredBy,
            message: 'मूल+उपश्रेणी दोहराव: ' + red.title + ' (उपश्रेणी ' + red.coveredBy + ' पहले से उपस्थित)',
            autoFixable: true
        });
        if (removeCategories.indexOf(red.title) === -1) {
            removeCategories.push(red.title);
        }
    }

    // 3. Check BLP contradiction (living people + death category)
    var hasLiving = false;
    var hasDeath = false;
    for (var b = 0; b < activeUnique.length; b++) {
        var cTitle = activeUnique[b];
        var isLiving = config.BLP_LIVING_CATS.some(function (lc) {
            return categoryFilter.normalizeCategoryTitle(lc) === cTitle;
        });
        if (isLiving) {
            hasLiving = true;
        }
        var bare = cTitle.replace(/^श्रेणी:/, '').trim();
        if (config.BLP_DEATH_CAT_REGEX.test(bare)) {
            hasDeath = true;
        }
    }
    if (hasLiving && hasDeath) {
        issues.push({
            type: 'blp_conflict',
            category: 'श्रेणी:जीवित लोग',
            message: 'BLP विरोधाभास: लेख पर "जीवित लोग" और निधन श्रेणी दोनों एक साथ मौजूद हैं',
            autoFixable: false
        });
    }

    var fixableCount = 0;
    for (var f = 0; f < issues.length; f++) {
        if (issues[f].autoFixable) {
            fixableCount++;
        }
    }

    var fixResult = { wikitext: text, appliedFixes: [] };
    if (fixableCount > 0) {
        fixResult = wikitextMod.applyHealthFixes(text, {
            replaceRedirects: replaceRedirects,
            removeDuplicates: hasDuplicates || replaceRedirects.length > 0,
            removeCategories: removeCategories
        });
    }

    return {
        issues: issues,
        fixableCount: fixableCount,
        proposedWikitext: fixResult.wikitext,
        appliedFixes: fixResult.appliedFixes
    };
}

/* @catsync-exports-start */
module.exports = {
    auditPageCategories: auditPageCategories
};
/* @catsync-exports-end */
