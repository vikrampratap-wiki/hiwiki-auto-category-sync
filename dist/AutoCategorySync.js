// <nowiki>
/**
 * उपकरण: स्वचालित श्रेणी योजक (Auto Category Sync - v6.0.0)
 * विशेष पृष्ठ: Special:BlankPage/CatSync
 * निर्मित बंडल (src/ से स्वचालित रूप से संकलित)
 */
(function (global) {
    'use strict';
    var __catsyncModules = {};

    // === Module: src/core/config.js ===
    __catsyncModules['src/core/config.js'] = (function () {
        var SCRIPT_VERSION = '6.0.0';
        var SCRIPT_PAGE = 'सदस्य:विक्रम प्रताप/AutoWikiLinker.js';
        var TOOL_SUMMARY_TAG = ' ([[' + SCRIPT_PAGE + '|स्वचालित श्रेणी योजक]])';
        // HTTP header values (Api-User-Agent) MUST remain strictly ISO-8859-1 / ASCII for XMLHttpRequest.setRequestHeader
        var USER_AGENT = 'AutoCategorySync/6.0 (' + encodeURI('https://hi.wikipedia.org/wiki/' + SCRIPT_PAGE.split(' ').join('_')) + ')';
        var MAX_EDIT_SUMMARY_LENGTH = 500;
        var DEFAULT_MAXLAG = 5;
        var BATCH_SIZE = 50;
        var DEFAULT_DELAY_SEC = 3;

        var PRIMARY_WIKI_SOURCES = [
            { site: 'enwiki', code: 'en', name: 'अंग्रेज़ी', host: 'https://en.wikipedia.org', defaultEnabled: true },
            { site: 'dewiki', code: 'de', name: 'जर्मन', host: 'https://de.wikipedia.org', defaultEnabled: true },
            { site: 'frwiki', code: 'fr', name: 'फ़्रांसीसी', host: 'https://fr.wikipedia.org', defaultEnabled: true },
            { site: 'eswiki', code: 'es', name: 'स्पेनिश', host: 'https://es.wikipedia.org', defaultEnabled: true },
            { site: 'ruwiki', code: 'ru', name: 'रूसी', host: 'https://ru.wikipedia.org', defaultEnabled: true },
            { site: 'itwiki', code: 'it', name: 'इतालवी', host: 'https://it.wikipedia.org', defaultEnabled: true }
        ];

        var EXTENDED_WIKI_SOURCES = [
            { site: 'bnwiki', code: 'bn', name: 'बंगाली', host: 'https://bn.wikipedia.org', defaultEnabled: false },
            { site: 'mrwiki', code: 'mr', name: 'मराठी', host: 'https://mr.wikipedia.org', defaultEnabled: false },
            { site: 'sawiki', code: 'sa', name: 'संस्कृत', host: 'https://sa.wikipedia.org', defaultEnabled: false },
            { site: 'tawiki', code: 'ta', name: 'तमिल', host: 'https://ta.wikipedia.org', defaultEnabled: false },
            { site: 'tewiki', code: 'te', name: 'तेलुगु', host: 'https://te.wikipedia.org', defaultEnabled: false },
            { site: 'urwiki', code: 'ur', name: 'उर्दू', host: 'https://ur.wikipedia.org', defaultEnabled: false },
            { site: 'newiki', code: 'ne', name: 'नेपाली', host: 'https://ne.wikipedia.org', defaultEnabled: false },
            { site: 'simplewiki', code: 'simple', name: 'सरल अंग्रेज़ी', host: 'https://simple.wikipedia.org', defaultEnabled: false },
            { site: 'jawiki', code: 'ja', name: 'जापानी', host: 'https://ja.wikipedia.org', defaultEnabled: false },
            { site: 'ptwiki', code: 'pt', name: 'पुर्तगाली', host: 'https://pt.wikipedia.org', defaultEnabled: false }
        ];

        var ALL_WIKI_SOURCES = PRIMARY_WIKI_SOURCES.concat(EXTENDED_WIKI_SOURCES);

        var MAINTENANCE_CAT_PATTERNS = [
            /\bCS1\b/i,
            /CS1\s/i,
            /सीएस1/,
            /^Articles with/i,
            /^Articles lacking/i,
            /^Articles needing/i,
            /^Articles containing/i,
            /^Articles using/i,
            /^Articles to be/i,
            /^All articles with/i,
            /^All stub articles/i,
            /^All pages needing/i,
            /^Commons category/i,
            /^Pages using/i,
            /^Pages with/i,
            /^Wikipedia /i,
            /^Webarchive/i,
            /^Use (?:dmy|mdy) dates/i,
            /^Short description/i,
            /tracking categories$/i,
            /hidden categories$/i,
            /stub articles$/i,
            /^लेख जिनमें/,
            /^सभी आधार लेख/,
            /^सभी लेख जिनमें/,
            /^पृष्ठ जिनमें/,
            /^चित्र:/,
            /^विकिपीडिया[: ]/,
            /सन्दर्भ त्रुटि/,
            /स्रोतहीन/,
            /रखरखाव/
        ];

        var MAINTENANCE_TEMPLATES = [
            'श्रेणीहीन',
            'Uncategorized',
            'uncategorized',
            'Uncat',
            'Cat improve',
            'Improve categories',
            'श्रेणी सुधार',
            'Uncategorized stub',
            'श्रेणीहीन आधार'
        ];

        var STUB_TEMPLATE_REGEX = /\{\{\s*(?:(?:साँचा|Template)\s*:\s*)?(?:[^}|]*-आधार|आधार(?:-[^}|]*)?|[^}|]*-stub|stub)\s*(?:\|[^}]*)?\}\}/i;

        var DISAMBIG_TEMPLATE_REGEX = /\{\{\s*(?:(?:साँचा|Template)\s*:\s*)?(?:बहुविकल्पी|संदिग्धार्थ|disambig(?:uation)?|dab|hndis|geodis)\s*(?:\|[^}]*)?\}\}/i;

        var CAT_REDIRECT_TEMPLATE_REGEX = /\{\{\s*(?:(?:साँचा|Template)\s*:\s*)?(?:श्रेणी पुनर्निर्देशन|श्रेणी अनुप्रेषण|Category redirect|Catredir|Cat redirect|Seecat)\s*\|\s*([^|}]+)(?:\|[^}]*)?\}\}/i;

        var DOC_TEMPLATE_REGEX = /\{\{\s*(?:(?:साँचा|Template)\s*:\s*)?(?:प्रलेखन|Documentation|doc)\s*(?:\|[^}]*)?\}\}/i;

        var BLP_LIVING_CATS = [
            'श्रेणी:जीवित लोग',
            'Category:Living people'
        ];

        var BLP_DEATH_CAT_REGEX = /(?:में\s*निधन|मृत्यु|\d+\s*(?:ई\.पू\.\s*)?निधन|\bdeaths\b|\bdead people\b)/i;

        var USER_IGNORE_PAGE_SUFFIX = '/CatSync-ignore.json';


        return {
            SCRIPT_VERSION: SCRIPT_VERSION,
            SCRIPT_PAGE: SCRIPT_PAGE,
            TOOL_SUMMARY_TAG: TOOL_SUMMARY_TAG,
            USER_AGENT: USER_AGENT,
            MAX_EDIT_SUMMARY_LENGTH: MAX_EDIT_SUMMARY_LENGTH,
            DEFAULT_MAXLAG: DEFAULT_MAXLAG,
            BATCH_SIZE: BATCH_SIZE,
            DEFAULT_DELAY_SEC: DEFAULT_DELAY_SEC,
            PRIMARY_WIKI_SOURCES: PRIMARY_WIKI_SOURCES,
            EXTENDED_WIKI_SOURCES: EXTENDED_WIKI_SOURCES,
            ALL_WIKI_SOURCES: ALL_WIKI_SOURCES,
            MAINTENANCE_CAT_PATTERNS: MAINTENANCE_CAT_PATTERNS,
            MAINTENANCE_TEMPLATES: MAINTENANCE_TEMPLATES,
            STUB_TEMPLATE_REGEX: STUB_TEMPLATE_REGEX,
            DISAMBIG_TEMPLATE_REGEX: DISAMBIG_TEMPLATE_REGEX,
            CAT_REDIRECT_TEMPLATE_REGEX: CAT_REDIRECT_TEMPLATE_REGEX,
            DOC_TEMPLATE_REGEX: DOC_TEMPLATE_REGEX,
            BLP_LIVING_CATS: BLP_LIVING_CATS,
            BLP_DEATH_CAT_REGEX: BLP_DEATH_CAT_REGEX,
            USER_IGNORE_PAGE_SUFFIX: USER_IGNORE_PAGE_SUFFIX
        };
    })();

    // === Module: src/core/wikitext.js ===
    __catsyncModules['src/core/wikitext.js'] = (function () {
        var config = __catsyncModules['src/core/config.js'];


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


        return {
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
    })();

    // === Module: src/core/categoryFilter.js ===
    __catsyncModules['src/core/categoryFilter.js'] = (function () {
        var config = __catsyncModules['src/core/config.js'];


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


        return {
            isCategoryNamespaceTitle: isCategoryNamespaceTitle,
            normalizeCategoryTitle: normalizeCategoryTitle,
            isMaintenanceOrHiddenCategory: isMaintenanceOrHiddenCategory,
            filterSubcatRedundancy: filterSubcatRedundancy,
            checkBlpConflict: checkBlpConflict,
            filterCandidateCategories: filterCandidateCategories,
            suggestHindiCategory: suggestHindiCategory
        };
    })();

    // === Module: src/core/healthAudit.js ===
    __catsyncModules['src/core/healthAudit.js'] = (function () {
        var config = __catsyncModules['src/core/config.js'];
        var wikitextMod = __catsyncModules['src/core/wikitext.js'];
        var categoryFilter = __catsyncModules['src/core/categoryFilter.js'];


        function lookupCatMeta(categoryMetaMap, normTitle) {
            if (!categoryMetaMap) {
                return null;
            }
            if (Object.prototype.hasOwnProperty.call(categoryMetaMap, normTitle)) {
                return categoryMetaMap[normTitle];
            }
            var keys = Object.keys(categoryMetaMap);
            for (var i = 0; i < keys.length; i++) {
                if (categoryFilter.normalizeCategoryTitle(keys[i]) === normTitle) {
                    return categoryMetaMap[keys[i]];
                }
            }
            return null;
        }

        function auditPageCategories(input) {
            var opts = input || {};
            var text = typeof opts.wikitext === 'string' ? opts.wikitext : '';
            var categoryMetaMap = opts.categoryMetaMap || {};
            var parentMap = opts.parentMap || {};

            var extracted = wikitextMod.extractExistingCategories(text);
            var issues = [];

            var counts = Object.create(null);
            var uniqueCats = [];
            for (var i = 0; i < extracted.length; i++) {
                var norm = categoryFilter.normalizeCategoryTitle(extracted[i].title);
                if (!norm) {
                    continue;
                }
                if (!Object.prototype.hasOwnProperty.call(counts, norm)) {
                    counts[norm] = 0;
                    uniqueCats.push(norm);
                }
                counts[norm]++;
            }

            var replaceRedirects = [];
            var removeCategories = [];
            var hasDuplicates = false;

            // 1. Check duplicates, missing (red-link), redirects
            for (var u = 0; u < uniqueCats.length; u++) {
                var cat = uniqueCats[u];
                if (counts[cat] > 1) {
                    hasDuplicates = true;
                    issues.push({
                        type: 'duplicate',
                        category: cat,
                        message: 'डुप्लीकेट श्रेणी (' + counts[cat] + ' बार प्रयुक्त): ' + cat,
                        autoFixable: true
                    });
                }

                var meta = lookupCatMeta(categoryMetaMap, cat);
                if (meta) {
                    if (meta.missing === true) {
                        issues.push({
                            type: 'missing',
                            category: cat,
                            message: 'अनुपस्थित लाल-कड़ी श्रेणी: ' + cat,
                            autoFixable: true
                        });
                        removeCategories.push(cat);
                    } else if (meta.redirectTarget) {
                        var targetNorm = categoryFilter.normalizeCategoryTitle(meta.redirectTarget);
                        if (targetNorm && targetNorm !== cat) {
                            issues.push({
                                type: 'redirect',
                                category: cat,
                                target: targetNorm,
                                message: 'पुनर्निर्देशित श्रेणी: ' + cat + ' -> ' + targetNorm,
                                autoFixable: true
                            });
                            replaceRedirects.push({ from: cat, to: targetNorm });
                        }
                    }
                }
            }

            // 2. Check parent + subcat redundancy among active non-missing categories
            var activeUnique = uniqueCats.filter(function (c) {
                return removeCategories.indexOf(c) === -1;
            });
            var subcatCheck = categoryFilter.filterSubcatRedundancy(activeUnique, [], parentMap);
            for (var r = 0; r < subcatCheck.redundant.length; r++) {
                var red = subcatCheck.redundant[r];
                issues.push({
                    type: 'redundant_parent',
                    category: red.title,
                    coveredBy: red.coveredBy,
                    message: 'मूल+उपश्रेणी दोहराव: ' + red.title + ' (उपश्रेणी ' + red.coveredBy + ' पहले से उपस्थित)',
                    autoFixable: true
                });
                if (removeCategories.indexOf(red.title) === -1) {
                    removeCategories.push(red.title);
                }
            }

            // 3. Check BLP contradiction (living people + death category)
            var hasLiving = false;
            var hasDeath = false;
            for (var b = 0; b < activeUnique.length; b++) {
                var cTitle = activeUnique[b];
                var isLiving = config.BLP_LIVING_CATS.some(function (lc) {
                    return categoryFilter.normalizeCategoryTitle(lc) === cTitle;
                });
                if (isLiving) {
                    hasLiving = true;
                }
                var bare = cTitle.replace(/^श्रेणी:/, '').trim();
                if (config.BLP_DEATH_CAT_REGEX.test(bare)) {
                    hasDeath = true;
                }
            }
            if (hasLiving && hasDeath) {
                issues.push({
                    type: 'blp_conflict',
                    category: 'श्रेणी:जीवित लोग',
                    message: 'BLP विरोधाभास: लेख पर "जीवित लोग" और निधन श्रेणी दोनों एक साथ मौजूद हैं',
                    autoFixable: false
                });
            }

            var fixableCount = 0;
            for (var f = 0; f < issues.length; f++) {
                if (issues[f].autoFixable) {
                    fixableCount++;
                }
            }

            var fixResult = { wikitext: text, appliedFixes: [] };
            if (fixableCount > 0) {
                fixResult = wikitextMod.applyHealthFixes(text, {
                    replaceRedirects: replaceRedirects,
                    removeDuplicates: hasDuplicates || replaceRedirects.length > 0,
                    removeCategories: removeCategories
                });
            }

            return {
                issues: issues,
                fixableCount: fixableCount,
                proposedWikitext: fixResult.wikitext,
                appliedFixes: fixResult.appliedFixes
            };
        }


        return {
            auditPageCategories: auditPageCategories
        };
    })();

    // === Module: src/core/apiClient.js ===
    __catsyncModules['src/core/apiClient.js'] = (function () {
        var config = __catsyncModules['src/core/config.js'];
        var wikitextMod = __catsyncModules['src/core/wikitext.js'];
        var categoryFilter = __catsyncModules['src/core/categoryFilter.js'];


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


        return {
            createApiClient: createApiClient,
            extractApiErrorInfo: extractApiErrorInfo,
            isTransientApiError: isTransientApiError
        };
    })();

    // === Module: src/core/batchLoaders.js ===
    __catsyncModules['src/core/batchLoaders.js'] = (function () {
        var wikitextMod = __catsyncModules['src/core/wikitext.js'];
        var categoryFilter = __catsyncModules['src/core/categoryFilter.js'];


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


        return {
            createBatchLoaders: createBatchLoaders,
            parsePetScanJson: parsePetScanJson,
            parseSparqlJson: parseSparqlJson
        };
    })();

    // === Module: src/core/sessionStore.js ===
    __catsyncModules['src/core/sessionStore.js'] = (function () {
        var SESSION_KEY = 'catsync_session_v6';
        var BLACKLIST_KEY = 'catsync_blacklist_v6';

        function createSessionStore(storageAdapter) {
            function getStorage() {
                if (storageAdapter && typeof storageAdapter.getItem === 'function' && typeof storageAdapter.setItem === 'function') {
                    return storageAdapter;
                }
                return null;
            }

            function saveSession(state) {
                var store = getStorage();
                if (!store || !state || typeof state !== 'object') {
                    return false;
                }
                try {
                    var payload = {
                        version: 6,
                        savedAt: state.savedAt || new Date().toISOString(),
                        queue: Array.isArray(state.queue) ? state.queue : [],
                        rejected: Array.isArray(state.rejected) ? state.rejected : [],
                        processed: Array.isArray(state.processed) ? state.processed : [],
                        settings: (state.settings && typeof state.settings === 'object') ? state.settings : {},
                        missingFrequency: (state.missingFrequency && typeof state.missingFrequency === 'object') ? state.missingFrequency : {}
                    };
                    store.setItem(SESSION_KEY, JSON.stringify(payload));
                    return true;
                } catch (e) {
                    return false;
                }
            }

            function loadSession() {
                var store = getStorage();
                if (!store) {
                    return null;
                }
                try {
                    var raw = store.getItem(SESSION_KEY);
                    if (!raw) {
                        return null;
                    }
                    var parsed = JSON.parse(raw);
                    if (!parsed || typeof parsed !== 'object') {
                        return null;
                    }
                    return {
                        version: parsed.version || 6,
                        savedAt: parsed.savedAt || null,
                        queue: Array.isArray(parsed.queue) ? parsed.queue : [],
                        rejected: Array.isArray(parsed.rejected) ? parsed.rejected : [],
                        processed: Array.isArray(parsed.processed) ? parsed.processed : [],
                        settings: (parsed.settings && typeof parsed.settings === 'object') ? parsed.settings : {},
                        missingFrequency: (parsed.missingFrequency && typeof parsed.missingFrequency === 'object') ? parsed.missingFrequency : {}
                    };
                } catch (e) {
                    return null;
                }
            }

            function clearSession() {
                var store = getStorage();
                if (!store) {
                    return false;
                }
                try {
                    if (typeof store.removeItem === 'function') {
                        store.removeItem(SESSION_KEY);
                    } else {
                        store.setItem(SESSION_KEY, '');
                    }
                    return true;
                } catch (e) {
                    return false;
                }
            }

            function saveBlacklist(list) {
                var store = getStorage();
                if (!store) {
                    return false;
                }
                try {
                    var cleaned = [];
                    var seen = Object.create(null);
                    var arr = Array.isArray(list) ? list : [];
                    for (var i = 0; i < arr.length; i++) {
                        var item = String(arr[i] || '').trim();
                        if (item && !Object.prototype.hasOwnProperty.call(seen, item)) {
                            seen[item] = true;
                            cleaned.push(item);
                        }
                    }
                    store.setItem(BLACKLIST_KEY, JSON.stringify(cleaned));
                    return true;
                } catch (e) {
                    return false;
                }
            }

            function loadBlacklist() {
                var store = getStorage();
                if (!store) {
                    return [];
                }
                try {
                    var raw = store.getItem(BLACKLIST_KEY);
                    if (!raw) {
                        return [];
                    }
                    var parsed = JSON.parse(raw);
                    if (!Array.isArray(parsed)) {
                        return [];
                    }
                    return parsed.map(function (s) { return String(s || '').trim(); }).filter(Boolean);
                } catch (e) {
                    return [];
                }
            }

            return {
                saveSession: saveSession,
                loadSession: loadSession,
                clearSession: clearSession,
                saveBlacklist: saveBlacklist,
                loadBlacklist: loadBlacklist
            };
        }


        return {
            createSessionStore: createSessionStore,
            SESSION_KEY: SESSION_KEY,
            BLACKLIST_KEY: BLACKLIST_KEY
        };
    })();

    // === Module: src/core/exporters.js ===
    __catsyncModules['src/core/exporters.js'] = (function () {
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


        return {
            formatPlainTextLog: formatPlainTextLog,
            exportAsWikitextTable: exportAsWikitextTable,
            exportAsCsv: exportAsCsv,
            exportAsJson: exportAsJson
        };
    })();

    // === Module: src/core/syncEngine.js ===
    __catsyncModules['src/core/syncEngine.js'] = (function () {
        var defaultConfig = __catsyncModules['src/core/config.js'];
        var wikitextMod = __catsyncModules['src/core/wikitext.js'];
        var categoryFilter = __catsyncModules['src/core/categoryFilter.js'];
        var healthAuditMod = __catsyncModules['src/core/healthAudit.js'];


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


        return {
            createSyncEngine: createSyncEngine
        };
    })();

    // === Module: src/ui/templates.js ===
    __catsyncModules['src/ui/templates.js'] = (function () {
        var DEFAULT_PRIMARY_WIKIS = [
            { site: 'enwiki', code: 'en', name: 'अंग्रेज़ी', defaultEnabled: true },
            { site: 'dewiki', code: 'de', name: 'जर्मन', defaultEnabled: true },
            { site: 'frwiki', code: 'fr', name: 'फ़्रांसीसी', defaultEnabled: true },
            { site: 'eswiki', code: 'es', name: 'स्पेनिश', defaultEnabled: true },
            { site: 'ruwiki', code: 'ru', name: 'रूसी', defaultEnabled: true },
            { site: 'itwiki', code: 'it', name: 'इतालवी', defaultEnabled: true }
        ];

        var DEFAULT_EXTENDED_WIKIS = [
            { site: 'bnwiki', code: 'bn', name: 'बंगाली', defaultEnabled: false },
            { site: 'mrwiki', code: 'mr', name: 'मराठी', defaultEnabled: false },
            { site: 'sawiki', code: 'sa', name: 'संस्कृत', defaultEnabled: false },
            { site: 'tawiki', code: 'ta', name: 'तमिल', defaultEnabled: false },
            { site: 'tewiki', code: 'te', name: 'तेलुगु', defaultEnabled: false },
            { site: 'urwiki', code: 'ur', name: 'उर्दू', defaultEnabled: false },
            { site: 'newiki', code: 'ne', name: 'नेपाली', defaultEnabled: false },
            { site: 'simplewiki', code: 'simple', name: 'सरल अंग्रेज़ी', defaultEnabled: false },
            { site: 'jawiki', code: 'ja', name: 'जापानी', defaultEnabled: false },
            { site: 'ptwiki', code: 'pt', name: 'पुर्तगाली', defaultEnabled: false }
        ];

        function escapeAttr(val) {
            return String(val == null ? '' : val)
                .replace(/&/g, '&amp;')
                .replace(/"/g, '&quot;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
        }

        function getSourceMetaMap() {
            return {
                cat: {
                    label: '3. श्रेणी का नाम दर्ज करें:',
                    placeholder: 'उदाहरण: भारत के राज्य',
                    hint: 'निर्दिष्ट श्रेणी के अंतर्गत उपस्थित पृष्ठ कार्य-सूची में जोड़े जाएँगे ("श्रेणी:" उपसर्ग लिखना अनिवार्य नहीं है)।'
                },
                transclude: {
                    label: '3. साँचे का नाम दर्ज करें:',
                    placeholder: 'उदाहरण: पद्म भूषण धारक',
                    hint: 'यह साँचा जिन पृष्ठों पर प्रयुक्त है, वे सभी कार्य-सूची में जोड़े जाएँगे।'
                },
                backlinks: {
                    label: '3. पृष्ठ का नाम दर्ज करें:',
                    placeholder: 'उदाहरण: रियो डी जेनेरियो',
                    hint: 'जिन पृष्ठों में इस लेख की आंतरिक कड़ी संबद्ध है, वे सभी कार्य-सूची में जोड़े जाएँगे।'
                },
                user: {
                    label: '3. सदस्य का नाम दर्ज करें:',
                    placeholder: 'सदस्य नाम',
                    hint: 'निर्दिष्ट सदस्य द्वारा निर्मित नए पृष्ठ कार्य-सूची में जोड़े जाएँगे।'
                },
                allpages: {
                    label: '3. प्रारंभिक अक्षर (वैकल्पिक):',
                    placeholder: 'उदाहरण: अ (अथवा रिक्त छोड़ें)',
                    hint: 'चयनित नामस्थान में निर्दिष्ट अक्षर से प्रारंभ होने वाले पृष्ठ वर्णक्रमानुसार लोड किए जाएँगे।'
                },
                uncategorized: {
                    label: '3. फ़िल्टर (वैकल्पिक):',
                    placeholder: 'सीधे लोड करने हेतु रिक्त छोड़ें',
                    hint: 'Special:UncategorizedPages से बिना श्रेणी वाले पृष्ठ सीधे कार्य-सूची में लोड किए जाएँगे।'
                },
                subcat: {
                    label: '3. मूल श्रेणी का नाम दर्ज करें:',
                    placeholder: 'उदाहरण: भारत का इतिहास',
                    hint: 'मूल श्रेणी तथा उसकी उपश्रेणियों (गहराई 1–2) से पृष्ठ चक्र-सुरक्षित रूप में लोड किए जाएँगे।'
                },
                petscan: {
                    label: '3. PetScan PSID या URL:',
                    placeholder: 'उदाहरण: 123456 या https://petscan.wmcloud.org/?psid=...',
                    hint: 'PetScan PSID, URL अथवा नीचे दिए बॉक्स में PetScan JSON पेस्ट करके पृष्ठ आयात करें।'
                },
                sparql: {
                    label: '3. SPARQL क्वेरी या सारांश:',
                    placeholder: 'नीचे बॉक्स में Wikidata SPARQL क्वेरी या JSON पेस्ट करें',
                    hint: 'Wikidata SPARQL क्वेरी अथवा परिणाम JSON से हिंदी विकिपीडिया पृष्ठ लोड करें।'
                }
            };
        }

        function buildResponsiveCss() {
            return [
                '<style id="catsync-styles">',
                '.catsync-container { background:#fff; border:1px solid #a2a9b1; padding:18px; border-radius:4px; max-width:1040px; font-family:sans-serif; box-sizing:border-box; color:#202122; }',
                '.catsync-container *, .catsync-container *::before, .catsync-container *::after { box-sizing:border-box; }',
                '.catsync-tabs { display:flex; gap:6px; border-bottom:2px solid #c8ccd1; margin-bottom:14px; flex-wrap:wrap; }',
                '.catsync-tab-btn { padding:8px 16px; border:1px solid #c8ccd1; border-bottom:none; border-radius:4px 4px 0 0; background:#f8f9fa; color:#54595d; cursor:pointer; font-weight:bold; font-size:13px; margin-bottom:-2px; display:inline-flex; align-items:center; gap:6px; }',
                '.catsync-tab-btn.catsync-tab-active { background:#fff; color:#3366cc; border-color:#3366cc; border-bottom:2px solid #fff; }',
                '.catsync-tab-badge { display:inline-block; padding:1px 7px; border-radius:10px; font-size:11px; background:#3366cc; color:#fff; font-weight:bold; }',
                '.catsync-section { background:#f8f9fa; border:1px solid #c8ccd1; padding:12px 14px; border-radius:4px; margin-bottom:14px; }',
                '.catsync-section-title { font-weight:bold; font-size:13px; margin-bottom:10px; color:#202122; border-bottom:1px solid #eaecf0; padding-bottom:6px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; }',
                '.catsync-flex-row { display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end; }',
                '.catsync-flex-between { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; }',
                '.catsync-field { flex:1 1 180px; min-width:0; }',
                '.catsync-field-sm { flex:0 1 140px; min-width:110px; }',
                '.catsync-col-2a { flex:1.35 1 280px; min-width:0; }',
                '.catsync-col-2b { flex:1 1 250px; min-width:0; }',
                '.catsync-label { display:block; font-size:12px; font-weight:bold; color:#54595d; margin-bottom:4px; }',
                '.catsync-input, .catsync-select, .catsync-textarea { width:100%; padding:5px 7px; border:1px solid #a2a9b1; border-radius:3px; background:#fff; font-size:13px; }',
                '.catsync-textarea-mono { font-family:monospace; font-size:12px; padding:8px; }',
                '.catsync-wiki-details { margin-top:8px; background:#fff; border:1px solid #c8ccd1; border-radius:3px; padding:6px 10px; font-size:12px; }',
                '.catsync-wiki-details summary { cursor:pointer; font-weight:bold; color:#3366cc; user-select:none; }',
                '.catsync-wiki-grid { display:flex; flex-wrap:wrap; gap:8px 14px; padding-top:8px; }',
                '.catsync-wiki-item { font-size:12px; cursor:pointer; display:inline-flex; align-items:center; gap:4px; }',
                '.catsync-btn-row { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }',
                '.catsync-banner { background:#eaf3ff; border:1px solid #3366cc; padding:10px 14px; border-radius:4px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; font-size:13px; }',
                '.catsync-review-panel { background:#fffdf5; border:2px solid #ac6600; padding:14px; border-radius:4px; margin-bottom:14px; }',
                '.catsync-diff-scroll { overflow-x:auto; max-height:320px; overflow-y:auto; border:1px solid #c8ccd1; background:#fff; border-radius:3px; }',
                '.catsync-diff-table { width:100%; border-collapse:collapse; font-family:monospace; font-size:12px; table-layout:fixed; }',
                '.catsync-diff-table th, .catsync-diff-table td { border:1px solid #eaecf0; padding:4px 6px; vertical-align:top; word-break:break-word; white-space:pre-wrap; }',
                '.catsync-diff-add { background:#e6ffed; color:#0b5d2e; }',
                '.catsync-diff-rem { background:#ffeef0; color:#a4000f; }',
                '.catsync-diff-eq { background:#fff; color:#54595d; }',
                '.catsync-badge { display:inline-block; padding:1px 6px; border-radius:10px; font-size:11px; background:#eaf3ff; color:#2a4b8d; border:1px solid #a3c1f7; margin-left:6px; }',
                '.catsync-chip { display:inline-flex; align-items:center; gap:6px; background:#eaecf0; border:1px solid #c8ccd1; border-radius:12px; padding:2px 8px; font-size:12px; margin:2px; }',
                '.catsync-helper-grid { display:flex; flex-wrap:wrap; gap:12px; }',
                '.catsync-helper-card { flex:1 1 310px; min-width:0; background:#f8f9fa; border:1px solid #c8ccd1; border-radius:4px; padding:12px 14px; }',
                '.catsync-results-wrap { margin-bottom:14px; display:none; background:#fff; border:1px solid #c8ccd1; border-radius:4px; padding:10px 12px; }',
                '.catsync-results-table { width:100%; border-collapse:collapse; font-size:13px; background:#fff; margin-top:6px; }',
                '.catsync-results-table th, .catsync-results-table td { border:1px solid #a2a9b1; padding:7px 9px; vertical-align:top; text-align:left; }',
                '.catsync-results-table th { background:#eaecf0; font-weight:bold; }',
                '.catsync-diff-row td { background:#fafafa; padding:8px; }',
                '.catsync-cat-check-list { display:flex; flex-wrap:wrap; gap:4px 8px; margin-top:4px; }',
                '.catsync-cat-check-item { display:inline-flex; align-items:center; gap:4px; font-size:12px; background:#eaf3ff; border:1px solid #c0d4f7; border-radius:3px; padding:1px 6px; cursor:pointer; }',
                '.catsync-status-ready { color:#3366cc; font-weight:bold; }',
                '.catsync-status-saved { color:#14866d; font-weight:bold; }',
                '.catsync-status-skipped { color:#54595d; font-weight:bold; }',
                '.catsync-status-error { color:#d33; font-weight:bold; }',
                '@media (max-width: 640px) {',
                '  .catsync-container { padding:10px; }',
                '  .catsync-col-2a, .catsync-col-2b, .catsync-helper-card { flex:1 1 100%; }',
                '  .catsync-field-sm { flex:1 1 45%; }',
                '}',
                '</style>'
            ].join('\n');
        }

        function renderWikiSelector(primaryWikis, extendedWikis) {
            var html = [];
            html.push('<details class="catsync-wiki-details">');
            html.push('<summary>स्रोत विकिपीडिया भाषाएँ चुनें (प्रमुख 6 सक्रिय + 10 अतिरिक्त)</summary>');
            html.push('<div id="catsync-wiki-selector" class="catsync-wiki-grid">');
            var all = primaryWikis.concat(extendedWikis);
            for (var i = 0; i < all.length; i++) {
                var w = all[i];
                var checkedAttr = w.defaultEnabled ? ' checked' : '';
                html.push(
                    '<label class="catsync-wiki-item">' +
                    '<input type="checkbox" class="catsync-wiki-checkbox" value="' + escapeAttr(w.site) + '" data-site="' + escapeAttr(w.site) + '" data-code="' + escapeAttr(w.code) + '"' + checkedAttr + ' />' +
                    '<span>' + escapeAttr(w.name) + ' (' + escapeAttr(w.code) + ')</span>' +
                    '</label>'
                );
            }
            html.push('</div>');
            html.push('</details>');
            return html.join('');
        }

        function buildMainHtml(options) {
            var opts = options || {};
            var primaryWikis = (opts.primaryWikis && opts.primaryWikis.length) ? opts.primaryWikis : DEFAULT_PRIMARY_WIKIS;
            var extendedWikis = (opts.extendedWikis && opts.extendedWikis.length) ? opts.extendedWikis : DEFAULT_EXTENDED_WIKIS;
            var defaultDelay = opts.defaultDelay || 3;

            var parts = [];
            parts.push(buildResponsiveCss());
            parts.push('<div id="catsync-root" class="catsync-container">');

            parts.push('<p style="margin-top:0; margin-bottom:12px; font-size:13px; line-height:1.5;">यह उपकरण विकीडेटा के माध्यम से अंग्रेज़ी व अन्य विकिपीडिया से उपलब्ध वैध <strong>हिंदी श्रेणियाँ</strong> खोजता है और आपकी समीक्षा व पुष्टि के बाद उन्हें सुरक्षित रूप से जोड़ता है।</p>');

            // === द्वि-भाग नेविगेशन (DupRefFixer शैली) ===
            parts.push('<div id="catsync-tabs" class="catsync-tabs" role="tablist">');
            parts.push('<button id="catsync-tab-main" type="button" role="tab" aria-selected="true" class="catsync-tab-btn catsync-tab-active" data-catsync-tab="main">१. श्रेणी समन्वयक (मुख्य उपकरण)</button>');
            parts.push('<button id="catsync-tab-helpers" type="button" role="tab" aria-selected="false" class="catsync-tab-btn" data-catsync-tab="helpers">२. सह उपकरण एवं निर्यात <span id="catsync-helpers-badge" class="catsync-tab-badge" style="display:none;">0</span></button>');
            parts.push('</div>');

            // === भाग 1: मुख्य उपकरण ===
            parts.push('<div id="catsync-panel-main">');

            // === Tool 6: सत्र पुनर्स्थापना बैनर ===
            parts.push('<div id="catsync-session-banner" class="catsync-banner" style="display:none;">');
            parts.push('<div><strong>पिछला सहेजा गया सत्र उपलब्ध है:</strong> <span id="catsync-session-info"></span></div>');
            parts.push('<div class="catsync-btn-row">');
            parts.push('<button id="catsync-session-restore" type="button" class="mw-ui-button mw-ui-progressive">पिछला सत्र पुनर्स्थापित करें</button>');
            parts.push('<button id="catsync-session-discard" type="button" class="mw-ui-button">नया सत्र आरंभ करें</button>');
            parts.push('</div>');
            parts.push('</div>');

            // === प्रथम चरण: पृष्ठ स्रोत एवं क्रमिक चयन ===
            parts.push('<div class="catsync-section">');
            parts.push('<div class="catsync-section-title"><span>प्रथम चरण: पृष्ठ स्रोत चयन (वैकल्पिक)</span></div>');
            parts.push('<div class="catsync-flex-row">');

            parts.push('<div class="catsync-field-sm" style="flex:0 1 155px;">');
            parts.push('<label for="catsync-ns" class="catsync-label">नामस्थान:</label>');
            parts.push('<select id="catsync-ns" class="catsync-select">');
            parts.push('<option value="0" selected>मुख्य लेख (0)</option>');
            parts.push('<option value="14">श्रेणियाँ (14)</option>');
            parts.push('<option value="10">साँचे (10)</option>');
            parts.push('<option value="100">प्रवेशद्वार (100)</option>');
            parts.push('<option value="all">सभी नामस्थान</option>');
            parts.push('</select>');
            parts.push('</div>');

            parts.push('<div class="catsync-field" style="flex:1.2 1 200px;">');
            parts.push('<label for="catsync-source-type" class="catsync-label">पृष्ठ स्रोत:</label>');
            parts.push('<select id="catsync-source-type" class="catsync-select">');
            parts.push('<option value="cat">निर्दिष्ट श्रेणी के अंतर्गत पृष्ठ</option>');
            parts.push('<option value="transclude">निर्दिष्ट साँचा प्रयुक्त पृष्ठ</option>');
            parts.push('<option value="backlinks">निर्दिष्ट पृष्ठ से संबद्ध कड़ियाँ</option>');
            parts.push('<option value="user">सदस्य द्वारा निर्मित पृष्ठ</option>');
            parts.push('<option value="allpages">प्रारंभिक अक्षर (वर्णक्रमानुसार) से</option>');
            parts.push('<option value="uncategorized">श्रेणीहीन पृष्ठ (Uncategorized)</option>');
            parts.push('<option value="subcat">उपश्रेणी गहराई सहित (Depth 1–2)</option>');
            parts.push('<option value="petscan">PetScan (PSID / URL / JSON)</option>');
            parts.push('<option value="sparql">Wikidata SPARQL (क्वेरी / JSON)</option>');
            parts.push('</select>');
            parts.push('</div>');

            parts.push('<div id="catsync-source-input-wrap" class="catsync-field" style="flex:1.2 1 190px;">');
            parts.push('<label id="catsync-input-label" for="catsync-source-input" class="catsync-label">श्रेणी का नाम:</label>');
            parts.push('<input type="text" id="catsync-source-input" class="catsync-input" placeholder="उदाहरण: भारत के राज्य" />');
            parts.push('</div>');

            parts.push('<div id="catsync-depth-wrap" class="catsync-field-sm" style="flex:0 1 95px; display:none;">');
            parts.push('<label for="catsync-subcat-depth" class="catsync-label">गहराई:</label>');
            parts.push('<select id="catsync-subcat-depth" class="catsync-select">');
            parts.push('<option value="1" selected>गहराई 1</option>');
            parts.push('<option value="2">गहराई 2</option>');
            parts.push('</select>');
            parts.push('</div>');

            parts.push('<div class="catsync-field-sm" style="flex:0 1 95px;">');
            parts.push('<label for="catsync-limit" class="catsync-label">संख्या:</label>');
            parts.push('<select id="catsync-limit" class="catsync-select">');
            parts.push('<option value="50">50 पृष्ठ</option>');
            parts.push('<option value="100" selected>100 पृष्ठ</option>');
            parts.push('<option value="250">250 पृष्ठ</option>');
            parts.push('<option value="500">500 पृष्ठ</option>');
            parts.push('</select>');
            parts.push('</div>');

            parts.push('<div>');
            parts.push('<button id="catsync-fetch-btn" type="button" class="mw-ui-button mw-ui-progressive" style="padding:6px 14px; cursor:pointer; font-weight:bold;">सूची (2A) में जोड़ें</button>');
            parts.push('</div>');
            parts.push('</div>');

            parts.push('<div id="catsync-advanced-loader-box" style="display:none; margin-top:10px;">');
            parts.push('<label for="catsync-advanced-input" class="catsync-label">उन्नत स्रोत इनपुट (PetScan URL/JSON या Wikidata SPARQL क्वेरी/JSON):</label>');
            parts.push('<textarea id="catsync-advanced-input" rows="4" class="catsync-textarea catsync-textarea-mono" placeholder="यहाँ SPARQL क्वेरी अथवा PetScan/SPARQL JSON परिणाम पेस्ट करें..."></textarea>');
            parts.push('</div>');

            parts.push('<div id="catsync-source-hint" style="font-size:12px; color:#54595d; margin-top:8px;"><b>निर्देश:</b> निर्दिष्ट श्रेणी के अंतर्गत उपस्थित पृष्ठ नीचे बॉक्स 2A में जोड़े जाएँगे।</div>');
            parts.push('</div>');

            // === द्वितीय चरण: साझा कार्य-सूची (बॉक्स 2A एवं 2B) ===
            parts.push('<div class="catsync-section" style="background:#fcfcfc;">');
            parts.push('<div class="catsync-section-title">');
            parts.push('<span>द्वितीय चरण: कार्य-सूची (बॉक्स 2A एवं 2B)</span>');
            parts.push('<div class="catsync-btn-row" style="gap:6px;">');
            parts.push('<button id="catsync-load-my" type="button" class="mw-ui-button" style="padding:3px 9px; cursor:pointer; font-size:12px;">मेरे निर्मित पृष्ठ</button>');
            parts.push('<button id="catsync-clean" type="button" class="mw-ui-button" style="padding:3px 9px; cursor:pointer; font-size:12px;">सूची स्वच्छ करें</button>');
            parts.push('<button id="catsync-remove-done" type="button" class="mw-ui-button" style="padding:3px 9px; cursor:pointer; font-size:12px;">परीक्षित हटाएँ</button>');
            parts.push('<button id="catsync-clear" type="button" class="mw-ui-button" style="padding:3px 9px; cursor:pointer; font-size:12px;">दोनों रिक्त करें</button>');
            parts.push('</div>');
            parts.push('</div>');

            parts.push('<div class="catsync-flex-row" style="align-items:stretch;">');
            parts.push('<div class="catsync-col-2a">');
            parts.push('<div class="catsync-flex-between" style="font-size:12px; font-weight:bold; margin-bottom:4px; color:#14866d;">');
            parts.push('<span>बॉक्स 2A: सक्रिय कार्य-सूची</span>');
            parts.push('<span>पृष्ठ: <b id="catsync-line-count">0</b></span>');
            parts.push('</div>');
            parts.push('<textarea id="catsync-input" rows="8" class="catsync-textarea catsync-textarea-mono" placeholder="यहाँ पृष्ठों के नाम दर्ज करें अथवा प्रथम चरण से लोड करें...\nउदाहरण:\n1857 का विद्रोह\nभारत"></textarea>');
            parts.push('</div>');

            parts.push('<div class="catsync-col-2b">');
            parts.push('<div class="catsync-flex-between" style="font-size:12px; font-weight:bold; margin-bottom:4px; color:#54595d;">');
            parts.push('<span>बॉक्स 2B: निस्यंदित / छोड़े गए पृष्ठ</span>');
            parts.push('<span>पृष्ठ: <b id="catsync-rejected-count">0</b></span>');
            parts.push('</div>');
            parts.push('<textarea id="catsync-rejected" rows="8" readonly class="catsync-textarea catsync-textarea-mono" style="background:#f8f9fa; color:#54595d;" placeholder="अंतरविकी कड़ी रहित अथवा छोड़े गए पृष्ठ कारण सहित यहाँ दिखेंगे..."></textarea>');
            parts.push('</div>');
            parts.push('</div>');
            parts.push('</div>');

            // === तृतीय चरण: संचालन मापदंड एवं नियंत्रण ===
            parts.push('<div class="catsync-section" style="background:#eaecf0;">');
            parts.push('<div class="catsync-section-title" style="border-bottom-color:#c8ccd1;">');
            parts.push('<span>तृतीय चरण: संचालन मापदंड एवं नियंत्रण</span>');
            parts.push('<button id="catsync-prefilter-btn" type="button" class="mw-ui-button" style="background:#eaf3ff; border-color:#3366cc; color:#3366cc; font-weight:bold; padding:4px 12px; cursor:pointer; font-size:12px;" title="पूर्व-परीक्षण द्वारा विकीडेटा से संबद्ध लेखों को बॉक्स 2A में रखें">विकीडेटा छन्नी चलाएँ</button>');
            parts.push('</div>');

            parts.push('<div class="catsync-flex-row" style="align-items:center; font-size:13px; margin-bottom:10px; padding-bottom:8px; border-bottom:1px solid #d5d8dc;">');
            parts.push('<label style="font-weight:bold; flex:1 1 260px;">खोज प्रणाली: ');
            parts.push('<select id="catsync-wiki-mode" class="catsync-select" style="width:auto; max-width:100%; margin-left:4px;">');
            parts.push('<option value="fallback" selected>प्रमुख विकि में न मिलने पर अन्य विकियाँ जाँचें (Fallback)</option>');
            parts.push('<option value="combined">सभी चयनित विकिपीडिया से संयुक्त खोज (Combined)</option>');
            parts.push('<option value="enonly">केवल अंग्रेज़ी विकिपीडिया (enwiki)</option>');
            parts.push('</select></label>');

            parts.push('<label style="font-weight:bold;">समयांतराल (Delay): ');
            parts.push('<input type="number" id="catsync-delay" value="' + escapeAttr(defaultDelay) + '" min="1" max="120" style="width:52px; padding:3px; margin:0 4px; text-align:center; border:1px solid #a2a9b1; border-radius:3px;" /> सेकंड</label>');

            parts.push('<label style="cursor:pointer; font-size:12px;"><input type="checkbox" id="catsync-minor" /> छोटा संपादन (Minor)</label>');
            parts.push('</div>');

            parts.push('<div class="catsync-flex-row" style="align-items:center; gap:8px 16px; font-size:12px; margin-bottom:8px;">');
            parts.push('<label style="cursor:pointer;"><input type="checkbox" id="catsync-auto-prefilter" checked /> स्वतः विकीडेटा छन्नी</label>');
            parts.push('<label style="cursor:pointer;"><input type="checkbox" id="catsync-dryrun" /> परीक्षण मोड (Dry Run — तीव्र स्कैन व तालिका समीक्षा)</label>');
            parts.push('<label style="cursor:pointer;"><input type="checkbox" id="catsync-auto-trim" checked /> पूर्ण पृष्ठ 2A से हटाएँ</label>');
            parts.push('<label style="cursor:pointer;"><input type="checkbox" id="catsync-remove-uncat" checked /> {{श्रेणीहीन}} हटाएँ</label>');
            parts.push('<label style="cursor:pointer;"><input type="checkbox" id="catsync-defaultsort-auto" checked /> DEFAULTSORT सुझाव</label>');
            parts.push('<label style="cursor:pointer;"><input type="checkbox" id="catsync-show-missing" checked /> अनुपलब्ध श्रेणियाँ दिखाएँ</label>');
            parts.push('</div>');

            parts.push(renderWikiSelector(primaryWikis, extendedWikis));

            parts.push('<div class="catsync-btn-row" style="margin-top:12px;">');
            parts.push('<button id="catsync-start" type="button" class="mw-ui-button mw-ui-progressive" style="padding:7px 18px; cursor:pointer; font-weight:bold;">प्रक्रिया प्रारंभ करें</button>');
            parts.push('<button id="catsync-stop" type="button" class="mw-ui-button mw-ui-destructive" style="padding:7px 18px; cursor:pointer; font-weight:bold; display:none;">प्रक्रिया रोकें</button>');
            parts.push('<button id="catsync-open-helpers-btn" type="button" class="mw-ui-button" style="padding:7px 12px; cursor:pointer; font-size:12px; margin-left:auto;">सह उपकरण खोलें →</button>');
            parts.push('</div>');
            parts.push('</div>');

            // === प्रगति पट्टी और आँकड़े ===
            parts.push('<div id="catsync-stats" style="margin-bottom:14px; display:none; padding:10px 14px; background:#f8f9fa; border:1px solid #c8ccd1; border-radius:4px; font-size:13px;">');
            parts.push('<div class="catsync-flex-between" style="margin-bottom:6px;">');
            parts.push('<span><strong>प्रगति:</strong> कुल: <b id="stat-total">0</b> | परीक्षित: <b id="stat-done">0</b> | <span style="color:#14866d;">संपादित: <b id="stat-edited">0</b></span> | <span style="color:#ac6600;">अपरिवर्तित/छोड़े गए: <b id="stat-skipped">0</b></span></span>');
            parts.push('<strong id="stat-percent" style="color:#3366cc;">0%</strong>');
            parts.push('</div>');
            parts.push('<div style="width:100%; background:#eaecf0; height:8px; border-radius:4px; overflow:hidden;">');
            parts.push('<div id="stat-bar" style="width:0%; background:#3366cc; height:100%; transition:width 0.2s;"></div>');
            parts.push('</div>');
            parts.push('</div>');

            // === सह उपकरण 1: संपादन पूर्वावलोकन एवं पुष्टि (केवल समीक्षा के समय दिखाई देता है) ===
            parts.push('<div id="catsync-review-panel" class="catsync-review-panel" style="display:none;">');
            parts.push('<div class="catsync-section-title" style="border-bottom-color:#f5d58c;">');
            parts.push('<span>संपादन पूर्वावलोकन एवं पुष्टि (Zero Auto-Save): <span id="catsync-review-title"></span></span>');
            parts.push('<div class="catsync-btn-row">');
            parts.push('<button id="catsync-review-select-all" type="button" class="mw-ui-button" style="font-size:12px; padding:3px 8px;">सभी चुनें</button>');
            parts.push('<button id="catsync-review-deselect-all" type="button" class="mw-ui-button" style="font-size:12px; padding:3px 8px;">सभी हटाएँ</button>');
            parts.push('</div>');
            parts.push('</div>');
            parts.push('<div id="catsync-review-warnings" style="margin-bottom:8px;"></div>');
            parts.push('<div id="catsync-review-cats" style="margin-bottom:10px;"></div>');
            parts.push('<div id="catsync-review-options" class="catsync-flex-row" style="margin-bottom:10px; font-size:12px; align-items:center;">');
            parts.push('<label><input type="checkbox" id="catsync-review-apply-defaultsort" /> DEFAULTSORT लागू करें: </label>');
            parts.push('<input type="text" id="catsync-review-defaultsort-val" class="catsync-input" style="width:200px; padding:3px 6px;" placeholder="DEFAULTSORT कुंजी" />');
            parts.push('<label style="margin-left:8px;"><input type="checkbox" id="catsync-review-remove-uncat" /> रखरखाव साँचे हटाएँ (<span id="catsync-review-uncat-list">कोई नहीं</span>)</label>');
            parts.push('<label style="margin-left:8px;"><input type="checkbox" id="catsync-review-apply-health" /> श्रेणी स्वास्थ्य सुधार लागू करें</label>');
            parts.push('</div>');
            parts.push('<div style="font-size:12px; margin-bottom:8px;"><strong>संपादन सारांश:</strong> <code id="catsync-review-summary"></code></div>');
            parts.push('<div id="catsync-review-diff" class="catsync-diff-scroll"></div>');
            parts.push('<div class="catsync-btn-row" style="margin-top:10px;">');
            parts.push('<button id="catsync-review-save" type="button" class="mw-ui-button mw-ui-progressive" style="font-weight:bold;">सहेजें (पुष्टि करें)</button>');
            parts.push('<button id="catsync-review-skip" type="button" class="mw-ui-button">छोड़ें</button>');
            parts.push('</div>');
            parts.push('</div>');

            // === श्रेणी समन्वयन विवरण तालिका (DupRefFixer शैली) ===
            parts.push('<div id="catsync-results-wrap" class="catsync-results-wrap">');
            parts.push('<div class="catsync-flex-between" style="margin-bottom:6px;">');
            parts.push('<span style="font-weight:bold; font-size:13px; color:#202122;">श्रेणी समन्वयन विवरण तालिका:</span>');
            parts.push('<div class="catsync-btn-row" style="gap:6px;">');
            parts.push('<button id="catsync-save-all-ready-btn" type="button" class="mw-ui-button mw-ui-progressive" style="padding:4px 12px; cursor:pointer; font-size:12px; font-weight:bold; display:none;">सभी तैयार पृष्ठ सहेजें</button>');
            parts.push('<button id="catsync-clear-done-rows-btn" type="button" class="mw-ui-button" style="padding:3px 9px; cursor:pointer; font-size:12px;" disabled>पूर्ण प्रविष्टियाँ हटाएँ</button>');
            parts.push('<button id="catsync-clear-table-btn" type="button" class="mw-ui-button" style="padding:3px 9px; cursor:pointer; font-size:12px;" disabled>पूरी तालिका साफ़ करें</button>');
            parts.push('</div>');
            parts.push('</div>');
            parts.push('<table class="wikitable catsync-results-table">');
            parts.push('<thead><tr>');
            parts.push('<th style="width:20%;">पृष्ठ शीर्षक</th>');
            parts.push('<th style="width:45%;">विवरण (प्रस्तावित / जोड़ी गई श्रेणियाँ)</th>');
            parts.push('<th style="width:13%;">स्थिति</th>');
            parts.push('<th style="width:22%;">कार्यवाही</th>');
            parts.push('</tr></thead>');
            parts.push('<tbody id="catsync-results-tbody"></tbody>');
            parts.push('</table>');
            parts.push('</div>');

            // === प्रणाली लॉग बॉक्स ===
            parts.push('<div>');
            parts.push('<div class="catsync-flex-between" style="margin-bottom:4px;">');
            parts.push('<div style="font-weight:bold; font-size:12px; color:#54595d;">प्रणाली लॉग:</div>');
            parts.push('<div class="catsync-btn-row" style="gap:6px;">');
            parts.push('<button id="catsync-copy-log" type="button" class="mw-ui-button" style="padding:2px 8px; cursor:pointer; font-size:11px;">लॉग प्रतिलिपि करें</button>');
            parts.push('<button id="catsync-clear-log-btn" type="button" class="mw-ui-button" style="padding:2px 8px; cursor:pointer; font-size:11px;">लॉग साफ़ करें</button>');
            parts.push('</div>');
            parts.push('</div>');
            parts.push('<div id="catsync-log" style="background:#fff; border:1px solid #c8ccd1; padding:10px; max-height:240px; overflow-y:auto; font-family:monospace; font-size:12px; line-height:1.5; border-radius:3px;">');
            parts.push('<em style="color:#72777d;">कार्यवाही का विवरण यहाँ प्रदर्शित होगा...</em>');
            parts.push('</div>');
            parts.push('</div>');
            parts.push('</div>'); // end #catsync-panel-main

            // === भाग 2: सह उपकरण एवं निर्यात (आवश्यकता पड़ने पर ही खोलें) ===
            parts.push('<div id="catsync-panel-helpers" style="display:none;">');
            parts.push('<div class="catsync-section">');
            parts.push('<div class="catsync-flex-between">');
            parts.push('<div style="font-size:13px;"><strong>सह उपकरण एवं निर्यात केंद्र:</strong> अनुपलब्ध श्रेणी निर्माण, स्वास्थ्य जांच, रिपोर्ट निर्यात एवं कस्टम ब्लैकलिस्ट।</div>');
            parts.push('<button id="catsync-back-main-btn" type="button" class="mw-ui-button" style="font-size:12px; padding:4px 10px;">← मुख्य उपकरण पर लौटें</button>');
            parts.push('</div>');
            parts.push('<div class="catsync-btn-row" style="margin-top:10px;">');
            parts.push('<button id="catsync-export-wikitext" type="button" class="mw-ui-button" style="padding:5px 12px; cursor:pointer; font-size:12px;">Wikitext निर्यात</button>');
            parts.push('<button id="catsync-export-csv" type="button" class="mw-ui-button" style="padding:5px 12px; cursor:pointer; font-size:12px;">CSV निर्यात</button>');
            parts.push('<button id="catsync-export-json" type="button" class="mw-ui-button" style="padding:5px 12px; cursor:pointer; font-size:12px;">JSON निर्यात</button>');
            parts.push('</div>');
            parts.push('</div>');

            // Tool 6: Export Preview Panel
            parts.push('<div id="catsync-export-panel" class="catsync-section" style="display:none;">');
            parts.push('<div class="catsync-section-title">');
            parts.push('<span>निर्यात आउटपुट (<span id="catsync-export-format-label"></span>)</span>');
            parts.push('<button id="catsync-export-copy-btn" type="button" class="mw-ui-button" style="font-size:12px;">आउटपुट कॉपी करें</button>');
            parts.push('</div>');
            parts.push('<textarea id="catsync-export-output" rows="6" readonly class="catsync-textarea catsync-textarea-mono"></textarea>');
            parts.push('</div>');

            parts.push('<div class="catsync-helper-grid">');

            // Tool 2: AddCategory + Wikidata Sitelink
            parts.push('<div id="catsync-addcat-panel" class="catsync-helper-card">');
            parts.push('<div class="catsync-section-title"><span>अनुपलब्ध श्रेणी निर्माता (AddCategory)</span></div>');
            parts.push('<div id="catsync-addcat-list" style="margin-bottom:10px; font-size:12px; color:#54595d;">अनुपलब्ध विदेशी श्रेणियाँ यहाँ सूचीबद्ध होंगी।</div>');
            parts.push('<div style="display:flex; flex-direction:column; gap:6px; font-size:12px;">');
            parts.push('<input type="text" id="catsync-addcat-foreign" class="catsync-input" placeholder="विदेशी श्रेणी (जैसे Category:Indian physicists)" />');
            parts.push('<input type="text" id="catsync-addcat-qid" class="catsync-input" placeholder="Wikidata QID (जैसे Q12345, वैकल्पिक)" />');
            parts.push('<input type="text" id="catsync-addcat-hi-title" class="catsync-input" placeholder="सुझाया हिंदी श्रेणी नाम (जैसे श्रेणी:भारतीय भौतिक विज्ञानी)" />');
            parts.push('<input type="text" id="catsync-addcat-parents" class="catsync-input" placeholder="हिंदी अभिभावक श्रेणियाँ (कॉमा-विभाजित)" />');
            parts.push('<textarea id="catsync-addcat-wikitext" rows="3" class="catsync-textarea catsync-textarea-mono" placeholder="श्रेणी पृष्ठ विकिटेक्स्ट..."></textarea>');
            parts.push('<div class="catsync-btn-row">');
            parts.push('<button id="catsync-addcat-suggest-btn" type="button" class="mw-ui-button" style="font-size:12px;">हिंदी नाम सुझाएँ</button>');
            parts.push('<button id="catsync-addcat-create-btn" type="button" class="mw-ui-button mw-ui-progressive" style="font-size:12px;">श्रेणी बनाएँ व Wikidata जोड़ें</button>');
            parts.push('</div>');
            parts.push('<div id="catsync-addcat-status" style="font-size:12px;"></div>');
            parts.push('</div>');
            parts.push('</div>');

            // Tool 3: Category Health & Audit
            parts.push('<div id="catsync-health-panel" class="catsync-helper-card">');
            parts.push('<div class="catsync-section-title"><span>श्रेणी स्वास्थ्य एवं विसंगति परीक्षक</span></div>');
            parts.push('<div class="catsync-flex-row" style="margin-bottom:8px;">');
            parts.push('<input type="text" id="catsync-health-scan-input" class="catsync-input" style="flex:1;" placeholder="पृष्ठ शीर्षक जाँचें..." />');
            parts.push('<button id="catsync-health-scan-btn" type="button" class="mw-ui-button" style="font-size:12px;">स्वास्थ्य जाँचें</button>');
            parts.push('</div>');
            parts.push('<div id="catsync-health-list" style="font-size:12px; color:#54595d; margin-bottom:8px;">कोई श्रेणी विसंगति अभी तक नहीं मिली है।</div>');
            parts.push('<button id="catsync-health-apply-btn" type="button" class="mw-ui-button mw-ui-progressive" style="font-size:12px; display:none;">1-क्लिक सुधार लागू करें</button>');
            parts.push('</div>');

            // Tool 7: Custom Blacklist
            parts.push('<div id="catsync-blacklist-panel" class="catsync-helper-card">');
            parts.push('<div class="catsync-section-title"><span>कस्टम अनदेखी सूची (Blacklist)</span></div>');
            parts.push('<div class="catsync-flex-row" style="margin-bottom:6px;">');
            parts.push('<input type="text" id="catsync-blacklist-add-input" class="catsync-input" style="flex:1;" placeholder="श्रेणी:अनदेखी श्रेणी" />');
            parts.push('<button id="catsync-blacklist-add-btn" type="button" class="mw-ui-button" style="font-size:12px;">जोड़ें</button>');
            parts.push('</div>');
            parts.push('<div id="catsync-blacklist-chips" style="margin-bottom:6px;"></div>');
            parts.push('<textarea id="catsync-blacklist-input" rows="3" class="catsync-textarea catsync-textarea-mono" placeholder="प्रति पंक्ति एक श्रेणी नाम..."></textarea>');
            parts.push('<div class="catsync-btn-row" style="margin-top:6px;">');
            parts.push('<button id="catsync-blacklist-save-local" type="button" class="mw-ui-button" style="font-size:12px;">ब्राउज़र में सहेजें</button>');
            parts.push('<button id="catsync-blacklist-load-wiki" type="button" class="mw-ui-button" style="font-size:12px;">ऑन-विकी से लोड</button>');
            parts.push('<button id="catsync-blacklist-save-wiki" type="button" class="mw-ui-button" style="font-size:12px;">ऑन-विकी सहेजें</button>');
            parts.push('</div>');
            parts.push('</div>');

            parts.push('</div>'); // end helper-grid
            parts.push('</div>'); // end #catsync-panel-helpers

            parts.push('</div>'); // end #catsync-root
            return parts.join('\n');
        }


        return {
            DEFAULT_PRIMARY_WIKIS: DEFAULT_PRIMARY_WIKIS,
            DEFAULT_EXTENDED_WIKIS: DEFAULT_EXTENDED_WIKIS,
            getSourceMetaMap: getSourceMetaMap,
            buildResponsiveCss: buildResponsiveCss,
            buildMainHtml: buildMainHtml
        };
    })();

    // === Module: src/ui/diffPanel.js ===
    __catsyncModules['src/ui/diffPanel.js'] = (function () {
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


        return {
            createDiffPanel: createDiffPanel
        };
    })();

    // === Module: src/ui/helperPanels.js ===
    __catsyncModules['src/ui/helperPanels.js'] = (function () {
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


        return {
            createHelperPanels: createHelperPanels
        };
    })();

    // === Module: src/ui/controller.js ===
    __catsyncModules['src/ui/controller.js'] = (function () {
        var templates = __catsyncModules['src/ui/templates.js'];
        var diffPanelMod = __catsyncModules['src/ui/diffPanel.js'];
        var helperPanelsMod = __catsyncModules['src/ui/helperPanels.js'];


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


        return {
            isSpecialCatSyncPage: isSpecialCatSyncPage,
            registerPortlets: registerPortlets,
            initCatSyncApp: initCatSyncApp
        };
    })();

    // === Module: src/index.js ===
    __catsyncModules['src/index.js'] = (function () {
        var config = __catsyncModules['src/core/config.js'];
        var wikitext = __catsyncModules['src/core/wikitext.js'];
        var categoryFilter = __catsyncModules['src/core/categoryFilter.js'];
        var healthAudit = __catsyncModules['src/core/healthAudit.js'];
        var apiClient = __catsyncModules['src/core/apiClient.js'];
        var batchLoaders = __catsyncModules['src/core/batchLoaders.js'];
        var sessionStore = __catsyncModules['src/core/sessionStore.js'];
        var exporters = __catsyncModules['src/core/exporters.js'];
        var syncEngine = __catsyncModules['src/core/syncEngine.js'];
        var templates = __catsyncModules['src/ui/templates.js'];
        var diffPanel = __catsyncModules['src/ui/diffPanel.js'];
        var helperPanels = __catsyncModules['src/ui/helperPanels.js'];
        var controller = __catsyncModules['src/ui/controller.js'];


        var coreModules = {
            config: config,
            wikitext: wikitext,
            categoryFilter: categoryFilter,
            healthAudit: healthAudit,
            apiClient: apiClient,
            batchLoaders: batchLoaders,
            sessionStore: sessionStore,
            exporters: exporters,
            syncEngine: syncEngine
        };

        var uiModules = {
            templates: templates,
            diffPanel: diffPanel,
            helperPanels: helperPanels,
            controller: controller
        };

        function initCatSyncApp(options) {
            var opts = Object.assign({}, options || {});
            if (!opts.core) {
                opts.core = coreModules;
            }
            return controller.initCatSyncApp(opts);
        }

        var targetGlobal = typeof window !== 'undefined'
            ? window
            : (typeof globalThis !== 'undefined' ? globalThis : {});

        targetGlobal.__CatSync = {
            version: config.SCRIPT_VERSION,
            core: coreModules,
            ui: uiModules,
            initCatSyncApp: initCatSyncApp
        };

        if (typeof mw !== 'undefined' && mw && mw.loader && typeof mw.loader.using === 'function') {
            mw.loader.using(['mediawiki.api', 'mediawiki.ForeignApi', 'mediawiki.util'], function () {
                var mwRef = mw || targetGlobal.mw;
                var jq = typeof jQuery === 'function' ? jQuery : (targetGlobal.jQuery || targetGlobal.$);
                var bootOpts = {
                    mw: mwRef,
                    jQuery: jq,
                    window: targetGlobal,
                    document: targetGlobal.document
                };
                if (typeof jq === 'function') {
                    jq(function () {
                        initCatSyncApp(bootOpts);
                    });
                } else {
                    initCatSyncApp(bootOpts);
                }
            });
        }


        return {
            version: config.SCRIPT_VERSION,
            core: coreModules,
            ui: uiModules,
            initCatSyncApp: initCatSyncApp
        };
    })();

})(typeof window !== 'undefined' ? window : globalThis);
// </nowiki>
