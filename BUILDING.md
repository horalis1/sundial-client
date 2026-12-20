# Building the installer and publishing a release

[README](README.md) · [Linux](LINUX.md) · **Building** · [FAQ](FAQ.md) · [Troubleshooting](TROUBLESHOOTING.md) · [Notice](NOTICE.md)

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

Releases are built on GitHub Actions, not on a personal computer, so the published installer always comes straight from the tagged source.

From the workspace, `.\release-client.ps1 -Version 0.3.0`:

1. sets the version and publishes the source,
2. creates the release `v0.3.0` with notes listing the changes since the last release,
3. starts the [Release workflow](.github/workflows/release.yml), which builds the Windows installer, attaches it to the release, and runs the [Linux workflow](.github/workflows/linux.yml) for the AppImage, `.deb` and `.pacman` files,
4. waits for it to finish, which takes about 10 to 15 minutes.

If a release stops halfway, run the same command again: it finishes the existing release instead of making a new one.

Without the script: create the release on GitHub (tag `v<version>`, target `main`), then open **Actions → Release → Run workflow** and enter the tag.

The download link for the latest version is always `https://github.com/horalis1/sundial-client/releases/latest`.

Installed copies don't update themselves. Run the new installer on each PC; it replaces the old version and keeps the pairing.

## Code signing (not set up yet)

The Windows installer is unsigned for now. The Release workflow has a signing step for the free [SignPath Foundation](https://signpath.org/) program, which is skipped until the secrets below exist. SignPath wants an established project, so apply once Sundial has more users. Before applying, add a code signing policy to the homepage and to this repository (SignPath's [conditions](https://signpath.org/terms) list what it must say).

### One-time setup

1. **Turn on two-factor sign-in** for the GitHub account. SignPath requires it for everyone on the project.
2. **Apply** at [signpath.org](https://signpath.org/) with the repository `https://github.com/horalis1/sundial-client`. SignPath checks that the project is open source and that releases are built by GitHub Actions. Once it's approved, you get a SignPath organization.
3. **In SignPath** ([app.signpath.io](https://app.signpath.io)):
   - Add **GitHub** as a trusted build system for the project, and link the `sundial-client` repository.
   - Make sure the project's **artifact configuration** signs the `.exe` inside the uploaded zip. The default for a single file looks like `<zip-file><pe-file path="*.exe"><authenticode-sign/></pe-file></zip-file>`.
   - Note the **organization ID**, the **project slug**, the **signing policy slug** (usually `release-signing`) and the **artifact configuration slug** (usually `initial`).
   - Create an **API token** for a user that's allowed to submit signing requests.
4. **In GitHub**, open the repository's **Settings → Secrets and variables → Actions**:
   - Under **Secrets**, add `SIGNPATH_API_TOKEN` with the API token.
   - Under **Variables**, add `SIGNPATH_ORGANIZATION_ID`. Only add `SIGNPATH_PROJECT_SLUG`, `SIGNPATH_SIGNING_POLICY_SLUG` or `SIGNPATH_ARTIFACT_CONFIGURATION_SLUG` if they differ from `sundial-client`, `release-signing` and `initial`.

### Each release

The workflow uploads the unsigned installer to SignPath and waits up to 2 hours. Open [app.signpath.io](https://app.signpath.io), go to **Signing Requests**, check the request, and click **Approve**. The signed installer is then attached to the release.

Signing doesn't stop the SmartScreen warning straight away. It shows a verified publisher instead of "Unknown publisher", and the warning goes away as the certificate builds a download history.

## Build problems

**`npm ci` fails with a lockfile error.** Run `npm install` once, then commit the updated `package-lock.json`.

**`npm warn install-scripts`.** Safe to ignore. Newer versions of npm don't run install scripts automatically; Electron downloads what it needs when you first run or build it.

**The build fails while downloading Electron or NSIS.** It's a network problem. Run `npm run dist` again. Behind a proxy, set `HTTPS_PROXY` first.

**"Cannot find module 'koffi'" or a koffi error when starting the app.** Run `npm ci` again; koffi needs its Windows x64 package, which npm installs automatically on 64-bit Windows.

**The build says the Electron version is a range.** Keep `electron` pinned to an exact version in `package.json` (no `^`). electron-builder needs it to download the right files.

**Windows Defender deletes or quarantines the installer.** This sometimes happens with new, unsigned installers. Check **Windows Security → Protection history**, restore it, and report it to Microsoft as a false positive. Signing (above) prevents this.
