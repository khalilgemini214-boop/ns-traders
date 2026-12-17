const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const root = path.join(__dirname, '..');
const sourceFile = path.join(root, 'index.html');
const outDir = path.join(root, 'www');
const outFile = path.join(outDir, 'index.html');

let html = fs.readFileSync(sourceFile, 'utf8');

let buildId = '';
try {
  buildId = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim();
} catch (e) {
  buildId = String(Date.now());
}
if (process.env.GITHUB_SHA) buildId = process.env.GITHUB_SHA.slice(0, 7);
if (html.includes('__BUILD_ID__')) {
  html = html.split('__BUILD_ID__').join(buildId);
} else {
  console.warn('WARN: __BUILD_ID__ placeholder not found');
}

// __WEB_VERSION__ is the OTA bundle identity. CI pins it to the same value it
// publishes in version.json (e.g. 1.0.<run>); locally we fall back to the
// commit id so dev builds still compare deterministically.
const webVersion = (process.env.NS_WEB_VERSION || buildId).trim();
if (html.includes('__WEB_VERSION__')) {
  html = html.split('__WEB_VERSION__').join(webVersion);
} else {
  console.warn('WARN: __WEB_VERSION__ placeholder not found');
}

const V = '?v=' + encodeURIComponent(buildId);

// Bundle every runtime library locally so the Android app works offline and
// OTA bundles never depend on third-party CDNs.
const replacements = [
  ["'https://www.gstatic.com/firebasejs/10.14.1/'", "'vendor/'"],
  ["FB_SDK + 'firebase-app-compat.js'", "'vendor/firebase-app-compat.js" + V + "'"],
  ["FB_SDK + 'firebase-auth-compat.js'", "'vendor/firebase-auth-compat.js" + V + "'"],
  ["FB_SDK + 'firebase-firestore-compat.js'", "'vendor/firebase-firestore-compat.js" + V + "'"],
  ['https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', 'vendor/html2canvas.min.js' + V],
  ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', 'vendor/jspdf.umd.min.js' + V],
  ['https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js', 'vendor/pdf-lib.min.js' + V],
  ['https://unpkg.com/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js', 'vendor/fontkit.umd.min.js' + V],
];

let missing = 0;
for (const [from, to] of replacements) {
  if (!html.includes(from)) {
    console.warn('WARN: pattern not found -> ' + from.slice(0, 80));
    missing++;
    continue;
  }
  html = html.split(from).join(to);
}

if (missing) {
  console.warn('WARN: ' + missing + ' pattern(s) missing; www/index.html may still reference remote files.');
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outFile, html);
console.log('Built ' + path.relative(root, outFile) + ' (' + html.length + ' bytes, build ' + buildId + ', web ' + webVersion + ')');
