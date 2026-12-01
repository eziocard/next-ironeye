'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ChangeEvent, FormEvent, KeyboardEvent, ReactNode } from 'react'
import Link from 'next/link'
import { usePython } from 'react-py'
import { ROBOT_3D_CODE, ROBOT_SIM_CODE, ROBOT_SIM_MAIN_CODE } from './robotSimCode'
import Robot3DStage, { ROBOT_3D_CHANNEL } from './Robot3DStage'

type EditorTab = {
  id: string
  name: string
  code: string
}

type EditorState = {
  tabs: EditorTab[]
  activeTabId: string
}

/** Respuesta enviada a `input()`, anclada al byte de stdout en que se produjo. */
type InputEcho = {
  id: number
  position: number
  text: string
}

const MAIN_TAB_ID = 'main'
const ROBOT_SIM_TAB_ID = 'robot_sim'
const ROBOT_SIM_NAME = 'robot_sim.py'
const ROBOT_3D_TAB_ID = 'robot3d'
const ROBOT_3D_NAME = 'robot3d.py'
const RESERVED_TAB_IDS = [MAIN_TAB_ID, ROBOT_SIM_TAB_ID, ROBOT_3D_TAB_ID]
const EDITOR_STORAGE_KEY = 'ironeye.editor'
const EDITOR_VERSION_KEY = 'ironeye.editor.version'
// Al cambiar el código incluido de los módulos internos hay que subir esta
// versión: si no, las pestañas guardadas seguirían usando la copia antigua.
const EDITOR_SCHEMA_VERSION = '3'
const PYTHON_IDENTIFIER = /^[A-Za-z_]\w*$/

const INITIAL_STATE: EditorState = {
  tabs: [
    { id: MAIN_TAB_ID, name: 'main.py', code: ROBOT_SIM_MAIN_CODE },
    { id: ROBOT_SIM_TAB_ID, name: ROBOT_SIM_NAME, code: ROBOT_SIM_CODE },
    { id: ROBOT_3D_TAB_ID, name: ROBOT_3D_NAME, code: ROBOT_3D_CODE },
  ],
  activeTabId: MAIN_TAB_ID,
}

const listeners = new Set<() => void>()
let cachedSnapshot: EditorState | null = null
let cachedSerialized: string | null = null
let cachedVersion: string | null = null

const cx = (...values: Array<string | false | null | undefined>): string =>
  values.filter(Boolean).join(' ')

const createId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`

const toModuleName = (name: string): string => name.replace(/\.py$/, '')

const isUniqueName = (name: string, tabs: EditorTab[], exceptId?: string): boolean =>
  tabs.some((tab) => tab.id !== exceptId && tab.name === name) === false

const normalizeStoredTabs = (value: unknown, refreshBundled: boolean): EditorTab[] => {
  if (Array.isArray(value) === false) {
    return INITIAL_STATE.tabs
  }

  const stored = value as EditorTab[]
  const findById = (id: string): EditorTab | undefined =>
    stored.find((tab) => tab?.id === id)
  const preservedCode = (id: string, fallback: string): string => {
    if (refreshBundled && (id === ROBOT_SIM_TAB_ID || id === ROBOT_3D_TAB_ID)) {
      return fallback
    }
    const code = findById(id)?.code
    return typeof code === 'string' && code !== '' ? code : fallback
  }

  // Los módulos del simulador y del puente 3D son obligatorios: se reconstruyen
  // siempre con su nombre canónico, conservando cualquier edición del usuario.
  const normalized: EditorTab[] = [
    {
      id: MAIN_TAB_ID,
      name: 'main.py',
      code: preservedCode(MAIN_TAB_ID, ROBOT_SIM_MAIN_CODE),
    },
    {
      id: ROBOT_SIM_TAB_ID,
      name: ROBOT_SIM_NAME,
      code: preservedCode(ROBOT_SIM_TAB_ID, ROBOT_SIM_CODE),
    },
    {
      id: ROBOT_3D_TAB_ID,
      name: ROBOT_3D_NAME,
      code: preservedCode(ROBOT_3D_TAB_ID, ROBOT_3D_CODE),
    },
  ]

  stored.forEach((tab) => {
    if (tab === null || typeof tab !== 'object') {
      return
    }
    if (typeof tab.id !== 'string' || RESERVED_TAB_IDS.includes(tab.id)) {
      return
    }
    if (typeof tab.name !== 'string') {
      return
    }

    const moduleName = toModuleName(tab.name)
    if (PYTHON_IDENTIFIER.test(moduleName) === false) {
      return
    }

    const name = `${moduleName}.py`
    if (isUniqueName(name, normalized) === false) {
      return
    }

    normalized.push({
      id: tab.id,
      name,
      code: typeof tab.code === 'string' ? tab.code : '',
    })
  })

  return normalized
}

const readSnapshot = (): EditorState => {
  if (typeof window === 'undefined') {
    return INITIAL_STATE
  }

  const raw = window.localStorage.getItem(EDITOR_STORAGE_KEY)
  const version = window.localStorage.getItem(EDITOR_VERSION_KEY)
  if (raw === cachedSerialized && version === cachedVersion && cachedSnapshot !== null) {
    return cachedSnapshot
  }

  cachedSerialized = raw
  cachedVersion = version

  try {
    const parsed = raw === null
      ? null
      : (JSON.parse(raw) as { tabs?: unknown; activeTabId?: unknown })

    const refreshBundled = version !== EDITOR_SCHEMA_VERSION
    const tabs = parsed?.tabs === undefined
      ? INITIAL_STATE.tabs
      : normalizeStoredTabs(parsed.tabs, refreshBundled)

    const storedActive = parsed?.activeTabId
    const activeTabId =
      typeof storedActive === 'string' && tabs.some((tab) => tab.id === storedActive)
        ? storedActive
        : MAIN_TAB_ID

    cachedSnapshot = { tabs, activeTabId }
    if (refreshBundled) {
      window.localStorage.setItem(EDITOR_VERSION_KEY, EDITOR_SCHEMA_VERSION)
      cachedVersion = EDITOR_SCHEMA_VERSION
    }
  } catch {
    cachedSnapshot = INITIAL_STATE
  }

  return cachedSnapshot
}

const subscribeEditor = (listener: () => void): (() => void) => {
  listeners.add(listener)

  const handleStorage = (event: StorageEvent): void => {
    if (event.key === EDITOR_STORAGE_KEY) {
      listener()
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage)
  }

  return () => {
    listeners.delete(listener)
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage)
    }
  }
}

const updateEditor = (
  updater: EditorState | ((current: EditorState) => EditorState),
): void => {
  const current = readSnapshot()
  const next = typeof updater === 'function' ? updater(current) : updater

  cachedSnapshot = next
  cachedSerialized = JSON.stringify(next)

  if (typeof window !== 'undefined') {
    window.localStorage.setItem(EDITOR_STORAGE_KEY, cachedSerialized)
  }

  listeners.forEach((listener) => listener())
}

const nextModuleName = (tabs: EditorTab[]): string => {
  let index = 1
  while (isUniqueName(`module${index}.py`, tabs) === false) {
    index += 1
  }
  return `module${index}.py`
}

const validateName = (
  value: string,
  tabs: EditorTab[],
  exceptId?: string,
): { name?: string; error?: string } => {
  const moduleName = toModuleName(value.trim())
  if (PYTHON_IDENTIFIER.test(moduleName) === false) {
    return { error: 'El nombre debe ser un identificador Python válido, sin .py.' }
  }

  const name = `${moduleName}.py`
  if (isUniqueName(name, tabs, exceptId) === false) {
    return { error: 'Ya existe una pestaña con ese nombre.' }
  }

  return { name }
}

const buildBootstrap = (moduleNames: string[]): string => {
  if (moduleNames.length === 0) {
    return ''
  }

  const names = moduleNames.map((name) => `'${name}'`).join(', ')
  return [
    'import sys',
    `for _module_name in [${names}]:`,
    '    sys.modules.pop(_module_name, None)',
    'del _module_name',
    '',
  ].join('\n')
}

const Codeblock = (): React.JSX.Element | null => {
  const { tabs, activeTabId } = useSyncExternalStore(
    subscribeEditor,
    readSnapshot,
    () => INITIAL_STATE,
  )
  const [renamingTabId, setRenamingTabId] = useState<string | null>(null)
  const [isCreatingName, setIsCreatingName] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [editorError, setEditorError] = useState<string | null>(null)
  const [hasRun, setHasRun] = useState(false)
  const [inputValue, setInputValue] = useState('')
  const [isEditorOpen, setIsEditorOpen] = useState(false)
  const [echoes, setEchoes] = useState<InputEcho[]>([])
  const [cancelMessage, setCancelMessage] = useState<string | null>(null)
  const [editorWidth, setEditorWidth] = useState(544)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)
  const skipCreateBlurRef = useRef(false)
  const echoIdRef = useRef(0)
  const terminalBodyRef = useRef<HTMLDivElement>(null)
  const resizeStateRef = useRef<{ startX: number; startWidth: number } | null>(null)

  const {
    runPython,
    writeFile,
    stdout,
    stderr,
    isLoading,
    isRunning,
    isReady,
    isAwaitingInput,
    sendInput,
    interruptExecution,
    prompt,
  } = usePython()

  const activeTab = tabs.find((tab) => tab.id === activeTabId)
  const modules = tabs.filter((tab) => tab.id !== MAIN_TAB_ID)

  useEffect(() => {
    const body = terminalBodyRef.current
    if (body !== null) {
      body.scrollTop = body.scrollHeight
    }
  }, [stdout, stderr, echoes, cancelMessage, isAwaitingInput, isRunning])

  // La salida y las respuestas comparten un único flujo: cada respuesta queda
  // insertada justo en el punto de stdout en el que Python la pidió.
  const terminalChunks: ReactNode[] = []
  let stdoutCursor = 0
  for (const echo of [...echoes].sort((a, b) => a.position - b.position)) {
    const chunk = stdout.slice(stdoutCursor, echo.position)
    if (chunk.length > 0) {
      terminalChunks.push(
        <pre key={`out-${echo.id}`} className="m-0 whitespace-pre-wrap break-words text-[#d5dade]">
          {chunk}
        </pre>,
      )
    }
    terminalChunks.push(
      <div key={`echo-${echo.id}`} className="flex items-start gap-2 text-[#c7d2c9]">
        <span aria-hidden="true" className="text-[#8fd19e]">❯</span>
        <span className="whitespace-pre-wrap break-words">{echo.text || '(Enter)'}</span>
      </div>,
    )
    stdoutCursor = Math.max(stdoutCursor, echo.position)
  }
  const stdoutTail = stdout.slice(stdoutCursor)
  if (stdoutTail.length > 0) {
    terminalChunks.push(
      <pre key="out-tail" className="m-0 whitespace-pre-wrap break-words text-[#d5dade]">
        {stdoutTail}
      </pre>,
    )
  }

  const clampEditorWidth = (width: number): number => {
    if (typeof window === 'undefined') {
      return width
    }
    const minWidth = 360
    const maxWidth = Math.min(920, window.innerWidth - 32)
    return Math.min(Math.max(width, minWidth), Math.max(minWidth, maxWidth))
  }

  useEffect(() => {
    const handleResize = (): void => {
      setEditorWidth((current) => clampEditorWidth(current))
    }
    handleResize()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent): void => {
      const state = resizeStateRef.current
      if (state === null) {
        return
      }
      const nextWidth = clampEditorWidth(state.startWidth + event.clientX - state.startX)
      setEditorWidth(nextWidth)
    }

    const handlePointerUp = (): void => {
      if (resizeStateRef.current === null) {
        return
      }
      resizeStateRef.current = null
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
  }, [])

  const handleResizeStart = (event: React.PointerEvent<HTMLButtonElement>): void => {
    event.preventDefault()
    resizeStateRef.current = { startX: event.clientX, startWidth: editorWidth }
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
  }

  const handleCodeChange = (event: ChangeEvent<HTMLTextAreaElement>): void => {
    const code = event.target.value
    updateEditor((current) => ({
      tabs: current.tabs.map((tab) =>
        tab.id === current.activeTabId ? { ...tab, code } : tab,
      ),
      activeTabId: current.activeTabId,
    }))
    setEditorError(null)
  }

  const handleStartCreate = (): void => {
    skipCreateBlurRef.current = false
    setRenamingTabId(null)
    setIsCreatingName(true)
    setDraftName(nextModuleName(tabs))
    setEditorError(null)
  }

  const handleCancelCreate = (): void => {
    skipCreateBlurRef.current = false
    setIsCreatingName(false)
    setDraftName('')
    setEditorError(null)
  }

  const createTab = (name: string): void => {
    const newTab: EditorTab = { id: createId(), name, code: '' }
    updateEditor((current) => ({
      tabs: [...current.tabs, newTab],
      activeTabId: newTab.id,
    }))
    setIsCreatingName(false)
    setDraftName('')
    setEditorError(null)
    textareaRef.current?.focus()
  }

  const handleCommitCreate = (): void => {
    const { name, error } = validateName(draftName, tabs)
    if (!name) {
      setEditorError(error ?? 'El nombre no es válido.')
      nameInputRef.current?.focus()
      return
    }

    skipCreateBlurRef.current = true
    createTab(name)
  }

  const handleCreateBlur = (): void => {
    if (skipCreateBlurRef.current) {
      skipCreateBlurRef.current = false
      return
    }

    const { name } = validateName(draftName, tabs)
    if (name) {
      createTab(name)
      return
    }

    handleCancelCreate()
  }

  const handleSelectTab = (tabId: string): void => {
    updateEditor((current) => ({ tabs: current.tabs, activeTabId: tabId }))
    setRenamingTabId(null)
    setIsCreatingName(false)
    setDraftName('')
    setEditorError(null)
    textareaRef.current?.focus()
  }

  const handleStartRename = (tab: EditorTab): void => {
    setIsCreatingName(false)
    setRenamingTabId(tab.id)
    setDraftName(toModuleName(tab.name))
    setEditorError(null)
  }

  const handleDraftChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setDraftName(event.target.value)
  }

  const handleCancelRename = (): void => {
    setRenamingTabId(null)
    setDraftName('')
    setEditorError(null)
  }

  const handleCommitRename = (): void => {
    if (renamingTabId === null) {
      return
    }

    const { name, error } = validateName(draftName, tabs, renamingTabId)
    if (!name) {
      setEditorError(error ?? 'El nombre no es válido.')
      setRenamingTabId(null)
      setDraftName('')
      return
    }

    updateEditor((current) => ({
      tabs: current.tabs.map((tab) =>
        tab.id === renamingTabId ? { ...tab, name } : tab,
      ),
      activeTabId: current.activeTabId,
    }))
    setRenamingTabId(null)
    setDraftName('')
  }

  const handleNameKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault()
      if (isCreatingName) {
        handleCommitCreate()
      } else {
        handleCommitRename()
      }
      return
    }

    if (event.key === 'Escape') {
      event.preventDefault()
      if (isCreatingName) {
        handleCancelCreate()
      } else {
        handleCancelRename()
      }
    }
  }

  const handleRemoveTab = (tabId: string): void => {
    if (RESERVED_TAB_IDS.includes(tabId)) {
      return
    }

    updateEditor((current) => ({
      tabs: current.tabs.filter((tab) => tab.id !== tabId),
      activeTabId: current.activeTabId === tabId ? MAIN_TAB_ID : current.activeTabId,
    }))

    if (renamingTabId === tabId) {
      setRenamingTabId(null)
    }
    setEditorError(null)
  }

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setInputValue(event.target.value)
  }

  const handleInputSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const answer = inputValue
    setEchoes((current) => [
      ...current,
      { id: echoIdRef.current++, position: stdout.length, text: answer },
    ])
    sendInput(answer)
    setInputValue('')
  }

  const handleCancel = (): void => {
    if (isRunning === false && isAwaitingInput === false) {
      return
    }

    const channel = new BroadcastChannel(ROBOT_3D_CHANNEL)
    channel.postMessage({ type: 'stop' })
    channel.close()

    setEchoes([])
    setInputValue('')
    setCancelMessage('^C  Ejecución cancelada. El intérprete se ha reiniciado.')
    interruptExecution()
  }

  const handleReset = (): void => {
    const confirmed = window.confirm(
      '¿Restablecer el proyecto? Se perderán los cambios en main.py y en los módulos.',
    )
    if (confirmed === false) {
      return
    }

    if (isAwaitingInput) {
      sendInput('')
    }

    updateEditor({
      tabs: INITIAL_STATE.tabs.map((tab) => ({ ...tab })),
      activeTabId: MAIN_TAB_ID,
    })
    setRenamingTabId(null)
    setIsCreatingName(false)
    skipCreateBlurRef.current = false
    setDraftName('')
    setEditorError(null)
    setHasRun(false)
    setInputValue('')
    setEchoes([])
    setCancelMessage(null)
    textareaRef.current?.focus()
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()

    const mainTab = tabs.find((tab) => tab.id === MAIN_TAB_ID)
    if (!mainTab) {
      return
    }

    if (isReady === false) {
      setEditorError('Pyodide todavía no está listo. Espera un momento e inténtalo de nuevo.')
      return
    }

    setHasRun(true)
    setInputValue('')
    setEchoes([])
    setCancelMessage(null)
    textareaRef.current?.blur()
    setEditorError(null)

    try {
      await Promise.all(
        modules.map((tab) => writeFile(tab.name, tab.code)),
      )
    } catch {
      setEditorError('No se pudieron guardar los módulos en Pyodide.')
      return
    }

    const bootstrap = buildBootstrap(modules.map((tab) => toModuleName(tab.name)))
    await runPython(`${bootstrap}${mainTab.code}`)
  }

  if (!activeTab) {
    return null
  }

  return (
    <section className="relative h-full w-full overflow-hidden bg-shell">
      <Robot3DStage isRunning={isRunning || isAwaitingInput} onCancel={handleCancel} />

      <aside
        aria-label="Editor Python"
        aria-hidden={isEditorOpen === false}
        style={{ width: `min(${editorWidth}px, calc(100vw - 1rem))` }}
        className={cx(
          'absolute inset-y-0 left-0 z-20 flex max-w-[calc(100vw-1rem)] flex-col border-r border-white/10 bg-white shadow-2xl transition-transform duration-300 ease-out dark:bg-[#0a0a0a]',
          isEditorOpen ? 'translate-x-0' : '-translate-x-full invisible',
        )}
      >
        <button
          type="button"
          aria-label="Redimensionar editor"
          title="Arrastra para agrandar el editor"
          onPointerDown={handleResizeStart}
          onKeyDown={(event) => {
            if (event.key === 'ArrowLeft') {
              event.preventDefault()
              setEditorWidth((current) => clampEditorWidth(current - 24))
            }
            if (event.key === 'ArrowRight') {
              event.preventDefault()
              setEditorWidth((current) => clampEditorWidth(current + 24))
            }
          }}
          className="absolute inset-y-0 right-0 z-30 w-3 translate-x-1/2 cursor-col-resize touch-none border-0 bg-transparent p-0 outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-px after:-translate-x-1/2 after:bg-transparent after:transition-colors hover:after:bg-violet-400 focus-visible:after:bg-violet-500"
        />
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <span className="text-sm font-semibold tracking-tight text-[#171717] dark:text-[#ededed]">
            Editor Python
          </span>
          <button
            type="button"
            onClick={() => setIsEditorOpen(false)}
            aria-label="Cerrar editor"
            className="rounded-md px-2 py-1 text-lg leading-none text-slate-500 outline-none transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-8">
          <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h1 className="m-0 text-4xl font-bold tracking-tight">Python</h1>
          <div className="flex items-center gap-2">
            <Link
              href="/model3d"
              aria-label="Abrir modelo 3D"
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-600 outline-none transition-colors hover:border-violet-400 hover:text-violet-600 focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-700 dark:text-slate-300 dark:hover:border-violet-400 dark:hover:text-violet-300"
            >
              Modelo 3D
            </Link>
            <button
              type="button"
              onClick={handleReset}
              aria-label="Resetear proyecto"
              title="Restaurar main.py y robot_sim.py"
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-600 outline-none transition-colors hover:border-violet-400 hover:text-violet-600 focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-700 dark:text-slate-300 dark:hover:border-violet-400 dark:hover:text-violet-300"
            >
              Resetear
            </button>
          </div>
        </div>
        <p className="m-0 text-base text-slate-500 dark:text-slate-400">
          Ejecuta Python en el navegador: tus movimientos también animan el modelo 3D.
        </p>
      </header>

      <section className="flex flex-col gap-2" aria-label="Archivos del editor">
        <div
          className="flex flex-wrap items-end gap-1 border-b border-slate-200 dark:border-slate-800"
          role="tablist"
          aria-label="Archivos Python"
        >
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId
            const isLocked = RESERVED_TAB_IDS.includes(tab.id)
            const isRenaming = tab.id === renamingTabId

            return (
              <div
                key={tab.id}
                className={cx(
                  'flex items-center gap-1 rounded-t-lg border border-b-0 px-2 py-1.5',
                  isActive
                    ? 'border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900'
                    : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-900',
                )}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls="python-editor-panel"
                  id={`tab-${tab.id}`}
                  onClick={() => handleSelectTab(tab.id)}
                  onDoubleClick={() => {
                    if (isLocked === false) {
                      handleStartRename(tab)
                    }
                  }}
                  className={cx(
                    'rounded px-1 font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-violet-500',
                    isActive
                      ? 'text-violet-700 dark:text-violet-300'
                      : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200',
                  )}
                >
                  {isRenaming ? (
                    <input
                      ref={nameInputRef}
                      autoFocus
                      aria-label={`Renombrar ${tab.name}`}
                      value={draftName}
                      onChange={handleDraftChange}
                      onBlur={handleCommitRename}
                      onKeyDown={handleNameKeyDown}
                      onFocus={(event) => event.currentTarget.select()}
                      className="w-24 rounded border border-violet-400 bg-white px-1 font-mono text-sm text-slate-900 outline-none dark:bg-slate-950 dark:text-slate-100"
                      onClick={(event) => event.stopPropagation()}
                    />
                  ) : (
                    tab.name
                  )}
                </button>

                {isLocked === false && (
                  <button
                    type="button"
                    aria-label={`Cerrar ${tab.name}`}
                    onClick={() => handleRemoveTab(tab.id)}
                    className="rounded p-0.5 text-slate-400 outline-none transition-colors hover:bg-slate-200 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                )}
              </div>
            )
          })}

          {isCreatingName && (
            <div className="mb-1 flex items-center rounded-t-lg border border-violet-300 bg-violet-50 px-2 py-1.5 dark:border-violet-700 dark:bg-violet-950/40">
              <input
                ref={nameInputRef}
                autoFocus
                aria-label="Nombre del nuevo módulo"
                placeholder="nombre_modulo"
                value={draftName}
                onChange={handleDraftChange}
                onBlur={handleCreateBlur}
                onKeyDown={handleNameKeyDown}
                onFocus={(event) => event.currentTarget.select()}
                className="w-32 rounded border border-violet-400 bg-white px-1 font-mono text-sm text-slate-900 outline-none dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          )}

          <button
            type="button"
            aria-label="Añadir módulo Python"
            onClick={handleStartCreate}
            className="mb-1 rounded-md border border-dashed border-slate-300 px-2 py-1 text-sm text-slate-500 outline-none transition-colors hover:border-violet-400 hover:text-violet-600 focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-700 dark:hover:border-violet-400 dark:hover:text-violet-300"
          >
            + módulo
          </button>
        </div>

        {modules.length > 0 && (
          <p className="m-0 text-xs text-slate-500 dark:text-slate-400">
            Importa cada módulo con <code>import {toModuleName(modules[0].name)}</code> (sin el .py). Doble clic para renombrar.
          </p>
        )}

        {editorError && (
          <p role="alert" className="m-0 text-sm text-red-500 dark:text-red-400">
            {editorError}
          </p>
        )}
      </section>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <textarea
          ref={textareaRef}
          id="python-editor-panel"
          role="tabpanel"
          aria-labelledby={`tab-${activeTab.id}`}
          aria-label={`Código de ${activeTab.name}`}
          value={activeTab.code}
          onChange={handleCodeChange}
          placeholder={activeTab.id === MAIN_TAB_ID ? 'print("Hola desde Python")' : '# Código del módulo'}
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          className="min-h-[260px] w-full rounded-[10px] border border-slate-300 bg-[#0d0f16] p-[18px] font-mono text-[15px] leading-relaxed text-slate-100 outline-none transition-colors placeholder:text-slate-500 focus:border-violet-600 focus:ring-4 focus:ring-violet-500/15 dark:border-slate-800"
        />

        <button
          type="submit"
          disabled={isLoading || isRunning}
          className="self-start rounded-lg bg-violet-600 px-[22px] py-[10px] text-[15px] font-semibold text-white outline-none transition-colors hover:bg-violet-700 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950"
        >
          {isRunning
            ? 'Ejecutando…'
            : hasRun
              ? 'Ejecutar de nuevo'
              : 'Ejecutar código'}
        </button>
        </form>
          </div>
        </div>

        <div className="shrink-0 border-t border-[#272b30] bg-[#101316] px-3 pb-3 pt-2">
          <section
            aria-label="Consola Python"
            className="overflow-hidden rounded-md border border-[#2b3137] bg-[#0b0d0f] font-mono text-[12.5px] leading-[1.55] shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#262b30] bg-[#191d21] px-2.5 py-1.5">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    isRunning || isAwaitingInput ? 'bg-[#e5c07b]' : 'bg-[#8fd19e]'
                  }`}
                />
                <span className="truncate text-[11px] text-[#c6cdd3]">
                  python3 · {activeTab.name}
                </span>
                <span className="hidden text-[10px] text-[#636d75] sm:inline">pty/0</span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-[10px] tracking-wide text-[#7d878f]">
                  {isRunning ? 'ejecutando' : isLoading ? 'iniciando' : 'listo'}
                </span>
                {(isRunning || isAwaitingInput) && (
                  <button
                    type="button"
                    onClick={handleCancel}
                    title="Cancelar ejecución (interruptExecution)"
                    className="rounded border border-[#3a4249] px-1.5 py-0.5 text-[10px] text-[#d8a09a] outline-none transition-colors hover:border-[#d87f76] hover:text-[#ff9c8f] focus-visible:ring-1 focus-visible:ring-[#d87f76]"
                  >
                    ^C Cancelar
                  </button>
                )}
              </div>
            </div>

            <div
              ref={terminalBodyRef}
              aria-live="polite"
              className="h-[min(30vh,230px)] min-h-[150px] overflow-y-auto px-3 py-2.5 text-[#d5dade] selection:bg-[#315b6b]"
            >
              {cancelMessage !== null ? (
                <p className="m-0 whitespace-pre-wrap break-words text-[#ff9c8f]">{cancelMessage}</p>
              ) : (
                <>
                  {terminalChunks}
                  {stderr.length > 0 && (
                    <pre className="m-0 whitespace-pre-wrap break-words text-[#ff9c8f]">{stderr}</pre>
                  )}
                </>
              )}

              {isAwaitingInput && cancelMessage === null && (
                <form onSubmit={handleInputSubmit} className="mt-1 flex flex-col gap-1">
                  <label
                    htmlFor="python-input"
                    className="flex items-start gap-2 text-[#a9d6b8]"
                  >
                    <span aria-hidden="true" className="text-[#8fd19e]">❯</span>
                    <span className="whitespace-pre-wrap break-words">
                      {prompt || 'Entrada requerida'}
                    </span>
                  </label>
                  <div className="flex items-center gap-2 pl-4">
                    <input
                      id="python-input"
                      autoFocus
                      value={inputValue}
                      onChange={handleInputChange}
                      placeholder="Escribe tu respuesta"
                      autoComplete="off"
                      className="min-w-0 flex-1 border-b border-[#3a4249] bg-transparent px-1 py-0.5 text-[#e8ecef] caret-[#8fd19e] outline-none placeholder:text-[#5d666d] focus:border-[#8fd19e]"
                    />
                    <button
                      type="submit"
                      className="rounded border border-[#3a4249] px-2 py-0.5 text-[11px] text-[#c6cdd3] outline-none transition-colors hover:border-[#8fd19e] hover:text-[#8fd19e] focus-visible:ring-1 focus-visible:ring-[#8fd19e]"
                    >
                      Enviar ↵
                    </button>
                  </div>
                </form>
              )}

              {terminalChunks.length === 0 && stderr.length === 0 && cancelMessage === null && (
                <p className="m-0 flex items-center gap-2 text-[#667078]">
                  <span aria-hidden="true" className="text-[#8fd19e]">❯</span>
                  {isRunning
                    ? 'Ejecutando código…'
                    : 'Ejecuta código desde el editor para ver la salida aquí.'}
                </p>
              )}
            </div>
          </section>
        </div>
      </aside>

      {isEditorOpen === false && (
        <button
          type="button"
          onClick={() => setIsEditorOpen(true)}
          className="absolute left-4 top-4 z-30 flex items-center gap-2 rounded-md border border-white/15 bg-shell/85 px-3 py-2 text-sm font-medium text-ink shadow-lg backdrop-blur outline-none transition-colors hover:bg-shell focus-visible:ring-2 focus-visible:ring-signal"
        >
          <span aria-hidden="true">☰</span>
          Abrir editor
        </button>
      )}
    </section>
  )
}

export default Codeblock
