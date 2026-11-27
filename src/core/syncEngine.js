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
            warnings: insertRes.warnings,
            reusedNoinclude: insertRes.reusedNoinclude,
            docSubpageRecommended: insertRes.docSubpageRecommended,
            appliedHealth: appliedHealth,
            removedTemplates: removedTemplates
        };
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

        var existingMetaMap = existingCategories.length > 0
            ? await apiClient.fetchCategoryMetadataBatch(existingCategories)
            : {};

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

        var siteFilter = activeWikis.map(function (w) { return w.site; }).join('|');
        var entitiesMap = await apiClient.fetchWikidataEntitiesByQids([pageData.qid], siteFilter);
        var ent = entitiesMap[pageData.qid] || null;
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

        for (var sIdx = 0; sIdx < availableWikis.length; sIdx++) {
            var srcWiki = availableWikis[sIdx];
            var fCats = await apiClient.fetchForeignCategories(srcWiki, srcWiki.title);
            if (!fCats || fCats.length === 0) {
                continue;
            }

            var mappings = await apiClient.fetchWikidataCategoryMappings(srcWiki.site, fCats);
            var ns14Candidates = [];
            var sourceCatByHi = Object.create(null);

            for (var fc = 0; fc < fCats.length; fc++) {
                var fCat = fCats[fc];
                var mapping = mappings[fCat];
                if (!mapping || !mapping.hiTitle) {
                    if (srcWiki.site === 'enwiki' && !Object.prototype.hasOwnProperty.call(missingSeen, fCat)) {
                        missingSeen[fCat] = true;
                        var suggestion = categoryFilter.suggestHindiCategory(fCat, Array.from(existingSet));
                        missingInHindi.push({
                            foreignTitle: fCat,
                            sourceWiki: srcWiki.site,
                            suggestedHiTitle: suggestion.suggestedTitle,
                            suggestedParents: suggestion.parents
                        });
                    }
                    continue;
                }

                if (!mapping.isNs14) {
                    rejectedCategories.push({
                        title: mapping.hiTitle,
                        code: 'not_ns14',
                        reason: 'विकीडेटा sitelink नामस्थान 14 (श्रेणी:) नहीं है'
                    });
                    continue;
                }

                var normHi = categoryFilter.normalizeCategoryTitle(mapping.hiTitle);
                if (ns14Candidates.indexOf(normHi) === -1) {
                    ns14Candidates.push(normHi);
                }
                if (!sourceCatByHi[normHi]) {
                    sourceCatByHi[normHi] = fCat;
                }
            }

            var addedFromThisWiki = 0;

            if (ns14Candidates.length > 0) {
                var candMetaMap = await apiClient.fetchCategoryMetadataBatch(ns14Candidates);

                // Fetch metadata for any redirect targets so hidden/missing/parents on target are known
                var redirectTargetsToFetch = [];
                var candKeys = Object.keys(candMetaMap);
                for (var ck = 0; ck < candKeys.length; ck++) {
                    var cm = candMetaMap[candKeys[ck]];
                    if (cm && cm.redirectTarget && !Object.prototype.hasOwnProperty.call(candMetaMap, cm.redirectTarget)) {
                        redirectTargetsToFetch.push(cm.redirectTarget);
                    }
                }
                if (redirectTargetsToFetch.length > 0) {
                    var redirMetaMap = await apiClient.fetchCategoryMetadataBatch(redirectTargetsToFetch);
                    Object.assign(candMetaMap, redirMetaMap);
                }

                Object.assign(combinedMetaMap, candMetaMap);
                var allMetaKeys = Object.keys(candMetaMap);
                for (var mk = 0; mk < allMetaKeys.length; mk++) {
                    var mEntry = candMetaMap[allMetaKeys[mk]];
                    if (mEntry && Array.isArray(mEntry.parents)) {
                        combinedParentMap[mEntry.canonicalTitle || allMetaKeys[mk]] = mEntry.parents.slice();
                    }
                }

                var filterRes = categoryFilter.filterCandidateCategories({
                    candidateTitles: ns14Candidates,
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
                            sourceCat: sourceCatByHi[accTitle] || '',
                            selected: true
                        });
                        addedFromThisWiki++;
                    }
                }
            }

            if (addedFromThisWiki > 0) {
                usedWikiNames.push(srcWiki.name);
            }

            // BUG-10 FIX: In fallback mode, ONLY stop when addedFromThisWiki > 0.
            // Do NOT stop merely because matchedSourceCats.size > 0!
            if (wikiMode === 'fallback' && addedFromThisWiki > 0) {
                break;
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
            healthFixes: preview.appliedHealth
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
            healthFixes: preview.appliedHealth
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

        for (var i = 0; i < list.length; i++) {
            if (cb.isStopped && cb.isStopped()) {
                summary.stopped = true;
                break;
            }

            var rawTitle = list[i];
            var analysis = null;

            try {
                analysis = await analyzePage(rawTitle, opts);

                // Aggregate missingInHindi frequency across analyzed pages
                if (Array.isArray(analysis.missingInHindi)) {
                    for (var m = 0; m < analysis.missingInHindi.length; m++) {
                        var mTitle = analysis.missingInHindi[m].foreignTitle;
                        if (mTitle) {
                            summary.missingFrequency[mTitle] = (summary.missingFrequency[mTitle] || 0) + 1;
                        }
                    }
                }

                if (cb.onPageAnalyzed) {
                    await cb.onPageAnalyzed(analysis, i);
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
                } else if (opts.dryRun && analysis.status === 'ready') {
                    summary.skipped++;
                } else {
                    summary.skipped++;
                }

                summary.results.push(analysis);
            } catch (err) {
                summary.errors++;
                summary.skipped++;
                var errObj = {
                    title: rawTitle,
                    canonicalTitle: rawTitle,
                    status: 'error',
                    skipReason: err && err.message ? err.message : String(err),
                    proposedCategories: [],
                    missingInHindi: []
                };
                summary.results.push(errObj);
                if (cb.onLog) {
                    cb.onLog('त्रुटि (' + rawTitle + '): ' + errObj.skipReason, 'error');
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

            // BUG-20 FIX: Enforce rate-limit delay between ALL pages (including skipped, dry-run, and errored)
            if (i < list.length - 1 && !(cb.isStopped && cb.isStopped()) && delayMs > 0) {
                if (customSleepFn) {
                    await customSleepFn(delayMs);
                } else {
                    await defaultCancellableSleep(delayMs, cb.isStopped);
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
