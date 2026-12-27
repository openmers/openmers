#!/bin/sh
# Writes to a shop, stops it, throws its database away and looks for the write after a new start.
# Usage: backup-check.sh <image> [image that made the backup]
set -eu
image=$1 before=${2:-$1}
start() {
  docker run -d --name backup-check -v backup-check-data:/data -v backup-check-copy:/copy \
    -e LITESTREAM_REPLICA_URL=file:///copy/shop -e OPENMERS_AUTH_SECRET="$secret" -e OPENMERS_KEK="$secret" "$1" >/dev/null
  for _ in $(seq 30); do
    query 'console.log(db.prepare("select count(*) n from sqlite_master").get().n)' >/dev/null 2>&1 && return
    sleep 1
  done
  docker logs backup-check
  exit 1
}
query() {
  docker exec backup-check node -e "const db = require('better-sqlite3')(process.env.OPENMERS_DB); $1"
}
clean() {
  docker rm -f backup-check >/dev/null 2>&1 || true
  docker volume rm backup-check-data backup-check-copy >/dev/null 2>&1 || true
}
secret=$(openssl rand -base64 32)
clean
trap clean EXIT
start "$before"
query 'db.exec("create table backup_check (word text); insert into backup_check values (\x27kept\x27)")'
sleep 5
docker stop backup-check >/dev/null
docker rm backup-check >/dev/null
docker run --rm --entrypoint sh -v backup-check-data:/data "$image" -c 'rm -rf /data/* /data/.[!.]*'
start "$image"
query 'console.log(db.prepare("select word from backup_check").get().word)' | grep -qx kept
echo "the backup came back"
