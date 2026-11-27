'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');
var vm = require('node:vm');
var { JSDOM } = require('jsdom');
var createJQuery = require('jquery');

var ROOT_DIR = path.resolve(__dirname, '../..');
var DIST_PATH = path.join(ROOT_DIR, 'dist', 'AutoCategorySync.js');
var bundler = require('../../build');

test('build.js builds dist/AutoCategorySync.js cleanly with <nowiki> guards and zero CommonJS leaks', function () {
    var result = bundler.buildBundle({ rootDir: ROOT_DIR, outFile: DIST_PATH });
    assert.equal(result.moduleCount, 14);
    assert.ok(result.bytes > 50000);
    assert.ok(fs.existsSync(DIST_PATH));

    var code = fs.readFileSync(DIST_PATH, 'utf8');
    assert.ok(code.startsWith('// <nowiki>\n'), 'Bundle must start with // <nowiki>');
    assert.ok(code.trimEnd().endsWith('// </nowiki>'), 'Bundle must end with // </nowiki>');
    assert.equal(/\brequire\s*\(/.test(code), false, 'Bundle must contain zero leaked require() calls');
    assert.equal(/\bmodule\.exports\b/.test(code), false, 'Bundle must contain zero leaked module.exports');

    // Valid JavaScript syntax check via vm.Script (equivalent to node -c)
    assert.doesNotThrow(function () {
        new vm.Script(code, { filename: 'dist/AutoCategorySync.js' });
    });
});

test('dist/AutoCategorySync.js executes in JSDOM and mounts Special:BlankPage/CatSync with all 7 helpers', async function () {
    var code = fs.readFileSync(DIST_PATH, 'utf8');
    var dom = new JSDOM(
        '<!doctype html><html><head></head><body>' +
        '<h1 id="firstHeading"></h1>' +
        '<div id="mw-content-text"></div>' +
        '<div id="p-tb"><ul></ul></div>' +
        '</body></html>',
        {
            url: 'https://hi.wikipedia.org/wiki/Special:BlankPage/CatSync',
            runScripts: 'outside-only'
        }
    );

    try {
        var win = dom.window;
        var $ = createJQuery(win);
        win.jQuery = $;
        win.$ = $;

        var portlets = [];
        win.mw = {
            config: {
                get: function (key) {
                    var map = {
                        wgCanonicalSpecialPageName: 'Blankpage',
                        wgTitle: 'BlankPage/CatSync',
                        wgNamespaceNumber: -1,
                        wgPageName: 'Special:BlankPage/CatSync',
                        wgUserName: 'विक्रम_प्रताप'
                    };
                    return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
                }
            },
            util: {
                getUrl: function (p) { return '/wiki/' + encodeURIComponent(String(p || '').replace(/ /g, '_')); },
                getParamValue: function () { return null; },
                addPortletLink: function (portlet, href, text, id) {
                    portlets.push({ portlet: portlet, href: href, text: text, id: id });
                    return null;
                }
            },
            html: {
                escape: function (s) { return String(s); }
            },
            notify: function () {},
            Api: function () {
                return {
                    get: function () { return Promise.resolve({ query: { pages: {} } }); },
                    postWithEditToken: function () { return Promise.resolve({ edit: { result: 'Success' } }); }
                };
            },
            ForeignApi: function () {
                return {
                    get: function () { return Promise.resolve({ query: { pages: {} }, entities: {} }); },
                    postWithEditToken: function () { return Promise.resolve({ success: 1 }); }
                };
            },
            loader: {
                using: function (_deps, cb) {
                    cb();
                    return Promise.resolve();
                }
            }
        };

        var ctx = dom.getInternalVMContext();
        new vm.Script(code, { filename: 'dist/AutoCategorySync.js' }).runInContext(ctx);

        var startWait = Date.now();
        while ($('#catsync-start').length === 0 && (Date.now() - startWait) < 1000) {
            await new Promise(function (r) { setTimeout(r, 15); });
        }

        assert.ok(win.__CatSync, 'window.__CatSync must be exposed');
        assert.equal(win.__CatSync.version, '6.0.0');
        assert.ok(portlets.some(function (p) { return p.id === 't-catsync'; }));
        assert.equal($('#catsync-start').length, 1);
        assert.equal($('#catsync-review-panel').length, 1);
        assert.equal($('#catsync-addcat-panel').length, 1);
        assert.equal($('#catsync-health-panel').length, 1);
        assert.equal($('#catsync-remove-uncat').length, 1);
        assert.equal($('#catsync-subcat-depth').length, 1);
        assert.equal($('#catsync-session-banner').length, 1);
        assert.equal($('#catsync-blacklist-panel').length, 1);
    } finally {
        dom.window.close();
    }
});
