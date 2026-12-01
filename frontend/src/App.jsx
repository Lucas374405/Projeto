import { useEffect, useState } from "react";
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

export default function App() {
  const [rooms, setRooms] = useState([]);
  const [user, setUser] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loggedOut, setLoggedOut] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadRooms() {
      try {
        const session = await getJson("/sessao", controller.signal);
        const allRooms = await getJson("/salas", controller.signal);

        setUser(session.usuario);
        setRooms(allRooms);
      } catch (loadError) {
        if (loadError.name === "AbortError") return;

        if (loadError.message.includes("sessão expirou")) {
          setLoggedOut(true);
        } else {
          setError(loadError.message);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadRooms();
    return () => controller.abort();
  }, []);

  return (
    <main className="rooms-app">
      <header className="rooms-header">
        <div>
          <h1>Salas cadastradas</h1>
          <p className="rooms-description">
            Lista de todas as salas disponíveis no sistema.
          </p>
        </div>
        {user && <p className="rooms-user">Conectado como {user}</p>}
      </header>

      <nav className="rooms-navigation" aria-label="Navegação">
        <a className="pure-button" href="/batata">
          Voltar ao sistema
        </a>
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
            onClick={() => window.location.reload()}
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
            <div className="rooms-grid">
              {rooms.map((room) => (
                <article className="rooms-card" key={room.id}>
                  <h2>{room.name}</h2>
                  <dl>
                    <div>
                      <dt>Tipo</dt>
                      <dd>{room.type}</dd>
                    </div>
                    <div>
                      <dt>Bloco</dt>
                      <dd>{room.block || "Não informado"}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}
