# jk-extensions

A collection of lightweight browser extensions for Chrome.

## <img src="extensions/youtube-tweaks/icons/icon-32.png" alt="" width="32" height="32"> JK YouTube

A lightweight Chrome extension for YouTube. Its first feature opens channel
home pages on the Videos tab, while allowing manual navigation back to Home.
The feature can be turned off on the extension's options page.

### Installation

Download the Chrome ZIP from [GitHub Releases](https://github.com/Juankyyy/jk-extensions/releases),
extract it, and select the folder containing `manifest.json` using **Load unpacked**
in `chrome://extensions` with **Developer mode** enabled.

### Development

Load `extensions/youtube-tweaks` as an unpacked extension in
`chrome://extensions`. Run the automated checks with
`node --test tests/*.test.js`.
See `spec.md` for the scope and manual verification checklist.
