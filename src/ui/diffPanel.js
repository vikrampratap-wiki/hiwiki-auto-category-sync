'use strict';

/* @catsync-imports-start */
/* @catsync-imports-end */

function fallbackComputeLineDiff(oldText, newText) {
    var oldLines = String(oldText || '').split('\n');
    var newLines = String(newText || '').split('\n');
    var maxLen = Math.max(oldLines.length, newLines.length);
    var out = [];
    for (var i = 0; i < maxLen; i++) {
        var hasOld = i < oldLines.length;
        var hasNew = i < newLines.length;
        if (hasOld && hasNew && oldLines[i] === newLines[i]) {
            out.push({ type: 'equal', oldLineNumber: i + 1, newLineNumber: i + 1, text: oldLines[i] });
        } else {
            if (hasOld) {
                out.push({ type: 'remove', oldLineNumber: i + 1, newLineNumber: null, text: oldLines[i] });
            }
            if (hasNew) {
                out.push({ type: 'add', oldLineNumber: null, newLineNumber: i + 1, text: newLines[i] });
            }
        }
    }
    return out;
}

function createDiffPanel(jQuery, mw, deps) {
    var d = deps || {};
    var wikitextMod = d.wikitext || {};
    var pendingResolve = null;

    function getPanel() {
        return jQuery('#catsync-review-panel');
    }

    function renderDiffInto(containerEl, diffLines) {
        var container = jQuery(containerEl).empty();
        var scroll = jQuery('<div>');
        var table = jQuery('<table>').addClass('catsync-diff-table');
        var thead = jQuery('<thead>');
        var headRow = jQuery('<tr>')
            .append(jQuery('<th>').css({ width: '48px', background: '#eaecf0' }).text('पुरानी'))
            .append(jQuery('<th>').css({ width: '45%', background: '#eaecf0' }).text('वर्तमान विकिटेक्स्ट'))
            .append(jQuery('<th>').css({ width: '48px', background: '#eaecf0' }).text('नई'))
            .append(jQuery('<th>').css({ width: '45%', background: '#eaecf0' }).text('प्रस्तावित विकिटेक्स्ट'));
        thead.append(headRow);
        table.append(thead);

        var tbody = jQuery('<tbody>');
        var lines = diffLines || [];

        for (var i = 0; i < lines.length; i++) {
            var item = lines[i];
            if (item.type === 'equal') {
                var eqRow = jQuery('<tr>');
                eqRow.append(jQuery('<td>').addClass('catsync-diff-eq').text(item.oldLineNumber != null ? String(item.oldLineNumber) : ''));
                eqRow.append(jQuery('<td>').addClass('catsync-diff-eq').text(item.text));
                eqRow.append(jQuery('<td>').addClass('catsync-diff-eq').text(item.newLineNumber != null ? String(item.newLineNumber) : ''));
                eqRow.append(jQuery('<td>').addClass('catsync-diff-eq').text(item.text));
                tbody.append(eqRow);
            } else if (item.type === 'remove') {
                var nextItem = (i + 1 < lines.length && lines[i + 1].type === 'add') ? lines[i + 1] : null;
                var pairRow = jQuery('<tr>');
                pairRow.append(jQuery('<td>').addClass('catsync-diff-rem').text(item.oldLineNumber != null ? String(item.oldLineNumber) : ''));
                pairRow.append(jQuery('<td>').addClass('catsync-diff-rem').text('- ' + item.text));
                if (nextItem) {
                    pairRow.append(jQuery('<td>').addClass('catsync-diff-add').text(nextItem.newLineNumber != null ? String(nextItem.newLineNumber) : ''));
                    pairRow.append(jQuery('<td>').addClass('catsync-diff-add').text('+ ' + nextItem.text));
                    i++;
                } else {
                    pairRow.append(jQuery('<td>').addClass('catsync-diff-eq').text(''));
                    pairRow.append(jQuery('<td>').addClass('catsync-diff-eq').text(''));
                }
                tbody.append(pairRow);
            } else if (item.type === 'add') {
                var addRow = jQuery('<tr>');
                addRow.append(jQuery('<td>').addClass('catsync-diff-eq').text(''));
                addRow.append(jQuery('<td>').addClass('catsync-diff-eq').text(''));
                addRow.append(jQuery('<td>').addClass('catsync-diff-add').text(item.newLineNumber != null ? String(item.newLineNumber) : ''));
                addRow.append(jQuery('<td>').addClass('catsync-diff-add').text('+ ' + item.text));
                tbody.append(addRow);
            }
        }

        if (lines.length === 0) {
            var emptyRow = jQuery('<tr>').append(
                jQuery('<td>').attr('colspan', '4').css({ textAlign: 'center', color: '#72777d' }).text('कोई पाठ परिवर्तन नहीं है।')
            );
            tbody.append(emptyRow);
        }

        table.append(tbody);
        scroll.append(table);
        container.append(scroll);
    }

    function renderSideBySideDiff(diffLines) {
        renderDiffInto(jQuery('#catsync-review-diff'), diffLines);
    }

    function computeSelectionPreview(analysisResult, selOptions) {
        var opt = selOptions || {};
        var selectedCats = Array.isArray(opt.selectedCategories) ? opt.selectedCategories : [];
        var selectedWikis = Array.isArray(opt.selectedWikis) ? opt.selectedWikis : [];
        var doRemoveUncat = Boolean(opt.removeMaintenanceTemplates);
        var doHealthFix = Boolean(opt.applyHealthFixes);
        var defaultSortVal = opt.defaultSort || null;

        var workingText = analysisResult.originalWikitext || '';
        var healthFixesApplied = [];
        if (doHealthFix && analysisResult.healthAudit && analysisResult.healthAudit.proposedWikitext) {
            workingText = analysisResult.healthAudit.proposedWikitext;
            healthFixesApplied = analysisResult.healthAudit.appliedFixes || ['श्रेणी स्वास्थ्य सुधार'];
        }

        var removedTemplates = [];
        if (doRemoveUncat && typeof wikitextMod.removeMaintenanceTemplates === 'function') {
            var remRes = wikitextMod.removeMaintenanceTemplates(workingText, analysisResult.maintenanceTemplatesFound);
            workingText = remRes.wikitext;
            removedTemplates = remRes.removed || [];
        }

        var nextText = workingText;
        var effectiveAdded = selectedCats;
        var effectiveDefaultSort = defaultSortVal || null;
        if (selectedCats.length > 0 || defaultSortVal) {
            if (typeof wikitextMod.insertCategoriesMosOrder === 'function') {
                var insRes = wikitextMod.insertCategoriesMosOrder(workingText, selectedCats, {
                    ns: analysisResult.ns,
                    defaultSort: defaultSortVal || null
                });
                nextText = insRes.wikitext;
                if (Array.isArray(insRes.added)) {
                    effectiveAdded = insRes.added;
                }
                if (insRes.defaultSortAdded !== undefined) {
                    effectiveDefaultSort = insRes.defaultSortAdded;
                }
            } else {
                var catLines = selectedCats.map(function (c) { return '[[' + c + ']]'; }).join('\n');
                nextText = workingText ? (workingText + '\n' + catLines) : catLines;
            }
        }

        var summary = '';
        if (typeof wikitextMod.buildEditSummary === 'function') {
            summary = wikitextMod.buildEditSummary(effectiveAdded, selectedWikis, {
                removedTemplates: removedTemplates,
                healthFixes: healthFixesApplied,
                defaultSort: effectiveDefaultSort
            });
        } else {
            var countLabel = effectiveAdded.length === 1 ? '1 श्रेणी जोड़ी गई' : (effectiveAdded.length + ' श्रेणियाँ जोड़ी गईं');
            var srcText = selectedWikis.length > 0 ? (selectedWikis.join(', ') + ' विकिपीडिया से ') : '';
            summary = srcText + countLabel + ' ([[सदस्य:विक्रम प्रताप/AutoWikiLinker.js|स्वचालित श्रेणी योजक]])';
        }

        var diffLines = typeof wikitextMod.computeLineDiff === 'function'
            ? wikitextMod.computeLineDiff(analysisResult.originalWikitext || '', nextText)
            : fallbackComputeLineDiff(analysisResult.originalWikitext || '', nextText);

        var hasAnyChange = nextText !== (analysisResult.originalWikitext || '') &&
            (selectedCats.length > 0 || removedTemplates.length > 0 || healthFixesApplied.length > 0 || Boolean(defaultSortVal));

        return {
            nextText: nextText,
            summary: summary,
            diffLines: diffLines,
            hasAnyChange: hasAnyChange,
            removedTemplates: removedTemplates,
            healthFixesApplied: healthFixesApplied
        };
    }

    function computePreview(analysisResult) {
        var selectedCats = [];
        var selectedWikis = [];
        var wikiSeen = {};

        jQuery('#catsync-review-cats .catsync-cat-checkbox').each(function () {
            var cb = jQuery(this);
            if (cb.is(':checked')) {
                var catTitle = cb.attr('data-title');
                var wikiName = cb.attr('data-wiki') || '';
                if (catTitle) {
                    selectedCats.push(catTitle);
                }
                if (wikiName && !wikiSeen[wikiName]) {
                    wikiSeen[wikiName] = true;
                    selectedWikis.push(wikiName);
                }
            }
        });

        var existingCount = (analysisResult.existingCategories || []).length;
        var hasValidCat = (existingCount + selectedCats.length) >= 1;
        var uncatCheckbox = jQuery('#catsync-review-remove-uncat');
        var canRemoveUncat = (analysisResult.maintenanceTemplatesFound || []).length > 0 && hasValidCat;

        uncatCheckbox.prop('disabled', !canRemoveUncat);
        if (!canRemoveUncat) {
            uncatCheckbox.prop('checked', false);
        }
        var doRemoveUncat = canRemoveUncat && uncatCheckbox.is(':checked');
        var doHealthFix = jQuery('#catsync-review-apply-health').is(':checked');
        var doDefaultSort = jQuery('#catsync-review-apply-defaultsort').is(':checked');
        var defaultSortVal = doDefaultSort ? (jQuery('#catsync-review-defaultsort-val').val() || '').trim() : null;

        var preview = computeSelectionPreview(analysisResult, {
            selectedCategories: selectedCats,
            selectedWikis: selectedWikis,
            removeMaintenanceTemplates: doRemoveUncat,
            applyHealthFixes: doHealthFix,
            defaultSort: defaultSortVal || null
        });

        jQuery('#catsync-review-summary').text(preview.summary);
        renderSideBySideDiff(preview.diffLines);
        jQuery('#catsync-review-save').prop('disabled', !preview.hasAnyChange);

        return {
            selectedCategories: selectedCats,
            removeMaintenanceTemplates: doRemoveUncat,
            applyHealthFixes: doHealthFix,
            defaultSort: defaultSortVal || null
        };
    }

    function closeReview() {
        getPanel().hide();
        jQuery('#catsync-review-cats').empty();
        jQuery('#catsync-review-warnings').empty();
        jQuery('#catsync-review-diff').empty();
        jQuery('#catsync-review-save').off('click.catsyncReview');
        jQuery('#catsync-review-skip').off('click.catsyncReview');
        jQuery('#catsync-review-select-all').off('click.catsyncReview');
        jQuery('#catsync-review-deselect-all').off('click.catsyncReview');
    }

    function cancelPendingReview() {
        if (pendingResolve) {
            var res = pendingResolve;
            pendingResolve = null;
            closeReview();
            res({ confirmed: false, skip: true, selectedCategories: [], cancelled: true });
        }
    }

    function openReview(analysisResult, options) {
        cancelPendingReview();
        var opts = options || {};
        var panel = getPanel();

        var pageTitle = analysisResult.canonicalTitle || analysisResult.title || '';
        var pageUrl = (mw && mw.util && typeof mw.util.getUrl === 'function') ? mw.util.getUrl(pageTitle) : '#';

        var titleEl = jQuery('#catsync-review-title').empty();
        titleEl.append(
            jQuery('<a>')
                .attr({ href: pageUrl, target: '_blank', rel: 'noopener noreferrer' })
                .text(pageTitle)
        );

        var warnEl = jQuery('#catsync-review-warnings').empty();
        var warnings = analysisResult.warnings || [];
        for (var w = 0; w < warnings.length; w++) {
            warnEl.append(
                jQuery('<div>')
                    .css({ color: '#ac6600', fontSize: '12px', marginBottom: '4px', fontWeight: 'bold' })
                    .text('चेतावनी: ' + warnings[w])
            );
        }

        var catsEl = jQuery('#catsync-review-cats').empty();
        var proposed = analysisResult.proposedCategories || [];
        if (proposed.length === 0) {
            catsEl.append(jQuery('<div>').css({ color: '#72777d', fontSize: '12px' }).text('कोई नई श्रेणी प्रस्तावित नहीं है (केवल रखरखाव/स्वास्थ्य सुधार विकल्प उपलब्ध हैं)।'));
        } else {
            for (var i = 0; i < proposed.length; i++) {
                var item = proposed[i];
                var row = jQuery('<div>').css({ marginBottom: '4px', fontSize: '13px', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' });
                var label = jQuery('<label>').css({ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' });
                var cb = jQuery('<input>')
                    .attr('type', 'checkbox')
                    .addClass('catsync-cat-checkbox')
                    .attr('data-title', item.title)
                    .attr('data-wiki', item.sourceWiki || '')
                    .prop('checked', item.selected !== false);
                label.append(cb);
                label.append(jQuery('<span>').css({ fontWeight: 'bold' }).text(item.title));
                row.append(label);

                if (item.sourceWiki) {
                    row.append(jQuery('<span>').addClass('catsync-badge').text(item.sourceWiki));
                }
                if (item.sourceCat) {
                    row.append(jQuery('<span>').css({ color: '#54595d', fontSize: '11px' }).text('← ' + item.sourceCat));
                }
                catsEl.append(row);
            }
        }

        // DEFAULTSORT controls
        var dsInfo = analysisResult.defaultSort || {};
        var dsSuggested = dsInfo.suggested || '';
        jQuery('#catsync-review-defaultsort-val').val(dsSuggested);
        jQuery('#catsync-review-apply-defaultsort')
            .prop('disabled', !dsSuggested && !dsInfo.existing)
            .prop('checked', Boolean(opts.defaultSortAuto && dsSuggested && !dsInfo.existing));

        // Tool 4: Maintenance template cleaner
        var maint = analysisResult.maintenanceTemplatesFound || [];
        jQuery('#catsync-review-uncat-list').text(maint.length > 0 ? maint.join(', ') : 'कोई नहीं');
        jQuery('#catsync-review-remove-uncat').prop('checked', Boolean(opts.removeUncat && maint.length > 0));

        // Tool 3: Health fixes
        var hasHealth = Boolean(analysisResult.healthAudit && analysisResult.healthAudit.fixableCount > 0);
        jQuery('#catsync-review-apply-health')
            .prop('disabled', !hasHealth)
            .prop('checked', false);

        var latestSelection = computePreview(analysisResult);

        var recomputeHandler = function () {
            latestSelection = computePreview(analysisResult);
        };

        panel.off('change.catsyncReview').on('change.catsyncReview', 'input', recomputeHandler);
        jQuery('#catsync-review-defaultsort-val').off('input.catsyncReview').on('input.catsyncReview', recomputeHandler);

        jQuery('#catsync-review-select-all').off('click.catsyncReview').on('click.catsyncReview', function () {
            jQuery('#catsync-review-cats .catsync-cat-checkbox').prop('checked', true);
            latestSelection = computePreview(analysisResult);
        });

        jQuery('#catsync-review-deselect-all').off('click.catsyncReview').on('click.catsyncReview', function () {
            jQuery('#catsync-review-cats .catsync-cat-checkbox').prop('checked', false);
            latestSelection = computePreview(analysisResult);
        });

        panel.show();

        return new Promise(function (resolve) {
            pendingResolve = resolve;

            jQuery('#catsync-review-save').off('click.catsyncReview').on('click.catsyncReview', function () {
                latestSelection = computePreview(analysisResult);
                var res = pendingResolve;
                pendingResolve = null;
                closeReview();
                if (res) {
                    res({
                        confirmed: true,
                        skip: false,
                        selectedCategories: latestSelection.selectedCategories,
                        removeMaintenanceTemplates: latestSelection.removeMaintenanceTemplates,
                        applyHealthFixes: latestSelection.applyHealthFixes,
                        defaultSort: latestSelection.defaultSort,
                        minor: Boolean(opts.minor)
                    });
                }
            });

            jQuery('#catsync-review-skip').off('click.catsyncReview').on('click.catsyncReview', function () {
                var res = pendingResolve;
                pendingResolve = null;
                closeReview();
                if (res) {
                    res({ confirmed: false, skip: true, selectedCategories: [] });
                }
            });
        });
    }

    return {
        openReview: openReview,
        cancelPendingReview: cancelPendingReview,
        renderSideBySideDiff: renderSideBySideDiff,
        renderDiffInto: renderDiffInto,
        computeSelectionPreview: computeSelectionPreview
    };
}

/* @catsync-exports-start */
module.exports = {
    createDiffPanel: createDiffPanel
};
/* @catsync-exports-end */
