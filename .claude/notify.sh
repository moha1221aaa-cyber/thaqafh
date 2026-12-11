#!/bin/sh
# تنبيه محمد على الجوال من أوامر Claude التلقائية (hooks في .claude/settings.json)
# الاستخدام: sh .claude/notify.sh ask   ← Claude ينتظر موافقتك (مكالمة، وحدة بالكثير كل 10 دقايق، والباقي إنذار)
#            sh .claude/notify.sh done  ← Claude خلص رده (إنذار ntfy بدون مكالمة، مرة بالكثير كل 60 ث)
# يشغّل call-me.yml في Feekaro-Web-Studio (فيه أسرار NTFY_TOPIC و Twilio). ما يأخّر Claude: يشتغل بالخلفية ويطلع 0 دايماً.
KIND=${1:-done}
IN=$(cat 2>/dev/null)
case "$IN" in *'"stop_hook_active":true'*|*'"stop_hook_active": true'*) exit 0;; esac
NOW=$(date +%s)
if [ "$KIND" = ask ]; then
  MSG="Claude ينتظر موافقتك في الجلسة"; LEVEL=call; STAMP=/tmp/claude-notify.call
  LAST=$(cat "$STAMP" 2>/dev/null || echo 0)
  if [ $((NOW - LAST)) -lt 600 ]; then LEVEL=alert; else echo "$NOW" > "$STAMP"; fi
else
  MSG="Claude خلص ورد عليك"; LEVEL=alert; STAMP=/tmp/claude-notify.done
  LAST=$(cat "$STAMP" 2>/dev/null || echo 0)
  [ $((NOW - LAST)) -lt 60 ] && exit 0
  echo "$NOW" > "$STAMP"
fi
BODY=$(printf '{"ref":"main","inputs":{"message":"%s","level":"%s"}}' "$MSG" "$LEVEL")
( curl -sS -m 20 -o /dev/null -X POST \
  "https://api.github.com/repos/moha1221aaa-cyber/Feekaro-Web-Studio/actions/workflows/call-me.yml/dispatches" \
  -H "Content-Type: application/json" -d "$BODY" >/dev/null 2>&1 & ) >/dev/null 2>&1
exit 0
