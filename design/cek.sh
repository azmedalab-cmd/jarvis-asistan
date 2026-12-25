#!/bin/sh
# Bir sayfayı resme çevirir: sh cek.sh logolar 1680 900
D=$(cd "$(dirname "$0")" && pwd -W)
"/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless=new --user-data-dir="$TEMP/velmor-cek" --no-first-run --hide-scrollbars --force-device-scale-factor=1 --window-size=$2,$3 --virtual-time-budget=2000 --screenshot="$D/$1.png" "file:///$D/$1.html" 2>/dev/null
