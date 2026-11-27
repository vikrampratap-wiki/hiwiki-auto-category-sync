'use strict';

/* @catsync-imports-start */
var config = require('./config');
/* @catsync-imports-end */

function isCategoryNamespaceTitle(title) {
    if (typeof title !== 'string') {
        return false;
    }
    var trimmed = title.trim().replace(/^:/, '').trim();
    var m = trimmed.match(/^(?:श्रेणी|Category)\s*:\s*(.+)$/i);
    return Boolean(m && m[1].trim().length > 0);
}

function normalizeCategoryTitle(title) {
    if (typeof title !== 'string') {
        return '';
    }
    var t = title.trim();
    if (!t) {
        return '';
    }
    if (t.indexOf('[[') !== -1 || t.indexOf(']]') !== -1) {
        t = t.split('[[').join('').split(']]').join('').trim();
    }
    var pipeIdx = t.indexOf('|');
    if (pipeIdx !== -1) {
        t = t.slice(0, pipeIdx).trim();
    }
    t = t.replace(/^:/, '').trim();
    t = t.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
    if (/^(?:श्रेणी|Category)\s*:\s*/i.test(t)) {
        t = 'श्रेणी:' + t.replace(/^(?:श्रेणी|Category)\s*:\s*/i, '').trim();
    } else {
        t = 'श्रेणी:' + t;
    }
    return t;
}

function stripCategoryPrefix(title) {
    return normalizeCategoryTitle(title).replace(/^श्रेणी:/, '').trim();
}

function buildNormalizedBlacklistSet(customBlacklist) {
    var set = Object.create(null);
    if (!customBlacklist) {
        return set;
    }
    var items = [];
    if (Array.isArray(customBlacklist)) {
        items = customBlacklist;
    } else if (typeof customBlacklist.forEach === 'function') {
        customBlacklist.forEach(function (v) { items.push(v); });
    }
    for (var i = 0; i < items.length; i++) {
        var raw = String(items[i] || '').trim();
        if (!raw) {
            continue;
        }
        var norm = normalizeCategoryTitle(raw);
        set[norm.toLowerCase()] = true;
        set[stripCategoryPrefix(norm).toLowerCase()] = true;
    }
    return set;
}

function isMaintenanceOrHiddenCategory(catMeta, customBlacklist) {
    var meta = (typeof catMeta === 'string') ? { title: catMeta } : (catMeta || {});
    var title = meta.title || meta.canonicalTitle || '';
    var norm = normalizeCategoryTitle(title);
    var bare = stripCategoryPrefix(norm);

    var blacklistSet = buildNormalizedBlacklistSet(customBlacklist);
    if (
        Object.prototype.hasOwnProperty.call(blacklistSet, norm.toLowerCase()) ||
        Object.prototype.hasOwnProperty.call(blacklistSet, bare.toLowerCase())
    ) {
        return { excluded: true, reason: 'custom_blacklist' };
    }

    if (meta.hidden === true) {
        return { excluded: true, reason: 'hiddencat' };
    }

    for (var i = 0; i < config.MAINTENANCE_CAT_PATTERNS.length; i++) {
        var pat = config.MAINTENANCE_CAT_PATTERNS[i];
        if (pat.test(bare) || pat.test(norm)) {
            return { excluded: true, reason: 'maintenance_pattern' };
        }
    }

    return { excluded: false, reason: null };
}

function collectAncestors(startTitle, normalizedParentMap) {
    var ancestors = Object.create(null);
    var visited = Object.create(null);
    var queue = [startTitle];
    visited[startTitle] = true;

    while (queue.length > 0) {
        var curr = queue.shift();
        var parents = normalizedParentMap[curr] || [];
        for (var i = 0; i < parents.length; i++) {
            var p = parents[i];
            if (!p || Object.prototype.hasOwnProperty.call(visited, p)) {
                continue;
            }
            visited[p] = true;
            ancestors[p] = true;
            queue.push(p);
        }
    }
    return ancestors;
}

function normalizeParentMap(parentMap) {
    var out = Object.create(null);
    if (!parentMap) {
        return out;
    }
    var keys = Object.keys(parentMap);
    for (var i = 0; i < keys.length; i++) {
        var normKey = normalizeCategoryTitle(keys[i]);
        var list = Array.isArray(parentMap[keys[i]]) ? parentMap[keys[i]] : [];
        var normList = [];
        for (var j = 0; j < list.length; j++) {
            var normP = normalizeCategoryTitle(list[j]);
            if (normP && normList.indexOf(normP) === -1) {
                normList.push(normP);
            }
        }
        out[normKey] = normList;
    }
    return out;
}

function filterSubcatRedundancy(candidateCats, existingCats, parentMap) {
    var normParentMap = normalizeParentMap(parentMap);
    var normExisting = (existingCats || []).map(normalizeCategoryTitle).filter(Boolean);
    var normCandidates = (candidateCats || []).map(normalizeCategoryTitle).filter(Boolean);

    // Build map: ancestorTitle -> coveringChildTitle
    // Existing categories always cover ancestors; among candidates, avoid dropping ALL members of a mutual cycle.
    var existingCoveredBy = Object.create(null);
    for (var ei = 0; ei < normExisting.length; ei++) {
        var exChild = normExisting[ei];
        var exAncestors = collectAncestors(exChild, normParentMap);
        var exAncKeys = Object.keys(exAncestors);
        for (var ek = 0; ek < exAncKeys.length; ek++) {
            if (!Object.prototype.hasOwnProperty.call(existingCoveredBy, exAncKeys[ek])) {
                existingCoveredBy[exAncKeys[ek]] = exChild;
            }
        }
    }

    var candidateAncestors = Object.create(null);
    var activeCandidateSet = Object.create(null);
    for (var ci = 0; ci < normCandidates.length; ci++) {
        var candKey = normCandidates[ci];
        activeCandidateSet[candKey] = true;
        candidateAncestors[candKey] = collectAncestors(candKey, normParentMap);
    }

    var kept = [];
    var redundant = [];
    for (var c = 0; c < normCandidates.length; c++) {
        var cand = normCandidates[c];
        if (Object.prototype.hasOwnProperty.call(existingCoveredBy, cand) && existingCoveredBy[cand] !== cand) {
            activeCandidateSet[cand] = false;
            redundant.push({
                title: cand,
                coveredBy: existingCoveredBy[cand]
            });
            continue;
        }

        var coveringChild = null;
        for (var oc = 0; oc < normCandidates.length; oc++) {
            var otherCand = normCandidates[oc];
            if (otherCand === cand || !activeCandidateSet[otherCand]) {
                continue;
            }
            if (Object.prototype.hasOwnProperty.call(candidateAncestors[otherCand], cand)) {
                coveringChild = otherCand;
                break;
            }
        }

        if (coveringChild) {
            activeCandidateSet[cand] = false;
            redundant.push({
                title: cand,
                coveredBy: coveringChild
            });
        } else {
            kept.push(cand);
        }
    }

    return {
        kept: kept,
        redundant: redundant
    };
}

function isLivingCategory(catTitle) {
    var norm = normalizeCategoryTitle(catTitle);
    for (var i = 0; i < config.BLP_LIVING_CATS.length; i++) {
        if (normalizeCategoryTitle(config.BLP_LIVING_CATS[i]) === norm) {
            return true;
        }
    }
    return false;
}

function isDeathCategory(catTitle) {
    var bare = stripCategoryPrefix(catTitle);
    return config.BLP_DEATH_CAT_REGEX.test(bare);
}

function checkBlpConflict(candidateCats, existingCats) {
    var normExisting = (existingCats || []).map(normalizeCategoryTitle).filter(Boolean);
    var normCandidates = (candidateCats || []).map(normalizeCategoryTitle).filter(Boolean);

    var hasExistingLiving = normExisting.some(isLivingCategory);
    var hasExistingDeath = normExisting.some(isDeathCategory);
    var hasCandDeath = normCandidates.some(isDeathCategory);
    var hasCandLiving = normCandidates.some(isLivingCategory);

    var safeCandidates = [];
    var blocked = [];
    var hasConflict = false;

    for (var i = 0; i < normCandidates.length; i++) {
        var cand = normCandidates[i];
        var candIsLiving = isLivingCategory(cand);
        var candIsDeath = isDeathCategory(cand);

        if (candIsLiving && (hasExistingDeath || hasCandDeath)) {
            hasConflict = true;
            blocked.push({
                title: cand,
                reason: 'BLP विरोधाभास: निधन श्रेणी की उपस्थिति में जीवित लोग श्रेणी नहीं जोड़ी जा सकती'
            });
        } else if (candIsDeath && hasExistingLiving) {
            hasConflict = true;
            blocked.push({
                title: cand,
                reason: 'BLP विरोधाभास: लेख पर "जीवित लोग" श्रेणी मौजूद है; कृपया जीवनी स्थिति सत्यापित करें'
            });
        } else {
            safeCandidates.push(cand);
        }
    }

    if (hasExistingLiving && hasExistingDeath && !hasConflict && (hasCandLiving || hasCandDeath)) {
        hasConflict = true;
    }

    return {
        safeCandidates: safeCandidates,
        blocked: blocked,
        hasConflict: hasConflict
    };
}

function lookupMeta(categoryMetaMap, title) {
    if (!categoryMetaMap) {
        return null;
    }
    if (Object.prototype.hasOwnProperty.call(categoryMetaMap, title)) {
        return categoryMetaMap[title];
    }
    var norm = normalizeCategoryTitle(title);
    if (Object.prototype.hasOwnProperty.call(categoryMetaMap, norm)) {
        return categoryMetaMap[norm];
    }
    return null;
}

function filterCandidateCategories(input) {
    var opts = input || {};
    var candidates = Array.isArray(opts.candidateTitles) ? opts.candidateTitles : [];
    var existingSet = Object.create(null);
    var normExisting = [];
    var rawExisting = Array.isArray(opts.existingCats) ? opts.existingCats : [];
    for (var e = 0; e < rawExisting.length; e++) {
        var ex = normalizeCategoryTitle(rawExisting[e]);
        if (ex && !Object.prototype.hasOwnProperty.call(existingSet, ex)) {
            existingSet[ex] = true;
            normExisting.push(ex);
        }
    }

    var pageNorm = opts.pageTitle ? normalizeCategoryTitle(opts.pageTitle) : '';
    var isPageCat = opts.pageTitle ? isCategoryNamespaceTitle(opts.pageTitle) : false;

    var stage1Accepted = [];
    var seenStage1 = Object.create(null);
    var rejected = [];
    var warnings = [];

    for (var i = 0; i < candidates.length; i++) {
        var rawTitle = candidates[i];
        if (!isCategoryNamespaceTitle(rawTitle)) {
            rejected.push({
                title: String(rawTitle || ''),
                code: 'not_ns14',
                reason: 'नामस्थान 14 (श्रेणी:) नहीं है'
            });
            continue;
        }

        var normTitle = normalizeCategoryTitle(rawTitle);
        var meta = lookupMeta(opts.categoryMetaMap, normTitle) || lookupMeta(opts.categoryMetaMap, rawTitle);

        if (meta && meta.ns !== undefined && meta.ns !== 14) {
            rejected.push({
                title: normTitle,
                code: 'not_ns14',
                reason: 'नामस्थान 14 (श्रेणी) नहीं है (ns=' + meta.ns + ')'
            });
            continue;
        }

        // Resolve Hindi category redirect chain safely
        var resolvedTitle = normTitle;
        var resolvedMeta = meta;
        var hops = 0;
        var seenRedirect = Object.create(null);
        while (resolvedMeta && resolvedMeta.redirectTarget && hops < 5) {
            var nextTitle = normalizeCategoryTitle(resolvedMeta.redirectTarget);
            if (!nextTitle || Object.prototype.hasOwnProperty.call(seenRedirect, nextTitle)) {
                break;
            }
            seenRedirect[nextTitle] = true;
            resolvedTitle = nextTitle;
            resolvedMeta = lookupMeta(opts.categoryMetaMap, resolvedTitle);
            hops++;
        }

        if (resolvedMeta && resolvedMeta.ns !== undefined && resolvedMeta.ns !== 14) {
            rejected.push({
                title: resolvedTitle,
                code: 'not_ns14',
                reason: 'पुनर्निर्देशित लक्ष्य नामस्थान 14 नहीं है'
            });
            continue;
        }

        if (resolvedMeta && resolvedMeta.missing === true) {
            rejected.push({
                title: resolvedTitle,
                code: 'missing_category',
                reason: 'लक्षित हिंदी श्रेणी अस्तित्व में नहीं है'
            });
            continue;
        }

        if (isPageCat && pageNorm && resolvedTitle === pageNorm) {
            rejected.push({
                title: resolvedTitle,
                code: 'self_category',
                reason: 'पृष्ठ को स्वयं की श्रेणी में नहीं जोड़ा जा सकता'
            });
            continue;
        }

        if (Object.prototype.hasOwnProperty.call(existingSet, resolvedTitle)) {
            rejected.push({
                title: resolvedTitle,
                code: 'already_present',
                reason: 'पृष्ठ में पहले से उपस्थित है'
            });
            continue;
        }

        if (Object.prototype.hasOwnProperty.call(seenStage1, resolvedTitle)) {
            continue;
        }

        var maintCheck = isMaintenanceOrHiddenCategory(
            resolvedMeta || { title: resolvedTitle },
            opts.customBlacklist
        );
        if (maintCheck.excluded) {
            rejected.push({
                title: resolvedTitle,
                code: maintCheck.reason,
                reason: maintCheck.reason === 'hiddencat'
                    ? 'छिपी हुई (hiddencat) श्रेणी'
                    : (maintCheck.reason === 'custom_blacklist' ? 'कस्टम अनदेखी सूची में शामिल' : 'रखरखाव/प्रणालीगत श्रेणी')
            });
            continue;
        }

        seenStage1[resolvedTitle] = true;
        stage1Accepted.push(resolvedTitle);
    }

    // WP:SUBCAT parent/subcategory redundancy check
    var subcatResult = filterSubcatRedundancy(stage1Accepted, normExisting, opts.parentMap || {});
    for (var r = 0; r < subcatResult.redundant.length; r++) {
        var red = subcatResult.redundant[r];
        rejected.push({
            title: red.title,
            code: 'redundant_parent',
            reason: 'WP:SUBCAT: अधिक विशिष्ट उपश्रेणी (' + red.coveredBy + ') उपस्थित है'
        });
    }

    // BLP conflict guard
    var blpResult = checkBlpConflict(subcatResult.kept, normExisting);
    for (var b = 0; b < blpResult.blocked.length; b++) {
        var blk = blpResult.blocked[b];
        rejected.push({
            title: blk.title,
            code: 'blp_conflict',
            reason: blk.reason
        });
    }
    if (blpResult.hasConflict) {
        warnings.push('BLP चेतावनी: जीवित लोग तथा निधन-वर्ष श्रेणियों के बीच विरोधाभास पाया गया।');
    }

    return {
        accepted: blpResult.safeCandidates,
        rejected: rejected,
        warnings: warnings
    };
}

function suggestHindiCategory(enCatTitle, availableHiParents) {
    var bare = String(enCatTitle || '')
        .trim()
        .replace(/^(?:Category|श्रेणी)\s*:\s*/i, '')
        .replace(/_/g, ' ')
        .trim();

    var translated = bare;
    var m;

    if ((m = bare.match(/^(\d{4})\s+births$/i))) {
        translated = m[1] + ' में जन्म';
    } else if ((m = bare.match(/^(\d{4})\s+deaths$/i))) {
        translated = m[1] + ' में निधन';
    } else if ((m = bare.match(/^(\d{4})\s+films$/i))) {
        translated = m[1] + ' की फ़िल्में';
    } else if ((m = bare.match(/^People from\s+(.+)$/i))) {
        translated = m[1].trim() + ' के लोग';
    } else if ((m = bare.match(/^Rivers of\s+(.+)$/i))) {
        translated = m[1].trim() + ' की नदियाँ';
    } else if ((m = bare.match(/^Cities in\s+(.+)$/i))) {
        translated = m[1].trim() + ' के शहर';
    } else if ((m = bare.match(/^History of\s+(.+)$/i))) {
        translated = m[1].trim() + ' का इतिहास';
    } else if (/^Living people$/i.test(bare)) {
        translated = 'जीवित लोग';
    }

    var suggestedTitle = 'श्रेणी:' + (translated || 'नई श्रेणी');
    var parents = Array.isArray(availableHiParents)
        ? availableHiParents.map(normalizeCategoryTitle).filter(Boolean)
        : [];

    var boilerplateLines = parents.length > 0
        ? parents.map(function (p) { return '[[' + p + ']]'; })
        : ['<!-- यहाँ उपयुक्त मूल हिंदी श्रेणी जोड़ें -->'];

    return {
        suggestedTitle: suggestedTitle,
        parents: parents,
        boilerplateWikitext: boilerplateLines.join('\n')
    };
}

/* @catsync-exports-start */
module.exports = {
    isCategoryNamespaceTitle: isCategoryNamespaceTitle,
    normalizeCategoryTitle: normalizeCategoryTitle,
    isMaintenanceOrHiddenCategory: isMaintenanceOrHiddenCategory,
    filterSubcatRedundancy: filterSubcatRedundancy,
    checkBlpConflict: checkBlpConflict,
    filterCandidateCategories: filterCandidateCategories,
    suggestHindiCategory: suggestHindiCategory
};
/* @catsync-exports-end */
