// A deadline survives timer throttling. Check it before accepting resumed input.
export function idleDeadline(expire, now = Date.now) {
  let timer,
    duration = 0,
    deadline = 0;
  function check() {
    clearTimeout(timer);
    if (!duration) return false;
    const left = deadline - now();
    if (left <= 0) {
      duration = 0;
      expire();
      return true;
    }
    timer = setTimeout(check, left);
    return false;
  }
  function start(ms) {
    duration = ms;
    deadline = now() + duration;
    check();
  }
  return {
    start,
    check,
    activity() {
      if (!duration) return false;
      if (now() >= deadline) return check();
      deadline = now() + duration;
      return false;
    },
  };
}

export function setupIdle(expire) {
  const choice = document.getElementById("autoLock");
  choice.hidden = false;
  const stored = localStorage.getItem("autoLockMinutes");
  if ([...choice.options].some((o) => o.value === stored))
    choice.value = stored;
  const clock = idleDeadline(expire);
  const restart = () => clock.start(Number(choice.value) * 60000);
  choice.onchange = () => {
    localStorage.setItem("autoLockMinutes", choice.value);
    restart();
  };
  for (const event of [
    "pointerdown",
    "pointermove",
    "keydown",
    "wheel",
    "beforeinput",
  ]) {
    window.addEventListener(
      event,
      (e) => {
        if (e.isTrusted && clock.activity()) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      { capture: true, passive: false },
    );
  }
  document.addEventListener("visibilitychange", clock.check, true);
  window.addEventListener("pageshow", clock.check, true);
  window.addEventListener("focus", clock.check, true);
  restart();
  return restart;
}
