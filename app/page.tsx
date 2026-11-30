import Link from "next/link";

const REPO_URL = "https://github.com/eziocard/next-ironeye";

const flowSteps = [
  {
    number: "01",
    title: "Escribes Python",
    detail:
      "Un editor con pestañas, módulos propios y consola interactiva. Todo corre dentro del navegador.",
    meta: "main.py · robot_sim.py",
  },
  {
    number: "02",
    title: "Pyodide ejecuta",
    detail:
      "pymycobot 3.9.0 y una serie simulada convierten cada instrucción en ángulos J1…J6.",
    meta: "Cinemática directa e inversa",
  },
  {
    number: "03",
    title: "El brazo responde",
    detail:
      "three.js anima las mallas del MyCobot 280 Pi con sus límites articulares reales.",
    meta: "Visor 3D · milímetros a centímetros",
  },
];

const projectTree = [
  { path: "app/", note: "" },
  { path: "├─ page.tsx", note: "Portada y acceso al visor" },
  { path: "├─ model3d/", note: "Editor Python + escena 3D" },
  { path: "└─ components/", note: "Codeblock, cinemática y escena" },
  { path: "public/models/", note: "Mallas GLB y texturas del robot" },
  { path: "docs/banner.svg", note: "Portada del repositorio" },
  { path: "README.md", note: "Puesta en marcha y API Python" },
];

function Mark() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-6 shrink-0 text-signal"
    >
      <rect
        x="1.5"
        y="1.5"
        width="21"
        height="21"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <circle
        cx="12"
        cy="12"
        r="5.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" />
    </svg>
  );
}

function ViewfinderIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 shrink-0">
      <path
        d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="8" cy="8" r="1.6" fill="currentColor" />
    </svg>
  );
}

function ArmSchematic() {
  return (
    <div className="border border-line bg-shell-raised/70">
      <div className="flex items-center justify-between border-b border-line px-5 py-3 font-mono text-[11px] text-muted">
        <span>IronEye / esquema</span>
        <span className="flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-signal" aria-hidden="true" />
          En vivo
        </span>
      </div>

      <div className="aspect-square w-full">
        <svg
          viewBox="0 0 480 480"
          role="img"
          aria-label="Esquema de un brazo robótico de seis articulaciones dentro de una mira de referencia"
          className="size-full"
        >
          <defs>
            <pattern
              id="schematic-grid"
              width="30"
              height="30"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M30 0H0V30"
                fill="none"
                stroke="#33434c"
                strokeWidth="1"
                opacity="0.45"
              />
            </pattern>
          </defs>

          <rect width="480" height="480" fill="url(#schematic-grid)" />

          <g fill="none" stroke="#63b3c6">
            <circle cx="240" cy="230" r="182" strokeWidth="1" opacity="0.18" />
            <circle
              cx="240"
              cy="230"
              r="122"
              strokeWidth="1"
              strokeDasharray="3 8"
              opacity="0.35"
            />
            <circle cx="240" cy="230" r="62" strokeWidth="1" opacity="0.3" />
            <path
              d="M240 26v408M34 230h412"
              strokeWidth="1"
              strokeDasharray="4 10"
              opacity="0.28"
            />
            <path d="M240 20v14M240 426v14M28 230h14M438 230h14" opacity="0.6" />
          </g>

          <g fill="none" stroke="#63b3c6" opacity="0.25">
            <path d="M398 200v172" strokeDasharray="5 8" />
            <path d="M120 372h278" strokeDasharray="5 8" />
          </g>

          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M120 372v-72l86-68 76 28 48-38 42 16 26-38"
              stroke="#63b3c6"
              strokeWidth="22"
              opacity="0.16"
            />
            <path
              d="M120 372v-72l86-68 76 28 48-38 42 16 26-38"
              stroke="#63b3c6"
              strokeWidth="7"
            />
          </g>

          <g fill="#080c10" stroke="#63b3c6" strokeWidth="2">
            <circle cx="120" cy="300" r="9" />
            <circle cx="206" cy="232" r="9" />
            <circle cx="282" cy="260" r="8" />
            <circle cx="330" cy="222" r="7" />
            <circle cx="372" cy="238" r="6" />
          </g>

          <g fill="#63b3c6">
            <circle cx="398" cy="200" r="5" />
            <rect x="96" y="364" width="48" height="16" rx="2" />
          </g>

          <g fill="#94a4aa" className="font-mono" fontSize="11">
            <text x="84" y="290">J1</text>
            <text x="184" y="212">J2</text>
            <text x="272" y="283">J3</text>
            <text x="339" y="210">J4</text>
            <text x="381" y="258">J5</text>
            <text x="408" y="192">J6</text>
            <text x="404" y="389">+X</text>
            <text x="88" y="355">+Z</text>
          </g>
        </svg>
      </div>

      <div className="grid grid-cols-3 divide-x divide-line border-t border-line font-mono text-[10px] sm:text-[11px]">
        <div className="px-4 py-3">
          <span className="block text-muted">Modelo</span>
          <span className="mt-1 block text-ink">MyCobot 280 Pi</span>
        </div>
        <div className="px-4 py-3">
          <span className="block text-muted">Espacio</span>
          <span className="mt-1 block text-ink">mm → cm</span>
        </div>
        <div className="px-4 py-3">
          <span className="block text-muted">Ejes</span>
          <span className="mt-1 block text-ink">J1 — J6</span>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-shell text-ink selection:bg-signal selection:text-shell">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(99,179,198,0.055) 1px, transparent 1px), linear-gradient(to bottom, rgba(99,179,198,0.055) 1px, transparent 1px)",
          backgroundSize: "72px 72px",
        }}
      />

      <header className="relative border-b border-line/70">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-5 lg:px-8">
          <Link
            href="/"
            className="flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-signal"
            aria-label="IronEye, volver al inicio"
          >
            <Mark />
            <span className="font-mono text-sm tracking-[0.16em]">
              Iron<span className="text-signal">Eye</span>
            </span>
          </Link>

          <nav
            aria-label="Navegación principal"
            className="flex items-center gap-5 font-mono text-xs text-muted sm:gap-8"
          >
            <a
              href="#como-funciona"
              className="transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-signal motion-reduce:transition-none"
            >
              Cómo funciona
            </a>
            <a
              href="#estructura"
              className="transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-signal motion-reduce:transition-none"
            >
              Estructura
            </a>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="hidden transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-signal motion-reduce:transition-none sm:inline"
            >
              GitHub
            </a>
          </nav>
        </div>
      </header>

      <section className="relative mx-auto grid max-w-6xl items-center gap-14 px-6 pb-20 pt-16 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-16 lg:pb-28 lg:pt-24">
        <div>
          <div className="flex items-center gap-3 font-mono text-xs text-signal">
            <span className="h-px w-8 bg-signal" aria-hidden="true" />
            Proyecto de código abierto
          </div>

          <h1 className="mt-7 text-6xl font-semibold leading-[0.88] tracking-[-0.06em] sm:text-7xl lg:text-[5.5rem]">
            Iron<span className="text-signal">Eye</span>
          </h1>

          <p className="mt-7 max-w-xl text-pretty text-lg leading-relaxed text-muted sm:text-xl">
            Editor de Python, simulador del MyCobot 280 Pi y visor 3D en el
            navegador. Escribes <code className="text-ink">pymycobot</code>,
            ejecutas y ves cómo el brazo responde. Sin hardware, sin ROS y sin
            puerto serie.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-6">
            <Link
              href="/model3d"
              className="inline-flex items-center gap-3 bg-signal px-6 py-4 text-sm font-semibold text-shell transition-colors hover:bg-[#8bd2df] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-signal motion-reduce:transition-none"
            >
              Abrir visor 3D
              <ViewfinderIcon />
            </Link>
            <a
              href="#estructura"
              className="border-b border-line pb-1 font-mono text-xs text-muted transition-colors hover:border-signal hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-signal motion-reduce:transition-none"
            >
              Ver la estructura
            </a>
          </div>

          <p className="mt-12 border-t border-line/70 pt-5 font-mono text-[11px] leading-6 text-muted">
            Python · Pyodide · pymycobot 3.9.0
            <br />
            Cinemática · URDF oficial · three.js
          </p>
        </div>

        <ArmSchematic />
      </section>

      <section
        id="como-funciona"
        className="relative border-y border-line/70 bg-shell/80"
      >
        <div className="mx-auto max-w-6xl px-6 py-16 lg:px-8 lg:py-20">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <h2 className="text-2xl font-medium tracking-tight sm:text-3xl">
              Del código al movimiento
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-muted">
              Tres etapas conectadas en el navegador, sin servicios externos ni
              hardware conectado.
            </p>
          </div>

          <ol className="mt-10 grid gap-px border border-line bg-line/60 md:grid-cols-3">
            {flowSteps.map((step) => (
              <li key={step.number} className="bg-shell p-6 lg:p-8">
                <span className="font-mono text-xs text-signal">
                  {step.number}
                </span>
                <h3 className="mt-8 text-lg font-medium text-ink">
                  {step.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-muted">
                  {step.detail}
                </p>
                <p className="mt-8 border-t border-line/70 pt-4 font-mono text-[11px] text-muted">
                  {step.meta}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section
        id="estructura"
        className="relative mx-auto max-w-6xl px-6 py-20 lg:px-8 lg:py-24"
      >
        <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
          <div>
            <p className="font-mono text-xs text-signal">Código abierto</p>
            <h2 className="mt-5 text-3xl font-medium tracking-tight sm:text-4xl">
              Sin caja negra.
            </h2>
            <p className="mt-5 max-w-md text-pretty leading-relaxed text-muted">
              Cada pieza está a la vista: el editor, la capa de simulación, la
              cinemática y la escena 3D. Puedes leerla, modificarla y proponer
              cambios.
            </p>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="mt-8 inline-flex items-center gap-2 border-b border-line pb-1 font-mono text-xs text-ink transition-colors hover:border-signal focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-signal motion-reduce:transition-none"
            >
              Ver repositorio en GitHub
              <svg
                viewBox="0 0 16 16"
                aria-hidden="true"
                className="size-3.5 text-signal"
              >
                <path
                  d="M5.5 2.5h8v8M13.5 2.5 6 10M11 9.5v4H2.5V5h4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
              </svg>
            </a>
          </div>

          <div className="border border-line bg-shell-raised/60">
            <div className="flex items-center justify-between border-b border-line px-5 py-3 font-mono text-[11px] text-muted">
              <span>Estructura del proyecto</span>
              <span>root /</span>
            </div>
            <div className="divide-y divide-line/60 font-mono text-[11px] sm:text-xs">
              {projectTree.map((entry) => (
                <div
                  key={entry.path}
                  className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:gap-8"
                >
                  <span className="shrink-0 text-ink sm:w-40">
                    {entry.path}
                  </span>
                  <span className="text-muted">{entry.note}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <footer className="relative border-t border-line/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-6 py-8 font-mono text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <p>IronEye · simulación educativa del MyCobot 280 Pi.</p>
          <p>Hecho para aprender robótica sin hardware.</p>
        </div>
      </footer>
    </main>
  );
}
