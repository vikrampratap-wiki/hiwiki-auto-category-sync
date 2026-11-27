'use strict';

/* @catsync-imports-start */
/* @catsync-imports-end */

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

/* @catsync-exports-start */
module.exports = {
    DEFAULT_PRIMARY_WIKIS: DEFAULT_PRIMARY_WIKIS,
    DEFAULT_EXTENDED_WIKIS: DEFAULT_EXTENDED_WIKIS,
    getSourceMetaMap: getSourceMetaMap,
    buildResponsiveCss: buildResponsiveCss,
    buildMainHtml: buildMainHtml
};
/* @catsync-exports-end */
