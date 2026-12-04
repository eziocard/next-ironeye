<p align="center">
  <img src="docs/banner.svg" alt="IronEye: Python editor, MyCobot 280 Pi simulator, and 3D viewer" width="100%" />
</p>

<p align="center">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16.4.6-000000?logo=nextdotjs&amp;logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-19.3.0-149eca?logo=react&amp;logoColor=white" />
  <img alt="Python" src="https://img.shields.io/badge/Python-Pyodide-3776AB?logo=python&amp;logoColor=white" />
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-r187-050505" />
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS-4-38BDF8?logo=tailwindcss&amp;logoColor=white" />
  <img alt="pymycobot" src="https://img.shields.io/badge/pymycobot-3.9.0-4B5563" />
  <img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow.svg" />
</p>

<h1 align="center">IronEye</h1>

<p align="center">
  <strong>Browser-based Python editor, MyCobot 280 Pi simulator, and 3D viewer in a single app.</strong>
</p>

<p align="center">
  Write <code>pymycobot</code>, run it with Pyodide, and watch the arm move in three.js.
  No serial port, no ROS, and no real hardware.
</p>

---

## Table of contents

- [What it includes](#what-it-includes)
- [Getting started](#getting-started)
- [Quick start](#quick-start)
- [Python API](#python-api)
- [Kinematics: the URDF as the source of truth](#kinematics-the-urdf-as-the-source-of-truth)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Scripts](#scripts)
- [Limitations](#limitations)
- [Credits](#credits)
- [License](#license)

---

## What it includes

- **Real tabbed editor**: files are stored in the Pyodide filesystem, so you can `import my_module` from `main.py`.
- **Bundled modules**: `main.py`, `robot_sim.py`, and `robot3d.py` are ready to use. They cannot be renamed or closed.
- **Your own modules**: the **+ module** button creates a `.py` file with an inline name. `Enter` creates it, `Escape` cancels, and double-click renames it.
- **Kitty-style console**: `print`, `stderr`, and interactive `input()` output inside the editor.
- **`MyCobot280` simulator**: `pymycobot 3.9.0` runs on Pyodide with a simulated serial layer.
- **Real forward and inverse kinematics**: computed from the official MyCobot 280 Pi URDF, not from a planar approximation.
- **Built-in 3D viewer**: robot GLB meshes, joint limits, and angular-speed animation.
- **Three camera modes**: `Free`, `Surface`, and `Axes / cm`, also selectable from Python.
- **Execution control**: cancelling stops Python and the 3D motion; **Reset** restores the project after confirmation.
- **Persistence**: the editor is saved to `localStorage` and automatically migrates bundled modules when their version changes.

---

## Getting started

Requires **Node.js 20+**, **pnpm 12+**, and an internet connection the first time, because Pyodide downloads `pymycobot` from a CDN.

```bash
pnpm install
pnpm dev
```

Open:

- [http://localhost:3000](http://localhost:3000) — Python editor + integrated 3D viewer.
- [http://localhost:3000/model3d](http://localhost:3000/model3d) — standalone 3D viewer with a sequence panel.

To build and serve the production version:

```bash
pnpm build
pnpm start
```

Full verification:

```bash
pnpm exec tsc --noEmit
pnpm lint
pnpm build
```

---

## Quick start

Press **Open editor**, wait until the console says `ready`, and run:

```python
import robot_sim
import robot3d

mc = robot_sim.create_robot()

print(mc.get_angles())

# Move by J1..J6 angles, in degrees.
mc.send_angles([45, -20, 30, -40, 50, -60], 60)
robot3d.pause(1)

# Move by coordinates: mm and degrees, as in pymycobot.
target = robot_sim.forward_kinematics([0, -90, 0, 0, 0, 0])
print("target coords:", [round(v, 2) for v in target])

mc.send_coords(target, 50, 1)
print("resulting angles:", [round(v, 2) for v in mc.get_angles()])
print("actual coords:", [round(v, 2) for v in mc.get_coords()])
```

Expected result for that pose:

```text
resulting angles: [0.0, -90.0, 0.0, 0.0, 0.0, 0.0]
actual coords:    [279.58, -63.62, 92.96, -180.0, 0.0, -90.0]
```

`robot_sim.verify_kinematics()` checks that round trip and returns `0.0`.

### Interactive input

```python
name = input("What is your name? ")
print(f"Hello, {name}. The arm is still waiting...")
```

Type the answer in the console itself and send it with **Send ↵**.

### Camera and animation

```python
import robot3d

robot3d.camera("axes")      # also "free", "surface", or "cm"
robot3d.move_joint(2, -90, 45)
robot3d.pause(0.8)
robot3d.home(60)
robot3d.stop()
```

Close the editor to see the model full screen. The HUD shows the last command and provides a **Cancel** button.

---

## Python API

| Module | Function | Description |
| --- | --- | --- |
| `robot_sim` | `create_robot(port="/dev/ttyUSB0")` | Creates a `MyCobot280` on the simulated serial port. |
| `robot_sim` | `forward_kinematics(angles)` | Returns `[x, y, z, rx, ry, rz]` in mm and degrees. |
| `robot_sim` | `inverse_kinematics(coords, seed=None)` | Solves J1…J6 for a given target. |
| `robot_sim` | `verify_kinematics()` | Round-trip test for `[0, -90, 0, 0, 0, 0]`. |
| `mc` | `get_angles()`, `get_coords()` | Actual state of the simulated arm. |
| `mc` | `send_angle()`, `send_angles()` | Moves joints and animates the viewer. |
| `mc` | `send_coords()` | Solves URDF inverse kinematics and animates the viewer. |
| `robot3d` | `move_angles()`, `move_joint()`, `home()` | Direct control of the 3D model. |
| `robot3d` | `pause()`, `camera()`, `stop()`, `reset()` | Sequencing, view, and cancellation. |

---

## Kinematics: the URDF as the source of truth

The simulator uses the fixed origins and rotations from the official URDF to compute the flange pose:

| Axis | Translation in parent (mm) | Fixed RPY (rad) |
| --- | --- | --- |
| J1 | `(0, 0, 139.56)` | `(0, 0, 0)` |
| J2 | `(0, 0, -1)` | `(0, π/2, -π/2)` |
| J3 | `(-110.4, 0, 0)` | `(0, 0, 0)` |
| J4 | `(-96, 0, 64.62)` | `(0, 0, -π/2)` |
| J5 | `(0, -73.18, -1)` | `(π/2, -π/2, 0)` |
| J6 | `(0, 45.6, 0)` | `(-π/2, 0, 0)` |

Conventions:

- Python and `pymycobot`: **millimeters** and degrees.
- three.js viewer: **centimeters**, with axes `(X, Y, Z) → (Z, X, Y)`.
- Orientation: `rx, ry, rz` = roll, pitch, yaw with local `ZYX` Euler angles, i.e. `R = Rz(rz)·Ry(ry)·Rx(rx)`.
- IK is Levenberg-Marquardt with multiple seeds. `send_coords()` uses the current angles as the first seed to keep the closest branch.
- `get_coords()` always recomputes the position from the angles, so it never reports a coordinate the arm did not reach.

---

## Architecture

```mermaid
flowchart LR
    A["Python editor<br/>main.py + modules"] --> B["Pyodide<br/>pymycobot 3.9.0"]
    B -->|send_angles / send_coords| C["FakeSerial"]
    C --> D["URDF FK / IK<br/>mm"]
    D -->|J1…J6| E["BroadcastChannel<br/>ironeye-robot3d"]
    E --> F["three.js viewer<br/>cm"]
    B -->|print / input| G["Kitty console"]
    A -->|localStorage| H["Persistence"]
```

The editor writes each module to the Pyodide filesystem before running `main.py`. Simulator movements travel to the viewer over `BroadcastChannel`, so the editor and the model can live on the same page without coupling React to Python.

---

## Project structure

```text
app/
├─ layout.tsx                   # root layout: fonts, globals.css, and metadata
├─ globals.css                  # Tailwind theme and color variables (shell, surface, ink)
├─ page.tsx                     # landing page: presentation and viewer access
├─ favicon.ico
├─ model3d/
│  └─ page.tsx                  # Python editor + 3D viewer (PythonProvider + Codeblock)
└─ components/
   ├─ Codeblock.tsx             # editor, tabs, console, input, and cancellation
   ├─ robotSimCode.ts           # preloaded code: robot_sim.py, robot3d.py, main.py
   ├─ Robot3DStage.tsx          # BroadcastChannel bridge + camera HUD
   ├─ RobotArmViewer.tsx        # three.js scene and joint animation
   ├─ robot-assembly.ts         # URDF hierarchy, GLB meshes, Z-up → Y-up frames
   ├─ MovementSequencePanel.tsx # movement sequence panel
   └─ ServiceWorkerRegistry.tsx # react-py service worker registration

public/
├─ models/                      # robot GLB/DAE meshes and textures
└─ react-py-sw.js               # Pyodide service worker (copied from react-py)

docs/banner.svg                 # README banner
```

---

## Scripts

| Command | Action |
| --- | --- |
| `pnpm dev` | Development server with Turbopack. |
| `pnpm build` | Production build. |
| `pnpm start` | Serves the production build. |
| `pnpm lint` | ESLint. |

> Note: `public/react-py-sw.js` has 4 pre-existing ESLint warnings; they are not errors and do not affect the build.

---

## Limitations

- It is an **educational simulation**: it does not connect to real hardware.
- The real Atom firmware does not perform IK; here IK is implemented only in the browser.
- Iterative IK may choose another valid solution for arbitrary targets and can take a few seconds in Pyodide.
- Cancelling execution restarts the interpreter: in-memory Python state is lost.
- The `main.py`, `robot_sim.py`, and `robot3d.py` tabs are reserved to keep the simulator working.

---

## Credits

- [Official MyCobot 280 Pi URDF and meshes](https://github.com/elephantrobotics/mycobot_ros/tree/noetic/mycobot_description) — Elephant Robotics (BSD-2-Clause).
- [`pymycobot`](https://github.com/elephantrobotics/pymycobot) — Python API used by the simulator.
- [`react-py`](https://github.com/CodeTerminal-Dev/react-py) and [Pyodide](https://pyodide.org/) — Python in the browser.
- [React Three Fiber](https://r3f.docs.pmnd.rs/) and [drei](https://drei.docs.pmnd.rs/) — 3D viewer.

See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for the full license
texts and copyright notices of the bundled third-party components.

---

## License

IronEye's own source code and original artwork are released under the
[MIT License](LICENSE).

Bundled third-party components keep their own licenses:

- Elephant Robotics meshes, textures, and URDF: **BSD-2-Clause**.
- Python and JavaScript dependencies: MIT, BSD-3-Clause, or MPL-2.0, as listed
  in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

If you redistribute or deploy IronEye, keep the `LICENSE` and
`THIRD_PARTY_NOTICES.md` files with it.

---

<p align="center">
  <em>IronEye is under active development. Ideas, bugs, and pull requests are welcome.</em>
</p>
