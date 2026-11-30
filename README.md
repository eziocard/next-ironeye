<p align="center">
  <img src="docs/banner.svg" alt="IronEye: editor Python, simulador de MyCobot 280 Pi y visor 3D" width="100%" />
</p>

<p align="center">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16.4.6-000000?logo=nextdotjs&amp;logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-19.3.0-149eca?logo=react&amp;logoColor=white" />
  <img alt="Python" src="https://img.shields.io/badge/Python-Pyodide-3776AB?logo=python&amp;logoColor=white" />
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-r187-050505" />
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS-4-38BDF8?logo=tailwindcss&amp;logoColor=white" />
  <img alt="pymycobot" src="https://img.shields.io/badge/pymycobot-3.9.0-4B5563" />
</p>

<h1 align="center">IronEye</h1>

<p align="center">
  <strong>Editor Python en el navegador, simulador del MyCobot 280 Pi y visor 3D en una sola aplicación.</strong>
</p>

<p align="center">
  Escribe <code>pymycobot</code>, ejecuta el código con Pyodide y mira cómo el brazo se mueve en three.js.
  Sin puerto serie, sin ROS y sin hardware real.
</p>

---

## Índice

- [Qué incluye](#qué-incluye)
- [Puesta en marcha](#puesta-en-marcha)
- [Uso rápido](#uso-rápido)
- [API Python disponible](#api-python-disponible)
- [Cinemática: URDF como fuente de verdad](#cinemática-urdf-como-fuente-de-verdad)
- [Arquitectura](#arquitectura)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Scripts](#scripts)
- [Limitaciones](#limitaciones)
- [Créditos](#créditos)

---

## Qué incluye

- **Editor con pestañas reales**: los archivos se guardan en el sistema de archivos de Pyodide, así que puedes `import mi_modulo` desde `main.py`.
- **Módulos precargados**: `main.py`, `robot_sim.py` y `robot3d.py` vienen listos para usar. No se pueden renombrar ni cerrar.
- **Módulos propios**: el botón **+ módulo** crea un `.py` con nombre inline. `Enter` crea, `Escape` cancela y doble clic renombra.
- **Consola estilo Kitty**: salida de `print`, `stderr` y `input()` interactivo dentro del editor.
- **Simulador `MyCobot280`**: `pymycobot 3.9.0` corre sobre Pyodide con una capa serie simulada.
- **Cinemática directa e inversa real**: calculada desde el URDF oficial del MyCobot 280 Pi, no con una aproximación planar.
- **Visor 3D integrado**: mallas GLB del robot, límites articulares y animación por velocidad angular.
- **Tres modos de cámara**: `Libre`, `Superficie` y `Ejes / cm`, también seleccionables desde Python.
- **Control de ejecución**: cancelar detiene Python y el movimiento 3D; **Resetear** restaura el proyecto con confirmación.
- **Persistencia**: el editor se guarda en `localStorage` y migra automáticamente los módulos internos cuando cambia su versión.

---

## Puesta en marcha

Requiere **Node.js 20+** y conexión a internet la primera vez, porque Pyodide descarga `pymycobot` desde CDN.

```bash
npm install
npm run dev
```

Abre:

- [http://localhost:3000](http://localhost:3000) — editor Python + visor 3D integrado.
- [http://localhost:3000/model3d](http://localhost:3000/model3d) — visor 3D independiente con panel de secuencias.

Para compilar y servir la versión de producción:

```bash
npm run build
npm start
```

Verificación completa:

```bash
npx tsc --noEmit
npm run lint
npm run build
```

---

## Uso rápido

Pulsa **Abrir editor**, espera a que la consola indique `listo` y ejecuta:

```python
import robot_sim
import robot3d

mc = robot_sim.create_robot()

print(mc.get_angles())

# Mover por ángulos J1..J6, en grados.
mc.send_angles([45, -20, 30, -40, 50, -60], 60)
robot3d.pause(1)

# Mover por coordenadas: mm y grados, como en pymycobot.
objetivo = robot_sim.forward_kinematics([0, -90, 0, 0, 0, 0])
print("coords objetivo:", [round(v, 2) for v in objetivo])

mc.send_coords(objetivo, 50, 1)
print("ángulos resultantes:", [round(v, 2) for v in mc.get_angles()])
print("coords reales:", [round(v, 2) for v in mc.get_coords()])
```

Resultado esperado para esa pose:

```text
ángulos resultantes: [0.0, -90.0, 0.0, 0.0, 0.0, 0.0]
coords reales:       [279.58, -63.62, 92.96, -180.0, 0.0, -90.0]
```

`robot_sim.verify_kinematics()` comprueba esa ida y vuelta y devuelve `0.0`.

### Entrada interactiva

```python
nombre = input("¿Cómo te llamas? ")
print(f"Hola, {nombre}. El brazo sigue esperando...")
```

La respuesta se escribe en la propia consola y se envía con **Enviar ↵**.

### Cámara y animación

```python
import robot3d

robot3d.camera("ejes")      # también "axes", "cm", "libre" o "superficie"
robot3d.move_joint(2, -90, 45)
robot3d.pause(0.8)
robot3d.home(60)
robot3d.stop()
```

Cierra el editor para ver el modelo a pantalla completa. El HUD muestra el último comando y permite **Cancelar**.

---

## API Python disponible

| Módulo | Función | Descripción |
| --- | --- | --- |
| `robot_sim` | `create_robot(port="/dev/ttyUSB0")` | Crea un `MyCobot280` sobre el puerto serie simulado. |
| `robot_sim` | `forward_kinematics(angles)` | Devuelve `[x, y, z, rx, ry, rz]` en mm y grados. |
| `robot_sim` | `inverse_kinematics(coords, seed=None)` | Resuelve J1…J6 para un objetivo dado. |
| `robot_sim` | `verify_kinematics()` | Prueba de ida y vuelta para `[0, -90, 0, 0, 0, 0]`. |
| `mc` | `get_angles()`, `get_coords()` | Estado real del brazo simulado. |
| `mc` | `send_angle()`, `send_angles()` | Mueve articulaciones y anima el visor. |
| `mc` | `send_coords()` | Resuelve la IK del URDF y anima el visor. |
| `robot3d` | `move_angles()`, `move_joint()`, `home()` | Control directo del modelo 3D. |
| `robot3d` | `pause()`, `camera()`, `stop()`, `reset()` | Secuenciación, vista y cancelación. |

---

## Cinemática: URDF como fuente de verdad

El simulador usa los orígenes y rotaciones fijas del URDF oficial para calcular la pose del flange:

| Eje | Traslación en el padre (mm) | RPY fijo (rad) |
| --- | --- | --- |
| J1 | `(0, 0, 139.56)` | `(0, 0, 0)` |
| J2 | `(0, 0, -1)` | `(0, π/2, -π/2)` |
| J3 | `(-110.4, 0, 0)` | `(0, 0, 0)` |
| J4 | `(-96, 0, 64.62)` | `(0, 0, -π/2)` |
| J5 | `(0, -73.18, -1)` | `(π/2, -π/2, 0)` |
| J6 | `(0, 45.6, 0)` | `(-π/2, 0, 0)` |

Convenciones:

- Python y `pymycobot`: **milímetros** y grados.
- Visor three.js: **centímetros**, con ejes `(X, Y, Z) → (Z, X, Y)`.
- Orientación: `rx, ry, rz` = roll, pitch, yaw con Euler local `ZYX`, es decir `R = Rz(rz)·Ry(ry)·Rx(rx)`.
- La IK es Levenberg-Marquardt con múltiples semillas. `send_coords()` usa los ángulos actuales como primera semilla para conservar la rama más cercana.
- `get_coords()` siempre recalcula la posición desde los ángulos, así que nunca reporta una coordenada que el brazo no alcanzó.

---

## Arquitectura

```mermaid
flowchart LR
    A["Editor Python<br/>main.py + módulos"] --> B["Pyodide<br/>pymycobot 3.9.0"]
    B -->|send_angles / send_coords| C["FakeSerial"]
    C --> D["FK / IK del URDF<br/>mm"]
    D -->|J1…J6| E["BroadcastChannel<br/>ironeye-robot3d"]
    E --> F["Visor three.js<br/>cm"]
    B -->|print / input| G["Consola Kitty"]
    A -->|localStorage| H["Persistencia"]
```

El editor escribe cada módulo en el sistema de archivos de Pyodide antes de ejecutar `main.py`. Los movimientos del simulador viajan al visor por `BroadcastChannel`, por lo que el editor y el modelo pueden estar en la misma página sin acoplar React a Python.

---

## Estructura del proyecto

```text
app/
├─ layout.tsx                   # layout raíz: fuentes, globals.css y metadata
├─ globals.css                  # tema Tailwind y variables de color (shell, surface, ink)
├─ page.tsx                     # portada: presentación y acceso al visor
├─ favicon.ico
├─ model3d/
│  └─ page.tsx                  # editor Python + visor 3D (PythonProvider + Codeblock)
└─ components/
   ├─ Codeblock.tsx             # editor, pestañas, consola, input y cancelación
   ├─ robotSimCode.ts           # código precargado: robot_sim.py, robot3d.py, main.py
   ├─ Robot3DStage.tsx          # puente BroadcastChannel + HUD de cámara
   ├─ RobotArmViewer.tsx        # escena three.js y animación de juntas
   ├─ robot-assembly.ts         # jerarquía URDF, mallas GLB y marcos Z-up → Y-up
   ├─ MovementSequencePanel.tsx # panel de secuencias de movimiento
   └─ ServiceWorkerRegistry.tsx # registro del service worker de react-py

public/
├─ models/                      # mallas GLB/DAE y texturas del robot
└─ react-py-sw.js               # service worker de Pyodide (copiado de react-py)

modelo3d/                       # copia de referencia del visor original
├─ app/model3d/page.tsx         # visor independiente con panel de secuencias
├─ components/                  # RobotArmViewer, MovementSequencePanel, robot-assembly
├─ public/models/               # mallas GLB/DAE y texturas
└─ README.md

docs/banner.svg                 # portada del README
```

---

## Scripts

| Comando | Acción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo con Turbopack. |
| `npm run build` | Build de producción. |
| `npm start` | Sirve el build de producción. |
| `npm run lint` | ESLint. |

> Nota: `public/react-py-sw.js` tiene 4 warnings preexistentes de ESLint; no son errores y no afectan al build.

---

## Limitaciones

- Es una **simulación educativa**: no se conecta a hardware real.
- El firmware Atom real no hace IK; aquí la IK se implementa solo en la web.
- La IK iterativa puede elegir otra solución válida para objetivos arbitrarios y tardar unos segundos en Pyodide.
- Cancelar la ejecución reinicia el intérprete: se pierde el estado en memoria de Python.
- Las pestañas `main.py`, `robot_sim.py` y `robot3d.py` están reservadas para garantizar que el simulador funcione.

---

## Créditos

- [URDF oficial del MyCobot 280 Pi](https://github.com/elephantrobotics/mycobot_ros2/blob/humble/mycobot_description/urdf/mycobot_280_pi/mycobot_280_pi.urdf) — Elephant Robotics.
- [`pymycobot`](https://github.com/elephantrobotics/pymycobot) — API Python usada por el simulador.
- [`react-py`](https://github.com/CodeTerminal-Dev/react-py) y [Pyodide](https://pyodide.org/) — Python en el navegador.
- [React Three Fiber](https://r3f.docs.pmnd.rs/) y [drei](https://drei.docs.pmnd.rs/) — visor 3D.

---

<p align="center">
  <em>IronEye está en desarrollo activo. Ideas, bugs y pull requests son bienvenidos.</em>
</p>
