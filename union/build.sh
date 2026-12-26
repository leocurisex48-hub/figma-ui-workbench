#!/bin/sh
set -eu
cd "$(dirname "$0")"
node -e 'require("./cocos-ui-workbench/node-runtime")()'
base=cocos-ui-workbench/automation/modules/p01
npm ci --prefix "$base" --ignore-scripts --no-audit --no-fund
# Only load the reviewed Darwin ARM64 binding from this package.
cp arm64-binding.js "$base/node_modules/@napi-rs/canvas/js-binding.js"
node -e 'require("./cocos-ui-workbench/automation/preflight")()'
node build.js
