// 만화 릴스 렌더: node render_comic.js <폴더>/comic.json → <폴더>/reel/body.mp4 + <폴더>/reel/cut_N.png(스레드용 컷)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
(async () => {
  const sp = path.resolve(process.argv[2]), dir = path.dirname(sp), S = JSON.parse(fs.readFileSync(sp, 'utf8'));
  S.panels.forEach(p => (p.items || []).forEach(it => { if (it.src && !/^(file|data|https?):/.test(it.src)) it.src = 'file://' + path.resolve(dir, it.src); }));
  if (S.mascotDir && !/^(file|https?):/.test(S.mascotDir)) S.mascotDir = 'file://' + path.resolve(dir, S.mascotDir);
  const out = path.join(dir, 'reel'), fr = '/tmp/comic_' + Date.now(); fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(fr);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.addInitScript(d => { window.COMIC = d; }, S);
  await p.goto('file://' + path.join(__dirname, 'comic.html'));
  await p.evaluate(() => document.fonts.ready); await p.evaluate(() => Promise.all([...document.images].map(i => i.decode().catch(() => {}))));
  await p.evaluate(() => document.getAnimations().forEach(a => a.pause()));
  const total = await p.evaluate(() => window.TOTAL), n = Math.round(total * 30);
  for (let f = 0; f < n; f++) { await p.evaluate(t => document.getAnimations().forEach(a => a.currentTime = t), f * 1000 / 30); await p.screenshot({ path: path.join(fr, String(f).padStart(4, '0') + '.png') }); }
  // 컷별 정지 이미지(스레드·미리보기용)
  await p.evaluate(() => { document.getAnimations().forEach(a => a.finish()); document.getAnimations().forEach(a => a.cancel()); });
  await p.setViewportSize({ width: 1080, height: 6000 });
  for (let i = 0; i < S.panels.length; i++) { const el = await p.$('#p' + i); await el.screenshot({ path: path.join(out, `cut_${i + 1}.png`) }); }
  await b.close();
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(fr, '%04d.png'), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', path.join(out, 'body.mp4')]);
  console.log('saved', path.join(out, 'body.mp4'), total.toFixed(1) + 's');
})();
