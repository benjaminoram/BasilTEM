// ---------- what this browser remembers ----------
// set: the open set of build-ups. sets: list of saved sets. seen: the welcome note was shown. sky: weather background on or off.
// comparisons: materials compared for one layer, by id of the build-up. folded: the folded palettes. cautionAccepted: the caution notice was accepted
// current and saved: single designs, used until version 13. They are read once and left in place.
const STORE = 'basiltem.',
  // used until version 43 (as BasilWET) and until version 8, the newest first. Their entries are copied once and left in place.
  FORMER_STORES = ['basilwet.', 'dratmech.'],
  KEPT = ['set', 'sets', 'comparisons', 'folded', 'cautionAccepted', 'current', 'saved', 'seen', 'sky'];
function copyEntry(from, to) {
  const text = localStorage.getItem(from);
  if (text == null || localStorage.getItem(to) != null) return;
  try {
    localStorage.setItem(to, text);
  } catch {
    // no room for two of them: the entry moves
    localStorage.removeItem(from);
    try {
      localStorage.setItem(to, text);
    } catch {
      localStorage.setItem(from, text);
    }
  }
}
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
      for (const formerStore of FORMER_STORES) for (const key of KEPT) copyEntry(formerStore + key, STORE + key);
    } catch {
      // storage is blocked, so there is nothing to copy
    }
  },
};
