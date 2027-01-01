#!/usr/bin/env bash
# The production caller passes only the public recipient. Never write a plaintext dump.
set -euo pipefail
umask 077
export LC_ALL=C
fail() { echo "Kareo encrypted backup failed: $1" >&2; exit 1; }
[[ $# == 0 ]] || fail arguments
password=${KAREO_BACKUP_DB_PASSWORD:-}
unset KAREO_BACKUP_DB_PASSWORD PGPASSWORD
if [[ -n ${CREDENTIALS_DIRECTORY:-} ]]; then
  [[ -z $password ]] || fail ambiguous-credential
  password=$(<"$CREDENTIALS_DIRECTORY/db-password") || fail credential
fi
recipient=${KAREO_BACKUP_RECIPIENT:-}
# Accept only native age recipients. age-keygen 1.4+ defaults to the hybrid format.
if [[ ! $recipient =~ ^age1[023456789acdefghjklmnpqrstuvwxyz]{58}$ &&
      ! $recipient =~ ^age1pq1[023456789acdefghjklmnpqrstuvwxyz]{1952}$ ]]; then
  fail recipient
fi
# Let age verify the checksum and key format before connecting to PostgreSQL.
age -r "$recipient" </dev/null >/dev/null 2>&1 || fail recipient
dest=${KAREO_BACKUP_DIR:-}
[[ $dest == /* && -d $dest && ! -L $dest ]] || fail directory
dest=$(realpath -e -- "$dest")
root=$(realpath "$(dirname "$0")/../..")
[[ $dest != "$root" && $dest != "$root/"* && $(stat -c %u:%a "$dest") == "$UID:700" ]] || fail permissions
exec 9<"$dest"
flock -n 9 || fail concurrent-run
name="kareo-$(date -u +%Y%m%dT%H%M%SZ)-$(cat /proc/sys/kernel/random/uuid).dump.age"
partial=$(mktemp "$dest/.partial.XXXXXXXX")
trap 'rm -f -- "$partial"' EXIT
trap 'exit 1' HUP INT TERM
dump() {
  local args=(--no-password --format=custom --schema=public --strict-names --lock-wait-timeout=30s --dbname=postgres)
  if [[ ${KAREO_BACKUP_MODE:-} == synthetic ]]; then
    [[ -z $password && ${KAREO_TEST_CONTAINER:-} =~ ^kareo-recovery-[0-9a-f]{20}-source$ ]] || return 1
    docker exec -u postgres "$KAREO_TEST_CONTAINER" pg_dump "${args[@]}"
  else
    [[ ${KAREO_BACKUP_MODE:-} == live && -n $password ]] || return 1
    local ref=ojawadobnaxduxybqolk host=${KAREO_BACKUP_HOST:-} user=${KAREO_BACKUP_ROLE:-}
    [[ $user =~ ^[a-z_][a-z0-9_]{0,62}$ ]] || return 1
    if [[ $host =~ ^aws-[0-9]+-ap-northeast-1\.pooler\.supabase\.com$ ]]; then
      user="$user.$ref"
    else
      [[ $host == "db.$ref.supabase.co" ]] || return 1
    fi
    [[ -f ${KAREO_BACKUP_CA:-} ]] || return 1
    # Do not inherit PGHOSTADDR, service files, alternate credentials or connection options.
    (
      for var in ${!PG@}; do unset "$var"; done
      export PGSSLMODE=verify-full PGSSLROOTCERT="$KAREO_BACKUP_CA" PGCONNECT_TIMEOUT=20
      export PGOPTIONS='-c default_transaction_read_only=on' PGPASSWORD="$password"
      pg_dump --host="$host" --port=5432 --username="$user" "${args[@]}"
    )
  fi
}
# Both the producer and encryptor must finish. A valid encryption of a partial dump is a failure.
check_stream() {
  python3 -c 'import shutil,sys
source, target = sys.stdin.buffer, sys.stdout.buffer
header = source.read(5)
if header != b"PGDMP": sys.exit(1)
target.write(header)
shutil.copyfileobj(source, target)'
}
if ! dump 2>/dev/null | check_stream 2>/dev/null | age -r "$recipient" >"$partial" 2>/dev/null; then fail dump-or-encryption; fi
[[ -s $partial ]] || fail empty
sync -f "$partial"
hash=$(sha256sum <"$partial" | cut -d' ' -f1)
ln -- "$partial" "$dest/$name" || fail publish
sync -f "$dest"
echo "$hash  $name"
