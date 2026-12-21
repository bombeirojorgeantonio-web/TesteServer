const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
let currentView = "home";
let currentItem = null;
let toastTimer;
const EMBEDPLAY_BASE = "https://embedplayapi.one";
const MYEMBED_BASE = "https://myembed.biz";
let activeProvider = "myembed";
let playerLoadTimer = null;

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
function buildEmbedUrl(item, season, episode, provider = activeProvider) {
  const id = Number(item?.id);
  if (!Number.isInteger(id) || id <= 0) throw new Error("Não foi possível identificar este título no TMDB.");
  const isTV = item.media_type === "tv";
  if (isTV) {
    const s = Number(season);
    const e = Number(episode);
    if (!Number.isInteger(s) || s < 1 || !Number.isInteger(e) || e < 1) {
      throw new Error("Informe uma temporada e um episódio válidos.");
    }
    return provider === "myembed"
      ? `${MYEMBED_BASE}/serie/${id}/${s}/${e}`
      : `${EMBEDPLAY_BASE}/embed/${id}/${s}/${e}`;
  }
  return provider === "myembed"
    ? `${MYEMBED_BASE}/filme/${id}`
    : `${EMBEDPLAY_BASE}/embed/${id}`;
}

function setActiveProvider(provider) {
  activeProvider = provider;
  $("#provider-myembed").classList.toggle("active", provider === "myembed");
  $("#provider-embedplay").classList.toggle("active", provider === "embedplay");
  loadCurrentPlayback();
}

function loadCurrentPlayback() {
  if (!currentItem || $("#player-modal").classList.contains("hidden")) return;
  try {
    clearTimeout(playerLoadTimer);
    const season = $("#season-number").value || 1;
    const episode = $("#episode-number").value || 1;
    const frame = $("#movie-player");
    const loading = $("#player-loading");
    loading.textContent = `Carregando ${activeProvider === "myembed" ? "MyEmbed" : "EmbedPlay"}…`;
    loading.classList.remove("hidden");
    $("#player-status").textContent = "Se o vídeo não iniciar, você pode alternar para o outro serviço.";
    // Desanexa o documento anterior antes de carregar outro para evitar players simultâneos.
    frame.src = "about:blank";
    requestAnimationFrame(() => {
      frame.src = buildEmbedUrl(currentItem, season, episode, activeProvider);
    });
    playerLoadTimer = setTimeout(() => {
      loading.textContent = "O player está demorando para responder. Tente o serviço alternativo.";
      $("#player-status").textContent = "A conexão e a reprodução dependem do provedor externo; o CineHub não controla o tempo de carregamento.";
    }, 15000);
  } catch (error) {
    toast(error.message);
  }
}

function startPlayback(season = 1, episode = 1) {
  if (!currentItem) return;
  const isTV = currentItem.media_type === "tv";
  $("#player-title").textContent = currentItem.title || currentItem.name || "Assistindo";
  $("#episode-controls").classList.toggle("hidden", !isTV);
  $("#season-number").value = season;
  $("#episode-number").value = episode;
  activeProvider = "myembed";
  $("#provider-myembed").classList.add("active");
  $("#provider-embedplay").classList.remove("active");
  $("#player-modal").classList.remove("hidden");
  loadCurrentPlayback();
}

function closePlayer() {
  clearTimeout(playerLoadTimer);
  const frame = $("#movie-player");
  frame.src = "about:blank";
  $("#player-loading").classList.remove("hidden");
  $("#player-loading").textContent = "Preparando reprodução…";
  $("#player-modal").classList.add("hidden");
}

$("#movie-player").addEventListener("load", () => {
  if ($("#movie-player").src !== "about:blank") {
    clearTimeout(playerLoadTimer);
    $("#player-loading").classList.add("hidden");
  }
});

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
$("#provider-myembed").addEventListener("click", () => setActiveProvider("myembed"));
$("#provider-embedplay").addEventListener("click", () => setActiveProvider("embedplay"));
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
