# Contributing to RoadPulse-ScreenBridge

Start with a fresh checkout and the README setup. Use synthetic data and an isolated test directory. Do not use precise locations, real reports, QR invites, passcodes, browser session data or desktop recordings.

1. Create a topic branch for one change. Include a small regression test.
2. Run `python -m unittest discover -q`. For UI changes, also check a narrow mobile viewport and a desktop browser.
3. Review `git diff --cached` locally. Explain the expected behavior, test environment and any limitations in the pull request.
