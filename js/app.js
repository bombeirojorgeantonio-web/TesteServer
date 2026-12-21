const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
let currentView = "home";
let currentItem = null;
let toastTimer;
const EMBEDPLAY_BASE = "https://embedplayapi.one";

function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
}

function showSettings() {
  $("#api-key").value = localStorage.getItem("cinehub_tmdb_token") || "";
  $("#settings-modal").classList.remove("hidden");
}
function closeModal(id) { $(`#${id}`).classList.add("hidden"); }

function card(item, type) {
  const mediaType = item.media_type || type || (item.title ? "movie" : "tv");
  const title = item.title || item.name || "Sem título";
  const date = (item.release_date || item.first_air_date || "").slice(0, 4);
  const image = TMDB.poster(item.poster_path);
  const article = document.createElement("article");
  article.className = "poster-card";
  article.innerHTML = `<img class="poster-image" loading="lazy" alt=""><p class="poster-title"></p><p class="poster-subtitle"></p>`;
  const img = article.querySelector("img");
  if (image) img.src = image;
  else img.alt = "Imagem indisponível";
  article.querySelector(".poster-title").textContent = title;
  article.querySelector(".poster-subtitle").textContent = `${mediaType === "tv" ? "Série" : "Filme"}${date ? " · " + date : ""}`;
  article.addEventListener("click", () => openDetails({ ...item, media_type: mediaType }));
  return article;
}

function renderRow(selector, items, type) {
  const container = $(selector);
  container.replaceChildren();
  items.forEach(item => container.appendChild(card(item, type)));
}

function setView(view) {
  currentView = view;
  $$(".nav-link[data-view]").forEach(button => button.classList.toggle("active", button.dataset.view === view));
  $("#home-content").classList.toggle("hidden", view !== "home");
  $("#catalog-content").classList.toggle("hidden", view !== "movies" && view !== "tv");
  $("#favorites-content").classList.toggle("hidden", view !== "favorites");
  $("#search-results").classList.add("hidden");
  $("#hero").classList.toggle("hidden", view !== "home");
  $("#notice").classList.toggle("hidden", view !== "home" || !!localStorage.getItem("cinehub_tmdb_token"));
  $("#page-label").textContent = ({home:"Descobrir",movies:"Filmes",tv:"Séries",favorites:"Minha lista"})[view];
  if (view === "movies" || view === "tv") loadCatalog(view);
  if (view === "favorites") loadFavorites();
}

async function loadHome() {
  const token = localStorage.getItem("cinehub_tmdb_token");
  $("#notice").classList.toggle("hidden", !!token);
  if (!token) return;
  try {
    const [movies, tv] = await Promise.all([TMDB.popularMovies(), TMDB.popularTV()]);
    renderRow("#popular-movies", movies.results || [], "movie");
    renderRow("#popular-tv", tv.results || [], "tv");
  } catch (error) { toast(error.message); }
}

async function loadCatalog(view) {
  const grid = $("#catalog-grid");
  $("#catalog-title").textContent = view === "movies" ? "Filmes populares" : "Séries populares";
  grid.innerHTML = '<p class="empty-state">Carregando catálogo...</p>';
  try {
    const data = view === "movies" ? await TMDB.popularMovies() : await TMDB.popularTV();
    grid.replaceChildren();
    (data.results || []).forEach(item => grid.appendChild(card(item, view === "movies" ? "movie" : "tv")));
  } catch (error) { grid.textContent = error.message; }
}

async function loadFavorites() {
  const grid = $("#favorites-grid");
  grid.replaceChildren();
  const favorites = await CineStorage.getAll();
  $("#favorites-empty").classList.toggle("hidden", favorites.length > 0);
  favorites.forEach(item => grid.appendChild(card(item, item.media_type)));
}

async function openDetails(item) {
  currentItem = item;
  const type = item.media_type === "tv" ? "tv" : "movie";
  $("#details-title").textContent = item.title || item.name || "Detalhes";
  $("#details-type").textContent = type === "tv" ? "SÉRIE" : "FILME";
  $("#details-meta").textContent = `${(item.release_date || item.first_air_date || "").slice(0,4)}  ·  ★ ${item.vote_average ? Number(item.vote_average).toFixed(1) : "—"}`;
  $("#details-overview").textContent = item.overview || "Não há sinopse disponível.";
  $("#details-backdrop").style.backgroundImage = item.backdrop_path ? `linear-gradient(0deg,#15181f,transparent),url("${TMDB.backdrop(item.backdrop_path)}")` : "linear-gradient(135deg,#293344,#15181f)";
  updateFavoriteButton();
  $("#play-button").textContent = type === "tv" ? "▶ Assistir episódio" : "▶ Assistir agora";
  $("#details-modal").classList.remove("hidden");
}
async function updateFavoriteButton() {
  if (!currentItem) return;
  const saved = await CineStorage.has(currentItem.media_type, currentItem.id);
  $("#favorite-toggle").textContent = saved ? "♥ Remover da minha lista" : "♡ Adicionar à minha lista";
}
function buildEmbedUrl(item, season, episode) {
  const id = Number(item?.id);
  if (!Number.isInteger(id) || id <= 0) throw new Error("Não foi possível identificar este título no TMDB.");
  const type = item.media_type === "tv" ? "tv" : "movie";
  if (type === "tv") {
    const s = Number(season);
    const e = Number(episode);
    if (!Number.isInteger(s) || s < 1 || !Number.isInteger(e) || e < 1) {
      throw new Error("Informe uma temporada e um episódio válidos.");
    }
    return `${EMBEDPLAY_BASE}/embed/${id}/${s}/${e}`;
  }
  return `${EMBEDPLAY_BASE}/embed/${id}`;
}

async function checkEmbedAvailability(item, season, episode) {
  const type = item.media_type === "tv" ? "tv" : "movie";
  const params = new URLSearchParams({ tmdb: String(item.id), type });
  if (type === "tv") {
    params.set("sea", String(season));
    params.set("epi", String(episode));
  }
  try {
    const response = await fetch(`${EMBEDPLAY_BASE}/api/status?${params.toString()}`, {
      headers: { Accept: "application/json" }
    });
    // O formato do JSON de status pode variar; a checagem é informativa.
    // A decisão final de reprodução é feita pelo próprio player externo.
    return response.ok;
  } catch (_) {
    return false;
  }
}

async function startPlayback(season = 1, episode = 1) {
  if (!currentItem) return;
  try {
    const url = buildEmbedUrl(currentItem, season, episode);
    const isTV = currentItem.media_type === "tv";
    $("#player-title").textContent = currentItem.title || currentItem.name || "Assistindo";
    $("#episode-controls").classList.toggle("hidden", !isTV);
    $("#season-number").value = season;
    $("#episode-number").value = episode;
    $("#movie-player").src = "about:blank";
    $("#player-modal").classList.remove("hidden");
    const available = await checkEmbedAvailability(currentItem, season, episode);
    if (!available) toast("Não foi possível confirmar a disponibilidade; tentando abrir o player.");
    // O iframe carrega somente a URL de incorporação documentada pelo provedor.
    $("#movie-player").src = url;
  } catch (error) {
    toast(error.message);
  }
}

function closePlayer() {
  $("#movie-player").src = "about:blank";
  $("#player-modal").classList.add("hidden");
}

async function toggleFavorite() {
  if (!currentItem) return;
  const added = await CineStorage.toggle(currentItem);
  toast(added ? "Adicionado à sua lista." : "Removido da sua lista.");
  updateFavoriteButton();
  if (currentView === "favorites") loadFavorites();
}

async function doSearch(query) {
  if (!query.trim()) return;
  $("#hero").classList.add("hidden");
  $("#notice").classList.add("hidden");
  $("#home-content").classList.add("hidden");
  $("#catalog-content").classList.add("hidden");
  $("#favorites-content").classList.add("hidden");
  $("#search-results").classList.remove("hidden");
  $("#search-title").textContent = `Busca: ${query}`;
  const grid = $("#results-grid");
  grid.textContent = "Pesquisando...";
  try {
    const data = await TMDB.search(query);
    grid.replaceChildren();
    const results = (data.results || []).filter(item => ["movie","tv"].includes(item.media_type) && item.poster_path);
    results.forEach(item => grid.appendChild(card(item)));
    if (!results.length) grid.textContent = "Nenhum resultado encontrado.";
  } catch (error) { grid.textContent = error.message; }
}

$$("[data-view]").forEach(button => button.addEventListener("click", () => setView(button.dataset.view)));
$("#settings-button").addEventListener("click", showSettings);
$("#top-settings").addEventListener("click", showSettings);
$("#notice-settings").addEventListener("click", showSettings);
$("#explore-button").addEventListener("click", () => setView("movies"));
$$("[data-close]").forEach(button => button.addEventListener("click", () => closeModal(button.dataset.close)));
$$(".modal-backdrop").forEach(backdrop => backdrop.addEventListener("click", event => {
  if (event.target === backdrop) backdrop.classList.add("hidden");
}));
$("#save-key").addEventListener("click", () => {
  const token = $("#api-key").value.trim();
  if (!token) return toast("Cole seu token antes de salvar.");
  localStorage.setItem("cinehub_tmdb_token", token);
  closeModal("settings-modal");
  toast("Token salvo neste navegador.");
  setView("home");
  loadHome();
});
$("#remove-key").addEventListener("click", () => {
  localStorage.removeItem("cinehub_tmdb_token");
  $("#api-key").value = "";
  closeModal("settings-modal");
  toast("Token removido deste navegador.");
  setView("home");
});
$("#favorite-toggle").addEventListener("click", toggleFavorite);
$("#play-button").addEventListener("click", () => startPlayback(1, 1));
$("#close-player").addEventListener("click", closePlayer);
$("#player-modal").addEventListener("click", event => {
  if (event.target === $("#player-modal")) closePlayer();
});
$("#load-episode").addEventListener("click", () => startPlayback($("#season-number").value, $("#episode-number").value));
$("#search-form").addEventListener("submit", event => {
  event.preventDefault();
  doSearch($("#search-input").value);
});
$("#search-input").addEventListener("keydown", event => {
  if (event.key === "Escape") event.target.value = "";
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    if (!$("#player-modal").classList.contains("hidden")) closePlayer();
    $$(".modal-backdrop").forEach(el => el.classList.add("hidden"));
  }
});
loadHome();
