#!/usr/bin/env bash
# Run as the desktop user. Only Tailscale and boot persistence need sudo.
set -euo pipefail
cd "$(dirname "$(realpath "$0")")"
unit=carts-skybound.service
data="$HOME/.local/share/carts-skybound"
units="$HOME/.config/systemd/user"
target=http://127.0.0.1:39731
fail(){ echo "$*" >&2; exit 1; }
health(){ curl --max-time 3 -fsS "$target/health" | grep -q '"protocol":1'; }
links(){
  local name
  name=$(sudo tailscale status --json | python3 -c 'import json,sys;print(json.load(sys.stdin)["Self"]["DNSName"].rstrip(".").lower())')
  [[ "$name" =~ ^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$ ]] || fail "Enable MagicDNS on your tailnet and retry."
  echo "Bookmark this game link and use Copy Link in the lobby"
  echo "https://kanishkfinds.github.io/carts-skybound/#host=$name"
  echo "Check from mobile data at https://$name:8443/health"
}
[[ $EUID -ne 0 ]] || fail "Run as your normal Linux user without sudo."
case "${1:-start}" in
  status)
    systemctl --user is-active "$unit" || fail "Server offline. Run bash start-server.sh logs"
    health || fail "Health check failed"
    echo "Local match server healthy"
    journalctl --user -u "$unit" --no-pager -n 1 -o cat --grep="connections, " || true
    sudo tailscale funnel status
    links
    exit ;;
  logs) exec journalctl --user -u "$unit" -n 50 --no-pager ;;
  stop)
    sudo tailscale funnel --https=8443 "$target" off
    systemctl --user disable --now "$unit"
    exit ;;
  start) ;;
  *) fail "Usage: bash start-server.sh [start|status|logs|stop]" ;;
esac
for tool in systemctl loginctl curl python3 sudo; do
  command -v "$tool" >/dev/null || fail "Install $tool and retry."
done
systemctl --user show-environment >/dev/null || fail "Run in a logged-in Linux desktop session with systemd."
if ! command -v npm >/dev/null; then
  command -v apt-get >/dev/null || fail "Install Node.js 22+ with npm, then retry."
  sudo apt-get update
  sudo apt-get install nodejs npm
fi
mkdir -p "$data/server" "$data/dist" "$units"
if ! node -e 'process.exit(Number(process.versions.node.split(".")[0])<22?1:0)' 2>/dev/null; then
  echo "Installing a private Node 22 runtime for CARTS"
  npm install --prefix "$data/runtime" --no-audit --no-fund node@22
  export PATH="$data/runtime/node_modules/.bin:$PATH"
fi
node_bin=$(command -v node)
if ! command -v tailscale >/dev/null; then
  echo 'Tailscale is required. Install from https://tailscale.com/install.sh? [y/N]'
  read -r yes
  [[ "$yes" =~ ^[Yy]$ ]] || fail "Install Tailscale and retry."
  curl -fsSL https://tailscale.com/install.sh | sh
fi
sudo systemctl enable --now tailscaled
if ! sudo tailscale status --json | python3 -c 'import json,sys;sys.exit(json.load(sys.stdin).get("BackendState")!="Running")'; then
  sudo tailscale up
fi
# Never make a pre-existing private Serve site public.
sudo tailscale serve status --json | python3 -c '
import json,sys
cfg=json.load(sys.stdin) or {}
if "8443" in (cfg.get("TCP") or {}):
    sites=[v for k,v in (cfg.get("Web") or {}).items() if k.endswith(":8443")]
    expected={"/":{"Proxy":"http://127.0.0.1:39731"}}
    if len(sites)!=1 or sites[0].get("Handlers")!=expected:
        sys.exit("Tailscale port 8443 already in use. Leaving it unchanged.")
'
cp server/package*.json "$data/server/"
npm ci --prefix "$data/server" --omit=dev --ignore-scripts --no-audit --no-fund
cp server/index.js "$data/server/"
cp dist/engine.js "$data/dist/"
cat > "$units/$unit" <<UNIT
[Unit]
Description=CARTS Skybound match server
StartLimitIntervalSec=60
StartLimitBurst=6
[Service]
WorkingDirectory=%h/.local/share/carts-skybound
Environment=PORT=39731
Environment=CARTS_MONITOR=1
Environment=BIND_ADDRESS=127.0.0.1
Environment=ALLOWED_ORIGINS=https://kanishkfinds.github.io
ExecStart="$node_bin" server/index.js
Restart=always
RestartSec=5
NoNewPrivileges=true
UMask=0077
[Install]
WantedBy=default.target
UNIT
sudo loginctl enable-linger "$(id -un)"
systemctl --user daemon-reload
systemctl --user enable "$unit"
systemctl --user restart "$unit"
for attempt in {1..20}; do
  sleep .5
  if health 2>/dev/null && systemctl --user is-active --quiet "$unit"; then break; fi
done
systemctl --user is-active --quiet "$unit" && health || fail "Server failed to start. Run bash start-server.sh logs"
echo "Publishing the game API on Tailscale Funnel HTTPS port 8443. Follow any approval link shown."
sudo tailscale funnel --bg --https=8443 "$target"
links
