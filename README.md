# jk-extensions

A collection of lightweight browser extensions for Chrome and Firefox.

## Organization

Each independent extension lives in `extensions/<name>/`, with its own
manifest and package. The launcher lives in `launcher/` and is not required
to use the other extensions.

The architecture, release workflow, and current scope are described in
[spec.md](spec.md). The first extension has yet to be defined.

## Try the launcher

In Chrome, open `chrome://extensions`, enable **Developer mode**, and select
**Load unpacked**. Choose the `launcher/` folder and open its popup from the
extensions toolbar. Its catalog is initially empty.

The launcher does not install extensions automatically. Once the catalog
includes extensions, you can find installation instructions in the popup and
optionally grant the management permission.
