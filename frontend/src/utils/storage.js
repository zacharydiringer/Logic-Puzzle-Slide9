const key = (date) => `slide9_${date}`;

export const loadState = (date) => {
  try {
    const raw = localStorage.getItem(key(date));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const saveState = (date, state) => {
  try {
    localStorage.setItem(key(date), JSON.stringify(state));
  } catch {
    console.warn("localStorage unavailable — state will not persist.");
  }
};

export const clearState = (date) => {
  try { localStorage.removeItem(key(date)); } catch {}
};