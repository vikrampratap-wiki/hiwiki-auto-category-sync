'use strict';

/* @catsync-imports-start */
var config = require('./config');
/* @catsync-imports-end */

function maskNonActiveRanges(text) {
    // Mask <!-- ... --> and <nowiki>...</nowiki> with spaces so character indices stay identical
    return text.replace(/<!--[\s\S]*?-->|<nowiki\b[^>]*>[\s\S]*?<\/nowiki\s*>/gi, function (m) {
        return new Array(m.length + 1).join(' ');
    });
}

function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractTitleFromWikiUrl(line) {
    var wikiMatch = line.match(/^https?:\/\/[a-z0-9.-]+\/wiki\/([^?#\s]+)(?:[?#][^\s]*)?$/i);
    if (wikiMatch) {
        try {
            return decodeURIComponent(wikiMatch[1]);
        } catch (e) {
            return wikiMatch[1];
        }
    }
    var indexMatch = line.match(/^https?:\/\/[a-z0-9.-]+\/w\/index\.php\?[^#\s]*\btitle=([^&#\s]+)/i);
    if (indexMatch) {
        try {
            return decodeURIComponent(indexMatch[1].replace(/\+/g, ' '));
        } catch (e) {
            return indexMatch[1];
        }
    }
    return line;
}

function normalizePageTitle(rawLine) {
    if (typeof rawLine !== 'string') {
        return '';
    }
    var line = rawLine.trim();
    if (!line) {
        return '';
    }

    // Strip list prefixes ONLY when genuine bullet/numbered list syntax:
    // Preserves '1857 का विद्रोह', '2024 ग्रीष्मकालीन पैरालिंपिक', '.NET', etc.
    line = line.replace(/^\s*(?:\d+[.)]\s+|[#*•–—]+\s*|-\s+)/, '').trim();
    if (!line) {
        return '';
    }

    // Strip [[...]] brackets
    if (line.indexOf('[[') !== -1 || line.indexOf(']]') !== -1) {
        line = line.split('[[').join('').split(']]').join('').trim();
    }

    // Extract title if line is a Wikipedia URL
    line = extractTitleFromWikiUrl(line).trim();

    // Strip leading interwiki prefixes like :hi: or hi:
    if (/^:hi:/i.test(line)) {
        line = line.slice(4).trim();
    } else if (/^hi:/i.test(line)) {
        line = line.slice(3).trim();
    } else if (line.charAt(0) === ':') {
        line = line.slice(1).trim();
    }

    // Strip |alias
    var pipeIdx = line.indexOf('|');
    if (pipeIdx !== -1) {
        line = line.slice(0, pipeIdx).trim();
    }

    // Strip #section anchor
    var hashIdx = line.indexOf('#');
    if (hashIdx !== -1) {
        line = line.slice(0, hashIdx).trim();
    }

    // Normalize underscores and whitespace
    line = line.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
    return line;
}

function cleanPageList(rawText) {
    if (typeof rawText !== 'string' || !rawText) {
        return [];
    }
    var lines = rawText.split(/\r?\n/);
    var cleaned = [];
    var seen = Object.create(null);
    for (var i = 0; i < lines.length; i++) {
        var title = normalizePageTitle(lines[i]);
        if (title && !Object.prototype.hasOwnProperty.call(seen, title)) {
            seen[title] = true;
            cleaned.push(title);
        }
    }
    return cleaned;
}

function splitBotNames(val) {
    return val.split(',').map(function (s) {
        return s.trim().toLowerCase();
    }).filter(Boolean);
}

function parsePageGuards(wikitext, pageInfo) {
    var text = typeof wikitext === 'string' ? wikitext : '';
    var info = pageInfo || {};
    var scriptUser = (info.scriptUser || 'AutoCategorySync').toLowerCase();
    var masked = maskNonActiveRanges(text);

    var allowBot = true;
    var reasons = [];

    // Check {{nobots}}
    if (/\{\{\s*nobots\s*(?:\|[^}]*)?\}\}/i.test(masked)) {
        allowBot = false;
        reasons.push('nobots');
    } else {
        // Check {{bots|...}}
        var botsRegex = /\{\{\s*bots\s*\|([^}]*)\}\}/gi;
        var botsMatch;
        while ((botsMatch = botsRegex.exec(masked)) !== null) {
            var paramsStr = botsMatch[1];
            var denyMatch = paramsStr.match(/(?:^|\|)\s*deny\s*=\s*([^|]*)/i);
            var allowMatch = paramsStr.match(/(?:^|\|)\s*allow\s*=\s*([^|]*)/i);
            var optoutMatch = paramsStr.match(/(?:^|\|)\s*optout\s*=\s*([^|]*)/i);

            if (denyMatch) {
                var denied = splitBotNames(denyMatch[1]);
                if (
                    denied.indexOf('all') !== -1 ||
                    denied.indexOf(scriptUser) !== -1 ||
                    denied.indexOf('autocategorysync') !== -1 ||
                    denied.indexOf('autowikilinker') !== -1
                ) {
                    allowBot = false;
                    reasons.push('bots_deny');
                }
            }
            if (allowMatch) {
                var allowed = splitBotNames(allowMatch[1]);
                if (allowed.indexOf('all') === -1) {
                    if (
                        allowed.indexOf('none') !== -1 ||
                        (allowed.indexOf(scriptUser) === -1 &&
                            allowed.indexOf('autocategorysync') === -1 &&
                            allowed.indexOf('autowikilinker') === -1)
                    ) {
                        allowBot = false;
                        reasons.push('bots_allow_restricted');
                    }
                }
            }
            if (optoutMatch) {
                var optout = splitBotNames(optoutMatch[1]);
                if (
                    optout.indexOf('all') !== -1 ||
                    optout.indexOf(scriptUser) !== -1 ||
                    optout.indexOf('autocategorysync') !== -1
                ) {
                    allowBot = false;
                    reasons.push('bots_optout');
                }
            }
        }
    }

    var isRedirect = Boolean(
        info.isRedirect ||
        /^\s*#(?:REDIRECT|पुनर्निर्देशन|अनुप्रेषण)\s*\[\[/i.test(text)
    );
    if (isRedirect) {
        reasons.push('redirect');
    }

    var isDisambiguation = Boolean(
        info.isDisambiguation ||
        config.DISAMBIG_TEMPLATE_REGEX.test(masked)
    );
    if (isDisambiguation) {
        reasons.push('disambiguation');
    }

    return {
        allowBot: allowBot,
        isRedirect: isRedirect,
        isDisambiguation: isDisambiguation,
        reasons: reasons
    };
}

function normalizeCatNameOnly(name) {
    return name.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
}

function extractExistingCategories(wikitext) {
    if (typeof wikitext !== 'string' || !wikitext) {
        return [];
    }
    var masked = maskNonActiveRanges(wikitext);
    // Do NOT match [[:श्रेणी:...]] (inline link with leading colon)
    var regex = /\[\[\s*(?!:)(?:श्रेणी|Category)\s*:\s*([^\]|\n]+?)(?:\|([^\]]*))?\]\]/gi;
    var results = [];
    var m;
    while ((m = regex.exec(masked)) !== null) {
        var catName = normalizeCatNameOnly(m[1]);
        if (!catName) {
            continue;
        }
        results.push({
            raw: wikitext.slice(m.index, m.index + m[0].length),
            title: 'श्रेणी:' + catName,
            sortKey: m[2] !== undefined ? m[2] : null,
            index: m.index,
            endIndex: m.index + m[0].length
        });
    }
    return results;
}

function detectDefaultSort(wikitext) {
    if (typeof wikitext !== 'string' || !wikitext) {
        return { found: false, value: null, raw: null, index: -1 };
    }
    var masked = maskNonActiveRanges(wikitext);
    var regex = /\{\{\s*(?:DEFAULTSORT|विकिक्रम)\s*:\s*([^}]*?)\s*\}\}/i;
    var m = regex.exec(masked);
    if (!m) {
        return { found: false, value: null, raw: null, index: -1 };
    }
    return {
        found: true,
        value: m[1].trim(),
        raw: wikitext.slice(m.index, m.index + m[0].length),
        index: m.index
    };
}

function suggestDefaultSort(pageTitle, wikitext, foreignDefaultSort) {
    var ds = detectDefaultSort(wikitext);
    if (ds.found) {
        return { suggested: null, reason: 'already_present' };
    }
    if (typeof foreignDefaultSort === 'string' && foreignDefaultSort.trim()) {
        return { suggested: foreignDefaultSort.trim(), reason: 'from_foreign_wiki' };
    }
    var title = typeof pageTitle === 'string' ? pageTitle.trim() : '';
    if (!title) {
        return { suggested: null, reason: 'not_needed' };
    }
    var parenMatch = title.match(/^(.+?)\s+\([^)]+\)$/);
    if (parenMatch && parenMatch[1].trim()) {
        return { suggested: parenMatch[1].trim(), reason: 'strip_disambiguation' };
    }
    var quoteStripped = title.replace(/^['"‘“«]+/, '').trim();
    if (quoteStripped && quoteStripped !== title) {
        return { suggested: quoteStripped, reason: 'strip_punctuation' };
    }
    return { suggested: null, reason: 'not_needed' };
}

function normalizeNewCategoryTitle(title) {
    if (typeof title !== 'string') {
        return '';
    }
    var t = title.trim().replace(/^:/, '').trim();
    t = t.replace(/^(?:श्रेणी|Category)\s*:\s*/i, '');
    t = normalizeCatNameOnly(t);
    return t ? ('श्रेणी:' + t) : '';
}

function findTrailingInsertionPoint(wikitext) {
    // Scan backwards from the end over trailing whitespace, comments, interwiki links, and stub templates
    // so new categories + DEFAULTSORT land BEFORE stub templates and trailing HTML comments.
    var pos = wikitext.length;
    var changed = true;

    while (changed && pos > 0) {
        changed = false;
        var slice = wikitext.slice(0, pos);

        // 1. Trailing whitespace
        var wsMatch = slice.match(/\s+$/);
        if (wsMatch) {
            pos -= wsMatch[0].length;
            changed = true;
            continue;
        }

        // 2. Trailing HTML comment <!-- ... -->
        var commentMatch = slice.match(/<!--[\s\S]*?-->$/);
        if (commentMatch) {
            pos -= commentMatch[0].length;
            changed = true;
            continue;
        }

        // 3. Trailing stub template {{...-आधार}} / {{आधार}} / {{...-stub}} / {{stub}}
        var stubTailRegex = new RegExp(config.STUB_TEMPLATE_REGEX.source + '$', 'i');
        var stubMatch = slice.match(stubTailRegex);
        if (stubMatch) {
            pos -= stubMatch[0].length;
            changed = true;
            continue;
        }

        // 4. Trailing old interwiki links [[xx:Title]] (excluding श्रेणी/Category/चित्र/File)
        var iwMatch = slice.match(/\[\[[a-z]{2,3}(?:-[a-z]+)*:[^\]\n]+\]\]$/i);
        if (iwMatch) {
            pos -= iwMatch[0].length;
            changed = true;
            continue;
        }
    }

    return pos;
}

function insertCategoriesMosOrder(wikitext, newCategories, options) {
    var text = typeof wikitext === 'string' ? wikitext : '';
    var opts = options || {};
    var ns = opts.ns !== undefined ? opts.ns : 0;
    var warnings = [];

    var existingCats = extractExistingCategories(text);
    var existingSet = Object.create(null);
    for (var i = 0; i < existingCats.length; i++) {
        existingSet[existingCats[i].title] = true;
    }

    var added = [];
    var seenNew = Object.create(null);
    var inputCats = Array.isArray(newCategories) ? newCategories : [];
    for (var j = 0; j < inputCats.length; j++) {
        var norm = normalizeNewCategoryTitle(inputCats[j]);
        if (norm && !Object.prototype.hasOwnProperty.call(existingSet, norm) && !Object.prototype.hasOwnProperty.call(seenNew, norm)) {
            seenNew[norm] = true;
            added.push(norm);
        }
    }

    var docSubpageRecommended = Boolean(
        opts.hasDocPage ||
        (ns === 10 && config.DOC_TEMPLATE_REGEX.test(maskNonActiveRanges(text)))
    );
    if (docSubpageRecommended) {
        warnings.push('साँचे का प्रलेखन उपपृष्ठ (/doc) उपलब्ध है; श्रेणियाँ /doc उपपृष्ठ में जोड़ना अनुशंसित है।');
    }

    var defaultSortInfo = detectDefaultSort(text);
    var dsToInsert = (!defaultSortInfo.found && typeof opts.defaultSort === 'string' && opts.defaultSort.trim())
        ? '{{DEFAULTSORT:' + opts.defaultSort.trim() + '}}'
        : null;

    if (added.length === 0 && !dsToInsert) {
        return {
            wikitext: text,
            added: [],
            defaultSortAdded: null,
            reusedNoinclude: false,
            docSubpageRecommended: docSubpageRecommended,
            warnings: warnings
        };
    }

    var defaultSortAdded = dsToInsert ? opts.defaultSort.trim() : null;

    var catBlock = added.map(function (c) { return '[[' + c + ']]'; }).join('\n');
    var reusedNoinclude = false;
    var resultText = text;

    if (ns === 10) {
        // Template namespace: reuse last existing <noinclude>...</noinclude> block if present
        var noincludeRegex = /<noinclude\b[^>]*>([\s\S]*?)<\/noinclude\s*>/gi;
        var lastMatch = null;
        var m;
        while ((m = noincludeRegex.exec(text)) !== null) {
            lastMatch = {
                fullMatch: m[0],
                inner: m[1],
                index: m.index,
                endIndex: m.index + m[0].length
            };
        }

        if (lastMatch) {
            reusedNoinclude = true;
            var closeTagIdx = lastMatch.fullMatch.search(/<\/noinclude\s*>$/i);
            var openTagEnd = lastMatch.fullMatch.indexOf('>') + 1;
            var innerContent = lastMatch.fullMatch.slice(openTagEnd, closeTagIdx);
            var closeTag = lastMatch.fullMatch.slice(closeTagIdx);
            var openTag = lastMatch.fullMatch.slice(0, openTagEnd);

            var insertion = '';
            if (dsToInsert) {
                insertion += dsToInsert + '\n';
            }
            if (catBlock) {
                insertion += catBlock;
            }

            var trimmedInner = innerContent.replace(/\s+$/, '');
            var newInner;
            if (!trimmedInner) {
                newInner = '\n' + insertion + '\n';
            } else {
                newInner = trimmedInner + '\n' + insertion + '\n';
            }
            var replacement = openTag + newInner + closeTag;
            resultText = text.slice(0, lastMatch.index) + replacement + text.slice(lastMatch.endIndex);
        } else {
            var blockLines = [];
            if (dsToInsert) {
                blockLines.push(dsToInsert);
            }
            if (catBlock) {
                blockLines.push(catBlock);
            }
            var trimmedBody = text.replace(/\s+$/, '');
            var sep = trimmedBody ? '\n' : '';
            resultText = trimmedBody + sep + '<noinclude>\n' + blockLines.join('\n') + '\n</noinclude>';
            if (/\n$/.test(text)) {
                resultText += '\n';
            }
        }

        return {
            wikitext: resultText,
            added: added,
            defaultSortAdded: defaultSortAdded,
            reusedNoinclude: reusedNoinclude,
            docSubpageRecommended: docSubpageRecommended,
            warnings: warnings
        };
    }

    // Non-template (Article / Portal / Category / etc.) MOS:ORDER placement
    if (existingCats.length > 0) {
        var workText = text;
        var offset = 0;

        if (dsToInsert) {
            var firstCatIdx = existingCats[0].index;
            workText = workText.slice(0, firstCatIdx) + dsToInsert + '\n' + workText.slice(firstCatIdx);
            offset = dsToInsert.length + 1;
        }

        if (catBlock) {
            var lastCatEnd = existingCats[existingCats.length - 1].endIndex + offset;
            workText = workText.slice(0, lastCatEnd) + '\n' + catBlock + workText.slice(lastCatEnd);
        }
        resultText = workText;
    } else if (defaultSortInfo.found) {
        var dsEnd = defaultSortInfo.index + defaultSortInfo.raw.length;
        resultText = text.slice(0, dsEnd) + '\n' + catBlock + text.slice(dsEnd);
    } else {
        var insertAt = findTrailingInsertionPoint(text);
        var before = text.slice(0, insertAt).replace(/[ \t]+$/, '');
        var after = text.slice(insertAt).replace(/^\s+/, '');

        var insertBlock = '';
        if (dsToInsert) {
            insertBlock += dsToInsert;
        }
        if (catBlock) {
            insertBlock += (insertBlock ? '\n' : '') + catBlock;
        }

        var prefixSep = '';
        if (before) {
            prefixSep = /\n\n$/.test(before) ? '' : (/\n$/.test(before) ? '\n' : '\n\n');
        }
        var suffixSep = '';
        if (after) {
            suffixSep = '\n\n';
        } else if (/\n$/.test(text)) {
            suffixSep = '\n';
        }

        resultText = before + prefixSep + insertBlock + suffixSep + after;
    }

    return {
        wikitext: resultText,
        added: added,
        defaultSortAdded: defaultSortAdded,
        reusedNoinclude: reusedNoinclude,
        docSubpageRecommended: docSubpageRecommended,
        warnings: warnings
    };
}

function removeMaintenanceTemplates(wikitext, templatesToRemove) {
    var text = typeof wikitext === 'string' ? wikitext : '';
    var list = (Array.isArray(templatesToRemove) && templatesToRemove.length > 0)
        ? templatesToRemove
        : config.MAINTENANCE_TEMPLATES;

    if (!text || list.length === 0) {
        return { wikitext: text, removed: [] };
    }

    var removed = [];
    var result = text;

    for (var i = 0; i < list.length; i++) {
        var tplName = String(list[i] || '').trim();
        if (!tplName) {
            continue;
        }
        var patternName = escapeRegExp(tplName).replace(/\\ /g, '[ _]+');
        var regex = new RegExp(
            '\\{\\{\\s*(?:(?:साँचा|Template)\\s*:\\s*)?' + patternName + '\\s*(?:\\|[^}]*)?\\}\\}[ \\t]*\\n?',
            'gi'
        );
        if (regex.test(result)) {
            removed.push(tplName);
            result = result.replace(regex, '');
        }
    }

    if (removed.length > 0) {
        result = result.replace(/^\n+/, '').replace(/\n{3,}/g, '\n\n');
    }

    return {
        wikitext: result,
        removed: removed
    };
}

function removeCategoryOccurrences(text, catTitleToRemove, keepFirst) {
    var targetNorm = normalizeNewCategoryTitle(catTitleToRemove);
    if (!targetNorm) {
        return { text: text, count: 0 };
    }
    var cats = extractExistingCategories(text);
    var seenFirst = false;
    var toDelete = [];
    for (var i = 0; i < cats.length; i++) {
        if (cats[i].title === targetNorm) {
            if (keepFirst && !seenFirst) {
                seenFirst = true;
            } else {
                toDelete.push(cats[i]);
            }
        }
    }
    if (toDelete.length === 0) {
        return { text: text, count: 0 };
    }
    // Delete from back to front to preserve indices
    var work = text;
    for (var j = toDelete.length - 1; j >= 0; j--) {
        var item = toDelete[j];
        var start = item.index;
        var end = item.endIndex;
        // Also strip trailing spaces and single newline if this category occupied its own line
        var lineStart = work.lastIndexOf('\n', start - 1) + 1;
        var beforeOnLine = work.slice(lineStart, start);
        var afterOnLineEnd = work.indexOf('\n', end);
        var afterOnLine = afterOnLineEnd === -1 ? work.slice(end) : work.slice(end, afterOnLineEnd);

        if (/^[ \t]*$/.test(beforeOnLine) && /^[ \t]*$/.test(afterOnLine)) {
            start = lineStart;
            end = afterOnLineEnd === -1 ? work.length : (afterOnLineEnd + 1);
        }
        work = work.slice(0, start) + work.slice(end);
    }
    work = work.replace(/\n{3,}/g, '\n\n');
    return { text: work, count: toDelete.length };
}

function applyHealthFixes(wikitext, fixes) {
    var text = typeof wikitext === 'string' ? wikitext : '';
    var opts = fixes || {};
    var appliedFixes = [];

    // 1. Replace redirected categories
    if (Array.isArray(opts.replaceRedirects)) {
        for (var i = 0; i < opts.replaceRedirects.length; i++) {
            var redir = opts.replaceRedirects[i];
            if (!redir || !redir.from || !redir.to) {
                continue;
            }
            var fromNorm = normalizeNewCategoryTitle(redir.from);
            var toNorm = normalizeNewCategoryTitle(redir.to);
            if (!fromNorm || !toNorm || fromNorm === toNorm) {
                continue;
            }
            var existing = extractExistingCategories(text);
            var replacedAny = false;
            // Replace from back to front
            for (var c = existing.length - 1; c >= 0; c--) {
                if (existing[c].title === fromNorm) {
                    var sortSuffix = existing[c].sortKey !== null ? ('|' + existing[c].sortKey) : '';
                    var replacement = '[[' + toNorm + sortSuffix + ']]';
                    text = text.slice(0, existing[c].index) + replacement + text.slice(existing[c].endIndex);
                    replacedAny = true;
                }
            }
            if (replacedAny) {
                appliedFixes.push('पुनर्निर्देशन सुधार: ' + fromNorm + ' -> ' + toNorm);
            }
        }
    }

    // 2. Remove specified categories (e.g. red-link missing or redundant parent)
    if (Array.isArray(opts.removeCategories)) {
        for (var r = 0; r < opts.removeCategories.length; r++) {
            var remTitle = normalizeNewCategoryTitle(opts.removeCategories[r]);
            if (!remTitle) {
                continue;
            }
            var remRes = removeCategoryOccurrences(text, remTitle, false);
            if (remRes.count > 0) {
                text = remRes.text;
                appliedFixes.push('हटाई गई श्रेणी: ' + remTitle);
            }
        }
    }

    // 3. Remove duplicate categories (also cleans duplicates created by redirect replacement!)
    if (opts.removeDuplicates !== false && (opts.removeDuplicates || (opts.replaceRedirects && opts.replaceRedirects.length > 0))) {
        var catsNow = extractExistingCategories(text);
        var seenDup = Object.create(null);
        var dupTargets = [];
        for (var d = 0; d < catsNow.length; d++) {
            var t = catsNow[d].title;
            if (Object.prototype.hasOwnProperty.call(seenDup, t)) {
                if (dupTargets.indexOf(t) === -1) {
                    dupTargets.push(t);
                }
            } else {
                seenDup[t] = true;
            }
        }
        for (var dt = 0; dt < dupTargets.length; dt++) {
            var dupRes = removeCategoryOccurrences(text, dupTargets[dt], true);
            if (dupRes.count > 0) {
                text = dupRes.text;
                appliedFixes.push('डुप्लीकेट हटाई गई: ' + dupTargets[dt]);
            }
        }
    }

    return {
        wikitext: text,
        appliedFixes: appliedFixes
    };
}

function formatSourceWikiClause(sourceWikiNames) {
    var raw = Array.isArray(sourceWikiNames) ? sourceWikiNames : [];
    var unique = [];
    var seen = Object.create(null);
    for (var i = 0; i < raw.length; i++) {
        var name = String(raw[i] || '').trim();
        if (name && !Object.prototype.hasOwnProperty.call(seen, name)) {
            seen[name] = true;
            unique.push(name);
        }
    }
    if (unique.length === 0) {
        return '';
    }
    if (unique.length === 1) {
        return unique[0] + ' विकिपीडिया से';
    }
    if (unique.length === 2) {
        return unique[0] + ' व ' + unique[1] + ' विकिपीडिया से';
    }
    return unique.slice(0, unique.length - 1).join(', ') + ' व ' + unique[unique.length - 1] + ' विकिपीडिया से';
}

function buildEditSummary(addedCategories, sourceWikiNames, options) {
    var opts = options || {};
    var maxLen = opts.maxLength || config.MAX_EDIT_SUMMARY_LENGTH || 500;
    var defaultToolTag = config.TOOL_SUMMARY_TAG || ' ([[सदस्य:विक्रम प्रताप/AutoWikiLinker.js|स्वचालित श्रेणी योजक]])';
    var toolTag = opts.includeToolLink === false
        ? ''
        : (typeof opts.toolTag === 'string' ? opts.toolTag : defaultToolTag);

    var rawAdded = Array.isArray(addedCategories) ? addedCategories : [];
    var links = [];
    var seenLinks = Object.create(null);
    for (var a = 0; a < rawAdded.length; a++) {
        var norm = normalizeNewCategoryTitle(rawAdded[a]) || String(rawAdded[a] || '').trim();
        if (norm && !Object.prototype.hasOwnProperty.call(seenLinks, norm)) {
            seenLinks[norm] = true;
            links.push('[[:' + norm + ']]');
        }
    }

    var extras = [];
    if (typeof opts.defaultSort === 'string' && opts.defaultSort.trim()) {
        extras.push('DEFAULTSORT जोड़ा (' + opts.defaultSort.trim() + ')');
    }
    if (Array.isArray(opts.removedTemplates) && opts.removedTemplates.length > 0) {
        var tplNames = opts.removedTemplates.map(function (t) { return '{{' + String(t || '').trim() + '}}'; });
        extras.push(
            tplNames.length === 1
                ? ('साँचा ' + tplNames[0] + ' हटाया')
                : ('रखरखाव साँचे (' + tplNames.join(', ') + ') हटाए')
        );
    }
    if (Array.isArray(opts.healthFixes) && opts.healthFixes.length > 0) {
        extras.push('श्रेणी स्वास्थ्य सुधार (' + opts.healthFixes.length + ')');
    }
    var extraPart = extras.length > 0 ? ('; ' + extras.join('; ')) : '';

    function clampWithToolTag(bodyText) {
        if (!toolTag || maxLen < toolTag.length + 1) {
            return bodyText.slice(0, maxLen);
        }
        var budget = maxLen - toolTag.length;
        if (bodyText.length <= budget) {
            return bodyText + toolTag;
        }
        if (budget <= 3) {
            return toolTag.slice(0, maxLen);
        }
        return bodyText.slice(0, budget - 3).replace(/\s+$/, '') + '...' + toolTag;
    }

    if (links.length === 0) {
        var fallbackBody = extras.length > 0 ? extras.join('; ') : 'श्रेणी समन्वयन अद्यतन';
        return clampWithToolTag(fallbackBody);
    }

    var sourceClause = formatSourceWikiClause(sourceWikiNames);
    var countVerb = links.length === 1 ? '1 श्रेणी जोड़ी गई' : (links.length + ' श्रेणियाँ जोड़ी गईं');
    var baseAction = (sourceClause ? (sourceClause + ' ') : '') + countVerb;
    var prefix = baseAction + ': ';

    var fullSummary = prefix + links.join(', ') + extraPart + toolTag;
    if (fullSummary.length <= maxLen) {
        return fullSummary;
    }

    // Fit complete [[:...]] links backward without ever splitting a link or dropping toolTag
    var suffixVariants = extraPart ? [extraPart, ''] : [''];
    for (var sv = 0; sv < suffixVariants.length; sv++) {
        var activeExtra = suffixVariants[sv];
        for (var k = links.length - 1; k >= 1; k--) {
            var omitted = links.length - k;
            var overflow = '... आदि (+' + omitted + ' अन्य)';
            var candidate = prefix + links.slice(0, k).join(', ') + overflow + activeExtra + toolTag;
            if (candidate.length <= maxLen) {
                return candidate;
            }
        }
    }

    // If even 1 link + overflow exceeds maxLen, fall back safely to count-only action + toolTag
    for (var cv = 0; cv < suffixVariants.length; cv++) {
        var countOnly = baseAction + suffixVariants[cv] + toolTag;
        if (countOnly.length <= maxLen) {
            return countOnly;
        }
    }
    return clampWithToolTag(baseAction);
}

function computeLineDiff(oldText, newText) {
    var oldStr = typeof oldText === 'string' ? oldText : '';
    var newStr = typeof newText === 'string' ? newText : '';

    if (oldStr === newStr) {
        if (oldStr === '') {
            return [];
        }
        return oldStr.split(/\r?\n/).map(function (line, idx) {
            return {
                type: 'equal',
                oldLineNumber: idx + 1,
                newLineNumber: idx + 1,
                text: line
            };
        });
    }

    var oldLines = oldStr === '' ? [] : oldStr.split(/\r?\n/);
    var newLines = newStr === '' ? [] : newStr.split(/\r?\n/);

    // Trim common prefix and suffix to keep DP matrix small
    var prefixLen = 0;
    while (
        prefixLen < oldLines.length &&
        prefixLen < newLines.length &&
        oldLines[prefixLen] === newLines[prefixLen]
    ) {
        prefixLen++;
    }

    var suffixLen = 0;
    while (
        suffixLen < (oldLines.length - prefixLen) &&
        suffixLen < (newLines.length - prefixLen) &&
        oldLines[oldLines.length - 1 - suffixLen] === newLines[newLines.length - 1 - suffixLen]
    ) {
        suffixLen++;
    }

    var diff = [];
    for (var p = 0; p < prefixLen; p++) {
        diff.push({
            type: 'equal',
            oldLineNumber: p + 1,
            newLineNumber: p + 1,
            text: oldLines[p]
        });
    }

    var midOld = oldLines.slice(prefixLen, oldLines.length - suffixLen);
    var midNew = newLines.slice(prefixLen, newLines.length - suffixLen);
    var m = midOld.length;
    var n = midNew.length;

    if (m * n <= 250000) {
        // Exact LCS DP on the changed middle region
        var dp = new Array(m + 1);
        for (var i = 0; i <= m; i++) {
            dp[i] = new Array(n + 1);
            for (var j = 0; j <= n; j++) {
                dp[i][j] = 0;
            }
        }
        for (var r = m - 1; r >= 0; r--) {
            for (var c = n - 1; c >= 0; c--) {
                if (midOld[r] === midNew[c]) {
                    dp[r][c] = 1 + dp[r + 1][c + 1];
                } else {
                    dp[r][c] = dp[r + 1][c] >= dp[r][c + 1] ? dp[r + 1][c] : dp[r][c + 1];
                }
            }
        }

        var oi = 0;
        var ni = 0;
        while (oi < m && ni < n) {
            if (midOld[oi] === midNew[ni]) {
                diff.push({
                    type: 'equal',
                    oldLineNumber: prefixLen + oi + 1,
                    newLineNumber: prefixLen + ni + 1,
                    text: midOld[oi]
                });
                oi++;
                ni++;
            } else if (dp[oi + 1][ni] >= dp[oi][ni + 1]) {
                diff.push({
                    type: 'remove',
                    oldLineNumber: prefixLen + oi + 1,
                    newLineNumber: null,
                    text: midOld[oi]
                });
                oi++;
            } else {
                diff.push({
                    type: 'add',
                    oldLineNumber: null,
                    newLineNumber: prefixLen + ni + 1,
                    text: midNew[ni]
                });
                ni++;
            }
        }
        while (oi < m) {
            diff.push({
                type: 'remove',
                oldLineNumber: prefixLen + oi + 1,
                newLineNumber: null,
                text: midOld[oi]
            });
            oi++;
        }
        while (ni < n) {
            diff.push({
                type: 'add',
                oldLineNumber: null,
                newLineNumber: prefixLen + ni + 1,
                text: midNew[ni]
            });
            ni++;
        }
    } else {
        // Fallback for extremely large middle diffs
        for (var rm = 0; rm < m; rm++) {
            diff.push({
                type: 'remove',
                oldLineNumber: prefixLen + rm + 1,
                newLineNumber: null,
                text: midOld[rm]
            });
        }
        for (var ad = 0; ad < n; ad++) {
            diff.push({
                type: 'add',
                oldLineNumber: null,
                newLineNumber: prefixLen + ad + 1,
                text: midNew[ad]
            });
        }
    }

    var oldSuffixStart = oldLines.length - suffixLen;
    var newSuffixStart = newLines.length - suffixLen;
    for (var s = 0; s < suffixLen; s++) {
        diff.push({
            type: 'equal',
            oldLineNumber: oldSuffixStart + s + 1,
            newLineNumber: newSuffixStart + s + 1,
            text: oldLines[oldSuffixStart + s]
        });
    }

    return diff;
}

/* @catsync-exports-start */
module.exports = {
    normalizePageTitle: normalizePageTitle,
    cleanPageList: cleanPageList,
    parsePageGuards: parsePageGuards,
    extractExistingCategories: extractExistingCategories,
    detectDefaultSort: detectDefaultSort,
    suggestDefaultSort: suggestDefaultSort,
    insertCategoriesMosOrder: insertCategoriesMosOrder,
    removeMaintenanceTemplates: removeMaintenanceTemplates,
    applyHealthFixes: applyHealthFixes,
    buildEditSummary: buildEditSummary,
    computeLineDiff: computeLineDiff
};
/* @catsync-exports-end */
