"use strict";

const { cpSync, mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { basename, dirname, join, relative, resolve, sep } = require("node:path");
const { isDeepStrictEqual } = require("node:util");
const catalog = require("../launcher/catalog.json");
const launcher = require("../launcher/manifest.json");

const modulePages = {
  markdown: { action: { label: "Open viewer", page: "viewer.html" }, settings: { page: "options.html" } },
  translate: {
    action: { label: "Translate text", page: "popup/popup.html", popup: true },
    settings: { page: "popup/popup.html#settings", popup: true },
  },
  volume: {
    action: { label: "Adjust volume", page: "popup/popup.html", popup: true },
    settings: { page: "options/options.html" },
  },
  "youtube-tweaks": { action: { dialog: true }, settings: { dialog: true } },
};
const root = resolve(__dirname, "..");

function bundlePage(directory, destination) {
  return destination.page ? { ...destination, page: `${directory}/${destination.page}` } : destination;
}

function getModules() {
  return catalog.map(({ releaseName: id, name, description, es, features }) => {
    const manifest = require(`../extensions/${id}/manifest.json`);
    const directory = `modules/${id}`;
    const { action, settings } = modulePages[id];
    const scripts = (manifest.content_scripts ?? []).map(({ css, js, matches, run_at, world }, index) => ({
      id: `${id}-${index}`,
      matches,
      js: js.map((file) => `${directory}/${file}`),
      ...(css && { css: css.map((file) => `${directory}/${file}`) }),
      ...(run_at && { runAt: run_at }),
      ...(world && { world }),
    }));
    const origins = id === "youtube-tweaks"
      ? Array.from(new Set(scripts.flatMap(({ matches }) => matches)))
      : manifest.host_permissions ?? [];
    const permissions = id === "volume" ? { permissions: ["tabs"] } : origins.length ? { origins } : null;
    return {
      id, name, description, es, features, version: manifest.version, stateKey: `jkModule:${id}`, permissions, scripts,
      icon: `${directory}/icons/icon-48.png`,
      action: bundlePage(directory, action),
      settings: bundlePage(directory, settings),
    };
  });
}

function prepareModulePopup(bundle, page) {
  const file = join(bundle, page);
  const source = readFileSync(file, "utf8");
  const popupScript = '<script type="module" src="popup.js"></script>';
  if (!source.includes("</head>") || !source.includes(popupScript)) throw new Error(`Missing popup entry in ${page}.`);
  const style = relative(dirname(file), join(bundle, "popup", "module-popup.css")).split(sep).join("/");
  const link = `  <link rel="stylesheet" href="${style}">\n`;
  const script = relative(dirname(file), join(bundle, "popup", "popup-arrival.js")).split(sep).join("/");
  const arrival = `  <script type="module" src="${script}"></script>\n`;
  writeFileSync(file, source.replace(popupScript, `${arrival}  ${popupScript}`)
    .replace("</head>", `${link}</head>`));
}

function stageLauncher(output) {
  const modules = getModules();
  const optionalOrigins = modules.flatMap(({ permissions }) => permissions?.origins ?? []);
  const deepLOrigins = require("../extensions/translate/manifest.json").optional_host_permissions;
  if (!isDeepStrictEqual([...new Set([...optionalOrigins, ...deepLOrigins])].sort(),
    [...launcher.optional_host_permissions].sort())) {
    throw new Error("The launcher manifest does not match the module host permissions.");
  }

  const bundle = join(output, "jk-launcher");
  mkdirSync(dirname(output), { recursive: true });
  mkdirSync(output);
  cpSync(join(root, "launcher"), bundle, {
    recursive: true,
    filter: (file) => basename(file) !== "catalog.json" &&
      !modules.some(({ id }) => file === join(root, "launcher", "icons", `${id}.png`)),
  });
  for (const { id, action } of modules) {
    cpSync(join(root, "extensions", id), join(bundle, "modules", id), {
      recursive: true,
      filter: (file) => basename(file) !== "manifest.json",
    });
    if (action.popup) prepareModulePopup(bundle, action.page);
  }
  cpSync(join(root, "LICENSE"), join(bundle, "LICENSE"));
  writeFileSync(join(bundle, "bundled-modules.js"), `export const modules = ${JSON.stringify(modules, null, 2)};\n`);
  const versions = {
    launcher: launcher.version,
    modules: Object.fromEntries(modules.map(({ id, version }) => [id, version])),
  };
  writeFileSync(join(output, "jk-launcher-versions.json"), `${JSON.stringify(versions, null, 2)}\n`);
  return bundle;
}

module.exports = { getModules, stageLauncher };

if (require.main === module) {
  if (process.argv.length !== 3) {
    console.error("Usage: node scripts/stage-launcher.cjs <new-output-directory>");
    process.exitCode = 1;
  } else {
    console.log(stageLauncher(resolve(process.argv[2])));
  }
}
