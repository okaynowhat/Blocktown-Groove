#!/usr/bin/env bash
# Version agreement. The version is written in four places and they must say the same thing:
#   VERSION, var VERSION in play.html, the newest entry of CHANGELOG.md, the footer of index.html (both languages).
# play.html must carry exactly one "var VERSION=", and the changelog entry must have a date and some text.
# Prints the version on success. Any disagreement is printed and the script exits 1.
# The workflows call this script, so a pull request, a deploy and a release all use one rule.
set -uo pipefail
cd "$(dirname "$0")/.."
bad=0
say() { echo "VERSION FAIL: $*" >&2; bad=1; }
v="$(tr -d ' \n\r' < VERSION)"
echo "$v" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.]+)?$' || { say "VERSION is not a semantic version: '$v'"; exit 1; }
# play.html must set the version in exactly one place, so no other text can stand in for it.
n="$(grep -o 'var VERSION *=' play.html | wc -l | tr -d ' ')"
[ "$n" = 1 ] || say "play.html has $n places that say 'var VERSION=', expected exactly 1"
p="$(grep -o "var VERSION='[^']*'" play.html | head -n 1 | sed "s/.*='//;s/'//")"
[ "$p" = "$v" ] || say "play.html says var VERSION='$p', VERSION says $v"
# The newest entry is the first "## [x]" heading that is not "## [Unreleased]".
h="$(grep -E '^## \[' CHANGELOG.md | grep -v '^## \[Unreleased\]' | head -n 1)"
c="$(printf '%s\n' "$h" | sed 's/^## \[\([^]]*\)\].*/\1/')"
[ "$c" = "$v" ] || say "the newest entry of CHANGELOG.md is [$c], VERSION says $v"
# The entry must carry a date and say something: its text becomes the release notes.
printf '%s\n' "$h" | grep -Eq '^## \[[^]]+\] - [0-9]{4}-[0-9]{2}-[0-9]{2}$' || say "the newest heading of CHANGELOG.md must read '## [$v] - YYYY-MM-DD', it reads '$h'"
notes="$(awk -v h="$h" '$0 == h {on=1; next} on && /^## \[/ {exit} on && /[^[:space:]]/ && !/^#/ {n++} END {print n+0}' CHANGELOG.md)"
[ "$notes" -ge 3 ] || say "the newest entry of CHANGELOG.md has $notes lines of text under its heading, expected at least 3"
for word in Version Versioon; do
  found="$(grep -o "$word [0-9][0-9A-Za-z.-]*[0-9A-Za-z]\\." index.html | sort -u | tr '\n' ' ')"
  [ "$found" = "$word $v. " ] || say "index.html footer says '${found% }' for '$word', expected '$word $v.'"
done
[ "$bad" = 0 ] || exit 1
echo "$v"
