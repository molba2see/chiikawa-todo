#!/bin/bash
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
curl -fsSLO https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt
node_archive=$(awk '$2 ~ /^node-v24\..*-linux-arm64.tar.xz$/ {print $2;exit}' SHASUMS256.txt)
test -n "$node_archive"
curl -fsSLO "https://nodejs.org/dist/latest-v24.x/$node_archive"
grep " $node_archive$" SHASUMS256.txt | sha256sum -c -
install -d /opt/chiikawa-node
tar -xJf "$node_archive" --strip-components=1 -C /opt/chiikawa-node
curl -fsSLO https://github.com/caddyserver/caddy/releases/download/v2.11.7/caddy_2.11.7_linux_arm64.tar.gz
curl -fsSLO https://github.com/caddyserver/caddy/releases/download/v2.11.7/caddy_2.11.7_checksums.txt
grep ' caddy_2.11.7_linux_arm64.tar.gz$' caddy_2.11.7_checksums.txt | sha512sum -c -
tar -xzf caddy_2.11.7_linux_arm64.tar.gz caddy
install -m 755 caddy /usr/local/bin/caddy
id chiikawa >/dev/null 2>&1 || useradd --system --home /var/lib/chiikawa --shell /sbin/nologin chiikawa
id caddy >/dev/null 2>&1 || useradd --system --home /var/lib/caddy --shell /sbin/nologin caddy
install -d -o chiikawa -g chiikawa -m 700 /var/lib/chiikawa /var/lib/chiikawa/backups
install -d -o caddy -g caddy -m 750 /var/lib/caddy
install -d -m 755 /opt/chiikawa /etc/caddy
cat >/etc/systemd/system/chiikawa.service <<'UNIT'
[Unit]
Description=Chiikawa todo application
After=network-online.target
Wants=network-online.target
[Service]
User=chiikawa
Group=chiikawa
WorkingDirectory=/opt/chiikawa
EnvironmentFile=/etc/chiikawa.env
ExecStart=/opt/chiikawa-node/bin/node /opt/chiikawa/server.mjs
Restart=on-failure
RestartSec=3
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/var/lib/chiikawa
MemoryMax=300M
[Install]
WantedBy=multi-user.target
UNIT
cat >/etc/systemd/system/caddy.service <<'UNIT'
[Unit]
Description=Caddy HTTPS reverse proxy
After=network-online.target
Wants=network-online.target
[Service]
User=caddy
Group=caddy
Environment=HOME=/var/lib/caddy
ExecStart=/usr/local/bin/caddy run --environ --config /etc/caddy/Caddyfile
ExecReload=/usr/local/bin/caddy reload --config /etc/caddy/Caddyfile
Restart=on-failure
LimitNOFILE=1048576
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/var/lib/caddy
[Install]
WantedBy=multi-user.target
UNIT
cat >/etc/systemd/system/chiikawa-backup.service <<'UNIT'
[Unit]
Description=Daily Chiikawa SQLite backup
[Service]
User=chiikawa
Group=chiikawa
ExecStart=/opt/chiikawa-node/bin/node /opt/chiikawa/backup.mjs
UMask=0077
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/var/lib/chiikawa
UNIT
cat >/etc/systemd/system/chiikawa-backup.timer <<'UNIT'
[Unit]
Description=Daily Chiikawa database backup
[Timer]
OnCalendar=*-*-* 18:00:00 UTC
Persistent=true
RandomizedDelaySec=300
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
echo "Bootstrap complete"
/opt/chiikawa-node/bin/node --version
/usr/local/bin/caddy version



