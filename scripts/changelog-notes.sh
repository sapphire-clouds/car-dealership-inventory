#!/usr/bin/env sh
# Prints the CHANGELOG.md section for a version: scripts/changelog-notes.sh 0.8.0
# Fails if the section is missing or empty, so a release never ships without notes.
set -eu

version="${1#v}"
notes=$(awk -v v="$version" '
  index($0, "## [" v "]") == 1 { found = 1; next }
  found && /^## \[/ { exit }
  found { print }
' "$(dirname "$0")/../CHANGELOG.md" | sed '/./,$!d')

if [ -z "$notes" ]; then
  echo "CHANGELOG.md has no entry for $version" >&2
  exit 1
fi
printf '%s\n' "$notes"
