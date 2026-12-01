'use client'

import Image from 'next/image'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import RobotArmViewer, {
  type CameraMode,
  type RobotArmViewerHandle,
} from '@/components/RobotArmViewer'
import {
  GRIPPER_ORIENTATION_OPTIONS,
  GRIPPER_ROTATION_OPTIONS,
  type GripperOrientation,
  type GripperRotation,
  type GripperType,
} from '@/components/robot-assembly'

export const ROBOT_3D_CHANNEL = 'ironeye-robot3d'

type Robot3DCommand =
  | { kind: 'move'; angles: number[]; speed: number }
  | { kind: 'pause'; seconds: number }
  | { kind: 'camera'; mode: CameraMode }
  | { kind: 'gripperState'; state: 0 | 1; speed: number }
  | { kind: 'gripperValue'; value: number; speed: number }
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

  if (message.type === 'gripper_state') {
    const state = message.state === 1 || message.state === '1' ? 1 : 0
    const speed =
      typeof message.speed === 'number' && Number.isFinite(message.speed)
        ? Math.max(1, Math.min(100, message.speed))
        : 50
    return { kind: 'gripperState', state, speed }
  }

  if (message.type === 'gripper_value') {
    const value =
      typeof message.value === 'number' && Number.isFinite(message.value)
        ? Math.max(0, Math.min(100, Math.round(message.value)))
        : 0
    const speed =
      typeof message.speed === 'number' && Number.isFinite(message.speed)
        ? Math.max(1, Math.min(100, message.speed))
        : 50
    return { kind: 'gripperValue', value, speed }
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
    case 'gripperState':
      return `Gripper ${command.state === 0 ? 'cerrado' : 'abierto'} · ${command.speed}`
    case 'gripperValue':
      return `Gripper ${command.value} · ${command.speed}`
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
  const [gripper, setGripper] = useState<GripperType>('none')
  const [gripperRotation, setGripperRotation] = useState<GripperRotation>(0)
  const [gripperOrientation, setGripperOrientation] = useState<GripperOrientation>('vertical')
  const [gripperValue, setGripperValue] = useState(100)
  const [gripperSpeed, setGripperSpeed] = useState(50)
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
          case 'gripperState':
            setGripper('adaptive')
            setGripperValue(command.state === 0 ? 0 : 100)
            setGripperSpeed(command.speed)
            break
          case 'gripperValue':
            setGripper('adaptive')
            setGripperValue(command.value)
            setGripperSpeed(command.speed)
            break
          case 'reset':
            setCameraMode('free')
            setGripperValue(100)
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
      <RobotArmViewer
        ref={arm}
        cameraMode={cameraMode}
        gripper={gripper}
        gripperRotation={gripperRotation}
        gripperOrientation={gripperOrientation}
        gripperValue={gripperValue}
        gripperSpeed={gripperSpeed}
      />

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

      <aside
        aria-label="Herramientas del modelo 3D"
        className="pointer-events-auto absolute right-4 top-20 z-10 flex w-56 flex-col gap-2 rounded-lg border border-white/10 bg-shell/85 p-2 shadow-lg backdrop-blur"
      >
        <div className="px-1 text-[10px] font-medium uppercase tracking-[0.18em] text-ink/45">
          Herramientas
        </div>
        <button
          type="button"
          onClick={() => setGripper((current) => (current === 'adaptive' ? 'none' : 'adaptive'))}
          aria-pressed={gripper === 'adaptive'}
          aria-label={gripper === 'adaptive' ? 'Quitar gripper' : 'Colocar gripper adaptativo'}
          title={gripper === 'adaptive' ? 'Quitar gripper' : 'Colocar gripper'}
          className={`flex items-center gap-2 rounded-md border px-2 py-2 text-left text-[11px] transition ${
            gripper === 'adaptive'
              ? 'border-signal/40 bg-signal/10 text-ink'
              : 'border-white/10 bg-white/5 text-ink/70 hover:text-ink'
          }`}
        >
          <Image
            src="/gripper.png"
            alt=""
            aria-hidden="true"
            width={20}
            height={20}
            className="h-5 w-5 object-contain"
            style={{ filter: gripper === 'adaptive' ? 'none' : 'grayscale(1) opacity(0.7)' }}
          />
          <span className="flex-1">Gripper adaptativo</span>
          <span className="text-[10px] text-ink/45">{gripper === 'adaptive' ? 'ON' : 'OFF'}</span>
        </button>

        {gripper === 'adaptive' && (
          <div className="flex flex-col gap-2 rounded-md border border-white/10 bg-white/5 p-2 text-[11px] text-ink/70">
            <label className="flex flex-col gap-1">
              <span>Orientación</span>
              <select
                value={gripperOrientation}
                onChange={(event) => setGripperOrientation(event.target.value as GripperOrientation)}
                className="rounded border border-white/10 bg-shell/60 px-2 py-1 text-ink outline-none"
                aria-label="Orientación del gripper"
              >
                {GRIPPER_ORIENTATION_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option === 'vertical' ? 'Vertical' : 'Horizontal'}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span>Ángulo</span>
              <select
                value={gripperRotation}
                onChange={(event) => setGripperRotation(Number(event.target.value) as GripperRotation)}
                className="rounded border border-white/10 bg-shell/60 px-2 py-1 text-ink outline-none"
                aria-label="Ángulo del gripper"
              >
                {GRIPPER_ROTATION_OPTIONS.map((angle) => (
                  <option key={angle} value={angle}>
                    {angle}°
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </aside>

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
