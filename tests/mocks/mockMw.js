'use strict';

function createMockLocalStorage(opts) {
    var options = opts || {};
    var store = Object.create(null);
    return {
        getItem: function (key) {
            return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
        },
        setItem: function (key, val) {
            if (options.throwOnSet) {
                throw new Error('QuotaExceededError');
            }
            store[key] = String(val);
        },
        removeItem: function (key) {
            delete store[key];
        },
        clear: function () {
            store = Object.create(null);
        },
        get length() {
            return Object.keys(store).length;
        },
        key: function (i) {
            return Object.keys(store)[i] || null;
        },
        _dump: function () {
            return Object.assign({}, store);
        }
    };
}

function escapeHtml(str) {
    return String(str === undefined || str === null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function toArray(val) {
    if (Array.isArray(val)) {
        return val;
    }
    if (typeof val === 'string') {
        return val.split('|').map(function (s) { return s.trim(); }).filter(Boolean);
    }
    return [];
}

function cloneObj(o) {
    return JSON.parse(JSON.stringify(o));
}

function createRealisticHindiFixtures() {
    var hiPages = {
        'भारत': {
            pageid: 101,
            ns: 0,
            title: 'भारत',
            timestamp: '2026-11-20T10:00:00Z',
            wikitext: 'भारत दक्षिण एशिया में स्थित एक देश है।\n\n{{DEFAULTSORT:भारत}}\n[[श्रेणी:भारत]]\n\n{{भारत-आधार}}\n<!-- अंत टिप्पणी -->',
            categories: ['श्रेणी:भारत'],
            qid: 'Q668'
        },
        '1857 का विद्रोह': {
            pageid: 102,
            ns: 0,
            title: '1857 का विद्रोह',
            timestamp: '2026-11-21T08:00:00Z',
            wikitext: '{{श्रेणीहीन}}\n१८५७ का भारतीय विद्रोह एक प्रमुख घटना थी।\n\n{{इतिहास-आधार}}',
            categories: [],
            qid: 'Q191529'
        },
        '2024 ग्रीष्मकालीन पैरालिंपिक': {
            pageid: 103,
            ns: 0,
            title: '2024 ग्रीष्मकालीन पैरालिंपिक',
            timestamp: '2026-11-22T09:30:00Z',
            wikitext: '२०२४ ग्रीष्मकालीन पैरालिंपिक पेरिस में आयोजित हुए।\n\n{{खेल-आधार}}',
            categories: [],
            qid: 'Q55600001'
        },
        'महात्मा गांधी': {
            pageid: 104,
            ns: 0,
            title: 'महात्मा गांधी',
            timestamp: '2026-11-22T12:00:00Z',
            wikitext: 'मोहनदास करमचंद गांधी भारत के राष्ट्रपिता थे।\n\n[[श्रेणी:1948 में निधन]]',
            categories: ['श्रेणी:1948 में निधन'],
            qid: 'Q1001'
        },
        'उद्धव ठाकरे': {
            pageid: 105,
            ns: 0,
            title: 'उद्धव ठाकरे',
            timestamp: '2026-11-22T12:30:00Z',
            wikitext: 'उद्धव ठाकरे महाराष्ट्र के पूर्व मुख्यमंत्री हैं।\n\n[[श्रेणी:महाराष्ट्र के मुख्यमंत्री]]',
            categories: ['श्रेणी:महाराष्ट्र के मुख्यमंत्री'],
            qid: 'Q7877007'
        },
        'साँचा:भारतीय राज्य': {
            pageid: 106,
            ns: 10,
            title: 'साँचा:भारतीय राज्य',
            timestamp: '2026-11-22T13:00:00Z',
            wikitext: '<div>राज्य साँचा</div><noinclude>\n{{प्रलेखन}}\n[[श्रेणी:भारत के साँचे]]\n</noinclude>',
            categories: ['श्रेणी:भारत के साँचे'],
            qid: 'Q999001'
        },
        'प्रतिबंधित लेख': {
            pageid: 107,
            ns: 0,
            title: 'प्रतिबंधित लेख',
            timestamp: '2026-11-22T14:00:00Z',
            wikitext: '{{nobots}}\nयह पृष्ठ बॉट संपादन से सुरक्षित है।',
            categories: [],
            qid: 'Q999002'
        },
        'गंगा (बहुविकल्पी)': {
            pageid: 108,
            ns: 0,
            title: 'गंगा (बहुविकल्पी)',
            timestamp: '2026-11-22T14:10:00Z',
            wikitext: '{{बहुविकल्पी}}\n* [[गंगा नदी]]',
            categories: [],
            disambiguation: true,
            qid: 'Q999003'
        },
        'हिन्दुस्तान': {
            pageid: 109,
            ns: 0,
            title: 'हिन्दुस्तान',
            redirect: true,
            redirectTo: 'भारत',
            timestamp: '2026-11-22T14:20:00Z',
            wikitext: '#REDIRECT [[भारत]]',
            categories: []
        },
        // Categories (ns 14)
        'श्रेणी:भारत': {
            pageid: 201,
            ns: 14,
            title: 'श्रेणी:भारत',
            categories: ['श्रेणी:दक्षिण एशिया के देश'],
            hidden: false
        },
        'श्रेणी:भारत का इतिहास': {
            pageid: 202,
            ns: 14,
            title: 'श्रेणी:भारत का इतिहास',
            categories: ['श्रेणी:भारत'],
            hidden: false
        },
        'श्रेणी:1857 का भारतीय विद्रोह': {
            pageid: 203,
            ns: 14,
            title: 'श्रेणी:1857 का भारतीय विद्रोह',
            categories: ['श्रेणी:भारत का इतिहास'],
            hidden: false
        },
        'श्रेणी:भारत के राजनीतिज्ञ': {
            pageid: 204,
            ns: 14,
            title: 'श्रेणी:भारत के राजनीतिज्ञ',
            categories: ['श्रेणी:भारत के लोग'],
            hidden: false
        },
        'श्रेणी:महाराष्ट्र के मुख्यमंत्री': {
            pageid: 205,
            ns: 14,
            title: 'श्रेणी:महाराष्ट्र के मुख्यमंत्री',
            categories: ['श्रेणी:भारत के राजनीतिज्ञ'],
            hidden: false
        },
        'श्रेणी:जीवित लोग': {
            pageid: 206,
            ns: 14,
            title: 'श्रेणी:जीवित लोग',
            categories: [],
            hidden: false
        },
        'श्रेणी:1948 में निधन': {
            pageid: 207,
            ns: 14,
            title: 'श्रेणी:1948 में निधन',
            categories: [],
            hidden: false
        },
        'श्रेणी:छिपी रखरखाव श्रेणी': {
            pageid: 208,
            ns: 14,
            title: 'श्रेणी:छिपी रखरखाव श्रेणी',
            categories: [],
            hidden: true
        },
        'श्रेणी:हिन्दुस्तान का इतिहास': {
            pageid: 209,
            ns: 14,
            title: 'श्रेणी:हिन्दुस्तान का इतिहास',
            redirect: true,
            redirectTo: 'श्रेणी:भारत का इतिहास',
            wikitext: '#REDIRECT [[श्रेणी:भारत का इतिहास]]',
            categories: []
        },
        'श्रेणी:सॉफ्ट रीडायरेक्ट': {
            pageid: 210,
            ns: 14,
            title: 'श्रेणी:सॉफ्ट रीडायरेक्ट',
            wikitext: '{{श्रेणी पुनर्निर्देशन|भारत का इतिहास}}',
            categories: []
        },
        'श्रेणी:पेरिस में 2024': {
            pageid: 211,
            ns: 14,
            title: 'श्रेणी:पेरिस में 2024',
            categories: [],
            hidden: false
        },
        'श्रेणी:CS1 errors: dates': {
            pageid: 212,
            ns: 14,
            title: 'श्रेणी:CS1 errors: dates',
            categories: [],
            hidden: false
        },
        'श्रेणी:भारत के साँचे': {
            pageid: 213,
            ns: 14,
            title: 'श्रेणी:भारत के साँचे',
            categories: [],
            hidden: false
        },
        'श्रेणी:दक्षिण एशिया के साँचे': {
            pageid: 214,
            ns: 14,
            title: 'श्रेणी:दक्षिण एशिया के साँचे',
            categories: [],
            hidden: false
        }
    };

    var foreignPages = {
        enwiki: {
            'India': {
                title: 'India',
                categories: ['Category:India', 'Category:Mainpage Trap', 'Category:CS1 errors: dates', 'Category:History of India']
            },
            'Indian Rebellion of 1857': {
                title: 'Indian Rebellion of 1857',
                categories: ['Category:Indian Rebellion of 1857', 'Category:Unmapped 1857 Cat']
            },
            '2024 Summer Paralympics': {
                title: '2024 Summer Paralympics',
                categories: ['Category:2024 in Paris', 'Category:2024 Summer Paralympics']
            },
            'Mahatma Gandhi': {
                title: 'Mahatma Gandhi',
                categories: ['Category:Living people', 'Category:Indian independence activists']
            },
            'Uddhav Thackeray': {
                title: 'Uddhav Thackeray',
                categories: ['Category:Indian politicians']
            },
            'Template:States of India': {
                title: 'Template:States of India',
                categories: ['Category:South Asia templates']
            }
        },
        dewiki: {
            'Indien': {
                title: 'Indien',
                categories: ['Kategorie:Geschichte Indiens']
            },
            'Uddhav Thackeray': {
                title: 'Uddhav Thackeray',
                categories: ['Kategorie:Indien']
            }
        },
        bnwiki: {
            'ভারত': {
                title: 'ভারত',
                categories: ['বিষয়শ্রেণী:ভারতের ইতিহাস']
            }
        }
    };

    var wikidataEntities = {
        'Q668': {
            id: 'Q668',
            sitelinks: {
                hiwiki: { title: 'भारत' },
                enwiki: { title: 'India' },
                dewiki: { title: 'Indien' },
                bnwiki: { title: 'ভারত' }
            }
        },
        'Q191529': {
            id: 'Q191529',
            sitelinks: {
                hiwiki: { title: '1857 का विद्रोह' },
                enwiki: { title: 'Indian Rebellion of 1857' }
            }
        },
        'Q55600001': {
            id: 'Q55600001',
            sitelinks: {
                hiwiki: { title: '2024 ग्रीष्मकालीन पैरालिंपिक' },
                enwiki: { title: '2024 Summer Paralympics' }
            }
        },
        'Q1001': {
            id: 'Q1001',
            sitelinks: {
                hiwiki: { title: 'महात्मा गांधी' },
                enwiki: { title: 'Mahatma Gandhi' }
            }
        },
        'Q7877007': {
            id: 'Q7877007',
            sitelinks: {
                hiwiki: { title: 'उद्धव ठाकरे' },
                enwiki: { title: 'Uddhav Thackeray' },
                dewiki: { title: 'Uddhav Thackeray' }
            }
        },
        'Q999001': {
            id: 'Q999001',
            sitelinks: {
                hiwiki: { title: 'साँचा:भारतीय राज्य' },
                enwiki: { title: 'Template:States of India' }
            }
        },
        'Q999002': {
            id: 'Q999002',
            sitelinks: {
                hiwiki: { title: 'प्रतिबंधित लेख' },
                enwiki: { title: 'Protected article' }
            }
        },
        // Category entities
        'Q7000001': {
            id: 'Q7000001',
            sitelinks: {
                enwiki: { title: 'Category:India' },
                dewiki: { title: 'Kategorie:Indien' },
                hiwiki: { title: 'श्रेणी:भारत' }
            }
        },
        'Q7000002': {
            id: 'Q7000002',
            sitelinks: {
                enwiki: { title: 'Category:History of India' },
                dewiki: { title: 'Kategorie:Geschichte Indiens' },
                bnwiki: { title: 'বিষয়শ্রেণী:ভারতের ইতিহাস' },
                hiwiki: { title: 'श्रेणी:भारत का इतिहास' }
            }
        },
        'Q7000003': {
            id: 'Q7000003',
            sitelinks: {
                enwiki: { title: 'Category:Mainpage Trap' },
                // Deliberate non-ns14 trap sitelink!
                hiwiki: { title: 'भारत' }
            }
        },
        'Q7000004': {
            id: 'Q7000004',
            sitelinks: {
                enwiki: { title: 'Category:CS1 errors: dates' },
                hiwiki: { title: 'श्रेणी:CS1 errors: dates' }
            }
        },
        'Q7000005': {
            id: 'Q7000005',
            sitelinks: {
                enwiki: { title: 'Category:Indian Rebellion of 1857' },
                hiwiki: { title: 'श्रेणी:1857 का भारतीय विद्रोह' }
            }
        },
        'Q7000006': {
            id: 'Q7000006',
            sitelinks: {
                enwiki: { title: 'Category:2024 in Paris' },
                hiwiki: { title: 'श्रेणी:पेरिस में 2024' }
            }
        },
        'Q7000007': {
            id: 'Q7000007',
            sitelinks: {
                enwiki: { title: 'Category:Living people' },
                hiwiki: { title: 'श्रेणी:जीवित लोग' }
            }
        },
        'Q7000008': {
            id: 'Q7000008',
            sitelinks: {
                enwiki: { title: 'Category:Indian politicians' },
                hiwiki: { title: 'श्रेणी:भारत के राजनीतिज्ञ' }
            }
        },
        'Q7000009': {
            id: 'Q7000009',
            sitelinks: {
                enwiki: { title: 'Category:South Asia templates' },
                hiwiki: { title: 'श्रेणी:दक्षिण एशिया के साँचे' }
            }
        },
        'Q7000010': {
            id: 'Q7000010',
            sitelinks: {
                enwiki: { title: 'Category:2024 Summer Paralympics' }
            }
        }
    };

    return {
        hiPages: hiPages,
        foreignPages: foreignPages,
        wikidataEntities: wikidataEntities
    };
}

function createMockMw(customFixtures) {
    var fixtures = customFixtures || createRealisticHindiFixtures();
    var hiPages = cloneObj(fixtures.hiPages || {});
    var foreignPages = cloneObj(fixtures.foreignPages || {});
    var wdEntities = cloneObj(fixtures.wikidataEntities || {});
    var wdRedirects = cloneObj(fixtures.wikidataRedirects || {});
    var lists = cloneObj(fixtures.lists || {});
    var transientErrors = Array.isArray(fixtures.transientErrors) ? fixtures.transientErrors.slice() : [];
    var curTimestamp = fixtures.curtimestamp || '2026-11-27T15:00:00Z';
    var pageSize = fixtures.categoryPageSize || 50;

    var configMap = Object.assign({
        wgUserName: 'विक्रम_प्रताप',
        wgNamespaceNumber: 0,
        wgPageName: 'भारत',
        wgTitle: 'BlankPage/CatSync',
        wgCanonicalSpecialPageName: 'Blankpage'
    }, fixtures.configValues || {});

    var notifications = [];
    var portlets = [];
    var callLog = [];

    function maybeShiftTransientError(siteTag, params) {
        if (transientErrors.length === 0) {
            return null;
        }
        var next = transientErrors[0];
        if (!next.site || next.site === siteTag) {
            if (!next.action || next.action === params.action) {
                return transientErrors.shift();
            }
        }
        return null;
    }

    function filterSitelinks(sitelinks, sitefilter) {
        if (!sitelinks || !sitefilter) {
            return sitelinks || {};
        }
        var allowed = toArray(sitefilter);
        var out = {};
        for (var i = 0; i < allowed.length; i++) {
            if (sitelinks[allowed[i]]) {
                out[allowed[i]] = sitelinks[allowed[i]];
            }
        }
        return out;
    }

    function validateAndRecordCall(wiki, method, params, ajaxOpts) {
        if (ajaxOpts && ajaxOpts.headers) {
            var hKeys = Object.keys(ajaxOpts.headers);
            for (var hi = 0; hi < hKeys.length; hi++) {
                var hVal = String(ajaxOpts.headers[hKeys[hi]] || '');
                if (/[^\x00-\xFF]/.test(hVal)) {
                    throw new TypeError("Failed to execute 'setRequestHeader' on 'XMLHttpRequest': String contains non ISO-8859-1 code point.");
                }
            }
        }
        callLog.push({ wiki: wiki, method: method, params: cloneObj(params), ajaxOpts: ajaxOpts || null });
    }

    function handleHiGet(params, ajaxOpts) {
        validateAndRecordCall('hiwiki', 'get', params, ajaxOpts);

        var errSpec = maybeShiftTransientError('hiwiki', params);
        if (errSpec) {
            var err = new Error(errSpec.message || errSpec.code || 'Transient error');
            err.code = errSpec.code || 'http';
            err.status = errSpec.status || 0;
            if (errSpec.retryAfter) {
                err.retryAfter = errSpec.retryAfter;
            }
            return Promise.reject(err);
        }

        if (params.action !== 'query') {
            return Promise.resolve({ query: {} });
        }

        // List queries
        if (params.list) {
            var listKey = params.list;
            var sourceRows = [];
            if (listKey === 'categorymembers') {
                sourceRows = (lists.categorymembers && lists.categorymembers[params.cmtitle]) || [];
                if (params.cmnamespace !== undefined && params.cmnamespace !== 'all') {
                    var cmNs = String(params.cmnamespace);
                    sourceRows = sourceRows.filter(function (r) { return String(r.ns) === cmNs; });
                }
            } else if (listKey === 'embeddedin') {
                sourceRows = (lists.embeddedin && lists.embeddedin[params.eititle]) || [];
                if (params.einamespace !== undefined && params.einamespace !== 'all') {
                    var eiNs = String(params.einamespace);
                    sourceRows = sourceRows.filter(function (r) { return String(r.ns) === eiNs; });
                }
            } else if (listKey === 'backlinks') {
                sourceRows = (lists.backlinks && lists.backlinks[params.bltitle]) || [];
                if (params.blnamespace !== undefined && params.blnamespace !== 'all') {
                    var blNs = String(params.blnamespace);
                    sourceRows = sourceRows.filter(function (r) { return String(r.ns) === blNs; });
                }
            } else if (listKey === 'usercontribs') {
                sourceRows = (lists.usercontribs && lists.usercontribs[params.ucuser]) || [];
                if (params.ucnamespace !== undefined && params.ucnamespace !== 'all') {
                    var ucNs = String(params.ucnamespace);
                    sourceRows = sourceRows.filter(function (r) { return String(r.ns) === ucNs; });
                }
            } else if (listKey === 'allpages') {
                sourceRows = lists.allpages || [];
                if (params.apprefix) {
                    sourceRows = sourceRows.filter(function (r) {
                        return r.title && r.title.indexOf(params.apprefix) === 0;
                    });
                }
            } else if (listKey === 'querypage') {
                sourceRows = lists.querypage || [];
            }

            var listBatchSize = fixtures.listPageSize || 2;
            var offset = params._offset ? parseInt(params._offset, 10) : 0;
            var slice = sourceRows.slice(offset, offset + listBatchSize);
            var res = { query: {} };
            if (listKey === 'querypage') {
                res.query.querypage = { results: slice };
            } else {
                res.query[listKey] = slice;
            }
            if (offset + listBatchSize < sourceRows.length) {
                res.continue = { _offset: String(offset + listBatchSize), continue: '-||' };
            }
            return Promise.resolve(res);
        }

        // Titles queries
        var reqTitles = toArray(params.titles);
        var pages = {};
        var redirectsOut = [];
        var normalizedOut = [];
        var nextContinue = null;

        for (var i = 0; i < reqTitles.length; i++) {
            var rawT = reqTitles[i];
            var lookupT = rawT.replace(/_/g, ' ').trim();
            if (lookupT !== rawT) {
                normalizedOut.push({ from: rawT, to: lookupT });
            }

            // Check invalid title marker
            if (/[<>\[\]|{}]/.test(lookupT)) {
                pages['-' + (i + 1)] = { title: lookupT, invalid: '' };
                continue;
            }

            var pg = hiPages[lookupT];
            if (pg && pg.redirect && params.redirects) {
                var target = pg.redirectTo;
                redirectsOut.push({ from: lookupT, to: target });
                pg = hiPages[target];
                lookupT = target;
            }

            if (!pg) {
                var guessNs = /^(?:श्रेणी|Category):/i.test(lookupT) ? 14 : (/^(?:साँचा|Template):/i.test(lookupT) ? 10 : 0);
                pages['-' + (i + 100)] = { ns: guessNs, title: lookupT, missing: '' };
                continue;
            }

            var allCats = pg.categories || [];
            var catOffset = params.clcontinue ? parseInt(params.clcontinue, 10) : 0;
            var catSlice = allCats.slice(catOffset, catOffset + pageSize);
            if (catOffset + pageSize < allCats.length) {
                nextContinue = { clcontinue: String(catOffset + pageSize), continue: '-||' };
            }

            var pageObj = {
                pageid: pg.pageid || (1000 + i),
                ns: pg.ns !== undefined ? pg.ns : 0,
                title: pg.title,
                categories: catSlice.map(function (c) { return { ns: 14, title: c }; }),
                pageprops: {}
            };

            if (pg.qid) {
                pageObj.pageprops.wikibase_item = pg.qid;
            }
            if (pg.disambiguation) {
                pageObj.pageprops.disambiguation = '';
            }
            if (pg.hidden) {
                pageObj.pageprops.hiddencat = '';
                pageObj.categoryinfo = { hidden: '' };
            } else if (pg.ns === 14) {
                pageObj.categoryinfo = { size: 1, pages: 1, files: 0, subcats: 0 };
            }
            if (pg.redirect) {
                pageObj.redirect = '';
            }
            if (pg.wikitext !== undefined && params.prop && params.prop.indexOf('revisions') !== -1) {
                pageObj.revisions = [{
                    timestamp: pg.timestamp || curTimestamp,
                    slots: { main: { '*': pg.wikitext } }
                }];
            }

            pages[String(pageObj.pageid)] = pageObj;
        }

        var response = {
            curtimestamp: curTimestamp,
            query: { pages: pages }
        };
        if (normalizedOut.length > 0) {
            response.query.normalized = normalizedOut;
        }
        if (redirectsOut.length > 0) {
            response.query.redirects = redirectsOut;
        }
        if (nextContinue) {
            response.continue = nextContinue;
        }
        return Promise.resolve(response);
    }

    function handleHiPost(params, ajaxOpts) {
        validateAndRecordCall('hiwiki', 'postWithEditToken', params, ajaxOpts);

        var errSpec = maybeShiftTransientError('hiwiki', params);
        if (errSpec) {
            var err = new Error(errSpec.message || errSpec.code || 'Transient error');
            err.code = errSpec.code || 'http';
            err.status = errSpec.status || 0;
            return Promise.reject(err);
        }

        if (params.action === 'edit') {
            var title = String(params.title || '').replace(/_/g, ' ').trim();
            var existing = hiPages[title];

            if (params.createonly && existing) {
                var existsErr = new Error('articleexists: Page already exists');
                existsErr.code = 'articleexists';
                return Promise.reject(existsErr);
            }

            if (existing && params.basetimestamp && existing.timestamp && params.basetimestamp !== existing.timestamp) {
                var ecErr = new Error('editconflict: Edit conflict detected');
                ecErr.code = 'editconflict';
                return Promise.reject(ecErr);
            }

            var newRev = Math.floor(Math.random() * 100000) + 7000000;
            var ns = /^(?:श्रेणी|Category):/i.test(title) ? 14 : (/^(?:साँचा|Template):/i.test(title) ? 10 : 0);
            hiPages[title] = Object.assign(existing || { pageid: newRev, ns: ns, title: title }, {
                wikitext: params.text,
                timestamp: '2026-11-27T16:00:00Z'
            });

            return Promise.resolve({
                edit: {
                    result: 'Success',
                    pageid: hiPages[title].pageid,
                    title: title,
                    newrevid: newRev
                }
            });
        }

        return Promise.resolve({ result: 'Success' });
    }

    function handleWdGet(params, ajaxOpts) {
        validateAndRecordCall('wikidatawiki', 'get', params, ajaxOpts);

        var errSpec = maybeShiftTransientError('wikidatawiki', params);
        if (errSpec) {
            var err = new Error(errSpec.message || errSpec.code || 'Transient error');
            err.code = errSpec.code || 'http';
            err.status = errSpec.status || 0;
            return Promise.reject(err);
        }

        var entitiesOut = {};
        var redirectsOut = {};

        if (params.ids) {
            var reqIds = toArray(params.ids);
            for (var i = 0; i < reqIds.length; i++) {
                var qid = reqIds[i];
                var targetQid = qid;
                if (wdRedirects[qid]) {
                    targetQid = wdRedirects[qid];
                    redirectsOut[qid] = { from: qid, to: targetQid };
                }
                var ent = wdEntities[targetQid];
                if (ent) {
                    var copy = cloneObj(ent);
                    copy.sitelinks = filterSitelinks(copy.sitelinks, params.sitefilter);
                    if (targetQid !== qid) {
                        copy.redirects = { from: qid, to: targetQid };
                    }
                    entitiesOut[targetQid] = copy;
                } else {
                    entitiesOut[qid] = { id: qid, missing: '' };
                }
            }
        } else if (params.sites && params.titles) {
            var site = params.sites;
            var reqTitles = toArray(params.titles);
            var allKeys = Object.keys(wdEntities);
            for (var t = 0; t < reqTitles.length; t++) {
                var searchTitle = reqTitles[t].replace(/_/g, ' ').trim();
                var foundEnt = null;
                for (var k = 0; k < allKeys.length; k++) {
                    var candidate = wdEntities[allKeys[k]];
                    if (
                        candidate &&
                        candidate.sitelinks &&
                        candidate.sitelinks[site] &&
                        candidate.sitelinks[site].title.replace(/_/g, ' ').trim() === searchTitle
                    ) {
                        foundEnt = cloneObj(candidate);
                        foundEnt.sitelinks = filterSitelinks(foundEnt.sitelinks, params.sitefilter);
                        entitiesOut[foundEnt.id] = foundEnt;
                        break;
                    }
                }
                if (!foundEnt) {
                    entitiesOut['-' + (t + 1)] = { site: site, title: searchTitle, missing: '' };
                }
            }
        }

        var resp = { entities: entitiesOut, success: 1 };
        if (Object.keys(redirectsOut).length > 0) {
            resp.redirects = redirectsOut;
        }
        return Promise.resolve(resp);
    }

    function handleWdPost(params, ajaxOpts) {
        validateAndRecordCall('wikidatawiki', 'postWithEditToken', params, ajaxOpts);

        if (params.action === 'wbsetsitelink') {
            var ent = wdEntities[params.id];
            if (!ent) {
                var noEnt = new Error('no-such-entity');
                noEnt.code = 'no-such-entity';
                return Promise.reject(noEnt);
            }
            ent.sitelinks = ent.sitelinks || {};
            ent.sitelinks[params.linksite] = { site: params.linksite, title: params.linktitle };
            return Promise.resolve({
                entity: cloneObj(ent),
                success: 1
            });
        }
        return Promise.resolve({ success: 1 });
    }

    function makeForeignApiInstance(url) {
        var site = 'enwiki';
        if (url.indexOf('wikidata.org') !== -1) {
            return {
                get: handleWdGet,
                postWithEditToken: handleWdPost,
                postWithToken: function (_t, p, a) { return handleWdPost(p, a); }
            };
        }
        var match = String(url).match(/https?:\/\/([a-z-]+)\.wikipedia\.org/i);
        if (match) {
            site = match[1].toLowerCase() + 'wiki';
        }

        return {
            get: function (params, ajaxOpts) {
                validateAndRecordCall(site, 'get', params, ajaxOpts);

                var errSpec = maybeShiftTransientError(site, params);
                if (errSpec) {
                    var err = new Error(errSpec.message || errSpec.code || 'Transient error');
                    err.code = errSpec.code || 'http';
                    err.status = errSpec.status || 0;
                    return Promise.reject(err);
                }

                var reqTitles = toArray(params.titles);
                var sitePages = foreignPages[site] || {};
                var pages = {};
                var nextCont = null;

                for (var i = 0; i < reqTitles.length; i++) {
                    var t = reqTitles[i];
                    var pg = sitePages[t];
                    if (!pg) {
                        pages['-' + (i + 1)] = { ns: 0, title: t, missing: '' };
                        continue;
                    }
                    var allCats = pg.categories || [];
                    var offset = params.clcontinue ? parseInt(params.clcontinue, 10) : 0;
                    var slice = allCats.slice(offset, offset + pageSize);
                    if (offset + pageSize < allCats.length) {
                        nextCont = { clcontinue: String(offset + pageSize), continue: '-||' };
                    }
                    pages[String(5000 + i)] = {
                        pageid: 5000 + i,
                        ns: 0,
                        title: pg.title,
                        categories: slice.map(function (c) { return { ns: 14, title: c }; })
                    };
                }

                var out = { query: { pages: pages } };
                if (nextCont) {
                    out.continue = nextCont;
                }
                return Promise.resolve(out);
            }
        };
    }

    function MockApi() {
        return {
            get: handleHiGet,
            postWithEditToken: handleHiPost,
            postWithToken: function (_t, p, a) { return handleHiPost(p, a); }
        };
    }

    function MockForeignApi(url) {
        return makeForeignApiInstance(url);
    }

    var mw = {
        Api: MockApi,
        ForeignApi: MockForeignApi,
        config: {
            get: function (key) {
                return Object.prototype.hasOwnProperty.call(configMap, key) ? configMap[key] : null;
            },
            set: function (key, val) {
                configMap[key] = val;
            }
        },
        util: {
            getUrl: function (pageName, params) {
                var url = '/wiki/' + encodeURIComponent(String(pageName || '').split(' ').join('_'));
                if (params && typeof params === 'object') {
                    var qs = Object.keys(params).map(function (k) {
                        return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
                    }).join('&');
                    if (qs) {
                        url += '?' + qs;
                    }
                }
                return url;
            },
            getParamValue: function (key) {
                return (fixtures.urlParams && fixtures.urlParams[key]) || null;
            },
            addPortletLink: function (portlet, href, text, id, tooltip) {
                portlets.push({ portlet: portlet, href: href, text: text, id: id, tooltip: tooltip });
                return { id: id, href: href, text: text };
            }
        },
        html: {
            escape: escapeHtml
        },
        notify: function (msg, opts) {
            notifications.push({ msg: msg, opts: opts || {} });
        },
        loader: {
            using: function (_deps, cb) {
                if (typeof cb === 'function') {
                    cb();
                }
                return Promise.resolve();
            }
        }
    };

    return {
        mw: mw,
        hiApi: new MockApi(),
        wdApi: makeForeignApiInstance('https://www.wikidata.org/w/api.php'),
        getForeignApi: function (wikiOrHost) {
            var host = typeof wikiOrHost === 'string' ? wikiOrHost : wikiOrHost.host;
            return makeForeignApiInstance(host + '/w/api.php');
        },
        callLog: callLog,
        notifications: notifications,
        portlets: portlets,
        hiPages: hiPages,
        wdEntities: wdEntities,
        foreignPages: foreignPages
    };
}

module.exports = {
    createMockLocalStorage: createMockLocalStorage,
    createRealisticHindiFixtures: createRealisticHindiFixtures,
    createMockMw: createMockMw
};
