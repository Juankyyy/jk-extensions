<p align="center">
  <img src="assets/jklauncher-banner.png" alt="JK Launcher">
</p>

<p align="center"><strong>Lightweight browser extensions for everyday tasks.</strong></p>

<p align="center">
  <img src="https://shieldcn.dev/badge/browser-Chrome.svg?variant=secondary&amp;size=xs&amp;mode=dark&amp;logo=googlechrome&amp;logoColor=4285F4&amp;color=3f3f46" alt="Browser: Chrome">
  <img src="https://shieldcn.dev/badge/manifest-V3.svg?variant=secondary&amp;size=xs&amp;mode=dark&amp;color=3f3f46" alt="Manifest V3">
  <a href="LICENSE"><img src="https://shieldcn.dev/badge/license-GPL%203.0.svg?variant=secondary&amp;size=xs&amp;mode=dark&amp;logo=lu:Scale&amp;logoColor=A1A1AA&amp;color=3f3f46" alt="License: GPL-3.0"></a>
</p>

**jk-extensions** is a collection of small, independent browser extensions designed to
solve specific everyday tasks. Use each extension on its own, or use **JK Launcher** as
an optional place to explore and manage the collection.

The project currently targets Chrome. Firefox is a future goal, not a supported browser
yet. The launcher interface is currently in Spanish.

## ✨ JK Launcher

JK Launcher brings the project catalog together in one popup:

- **Overview**: see how many catalog extensions are available, installed, active or
  disabled.
- **Library**: check catalog extensions and enable or disable installed ones. Open an
  active extension's settings when available.
- **Store**: find download links and manual installation instructions for extensions in
  the catalog.
- **Settings**: choose whether to check for updates when opening the launcher.
- **Updates**: by default, opening the popup checks GitHub for stable releases of the launcher and
  catalog extensions. You can disable this in Settings or check manually. There is no background
  polling, and installations and updates remain manual.

## 🧩 Extensions

### <img src="assets/youtube-tweaks.png" alt="" width="32" height="32"> JK YouTube

Lightweight improvements for YouTube.

- Open YouTube channels on the Videos tab by default. You can still navigate back to
  Home manually or turn this feature off in the extension's settings.

## 🚀 Getting started

### 1. Get a package

Look for the Chrome ZIP for JK Launcher or JK YouTube in
[GitHub Releases](https://github.com/Juankyyy/jk-extensions/releases). Extract the ZIP
and keep the extracted folder for Chrome to use.

### 2. Load the extension in Chrome

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Select **Load unpacked** and choose the folder containing `manifest.json`.
3. If you installed JK Launcher, open it from Chrome's extensions toolbar.

Chrome may display a permission warning when the launcher is installed or updated.
JK YouTube works independently and can also be downloaded from the launcher catalog.
To update, replace that folder's files with the new version and select **Reload** in
`chrome://extensions`.

## 🔐 Permissions and data

- **Extension management (`management`)** is required. The launcher queries Chrome's
  installed extensions to identify catalog entries and lets you enable or disable them
  when you choose. If the query fails, their state is shown as unchecked rather than
  assumed.
- **Downloads (`downloads`)** is optional and can be granted or removed in the launcher's
  **Tienda** tab. It gives access to Chrome's download history; the launcher searches
  for completed downloads matching catalog or latest release URLs. It does not scan folders, and Chrome's
  information about whether a downloaded file still exists may be out of date.
- Each extension's settings belong to that extension and are stored locally. The
  launcher reads its data while its popup is open; it has no content scripts, service
  worker or periodic background polling.
- **GitHub API access** is used while the popup is open to check public releases.
  If the check fails, the store still offers its bundled catalog link, which may be old.
- **Storage (`storage`)** keeps the launcher's automatic update-check preference locally.

## 🛠️ For developers

<details>
<summary>Project structure and releases</summary>

| Path | Contents |
|---|---|
| `launcher/` | Independent Chrome launcher, local catalog and popup |
| `launcher/icons/` | Launcher icons used by Chrome and the popup |
| `extensions/` | Independent extensions, each with its own manifest and package |
| `assets/` | Visual assets used by this README |
| `spec.md` | Project scope, architecture and release workflow (Spanish) |

The launcher uses Manifest V3, native HTML, CSS and JavaScript. No build step or
dependencies are required. In a checkout that contains the extension you want to
try, load `launcher/` or `extensions/youtube-tweaks/` and reload the extension after
changing its files. Before the first releases are integrated, use the `ext/launcher`
and `ext/youtube-tweaks` branches, respectively.

Run JK YouTube's automated checks with
`node --test tests/channel-videos.test.js tests/options.test.js`.
Run the launcher's checks with
`node --test tests/releases.test.js tests/popup-preferences.test.js`.

Each extension is packaged independently and project releases may contain multiple packages. See
[spec.md](spec.md#distribución-y-versiones) for the verification and release workflow,
and [AGENTS.md](AGENTS.md) for project conventions.
The launcher checks unified `v<version>` releases for assets named
`<component>-<version>-chrome.zip` (using `jk-launcher` for the launcher), and
also recognizes historical `<component>/v<version>` releases, whose launcher
asset uses `launcher-<version>-chrome.zip`.

</details>

## 🤝 Contributing

Bug reports and ideas are welcome in
[Issues](https://github.com/Juankyyy/jk-extensions/issues). Before proposing a change,
check [spec.md](spec.md) and the project conventions in [AGENTS.md](AGENTS.md).

## 📄 License

[GPL-3.0](LICENSE) — free to use, study, share and improve.

---

<p align="center">⭐ <strong>Finding it useful?</strong> A star helps other people discover the project.</p>
