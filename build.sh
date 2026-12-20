set -e
mkdir -p dist
cp -r index.html styles.css *.js *.json *.hocon LICENSE README.md runtime bridge .well-known dist/
cat _chunks/bundle.* > dist/runtime/generated/agent-runner.bundle.js
cat _chunks/ui.* > dist/runtime/ui.js
wc -c dist/runtime/generated/agent-runner.bundle.js dist/runtime/ui.js
ls dist
