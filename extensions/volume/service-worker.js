import { LIMIT_KEY, NORMAL_LEVEL, readLimit } from "./levels.js";

const bundled = chrome.runtime.id === "djcfkocpgemefcpggkbdpdclbegblcme";
const stateKey = "jkModule:volume";
const audioPage = bundled ? "modules/volume/audio.html" : "audio.html";
let pending = Promise.resolve();

// Serialize changes to the audio document, including its creation and teardown.
function enqueue(task) {
  const result = pending.then(task);
  pending = result.catch(() => {});
  return result;
}

export function stopVolume(commitDisabled) {
  return enqueue(async () => {
    if (await hasAudioDocument()) await chrome.offscreen.closeDocument();
    await commitDisabled();
  });
}

async function hasAudioDocument() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT"],
    documentUrls: [chrome.runtime.getURL(audioPage)],
  });
  return contexts.length > 0;
}

async function audioRequest(type, data = {}) {
  const response = await chrome.runtime.sendMessage({ target: "volume-audio", type, ...data });
  if (!response?.ok) throw new Error(response?.error ?? "Audio document did not respond");
  return response.sessions;
}

async function getSessions() {
  return await hasAudioDocument() ? audioRequest("list") : [];
}

async function closeIfIdle(sessions) {
  if (!sessions.length && await hasAudioDocument()) {
    await chrome.offscreen.closeDocument();
  }
}

function notifyPopup() {
  // The popup may be closed.
  chrome.runtime.sendMessage({ target: "volume-popup", type: "refresh" }).catch(() => {});
}

async function setLevel(tabId, level, limit) {
  level = Math.min(level, limit);
  let sessions = await getSessions();
  const existing = sessions.find((session) => session.tabId === tabId);
  if (!existing && level === NORMAL_LEVEL) return sessions;
  try {
    if (existing) {
      sessions = await audioRequest("set", { tabId, level });
    } else {
      if (!await hasAudioDocument()) {
        await chrome.offscreen.createDocument({
          url: audioPage,
          reasons: ["USER_MEDIA"],
          justification: "Apply local volume gain to audio from a user-selected tab.",
        });
      }
      const tab = await chrome.tabs.get(tabId);
      const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
      sessions = await audioRequest("start", {
        tabId, streamId, level, muted: Boolean(tab.mutedInfo?.muted),
      });
    }
  } catch (error) {
    // A failed start must also close an empty audio document.
    await closeIfIdle(await getSessions());
    throw error;
  }
  await closeIfIdle(sessions);
  return sessions;
}

chrome.runtime.onMessage.addListener((message, _sender, respond) => {
  if (message?.target !== "volume-worker") return;

  enqueue(async () => {
    if (message.type !== "ended" && bundled &&
        (await chrome.storage.local.get(stateKey))[stateKey] !== true) {
      throw new Error("Volume is disabled");
    }
    switch (message.type) {
      case "state":
        return { limit: await readLimit(), sessions: await getSessions() };
      case "set": {
        const { tabId, level } = message;
        if (!Number.isInteger(tabId) || tabId < 0 || !Number.isInteger(level) || level < 0) {
          throw new Error("Invalid tab or volume");
        }
        const limit = await readLimit();
        return { limit, sessions: await setLevel(tabId, level, limit) };
      }
      case "ended":
        await closeIfIdle(await getSessions());
        notifyPopup();
        return {};
      default:
        throw new Error("Unknown volume request");
    }
  }).then(
    (result) => respond({ ok: true, ...result }),
    (error) => {
      console.warn("Volume request failed:", error);
      respond({ ok: false });
    },
  );
  return true;
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes[LIMIT_KEY]) return;
  enqueue(async () => {
    if (await hasAudioDocument()) {
      await closeIfIdle(await audioRequest("limit", { limit: await readLimit() }));
    }
    notifyPopup();
  }).catch((error) => console.warn("Could not update the volume limit:", error));
});

chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (!change.mutedInfo) return;
  enqueue(async () => {
    if (await hasAudioDocument()) {
      await audioRequest("mute", { tabId, muted: change.mutedInfo.muted });
    }
  }).catch((error) => console.warn("Could not update tab mute:", error));
});
