# Sundial on Linux

[README](README.md) · **Linux** · [Building](BUILDING.md) · [FAQ](FAQ.md) · [Troubleshooting](TROUBLESHOOTING.md) · [Notice](NOTICE.md)

Sundial runs on Ubuntu-based and Arch-based distributions on 64-bit PCs, with any desktop: GNOME, KDE Plasma, Xfce, Cinnamon, MATE, LXQt, Budgie, i3 and others.

## What works where

Linux has two kinds of desktop sessions: **X11** (also called Xorg) and **Wayland**. Wayland blocks apps from seeing which window is in front, so app time limits need X11.

| Feature | X11 session | Wayland session |
|---|---|---|
| Daily screen time and allowed hours | Yes | Yes |
| Warnings, lock screen, asking for more time, parent PIN | Yes | Yes |
| Blocked apps closed when they open | Yes | Yes |
| Time limits for single apps, and the "most used apps" list | Yes | No |
| Where you left off picture | Yes | Usually not |
| Lock screen stays on top | Yes | Mostly; some desktops let a window be moved above it |

When a child's PC uses Wayland, the website shows **App limits need X11** next to the device.

**Switching to X11:** on the sign-in screen, click the child's name, then the gear or session menu (usually at the bottom right), and choose the session that ends in **on Xorg** or **(X11)**, for example *Ubuntu on Xorg* or *Plasma (X11)*. The choice is remembered for next time. Xfce, Cinnamon, MATE, LXQt and i3 use X11 already.

## Install

Download the file for your distribution from the [latest release](https://github.com/horalis1/sundial-client/releases/latest):

| Distribution | File | Install with |
|---|---|---|
| Ubuntu, Linux Mint, Pop!_OS, Zorin, elementary, Debian | `Sundial-<version>-amd64.deb` | `sudo apt install ./Sundial-<version>-amd64.deb` |
| Arch, Manjaro, EndeavourOS, Garuda, CachyOS | `Sundial-<version>-x64.pacman` | `sudo pacman -U Sundial-<version>-x64.pacman` |
| Anything else | `Sundial-<version>-x86_64.AppImage` | See [AppImage](#appimage) below |

The `.deb` and `.pacman` packages install Sundial to `/opt/Sundial` and start it at every sign-in for every account, using `/etc/xdg/autostart/sundial.desktop`.

Then, for each child:

1. **Give the child an account without administrator rights.** They must not be in the `sudo` group (Ubuntu) or the `wheel` group (Arch), or they could uninstall Sundial. In *Settings → Users*, make sure the account type is **Standard**.
2. **Sign in as the child.** Sundial opens and asks for the server address and a pairing code.
3. **Get a pairing code on the website** under **Devices → Add a device**, and enter it.
4. **Make sure the tray icon shows.** On GNOME, Sundial's icon needs the *AppIndicator* extension. Ubuntu has it already. On Fedora-style or plain GNOME, install *AppIndicator and KStatusNotifierItem Support* from the Extensions app. Every other desktop shows tray icons by default.

On GNOME, KDE, Xfce and most other desktops, left-click the icon to open Sundial's window. If clicking only shows a menu, choose **Open Sundial** from it.

### AppImage

The AppImage needs no installation, but it's also the easiest to remove, so use the `.deb` or `.pacman` package on a child's PC when you can.

```sh
chmod +x Sundial-<version>-x86_64.AppImage
./Sundial-<version>-x86_64.AppImage
```

It adds itself to the child's own startup apps (`~/.config/autostart/sundial.desktop`) the first time it runs. Keep the file in a folder the child can't change.

Ubuntu 24.04 and newer block the sandbox that AppImages use. If it closes immediately, run it with `--no-sandbox`, or use the `.deb` package instead.

## Updating

Install the newer package the same way. The pairing is kept.

## Uninstalling

```sh
sudo apt remove sundial-client     # Ubuntu-based
sudo pacman -R sundial-client      # Arch-based
```

This also removes the startup entry. Then remove the PC on the website under **Devices**.

## How hard is it to get around?

Without administrator rights, a child can't uninstall Sundial or remove its startup entry. If Sundial is closed, its watchdog starts it again within a few seconds.

A child could turn it off for their own account in their desktop's *Startup Applications* settings, which takes effect at the next sign-in. The website shows the device as **Offline** when that happens.

Anyone with `sudo` can remove Sundial, so only parents should have it.

## Troubleshooting

**The lock screen doesn't cover everything, or can be moved.** The child is probably in a Wayland session. Switch it to X11 as described above.

**App limits don't count anything.** Same cause: the session is Wayland.

**No tray icon on GNOME.** Install the AppIndicator extension (see Install, step 4).

**Sign out on the lock screen does nothing.** It uses `loginctl terminate-session`. That works on systemd-based distributions, which includes all Ubuntu- and Arch-based ones.

**Where are the settings and logs?** In `~/.config/Sundial/` for each account. `sundial.log` is the log.
