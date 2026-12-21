/* Cliente simples da API do TMDB. A chave é lida do navegador, nunca do código publicado. */
const TMDB = (() => {
  const BASE = "https://api.themoviedb.org/3";
  const IMAGE = "https://image.tmdb.org/t/p/";
  const getCredential = () => localStorage.getItem("cinehub_tmdb_token") || "";

  // A API Key v3 é uma chave hexadecimal de 32 caracteres.
  // O Read Access Token v4 é enviado no cabeçalho Authorization: Bearer.
  function isV3ApiKey(value) {
    return /^[a-f0-9]{32}$/i.test(value);
  }

  async function request(path) {
    const credential = getCredential().trim();
    if (!credential) throw new Error("Adicione sua chave ou token do TMDB nas configurações.");

    let url = `${BASE}${path}`;
    const headers = { accept: "application/json" };

    if (isV3ApiKey(credential)) {
      const separator = url.includes("?") ? "&" : "?";
      url += `${separator}api_key=${encodeURIComponent(credential)}`;
    } else {
      headers.Authorization = `Bearer ${credential}`;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);
    let response;
    try {
      response = await fetch(url, { headers, signal: controller.signal });
    } catch (error) {
      if (error.name === "AbortError") throw new Error("O TMDB demorou demais para responder. Verifique sua conexão e tente novamente.");
      throw new Error("Não foi possível conectar ao TMDB. Verifique sua internet e tente novamente.");
    } finally {
      clearTimeout(timeoutId);
    }
    if (!response.ok) {
      if (response.status === 401) throw new Error("Credencial inválida. Confira se copiou a API Key v3 ou o Read Access Token v4 corretamente no TMDB.");
      if (response.status === 403) throw new Error("Acesso negado pelo TMDB (403). Confira se sua credencial está ativa e se a API está habilitada.");
      if (response.status === 429) throw new Error("Limite de requisições do TMDB atingido. Aguarde um pouco e tente novamente.");
      throw new Error(`Erro na API do TMDB (${response.status}).`);
    }
    return response.json();
  }

  const popularMovies = () => request("/movie/popular?language=pt-BR&page=1");
  const popularTV = () => request("/tv/popular?language=pt-BR&page=1");
  const discoverMovies = () => request("/movie/top_rated?language=pt-BR&page=1");
  const search = query => request(`/search/multi?query=${encodeURIComponent(query)}&language=pt-BR&page=1&include_adult=false`);
  const details = (type, id) => request(`/${type}/${id}?language=pt-BR`);
  const watchProviders = (type, id) => request(`/${type}/${id}/watch/providers`);
  const poster = path => path ? `${IMAGE}w500${path}` : "";
  const backdrop = path => path ? `${IMAGE}w1280${path}` : "";

  return { popularMovies, popularTV, discoverMovies, search, details, watchProviders, poster, backdrop };
})();
