// 만화 릴스 v2: node render_comic2.js <폴더>/comic.json → <폴더>/reel/body.mp4 + scene_N.png
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
(async () => {
  const sp = path.resolve(process.argv[2]), dir = path.dirname(sp), S = JSON.parse(fs.readFileSync(sp, 'utf8'));
  const abs = s => /^(file|data|https?):/.test(s) ? s : 'file://' + path.resolve(dir, s);
  S.scenes.forEach(s => { if (s.image) s.image = abs(s.image); if (s.shot) s.shot.src = abs(s.shot.src); });
  const out = path.join(dir, 'reel'), fr = '/tmp/comic2_' + Date.now(); fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(fr);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.addInitScript(d => { window.COMIC = d; }, S);
  await p.goto('file://' + path.join(__dirname, 'comic2.html'));
  await p.evaluate(() => document.fonts.ready); await p.evaluate(() => Promise.all([...document.images].map(i => i.decode().catch(() => {}))));
  await p.evaluate(() => document.getAnimations().forEach(a => a.pause()));
  const cues = await p.evaluate(() => window.CUES); fs.writeFileSync(path.join(out, 'cues.json'), JSON.stringify(cues, null, 1));
  const sfx = await p.evaluate(() => window.SFX || []); fs.writeFileSync(path.join(out, 'sfx.json'), JSON.stringify(sfx));
  const total = await p.evaluate(() => window.TOTAL), n = Math.round(total * 30);
  for (let f = 0; f < n; f++) { await p.evaluate(t => document.getAnimations().forEach(a => a.currentTime = t), f * 1000 / 30); await p.screenshot({ path: path.join(fr, String(f).padStart(4, '0') + '.png'), type: 'png' }); }
  await b.close();
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(fr, '%04d.png'), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', path.join(out, 'body.mp4')]);
  if (sfx.length) execFileSync('python3', [path.join(__dirname, 'mix_sfx.py'), path.join(out, 'body.mp4'), path.join(out, 'sfx.json')]);
  console.log('saved', path.join(out, 'body.mp4'), total.toFixed(1) + 's');
})();
