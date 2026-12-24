export const NORMAL_LEVEL = 100;
export const DEFAULT_LIMIT = 600;
export const LIMIT_KEY = "maxVolume";

export function volumeLimit(value) {
  return Number.isInteger(value) && value >= NORMAL_LEVEL && value <= DEFAULT_LIMIT
    ? value
    : DEFAULT_LIMIT;
}

export async function readLimit() {
  const values = await chrome.storage.local.get(LIMIT_KEY);
  return volumeLimit(values[LIMIT_KEY]);
}
