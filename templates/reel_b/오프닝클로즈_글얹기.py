"""첫 장면 갈고리 + 마지막 장면 저장 문구 얹기 템플릿 (B안: 그림 아래 자막 자리, 박스 없음).
사용: python3 caption_overlay.py 설정.json 입력.mp4 출력.mp4
설정.json 예:
{"trim": {"start": 3.15, "end": 52.75},
 "cards": [
  {"start": 0.0, "end": 1.8, "lines": ["해지한 통신사,", "[내 돈] 남아 있을 수도?"]},
  {"start": 43.6, "end": 99, "lines": ["[저장]해 두고", "부모님께도 보내 주세요"]}
]}
- trim: 입력 영상에서 남길 구간(초). 없으면 전체. 카드 시간은 잘린 뒤 기준.
- 카드는 그림 카드 아래 남색 영역(AREA)을 덮고(화면 속 원래 자막 가림) 그 가운데에 글자를 넣음.
- 카드별 옵션: size(기본 96). [ ] 안 글자는 주황색. end가 영상보다 길면 끝까지.
- 0초에 시작하는 카드는 페이드 없이 첫 프레임부터 또렷하게(썸네일용).
"""
import json, subprocess, sys, os, tempfile
from PIL import Image, ImageDraw, ImageFont

NAVY, ORANGE, WHITE = (31, 58, 95), (255, 138, 61), (255, 255, 255)
FONT = os.path.expanduser('~/Library/Fonts/Pretendard-ExtraBold.otf')
W, H = 1080, 1920
AREA = (1404, 1800)        # 그림 카드 아래 ~ 하단 출처 문구 위 (덮는 영역)
TEXT_CENTER = 1592         # 글자 덩어리 세로 중심
SIZE, TRACK, LEADING = 96, -0.025, 1.3   # 글자 크기, 자간(글자 크기 대비), 행간(글자 크기 배수)

def parse(line):
    parts, buf, hi = [], '', False
    for ch in line:
        if ch in '[]':
            if buf: parts.append((buf, hi)); buf = ''
            hi = ch == '['
        else:
            buf += ch
    if buf: parts.append((buf, hi))
    return parts

def card(lines, path, size=SIZE):
    font = ImageFont.truetype(FONT, size)
    tr, lh = size * TRACK, size * LEADING
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle([0, AREA[0], W, AREA[1]], fill=NAVY + (255,))
    rows = [parse(l) for l in lines]
    text = lambda r: ''.join(t for t, _ in r)
    widths = [sum(font.getlength(c) for c in text(r)) + tr * (len(text(r)) - 1) for r in rows]
    gt, gb = font.getbbox('한값?')[1], font.getbbox('한값?')[3]   # 실제 글자 높이로 세로 가운데 맞춤
    block = lh * (len(rows) - 1) + (gb - gt)
    y = TEXT_CENTER - block / 2
    for r, w in zip(rows, widths):
        x = (W - w) / 2
        for t, hi in r:
            for ch in t:
                d.text((x, y - gt), ch, font=font, fill=ORANGE if hi else WHITE)
                x += font.getlength(ch) + tr
        y += lh
    img.save(path)

def main(cfg, src, out):
    conf = json.load(open(cfg)); cards = conf['cards']; tr = conf.get('trim')
    tmp = tempfile.mkdtemp()
    args = (['-ss', str(tr['start']), '-to', str(tr['end'])] if tr else []) + ['-i', src]
    fc, last = [], '[0:v]'
    for i, c in enumerate(cards):
        p = f'{tmp}/card{i}.png'; card(c['lines'], p, c.get('size', SIZE))
        args += ['-loop', '1', '-i', p]
        s, e = c['start'], c['end']
        fade = f",fade=in:st={s}:d=0.25:alpha=1" if s > 0 else ''
        fc.append(f"[{i+1}:v]format=rgba{fade},setpts=PTS[c{i}]")
        fc.append(f"{last}[c{i}]overlay=0:0:shortest=1:enable='between(t,{s},{e})'[o{i}]")
        last = f'[o{i}]'
    af = 'afade=t=in:d=0.05' + (f",afade=t=out:st={tr['end']-tr['start']-0.3:.2f}:d=0.3" if tr else '')
    cmd = ['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error'] + args + ['-filter_complex', ';'.join(fc),
           '-map', last, '-map', '0:a', '-af', af, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p',
           '-r', '30', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out]
    subprocess.run(cmd, check=True)

if __name__ == '__main__':
    main(*sys.argv[1:4])
