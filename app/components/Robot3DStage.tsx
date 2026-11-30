'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import RobotArmViewer, {
  type CameraMode,
  type RobotArmViewerHandle,
} from '@/components/RobotArmViewer'

export const ROBOT_3D_CHANNEL = 'ironeye-robot3d'

type Robot3DCommand =
  | { kind: 'move'; angles: number[]; speed: number }
  | { kind: 'pause'; seconds: number }
  | { kind: 'camera'; mode: CameraMode }
  | { kind: 'reset' }
  | { kind: 'stop' }

type Robot3DStageProps = {
  isRunning?: boolean
  onCancel?: () => void
}

const asRecord = (value: unknown): Record<string, unknown> | null => {
  if (value instanceof Map) {
    return Object.fromEntries(value) as Record<string, unknown>
  }
  if (typeof value !== 'object' || value === null) {
    return null
  }
  return value as Record<string, unknown>
}

const parseCommand = (data: unknown): Robot3DCommand | null => {
  const message = asRecord(data)
  if (message === null || typeof message.type !== 'string') {
    return null
  }

  if (message.type === 'move_angles' && Array.isArray(message.angles)) {
    const angles = message.angles.filter(
      (angle): angle is number => typeof angle === 'number' && Number.isFinite(angle),
    )
    if (angles.length !== 6) {
      return null
    }
    const speed =
      typeof message.speed === 'number' && Number.isFinite(message.speed)
        ? message.speed
        : 60
    return { kind: 'move', angles, speed }
  }

  if (message.type === 'pause') {
    return {
      kind: 'pause',
      seconds:
        typeof message.seconds === 'number' && Number.isFinite(message.seconds)
          ? Math.max(0, message.seconds)
          : 0,
    }
  }

  if (message.type === 'camera') {
    if (message.mode !== 'free' && message.mode !== 'surface' && message.mode !== 'axes') {
      return null
    }
    return { kind: 'camera', mode: message.mode }
  }

  if (message.type === 'reset') {
    return { kind: 'reset' }
  }

  if (message.type === 'stop') {
    return { kind: 'stop' }
  }

  return null
}

const describeCommand = (command: Robot3DCommand): string => {
  switch (command.kind) {
    case 'move':
      return `J1–J6 → [${command.angles.map((angle) => angle.toFixed(0)).join(', ')}] · ${command.speed}°/s`
    case 'pause':
      return `Pausa de ${command.seconds.toFixed(1)} s`
    case 'camera':
      return `Cámara ${command.mode === 'free' ? 'libre' : command.mode === 'surface' ? 'superficie' : 'ejes/cm'}`
    case 'reset':
      return 'Brazo en posición inicial'
    case 'stop':
      return 'Movimiento detenido'
  }
}

const Robot3DStage = ({
  isRunning = false,
  onCancel,
}: Robot3DStageProps): ReactElement => {
  const arm = useRef<RobotArmViewerHandle>(null)
  const queue = useRef<Robot3DCommand[]>([])
  const draining = useRef(false)
  const pauseResolvers = useRef<Set<() => void>>(new Set())
  const [cameraMode, setCameraMode] = useState<CameraMode>('free')
  const [busy, setBusy] = useState(false)
  const [lastCommand, setLastCommand] = useState('')

  const waitForPause = useCallback((seconds: number): Promise<void> => {
    if (seconds <= 0) {
      return Promise.resolve()
    }
    return new Promise<void>((resolve) => {
      const finish = (): void => {
        pauseResolvers.current.delete(finish)
        resolve()
      }
      pauseResolvers.current.add(finish)
      setTimeout(finish, seconds * 1000)
    })
  }, [])

  const stopPlayback = useCallback((): void => {
    queue.current = []
    pauseResolvers.current.forEach((resolve) => resolve())
    pauseResolvers.current.clear()
    arm.current?.stop()
    setLastCommand('Movimiento detenido')
  }, [])

  const drainQueue = useCallback(async (): Promise<void> => {
    if (draining.current) {
      return
    }

    draining.current = true
    setBusy(true)
    try {
      while (queue.current.length > 0) {
        const command = queue.current.shift()
        if (command === undefined) {
          continue
        }

        switch (command.kind) {
          case 'move':
            await arm.current?.moveJoints(command.angles, command.speed)
            break
          case 'pause':
            await waitForPause(command.seconds)
            break
          case 'camera':
            setCameraMode(command.mode)
            break
          case 'reset':
            setCameraMode('free')
            await arm.current?.moveJoints([0, 0, 0, 0, 0, 0], 60)
            break
          case 'stop':
            stopPlayback()
            break
        }
      }
    } finally {
      draining.current = false
      setBusy(false)
    }
  }, [stopPlayback, waitForPause])

  useEffect(() => {
    const channel = new BroadcastChannel(ROBOT_3D_CHANNEL)
    channel.onmessage = (event: MessageEvent<unknown>) => {
      const command = parseCommand(event.data)
      if (command === null) {
        return
      }
      if (command.kind === 'stop') {
        // La parada actúa aunque la cola esté vacía o entre pausas.
        stopPlayback()
        return
      }
      queue.current.push(command)
      setLastCommand(describeCommand(command))
      void drainQueue()
    }

    return () => channel.close()
  }, [drainQueue, stopPlayback])

  return (
    <section className="absolute inset-0 bg-shell text-ink" aria-label="Modelo 3D del brazo robótico">
      <RobotArmViewer ref={arm} cameraMode={cameraMode} />

      <header className="pointer-events-auto absolute right-4 top-4 z-10 flex items-center gap-3 rounded-lg border border-white/10 bg-shell/85 px-3 py-2 shadow-lg backdrop-blur">
        <div className="flex flex-col">
          <span className="text-sm font-semibold leading-tight tracking-tight">Modelo 3D</span>
          <span className="text-[10px] text-ink/50">MyCobot 280 Pi</span>
        </div>
        <nav aria-label="Modo de cámara" className="flex items-center gap-0.5 rounded border border-white/10 bg-white/5 p-0.5">
          <button
            type="button"
            onClick={() => setCameraMode('free')}
            aria-pressed={cameraMode === 'free'}
            className={`rounded-[2px] px-2 py-1 text-[11px] transition ${
              cameraMode === 'free' ? 'bg-surface text-ink' : 'text-ink/60 hover:text-ink'
            }`}
          >
            Libre
          </button>
          <button
            type="button"
            onClick={() => setCameraMode('surface')}
            aria-pressed={cameraMode === 'surface'}
            className={`rounded-[2px] px-2 py-1 text-[11px] transition ${
              cameraMode === 'surface' ? 'bg-surface text-ink' : 'text-ink/60 hover:text-ink'
            }`}
          >
            Superficie
          </button>
          <button
            type="button"
            onClick={() => setCameraMode('axes')}
            aria-pressed={cameraMode === 'axes'}
            className={`rounded-[2px] px-2 py-1 text-[11px] transition ${
              cameraMode === 'axes' ? 'bg-surface text-ink' : 'text-ink/60 hover:text-ink'
            }`}
          >
            Ejes/cm
          </button>
        </nav>
        {(isRunning || busy) && (
          <button
            type="button"
            onClick={() => {
              if (isRunning && onCancel !== undefined) {
                onCancel()
              } else {
                stopPlayback()
              }
            }}
            className="rounded border border-danger/40 px-2 py-1 text-[11px] font-medium text-danger outline-none transition-colors hover:bg-danger/10 focus-visible:ring-2 focus-visible:ring-danger"
          >
            Cancelar
          </button>
        )}
      </header>

      <footer className="pointer-events-none absolute bottom-4 right-4 z-10 flex max-w-[min(28rem,90vw)] items-center gap-3 rounded-lg border border-white/10 bg-shell/85 px-3 py-2 font-mono text-[10px] shadow-lg backdrop-blur">
        <span className="flex shrink-0 items-center gap-2 text-ink/60">
          <span
            className={`h-1.5 w-1.5 rounded-full ${busy ? 'bg-signal' : 'bg-emerald-400'}`}
            aria-hidden="true"
          />
          {busy ? 'Ejecutando comandos' : 'Listo'}
        </span>
        <span className="truncate text-ink/40" title={lastCommand}>
          {lastCommand || 'Sin comandos'}
        </span>
      </footer>
    </section>
  )
}

export default Robot3DStage
