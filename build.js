'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var MODULE_ORDER = [
    'src/core/config.js',
    'src/core/wikitext.js',
    'src/core/categoryFilter.js',
    'src/core/healthAudit.js',
    'src/core/apiClient.js',
    'src/core/batchLoaders.js',
    'src/core/sessionStore.js',
    'src/core/exporters.js',
    'src/core/syncEngine.js',
    'src/ui/templates.js',
    'src/ui/diffPanel.js',
    'src/ui/helperPanels.js',
    'src/ui/controller.js',
    'src/index.js'
];

var IMPORTS_START = '/* @catsync-imports-start */';
var IMPORTS_END = '/* @catsync-imports-end */';
var EXPORTS_START = '/* @catsync-exports-start */';
var EXPORTS_END = '/* @catsync-exports-end */';

function toPosixPath(p) {
    return p.split(path.sep).join('/');
}

function collectJsFiles(dirPath, rootDir, acc) {
    var entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (var i = 0; i < entries.length; i++) {
        var entry = entries[i];
        var fullPath = path.join(dirPath, entry.name);
        if (entry.isDirectory()) {
            collectJsFiles(fullPath, rootDir, acc);
        } else if (entry.isFile() && entry.name.endsWith('.js')) {
            acc.push(toPosixPath(path.relative(rootDir, fullPath)));
        }
    }
    return acc;
}

function resolveModuleId(fromModuleId, requestPath) {
    if (!requestPath || requestPath.charAt(0) !== '.') {
        throw new Error('Disallowed non-relative require("' + requestPath + '") in ' + fromModuleId);
    }
    var fromDir = path.posix.dirname(fromModuleId);
    var resolved = path.posix.normalize(path.posix.join(fromDir, requestPath));
    if (!resolved.endsWith('.js')) {
        resolved += '.js';
    }
    return resolved;
}

function extractMarkerBlock(source, startMarker, endMarker, moduleId, required) {
    var startIdx = source.indexOf(startMarker);
    var endIdx = source.indexOf(endMarker);

    if (startIdx === -1 && endIdx === -1) {
        if (required) {
            throw new Error('Missing required marker block ' + startMarker + ' .. ' + endMarker + ' in ' + moduleId);
        }
        return { found: false, before: source, inner: '', after: '' };
    }

    if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
        throw new Error('Malformed marker block ' + startMarker + ' .. ' + endMarker + ' in ' + moduleId);
    }

    var secondStart = source.indexOf(startMarker, startIdx + startMarker.length);
    if (secondStart !== -1) {
        throw new Error('Duplicate marker ' + startMarker + ' in ' + moduleId);
    }

    return {
        found: true,
        before: source.slice(0, startIdx),
        inner: source.slice(startIdx + startMarker.length, endIdx),
        after: source.slice(endIdx + endMarker.length)
    };
}

function transformImports(inner, moduleId, moduleIndexMap) {
    var transformed = inner.replace(
        /^([ \t]*)(?:var|const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*require\s*\(\s*['"]([^'"]+)['"]\s*\)\s*;?/gm,
        function (_, indent, varName, reqPath) {
            var canonicalId = resolveModuleId(moduleId, reqPath);
            if (!Object.prototype.hasOwnProperty.call(moduleIndexMap, canonicalId)) {
                throw new Error('Unknown module dependency "' + canonicalId + '" imported by ' + moduleId);
            }
            if (moduleIndexMap[canonicalId] >= moduleIndexMap[moduleId]) {
                throw new Error('Dependency order violation: ' + moduleId + ' imports ' + canonicalId + ' before it is defined');
            }
            return indent + 'var ' + varName + " = __catsyncModules['" + canonicalId + "'];";
        }
    );

    if (/\brequire\s*\(/.test(transformed)) {
        throw new Error('Unsupported require() syntax inside imports block in ' + moduleId);
    }
    return transformed;
}

function transformExports(inner, moduleId) {
    var trimmed = inner.trim();
    if (!trimmed) {
        return '';
    }
    if (!/\bmodule\.exports\s*=/.test(inner)) {
        throw new Error('Exports block in ' + moduleId + ' must assign to module.exports = ...');
    }
    var transformed = inner.replace(/\bmodule\.exports\s*=\s*/, 'return ');
    if (/\bmodule\.exports\b/.test(transformed)) {
        throw new Error('Residual module.exports reference in ' + moduleId);
    }
    return transformed;
}

function transformModule(rawSource, moduleId, moduleIndexMap) {
    var normalized = rawSource.replace(/\r\n/g, '\n');

    // Strip leading 'use strict'; since outer IIFE already enforces strict mode
    normalized = normalized.replace(/^\s*['"]use strict['"]\s*;\s*\n?/, '');

    var importSplit = extractMarkerBlock(normalized, IMPORTS_START, IMPORTS_END, moduleId, false);
    if (/\brequire\s*\(/.test(importSplit.before) || /\brequire\s*\(/.test(importSplit.after)) {
        throw new Error('Found require() outside @catsync-imports markers in ' + moduleId);
    }

    var transformedImports = importSplit.found
        ? transformImports(importSplit.inner, moduleId, moduleIndexMap)
        : '';

    var bodyAfterImports = importSplit.found
        ? (importSplit.before + transformedImports + importSplit.after)
        : normalized;

    var isEntry = (moduleId === 'src/index.js');
    var exportSplit = extractMarkerBlock(bodyAfterImports, EXPORTS_START, EXPORTS_END, moduleId, !isEntry);

    if (/\bmodule\.exports\b/.test(exportSplit.before) || /\bmodule\.exports\b/.test(exportSplit.after)) {
        throw new Error('Found module.exports outside @catsync-exports markers in ' + moduleId);
    }

    var transformedExports = exportSplit.found
        ? transformExports(exportSplit.inner, moduleId)
        : '';

    var finalBody = exportSplit.found
        ? (exportSplit.before + transformedExports + exportSplit.after)
        : bodyAfterImports;

    return finalBody.trim();
}

function indentBlock(text, spaces) {
    var pad = new Array(spaces + 1).join(' ');
    return text.split('\n').map(function (line) {
        return line ? (pad + line) : '';
    }).join('\n');
}

function buildBundle(options) {
    var opts = options || {};
    var rootDir = opts.rootDir || __dirname;
    var moduleOrder = opts.moduleOrder || MODULE_ORDER;
    var outFile = opts.outFile || path.join(rootDir, 'dist', 'AutoCategorySync.js');
    var srcDir = path.join(rootDir, 'src');

    if (!fs.existsSync(srcDir)) {
        throw new Error('Source directory not found: ' + srcDir);
    }

    var moduleIndexMap = {};
    for (var i = 0; i < moduleOrder.length; i++) {
        moduleIndexMap[moduleOrder[i]] = i;
    }

    // Verify all MODULE_ORDER files exist
    for (var j = 0; j < moduleOrder.length; j++) {
        var modPath = path.join(rootDir, moduleOrder[j]);
        if (!fs.existsSync(modPath)) {
            throw new Error('Missing expected module in MODULE_ORDER: ' + moduleOrder[j]);
        }
    }

    // Verify every .js file in src/ is accounted for in MODULE_ORDER
    var actualFiles = collectJsFiles(srcDir, rootDir, []);
    for (var k = 0; k < actualFiles.length; k++) {
        if (!Object.prototype.hasOwnProperty.call(moduleIndexMap, actualFiles[k])) {
            throw new Error('Unregistered module in src/ not listed in MODULE_ORDER: ' + actualFiles[k]);
        }
    }

    var chunks = [];
    chunks.push('// <nowiki>');
    chunks.push('/**');
    chunks.push(' * उपकरण: स्वचालित श्रेणी योजक (Auto Category Sync - v6.0.0)');
    chunks.push(' * विशेष पृष्ठ: Special:BlankPage/CatSync');
    chunks.push(' * निर्मित बंडल (src/ से स्वचालित रूप से संकलित)');
    chunks.push(' */');
    chunks.push('(function (global) {');
    chunks.push("    'use strict';");
    chunks.push('    var __catsyncModules = {};');
    chunks.push('');

    for (var m = 0; m < moduleOrder.length; m++) {
        var modId = moduleOrder[m];
        var fullModPath = path.join(rootDir, modId);
        var rawSource = fs.readFileSync(fullModPath, 'utf8');
        var transformedBody = transformModule(rawSource, modId, moduleIndexMap);

        chunks.push('    // === Module: ' + modId + ' ===');
        chunks.push("    __catsyncModules['" + modId + "'] = (function () {");
        if (transformedBody) {
            chunks.push(indentBlock(transformedBody, 8));
        }
        chunks.push('    })();');
        chunks.push('');
    }

    chunks.push("})(typeof window !== 'undefined' ? window : globalThis);");
    chunks.push('// </nowiki>');

    var output = chunks.join('\n') + '\n';

    // Self-assertions before writing output
    if (output.indexOf('// <nowiki>\n') !== 0) {
        throw new Error('Bundle validation failed: output must start with "// <nowiki>\\n"');
    }
    if (!output.trimEnd().endsWith('// </nowiki>')) {
        throw new Error('Bundle validation failed: output must end with "// </nowiki>"');
    }
    if (/\brequire\s*\(/.test(output)) {
        throw new Error('Bundle validation failed: leaked require() call detected in output');
    }
    if (/\bmodule\.exports\b/.test(output)) {
        throw new Error('Bundle validation failed: leaked module.exports reference detected in output');
    }

    // Syntax check via vm.Script (equivalent to node -c)
    new vm.Script(output, { filename: 'dist/AutoCategorySync.js' });

    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, output, 'utf8');

    return {
        outFile: outFile,
        moduleCount: moduleOrder.length,
        bytes: Buffer.byteLength(output, 'utf8')
    };
}

if (require.main === module) {
    var result = buildBundle();
    console.log(
        'Built ' + result.outFile + ' (' + result.moduleCount + ' modules, ' + result.bytes + ' bytes)'
    );
}

module.exports = {
    MODULE_ORDER: MODULE_ORDER,
    buildBundle: buildBundle
};
