'use strict';

/* @catsync-imports-start */
var templates = require('./templates');
var diffPanelMod = require('./diffPanel');
var helperPanelsMod = require('./helperPanels');
/* @catsync-imports-end */

function getGlobalObject() {
    if (typeof window !== 'undefined') {
        return window;
    }
    if (typeof globalThis !== 'undefined') {
        return globalThis;
    }
    return {};
}

function isSpecialCatSyncPage(mwObj, winObj) {
    if (!mwObj || !mwObj.config || typeof mwObj.config.get !== 'function') {
        return false;
    }
    var specialName = mwObj.config.get('wgCanonicalSpecialPageName');
    if (specialName !== 'Blankpage') {
        return false;
    }
    var title = mwObj.config.get('wgTitle') || '';
    if (title === 'BlankPage/CatSync' || title === 'खाली पृष्ठ/CatSync') {
        return true;
    }
    var pathname = '';
    if (winObj && winObj.location) {
        if (typeof winObj.location.pathname === 'string' && winObj.location.pathname) {
            pathname = winObj.location.pathname;
        } else if (typeof winObj.location.href === 'string') {
            pathname = winObj.location.href.split('?')[0].split('#')[0];
        }
    }
    return /\/CatSync\/?$/.test(pathname);
}

function registerPortlets(mwObj) {
    if (!mwObj || !mwObj.util || typeof mwObj.util.addPortletLink !== 'function') {
        return;
    }
    mwObj.util.addPortletLink(
        'p-tb',
        mwObj.util.getUrl('Special:BlankPage/CatSync'),
        'स्वचालित श्रेणी योजक',
        't-catsync',
        'अंग्रेज़ी एवं अन्य विकिपीडिया से उपलब्ध हिंदी श्रेणियाँ जोड़ें'
    );

    var currentNs = mwObj.config && typeof mwObj.config.get === 'function'
        ? mwObj.config.get('wgNamespaceNumber')
        : null;
    if (currentNs === 0 || currentNs === 10 || currentNs === 14 || currentNs === 100) {
        var pageName = String(mwObj.config.get('wgPageName') || '').split('_').join(' ');
        mwObj.util.addPortletLink(
            'p-tb',
            mwObj.util.getUrl('Special:BlankPage/CatSync', { targetpage: pageName }),
            'इस पृष्ठ की श्रेणियाँ समन्वयित करें',
            't-catsync-current',
            'वर्तमान पृष्ठ को स्वचालित श्रेणी योजक में खोलें'
        );
    }
}

function initCatSyncApp(options) {
    var opts = options || {};
    var g = getGlobalObject();
    var mwObj = opts.mw || g.mw || (typeof mw !== 'undefined' ? mw : null);
    var $ = opts.jQuery || g.jQuery || g.$ || (typeof jQuery !== 'undefined' ? jQuery : null);
    var win = opts.window || g;
    var doc = opts.document || win.document || (typeof document !== 'undefined' ? document : null);
    var nav = opts.navigator || win.navigator || (typeof navigator !== 'undefined' ? navigator : null);
    var storage = opts.localStorage || win.localStorage || null;
    var fetchFn = opts.fetch || win.fetch || (typeof fetch === 'function' ? fetch : null);

    var core = opts.core || (g.__CatSync && g.__CatSync.core) || {};
    var config = core.config || {};
    var wikitextMod = core.wikitext || {};
    var categoryFilter = core.categoryFilter || {};
    var healthAudit = core.healthAudit || {};
    var exporters = core.exporters || {};

    if (!mwObj || !$) {
        return { mounted: false, reason: 'missing_mw_or_jquery' };
    }

    registerPortlets(mwObj);

    var shouldRender = Boolean(opts.forceRender) || isSpecialCatSyncPage(mwObj, win);
    if (!shouldRender) {
        return { mounted: false, portletsRegistered: true };
    }

    // State
    var isRunning = false;
    var isStopRequested = false;
    var activeSleepTimer = null;
    var activeSleepResolve = null;
    var isBatchSaving = false;
    var processedPagesSet = new Set();
    var plainLogEntries = [];
    var lastBatchResults = [];
    var foreignApiCache = Object.create(null);
    var healthBadgeCount = 0;
    var lastPreFilterCache = null;
    var resultsTableMap = Object.create(null);

    function abortableSleep(ms) {
        if (typeof opts.sleepFn === 'function') {
            return opts.sleepFn(ms, function () { return isStopRequested; });
        }
        if (ms <= 0 || isStopRequested) {
            return Promise.resolve();
        }
        return new Promise(function (resolve) {
            activeSleepResolve = resolve;
            activeSleepTimer = setTimeout(function () {
                activeSleepTimer = null;
                activeSleepResolve = null;
                resolve();
            }, ms);
        });
    }

    function abortActiveSleep() {
        if (activeSleepTimer !== null) {
            clearTimeout(activeSleepTimer);
            activeSleepTimer = null;
        }
        if (typeof activeSleepResolve === 'function') {
            var r = activeSleepResolve;
            activeSleepResolve = null;
            r();
        }
    }

    var hiApi = opts.hiApi || (mwObj.Api ? new mwObj.Api() : null);
    var wdApi = opts.wdApi || (mwObj.ForeignApi ? new mwObj.ForeignApi('https://www.wikidata.org/w/api.php') : null);

    function getForeignApi(srcWikiOrHost) {
        if (typeof opts.getForeignApi === 'function') {
            return opts.getForeignApi(srcWikiOrHost);
        }
        var host = typeof srcWikiOrHost === 'string'
            ? srcWikiOrHost
            : (srcWikiOrHost && srcWikiOrHost.host ? srcWikiOrHost.host : '');
        if (!host) {
            throw new Error('Foreign Wikipedia host missing');
        }
        if (!foreignApiCache[host]) {
            foreignApiCache[host] = new mwObj.ForeignApi(host + '/w/api.php', { anonymous: true });
        }
        return foreignApiCache[host];
    }

    var apiClient = opts.apiClient || (core.apiClient && typeof core.apiClient.createApiClient === 'function'
        ? core.apiClient.createApiClient({
            hiApi: hiApi,
            wdApi: wdApi,
            getForeignApi: getForeignApi,
            fetchFn: fetchFn,
            sleepFn: abortableSleep,
            userAgent: config.USER_AGENT
        })
        : null);

    var batchLoaders = opts.batchLoaders || (core.batchLoaders && typeof core.batchLoaders.createBatchLoaders === 'function'
        ? core.batchLoaders.createBatchLoaders(apiClient)
        : null);

    var sessionStore = opts.sessionStore || (core.sessionStore && typeof core.sessionStore.createSessionStore === 'function'
        ? core.sessionStore.createSessionStore(storage)
        : null);

    var syncEngine = opts.syncEngine || (core.syncEngine && typeof core.syncEngine.createSyncEngine === 'function'
        ? core.syncEngine.createSyncEngine({
            apiClient: apiClient,
            config: config,
            sleepFn: abortableSleep
        })
        : null);

    // Mount HTML
    if (doc) {
        doc.title = 'स्वचालित श्रेणी योजक - विकिपीडिया';
    }
    $('#firstHeading').text('स्वचालित श्रेणी योजक (बहु-विकिपीडिया एवं विकीडेटा निस्यंदन)');

    var html = templates.buildMainHtml({
        primaryWikis: config.PRIMARY_WIKI_SOURCES,
        extendedWikis: config.EXTENDED_WIKI_SOURCES,
        defaultDelay: config.DEFAULT_DELAY_SEC || 3
    });
    $('#mw-content-text').html(html);

    function notify(msg, type) {
        if (typeof mwObj.notify === 'function') {
            mwObj.notify(msg, { type: type || 'info' });
        }
    }

    function logMsg(msg, color, optionsObj) {
        var logBox = $('#catsync-log');
        var textColor = color || '#202122';
        var entryOpts = optionsObj || {};
        var lineDiv = $('<div>').css({ color: textColor, marginBottom: '6px' });

        if (entryOpts.bold) {
            lineDiv.css('fontWeight', 'bold');
        }
        if (entryOpts.italic) {
            lineDiv.css('fontStyle', 'italic');
        }

        var plainText = '';
        if (entryOpts.link && entryOpts.link.href) {
            if (entryOpts.prefix) {
                lineDiv.append($('<span>').text(entryOpts.prefix));
                plainText += entryOpts.prefix;
            }
            lineDiv.append(
                $('<a>')
                    .attr({
                        href: entryOpts.link.href,
                        target: '_blank',
                        rel: 'noopener noreferrer'
                    })
                    .css('fontWeight', 'bold')
                    .text(entryOpts.link.label || entryOpts.link.href)
            );
            plainText += (entryOpts.link.label || entryOpts.link.href);
            if (entryOpts.suffix) {
                lineDiv.append($('<span>').text(entryOpts.suffix));
                plainText += entryOpts.suffix;
            }
        } else {
            var str = String(msg == null ? '' : msg);
            lineDiv.text(str);
            plainText = str;
        }

        logBox.append(lineDiv);
        if (logBox[0] && typeof logBox[0].scrollHeight === 'number') {
            logBox.scrollTop(logBox[0].scrollHeight);
        }
        if (plainText.trim()) {
            plainLogEntries.push({ text: plainText.trim() });
        }
    }

    var diffPanel = diffPanelMod.createDiffPanel($, mwObj, { wikitext: wikitextMod });
    var helperPanels = helperPanelsMod.createHelperPanels($, mwObj, {
        window: win,
        document: doc,
        navigator: nav,
        config: config,
        categoryFilter: categoryFilter,
        healthAudit: healthAudit,
        wikitext: wikitextMod,
        apiClient: apiClient,
        sessionStore: sessionStore,
        exporters: exporters,
        onLog: function (msg, color) {
            logMsg(msg, color);
        }
    });

    function getEnabledSites() {
        var sites = [];
        $('#catsync-wiki-selector .catsync-wiki-checkbox:checked').each(function () {
            var val = $(this).val();
            if (val) {
                sites.push(val);
            }
        });
        return sites;
    }

    function setEnabledSites(sites) {
        if (!Array.isArray(sites) || sites.length === 0) {
            return;
        }
        var map = Object.create(null);
        for (var i = 0; i < sites.length; i++) {
            map[sites[i]] = true;
        }
        $('#catsync-wiki-selector .catsync-wiki-checkbox').each(function () {
            var cb = $(this);
            cb.prop('checked', Boolean(map[cb.val()]));
        });
    }

    function readSettingsFromDom() {
        return {
            wikiMode: $('#catsync-wiki-mode').val() || 'fallback',
            delaySec: parseInt($('#catsync-delay').val(), 10) || 3,
            enabledSites: getEnabledSites(),
            autoPreFilter: $('#catsync-auto-prefilter').is(':checked'),
            dryRun: $('#catsync-dryrun').is(':checked'),
            autoTrim: $('#catsync-auto-trim').is(':checked'),
            showMissing: $('#catsync-show-missing').is(':checked'),
            minor: $('#catsync-minor').is(':checked'),
            removeUncat: $('#catsync-remove-uncat').is(':checked'),
            defaultSortAuto: $('#catsync-defaultsort-auto').is(':checked')
        };
    }

    function applySettingsToDom(s) {
        if (!s || typeof s !== 'object') {
            return;
        }
        if (s.wikiMode) { $('#catsync-wiki-mode').val(s.wikiMode); }
        if (s.delaySec) { $('#catsync-delay').val(s.delaySec); }
        if (Array.isArray(s.enabledSites)) { setEnabledSites(s.enabledSites); }
        if (s.autoPreFilter !== undefined) { $('#catsync-auto-prefilter').prop('checked', Boolean(s.autoPreFilter)); }
        if (s.dryRun !== undefined) { $('#catsync-dryrun').prop('checked', Boolean(s.dryRun)); }
        if (s.autoTrim !== undefined) { $('#catsync-auto-trim').prop('checked', Boolean(s.autoTrim)); }
        if (s.showMissing !== undefined) { $('#catsync-show-missing').prop('checked', Boolean(s.showMissing)); }
        if (s.minor !== undefined) { $('#catsync-minor').prop('checked', Boolean(s.minor)); }
        if (s.removeUncat !== undefined) { $('#catsync-remove-uncat').prop('checked', Boolean(s.removeUncat)); }
        if (s.defaultSortAuto !== undefined) { $('#catsync-defaultsort-auto').prop('checked', Boolean(s.defaultSortAuto)); }
    }

    function getLines(selector) {
        var val = $(selector).val() || '';
        return val.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    }

    function updateLineCount() {
        $('#catsync-line-count').text(getLines('#catsync-input').length);
        $('#catsync-rejected-count').text(getLines('#catsync-rejected').length);
    }

    function persistSession() {
        if (!sessionStore || typeof sessionStore.saveSession !== 'function') {
            return;
        }
        sessionStore.saveSession({
            queue: getLines('#catsync-input'),
            rejected: getLines('#catsync-rejected'),
            processed: Array.from(processedPagesSet),
            settings: readSettingsFromDom(),
            missingFrequency: helperPanels.getMissingFrequencyMap()
        });
    }

    function appendTitlesToBox(newTitles) {
        var existingList = getLines('#catsync-input');
        var existingSet = new Set(existingList);
        var addedCount = 0;

        for (var i = 0; i < newTitles.length; i++) {
            var raw = String(newTitles[i] || '').trim();
            var t = typeof wikitextMod.normalizePageTitle === 'function'
                ? wikitextMod.normalizePageTitle(raw)
                : raw;
            if (t && !existingSet.has(t)) {
                existingList.push(t);
                existingSet.add(t);
                addedCount++;
            }
        }
        $('#catsync-input').val(existingList.join('\n'));
        updateLineCount();
        persistSession();
        return addedCount;
    }

    function markAsProcessed(pageTitle) {
        var norm = typeof wikitextMod.normalizePageTitle === 'function'
            ? wikitextMod.normalizePageTitle(pageTitle)
            : String(pageTitle || '').trim();
        if (norm) {
            processedPagesSet.add(norm);
        }
        if (pageTitle) {
            processedPagesSet.add(String(pageTitle).trim());
        }
        if ($('#catsync-auto-trim').is(':checked')) {
            var currentLines = getLines('#catsync-input');
            var filtered = currentLines.filter(function (line) {
                var cl = typeof wikitextMod.normalizePageTitle === 'function'
                    ? wikitextMod.normalizePageTitle(line)
                    : line.split('[[').join('').split(']]').join('').trim();
                return cl && cl !== norm && cl !== String(pageTitle || '').trim();
            });
            $('#catsync-input').val(filtered.join('\n'));
            updateLineCount();
        }
        persistSession();
    }

    function moveToRejectedBox(pageTitle, reason) {
        var currRej = getLines('#catsync-rejected');
        currRej.push(pageTitle + ' [' + reason + ']');
        $('#catsync-rejected').val(currRej.join('\n'));
        updateLineCount();
        persistSession();
    }

    function setMutatingControlsDisabled(disabled) {
        var selectors = [
            '#catsync-start',
            '#catsync-prefilter-btn',
            '#catsync-fetch-btn',
            '#catsync-load-my',
            '#catsync-clean',
            '#catsync-remove-done',
            '#catsync-clear',
            '#catsync-input'
        ];
        for (var i = 0; i < selectors.length; i++) {
            $(selectors[i]).prop('disabled', disabled);
        }
        if (disabled) {
            $('#catsync-save-all-ready-btn, #catsync-clear-done-rows-btn, #catsync-clear-table-btn').prop('disabled', true);
            $('#catsync-results-tbody .catsync-row-save-btn').prop('disabled', true);
        } else {
            updateResultsTableControls();
        }
    }

    function getResultRowKey(title) {
        var norm = typeof wikitextMod.normalizePageTitle === 'function'
            ? wikitextMod.normalizePageTitle(title)
            : String(title || '').trim();
        return norm || String(title || '').trim();
    }

    function upsertBatchResult(analysis) {
        if (!analysis) {
            return;
        }
        var key = getResultRowKey(analysis.canonicalTitle || analysis.title);
        for (var i = 0; i < lastBatchResults.length; i++) {
            var item = lastBatchResults[i];
            if (getResultRowKey(item && (item.canonicalTitle || item.title)) === key) {
                lastBatchResults[i] = analysis;
                return;
            }
        }
        lastBatchResults.push(analysis);
    }

    function updateResultsTableControls() {
        var tbody = $('#catsync-results-tbody');
        var totalRows = tbody.find('tr.catsync-result-row').length;
        var doneRows = tbody.find('tr.catsync-result-row[data-done="1"]').length;
        var readyCount = 0;
        var busy = isRunning || isBatchSaving;

        var keys = Object.keys(resultsTableMap);
        for (var i = 0; i < keys.length; i++) {
            var entry = resultsTableMap[keys[i]];
            if (entry && entry.analysis && entry.analysis.status === 'ready' && !entry.analysis.saved) {
                var sel = collectRowSelection(entry);
                var hasChange = computeRowHasChange(entry, sel);
                if (!busy && !entry.isSaving && hasChange) {
                    readyCount++;
                }
                if (entry.tr) {
                    entry.tr.find('.catsync-row-save-btn').prop('disabled', busy || entry.isSaving || !hasChange);
                }
            }
        }

        $('#catsync-results-wrap').toggle(totalRows > 0);
        $('#catsync-save-all-ready-btn')
            .prop('disabled', busy || readyCount === 0)
            .toggle(!busy && readyCount > 0);
        $('#catsync-clear-done-rows-btn').prop('disabled', busy || doneRows === 0);
        $('#catsync-clear-table-btn').prop('disabled', busy || totalRows === 0);
    }

    function collectRowSelection(entry) {
        var selectedCats = [];
        var selectedWikis = [];
        var wikiSeen = Object.create(null);
        var tr = entry && entry.tr;

        if (tr) {
            tr.find('.catsync-row-cat-chk:checked').each(function () {
                var cb = $(this);
                var catTitle = cb.attr('data-title');
                var wName = cb.attr('data-wiki') || '';
                if (catTitle) {
                    selectedCats.push(catTitle);
                }
                if (wName && !wikiSeen[wName]) {
                    wikiSeen[wName] = true;
                    selectedWikis.push(wName);
                }
            });
        }

        var analysis = entry.analysis || {};
        var snap = entry.settings || {};
        var existingCount = (analysis.existingCategories || []).length;
        var hasValidCat = (existingCount + selectedCats.length) >= 1;
        var removeMaint = Boolean(
            snap.removeUncat &&
            hasValidCat &&
            Array.isArray(analysis.maintenanceTemplatesFound) &&
            analysis.maintenanceTemplatesFound.length > 0
        );
        var dsInfo = analysis.defaultSort || {};
        var dsVal = (snap.defaultSortAuto && dsInfo.suggested && !dsInfo.existing)
            ? dsInfo.suggested
            : null;

        return {
            confirmed: true,
            skip: false,
            selectedCategories: selectedCats,
            selectedWikis: selectedWikis,
            removeMaintenanceTemplates: removeMaint,
            applyHealthFixes: false,
            defaultSort: dsVal,
            minor: Boolean(snap.minor)
        };
    }

    function computeRowHasChange(entry, sel) {
        if (!entry || !entry.analysis) {
            return false;
        }
        if (typeof diffPanel.computeSelectionPreview === 'function') {
            var preview = diffPanel.computeSelectionPreview(entry.analysis, sel);
            return Boolean(preview && preview.hasAnyChange);
        }
        return sel.selectedCategories.length > 0 || sel.removeMaintenanceTemplates || Boolean(sel.defaultSort);
    }

    function renderInlineDiffContents(entry) {
        if (!entry || !entry.diffTr) {
            return;
        }
        var analysis = entry.analysis;
        var sel = (analysis.saved && analysis.savedSelection)
            ? analysis.savedSelection
            : (analysis.saved && Array.isArray(analysis.savedCategories)
                ? Object.assign(collectRowSelection(entry), { selectedCategories: analysis.savedCategories })
                : collectRowSelection(entry));

        var summaryText = analysis.editSummary || '';
        var diffLines = analysis.diffLines || [];
        if (typeof diffPanel.computeSelectionPreview === 'function') {
            var preview = diffPanel.computeSelectionPreview(analysis, sel);
            summaryText = preview.summary;
            diffLines = preview.diffLines;
        }

        var td = entry.diffTr.find('td').empty();
        var sumBar = $('<div>').css({ fontSize: '12px', marginBottom: '6px' });
        sumBar.append($('<strong>').text('संपादन सारांश: '));
        sumBar.append($('<code>').text(summaryText || '—'));
        td.append(sumBar);

        var diffWrap = $('<div>').addClass('catsync-diff-scroll').css('maxHeight', '260px');
        if (typeof diffPanel.renderDiffInto === 'function') {
            diffPanel.renderDiffInto(diffWrap, diffLines);
        } else {
            diffWrap.text(summaryText || 'पूर्वावलोकन उपलब्ध नहीं');
        }
        td.append(diffWrap);
    }

    function removeTableRowEntry(rowKey) {
        var entry = resultsTableMap[rowKey];
        if (!entry) {
            return;
        }
        if (entry.diffTr) {
            entry.diffTr.remove();
            entry.diffTr = null;
        }
        if (entry.tr) {
            entry.tr.remove();
        }
        delete resultsTableMap[rowKey];
        updateResultsTableControls();
    }

    async function saveTableRow(rowKey) {
        var entry = resultsTableMap[rowKey];
        if (!entry || entry.isSaving || !entry.analysis || entry.analysis.saved) {
            return false;
        }
        if (!syncEngine || typeof syncEngine.saveAnalyzedPage !== 'function') {
            notify('Save इंजन उपलब्ध नहीं है।', 'error');
            return false;
        }

        var sel = collectRowSelection(entry);
        if (!computeRowHasChange(entry, sel)) {
            notify('सहेजने हेतु कम से कम एक श्रेणी या सुधार चुनें।', 'warn');
            return false;
        }

        entry.isSaving = true;
        var saveBtn = entry.tr.find('.catsync-row-save-btn');
        saveBtn.prop('disabled', true).text('सहेजा जा रहा है...');

        try {
            var editRes = await syncEngine.saveAnalyzedPage(entry.analysis, sel);
            if (!editRes || editRes.skipped) {
                notify('कोई परिवर्तन नहीं मिला; संपादन छोड़ा गया।', 'warn');
                entry.isSaving = false;
                updateResultsTableControls();
                return false;
            }

            entry.analysis.saved = true;
            entry.analysis.editResult = editRes;
            entry.analysis.savedCategories = sel.selectedCategories.slice();
            entry.analysis.savedSelection = Object.assign({}, sel);
            if (typeof diffPanel.computeSelectionPreview === 'function') {
                var pv = diffPanel.computeSelectionPreview(entry.analysis, sel);
                entry.analysis.editSummary = pv.summary;
                entry.analysis.diffLines = pv.diffLines;
            }
            upsertBatchResult(entry.analysis);

            var editedTitle = entry.analysis.canonicalTitle || entry.analysis.title;
            var diffUrl = mwObj.util && typeof mwObj.util.getUrl === 'function'
                ? mwObj.util.getUrl(editedTitle, { diff: 'cur', oldid: 'prev' })
                : '#';
            logMsg(null, '#14866d', {
                prefix: 'तालिका से संपादित (',
                link: { href: diffUrl, label: 'अंतर देखें' },
                suffix: '): ' + editedTitle + ' (' + sel.selectedCategories.length + ' श्रेणियाँ)'
            });

            if ($('#catsync-stats').is(':visible')) {
                var curEdited = parseInt($('#stat-edited').text(), 10) || 0;
                $('#stat-edited').text(curEdited + 1);
            }

            markAsProcessed(editedTitle);
            upsertResultRow(entry.analysis, entry.settings);
            return true;
        } catch (err) {
            var errMsg = err && err.message ? err.message : String(err);
            entry.isSaving = false;
            saveBtn.text('संशोधन सहेजें');
            entry.tr.find('.catsync-row-status')
                .attr('class', 'catsync-row-status catsync-status-error')
                .text('त्रुटि: ' + errMsg);
            logMsg('तालिका संपादन त्रुटि (' + (entry.analysis.canonicalTitle || rowKey) + '): ' + errMsg, '#d33', { bold: true });
            notify('संपादन त्रुटि: ' + errMsg, 'error');
            updateResultsTableControls();
            return false;
        }
    }

    function upsertResultRow(analysis, runSettings) {
        if (!analysis) {
            return;
        }
        var tbody = $('#catsync-results-tbody');
        if (tbody.length === 0) {
            return;
        }

        var pageTitle = analysis.canonicalTitle || analysis.title || '';
        var rowKey = getResultRowKey(pageTitle);
        var existingEntry = resultsTableMap[rowKey];
        var settingsSnap = runSettings || (existingEntry && existingEntry.settings) || readSettingsFromDom();

        if (existingEntry && existingEntry.diffTr) {
            existingEntry.diffTr.remove();
            existingEntry.diffTr = null;
        }

        var isSaved = Boolean(analysis.saved);
        var effectiveStatus = isSaved ? 'saved' : (analysis.status || 'skipped');
        var isDone = isSaved || effectiveStatus === 'skipped' || effectiveStatus === 'blocked' || effectiveStatus === 'error';

        var tr = $('<tr>')
            .addClass('catsync-result-row')
            .attr({
                'data-key': rowKey,
                'data-status': effectiveStatus,
                'data-done': isDone ? '1' : '0'
            });

        // Col 1: Page Title + QID
        var pageUrl = mwObj.util && typeof mwObj.util.getUrl === 'function' ? mwObj.util.getUrl(pageTitle) : '#';
        var tdTitle = $('<td>');
        tdTitle.append(
            $('<a>')
                .attr({ href: pageUrl, target: '_blank', rel: 'noopener noreferrer' })
                .css('fontWeight', 'bold')
                .text(pageTitle)
        );
        if (analysis.qid) {
            tdTitle.append($('<div>').css({ fontSize: '11px', color: '#54595d', marginTop: '2px' }).text(analysis.qid));
        }

        // Col 2: Details (interactive category checkboxes or result details)
        var tdDetails = $('<td>');
        var proposed = Array.isArray(analysis.proposedCategories) ? analysis.proposedCategories : [];

        if (isSaved) {
            var savedCats = Array.isArray(analysis.savedCategories)
                ? analysis.savedCategories
                : proposed.map(function (c) { return c.title; });
            var savedWrap = $('<div>').css({ color: '#14866d', fontWeight: 'bold', marginBottom: '4px' })
                .text('जोड़ी गई श्रेणियाँ (' + savedCats.length + '):');
            tdDetails.append(savedWrap);
            if (savedCats.length > 0) {
                tdDetails.append($('<div>').css('fontSize', '12px').text(savedCats.join(' | ')));
            }
            var wikiDiffUrl = mwObj.util && typeof mwObj.util.getUrl === 'function'
                ? mwObj.util.getUrl(pageTitle, { diff: 'cur', oldid: 'prev' })
                : '#';
            tdDetails.append(
                $('<a>')
                    .attr({ href: wikiDiffUrl, target: '_blank', rel: 'noopener noreferrer' })
                    .css({ display: 'inline-block', fontSize: '12px', marginTop: '4px' })
                    .text('विकि पर अंतर देखें ↗')
            );
        } else if (effectiveStatus === 'ready') {
            if (proposed.length > 0) {
                var catListWrap = $('<div>').addClass('catsync-cat-check-list');
                for (var c = 0; c < proposed.length; c++) {
                    var item = proposed[c];
                    var lbl = $('<label>').addClass('catsync-cat-check-item');
                    var chk = $('<input>')
                        .attr({
                            type: 'checkbox',
                            'data-title': item.title,
                            'data-wiki': item.sourceWiki || ''
                        })
                        .addClass('catsync-row-cat-chk')
                        .prop('checked', item.selected !== false);
                    lbl.append(chk).append($('<span>').text(item.title));
                    if (item.sourceWiki) {
                        lbl.append($('<span>').css({ color: '#54595d', fontSize: '11px' }).text('(' + item.sourceWiki + ')'));
                    }
                    catListWrap.append(lbl);
                }
                tdDetails.append(catListWrap);
            } else {
                tdDetails.append($('<div>').css({ fontSize: '12px', color: '#54595d' }).text('श्रेणी जोड़ के बिना केवल रखरखाव/स्वास्थ्य सुधार प्रस्तावित।'));
            }

            var extras = [];
            if (settingsSnap.removeUncat && Array.isArray(analysis.maintenanceTemplatesFound) && analysis.maintenanceTemplatesFound.length > 0) {
                extras.push('हटने वाला साँचा: ' + analysis.maintenanceTemplatesFound.join(', '));
            }
            if (settingsSnap.defaultSortAuto && analysis.defaultSort && analysis.defaultSort.suggested && !analysis.defaultSort.existing) {
                extras.push('DEFAULTSORT: ' + analysis.defaultSort.suggested);
            }
            if (Array.isArray(analysis.missingInHindi) && analysis.missingInHindi.length > 0) {
                extras.push('हिंदी में अनुपलब्ध: ' + analysis.missingInHindi.length);
            }
            if (extras.length > 0) {
                tdDetails.append($('<div>').css({ fontSize: '11px', color: '#54595d', marginTop: '4px' }).text(extras.join(' | ')));
            }
            if (Array.isArray(analysis.warnings) && analysis.warnings.length > 0) {
                tdDetails.append($('<div>').css({ fontSize: '11px', color: '#ac6600', marginTop: '2px' }).text('चेतावनी: ' + analysis.warnings.join('; ')));
            }
        } else {
            tdDetails.append($('<div>').css('color', effectiveStatus === 'error' ? '#d33' : '#54595d').text(analysis.skipReason || 'लागू नहीं'));
            var existCount = Array.isArray(analysis.existingCategories) ? analysis.existingCategories.length : 0;
            var missCount = Array.isArray(analysis.missingInHindi) ? analysis.missingInHindi.length : 0;
            if (existCount > 0 || missCount > 0) {
                tdDetails.append(
                    $('<div>')
                        .css({ fontSize: '11px', color: '#72777d', marginTop: '3px' })
                        .text('मौजूदा श्रेणियाँ: ' + existCount + (missCount > 0 ? ' | हिंदी में अनुपलब्ध: ' + missCount : ''))
                );
            }
        }

        // Col 3: Status
        var statusClass = 'catsync-status-skipped';
        var statusLabel = 'छोड़ा गया';
        if (effectiveStatus === 'saved') {
            statusClass = 'catsync-status-saved';
            statusLabel = 'पूर्ण / सहेजा गया';
        } else if (effectiveStatus === 'ready') {
            statusClass = 'catsync-status-ready';
            statusLabel = settingsSnap.dryRun ? 'परीक्षित (तैयार)' : 'सहेजने हेतु तैयार';
        } else if (effectiveStatus === 'blocked') {
            statusClass = 'catsync-status-error';
            statusLabel = 'निषिद्ध';
        } else if (effectiveStatus === 'error') {
            statusClass = 'catsync-status-error';
            statusLabel = 'त्रुटि';
        }
        var tdStatus = $('<td>').append($('<span>').addClass('catsync-row-status ' + statusClass).text(statusLabel));

        // Col 4: Actions
        var tdActions = $('<td>');
        var actWrap = $('<div>').addClass('catsync-btn-row').css('gap', '4px');

        if (effectiveStatus === 'ready' && !isSaved) {
            actWrap.append(
                $('<button>')
                    .attr('type', 'button')
                    .addClass('mw-ui-button mw-ui-progressive catsync-row-save-btn')
                    .css({ padding: '3px 8px', fontSize: '11px', cursor: 'pointer', fontWeight: 'bold' })
                    .text('संशोधन सहेजें')
            );
        }
        if (effectiveStatus === 'ready' || isSaved) {
            actWrap.append(
                $('<button>')
                    .attr('type', 'button')
                    .addClass('mw-ui-button catsync-row-diff-btn')
                    .css({ padding: '3px 8px', fontSize: '11px', cursor: 'pointer' })
                    .text('अंतर देखें')
            );
        }
        actWrap.append(
            $('<button>')
                .attr('type', 'button')
                .addClass('mw-ui-button catsync-row-remove-btn')
                .css({ padding: '3px 8px', fontSize: '11px', cursor: 'pointer' })
                .text('हटाएँ')
        );
        tdActions.append(actWrap);

        tr.append(tdTitle, tdDetails, tdStatus, tdActions);

        var entryObj = {
            key: rowKey,
            tr: tr,
            diffTr: null,
            analysis: analysis,
            settings: settingsSnap,
            isSaving: false
        };
        resultsTableMap[rowKey] = entryObj;

        if (existingEntry && existingEntry.tr && existingEntry.tr.parent().length > 0) {
            existingEntry.tr.replaceWith(tr);
        } else {
            tbody.append(tr);
        }

        // Bind row interactions
        tr.on('change', '.catsync-row-cat-chk', function () {
            if (entryObj.diffTr) {
                renderInlineDiffContents(entryObj);
            }
            updateResultsTableControls();
        });

        tr.find('.catsync-row-diff-btn').on('click', function () {
            var btn = $(this);
            if (entryObj.diffTr) {
                entryObj.diffTr.remove();
                entryObj.diffTr = null;
                btn.text('अंतर देखें');
                return;
            }
            var diffRow = $('<tr>').addClass('catsync-diff-row').append($('<td>').attr('colspan', '4'));
            entryObj.diffTr = diffRow;
            tr.after(diffRow);
            renderInlineDiffContents(entryObj);
            btn.text('अंतर छिपाएँ');
        });

        tr.find('.catsync-row-save-btn').on('click', function () {
            saveTableRow(rowKey);
        });

        tr.find('.catsync-row-remove-btn').on('click', function () {
            removeTableRowEntry(rowKey);
        });

        updateResultsTableControls();
    }

    function getUsername() {
        return mwObj.config && typeof mwObj.config.get === 'function'
            ? mwObj.config.get('wgUserName')
            : null;
    }

    // Wire helper panel handlers (Tools 2, 3, 7)
    helperPanels.initHandlers(function () { return apiClient; }, getUsername);

    function switchTab(tabName) {
        var showHelpers = (tabName === 'helpers');
        $('#catsync-panel-main').toggle(!showHelpers);
        $('#catsync-panel-helpers').toggle(showHelpers);
        $('#catsync-tab-main')
            .toggleClass('catsync-tab-active', !showHelpers)
            .attr('aria-selected', String(!showHelpers));
        $('#catsync-tab-helpers')
            .toggleClass('catsync-tab-active', showHelpers)
            .attr('aria-selected', String(showHelpers));
    }

    function updateHelpersBadge() {
        var missingCount = Object.keys(helperPanels.getMissingFrequencyMap() || {}).length;
        var totalBadge = missingCount + healthBadgeCount;
        var badgeEl = $('#catsync-helpers-badge');
        if (totalBadge > 0) {
            badgeEl.text(totalBadge).show();
        } else {
            badgeEl.text('0').hide();
        }
    }

    $('#catsync-tab-main, #catsync-back-main-btn').on('click', function () {
        switchTab('main');
    });
    $('#catsync-tab-helpers, #catsync-open-helpers-btn').on('click', function () {
        switchTab('helpers');
    });

    // Pre-fill ?targetpage=
    var urlTargetPage = mwObj.util && typeof mwObj.util.getParamValue === 'function'
        ? mwObj.util.getParamValue('targetpage')
        : null;
    if (urlTargetPage) {
        $('#catsync-input').val(urlTargetPage);
        updateLineCount();
    } else if (sessionStore && typeof sessionStore.loadSession === 'function') {
        var savedSession = sessionStore.loadSession();
        helperPanels.showSessionBanner(savedSession, {
            onRestore: function (s) {
                if (Array.isArray(s.queue)) {
                    $('#catsync-input').val(s.queue.join('\n'));
                }
                if (Array.isArray(s.rejected)) {
                    $('#catsync-rejected').val(s.rejected.join('\n'));
                }
                if (Array.isArray(s.processed)) {
                    processedPagesSet = new Set(s.processed);
                }
                if (s.settings) {
                    applySettingsToDom(s.settings);
                }
                if (s.missingFrequency) {
                    helperPanels.setMissingFrequencyMap(s.missingFrequency);
                    updateHelpersBadge();
                }
                updateLineCount();
                notify('पिछला सत्र सफलतापूर्वक पुनर्स्थापित किया गया।', 'success');
            },
            onDiscard: function () {
                if (typeof sessionStore.clearSession === 'function') {
                    sessionStore.clearSession();
                }
            }
        });
    }

    $('#catsync-input').on('input', function () {
        updateLineCount();
        persistSession();
    });

    // Source type switcher (Tool 5)
    var sourceMeta = templates.getSourceMetaMap();
    $('#catsync-source-type').on('change', function () {
        var type = $(this).val();
        var meta = sourceMeta[type] || sourceMeta.cat;
        $('#catsync-input-label').text(meta.label);
        $('#catsync-source-input').attr('placeholder', meta.placeholder);
        var hintEl = $('#catsync-source-hint').empty();
        hintEl.append($('<b>').text('प्रक्रिया निर्देश: ')).append($('<span>').text(meta.hint));

        if (type === 'user') {
            $('#catsync-source-input').val(getUsername() || '');
        } else {
            $('#catsync-source-input').val('');
        }
        if (type === 'allpages' && $('#catsync-ns').val() === 'all') {
            $('#catsync-ns').val('0');
        }
        $('#catsync-source-input-wrap').toggle(type !== 'uncategorized');
        $('#catsync-depth-wrap').toggle(type === 'subcat');
        $('#catsync-advanced-loader-box').toggle(type === 'petscan' || type === 'sparql');
    });

    $('#catsync-clear-log-btn').on('click', function () {
        $('#catsync-log').empty().append($('<em>').css('color', '#72777d').text('कार्यवाही का विवरण यहाँ प्रदर्शित होगा...'));
        plainLogEntries = [];
    });

    // Phase 1 Fetch button
    $('#catsync-fetch-btn').on('click', async function () {
        var sourceType = $('#catsync-source-type').val();
        var nsVal = $('#catsync-ns').val();
        var singleInput = ($('#catsync-source-input').val() || '').trim();
        var advInput = ($('#catsync-advanced-input').val() || '').trim();
        var inputVal = ((sourceType === 'petscan' || sourceType === 'sparql') && advInput) ? advInput : singleInput;
        var limitVal = parseInt($('#catsync-limit').val(), 10) || 100;
        var depthVal = parseInt($('#catsync-subcat-depth').val(), 10) || 1;

        var needsInput = sourceType !== 'allpages' && sourceType !== 'uncategorized';
        if (needsInput && !inputVal) {
            notify('कृपया इनपुट बॉक्स 3 में वांछित नाम या डेटा दर्ज करें।', 'warn');
            $('#catsync-source-input').focus();
            return;
        }

        if (!batchLoaders || typeof batchLoaders.loadFromSource !== 'function') {
            notify('बैच लोडर सेवा उपलब्ध नहीं है।', 'error');
            return;
        }

        var btn = $(this);
        btn.prop('disabled', true).text('लोड किया जा रहा है...');
        try {
            var res = await batchLoaders.loadFromSource({
                sourceType: sourceType,
                input: inputVal,
                ns: nsVal,
                limit: limitVal,
                depth: depthVal
            });
            var fetchedTitles = (res && Array.isArray(res.titles)) ? res.titles : [];
            if (fetchedTitles.length > 0) {
                var added = appendTitlesToBox(fetchedTitles);
                notify('कुल ' + fetchedTitles.length + ' पृष्ठ प्राप्त हुए, जिनमें से ' + added + ' नए पृष्ठ कार्य-सूची में जोड़े गए।', 'success');
            } else {
                notify('निर्दिष्ट मापदंड के अंतर्गत कोई पृष्ठ प्राप्त नहीं हुआ।', 'warn');
            }
        } catch (err) {
            notify('पृष्ठ लोड करने में त्रुटि: ' + (err && err.message ? err.message : String(err)), 'error');
        } finally {
            btn.prop('disabled', false).text('सूची में जोड़ें');
        }
    });

    // Load My Created Pages (BUG-24 fix: check wgUserName !== null)
    $('#catsync-load-my').on('click', async function () {
        var username = getUsername();
        if (!username) {
            notify('आपके द्वारा निर्मित पृष्ठ लोड करने हेतु लॉग-इन आवश्यक है (सदस्य नाम उपलब्ध नहीं)।', 'warn');
            return;
        }
        if (!batchLoaders || typeof batchLoaders.loadFromSource !== 'function') {
            notify('बैच लोडर सेवा उपलब्ध नहीं है।', 'error');
            return;
        }
        var btn = $(this);
        btn.prop('disabled', true).text('लोड किया जा रहा है...');
        try {
            var res = await batchLoaders.loadFromSource({
                sourceType: 'user',
                input: username,
                ns: $('#catsync-ns').val(),
                limit: parseInt($('#catsync-limit').val(), 10) || 100
            });
            var titles = (res && Array.isArray(res.titles)) ? res.titles : [];
            if (titles.length > 0) {
                var added = appendTitlesToBox(titles);
                notify('आपके द्वारा निर्मित ' + added + ' पृष्ठ कार्य-सूची में जोड़े गए।', 'success');
            } else {
                notify('चयनित नामस्थान में आपके द्वारा निर्मित कोई नया पृष्ठ नहीं मिला।', 'warn');
            }
        } catch (err) {
            notify('पृष्ठ लोड करने में त्रुटि: ' + (err && err.message ? err.message : String(err)), 'error');
        } finally {
            btn.prop('disabled', false).text('मेरे द्वारा निर्मित पृष्ठ जोड़ें');
        }
    });

    // Clean list (BUG-08 & BUG-09 fix via wikitext.cleanPageList)
    $('#catsync-clean').on('click', function () {
        var raw = $('#catsync-input').val() || '';
        var cleaned = typeof wikitextMod.cleanPageList === 'function'
            ? wikitextMod.cleanPageList(raw)
            : getLines('#catsync-input');
        $('#catsync-input').val(cleaned.join('\n'));
        updateLineCount();
        persistSession();
        notify('सूची स्वच्छ कर दी गई है (कुल ' + cleaned.length + ' पृष्ठ शेष)।', 'success');
    });

    $('#catsync-remove-done').on('click', function () {
        if (processedPagesSet.size === 0) {
            notify('अभी तक किसी भी पृष्ठ का परीक्षण नहीं किया गया है।', 'warn');
            return;
        }
        var lines = getLines('#catsync-input');
        var remaining = lines.filter(function (s) {
            var cleanName = typeof wikitextMod.normalizePageTitle === 'function'
                ? wikitextMod.normalizePageTitle(s)
                : s.split('[[').join('').split(']]').join('').trim();
            return cleanName && !processedPagesSet.has(cleanName) && !processedPagesSet.has(s);
        });
        $('#catsync-input').val(remaining.join('\n'));
        updateLineCount();
        persistSession();
        notify('परीक्षित पृष्ठ कार्य-सूची से हटा दिए गए हैं।', 'success');
    });

    $('#catsync-clear').on('click', function () {
        $('#catsync-input').val('');
        $('#catsync-rejected').val('');
        updateLineCount();
        persistSession();
    });

    // Tool 6: Copy log with \n and textarea fallback
    $('#catsync-copy-log').on('click', function () {
        var text = typeof exporters.formatPlainTextLog === 'function'
            ? exporters.formatPlainTextLog(plainLogEntries)
            : plainLogEntries.map(function (e) { return e.text; }).join('\n');
        helperPanels.copyTextWithFallback(text).then(function (ok) {
            notify(
                ok ? 'प्रणाली लॉग क्लिपबोर्ड पर प्रतिलिपि कर लिया गया है।' : 'लॉग प्रतिलिपि विफल रही।',
                ok ? 'success' : 'warn'
            );
        });
    });

    // Tool 6: Exporters
    $('#catsync-export-wikitext').on('click', function () {
        if (typeof exporters.exportAsWikitextTable !== 'function') {
            return;
        }
        var out = exporters.exportAsWikitextTable(lastBatchResults, helperPanels.getMissingFrequencyMap());
        helperPanels.showExportOutput('Wikitext तालिका', out, 'catsync-report.txt');
    });

    $('#catsync-export-csv').on('click', function () {
        if (typeof exporters.exportAsCsv !== 'function') {
            return;
        }
        var out = exporters.exportAsCsv(lastBatchResults, helperPanels.getMissingFrequencyMap(), { bom: true });
        helperPanels.showExportOutput('CSV', out, 'catsync-report.csv');
    });

    $('#catsync-export-json').on('click', function () {
        if (typeof exporters.exportAsJson !== 'function') {
            return;
        }
        var out = exporters.exportAsJson({
            exportedAt: new Date().toISOString(),
            queue: getLines('#catsync-input'),
            rejected: getLines('#catsync-rejected'),
            blacklist: helperPanels.getBlacklist(),
            missingFrequency: helperPanels.getMissingFrequencyMap(),
            results: lastBatchResults
        });
        helperPanels.showExportOutput('JSON', out, 'catsync-report.json');
    });

    async function runPreFilter(notifyOnDone) {
        var rawList = getLines('#catsync-input');
        if (rawList.length === 0) {
            if (notifyOnDone) {
                notify('निस्यंदन हेतु बॉक्स 2A में कोई पृष्ठ उपलब्ध नहीं है।', 'warn');
            }
            return [];
        }
        if (!apiClient || typeof apiClient.executeBatchPreFilter !== 'function') {
            throw new Error('Pre-Filter API उपलब्ध नहीं है');
        }

        var settings = readSettingsFromDom();
        var preRes = await apiClient.executeBatchPreFilter(rawList, {
            wikiMode: settings.wikiMode,
            enabledSites: settings.enabledSites
        });

        var validList = Array.isArray(preRes.valid) ? preRes.valid : [];
        var newlyRejected = Array.isArray(preRes.rejected)
            ? preRes.rejected.map(function (r) { return r.title + ' [' + r.reason + ']'; })
            : [];
        lastPreFilterCache = {
            siteFilter: preRes.siteFilter || (settings.wikiMode === 'enonly' ? 'enwiki' : (settings.enabledSites || []).join('|')),
            entitiesByQid: preRes.entitiesByQid || {}
        };

        var existingRejected = getLines('#catsync-rejected');
        $('#catsync-input').val(validList.join('\n'));
        $('#catsync-rejected').val(existingRejected.concat(newlyRejected).join('\n'));
        updateLineCount();
        persistSession();

        if (notifyOnDone) {
            notify('निस्यंदन पूर्ण: ' + validList.length + ' योग्य पृष्ठ मुख्य कार्य-सूची में रखे गए तथा ' + newlyRejected.length + ' पृष्ठ बॉक्स 2B में पृथक किए गए।', 'success');
        }
        return validList;
    }

    $('#catsync-prefilter-btn').on('click', async function () {
        var btn = $(this);
        btn.prop('disabled', true).text('विकीडेटा से निस्यंदन किया जा रहा है...');
        try {
            await runPreFilter(true);
        } catch (err) {
            notify('निस्यंदन प्रक्रिया में त्रुटि: ' + (err && err.message ? err.message : String(err)), 'error');
        } finally {
            btn.prop('disabled', false).text('विकीडेटा निस्यंदन (छन्नी) चलाएँ');
        }
    });

    $('#catsync-stop').on('click', function () {
        isStopRequested = true;
        $(this).prop('disabled', true).text('रोका जा रहा है...');
        abortActiveSleep();
        diffPanel.cancelPendingReview();
    });

    function updateStatsUI(progress) {
        var total = progress.total || 0;
        var done = progress.done || 0;
        var pct = total > 0 ? Math.round((done / total) * 100) : 0;
        $('#stat-total').text(total);
        $('#stat-done').text(done);
        $('#stat-edited').text(progress.edited || 0);
        $('#stat-skipped').text(progress.skipped || 0);
        $('#stat-percent').text(pct + '%');
        $('#stat-bar').css('width', pct + '%');
    }

    $('#catsync-clear-done-rows-btn').on('click', function () {
        if (isRunning || isBatchSaving) {
            return;
        }
        var keys = Object.keys(resultsTableMap);
        for (var i = 0; i < keys.length; i++) {
            var entry = resultsTableMap[keys[i]];
            if (entry && entry.tr && entry.tr.attr('data-done') === '1') {
                removeTableRowEntry(keys[i]);
            }
        }
        updateResultsTableControls();
    });

    $('#catsync-clear-table-btn').on('click', function () {
        if (isRunning || isBatchSaving) {
            return;
        }
        $('#catsync-results-tbody').empty();
        resultsTableMap = Object.create(null);
        updateResultsTableControls();
    });

    $('#catsync-save-all-ready-btn').on('click', async function () {
        if (isRunning || isBatchSaving) {
            return;
        }
        var readyKeys = [];
        $('#catsync-results-tbody tr.catsync-result-row[data-status="ready"]').each(function () {
            var k = $(this).attr('data-key');
            var ent = resultsTableMap[k];
            if (ent && ent.analysis && !ent.analysis.saved && computeRowHasChange(ent, collectRowSelection(ent))) {
                readyKeys.push(k);
            }
        });
        if (readyKeys.length === 0) {
            notify('सहेजने हेतु कोई तैयार पृष्ठ उपलब्ध नहीं है।', 'warn');
            return;
        }

        var settings = readSettingsFromDom();
        var delaySec = (isNaN(settings.delaySec) || settings.delaySec < 1) ? 3 : settings.delaySec;
        var stopBtn = $('#catsync-stop');

        isBatchSaving = true;
        isStopRequested = false;
        setMutatingControlsDisabled(true);
        stopBtn.show().prop('disabled', false).text('प्रक्रिया रोकें');
        logMsg('विवरण तालिका से ' + readyKeys.length + ' तैयार पृष्ठ क्रमशः सहेजे जा रहे हैं...', '#3366cc', { bold: true });

        var savedCount = 0;
        try {
            for (var i = 0; i < readyKeys.length; i++) {
                if (isStopRequested) {
                    logMsg('उपयोगकर्ता द्वारा तालिका सहेजने की प्रक्रिया रोकी गई।', '#d33', { bold: true });
                    break;
                }
                var ok = await saveTableRow(readyKeys[i]);
                if (ok) {
                    savedCount++;
                }
                if (i < readyKeys.length - 1 && !isStopRequested && delaySec > 0) {
                    await abortableSleep(delaySec * 1000);
                }
            }
            notify('तालिका सहेजना पूर्ण: ' + savedCount + '/' + readyKeys.length + ' पृष्ठ संपादित हुए।', savedCount > 0 ? 'success' : 'warn');
            persistSession();
        } finally {
            isBatchSaving = false;
            abortActiveSleep();
            setMutatingControlsDisabled(false);
            stopBtn.hide().prop('disabled', false).text('प्रक्रिया रोकें');
        }
    });

    // Main Start Handler (BUG-14 & BUG-27 fixed: re-entrancy guard + full try/catch/finally)
    $('#catsync-start').on('click', async function () {
        if (isRunning || isBatchSaving) {
            return;
        }
        isRunning = true;
        var settings = readSettingsFromDom();
        if (isNaN(settings.delaySec) || settings.delaySec < 1) {
            settings.delaySec = 3;
        }

        var startBtn = $(this);
        var stopBtn = $('#catsync-stop');
        $('#catsync-log').empty();
        plainLogEntries = [];
        healthBadgeCount = 0;
        updateHelpersBadge();

        isStopRequested = false;
        setMutatingControlsDisabled(true);
        startBtn.text('प्रक्रिया संचालित है...');
        stopBtn.show().prop('disabled', false).text('प्रक्रिया रोकें');

        try {
            if (settings.autoPreFilter) {
                logMsg('चरण 1/2: विकीडेटा पूर्व-निस्यंदन (Pre-Filter) संचालित किया जा रहा है...', '#3366cc', { bold: true });
                await runPreFilter(false);
                var rejCountNow = getLines('#catsync-rejected').length;
                logMsg('पूर्व-निस्यंदन पूर्ण: अंतरविकी कड़ी रहित पृष्ठ (कुल ' + rejCountNow + ') बॉक्स 2B में पृथक कर दिए गए हैं।', '#14866d');
            }

            var rawList = getLines('#catsync-input');
            if (rawList.length === 0) {
                logMsg('संपादन हेतु कोई योग्य पृष्ठ शेष नहीं है।', '#ac6600');
                notify('मुख्य कार्य-सूची (बॉक्स 2A) में कोई योग्य पृष्ठ शेष नहीं है।', 'warn');
                return;
            }

            if (!syncEngine || typeof syncEngine.runBatch !== 'function') {
                throw new Error('SyncEngine उपलब्ध नहीं है');
            }

            $('#catsync-stats').show();
            updateStatsUI({ total: rawList.length, done: 0, edited: 0, skipped: 0 });

            var scanDelaySec = settings.dryRun ? 0 : settings.delaySec;
            var scanConcurrency = settings.dryRun ? 4 : 1;
            var activeSiteFilter = settings.wikiMode === 'enonly' ? 'enwiki' : (settings.enabledSites || []).join('|');
            var wdHintCache = (lastPreFilterCache && lastPreFilterCache.siteFilter === activeSiteFilter)
                ? { siteFilter: lastPreFilterCache.siteFilter, map: lastPreFilterCache.entitiesByQid }
                : null;

            if (settings.dryRun) {
                logMsg('परीक्षण मोड (Dry Run): कुल ' + rawList.length + ' पृष्ठों का बिना संपादन तीव्र स्कैन प्रारंभ किया जा रहा है (तालिका में अंतर देखकर सहेज सकते हैं)...', '#3366cc', { bold: true });
            } else {
                logMsg('कुल ' + rawList.length + ' योग्य पृष्ठों पर श्रेणी समन्वयन प्रारंभ किया जा रहा है (समयांतराल: ' + settings.delaySec + ' सेकंड)...', '#3366cc', { bold: true });
            }

            var lastAnalyzedRef = null;
            var batchSummary = await syncEngine.runBatch(rawList, {
                wikiMode: settings.wikiMode,
                enabledSites: settings.enabledSites,
                delaySec: scanDelaySec,
                concurrency: scanConcurrency,
                dryRun: settings.dryRun,
                minor: settings.minor,
                removeMaintenanceTemplates: settings.removeUncat,
                applyDefaultSort: settings.defaultSortAuto,
                customBlacklist: helperPanels.getBlacklist(),
                scriptUser: getUsername() || 'AutoCategorySync',
                wdEntityCache: wdHintCache
            }, {
                isStopped: function () {
                    return isStopRequested;
                },
                onLog: function (msg, level) {
                    var color = level === 'error' ? '#d33' : '#202122';
                    logMsg(msg, color);
                },
                onPageAnalyzed: function (analysis, idx) {
                    lastAnalyzedRef = analysis;
                    var pTitle = analysis.canonicalTitle || analysis.title || '';
                    var pUrl = mwObj.util && typeof mwObj.util.getUrl === 'function' ? mwObj.util.getUrl(pTitle) : '#';
                    logMsg('----------------------------------------', '#c8ccd1');
                    logMsg(null, '#202122', {
                        prefix: '[' + (idx + 1) + '/' + rawList.length + '] ',
                        link: { href: pUrl, label: pTitle },
                        suffix: ' का परीक्षण किया जा रहा है...'
                    });

                    if (Array.isArray(analysis.missingInHindi) && analysis.missingInHindi.length > 0) {
                        helperPanels.recordMissingCategories(analysis.missingInHindi);
                        updateHelpersBadge();
                        if (settings.showMissing) {
                            var mNames = analysis.missingInHindi.map(function (m) {
                                return typeof m === 'string' ? m : m.foreignTitle;
                            });
                            logMsg('हिंदी में अनुपलब्ध अंग्रेज़ी श्रेणियाँ (' + mNames.length + '): ' + mNames.join(', '), '#72777d', { italic: true });
                        }
                    }

                    if (analysis.healthAudit && Array.isArray(analysis.healthAudit.issues) && analysis.healthAudit.issues.length > 0) {
                        helperPanels.renderHealthAudit(analysis);
                        healthBadgeCount += analysis.healthAudit.issues.length;
                        updateHelpersBadge();
                    }

                    upsertResultRow(analysis, settings);

                    if (analysis.status === 'skipped' || analysis.status === 'blocked') {
                        logMsg('छोड़ा गया: ' + (analysis.skipReason || 'लागू नहीं'), '#ac6600');
                        if (analysis.skipReason && /अनुपस्थित|QID|कड़ी अनुपलब्ध/.test(analysis.skipReason)) {
                            moveToRejectedBox(pTitle, analysis.skipReason);
                        }
                        markAsProcessed(pTitle);
                    } else if (settings.dryRun && analysis.status === 'ready') {
                        var propTitles = Array.isArray(analysis.proposedCategories)
                            ? analysis.proposedCategories.map(function (c) { return c.title; })
                            : [];
                        logMsg('[परीक्षण मोड] प्रस्तावित श्रेणियाँ (' + propTitles.length + '): ' + (propTitles.join(', ') || 'कोई नहीं') + ' | सारांश: ' + (analysis.editSummary || ''), '#14866d');
                    }
                },
                confirmSave: async function (analysis) {
                    // Tool 1: Zero Auto-Save — pause for explicit user confirmation
                    var selection = await diffPanel.openReview(analysis, {
                        minor: settings.minor,
                        removeUncat: settings.removeUncat,
                        defaultSortAuto: settings.defaultSortAuto
                    });
                    if (!selection || !selection.confirmed || selection.skip) {
                        logMsg('उपयोगकर्ता समीक्षा द्वारा छोड़ा गया: ' + (analysis.canonicalTitle || analysis.title), '#ac6600');
                        return { skip: true };
                    }
                    analysis.savedCategories = Array.isArray(selection.selectedCategories) ? selection.selectedCategories.slice() : [];
                    return selection;
                },
                onProgress: function (progress) {
                    if (lastAnalyzedRef && lastAnalyzedRef.saved) {
                        var editedTitle = lastAnalyzedRef.canonicalTitle || lastAnalyzedRef.title;
                        var diffUrl = mwObj.util && typeof mwObj.util.getUrl === 'function'
                            ? mwObj.util.getUrl(editedTitle, { diff: 'cur', oldid: 'prev' })
                            : '#';
                        logMsg(null, '#14866d', {
                            prefix: 'संपादित (',
                            link: { href: diffUrl, label: 'अंतर देखें' },
                            suffix: '): ' + editedTitle
                        });
                        upsertResultRow(lastAnalyzedRef, settings);
                        markAsProcessed(editedTitle);
                    } else if (lastAnalyzedRef && lastAnalyzedRef.status === 'error') {
                        upsertResultRow(lastAnalyzedRef, settings);
                    } else if (lastAnalyzedRef && lastAnalyzedRef.status === 'ready' && !settings.dryRun && lastAnalyzedRef.saved === false) {
                        lastAnalyzedRef.status = 'skipped';
                        lastAnalyzedRef.skipReason = 'उपयोगकर्ता समीक्षा द्वारा छोड़ा गया';
                        upsertResultRow(lastAnalyzedRef, settings);
                        markAsProcessed(lastAnalyzedRef.canonicalTitle || lastAnalyzedRef.title);
                    }
                    lastAnalyzedRef = null;
                    updateStatsUI(progress);
                }
            });

            lastBatchResults = (batchSummary && Array.isArray(batchSummary.results)) ? batchSummary.results : [];
            if (isStopRequested) {
                logMsg('उपयोगकर्ता के निर्देशानुसार प्रक्रिया बीच में रोक दी गई।', '#d33', { bold: true });
            } else {
                logMsg('----------------------------------------', '#c8ccd1');
                logMsg('प्रक्रिया पूर्ण हुई।', '#3366cc', { bold: true });
            }
            persistSession();
        } catch (err) {
            var errMsg = err && err.message ? err.message : String(err);
            logMsg('त्रुटि: ' + errMsg, '#d33', { bold: true });
            notify('प्रक्रिया में त्रुटि: ' + errMsg, 'error');
        } finally {
            isRunning = false;
            diffPanel.cancelPendingReview();
            abortActiveSleep();
            setMutatingControlsDisabled(false);
            startBtn.text('प्रक्रिया प्रारंभ करें');
            stopBtn.hide().prop('disabled', false).text('प्रक्रिया रोकें');
        }
    });

    return {
        mounted: true,
        portletsRegistered: true,
        apiClient: apiClient,
        batchLoaders: batchLoaders,
        sessionStore: sessionStore,
        syncEngine: syncEngine,
        diffPanel: diffPanel,
        helperPanels: helperPanels,
        getPlainLogEntries: function () { return plainLogEntries.slice(); }
    };
}

/* @catsync-exports-start */
module.exports = {
    isSpecialCatSyncPage: isSpecialCatSyncPage,
    registerPortlets: registerPortlets,
    initCatSyncApp: initCatSyncApp
};
/* @catsync-exports-end */
