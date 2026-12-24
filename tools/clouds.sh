#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
c++ -O3 -ffast-math -std=c++17 tools/clouds.cpp -o "$dir/clouds"
"$dir/clouds" | python3 -c 'from PIL import Image; import sys; Image.frombytes("RGB",(8192,1536),sys.stdin.buffer.read()).save("assets/sky.jpg",quality=92,subsampling=0,optimize=True)'
