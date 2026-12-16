#!/bin/zsh
set -eu
cd "${0:A:h}"
if [[ -x /Library/Developer/CommandLineTools/usr/bin/swiftc ]]; then export DEVELOPER_DIR=/Library/Developer/CommandLineTools; fi
export MACOSX_DEPLOYMENT_TARGET=14.0
out="${AGENTOS_BUILD_DIR:-$PWD/build}"
mkdir -p "$out"
stage=$(mktemp -d "${TMPDIR:-/tmp}/ultron.XXXXXX")
dest="$stage/Agent OS.app/Contents"
mkdir -p "$dest/MacOS" "$dest/Resources"
swiftc -module-cache-path "${TMPDIR:-/tmp}/agentos-swift-cache" main.swift Ultron.swift -o "$dest/MacOS/AgentOS"
cp -X Info.plist "$dest"
cp -X icons/Orbit/Eclipse.icns "$dest/Resources/Eclipse.icns"
xattr -cr "${dest:h}"
codesign --force --sign - "${dest:h}"
codesign --verify --strict "${dest:h}"
ditto --noextattr "${dest:h}" "$out/Agent OS.app"
codesign --verify "$out/Agent OS.app"
