#!/bin/sh
# Stop hook: keep the session going while the local queue (docs/SIRA.md) has open items.
# Unattended window: .orkestra/stop-until holds an epoch deadline; until then up to 300 forced
# continues, otherwise 25 per session. Create .orkestra/DUR to allow a stop at any time.
# JSON is handled with node, which the project needs anyway (jq is not installed everywhere).
input=$(cat)
[ -f .orkestra/DUR ] && exit 0
[ -f docs/SIRA.md ] || exit 0
open=$(grep -c '^[0-9]*\. `-`' docs/SIRA.md)
[ "$open" -gt 0 ] || exit 0
# A running subagent or delegated worker re-invokes the session when it ends: do not spin on it.
info=$(printf '%s' "$input" | node -e '
  const d = JSON.parse(require("fs").readFileSync(0, "utf8"))
  const busy = (d.background_tasks || []).filter(
    (t) => t.status === "running" && (t.type === "subagent" || /devret/.test(t.command || "")),
  ).length
  console.log(busy + " " + (d.session_id || "x"))
' 2>/dev/null)
[ "${info%% *}" -gt 0 ] 2>/dev/null && exit 0
session=${info#* }
counter="${TMPDIR:-/tmp}/openmers-stop-${session:-x}"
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
OPEN="$open" NEXT="$next" node -e '
  const reason = `docs/SIRA.md has ${process.env.OPEN} open items. Next: ${process.env.NEXT}. Continue without asking the user: for a product decision follow how the reference platforms solve it and note it in docs/KARARLAR.md.`
  console.log(JSON.stringify({ decision: "block", reason }))
'
