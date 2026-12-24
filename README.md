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
- **Settings**: review permissions and optionally enable download tracking.
- **Local catalog**: the launcher reads its bundled catalog without checking the network
  in the background. It does not install or update extensions automatically.

> **Early development:** the catalog is currently empty, and the first standalone
> extension has yet to be defined. JK Launcher can be tried from the source below.

## 🚀 Getting started

### 1. Get the source

Download the repository using **Code → Download ZIP** on GitHub and extract it, or use
an existing local copy. There are no published releases yet. The launcher is currently
in development on `ext/launcher`; the default branch may not include its latest changes.

### 2. Load the launcher in Chrome

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Select **Load unpacked** and choose the `launcher/` folder.
3. Open **JK Launcher** from Chrome's extensions toolbar.

Chrome may display a permission warning when the launcher is installed or updated. The
catalog starts empty, so there are no project extensions to download or manage yet.

### 3. Install extensions separately

When extensions become available, each one will have its own package and can be used
without the launcher. Installation is manual: extract the extension's ZIP, load its
folder through **Load unpacked**, and keep the extracted folder for Chrome to use.
To update, replace that folder's files with the new version and select **Reload** in
`chrome://extensions`.

## 🔐 Permissions and data

- **Extension management (`management`)** is required. The launcher queries Chrome's
  installed extensions to identify catalog entries and lets you enable or disable them
  when you choose. If the query fails, their state is shown as unchecked rather than
  assumed.
- **Downloads (`downloads`)** is optional and can be granted or removed in the launcher's
  **Ajustes** tab. It gives access to Chrome's download history; the launcher searches
  for completed downloads matching catalog URLs. It does not scan folders, and Chrome's
  information about whether a downloaded file still exists may be out of date.
- Each extension's settings belong to that extension and are stored locally. The
  launcher reads its data while its popup is open; it has no content scripts, service
  worker or periodic background polling.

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
dependencies are required to load it: follow the Chrome instructions above and reload
the extension after changing its files.

Each extension is packaged and released independently. See
[spec.md](spec.md#distribución-y-versiones) for the verification and release workflow,
and [AGENTS.md](AGENTS.md) for project conventions.

</details>

## 🤝 Contributing

Bug reports and ideas are welcome in
[Issues](https://github.com/Juankyyy/jk-extensions/issues). Before proposing a change,
check [spec.md](spec.md) and the project conventions in [AGENTS.md](AGENTS.md).

## 📄 License

[GPL-3.0](LICENSE) — free to use, study, share and improve.

---

<p align="center">⭐ <strong>Finding it useful?</strong> A star helps other people discover the project.</p>
