#!/bin/sh
# Cross-build from Linux or WSL. Needs nasm and binutils-mingw-w64-x86-64,
# plus mingw-w64-x86-64-dev for the import libraries.
# Usage: ./build.sh 01-exit [exercise|solution]
set -e
cd "$(dirname "$0")"
lesson=$1
kind=${2:-exercise}
if [ ! -f "lessons/$lesson/$kind.asm" ]; then
    echo "Usage: ./build.sh LESSON [exercise|solution]"
    ls lessons
    exit 1
fi
subsystem=windows
case $lesson in 00-*|01-*) subsystem=console ;; esac
mkdir -p bin
out=bin/$lesson-$kind
nasm -f win64 -I inc/ "lessons/$lesson/$kind.asm" -o "$out.obj"
x86_64-w64-mingw32-ld -e start --subsystem $subsystem -o "$out.exe" "$out.obj" \
    -L/usr/x86_64-w64-mingw32/lib -lkernel32 -luser32 -lgdi32
echo "Built $out.exe"
