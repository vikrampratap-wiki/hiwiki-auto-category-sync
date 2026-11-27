'use strict';

function formatPlainTextLog(entries) {
    if (!Array.isArray(entries) || entries.length === 0) {
        return '';
    }
    var lines = [];
    for (var i = 0; i < entries.length; i++) {
        var entry = entries[i];
        if (typeof entry === 'string') {
            if (entry.trim()) {
                lines.push(entry.trim());
            }
        } else if (entry && typeof entry.text === 'string') {
            if (entry.text.trim()) {
                lines.push(entry.text.trim());
            }
        }
    }
    return lines.join('\n');
}

function escapeWikitextCell(val) {
    return String(val === undefined || val === null ? '' : val)
        .replace(/\|/g, '{{!}}')
        .replace(/\r?\n/g, ' ')
        .trim();
}

function extractResultRow(res) {
    var r = res || {};
    var proposed = Array.isArray(r.proposedCategories) ? r.proposedCategories : [];
    var added = proposed.filter(function (c) { return c.selected !== false; }).map(function (c) { return c.title; });
    var wikis = [];
    var seenWiki = Object.create(null);
    for (var i = 0; i < proposed.length; i++) {
        if (proposed[i].selected !== false && proposed[i].sourceWiki && !Object.prototype.hasOwnProperty.call(seenWiki, proposed[i].sourceWiki)) {
            seenWiki[proposed[i].sourceWiki] = true;
            wikis.push(proposed[i].sourceWiki);
        }
    }
    var missing = Array.isArray(r.missingInHindi)
        ? r.missingInHindi.map(function (m) { return typeof m === 'string' ? m : m.foreignTitle; }).filter(Boolean)
        : [];
    return {
        title: r.canonicalTitle || r.title || '',
        status: r.status || '',
        skipReason: r.skipReason || '',
        addedCategories: added,
        sourceWikis: wikis,
        missingCategories: missing
    };
}

function exportAsWikitextTable(results, missingFrequency) {
    var rows = Array.isArray(results) ? results : [];
    var lines = [
        '{| class="wikitable sortable"',
        '! पृष्ठ !! स्थिति !! जोड़ी गई श्रेणियाँ !! स्रोत विकि !! अनुपलब्ध श्रेणियाँ'
    ];

    for (var i = 0; i < rows.length; i++) {
        var row = extractResultRow(rows[i]);
        var catsCell = row.addedCategories.map(function (c) { return '[[:' + c + ']]'; }).join(', ');
        var statusCell = row.skipReason ? (row.status + ' (' + row.skipReason + ')') : row.status;
        lines.push('|-');
        lines.push(
            '| [[' + escapeWikitextCell(row.title) + ']] || ' +
            escapeWikitextCell(statusCell) + ' || ' +
            escapeWikitextCell(catsCell) + ' || ' +
            escapeWikitextCell(row.sourceWikis.join(', ')) + ' || ' +
            escapeWikitextCell(row.missingCategories.join(', '))
        );
    }
    lines.push('|}');

    var freq = missingFrequency || {};
    var missingKeys = Object.keys(freq).sort(function (a, b) {
        return freq[b] - freq[a];
    });
    if (missingKeys.length > 0) {
        lines.push('');
        lines.push('=== हिंदी में अनुपलब्ध श्रेणियाँ ===');
        lines.push('{| class="wikitable sortable"');
        lines.push('! विदेशी श्रेणी !! पृष्ठ संख्या');
        for (var k = 0; k < missingKeys.length; k++) {
            var key = missingKeys[k];
            lines.push('|-');
            lines.push('| ' + escapeWikitextCell(key) + ' || ' + freq[key]);
        }
        lines.push('|}');
    }

    return lines.join('\n');
}

function escapeCsvField(val) {
    var str = String(val === undefined || val === null ? '' : val);
    if (/[",\r\n]/.test(str)) {
        return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
}

function exportAsCsv(results, missingFrequency, options) {
    var opts = options || {};
    var rows = Array.isArray(results) ? results : [];
    var lines = [
        ['title', 'status', 'skipReason', 'addedCategories', 'sourceWikis', 'missingInHindi'].map(escapeCsvField).join(',')
    ];

    for (var i = 0; i < rows.length; i++) {
        var row = extractResultRow(rows[i]);
        lines.push([
            row.title,
            row.status,
            row.skipReason,
            row.addedCategories.join('; '),
            row.sourceWikis.join('; '),
            row.missingCategories.join('; ')
        ].map(escapeCsvField).join(','));
    }

    var freq = missingFrequency || {};
    var missingKeys = Object.keys(freq).sort(function (a, b) {
        return freq[b] - freq[a];
    });
    if (missingKeys.length > 0) {
        lines.push('');
        lines.push(['missingCategory', 'frequency'].map(escapeCsvField).join(','));
        for (var k = 0; k < missingKeys.length; k++) {
            lines.push([missingKeys[k], freq[missingKeys[k]]].map(escapeCsvField).join(','));
        }
    }

    var csv = lines.join('\r\n');
    if (opts.bom === true) {
        return '\uFEFF' + csv;
    }
    return csv;
}

function jsonReplacer(key, val) {
    if (val instanceof Set) {
        return Array.from(val);
    }
    if (val instanceof Map) {
        var obj = Object.create(null);
        val.forEach(function (v, k) { obj[k] = v; });
        return obj;
    }
    return val;
}

function exportAsJson(snapshot) {
    return JSON.stringify(snapshot || {}, jsonReplacer, 2);
}

/* @catsync-exports-start */
module.exports = {
    formatPlainTextLog: formatPlainTextLog,
    exportAsWikitextTable: exportAsWikitextTable,
    exportAsCsv: exportAsCsv,
    exportAsJson: exportAsJson
};
/* @catsync-exports-end */
