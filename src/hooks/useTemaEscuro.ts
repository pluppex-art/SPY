import { useLayoutEffect, useRef } from "react";
import { useData } from "../contexts/DataContext";

/** Página que é sempre escura (checkout): segura a classe `dark` no <html> mesmo que a pessoa use o sistema no claro. */
export function useTemaEscuro() {
  const { theme } = useData();
  const preferido = useRef(theme);
  preferido.current = theme;
  useLayoutEffect(() => {
    const html = document.documentElement;
    const forcar = () => { if (!html.classList.contains("dark")) html.classList.add("dark"); };
    forcar();
    // O tema salvo do usuário é aplicado depois desta página montar; o observador repõe o escuro.
    const observador = new MutationObserver(forcar);
    observador.observe(html, { attributes: true, attributeFilter: ["class"] });
    return () => {
      observador.disconnect();
      if (preferido.current !== "dark") html.classList.remove("dark");
    };
  }, []);
}
