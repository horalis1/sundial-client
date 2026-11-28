# Building the installer and publishing a release

## What you need

- Windows 10 or 11, 64-bit.
- [Node.js](https://nodejs.org) 20 or newer.
- [Git](https://git-scm.com), to clone the repository.
- About 2 GB of free disk space for dependencies and the build.

## Build

```powershell
git clone https://github.com/horalis1/sundial-client.git
cd sundial-client
npm ci
npm run dist
```

The build takes 2 to 5 minutes; the first one also downloads Electron and the installer tools. It creates:

| File | What it is |
|---|---|
| `dist\Sundial-Setup-<version>.exe` | **The installer.** This is the file to give out and attach to releases. |
| `dist\win-unpacked\Sundial.exe` | The app without installing, for quick testing. It doesn't set up the startup task. |

### Pre-filling the server address

If everyone using your builds connects to the same server, bake its address into the installer so pairing only needs a code:

```powershell
$env:SUNDIAL_SERVER = "https://your-sundial.onrender.com"
npm run dist
```

The setup window can still change it. Clear the variable afterwards with `Remove-Item Env:SUNDIAL_SERVER`.

### The version number

The version comes from `"version"` in `package.json`. It appears in the installer's file name and on the website's **Devices** page. Raise it for every release (for example `0.1.0` → `0.1.1` for fixes, `0.2.0` for new features). Installing a newer version over an older one upgrades it in place and keeps the pairing.

## Linux packages

The Linux AppImage, `.deb` and `.pacman` packages are built on GitHub Actions by [.github/workflows/linux.yml](.github/workflows/linux.yml), on an Ubuntu machine.

- **On every push to `main`** it runs the tests, including a real check of window tracking on a virtual X11 desktop.
- **To build the packages**, open **Actions → Linux → Run workflow**. Enter a release tag such as `v0.3.0` to attach the files to that release, or leave it empty to download them from the run's *Artifacts* instead. You can also enter a server address to build in.

To build them yourself on an Ubuntu machine: `sudo apt install libarchive-tools rpm`, then `npm ci` and `npm run dist:linux`. The files appear in `dist/`.

## Publish a release on GitHub

The workspace's `release-client.ps1` does all of this, including the Linux build: `.\release-client.ps1 -Version 0.3.0`. The manual steps are:

1. **Raise the version** in `package.json`, commit and push.
2. **Build** with `npm run dist` (see above).
3. On GitHub, open the repository and choose **Releases → Draft a new release**.
4. **Choose a tag:** type `v` plus the version, for example `v0.1.1`, and pick **Create new tag on publish**. Leave the target as `main`.
5. **Release title:** for example `Sundial 0.1.1`.
6. **Notes:** a short list of what changed. Mention that Windows may show a SmartScreen warning (*More info → Run anyway*) until the installer is signed.
7. **Attach** `dist\Sundial-Setup-<version>.exe` by dragging it into the *Attach binaries* box. Wait for the upload to finish; it's about 120 MB.
8. Click **Publish release**.
9. To add the Linux packages, open **Actions → Linux → Run workflow** and enter the tag.

The download link for the latest version is always `https://github.com/horalis1/sundial-client/releases/latest`.

Installed copies don't update themselves. Run the new installer on each PC; it replaces the old version and keeps the pairing.

## Code signing (optional)

Unsigned installers trigger Windows SmartScreen (*"Windows protected your PC"*). To remove the warning, sign the installer with a code-signing certificate, either from a certificate authority (about $100–300 a year) or through Microsoft's Azure Trusted Signing (about $10 a month). electron-builder signs during `npm run dist` when these environment variables are set:

```powershell
$env:CSC_LINK = "C:\path\to\certificate.pfx"
$env:CSC_KEY_PASSWORD = "certificate password"
npm run dist
```

Never commit the certificate or its password.

## Build problems

**`npm ci` fails with a lockfile error.** Run `npm install` once, then commit the updated `package-lock.json`.

**`npm warn install-scripts`.** Safe to ignore. Newer versions of npm don't run install scripts automatically; Electron downloads what it needs when you first run or build it.

**The build fails while downloading Electron or NSIS.** It's a network problem. Run `npm run dist` again. Behind a proxy, set `HTTPS_PROXY` first.

**"Cannot find module 'koffi'" or a koffi error when starting the app.** Run `npm ci` again; koffi needs its Windows x64 package, which npm installs automatically on 64-bit Windows.

**The build says the Electron version is a range.** Keep `electron` pinned to an exact version in `package.json` (no `^`). electron-builder needs it to download the right files.

**Windows Defender deletes or quarantines the installer.** This sometimes happens with new, unsigned installers. Check **Windows Security → Protection history**, restore it, and report it to Microsoft as a false positive. Signing (above) prevents this.
