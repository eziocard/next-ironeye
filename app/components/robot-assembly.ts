import { Box3, DoubleSide, Group, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type Origin = { position: [number, number, number]; rotation: [number, number, number] };

export type LinkDef = {
  mesh: string;
  visual: Origin;
  children: Array<{ name: string; joint: Origin }>;
};

export type GripperType = 'none' | 'adaptive';

export type GripperRotation = 0 | 45 | 90 | 135 | 180 | 225 | 270 | 315;

export type GripperOrientation = 'vertical' | 'horizontal';

export const GRIPPER_ROTATION_OPTIONS: GripperRotation[] = [0, 45, 90, 135, 180, 225, 270, 315];

export const GRIPPER_ORIENTATION_OPTIONS: GripperOrientation[] = ['vertical', 'horizontal'];

/**
 * Transformaciones del URDF oficial `mycobot_280_pi.urdf`, en el marco Z-up de ROS.
 * El URDF está en metros; la escena usa centímetros.
 * URDF: R = Rz(yaw)·Ry(pitch)·Rx(roll) → orden 'ZYX' en three.js.
 */
const toCm = (meters: number) => meters * 100;

export const LINKS: Record<string, LinkDef> = {
  g_base: {
    mesh: 'G_base',
    visual: { position: [0, 0, toCm(-0.03)], rotation: [0, 0, 1.5708] },
    children: [{ name: 'joint1', joint: { position: [0, 0, 0], rotation: [0, 0, 0] } }],
  },
  joint1: {
    mesh: 'joint1_pi',
    visual: { position: [0, 0, 0], rotation: [0, 0, 0] },
    children: [{ name: 'joint2', joint: { position: [0, 0, toCm(0.13956)], rotation: [0, 0, 0] } }],
  },
  joint2: {
    mesh: 'joint2',
    visual: { position: [0, 0, toCm(-0.06096)], rotation: [0, 0, -1.5708] },
    children: [{ name: 'joint3', joint: { position: [0, 0, toCm(-0.001)], rotation: [0, 1.5708, -1.5708] } }],
  },
  joint3: {
    mesh: 'joint3',
    visual: { position: [0, 0, toCm(0.03256)], rotation: [0, -1.5708, 0] },
    children: [{ name: 'joint4', joint: { position: [toCm(-0.1104), 0, 0], rotation: [0, 0, 0] } }],
  },
  joint4: {
    mesh: 'joint4',
    visual: { position: [0, 0, toCm(0.03056)], rotation: [0, -1.5708, 0] },
    children: [{ name: 'joint5', joint: { position: [toCm(-0.096), 0, toCm(0.06462)], rotation: [0, 0, -1.5708] } }],
  },
  joint5: {
    mesh: 'joint5',
    visual: { position: [0, toCm(-0.001), toCm(-0.0345)], rotation: [0, -1.5708, 1.5708] },
    children: [{ name: 'joint6', joint: { position: [0, toCm(-0.07318), toCm(-0.001)], rotation: [1.5708, -1.5708, 0] } }],
  },
  joint6: {
    mesh: 'joint6',
    visual: { position: [0, 0, toCm(-0.038)], rotation: [0, 0, 0] },
    children: [{ name: 'joint6_flange', joint: { position: [0, toCm(0.0456), 0], rotation: [-1.5708, 0, 0] } }],
  },
  joint6_flange: {
    mesh: 'joint7',
    visual: { position: [0, 0, toCm(-0.012)], rotation: [0, 0, 0] },
    children: [],
  },
};

/**
 * Gripper adaptativo de Elephant Robotics para MyCobot 280.
 * Basado en `mycobot_280m5_with_gripper_parallel.urdf` de mycobot_ros.
 * El montaje se fija a `joint6_flange` con el offset del URDF oficial.
 */
export const ADAPTIVE_GRIPPER_LINKS: Record<string, LinkDef> = {
  gripper_base: {
    mesh: 'gripper_base.dae',
    visual: { position: [0, 0, toCm(-0.012)], rotation: [0, 0, 0] },
    children: [
      { name: 'gripper_left3', joint: { position: [toCm(-0.012), toCm(0.005), 0], rotation: [0, 0, 0] } },
      { name: 'gripper_left2', joint: { position: [toCm(-0.005), toCm(0.027), 0], rotation: [0, 0, 0] } },
      { name: 'gripper_right3', joint: { position: [toCm(0.012), toCm(0.005), 0], rotation: [0, 0, 0] } },
      { name: 'gripper_right2', joint: { position: [toCm(0.005), toCm(0.027), 0], rotation: [0, 0, 0] } },
    ],
  },
  gripper_left3: {
    mesh: 'gripper_left3.dae',
    visual: { position: [toCm(0.012), toCm(0.0025), toCm(-0.012)], rotation: [0, 0, 0] },
    children: [{ name: 'gripper_left1', joint: { position: [toCm(-0.027), toCm(0.016), 0], rotation: [0, 0, 0] } }],
  },
  gripper_left2: {
    mesh: 'gripper_left2.dae',
    visual: { position: [toCm(0.005), toCm(-0.0195), toCm(-0.012)], rotation: [0, 0, 0] },
    children: [],
  },
  gripper_left1: {
    mesh: 'gripper_left1.dae',
    visual: { position: [toCm(0.039), toCm(-0.0133), toCm(-0.012)], rotation: [0, 0, 0] },
    children: [],
  },
  gripper_right3: {
    mesh: 'gripper_right3.dae',
    visual: { position: [toCm(-0.012), toCm(0.0025), toCm(-0.012)], rotation: [0, 0, 0] },
    children: [{ name: 'gripper_right1', joint: { position: [toCm(0.027), toCm(0.016), 0], rotation: [0, 0, 0] } }],
  },
  gripper_right2: {
    mesh: 'gripper_right2.dae',
    visual: { position: [toCm(-0.005), toCm(-0.0195), toCm(-0.012)], rotation: [0, 0, 0] },
    children: [],
  },
  gripper_right1: {
    mesh: 'gripper_right1.dae',
    visual: { position: [toCm(-0.039), toCm(-0.0133), toCm(-0.012)], rotation: [0, 0, 0] },
    children: [],
  },
};

export const GRIPPER_MOUNT_ORIGIN: Origin = {
  // Montado directamente sobre la cara de joint7/joint6_flange.
  position: [0, 0, 0],
  rotation: [1.579, 0, 0],
};

export const getGripperMountOrigin = (
  rotation: GripperRotation = 0,
  orientation: GripperOrientation = 'vertical',
): Origin => {
  const base = GRIPPER_MOUNT_ORIGIN.rotation;
  const rotationRad = (rotation * Math.PI) / 180;

  if (orientation === 'horizontal') {
    return {
      position: [0, 1, 2],
      rotation: [base[0] + Math.PI / 2, base[1] + rotationRad, base[2]],
    };
  }

  // Montaje vertical: el gripper queda orientado sobre el eje Z de la brida.
  return {
    position: GRIPPER_MOUNT_ORIGIN.position,
    rotation: [base[0], base[1], base[2] + rotationRad],
  };
};

/** 'GLB_IS_Y_UP' se conserva por claridad: los GLB incluyen Rx(-90°) en su nodo raíz. */
export const GLB_IS_Y_UP = true;

const BODY_MATERIAL = new MeshStandardMaterial({
  color: '#e8ecf1',
  metalness: 0.15,
  roughness: 0.55,
  side: DoubleSide,
});

export function applyOrigin(target: Object3D, origin: Origin): void {
  target.position.set(...origin.position);
  target.rotation.set(origin.rotation[0], origin.rotation[1], origin.rotation[2], 'ZYX');
  target.updateMatrixWorld();
}

/**
 * Deja cada GLB en centímetros y en el marco Z-up que espera el URDF.
 * Los GLB se exportaron desde DAE (Z-up) con una rotación Rx(-90°) en el nodo
 * raíz para cumplir con glTF (Y-up). Sin deshacerla, las origin del URDF se
 * aplican sobre un marco girado 90° y los eslabones quedan desfasados.
 * Los archivos actuales traen las longitudes en metros; el fallback cubre GLB
 * exportados todavía en milímetros.
 */
export function normalizeMesh(raw: Object3D, options?: { yUp?: boolean }): Object3D {
  const holder = new Group();
  const inner = new Group();
  inner.add(raw);
  const yUp = options?.yUp ?? GLB_IS_Y_UP;
  if (yUp) inner.rotation.x = Math.PI / 2;
  holder.add(inner);

  const size = new Box3().setFromObject(raw).getSize(new Vector3());
  inner.scale.setScalar(Math.max(size.x, size.y, size.z) > 5 ? 0.1 : 100);

  holder.traverse((o) => {
    if ((o as Mesh).isMesh) (o as Mesh).material = BODY_MATERIAL;
  });

  holder.updateMatrixWorld(true);
  return holder;
}

export function loadMesh(name: string): Promise<Object3D> {
  const isDae = name.endsWith('.dae');
  const url = `/models/${isDae ? name : `${name}.glb`}`;

  if (isDae) {
    return new Promise((resolve, reject) => {
      new ColladaLoader().load(
        url,
        (collada) => {
          if (!collada?.scene) {
            reject(new Error(`No se pudo cargar ${url}`));
            return;
          }
          resolve(normalizeMesh(collada.scene, { yUp: false }));
        },
        undefined,
        () => reject(new Error(`No se pudo cargar ${url}`))
      );
    });
  }

  return new Promise((resolve, reject) => {
    new GLTFLoader().load(
      url,
      (gltf) => (gltf?.scene ? resolve(normalizeMesh(gltf.scene)) : reject(new Error(`No se pudo cargar ${url}`))),
      undefined,
      () => reject(new Error(`No se pudo cargar ${url}`))
    );
  });
}

function buildLinkTree(
  linkName: string,
  parent: Group,
  jointOffset: Origin,
  links: Record<string, LinkDef>,
  models: Record<string, Object3D>,
): void {
  const link = links[linkName];
  if (!link) return;

  const linkGroup = new Group();
  linkGroup.name = linkName;
  applyOrigin(linkGroup, jointOffset);
  parent.add(linkGroup);

  const model = models[link.mesh];
  if (model) {
    const visual = new Group();
    applyOrigin(visual, link.visual);
    visual.add(model.clone());
    linkGroup.add(visual);
  }

  for (const child of link.children) {
    buildLinkTree(child.name, linkGroup, child.joint, links, models);
  }
}

/** Jerarquía: root → [joint origin] → linkGroup → [visual origin] → mesh → hijos… */
export function buildRobot(
  models: Record<string, Object3D>,
  options?: {
    gripper?: GripperType;
    gripperRotation?: GripperRotation;
    gripperOrientation?: GripperOrientation;
  },
): Group {
  const root = new Group();
  buildLinkTree('g_base', root, { position: [0, 0, 0], rotation: [0, 0, 0] }, LINKS, models);

  if (options?.gripper === 'adaptive') {
    const flange = root.getObjectByName('joint6_flange');
    if (flange) {
      buildLinkTree(
        'gripper_base',
        flange as Group,
        getGripperMountOrigin(options.gripperRotation, options.gripperOrientation),
        ADAPTIVE_GRIPPER_LINKS,
        models,
      );
    }
  }

  root.updateMatrixWorld(true);
  return root;
}

export const GRIPPER_MESHES = Object.values(ADAPTIVE_GRIPPER_LINKS).map((link) => link.mesh);
