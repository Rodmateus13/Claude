#!/bin/bash
# Ferramentas: RTK, Graphify, Headroom, Ponytail, Context Mode, REA + Ghidra
export PATH="$HOME/.local/bin:$HOME/.cargo/bin:/opt/node22/bin:$PATH"
export JAVA_HOME=/usr/lib/jvm/java-25-openjdk-amd64
G=ghidra_12.2_PUBLIC
if ! command -v rtk >/dev/null; then
  curl -fsSL https://github.com/rtk-ai/rtk/releases/latest/download/rtk-x86_64-unknown-linux-musl.tar.gz | tar -xz -C /usr/local/bin rtk
fi
rtk init -g --auto-patch || true
uv tool install graphifyy || true
graphify install --platform claude || true
uv tool install --python 3.12 "headroom-ai[proxy]" || true
claude plugin marketplace add DietrichGebert/ponytail || true
claude plugin install ponytail@ponytail || true
claude plugin marketplace add mksglu/context-mode || true
claude plugin install context-mode@context-mode || true
[ -d $JAVA_HOME ] || apt-get install -y openjdk-25-jdk-headless || (apt-get update && apt-get install -y openjdk-25-jdk-headless)
if [ ! -d /opt/$G ]; then
  curl -fsSL -o /tmp/g.zip https://github.com/NationalSecurityAgency/ghidra/releases/download/Ghidra_12.2_build/${G}_20261016.zip
  unzip -q /tmp/g.zip -d /opt && rm /tmp/g.zip
fi
npm i -g rea-agents@latest
rea config --set GHIDRA_INSTALL_DIR=/opt/$G
rea setup --client claude_code --yes >/dev/null
exit 0
