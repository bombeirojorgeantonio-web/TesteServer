(() => {
  const $ = (selector) => document.querySelector(selector);
  const state = { heroItems: [], heroIndex: 0, currentItem: null, currentDetails: null, currentSeason: 1 };
  const settingsDialog = $("#settings-dialog");
  const detailsDialog = $("#details-dialog");
  const playerDialog = $("#player-dialog");
  const channelPlayerDialog = $("#channel-player-dialog");
  const channelState = { items: [], categories: [], activeCategory: "all", query: "" };

  function escapeHTML(value = "") {
    return String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  }
  function toast(message) {
    const node = $("#toast"); node.textContent = message; node.classList.add("show");
    clearTimeout(toast.timer); toast.timer = setTimeout(() => node.classList.remove("show"), 2800);
  }
  function titleOf(item) { return item.title || item.name || "Sem título"; }
  function yearOf(item) {
    const date = item.release_date || item.first_air_date || "";
    return date ? date.slice(0, 4) : "Ano indisponível";
  }
  function typeOf(item) { return item.media_type || item.type || (item.name || item.first_air_date ? "tv" : "movie"); }
  function poster(item, size = "w342") {
    return item.poster_path ? TMDB.image(item.poster_path, size) : "https://placehold.co/342x513/101a16/54e69a?text=VAGABS";
  }
  function card(item) {
    const type = typeOf(item), id = item.id;
    return `<article class="poster-card" data-id="${escapeHTML(id)}" data-type="${type}" tabindex="0" role="button" aria-label="Ver ${escapeHTML(titleOf(item))}">
      <img class="poster-image" loading="lazy" src="${poster(item)}" alt="Pôster de ${escapeHTML(titleOf(item))}" onerror="this.src='https://placehold.co/342x513/101a16/54e69a?text=VAGABS'">
      <div class="poster-title">${escapeHTML(titleOf(item))}</div><div class="poster-sub">${escapeHTML(yearOf(item))} · ${type === "tv" ? "Série" : "Filme"}</div>
    </article>`;
  }
  function renderRow(selector, items, emptyText) {
    const node = $(selector);
    node.innerHTML = items.length ? items.map(card).join("") : `<div class="empty-state">${escapeHTML(emptyText)}</div>`;
  }
  function renderGrid(selector, items) { $(selector).innerHTML = items.map(card).join(""); }
  function setHero(item) {
    if (!item) return;
    const backdrop = item.backdrop_path ? TMDB.image(item.backdrop_path, "original") : "";
    $("#hero").style.backgroundImage = backdrop ? `url("${backdrop}")` : "linear-gradient(120deg,#101a16,#080d12)";
    $("#hero-title").textContent = titleOf(item);
    $("#hero-overview").textContent = item.overview || "Uma história esperando para ser descoberta.";
    $("#hero-kicker").textContent = typeOf(item) === "tv" ? "SÉRIE EM DESTAQUE" : "FILME EM DESTAQUE";
    $("#hero-meta").textContent = `${yearOf(item)}  ·  ${typeOf(item) === "tv" ? "Série" : "Filme"}`;
    $("#hero-details").disabled = false;
    $("#hero-details").onclick = () => openDetails(item);
    $("#hero-pagination").innerHTML = state.heroItems.map((_, i) => `<button class="${i === state.heroIndex ? "active" : ""}" aria-label="Destaque ${i + 1}" data-hero="${i}"></button>`).join("");
  }
  async function loadHome() {
    if (!TMDB.hasKey()) return;
    try {
      const [trending, movies, series] = await Promise.all([TMDB.trendingMovies(), TMDB.popularMovies(), TMDB.popularTV()]);
      state.heroItems = (trending.results || []).slice(0, 5);
      setHero(state.heroItems[0]);
      renderRow("#movie-row", (movies.results || []).slice(0, 18), "Nenhum filme encontrado.");
      renderRow("#series-row", (series.results || []).slice(0, 18).map(x => ({...x, media_type:"tv"})), "Nenhuma série encontrada.");
      renderGrid("#movie-grid", (movies.results || []).slice(0, 18));
      renderGrid("#series-grid", (series.results || []).slice(0, 18).map(x => ({...x, media_type:"tv"})));
      renderFavorites();
      renderHistory();
    } catch (error) { toast(error.message); }
  }
  function renderFavorites() {
    const items = Store.favorites().map(x => ({...x, media_type:x.type}));
    renderRow("#favorites-row", items, "Sua lista ainda está vazia. Adicione filmes ou séries aos favoritos.");
  }
  function renderHistory() {
    const items = Store.history().map(x => ({...x, media_type:x.type}));
    if (items.length) { $("#continue-section").classList.remove("hidden"); renderRow("#continue-row", items, ""); }
  }
  async function openDetails(item) {
    const type = typeOf(item), id = item.id;
    $("#details-content").innerHTML = `<div class="details-hero"></div><div class="details-body"><p class="section-kicker">CARREGANDO INFORMAÇÕES</p><h2>${escapeHTML(titleOf(item))}</h2><p class="details-overview">Buscando detalhes...</p></div>`;
    detailsDialog.showModal();
    try {
      const details = type === "tv" ? await TMDB.tv(id) : await TMDB.movie(id);
      state.currentItem = {...item, ...details, media_type:type};
      state.currentDetails = details;
      const backdrop = details.backdrop_path ? TMDB.image(details.backdrop_path, "w1280") : "";
      const posterHTML = details.poster_path ? `<img class="details-poster" src="${TMDB.image(details.poster_path)}" alt="">` : "";
      const genres = (details.genres || []).map(g => g.name).join(" · ");
      const runtime = type === "movie" ? (details.runtime ? `${details.runtime} min` : "") : (details.number_of_seasons ? `${details.number_of_seasons} temporada(s)` : "");
      const imdb = details.imdb_id || details.external_ids?.imdb_id || "";
      $("#details-content").innerHTML = `<div class="details-hero" style="background-image:url('${backdrop}')"></div><div class="details-body">${posterHTML}<p class="section-kicker">${type === "tv" ? "SÉRIE" : "FILME"} · VAGABS</p><h2>${escapeHTML(titleOf(details))}</h2><div class="details-facts"><span>${escapeHTML(yearOf(details))}</span><span>★ ${details.vote_average ? Number(details.vote_average).toFixed(1) : "—"}</span>${runtime ? `<span>${escapeHTML(runtime)}</span>` : ""}<span>${escapeHTML(genres)}</span></div><p class="details-overview">${escapeHTML(details.overview || "Sinopse indisponível.")}</p><div class="details-actions"><button class="button button-primary" id="details-play">▶ Assistir agora</button><button class="button button-ghost" id="details-favorite">${Store.isFavorite(type,id) ? "✓ Na minha lista" : "＋ Minha lista"}</button></div><p class="field-help">${imdb ? `IMDb: ${escapeHTML(imdb)} · TMDB: ${escapeHTML(id)}` : `TMDB: ${escapeHTML(id)}`}</p></div>`;
      $("#details-play").onclick = () => openPlayer(state.currentItem, details);
      $("#details-favorite").onclick = () => {
        const added = Store.toggleFavorite({id, type, title:titleOf(details), poster_path:details.poster_path, release_date:details.release_date, first_air_date:details.first_air_date});
        $("#details-favorite").textContent = added ? "✓ Na minha lista" : "＋ Minha lista";
        renderFavorites(); toast(added ? "Adicionado à sua lista." : "Removido da sua lista.");
      };
    } catch (error) {
      $("#details-content").innerHTML = `<div class="details-body"><h2>Não foi possível carregar</h2><p class="details-overview">${escapeHTML(error.message)}</p></div>`;
    }
  }
  // SuperFlixAPI aceita ID TMDB numérico para filmes e séries.
  // Para séries, o próprio endpoint controla temporadas e episódios.
  function buildEmbedURL(type, id, season = 1, episode = 1) {
    const safeId = encodeURIComponent(id);
    return type === "tv"
      ? `https://superflixapi.my/serie/${safeId}/${encodeURIComponent(season)}/${encodeURIComponent(episode)}`
      : `https://superflixapi.my/filme/${safeId}`;
  }
  async function openPlayer(item, details) {
    const type = typeOf(item), id = item.id;
    detailsDialog.close();
    $("#player-title").textContent = titleOf(item);
    $("#iframe-wrap").innerHTML = `<div class="player-placeholder"><span class="spinner"></span><p>Preparando reprodução...</p></div>`;
    $("#series-controls").classList.toggle("hidden", type !== "tv");
    playerDialog.showModal();
    try {
      // Mantém o ID numérico original do TMDB: é aceito pelo endpoint
      // de filmes e é o formato esperado para séries na documentação.
      const playerId = id;
      state.playerId = playerId;
      state.currentItem = {...item, media_type:type};
      Store.addHistory({id, type, title:titleOf(item), poster_path:item.poster_path, release_date:item.release_date, first_air_date:item.first_air_date});
      renderHistory();
      if (type === "tv") {
        const seasons = (details?.seasons || []).filter(s => s.season_number > 0);
        $("#season-select").innerHTML = seasons.map(s => `<option value="${s.season_number}">Temporada ${s.season_number}</option>`).join("");
        if (!seasons.length) $("#season-select").innerHTML = `<option value="1">Temporada 1</option>`;
        $("#season-select").onchange = () => loadEpisodes(state.currentItem.id, Number($("#season-select").value));
        state.currentSeason = Number($("#season-select").value || 1);
        await loadEpisodes(id, state.currentSeason);
      } else {
        mountPlayer(buildEmbedURL(type, playerId));
      }
    } catch (error) {
      $("#iframe-wrap").innerHTML = `<div class="player-placeholder"><p>${escapeHTML(error.message)}</p></div>`;
    }
  }
  async function loadEpisodes(tvId, seasonNumber) {
    state.currentSeason = seasonNumber;
    $("#episode-select").innerHTML = `<option>Carregando...</option>`;
    try {
      const data = await TMDB.season(tvId, seasonNumber);
      $("#episode-select").innerHTML = (data.episodes || []).map(ep => `<option value="${ep.episode_number}">E${String(ep.episode_number).padStart(2,"0")} · ${escapeHTML(ep.name)}</option>`).join("");
      $("#load-episode").onclick = () => {
        const episode = Number($("#episode-select").value || 1);
        mountPlayer(buildEmbedURL("tv", state.playerId || tvId, state.currentSeason, episode));
      };
      const first = Number($("#episode-select").value || 1);
      mountPlayer(buildEmbedURL("tv", state.playerId || tvId, seasonNumber, first));
    } catch (error) {
      $("#iframe-wrap").innerHTML = `<div class="player-placeholder"><p>Não foi possível carregar os episódios: ${escapeHTML(error.message)}</p></div>`;
    }
  }
  function mountPlayer(url) {
    $("#iframe-wrap").innerHTML = "";
    const iframe = document.createElement("iframe");
    iframe.src = url;
    iframe.title = "Player SuperFlixAPI";
    iframe.width = "100%";
    iframe.height = "100%";
    iframe.frameBorder = "0";
    iframe.setAttribute("allow", "autoplay *; encrypted-media *; picture-in-picture *; fullscreen *; clipboard-write *; accelerometer *; gyroscope *; web-share *");
    iframe.setAttribute("allowfullscreen", "true");
    iframe.setAttribute("webkitallowfullscreen", "true");
    iframe.setAttribute("mozallowfullscreen", "true");
    iframe.loading = "eager";
    $("#player-open-external").href = url;
    $("#iframe-wrap").appendChild(iframe);
  }
  async function search(query) {
    if (!query.trim()) return;
    if (!TMDB.hasKey()) { toast("Configure sua chave TMDB primeiro."); settingsDialog.showModal(); return; }
    try {
      const data = await TMDB.searchMulti(query);
      const results = (data.results || []).filter(x => ["movie","tv"].includes(x.media_type) && x.poster_path);
      $("#search-heading").textContent = `Resultados para “${query}”`;
      $("#search-results").innerHTML = results.length ? results.map(card).join("") : `<div class="empty-state">Nenhum resultado encontrado.</div>`;
      $("#search-results-section").classList.remove("hidden");
      $("#search-results-section").scrollIntoView({behavior:"smooth"});
    } catch (error) { toast(error.message); }
  }

  // TV ao vivo: lista e categorias são carregadas automaticamente da API pública.
  const CHANNEL_API = "https://superflixapi.my/lista";
  function asArray(payload) {
    if (Array.isArray(payload)) return payload;
    for (const key of ["channels", "canais", "items", "results", "data", "list", "lista"]) {
      if (Array.isArray(payload?.[key])) return payload[key];
    }
    return [];
  }
  function firstValue(obj, keys) {
    for (const key of keys) {
      const value = obj?.[key];
      if (typeof value === "string" && value.trim()) return value.trim();
      if (typeof value === "number") return String(value);
      if (value && typeof value === "object") {
        const nested = firstValue(value, ["url", "src", "link", "name", "title", "label"]);
        if (nested) return nested;
      }
    }
    return "";
  }
  function channelName(item) { return firstValue(item, ["name", "title", "nome", "channel", "channel_name", "nome_canal", "label"]) || "Canal"; }
  function channelCategories(item) {
    const raw = item.categories || item.category || item.genres || item.genre || item.categoria || [];
    return (Array.isArray(raw) ? raw : [raw]).map(x => typeof x === "object" ? firstValue(x,["name","title","label"]) : String(x)).filter(Boolean);
  }
  function channelLogo(item) { return firstValue(item, ["logo", "logo_url", "image", "image_url", "poster", "thumbnail", "icon", "img", "thumb"]); }
  function channelPlayURL(item) {
    const raw = firstValue(item, ["play_url", "player_url", "embed_url", "iframe_url", "stream_url", "play", "player", "embed", "iframe", "url", "link", "page_url", "href"]);
    if (!raw) return "";
    try { const parsed = new URL(raw, "https://superflixapi.my"); return parsed.protocol === "https:" ? parsed.href : ""; } catch { return ""; }
  }
  async function fetchChannelData(params) {
    const url = new URL(CHANNEL_API);
    Object.entries({...params, format:"json"}).forEach(([k,v]) => url.searchParams.set(k,v));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(url.href, {headers:{Accept:"application/json"}, signal:controller.signal, cache:"no-store"});
      if (!response.ok) throw new Error(`A API respondeu com HTTP ${response.status}.`);
      const data = await response.json();
      if (data?.error) throw new Error(data.message || data.error);
      return data;
    } catch (error) {
      if (error.name === "AbortError") throw new Error("A API demorou mais de 12 segundos para responder. Tente novamente.");
      if (error instanceof TypeError) throw new Error("O navegador não conseguiu acessar a API. Verifique a conexão ou se o servidor permite consultas externas (CORS).");
      throw error;
    } finally { clearTimeout(timeout); }
  }
  function renderChannelCategories() {
    const node = $("#channel-categories");
    const cats = channelState.categories;
    node.innerHTML = `<button class="category-chip ${channelState.activeCategory === "all" ? "active" : ""}" data-category="all">Todos</button>` + cats.map(cat => {
      const name = typeof cat === "string" ? cat : firstValue(cat,["name","title","label","category"]);
      const slug = typeof cat === "object" ? firstValue(cat,["slug","id","value"]) || name : name;
      return `<button class="category-chip ${String(channelState.activeCategory) === String(slug) ? "active" : ""}" data-category="${escapeHTML(slug)}">${escapeHTML(name)}</button>`;
    }).join("");
  }
  function renderChannels() {
    const query = channelState.query.toLocaleLowerCase("pt-BR");
    const filtered = channelState.items.filter(item => {
      const cats = channelCategories(item);
      const matchesCategory = channelState.activeCategory === "all" || cats.some(c => c.toLocaleLowerCase("pt-BR") === String(channelState.activeCategory).toLocaleLowerCase("pt-BR"));
      const haystack = `${channelName(item)} ${cats.join(" ")}`.toLocaleLowerCase("pt-BR");
      return matchesCategory && haystack.includes(query);
    });
    const node = $("#channel-grid");
    if (!filtered.length) { node.innerHTML = `<div class="empty-state">Nenhum canal encontrado para esse filtro.</div>`; return; }
    node.innerHTML = filtered.map((item,index) => {
      const name = channelName(item), logo = channelLogo(item), cats = channelCategories(item).join(" · ") || "Canal ao vivo";
      const fallback = `<span class="channel-logo channel-logo-fallback">${escapeHTML(name.slice(0,1).toUpperCase())}</span>`;
      let logoURL = ""; try { const parsed = new URL(logo,"https://superflixapi.my"); if (parsed.protocol === "https:") logoURL = parsed.href; } catch {}
      const image = logoURL ? `<img class="channel-logo" loading="lazy" src="${escapeHTML(logoURL)}" alt="" onerror="this.outerHTML='${fallback.replace(/'/g,"&#39;")}'">` : fallback;
      return `<button class="channel-card" type="button" data-channel-index="${channelState.items.indexOf(item)}">${image}<span class="channel-info"><span class="channel-name">${escapeHTML(name)}</span><span class="channel-meta">${escapeHTML(cats)}</span></span><span class="channel-play" aria-hidden="true">▶</span></button>`;
    }).join("");
  }
  async function loadChannels(searchTerm = "") {
    const node = $("#channel-grid");
    node.innerHTML = `<div class="empty-state"><span class="spinner"></span><p>Carregando canais do SuperFlixAPI...</p></div>`;
    try {
      const channelPayload = await fetchChannelData({category:"canais", ...(searchTerm ? {q:searchTerm} : {})});
      const channelRows = asArray(channelPayload);
      // Busca categorias em paralelo, sem impedir a lista de canais de aparecer.
      const categoryPayload = await fetchChannelData({category:"channel_categories"}).catch(() => []);
      channelState.items = channelRows;
      channelState.categories = asArray(categoryPayload);
      if (!channelState.categories.length) {
        channelState.categories = [...new Set(channelState.items.flatMap(channelCategories))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
      }
      renderChannelCategories(); renderChannels();
      if (!channelState.items.length) node.innerHTML = `<div class="empty-state">A API não retornou canais neste momento. <a href="https://superflixapi.my/canais" target="_blank" rel="noopener noreferrer">Consultar lista no SuperFlix</a>.</div>`;
    } catch (error) {
      console.error("VAGABS TV ao vivo:", error);
      node.innerHTML = `<div class="empty-state"><strong>Não foi possível carregar os canais.</strong><p>${escapeHTML(error.message)}</p><button class="button button-primary" id="retry-channels" type="button">Tentar novamente</button> <a class="text-button" href="https://superflixapi.my/canais" target="_blank" rel="noopener noreferrer">Abrir lista oficial ↗</a></div>`;
      const retry = $("#retry-channels");
      if (retry) retry.addEventListener("click", () => loadChannels(channelState.query));
    }
  }
  function playChannel(item) {
    const name = channelName(item), url = channelPlayURL(item);
    $("#channel-player-title").textContent = name;
    const wrap = $("#channel-iframe-wrap");
    if (!url) {
      wrap.innerHTML = `<div class="player-placeholder"><p>O serviço não forneceu um endereço de reprodução para este canal.</p><a class="text-button" href="https://superflixapi.my/canais" target="_blank" rel="noopener noreferrer">Abrir lista oficial de canais ↗</a></div>`;
      $("#channel-open-external").href = "https://superflixapi.my/canais";
    } else {
      $("#channel-open-external").href = url;
      wrap.innerHTML = "";
      const iframe = document.createElement("iframe");
      iframe.src = url; iframe.title = `Canal ${name}`; iframe.width = "100%"; iframe.height = "100%"; iframe.frameBorder = "0";
      iframe.allow = "autoplay *; encrypted-media *; picture-in-picture *; fullscreen *; clipboard-write *; accelerometer *; gyroscope *; web-share *";
      iframe.allowFullscreen = true; iframe.loading = "eager";
      wrap.appendChild(iframe);
    }
    channelPlayerDialog.showModal();
  }

  function initSettings() {
    $("#settings-open").onclick = () => { $("#tmdb-key").value = Store.getKey(); $("#settings-status").textContent = ""; settingsDialog.showModal(); };
    $("#settings-cancel").onclick = () => settingsDialog.close();
    $("#settings-save").onclick = async () => {
      const key = $("#tmdb-key").value.trim();
      if (!key) { $("#settings-status").textContent = "Cole uma chave válida para continuar."; return; }
      TMDB.setKey(key);
      try {
        await TMDB.trendingMovies();
        Store.setKey(key); settingsDialog.close(); toast("Chave TMDB validada. Carregando catálogo."); loadHome();
      } catch (error) { TMDB.setKey(""); $("#settings-status").textContent = `Não foi possível validar: ${error.message}`; }
    };
  }
  function initEvents() {
    $("#search-form").addEventListener("submit", e => { e.preventDefault(); search($("#search-input").value); });
    $("#clear-search").onclick = () => { $("#search-results-section").classList.add("hidden"); $("#search-input").value = ""; };
    $("#hero-explore").onclick = () => $("#filmes").scrollIntoView({behavior:"smooth"});
    $("#channel-search-form").addEventListener("submit", e => { e.preventDefault(); channelState.query = $("#channel-search-input").value.trim(); loadChannels(channelState.query); });
    $("#channel-categories").addEventListener("click", e => { const btn=e.target.closest("[data-category]"); if (!btn) return; channelState.activeCategory=btn.dataset.category; renderChannelCategories(); renderChannels(); });
    $("#channel-grid").addEventListener("click", e => { const btn=e.target.closest("[data-channel-index]"); if (!btn) return; const item=channelState.items[Number(btn.dataset.channelIndex)]; if (item) playChannel(item); });
    document.addEventListener("click", e => {
      const heroButton = e.target.closest("[data-hero]");
      if (heroButton) { state.heroIndex = Number(heroButton.dataset.hero); setHero(state.heroItems[state.heroIndex]); return; }
      const target = e.target.closest(".poster-card");
      if (target) {
        const type = target.dataset.type, id = target.dataset.id;
        const item = [...state.heroItems, ...Store.favorites(), ...Store.history()].find(x => String(x.id) === String(id) && typeOf(x) === type);
        openDetails(item || {id, media_type:type, title:"Carregando título"});
      }
    });
    document.addEventListener("keydown", e => {
      if ((e.key === "Enter" || e.key === " ") && e.target.matches(".poster-card")) { e.preventDefault(); e.target.click(); }
    });
    playerDialog.addEventListener("close", () => { $("#iframe-wrap").innerHTML = ""; });
    channelPlayerDialog.addEventListener("close", () => { $("#channel-iframe-wrap").innerHTML = ""; });
    detailsDialog.addEventListener("close", () => { $("#details-content").innerHTML = ""; });
  }
  function init() {
    // A TV ao vivo não depende da chave nem da inicialização do TMDB.
    loadChannels();
    try {
      TMDB.setKey(Store.getKey());
      initSettings();
      if (TMDB.hasKey()) loadHome();
      else setTimeout(() => { $("#settings-open").classList.add("attention"); }, 200);
    } catch (error) {
      console.error("VAGABS inicialização do catálogo:", error);
      const status = $("#channel-grid");
      if (status && status.textContent.includes("Carregando canais")) {
        status.innerHTML = `<div class="empty-state">O catálogo não iniciou corretamente, mas a TV ao vivo continuará tentando carregar. Confira se os arquivos js/tmdb.js e js/storage.js estão na pasta correta.</div>`;
      }
    }
    try { initEvents(); } catch (error) { console.error("VAGABS eventos:", error); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, {once:true});
  else init();
})();