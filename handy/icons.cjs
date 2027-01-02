/* Symbole und Startbild der Handy-Apps aus icon.svg: node icons.cjs (braucht Playwright) */
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const svg = fs.readFileSync(path.join(__dirname, '../icon.svg'), 'utf8').replace(/<metadata>[\s\S]*<\/metadata>/, ''), bg = svg.match(/<rect[^>]*fill="([^"]+)"/)[1];
const inner = svg.replace(/^[\s\S]*?<rect[^>]*\/>/, '').replace('</svg>', ''); // nur das Motiv
const R = path.join(__dirname, 'android/app/src/main/res'), X = path.join(__dirname, 'ios/App/App/Assets.xcassets');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const draw = async (file, w, h, size, fill, round) => { // size: Kantenlänge des 512er-Motivs in Pixeln
    await p.setViewportSize({ width: w, height: h });
    await p.setContent(`<style>*{margin:0}body{width:${w}px;height:${h}px;${fill ? `background:${fill};` : ''}${round ? 'border-radius:50%;overflow:hidden;' : ''}display:grid;place-items:center}html{background:transparent}</style><svg width="${size}" height="${size}" viewBox="0 0 512 512">${inner}</svg>`);
    await p.screenshot({ path: file, omitBackground: true });
  };
  for (const [d, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
    const m = path.join(R, 'mipmap-' + d), n = 48 * k, f = 108 * k;
    await draw(path.join(m, 'ic_launcher.png'), n, n, n, bg); await draw(path.join(m, 'ic_launcher_round.png'), n, n, n * 0.8, bg, true); await draw(path.join(m, 'ic_launcher_foreground.png'), f, f, f * 0.62);
  }
  for (const d of fs.readdirSync(R)) { const f = path.join(R, d, 'splash.png'); if (!fs.existsSync(f)) continue; const i = fs.readFileSync(f), w = i.readUInt32BE(16), h = i.readUInt32BE(20); await draw(f, w, h, Math.min(w, h) * 0.4, bg); }
  await draw(path.join(X, 'AppIcon.appiconset/AppIcon-512@2x.png'), 1024, 1024, 1024, bg);
  for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) await draw(path.join(X, 'Splash.imageset', f), 2732, 2732, 700, bg);
  await b.close(); fs.writeFileSync(path.join(R, 'values/ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${bg}</color>\n</resources>\n`);
})();
