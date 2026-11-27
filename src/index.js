'use strict';

/* @catsync-imports-start */
var config = require('./core/config');
var wikitext = require('./core/wikitext');
var categoryFilter = require('./core/categoryFilter');
var healthAudit = require('./core/healthAudit');
var apiClient = require('./core/apiClient');
var batchLoaders = require('./core/batchLoaders');
var sessionStore = require('./core/sessionStore');
var exporters = require('./core/exporters');
var syncEngine = require('./core/syncEngine');
var templates = require('./ui/templates');
var diffPanel = require('./ui/diffPanel');
var helperPanels = require('./ui/helperPanels');
var controller = require('./ui/controller');
/* @catsync-imports-end */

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

/* @catsync-exports-start */
module.exports = {
    version: config.SCRIPT_VERSION,
    core: coreModules,
    ui: uiModules,
    initCatSyncApp: initCatSyncApp
};
/* @catsync-exports-end */
