@echo off
cd /d "%~dp0"
echo Starting Fieldkit locally. For private network pairing run: py run.py --lan
py run.py
pause
