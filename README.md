# Projeto
Projeto SCRUM
Projeto web 2B

grupo: Juan Gomes, Lucas Henrique, Vinicius Sandres

## Aplicacao React

A tela React complementar lista as salas cadastradas pela API autenticada do Express.

Para desenvolvimento:

1. Inicie o servidor Express do projeto (`node app.js`).
2. Em outro terminal, execute:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

3. Abra o endereco exibido pelo Vite. O proxy da API espera o Express em
   `http://localhost:3000`.

Para publicar junto com o Express, gere o frontend com `npm run build` dentro
de `frontend` e acesse `/react` depois de entrar no sistema.
