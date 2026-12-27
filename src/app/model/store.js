// ---------- what this browser remembers ----------
// current: the design in use. saved: list of analyses. seen: the welcome note was shown. sky: weather background on or off.
// cautionAccepted: the caution notice was accepted
const STORE = 'basilwet.',
  FORMER_STORE = 'dratmech.'; // used until version 8. Its entries are copied once and left in place.
const store = {
  get(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(STORE + key)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(STORE + key, JSON.stringify(value));
      return true;
    } catch {
      return false; // storage is blocked or full
    }
  },
  copyFormerEntries() {
    try {
      for (const key of ['current', 'saved', 'seen', 'sky']) {
        const former = localStorage.getItem(FORMER_STORE + key);
        if (former != null && localStorage.getItem(STORE + key) == null) localStorage.setItem(STORE + key, former);
      }
    } catch {
      // storage is blocked, so there is nothing to copy
    }
  },
};
