'use client';

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { ReactElement, ReactNode, Ref } from 'react';
import { Box3, MathUtils, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import type { Group } from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Html, Line, OrbitControls } from '@react-three/drei';
import {
  buildRobot,
  GRIPPER_MESHES,
  LINKS,
  loadMesh,
  type GripperOrientation,
  type GripperRotation,
  type GripperType,
} from '@/components/robot-assembly';

export type JointName = 'joint1' | 'joint2' | 'joint3' | 'joint4' | 'joint5' | 'joint6';

/** Target angles in degrees. Accepts an object per joint or an array [J1…J6]. */
export type JointAxes = Partial<Record<JointName, number>> | number[];

/** `speed` is expressed in degrees per second. The promise resolves when the target is reached. */
export type MoveJoints = (axes: JointAxes, speed: number) => Promise<void>;

export type MoveJointsListener = (axes: JointAxes, speed: number) => void;

/**
 * `free` orbits without restrictions; `surface` adds a floor and a height limit;
 * `axes` also shows the robot axes and a ruler in centimeters.
 */
export type CameraMode = 'free' | 'surface' | 'axes';

export type RobotArmViewerHandle = {
  moveJoints: MoveJoints;
  stop: () => void;
};

type AnimatorController = {
  setTargets: MoveJoints;
  stop: () => void;
};

export type RobotArmViewerProps = {
  /** Notifies every movement request; useful for syncing external controls. */
  onMoveJoints?: MoveJointsListener;
  /** Camera mode. Defaults to free. */
  cameraMode?: CameraMode;
  /** Attachment mounted on the flange. */
  gripper?: GripperType;
  /** Gripper rotation on the flange, in degrees. */
  gripperRotation?: GripperRotation;
  /** Gripper orientation relative to the flange. */
  gripperOrientation?: GripperOrientation;
  /** Gripper opening 0..100. 0=closed, 100=open. */
  gripperValue?: number;
  /** Gripper speed 1..100, as in pymycobot. */
  gripperSpeed?: number;
  /** In React 19, `ref` is received as another prop. */
  ref?: Ref<RobotArmViewerHandle>;
};

export const JOINT_NAMES: JointName[] = ['joint1', 'joint2', 'joint3', 'joint4', 'joint5', 'joint6'];

/**
 * In the URDF, `joint1` is the fixed motor housing that rests on `g_base`
 * (joint `g_base_to_joint1`, type `fixed`). The first real rotating axis is
 * `joint2`. This map translates user names J1…J6 to the URDF groups that
 * actually rotate.
 */
const URDF_JOINT_GROUPS: Record<JointName, string> = {
  joint1: 'joint2',
  joint2: 'joint3',
  joint3: 'joint4',
  joint4: 'joint5',
  joint5: 'joint6',
  joint6: 'joint6_flange',
};

/** `MyCobot280` limits in pymycobot 3.9.0, in degrees. */
export const JOINT_LIMITS: Record<JointName, readonly [number, number]> = {
  joint1: [-168, 168],
  joint2: [-135, 135],
  joint3: [-150, 150],
  joint4: [-145, 145],
  joint5: [-165, 165],
  joint6: [-180, 180],
};

const DEFAULT_SPEED = 60;
/** In the URDF, all six axes rotate around local Z. */
const JOINT_AXIS = new Vector3(0, 0, 1);
const EPSILON = 0.001;

const GRIPPER_CONTROLLER_MIN = -0.78;
const GRIPPER_CONTROLLER_MAX = 0.15;

type GripperJointDef = { name: string; multiplier: number };
const GRIPPER_JOINTS: GripperJointDef[] = [
  { name: 'gripper_left3', multiplier: 1 },
  { name: 'gripper_left2', multiplier: 1 },
  { name: 'gripper_left1', multiplier: -1 },
  { name: 'gripper_right3', multiplier: -1 },
  { name: 'gripper_right2', multiplier: -1 },
  { name: 'gripper_right1', multiplier: 1 },
];

/** The scene uses centimeters; the URDF and original GLBs are in meters. */
/** Fallback if the base has not loaded yet to measure its height. */
const FLOOR_FALLBACK_Y = -7;
/** Minimum gap between the camera and the floor in surface mode. */
const CAMERA_CLEARANCE = 2;
/** Point around which the camera orbits, at arm height. */
const CAMERA_TARGET = new Vector3(0, 20, 0);

type JointNode = { object: Object3D; baseQuaternion: Quaternion };
type JointNodes = Partial<Record<JointName, JointNode>>;
type JointValues = Record<JointName, number>;

type JointAnimatorProps = {
  robot: Group | null;
  gripperValue: number;
  gripperSpeed: number;
  onReady: (controller: AnimatorController | null) => void;
};

const zeroAngles = (): JointValues => ({
  joint1: 0,
  joint2: 0,
  joint3: 0,
  joint4: 0,
  joint5: 0,
  joint6: 0,
});

const normalizeSpeed = (value: number): number => (Number.isFinite(value) && value > 0 ? value : DEFAULT_SPEED);

/**
 * Lives inside Canvas. Keeps movement state and rotates each joint on its
 * local axis without altering the URDF origin or its children.
 */
function JointAnimator({ robot, gripperValue, gripperSpeed, onReady }: JointAnimatorProps): null {
  const jointNodes = useRef<JointNodes>({});
  const gripperNodes = useRef<Partial<Record<string, JointNode>>>({});
  const currentAngles = useRef<JointValues>(zeroAngles());
  const targetAngles = useRef<JointValues>(zeroAngles());
  const speed = useRef<number>(DEFAULT_SPEED);
  const gripperCurrent = useRef(100);
  const gripperTarget = useRef(100);
  const gripperSpeedRef = useRef(50);
  const resolveMovement = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!robot) return;

    const nodes: JointNodes = {};
    for (const name of JOINT_NAMES) {
      const object = robot.getObjectByName(URDF_JOINT_GROUPS[name]);
      if (object) nodes[name] = { object, baseQuaternion: object.quaternion.clone() };
    }

    const gripper: Partial<Record<string, JointNode>> = {};
    for (const joint of GRIPPER_JOINTS) {
      const object = robot.getObjectByName(joint.name);
      if (object) gripper[joint.name] = { object, baseQuaternion: object.quaternion.clone() };
    }

    jointNodes.current = nodes;
    gripperNodes.current = gripper;
    currentAngles.current = zeroAngles();
    targetAngles.current = zeroAngles();
    speed.current = DEFAULT_SPEED;
  }, [robot]);

  const applyAngle = useCallback((name: JointName, angleDeg: number): void => {
    const node = jointNodes.current[name];
    if (!node) return;

    const localRotation = new Quaternion().setFromAxisAngle(JOINT_AXIS, MathUtils.degToRad(angleDeg));
    node.object.quaternion.copy(node.baseQuaternion).multiply(localRotation);
  }, []);

  const stop = useCallback((): void => {
    // Freeze the arm where it is and release the promise of the current movement.
    resolveMovement.current?.();
    resolveMovement.current = null;
    JOINT_NAMES.forEach((name) => {
      targetAngles.current[name] = currentAngles.current[name];
    });
  }, []);

  const setTargets = useCallback<MoveJoints>((axes, value) => {
    // A new command replaces the previous one: its promise is released so
    // sequences do not wait forever.
    resolveMovement.current?.();
    resolveMovement.current = null;

    speed.current = normalizeSpeed(value);

    JOINT_NAMES.forEach((name, index) => {
      const angle = Array.isArray(axes) ? axes[index] : axes?.[name];
      if (typeof angle !== 'number' || !Number.isFinite(angle)) return;
      const [min, max] = JOINT_LIMITS[name];
      targetAngles.current[name] = MathUtils.clamp(angle, min, max);
    });

    return new Promise<void>((resolve) => {
      resolveMovement.current = resolve;
    });
  }, []);

  useEffect(() => {
    if (!robot) return;

    onReady({ setTargets, stop });
    return () => {
      resolveMovement.current?.();
      resolveMovement.current = null;
      onReady(null);
    };
  }, [robot, onReady, setTargets, stop]);

  useEffect(() => {
    gripperTarget.current = MathUtils.clamp(gripperValue, 0, 100);
    gripperSpeedRef.current = MathUtils.clamp(gripperSpeed, 1, 100);
  }, [gripperSpeed, gripperValue]);

  useFrame((_, delta) => {
    const stepLimit = speed.current * delta;
    if (Number.isFinite(stepLimit) && stepLimit > 0) {
      for (const name of JOINT_NAMES) {
        const difference = targetAngles.current[name] - currentAngles.current[name];
        if (Math.abs(difference) < EPSILON) continue;

        const step = MathUtils.clamp(difference, -stepLimit, stepLimit);
        const next = currentAngles.current[name] + step;
        currentAngles.current[name] = next;
        applyAngle(name, next);
      }
    }

    const gripperDelta = gripperTarget.current - gripperCurrent.current;
    if (Math.abs(gripperDelta) > 0.1) {
      const gripperStep = Math.max(10, gripperSpeedRef.current * 1.2) * delta;
      gripperCurrent.current += MathUtils.clamp(gripperDelta, -gripperStep, gripperStep);
    } else {
      gripperCurrent.current = gripperTarget.current;
    }

    const controller =
      GRIPPER_CONTROLLER_MIN +
      (gripperCurrent.current / 100) * (GRIPPER_CONTROLLER_MAX - GRIPPER_CONTROLLER_MIN);
    for (const joint of GRIPPER_JOINTS) {
      const node = gripperNodes.current[joint.name];
      if (!node) continue;
      const localRotation = new Quaternion().setFromAxisAngle(JOINT_AXIS, controller * joint.multiplier);
      node.object.quaternion.copy(node.baseQuaternion).multiply(localRotation);
    }

    const reached = JOINT_NAMES.every(
      (name) => Math.abs(targetAngles.current[name] - currentAngles.current[name]) < EPSILON
    );
    if (reached && resolveMovement.current) {
      const resolve = resolveMovement.current;
      resolveMovement.current = null;
      resolve();
    }
  });

  return null;
}

type Point3 = [number, number, number];

function Segment({
  from,
  to,
  color,
  opacity = 1,
}: {
  from: Point3;
  to: Point3;
  color: string;
  opacity?: number;
}): ReactElement {
  return (
    <Line
      points={[from, to]}
      color={color}
      lineWidth={1.5}
      transparent={opacity < 1}
      opacity={opacity}
    />
  );
}

function AxisLabel({
  position,
  color,
  children,
}: {
  position: Point3;
  color: string;
  children: ReactNode;
}): ReactElement {
  return (
    <Html position={position} center style={{ pointerEvents: 'none' }}>
      <span
        className="rounded bg-shell/85 px-1 py-0.5 font-mono text-[9px] leading-none shadow-sm"
        style={{ color }}
      >
        {children}
      </span>
    </Html>
  );
}

/**
 * Robot axes in centimeters. URDF X is drawn on three.js Z, Y on X, and
 * Z on Y, matching the rotation applied to the model.
 */
function MeasurementOverlay({ floorY }: { floorY: number }): ReactElement {
  const positive = [10, 20, 30, 40, 50];
  const negative = [-20, -10];
  const axisX = '#f87171';
  const axisY = '#4ade80';
  const axisZ = '#60a5fa';

  return (
    <group>
      {/* Axes: red X forward, green Y right, blue Z up. */}
      <Segment from={[0, 0, -25]} to={[0, 0, 60]} color={axisX} />
      <Segment from={[-25, 0, 0]} to={[60, 0, 0]} color={axisY} />
      <Segment from={[0, floorY, 0]} to={[0, 60, 0]} color={axisZ} />
      <AxisLabel position={[0, 1, 62]} color={axisX}>X</AxisLabel>
      <AxisLabel position={[62, 1, 0]} color={axisY}>Y</AxisLabel>
      <AxisLabel position={[2, 62, 0]} color={axisZ}>Z</AxisLabel>

      {positive.map((value) => (
        <group key={`cm-${value}`}>
          <Segment from={[-1.5, 0, value]} to={[1.5, 0, value]} color={axisX} />
          <Segment from={[value, 0, -1.5]} to={[value, 0, 1.5]} color={axisY} />
          <Segment from={[-1.5, value, 0]} to={[1.5, value, 0]} color={axisZ} />
          <AxisLabel position={[0, 1, value]} color={axisX}>{value}</AxisLabel>
          <AxisLabel position={[value, 1, 0]} color={axisY}>{value}</AxisLabel>
          <AxisLabel position={[2, value, 0]} color={axisZ}>{value}</AxisLabel>
        </group>
      ))}

      {negative.map((value) => (
        <group key={`cm-neg-${value}`}>
          <Segment from={[-1.5, 0, value]} to={[1.5, 0, value]} color={axisX} />
          <Segment from={[value, 0, -1.5]} to={[value, 0, 1.5]} color={axisY} />
          <AxisLabel position={[0, 1, value]} color={axisX}>{value}</AxisLabel>
          <AxisLabel position={[value, 1, 0]} color={axisY}>{value}</AxisLabel>
        </group>
      ))}
    </group>
  );
}

type SceneControlsProps = {
  mode: CameraMode;
  floorY: number;
};

/**
 * The camera height is `target.y + distance * cos(polar)`. Computing the
 * polar limit from the current distance lets you approach the base without
 * letting the camera pass through the floor when moving away.
 */
function SceneControls({ mode, floorY }: SceneControlsProps): ReactElement {
  const camera = useThree((state) => state.camera);
  const [maxPolarAngle, setMaxPolarAngle] = useState(Math.PI);

  useFrame(() => {
    let next = Math.PI;
    if (mode === 'surface' || mode === 'axes') {
      const distance = Math.max(camera.position.distanceTo(CAMERA_TARGET), 0.001);
      const cosLimit = (floorY + CAMERA_CLEARANCE - CAMERA_TARGET.y) / distance;
      next = Math.acos(MathUtils.clamp(cosLimit, -1, 1));
    }

    setMaxPolarAngle((current) => (Math.abs(current - next) > 0.001 ? next : current));
  }, -2);

  return (
    <OrbitControls
      makeDefault
      enablePan={false}
      target={[CAMERA_TARGET.x, CAMERA_TARGET.y, CAMERA_TARGET.z]}
      maxPolarAngle={maxPolarAngle}
    />
  );
}

export default function RobotArmViewer({
  onMoveJoints,
  cameraMode = 'free',
  gripper = 'none',
  gripperRotation = 0,
  gripperOrientation = 'vertical',
  gripperValue = 100,
  gripperSpeed = 50,
  ref,
}: RobotArmViewerProps): ReactElement {
  const [models, setModels] = useState<Record<string, Object3D>>({});
  const [error, setError] = useState<string | null>(null);

  const animator = useRef<AnimatorController | null>(null);
  const pendingCommand = useRef<{ axes: JointAxes; speed: number; resolve: () => void } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const names = [
      ...Object.values(LINKS).map((link) => link.mesh),
      ...(gripper === 'adaptive' ? GRIPPER_MESHES : []),
    ];
    const missing = names.filter((name) => models[name] === undefined);

    if (missing.length === 0) {
      return;
    }

    Promise.all(missing.map((name) => loadMesh(name).then((obj) => ({ name, obj }))))
      .then((entries) => {
        if (cancelled) return;
        setModels((current) => {
          const next = { ...current };
          entries.forEach(({ name, obj }) => {
            next[name] = obj;
          });
          return next;
        });
      })
      .catch((err: Error) => {
        if (cancelled) return;
        console.error(err);
        setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [gripper, models]);

  const requiredMeshes = useMemo(
    () => [
      ...Object.values(LINKS).map((link) => link.mesh),
      ...(gripper === 'adaptive' ? GRIPPER_MESHES : []),
    ],
    [gripper],
  );
  const isModelLoading = requiredMeshes.some((name) => models[name] === undefined);

  const robot = useMemo(() => {
    const hasBase = Object.values(LINKS).every((link) => models[link.mesh] !== undefined);
    if (!hasBase) return null;
    if (gripper === 'adaptive' && GRIPPER_MESHES.some((name) => models[name] === undefined)) {
      return null;
    }
    return buildRobot(models, { gripper, gripperRotation, gripperOrientation });
  }, [gripper, gripperOrientation, gripperRotation, models]);

  /**
   * The floor is placed at the lowest point of the base mesh. We measure only
   * the `g_base` visual (not its whole hierarchy) and return it to the robot's
   * Z-up frame; when converted to three.js, that Z coordinate is the real Y height.
   */
  const floorY = useMemo(() => {
    const base = robot?.getObjectByName('g_base');
    const baseVisual = base?.children.find((child) => child.name === '');
    if (!robot || !baseVisual) return FLOOR_FALLBACK_Y;

    robot.updateWorldMatrix(true, true);
    const toRobotSpace = new Matrix4().copy(robot.matrixWorld).invert();
    const box = new Box3().setFromObject(baseVisual).applyMatrix4(toRobotSpace);
    return box.isEmpty() ? FLOOR_FALLBACK_Y : box.min.z;
  }, [robot]);

  const handleAnimatorReady = useCallback((controller: AnimatorController | null): void => {
    animator.current = controller;
    if (!controller) return;

    const pending = pendingCommand.current;
    if (!pending) return;
    pendingCommand.current = null;
    void controller.setTargets(pending.axes, pending.speed).then(pending.resolve);
  }, []);

  const moveJoints = useCallback<MoveJoints>(
    (axes, value) => {
      const safeSpeed = normalizeSpeed(value);
      onMoveJoints?.(axes, safeSpeed);

      if (animator.current) return animator.current.setTargets(axes, safeSpeed);

      return new Promise<void>((resolve) => {
        pendingCommand.current = { axes, speed: safeSpeed, resolve };
      });
    },
    [onMoveJoints]
  );

  const stop = useCallback((): void => {
    pendingCommand.current?.resolve();
    pendingCommand.current = null;
    animator.current?.stop();
  }, []);

  useImperativeHandle(ref, () => ({ moveJoints, stop }), [moveJoints, stop]);

  return (
    <div className="absolute inset-0 bg-shell text-ink">
      {error && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-shell/95 p-6 text-center backdrop-blur-sm">
          <div className="max-w-md">
            <h3 className="mb-2 font-semibold text-danger">Error loading models</h3>
            <p className="text-sm text-ink/70">{error}</p>
          </div>
        </div>
      )}

      <Canvas shadows camera={{ position: [70, 50, 80], fov: 45 }} className="h-full w-full">
        <ambientLight intensity={0.6} />
        <pointLight position={[100, 100, 100]} intensity={1} />
        <pointLight position={[-100, 100, -100]} intensity={0.5} />
        <Environment preset="city" />

        {(cameraMode === 'surface' || cameraMode === 'axes') && (
          <>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, floorY, 0]} receiveShadow>
              <planeGeometry args={[800, 800]} />
              <meshStandardMaterial color="#111a20" roughness={0.95} metalness={0.05} />
            </mesh>
            <gridHelper
              args={cameraMode === 'axes' ? [600, 60, '#3c525c', '#202d35'] : [800, 32, '#3c525c', '#202d35']}
              position={[0, floorY + 0.2, 0]}
            />
          </>
        )}

        {cameraMode === 'axes' && <MeasurementOverlay floorY={floorY} />}

        <JointAnimator
          robot={robot}
          gripperValue={gripperValue}
          gripperSpeed={gripperSpeed}
          onReady={handleAnimatorReady}
        />

        {robot && (
          /*
           * URDF: X forward, Y right, Z up (Z-up).
           * three.js: X right, Y up, Z toward the camera. This rotation
           * maps robot (X,Y,Z) to scene (Z,X,Y), so the MyCobot front
           * faces the camera and Z remains the height.
           */
          <group rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
            <primitive object={robot} dispose={null} />
          </group>
        )}

        <SceneControls mode={cameraMode} floorY={floorY} />
      </Canvas>

      {isModelLoading && !error && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-shell/85 font-mono text-xs tracking-wide text-ink/60 backdrop-blur-sm">
          Assembling myCobot 280 Pi…
        </div>
      )}

      {cameraMode === 'axes' && (
        <div className="absolute bottom-12 left-5 z-10 rounded-[3px] border border-white/10 bg-surface/90 px-3 py-2 font-mono text-[10px] text-ink/70 shadow-lg backdrop-blur-sm">
          <div className="mb-1.5 text-ink/90">MyCobot axes · 1 grid square = 10 cm</div>
          <div className="flex items-center gap-3">
            <span className="text-[#f87171]">X forward</span>
            <span className="text-[#4ade80]">Y right</span>
            <span className="text-[#60a5fa]">Z up</span>
          </div>
        </div>
      )}

      <div className="absolute bottom-5 left-5 z-10 flex items-center gap-2.5 font-mono text-[10px] tracking-wide text-ink/40">
        <span className="h-px w-6 bg-ink/25" aria-hidden="true" />
        myCobot 280 Pi ·{' '}
        {cameraMode === 'surface' ? 'surface camera' : cameraMode === 'axes' ? 'axes and distances in cm' : 'free camera'}
      </div>
    </div>
  );
}
