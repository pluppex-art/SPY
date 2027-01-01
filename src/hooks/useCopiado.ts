import { useCallback, useEffect, useRef, useState } from "react";

/** "Acabei de copiar": fica verdadeiro por um instante (1,5 s por padrão) para o botão mostrar o ícone de pronto. */
export function useCopiado(ms = 1500): [boolean, () => void] {
  const [copiado, setCopiado] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const marcar = useCallback(() => {
    setCopiado(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopiado(false), ms);
  }, [ms]);
  return [copiado, marcar];
}
