#!/bin/bash
# Opens Sticky Board as a small widget window using Google Chrome.
DIR="$(cd "$(dirname "$0")" && pwd)"
open -na "Google Chrome" --args --app="file://$DIR/index.html" --window-size=380,620 --user-data-dir="$HOME/.sticky-board-widget"
