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
        '.catsync-container { background:#fff; border:1px solid #a2a9b1; padding:18px; border-radius:4px; max-width:1080px; font-family:sans-serif; box-sizing:border-box; color:#202122; }',
        '.catsync-container *, .catsync-container *::before, .catsync-container *::after { box-sizing:border-box; }',
        '.catsync-section { background:#f8f9fa; border:1px solid #c8ccd1; padding:14px; border-radius:4px; margin-bottom:14px; }',
        '.catsync-section-title { font-weight:bold; font-size:14px; margin-bottom:10px; color:#202122; border-bottom:1px solid #eaecf0; padding-bottom:6px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; }',
        '.catsync-flex-row { display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end; }',
        '.catsync-flex-between { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; }',
        '.catsync-field { flex:1 1 180px; min-width:0; }',
        '.catsync-field-sm { flex:0 1 140px; min-width:110px; }',
        '.catsync-col-2a { flex:1.5 1 280px; min-width:0; }',
        '.catsync-col-2b { flex:1 1 240px; min-width:0; }',
        '.catsync-label { display:block; font-size:12px; font-weight:bold; color:#54595d; margin-bottom:4px; }',
        '.catsync-input, .catsync-select, .catsync-textarea { width:100%; padding:6px 8px; border:1px solid #a2a9b1; border-radius:3px; background:#fff; font-size:13px; }',
        '.catsync-textarea-mono { font-family:monospace; font-size:13px; padding:10px; }',
        '.catsync-wiki-grid { display:flex; flex-wrap:wrap; gap:8px 14px; padding:8px 10px; background:#fff; border:1px solid #c8ccd1; border-radius:3px; margin-top:6px; }',
        '.catsync-wiki-item { font-size:12px; cursor:pointer; display:inline-flex; align-items:center; gap:4px; }',
        '.catsync-btn-row { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }',
        '.catsync-banner { background:#eaf3ff; border:1px solid #3366cc; padding:10px 14px; border-radius:4px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; }',
        '.catsync-review-panel { background:#fffdf5; border:2px solid #ac6600; padding:14px; border-radius:4px; margin-top:14px; margin-bottom:14px; }',
        '.catsync-diff-scroll { overflow-x:auto; max-height:320px; overflow-y:auto; border:1px solid #c8ccd1; background:#fff; border-radius:3px; }',
        '.catsync-diff-table { width:100%; border-collapse:collapse; font-family:monospace; font-size:12px; table-layout:fixed; }',
        '.catsync-diff-table th, .catsync-diff-table td { border:1px solid #eaecf0; padding:4px 6px; vertical-align:top; word-break:break-word; white-space:pre-wrap; }',
        '.catsync-diff-add { background:#e6ffed; color:#0b5d2e; }',
        '.catsync-diff-rem { background:#ffeef0; color:#a4000f; }',
        '.catsync-diff-eq { background:#fff; color:#54595d; }',
        '.catsync-badge { display:inline-block; padding:1px 6px; border-radius:10px; font-size:11px; background:#eaf3ff; color:#2a4b8d; border:1px solid #a3c1f7; margin-left:6px; }',
        '.catsync-chip { display:inline-flex; align-items:center; gap:6px; background:#eaecf0; border:1px solid #c8ccd1; border-radius:12px; padding:2px 8px; font-size:12px; margin:2px; }',
        '.catsync-helper-grid { display:flex; flex-wrap:wrap; gap:12px; margin-top:14px; }',
        '.catsync-helper-card { flex:1 1 320px; min-width:0; background:#f8f9fa; border:1px solid #c8ccd1; border-radius:4px; padding:12px; }',
        '.catsync-tabs { display:flex; gap:6px; border-bottom:2px solid #a2a9b1; margin-bottom:14px; flex-wrap:wrap; }',
        '.catsync-tab-btn { padding:8px 16px; border:1px solid #c8ccd1; border-bottom:none; border-radius:4px 4px 0 0; background:#eaecf0; color:#54595d; cursor:pointer; font-weight:bold; font-size:13px; display:inline-flex; align-items:center; gap:6px; }',
        '.catsync-tab-btn.catsync-tab-active { background:#fff; color:#202122; border-color:#a2a9b1; margin-bottom:-2px; padding-bottom:10px; border-bottom:2px solid #fff; }',
        '.catsync-tab-badge { display:inline-block; padding:1px 7px; border-radius:10px; font-size:11px; background:#3366cc; color:#fff; font-weight:bold; }',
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
    html.push('<div id="catsync-wiki-selector" class="catsync-wiki-grid">');
    html.push('<span style="font-size:12px; font-weight:bold; color:#54595d; width:100%;">सक्रिय स्रोत विकिपीडिया (प्रमुख 6 + अतिरिक्त भारतीय/अंतरराष्ट्रीय विकियाँ):</span>');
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

    parts.push('<p style="margin-top:0; color:#202122; line-height:1.5;">यह प्रशासनिक उपकरण विकीडेटा (Wikidata) के माध्यम से अंग्रेज़ी, भारतीय तथा अन्य प्रमुख विकिपीडिया के संबद्ध लेखों की श्रेणियों का परीक्षण करता है और उपयोगकर्ता की समीक्षा एवं पुष्टि के पश्चात वैध हिंदी श्रेणियाँ सुरक्षित रूप से जोड़ता है।</p>');

    // === द्वि-भाग नेविगेशन (भाग 1: मुख्य उपकरण | भाग 2: सह उपकरण) ===
    parts.push('<div id="catsync-tabs" class="catsync-tabs" role="tablist">');
    parts.push('<button id="catsync-tab-main" type="button" role="tab" aria-selected="true" class="catsync-tab-btn catsync-tab-active" data-catsync-tab="main">भाग 1: मुख्य उपकरण (श्रेणी समन्वयक)</button>');
    parts.push('<button id="catsync-tab-helpers" type="button" role="tab" aria-selected="false" class="catsync-tab-btn" data-catsync-tab="helpers">भाग 2: सह उपकरण एवं निर्यात <span id="catsync-helpers-badge" class="catsync-tab-badge" style="display:none;">0</span></button>');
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

    // === प्रथम चरण: स्रोत से पृष्ठ चयन (Tool 5 सहित) ===
    parts.push('<div class="catsync-section">');
    parts.push('<div class="catsync-section-title"><span>प्रथम चरण: स्रोत अथवा नामस्थान से पृष्ठों का चयन (वैकल्पिक)</span></div>');
    parts.push('<div class="catsync-flex-row">');

    parts.push('<div class="catsync-field">');
    parts.push('<label for="catsync-source-type" class="catsync-label">1. पृष्ठ चयन का स्रोत:</label>');
    parts.push('<select id="catsync-source-type" class="catsync-select">');
    parts.push('<option value="cat">निर्दिष्ट श्रेणी के अंतर्गत पृष्ठ</option>');
    parts.push('<option value="transclude">निर्दिष्ट साँचा प्रयुक्त पृष्ठ</option>');
    parts.push('<option value="backlinks">निर्दिष्ट पृष्ठ से संबद्ध कड़ियाँ</option>');
    parts.push('<option value="user">सदस्य द्वारा निर्मित पृष्ठ</option>');
    parts.push('<option value="allpages">प्रारंभिक अक्षर (वर्णक्रमानुसार) से</option>');
    parts.push('<option value="uncategorized">श्रेणीहीन पृष्ठ (Special:UncategorizedPages)</option>');
    parts.push('<option value="subcat">उपश्रेणी गहराई सहित (Depth 1–2)</option>');
    parts.push('<option value="petscan">PetScan (PSID / URL / JSON)</option>');
    parts.push('<option value="sparql">Wikidata SPARQL (क्वेरी / JSON)</option>');
    parts.push('</select>');
    parts.push('</div>');

    parts.push('<div class="catsync-field-sm">');
    parts.push('<label for="catsync-ns" class="catsync-label">2. नामस्थान (फ़िल्टर):</label>');
    parts.push('<select id="catsync-ns" class="catsync-select">');
    parts.push('<option value="0" selected>केवल मुख्य लेख (0)</option>');
    parts.push('<option value="14">केवल श्रेणियाँ (14)</option>');
    parts.push('<option value="10">केवल साँचे (10)</option>');
    parts.push('<option value="100">केवल प्रवेशद्वार (100)</option>');
    parts.push('<option value="all">सभी नामस्थान</option>');
    parts.push('</select>');
    parts.push('</div>');

    parts.push('<div class="catsync-field" style="flex:1.5 1 210px;">');
    parts.push('<label id="catsync-input-label" for="catsync-source-input" class="catsync-label">3. श्रेणी का नाम दर्ज करें:</label>');
    parts.push('<input type="text" id="catsync-source-input" class="catsync-input" placeholder="उदाहरण: भारत के राज्य" />');
    parts.push('</div>');

    parts.push('<div id="catsync-depth-wrap" class="catsync-field-sm" style="flex:0 1 110px; display:none;">');
    parts.push('<label for="catsync-subcat-depth" class="catsync-label">उपश्रेणी गहराई:</label>');
    parts.push('<select id="catsync-subcat-depth" class="catsync-select">');
    parts.push('<option value="1" selected>गहराई 1</option>');
    parts.push('<option value="2">गहराई 2</option>');
    parts.push('</select>');
    parts.push('</div>');

    parts.push('<div class="catsync-field-sm" style="flex:0 1 115px;">');
    parts.push('<label for="catsync-limit" class="catsync-label">4. अधिकतम संख्या:</label>');
    parts.push('<select id="catsync-limit" class="catsync-select">');
    parts.push('<option value="50">50 पृष्ठ</option>');
    parts.push('<option value="100" selected>100 पृष्ठ</option>');
    parts.push('<option value="250">250 पृष्ठ</option>');
    parts.push('<option value="500">500 पृष्ठ</option>');
    parts.push('</select>');
    parts.push('</div>');

    parts.push('<div>');
    parts.push('<button id="catsync-fetch-btn" type="button" class="mw-ui-button mw-ui-progressive" style="padding:6px 14px; cursor:pointer; font-weight:bold;">सूची में जोड़ें</button>');
    parts.push('</div>');
    parts.push('</div>');

    parts.push('<div id="catsync-advanced-loader-box" style="display:none; margin-top:10px;">');
    parts.push('<label for="catsync-advanced-input" class="catsync-label">उन्नत स्रोत इनपुट (PetScan URL/JSON या Wikidata SPARQL क्वेरी/JSON):</label>');
    parts.push('<textarea id="catsync-advanced-input" rows="4" class="catsync-textarea catsync-textarea-mono" placeholder="यहाँ SPARQL क्वेरी अथवा PetScan/SPARQL JSON परिणाम पेस्ट करें..."></textarea>');
    parts.push('</div>');

    parts.push('<div id="catsync-source-hint" style="font-size:12px; color:#3366cc; margin-top:8px;"><b>प्रक्रिया निर्देश:</b> निर्दिष्ट श्रेणी के अंतर्गत उपस्थित पृष्ठ नीचे कार्य-सूची में जोड़े जाएँगे ("श्रेणी:" उपसर्ग लिखना अनिवार्य नहीं है)।</div>');
    parts.push('</div>');

    // === द्वितीय चरण: बॉक्स 2A / 2B ===
    parts.push('<div class="catsync-section" style="background:#fcfcfc;">');
    parts.push('<div class="catsync-section-title">');
    parts.push('<span>द्वितीय चरण: विचारणीय पृष्ठों की सूची एवं विकीडेटा निस्यंदन (छन्नी)</span>');
    parts.push('<button id="catsync-prefilter-btn" type="button" class="mw-ui-button" style="background:#eaf3ff; border-color:#3366cc; color:#3366cc; font-weight:bold; padding:5px 12px; cursor:pointer;" title="पूर्व-परीक्षण द्वारा विकीडेटा से संबद्ध लेखों को मुख्य सूची में रखें तथा असंबद्ध लेखों को बॉक्स 2B में पृथक करें">विकीडेटा निस्यंदन (छन्नी) चलाएँ</button>');
    parts.push('</div>');

    parts.push('<div class="catsync-btn-row" style="margin-bottom:8px;">');
    parts.push('<button id="catsync-load-my" type="button" class="mw-ui-button" style="padding:4px 10px; cursor:pointer; font-size:12px;">मेरे द्वारा निर्मित पृष्ठ जोड़ें</button>');
    parts.push('<button id="catsync-clean" type="button" class="mw-ui-button" style="padding:4px 10px; cursor:pointer; font-size:12px;">सूची स्वच्छ करें</button>');
    parts.push('<button id="catsync-remove-done" type="button" class="mw-ui-button" style="padding:4px 10px; cursor:pointer; font-size:12px;">परीक्षित पृष्ठ हटाएँ</button>');
    parts.push('<button id="catsync-clear" type="button" class="mw-ui-button" style="padding:4px 10px; cursor:pointer; font-size:12px; margin-left:auto;">दोनों बॉक्स रिक्त करें</button>');
    parts.push('</div>');

    parts.push('<div class="catsync-flex-row" style="align-items:stretch;">');
    parts.push('<div class="catsync-col-2a">');
    parts.push('<div class="catsync-flex-between" style="font-size:12px; font-weight:bold; margin-bottom:4px; color:#14866d;">');
    parts.push('<span>बॉक्स 2A: मुख्य कार्य-सूची (संपादन हेतु योग्य पृष्ठ)</span>');
    parts.push('<span>पृष्ठ संख्या: <b id="catsync-line-count">0</b></span>');
    parts.push('</div>');
    parts.push('<textarea id="catsync-input" rows="9" class="catsync-textarea catsync-textarea-mono" placeholder="यहाँ पृष्ठों के नाम दर्ज करें अथवा प्रथम चरण से लोड करें...\nउदाहरण:\n1857 का विद्रोह\nभारत"></textarea>');
    parts.push('</div>');

    parts.push('<div class="catsync-col-2b">');
    parts.push('<div class="catsync-flex-between" style="font-size:12px; font-weight:bold; margin-bottom:4px; color:#ac6600;">');
    parts.push('<span>बॉक्स 2B: निस्यंदित पृष्ठ (अंतरविकी कड़ी रहित)</span>');
    parts.push('<span>पृष्ठ संख्या: <b id="catsync-rejected-count">0</b></span>');
    parts.push('</div>');
    parts.push('<textarea id="catsync-rejected" rows="9" readonly class="catsync-textarea catsync-textarea-mono" style="background:#f8f9fa; color:#54595d;" placeholder="निस्यंदन (छन्नी) चलाने पर जो पृष्ठ विकीडेटा से संबद्ध नहीं पाए जाएँगे, वे कारण सहित यहाँ पृथक हो जाएँगे..."></textarea>');
    parts.push('</div>');
    parts.push('</div>');
    parts.push('</div>');

    // === तृतीय चरण: बहु-विकिपीडिया एवं संचालन नियंत्रण ===
    parts.push('<div style="background:#eaecf0; padding:12px 14px; border-radius:4px; margin-bottom:14px;">');
    parts.push('<div style="font-weight:bold; font-size:13px; margin-bottom:8px; color:#202122;">तृतीय चरण: बहु-विकिपीडिया विकल्प एवं संचालन नियंत्रण</div>');

    parts.push('<div class="catsync-flex-row" style="align-items:center; font-size:13px; margin-bottom:8px;">');
    parts.push('<label style="font-weight:bold; flex:1 1 280px;">श्रेणी खोज प्रणाली: ');
    parts.push('<select id="catsync-wiki-mode" class="catsync-select" style="width:auto; max-width:100%; margin-left:4px;">');
    parts.push('<option value="fallback" selected>प्रमुख विकि में नई श्रेणी न मिलने पर अन्य चयनित विकिपीडिया का परीक्षण करें (Fallback)</option>');
    parts.push('<option value="combined">सभी चयनित विकिपीडिया से संयुक्त रूप से श्रेणियाँ खोजें (Combined)</option>');
    parts.push('<option value="enonly">केवल अंग्रेज़ी विकिपीडिया (enwiki मात्र) का परीक्षण करें</option>');
    parts.push('</select></label>');

    parts.push('<label style="font-weight:bold;">संपादन समयांतराल (Delay): ');
    parts.push('<input type="number" id="catsync-delay" value="' + escapeAttr(defaultDelay) + '" min="1" max="120" style="width:58px; padding:3px; margin:0 4px; text-align:center; border:1px solid #a2a9b1; border-radius:3px;" /> सेकंड</label>');
    parts.push('</div>');

    parts.push(renderWikiSelector(primaryWikis, extendedWikis));

    parts.push('<div class="catsync-flex-row" style="align-items:center; gap:10px 18px; font-size:13px; margin-top:10px;">');
    parts.push('<label style="cursor:pointer;"><input type="checkbox" id="catsync-auto-prefilter" checked /> प्रारंभ करते समय स्वतः विकीडेटा निस्यंदन चलाएँ</label>');
    parts.push('<label style="cursor:pointer;"><input type="checkbox" id="catsync-dryrun" /> केवल परीक्षण मोड (Dry Run - संपादन न करें)</label>');
    parts.push('<label style="cursor:pointer;"><input type="checkbox" id="catsync-auto-trim" checked /> पूर्ण हो चुके पृष्ठों के नाम बॉक्स 2A से हटाएँ</label>');
    parts.push('<label style="cursor:pointer;"><input type="checkbox" id="catsync-show-missing" checked /> हिंदी में अनुपलब्ध श्रेणियों की सूची प्रदर्शित करें</label>');
    parts.push('<label style="cursor:pointer;"><input type="checkbox" id="catsync-minor" /> इसे छोटा संपादन (Minor edit) चिह्नित करें</label>');
    parts.push('<label style="cursor:pointer;"><input type="checkbox" id="catsync-remove-uncat" checked /> वैध श्रेणी जुड़ने पर {{श्रेणीहीन}}/{{Uncategorized}} हटाएँ</label>');
    parts.push('<label style="cursor:pointer;"><input type="checkbox" id="catsync-defaultsort-auto" checked /> DEFAULTSORT सुझाव/समन्वयन सक्षम करें</label>');
    parts.push('</div>');
    parts.push('</div>');

    // === मुख्य क्रिया बटन (भाग 1) ===
    parts.push('<div class="catsync-btn-row">');
    parts.push('<button id="catsync-start" type="button" class="mw-ui-button mw-ui-progressive" style="padding:8px 20px; cursor:pointer; font-weight:bold; font-size:14px;">प्रक्रिया प्रारंभ करें</button>');
    parts.push('<button id="catsync-stop" type="button" class="mw-ui-button mw-ui-destructive" style="padding:8px 20px; cursor:pointer; font-weight:bold; font-size:14px; display:none;">प्रक्रिया रोकें</button>');
    parts.push('<button id="catsync-copy-log" type="button" class="mw-ui-button" style="padding:8px 14px; cursor:pointer; margin-left:auto; font-size:12px;">लॉग प्रतिलिपि करें</button>');
    parts.push('<button id="catsync-open-helpers-btn" type="button" class="mw-ui-button" style="padding:8px 12px; cursor:pointer; font-size:12px;">सह उपकरण खोलें →</button>');
    parts.push('</div>');

    // === प्रगति पट्टी और आँकड़े ===
    parts.push('<div id="catsync-stats" style="margin-top:16px; display:none; padding:10px 14px; background:#f8f9fa; border:1px solid #c8ccd1; border-radius:4px; font-size:13px;">');
    parts.push('<div class="catsync-flex-between" style="margin-bottom:6px;">');
    parts.push('<span><strong>प्रगति विवरण:</strong> कुल पृष्ठ: <b id="stat-total">0</b> | परीक्षित: <b id="stat-done">0</b> | <span style="color:#14866d;">संपादित: <b id="stat-edited">0</b></span> | <span style="color:#ac6600;">अपरिवर्तित/छोड़े गए: <b id="stat-skipped">0</b></span></span>');
    parts.push('<strong id="stat-percent" style="color:#3366cc;">0%</strong>');
    parts.push('</div>');
    parts.push('<div style="width:100%; background:#eaecf0; height:8px; border-radius:4px; overflow:hidden;">');
    parts.push('<div id="stat-bar" style="width:0%; background:#3366cc; height:100%; transition:width 0.3s;"></div>');
    parts.push('</div>');
    parts.push('</div>');

    // === सह उपकरण 1: ग्रेनुलर Diff एवं समीक्षा पैनल (Zero Auto-Save) ===
    parts.push('<div id="catsync-review-panel" class="catsync-review-panel" style="display:none;">');
    parts.push('<div class="catsync-section-title" style="border-bottom-color:#f5d58c;">');
    parts.push('<span>उपकरण 1 — संपादन पूर्वावलोकन एवं पुष्टि (Zero Auto-Save): <span id="catsync-review-title"></span></span>');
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

    // === प्रणाली लॉग बॉक्स (भाग 1 के भीतर) ===
    parts.push('<div style="margin-top:12px;">');
    parts.push('<div style="font-weight:bold; font-size:12px; color:#54595d; margin-bottom:4px;">प्रणाली लॉग:</div>');
    parts.push('<div id="catsync-log" style="background:#fff; border:1px solid #c8ccd1; padding:12px; max-height:450px; overflow-y:auto; font-family:monospace; font-size:13px; line-height:1.6; border-radius:3px;">');
    parts.push('<em style="color:#72777d;">कार्यवाही का विवरण यहाँ प्रदर्शित होगा...</em>');
    parts.push('</div>');
    parts.push('</div>');
    parts.push('</div>'); // end #catsync-panel-main

    // === भाग 2: सह उपकरण एवं निर्यात (आवश्यकता पड़ने पर ही खोलें) ===
    parts.push('<div id="catsync-panel-helpers" style="display:none;">');
    parts.push('<div class="catsync-section" style="background:#f8f9fa;">');
    parts.push('<div class="catsync-flex-between">');
    parts.push('<div><strong>सह उपकरण केंद्र:</strong> अनुपलब्ध श्रेणी निर्माण, श्रेणी स्वास्थ्य जांच, रिपोर्ट निर्यात एवं कस्टम अनदेखी सूची।</div>');
    parts.push('<button id="catsync-back-main-btn" type="button" class="mw-ui-button" style="font-size:12px;">← मुख्य उपकरण पर लौटें</button>');
    parts.push('</div>');
    parts.push('<div class="catsync-btn-row" style="margin-top:10px;">');
    parts.push('<button id="catsync-export-wikitext" type="button" class="mw-ui-button" style="padding:6px 12px; cursor:pointer; font-size:12px;">Wikitext निर्यात</button>');
    parts.push('<button id="catsync-export-csv" type="button" class="mw-ui-button" style="padding:6px 12px; cursor:pointer; font-size:12px;">CSV निर्यात</button>');
    parts.push('<button id="catsync-export-json" type="button" class="mw-ui-button" style="padding:6px 12px; cursor:pointer; font-size:12px;">JSON निर्यात</button>');
    parts.push('</div>');
    parts.push('</div>');

    // Tool 6: Export Preview Panel
    parts.push('<div id="catsync-export-panel" class="catsync-section" style="margin-top:10px; display:none;">');
    parts.push('<div class="catsync-section-title">');
    parts.push('<span>उपकरण 6: निर्यात आउटपुट (<span id="catsync-export-format-label"></span>)</span>');
    parts.push('<button id="catsync-export-copy-btn" type="button" class="mw-ui-button" style="font-size:12px;">आउटपुट कॉपी करें</button>');
    parts.push('</div>');
    parts.push('<textarea id="catsync-export-output" rows="6" readonly class="catsync-textarea catsync-textarea-mono"></textarea>');
    parts.push('</div>');

    // === सह उपकरण 2, 3, 7 ===
    parts.push('<div class="catsync-helper-grid">');

    // Tool 2: AddCategory + Wikidata Sitelink
    parts.push('<div id="catsync-addcat-panel" class="catsync-helper-card">');
    parts.push('<div class="catsync-section-title"><span>उपकरण 2: अनुपलब्ध श्रेणी त्वरित निर्माता (AddCategory + Wikidata)</span></div>');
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
    parts.push('<div class="catsync-section-title"><span>उपकरण 3: श्रेणी स्वास्थ्य एवं विसंगति परीक्षक</span></div>');
    parts.push('<div class="catsync-flex-row" style="margin-bottom:8px;">');
    parts.push('<input type="text" id="catsync-health-scan-input" class="catsync-input" style="flex:1;" placeholder="पृष्ठ शीर्षक जाँचें..." />');
    parts.push('<button id="catsync-health-scan-btn" type="button" class="mw-ui-button" style="font-size:12px;">स्वास्थ्य जाँचें</button>');
    parts.push('</div>');
    parts.push('<div id="catsync-health-list" style="font-size:12px; color:#54595d; margin-bottom:8px;">कोई श्रेणी विसंगति अभी तक नहीं मिली है।</div>');
    parts.push('<button id="catsync-health-apply-btn" type="button" class="mw-ui-button mw-ui-progressive" style="font-size:12px; display:none;">1-क्लिक सुधार लागू करें</button>');
    parts.push('</div>');

    // Tool 7: Custom Blacklist
    parts.push('<div id="catsync-blacklist-panel" class="catsync-helper-card">');
    parts.push('<div class="catsync-section-title"><span>उपकरण 7: कस्टम अनदेखी सूची (Blacklist)</span></div>');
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
