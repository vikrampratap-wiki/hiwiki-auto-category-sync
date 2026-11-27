'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var { JSDOM } = require('jsdom');
var createJQuery = require('jquery');

var templates = require('../../src/ui/templates');
var diffPanelMod = require('../../src/ui/diffPanel');
var helperPanelsMod = require('../../src/ui/helperPanels');
var controller = require('../../src/ui/controller');

function createDomEnv(opts) {
    var options = opts || {};
    var url = options.url || 'https://hi.wikipedia.org/wiki/Special:BlankPage/CatSync';
    var dom = new JSDOM(
        '<!doctype html><html><head></head><body>' +
        '<h1 id="firstHeading"></h1>' +
        '<div id="mw-content-text"></div>' +
        '<div id="p-tb"><ul></ul></div>' +
        '</body></html>',
        { url: url }
    );
    var win = dom.window;
    var $ = typeof createJQuery === 'function' && !createJQuery.fn ? createJQuery(win) : createJQuery;

    var portlets = [];
    var notifications = [];
    var configMap = Object.assign({
        wgCanonicalSpecialPageName: 'Blankpage',
        wgTitle: 'BlankPage/CatSync',
        wgNamespaceNumber: -1,
        wgPageName: 'Special:BlankPage/CatSync',
        wgUserName: 'विक्रम_प्रताप'
    }, options.config || {});

    var paramsMap = options.params || {};
    var storageData = Object.assign({}, options.initialStorage || {});
    var mockStorage = {
        getItem: function (k) {
            return Object.prototype.hasOwnProperty.call(storageData, k) ? storageData[k] : null;
        },
        setItem: function (k, v) {
            storageData[k] = String(v);
        },
        removeItem: function (k) {
            delete storageData[k];
        }
    };

    var mw = {
        config: {
            get: function (k) { return configMap[k]; }
        },
        util: {
            getUrl: function (page, query) {
                var base = 'https://hi.wikipedia.org/wiki/' + encodeURIComponent(String(page || '').replace(/ /g, '_'));
                if (query && typeof query === 'object') {
                    var qs = Object.keys(query).map(function (k) {
                        return encodeURIComponent(k) + '=' + encodeURIComponent(query[k]);
                    }).join('&');
                    return qs ? (base + '?' + qs) : base;
                }
                return base;
            },
            getParamValue: function (k) {
                if (Object.prototype.hasOwnProperty.call(paramsMap, k)) {
                    return paramsMap[k];
                }
                var parsed = new win.URL(win.location.href);
                return parsed.searchParams.get(k);
            },
            addPortletLink: function (portlet, href, text, id, tooltip) {
                portlets.push({ portlet: portlet, href: href, text: text, id: id, tooltip: tooltip });
                return null;
            }
        },
        notify: function (msg, o) {
            notifications.push({ msg: msg, type: (o && o.type) || 'info' });
        },
        html: {
            escape: function (s) {
                return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
            }
        },
        Api: function () {},
        ForeignApi: function () {}
    };

    return {
        dom: dom,
        win: win,
        doc: win.document,
        $: $,
        mw: mw,
        portlets: portlets,
        notifications: notifications,
        storage: mockStorage,
        storageData: storageData
    };
}

function createInjectedCoreStubs(overrides) {
    var ov = overrides || {};
    var config = Object.assign({
        SCRIPT_VERSION: '6.0.0',
        DEFAULT_DELAY_SEC: 1,
        PRIMARY_WIKI_SOURCES: templates.DEFAULT_PRIMARY_WIKIS,
        EXTENDED_WIKI_SOURCES: templates.DEFAULT_EXTENDED_WIKIS,
        MAINTENANCE_TEMPLATES: ['श्रेणीहीन', 'Uncategorized']
    }, ov.config || {});

    var wikitext = Object.assign({
        normalizePageTitle: function (line) {
            var s = String(line || '').trim().replace(/^\s*(?:\d+[.)]\s+|[#*]+\s+|-\s+)/, '');
            s = s.split('[[').join('').split(']]').join('').trim();
            var p = s.indexOf('|');
            if (p !== -1) { s = s.slice(0, p).trim(); }
            var h = s.indexOf('#');
            if (h !== -1) { s = s.slice(0, h).trim(); }
            return s.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
        },
        cleanPageList: function (raw) {
            var lines = String(raw || '').split(/\r?\n/);
            var out = [];
            var seen = Object.create(null);
            for (var i = 0; i < lines.length; i++) {
                var n = wikitext.normalizePageTitle(lines[i]);
                if (n && !seen[n]) {
                    seen[n] = true;
                    out.push(n);
                }
            }
            return out;
        },
        insertCategoriesMosOrder: function (text, cats, opts) {
            var added = cats || [];
            var block = added.map(function (c) { return '[[' + c + ']]'; }).join('\n');
            var ds = (opts && opts.defaultSort) ? ('{{DEFAULTSORT:' + opts.defaultSort + '}}\n') : '';
            var next = text ? (text + '\n' + ds + block) : (ds + block);
            return { wikitext: next, added: added, reusedNoinclude: false, docSubpageRecommended: false, warnings: [] };
        },
        removeMaintenanceTemplates: function (text, list) {
            var rem = [];
            var next = String(text || '');
            (list || ['श्रेणीहीन', 'Uncategorized']).forEach(function (tpl) {
                var rx = new RegExp('\\{\\{\\s*' + tpl + '\\s*\\}\\}\\n?', 'gi');
                if (rx.test(next)) {
                    rem.push(tpl);
                    next = next.replace(rx, '');
                }
            });
            return { wikitext: next, removed: rem };
        },
        buildEditSummary: function (added, sources, opts) {
            var o = opts || {};
            var countStr = added.length === 1 ? '1 श्रेणी जोड़ी गई' : (added.length + ' श्रेणियाँ जोड़ी गईं');
            var srcStr = (Array.isArray(sources) && sources.length) ? (sources.join(' व ') + ' विकिपीडिया से ') : '';
            var extras = [];
            if (o.defaultSort) { extras.push('DEFAULTSORT जोड़ा (' + o.defaultSort + ')'); }
            if (o.removedTemplates && o.removedTemplates.length) {
                extras.push('साँचा ' + o.removedTemplates.map(function (t) { return '{{' + t + '}}'; }).join(', ') + ' हटाया');
            }
            var extraPart = extras.length ? ('; ' + extras.join('; ')) : '';
            return srcStr + countStr + ': ' +
                added.map(function (c) { return '[[:' + c + ']]'; }).join(', ') + extraPart +
                ' ([[सदस्य:विक्रम प्रताप/AutoWikiLinker.js|स्वचालित श्रेणी योजक]])';
        },
        computeLineDiff: function (oldText, newText) {
            var o = String(oldText || '').split('\n');
            var n = String(newText || '').split('\n');
            var res = [];
            for (var i = 0; i < Math.max(o.length, n.length); i++) {
                if (i < o.length && i < n.length && o[i] === n[i]) {
                    res.push({ type: 'equal', oldLineNumber: i + 1, newLineNumber: i + 1, text: o[i] });
                } else {
                    if (i < o.length) { res.push({ type: 'remove', oldLineNumber: i + 1, newLineNumber: null, text: o[i] }); }
                    if (i < n.length) { res.push({ type: 'add', oldLineNumber: null, newLineNumber: i + 1, text: n[i] }); }
                }
            }
            return res;
        }
    }, ov.wikitext || {});

    var categoryFilter = Object.assign({
        normalizeCategoryTitle: function (t) {
            var s = String(t || '').trim().replace(/^(?:Category|श्रेणी)\s*:\s*/i, '');
            return s ? ('श्रेणी:' + s) : '';
        },
        suggestHindiCategory: function (enTitle, parents) {
            var bare = String(enTitle || '').replace(/^(?:Category|श्रेणी)\s*:\s*/i, '');
            var hi = 'श्रेणी:' + bare + ' (सुझावित)';
            var p = Array.isArray(parents) ? parents : [];
            return {
                suggestedTitle: hi,
                parents: p,
                boilerplateWikitext: p.map(function (x) { return '[[' + x + ']]'; }).join('\n') || '<!-- श्रेणी -->'
            };
        }
    }, ov.categoryFilter || {});

    var healthAudit = Object.assign({
        auditPageCategories: function () {
            return { issues: [], fixableCount: 0, proposedWikitext: '', appliedFixes: [] };
        }
    }, ov.healthAudit || {});

    var exporters = Object.assign({
        formatPlainTextLog: function (entries) {
            return (entries || []).map(function (e) { return typeof e === 'string' ? e : e.text; }).filter(Boolean).join('\n');
        },
        exportAsWikitextTable: function (results) {
            return '{| class="wikitable"\n! पृष्ठ !! स्थिति\n' +
                (results || []).map(function (r) { return '|-\n| ' + r.title + ' || ' + r.status; }).join('\n') +
                '\n|}';
        },
        exportAsCsv: function (results) {
            return 'title,status\r\n' + (results || []).map(function (r) { return r.title + ',' + r.status; }).join('\r\n');
        },
        exportAsJson: function (snap) {
            return JSON.stringify(snap, null, 2);
        }
    }, ov.exporters || {});

    var sessionMem = { session: ov.initialSession || null, blacklist: ov.initialBlacklist || [] };
    var sessionStore = {
        createSessionStore: function () {
            return {
                saveSession: function (s) { sessionMem.session = s; return true; },
                loadSession: function () { return sessionMem.session; },
                clearSession: function () { sessionMem.session = null; return true; },
                saveBlacklist: function (b) { sessionMem.blacklist = b.slice(); return true; },
                loadBlacklist: function () { return sessionMem.blacklist.slice(); }
            };
        }
    };

    return {
        config: config,
        wikitext: wikitext,
        categoryFilter: categoryFilter,
        healthAudit: healthAudit,
        exporters: exporters,
        sessionStore: sessionStore
    };
}

function flushPromises() {
    return new Promise(function (resolve) { setTimeout(resolve, 15); });
}

test('Portlet registration supports ns=0,10,14,100 (Portal) and excludes ns=2; strict page detection rejects query spoof', function () {
    var envPortal = createDomEnv({
        url: 'https://hi.wikipedia.org/wiki/प्रवेशद्वार:भारत?redirect=/CatSync',
        config: {
            wgCanonicalSpecialPageName: 'Blankpage',
            wgTitle: 'BlankPage/Other',
            wgNamespaceNumber: 100,
            wgPageName: 'प्रवेशद्वार:भारत'
        }
    });

    var res = controller.initCatSyncApp({
        mw: envPortal.mw,
        jQuery: envPortal.$,
        window: envPortal.win,
        document: envPortal.doc,
        core: createInjectedCoreStubs()
    });

    assert.equal(res.mounted, false, 'Query param ?redirect=/CatSync must not trigger UI mount');
    assert.equal(envPortal.portlets.length, 2);
    assert.equal(envPortal.portlets[0].id, 't-catsync');
    assert.equal(envPortal.portlets[1].id, 't-catsync-current');
    assert.match(envPortal.portlets[1].href, /targetpage=/);

    var envUser = createDomEnv({
        url: 'https://hi.wikipedia.org/wiki/सदस्य:Example',
        config: {
            wgCanonicalSpecialPageName: false,
            wgTitle: 'Example',
            wgNamespaceNumber: 2,
            wgPageName: 'सदस्य:Example'
        }
    });
    controller.initCatSyncApp({
        mw: envUser.mw,
        jQuery: envUser.$,
        window: envUser.win,
        document: envUser.doc,
        core: createInjectedCoreStubs()
    });
    assert.equal(envUser.portlets.length, 1, 'ns=2 should only register t-catsync');
});

test('UI renders all legacy selectors, new controls, responsive CSS, and ?targetpage= pre-fill', function () {
    var env = createDomEnv({
        url: 'https://hi.wikipedia.org/wiki/Special:BlankPage/CatSync?targetpage=1857%20का%20विद्रोह'
    });
    var core = createInjectedCoreStubs();
    var app = controller.initCatSyncApp({
        mw: env.mw,
        jQuery: env.$,
        window: env.win,
        document: env.doc,
        core: core
    });

    assert.equal(app.mounted, true);
    var $ = env.$;

    var requiredIds = [
        '#catsync-source-type', '#catsync-ns', '#catsync-source-input', '#catsync-limit',
        '#catsync-fetch-btn', '#catsync-prefilter-btn', '#catsync-load-my', '#catsync-clean',
        '#catsync-remove-done', '#catsync-clear', '#catsync-input', '#catsync-line-count',
        '#catsync-rejected', '#catsync-rejected-count', '#catsync-wiki-mode', '#catsync-delay',
        '#catsync-auto-prefilter', '#catsync-dryrun', '#catsync-auto-trim', '#catsync-show-missing',
        '#catsync-minor', '#catsync-remove-uncat', '#catsync-subcat-depth', '#catsync-wiki-selector',
        '#catsync-defaultsort-auto', '#catsync-start', '#catsync-stop', '#catsync-copy-log',
        '#catsync-stats', '#stat-total', '#stat-done', '#stat-edited', '#stat-skipped',
        '#stat-percent', '#stat-bar', '#catsync-log', '#catsync-review-panel',
        '#catsync-addcat-panel', '#catsync-health-panel', '#catsync-blacklist-panel',
        '#catsync-session-banner', '#catsync-export-wikitext', '#catsync-export-csv', '#catsync-export-json'
    ];
    requiredIds.forEach(function (sel) {
        assert.equal($(sel).length, 1, 'Expected selector ' + sel + ' to exist');
    });

    assert.equal($('#catsync-input').val(), '1857 का विद्रोह');
    assert.equal($('#catsync-line-count').text(), '1');
    assert.equal($('#catsync-wiki-selector .catsync-wiki-checkbox:checked').length, 6);
    assert.equal($('#catsync-wiki-selector .catsync-wiki-checkbox').length, 16);

    var styleText = $('#catsync-styles').text();
    assert.match(styleText, /flex-wrap\s*:\s*wrap/);
    assert.match(styleText, /@media\s*\(\s*max-width\s*:\s*640px\s*\)/);
});

test('#catsync-clean preserves digit-starting titles and #catsync-load-my handles null wgUserName safely', function () {
    var env = createDomEnv({
        config: { wgUserName: null }
    });
    var loadCalled = false;
    var core = createInjectedCoreStubs();
    controller.initCatSyncApp({
        mw: env.mw,
        jQuery: env.$,
        window: env.win,
        document: env.doc,
        core: core,
        batchLoaders: {
            loadFromSource: async function () {
                loadCalled = true;
                return { titles: [] };
            }
        }
    });

    var $ = env.$;
    $('#catsync-input').val('1. [[1857 का विद्रोह|विद्रोह]]\n* 2024 ग्रीष्मकालीन पैरालिंपिक#पदक\n1857 का विद्रोह');
    $('#catsync-clean').trigger('click');

    assert.equal($('#catsync-input').val(), '1857 का विद्रोह\n2024 ग्रीष्मकालीन पैरालिंपिक');
    assert.equal($('#catsync-line-count').text(), '2');

    $('#catsync-load-my').trigger('click');
    assert.equal(loadCalled, false, 'Must not query usercontribs when wgUserName is null');
    assert.ok(env.notifications.some(function (n) { return n.type === 'warn'; }));
});

test('#catsync-start unlocks buttons in finally when autoPreFilter fails and escapes XSS in logs', async function () {
    var env = createDomEnv();
    var core = createInjectedCoreStubs();
    var mockApiClient = {
        executeBatchPreFilter: async function () {
            throw new Error('<img src=x onerror=alert(1)> नेटवर्क विफल');
        }
    };

    controller.initCatSyncApp({
        mw: env.mw,
        jQuery: env.$,
        window: env.win,
        document: env.doc,
        core: core,
        apiClient: mockApiClient
    });

    var $ = env.$;
    $('#catsync-input').val('भारत');
    $('#catsync-auto-prefilter').prop('checked', true);
    $('#catsync-start').trigger('click');

    await flushPromises();

    assert.equal($('#catsync-start').prop('disabled'), false, '#catsync-start must re-enable after pre-filter failure');
    assert.equal($('#catsync-prefilter-btn').prop('disabled'), false);
    assert.equal($('#catsync-log img').length, 0, 'XSS payload must not create <img> DOM node');
    assert.match($('#catsync-log').text(), /<img src=x onerror=alert\(1\)>/);
});

test('Tool 1 & Tool 4: Granular Diff, Zero Auto-Save, checkbox filtering, and {{श्रेणीहीन}} safety guard', async function () {
    var env = createDomEnv();
    var core = createInjectedCoreStubs();
    var savedPayloads = [];

    var analysisA = {
        title: 'आर्यभट',
        canonicalTitle: 'आर्यभट',
        ns: 0,
        qid: 'Q100',
        status: 'ready',
        existingCategories: [],
        proposedCategories: [
            { title: 'श्रेणी:भारतीय गणितज्ञ', sourceWiki: 'अंग्रेजी', sourceCat: 'Category:Indian mathematicians', selected: true },
            { title: 'श्रेणी:खगोलशास्त्री', sourceWiki: 'जर्मन', sourceCat: 'Kategorie:Astronom', selected: true }
        ],
        missingInHindi: [
            { foreignTitle: 'Category:5th-century astronomers', sourceWiki: 'enwiki', suggestedHiTitle: 'श्रेणी:5वीं सदी के खगोलशास्त्री', suggestedParents: ['श्रेणी:खगोलशास्त्री'] }
        ],
        healthAudit: { issues: [], fixableCount: 0, proposedWikitext: '', appliedFixes: [] },
        maintenanceTemplatesFound: ['श्रेणीहीन'],
        defaultSort: { existing: null, suggested: 'आर्यभट' },
        originalWikitext: '{{श्रेणीहीन}}\nआर्यभट प्राचीन भारत के महान गणितज्ञ थे।',
        proposedWikitext: '',
        warnings: []
    };

    var mockSyncEngine = {
        runBatch: async function (titles, opts, callbacks) {
            await callbacks.onPageAnalyzed(analysisA, 0);
            var sel = await callbacks.confirmSave(analysisA);
            assert.equal(savedPayloads.length, 0, 'Zero Auto-Save: save must not happen before confirmSave resolves');
            if (sel && !sel.skip) {
                savedPayloads.push(sel);
                analysisA.saved = true;
            }
            callbacks.onProgress({ total: 1, done: 1, edited: savedPayloads.length, skipped: savedPayloads.length ? 0 : 1 });
            return { results: [analysisA] };
        }
    };

    controller.initCatSyncApp({
        mw: env.mw,
        jQuery: env.$,
        window: env.win,
        document: env.doc,
        core: core,
        apiClient: { executeBatchPreFilter: async function (t) { return { valid: t, rejected: [] }; } },
        syncEngine: mockSyncEngine
    });

    var $ = env.$;
    $('#catsync-input').val('आर्यभट');
    $('#catsync-auto-prefilter').prop('checked', false);
    $('#catsync-minor').prop('checked', true);
    $('#catsync-remove-uncat').prop('checked', true);

    $('#catsync-start').trigger('click');
    await flushPromises();

    // Review panel must now be open & awaiting explicit confirmation
    assert.equal($('#catsync-review-panel').css('display') !== 'none', true);
    assert.equal(savedPayloads.length, 0);
    assert.equal($('#catsync-review-cats .catsync-cat-checkbox').length, 2);

    // Uncheck both categories -> existingCategories is 0, so Tool 4 must disable #catsync-review-remove-uncat
    $('#catsync-review-deselect-all').trigger('click');
    assert.equal($('#catsync-review-remove-uncat').prop('disabled'), true);

    // Re-check first category only -> Tool 4 becomes enabled again
    var firstCb = $('#catsync-review-cats .catsync-cat-checkbox').first();
    firstCb.prop('checked', true).trigger('change');
    assert.equal($('#catsync-review-remove-uncat').prop('disabled'), false);
    $('#catsync-review-remove-uncat').prop('checked', true).trigger('change');

    // Verify side-by-side diff rendered
    assert.ok($('#catsync-review-diff table.catsync-diff-table tr').length >= 2);
    assert.match($('#catsync-review-summary').text(), /श्रेणी:भारतीय गणितज्ञ/);

    // Explicit Save confirmation
    $('#catsync-review-save').trigger('click');
    await flushPromises();

    assert.equal(savedPayloads.length, 1);
    assert.deepEqual(savedPayloads[0].selectedCategories, ['श्रेणी:भारतीय गणितज्ञ']);
    assert.equal(savedPayloads[0].removeMaintenanceTemplates, true);
    assert.equal(savedPayloads[0].minor, true);

    // Also verify missing category populated Tool 2 list
    assert.match($('#catsync-addcat-list').text(), /Category:5th-century astronomers/);
});

test('Tool 2: AddCategory creates Hindi category and handles partial Wikidata sitelink failure', async function () {
    var env = createDomEnv();
    var core = createInjectedCoreStubs();
    var calls = [];
    var shouldFailSitelink = true;

    var mockApiClient = {
        createCategory: async function (hiTitle, wt, summary) {
            calls.push({ op: 'createCategory', hiTitle: hiTitle, wt: wt, summary: summary });
            return { result: 'Success' };
        },
        addWikidataSitelink: async function (qid, site, hiTitle) {
            calls.push({ op: 'addWikidataSitelink', qid: qid, site: site, hiTitle: hiTitle });
            if (shouldFailSitelink) {
                throw new Error('sitelink-conflict');
            }
            return { success: 1 };
        }
    };

    controller.initCatSyncApp({
        mw: env.mw,
        jQuery: env.$,
        window: env.win,
        document: env.doc,
        core: core,
        apiClient: mockApiClient
    });

    var $ = env.$;
    $('#catsync-addcat-foreign').val('Category:Indian physicists');
    $('#catsync-addcat-parents').val('श्रेणी:भारतीय वैज्ञानिक');
    $('#catsync-addcat-qid').val('Q99999');
    $('#catsync-addcat-suggest-btn').trigger('click');

    assert.match($('#catsync-addcat-hi-title').val(), /^श्रेणी:/);
    assert.match($('#catsync-addcat-wikitext').val(), /\[\[श्रेणी:भारतीय वैज्ञानिक\]\]/);

    $('#catsync-addcat-create-btn').trigger('click');
    await flushPromises();

    assert.equal(calls.length, 2);
    assert.equal(calls[0].op, 'createCategory');
    assert.equal(calls[1].op, 'addWikidataSitelink');
    assert.match($('#catsync-addcat-status').text(), /निर्मित हुई, परंतु Wikidata sitelink जोड़ने में त्रुटि/);
});

test('Tool 3: Category Health & Audit scans page and applies 1-click fix', async function () {
    var env = createDomEnv();
    var editedPayloads = [];
    var core = createInjectedCoreStubs({
        healthAudit: {
            auditPageCategories: function () {
                return {
                    issues: [
                        { type: 'redirect', category: 'श्रेणी:पुरानी', target: 'श्रेणी:नई', message: 'पुनर्निर्देशित श्रेणी', autoFixable: true },
                        { type: 'duplicate', category: 'श्रेणी:भारत', message: 'डुप्लीकेट श्रेणी', autoFixable: true }
                    ],
                    fixableCount: 2,
                    proposedWikitext: 'लेख पाठ\n[[श्रेणी:नई]]\n[[श्रेणी:भारत]]',
                    appliedFixes: ['पुनर्निर्देशन सुधार']
                };
            }
        }
    });

    var mockApiClient = {
        fetchPageFullData: async function (title) {
            return {
                title: title,
                canonicalTitle: title,
                missing: false,
                invalid: false,
                wikitext: 'लेख पाठ\n[[श्रेणी:पुरानी]]\n[[श्रेणी:भारत]]\n[[श्रेणी:भारत]]',
                basetimestamp: '2026-01-01T00:00:00Z',
                starttimestamp: '2026-01-01T00:01:00Z',
                categories: ['श्रेणी:पुरानी', 'श्रेणी:भारत']
            };
        },
        fetchCategoryMetadataBatch: async function () {
            return {
                'श्रेणी:पुरानी': { canonicalTitle: 'श्रेणी:पुरानी', redirectTarget: 'श्रेणी:नई', parents: [] },
                'श्रेणी:भारत': { canonicalTitle: 'श्रेणी:भारत', redirectTarget: null, parents: [] }
            };
        },
        editPage: async function (p) {
            editedPayloads.push(p);
            return { result: 'Success' };
        }
    };

    controller.initCatSyncApp({
        mw: env.mw,
        jQuery: env.$,
        window: env.win,
        document: env.doc,
        core: core,
        apiClient: mockApiClient
    });

    var $ = env.$;
    $('#catsync-health-scan-input').val('परीक्षण लेख');
    $('#catsync-health-scan-btn').trigger('click');
    await flushPromises();

    assert.match($('#catsync-health-list').text(), /\[redirect\]/);
    assert.match($('#catsync-health-list').text(), /\[duplicate\]/);
    assert.equal($('#catsync-health-apply-btn').css('display') !== 'none', true);

    $('#catsync-health-apply-btn').trigger('click');
    await flushPromises();

    assert.equal(editedPayloads.length, 1);
    assert.equal(editedPayloads[0].title, 'परीक्षण लेख');
    assert.equal(editedPayloads[0].text, 'लेख पाठ\n[[श्रेणी:नई]]\n[[श्रेणी:भारत]]');
});

test('Tool 5: Advanced Batch Loader supports uncategorized, subcat depth, petscan, and sparql', async function () {
    var env = createDomEnv();
    var core = createInjectedCoreStubs();
    var loaderRequests = [];

    controller.initCatSyncApp({
        mw: env.mw,
        jQuery: env.$,
        window: env.win,
        document: env.doc,
        core: core,
        batchLoaders: {
            loadFromSource: async function (params) {
                loaderRequests.push(params);
                return { titles: ['पृष्ठ_' + params.sourceType], meta: { totalFetched: 1, sourceType: params.sourceType } };
            }
        }
    });

    var $ = env.$;

    // 1. uncategorized (no input required)
    $('#catsync-source-type').val('uncategorized').trigger('change');
    $('#catsync-fetch-btn').trigger('click');
    await flushPromises();

    // 2. subcat with depth 2
    $('#catsync-source-type').val('subcat').trigger('change');
    assert.equal($('#catsync-depth-wrap').css('display') !== 'none', true);
    $('#catsync-source-input').val('भारत');
    $('#catsync-subcat-depth').val('2');
    $('#catsync-fetch-btn').trigger('click');
    await flushPromises();

    // 3. sparql via advanced textarea
    $('#catsync-source-type').val('sparql').trigger('change');
    assert.equal($('#catsync-advanced-loader-box').css('display') !== 'none', true);
    $('#catsync-advanced-input').val('SELECT ?article WHERE {}');
    $('#catsync-fetch-btn').trigger('click');
    await flushPromises();

    assert.equal(loaderRequests.length, 3);
    assert.equal(loaderRequests[0].sourceType, 'uncategorized');
    assert.equal(loaderRequests[1].sourceType, 'subcat');
    assert.equal(loaderRequests[1].depth, 2);
    assert.equal(loaderRequests[2].sourceType, 'sparql');
    assert.equal(loaderRequests[2].input, 'SELECT ?article WHERE {}');
    assert.equal($('#catsync-input').val(), 'पृष्ठ uncategorized\nपृष्ठ subcat\nपृष्ठ sparql');
});

test('Tool 6 & Tool 7: Session restore, \\n log copy with textarea fallback, Wikitext/CSV/JSON export, and Blacklist wiki sync', async function () {
    var env = createDomEnv();
    var copiedByExec = null;
    env.doc.execCommand = function (cmd) {
        if (cmd === 'copy' && env.doc.activeElement) {
            copiedByExec = env.doc.activeElement.value;
            return true;
        }
        return false;
    };

    var savedWikiIgnore = null;
    var core = createInjectedCoreStubs({
        initialSession: {
            queue: ['पुनर्स्थापित_लेख'],
            rejected: ['अमान्य [अनुपस्थित]'],
            processed: ['पूर्व_परीक्षित'],
            settings: { wikiMode: 'combined', minor: true },
            missingFrequency: { 'Category:Test': 3 }
        }
    });

    var mockApiClient = {
        executeBatchPreFilter: async function (t) { return { valid: t, rejected: [] }; },
        loadUserIgnoreConfig: async function () { return ['श्रेणी:अनदेखा_विकी']; },
        saveUserIgnoreConfig: async function (user, list) {
            savedWikiIgnore = { user: user, list: list };
            return { result: 'Success' };
        }
    };

    var app = controller.initCatSyncApp({
        mw: env.mw,
        jQuery: env.$,
        window: env.win,
        document: env.doc,
        navigator: {
            clipboard: {
                writeText: function () { return Promise.reject(new Error('Clipboard denied')); }
            }
        },
        core: core,
        apiClient: mockApiClient,
        syncEngine: {
            runBatch: async function (titles, opts, cb) {
                cb.onLog('प्रथम पंक्ति', 'info');
                cb.onLog('द्वितीय पंक्ति', 'info');
                return { results: [{ title: titles[0], status: 'ready' }] };
            }
        }
    });

    var $ = env.$;

    // Session restore banner
    assert.equal($('#catsync-session-banner').css('display') !== 'none', true);
    $('#catsync-session-restore').trigger('click');
    assert.equal($('#catsync-input').val(), 'पुनर्स्थापित_लेख');
    assert.equal($('#catsync-minor').prop('checked'), true);
    assert.match($('#catsync-addcat-list').text(), /Category:Test \(3 पृष्ठ\)/);

    // Run batch briefly to populate logs and results
    $('#catsync-auto-prefilter').prop('checked', false);
    $('#catsync-start').trigger('click');
    await flushPromises();

    // Copy log with \n fallback
    $('#catsync-copy-log').trigger('click');
    await flushPromises();
    assert.ok(copiedByExec && copiedByExec.indexOf('\n') !== -1, 'Copied log must preserve newlines via textarea fallback');

    // Exporters
    $('#catsync-export-wikitext').trigger('click');
    assert.match($('#catsync-export-output').val(), /\{\| class="wikitable"/);
    $('#catsync-export-csv').trigger('click');
    assert.match($('#catsync-export-output').val(), /^title,status/m);
    $('#catsync-export-json').trigger('click');
    assert.doesNotThrow(function () { JSON.parse($('#catsync-export-output').val()); });

    // Tool 7: Blacklist UI + on-wiki JSON sync
    $('#catsync-blacklist-add-input').val('श्रेणी:ट्रैकिंग');
    $('#catsync-blacklist-add-btn').trigger('click');
    assert.deepEqual(app.helperPanels.getBlacklist(), ['श्रेणी:ट्रैकिंग']);

    $('#catsync-blacklist-save-wiki').trigger('click');
    await flushPromises();
    assert.deepEqual(savedWikiIgnore, { user: 'विक्रम_प्रताप', list: ['श्रेणी:ट्रैकिंग'] });

    $('#catsync-blacklist-load-wiki').trigger('click');
    await flushPromises();
    assert.deepEqual(app.helperPanels.getBlacklist(), ['श्रेणी:अनदेखा_विकी']);
});

test('Stop button cancels pending review and re-enables mutating controls cleanly', async function () {
    var env = createDomEnv();
    var core = createInjectedCoreStubs();
    var saveCount = 0;

    var analysisStub = {
        title: 'कबीर',
        canonicalTitle: 'कबीर',
        ns: 0,
        qid: 'Q200',
        status: 'ready',
        existingCategories: [],
        proposedCategories: [{ title: 'श्रेणी:संत', sourceWiki: 'अंग्रेजी', sourceCat: 'Category:Saints', selected: true }],
        missingInHindi: [],
        healthAudit: { issues: [], fixableCount: 0, proposedWikitext: '', appliedFixes: [] },
        maintenanceTemplatesFound: [],
        defaultSort: { existing: null, suggested: null },
        originalWikitext: 'कबीर',
        proposedWikitext: '',
        warnings: []
    };

    controller.initCatSyncApp({
        mw: env.mw,
        jQuery: env.$,
        window: env.win,
        document: env.doc,
        core: core,
        apiClient: { executeBatchPreFilter: async function (t) { return { valid: t, rejected: [] }; } },
        syncEngine: {
            runBatch: async function (titles, opts, callbacks) {
                await callbacks.onPageAnalyzed(analysisStub, 0);
                var sel = await callbacks.confirmSave(analysisStub);
                if (sel && !sel.skip) {
                    saveCount++;
                }
                return { results: [analysisStub] };
            }
        }
    });

    var $ = env.$;
    $('#catsync-input').val('कबीर');
    $('#catsync-auto-prefilter').prop('checked', false);
    $('#catsync-start').trigger('click');
    await flushPromises();

    // Mutating controls locked while running, review panel open
    assert.equal($('#catsync-start').prop('disabled'), true);
    assert.equal($('#catsync-clean').prop('disabled'), true);
    assert.equal($('#catsync-review-panel').css('display') !== 'none', true);

    // Click Stop while awaiting user review
    $('#catsync-stop').trigger('click');
    await flushPromises();

    assert.equal(saveCount, 0);
    assert.equal($('#catsync-review-panel').css('display'), 'none');
    assert.equal($('#catsync-start').prop('disabled'), false);
    assert.equal($('#catsync-clean').prop('disabled'), false);
});

test('src/index.js exposes __CatSync and wires mw.loader.using bootstrap cleanly', async function () {
    var env = createDomEnv();
    var usingDeps = null;
    env.mw.loader = {
        using: function (deps, cb) {
            usingDeps = deps;
            cb();
        }
    };

    var prevWindow = global.window;
    var prevDocument = global.document;
    var prevMw = global.mw;
    var prevJQ = global.jQuery;
    try {
        global.window = env.win;
        global.document = env.doc;
        global.mw = env.mw;
        global.jQuery = env.$;

        // Clear module cache for src/index.js so bootstrap runs against test globals
        delete require.cache[require.resolve('../../src/index')];
        var entry = require('../../src/index');

        var waitStart = Date.now();
        while (env.$('#catsync-start').length === 0 && (Date.now() - waitStart) < 1000) {
            await flushPromises();
        }

        assert.ok(entry.core && entry.core.config);
        assert.ok(entry.ui && entry.ui.controller);
        assert.equal(env.win.__CatSync.version, entry.version);
        assert.deepEqual(usingDeps, ['mediawiki.api', 'mediawiki.ForeignApi', 'mediawiki.util']);
        assert.equal(env.$('#catsync-start').length, 1);
    } finally {
        if (prevWindow === undefined) { delete global.window; } else { global.window = prevWindow; }
        if (prevDocument === undefined) { delete global.document; } else { global.document = prevDocument; }
        if (prevMw === undefined) { delete global.mw; } else { global.mw = prevMw; }
        if (prevJQ === undefined) { delete global.jQuery; } else { global.jQuery = prevJQ; }
    }
});
