#!/bin/sh
# Bir sayfayı resme çevirir: sh cek.sh logolar 1680 900 ["?koyu=1" cikti]
D=$(cd "$(dirname "$0")" && pwd -W)
"/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless=new --user-data-dir="$TEMP/velmor-cek" --no-first-run --hide-scrollbars --force-device-scale-factor=1 --window-size=$2,$3 --virtual-time-budget=2000 --screenshot="$D/${5:-$1}.png" "file:///$D/$1.html$4" 2>/dev/null
