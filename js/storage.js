(() => {
  const KEY = "vagabs_tmdb_key";
  const FAVORITES = "vagabs_favorites";
  const HISTORY = "vagabs_history";
  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  };
  window.Store = {
    getKey() { return localStorage.getItem(KEY) || ""; },
    setKey(value) { localStorage.setItem(KEY, value); },
    favorites() { return read(FAVORITES, []); },
    isFavorite(type, id) { return this.favorites().some(x => x.type === type && String(x.id) === String(id)); },
    toggleFavorite(item) {
      const list = this.favorites();
      const index = list.findIndex(x => x.type === item.type && String(x.id) === String(item.id));
      if (index >= 0) list.splice(index, 1); else list.unshift(item);
      localStorage.setItem(FAVORITES, JSON.stringify(list));
      return index < 0;
    },
    history() { return read(HISTORY, []); },
    addHistory(item) {
      const list = this.history().filter(x => !(x.type === item.type && String(x.id) === String(item.id)));
      list.unshift({...item, watchedAt: Date.now()});
      localStorage.setItem(HISTORY, JSON.stringify(list.slice(0, 20)));
    }
  };
})();