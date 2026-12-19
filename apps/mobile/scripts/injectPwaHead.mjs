import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const indexPath = path.resolve(__dirname, '../dist/index.html');

let html = fs.readFileSync(indexPath, 'utf-8');
html = html.replace('<html lang="en">', '<html lang="vi">');
if (!html.includes('manifest.json')) {
  html = html.replace(
    '</head>',
    '  <link rel="manifest" href="/manifest.json" />\n  <link rel="apple-touch-icon" href="/icon.png" />\n  <meta name="apple-mobile-web-app-capable" content="yes" />\n</head>'
  );
}
fs.writeFileSync(indexPath, html, 'utf-8');
console.log('✅ Injected PWA manifest & Apple Web App meta tags into dist/index.html');
