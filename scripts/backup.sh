#!/usr/bin/env bash
# Copies your entries to a file and back. `make backup`, `make restore` and the
# start of `make dev` use it. It never deletes or overwrites a copy.
# Usage: backup.sh [--if-any] | backup.sh --restore FILE
# LOCAL_PG=1 uses the Postgres tools of this computer instead of the container's.
set -euo pipefail

dir="${BACKUP_DIR:-$HOME/snapkas-backups}"
now=$(date +%Y-%m-%d_%H%M%S)

pg() {
  if [ -n "${LOCAL_PG:-}" ]; then "$@"; else docker exec -i snapkas_db "$@"; fi
}
ask() { pg psql -U postgres -v ON_ERROR_STOP=1 -qAt -d "$1" -c "$2" < /dev/null; }
stop() { echo "$1" >&2; exit 1; }

copy() {
  # The file holds your money and your login: nobody else may read it.
  umask 077
  mkdir -p "$dir"
  local file="$dir/snapkas-$now.dump"
  # Under its own name only when it is whole.
  trap 'rm -f "$dir/.unfinished-$now"' EXIT
  pg pg_dump -U postgres -Fc snapkas < /dev/null > "$dir/.unfinished-$now" || stop "Could not copy your entries to $dir, so nothing was started or changed."
  pg pg_restore --list < "$dir/.unfinished-$now" > /dev/null || stop "The copy cannot be read back, so nothing was started or changed."
  mv "$dir/.unfinished-$now" "$file"
  echo "Copied your entries to $file"
}

restore() {
  # zsh hands over FILE=~/... as it is typed.
  local file="${1/#\~/$HOME}" before="snapkas_before_${now//[-_]/}"
  [ -r "$file" ] || stop "Say which copy: make restore FILE=$dir/..."
  pg pg_restore --list < "$file" > /dev/null 2>&1 || stop "$file is not a copy of Snapkas. Nothing was changed."
  [ "$(ask postgres "SELECT count(*) FROM pg_stat_activity WHERE datname = 'snapkas'")" = 0 ] || stop "Stop Snapkas first, with Ctrl+C."

  # Built beside the one in use, which stays whole until the copy is in.
  pg dropdb -U postgres --if-exists snapkas_incoming < /dev/null 2> /dev/null
  pg createdb -U postgres snapkas_incoming < /dev/null
  if ! pg pg_restore -U postgres -d snapkas_incoming --no-owner --exit-on-error < "$file"; then
    pg dropdb -U postgres snapkas_incoming < /dev/null
    stop "The copy could not be read. Nothing was changed."
  fi
  ask postgres "ALTER DATABASE snapkas RENAME TO $before; ALTER DATABASE snapkas_incoming RENAME TO snapkas"
  echo "Your entries are back as they were in $file."
  echo "What was there until now is kept in the database $before."
}

case "${1:-}" in
  "") copy ;;
  --if-any) if [ -n "$(ask snapkas "SELECT to_regclass('public.users')")" ]; then copy; fi ;;
  --restore) restore "${2:-}" ;;
  *) stop "Unknown option $1" ;;
esac
