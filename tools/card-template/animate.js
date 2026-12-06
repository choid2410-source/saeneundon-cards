// 카드뉴스 → 릴스 본편 (크레딧 0, 템플릿 애니메이션)
// 사용법: node animate.js spec.json → spec 폴더의 reel/ 에 body.mp4 (1080x1920, 30fps, 무음)
// 효과: 제목·설명 차례로 등장, 주황 강조 글씨는 왼쪽부터 써지며 형광펜 밑줄, 주황 네모칸은 테두리가 그려지고 라벨이 톡 튀어나옴
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const FPS = 30;
const DUR = { cover: 5, step: 5.5, list: 6, outro: 4.5 };  // 장당 최소 길이(초)
const HOLD = 3;  // 애니메이션이 다 끝난 뒤 읽을 시간(초)
const CSS = `
.pager,.swipe{display:none!important}
.kicker,h1,h2,.desc,.sub,.shot,.outro img.big,.cta,.follow,.list li{animation:rise .45s cubic-bezier(.2,.8,.3,1) both}
.kicker{animation-delay:0s} h1,h2{animation-delay:.15s} .sub,.desc{animation-delay:.35s} .shot{animation-delay:.45s}
.outro img.big{animation:pop .5s cubic-bezier(.3,1.6,.5,1) both}.cta{animation-delay:.9s}.follow{animation-delay:1.1s}
@keyframes rise{from{opacity:0;transform:translateY(40px)}to{opacity:1;transform:none}}
@keyframes pop{from{opacity:0;transform:scale(.5)}to{opacity:1;transform:none}}
em{display:inline-block;position:relative;clip-path:inset(-20% 100% -20% 0);animation:write .55s steps(12,end) var(--d,.8s) forwards}
em::after{content:'';position:absolute;left:0;right:0;bottom:.06em;height:.2em;background:rgba(255,138,61,.35);border-radius:6px;transform:scaleX(0);transform-origin:left;animation:mark .4s ease-out calc(var(--d,.8s) + .5s) forwards;z-index:-1}
@keyframes write{to{clip-path:inset(-20% -5% -20% 0)}}
@keyframes mark{to{transform:scaleX(1)}}
.box{border-color:transparent!important;box-shadow:none!important}
.box svg{position:absolute;left:-8px;top:-8px;width:calc(100% + 16px);height:calc(100% + 16px);overflow:visible}
.box rect{fill:none;stroke:#FF8A3D;stroke-width:8;stroke-dasharray:1;stroke-dashoffset:1;animation:draw .6s ease-in-out var(--d) forwards}
.box .glow{position:absolute;inset:-8px;border-radius:18px;box-shadow:0 0 0 6px rgba(255,138,61,.25);opacity:0;animation:fade .3s ease-out calc(var(--d) + .55s) forwards}
.box .tag{opacity:0;animation:tagpop .35s cubic-bezier(.3,1.6,.5,1) calc(var(--d) + .5s) forwards}
@keyframes draw{to{stroke-dashoffset:0}} @keyframes fade{to{opacity:1}}
@keyframes tagpop{from{opacity:0;scale:.6}to{opacity:1;scale:1}}
`;
(async () => {
  const specPath = path.resolve(process.argv[2]);
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const dir = path.dirname(specPath), outDir = path.join(dir, 'reel'), tmp = '/tmp/reel_' + Date.now();
  fs.mkdirSync(outDir, { recursive: true }); fs.mkdirSync(tmp, { recursive: true });
  const shotsDir = path.join(dir, spec.out || 'out');
  // render.js가 계산한 박스 좌표를 그대로 쓰기 위해 render.js 로직 재사용: 카드 데이터 만들기
  const browser = await chromium.launch();
  const clips = [];
  for (let i = 0; i < spec.cards.length; i++) {
    const card = { ...spec.cards[i] };
    if (card.type === 'step' && card.image) {
      const buf = fs.readFileSync(path.resolve(dir, card.image)); const iw = buf.readUInt32BE(16), ih = buf.readUInt32BE(20);
      card.image = 'file://' + path.resolve(dir, card.image);
      if (!card.shotHeight) { const sc = Math.min(904 / iw, 1.3, 860 / ih); card.shotWidth = Math.round(iw * sc); card.shotHeight = Math.round(ih * sc); }
      const conv = b => b.px ? { ...b, x: b.px[0] / iw * 100, y: b.px[1] / ih * 100, w: (b.px[2] - b.px[0]) / iw * 100, h: (b.px[3] - b.px[1]) / ih * 100 } : b;
      const pad = spec.boxPad ?? 10;
      const padBox = b => { const p = (b.pad ?? pad); const px = p / iw * 100, py = p / ih * 100; const x = Math.max(0, b.x - px), y = Math.max(0, b.y - py); return { ...b, x, y, w: Math.min(100 - x, b.w + (b.x - x) + px), h: Math.min(100 - y, b.h + (b.y - y) + py) }; };
      card.boxes = (card.boxes || []).map(conv).map(padBox).map(b => (b.label && !b.below && b.inside === undefined && b.y / 100 * card.shotHeight < 60) ? { ...b, inside: true } : b);
      card.blurs = (card.blurs || []).map(conv);
    }
    const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
    await page.addInitScript(d => { window.CARD = d; }, { card, index: i + 1, total: spec.cards.length, asof: spec.asof || '2026년 12월 기준' });
    await page.goto('file://' + path.join(__dirname, 'card.html'));
    await page.addStyleTag({ content: CSS });
    await page.evaluate(() => {
      document.querySelectorAll('.list li').forEach((e, k) => e.style.animationDelay = (0.5 + k * 0.35) + 's');
      document.querySelectorAll('em').forEach((e, k) => e.style.setProperty('--d', (0.7 + k * 0.35) + 's'));
      document.querySelectorAll('.box').forEach((b, k) => {
        b.style.setProperty('--d', (1.0 + k * 0.7) + 's');
        b.insertAdjacentHTML('afterbegin', '<span class="glow"></span><svg><rect x="4" y="4" rx="18" pathLength="1" width="calc(100% - 8px)" height="calc(100% - 8px)"/></svg>');
      });
    });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => Promise.all([...document.images].map(im => im.decode().catch(() => {}))));
    await page.evaluate(() => document.getAnimations().forEach(a => a.pause()));
    const nBox = card.boxes?.length || 0;
    const dur = Math.max(DUR[card.type] || 5, 1.0 + nBox * 0.7 + 0.9 + HOLD);
    const n = Math.round(dur * FPS), fdir = path.join(tmp, 'c' + i); fs.mkdirSync(fdir);
    for (let f = 0; f < n; f++) {
      await page.evaluate(t => document.getAnimations().forEach(a => a.currentTime = t), f * 1000 / FPS);
      await page.screenshot({ path: path.join(fdir, String(f).padStart(4, '0') + '.png') });
    }
    await page.close();
    const bg = (card.type === 'cover' || card.type === 'outro') ? '0x1F3A5F' : '0xF7F4EE';
    const clip = path.join(tmp, 'c' + i + '.mp4');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(fdir, '%04d.png'), '-vf', `pad=1080:1920:0:285:color=${bg},format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', clip]);
    clips.push(clip); console.log('card', i + 1, dur.toFixed(1) + 's');
  }
  await browser.close();
  fs.writeFileSync(path.join(tmp, 'list.txt'), clips.map(c => `file '${c}'`).join('\n'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'list.txt'), '-c', 'copy', path.join(outDir, 'body.mp4')]);
  console.log('saved', path.join(outDir, 'body.mp4'));
})();
