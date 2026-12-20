# Sundial for Windows: FAQ

[README](README.md) · [Linux](LINUX.md) · [Building](BUILDING.md) · **FAQ** · [Troubleshooting](TROUBLESHOOTING.md) · [Notice](NOTICE.md)

### Can my child just close it?
There's no Quit option. If it's ended in Task Manager, a watchdog process restarts it within seconds. If both are ended at once, the startup task launches it again within 5 minutes. A parent can turn limits off with the PIN.

### Can my child uninstall it?
Not from a standard (non-administrator) Windows account. Uninstalling needs an administrator password. Give children standard accounts.

### Does it work without internet?
Yes. It keeps enforcing the last rules it received and counts screen time offline. Requests for more time need a connection, but the parent PIN works offline.

### What if my child changes the PC's clock or time zone?
Sundial notices clock changes and keeps using the correct time. Schedules follow the time zone set for the child on the website, not the PC's. The website shows a warning next to the device.

### Is it the same time limit on every PC?
Yes. A child's daily allowance is shared across all of their paired PCs.

### Does it record what my child does?
It records which program is in front and for how long, to apply app limits and show usage on the website. It doesn't record keystrokes or read browsing history.

The only picture it takes is the "where you left off" picture on the lock screen. It stays in memory on the PC, is never uploaded, and is deleted when the PC unlocks. Your child can turn it off in the tray window under **Settings**.

### Can it block websites?
Not yet. It limits programs, such as a browser or a game, not individual websites.

### Does it work on Linux?
Yes, on Ubuntu-based and Arch-based distributions with any desktop. Time limits for single apps need an X11 session; everything else also works on Wayland. See [LINUX.md](LINUX.md).

### Does it work on Mac, ChromeOS or phones?
No, only Windows 10 and 11 and Linux. Parents can use the website on any device, including phones.

### What does "Always allowed" do for an app?
The app is never closed, and time spent in it doesn't count toward daily screen time. It's useful for schoolwork or music apps. The lock screen still covers the screen when time is up.

### How do I move a PC to a different child?
Remove the device on the website, then pair it again with a code from the other child's **Devices** tab.

### Several children share one PC. Does that work?
Yes, if each child has their own Windows account. Pair the PC once while signed in as each child, using a code from that child's page.

### How do I update to a new version?
Download the new installer from the Releases page and run it on the PC (an administrator password is needed). It upgrades in place and keeps the pairing.

### Why does Windows warn that the installer is unsafe?
The installer isn't signed with a code-signing certificate yet, so Windows SmartScreen doesn't recognize it. Click **More info → Run anyway**.
