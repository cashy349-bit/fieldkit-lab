![fieldkit-lab](docs/header.svg)

[![Tests](https://github.com/cashy349-bit/fieldkit-lab/actions/workflows/tests.yml/badge.svg)](https://github.com/cashy349-bit/fieldkit-lab/actions/workflows/tests.yml) [![GitHub stars](https://img.shields.io/github/stars/cashy349-bit/fieldkit-lab?style=flat&color=248663)](https://github.com/cashy349-bit/fieldkit-lab/stargazers) [![Last commit](https://img.shields.io/github/last-commit/cashy349-bit/fieldkit-lab)](https://github.com/cashy349-bit/fieldkit-lab/commits/main/) [![Issues](https://img.shields.io/github/issues/cashy349-bit/fieldkit-lab)](https://github.com/cashy349-bit/fieldkit-lab/issues)

**One Python process, two browser tools.** RoadPulse turns motion samples into a ride you can replay. ScreenBridge lets a host approve a second device for a live demo. Both start locally without an account or a cloud API.

[Run locally](#run-locally) · [Demo walkthrough](#demo-walkthrough) · [How it works](#how-it-works) · [Field manual](docs/field-manual.md)

## Run locally

Python 3.9+ and a modern browser are enough. No pip dependencies.

```sh
git clone https://github.com/cashy349-bit/fieldkit-lab.git
cd fieldkit-lab
python run.py
```

Open [RoadPulse](http://127.0.0.1:8787/), [ScreenBridge](http://127.0.0.1:8787/bridge) or the [council dashboard](http://127.0.0.1:8787/council) on the host. Keep the terminal open.

## Demo walkthrough

| Time | Action | What to look for |
| --- | --- | --- |
| 0–15 s | Choose **Simulate 15 s** | Three synthetic jolts near 3, 7 and 12 seconds, plotted in the header above |
| 15–30 s | Use **Next impact** and replay the ride | Compare each spike with its position on the route |
| 30–45 s | Open the council dashboard | Submit a fictional report and change its repair status |
| 45–60 s | Open ScreenBridge and choose **Drive** | Try the on-screen gamepad or switch to Canvas and export a drawing |

### Pair a second device

On a trusted private Wi-Fi network, stop the local server and run `python run.py --lan` on a desktop. Open the host's loopback page, scan the short-lived invite with a phone, verify the six-digit code together and approve the viewer. Share a disposable browser tab. Use **Disconnect all** when finished.

> [!WARNING]
> Keep the server off the public internet. HTTP pairing and JPEG fallback are unencrypted. Use fictional reports. Never publish pairing codes, live QR images, location traces or photos of identifiable people. Read the [LAN and TLS instructions](docs/field-manual.md) before testing.

## How it works

- [Motion processing](motion.js) tracks a moving acceleration baseline and groups nearby peaks. The score depends on the vehicle, phone mount and speed. It cannot certify a road or repair.
- [Maps](map.js) support offline traces and optional online tiles. Online map requests can reveal the approximate area.
- [The server](run.py) stores community reports in local SQLite and coordinates pairing. Rides stay in browser storage.
- [ScreenBridge](bridge.js) uses browser media and WebRTC for supported peers. The display wall crops a shared stream. Desktop capture requires a compatible desktop browser.

The two tools share a server. To show a ride to viewers, select the RoadPulse tab in the browser's sharing dialog. See [QR attribution](LICENSE-QR.txt).

## Development

Run `python -m unittest discover -q` from the repository root in a clean checkout. The same command runs in GitHub Actions on Python 3.12 and 3.13.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Report a bug](https://github.com/cashy349-bit/fieldkit-lab/issues/new?template=bug.md)
