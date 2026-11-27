'use strict';

/* @catsync-imports-start */
var defaultConfig = require('./config');
var wikitextMod = require('./wikitext');
var categoryFilter = require('./categoryFilter');
var healthAuditMod = require('./healthAudit');
/* @catsync-imports-end */

function defaultCancellableSleep(ms, isStoppedFn) {
    if (ms <= 0) {
        return Promise.resolve();
    }
    return new Promise(function (resolve) {
        var remaining = ms;
        var step = 100;
        function tick() {
            if (isStoppedFn && isStoppedFn()) {
                resolve();
                return;
            }
            if (remaining <= 0) {
                resolve();
                return;
            }
            var wait = remaining < step ? remaining : step;
            remaining -= wait;
            setTimeout(tick, wait);
        }
        tick();
    });
}

function createSyncEngine(deps) {
    var options = deps || {};
    var apiClient = options.apiClient;
    var cfg = options.config || defaultConfig;
    var customSleepFn = options.sleepFn || null;

    function resolveActiveWikis(wikiMode, enabledSites) {
        if (wikiMode === 'enonly') {
            return cfg.PRIMARY_WIKI_SOURCES.filter(function (w) { return w.site === 'enwiki'; });
        }
        if (Array.isArray(enabledSites) && enabledSites.length > 0) {
            var enabledMap = Object.create(null);
            for (var i = 0; i < enabledSites.length; i++) {
                enabledMap[enabledSites[i]] = true;
            }
            var filtered = cfg.ALL_WIKI_SOURCES.filter(function (w) {
                return Object.prototype.hasOwnProperty.call(enabledMap, w.site);
            });
            if (filtered.length > 0) {
                return filtered;
            }
        }
        return cfg.PRIMARY_WIKI_SOURCES.slice();
    }

    function detectMaintenanceTemplatesPresent(wikitext) {
        var found = [];
        var text = typeof wikitext === 'string' ? wikitext : '';
        if (!text) {
            return found;
        }
        var templates = cfg.MAINTENANCE_TEMPLATES || [];
        for (var i = 0; i < templates.length; i++) {
            var name = templates[i];
            var escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\ /g, '[ _]+');
            var rx = new RegExp('\\{\\{\\s*(?:(?:साँचा|Template)\\s*:\\s*)?' + escaped + '\\s*(?:\\|[^}]*)?\\}\\}', 'i');
            if (rx.test(text)) {
                found.push(name);
            }
        }
        return found;
    }

    function buildPreviewWikitext(originalWikitext, ns, selectedCatTitles, opts) {
        var workText = originalWikitext;
        var appliedHealth = [];
        var removedTemplates = [];

        if (opts.applyHealthFixes && opts.healthAudit && opts.healthAudit.fixableCount > 0 && opts.healthAudit.proposedWikitext) {
            workText = opts.healthAudit.proposedWikitext;
            appliedHealth = opts.healthAudit.appliedFixes || [];
        }

        var insertRes = wikitextMod.insertCategoriesMosOrder(workText, selectedCatTitles, {
            ns: ns,
            defaultSort: opts.defaultSort || null,
            hasDocPage: opts.hasDocPage || false
        });
        workText = insertRes.wikitext;

        var totalCategoriesAfter = wikitextMod.extractExistingCategories(workText).length;
        if (opts.removeMaintenanceTemplates && totalCategoriesAfter >= 1) {
            var remRes = wikitextMod.removeMaintenanceTemplates(workText);
            workText = remRes.wikitext;
            removedTemplates = remRes.removed;
        }

        return {
            wikitext: workText,
            added: insertRes.added,
            defaultSortAdded: insertRes.defaultSortAdded || null,
            warnings: insertRes.warnings,
            reusedNoinclude: insertRes.reusedNoinclude,
            docSubpageRecommended: insertRes.docSubpageRecommended,
            appliedHealth: appliedHealth,
            removedTemplates: removedTemplates
        };
    }

    function readWdEntityFromCache(wdCache, qid, siteFilter) {
        if (!wdCache || !qid) {
            return { hit: false, entity: null };
        }
        var mapOrObj = wdCache;
        if (wdCache.map && typeof wdCache.siteFilter === 'string') {
            if (wdCache.siteFilter !== siteFilter) {
                return { hit: false, entity: null };
            }
            mapOrObj = wdCache.map;
        }
        if (mapOrObj instanceof Map) {
            return mapOrObj.has(qid) ? { hit: true, entity: mapOrObj.get(qid) } : { hit: false, entity: null };
        }
        if (Object.prototype.hasOwnProperty.call(mapOrObj, qid)) {
            return { hit: true, entity: mapOrObj[qid] };
        }
        return { hit: false, entity: null };
    }

    function writeWdEntityToCache(wdCache, qid, entity) {
        if (!wdCache || !qid) {
            return;
        }
        var mapOrObj = wdCache.map || wdCache;
        if (mapOrObj instanceof Map) {
            mapOrObj.set(qid, entity);
        } else {
            mapOrObj[qid] = entity;
        }
    }

    async function fetchWikiCategoriesAndMappings(srcWiki, categoryCache) {
        var fCats = await apiClient.fetchForeignCategories(srcWiki, srcWiki.title);
        if (!fCats || fCats.length === 0) {
            return { srcWiki: srcWiki, fCats: [], mappings: {} };
        }
        var mappings = await apiClient.fetchWikidataCategoryMappings(srcWiki.site, fCats, categoryCache);
        return { srcWiki: srcWiki, fCats: fCats, mappings: mappings };
    }

    function collectWikiCandidateInfo(srcWiki, fCats, mappings, existingSet, missingSeen) {
        var ns14Candidates = [];
        var sourceCatByHi = Object.create(null);
        var localRejected = [];
        var localMissing = [];

        for (var fc = 0; fc < fCats.length; fc++) {
            var fCat = fCats[fc];
            var mapping = mappings[fCat];
            if (!mapping || !mapping.hiTitle) {
                if (srcWiki.site === 'enwiki' && !Object.prototype.hasOwnProperty.call(missingSeen, fCat)) {
                    missingSeen[fCat] = true;
                    var suggestion = categoryFilter.suggestHindiCategory(fCat, Array.from(existingSet));
                    localMissing.push({
                        foreignTitle: fCat,
                        sourceWiki: srcWiki.site,
                        suggestedHiTitle: suggestion.suggestedTitle,
                        suggestedParents: suggestion.parents
                    });
                }
                continue;
            }

            if (!mapping.isNs14) {
                localRejected.push({
                    title: mapping.hiTitle,
                    code: 'not_ns14',
                    reason: 'विकीडेटा sitelink नामस्थान 14 (श्रेणी:) नहीं है'
                });
                continue;
            }

            var normHi = categoryFilter.normalizeCategoryTitle(mapping.hiTitle);
            if (normHi && ns14Candidates.indexOf(normHi) === -1) {
                ns14Candidates.push(normHi);
            }
            if (normHi && !sourceCatByHi[normHi]) {
                sourceCatByHi[normHi] = fCat;
            }
        }

        return {
            ns14Candidates: ns14Candidates,
            sourceCatByHi: sourceCatByHi,
            rejected: localRejected,
            missing: localMissing
        };
    }

    async function ensureCandidateMetadataLoaded(ns14List, combinedMetaMap, combinedParentMap) {
        if (!Array.isArray(ns14List) || ns14List.length === 0) {
            return;
        }
        var missingMeta = [];
        var seenMeta = Object.create(null);
        for (var i = 0; i < ns14List.length; i++) {
            var cand = ns14List[i];
            if (cand && !Object.prototype.hasOwnProperty.call(combinedMetaMap, cand) && !Object.prototype.hasOwnProperty.call(seenMeta, cand)) {
                seenMeta[cand] = true;
                missingMeta.push(cand);
            }
        }
        if (missingMeta.length > 0) {
            var fetchedMap = await apiClient.fetchCategoryMetadataBatch(missingMeta);
            var redirectTargetsToFetch = [];
            var candKeys = Object.keys(fetchedMap);
            for (var ck = 0; ck < candKeys.length; ck++) {
                var cm = fetchedMap[candKeys[ck]];
                if (
                    cm &&
                    cm.redirectTarget &&
                    !Object.prototype.hasOwnProperty.call(fetchedMap, cm.redirectTarget) &&
                    !Object.prototype.hasOwnProperty.call(combinedMetaMap, cm.redirectTarget) &&
                    redirectTargetsToFetch.indexOf(cm.redirectTarget) === -1
                ) {
                    redirectTargetsToFetch.push(cm.redirectTarget);
                }
            }
            if (redirectTargetsToFetch.length > 0) {
                var redirMetaMap = await apiClient.fetchCategoryMetadataBatch(redirectTargetsToFetch);
                Object.assign(fetchedMap, redirMetaMap);
            }
            Object.assign(combinedMetaMap, fetchedMap);
            var allMetaKeys = Object.keys(fetchedMap);
            for (var mk = 0; mk < allMetaKeys.length; mk++) {
                var mEntry = fetchedMap[allMetaKeys[mk]];
                if (mEntry && Array.isArray(mEntry.parents)) {
                    combinedParentMap[mEntry.canonicalTitle || allMetaKeys[mk]] = mEntry.parents.slice();
                }
            }
        }
    }

    async function analyzePage(hiTitle, runOpts) {
        var opts = runOpts || {};
        var cleanTitle = wikitextMod.normalizePageTitle(hiTitle) || String(hiTitle || '').trim();
        var wikiMode = opts.wikiMode || 'fallback';
        var activeWikis = resolveActiveWikis(wikiMode, opts.enabledSites);

        var pageData = await apiClient.fetchPageFullData(cleanTitle);
        var canonicalTitle = pageData.canonicalTitle || cleanTitle;

        if (pageData.invalid || pageData.missing) {
            return {
                title: cleanTitle,
                canonicalTitle: canonicalTitle,
                ns: pageData.ns || 0,
                qid: null,
                status: 'skipped',
                skipReason: pageData.invalid ? 'अमान्य शीर्षक' : 'पृष्ठ अनुपस्थित',
                guards: { allowBot: true, isRedirect: false, isDisambiguation: false },
                existingCategories: [],
                proposedCategories: [],
                rejectedCategories: [],
                missingInHindi: [],
                healthAudit: { issues: [], fixableCount: 0, proposedWikitext: pageData.wikitext || '', appliedFixes: [] },
                maintenanceTemplatesFound: [],
                defaultSort: { existing: null, suggested: null },
                originalWikitext: pageData.wikitext || '',
                proposedWikitext: pageData.wikitext || '',
                diffLines: [],
                basetimestamp: pageData.basetimestamp,
                starttimestamp: pageData.starttimestamp,
                editSummary: '',
                warnings: []
            };
        }

        var guards = wikitextMod.parsePageGuards(pageData.wikitext, {
            isRedirect: pageData.redirect,
            isDisambiguation: pageData.disambiguation,
            scriptUser: opts.scriptUser
        });

        var existingCategories = pageData.categories && pageData.categories.length > 0
            ? pageData.categories.map(categoryFilter.normalizeCategoryTitle)
            : wikitextMod.extractExistingCategories(pageData.wikitext).map(function (c) { return c.title; });

        var siteFilter = activeWikis.map(function (w) { return w.site; }).join('|');
        var needsWikidata = Boolean(guards.allowBot && !guards.isRedirect && !guards.isDisambiguation && pageData.qid);
        var cachedWd = needsWikidata
            ? readWdEntityFromCache(opts.wdEntityCache, pageData.qid, siteFilter)
            : { hit: true, entity: null };

        var existingMetaPromise = existingCategories.length > 0
            ? apiClient.fetchCategoryMetadataBatch(existingCategories)
            : Promise.resolve({});
        var wdEntityPromise = (needsWikidata && !cachedWd.hit)
            ? apiClient.fetchWikidataEntitiesByQids([pageData.qid], siteFilter)
            : Promise.resolve(null);

        var parallelPair = await Promise.all([existingMetaPromise, wdEntityPromise]);
        var existingMetaMap = parallelPair[0] || {};
        var ent = cachedWd.hit
            ? cachedWd.entity
            : ((parallelPair[1] && parallelPair[1][pageData.qid]) || null);
        if (needsWikidata && !cachedWd.hit && opts.wdEntityCache) {
            writeWdEntityToCache(opts.wdEntityCache, pageData.qid, ent);
        }

        var combinedMetaMap = Object.assign(Object.create(null), existingMetaMap);
        var combinedParentMap = Object.create(null);
        var exMetaKeys = Object.keys(existingMetaMap);
        for (var em = 0; em < exMetaKeys.length; em++) {
            var metaItem = existingMetaMap[exMetaKeys[em]];
            if (metaItem && Array.isArray(metaItem.parents)) {
                combinedParentMap[metaItem.canonicalTitle || exMetaKeys[em]] = metaItem.parents.slice();
            }
        }

        var healthAuditResult = healthAuditMod.auditPageCategories({
            wikitext: pageData.wikitext,
            categoryMetaMap: combinedMetaMap,
            parentMap: combinedParentMap
        });
        var maintenanceTemplatesFound = detectMaintenanceTemplatesPresent(pageData.wikitext);
        var existingDs = wikitextMod.detectDefaultSort(pageData.wikitext);
        var dsSuggestion = wikitextMod.suggestDefaultSort(canonicalTitle, pageData.wikitext, null);

        if (!guards.allowBot) {
            return {
                title: cleanTitle,
                canonicalTitle: canonicalTitle,
                ns: pageData.ns,
                qid: pageData.qid,
                status: 'blocked',
                skipReason: 'पृष्ठ {{nobots}} / {{bots}} द्वारा संपादन हेतु निषिद्ध है',
                guards: guards,
                existingCategories: existingCategories,
                proposedCategories: [],
                rejectedCategories: [],
                missingInHindi: [],
                healthAudit: healthAuditResult,
                maintenanceTemplatesFound: maintenanceTemplatesFound,
                defaultSort: { existing: existingDs.value, suggested: dsSuggestion.suggested },
                originalWikitext: pageData.wikitext,
                proposedWikitext: pageData.wikitext,
                diffLines: [],
                basetimestamp: pageData.basetimestamp,
                starttimestamp: pageData.starttimestamp,
                editSummary: '',
                warnings: ['{{nobots}} / {{bots}} निषेध सक्रिय']
            };
        }

        if (guards.isRedirect || guards.isDisambiguation) {
            return {
                title: cleanTitle,
                canonicalTitle: canonicalTitle,
                ns: pageData.ns,
                qid: pageData.qid,
                status: 'skipped',
                skipReason: guards.isRedirect ? 'पृष्ठ पुनर्निर्देशन (Redirect) है' : 'पृष्ठ बहुविकल्पी (Disambiguation) है',
                guards: guards,
                existingCategories: existingCategories,
                proposedCategories: [],
                rejectedCategories: [],
                missingInHindi: [],
                healthAudit: healthAuditResult,
                maintenanceTemplatesFound: maintenanceTemplatesFound,
                defaultSort: { existing: existingDs.value, suggested: dsSuggestion.suggested },
                originalWikitext: pageData.wikitext,
                proposedWikitext: pageData.wikitext,
                diffLines: [],
                basetimestamp: pageData.basetimestamp,
                starttimestamp: pageData.starttimestamp,
                editSummary: '',
                warnings: []
            };
        }

        if (!pageData.qid) {
            return {
                title: cleanTitle,
                canonicalTitle: canonicalTitle,
                ns: pageData.ns,
                qid: null,
                status: 'skipped',
                skipReason: 'विकीडेटा आइटम (QID) अनुपलब्ध है',
                guards: guards,
                existingCategories: existingCategories,
                proposedCategories: [],
                rejectedCategories: [],
                missingInHindi: [],
                healthAudit: healthAuditResult,
                maintenanceTemplatesFound: maintenanceTemplatesFound,
                defaultSort: { existing: existingDs.value, suggested: dsSuggestion.suggested },
                originalWikitext: pageData.wikitext,
                proposedWikitext: pageData.wikitext,
                diffLines: [],
                basetimestamp: pageData.basetimestamp,
                starttimestamp: pageData.starttimestamp,
                editSummary: '',
                warnings: []
            };
        }

        var resolvedQid = (ent && ent.id) ? ent.id : pageData.qid;
        var sitelinks = (ent && ent.sitelinks) ? ent.sitelinks : {};

        var availableWikis = [];
        for (var w = 0; w < activeWikis.length; w++) {
            var wInfo = activeWikis[w];
            if (sitelinks[wInfo.site] && sitelinks[wInfo.site].title) {
                availableWikis.push({
                    site: wInfo.site,
                    code: wInfo.code,
                    name: wInfo.name,
                    host: wInfo.host,
                    title: sitelinks[wInfo.site].title
                });
            }
        }

        if (availableWikis.length === 0) {
            return {
                title: cleanTitle,
                canonicalTitle: canonicalTitle,
                ns: pageData.ns,
                qid: resolvedQid,
                status: 'skipped',
                skipReason: 'अन्य भाषा विकिपीडिया कड़ी अनुपलब्ध है',
                guards: guards,
                existingCategories: existingCategories,
                proposedCategories: [],
                rejectedCategories: [],
                missingInHindi: [],
                healthAudit: healthAuditResult,
                maintenanceTemplatesFound: maintenanceTemplatesFound,
                defaultSort: { existing: existingDs.value, suggested: dsSuggestion.suggested },
                originalWikitext: pageData.wikitext,
                proposedWikitext: pageData.wikitext,
                diffLines: [],
                basetimestamp: pageData.basetimestamp,
                starttimestamp: pageData.starttimestamp,
                editSummary: '',
                warnings: []
            };
        }

        var existingSet = new Set(existingCategories);
        var proposedCategories = [];
        var rejectedCategories = [];
        var missingInHindi = [];
        var missingSeen = Object.create(null);
        var warnings = [];
        var usedWikiNames = [];

        function applyWikiCandidateStage(srcWiki, info) {
            for (var lm = 0; lm < info.missing.length; lm++) {
                missingInHindi.push(info.missing[lm]);
            }
            for (var lr = 0; lr < info.rejected.length; lr++) {
                rejectedCategories.push(info.rejected[lr]);
            }

            var addedFromThisWiki = 0;
            if (info.ns14Candidates.length > 0) {
                var filterRes = categoryFilter.filterCandidateCategories({
                    candidateTitles: info.ns14Candidates,
                    existingCats: Array.from(existingSet),
                    categoryMetaMap: combinedMetaMap,
                    parentMap: combinedParentMap,
                    customBlacklist: opts.customBlacklist || [],
                    pageTitle: canonicalTitle
                });

                for (var rj = 0; rj < filterRes.rejected.length; rj++) {
                    rejectedCategories.push(filterRes.rejected[rj]);
                }
                for (var wn = 0; wn < filterRes.warnings.length; wn++) {
                    if (warnings.indexOf(filterRes.warnings[wn]) === -1) {
                        warnings.push(filterRes.warnings[wn]);
                    }
                }

                for (var ac = 0; ac < filterRes.accepted.length; ac++) {
                    var accTitle = filterRes.accepted[ac];
                    if (!existingSet.has(accTitle)) {
                        existingSet.add(accTitle);
                        proposedCategories.push({
                            title: accTitle,
                            sourceWiki: srcWiki.name,
                            sourceSite: srcWiki.site,
                            sourceCat: info.sourceCatByHi[accTitle] || '',
                            selected: true
                        });
                        addedFromThisWiki++;
                    }
                }
            }

            if (addedFromThisWiki > 0) {
                usedWikiNames.push(srcWiki.name);
            }
            return addedFromThisWiki;
        }

        var catCache = opts.categoryCache || null;
        if (wikiMode === 'fallback') {
            var primaryRes = await fetchWikiCategoriesAndMappings(availableWikis[0], catCache);
            var primaryAdded = 0;
            if (primaryRes.fCats.length > 0) {
                var primaryInfo = collectWikiCandidateInfo(
                    primaryRes.srcWiki,
                    primaryRes.fCats,
                    primaryRes.mappings,
                    existingSet,
                    missingSeen
                );
                await ensureCandidateMetadataLoaded(primaryInfo.ns14Candidates, combinedMetaMap, combinedParentMap);
                primaryAdded = applyWikiCandidateStage(primaryRes.srcWiki, primaryInfo);
            }

            // BUG-10 FIX: Continue past first wiki when addedFromThisWiki === 0, prefetching fallbacks in parallel
            if (primaryAdded === 0 && availableWikis.length > 1) {
                var fallbackStages = await Promise.all(
                    availableWikis.slice(1).map(function (sw) {
                        return fetchWikiCategoriesAndMappings(sw, catCache);
                    })
                );
                var fallbackInfos = [];
                var allFallbackNs14 = [];
                for (var fs = 0; fs < fallbackStages.length; fs++) {
                    var fStage = fallbackStages[fs];
                    if (!fStage.fCats || fStage.fCats.length === 0) {
                        continue;
                    }
                    var fInfo = collectWikiCandidateInfo(
                        fStage.srcWiki,
                        fStage.fCats,
                        fStage.mappings,
                        existingSet,
                        missingSeen
                    );
                    fallbackInfos.push({ srcWiki: fStage.srcWiki, info: fInfo });
                    for (var fci = 0; fci < fInfo.ns14Candidates.length; fci++) {
                        allFallbackNs14.push(fInfo.ns14Candidates[fci]);
                    }
                }
                await ensureCandidateMetadataLoaded(allFallbackNs14, combinedMetaMap, combinedParentMap);
                for (var fi = 0; fi < fallbackInfos.length; fi++) {
                    var addedCount = applyWikiCandidateStage(fallbackInfos[fi].srcWiki, fallbackInfos[fi].info);
                    if (addedCount > 0) {
                        break;
                    }
                }
            }
        } else {
            var allStages = await Promise.all(
                availableWikis.map(function (sw) {
                    return fetchWikiCategoriesAndMappings(sw, catCache);
                })
            );
            var combinedInfos = [];
            var allCombinedNs14 = [];
            for (var cs = 0; cs < allStages.length; cs++) {
                var cStage = allStages[cs];
                if (!cStage.fCats || cStage.fCats.length === 0) {
                    continue;
                }
                var cInfo = collectWikiCandidateInfo(
                    cStage.srcWiki,
                    cStage.fCats,
                    cStage.mappings,
                    existingSet,
                    missingSeen
                );
                combinedInfos.push({ srcWiki: cStage.srcWiki, info: cInfo });
                for (var cci = 0; cci < cInfo.ns14Candidates.length; cci++) {
                    allCombinedNs14.push(cInfo.ns14Candidates[cci]);
                }
            }
            await ensureCandidateMetadataLoaded(allCombinedNs14, combinedMetaMap, combinedParentMap);
            for (var ci = 0; ci < combinedInfos.length; ci++) {
                applyWikiCandidateStage(combinedInfos[ci].srcWiki, combinedInfos[ci].info);
            }
        }

        var selectedTitles = proposedCategories.map(function (c) { return c.title; });
        var preview = buildPreviewWikitext(pageData.wikitext, pageData.ns, selectedTitles, {
            applyHealthFixes: Boolean(opts.applyHealthFixes),
            healthAudit: healthAuditResult,
            removeMaintenanceTemplates: Boolean(opts.removeMaintenanceTemplates),
            defaultSort: opts.applyDefaultSort ? dsSuggestion.suggested : null
        });

        for (var pw = 0; pw < preview.warnings.length; pw++) {
            if (warnings.indexOf(preview.warnings[pw]) === -1) {
                warnings.push(preview.warnings[pw]);
            }
        }

        var hasChanges = proposedCategories.length > 0 || (healthAuditResult.fixableCount > 0 && Boolean(opts.applyHealthFixes));
        var diffLines = wikitextMod.computeLineDiff(pageData.wikitext, preview.wikitext);
        var editSummary = wikitextMod.buildEditSummary(preview.added, usedWikiNames, {
            removedTemplates: preview.removedTemplates,
            healthFixes: preview.appliedHealth,
            defaultSort: preview.defaultSortAdded
        });

        return {
            title: cleanTitle,
            canonicalTitle: canonicalTitle,
            ns: pageData.ns,
            qid: resolvedQid,
            status: (proposedCategories.length > 0 || healthAuditResult.fixableCount > 0) ? 'ready' : 'skipped',
            skipReason: (proposedCategories.length > 0 || healthAuditResult.fixableCount > 0)
                ? null
                : 'जोड़ने हेतु कोई नई श्रेणी शेष नहीं है',
            guards: guards,
            existingCategories: existingCategories,
            proposedCategories: proposedCategories,
            rejectedCategories: rejectedCategories,
            missingInHindi: missingInHindi,
            healthAudit: healthAuditResult,
            maintenanceTemplatesFound: maintenanceTemplatesFound,
            defaultSort: { existing: existingDs.value, suggested: dsSuggestion.suggested },
            originalWikitext: pageData.wikitext,
            proposedWikitext: hasChanges ? preview.wikitext : pageData.wikitext,
            diffLines: diffLines,
            basetimestamp: pageData.basetimestamp,
            starttimestamp: pageData.starttimestamp,
            editSummary: editSummary,
            usedWikiNames: usedWikiNames,
            warnings: warnings
        };
    }

    async function saveAnalyzedPage(analysisResult, userSelection) {
        if (!analysisResult) {
            throw new Error('analysisResult अनुपलब्ध है');
        }
        var sel = userSelection || {};
        var selectedCats = Array.isArray(sel.selectedCategories) ? sel.selectedCategories : [];

        // Recompute strictly from userSelection (Zero Auto-Save guarantee)
        var preview = buildPreviewWikitext(analysisResult.originalWikitext, analysisResult.ns, selectedCats, {
            applyHealthFixes: Boolean(sel.applyHealthFixes),
            healthAudit: analysisResult.healthAudit,
            removeMaintenanceTemplates: Boolean(sel.removeMaintenanceTemplates),
            defaultSort: sel.defaultSort || null
        });

        if (preview.wikitext === analysisResult.originalWikitext) {
            return { result: 'NoChange', skipped: true };
        }

        // Determine source wiki names only for actually selected categories
        var sourceNames = [];
        var seenSource = Object.create(null);
        var proposedList = Array.isArray(analysisResult.proposedCategories) ? analysisResult.proposedCategories : [];
        var selectedNormSet = Object.create(null);
        for (var i = 0; i < preview.added.length; i++) {
            selectedNormSet[preview.added[i]] = true;
        }
        for (var p = 0; p < proposedList.length; p++) {
            var pc = proposedList[p];
            if (Object.prototype.hasOwnProperty.call(selectedNormSet, pc.title) && pc.sourceWiki) {
                if (!Object.prototype.hasOwnProperty.call(seenSource, pc.sourceWiki)) {
                    seenSource[pc.sourceWiki] = true;
                    sourceNames.push(pc.sourceWiki);
                }
            }
        }

        var summary = wikitextMod.buildEditSummary(preview.added, sourceNames, {
            removedTemplates: preview.removedTemplates,
            healthFixes: preview.appliedHealth,
            defaultSort: preview.defaultSortAdded
        });

        return await apiClient.editPage({
            title: analysisResult.canonicalTitle || analysisResult.title,
            text: preview.wikitext,
            basetimestamp: analysisResult.basetimestamp,
            starttimestamp: analysisResult.starttimestamp,
            summary: summary,
            minor: Boolean(sel.minor)
        });
    }

    async function runBatch(titles, runOpts, callbacks) {
        var opts = runOpts || {};
        var cb = callbacks || {};
        var list = Array.isArray(titles) ? titles : [];
        var delaySec = (typeof opts.delaySec === 'number' && opts.delaySec >= 0) ? opts.delaySec : cfg.DEFAULT_DELAY_SEC;
        var delayMs = delaySec * 1000;
        var concurrency = (opts.dryRun && typeof opts.concurrency === 'number' && opts.concurrency > 1)
            ? Math.min(Math.floor(opts.concurrency), 8)
            : 1;

        var activeWikis = resolveActiveWikis(opts.wikiMode || 'fallback', opts.enabledSites);
        var siteFilter = activeWikis.map(function (w) { return w.site; }).join('|');
        var wdEntityMap = new Map();
        if (opts.wdEntityCache) {
            var hintRead = (opts.wdEntityCache.map && typeof opts.wdEntityCache.siteFilter === 'string')
                ? (opts.wdEntityCache.siteFilter === siteFilter ? opts.wdEntityCache.map : null)
                : opts.wdEntityCache;
            if (hintRead instanceof Map) {
                hintRead.forEach(function (val, k) { wdEntityMap.set(k, val); });
            } else if (hintRead && typeof hintRead === 'object') {
                var hKeys = Object.keys(hintRead);
                for (var hk = 0; hk < hKeys.length; hk++) {
                    wdEntityMap.set(hKeys[hk], hintRead[hKeys[hk]]);
                }
            }
        }

        var pageOpts = Object.assign({}, opts, {
            wdEntityCache: { siteFilter: siteFilter, map: wdEntityMap }
        });
        var prefetchChunkSize = cfg.BATCH_SIZE || 50;
        var prefetchedUntil = 0;

        async function ensurePrefetchedForIndex(startIdx) {
            if (startIdx < prefetchedUntil) {
                return;
            }
            var endIdx = Math.min(list.length, startIdx + prefetchChunkSize);
            prefetchedUntil = endIdx;
            if (!apiClient || typeof apiClient.prefetchBatchContext !== 'function') {
                return;
            }
            var slice = list.slice(startIdx, endIdx);
            try {
                var pf = await apiClient.prefetchBatchContext(slice, siteFilter, wdEntityMap);
                if (pf && pf.entitiesByQid) {
                    var pfKeys = Object.keys(pf.entitiesByQid);
                    for (var pk = 0; pk < pfKeys.length; pk++) {
                        wdEntityMap.set(pfKeys[pk], pf.entitiesByQid[pfKeys[pk]]);
                    }
                }
            } catch (ignorePrefetchErr) {
                // Fallback safely to per-page fetch with retry inside analyzePage
            }
        }

        var summary = {
            total: list.length,
            done: 0,
            edited: 0,
            skipped: 0,
            errors: 0,
            stopped: false,
            results: [],
            missingFrequency: Object.create(null)
        };

        async function waitInterPageDelay() {
            if (!(cb.isStopped && cb.isStopped()) && delayMs > 0) {
                if (customSleepFn) {
                    await customSleepFn(delayMs);
                } else {
                    await defaultCancellableSleep(delayMs, cb.isStopped);
                }
            }
        }

        async function finalizeAnalyzedItem(rawTitle, idx, analysis, err) {
            var activeErr = err || null;
            if (!activeErr && analysis) {
                try {
                    if (Array.isArray(analysis.missingInHindi)) {
                        for (var m = 0; m < analysis.missingInHindi.length; m++) {
                            var mTitle = analysis.missingInHindi[m].foreignTitle;
                            if (mTitle) {
                                summary.missingFrequency[mTitle] = (summary.missingFrequency[mTitle] || 0) + 1;
                            }
                        }
                    }

                    if (cb.onPageAnalyzed) {
                        await cb.onPageAnalyzed(analysis, idx);
                    }

                    if (!opts.dryRun && analysis.status === 'ready' && typeof cb.confirmSave === 'function') {
                        var selection = await cb.confirmSave(analysis);
                        if (selection && !selection.skip) {
                            var editRes = await saveAnalyzedPage(analysis, selection);
                            if (editRes && !editRes.skipped) {
                                analysis.saved = true;
                                analysis.editResult = editRes;
                                summary.edited++;
                            } else {
                                summary.skipped++;
                            }
                        } else {
                            analysis.saved = false;
                            summary.skipped++;
                        }
                    } else {
                        summary.skipped++;
                    }

                    summary.results.push(analysis);
                } catch (innerErr) {
                    activeErr = innerErr;
                }
            }

            if (activeErr) {
                var errMsg = activeErr && activeErr.message ? activeErr.message : String(activeErr);
                if (analysis) {
                    analysis.status = 'error';
                    analysis.skipReason = errMsg;
                    analysis.saved = false;
                }
                summary.errors++;
                summary.skipped++;
                var errObj = {
                    title: rawTitle,
                    canonicalTitle: (analysis && analysis.canonicalTitle) ? analysis.canonicalTitle : rawTitle,
                    status: 'error',
                    skipReason: errMsg,
                    proposedCategories: (analysis && Array.isArray(analysis.proposedCategories)) ? analysis.proposedCategories : [],
                    missingInHindi: (analysis && Array.isArray(analysis.missingInHindi)) ? analysis.missingInHindi : []
                };
                summary.results.push(errObj);
                if (cb.onLog) {
                    cb.onLog('त्रुटि (' + rawTitle + '): ' + errMsg, 'error');
                }
            }

            summary.done++;
            if (cb.onProgress) {
                cb.onProgress({
                    total: summary.total,
                    done: summary.done,
                    edited: summary.edited,
                    skipped: summary.skipped,
                    errors: summary.errors
                });
            }
        }

        for (var i = 0; i < list.length; i += concurrency) {
            if (cb.isStopped && cb.isStopped()) {
                summary.stopped = true;
                break;
            }

            await ensurePrefetchedForIndex(i);
            if (cb.isStopped && cb.isStopped()) {
                summary.stopped = true;
                break;
            }

            if (concurrency === 1) {
                var singleTitle = list[i];
                var singleAnalysis = null;
                var singleErr = null;
                try {
                    singleAnalysis = await analyzePage(singleTitle, pageOpts);
                } catch (err) {
                    singleErr = err;
                }
                await finalizeAnalyzedItem(singleTitle, i, singleAnalysis, singleErr);
                if (i < list.length - 1) {
                    await waitInterPageDelay();
                }
            } else {
                var chunk = list.slice(i, i + concurrency);
                var outcomes = await Promise.all(chunk.map(async function (chunkTitle) {
                    try {
                        return { analysis: await analyzePage(chunkTitle, pageOpts), err: null };
                    } catch (err) {
                        return { analysis: null, err: err };
                    }
                }));
                for (var k = 0; k < outcomes.length; k++) {
                    var globalIdx = i + k;
                    await finalizeAnalyzedItem(chunk[k], globalIdx, outcomes[k].analysis, outcomes[k].err);
                    if (globalIdx < list.length - 1 && delayMs > 0) {
                        await waitInterPageDelay();
                        if (cb.isStopped && cb.isStopped()) {
                            summary.stopped = true;
                            break;
                        }
                    }
                }
            }
        }

        return summary;
    }

    return {
        analyzePage: analyzePage,
        saveAnalyzedPage: saveAnalyzedPage,
        runBatch: runBatch
    };
}

/* @catsync-exports-start */
module.exports = {
    createSyncEngine: createSyncEngine
};
/* @catsync-exports-end */
