#!/bin/bash
cd "$(dirname "$0")"
(sleep 1; xdg-open http://localhost:8888 >/dev/null 2>&1 || open http://localhost:8888 >/dev/null 2>&1) &
node dev-server.mjs
