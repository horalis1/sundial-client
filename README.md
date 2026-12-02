<p align="center"><img src="docs/banner.png" alt="Sundial" width="600"></p>

# Sundial for Windows and Linux

Sundial runs on a child's Windows or Linux PC and enforces the screen time and app limits a parent sets on the Sundial website. The website and server live in the [sundial-server](https://github.com/horalis1/sundial-server) repository.

- **Daily screen time and allowed hours**, shared across all of a child's PCs.
- **Warnings** at 15, 5 and 1 minute left, then a red countdown above the taskbar clock for the last 10 seconds.
- **A full-screen lock** when time is up or outside allowed hours, with *Ask for more time*, *Parent PIN* and *Sign out*.
- **Requests for more time** that a parent approves or declines on the website. The PC unlocks within seconds.
- **App and game limits:** a daily limit per app, or block it completely.
- **Keeps working offline** and catches up when the connection is back.
- **Hard to get around:** starts at every sign-in, restarts itself if it's closed, has no Quit option, and ignores changes to the PC's clock.

## Contents

- [Requirements](#requirements)
- [Install on a child's PC](#install-on-a-childs-pc)
- [Using it](#using-it)
- [Uninstalling](#uninstalling)
- [Where things are stored](#where-things-are-stored)
- [Developing](#developing)
- [Linux: install, X11 and Wayland](LINUX.md)
- [Building the installer and publishing a release](BUILDING.md)
- [FAQ](FAQ.md) · [Troubleshooting](TROUBLESHOOTING.md)

## Requirements

- Windows 10 or 11, 64-bit, or a 64-bit Ubuntu-based or Arch-based Linux. Linux installs are covered in [LINUX.md](LINUX.md); the rest of this page describes Windows.
- A running Sundial server, and a parent account on it.
- An administrator password for the PC, to install.

## Install on a child's PC

1. **Give the child a standard Windows account**, not an administrator account (**Settings → Accounts → Family & other users**). A standard account can't uninstall Sundial or remove the task that keeps it running.
2. **Download the installer**, `Sundial-Setup-<version>.exe`, from the [Releases page](https://github.com/horalis1/sundial-client/releases).
3. **Sign in to Windows as the child** and run the installer. Enter an administrator password when Windows asks.
   - If Windows shows *"Windows protected your PC"*, click **More info → Run anyway**. The installer isn't code-signed yet.
4. **Pair the PC.** Sundial opens a setup window when the installer finishes:
   - **Server address:** your Sundial website, for example `https://your-sundial.onrender.com`.
   - **Pairing code:** on the website, open the child's **Devices** tab and choose **Add a device**. The code works once and lasts 15 minutes.
   - **Name for this PC:** shown on the website.
5. Click **Pair this PC**. The first pairing can take up to a minute if the server was asleep.

Sundial now runs in the system tray and starts every time someone signs in.

Each Windows account is paired separately. Install once per PC, then pair while signed in as each child who uses it. On accounts that aren't paired, such as a parent's, Sundial stays quietly in the tray; click its icon to set it up.

## Using it

**Tray icon.** Blue normally, amber with 15 minutes or less left, red when locked, grey when offline. Click it to open the tray window:
- **Today** shows time left, today's allowed hours, the most-used apps, and the status of any request.
- **Settings** lets the child pick their lock screen color (Sunset by default), a light or dark theme or Match Windows, and whether to show where they left off.

**Lock screen.** When time is up, or outside allowed hours, every screen is covered with the child's lock color (or dark grey in the dark theme). It shows why the PC is locked, when screen time comes back, and the buttons to ask for more time or enter the parent PIN. While a request is waiting, it says so and unlocks by itself if the parent approves.

**Where you left off.** Just before the lock appears, Sundial takes one picture of the main screen and shows it on the lock screen. Clicking it shows it full size. The picture is only for viewing: the apps behind it can't be used. It is kept in memory only, is never saved to disk or sent anywhere, and is thrown away when the PC unlocks. Parents can't see it. The child can turn it off in the tray window under **Settings**.

**Asking for more time.** From the tray window, or from the lock screen: choose 15 min, 30 min, 1 hr or 2 hr and add an optional note. The parent sees it on the website. If they approve it, the PC unlocks on its own.

**Unlock codes.** A parent can make a one-time code on the website (child's page → **Unlock code**) and read it out. On the lock screen, **I have a code** takes the 8-digit code and unlocks for the amount the parent picked. A code works once, until midnight, on any of the child's PCs, even offline. After 5 wrong codes the PC waits 5 minutes, then twice as long each time, up to an hour.

**Parent PIN.** Set the PIN on the website under **Settings**; PCs receive it on their next sync. On the PC, click the tray icon and choose **Parent**, or **Parent PIN** on the lock screen, to:
- turn limits off for 30 minutes, 1 hour or the rest of the day,
- turn limits back on,
- unpair the PC.

Five wrong PINs lock the PIN out for 5 minutes. The PIN works offline.

**App hours.** A parent can allow an app only at certain times, on the website's schedule calendar. Opening it outside those times closes it with a message saying when it's allowed again. While it's open, the usual 5-minute and 1-minute warnings come before its time ends.

**App limits.** When an app's daily time runs out, Sundial warns that it will close in 1 minute, then closes it. Blocked apps close as soon as they open. Both notifications have a button to ask for more time.

**What counts as screen time.** Time while the PC is unlocked and someone has used the mouse or keyboard in the last 5 minutes. Apps the parent marks as *Always allowed* don't count.

## Uninstalling

Sign in with an administrator account and go to **Settings → Apps → Installed apps → Sundial → Uninstall**. This removes the app and the startup task. Then remove the PC on the website under **Devices**.

## Where things are stored

| What | Where |
|---|---|
| The app | `C:\Program Files\Sundial` |
| Startup task | Task Scheduler → `Sundial` (runs at every sign-in and every 5 minutes) |
| Backup startup entry | Settings → Apps → Startup → `Sundial` (added by the app itself, so it also restarts at sign-in when it wasn't installed with the installer) |
| Pairing, rules and today's usage (encrypted) | `%APPDATA%\Sundial\state.bin` |
| Log file | `%APPDATA%\Sundial\sundial.log` |

`state.bin` is encrypted with Windows (DPAPI) for the signed-in user.

## Developing

Requires Node.js 20 or newer and Windows.

```powershell
npm install
npm run dev -- --server=http://localhost:3000
```

Run a Sundial server locally first (see the server repository). The `--dev` mode that `npm run dev` uses counts 1 real second as 10 seconds of screen time.

| Flag | What it does |
|---|---|
| `--server=<url>` | Server address to use. |
| `--pair=<code>` | Pair with this code without showing the setup window. |
| `--hidden` | Start in the tray without opening the setup window. |
| `--reset` | Forget the pairing on this Windows account. |
| `--dev` | Faster time, and Ctrl+Shift+Q dismisses the lock for 2 minutes. |
| `--windowed-lock` | (with `--dev`) Show the lock screen in a normal window. |
| `--time-left=<time>` | (with `--dev`) Pretend this much screen time is left, in real time: `45`, `45s`, `2m`, `1m30s` or `1h`. It counts down only while the PC is in use, then locks. Use it to test the warnings, the 10-second countdown and the lock. |
| `--user-data=<folder>` | (with `--dev`) Keep settings and pairing in this folder, so testing doesn't touch an installed copy. |
| `--watchdog` | Run the restart watchdog in development (it's always on in the installed app). |

Use the `--name=value` form. Electron can exit early when a bare URL is followed by other arguments.

To build the installer and publish a release, see [BUILDING.md](BUILDING.md). Releases are signed through SignPath; see [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md).

## License

Sundial is free software under the GNU General Public License v3.0 or later. See [LICENSE](LICENSE). Copies and modified versions must keep the credit "Based on Sundial by horalis1". The details are in [NOTICE.md](NOTICE.md).
