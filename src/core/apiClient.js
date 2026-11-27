'use strict';

/* @catsync-imports-start */
var config = require('./config');
var wikitextMod = require('./wikitext');
var categoryFilter = require('./categoryFilter');
/* @catsync-imports-end */

function defaultSleep(ms) {
    return new Promise(function (resolve) {
        setTimeout(resolve, ms);
    });
}

function parseLagSeconds(infoMsg) {
    var m = String(infoMsg || '').match(/(\d+(?:\.\d+)?)\s*seconds?\s*lagged/i);
    return m ? parseFloat(m[1]) : 0;
}

function extractApiErrorInfo(err) {
    if (!err) {
        return { code: 'unknown', status: 0, message: 'अज्ञात त्रुटि', retryAfterMs: 0, lagSec: 0 };
    }
    if (typeof err === 'string') {
        return {
            code: err,
            status: 0,
            message: err,
            retryAfterMs: 0,
            lagSec: parseLagSeconds(err)
        };
    }

    // Support MediaWiki (code, result) wrapped errors or native Error objects
    var code = err.code || (err.error && err.error.code) || '';
    var status = err.status || err.statusCode || (err.xhr && err.xhr.status) || 0;
    var info = (err.error && err.error.info) || err.info || err.message || String(err);
    var retryAfterSec = 0;

    if (err.headers && typeof err.headers.get === 'function') {
        var ra = err.headers.get('retry-after');
        if (ra && !isNaN(Number(ra))) {
            retryAfterSec = Number(ra);
        }
    } else if (err.xhr && typeof err.xhr.getResponseHeader === 'function') {
        var xhrRa = err.xhr.getResponseHeader('Retry-After');
        if (xhrRa && !isNaN(Number(xhrRa))) {
            retryAfterSec = Number(xhrRa);
        }
    } else if (err.retryAfter && !isNaN(Number(err.retryAfter))) {
        retryAfterSec = Number(err.retryAfter);
    }

    if (!code && status === 429) {
        code = 'ratelimited';
    }
    if (!code && /maxlag/i.test(info)) {
        code = 'maxlag';
    }
    if (!code && /429|rate\s*limit/i.test(info)) {
        code = 'ratelimited';
    }

    return {
        code: code || 'http',
        status: status,
        message: code ? (code + ': ' + info) : info,
        retryAfterMs: retryAfterSec > 0 ? retryAfterSec * 1000 : 0,
        lagSec: parseLagSeconds(info)
    };
}

function isTransientApiError(errInfo) {
    var transientCodes = {
        maxlag: true,
        ratelimited: true,
        readonly: true,
        http: true,
        timeout: true,
        network: true,
        'internal_api_error_DBQueryError': true
    };
    if (errInfo.status === 429 || errInfo.status === 502 || errInfo.status === 503 || errInfo.status === 504) {
        return true;
    }
    if (Object.prototype.hasOwnProperty.call(transientCodes, errInfo.code)) {
        return true;
    }
    if (/\b(?:429|503|maxlag|ratelimited|ECONNRESET|ETIMEDOUT|network)\b/i.test(errInfo.message)) {
        return true;
    }
    return false;
}

function wrapMwCall(fn) {
    // Converts Deferred (then/fail with 2 args) or native Promise into standard Promise
    return new Promise(function (resolve, reject) {
        try {
            var p = fn();
            if (!p || typeof p.then !== 'function') {
                resolve(p);
                return;
            }
            p.then(
                function (res) {
                    // Also check if MediaWiki returned top-level error object without rejecting
                    if (res && res.error && res.error.code) {
                        var errObj = new Error(res.error.code + ': ' + (res.error.info || 'API error'));
                        errObj.code = res.error.code;
                        errObj.error = res.error;
                        reject(errObj);
                        return;
                    }
                    resolve(res);
                },
                function (arg1, arg2) {
                    if (typeof arg1 === 'string' && arg2 && typeof arg2 === 'object') {
                        var msg = (arg2.error && arg2.error.info) || (arg2.xhr && arg2.xhr.statusText) || arg1;
                        var wrapped = new Error(arg1 + ': ' + msg);
                        wrapped.code = arg1;
                        wrapped.error = arg2.error || null;
                        wrapped.status = (arg2.xhr && arg2.xhr.status) || arg2.status || 0;
                        wrapped.xhr = arg2.xhr || null;
                        reject(wrapped);
                    } else {
                        reject(arg1);
                    }
                }
            );
        } catch (syncErr) {
            reject(syncErr);
        }
    });
}

function sanitizeHttpHeaderValue(val, fallback) {
    var raw = String(val == null ? '' : val);
    // XMLHttpRequest.setRequestHeader rejects characters above U+00FF (non-ISO-8859-1) and control chars
    var clean = raw.replace(/[^\x20-\x7E]+/g, function (seg) {
        try {
            return encodeURIComponent(seg);
        } catch (e) {
            return '';
        }
    }).trim();
    return clean || fallback || 'AutoCategorySync/6.0 (hi.wikipedia.org)';
}

function createApiClient(options) {
    var opts = options || {};
    var hiApi = opts.hiApi;
    var wdApi = opts.wdApi;
    var getForeignApi = opts.getForeignApi;
    var fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch : null);
    var sleepFn = opts.sleepFn || defaultSleep;
    var userAgent = sanitizeHttpHeaderValue(opts.userAgent || config.USER_AGENT);
    var maxRetries = opts.maxRetries !== undefined ? opts.maxRetries : 3;
    var baseRetryDelayMs = opts.baseRetryDelayMs !== undefined ? opts.baseRetryDelayMs : 500;
    var defaultMaxlag = opts.maxlag !== undefined ? opts.maxlag : config.DEFAULT_MAXLAG;

    var defaultCatCache = new Map();
    var catMetaCache = new Map();
    var qidToCatCacheKeys = new Map();
    var wdqsReadBypassUntil = 0;

    async function callWithRetry(api, methodName, params) {
        if (!api || typeof api[methodName] !== 'function') {
            throw new Error('API client method missing: ' + methodName);
        }
        var isReadOnlyGet = (methodName === 'get');
        var callerPinnedMaxlag = Boolean(params && params.maxlag !== undefined);
        var reqParams = Object.assign({}, params);
        if (!callerPinnedMaxlag && !(isReadOnlyGet && Date.now() < wdqsReadBypassUntil)) {
            reqParams.maxlag = defaultMaxlag;
        }
        var ajaxOpts = { headers: { 'Api-User-Agent': userAgent } };

        var attempt = 0;
        var didReadFallback = false;
        while (true) {
            try {
                return await wrapMwCall(function () {
                    return api[methodName](reqParams, ajaxOpts);
                });
            } catch (err) {
                var info = extractApiErrorInfo(err);

                // WDQS (wdqs1017 etc.) on Wikidata routinely lags >5s without affecting read-only GETs;
                // bypass maxlag on read-only GET calls so user runs do not fail on query-service lag.
                if (isReadOnlyGet && info.code === 'maxlag' && /\bwdqs\d*\b/i.test(info.message) && !didReadFallback) {
                    wdqsReadBypassUntil = Date.now() + 60000;
                    delete reqParams.maxlag;
                    didReadFallback = true;
                    continue;
                }

                var effectiveMaxRetries = (!isReadOnlyGet && info.code === 'maxlag')
                    ? Math.max(maxRetries, 5)
                    : maxRetries;

                if (attempt < effectiveMaxRetries && isTransientApiError(info)) {
                    var backoffMs = baseRetryDelayMs * Math.pow(2, attempt);
                    var waitMs = info.retryAfterMs || backoffMs;
                    if (!isReadOnlyGet && info.code === 'maxlag' && !info.retryAfterMs && info.lagSec > 0) {
                        waitMs = Math.max(backoffMs, Math.min(Math.ceil(info.lagSec * 1000) + 500, 10000));
                    }
                    attempt++;
                    await sleepFn(waitMs);
                    continue;
                }

                // Final read-only fallback without maxlag if non-WDQS maxlag persisted across all GET retries
                if (isReadOnlyGet && info.code === 'maxlag' && !didReadFallback && reqParams.maxlag !== undefined) {
                    delete reqParams.maxlag;
                    didReadFallback = true;
                    continue;
                }

                if (err instanceof Error) {
                    if (!err.code && info.code) {
                        err.code = info.code;
                    }
                    throw err;
                }
                var formattedErr = new Error(info.message);
                formattedErr.code = info.code;
                formattedErr.status = info.status;
                throw formattedErr;
            }
        }
    }

    async function queryAll(api, baseParams, listKey, limit) {
        var results = [];
        var maxItems = (typeof limit === 'number' && limit > 0) ? limit : null;
        var continueParams = null;

        while (true) {
            var reqParams = Object.assign({}, baseParams, continueParams || {});
            var data = await callWithRetry(api, 'get', reqParams);
            var list = [];
            if (listKey === 'querypage') {
                list = (data && data.query && data.query.querypage && Array.isArray(data.query.querypage.results))
                    ? data.query.querypage.results
                    : [];
            } else {
                list = (data && data.query && Array.isArray(data.query[listKey]))
                    ? data.query[listKey]
                    : [];
            }

            for (var i = 0; i < list.length; i++) {
                results.push(list[i]);
                if (maxItems !== null && results.length >= maxItems) {
                    return results.slice(0, maxItems);
                }
            }

            if (!data || !data.continue) {
                break;
            }
            continueParams = data.continue;
        }

        return results;
    }

    function extractWikitextFromRevision(rev) {
        if (!rev) {
            return '';
        }
        if (rev.slots && rev.slots.main) {
            if (typeof rev.slots.main['*'] === 'string') {
                return rev.slots.main['*'];
            }
            if (typeof rev.slots.main.content === 'string') {
                return rev.slots.main.content;
            }
        }
        if (typeof rev['*'] === 'string') {
            return rev['*'];
        }
        if (typeof rev.content === 'string') {
            return rev.content;
        }
        return '';
    }

    async function fetchPageFullData(title) {
        var reqParams = {
            action: 'query',
            titles: title,
            prop: 'revisions|categories|pageprops|info',
            rvprop: 'content|timestamp',
            rvslots: 'main',
            ppprop: 'wikibase_item|disambiguation',
            cllimit: 'max',
            curtimestamp: 1,
            redirects: 1
        };

        var data = await callWithRetry(hiApi, 'get', reqParams);
        var query = (data && data.query) ? data.query : {};
        var pages = query.pages || {};
        var keys = Object.keys(pages);
        var pg = keys.length > 0 ? pages[keys[0]] : null;

        if (!pg) {
            return {
                title: title,
                canonicalTitle: title,
                pageid: null,
                ns: 0,
                missing: true,
                invalid: false,
                redirect: false,
                redirectTarget: null,
                disambiguation: false,
                qid: null,
                wikitext: '',
                basetimestamp: null,
                starttimestamp: (data && data.curtimestamp) || null,
                categories: []
            };
        }

        var rev = (Array.isArray(pg.revisions) && pg.revisions.length > 0) ? pg.revisions[0] : null;
        var wikitext = extractWikitextFromRevision(rev);
        var categories = Array.isArray(pg.categories)
            ? pg.categories.map(function (c) { return c.title; }).filter(Boolean)
            : [];

        // Paginate clcontinue completely for pages with > 500 categories
        var cont = data && data.continue;
        while (cont && cont.clcontinue) {
            var nextParams = Object.assign({
                action: 'query',
                titles: pg.title || title,
                prop: 'categories',
                cllimit: 'max',
                redirects: 1
            }, cont);
            var nextData = await callWithRetry(hiApi, 'get', nextParams);
            var nextPages = (nextData && nextData.query && nextData.query.pages) ? nextData.query.pages : {};
            var nextKeys = Object.keys(nextPages);
            var nextPg = nextKeys.length > 0 ? nextPages[nextKeys[0]] : null;
            if (nextPg && Array.isArray(nextPg.categories)) {
                for (var i = 0; i < nextPg.categories.length; i++) {
                    var cTitle = nextPg.categories[i].title;
                    if (cTitle && categories.indexOf(cTitle) === -1) {
                        categories.push(cTitle);
                    }
                }
            }
            cont = nextData && nextData.continue;
        }

        var isRedirect = Boolean((Array.isArray(query.redirects) && query.redirects.length > 0) || pg.redirect !== undefined);
        var pageprops = pg.pageprops || {};

        return {
            title: title,
            canonicalTitle: pg.title || title,
            pageid: pg.pageid || null,
            ns: pg.ns !== undefined ? pg.ns : 0,
            missing: pg.missing !== undefined,
            invalid: pg.invalid !== undefined,
            redirect: isRedirect,
            redirectTarget: isRedirect ? (pg.title || null) : null,
            disambiguation: pageprops.disambiguation !== undefined,
            qid: pageprops.wikibase_item || null,
            wikitext: wikitext,
            basetimestamp: (rev && rev.timestamp) || null,
            starttimestamp: (data && data.curtimestamp) || null,
            categories: categories
        };
    }

    async function fetchCategoryMetadataBatch(catTitles, useCache) {
        var result = Object.create(null);
        if (!Array.isArray(catTitles) || catTitles.length === 0) {
            return result;
        }

        var enableCache = useCache !== false;
        var uncached = [];
        var seen = Object.create(null);
        for (var i = 0; i < catTitles.length; i++) {
            var norm = categoryFilter.normalizeCategoryTitle(catTitles[i]);
            if (norm && !Object.prototype.hasOwnProperty.call(seen, norm)) {
                seen[norm] = true;
                if (enableCache && catMetaCache.has(norm)) {
                    result[norm] = catMetaCache.get(norm);
                } else {
                    uncached.push(norm);
                }
            }
        }

        for (var b = 0; b < uncached.length; b += config.BATCH_SIZE) {
            var batch = uncached.slice(b, b + config.BATCH_SIZE);
            var reqParams = {
                action: 'query',
                titles: batch,
                prop: 'categoryinfo|pageprops|categories|revisions',
                ppprop: 'hiddencat',
                rvprop: 'content',
                rvslots: 'main',
                cllimit: 'max',
                redirects: 1
            };

            var data = await callWithRetry(hiApi, 'get', reqParams);
            var query = (data && data.query) ? data.query : {};
            var normMap = Object.create(null);
            var redirMap = Object.create(null);

            if (Array.isArray(query.normalized)) {
                for (var n = 0; n < query.normalized.length; n++) {
                    normMap[query.normalized[n].from] = query.normalized[n].to;
                }
            }
            if (Array.isArray(query.redirects)) {
                for (var r = 0; r < query.redirects.length; r++) {
                    redirMap[query.redirects[r].from] = query.redirects[r].to;
                }
            }

            var pages = query.pages || {};
            var pageKeys = Object.keys(pages);
            var metaByTitle = Object.create(null);

            for (var p = 0; p < pageKeys.length; p++) {
                var pg = pages[pageKeys[p]];
                if (!pg || !pg.title) {
                    continue;
                }
                var rev = (Array.isArray(pg.revisions) && pg.revisions.length > 0) ? pg.revisions[0] : null;
                var wt = extractWikitextFromRevision(rev);
                var softRedirTarget = null;
                if (wt) {
                    var softMatch = wt.match(config.CAT_REDIRECT_TEMPLATE_REGEX);
                    if (softMatch && softMatch[1]) {
                        softRedirTarget = categoryFilter.normalizeCategoryTitle(softMatch[1]);
                    }
                }

                var catInfo = pg.categoryinfo || {};
                var pageProps = pg.pageprops || {};
                var isHidden = Boolean(
                    pageProps.hiddencat !== undefined ||
                    catInfo.hidden !== undefined
                );

                var parents = Array.isArray(pg.categories)
                    ? pg.categories.map(function (c) { return categoryFilter.normalizeCategoryTitle(c.title); }).filter(Boolean)
                    : [];

                var canonical = categoryFilter.normalizeCategoryTitle(pg.title);
                var meta = {
                    title: canonical,
                    canonicalTitle: canonical,
                    ns: pg.ns !== undefined ? pg.ns : 14,
                    missing: pg.missing !== undefined,
                    redirectTarget: softRedirTarget,
                    hidden: isHidden,
                    parents: parents
                };

                metaByTitle[pg.title] = meta;
                metaByTitle[canonical] = meta;
                result[canonical] = meta;
            }

            // Paginate clcontinue if any category had > 500 parent categories
            var cont = data && data.continue;
            while (cont && cont.clcontinue) {
                var nextData = await callWithRetry(hiApi, 'get', Object.assign({
                    action: 'query',
                    titles: batch,
                    prop: 'categories',
                    cllimit: 'max',
                    redirects: 1
                }, cont));
                var nextPages = (nextData && nextData.query && nextData.query.pages) ? nextData.query.pages : {};
                var nextKeys = Object.keys(nextPages);
                for (var np = 0; np < nextKeys.length; np++) {
                    var nPg = nextPages[nextKeys[np]];
                    if (!nPg || !nPg.title) {
                        continue;
                    }
                    var nCanon = categoryFilter.normalizeCategoryTitle(nPg.title);
                    var targetMeta = result[nCanon];
                    if (targetMeta && Array.isArray(nPg.categories)) {
                        for (var nc = 0; nc < nPg.categories.length; nc++) {
                            var parentNorm = categoryFilter.normalizeCategoryTitle(nPg.categories[nc].title);
                            if (parentNorm && targetMeta.parents.indexOf(parentNorm) === -1) {
                                targetMeta.parents.push(parentNorm);
                            }
                        }
                    }
                }
                cont = nextData && nextData.continue;
            }

            // Map requested batch titles (handling hard redirects via query.redirects)
            for (var q = 0; q < batch.length; q++) {
                var reqTitle = batch[q];
                var step1 = normMap[reqTitle] || reqTitle;
                var step2 = redirMap[step1] || step1;
                var targetNorm = categoryFilter.normalizeCategoryTitle(step2);
                var resolvedMeta = metaByTitle[step2] || metaByTitle[targetNorm] || result[targetNorm];

                if (redirMap[step1] && resolvedMeta) {
                    result[reqTitle] = {
                        title: reqTitle,
                        canonicalTitle: resolvedMeta.canonicalTitle,
                        ns: resolvedMeta.ns,
                        missing: resolvedMeta.missing,
                        redirectTarget: resolvedMeta.canonicalTitle,
                        hidden: resolvedMeta.hidden,
                        parents: resolvedMeta.parents
                    };
                } else if (resolvedMeta) {
                    result[reqTitle] = resolvedMeta;
                }
                if (enableCache && result[reqTitle]) {
                    catMetaCache.set(reqTitle, result[reqTitle]);
                }
            }

            if (enableCache) {
                var metaCanonicalKeys = Object.keys(result);
                for (var mk = 0; mk < metaCanonicalKeys.length; mk++) {
                    var cKey = metaCanonicalKeys[mk];
                    if (result[cKey] && !catMetaCache.has(cKey)) {
                        catMetaCache.set(cKey, result[cKey]);
                    }
                }
            }
        }

        return result;
    }

    async function fetchForeignCategories(srcWiki, srcTitle) {
        if (!getForeignApi) {
            throw new Error('getForeignApi is not configured');
        }
        var api = getForeignApi(srcWiki);
        var categories = [];
        var cont = null;

        while (true) {
            var params = Object.assign({
                action: 'query',
                titles: srcTitle,
                prop: 'categories',
                clshow: '!hidden',
                cllimit: 'max',
                redirects: 1
            }, cont || {});

            var data = await callWithRetry(api, 'get', params);
            var pages = (data && data.query && data.query.pages) ? data.query.pages : {};
            var keys = Object.keys(pages);
            var fPage = keys.length > 0 ? pages[keys[0]] : null;

            if (!fPage || fPage.missing !== undefined) {
                return [];
            }

            if (Array.isArray(fPage.categories)) {
                for (var i = 0; i < fPage.categories.length; i++) {
                    var cTitle = fPage.categories[i].title;
                    if (cTitle && categories.indexOf(cTitle) === -1) {
                        categories.push(cTitle);
                    }
                }
            }

            if (!data || !data.continue || !data.continue.clcontinue) {
                break;
            }
            cont = data.continue;
        }

        return categories;
    }

    function resolveEntityForQid(reqQid, entities, topLevelRedirects) {
        var visited = Object.create(null);
        var curr = reqQid;

        for (var hop = 0; hop < 6; hop++) {
            if (!curr || Object.prototype.hasOwnProperty.call(visited, curr)) {
                break;
            }
            visited[curr] = true;

            if (topLevelRedirects) {
                if (Array.isArray(topLevelRedirects)) {
                    var redObj = topLevelRedirects.find(function (r) { return r && r.from === curr; });
                    if (redObj && redObj.to) {
                        curr = redObj.to;
                        continue;
                    }
                } else if (topLevelRedirects[curr] && topLevelRedirects[curr].to) {
                    curr = topLevelRedirects[curr].to;
                    continue;
                }
            }

            var direct = entities[curr];
            if (direct) {
                if (direct.redirects && direct.redirects.to && direct.redirects.to !== curr) {
                    curr = direct.redirects.to;
                    continue;
                }
                if (direct.missing === undefined) {
                    return direct;
                }
            }

            // Scan entities for embedded .redirects.from === curr
            var eKeys = Object.keys(entities);
            var redirectedTo = null;
            for (var i = 0; i < eKeys.length; i++) {
                var ent = entities[eKeys[i]];
                if (ent && ent.redirects && ent.redirects.from === curr) {
                    redirectedTo = ent.redirects.to || ent.id || eKeys[i];
                    break;
                }
            }
            if (redirectedTo) {
                curr = redirectedTo;
                continue;
            }

            break;
        }

        return null;
    }

    async function fetchWikidataEntitiesByQids(qids, siteFilter) {
        var result = Object.create(null);
        if (!Array.isArray(qids) || qids.length === 0) {
            return result;
        }

        var uniqueQids = [];
        var seen = Object.create(null);
        for (var i = 0; i < qids.length; i++) {
            var q = String(qids[i] || '').trim();
            if (q && !Object.prototype.hasOwnProperty.call(seen, q)) {
                seen[q] = true;
                uniqueQids.push(q);
            }
        }

        for (var b = 0; b < uniqueQids.length; b += config.BATCH_SIZE) {
            var batch = uniqueQids.slice(b, b + config.BATCH_SIZE);
            var params = {
                action: 'wbgetentities',
                ids: batch,
                props: 'sitelinks',
                redirects: 'yes'
            };
            if (siteFilter) {
                params.sitefilter = siteFilter;
            }

            var data = await callWithRetry(wdApi, 'get', params);
            var entities = (data && data.entities) ? data.entities : {};
            var redirects = (data && data.redirects) ? data.redirects : null;

            for (var j = 0; j < batch.length; j++) {
                var reqQid = batch[j];
                var resolved = resolveEntityForQid(reqQid, entities, redirects);
                if (resolved) {
                    result[reqQid] = resolved;
                }
            }
        }

        return result;
    }

    function normalizeForeignTitleKey(title) {
        return String(title || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
    }

    async function fetchWikidataCategoryMappings(site, catTitles, cache) {
        var activeCache = cache || defaultCatCache;
        var results = Object.create(null);
        if (!Array.isArray(catTitles) || catTitles.length === 0) {
            return results;
        }

        var uncached = [];
        var uncachedSeen = Object.create(null);

        for (var i = 0; i < catTitles.length; i++) {
            var raw = catTitles[i];
            var normKey = normalizeForeignTitleKey(raw);
            var cacheKey = site + '|' + normKey;

            var cachedVal = null;
            var hasCached = false;
            if (activeCache instanceof Map) {
                hasCached = activeCache.has(cacheKey);
                cachedVal = hasCached ? activeCache.get(cacheKey) : null;
            } else if (Object.prototype.hasOwnProperty.call(activeCache, cacheKey)) {
                hasCached = true;
                cachedVal = activeCache[cacheKey];
            }

            if (hasCached) {
                results[raw] = cachedVal || { hiTitle: null, isNs14: false };
            } else if (!Object.prototype.hasOwnProperty.call(uncachedSeen, normKey)) {
                uncachedSeen[normKey] = true;
                uncached.push(normKey);
            }
        }

        for (var b = 0; b < uncached.length; b += config.BATCH_SIZE) {
            var batch = uncached.slice(b, b + config.BATCH_SIZE);
            var data = await callWithRetry(wdApi, 'get', {
                action: 'wbgetentities',
                sites: site,
                titles: batch,
                props: 'sitelinks',
                sitefilter: site + '|hiwiki',
                redirects: 'yes'
            });

            var entities = (data && data.entities) ? data.entities : {};
            var normMap = Object.create(null);
            if (Array.isArray(data && data.normalized)) {
                for (var n = 0; n < data.normalized.length; n++) {
                    normMap[normalizeForeignTitleKey(data.normalized[n].to)] = normalizeForeignTitleKey(data.normalized[n].from);
                }
            }

            var entityKeys = Object.keys(entities);
            var mappedByNormSource = Object.create(null);

            for (var k = 0; k < entityKeys.length; k++) {
                var ent = entities[entityKeys[k]];
                if (!ent || !ent.sitelinks || !ent.sitelinks[site]) {
                    continue;
                }
                var srcTitle = normalizeForeignTitleKey(ent.sitelinks[site].title);
                var hiLink = ent.sitelinks.hiwiki;
                var hiTitle = (hiLink && hiLink.title) ? hiLink.title : null;
                var entry = {
                    hiTitle: hiTitle,
                    isNs14: hiTitle ? categoryFilter.isCategoryNamespaceTitle(hiTitle) : false
                };
                mappedByNormSource[srcTitle] = entry;
                if (normMap[srcTitle]) {
                    mappedByNormSource[normMap[srcTitle]] = entry;
                }
                if (ent.id && activeCache === defaultCatCache) {
                    if (!qidToCatCacheKeys.has(ent.id)) {
                        qidToCatCacheKeys.set(ent.id, new Set());
                    }
                    qidToCatCacheKeys.get(ent.id).add(site + '|' + srcTitle);
                    if (normMap[srcTitle]) {
                        qidToCatCacheKeys.get(ent.id).add(site + '|' + normMap[srcTitle]);
                    }
                }
            }

            for (var u = 0; u < batch.length; u++) {
                var reqNorm = batch[u];
                var entryRes = mappedByNormSource[reqNorm] || { hiTitle: null, isNs14: false };
                var cKey = site + '|' + reqNorm;
                if (activeCache instanceof Map) {
                    activeCache.set(cKey, entryRes);
                } else {
                    activeCache[cKey] = entryRes;
                }
            }
        }

        // Populate results for all originally requested titles
        for (var r = 0; r < catTitles.length; r++) {
            var orig = catTitles[r];
            if (!Object.prototype.hasOwnProperty.call(results, orig)) {
                var cKey2 = site + '|' + normalizeForeignTitleKey(orig);
                var val = (activeCache instanceof Map) ? activeCache.get(cKey2) : activeCache[cKey2];
                results[orig] = val || { hiTitle: null, isNs14: false };
            }
        }

        return results;
    }

    function extractOrderedPagesFromQuery(queryObj, batch) {
        var pagesObj = (queryObj && queryObj.pages) ? queryObj.pages : {};
        var normMap = Object.create(null);
        var redirMap = Object.create(null);
        if (Array.isArray(queryObj && queryObj.normalized)) {
            for (var nm = 0; nm < queryObj.normalized.length; nm++) {
                if (queryObj.normalized[nm] && queryObj.normalized[nm].from && queryObj.normalized[nm].to) {
                    normMap[queryObj.normalized[nm].from] = queryObj.normalized[nm].to;
                }
            }
        }
        if (Array.isArray(queryObj && queryObj.redirects)) {
            for (var rd = 0; rd < queryObj.redirects.length; rd++) {
                if (queryObj.redirects[rd] && queryObj.redirects[rd].from && queryObj.redirects[rd].to) {
                    redirMap[queryObj.redirects[rd].from] = queryObj.redirects[rd].to;
                }
            }
        }

        var pageByTitle = Object.create(null);
        var pageKeys = Object.keys(pagesObj);
        for (var pk = 0; pk < pageKeys.length; pk++) {
            var rawPg = pagesObj[pageKeys[pk]];
            if (rawPg && rawPg.title) {
                pageByTitle[rawPg.title] = rawPg;
            }
        }

        // Preserve user's batch input order instead of sorting by numeric pageid
        var orderedPages = [];
        var seenPageSet = new Set();
        var batchToFinalTitle = Object.create(null);
        for (var bi = 0; bi < batch.length; bi++) {
            var currName = batch[bi];
            for (var hop = 0; hop < 5; hop++) {
                var nextName = normMap[currName] || redirMap[currName];
                if (!nextName || nextName === currName) {
                    break;
                }
                currName = nextName;
            }
            var matchedPg = pageByTitle[currName] || pageByTitle[batch[bi]] || null;
            if (matchedPg) {
                if (matchedPg.title) {
                    batchToFinalTitle[batch[bi]] = matchedPg.title;
                }
                if (!seenPageSet.has(matchedPg)) {
                    seenPageSet.add(matchedPg);
                    orderedPages.push(matchedPg);
                }
            }
        }
        for (var fk = 0; fk < pageKeys.length; fk++) {
            var fallbackPg = pagesObj[pageKeys[fk]];
            if (fallbackPg && !seenPageSet.has(fallbackPg)) {
                seenPageSet.add(fallbackPg);
                orderedPages.push(fallbackPg);
            }
        }
        return { orderedPages: orderedPages, batchToFinalTitle: batchToFinalTitle };
    }

    async function executeBatchPreFilter(titles, options) {
        var opts = options || {};
        var wikiMode = opts.wikiMode || 'fallback';
        var enabledSites = (wikiMode === 'enonly')
            ? ['enwiki']
            : (Array.isArray(opts.enabledSites) && opts.enabledSites.length > 0
                ? opts.enabledSites
                : config.PRIMARY_WIKI_SOURCES.map(function (w) { return w.site; }));

        var cleanInput = Array.isArray(titles)
            ? titles.map(wikitextMod.normalizePageTitle).filter(Boolean)
            : wikitextMod.cleanPageList(String(titles || ''));

        var dedupInput = [];
        var seenInput = Object.create(null);
        for (var i = 0; i < cleanInput.length; i++) {
            if (!Object.prototype.hasOwnProperty.call(seenInput, cleanInput[i])) {
                seenInput[cleanInput[i]] = true;
                dedupInput.push(cleanInput[i]);
            }
        }

        var valid = [];
        var seenValid = Object.create(null);
        var rejected = [];
        var titleToQid = Object.create(null);
        var entitiesByQid = Object.create(null);
        var siteFilter = enabledSites.join('|');

        for (var b = 0; b < dedupInput.length; b += config.BATCH_SIZE) {
            var batch = dedupInput.slice(b, b + config.BATCH_SIZE);
            var hiData = await callWithRetry(hiApi, 'get', {
                action: 'query',
                titles: batch,
                prop: 'pageprops',
                ppprop: 'wikibase_item',
                redirects: 1
            });

            var extracted = extractOrderedPagesFromQuery(hiData && hiData.query, batch);
            var orderedPages = extracted.orderedPages;

            // Preserve ordered candidate list + qid -> Set<title> (no overwrite or duplication)
            var qidToTitles = new Map();
            var qidList = [];
            var qidSeen = Object.create(null);
            var orderedWithQid = [];

            for (var p = 0; p < orderedPages.length; p++) {
                var pg = orderedPages[p];
                if (!pg) {
                    continue;
                }
                var pgTitle = pg.title || ('page#' + p);
                if (pg.invalid !== undefined) {
                    rejected.push({ title: pgTitle, reason: 'अमान्य शीर्षक' });
                } else if (pg.missing !== undefined) {
                    rejected.push({ title: pgTitle, reason: 'पृष्ठ अनुपस्थित' });
                } else if (pg.pageprops && pg.pageprops.wikibase_item) {
                    var q = pg.pageprops.wikibase_item;
                    if (!qidToTitles.has(q)) {
                        qidToTitles.set(q, new Set());
                    }
                    if (!qidToTitles.get(q).has(pgTitle)) {
                        qidToTitles.get(q).add(pgTitle);
                        orderedWithQid.push({ title: pgTitle, qid: q });
                    }
                    if (!Object.prototype.hasOwnProperty.call(qidSeen, q)) {
                        qidSeen[q] = true;
                        qidList.push(q);
                    }
                } else {
                    rejected.push({ title: pgTitle, reason: 'विकीडेटा से असंबद्ध' });
                }
            }

            if (qidList.length > 0) {
                var resolvedEntities = await fetchWikidataEntitiesByQids(qidList, siteFilter);
                var qidLinkStatus = Object.create(null);

                for (var qIdx = 0; qIdx < qidList.length; qIdx++) {
                    var currQid = qidList[qIdx];
                    var ent = resolvedEntities[currQid];
                    if (ent) {
                        entitiesByQid[currQid] = ent;
                        if (ent.id && ent.id !== currQid) {
                            entitiesByQid[ent.id] = ent;
                        }
                    }
                    var sitelinks = (ent && ent.sitelinks) ? ent.sitelinks : {};
                    var hasValidLink = false;

                    for (var s = 0; s < enabledSites.length; s++) {
                        if (sitelinks[enabledSites[s]] && sitelinks[enabledSites[s]].title) {
                            hasValidLink = true;
                            break;
                        }
                    }
                    qidLinkStatus[currQid] = {
                        hasValidLink: hasValidLink,
                        resolvedId: (ent && ent.id) ? ent.id : currQid
                    };
                }

                for (var cIdx = 0; cIdx < orderedWithQid.length; cIdx++) {
                    var item = orderedWithQid[cIdx];
                    var st = qidLinkStatus[item.qid];
                    if (st && st.hasValidLink) {
                        if (!Object.prototype.hasOwnProperty.call(seenValid, item.title)) {
                            seenValid[item.title] = true;
                            valid.push(item.title);
                        }
                        titleToQid[item.title] = st.resolvedId;
                    } else {
                        rejected.push({
                            title: item.title,
                            reason: item.qid + ' पर अन्य भाषा कड़ी अनुपलब्ध'
                        });
                    }
                }
            }
        }

        return {
            valid: valid,
            rejected: rejected,
            titleToQid: titleToQid,
            entitiesByQid: entitiesByQid,
            siteFilter: siteFilter
        };
    }

    async function prefetchBatchContext(titles, siteFilter, hintEntities) {
        var list = Array.isArray(titles)
            ? titles.map(wikitextMod.normalizePageTitle).filter(Boolean)
            : wikitextMod.cleanPageList(String(titles || ''));

        var dedup = [];
        var seen = Object.create(null);
        for (var i = 0; i < list.length; i++) {
            if (!Object.prototype.hasOwnProperty.call(seen, list[i])) {
                seen[list[i]] = true;
                dedup.push(list[i]);
            }
        }

        var titleToQid = Object.create(null);
        var entitiesByQid = Object.create(null);
        if (dedup.length === 0) {
            return { titleToQid: titleToQid, entitiesByQid: entitiesByQid, siteFilter: siteFilter || '' };
        }

        function getHintEntity(q) {
            if (!hintEntities) {
                return null;
            }
            return (hintEntities instanceof Map)
                ? hintEntities.get(q)
                : (Object.prototype.hasOwnProperty.call(hintEntities, q) ? hintEntities[q] : null);
        }

        for (var b = 0; b < dedup.length; b += config.BATCH_SIZE) {
            var batch = dedup.slice(b, b + config.BATCH_SIZE);
            var hiData = await callWithRetry(hiApi, 'get', {
                action: 'query',
                titles: batch,
                prop: 'pageprops',
                ppprop: 'wikibase_item',
                redirects: 1
            });

            var extracted = extractOrderedPagesFromQuery(hiData && hiData.query, batch);
            var orderedPages = extracted.orderedPages;
            var missingQids = [];
            var qidSeen = Object.create(null);

            for (var p = 0; p < orderedPages.length; p++) {
                var pg = orderedPages[p];
                if (!pg || pg.missing !== undefined || pg.invalid !== undefined) {
                    continue;
                }
                var q = pg.pageprops && pg.pageprops.wikibase_item;
                if (!q) {
                    continue;
                }
                if (pg.title) {
                    titleToQid[pg.title] = q;
                }
                var hintEnt = getHintEntity(q);
                if (hintEnt) {
                    entitiesByQid[q] = hintEnt;
                } else if (!Object.prototype.hasOwnProperty.call(qidSeen, q)) {
                    qidSeen[q] = true;
                    missingQids.push(q);
                }
            }

            for (var bi = 0; bi < batch.length; bi++) {
                var resolvedTitle = extracted.batchToFinalTitle[batch[bi]];
                if (resolvedTitle && titleToQid[resolvedTitle]) {
                    titleToQid[batch[bi]] = titleToQid[resolvedTitle];
                }
            }

            if (missingQids.length > 0) {
                var fetched = await fetchWikidataEntitiesByQids(missingQids, siteFilter);
                var fKeys = Object.keys(fetched);
                for (var fk = 0; fk < fKeys.length; fk++) {
                    var reqQ = fKeys[fk];
                    var fEnt = fetched[reqQ];
                    if (fEnt) {
                        entitiesByQid[reqQ] = fEnt;
                        if (fEnt.id && fEnt.id !== reqQ) {
                            entitiesByQid[fEnt.id] = fEnt;
                        }
                    }
                }
            }
        }

        return {
            titleToQid: titleToQid,
            entitiesByQid: entitiesByQid,
            siteFilter: siteFilter || ''
        };
    }

    async function editPage(editOpts) {
        var p = editOpts || {};
        var params = {
            action: 'edit',
            title: p.title,
            text: p.text,
            summary: p.summary,
            assert: 'user',
            maxlag: defaultMaxlag
        };
        if (p.basetimestamp) {
            params.basetimestamp = p.basetimestamp;
        }
        if (p.starttimestamp) {
            params.starttimestamp = p.starttimestamp;
        }
        if (p.minor === true) {
            params.minor = true;
        }

        var res = await callWithRetry(hiApi, 'postWithEditToken', params);
        return (res && res.edit) ? res.edit : res;
    }

    function buildCreateCategoryPayload(hiCatTitle, wikitext, summary) {
        var normTitle = categoryFilter.normalizeCategoryTitle(hiCatTitle);
        var toolTag = config.TOOL_SUMMARY_TAG || '';
        return {
            action: 'edit',
            title: normTitle,
            text: typeof wikitext === 'string' ? wikitext : '',
            summary: summary || ('नई हिंदी श्रेणी निर्मित' + toolTag),
            createonly: true,
            assert: 'user',
            maxlag: defaultMaxlag
        };
    }

    async function createCategory(hiCatTitle, wikitext, summary) {
        var payload = buildCreateCategoryPayload(hiCatTitle, wikitext, summary);
        var res = await callWithRetry(hiApi, 'postWithEditToken', payload);
        catMetaCache.delete(categoryFilter.normalizeCategoryTitle(hiCatTitle));
        return (res && res.edit) ? res.edit : res;
    }

    function buildAddSitelinkPayload(qid, site, title, summary) {
        var normTitle = categoryFilter.normalizeCategoryTitle(title);
        var toolTag = config.TOOL_SUMMARY_TAG || '';
        return {
            action: 'wbsetsitelink',
            id: qid,
            linksite: site || 'hiwiki',
            linktitle: normTitle,
            summary: summary || ('[[:' + normTitle + ']] की ' + (site || 'hiwiki') + ' श्रेणी कड़ी जोड़ी गई' + toolTag),
            assert: 'user',
            maxlag: defaultMaxlag
        };
    }

    async function addWikidataSitelink(qid, site, title, summary) {
        var payload = buildAddSitelinkPayload(qid, site, title, summary);
        var res = await callWithRetry(wdApi, 'postWithEditToken', payload);
        if ((!site || site === 'hiwiki') && qid && qidToCatCacheKeys.has(qid)) {
            qidToCatCacheKeys.get(qid).forEach(function (ck) {
                defaultCatCache.delete(ck);
            });
            qidToCatCacheKeys.delete(qid);
        }
        return res;
    }

    async function loadUserIgnoreConfig(username) {
        if (!username || !String(username).trim()) {
            return [];
        }
        var pageTitle = 'सदस्य:' + String(username).trim() + config.USER_IGNORE_PAGE_SUFFIX;
        var data = await fetchPageFullData(pageTitle);
        if (data.missing || !data.wikitext) {
            return [];
        }
        try {
            var parsed = JSON.parse(data.wikitext);
            if (Array.isArray(parsed)) {
                return parsed.map(function (x) { return String(x || '').trim(); }).filter(Boolean);
            }
            if (parsed && Array.isArray(parsed.ignore)) {
                return parsed.ignore.map(function (x) { return String(x || '').trim(); }).filter(Boolean);
            }
        } catch (e) {
            return [];
        }
        return [];
    }

    async function saveUserIgnoreConfig(username, ignoreList) {
        if (!username || !String(username).trim()) {
            throw new Error('ऑन-विकी अनदेखी सूची सहेजने के लिए लॉग-इन आवश्यक है');
        }
        var pageTitle = 'सदस्य:' + String(username).trim() + config.USER_IGNORE_PAGE_SUFFIX;
        var cleaned = Array.isArray(ignoreList)
            ? ignoreList.map(function (x) { return String(x || '').trim(); }).filter(Boolean)
            : [];
        var jsonText = JSON.stringify(cleaned, null, 2);
        var toolTag = config.TOOL_SUMMARY_TAG || '';
        return await editPage({
            title: pageTitle,
            text: jsonText,
            summary: 'कस्टम अनदेखी सूची अद्यतन (' + cleaned.length + ' प्रविष्टियाँ)' + toolTag,
            minor: false
        });
    }

    async function fetchJson(url) {
        if (!fetchFn) {
            throw new Error('fetch उपलब्ध नहीं है');
        }
        var resp = await fetchFn(url, {
            headers: { Accept: 'application/json' }
        });
        if (!resp || (resp.ok === false)) {
            throw new Error('HTTP त्रुटि: ' + (resp ? resp.status : 'unknown'));
        }
        return await resp.json();
    }

    return {
        hiApi: hiApi,
        wdApi: wdApi,
        queryAll: queryAll,
        fetchPageFullData: fetchPageFullData,
        fetchCategoryMetadataBatch: fetchCategoryMetadataBatch,
        fetchForeignCategories: fetchForeignCategories,
        fetchWikidataEntitiesByQids: fetchWikidataEntitiesByQids,
        fetchWikidataCategoryMappings: fetchWikidataCategoryMappings,
        executeBatchPreFilter: executeBatchPreFilter,
        prefetchBatchContext: prefetchBatchContext,
        editPage: editPage,
        buildCreateCategoryPayload: buildCreateCategoryPayload,
        createCategory: createCategory,
        buildAddSitelinkPayload: buildAddSitelinkPayload,
        addWikidataSitelink: addWikidataSitelink,
        loadUserIgnoreConfig: loadUserIgnoreConfig,
        saveUserIgnoreConfig: saveUserIgnoreConfig,
        fetchJson: fetchJson,
        extractApiErrorInfo: extractApiErrorInfo
    };
}

/* @catsync-exports-start */
module.exports = {
    createApiClient: createApiClient,
    extractApiErrorInfo: extractApiErrorInfo,
    isTransientApiError: isTransientApiError
};
/* @catsync-exports-end */
