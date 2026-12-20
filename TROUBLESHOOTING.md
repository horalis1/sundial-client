# Sundial for Windows: Troubleshooting

[README](README.md) · [Linux](LINUX.md) · [Building](BUILDING.md) · [FAQ](FAQ.md) · **Troubleshooting** · [Notice](NOTICE.md)

Most problems leave a message in the log file. Open it by pressing **Win+R**, typing `%APPDATA%\Sundial\sundial.log` and pressing Enter. It's per Windows account, so sign in as the child first. It's kept under 1 MB; the previous log is `sundial.log.old`.

## Installing

**"Windows protected your PC" when running the installer.**
The installer isn't code-signed yet. Click **More info → Run anyway**.

**The installer asks for a password the child doesn't know.**
That's expected: installing needs an administrator. Enter a parent's administrator password.

**Windows Security removed the installer.**
Open **Windows Security → Virus & threat protection → Protection history**, select the item and choose **Restore**.

## Pairing

**"Couldn't reach the server. Check the internet connection."**
- Check the server address. Open it in a browser on the same PC; you should see the Sundial sign-in page.
- Free servers can take up to a minute to wake up. Wait and try again.
- A home server must be reachable from the PC: use its IP address (`http://192.168.x.x:3000`, not `localhost`) and allow Node.js through its firewall.

**"That code didn't work. Ask a parent for a new one."**
Codes work once and expire after 15 minutes. Create a new one on the website.

**The setup window doesn't appear.**
Click the Sundial icon in the tray (you may need the **^** arrow to see it). On accounts that aren't paired, Sundial starts hidden.

## While it's running

**The tray icon is grey (offline).**
It hasn't reached the server for 5 minutes. Limits still apply. Check the internet connection and the log for errors. It reconnects on its own.

**Time left on the PC doesn't match the website.**
They sync about once a minute. Small differences catch up quickly. Bigger ones usually mean the PC is offline.

**The PC locked at the wrong time.**
Check the child's time zone on their **Settings** tab on the website, and the allowed hours for that day.

**An app wasn't closed when its time ran out.**
- App limits use the program's file name (for example `minecraft.exe`). Games often run through a launcher with a different name; set limits on the program that appears under **Apps & games** on the website while the game is running.
- Apps running as administrator can't be closed from a child's standard account.

**The lock screen doesn't cover a second monitor.**
Sundial covers every display it sees when the lock appears, and redraws if a display is added or removed. If one is missed, sign out and back in.

**The parent PIN says "No parent PIN is set yet".**
Set it on the website under **Settings**. The PC receives it within a minute while it's online.

**"Too many wrong tries."**
Five wrong PINs lock the PIN for 5 minutes. Wait and try again.

**Approved time didn't unlock the PC.**
The PC checks for answers every few seconds while a request is waiting, but it has to be online. Check the tray icon isn't grey.

## Starting and stopping

**Sundial doesn't start after signing in.**
Signing out always closes Sundial, like every other app; it should start again within a few seconds of signing back in.
- Make sure it was installed with `Sundial-Setup-<version>.exe`. Running `Sundial.exe` straight from a build folder doesn't create the startup task.
- Open **Task Scheduler** and check that a task named `Sundial` exists and is enabled. If it's missing, reinstall Sundial.
- Check **Settings → Apps → Startup** and make sure **Sundial** is turned on.

**I need to stop Sundial temporarily.**
Use the parent PIN to turn limits off for up to the rest of the day. To remove it completely, uninstall it from an administrator account.

**The PC was removed on the website and now asks to pair again.**
That's expected. Pair it with a new code, or uninstall it.

## Starting over on one account

To forget the pairing and saved data for the current Windows account:

1. Uninstall Sundial, or end it in Task Manager and quickly continue.
2. Delete the folder `%APPDATA%\Sundial`.
3. Start Sundial again from the Start menu and pair it.

## Reporting a problem

Open an issue on the repository with:
- the Sundial version (on the website's **Devices** page),
- your Windows version,
- what happened and what you expected,
- the relevant lines from `sundial.log`. Remove anything private first.
