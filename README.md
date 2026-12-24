# jk-extensions

A collection of lightweight browser extensions for Chrome and Firefox.

## JK YouTube

A lightweight Chrome extension for YouTube. Its first feature opens channel
home pages on the Videos tab, while allowing manual navigation back to Home.
The feature can be turned off on the extension's options page.

### Development

Load `extensions/youtube-tweaks` as an unpacked extension in
`chrome://extensions`. Run the automated checks with
`node --test tests/*.test.js`.
See `spec.md` for the scope and manual verification checklist.
