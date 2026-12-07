#!/usr/bin/env bash
# Deletes wiki previews: each one's Worker, its container application and its
# database (README.md, "Previews").
#
#   scripts/delete-previews.sh 42 43   those pull requests' previews
#   scripts/delete-previews.sh list    the number of every preview there is
#
# `list` finds a preview by any of the three, so one whose deploy stopped half
# way is found too; the sweep (wiki-preview-sweep.yml) deletes what it lists
# that has no open pull request.
#
# Through Cloudflare's API rather than `wrangler delete`, which in CI deletes
# the Worker and leaves its container application running and billing. Needs
# CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID, the database settings
# scripts/preview-database.sh reads, curl and jq.
set -euo pipefail
cd "$(dirname "$0")/.."

api="https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID"
# Prints the body, and fails on an HTTP error, with the body on stderr.
call() {
  curl -sS --fail-with-body -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" "$@"
}
# A list from the API, failing unless it is one: an error answered with a
# success status would otherwise read as an empty list, and leave behind
# what it should have found. The containers API answers with or without the
# usual `result` envelope.
list() {
  local body
  body=$(call "$1")
  jq -ce 'if type == "object" then .result else . end | arrays' <<< "$body" || {
    echo "$1 answered something other than a list: $body" >&2
    return 1
  }
}
# The number in a `wiki-pr-<number>` name, one per line.
numbers() { sed -n 's/^wiki-pr-\([1-9][0-9]*\)$/\1/p'; }

applications=$(list "$api/containers/applications")

if [ "${1:-}" = list ]; then
  workers=$(list "$api/workers/scripts")
  databases=$(scripts/preview-database.sh list)
  {
    jq -r '.[].id' <<< "$workers" | numbers
    jq -r '.[].name' <<< "$applications" | numbers
    [ -z "$databases" ] || echo "$databases"
  } | sort -nu
  exit 0
fi

if [ $# -eq 0 ]; then
  echo "Usage: $0 <pull request number>…, or $0 list" >&2
  exit 2
fi
for number in "$@"; do
  if ! [[ "$number" =~ ^[1-9][0-9]*$ ]]; then
    echo "Not a pull request number: $number" >&2
    exit 2
  fi
done

for number in "$@"; do
  name="wiki-pr-$number"
  # 404 is a Worker already gone, or never deployed.
  status=$(curl -sS -o /dev/null -w '%{http_code}' -X DELETE \
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" "$api/workers/scripts/$name?force=true")
  case "$status" in
    200) echo "Deleted the Worker $name." ;;
    404) ;;
    *)
      echo "Deleting the Worker $name answered $status." >&2
      exit 1
      ;;
  esac
  ids=$(jq -r --arg name "$name" '.[] | select(.name == $name) | .id' <<< "$applications")
  for id in $ids; do
    call -X DELETE "$api/containers/applications/$id" >/dev/null
    echo "Deleted the container application $name ($id)."
  done
  scripts/preview-database.sh drop "$number"
done
