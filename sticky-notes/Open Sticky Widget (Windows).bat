@echo off
rem Opens Sticky Board as a small widget window using Microsoft Edge (built into Windows).
set "PAGE=%~dp0index.html"
start "" msedge --app="file:///%PAGE:\=/%" --window-size=380,620 --window-position=1500,80
