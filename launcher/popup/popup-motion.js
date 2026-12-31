const arrivalKey = "jkPopupArrival";
let departure;

function canAnimate() {
  return !matchMedia("(prefers-reduced-motion: reduce)").matches && typeof document.body.animate === "function";
}

export async function navigatePopup(url, direction) {
  if (departure) return;
  let hidden = false;
  try {
    if (canAnimate()) {
      const target = new URL(url, location.href).href;
      const offset = direction === "back" ? 18 : -18;
      const animation = document.body.animate([
        { opacity: 1, transform: "none" },
        { opacity: 0, transform: `translateX(${offset}px) scale(.97)` },
      ], { duration: 115, easing: "cubic-bezier(.4, 0, 1, 1)", fill: "forwards" });
      departure = animation;
      window.addEventListener("pagehide", () => {
        hidden = true;
        departure = null;
        animation.cancel();
      }, { once: true });
      await animation.finished;
      if (!hidden) {
        sessionStorage.setItem(arrivalKey, JSON.stringify({ target, direction, until: Date.now() + 2000 }));
      }
    }
  } catch {
    // Navigation does not depend on animation or storage.
  }
  if (!hidden) location.assign(url);
}

export function animatePopupArrival() {
  try {
    const arrival = JSON.parse(sessionStorage.getItem(arrivalKey));
    if (!arrival) return;
    sessionStorage.removeItem(arrivalKey);
    if (arrival.target !== location.href || arrival.until < Date.now() || !canAnimate()) return;

    const offset = arrival.direction === "back" ? -26 : 26;
    document.body.animate([
      { opacity: 0.2, transform: `translateX(${offset}px) scale(.97)` },
      { opacity: 1, transform: "none" },
    ], { duration: 225, easing: "cubic-bezier(.16, 1, .3, 1)" });
  } catch {
    // An arrival without a transition still shows the new popup.
  }
}
