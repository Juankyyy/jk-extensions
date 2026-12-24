import { NORMAL_LEVEL } from "./levels.js";

const sessions = new Map();
let context;

function snapshot() {
  return Array.from(sessions, ([tabId, { level }]) => ({ tabId, level }));
}

function updateGain(session) {
  const now = context.currentTime;
  const gain = session.gain.gain;
  gain.cancelScheduledValues(now);
  gain.setTargetAtTime(session.muted ? 0 : session.level / NORMAL_LEVEL, now, 0.015);
}

function stop(tabId) {
  const session = sessions.get(tabId);
  if (!session) return;
  sessions.delete(tabId);
  session.stream.getTracks().forEach((track) => track.stop());
  session.source.disconnect();
  session.gain.disconnect();
}

async function start({ tabId, streamId, level, muted }) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId },
    },
    video: false,
  });
  let source;
  let gain;
  let resumeTimeout;
  try {
    context ??= new AudioContext();
    if (context.state !== "running") {
      const timeout = new Promise((_, reject) => {
        resumeTimeout = setTimeout(() => reject(new Error("Audio output did not start")), 3000);
      });
      await Promise.race([context.resume(), timeout]);
    }
    const track = stream.getAudioTracks()[0];
    if (track?.readyState !== "live") throw new Error("Tab audio has already ended");

    source = context.createMediaStreamSource(stream);
    gain = context.createGain();
    gain.gain.value = muted ? 0 : level / NORMAL_LEVEL;
    source.connect(gain).connect(context.destination);
    sessions.set(tabId, { stream, source, gain, level, muted });
    track.addEventListener("ended", () => {
      if (sessions.get(tabId)?.stream !== stream) return;
      stop(tabId);
      chrome.runtime.sendMessage({ target: "volume-worker", type: "ended" })
        .catch((error) => console.warn("Could not report ended capture:", error));
    }, { once: true });
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    source?.disconnect();
    gain?.disconnect();
    throw error;
  } finally {
    clearTimeout(resumeTimeout);
  }
}

function setLevel(tabId, level) {
  const session = sessions.get(tabId);
  if (!session) return;
  if (level === NORMAL_LEVEL) {
    stop(tabId);
  } else {
    session.level = level;
    updateGain(session);
  }
}

async function handle(message) {
  switch (message.type) {
    case "list":
      break;
    case "start":
      await start(message);
      break;
    case "set":
      setLevel(message.tabId, message.level);
      break;
    case "limit":
      for (const [tabId, { level }] of sessions) {
        if (level > message.limit) setLevel(tabId, message.limit);
      }
      break;
    case "mute": {
      const session = sessions.get(message.tabId);
      if (session) {
        session.muted = message.muted;
        updateGain(session);
      }
      break;
    }
    default:
      throw new Error("Unknown audio request");
  }
  return snapshot();
}

chrome.runtime.onMessage.addListener((message, _sender, respond) => {
  if (message?.target !== "volume-audio") return;
  handle(message).then(
    (activeSessions) => respond({ ok: true, sessions: activeSessions }),
    (error) => respond({ ok: false, error: error.message }),
  );
  return true;
});
