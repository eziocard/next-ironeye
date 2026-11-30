# Modelo 3D myCobot 280 Pi

Carpeta con todo lo necesario del modelo 3D y su vista web. El original del proyecto
no se ha tocado: aquí hay copias.

## Contenido

- `app/model3d/page.tsx` — vista web del visor con cámara libre/superficie y panel
  de secuencias. Es una copia adaptada: se quitaron la pestaña de código Python,
  el editor de transformaciones y el selector de modos.
- `components/RobotArmViewer.tsx` — visor three.js / React Three Fiber, límites de
  ejes, animación y modos de cámara.
- `components/robot-assembly.ts` — jerarquía URDF, carga de mallas GLB y
  normalización de marcos Z-up → Y-up.
- `components/MovementSequencePanel.tsx` — formulario de pasos, velocidades y
  pausas (sin el botón de exportar a Python).
- `public/models/` — mallas `.glb`, fuentes `.dae` y texturas `.png`.

## No incluido

- Editor Python, API de consola y servicio Python (`PythonEditor.tsx`,
  `lib/python-*`, `app/api/console/`, `python/`).
- Editor de transformaciones (`TransformEditor.tsx`) y landing/login.
- Fuentes ROS/Gazebo (`mycobot_ros/`).

Las importaciones siguen usando el alias `@/...` del proyecto original, por lo que
esta carpeta es una reorganización de archivos, no una aplicación independiente.
