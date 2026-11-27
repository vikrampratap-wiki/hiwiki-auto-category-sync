'use strict';

/* @catsync-imports-start */
var wikitextMod = require('./wikitext');
var categoryFilter = require('./categoryFilter');
/* @catsync-imports-end */

function parsePetScanJson(data) {
    var parsed = data;
    if (typeof data === 'string') {
        var trimmed = data.trim();
        if (!trimmed) {
            return [];
        }
        if (trimmed.charAt(0) === '{' || trimmed.charAt(0) === '[') {
            parsed = JSON.parse(trimmed);
        } else {
            return wikitextMod.cleanPageList(trimmed);
        }
    }

    var rawItems = [];
    if (Array.isArray(parsed)) {
        rawItems = parsed;
    } else if (parsed && Array.isArray(parsed.items)) {
        rawItems = parsed.items;
    } else if (parsed && Array.isArray(parsed.pages)) {
        rawItems = parsed.pages;
    } else if (parsed && Array.isArray(parsed['*'])) {
        // PetScan standard v2 structure: { '*': [ { a: { '*': [ { title, n, nstext } ] } } ] }
        for (var i = 0; i < parsed['*'].length; i++) {
            var block = parsed['*'][i];
            if (block && block.a && Array.isArray(block.a['*'])) {
                rawItems = rawItems.concat(block.a['*']);
            } else if (block && Array.isArray(block['*'])) {
                rawItems = rawItems.concat(block['*']);
            } else if (block && block.title) {
                rawItems.push(block);
            }
        }
    }

    var titles = [];
    var seen = Object.create(null);
    for (var j = 0; j < rawItems.length; j++) {
        var item = rawItems[j];
        var t = '';
        if (typeof item === 'string') {
            t = wikitextMod.normalizePageTitle(item);
        } else if (item && typeof item === 'object') {
            var base = String(item.title || item.page_title || item.name || '').replace(/_/g, ' ').trim();
            if (!base) {
                continue;
            }
            var nsPrefix = '';
            if (item.nstext && base.indexOf(item.nstext + ':') !== 0) {
                nsPrefix = item.nstext + ':';
            } else if (item.namespace === 14 && !categoryFilter.isCategoryNamespaceTitle(base)) {
                nsPrefix = 'श्रेणी:';
            } else if (item.namespace === 10 && !/^(?:साँचा|Template)\s*:/i.test(base)) {
                nsPrefix = 'साँचा:';
            }
            t = wikitextMod.normalizePageTitle(nsPrefix + base);
        }
        if (t && !Object.prototype.hasOwnProperty.call(seen, t)) {
            seen[t] = true;
            titles.push(t);
        }
    }

    return titles;
}

function parseSparqlJson(data) {
    var parsed = data;
    if (typeof data === 'string') {
        var trimmed = data.trim();
        if (!trimmed) {
            return [];
        }
        parsed = JSON.parse(trimmed);
    }

    var bindings = (parsed && parsed.results && Array.isArray(parsed.results.bindings))
        ? parsed.results.bindings
        : [];
    var vars = (parsed && parsed.head && Array.isArray(parsed.head.vars))
        ? parsed.head.vars
        : [];

    var titles = [];
    var seen = Object.create(null);

    for (var i = 0; i < bindings.length; i++) {
        var row = bindings[i];
        if (!row || typeof row !== 'object') {
            continue;
        }
        var candidate = '';
        var preferredKeys = ['article', 'page', 'title', 'pageTitle', 'hiTitle', 'itemLabel'].concat(vars);
        for (var k = 0; k < preferredKeys.length; k++) {
            var key = preferredKeys[k];
            if (row[key] && row[key].value) {
                var val = String(row[key].value).trim();
                // Skip raw Wikidata entity URIs (http://www.wikidata.org/entity/Q...) unless no other field
                if (/^https?:\/\/www\.wikidata\.org\/entity\/Q\d+$/i.test(val)) {
                    continue;
                }
                candidate = val;
                break;
            }
        }
        var norm = wikitextMod.normalizePageTitle(candidate);
        if (norm && !Object.prototype.hasOwnProperty.call(seen, norm)) {
            seen[norm] = true;
            titles.push(norm);
        }
    }

    return titles;
}

function createBatchLoaders(apiClient) {
    async function loadSubcatBfs(rootInput, nsVal, limit, maxDepth) {
        var depthCap = (maxDepth === 2 || maxDepth === '2') ? 2 : 1;
        var rootCat = categoryFilter.normalizeCategoryTitle(rootInput);
        var queue = [{ title: rootCat, depth: 0 }];
        var visitedCats = Object.create(null);
        var titles = [];
        var seenTitles = Object.create(null);

        while (queue.length > 0 && titles.length < limit) {
            var current = queue.shift();
            if (Object.prototype.hasOwnProperty.call(visitedCats, current.title)) {
                continue;
            }
            visitedCats[current.title] = true;

            var remaining = limit - titles.length;
            var members = await apiClient.queryAll(
                apiClient.hiApi,
                {
                    action: 'query',
                    list: 'categorymembers',
                    cmtitle: current.title,
                    cmlimit: 'max'
                },
                'categorymembers',
                Math.max(remaining, 500)
            );

            for (var i = 0; i < members.length; i++) {
                var item = members[i];
                if (!item || !item.title) {
                    continue;
                }
                if (item.ns === 14 && current.depth < depthCap) {
                    var subNorm = categoryFilter.normalizeCategoryTitle(item.title);
                    if (!Object.prototype.hasOwnProperty.call(visitedCats, subNorm)) {
                        queue.push({ title: subNorm, depth: current.depth + 1 });
                    }
                }
                var nsMatches = (nsVal === 'all') || (String(item.ns) === String(nsVal));
                if (nsMatches && !Object.prototype.hasOwnProperty.call(seenTitles, item.title)) {
                    seenTitles[item.title] = true;
                    titles.push(item.title);
                    if (titles.length >= limit) {
                        break;
                    }
                }
            }
        }

        return titles;
    }

    async function loadFromSource(params) {
        var opts = params || {};
        var sourceType = opts.sourceType || 'cat';
        var input = (typeof opts.input === 'string' ? opts.input : '').trim();
        var nsVal = opts.ns !== undefined ? String(opts.ns) : '0';
        var limit = parseInt(opts.limit, 10) || 100;
        var depth = opts.depth !== undefined ? parseInt(opts.depth, 10) : 1;

        var cleanInput = input.split('[[').join('').split(']]').join('').trim();
        var titles = [];

        if (sourceType === 'cat') {
            if (!cleanInput) {
                throw new Error('कृपया श्रेणी का नाम दर्ज करें।');
            }
            var catTitle = categoryFilter.isCategoryNamespaceTitle(cleanInput)
                ? categoryFilter.normalizeCategoryTitle(cleanInput)
                : ('श्रेणी:' + cleanInput);
            var cmParams = {
                action: 'query',
                list: 'categorymembers',
                cmtitle: catTitle,
                cmlimit: 'max'
            };
            if (nsVal !== 'all') {
                cmParams.cmnamespace = nsVal;
            }
            var cmList = await apiClient.queryAll(apiClient.hiApi, cmParams, 'categorymembers', limit);
            titles = cmList.map(function (item) { return item.title; }).filter(Boolean);

        } else if (sourceType === 'subcat') {
            if (!cleanInput) {
                throw new Error('कृपया मूल श्रेणी का नाम दर्ज करें।');
            }
            titles = await loadSubcatBfs(cleanInput, nsVal, limit, depth);

        } else if (sourceType === 'transclude') {
            if (!cleanInput) {
                throw new Error('कृपया साँचे का नाम दर्ज करें।');
            }
            // BUG-24 fix: use explicit Template/साँचा namespace regex instead of colon heuristic
            var tplTitle = /^(?:साँचा|Template)\s*:/i.test(cleanInput)
                ? cleanInput
                : ('साँचा:' + cleanInput);
            var eiParams = {
                action: 'query',
                list: 'embeddedin',
                eititle: tplTitle,
                eilimit: 'max'
            };
            if (nsVal !== 'all') {
                eiParams.einamespace = nsVal;
            }
            var eiList = await apiClient.queryAll(apiClient.hiApi, eiParams, 'embeddedin', limit);
            titles = eiList.map(function (item) { return item.title; }).filter(Boolean);

        } else if (sourceType === 'backlinks') {
            if (!cleanInput) {
                throw new Error('कृपया पृष्ठ का नाम दर्ज करें।');
            }
            var blParams = {
                action: 'query',
                list: 'backlinks',
                bltitle: cleanInput,
                bllimit: 'max'
            };
            if (nsVal !== 'all') {
                blParams.blnamespace = nsVal;
            }
            var blList = await apiClient.queryAll(apiClient.hiApi, blParams, 'backlinks', limit);
            titles = blList.map(function (item) { return item.title; }).filter(Boolean);

        } else if (sourceType === 'user') {
            if (!cleanInput) {
                throw new Error('सदस्य नाम उपलब्ध नहीं है (कृपया लॉग-इन करें अथवा सदस्य नाम दर्ज करें)।');
            }
            var ucParams = {
                action: 'query',
                list: 'usercontribs',
                ucuser: cleanInput,
                ucshow: 'new',
                uclimit: 'max'
            };
            if (nsVal !== 'all') {
                ucParams.ucnamespace = nsVal;
            }
            var ucList = await apiClient.queryAll(apiClient.hiApi, ucParams, 'usercontribs', limit);
            titles = ucList.map(function (item) { return item.title; }).filter(Boolean);

        } else if (sourceType === 'allpages') {
            var apNs = (nsVal === 'all') ? '0' : nsVal;
            var apParams = {
                action: 'query',
                list: 'allpages',
                apnamespace: apNs,
                apfilterredir: 'nonredirects',
                aplimit: 'max'
            };
            if (cleanInput) {
                apParams.apprefix = cleanInput;
            }
            var apList = await apiClient.queryAll(apiClient.hiApi, apParams, 'allpages', limit);
            titles = apList.map(function (item) { return item.title; }).filter(Boolean);

        } else if (sourceType === 'uncategorized') {
            var qpParams = {
                action: 'query',
                list: 'querypage',
                qppage: 'Uncategorizedpages',
                qplimit: 'max'
            };
            var qpRows = await apiClient.queryAll(apiClient.hiApi, qpParams, 'querypage', limit);
            titles = qpRows
                .filter(function (row) {
                    return row && row.title && (nsVal === 'all' || row.ns === undefined || String(row.ns) === nsVal);
                })
                .map(function (row) { return row.title; });

        } else if (sourceType === 'petscan') {
            if (!cleanInput) {
                throw new Error('कृपया PetScan JSON या URL दर्ज करें।');
            }
            if (/^https?:\/\//i.test(cleanInput)) {
                var psJson = await apiClient.fetchJson(cleanInput);
                titles = parsePetScanJson(psJson).slice(0, limit);
            } else {
                titles = parsePetScanJson(cleanInput).slice(0, limit);
            }

        } else if (sourceType === 'sparql') {
            if (!cleanInput) {
                throw new Error('कृपया SPARQL क्वेरी या JSON परिणाम दर्ज करें।');
            }
            if (/^https?:\/\//i.test(cleanInput)) {
                var spUrlJson = await apiClient.fetchJson(cleanInput);
                titles = parseSparqlJson(spUrlJson).slice(0, limit);
            } else if (/^\s*SELECT\b/i.test(cleanInput)) {
                var endpoint = 'https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(cleanInput);
                var spQueryJson = await apiClient.fetchJson(endpoint);
                titles = parseSparqlJson(spQueryJson).slice(0, limit);
            } else {
                titles = parseSparqlJson(cleanInput).slice(0, limit);
            }
        } else {
            throw new Error('अज्ञात स्रोत प्रकार: ' + sourceType);
        }

        // Deduplicate preserving order
        var unique = [];
        var seen = Object.create(null);
        for (var u = 0; u < titles.length; u++) {
            if (titles[u] && !Object.prototype.hasOwnProperty.call(seen, titles[u])) {
                seen[titles[u]] = true;
                unique.push(titles[u]);
            }
        }

        return {
            titles: unique,
            meta: {
                totalFetched: unique.length,
                sourceType: sourceType
            }
        };
    }

    return {
        loadFromSource: loadFromSource
    };
}

/* @catsync-exports-start */
module.exports = {
    createBatchLoaders: createBatchLoaders,
    parsePetScanJson: parsePetScanJson,
    parseSparqlJson: parseSparqlJson
};
/* @catsync-exports-end */
