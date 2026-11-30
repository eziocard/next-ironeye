'use client';

import { useCallback, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import RobotArmViewer, { CameraMode, RobotArmViewerHandle } from '@/components/RobotArmViewer';
import MovementSequencePanel, { SequenceStep } from '@/components/MovementSequencePanel';

/** Movimiento o espera reproducido por el visor, en orden. */
type MotionEvent =
  | { kind: 'move'; angles: number[]; speed: number }
  | { kind: 'pause'; seconds: number };

export default function Model3DPage(): ReactElement {
  const [cameraMode, setCameraMode] = useState<CameraMode>('free');
  const [running, setRunning] = useState(false);
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const [waitingSeconds, setWaitingSeconds] = useState<number | null>(null);
  const arm = useRef<RobotArmViewerHandle>(null);

  const playEvents = useCallback(
    async (events: MotionEvent[]): Promise<void> => {
      const controller = arm.current;
      if (!controller) return;

      setRunning(true);
      try {
        for (const [index, event] of events.entries()) {
          setActiveStep(index);
          setWaitingSeconds(null);
          if (event.kind === 'move') {
            await controller.moveJoints(event.angles, event.speed);
          } else {
            setWaitingSeconds(event.seconds);
            await new Promise<void>((resolve) => setTimeout(resolve, event.seconds * 1000));
          }
        }
      } finally {
        setRunning(false);
        setActiveStep(null);
        setWaitingSeconds(null);
      }
    },
    []
  );

  const handleExecute = useCallback(
    async (steps: SequenceStep[]): Promise<void> => {
      await playEvents(
        steps.flatMap((step, index) => [
          { kind: 'move' as const, angles: step.angles, speed: step.speed },
          ...(index < steps.length - 1 && step.pauseSeconds > 0
            ? ([{ kind: 'pause' as const, seconds: step.pauseSeconds }] as const)
            : []),
        ])
      );
    },
    [playEvents]
  );

  return (
    <div className="relative flex flex-1 flex-col bg-shell text-ink">
      <header className="relative z-20 flex h-14 shrink-0 items-center gap-4 border-b border-white/10 bg-shell px-5">
        <div className="flex items-center gap-2.5">
          <span className="grid h-6 w-6 place-items-center rounded-[3px] border border-white/20 font-mono text-[10px] tracking-tight text-ink/90">
            MC
          </span>
          <span className="hidden text-[13px] font-medium tracking-tight sm:inline">MyCobot 280 pi</span>
        </div>

        <span className="h-5 w-px bg-white/15" aria-hidden="true" />

        <div className="flex items-center gap-2">
          <span className="hidden font-mono text-[10px] tracking-wide text-ink/40 lg:inline">Cámara</span>
          <nav
            aria-label="Modo de cámara"
            className="flex items-center gap-0.5 rounded-[3px] border border-white/10 bg-white/[0.04] p-0.5"
          >
            <button
              type="button"
              onClick={() => setCameraMode('free')}
              aria-pressed={cameraMode === 'free'}
              className={`rounded-[2px] px-2 py-1.5 text-xs transition sm:px-3 ${
                cameraMode === 'free' ? 'bg-surface text-ink' : 'text-ink/60 hover:text-ink'
              }`}
            >
              Libre
            </button>
            <button
              type="button"
              onClick={() => setCameraMode('surface')}
              aria-pressed={cameraMode === 'surface'}
              className={`rounded-[2px] px-2 py-1.5 text-xs transition sm:px-3 ${
                cameraMode === 'surface' ? 'bg-surface text-ink' : 'text-ink/60 hover:text-ink'
              }`}
            >
              Superficie
            </button>
            <button
              type="button"
              onClick={() => setCameraMode('axes')}
              aria-pressed={cameraMode === 'axes'}
              className={`rounded-[2px] px-2 py-1.5 text-xs transition sm:px-3 ${
                cameraMode === 'axes' ? 'bg-surface text-ink' : 'text-ink/60 hover:text-ink'
              }`}
            >
              Ejes / cm
            </button>
          </nav>
        </div>

        <div className="ml-auto hidden items-center gap-2 font-mono text-[10px] tracking-wide text-ink/50 lg:flex">
          <span
            className={`h-1.5 w-1.5 rounded-full ${running ? 'bg-amber-400' : 'bg-emerald-400'}`}
            aria-hidden="true"
          />
          {running ? 'En movimiento' : 'Listo'}
        </div>
      </header>

      <main className="relative flex-1 overflow-hidden">
        <RobotArmViewer ref={arm} cameraMode={cameraMode} />
        <aside className="absolute right-0 top-0 z-10 flex h-full w-[min(24rem,94vw)] flex-col border-l border-white/10 bg-surface text-ink shadow-[-18px_0_48px_rgba(0,0,0,0.35)]">
          <MovementSequencePanel
            onExecute={handleExecute}
            running={running}
            activeStep={activeStep}
            waitingSeconds={waitingSeconds}
          />
        </aside>
      </main>
    </div>
  );
}
