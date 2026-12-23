#!/bin/bash
# 잔잔한 배경음악(만족한 「음악 C」: 따뜻한 일렉트릭 피아노, 2도 높고 산뜻하게). 사용: music.sh 저장할파일.wav
set -e; T=$(mktemp -d)/warm.wav
earshot make --sound bed/warm -o "$T"      # 글로 찾으면 다른 소리가 골라져서 정확한 이름으로 부른다
R=$(ffprobe -v error -show_entries stream=sample_rate -of csv=p=0 "$T")
ffmpeg -v error -y -i "$T" -af "asetrate=$R*1.12246,aresample=$R,atempo=1/1.12246,treble=g=3:f=4000" "$1"
