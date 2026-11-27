'use strict';

/* @catsync-imports-start */
/* @catsync-imports-end */

function createHelperPanels(jQuery, mw, deps) {
    var d = deps || {};
    var win = d.window || (typeof window !== 'undefined' ? window : null);
    var doc = d.document || (typeof document !== 'undefined' ? document : null);
    var nav = d.navigator || (win && win.navigator) || (typeof navigator !== 'undefined' ? navigator : null);
    var configMod = d.config || {};
    var categoryFilter = d.categoryFilter || {};
    var healthAudit = d.healthAudit || {};
    var wikitextMod = d.wikitext || {};
    var apiClient = d.apiClient || null;
    var sessionStore = d.sessionStore || null;
    var exporters = d.exporters || {};
    var onLog = typeof d.onLog === 'function' ? d.onLog : function () {};
    var toolTag = configMod.TOOL_SUMMARY_TAG || ' ([[सदस्य:विक्रम प्रताप/AutoWikiLinker.js|स्वचालित श्रेणी योजक]])';

    var missingMap = Object.create(null);
    var currentHealthContext = null;

    function notify(msg, type) {
        if (mw && typeof mw.notify === 'function') {
            mw.notify(msg, { type: type || 'info' });
        }
    }

    function copyViaTextarea(text) {
        if (!doc || !doc.body) {
            return false;
        }
        try {
            var ta = doc.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', 'readonly');
            ta.style.position = 'fixed';
            ta.style.left = '-9999px';
            doc.body.appendChild(ta);
            if (typeof ta.focus === 'function') {
                ta.focus();
            }
            ta.select();
            if (typeof ta.setSelectionRange === 'function') {
                ta.setSelectionRange(0, text.length);
            }
            var ok = typeof doc.execCommand === 'function' ? doc.execCommand('copy') : false;
            doc.body.removeChild(ta);
            return Boolean(ok);
        } catch (e) {
            return false;
        }
    }

    function copyTextWithFallback(text) {
        var str = String(text || '');
        if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
            return Promise.resolve(nav.clipboard.writeText(str))
                .then(function () { return true; })
                .catch(function () { return copyViaTextarea(str); });
        }
        return Promise.resolve(copyViaTextarea(str));
    }

    // === Tool 2: AddCategory + Wikidata Sitelink ===
    function normalizeCatTitleFallback(title) {
        if (typeof categoryFilter.normalizeCategoryTitle === 'function') {
            return categoryFilter.normalizeCategoryTitle(title);
        }
        var t = String(title || '').trim().replace(/^:/, '').replace(/_/g, ' ');
        if (!t) {
            return '';
        }
        return /^(?:श्रेणी|Category)\s*:/i.test(t)
            ? ('श्रेणी:' + t.replace(/^(?:श्रेणी|Category)\s*:\s*/i, '').trim())
            : ('श्रेणी:' + t);
    }

    function computeHindiSuggestion(foreignTitle, parentsList) {
        if (typeof categoryFilter.suggestHindiCategory === 'function') {
            return categoryFilter.suggestHindiCategory(foreignTitle, parentsList);
        }
        var bare = String(foreignTitle || '').replace(/^(?:Category|श्रेणी)\s*:\s*/i, '').trim();
        var suggestedTitle = 'श्रेणी:' + (bare || 'नई श्रेणी');
        var parents = Array.isArray(parentsList) ? parentsList : [];
        var lines = parents.length > 0
            ? parents.map(function (p) { return '[[' + normalizeCatTitleFallback(p) + ']]'; })
            : ['<!-- यहाँ उपयुक्त मूल हिंदी श्रेणी जोड़ें -->'];
        return {
            suggestedTitle: suggestedTitle,
            parents: parents,
            boilerplateWikitext: lines.join('\n')
        };
    }

    function renderMissingCategories() {
        var listEl = jQuery('#catsync-addcat-list').empty();
        var keys = Object.keys(missingMap).sort(function (a, b) {
            return missingMap[b].count - missingMap[a].count;
        });

        if (keys.length === 0) {
            listEl.text('अनुपलब्ध विदेशी श्रेणियाँ यहाँ सूचीबद्ध होंगी।');
            return;
        }

        var topKeys = keys.slice(0, 15);
        for (var i = 0; i < topKeys.length; i++) {
            (function (item) {
                var row = jQuery('<div>').css({
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 0',
                    borderBottom: '1px solid #eaecf0'
                });
                var info = jQuery('<span>').text(item.foreignTitle + ' (' + item.count + ' पृष्ठ)');
                var fillBtn = jQuery('<button>')
                    .attr('type', 'button')
                    .addClass('mw-ui-button catsync-addcat-pick-btn')
                    .css({ fontSize: '11px', padding: '2px 8px' })
                    .text('चुनें')
                    .on('click', function () {
                        var parents = item.suggestedParents || [];
                        var sugg = computeHindiSuggestion(item.foreignTitle, parents);
                        jQuery('#catsync-addcat-foreign').val(item.foreignTitle);
                        jQuery('#catsync-addcat-qid').val(item.qid || '');
                        jQuery('#catsync-addcat-hi-title').val(item.suggestedHiTitle || sugg.suggestedTitle);
                        jQuery('#catsync-addcat-parents').val(parents.join(', '));
                        jQuery('#catsync-addcat-wikitext').val(sugg.boilerplateWikitext);
                    });
                row.append(info).append(fillBtn);
                listEl.append(row);
            })(missingMap[topKeys[i]]);
        }
    }

    function recordMissingCategories(missingItems) {
        if (!Array.isArray(missingItems) || missingItems.length === 0) {
            return;
        }
        for (var i = 0; i < missingItems.length; i++) {
            var item = missingItems[i];
            var fTitle = typeof item === 'string' ? item : item.foreignTitle;
            if (!fTitle) {
                continue;
            }
            if (!missingMap[fTitle]) {
                missingMap[fTitle] = {
                    foreignTitle: fTitle,
                    sourceWiki: (item && item.sourceWiki) || 'enwiki',
                    suggestedHiTitle: (item && item.suggestedHiTitle) || '',
                    suggestedParents: (item && Array.isArray(item.suggestedParents)) ? item.suggestedParents.slice() : [],
                    qid: (item && item.qid) || '',
                    count: 0
                };
            }
            missingMap[fTitle].count++;
        }
        renderMissingCategories();
    }

    function getMissingFrequencyMap() {
        var freq = Object.create(null);
        var keys = Object.keys(missingMap);
        for (var i = 0; i < keys.length; i++) {
            freq[keys[i]] = missingMap[keys[i]].count;
        }
        return freq;
    }

    function setMissingFrequencyMap(freqObj) {
        missingMap = Object.create(null);
        if (freqObj && typeof freqObj === 'object') {
            var keys = Object.keys(freqObj);
            for (var i = 0; i < keys.length; i++) {
                var k = keys[i];
                var cnt = Number(freqObj[k]) || 0;
                if (cnt > 0) {
                    var sugg = computeHindiSuggestion(k, []);
                    missingMap[k] = {
                        foreignTitle: k,
                        sourceWiki: 'enwiki',
                        suggestedHiTitle: sugg.suggestedTitle,
                        suggestedParents: [],
                        qid: '',
                        count: cnt
                    };
                }
            }
        }
        renderMissingCategories();
    }

    function wireAddCategoryHandlers(getApiClientFn) {
        jQuery('#catsync-addcat-suggest-btn').off('click.catsync').on('click.catsync', function () {
            var foreign = (jQuery('#catsync-addcat-foreign').val() || '').trim();
            var parentsRaw = (jQuery('#catsync-addcat-parents').val() || '').trim();
            var parents = parentsRaw
                ? parentsRaw.split(',').map(function (s) { return s.trim(); }).filter(Boolean)
                : [];
            var sugg = computeHindiSuggestion(foreign, parents);
            jQuery('#catsync-addcat-hi-title').val(sugg.suggestedTitle);
            jQuery('#catsync-addcat-wikitext').val(sugg.boilerplateWikitext);
        });

        jQuery('#catsync-addcat-create-btn').off('click.catsync').on('click.catsync', async function () {
            var client = typeof getApiClientFn === 'function' ? getApiClientFn() : apiClient;
            var statusEl = jQuery('#catsync-addcat-status').empty();
            var rawHiTitle = (jQuery('#catsync-addcat-hi-title').val() || '').trim();
            var qid = (jQuery('#catsync-addcat-qid').val() || '').trim();
            var parentsRaw = (jQuery('#catsync-addcat-parents').val() || '').trim();
            var wikitext = (jQuery('#catsync-addcat-wikitext').val() || '').trim();

            if (!rawHiTitle) {
                statusEl.css('color', '#d33').text('कृपया हिंदी श्रेणी का नाम दर्ज करें।');
                return;
            }
            var hiCatTitle = normalizeCatTitleFallback(rawHiTitle);
            if (!wikitext) {
                var parents = parentsRaw
                    ? parentsRaw.split(',').map(function (s) { return s.trim(); }).filter(Boolean)
                    : [];
                wikitext = computeHindiSuggestion(hiCatTitle, parents).boilerplateWikitext;
                jQuery('#catsync-addcat-wikitext').val(wikitext);
            }

            if (!client || typeof client.createCategory !== 'function') {
                statusEl.css('color', '#d33').text('API क्लाइंट उपलब्ध नहीं है।');
                return;
            }

            var btn = jQuery(this).prop('disabled', true);
            var foreignCat = (jQuery('#catsync-addcat-foreign').val() || '').trim();
            var createSummary = foreignCat
                ? ('विदेशी श्रेणी (' + foreignCat + ') के आधार पर नई हिंदी श्रेणी निर्मित' + toolTag)
                : ('नई हिंदी श्रेणी निर्मित' + toolTag);
            try {
                await client.createCategory(hiCatTitle, wikitext, createSummary);
                if (qid && typeof client.addWikidataSitelink === 'function') {
                    try {
                        await client.addWikidataSitelink(
                            qid,
                            'hiwiki',
                            hiCatTitle,
                            '[[:' + hiCatTitle + ']] की hiwiki श्रेणी कड़ी जोड़ी गई' + toolTag
                        );
                        statusEl.css('color', '#14866d').text('श्रेणी "' + hiCatTitle + '" बनाई गई और Wikidata (' + qid + ') से जोड़ी गई।');
                        notify('नई श्रेणी निर्मित एवं Wikidata से संबद्ध: ' + hiCatTitle, 'success');
                        onLog('AddCategory: ' + hiCatTitle + ' निर्मित एवं ' + qid + ' से संबद्ध।', '#14866d');
                    } catch (linkErr) {
                        var linkMsg = linkErr && linkErr.message ? linkErr.message : String(linkErr);
                        statusEl.css('color', '#ac6600').text('श्रेणी "' + hiCatTitle + '" निर्मित हुई, परंतु Wikidata sitelink जोड़ने में त्रुटि: ' + linkMsg);
                        notify('श्रेणी बनी, किंतु Wikidata कड़ी विफल: ' + linkMsg, 'warn');
                    }
                } else {
                    statusEl.css('color', '#14866d').text('श्रेणी "' + hiCatTitle + '" सफलतापूर्वक निर्मित हुई।');
                    notify('नई श्रेणी निर्मित: ' + hiCatTitle, 'success');
                    onLog('AddCategory: ' + hiCatTitle + ' निर्मित।', '#14866d');
                }
            } catch (createErr) {
                var msg = createErr && createErr.message ? createErr.message : String(createErr);
                statusEl.css('color', '#d33').text('श्रेणी निर्माण में त्रुटि: ' + msg);
                notify('श्रेणी निर्माण त्रुटि: ' + msg, 'error');
            } finally {
                btn.prop('disabled', false);
            }
        });
    }

    // === Tool 3: Category Health & Audit ===
    function renderHealthAudit(pageContext) {
        currentHealthContext = pageContext || null;
        var listEl = jQuery('#catsync-health-list').empty();
        var applyBtn = jQuery('#catsync-health-apply-btn');

        if (!pageContext || !pageContext.healthAudit || !Array.isArray(pageContext.healthAudit.issues) || pageContext.healthAudit.issues.length === 0) {
            listEl.text('कोई श्रेणी विसंगति नहीं मिली।');
            applyBtn.hide();
            return;
        }

        var audit = pageContext.healthAudit;
        var titleLabel = pageContext.canonicalTitle || pageContext.title || '';
        if (titleLabel) {
            listEl.append(jQuery('<div>').css({ fontWeight: 'bold', marginBottom: '4px', color: '#202122' }).text('पृष्ठ: ' + titleLabel));
        }

        for (var i = 0; i < audit.issues.length; i++) {
            var issue = audit.issues[i];
            var color = issue.type === 'blp_conflict' ? '#d33' : '#ac6600';
            listEl.append(
                jQuery('<div>')
                    .css({ color: color, marginBottom: '3px' })
                    .text('• [' + issue.type + '] ' + issue.message)
            );
        }

        if (audit.fixableCount > 0 && audit.proposedWikitext && audit.proposedWikitext !== pageContext.originalWikitext) {
            applyBtn.show().prop('disabled', false);
        } else {
            applyBtn.hide();
        }
    }

    function wireHealthHandlers(getApiClientFn) {
        jQuery('#catsync-health-scan-btn').off('click.catsync').on('click.catsync', async function () {
            var client = typeof getApiClientFn === 'function' ? getApiClientFn() : apiClient;
            var title = (jQuery('#catsync-health-scan-input').val() || '').trim();
            if (!title) {
                notify('कृपया स्वास्थ्य जाँच हेतु पृष्ठ शीर्षक दर्ज करें।', 'warn');
                return;
            }
            if (!client || typeof client.fetchPageFullData !== 'function' || typeof healthAudit.auditPageCategories !== 'function') {
                notify('स्वास्थ्य परीक्षक सेवा उपलब्ध नहीं है।', 'error');
                return;
            }

            var btn = jQuery(this).prop('disabled', true);
            try {
                var pgData = await client.fetchPageFullData(title);
                if (pgData.missing || pgData.invalid) {
                    renderHealthAudit(null);
                    jQuery('#catsync-health-list').text('पृष्ठ अनुपस्थित या अमान्य है।');
                    return;
                }
                var cats = pgData.categories || [];
                if (cats.length === 0 && typeof wikitextMod.extractExistingCategories === 'function') {
                    cats = wikitextMod.extractExistingCategories(pgData.wikitext).map(function (c) { return c.title; });
                }
                var metaMap = cats.length > 0 ? await client.fetchCategoryMetadataBatch(cats) : {};
                var parentMap = Object.create(null);
                var mKeys = Object.keys(metaMap);
                for (var i = 0; i < mKeys.length; i++) {
                    var item = metaMap[mKeys[i]];
                    if (item && Array.isArray(item.parents)) {
                        parentMap[item.canonicalTitle || mKeys[i]] = item.parents.slice();
                    }
                }
                var auditRes = healthAudit.auditPageCategories({
                    wikitext: pgData.wikitext,
                    categoryMetaMap: metaMap,
                    parentMap: parentMap
                });
                renderHealthAudit({
                    title: pgData.title,
                    canonicalTitle: pgData.canonicalTitle,
                    originalWikitext: pgData.wikitext,
                    basetimestamp: pgData.basetimestamp,
                    starttimestamp: pgData.starttimestamp,
                    healthAudit: auditRes
                });
            } catch (err) {
                jQuery('#catsync-health-list').css('color', '#d33').text('स्वास्थ्य जाँच में त्रुटि: ' + (err && err.message ? err.message : String(err)));
            } finally {
                btn.prop('disabled', false);
            }
        });

        jQuery('#catsync-health-apply-btn').off('click.catsync').on('click.catsync', async function () {
            var client = typeof getApiClientFn === 'function' ? getApiClientFn() : apiClient;
            if (!currentHealthContext || !currentHealthContext.healthAudit || !client || typeof client.editPage !== 'function') {
                return;
            }
            var audit = currentHealthContext.healthAudit;
            var targetTitle = currentHealthContext.canonicalTitle || currentHealthContext.title;
            var btn = jQuery(this).prop('disabled', true);
            try {
                var fixesList = Array.isArray(audit.appliedFixes) && audit.appliedFixes.length > 0
                    ? audit.appliedFixes
                    : new Array(audit.fixableCount || 1).fill('श्रेणी सुधार');
                var healthSummary = typeof wikitextMod.buildEditSummary === 'function'
                    ? wikitextMod.buildEditSummary([], [], { healthFixes: fixesList })
                    : ('श्रेणी स्वास्थ्य सुधार (' + audit.fixableCount + ' विसंगतियाँ ठीक की गईं)' + toolTag);
                await client.editPage({
                    title: targetTitle,
                    text: audit.proposedWikitext,
                    basetimestamp: currentHealthContext.basetimestamp,
                    starttimestamp: currentHealthContext.starttimestamp,
                    summary: healthSummary,
                    minor: false
                });
                notify('पृष्ठ "' + targetTitle + '" पर श्रेणी स्वास्थ्य सुधार सहेजे गए।', 'success');
                onLog('HealthAudit: ' + targetTitle + ' पर ' + audit.fixableCount + ' सुधार लागू किए गए।', '#14866d');
                renderHealthAudit({
                    title: targetTitle,
                    canonicalTitle: targetTitle,
                    originalWikitext: audit.proposedWikitext,
                    healthAudit: { issues: [], fixableCount: 0, proposedWikitext: audit.proposedWikitext, appliedFixes: [] }
                });
            } catch (err) {
                notify('स्वास्थ्य सुधार सहेजने में त्रुटि: ' + (err && err.message ? err.message : String(err)), 'error');
                btn.prop('disabled', false);
            }
        });
    }

    // === Tool 6: Session Banner & Exports ===
    function showSessionBanner(sessionData, handlers) {
        var h = handlers || {};
        var banner = jQuery('#catsync-session-banner');
        if (!sessionData) {
            banner.hide();
            return;
        }
        var qLen = Array.isArray(sessionData.queue) ? sessionData.queue.length : 0;
        var pLen = Array.isArray(sessionData.processed) ? sessionData.processed.length : 0;
        var mLen = sessionData.missingFrequency ? Object.keys(sessionData.missingFrequency).length : 0;
        if (qLen === 0 && pLen === 0 && mLen === 0) {
            banner.hide();
            return;
        }
        jQuery('#catsync-session-info').text('कतार: ' + qLen + ' पृष्ठ, परीक्षित: ' + pLen + ', अनुपलब्ध श्रेणियाँ: ' + mLen);
        jQuery('#catsync-session-restore').off('click.catsync').on('click.catsync', function () {
            if (typeof h.onRestore === 'function') {
                h.onRestore(sessionData);
            }
            banner.hide();
        });
        jQuery('#catsync-session-discard').off('click.catsync').on('click.catsync', function () {
            if (typeof h.onDiscard === 'function') {
                h.onDiscard();
            }
            banner.hide();
        });
        banner.show();
    }

    function showExportOutput(formatLabel, content, filename) {
        jQuery('#catsync-export-format-label').text(formatLabel);
        jQuery('#catsync-export-output').val(content);
        jQuery('#catsync-export-panel').show();

        jQuery('#catsync-export-copy-btn').off('click.catsync').on('click.catsync', function () {
            copyTextWithFallback(jQuery('#catsync-export-output').val() || '').then(function (ok) {
                notify(ok ? 'निर्यात आउटपुट क्लिपबोर्ड पर प्रतिलिपि किया गया।' : 'कॉपी विफल रही।', ok ? 'success' : 'warn');
            });
        });

        // Trigger file download when browser Blob/URL are available
        if (doc && doc.body && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
            try {
                var blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
                var url = URL.createObjectURL(blob);
                var a = doc.createElement('a');
                a.href = url;
                a.download = filename || 'catsync-export.txt';
                doc.body.appendChild(a);
                var ua = (nav && nav.userAgent) || (win && win.navigator && win.navigator.userAgent) || '';
                var isJsdom = /jsdom/i.test(ua);
                if (!isJsdom && typeof a.click === 'function') {
                    a.click();
                }
                doc.body.removeChild(a);
                if (typeof URL.revokeObjectURL === 'function') {
                    URL.revokeObjectURL(url);
                }
            } catch (e) {
                // Non-fatal in headless DOM
            }
        }
    }

    // === Tool 7: Custom Blacklist / Ignore Config ===
    function parseBlacklistText(rawText) {
        var lines = String(rawText || '').split(/\r?\n/);
        var out = [];
        var seen = Object.create(null);
        for (var i = 0; i < lines.length; i++) {
            var item = lines[i].trim();
            if (item && !Object.prototype.hasOwnProperty.call(seen, item)) {
                seen[item] = true;
                out.push(item);
            }
        }
        return out;
    }

    function getBlacklist() {
        return parseBlacklistText(jQuery('#catsync-blacklist-input').val() || '');
    }

    function setBlacklist(list, persistLocal) {
        var cleaned = parseBlacklistText(Array.isArray(list) ? list.join('\n') : String(list || ''));
        jQuery('#catsync-blacklist-input').val(cleaned.join('\n'));

        var chipsEl = jQuery('#catsync-blacklist-chips').empty();
        for (var i = 0; i < cleaned.length; i++) {
            (function (entry) {
                var chip = jQuery('<span>').addClass('catsync-chip');
                chip.append(jQuery('<span>').text(entry));
                var rm = jQuery('<button>')
                    .attr('type', 'button')
                    .css({ border: 'none', background: 'transparent', cursor: 'pointer', color: '#d33', fontWeight: 'bold', padding: '0 2px' })
                    .text('×')
                    .on('click', function () {
                        var next = getBlacklist().filter(function (x) { return x !== entry; });
                        setBlacklist(next, true);
                    });
                chip.append(rm);
                chipsEl.append(chip);
            })(cleaned[i]);
        }

        if (persistLocal && sessionStore && typeof sessionStore.saveBlacklist === 'function') {
            sessionStore.saveBlacklist(cleaned);
        }
        return cleaned;
    }

    function wireBlacklistHandlers(getApiClientFn, getUsernameFn) {
        if (sessionStore && typeof sessionStore.loadBlacklist === 'function') {
            var initial = sessionStore.loadBlacklist();
            if (Array.isArray(initial) && initial.length > 0) {
                setBlacklist(initial, false);
            }
        }

        jQuery('#catsync-blacklist-add-btn').off('click.catsync').on('click.catsync', function () {
            var val = (jQuery('#catsync-blacklist-add-input').val() || '').trim();
            if (!val) {
                return;
            }
            var list = getBlacklist();
            if (list.indexOf(val) === -1) {
                list.push(val);
            }
            setBlacklist(list, true);
            jQuery('#catsync-blacklist-add-input').val('');
        });

        jQuery('#catsync-blacklist-save-local').off('click.catsync').on('click.catsync', function () {
            var saved = setBlacklist(getBlacklist(), true);
            notify('कस्टम अनदेखी सूची (' + saved.length + ' श्रेणियाँ) ब्राउज़र में सहेजी गई।', 'success');
        });

        jQuery('#catsync-blacklist-load-wiki').off('click.catsync').on('click.catsync', async function () {
            var client = typeof getApiClientFn === 'function' ? getApiClientFn() : apiClient;
            var username = typeof getUsernameFn === 'function' ? getUsernameFn() : null;
            if (!username) {
                notify('ऑन-विकी कॉन्फ़िग लोड करने के लिए लॉग-इन आवश्यक है।', 'warn');
                return;
            }
            if (!client || typeof client.loadUserIgnoreConfig !== 'function') {
                notify('API क्लाइंट उपलब्ध नहीं है।', 'error');
                return;
            }
            try {
                var loaded = await client.loadUserIgnoreConfig(username);
                setBlacklist(loaded || [], true);
                notify('ऑन-विकी अनदेखी सूची लोड की गई (' + (loaded ? loaded.length : 0) + ' प्रविष्टियाँ)।', 'success');
            } catch (err) {
                notify('ऑन-विकी सूची लोड करने में त्रुटि: ' + (err && err.message ? err.message : String(err)), 'error');
            }
        });

        jQuery('#catsync-blacklist-save-wiki').off('click.catsync').on('click.catsync', async function () {
            var client = typeof getApiClientFn === 'function' ? getApiClientFn() : apiClient;
            var username = typeof getUsernameFn === 'function' ? getUsernameFn() : null;
            if (!username) {
                notify('ऑन-विकी कॉन्फ़िग सहेजने के लिए लॉग-इन आवश्यक है।', 'warn');
                return;
            }
            if (!client || typeof client.saveUserIgnoreConfig !== 'function') {
                notify('API क्लाइंट उपलब्ध नहीं है।', 'error');
                return;
            }
            var list = setBlacklist(getBlacklist(), true);
            try {
                await client.saveUserIgnoreConfig(username, list);
                notify('सदस्य:' + username + '/CatSync-ignore.json पर सूची सहेजी गई।', 'success');
            } catch (err) {
                notify('ऑन-विकी सूची सहेजने में त्रुटि: ' + (err && err.message ? err.message : String(err)), 'error');
            }
        });
    }

    function initHandlers(getApiClientFn, getUsernameFn) {
        wireAddCategoryHandlers(getApiClientFn);
        wireHealthHandlers(getApiClientFn);
        wireBlacklistHandlers(getApiClientFn, getUsernameFn);
    }

    return {
        copyTextWithFallback: copyTextWithFallback,
        recordMissingCategories: recordMissingCategories,
        getMissingFrequencyMap: getMissingFrequencyMap,
        setMissingFrequencyMap: setMissingFrequencyMap,
        renderHealthAudit: renderHealthAudit,
        showSessionBanner: showSessionBanner,
        showExportOutput: showExportOutput,
        getBlacklist: getBlacklist,
        setBlacklist: setBlacklist,
        initHandlers: initHandlers
    };
}

/* @catsync-exports-start */
module.exports = {
    createHelperPanels: createHelperPanels
};
/* @catsync-exports-end */
