# 만화 릴스 틀 (comic2)

## 만들기
```
node render_comic2.js <폴더>/comic.json   # → <폴더>/reel/body.mp4, cues.json, sfx.json
```
- 필요한 것: Node + Playwright(Chromium), ffmpeg, python3. 글꼴은 ../card-template/assets/Pretendard.
- 장면 그림(comics/scenes/*.jpg)은 GPT Image 2.6로 생성(글자 없음). 한글은 이 틀에서 얹는다.

## comic.json 주요 값
- `scenes[]`: `image`+`bubbles[]`(who, x, y, w, tail, text, `<b>`=형광펜 강조) 또는 `shot`(캡처, zoom, origin, boxes[%])
- `narr`: 하단 설명(A안: 가운데 정렬 흰 글씨, 박스 없음, 강조는 주황). `step`: 단계 라벨
- `say`: 내레이터가 읽을 문장(없으면 narr 글자 그대로). `narrFirst`: 그 장면은 내레이션 먼저(첫 장면 갈고리)
- `fast: true`: 빠른 템포(대사 사이 빈 구간 없음, 장면 줌·말풍선 팝·화면 전환, mix_sfx.py가 팝·휙·딩 효과음 합성해 오디오로 넣음)
- `vc`/`vn`: 글자당 초(캐릭터 0.12, 내레이터 0.11 기본). 목소리 배속을 바꾸면 같이 조정

## 완성 순서
1. 컨테이너에서 body.mp4 렌더 → 저장소 작업 브랜치 2026-12/reels/<주제>/에 올림
2. 맥에서 raw 주소로 받아 ffmpeg로 `intro_leak_v2 앞 3초 + body + outro_bookmark` (인트로·아웃트로는 무음 오디오 붙여 concat)
3. cues.json → 화자별 SRT 3개(피기·토리·내레이션, 인트로 3초 더한 시간)
4. 캡컷(맥)에서 음성 넣기 → iCloud 새는돈/릴스/에 내보내기
