#!/bin/sh
# Stop hook: keep the session going while the local queue (docs/SIRA.md) has open items.
# Unattended window: .orkestra/stop-until holds an epoch deadline; until then up to 300 forced
# continues, otherwise 25 per session. Create .orkestra/DUR to allow a stop at any time.
input=$(cat)
[ -f .orkestra/DUR ] && exit 0
[ -f docs/SIRA.md ] || exit 0
open=$(grep -c '^[0-9]*\. `-`' docs/SIRA.md)
[ "$open" -gt 0 ] || exit 0
# A running subagent or delegated worker re-invokes the session when it ends: do not spin on it.
busy=$(printf '%s' "$input" | jq '[.background_tasks[]? | select(.status == "running")
  | select(.type == "subagent" or ((.command // "") | test("devret")))] | length' 2>/dev/null)
[ "${busy:-0}" -eq 0 ] || exit 0
session=$(printf '%s' "$input" | jq -r '.session_id // "x"')
counter="${TMPDIR:-/tmp}/openmers-stop-$session"
max=25
until=$(cat .orkestra/stop-until 2>/dev/null || echo 0)
if [ "$(date +%s)" -lt "$until" ]; then
  counter="$counter-$until"
  max=300
elif [ "$until" -gt 0 ]; then
  exit 0
fi
n=$(cat "$counter" 2>/dev/null || echo 0)
[ "$n" -lt "$max" ] || exit 0
echo $((n + 1)) > "$counter"
next=$(grep -m1 '^[0-9]*\. `-`' docs/SIRA.md)
jq -cn --arg open "$open" --arg next "$next" '{decision: "block", reason: "docs/SIRA.md has \($open) open items. Next: \($next). Continue without asking the user: take the sensible default and note it in docs/ATLANANLAR.md."}'
