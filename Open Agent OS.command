#!/bin/zsh
set -eu
if [[ -d "$HOME/Applications/Agent OS.app" ]]; then exec open "$HOME/Applications/Agent OS.app"; fi
cd "${0:A:h}"
export PATH="/opt/homebrew/opt/node@24/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
url=http://localhost:47821
if curl --silent --fail "$url/api/status" | grep -q '"rev"'; then
  open "$url"
else
  (for i in {1..40}; do
    if curl --silent --fail "$url/api/status" | grep -q '"rev"'; then open "$url"; exit; fi
    sleep .25
  done) &
  exec node server.mjs
fi
