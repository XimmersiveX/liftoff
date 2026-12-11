#!/usr/bin/env bash
# Runs liftoff on a home server's network only (not public), from a developer's computer, over SSH.
#   bash deploy/deploy.sh <command>
#
#   ship     build the site here from the last commit, copy it and the vote server to the server,
#            and restart the vote server. This is also how to update it.
#   proxy    write the site file into the shared Caddy proxy and restart Caddy (every site on the
#            proxy blips for about a second)
#   status   the container, the vote server and the site
#   logs     follow the vote server's log
#   down     stop the vote server (the site's files stay)
#
# Settings come from deploy/deploy.env (git-ignored; copy deploy/deploy.env.example). The server needs
# Docker, and a Caddy proxy in ~/$DEPLOY_PROXY that loads sites/*.caddy and serves www/ at /srv.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f deploy/deploy.env ] || { echo "missing deploy/deploy.env (copy deploy/deploy.env.example)" >&2; exit 1; }
# shellcheck source=/dev/null
. deploy/deploy.env
: "${DEPLOY_SSH:?set DEPLOY_SSH}" "${DEPLOY_HOSTNAME:?set DEPLOY_HOSTNAME}" "${DEPLOY_BIND:?set DEPLOY_BIND}"
PORT="${DEPLOY_PORT:-8770}"
DIR="${DEPLOY_DIR:-liftoff}"       # on the server, relative to its home
PROXY="${DEPLOY_PROXY:-proxy}"     # the shared proxy's folder on the server, relative to its home
WWW="${DEPLOY_WWW:-liftoff-lan}"   # the site's folder in the proxy's www/

compose="cd ~/$DIR && LIFTOFF_PORT=$PORT LIFTOFF_ORIGIN=http://$DEPLOY_HOSTNAME docker compose -p liftoff -f app/deploy/compose.yml"

case "${1:-}" in
  ship)
    # What runs is exactly a commit: the site is built from it, and the server gets it.
    # A home-network copy is for trying work in progress, so it needn't be pushed.
    [ -z "$(git status --porcelain)" ] || { echo "commit or stash your changes first: ship builds the last commit" >&2; exit 1; }
    rev="$(git log -1 --format='%h %s')"
    npm run build >/dev/null

    # The vote server's code and the listings (it only counts votes for listed apps).
    git archive --format=tar HEAD server shared listings deploy package.json | gzip | ssh "$DEPLOY_SSH" \
      "set -e; mkdir -p ~/$DIR; rm -rf ~/$DIR/app.new; mkdir ~/$DIR/app.new; tar -xzf - -C ~/$DIR/app.new; rm -rf ~/$DIR/app; mv ~/$DIR/app.new ~/$DIR/app"
    printf '%s\n' "$rev" | ssh "$DEPLOY_SSH" "cat > ~/$DIR/app/REVISION"
    # The salt is made once and then kept: a new one would let everyone vote again.
    ssh "$DEPLOY_SSH" "set -e; cd ~/$DIR; [ -s .env ] || { umask 077; printf 'VOTE_SALT=%s\n' \"\$(openssl rand -hex 32)\" > .env; echo 'made a new VOTE_SALT in ~/$DIR/.env'; }"

    # The site: swapped in whole, so a visitor never gets half of one build and half of another.
    tar -czf - -C dist . | ssh "$DEPLOY_SSH" \
      "set -e; w=~/$PROXY/www; rm -rf \$w/$WWW.new; mkdir \$w/$WWW.new; tar -xzf - -C \$w/$WWW.new; rm -rf \$w/$WWW.old; [ ! -d \$w/$WWW ] || mv \$w/$WWW \$w/$WWW.old; mv \$w/$WWW.new \$w/$WWW; rm -rf \$w/$WWW.old"

    ssh "$DEPLOY_SSH" "set -e; $compose up -d --force-recreate --quiet-pull >/dev/null 2>&1; $compose ps --format '{{.Name}} {{.Status}}'"
    bash deploy/deploy.sh status
    ;;
  proxy)
    site="# http://$DEPLOY_HOSTNAME: liftoff, home network only. Written by liftoff's deploy/deploy.sh proxy.
# The name comes from a DNS record on the router; the files are in ~/$PROXY/www/$WWW.
http://$DEPLOY_HOSTNAME {
	bind $DEPLOY_BIND
	encode zstd gzip
	handle /api/* {
		reverse_proxy 127.0.0.1:$PORT {
			# The vote server reads the visitor's address from this header; set it here so a
			# visitor can't send their own.
			header_up Cf-Connecting-IP {remote_host}
		}
	}
	handle {
		root * /srv/$WWW
		# Built files have their content in their names, so they never change; pages are checked
		# on every visit, so a new build shows on a normal refresh.
		@built path /assets/*
		header @built Cache-Control \"public, max-age=31536000, immutable\"
		@pages not path /assets/*
		header @pages Cache-Control \"no-cache\"
		try_files {path} {path}/index.html /index.html
		file_server
	}
}"
    file="~/$PROXY/sites/liftoff-lan.caddy"
    printf '%s\n' "$site" | ssh "$DEPLOY_SSH" "[ ! -f $file ] || cp $file ~/$PROXY/liftoff-lan.caddy.bak; cat > $file"
    # The running Caddy sees sites/ live, so it can check the new file before anything restarts.
    if ! ssh "$DEPLOY_SSH" "cd ~/$PROXY && docker compose exec -T caddy caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1"; then
      ssh "$DEPLOY_SSH" "if [ -f ~/$PROXY/liftoff-lan.caddy.bak ]; then mv ~/$PROXY/liftoff-lan.caddy.bak $file; else rm -f $file; fi"
      echo "Caddy rejected the site file; put back the previous one, proxy not restarted" >&2; exit 1
    fi
    ssh "$DEPLOY_SSH" "cd ~/$PROXY && docker compose restart caddy >/dev/null" && echo "proxy reloaded with http://$DEPLOY_HOSTNAME"
    ;;
  status)
    ssh "$DEPLOY_SSH" "$compose ps --format '{{.Name}} {{.Status}}'; echo \"revision \$(cat ~/$DIR/app/REVISION 2>/dev/null)\"; curl -fsS --retry 10 --retry-connrefused --retry-all-errors --retry-delay 1 -o /dev/null -w 'vote server answers: %{http_code}\n' http://127.0.0.1:$PORT/api/health"
    ssh "$DEPLOY_SSH" "curl -fsS -H 'Host: $DEPLOY_HOSTNAME' http://$DEPLOY_BIND/ | grep -q '<div id=\"root\"' && echo 'site answers with liftoff' || echo 'site: no liftoff page at http://$DEPLOY_HOSTNAME (run proxy once?)'"
    ;;
  logs) ssh -t "$DEPLOY_SSH" "$compose logs -f --tail 100" ;;
  down) ssh "$DEPLOY_SSH" "$compose down" ;;
  *) sed -n '2,13p' "$0"; exit 1 ;;
esac
