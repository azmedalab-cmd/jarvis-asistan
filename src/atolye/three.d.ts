/** Three.js'in Atölye'de kullanılan bölümü. Paketin kendisi tip taşımaz; ayrı tip paketi kurulmadı. */
declare module "three" {
  export class Vector3 {
    constructor(x?: number, y?: number, z?: number);
    x: number; y: number; z: number;
    set(x: number, y: number, z: number): this;
    copy(v: Vector3): this;
    clone(): Vector3;
    add(v: Vector3): this;
    sub(v: Vector3): this;
    addScaledVector(v: Vector3, s: number): this;
    multiplyScalar(s: number): this;
    applyMatrix4(m: Matrix4): this;
    applyMatrix3(m: Matrix3): this;
    applyQuaternion(q: Quaternion): this;
    project(camera: Camera): this;
    lerp(v: Vector3, k: number): this;
    normalize(): this;
    length(): number;
    lengthSq(): number;
    distanceTo(v: Vector3): number;
    distanceToSquared(v: Vector3): number;
    toArray(): [number, number, number];
  }
  export class Vector2 { constructor(x?: number, y?: number); x: number; y: number }
  export class Quaternion {
    constructor(x?: number, y?: number, z?: number, w?: number);
    x: number; y: number; z: number; w: number;
    copy(q: Quaternion): this;
    clone(): Quaternion;
    invert(): this;
    normalize(): this;
    premultiply(q: Quaternion): this;
    slerp(q: Quaternion, k: number): this;
    angleTo(q: Quaternion): number;
    setFromAxisAngle(axis: Vector3, angle: number): this;
    identity(): this;
  }
  export class Matrix3 { getNormalMatrix(m: Matrix4): this }
  export class Matrix4 {
    copy(m: Matrix4): this;
    clone(): Matrix4;
    invert(): this;
    determinant(): number;
    makeRotationX(a: number): this;
    makeRotationY(a: number): this;
    makeRotationZ(a: number): this;
    makeTranslation(x: number, y: number, z: number): this;
    multiply(m: Matrix4): this;
  }
  export class Box3 {
    min: Vector3; max: Vector3;
    constructor(min?: Vector3, max?: Vector3);
    expandByPoint(p: Vector3): this;
    expandByScalar(s: number): this;
    getCenter(t: Vector3): Vector3;
    getSize(t: Vector3): Vector3;
    isEmpty(): boolean;
  }
  export class Ray {
    origin: Vector3; direction: Vector3;
    copy(r: Ray): this;
    applyMatrix4(m: Matrix4): this;
    intersectBox(b: Box3, t: Vector3): Vector3 | null;
  }
  export class Raycaster { ray: Ray; setFromCamera(p: Vector2, camera: Camera): void }
  export class BufferAttribute {
    constructor(array: ArrayLike<number>, itemSize: number);
    array: any; count: number;
    getX(i: number): number;
    getY(i: number): number;
    getZ(i: number): number;
  }
  export class BufferGeometry {
    index: BufferAttribute | null;
    attributes: Record<string, BufferAttribute>;
    boundingBox: Box3 | null;
    setAttribute(name: string, a: BufferAttribute): this;
    getAttribute(name: string): BufferAttribute;
    deleteAttribute(name: string): this;
    setIndex(a: BufferAttribute | number[] | null): this;
    applyMatrix4(m: Matrix4): this;
    computeVertexNormals(): void;
    computeBoundingBox(): void;
    computeBoundingSphere(): void;
    toNonIndexed(): BufferGeometry;
    dispose(): void;
  }
  export class BoxGeometry extends BufferGeometry { constructor(w: number, h: number, d: number) }
  export class CylinderGeometry extends BufferGeometry { constructor(top: number, bottom: number, height: number, segments?: number, rows?: number, open?: boolean, from?: number, length?: number) }
  export class Path { absarc(x: number, y: number, r: number, from: number, to: number, clockwise?: boolean): this }
  export class Shape extends Path {
    holes: Path[];
    moveTo(x: number, y: number): this;
    lineTo(x: number, y: number): this;
  }
  export class ExtrudeGeometry extends BufferGeometry { constructor(s: Shape, o: { depth: number; bevelEnabled?: boolean; bevelSize?: number; bevelThickness?: number; bevelSegments?: number; curveSegments?: number }) }
  export class TorusGeometry extends BufferGeometry { constructor(radius: number, tube: number, radial?: number, tubular?: number, arc?: number) }
  export class EdgesGeometry extends BufferGeometry { constructor(g: BufferGeometry, angle?: number) }
  export class Object3D {
    name: string; visible: boolean; renderOrder: number; frustumCulled: boolean; matrixAutoUpdate: boolean;
    children: Object3D[]; position: Vector3; quaternion: Quaternion; scale: Vector3; matrixWorld: Matrix4;
    add(...o: Object3D[]): this;
    remove(...o: Object3D[]): this;
    traverse(fn: (o: any) => void): void;
    updateMatrixWorld(force?: boolean): void;
  }
  export class Group extends Object3D {}
  export class Scene extends Object3D {}
  export class Material { dispose(): void }
  export interface Uniform<T> { value: T }
  export class ShaderMaterial extends Material {
    constructor(p: { uniforms: Record<string, Uniform<any>>; vertexShader: string; fragmentShader: string; transparent?: boolean; depthTest?: boolean; depthWrite?: boolean; side?: number; blending?: number; premultipliedAlpha?: boolean });
    uniforms: Record<string, Uniform<any>>;
  }
  export class Mesh extends Object3D { constructor(g: BufferGeometry, m: Material); geometry: BufferGeometry; material: Material }
  export class LineSegments extends Object3D { constructor(g: BufferGeometry, m: Material); geometry: BufferGeometry }
  export class Camera extends Object3D {}
  export class PerspectiveCamera extends Camera { constructor(fov: number, aspect: number, near: number, far: number); aspect: number; updateProjectionMatrix(): void }
  export class WebGLRenderer {
    constructor(p: { canvas: HTMLCanvasElement; alpha?: boolean; antialias?: boolean; powerPreference?: string; stencil?: boolean });
    info: { memory: { geometries: number }; render: { triangles: number; calls: number } };
    setPixelRatio(r: number): void;
    setSize(w: number, h: number, style?: boolean): void;
    setClearColor(c: number, a: number): void;
    render(s: Scene, c: Camera): void;
    dispose(): void;
    forceContextLoss(): void;
    getContext(): WebGL2RenderingContext;
  }
  export const DoubleSide: number;
  export const NormalBlending: number;
}
declare module "three/examples/jsm/loaders/GLTFLoader.js" {
  import type { Group } from "three";
  export class GLTFLoader { parseAsync(data: ArrayBuffer, path: string): Promise<{ scene: Group }> }
}
declare module "three/examples/jsm/loaders/OBJLoader.js" {
  import type { Group } from "three";
  export class OBJLoader { parse(text: string): Group }
}
declare module "three/examples/jsm/loaders/STLLoader.js" {
  import type { BufferGeometry } from "three";
  export class STLLoader { parse(data: ArrayBuffer): BufferGeometry }
}
declare module "three/examples/jsm/utils/BufferGeometryUtils.js" {
  import type { BufferGeometry } from "three";
  export function mergeGeometries(g: BufferGeometry[]): BufferGeometry;
}
declare module "three/examples/jsm/libs/meshopt_simplifier.module.js" {
  export const MeshoptSimplifier: {
    ready: Promise<void>;
    simplify(index: Uint32Array, positions: Float32Array, stride: number, target: number, error: number, flags?: string[]): [Uint32Array, number];
    simplifySloppy(index: Uint32Array, positions: Float32Array, stride: number, lock: Uint8Array | null, target: number, error: number): [Uint32Array, number];
    compactMesh(index: Uint32Array): [Uint32Array, number];
  };
}
