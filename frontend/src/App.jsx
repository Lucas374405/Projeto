import { useCallback, useEffect, useMemo, useState } from "react";
import "./rooms.css";

async function getJson(url, signal) {
  const response = await fetch(url, {
    credentials: "same-origin",
    signal,
  });
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.mensagem || "Não foi possível carregar os dados.");
  }

  return data;
}

function normalizarTexto(valor) {
  return String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export default function App() {
  const [rooms, setRooms] = useState([]);
  const [user, setUser] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [loggedOut, setLoggedOut] = useState(false);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  const loadRooms = useCallback(async (signal) => {
    setError("");

    try {
      const [session, allRooms] = await Promise.all([
        getJson("/sessao", signal),
        getJson("/salas", signal),
      ]);

      if (!Array.isArray(allRooms)) {
        throw new Error("A resposta de salas está em formato inválido.");
      }

      setUser(session.usuario);
      setRooms(allRooms);
      setLoggedOut(false);
    } catch (loadError) {
      if (loadError.name === "AbortError" || signal?.aborted) return;

      if (loadError.message.toLowerCase().includes("sessão expirou")) {
        setLoggedOut(true);
      } else {
        setError(loadError.message);
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadRooms(controller.signal);
    return () => controller.abort();
  }, [loadRooms]);

  const visibleRooms = useMemo(() => {
    const busca = normalizarTexto(search.trim());

    return rooms.filter((room) => {
      const textoSala = normalizarTexto(`${room.name} ${room.block || ""}`);
      const correspondeBusca = !busca || textoSala.includes(busca);
      const correspondeTipo =
        typeFilter === "all" || room.type === typeFilter;

      return correspondeBusca && correspondeTipo;
    });
  }, [rooms, search, typeFilter]);

  async function atualizarSalas() {
    setRefreshing(true);

    try {
      await loadRooms();
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <main className="rooms-app">
      <header className="rooms-header">
        <div>
          <h1>Salas cadastradas</h1>
          <p className="rooms-description">
            Consulte as salas disponíveis no sistema.
          </p>
        </div>
        {user && <p className="rooms-user">Conectado como {user}</p>}
      </header>

      <nav className="rooms-navigation" aria-label="Navegação">
        <a className="pure-button" href="/batata">
          Voltar ao sistema
        </a>
        <button
          className="pure-button"
          type="button"
          onClick={atualizarSalas}
          disabled={loading || refreshing}
        >
          {refreshing ? "Atualizando..." : "Atualizar lista"}
        </button>
        {loggedOut ? (
          <a className="pure-button pure-button-primary" href="/login">
            Entrar
          </a>
        ) : (
          <form action="/logout" method="post">
            <button className="pure-button" type="submit">
              Sair
            </button>
          </form>
        )}
      </nav>

      {loading && <p role="status">Carregando salas...</p>}

      {error && (
        <div className="rooms-message rooms-error" role="alert">
          {error}
          <button
            className="pure-button"
            type="button"
            onClick={atualizarSalas}
            disabled={refreshing}
          >
            Tentar novamente
          </button>
        </div>
      )}

      {loggedOut && (
        <p className="rooms-message" role="status">
          Faça login para consultar as salas.
        </p>
      )}

      {!loading && !error && !loggedOut && (
        <>
          <p className="rooms-count" role="status">
            {rooms.length} {rooms.length === 1 ? "sala cadastrada" : "salas cadastradas"}
          </p>

          {rooms.length === 0 ? (
            <p className="rooms-message">Nenhuma sala cadastrada.</p>
          ) : (
            <>
              <section className="rooms-filters" aria-label="Filtros de salas">
                <label className="rooms-field" htmlFor="room-search">
                  Buscar por nome ou bloco
                  <input
                    id="room-search"
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Ex.: Laboratório ou bloco A"
                  />
                </label>

                <label className="rooms-field" htmlFor="room-type">
                  Tipo de sala
                  <select
                    id="room-type"
                    value={typeFilter}
                    onChange={(event) => setTypeFilter(event.target.value)}
                  >
                    <option value="all">Todos os tipos</option>
                    <option value="sala">Sala</option>
                    <option value="laboratorio">Laboratório</option>
                  </select>
                </label>
              </section>

              <p className="rooms-results" role="status">
                Exibindo {visibleRooms.length} de {rooms.length}{" "}
                {rooms.length === 1 ? "sala" : "salas"}
              </p>

              {visibleRooms.length === 0 ? (
                <p className="rooms-message">
                  Nenhuma sala corresponde à busca ou ao tipo selecionado.
                </p>
              ) : (
                <div className="rooms-grid">
                  {visibleRooms.map((room) => (
                    <article className="rooms-card" key={room.id}>
                      <h2>{room.name}</h2>
                      <dl>
                        <div>
                          <dt>Tipo</dt>
                          <dd>
                            {room.type === "laboratorio"
                              ? "Laboratório"
                              : room.type === "sala"
                                ? "Sala"
                                : room.type}
                          </dd>
                        </div>
                        <div>
                          <dt>Bloco</dt>
                          <dd>{room.block || "Não informado"}</dd>
                        </div>
                        <div>
                          <dt>Capacidade</dt>
                          <dd>{room.capacity || "Não informada"}</dd>
                        </div>
                      </dl>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
    </main>
  );
}
