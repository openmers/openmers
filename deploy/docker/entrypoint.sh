#!/bin/sh
# With backups on: restore the database if it is missing, then run the app under Litestream. If one
# stops, both stop, so the shop never runs unnoticed without a backup.
set -eu
if [ "${OPENMERS_BACKUP:-on}" = "off" ]; then
  exec node dist/server.js
fi
if [ -z "${LITESTREAM_REPLICA_URL:-}" ]; then
  echo "WARNING: LITESTREAM_REPLICA_URL is not set, so there is no backup (OPENMERS_BACKUP=off hides this)" >&2
  exec node dist/server.js
fi
if [ ! -f "$OPENMERS_DB" ]; then
  litestream restore -if-replica-exists -config /etc/litestream.yml "$OPENMERS_DB"
fi
exec litestream replicate -config /etc/litestream.yml -exec "node dist/server.js"
