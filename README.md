# स्वचालित श्रेणी योजक (`Auto Category Sync` v6.0.0)

[![Node.js Test Suite](https://img.shields.io/badge/tests-Node%20%2B%20JSDOM%20offline-brightgreen)](#परीक्षण-एवं-सत्यापन)
[![Wikipedia UserScript](https://img.shields.io/badge/MediaWiki-UserScript-blue)](#विकिपीडिया-पर-इंस्टॉलेशन)

हिन्दी विकिपीडिया पर अंग्रेज़ी सहित 16 प्रमुख एवं भारतीय भाषाओं की विकिपीडिया से Wikidata के माध्यम से प्रासंगिक **हिंदी श्रेणियाँ** खोजने, नीतियों (`MOS:ORDER`, `WP:SUBCAT`, `BLP`, नामस्थान-14) के अनुसार सत्यापित करने, और **Zero Auto-Save** अंतर-समीक्षा के साथ जोड़ने वाला उन्नत प्रशासनिक यूज़रस्क्रिप्ट उपकरण (`Special:BlankPage/CatSync`)।

> **नाम संगतता टिप्पणी (`AutoWikiLinker.js`):** यह प्रोजेक्ट `सदस्य:विक्रम_प्रताप/AutoWikiLinker.js` (रिवीजन `6629754`, `Auto Category Sync - v5.1 Administrative Edition`) के गहन तार्किक ऑडिट और मॉड्यूलर पुनर्लेखन पर आधारित है। निर्मित सिंगल-फ़ाइल बंडल [`dist/AutoCategorySync.js`](dist/AutoCategorySync.js) को आप सीधे `AutoWikiLinker.js` या किसी नए `.js` उपपृष्ठ (जैसे `AutoCategorySync.js`) पर पेस्ट करके उपयोग कर सकते हैं।

---

## प्रमुख सुधार एवं तार्किक विशेषताएँ

मूल 986-पंक्तियों की स्क्रिप्ट की सभी 31 चिह्नित त्रुटियों (`BUG-01` से `BUG-31` — विस्तृत विश्लेषण के लिए [`AUDIT.md`](AUDIT.md) देखें) को दूर करते हुए निम्नलिखित तर्क लागू किए गए हैं:

1. **स्मार्ट `MOS:ORDER` विकिटेक्स्ट प्लेसमेंट (`src/core/wikitext.js`):**
   - अंधाधुंध `appendtext` के बजाय `rvprop=content|timestamp` से पूर्ण विकिटेक्स्ट पढ़कर नई श्रेणियाँ `{{DEFAULTSORT:...}}` और मौजूदा श्रेणी ब्लॉक के भीतर स्थापित की जाती हैं, और `{{आधार}}`/`{{stub}}` साँचों तथा अंतिम HTML टिप्पणियों से **पहले** रखी जाती हैं।
   - साँचा नामस्थान (`ns === 10`) में दोहरा `<noinclude>` बनाने के बजाय अंतिम मौजूदा `<noinclude>...</noinclude>` ब्लॉक का पुन: उपयोग होता है तथा `/doc` (`{{प्रलेखन}}`/`{{Documentation}}`) होने पर चेतावनी दिखाई जाती है।
2. **कड़ा श्रेणी गुणवत्ता एवं नीति निस्यंदन (`src/core/categoryFilter.js`):**
   - **नामस्थान-14 (`श्रेणी:`) सत्यापन:** Wikidata sitelink से प्राप्त प्रत्येक हिंदी लक्ष्य के `श्रेणी:`/`Category:` (`ns === 14`) होने की अनिवार्य जाँच (गलत sitelink से मुख्य लेख या साँचे की कड़ी न जुड़े)।
   - **श्रेणी पुनर्निर्देशन समाधान:** हार्ड `#REDIRECT` और सॉफ्ट `{{श्रेणी पुनर्निर्देशन}}` श्रेणियों को स्वतः वास्तविक लक्ष्य श्रेणी नाम में बदला जाता है।
   - **`hiddencat` एवं रखरखाव बहिष्कार:** हिंदी की छिपी हुई श्रेणियाँ (`hiddencat`) तथा `CS1`, `Articles with...`, `Commons category...`, `All stub articles` आदि प्रणालीगत श्रेणियाँ स्वतः रोकी जाती हैं।
   - **`WP:SUBCAT` अतिरेक रोकथाम:** बहु-स्तरीय एवं चक्रीय श्रेणी-पदानुक्रम के भीतर यदि लेख में पहले से अधिक विशिष्ट उपश्रेणी मौजूद है, तो उसकी पैरेंट श्रेणी नहीं जोड़ी जाती।
   - **BLP विरोधाभास सुरक्षा:** `जीवित लोग` (`Living people`) और निधन-वर्ष श्रेणियों (देवनागरी अंकों सहित, जैसे `१९४८ में निधन`) को एक साथ जुड़ने से रोका जाता है।
3. **`DEFAULTSORT`, बहु-विकिपीडिया स्मार्ट `fallback` व इन-मेमोरी कैश (`src/core/syncEngine.js`, `src/core/apiClient.js`):**
   - `fallback` मोड अब केवल `matchedSourceCats.size > 0` पर नहीं रुकता, बल्कि तब तक अगली विकियाँ जाँचता है जब तक कम से कम 1 नई श्रेणी न मिले।
   - प्राथमिक 6 विकियों (`en`, `de`, `fr`, `es`, `ru`, `it`) के साथ चयन योग्य भारतीय एवं अन्य भाषा विकिपीडिया (`bn`, `mr`, `sa`, `ta`, `te`, `ur`, `ne`, `simple`, `ja`, `pt`) का समर्थन।
   - बैच के भीतर सामान्य श्रेणियों की दोहरी Wikidata क्वेरी से बचने हेतु इन-मेमोरी कैशिंग।
4. **सुरक्षित Pre-Filter, सूची स्वच्छता व MediaWiki API विश्वसनीयता:**
   - `#catsync-clean` अब `1857 का विद्रोह` और `2024 ग्रीष्मकालीन पैरालिंपिक` जैसे संख्या-प्रारंभ शीर्षकों के अंक नहीं काटता; साथ ही `|alias`, `#section`, `:hi:`, और पूर्ण Wikipedia URL साफ करता है।
   - `executeBatchPreFilter` इनपुट क्रम सुरक्षित रखता है, `!pg`/`invalid` पर क्रैश नहीं होता, एकल QID पर रीडायरेक्ट होने वाले अनेक शीर्षकों को बिना ओवरराइट/दोहराव संभालता है, और मर्ज/रीडायरेक्ट Wikidata QID का समाधान करता है।
   - सभी लोडरों व श्रेणी क्वेरी में `continue`/`clcontinue` pagination, `basetimestamp`/`starttimestamp` edit-conflict सुरक्षा, `maxlag=5` (तथा Wikidata WDQS जैसे `wdqs1017` विलंब पर रीड-ओनली `GET` ऑटो-फ़ॉलबैक), `assert=user`, `Api-User-Agent`, HTTP 429/transient त्रुटियों पर exponential backoff, `{{bots}}`/`{{nobots}}`/बहुविकल्पी/रीडायरेक्ट रक्षक, छोड़े गए पृष्ठों सहित सभी पृष्ठों के बीच दर-सीमा अंतराल, ≤500 अक्षरों का व्याकरण-शुद्ध संपादन सारांश, और वैकल्पिक `minor` चेकबॉक्स।

---

## द्वि-भाग इंटरफ़ेस एवं 7 सह उपकरण (Two-Tab UI & Companion Helper Tools)

मुख्य कार्यक्षेत्र को साफ़ रखने के लिए इंटरफ़ेस **दो भागों** में बँटा है:
- **भाग 1 (`मुख्य उपकरण`):** स्रोत चयन, बॉक्स 2A/2B, प्री-फ़िल्टर, बहु-विकिपीडिया नियंत्रण, प्रगति पट्टी, लाइव Diff समीक्षा पैनल और प्रणाली लॉग।
- **भाग 2 (`सह उपकरण एवं निर्यात`):** आवश्यकता पड़ने पर टैब क्लिक करके खोलें (अनुपलब्ध श्रेणी/स्वास्थ्य विसंगति संख्या बैज सहित)।

1. **अंतर-समीक्षा एवं चेकबॉक्स चयन पैनल (`Zero Auto-Save`, `src/ui/diffPanel.js`):**
   प्रत्येक पृष्ठ की सुझाई गई श्रेणियों को स्रोत विकि बैज और व्यक्तिगत ✓/✗ चेकबॉक्स के साथ दिखाता है, साइड-बाई-साइड विकिटेक्स्ट Diff प्रस्तुत करता है, और उपयोगकर्ता की स्पष्ट पुष्टि के बाद ही संपादन सहेजता है।
2. **अनुपलब्ध श्रेणी त्वरित निर्माता (`AddCategory + Wikidata Sitelink`, `src/ui/helperPanels.js`):**
   अनुपलब्ध विदेशी श्रेणियों के लिए हिंदी नाम एवं उपलब्ध पैरेंट श्रेणियाँ सुझाता है और एक क्लिक में हिंदी श्रेणी बनाकर Wikidata पर `hiwiki` sitelink जोड़ने में सहायता करता है।
3. **श्रेणी स्वास्थ्य एवं विसंगति परीक्षक (`Category Health & Audit`, `src/core/healthAudit.js`):**
   पृष्ठ में पहले से मौजूद लाल-कड़ी (अनुपस्थित) श्रेणियाँ, पुनर्निर्देशित श्रेणियाँ, डुप्लीकेट श्रेणियाँ और मूल+उपश्रेणी दोहराव पहचानकर 1-क्लिक सुधार प्रस्तावित करता है।
4. **रखरखाव साँचा क्लीनर (`{{श्रेणीहीन}}` / `{{Uncategorized}}` Auto-Remover):**
   जब किसी श्रेणी-रहित लेख में कम से कम एक वैध श्रेणी जुड़ जाए, तो `{{श्रेणीहीन}}`, `{{uncategorized}}`, `{{Cat improve}}` आदि साँचों को सुरक्षित रूप से हटाने का विकल्प देता है।
5. **उन्नत पृष्ठ स्रोत लोडर (`src/core/batchLoaders.js`):**
   चरण-1 में `Special:UncategorizedPages`, उपश्रेणी गहराई (Depth 1–2 BFS), pagination-समर्थित बड़े बैच, और **PetScan** / **Wikidata SPARQL** से सूची आयात का समर्थन।
6. **सत्र सहेजक एवं रिपोर्ट निर्यातक (`src/core/sessionStore.js`, `src/core/exporters.js`):**
   `localStorage` के माध्यम से ब्राउज़र रीफ्रेश पर कतार/प्रगति/अनुपलब्ध श्रेणियों की पुनर्स्थापना, `\n`-विभाजित लॉग कॉपी (`execCommand` फ़ॉलबैक सहित), और **Wikitext तालिका**, **CSV** (RFC-4180) व **JSON** निर्यात।
7. **कस्टम अनदेखी सूची (Custom Blacklist / Config):**
   UI चिप्स तथा ऑन-विकी JSON पृष्ठ (`सदस्य:<आपका_नाम>/CatSync-ignore.json`) के माध्यम से अवांछित श्रेणियों को स्थायी रूप से अनदेखा करने की सुविधा।

---

## प्रोजेक्ट संरचना

```text
auto_category_sync/
├── AUDIT.md                       # मूल 986-पंक्ति कोड के 31 बग (BUG-01..BUG-31) का विस्तृत ऑडिट
├── README.md                      # प्रोजेक्ट दस्तावेज़ीकरण
├── package.json                   # Build व Test स्क्रिप्ट (Node + JSDOM)
├── build.js                       # शून्य-निर्भरता बंडलर -> dist/AutoCategorySync.js
├── dist/
│   └── AutoCategorySync.js        # Wikipedia पर सीधे पेस्ट करने योग्य सिंगल-फ़ाइल बंडल (// <nowiki>..// </nowiki>)
├── src/
│   ├── index.js                   # MediaWiki बूटस्ट्रैप व window.__CatSync एंट्रीपॉइंट
│   ├── core/                      # शुद्ध DOM-रहित मॉड्यूलर इंजन
│   │   ├── config.js
│   │   ├── wikitext.js
│   │   ├── categoryFilter.js
│   │   ├── healthAudit.js
│   │   ├── apiClient.js
│   │   ├── batchLoaders.js
│   │   ├── sessionStore.js
│   │   ├── exporters.js
│   │   └── syncEngine.js
│   └── ui/                        # 100% हिंदी इंटरफ़ेस एवं 7 सह उपकरण
│       ├── templates.js
│       ├── diffPanel.js
│       ├── helperPanels.js
│       └── controller.js
└── tests/
    ├── mocks/mockMw.js            # ऑफ़लाइन MediaWiki / Wikidata मॉक एवं यथार्थवादी हिंदी फ़िक्स्चर
    ├── unit/                      # कोर, UI व बंडल यूनिट परीक्षण
    └── e2e/                       # Tier 1–5 ऑफ़लाइन JSDOM + VM E2E परीक्षण सुइट
```

---

## विकिपीडिया पर इंस्टॉलेशन

1. अपने हिन्दी विकिपीडिया खाता के [`सदस्य:<आपका_नाम>/AutoCategorySync.js`](https://hi.wikipedia.org) (अथवा मौजूदा `AutoWikiLinker.js`) पृष्ठ पर [`dist/AutoCategorySync.js`](dist/AutoCategorySync.js) की संपूर्ण सामग्री पेस्ट कर सहेजें।
2. अपने [`common.js`](https://hi.wikipedia.org/wiki/Special:MyPage/common.js) में निम्न पंक्ति जोड़ें:
   ```javascript
   mw.loader.load( '//hi.wikipedia.org/w/index.php?title=सदस्य:<आपका_नाम>/AutoCategorySync.js&action=raw&ctype=text/javascript' );
   ```
   *(यदि आप पहले से `AutoWikiLinker.js` पृष्ठ पर ही कोड अपडेट कर रहे हैं, तो `common.js` में कोई बदलाव आवश्यक नहीं है।)*
3. बाएँ उपकरण साइडबार में **"स्वचालित श्रेणी योजक"** (`Special:BlankPage/CatSync`) कड़ी या किसी भी लेख/साँचे/श्रेणी/प्रवेशद्वार पृष्ठ पर **"इस पृष्ठ की श्रेणियाँ समन्वयित करें"** कड़ी पर क्लिक करें।

---

## बिल्ड एवं परीक्षण (Development, Build & Tests)

सभी परीक्षण पूरी तरह ऑफ़लाइन (Node.js + JSDOM + मॉक `mw.Api` / `mw.ForeignApi`) चलते हैं—लाइव विकिपीडिया पर कोई नेटवर्क कॉल या संपादन नहीं होता।

```bash
# निर्भरताएँ स्थापित करें
npm install

# सिंगल-फ़ाइल Wikipedia बंडल बनाएँ (dist/AutoCategorySync.js)
npm run build
node -c dist/AutoCategorySync.js

# केवल यूनिट परीक्षण चलाएँ
npm run test:unit

# केवल E2E (Tier 1–5) परीक्षण चलाएँ
npm run test:e2e

# बिल्ड के साथ संपूर्ण परीक्षण सुइट चलाएँ
npm test
```
