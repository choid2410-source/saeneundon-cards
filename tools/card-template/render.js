// 사용법: node render.js spec.json  → spec과 같은 폴더의 out/ 에 01.png, 02.png ... 저장
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const specPath = path.resolve(process.argv[2]);
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const outDir = path.join(path.dirname(specPath), spec.out || 'out');
  fs.mkdirSync(outDir, { recursive: true });
  const tpl = 'file://' + path.join(__dirname, 'card.html');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
  for (let i = 0; i < spec.cards.length; i++) {
    const card = { ...spec.cards[i] };
    if (card.image && !/^(file|https?|data):/.test(card.image)) card.image = 'file://' + path.resolve(path.dirname(specPath), card.image);
    if (card.type === 'step' && spec.cards[i].image) {
      const buf = fs.readFileSync(path.resolve(path.dirname(specPath), spec.cards[i].image));
      const iw = buf.readUInt32BE(16), ih = buf.readUInt32BE(20); // PNG IHDR
      if (!card.shotHeight) { const sc = Math.min(904 / iw, 1.3, 860 / ih); card.shotWidth = Math.round(iw * sc); card.shotHeight = Math.round(ih * sc); }
      const conv = b => b.px ? { ...b, x: b.px[0] / iw * 100, y: b.px[1] / ih * 100, w: (b.px[2] - b.px[0]) / iw * 100, h: (b.px[3] - b.px[1]) / ih * 100 } : b;
      // 강조 박스 여백: 글자에 테두리가 닿지 않게 기본 pad(원본 px)만큼 바깥으로 넓힘, 이미지 안으로 제한
      const pad = spec.boxPad ?? 10;
      const padBox = b => { const p = (b.pad ?? pad); const px = p / iw * 100, py = p / ih * 100;
        const x = Math.max(0, b.x - px), y = Math.max(0, b.y - py);
        return { ...b, x, y, w: Math.min(100 - x, b.w + (b.x - x) + px), h: Math.min(100 - y, b.h + (b.y - y) + py) }; };
      // 라벨이 캡처 위쪽 밖으로 나가 잘리면 박스 안쪽 왼쪽 위로 옮김(라벨 높이 약 60px)
      card.boxes = (card.boxes || []).map(conv).map(padBox).map(b => (b.label && !b.below && b.inside === undefined && b.y / 100 * card.shotHeight < 60) ? { ...b, inside: true } : b); card.blurs = (card.blurs || []).map(conv);
    }
    const data = { card, index: i + 1, total: spec.cards.length, asof: spec.asof || '2026년 12월 기준' };
    await page.addInitScript(d => { window.CARD = d; }, data);
    await page.goto(tpl);
    await page.evaluate(() => document.fonts.ready);
    const f = path.join(outDir, String(i + 1).padStart(2, '0') + '.png');
    await page.screenshot({ path: f });
    console.log('saved', f);
    // 점검: 박스 테두리 선이 지나가는 자리에 글자(진한 픽셀)가 있으면 경고
    if (card.type === 'step' && card.image && card.boxes?.length) {
      const warns = await page.evaluate(async (c) => {
        const img = new Image(); img.src = c.dataUrl; await img.decode();
        const W = img.naturalWidth, H = img.naturalHeight, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        const g = cv.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, W, H).data;
        const dark = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return 0; const i = (y * W + x) * 4; return (d[i] + d[i + 1] + d[i + 2]) / 3 < 150 ? 1 : 0; };
        const out = [];
        c.boxes.forEach((b, n) => {
          const x1 = b.x / 100 * W, y1 = b.y / 100 * H, x2 = x1 + b.w / 100 * W, y2 = y1 + b.h / 100 * H;
          const band = (x, y, vert) => [-4,-2,0,2,4].some(o => vert ? dark(x + o, y) : dark(x, y + o)); const edge = (name, pts) => { const vert = name === '왼쪽' || name === '오른쪽'; const hit = pts.filter(([x, y]) => band(x, y, vert)).length; if (hit / pts.length > 0.04) out.push(`박스 ${n + 1}(${b.label || ''}) ${name} 테두리가 글자와 겹칠 수 있음`); };
          const line = (ax, ay, bx, by) => { const k = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay))); return [...Array(k)].map((_, t) => [ax + (bx - ax) * t / k, ay + (by - ay) * t / k]); };
          edge('왼쪽', line(x1, y1, x1, y2)); edge('오른쪽', line(x2, y1, x2, y2)); edge('위', line(x1, y1, x2, y1)); edge('아래', line(x1, y2, x2, y2));
        });
        return out;
      }, { ...card, dataUrl: 'data:image/png;base64,' + fs.readFileSync(path.resolve(path.dirname(specPath), spec.cards[i].image)).toString('base64') });
      warns.forEach(w => console.log(`  ⚠ ${String(i + 1).padStart(2, '0')}.png: ${w}`));
    }
  }
  await browser.close();
})();
