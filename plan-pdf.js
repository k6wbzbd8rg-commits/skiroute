'use strict';
/* Route als PDF: große Karte mit pinker Linie, danach jeder Schritt mit Nummer. Die Seiten werden gezeichnet und als Bilder in ein PDF gelegt, das geht auch ohne Netz. */
const PDF_W = 1240, PDF_H = 1754, PDF_M = 80; // A4 mit 150 dpi

function pdfFile(jpgs) { // jpgs: Uint8Array je Seite
  const enc = new TextEncoder(), parts = [], off = []; let len = 0;
  const add = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, head, data) => { off[n] = len; add(`${n} 0 obj\n${head}\n`); if (data) { add('stream\n'); add(data); add('\nendstream\n'); } add('endobj\n'); };
  add('%PDF-1.4\n%âãÏÓ\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Count ${jpgs.length} /Kids [${jpgs.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  jpgs.forEach((j, i) => {
    const n = 3 + i * 3, draw = enc.encode('q 595 0 0 842 0 0 cm /P Do Q');
    obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /P ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    obj(n + 1, `<< /Length ${draw.length} >>`, draw);
    obj(n + 2, `<< /Type /XObject /Subtype /Image /Width ${PDF_W} /Height ${PDF_H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.length} >>`, j);
  });
  const x = len, n = off.length;
  add(`xref\n0 ${n}\n0000000000 65535 f \n${off.slice(1).map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

async function planPdf(r) {
  const pages = []; let cv, x, y;
  const font = (px, w = 400) => { x.font = `${w} ${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`; };
  const lines = (text, w) => { const out = []; let l = ''; for (const word of String(text).split(/\s+/)) { const n = l ? l + ' ' + word : word; if (l && x.measureText(n).width > w) { out.push(l); l = word; } else l = n; } if (l) out.push(l); return out; };
  const text = (s, px, o = {}) => { font(px, o.b ? 700 : 400); x.fillStyle = o.col || '#111827'; for (const l of lines(s, o.w || PDF_W - 2 * PDF_M)) { x.fillText(l, o.x || PDF_M, y + px); y += px * 1.35; } };
  const page = () => {
    cv = document.createElement('canvas'); cv.width = PDF_W; cv.height = PDF_H; x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, PDF_W, PDF_H); y = PDF_M; pages.push(cv);
  };
  const box = (h) => { if (y + h > PDF_H - 110) page(); };

  page();
  text(title(r), 54, { b: 1 }); y += 6;
  const facts = r.plan === 'ski' ? [fmtDur(r.planH * 3600000), fmtDist(r.stat.runM) + ' ' + t('planPistes'), r.stat.lifts + ' ' + t('lifts'), fmtN(r.top) + ' m ' + t('highest')] : [fmtDur((r.planH || r.fullH) * 3600000), fmtDist(r.len), '↑ ' + fmtN(r.gain) + ' m', fmtN(r.top) + ' m ' + t('highest')];
  if (r.other) facts.unshift(`${t('famGroup', { n: r.group + 1 })} (${t('level' + r.lv)})`);
  text(facts.join('  ·  '), 28, { col: '#374151' }); if (r.at) text(t('planFromTo', { s: startText(r), t: atH(r, r.planH) }) + (r.other ? ` · ${t('famMeet')}: ${r.pause.name}, ${t('about', { t: atH(r, meetAtH(r)) })}` : ''), 28, { b: 1 }); y += 10;
  if (!lawStopped(r)) text(t(r.steps ? 'planPdfHow' : 'planPdfHowWalk'), 28, { b: 1, col: '#b0008a' }); y += 14;
  if (r.plan === 'ski') { const i = openInfo(r); font(24); const l = lines(i[1], PDF_W - 2 * PDF_M - 40), h = l.length * 33 + 26; x.fillStyle = i[0] === 'okbox' ? '#dcfce7' : i[0] === 'warn' ? '#fef3c7' : '#fee2e2'; x.fillRect(PDF_M, y, PDF_W - 2 * PDF_M, h); x.fillStyle = '#111827'; l.forEach((s, n) => x.fillText(s, PDF_M + 20, y + 36 + n * 33)); y += h + 18; }
  if (lawKind(area, r) === 'full') { const i = lawPdf(r); font(24); const l = i[1].flatMap((s) => lines(s, PDF_W - 2 * PDF_M - 40)), h = l.length * 33 + 26; x.fillStyle = i[0] === 'stop' ? '#fee2e2' : '#fef3c7'; x.fillRect(PDF_M, y, PDF_W - 2 * PDF_M, h); x.fillStyle = '#111827'; l.forEach((s, n) => x.fillText(s, PDF_M + 20, y + 36 + n * 33)); y += h + 18; }
  if (isWalk() && r.kind === 'w') { const i = shutPdf(r); font(24); const l = i[1].flatMap((s) => lines(s, PDF_W - 2 * PDF_M - 40)), h = l.length * 33 + 26; x.fillStyle = i[0] ? '#fee2e2' : '#fef3c7'; x.fillRect(PDF_M, y, PDF_W - 2 * PDF_M, h); x.fillStyle = '#111827'; l.forEach((s, n) => x.fillText(s, PDF_M + 20, y + 36 + n * 33)); y += h + 18; }
  drawPdfMap(x, r, PDF_M, y, PDF_W - 2 * PDF_M, PDF_H - 120 - y);

  if (r.steps) {
    page(); text(t('planSteps'), 44, { b: 1 }); y += 16;
    const X = PDF_M + 90, W = PDF_W - X - PDF_M - 150; let n = 0, paused = !r.brk && !r.other; const tips = (r.tips || []).filter((q) => q.id !== r.pause?.tip), mid = r.pause ? r.pause.d : r.dist.at(-1) / 2;
    const dot = (s, bg, fg = '#fff') => { x.fillStyle = bg; x.beginPath(); x.arc(PDF_M + 32, y + 34, 32, 0, 7); x.fill(); font(32, 800); x.fillStyle = fg; x.textAlign = 'center'; x.fillText(s, PDF_M + 32, y + 46); x.textAlign = 'left'; };
    const time = (s) => { font(26); x.fillStyle = '#6b7280'; x.textAlign = 'right'; x.fillText(s, PDF_W - PDF_M, y + 36); x.textAlign = 'left'; };
    const rule = () => { y += 14; x.fillStyle = '#e5e7eb'; x.fillRect(PDF_M, y, PDF_W - 2 * PDF_M, 2); y += 16; };
    const note = (icon, head, sub, tm) => { font(26); const h = 60 + (sub ? lines(sub, W).length * 36 : 0) + 24; box(h); x.fillStyle = '#fff0fb'; x.fillRect(PDF_M - 10, y - 8, PDF_W - 2 * PDF_M + 20, h); dot(icon, icon === '★' || icon === '●' ? '#8a0068' : '#fff'); if (tm) time(tm); const y0 = y; y += 6; text(head, 32, { b: 1, x: X, w: W }); if (sub) text(sub, 26, { x: X, w: W, col: '#374151' }); y = Math.max(y, y0 + h) + 12; };
    for (const s of r.steps) {
      const st = (v) => (v === 'unknown' ? ' · ' + t('planUnk') : v === 'closed' ? ' · ' + t('planShut') : ''), min = fmtDur((s.t1 - s.t0) * 1000);
      if (s.k === 'walk') { box(90); dot('→', '#6b7280'); time(min); text(walkText(s), 30, { b: 1, x: X, w: W }); } else if (s.k === 'run') {
        font(28, 700); let rows = 1, px = X; const tags = s.parts.map((p) => { const l = (p.label && p.name && p.label !== p.name ? p.label + ' ' + p.name : p.label || t('planPiste' + p.grade)).slice(0, 44) + (p.st === 'unknown' ? ' ?' : p.st === 'closed' ? ' ✕' : ''), w = x.measureText(l).width + 28; if (px + w > X + W && px > X) { rows++; px = X; } const o = { l, w, px, row: rows - 1, g: p.grade }; px += w + 10; return o; });
        box(rows * 52 + 70); dot('↓', '#ff1fc7'); time(min);
        for (const g of tags) { x.fillStyle = PISTE_COL[g.g]; x.fillRect(g.px, y + 4 + g.row * 52, g.w, 44); font(28, 700); x.fillStyle = '#fff'; x.fillText(g.l, g.px + 14, y + 36 + g.row * 52); }
        y += rows * 52 + 4; text(`${t('planRunLbl')} · ${fmtDist(s.m)}${st(s.parts.some((p) => p.st === 'closed') ? 'closed' : s.parts.some((p) => p.st === 'unknown') ? 'unknown' : '')}`, 26, { x: X, w: W, col: '#4b5563' });
      } else {
        box(130); dot(String(++n), '#111827'); time(min); text(liftName(s), 34, { b: 1, x: X, w: W });
        text(s.k === 'dl' ? `↓ ${fmtN(s.hm)} m · ${t('planLiftDown')}` : `↑ ${fmtN(s.hm)} m${st(s.st)}`, 26, { x: X, w: W, col: '#4b5563' });
      }
      rule();
      if (!paused && s.d1 >= mid - 1) { paused = true; if (r.other) note('●', t('famMeet') + ': ' + r.pause.name + (r.at ? `, ${t('about', { t: atH(r, meetAtH(r)) })}` : ''), r.waitH > 1 / 60 ? t('famWait', { t: fmtDur(r.waitH * 3600000) }) : '', r.brk ? '45 min' : ''); else note('☕', t('planPause') + (r.pause ? ': ' + r.pause.name : ''), r.pause?.tip ? t('tip_' + r.pause.tip) : '', '45 min'); }
      while (tips.length && tips[0].d <= s.d1 + (s.k === 'run' ? 1 : 250)) { const q = tips.shift(); note('★', t('planTip') + ': ' + q.name, t('tip_' + q.id)); }
    }
  } else if (r.pois?.length) { page(); text(t('planOnWay'), 44, { b: 1 }); y += 10; for (const p of r.pois.slice(0, 20)) text(`${p.name}${p.ele ? ' (' + fmtN(p.ele) + ' m)' : ''}`, 30); }

  pages.forEach((c, i) => {
    const g = c.getContext('2d'); g.font = '400 20px system-ui, sans-serif'; g.fillStyle = '#6b7280';
    g.fillText(t('planPdfSos'), PDF_M, PDF_H - 62); g.fillText(`© OpenStreetMap contributors${r.live ? ' · ' + t('planSrc').split(/[.,]/)[0] + ' · LiftRadar (liftradar.eu), CC BY 4.0' : ''}`, PDF_M, PDF_H - 34);
    g.textAlign = 'right'; g.fillText(`${APP.name} · ${i + 1}/${pages.length}`, PDF_W - PDF_M, PDF_H - 62);
  });
  const jpgs = []; for (const c of pages) jpgs.push(new Uint8Array(await (await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.86))).arrayBuffer()));
  await saveFile(new File([pdfFile(jpgs)], fileName(title(r), '.pdf'), { type: 'application/pdf' }));
}

function drawPdfMap(x, r, X, Y, W, H) { // eigene Zeichnung: umliegende Pisten blass, die Route kräftig in Pink
  const rad1 = Math.cos(r.ll[0][1] * Math.PI / 180), b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of r.ll) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); }
  const k = Math.min((W - 110) / Math.max(1e-6, (b[2] - b[0]) * rad1), (H - 110) / Math.max(1e-6, b[3] - b[1])), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
  const P = (p) => [X + W / 2 + (p[0] - cx) * rad1 * k, Y + H / 2 - (p[1] - cy) * k];
  const line = (ll, col, w, dash = []) => { x.beginPath(); ll.forEach((p, i) => { const q = P(p); i ? x.lineTo(...q) : x.moveTo(...q); }); x.strokeStyle = col; x.lineWidth = w; x.setLineDash(dash); x.stroke(); x.setLineDash([]); };
  x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.fillStyle = '#f1f5f9'; x.fillRect(X, Y, W, H); x.lineCap = x.lineJoin = 'round';
  const pad = 0.05, near = (q) => q[2] > b[0] - pad && q[0] < b[2] + pad && q[3] > b[1] - pad && q[1] < b[3] + pad;
  x.globalAlpha = 0.35; for (const q of ROUTES.values()) if (q.kind === r.kind && near(q.b)) line(q.ll, r.kind === 'p' ? PISTE_COL[q.grade] : '#64748b', 3);
  if (r.kind === 'p') for (const l of LIFTS.values()) if (near(l.b)) line(l.ll, '#111', 2, [8, 6]);
  x.globalAlpha = 1;
  const segs = r.steps ? r.steps.map((s) => ({ lift: s.k !== 'run' && s.k !== 'walk', ll: lineAt(r, s.d0, s.d1) })).filter((s) => s.ll.length > 1) : [{ ll: r.ll }];
  for (const s of segs) line(s.ll, '#fff', 15);
  for (const s of segs) line(s.ll, ROUTE_COL, s.lift ? 5 : 8, s.lift ? [16, 12] : []);
  for (const s of segs) { // Pfeile in Fahrtrichtung
    let acc = 45; for (let i = 1; i < s.ll.length; i++) { const a = P(s.ll[i - 1]), c = P(s.ll[i]), d = Math.hypot(c[0] - a[0], c[1] - a[1]); acc += d; if (acc < 90 || !d) continue; acc = 0; x.save(); x.translate((a[0] + c[0]) / 2, (a[1] + c[1]) / 2); x.rotate(Math.atan2(c[1] - a[1], c[0] - a[0])); x.beginPath(); x.moveTo(-9, -11); x.lineTo(12, 0); x.lineTo(-9, 11); x.closePath(); x.fillStyle = '#8a0068'; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.stroke(); x.restore(); }
  }
  x.textAlign = 'center';
  let n = 0; const used = [];
  for (const s of r.steps || []) if (s.k !== 'run' && s.k !== 'walk') { // Nummern an den Talstationen, bei mehrfacher Benutzung nebeneinander
    let [a, c] = P(lineAt(r, s.d0, s.d1)[0] || r.ll[0]); while (used.some((u) => Math.hypot(u[0] - a, u[1] - c) < 36)) a += 36; used.push([a, c]);
    x.beginPath(); x.arc(a, c, 18, 0, 7); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 4; x.strokeStyle = ROUTE_COL; x.stroke(); x.font = '800 20px system-ui, sans-serif'; x.fillStyle = '#111'; x.fillText(++n, a, c + 7);
  }
  for (const q of [...(r.tips || []), ...(r.other ? [{ name: `${t('famMeet')}: ${r.pause.name}`, c: r.pause.c }] : [])]) { x.font = '700 22px system-ui, sans-serif'; const [a0, c] = P(q.c), half = x.measureText('★ ' + q.name).width / 2 + 10, a = Math.max(X + half, Math.min(X + W - half, a0)); x.lineWidth = 6; x.strokeStyle = '#fff'; x.strokeText('★ ' + q.name, a, c - 30); x.fillStyle = '#8a0068'; x.fillText('★ ' + q.name, a, c - 30); }
  if (!r.steps) { const [a, c] = P(r.ll[0]); x.beginPath(); x.arc(a, c, 16, 0, 7); x.fillStyle = '#16a34a'; x.fill(); x.lineWidth = 4; x.strokeStyle = '#fff'; x.stroke(); }
  x.textAlign = 'left';
  const m = 1000, px = m / 111320 * k; x.fillStyle = '#111'; x.fillRect(X + 24, Y + H - 28, px, 5); x.font = '400 20px system-ui, sans-serif'; x.fillText('1 km', X + 24, Y + H - 38); x.fillText('N ↑', X + W - 60, Y + 34);
  x.restore(); x.strokeStyle = '#cbd5e1'; x.lineWidth = 2; x.strokeRect(X, Y, W, H);
}
