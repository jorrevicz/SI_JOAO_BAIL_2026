// Ícones de traço simples ( SVG inline, sem biblioteca ) usados nos grupos da sidebar.
// Herdam a cor do texto ( `currentColor` ).

type PropsIcone = { tamanho?: number };

function Svg({ tamanho = 20, children }: PropsIcone & { children: React.ReactNode }) {
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function IconeGlobo(props: PropsIcone) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" />
      <ellipse cx="12" cy="12" rx="4" ry="9" />
      <path d="M3 12h18" />
    </Svg>
  );
}

export function IconeCaixa(props: PropsIcone) {
  return (
    <Svg {...props}>
      <path d="M21 8 12 3 3 8v8l9 5 9-5V8Z" />
      <path d="m3 8 9 5 9-5" />
      <path d="M12 13v8" />
    </Svg>
  );
}

export function IconePessoas(props: PropsIcone) {
  return (
    <Svg {...props}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" />
      <path d="M18 14.3c2.1.7 3.5 2.8 3.5 5.7" />
    </Svg>
  );
}

export function IconeCarteira(props: PropsIcone) {
  return (
    <Svg {...props}>
      <rect x="3" y="6" width="18" height="14" rx="3" />
      <path d="M3 10h18" />
      <path d="M7 3.5h10" />
      <circle cx="16.5" cy="15" r="1" />
    </Svg>
  );
}

export function IconeFerramenta(props: PropsIcone) {
  return (
    <Svg {...props}>
      <path d="M14.7 6.3a4 4 0 0 0 5 5L21 10a5.5 5.5 0 0 1-7.4 5.4L7 22l-3-3 6.6-6.6A5.5 5.5 0 0 1 16 5l-1.3 1.3Z" />
    </Svg>
  );
}

export function IconeSeta({ aberto }: { aberto: boolean }) {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ transform: aberto ? 'rotate(180deg)' : undefined, transition: 'transform 0.2s' }}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
