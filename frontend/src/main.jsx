import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "purecss/build/pure-min.css";
import App from "./App.jsx";

createRoot(document.getElementById("app")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
