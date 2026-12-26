import {
  BufferAttribute,
  BufferGeometry,
  ClampToEdgeWrapping,
  CustomBlending,
  DataTexture,
  DepthTexture,
  DoubleSide,
  DynamicDrawUsage,
  FloatType,
  GLSL3,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  Mesh,
  NearestFilter,
  NoBlending,
  type Object3D,
  OneFactor,
  OrthographicCamera,
  Points,
  RawShaderMaterial,
  RGBAFormat,
  Scene,
  type TextureDataType,
  UnsignedByteType,
  UnsignedIntType,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { makeGlyphs, makePage } from './glyphs';
import { SPOTS, type Overlay } from './overlay';
import * as glsl from './shaders';
import { TEXTURE_WIDTH, type ShapeData } from './shapes/cloud';
import type { CloudName, Draw, Frame, Pose, View } from './types';

/** Focal length in design pixels, and the distance at which one unit is 150 design pixels. */
export const FOCAL = 1500;
export const DISTANCE = 10;
/** The galaxy of the design: 100,000 particles, counted in cells of 6 x 9 px, 760 px wide. */
const DESIGN_CROWD = (100000 * 6 * 9) / 760 ** 2;
/** The small picture is as fine as the particles on Earth: about one of them per spot. */
const EARTH = 405;
/** Surface of each shape, compared with a ball of the same scale. Smaller means that its particles sit closer together. */
const SURFACE: Partial<Record<CloudName, number>> = { face: 0.3, satellite: 0.5, network: 0.28, shield: 0.35 };

/** Width of a letter: in design pixels, then at least and at most this many css pixels. */
const LETTER = 6.6;
const SMALLEST = 4;
const LARGEST = 11;
/** Light around the letters, and the soft body of the objects behind them. */
const GLOW = 0.1;
const FILL = 0.22;

type Uniforms = Record<string, { value: unknown }>;
type ShapeTextures = { position: DataTexture; normal: DataTexture; color: DataTexture; points: number };

export interface EngineOptions {
  /** Particles in each shape. */
  points: number;
  /** Phones skip the blur pass. */
  glow: boolean;
  stars: number;
  /** The command lines that everything is written with. */
  commands: readonly string[];
}

/** Same turn order as the shader: around y, then x, then z. Returned column by column. */
export const turn = ({ ry, rx, rz }: Pick<Pose, 'ry' | 'rx' | 'rz'>, out: number[] = new Array(9)): number[] => {
  const [a, b, c, d, e, f] = [Math.cos(ry), Math.sin(ry), Math.cos(rx), Math.sin(rx), Math.cos(rz), Math.sin(rz)];
  out[0] = e * a - f * d * b;
  out[1] = f * a + e * d * b;
  out[2] = -c * b;
  out[3] = -f * c;
  out[4] = e * c;
  out[5] = d;
  out[6] = e * b + f * d * a;
  out[7] = f * b - e * d * a;
  out[8] = c * a;
  return out;
};

const material = (vertexShader: string, fragmentShader: string, uniforms: Uniforms, adds = false): RawShaderMaterial =>
  new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader,
    fragmentShader,
    uniforms,
    side: DoubleSide,
    depthTest: false,
    depthWrite: false,
    transparent: adds,
    blending: adds ? CustomBlending : NoBlending,
    ...(adds ? { blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor } : {}),
  });

export class Engine {
  readonly renderer: WebGLRenderer;
  view: View = { width: 1, height: 1, unit: 1, ratio: 1 };
  /** Share of the particles that is drawn. The page lowers it when the frame rate drops. */
  detail = 1;
  /** 0 to 1 while the objects fade in for the first time. */
  reveal = 1;
  /** How much of each new picture replaces the last one. 1 is all of it, less makes movement softer. */
  fresh = 1;

  /** Set when the graphics driver refuses a shader. */
  private problem = '';
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly scenes = new Map<Object3D, Scene>();
  private readonly shapes = new Map<CloudName, ShapeTextures>();
  private readonly texels: number;
  private readonly precise: TextureDataType;

  private readonly pixel = new Uint8Array(4);
  private readonly empty: DataTexture;
  private glyphs: DataTexture | null = null;
  private readonly cellPixels: [number, number] = [0, 0];
  /** css pixels per spot of the small picture. */
  private texel = 1;
  private settled = false;

  private readonly nearest: WebGLRenderTarget;
  private readonly solid: WebGLRenderTarget;
  private readonly cloud: WebGLRenderTarget;
  /** The light of this picture and of the last one. They take turns. */
  private light: [WebGLRenderTarget, WebGLRenderTarget];
  private readonly glowA: WebGLRenderTarget;
  private readonly glowB: WebGLRenderTarget;
  private readonly holePaths: WebGLRenderTarget;
  private readonly holeImage: WebGLRenderTarget;
  private holeReady = false;

  private readonly particleUniforms: Uniforms;
  private readonly depthPoints: Points<BufferGeometry, RawShaderMaterial>;
  private readonly gatherPoints: Points<BufferGeometry, RawShaderMaterial>;
  private readonly glints: Points<BufferGeometry, RawShaderMaterial>;
  private readonly screens: Record<'light' | 'glow' | 'picture' | 'paths' | 'hole', Mesh<BufferGeometry, RawShaderMaterial>>;
  private readonly stars: Mesh<InstancedBufferGeometry, RawShaderMaterial>;
  private readonly lines: Mesh<InstancedBufferGeometry, RawShaderMaterial>;
  private sparks: Mesh<InstancedBufferGeometry, RawShaderMaterial> | null = null;
  private wires: Mesh<InstancedBufferGeometry, RawShaderMaterial> | null = null;
  private readonly shared: Uniforms;

  constructor(canvas: HTMLCanvasElement, private readonly options: EngineOptions) {
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      // Without a graphics chip the plain page is the better experience.
      failIfMajorPerformanceCaveat: true,
    });
    if (!gl) throw new Error('WebGL2 is not available.');
    this.renderer = new WebGLRenderer({ canvas, context: gl });
    this.renderer.debug.onShaderError = (context, program) => {
      this.problem = context.getProgramInfoLog(program) || 'A shader does not work on this device.';
    };
    const full = gl.getExtension('EXT_color_buffer_float');
    if (!full && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('This graphics chip cannot draw to float textures.');
    this.precise = full ? FloatType : HalfFloatType;
    this.renderer.autoClear = false;
    this.renderer.sortObjects = false;
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
    this.texels = Math.ceil(options.points / TEXTURE_WIDTH) * TEXTURE_WIDTH;

    const target = (count: number, type: TextureDataType = HalfFloatType, smooth = false): WebGLRenderTarget =>
      new WebGLRenderTarget(1, 1, {
        count,
        type,
        format: RGBAFormat,
        depthBuffer: false,
        minFilter: smooth ? LinearFilter : NearestFilter,
        magFilter: smooth ? LinearFilter : NearestFilter,
        wrapS: ClampToEdgeWrapping,
        wrapT: ClampToEdgeWrapping,
      });
    this.nearest = new WebGLRenderTarget(1, 1, {
      type: UnsignedByteType,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: true,
      depthTexture: new DepthTexture(1, 1, UnsignedIntType),
    });
    this.solid = target(2);
    this.cloud = target(2);
    this.light = [target(1, HalfFloatType, true), target(1, HalfFloatType, true)];
    this.glowA = target(1, HalfFloatType, true);
    this.glowB = target(1, HalfFloatType, true);
    this.holePaths = target(2, this.precise);
    this.holeImage = new WebGLRenderTarget(1, 1, {
      type: UnsignedByteType,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
    });

    this.empty = new DataTexture(new Uint8Array(4), 1, 1);
    this.empty.needsUpdate = true;

    this.shared = {
      uTime: { value: 0 },
      uWindow: { value: [1, 1] },
      uGridSize: { value: [1, 1] },
      uCells: { value: [1, 1] },
      uRatio: { value: 1 },
      uUnit: { value: 1 },
      uFine: { value: 1 },
      uTexel: { value: 1 },
      uLight: { value: this.light[0].texture },
      uTextBox: { value: [0, 0, 0, 0] },
      uTextDim: { value: [0, 100] },
      uMenu: { value: [64, 0] },
      uHoleImage: { value: this.holeImage.texture },
      uHole: { value: [0, 0, 1, 1] },
      uHoleOn: { value: 0 },
      uCamera: { value: [1, 0, 0, 1] },
    };
    const s = this.shared;

    /* particles */
    const pose = (): Uniforms => ({ rot: { value: new Array(9).fill(0) }, place: { value: [0, 0, 0, 1] }, light: { value: [0, 0, 1, 1] }, tone: { value: [0, 0, 1, 1] }, misc: { value: [9, 0, 0, 0] } });
    const a = pose();
    const b = pose();
    this.particleUniforms = {
      uPosA: { value: this.empty }, uNrmA: { value: this.empty }, uColA: { value: this.empty },
      uPosB: { value: this.empty }, uNrmB: { value: this.empty }, uColB: { value: this.empty },
      uRotA: a.rot, uPlaceA: a.place, uLightA: a.light, uToneA: a.tone, uMiscA: a.misc,
      uRotB: b.rot, uPlaceB: b.place, uLightB: b.light, uToneB: b.tone, uMiscB: b.misc,
      uMorph: { value: [0, 0, 0, 0] },
      uStride: { value: 1 },
      uKeep: { value: 1 },
      uLid: { value: 0.1 },
      uCamera: s.uCamera,
      uGridSize: s.uGridSize,
      uTexel: s.uTexel,
      uNearest: { value: this.nearest.depthTexture },
      uTolerance: { value: 0 },
      uWeight: { value: 1 },
    };
    const particles = new BufferGeometry();
    particles.setDrawRange(0, this.texels);
    const depth = material(glsl.PARTICLE_VERTEX, glsl.DEPTH_FRAGMENT, this.particleUniforms);
    depth.depthTest = depth.depthWrite = true;
    depth.colorWrite = false;
    this.depthPoints = new Points(particles, depth);
    this.gatherPoints = new Points(particles, material(glsl.PARTICLE_VERTEX, glsl.GATHER_FRAGMENT, this.particleUniforms, true));

    /* small lights placed by the page */
    this.glints = new Points(new BufferGeometry(), material(glsl.GLINT_VERTEX, glsl.GLINT_FRAGMENT, { uGridSize: s.uGridSize, uStrength: { value: 1 } }, true));

    /* full-screen passes */
    const triangle = new BufferGeometry();
    triangle.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const screen = (fragment: string, uniforms: Uniforms): Mesh<BufferGeometry, RawShaderMaterial> =>
      new Mesh(triangle, material(glsl.SCREEN_VERTEX, fragment, uniforms));
    this.screens = {
      light: screen(glsl.LIGHT_FRAGMENT, {
        uSolid: { value: this.solid.textures[0] }, uSolidCount: { value: this.solid.textures[1] },
        uCloud: { value: this.cloud.textures[0] }, uCloudCount: { value: this.cloud.textures[1] },
        uBefore: { value: null }, uFresh: { value: 1 }, uDensity: { value: 0 }, uReveal: { value: 1 },
        uTail: { value: [0, 0, 1, 1] }, uTailLight: { value: [0, 1] }, uSpots: { value: new Float32Array(SPOTS * 4) },
        uTexel: s.uTexel, uHoleImage: s.uHoleImage, uHole: s.uHole, uHoleOn: s.uHoleOn,
      }),
      glow: screen(glsl.GLOW_FRAGMENT, { uSource: { value: null }, uStep: { value: [1, 0] }, uSigma: { value: 1 } }),
      picture: screen(glsl.PICTURE_FRAGMENT, {
        uGlyphs: { value: this.empty }, uPage: { value: makePage(options.commands) },
        uGlow: { value: this.glowB.texture }, uCellPixels: { value: this.cellPixels }, uHeight: { value: 1 },
        uGlowAmount: { value: 1 }, uFill: { value: FILL }, uRain: { value: 0 },
        uLight: s.uLight, uCells: s.uCells, uGridSize: s.uGridSize, uRatio: s.uRatio, uTime: s.uTime,
        uHoleImage: s.uHoleImage, uHole: s.uHole, uHoleOn: s.uHoleOn, uTextBox: s.uTextBox, uTextDim: s.uTextDim, uMenu: s.uMenu,
      }),
      paths: screen(glsl.HOLE_PATHS_FRAGMENT, { uSize: { value: [1, 1] } }),
      hole: screen(glsl.HOLE_SHADE_FRAGMENT, { uFirst: { value: this.holePaths.textures[0] }, uSecond: { value: this.holePaths.textures[1] }, uTurn: { value: 0 } }),
    };

    /* stars and lines */
    let seed = 91;
    const next = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const starData = new Float32Array(options.stars * 4);
    for (let i = 0; i < options.stars; i++) starData.set([next() * 2 - 1, next() * 2 - 1, next(), next()], i * 4);
    const covered = { uLight: s.uLight, uGridSize: s.uGridSize };
    const lineBasics = { uWindow: s.uWindow, uRatio: s.uRatio, uTextBox: s.uTextBox, uTextDim: s.uTextDim, uMenu: s.uMenu, uFine: s.uFine };
    this.stars = this.instanced(options.stars, { star: [starData, 4] }, glsl.STAR_VERTEX, {
      ...lineBasics, ...covered, uTravel: { value: 0 }, uStreak: { value: 0 }, uPan: { value: [0, 0] }, uShadow: { value: [0, 0, 0] },
    });
    this.lines = this.instanced(0, {}, glsl.SEGMENT_VERTEX, { ...lineBasics, ...covered });
  }

  /** Thin lines and dots: one small quad per item. */
  private instanced(count: number, data: Record<string, [Float32Array, number]>, vertex: string, uniforms: Uniforms): Mesh<InstancedBufferGeometry, RawShaderMaterial> {
    const g = new InstancedBufferGeometry();
    g.setAttribute('corner', new BufferAttribute(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    for (const [name, [array, size]] of Object.entries(data)) g.setAttribute(name, new InstancedBufferAttribute(array, size));
    g.instanceCount = count;
    const m = new Mesh(g, material(vertex, glsl.LINE_FRAGMENT, uniforms, true));
    m.frustumCulled = false;
    return m;
  }

  /** Connects the arrays that the page fills in every frame. */
  useOverlay(overlay: Overlay): void {
    const live = (array: Float32Array, size: number, instanced = false): BufferAttribute => {
      const attribute = instanced ? new InstancedBufferAttribute(array, size) : new BufferAttribute(array, size);
      attribute.setUsage(DynamicDrawUsage);
      return attribute;
    };
    this.glints.geometry.setAttribute('spot', live(overlay.glintAt, 2));
    this.glints.geometry.setAttribute('color', live(overlay.glintColor, 3));
    this.lines.geometry.setAttribute('ends', live(overlay.lineEnds, 4, true));
    this.lines.geometry.setAttribute('ink', live(overlay.lineInk, 4, true));
    this.lines.geometry.setAttribute('behind', live(overlay.lineBehind, 1, true));
  }

  /** Uploads one shape. */
  setShape(name: CloudName, data: ShapeData): void {
    const height = data.position.length / 4 / TEXTURE_WIDTH;
    const texture = (array: Float32Array | Uint8Array, type: TextureDataType): DataTexture => {
      const t = new DataTexture(array as Float32Array<ArrayBuffer>, TEXTURE_WIDTH, height, RGBAFormat, type);
      t.minFilter = t.magFilter = NearestFilter;
      t.needsUpdate = true;
      this.renderer.initTexture(t);
      return t;
    };
    const old = this.shapes.get(name);
    if (old) for (const t of [old.position, old.normal, old.color]) t.dispose();
    this.shapes.set(name, {
      position: texture(data.position, FloatType),
      normal: texture(data.normal, UnsignedByteType),
      color: texture(data.color, UnsignedByteType),
      points: data.position.length / 4,
    });
  }

  has(name: CloudName): boolean {
    return this.shapes.has(name);
  }

  setSparks(spots: Float32Array): void {
    const count = spots.length / 3;
    const sizes = new Float32Array(count).map((_, i) => ((i * 0.618034) % 1));
    const s = this.shared;
    this.sparks = this.instanced(count, { spot: [spots, 3], size: [sizes, 1] }, glsl.SPARK_VERTEX, {
      uWindow: s.uWindow, uRatio: s.uRatio, uTextBox: s.uTextBox, uTextDim: s.uTextDim, uMenu: s.uMenu, uFine: s.uFine, uTime: s.uTime, uCamera: s.uCamera,
      uRotA: { value: new Array(9).fill(0) }, uPlaceA: { value: [0, 0, 0, 1] }, uSpin: { value: 0 }, uAlpha: { value: 0 },
    });
  }

  setWires(edges: Float32Array, lidHeight: number): void {
    const count = edges.length / 12;
    const part = (from: number): Float32Array => {
      const out = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) out.set(edges.subarray(i * 12 + from, i * 12 + from + 3), i * 3);
      return out;
    };
    const s = this.shared;
    this.wires = this.instanced(count, { fromPoint: [part(0), 3], toPoint: [part(3), 3], fromNormal: [part(6), 3], toNormal: [part(9), 3] }, glsl.MESH_VERTEX, {
      uWindow: s.uWindow, uRatio: s.uRatio, uCamera: s.uCamera, uUnit: s.uUnit, uFine: s.uFine,
      uRotA: { value: new Array(9).fill(0) }, uPlaceA: { value: [0, 0, 0, 1] }, uAlpha: { value: 0 }, uScan: { value: 0 },
    });
    this.particleUniforms.uLid.value = lidHeight;
  }

  /** Fits everything to the window. Letters are drawn at their exact size, so they stay thin and sharp. */
  resize(view: View): void {
    this.view = view;
    const { width, height, unit, ratio } = view;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    const w = Math.max(6, Math.round(Math.min(LARGEST, Math.max(SMALLEST, LETTER * unit)) * ratio));
    const h = Math.round(w * 1.8);
    if (!this.glyphs || w !== this.cellPixels[0] || h !== this.cellPixels[1]) {
      this.glyphs?.dispose();
      this.glyphs = makeGlyphs(w, h);
      this.screens.picture.material.uniforms.uGlyphs.value = this.glyphs;
    }
    this.cellPixels[0] = w;
    this.cellPixels[1] = h;
    const pixelHeight = this.renderer.domElement.height;
    const columns = Math.ceil(this.renderer.domElement.width / w);
    const rows = Math.ceil(pixelHeight / h);

    this.texel = Math.max(1.5, EARTH * unit * Math.sqrt((4 * Math.PI) / this.options.points));
    const [across, down] = [Math.ceil(width / this.texel), Math.ceil(height / this.texel)];
    for (const t of [this.nearest, this.solid, this.cloud, ...this.light, this.glowA, this.glowB]) t.setSize(across, down);
    this.settled = false;

    const s = this.shared;
    s.uWindow.value = [width, height];
    s.uCells.value = [columns, rows];
    s.uGridSize.value = [across * this.texel, down * this.texel];
    s.uTexel.value = this.texel;
    s.uRatio.value = ratio;
    s.uUnit.value = unit;
    s.uFine.value = Math.max(unit, 0.75 / ratio);
    this.screens.picture.material.uniforms.uHeight.value = pixelHeight;

    const holeWidth = this.options.glow ? 1280 : 640;
    if (this.holeImage.width !== holeWidth) {
      this.holePaths.setSize(holeWidth, (holeWidth * 9) / 16);
      this.holeImage.setSize(holeWidth, (holeWidth * 9) / 16);
      this.holeReady = false;
    }
  }

  /** Where the words are, so that the scene can step back behind them. */
  setTextBox(box: readonly [number, number, number, number], strength: number, softness: number): void {
    this.shared.uTextBox.value = box;
    this.shared.uTextDim.value = [strength, softness];
  }

  /** The same for the menu: where it ends, in css pixels, and how much the scene is dimmed behind it. */
  setMenu(bottom: number, strength: number): void {
    this.shared.uMenu.value = [bottom, strength];
  }

  private draw(object: Object3D, target: WebGLRenderTarget | null): void {
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.sceneFor(object), this.camera);
  }

  private clear(target: WebGLRenderTarget, depth = false): void {
    this.renderer.setRenderTarget(target);
    this.renderer.clear(true, depth, false);
  }

  private setPose(slot: 'A' | 'B', name: CloudName, pose: Pose, time: number, wink: number): void {
    const u = this.particleUniforms;
    const t = this.shapes.get(name)!;
    u[`uPos${slot}`].value = t.position;
    u[`uNrm${slot}`].value = t.normal;
    u[`uCol${slot}`].value = t.color;
    turn(pose, u[`uRot${slot}`].value as number[]);
    u[`uPlace${slot}`].value = [pose.x, pose.y, pose.z, pose.scale];
    u[`uLight${slot}`].value = [...pose.light, pose.gain];
    u[`uTone${slot}`].value = [pose.ambient, pose.diffuse, pose.gamma, pose.contrast];
    u[`uMisc${slot}`].value = [pose.tick, pose.rim, name === 'galaxy' ? time : 0, name === 'face' ? wink : 0];
  }

  /** How many particles are in one spot of the small picture, on a surface that faces the camera. */
  private crowd(shape: CloudName, pose: Pose, share: number): number {
    const radius = (pose.scale / DISTANCE) * FOCAL * this.view.unit;
    return (this.shapes.get(shape)!.points * share * this.texel ** 2) / (4 * Math.PI * radius * radius * (SURFACE[shape] ?? 1));
  }

  /**
   * Share of the particles to draw. Far away, hundreds of them would end up in
   * the same spot, so a small part looks the same and is much quicker.
   */
  private shareOf(d: Draw): number {
    const share = d.shape === 'moon' ? 1 : this.detail;
    if (d.into) return share;
    const spare = Math.floor(Math.log2(this.crowd(d.shape, d.pose, share) / 8) / 2);
    return share / 4.3 ** Math.min(3, Math.max(0, spare));
  }

  /** How crowded a disc of this radius is, compared with the design. Keeps the galaxy equally bright everywhere. */
  crowding(radius: number): number {
    const here = (this.texels * this.detail * this.texel ** 2) / (radius * this.view.unit) ** 2;
    return DESIGN_CROWD / here;
  }

  /** Size of the soft dots, compared with one spot. They grow where particles are far apart, so that surfaces stay closed. */
  private dotSize(shape: CloudName, pose: Pose, share: number): number {
    return Math.min(4, Math.max(1, Math.sqrt(1.3 / this.crowd(shape, pose, share))));
  }

  private prepare(d: Draw, frame: Frame): { size: number; weight: number } {
    const u = this.particleUniforms;
    this.setPose('A', d.shape, d.pose, frame.time, frame.wink);
    const m = d.into;
    if (m && m.amount > 0) this.setPose('B', m.shape, m.pose, frame.time, frame.wink);
    u.uMorph.value = m ? [m.amount, m.stagger, m.swirl, m.bow] : [0, 0, 0, 0];
    const points = this.shapes.get(d.shape)!.points;
    const share = this.shareOf(d);
    const count = Math.floor(points * share);
    u.uStride.value = points / count;
    // An object that fades to black would still hide what is behind it. So its particles disappear one by one.
    u.uKeep.value = m ? 1 : Math.min(1, d.pose.gain / 0.4);
    this.depthPoints.geometry.setDrawRange(0, count);
    const k = m ? Math.min(1, m.amount) : 0;
    const blend = (of: (shape: CloudName, pose: Pose) => number): number => of(d.shape, d.pose) * (1 - k) + (m ? of(m.shape, m.pose) * k : 0);
    u.uTolerance.value = Math.min(0.35, 0.1 * blend((_, pose) => pose.scale));
    const size = blend((shape, pose) => this.dotSize(shape, pose, share));
    // On a closed surface the dots add up to about 3, wherever it is and however large it looks.
    return { size, weight: blend((shape, pose) => 3 / Math.max(0.02, this.crowd(shape, pose, share))) / size ** 2 };
  }

  private setDots(size: number, weight: number): void {
    (this.shared.uCamera.value as number[])[3] = size;
    this.particleUniforms.uWeight.value = weight;
  }

  private ready(d: Draw): boolean {
    return this.shapes.has(d.shape) && (!d.into || d.into.amount <= 0 || this.shapes.has(d.into.shape));
  }

  render(frame: Frame, overlay: Overlay): void {
    const { width, height, unit } = this.view;
    const s = this.shared;
    s.uTime.value = frame.time;
    s.uCamera.value = [FOCAL * unit, width / 2, height / 2, 1];

    /* 1 and 2: particles */
    const solids = frame.solids.filter((d) => this.ready(d));
    this.clear(this.nearest, true);
    for (const d of solids) {
      this.setDots(this.prepare(d, frame).size * 1.7, 1);
      this.draw(this.depthPoints, this.nearest);
    }
    this.clear(this.solid);
    for (const d of solids) {
      const { size, weight } = this.prepare(d, frame);
      this.setDots(size * 3, weight);
      this.draw(this.gatherPoints, this.solid);
    }
    const cloud = frame.cloud && this.ready(frame.cloud) ? frame.cloud : null;
    const light = this.screens.light.material.uniforms;
    light.uDensity.value = 0;
    if (cloud) {
      this.clear(this.cloud);
      this.prepare(cloud, frame);
      this.particleUniforms.uTolerance.value = -1;
      this.setDots(3, 1);
      this.draw(this.gatherPoints, this.cloud);
      light.uDensity.value = cloud.density;
    }

    /* black hole */
    const hole = frame.hole && frame.hole.alpha > 0 ? frame.hole : null;
    s.uHoleOn.value = hole ? hole.alpha : 0;
    if (hole) {
      if (!this.holeReady) this.prepareHole();
      s.uHole.value = [hole.x, hole.y, hole.size, (hole.size * 9) / 16];
      this.screens.hole.material.uniforms.uTurn.value = (-frame.time * 0.115) % 1;
      this.draw(this.screens.hole, this.holeImage);
    }

    /* 3: light */
    this.light.reverse();
    const [now, before] = this.light;
    light.uBefore.value = before.texture;
    light.uFresh.value = this.settled ? this.fresh : 1;
    light.uReveal.value = this.reveal;
    light.uTail.value = overlay.tail;
    light.uTailLight.value = [overlay.tailLight, 9 * unit];
    light.uSpots.value = overlay.spots;
    s.uLight.value = now.texture;
    this.draw(this.screens.light, now);
    this.settled = true;
    if (overlay.glints > 0) {
      const g = this.glints.geometry;
      g.setDrawRange(0, overlay.glints);
      for (const name of ['spot', 'color']) (g.getAttribute(name) as BufferAttribute).needsUpdate = true;
      this.glints.material.uniforms.uStrength.value = 4 * (light.uFresh.value as number);
      this.draw(this.glints, now);
    }

    /* 4: glow */
    const p = this.screens.picture.material.uniforms;
    if (this.options.glow) {
      const g = this.screens.glow.material.uniforms;
      g.uSigma.value = (20 * unit) / this.texel;
      g.uSource.value = now.texture;
      g.uStep.value = [1, 0];
      this.draw(this.screens.glow, this.glowA);
      g.uSource.value = this.glowA.texture;
      g.uStep.value = [0, 1];
      this.draw(this.screens.glow, this.glowB);
    }

    /* 5: the picture */
    p.uGlowAmount.value = this.options.glow ? frame.glow * GLOW : 0;
    p.uRain.value = frame.rain;
    this.draw(this.screens.picture, null);

    /* 6: lines */
    const star = this.stars.material.uniforms;
    star.uTravel.value = frame.travel;
    star.uStreak.value = frame.streak;
    star.uPan.value = [frame.pan[0] * unit, frame.pan[1] * unit];
    star.uShadow.value = hole ? [hole.x, hole.y, hole.size * 0.203] : [0, 0, 0];
    this.draw(this.stars, null);
    if (frame.sparks && this.sparks && frame.sparks.alpha > 0.02) {
      const u = this.sparks.material.uniforms;
      this.setLinePose(u, frame.sparks.pose);
      u.uSpin.value = frame.time;
      u.uAlpha.value = frame.sparks.alpha;
      this.draw(this.sparks, null);
    }
    if (frame.mesh && this.wires && frame.mesh.alpha > 0.01) {
      const u = this.wires.material.uniforms;
      this.setLinePose(u, frame.mesh.pose);
      u.uAlpha.value = frame.mesh.alpha;
      u.uScan.value = frame.mesh.scan;
      this.draw(this.wires, null);
    }
    if (overlay.lines > 0) {
      const g = this.lines.geometry;
      g.instanceCount = overlay.lines;
      for (const name of ['ends', 'ink', 'behind']) (g.getAttribute(name) as BufferAttribute).needsUpdate = true;
      this.draw(this.lines, null);
    }
    if (this.problem) throw new Error(this.problem);
  }

  /** Waits until the graphics chip has drawn everything so far. Only for measuring, because waiting costs time. */
  finish(): void {
    const gl = this.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.pixel);
  }

  private setLinePose(u: Uniforms, pose: Pose): void {
    turn(pose, u.uRotA.value as number[]);
    u.uPlaceA.value = [pose.x, pose.y, pose.z, pose.scale];
  }

  /** Works out the bent light rays. Only needed once, and again if the browser drops the graphics context. */
  private prepareHole(): void {
    this.screens.paths.material.uniforms.uSize.value = [this.holePaths.width, this.holePaths.height];
    this.draw(this.screens.paths, this.holePaths);
    this.holeReady = true;
  }

  /** Does the slow work before it is needed: every shader and the light rays of the black hole. So nothing stutters on first use. */
  warmUp(): void {
    for (const o of [this.depthPoints, this.gatherPoints, this.glints, this.stars, this.lines, ...Object.values(this.screens), this.sparks, this.wires])
      if (o) this.renderer.compile(this.sceneFor(o), this.camera);
    if (!this.holeReady) this.prepareHole();
  }

  private sceneFor(object: Object3D): Scene {
    const known = this.scenes.get(object);
    if (known) return known;
    const scene = new Scene();
    scene.matrixAutoUpdate = false;
    object.frustumCulled = false;
    scene.add(object);
    this.scenes.set(object, scene);
    return scene;
  }

  contextRestored(): void {
    this.holeReady = this.settled = false;
  }
}
