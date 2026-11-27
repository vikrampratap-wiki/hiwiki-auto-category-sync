'use strict';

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

/* @catsync-exports-start */
module.exports = {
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
/* @catsync-exports-end */
