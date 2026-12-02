# Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

The Windows installer (`Sundial-Setup-<version>.exe`) attached to each [release](https://github.com/horalis1/sundial-client/releases) is built by the [Release workflow](.github/workflows/release.yml) on GitHub Actions, directly from the tagged source in this repository, and then signed through SignPath. Nothing is built or signed on a personal computer.

## Team roles

| Role | Members |
|---|---|
| Committers and reviewers | [horalis1](https://github.com/horalis1) |
| Approvers | [horalis1](https://github.com/horalis1) |

Every signing request is approved by hand in SignPath by an approver before the signed installer is published. All team members use multi-factor authentication on GitHub and SignPath.

## Privacy policy

This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it.

Sundial is installed by a parent, who pairs it with a Sundial server they choose. It only talks to that server, and sends:

- daily screen time totals, and time per app
- the names and icons of apps that were used
- requests for more time, with the note the child typed
- the device's name, the Sundial version, the platform, and whether the PC's clock or time zone looks changed
- which one-time unlock codes were used

It never sends screenshots, keystrokes, window contents or browsing history. The "where you left off" picture stays in memory on the PC and is deleted when the PC unlocks.

The server's operator controls that data. See the [sundial-server](https://github.com/horalis1/sundial-server) repository for what the server stores.
