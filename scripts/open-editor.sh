#!/bin/bash
# Starts the local case study editor (`npm run edit`) if it isn't running, then opens it.
# Used by the "Case Study Editor" app in ~/Applications, so the editor is one click away;
# it works from a terminal too:
#   scripts/open-editor.sh           start if needed, then open in the browser
#   scripts/open-editor.sh stop      stop it
#   scripts/open-editor.sh status    say whether it's running
#
# The editor runs in the background, so closing the browser tab doesn't stop it. Stop it
# (from the app, or with "stop") when you're done, so it isn't using memory all day.
# 📖 Learn: nohup and background processes, and why apps from the Dock don't see your PATH

set -u

# The project to run the editor from: this script's own repo, wherever it's checked out
DIR="$(cd "$(dirname "$0")/.." && pwd)"
PORT=3100
URL="http://localhost:$PORT/edit"
LOG="$HOME/Library/Logs/case-study-editor.log"
MIN_FREE_MB=900 # the editor's build cache needs about 600 MB; leave some room for everything else

# Apps opened from the Dock get a bare PATH, without the folders node and npm live in
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"

running() { curl -s -o /dev/null -m 2 "$URL"; }

# The process listening on the editor's port, if it was started from this project
editor_pid() {
  local pid
  for pid in $(lsof -nP -tiTCP:"$PORT" -sTCP:LISTEN 2>/dev/null); do
    [ "$(lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')" = "$DIR" ] && echo "$pid"
  done
}

say() { # a message box when run from the app, plain text in a terminal
  if [ -t 1 ]; then echo "$1"; else osascript -e "display alert \"Case Study Editor\" message \"$1\"" >/dev/null; fi
}

case "${1:-open}" in
  status)
    if running; then echo "running at $URL"; else echo "not running"; fi
    ;;

  stop)
    pids=$(editor_pid)
    if [ -z "$pids" ]; then echo "not running"; exit 0; fi
    # npm starts next, which starts more processes: stop the whole family, not just the listener
    for pid in $pids; do pkill -TERM -P "$pid" 2>/dev/null; kill -TERM "$pid" 2>/dev/null; done
    pkill -TERM -f "$DIR/node_modules/.bin/next dev" 2>/dev/null
    for _ in $(seq 1 20); do running || break; sleep 0.25; done
    if running; then echo "still running: check Activity Monitor for node"; exit 1; fi
    echo "stopped"
    ;;

  open|--no-browser)
    if ! running; then
      free_mb=$(df -m "$DIR" | awk 'NR==2 {print $4}')
      if [ "$free_mb" -lt "$MIN_FREE_MB" ]; then
        say "Only ${free_mb} MB of disk space is free. Free up some space first: the editor needs about ${MIN_FREE_MB} MB."
        exit 1
      fi
      cd "$DIR" || exit 1
      # nohup + &: keep running after this script (and the app) finish
      nohup npm run edit >"$LOG" 2>&1 &
      for _ in $(seq 1 120); do running && break; sleep 0.5; done
      if ! running; then
        say "The editor didn't start. Details are in ~/Library/Logs/case-study-editor.log"
        exit 1
      fi
    fi
    [ "${1:-open}" = "--no-browser" ] || open "$URL"
    ;;

  *)
    echo "usage: $0 [open|stop|status]"
    exit 2
    ;;
esac
