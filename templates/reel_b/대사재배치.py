import json, subprocess, re, os, sys
DRAFT = os.path.expanduser('~/Movies/CapCut/User Data/Projects/com.lveditor.draft/1206 (7)')
SRC = os.path.expanduser('~/Library/Mobile Documents/com~apple~CloudDocs/새는돈/릴스/1207_통신미환급액_만화_빠른버전/1207_통신미환급액_만화_빠른_효과음.mp4')
OUT = sys.argv[1]
CHAR, NARR = float(sys.argv[2]), float(sys.argv[3])
GAP = 0.15

# srt start times per line (original video timeline)
SRT = {  # text prefix -> (srt_start, role)
 '통신사 옮긴': (3.30,'N'), '폰 바꾸면서': (5.19,'T'), '예전 통신사': (7.08,'P'), '남은 돈? 그런': (9.86,'T'),
 '해지할 때': (11.39,'P'), '남은 돈은 저절로': (13.88,'N'), '어디서 봐': (17.19,'T'), '스마트초이스': (18.12,'P'),
 '통신사 네 곳': (19.89,'N'), '1단계': (23.04,'N'), '2단계': (26.85,'N'), '3단계': (32.53,'N'),
 '오, 나 있었어': (36.39,'T'), '돈이 있을 때만': (37.56,'P'), '조회는 오전': (39.69,'N'), '부모님 폰도': (43.22,'P'),
 '지금 바로 전화': (44.99,'T'), '저장해 두고': (46.40,'N')}

d = json.load(open(f'{DRAFT}/draft_info.json'))
mats = {m['id']: m for m in d['materials']['audios']}
lines = []
for t in d['tracks']:
    if t['type'] != 'audio': continue
    for s in t['segments']:
        m = mats[s['material_id']]
        key = next(k for k in SRT if m['name'].startswith(k))
        lines.append(dict(name=m['name'], path=re.sub(r'^##_draftpath_placeholder_[^#]*_##', lambda _: DRAFT, m['path']), srt=SRT[key][0], role=SRT[key][1]))
lines.sort(key=lambda x: x['srt'])
assert len(lines) == 18

def bounds(p):
    dur = float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',p]))
    out = subprocess.run(['ffmpeg','-hide_banner','-i',p,'-af','silencedetect=n=-45dB:d=0.08','-f','null','-'],capture_output=True,text=True).stderr
    ss = [float(x) for x in re.findall(r'silence_start: ([0-9.]+)', out)]
    se = [float(x) for x in re.findall(r'silence_end: ([0-9.]+)', out)]
    a = se[0] if ss and ss[0] == 0 else 0.0
    b = ss[-1] if ss and (not se or se[-1] >= dur - 0.01) and ss[-1] > a else dur
    return max(0, a - 0.03), min(dur, b + 0.05)

shift = 0.0; prev_end = 0.0; pads = []  # (orig_cut_time, pad)
for L in lines:
    a, b = bounds(L['path'])
    sp = CHAR if L['role'] in 'PT' else NARR
    L['a'], L['b'], L['sp'] = a, b, sp
    L['len'] = (b - a) / sp
    want = L['srt'] + shift
    need = prev_end + GAP
    if need > want:
        pad = round(need - want, 3)
        pads.append((L['srt'], pad)); shift += pad; want = need
    L['start'] = want
    prev_end = want + L['len']
    print(f"{L['role']} srt {L['srt']:5.2f} -> {L['start']:6.2f}  len {L['len']:.2f}  pad_total {shift:.2f}  {L['name'][:20]}")

# video/audio segments with freeze pads
cuts = [0.0] + [c for c, _ in pads] + [None]
fc = []; n = len(cuts) - 1
for i in range(n):
    s, e = cuts[i], cuts[i+1]
    trim = f"trim=start={s}" + (f":end={e}" if e is not None else '')
    atrim = f"atrim=start={s}" + (f":end={e}" if e is not None else '')
    pad = pads[i][1] if i < len(pads) else 0
    v = f"[0:v]{trim},setpts=PTS-STARTPTS" + (f",tpad=stop_mode=clone:stop_duration={pad}" if pad else '') + f"[v{i}]"
    au = f"[0:a]{atrim},asetpts=PTS-STARTPTS,aresample=48000" + (f",apad=pad_dur={pad}" if pad else '') + f"[a{i}]"
    fc += [v, au]
fc.append(''.join(f'[v{i}][a{i}]' for i in range(n)) + f'concat=n={n}:v=1:a=1[vout][bg]')
inputs = ['-i', SRC]
for j, L in enumerate(lines):
    inputs += ['-i', L['path']]
    ms = int(round(L['start'] * 1000))
    fc.append(f"[{j+1}:a]atrim=start={L['a']}:end={L['b']},asetpts=PTS-STARTPTS,aresample=48000,atempo={L['sp']},adelay={ms}|{ms}[t{j}]")
fc.append('[bg]' + ''.join(f'[t{j}]' for j in range(len(lines))) + f'amix=inputs={len(lines)+1}:normalize=0:duration=first,alimiter=limit=0.95[aout]')
cmd = ['ffmpeg','-y','-hide_banner','-loglevel','error'] + inputs + ['-filter_complex',';'.join(fc),'-map','[vout]','-map','[aout]',
       '-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-r','30','-c:a','aac','-b:a','192k','-movflags','+faststart',OUT]
subprocess.run(cmd, check=True)
print('total pad', round(shift,2))
