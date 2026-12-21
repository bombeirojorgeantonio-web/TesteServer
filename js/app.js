const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
let currentView = "home";
let currentItem = null;
let toastTimer;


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
  $("#play-button").textContent = "▶ Onde assistir";
  $("#details-modal").classList.remove("hidden");
}
async function updateFavoriteButton() {
  if (!currentItem) return;
  const saved = await CineStorage.has(currentItem.media_type, currentItem.id);
  $("#favorite-toggle").textContent = saved ? "♥ Remover da minha lista" : "♡ Adicionar à minha lista";
}
async function startPlayback() {
  if (!currentItem) return;
  const isTV = currentItem.media_type === "tv";
  const type = isTV ? "tv" : "movie";
  $("#player-title").textContent = currentItem.title || currentItem.name || "Onde assistir";
  $("#watch-options").replaceChildren();
  $("#watch-loading").classList.remove("hidden");
  $("#watch-loading").textContent = "Consultando serviços disponíveis no Brasil…";
  $("#player-status").textContent = "";
  $("#player-modal").classList.remove("hidden");
  try {
    const data = await TMDB.watchProviders(type, currentItem.id);
    const country = data.results?.BR;
    $("#watch-loading").classList.add("hidden");
    if (!country) {
      $("#watch-loading").textContent = "O TMDB não encontrou opções de disponibilidade no Brasil para este título.";
      $("#watch-loading").classList.remove("hidden");
      return;
    }
    const groups = [
      ["Assinatura", country.flatrate],
      ["Gratuito / com anúncios", country.free],
      ["Aluguel", country.rent],
      ["Compra", country.buy]
    ];
    let count = 0;
    for (const [label, providers] of groups) {
      if (!providers?.length) continue;
      const section = document.createElement("section");
      section.className = "watch-group";
      const heading = document.createElement("h3");
      heading.textContent = label;
      section.appendChild(heading);
      const list = document.createElement("div");
      list.className = "watch-provider-list";
      providers.forEach(provider => {
        const link = document.createElement("a");
        link.className = "watch-provider";
        link.href = country.link;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        const name = document.createElement("span");
        name.textContent = provider.provider_name;
        const action = document.createElement("small");
        action.textContent = "Abrir serviço ↗";
        link.append(name, action);
        list.appendChild(link);
        count++;
      });
      section.appendChild(list);
      $("#watch-options").appendChild(section);
    }
    if (!count) {
      $("#watch-loading").textContent = "Nenhum serviço de assinatura, aluguel ou compra foi listado no Brasil para este título.";
      $("#watch-loading").classList.remove("hidden");
    } else {
      $("#player-status").textContent = "A disponibilidade pode mudar. O link abre a página oficial de disponibilidade do TMDB para você escolher o serviço.";
    }
  } catch (error) {
    $("#watch-loading").textContent = error.message;
    $("#watch-loading").classList.remove("hidden");
  }
}

function closePlayer() {
  $("#player-modal").classList.add("hidden");
  $("#watch-options").replaceChildren();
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
$("#play-button").addEventListener("click", startPlayback);
$("#close-player").addEventListener("click", closePlayer);
$("#player-modal").addEventListener("click", event => {
  if (event.target === $("#player-modal")) closePlayer();
});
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
