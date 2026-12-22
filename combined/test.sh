set -e
node build.js
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node tests/panel.js "$@"
