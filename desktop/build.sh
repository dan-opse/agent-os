#!/bin/zsh
set -eu
cd "${0:A:h}"
dest="$PWD/build/Agent OS.app/Contents"
mkdir -p "$dest/MacOS" "$dest/Resources"
swiftc main.swift -o "$dest/MacOS/AgentOS"
cp Info.plist "$dest"
cp icons/Orbit/Eclipse.icns "$dest/Resources/Eclipse.icns"
codesign --force --sign - "${dest:h}"
