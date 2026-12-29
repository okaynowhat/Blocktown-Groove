#!/usr/bin/env bash
# Proof that the release gate can fail. NOT part of the gate (it is slow): run it by hand before a release
# and whenever tests/browser/check.sh or a workflow changes.
#
#   bash tests/gate-proof.sh            every case
#   bash tests/gate-proof.sh a d e      only the named cases
#
# It copies the working tree (without .git) to a temporary folder, runs the whole gate there once to see it
# pass, then makes one deliberate break at a time and runs the gate again. Each break must make the gate
# exit with an error at the step named for it. The repository itself is never changed.
#
#   a   net.js: the signature check accepts everything
#   b1  play.html: loading a save throws away its Blocktown Radio record
#   b2  play.html: loading a save sets the coins to zero
#   b3  play.html: the repair of a win recorded without its outfit piece does nothing
#   c1  VERSION says another version
#   c2  play.html carries another version
#   c3  the footer of index.html shows another version
#   c4  the newest entry of CHANGELOG.md is for another version
#   d   play.html is padded past the size budget
#   e   a new test file is added to tests/ and not listed in the gate
#   e2  a new file is added inside tests/fixtures and not listed in the gate
#   e3  a check script is replaced by one line that prints PASS
#   f1  play.html: an arrow counts when the press is almost half a second off
#   f2  play.html: the timing setting does nothing
#   f3  play.html: a challenge is won with fewer points than the challenger
#   f4  play.html: a won song throws confetti in calm mode
#   g1  play.html: the grown-up page for online play has no explanation
#   g2  play.html: a save overwrites what another tab changed for another player
#   g3  play.html: the deletion request names only one district vote
#   g4  net.js: secret keys are made with Math.random
#   m1  play.html: a tab writes over progress made in another tab
#   m2  play.html: copies in Sam's Locker keep the signing key
#   m3  play.html: a deleted player leaves copies behind
#   m4  play.html: the Tune-up Bench offers a change for every small error
#   h1  index.html: the Play links point at a file that does not exist
#   h2  index.html: the page script stops at its first line
#   h3  parents.html: the page script stops at its first line
#   i1  play.html uses a built-in object that old browsers lack (Set)
#   j1  the newest changelog heading has no date
#   j2  play.html carries a second "var VERSION=" in a comment
#   k1  net.js gives wrong check digits while BTG_NET in the caller's shell points at a good copy
#   l1  a stored older build in tests/fixtures is changed
#
# PROOF_STUB_CHANGELOG=1 writes a placeholder entry for the current version into the COPY of CHANGELOG.md.
# It exists for one situation only: proving the gate while a release is being prepared and its changelog
# entry is not written yet. Without it the first run fails at "version agreement" and the proof stops.
# PROOF_SKIP_BASELINE=1 skips the first full run (use only right after a full gate run that passed).
# PROOF_KEEP=1 keeps the temporary folder. Needs the same installs as the gate, and CHROMIUM if set for it.
set -uo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"
ALL=(a b1 b2 b3 c1 c2 c3 c4 d e e2 e3 f1 f2 f3 f4 g1 g2 g3 g4 m1 m2 m3 m4 h1 h2 h3 i1 j1 j2 k1 l1)
CASES=("$@"); [ "${#CASES[@]}" -gt 0 ] || CASES=("${ALL[@]}")
TMP="$(mktemp -d "${TMPDIR:-/tmp}/btg-gate-proof-XXXXXX")"
WORK="$TMP/work"; BASE="$TMP/base"; mkdir -p "$WORK" "$BASE"
TOUCHED=(net.js play.html VERSION index.html parents.html CHANGELOG.md tests/story-check.cjs tests/fixtures/rollback/play-before-radio-8da24a9.html)
cleanup() { [ "${PROOF_KEEP:-0}" = 1 ] && echo "Kept $TMP" || rm -rf "$TMP"; }
trap cleanup EXIT

echo "Copying $SRC to $WORK"
tar -C "$SRC" --exclude=./.git --exclude=node_modules -cf - . | tar -C "$WORK" -xf - || { echo "PROOF ERROR: copy failed"; exit 2; }
for d in tests/node_modules tests/browser/node_modules tests/ci/node_modules vr/node_modules; do
  [ -d "$SRC/$d" ] && ln -s "$SRC/$d" "$WORK/$d"
done
V="$(tr -d ' \n\r' < "$WORK/VERSION")"
if [ "${PROOF_STUB_CHANGELOG:-0}" = 1 ] && ! grep -q "^## \[$V\]" "$WORK/CHANGELOG.md"; then
  echo "PROOF_STUB_CHANGELOG=1: adding a placeholder entry [$V] to the copy of CHANGELOG.md"
  awk -v v="$V" '!done && /^## \[[0-9]/ {print "## [" v "] - 2000-01-01\n\nPlaceholder written by tests/gate-proof.sh.\nIt stands in for an entry that is not written yet.\nIt exists only in the temporary copy.\n"; done=1} {print}' "$WORK/CHANGELOG.md" > "$TMP/cl" && mv "$TMP/cl" "$WORK/CHANGELOG.md"
fi
for f in "${TOUCHED[@]}"; do mkdir -p "$BASE/$(dirname "$f")"; cp "$WORK/$f" "$BASE/$f"; done
restore() { for f in "${TOUCHED[@]}"; do cp "$BASE/$f" "$WORK/$f"; done; rm -f "$WORK/tests/zz-forgotten-check.cjs" "$WORK/tests/fixtures/zz-forgotten-check.cjs"; GATE_ENV=(); }
GATE_ENV=()

# Replace one exact piece of text in a file of the copy; fail loudly if it is not there exactly once.
swap() { # swap file old new
  node -e '
    const fs=require("fs");const [f,a,b]=process.argv.slice(1);const s=fs.readFileSync(f,"utf8");
    const n=s.split(a).length-1;if(n!==1){console.error("PROOF ERROR: expected the text once in "+f+", found "+n+": "+a);process.exit(2);}
    fs.writeFileSync(f,s.replace(a,()=>b));' "$WORK/$1" "$2" "$3"
}
# The same for a text that is there several times: every place is replaced, and there must be at least one.
swapall() { # swapall file old new
  node -e '
    const fs=require("fs");const [f,a,b]=process.argv.slice(1);const s=fs.readFileSync(f,"utf8");
    const n=s.split(a).length-1;if(n<1){console.error("PROOF ERROR: text not found in "+f+": "+a);process.exit(2);}
    fs.writeFileSync(f,s.split(a).join(b));' "$WORK/$1" "$2" "$3"
}
gate() { (cd "$WORK" && env "${GATE_ENV[@]}" GATE_FAIL_FAST=1 bash tests/browser/check.sh) > "$1" 2>&1; }

if [ "${PROOF_SKIP_BASELINE:-0}" != 1 ]; then
  echo "Baseline: the whole gate on the unbroken copy (slow)"
  if (cd "$WORK" && bash tests/browser/check.sh) > "$TMP/baseline.log" 2>&1; then
    grep '^GATE SUMMARY' "$TMP/baseline.log"
  else
    tail -n 25 "$TMP/baseline.log"
    echo "PROOF STOPPED: the gate does not pass before any break, so a failure after a break would prove nothing."
    PROOF_KEEP=1; exit 2
  fi
fi

caught=0; missed=()
for c in "${CASES[@]}"; do
  restore
  case "$c" in
    a)  what="signature check accepts everything"; want="crypto-check.js"
        swap net.js "function schnorrVerify(msg,pubHex,sig){" "function schnorrVerify(msg,pubHex,sig){return true;" ;;
    b1) what="a loaded save loses its Radio record"; want="radio-rollback.cjs"
        swap play.html "if(radioData)s.radio=radioData;else delete s.radio;" "delete s.radio;" ;;
    b2) what="a loaded save loses its coins"; want="radio-rollback.cjs|lines-rollback.cjs|interop-400.cjs|backup-check.cjs"
        swap play.html "s.coins=(typeof s.coins==='number'&&isFinite(s.coins)&&s.coins>=0)?Math.floor(s.coins):0;" "s.coins=0;" ;;
    b3) what="the outfit piece repair does nothing"; want="city-check.cjs|town-check.cjs|story-check.cjs|campaign-check.cjs|travel-check.cjs"
        swap play.html "CHARTS.forEach(function(n){if(s.done[n.id])s.items[n.item]=1;});" "" ;;
    c1) what="VERSION says 9.9.9"; want="version agreement"
        echo 9.9.9 > "$WORK/VERSION" ;;
    c2) what="play.html carries 9.9.9"; want="version agreement"
        swap play.html "var VERSION='$V'" "var VERSION='9.9.9'" ;;
    c3) what="index.html footer shows 9.9.9"; want="version agreement"
        swap index.html "Versioon $V." "Versioon 9.9.9." ;;
    c4) what="newest changelog entry is 9.9.9"; want="version agreement"
        swap CHANGELOG.md "## [$V]" "## [9.9.9]" ;;
    d)  what="play.html padded past the size budget"; want="size budget"
        node -e 'const fs=require("fs");const f=process.argv[1];const n=640001-fs.statSync(f).size;fs.appendFileSync(f,"<!--"+" ".repeat(Math.max(1,n))+"-->");' "$WORK/play.html" ;;
    e)  what="a new test file nobody listed"; want="every test is in the gate"
        echo "console.log('PASS a check that nobody runs');" > "$WORK/tests/zz-forgotten-check.cjs" ;;
    e2) what="a new file inside tests/fixtures nobody listed"; want="every test is in the gate"
        echo "console.log('PASS a check that nobody runs');" > "$WORK/tests/fixtures/zz-forgotten-check.cjs" ;;
    e3) what="story-check.cjs replaced by one line that prints PASS"; want="story-check.cjs"
        echo "console.log('PASS');" > "$WORK/tests/story-check.cjs" ;;
    f1) what="an arrow counts almost half a second off"; want="rhythm-check.cjs"
        swap play.html "win=l<0?0.24:0.18" "win=l<0?0.48:0.48" ;;
    f2) what="the timing setting does nothing"; want="rhythm-check.cjs"
        swap play.html "var t=clock()-b.t0-(inti(danceSettings().offset,0,6,3)-3)*0.04," "var t=clock()-b.t0-(inti(danceSettings().offset,0,6,3)-3)*0," ;;
    f3) what="a challenge is won with fewer points"; want="rhythm-check.cjs"
        swap play.html "b.score>b.target.s" "b.score>=b.target.s-500" ;;
    f4) what="confetti in calm mode"; want="rhythm-check.cjs"
        swap play.html "if(b.over.win&&!save.set.calm)confetti();" "if(b.over.win)confetti();" ;;
    g1) what="the grown-up page has no explanation"; want="relay-link.cjs"
        swap play.html "tr('onNotice'),cancelOnline);" "'',cancelOnline);" ;;
    g2) what="a save overwrites another tab's other player"; want="city-check.cjs"
        swap play.html "for(i=0;i<3;i++)if(!dirty[i]){try{store.slots[i]=migrateSlot(clone(r.v.slots[i]));}catch(e2){}}" ""
        swap play.html "return r.ok===1&&!dirty[j]?r.v.slots[j]:s;" "return s;" ;;
    g3) what="the deletion request names one district vote"; want="forget-check.cjs"
        swap play.html "for(i=3;i<=10;i++)tags.push(['a','30078:'+pk+':'+NS+':v:d'+i]);" "for(i=3;i<=3;i++)tags.push(['a','30078:'+pk+':'+NS+':v:d'+i]);" ;;
    g4) what="secret keys made with Math.random"; want="crypto-check.js"
        swap net.js "do{b=randomBytes(32);d=b2n(b);}" "do{b=[];for(d=0;d<32;d++)b.push(Math.floor(Math.random()*256));d=b2n(b);}" ;;
    m1) what="a tab writes over another tab's progress"; want="tabs-check.cjs"
        swap play.html "if(dirty[i]&&store.slots[i]&&slotMoved(r.v,i))" "if(false)" ;;
    m2) what="copies keep the signing key"; want="locker-check.cjs"
        swap play.html "c=clone(s);NETK.forEach(function(k){delete c[k];});" "c=clone(s);" ;;
    m3) what="a deleted player leaves copies"; want="tabs-check.cjs|locker-check.cjs"
        swap play.html "lockerForget(store.slots[i]);dirty[i]=true;" "dirty[i]=true;" ;;
    m4) what="the bench offers a change for every small error"; want="human-check.cjs|bench-check.cjs"
        swap play.html "Math.abs(m)<50?0:" "Math.abs(m)<5?0:" ;;
    h1) what="Play links point at plya.html"; want="pages-check.cjs"
        swapall index.html 'href="play.html' 'href="plya.html' ;;
    h2) what="the landing page script stops at once"; want="pages-check.cjs"
        swap index.html "  var doc=document,root=doc.documentElement;" "  thisFunctionDoesNotExist();var doc=document,root=doc.documentElement;" ;;
    h3) what="the parents page script stops at once"; want="pages-check.cjs"
        swap parents.html "<script>" "<script>thisFunctionDoesNotExist();" ;;
    i1) what="play.html uses Set"; want="es5-check.js"
        swap play.html "var LOCK_MS=600," "var newerThing=new Set([1]),LOCK_MS=600," ;;
    j1) what="newest changelog heading has no date"; want="version agreement"
        node -e 'const fs=require("fs");const [f,v]=process.argv.slice(1);const s=fs.readFileSync(f,"utf8").split("\n");const i=s.findIndex(l=>l.startsWith("## ["+v+"]"));if(i<0)process.exit(2);s[i]="## ["+v+"]";fs.writeFileSync(f,s.join("\n"));' "$WORK/CHANGELOG.md" "$V" ;;
    j2) what="a second var VERSION= in a comment"; want="version agreement"
        swap play.html "<!DOCTYPE html>" "<!DOCTYPE html><!-- var VERSION='$V' -->" ;;
    k1) what="wrong check digits hidden by BTG_NET from the caller's shell"; want="code-check.js"
        swap net.js "function codeCheck(" "function codeCheck(){return '000';}function codeCheckWas("
        GATE_ENV=(BTG_NET="$BASE/net.js" BTG_PLAY="$BASE/play.html") ;;
    l1) what="a stored older build is changed"; want="radio-rollback.cjs"
        printf ' ' >> "$WORK/tests/fixtures/rollback/play-before-radio-8da24a9.html" ;;
    *)  echo "Unknown case $c (known: ${ALL[*]})"; exit 2 ;;
  esac
  [ $? = 0 ] || { echo "PROOF ERROR: could not make break $c"; PROOF_KEEP=1; exit 2; }
  log="$TMP/case-$c.log"; t0=$(date +%s)
  gate "$log"; code=$?
  step="$(grep '^  FAILED: ' "$log" | head -n 1 | sed 's/^  FAILED: //')"
  secs=$(( $(date +%s) - t0 ))
  if [ "$code" != 0 ] && [ -n "$step" ] && echo "$step" | grep -Eq "^($want)"; then
    caught=$((caught+1)); echo "CAUGHT  $c  $what  ->  gate exit $code at step '$step' ($secs s)"
  else
    missed+=("$c"); echo "MISSED  $c  $what  ->  gate exit $code, failed step '${step:-none}', expected '$want' ($secs s)"
    tail -n 12 "$log" | sed 's/^/        /'
  fi
done
restore
echo
echo "GATE PROOF: $caught of ${#CASES[@]} breaks caught"
if [ "${#missed[@]}" -gt 0 ]; then echo "NOT CAUGHT: ${missed[*]}"; echo "The gate has a hole. Strengthen a test until each break is caught."; PROOF_KEEP=1; exit 1; fi
exit 0
