(() => {
  const BASE = "https://api.themoviedb.org/3";
  const IMAGE = "https://image.tmdb.org/t/p/";
  let apiKey = "";

  async function request(path, params = {}) {
    if (!apiKey) throw new Error("Configure sua chave API do TMDB nas configurações.");
    const url = new URL(BASE + path);
    url.searchParams.set("api_key", apiKey);
    url.searchParams.set("language", "pt-BR");
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, value);
    });
    const response = await fetch(url);
    if (!response.ok) {
      let message = `Erro TMDB (${response.status})`;
      try { const body = await response.json(); if (body.status_message) message = body.status_message; } catch {}
      throw new Error(message);
    }
    return response.json();
  }

  window.TMDB = {
    setKey(key) { apiKey = (key || "").trim(); },
    hasKey() { return Boolean(apiKey); },
    image(path, size = "w500") { return path ? `${IMAGE}${size}${path}` : "assets/no-poster.svg"; },
    trendingMovies() { return request("/trending/movie/week"); },
    popularMovies(page = 1) { return request("/movie/popular", {page}); },
    popularTV(page = 1) { return request("/tv/popular", {page}); },
    searchMulti(query, page = 1) { return request("/search/multi", {query, page, include_adult: false}); },
    movie(id) { return request(`/movie/${id}`, {append_to_response: "external_ids,credits,release_dates"}); },
    tv(id) { return request(`/tv/${id}`, {append_to_response: "external_ids,credits,content_ratings"}); },
    season(id, seasonNumber) { return request(`/tv/${id}/season/${seasonNumber}`); },
    async imdbId(type, id, details) {
      const current = details || await (type === "movie" ? this.movie(id) : this.tv(id));
      return current.imdb_id || current.external_ids?.imdb_id || null;
    }
  };
})();