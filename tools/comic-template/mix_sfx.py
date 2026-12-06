# 효과음(팝·휙·딩)을 ffmpeg로 합성해 body.mp4에 소리 트랙으로 섞는다. 사용: python3 mix_sfx.py body.mp4 sfx.json
import json, subprocess, sys, os
vid, js = sys.argv[1], sys.argv[2]; ev = json.load(open(js))
src = {
 'pop':   "aevalsrc='0.5*sin(2*PI*(500+3500*t)*t)*exp(-28*t)':d=0.15:s=44100",
 'whoosh':"anoisesrc=d=0.32:c=pink:a=0.5:r=44100,bandpass=f=1400:w=1800,afade=t=in:d=0.12,afade=t=out:st=0.14:d=0.18",
 'ding':  "aevalsrc='0.32*sin(2*PI*1320*t)*exp(-7*t)+0.16*sin(2*PI*1980*t)*exp(-9*t)':d=0.6:s=44100",
}
dur = float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',vid]).decode())
parts=[]; labels=[]
for k,e in enumerate(ev):
    ms=int(e['at']*1000)
    parts.append(f"{src[e['type']]},aformat=channel_layouts=stereo,adelay={ms}|{ms}[a{k}]"); labels.append(f"[a{k}]")
parts.append(f"anullsrc=r=44100:cl=stereo:d={dur}[base]")
fc=";".join(parts)+";[base]"+"".join(labels)+f"amix=inputs={len(labels)+1}:normalize=0,volume=0.8,atrim=0:{dur}[aout]"
tmp=vid.replace('.mp4','_sfx.mp4')
subprocess.check_call(['ffmpeg','-y','-loglevel','error','-i',vid,'-filter_complex',fc,'-map','0:v','-map','[aout]','-c:v','copy','-c:a','aac','-b:a','160k',tmp])
os.replace(tmp,vid)
