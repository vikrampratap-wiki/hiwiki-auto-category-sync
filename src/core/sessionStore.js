'use strict';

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

/* @catsync-exports-start */
module.exports = {
    createSessionStore: createSessionStore,
    SESSION_KEY: SESSION_KEY,
    BLACKLIST_KEY: BLACKLIST_KEY
};
/* @catsync-exports-end */
