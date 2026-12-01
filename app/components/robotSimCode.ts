// Código Python precargado en la pestaña robot3d.py del editor.
export const ROBOT_3D_CODE = String.raw`# Puente entre Python y el visor 3D del editor.
import js
from pyodide.ffi import to_js

CHANNEL = "ironeye-robot3d"
_channel = js.BroadcastChannel.new(CHANNEL)


def _send(message):
    _channel.postMessage(to_js(message, dict_converter=js.Object.fromEntries))


def move_angles(angles, speed=60):
    """Mueve J1..J6, en grados, a la velocidad indicada (grados/segundo)."""
    values = [float(angle) for angle in angles]
    if len(values) != 6:
        raise ValueError("move_angles necesita 6 ángulos: J1, J2, J3, J4, J5, J6")
    _send({"type": "move_angles", "angles": values, "speed": float(speed)})
    return values


def move_joint(joint, angle, speed=60):
    """Mueve una sola articulación (joint: 1..6)."""
    number = int(joint)
    if number < 1 or number > 6:
        raise ValueError("joint debe estar entre 1 y 6")
    values = [0.0] * 6
    values[number - 1] = float(angle)
    return move_angles(values, speed)


def home(speed=60):
    """Vuelve a la posición inicial [0, 0, 0, 0, 0, 0]."""
    return move_angles([0.0] * 6, speed)


def pause(seconds):
    """Espera antes de ejecutar la siguiente instrucción del visor."""
    seconds = max(0.0, float(seconds))
    _send({"type": "pause", "seconds": seconds})
    return seconds


def camera(mode):
    """Cambia la vista: "free", "surface" o "axes"."""
    aliases = {
        "free": "free",
        "libre": "free",
        "surface": "surface",
        "superficie": "surface",
        "axes": "axes",
        "ejes": "axes",
        "cm": "axes",
    }
    mode = aliases.get(str(mode).lower())
    if mode is None:
        raise ValueError('camera necesita "free", "surface" o "axes"')
    _send({"type": "camera", "mode": mode})
    return mode


def stop():
    """Detiene la animación y descarta los comandos pendientes."""
    _send({"type": "stop"})
    return True


def gripper_state(state, speed=50):
    """Abre/cierra el gripper adaptativo: 0=cerrar, 1=abrir."""
    state = 1 if int(state) == 1 else 0
    speed = max(1.0, min(100.0, float(speed)))
    _send({"type": "gripper_state", "state": state, "speed": speed})
    return state


def gripper_value(value, speed=50):
    """Mueve el gripper por valor 0..100 (0=cerrado, 100=abierto)."""
    value = max(0, min(100, int(value)))
    speed = max(1.0, min(100.0, float(speed)))
    _send({"type": "gripper_value", "value": value, "speed": speed})
    return value


def reset():
    """Cámara libre y brazo en la posición inicial."""
    camera("free")
    return home(60)
`

// Código Python precargado en la pestaña robot_sim.py del editor.
export const ROBOT_SIM_CODE = String.raw`# Simulador de MyCobot 280 (Raspberry Pi) para Pyodide.
import sys
import types
import math
import struct
import threading

import robot3d

GET_ANGLES = 0x20
SEND_ANGLE = 0x21
SEND_ANGLES = 0x22
GET_COORDS = 0x23
SEND_COORDS = 0x25
SET_GRIPPER_STATE = 0x66
SET_GRIPPER_VALUE = 0x67


class SerialException(Exception):
    pass


def _frame_speed(data, offset):
    """Lee la velocidad de una trama cuando viene; si no, usa 60 °/s."""
    # pymycobot codifica la velocidad como un byte sin signo al final de los datos.
    if len(data) > offset and data[offset] > 0:
        return float(data[offset])
    return 60.0


# El firmware Atom 0.1 solo mueve por ángulos. Aquí resolvemos la cinemática
# inversa en el host para que send_coords anime el mismo modelo que el visor.
# El URDF oficial mycobot_280_pi.urdf es la única fuente de verdad:
# posiciones en mm, marco Z-up y R = Rz(rz)·Ry(ry)·Rx(rx), la misma
# convención que pymycobot (rx=roll, ry=pitch, rz=yaw) y que el visor 3D.
ANGLE_LIMITS = [
    (-168.0, 168.0),
    (-135.0, 135.0),
    (-150.0, 150.0),
    (-145.0, 145.0),
    (-165.0, 165.0),
    (-180.0, 180.0),
]

# (origen mm en el marco del padre, rpy fijo en rad) de J1..J6 del URDF.
URDF_JOINTS = [
    ((0.0, 0.0, 139.56), (0.0, 0.0, 0.0)),
    ((0.0, 0.0, -1.0), (0.0, math.pi / 2, -math.pi / 2)),
    ((-110.4, 0.0, 0.0), (0.0, 0.0, 0.0)),
    ((-96.0, 0.0, 64.62), (0.0, 0.0, -math.pi / 2)),
    ((0.0, -73.18, -1.0), (math.pi / 2, -math.pi / 2, 0.0)),
    ((0.0, 45.6, 0.0), (-math.pi / 2, 0.0, 0.0)),
]


def _clamp(value, low, high):
    return max(low, min(high, value))


def _mat_mul(a, b):
    return [
        [sum(a[i][k] * b[k][j] for k in range(3)) for j in range(3)]
        for i in range(3)
    ]


def _mat_vec(m, v):
    return [sum(m[i][j] * v[j] for j in range(3)) for i in range(3)]


def _rpy_matrix(rx, ry, rz):
    """R = Rz(rz)·Ry(ry)·Rx(rx), igual que three.js con orden 'ZYX'."""
    sr, cr = math.sin(rx), math.cos(rx)
    sp, cp = math.sin(ry), math.cos(ry)
    sy, cy = math.sin(rz), math.cos(rz)
    return [
        [cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr],
        [sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr],
        [-sp, cp * sr, cp * cr],
    ]


def _rot_z(angle):
    c, s = math.cos(angle), math.sin(angle)
    return [[c, -s, 0.0], [s, c, 0.0], [0.0, 0.0, 1.0]]


def _matrix_to_rpy(m):
    """Convierte a roll/pitch/yaw en grados (convención de pymycobot)."""
    ry = math.asin(max(-1.0, min(1.0, -m[2][0])))
    cp = math.cos(ry)
    if abs(cp) > 1e-7:
        rx = math.atan2(m[2][1], m[2][2])
        rz = math.atan2(m[1][0], m[0][0])
    else:
        sign = 1.0 if ry > 0 else -1.0
        rx = math.atan2(sign * m[0][1], m[1][1])
        rz = 0.0
    return [math.degrees(rx), math.degrees(ry), math.degrees(rz)]


def _rotvec_from_matrix(m):
    """Vector ángulo-eje: compara orientaciones sin problemas de Euler."""
    cos_angle = max(-1.0, min(1.0, (m[0][0] + m[1][1] + m[2][2] - 1.0) / 2.0))
    angle = math.acos(cos_angle)
    sin_angle = math.sin(angle)
    if angle < 1e-8:
        return [
            (m[2][1] - m[1][2]) / 2.0,
            (m[0][2] - m[2][0]) / 2.0,
            (m[1][0] - m[0][1]) / 2.0,
        ]
    if abs(sin_angle) < 1e-6:
        return [angle, 0.0, 0.0]
    scale = angle / (2.0 * sin_angle)
    return [
        (m[2][1] - m[1][2]) * scale,
        (m[0][2] - m[2][0]) * scale,
        (m[1][0] - m[0][1]) * scale,
    ]


def forward_pose(angles):
    """Posición del flange en mm y matriz de rotación, según el URDF."""
    rotation = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]]
    position = [0.0, 0.0, 0.0]
    for i, ((ox, oy, oz), (rx, ry, rz)) in enumerate(URDF_JOINTS):
        offset = [ox, oy, oz]
        position = [
            _mat_vec(rotation, offset)[axis] + position[axis] for axis in range(3)
        ]
        rotation = _mat_mul(rotation, _rpy_matrix(rx, ry, rz))
        rotation = _mat_mul(rotation, _rot_z(math.radians(angles[i])))
    return position, rotation


def forward_kinematics(angles):
    """[x, y, z, rx, ry, rz]: mm y grados, igual que mc.get_coords()."""
    position, rotation = forward_pose(angles)
    return position + _matrix_to_rpy(rotation)


def _solve_linear(matrix, vector):
    """Eliminación gaussiana con pivoteo parcial; resuelve 6x6 sin numpy."""
    size = len(vector)
    rows = [list(matrix[i]) + [vector[i]] for i in range(size)]
    for col in range(size):
        pivot = max(range(col, size), key=lambda row: abs(rows[row][col]))
        if abs(rows[pivot][col]) < 1e-12:
            return None
        rows[col], rows[pivot] = rows[pivot], rows[col]
        factor = rows[col][col]
        for j in range(col, size + 1):
            rows[col][j] /= factor
        for row in range(size):
            if row == col or rows[row][col] == 0.0:
                continue
            factor = rows[row][col]
            for j in range(col, size + 1):
                rows[row][j] -= factor * rows[col][j]
    return [rows[i][size] for i in range(size)]


ORIENTATION_WEIGHT = 60.0


def _residual(angles, target_rotation, target_position):
    position, rotation = forward_pose(angles)
    error = [target_position[i] - position[i] for i in range(3)]
    # R_objetivo^T · R_actual: error de orientación en el marco objetivo.
    transpose = [[target_rotation[j][i] for j in range(3)] for i in range(3)]
    rotation_error = _rotvec_from_matrix(_mat_mul(transpose, rotation))
    return error + [-value * ORIENTATION_WEIGHT for value in rotation_error]


def _score(angles, target_rotation, target_position):
    residual = _residual(angles, target_rotation, target_position)
    cost = sum(value * value for value in residual)
    position_error = max(abs(value) for value in residual[:3])
    orientation_error = max(abs(value) for value in residual[3:]) / ORIENTATION_WEIGHT
    return cost, position_error, orientation_error


def _seed_candidates(target_position, target_rotation):
    """Muestreo grueso de J1..J3 por posición y de la muñeca por orientación."""
    coarse = []
    for j1 in (-168, -120, -90, -45, 0, 45, 90, 120, 168):
        for j2 in (-135, -90, -45, 0, 45, 90, 135):
            for j3 in (-150, -90, -45, 0, 45, 90, 150):
                angles = [j1, j2, j3, 0.0, 0.0, 0.0]
                position, _ = forward_pose(angles)
                distance = math.sqrt(
                    sum((target_position[i] - position[i]) ** 2 for i in range(3))
                )
                coarse.append((distance, [j1, j2, j3]))

    coarse.sort(key=lambda item: item[0])
    candidates = []
    for _, first in coarse[:16]:
        for j4 in (-90, 0, 90):
            for j5 in (-90, 0, 90):
                for j6 in (-90, 0, 90):
                    angles = first + [j4, j5, j6]
                    cost, _, _ = _score(angles, target_rotation, target_position)
                    candidates.append((cost, angles))
    candidates.sort(key=lambda item: item[0])
    return [angles for _, angles in candidates[:6]]


def inverse_kinematics(coords, seed=None):
    """Resuelve la misma cadena URDF que forward_kinematics."""
    values = [float(value) for value in coords[:6]]
    if len(values) != 6:
        raise ValueError("coords necesita 6 valores: x, y, z, rx, ry, rz")
    target_position = values[:3]
    target_rotation = _rpy_matrix(
        *[math.radians(value) for value in values[3:6]]
    )

    seeds = []
    if seed is not None:
        seeds.append(list(seed))
    seeds.extend(_seed_candidates(target_position, target_rotation))

    best = None
    best_cost = float("inf")
    for seed_angles in seeds:
        angles = [
            _clamp(float(value), *ANGLE_LIMITS[i])
            for i, value in enumerate(seed_angles)
        ]
        lam = 1.0
        for _ in range(80):
            residual = _residual(angles, target_rotation, target_position)
            cost, position_error, orientation_error = _score(
                angles, target_rotation, target_position
            )
            if cost < best_cost:
                best_cost = cost
                best = list(angles)
            if position_error < 0.5 and orientation_error < math.radians(1.0):
                return angles

            step = 0.1
            jacobian = []
            for joint in range(6):
                trial = list(angles)
                trial[joint] += step
                changed = _residual(trial, target_rotation, target_position)
                jacobian.append(
                    [(changed[row] - residual[row]) / step for row in range(6)]
                )

            normal = [
                [
                    sum(jacobian[k][i] * jacobian[k][j] for k in range(6))
                    + (lam if i == j else 0.0)
                    for j in range(6)
                ]
                for i in range(6)
            ]
            gradient = [
                -sum(jacobian[k][i] * residual[i] for i in range(6))
                for k in range(6)
            ]
            delta = _solve_linear(normal, gradient)
            if delta is None:
                break
            delta = [_clamp(value, -15.0, 15.0) for value in delta]

            factor = 1.0
            for _ in range(8):
                candidate = [
                    _clamp(angles[i] + delta[i] * factor, *ANGLE_LIMITS[i])
                    for i in range(6)
                ]
                next_cost, _, _ = _score(candidate, target_rotation, target_position)
                if next_cost < cost:
                    angles = candidate
                    break
                factor *= 0.5
            else:
                lam *= 10.0
                if lam > 1e6:
                    break
                continue
            lam = max(0.01, lam * 0.7)
    return best


def verify_kinematics():
    """Prueba de ida y vuelta: fk -> ik debe recuperar [0, -90, 0, 0, 0, 0]."""
    angles = [0.0, -90.0, 0.0, 0.0, 0.0, 0.0]
    coords = forward_kinematics(angles)
    solved = inverse_kinematics(coords)
    return max(abs(solved[i] - angles[i]) for i in range(6))


class FakeSerial:
    """Sustituye a pyserial.Serial y responde tramas FE FE LEN CMD ... FA."""

    def __init__(self, port=None, baudrate=115200, timeout=0.1, **kwargs):
        self.port = port
        self.baudrate = baudrate
        self.timeout = timeout
        self.rts = False
        self._open = False
        self._rx = bytearray()
        self._angles = [0.0] * 6
        self._coords = forward_kinematics(self._angles)

    def open(self):
        self._open = True

    def close(self):
        self._open = False

    def isOpen(self):
        return self._open

    @property
    def is_open(self):
        return self._open

    def inWaiting(self):
        return len(self._rx)

    @property
    def in_waiting(self):
        return len(self._rx)

    def reset_input_buffer(self):
        self._rx.clear()

    flushInput = reset_input_buffer

    def write(self, data):
        data = bytes(data)
        cmd = data[3]

        if cmd == GET_ANGLES:
            payload = b"".join(
                struct.pack(">h", int(round(a * 100))) for a in self._angles
            )
        elif cmd == GET_COORDS:
            # x, y, z en décimas de mm; rx, ry, rz en centésimas de grado.
            payload = b"".join(
                struct.pack(">h", int(round(value * 10))) for value in self._coords[:3]
            ) + b"".join(
                struct.pack(">h", int(round(value * 100))) for value in self._coords[3:]
            )
        elif cmd == SEND_ANGLES:
            self._angles[:] = [
                value / 100.0
                for value in struct.unpack(">6h", data[4:16])
            ]
            self._coords[:] = forward_kinematics(self._angles)
            robot3d.move_angles(self._angles, _frame_speed(data, 16))
            payload = struct.pack(">h", 1)
        elif cmd == SEND_ANGLE:
            joint = data[4] - 1
            value = struct.unpack(">h", data[5:7])[0] / 100.0
            if 0 <= joint < 6:
                self._angles[joint] = value
            self._coords[:] = forward_kinematics(self._angles)
            robot3d.move_angles(self._angles, _frame_speed(data, 7))
            payload = struct.pack(">h", 1)
        elif cmd == SEND_COORDS:
            # Trama: FE FE LEN 25 [x y z rx ry rz] [speed] [mode] FA.
            mm = [value / 10.0 for value in struct.unpack(">3h", data[4:10])]
            grados = [value / 100.0 for value in struct.unpack(">3h", data[10:16])]
            coords = mm + grados
            speed = _frame_speed(data, 16)
            # La semilla actual mantiene la rama de IK más cercana al brazo.
            self._angles[:] = inverse_kinematics(coords, seed=self._angles)
            self._coords[:] = forward_kinematics(self._angles)
            robot3d.move_angles(self._angles, speed)
            payload = struct.pack(">h", 1)
        elif cmd == SET_GRIPPER_STATE:
            state = int(data[4]) if len(data) > 4 else 0
            speed = int(data[5]) if len(data) > 5 else 50
            robot3d.gripper_state(state, speed)
            payload = struct.pack(">h", 1)
        elif cmd == SET_GRIPPER_VALUE:
            value = int(data[4]) if len(data) > 4 else 0
            speed = int(data[5]) if len(data) > 5 else 50
            robot3d.gripper_value(value, speed)
            payload = struct.pack(">h", 1)
        else:
            payload = struct.pack(">h", 1)

        self._rx += bytes((0xFE, 0xFE, len(payload) + 2, cmd)) + payload + b"\xFA"
        return len(data)

    def read(self, size=1):
        size = max(0, int(size))
        out = bytes(self._rx[:size])
        del self._rx[:size]
        return out


# --- Módulo serial falso, ANTES de importar pymycobot ---
serial = types.ModuleType("serial")
serial.Serial = FakeSerial
serial.SerialException = SerialException
serial.serialutil = types.ModuleType("serial.serialutil")
serial.serialutil.SerialException = SerialException
sys.modules["serial"] = serial
sys.modules["serial.serialutil"] = serial.serialutil

# pymycobot/utils.py importa serial.tools.list_ports.comports.
serial.tools = types.ModuleType("serial.tools")
list_ports = types.ModuleType("serial.tools.list_ports")
list_ports.comports = lambda: []
serial.tools.list_ports = list_ports
sys.modules["serial.tools"] = serial.tools
sys.modules["serial.tools.list_ports"] = list_ports

# pymycobot/elephantrobot.py usa multiprocessing.Lock; en Pyodide no existe.
mp = types.ModuleType("multiprocessing")
mp.Lock = threading.Lock
mp.RLock = threading.RLock
mp.Event = threading.Event
sys.modules["multiprocessing"] = mp

sys.modules.setdefault("cv2", types.ModuleType("cv2"))

from pymycobot import MyCobot280


def create_robot(port="/dev/ttyUSB0"):
    """Devuelve un MyCobot280 conectado al puerto serie simulado."""
    return MyCobot280(port, baudrate=115200, timeout=0.1)
`

export const ROBOT_SIM_MAIN_CODE = String.raw`import robot_sim
import robot3d

mc = robot_sim.create_robot()
print(mc.get_angles())

# Cada movimiento del MyCobot también anima el modelo 3D.
mc.send_angles([45, -20, 30, -40, 50, -60], 60)
robot3d.pause(1)
mc.send_angles([0, 0, 0, 0, 0, 0], 60)
`
