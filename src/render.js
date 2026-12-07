// MONOLITH BREAKER — Three.js WebGL2 풀 3D 렌더러 + Post-Processing (v5 · Steam 3D)
//
// · WebGL2 + ACESFilmicToneMapping + EffectComposer + UnrealBloomPass + Chromatic Aberration
// · 5티어 PBR 3D 모노리스 + 3D 볼류메트릭 스포트라이트 + 3D 반사 바닥 + GPU 부유 먼지/별 파티클
// · 일섬(iai) 실시간 3D 클리핑 메시 절단 + 속살 발광 캡 + 3D 물리 파편(중력·바운스·회전)
// · 3D 표면 부착 약점 인장·균열·깊이감 있는 분화구·증기 금고 장갑판 물리 탈락
// · 투명 2D 오버레이 캔버스에 선명한 보스 체력바·피해 숫자·초반 힌트·무기 조준선 분리 렌더링

import * as THREE from '../vendor/three/three.module.js';
import { EffectComposer } from '../vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from '../vendor/three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from '../vendor/three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from '../vendor/three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from '../vendor/three/addons/loaders/GLTFLoader.js';

import { tierForRound, bossModelSpec, clamp, lerp, mulberry32, fmt, popupScale, BASE, BALANCE, CHAPTERS, RUNE_SKILL_BY_ID, ASSETS } from './config.js?v=20261207v43';
import { buildBoss3D } from './solid.js?v=20261207v43';

const TAU = Math.PI * 2;
const easeOutBack = (t) => {
  const s = 1.45;
  return 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
};

function roundRect(c, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rr, y);
  c.lineTo(x + w - rr, y);
  c.quadraticCurveTo(x + w, y, x + w, y + rr);
  c.lineTo(x + w, y + h - rr);
  c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  c.lineTo(x + rr, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - rr);
  c.lineTo(x, y + rr);
  c.quadraticCurveTo(x, y, x + rr, y);
  c.closePath();
}

// ─────────────────────────────────────────────── Post-Processing 셰이더 (색수차 · 플래시 · 피버 · 비네트)
const CinematicFXShader = {
  uniforms: {
    tDiffuse: { value: null },
    uChroma: { value: 0.0 },
    uFlash: { value: 0.0 },
    uFever: { value: 0.0 },
    uVignette: { value: 0.62 },
    uTime: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uChroma;
    uniform float uFlash;
    uniform float uFever;
    uniform float uVignette;
    uniform float uTime;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      vec2 dir = dist > 0.0001 ? centered / dist : vec2(0.0);

      // 방사형 색수차 (치명타 · 일섬 · 격노 페이즈 · 파괴 시 순간 증폭)
      float ca = uChroma * (0.35 + dist * 1.35);
      vec3 col;
      if (ca > 0.00015) {
        col.r = texture2D(tDiffuse, vUv + dir * ca).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv - dir * ca).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // 공명 피버 열기 테두리
      if (uFever > 0.001) {
        float pulse = 0.72 + 0.28 * sin(uTime * 11.0);
        float edge = smoothstep(0.28, 0.85, dist);
        vec3 feverCol = mix(vec3(1.0, 0.58, 0.16), vec3(1.0, 0.22, 0.08), edge);
        col += feverCol * edge * uFever * pulse * 0.42;
      }

      // 타격/파괴 순간 플래시 (과노출/백화 방지)
      if (uFlash > 0.001) {
        col += vec3(1.0, 0.94, 0.84) * uFlash * 0.12;
      }

      // 스튜디오 비네트
      float vig = smoothstep(0.32, 0.92, dist);
      col *= 1.0 - vig * uVignette;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

// ─────────────────────────────────────────────── 볼류메트릭 스포트라이트 원뿔 셰이더
const VolumetricConeShader = {
  uniforms: {
    uColor: { value: new THREE.Color('#c8e2ff') },
    uOpacity: { value: 0.14 },
    uTime: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    varying vec3 vNormalView;
    varying vec3 vViewPos;
    void main() {
      vUv = uv;
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      vViewPos = -mvPos.xyz;
      vNormalView = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * mvPos;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor;
    uniform float uOpacity;
    uniform float uTime;
    varying vec2 vUv;
    varying vec3 vNormalView;
    varying vec3 vViewPos;
    void main() {
      vec3 viewDir = normalize(vViewPos);
      float fresnel = pow(abs(dot(normalize(vNormalView), viewDir)), 1.55);
      float vertFade = smoothstep(0.0, 0.32, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
      float shaft = 0.86 + 0.14 * sin(vUv.x * 18.8495 + uTime * 0.35);
      float alpha = fresnel * vertFade * shaft * uOpacity;
      gl_FragColor = vec4(uColor, alpha);
    }
  `,
};

// ─────────────────────────────────────────────── 일섬 절단면 속살 발광 캡 셰이더 (시안-골드 오파츠 코어)
const CutCapShader = {
  uniforms: {
    uHot: { value: 1.0 },
    uColorA: { value: new THREE.Color('#fff9e2') },
    uColorB: { value: new THREE.Color('#22f3ff') },
    uColorC: { value: new THREE.Color('#ffd166') },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uHot;
    uniform vec3 uColorA;
    uniform vec3 uColorB;
    uniform vec3 uColorC;
    varying vec2 vUv;
    void main() {
      vec2 p = (vUv - 0.5) * 2.0;
      float d = length(p);
      if (d > 1.0) discard;
      float core = smoothstep(1.0, 0.04, d);
      float rim = smoothstep(1.0, 0.72, d) * smoothstep(0.42, 0.88, d);
      vec3 col = mix(uColorB, uColorA, pow(core, 1.25)) * (1.25 + uHot * 1.35);
      col += uColorC * rim * 1.15;
      float alpha = smoothstep(1.0, 0.76, d) * (0.62 + uHot * 0.38);
      gl_FragColor = vec4(col, alpha);
    }
  `,
};

// ─────────────────────────────────────────────── 바닥 원근 시안 좌표 그리드 셰이더
const CoordGridShader = {
  uniforms: {
    uColor: { value: new THREE.Color('#22f3ff') },
    uTime: { value: 0.0 },
    uOpacity: { value: 0.42 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vWorldXZ;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldXZ = wp.xz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor;
    uniform float uTime;
    uniform float uOpacity;
    varying vec2 vWorldXZ;

    float gridLine(vec2 p, float scale, float width) {
      vec2 g = abs(fract(p * scale - 0.5) - 0.5) / max(0.0001, fwidth(p.x * scale));
      float line = min(g.x, g.y);
      return 1.0 - smoothstep(0.0, width, line);
    }

    void main() {
      float dist = length(vWorldXZ);
      float fade = smoothstep(14.0, 1.2, dist);
      float major = gridLine(vWorldXZ, 0.55, 1.35);
      float minor = gridLine(vWorldXZ, 2.2, 1.05) * 0.34;
      float centerGlow = smoothstep(3.6, 0.0, dist) * 0.16;
      float alpha = (major * 0.78 + minor + centerGlow) * fade * uOpacity;
      if (alpha < 0.004) discard;
      gl_FragColor = vec4(uColor, alpha);
    }
  `,
};

// ─────────────────────────────────────────────── GPU 부유 먼지 · 별 파티클 셰이더
const GpuPointsShader = {
  uniforms: {
    uTime: { value: 0.0 },
    uColor: { value: new THREE.Color('#dceaff') },
    uOpacity: { value: 0.55 },
    uDrift: { value: 1.0 },
    uPixelRatio: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    attribute float aSize;
    attribute float aPhase;
    attribute float aSpeed;
    uniform float uTime;
    uniform float uDrift;
    uniform float uPixelRatio;
    varying float vAlpha;
    void main() {
      vec3 pos = position;
      if (uDrift > 0.5) {
        pos.y = mod(pos.y + uTime * aSpeed + 4.5, 9.0) - 4.5;
        pos.x += sin(uTime * 0.45 + aPhase) * 0.25;
      }
      vAlpha = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * (1.1 + aSpeed * 2.0) + aPhase));
      vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
      gl_PointSize = clamp(aSize * uPixelRatio * (10.5 / max(1.0, -mvPos.z)), 1.2, 16.0);
      gl_Position = projectionMatrix * mvPos;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor;
    uniform float uOpacity;
    varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - 0.5) * 2.0;
      if (d > 1.0) discard;
      float soft = pow(1.0 - d, 1.8);
      gl_FragColor = vec4(uColor, soft * vAlpha * uOpacity);
    }
  `,
};

// ─────────────────────────────────────────────── 프로시저럴 3D 바닥 원형 텍스처
function createFloorTextures() {
  const S = 512;
  const col = document.createElement('canvas'); col.width = S; col.height = S;
  const c = col.getContext('2d');
  const cx = S / 2, cy = S / 2;

  // 어두운 반사 석재 바탕
  const bg = c.createRadialGradient(cx, cy, 0, cx, cy, S * 0.5);
  bg.addColorStop(0, '#1b222e');
  bg.addColorStop(0.45, '#10151d');
  bg.addColorStop(0.85, '#07090d');
  bg.addColorStop(1, '#040507');
  c.fillStyle = bg;
  c.fillRect(0, 0, S, S);

  // 방사형 계기판 눈금
  c.strokeStyle = 'rgba(210,230,255,0.16)';
  c.lineWidth = 1.5;
  c.beginPath(); c.arc(cx, cy, S * 0.28, 0, TAU); c.stroke();
  c.strokeStyle = 'rgba(210,230,255,0.09)';
  c.beginPath(); c.arc(cx, cy, S * 0.36, 0, TAU); c.stroke();
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    const r0 = S * 0.285;
    const r1 = S * (i % 6 === 0 ? 0.34 : 0.31);
    c.strokeStyle = i % 6 === 0 ? 'rgba(235,245,255,0.22)' : 'rgba(180,205,230,0.1)';
    c.lineWidth = i % 6 === 0 ? 2 : 1;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    c.stroke();
  }

  // 부드러운 원형 페이드 알파 마스크 (사각 경계 완전 차단)
  const alp = document.createElement('canvas'); alp.width = S; alp.height = S;
  const ac = alp.getContext('2d');
  const ag = ac.createRadialGradient(cx, cy, S * 0.08, cx, cy, S * 0.49);
  ag.addColorStop(0, '#ffffff');
  ag.addColorStop(0.55, '#b8b8b8');
  ag.addColorStop(0.82, '#3a3a3a');
  ag.addColorStop(1, '#000000');
  ac.fillStyle = ag;
  ac.fillRect(0, 0, S, S);

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const alphaMap = new THREE.CanvasTexture(alp);

  // 부드러운 방사형 글로우 텍스처 (하드 원 경계 완전 제거)
  const gCan = document.createElement('canvas'); gCan.width = 256; gCan.height = 256;
  const gc = gCan.getContext('2d');
  const rg = gc.createRadialGradient(128, 128, 0, 128, 128, 128);
  rg.addColorStop(0, 'rgba(255,255,255,1)');
  rg.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  rg.addColorStop(0.72, 'rgba(255,255,255,0.1)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  gc.fillStyle = rg;
  gc.fillRect(0, 0, 256, 256);
  const softGlow = new THREE.CanvasTexture(gCan);
  return { map, alphaMap, softGlow };
}

// ─────────────────────────────────────────────── 메인 렌더러 클래스
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.w = 1280;
    this.h = 720;
    this.dpr = 1;
    this.t = 0;
    this.cx = 640;
    this.cy = 340;
    this.baseR = 160;
    this.shape = { rx: 160, ry: 150 };
    this.pointer = { x: 0, y: 0 };

    // 성능 · 진단 텔레메트리
    this.quality = 1;
    this.frameAvg = 16;
    this.fps = 60;
    this.drawCalls = 0;
    this.triangles = 0;

    // 화면 이펙트 상태
    this.flash = 0;
    this.shake = 0;
    this.shakeDirX = 0;
    this.shakeDirY = 0;
    this.zoom = 0;
    this.chroma = 0;
    this.feverFx = 0;
    this.beamOn = false;
    this.comboPop = 0;
    this.goldT = 0;
    this.goldSum = 0;
    this.yawPhase = 0;
    this.meshKey = '';
    this.activeTierShape = '';
    this.lastStage = 0;

    // 20종 보스 GLB 로더 · 캐시 · 프리로드
    this.gltfLoader = new GLTFLoader();
    this.glbTemplates = new Map();
    this.glbLoading = new Map();
    this._bossGenId = 0;
    this.activeModelId = '';

    // 2D 오버레이 상태 (피해 숫자 · 코어 · 골드)
    this.popups = [];

    // 3D 동적 이펙트 풀
    this.sparks = [];
    this.shards = [];
    this.fallingPlates = [];
    this.rings = [];
    this.slashes = [];
    this.seams = [];
    this.lightning = [];
    this.smokes = [];
    this.cracks3D = [];
    this.craters3D = [];
    this.splits = [];

    // 임시 연산 벡터/행렬 (GC 제로)
    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();
    this._vecA = new THREE.Vector3();
    this._vecB = new THREE.Vector3();
    this._vecC = new THREE.Vector3();
    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();

    // 2D 투명 오버레이 캔버스 생성 (체력바 · 데미지 숫자 · 힌트 · 조준선)
    this.fxCanvas = document.createElement('canvas');
    this.fxCanvas.className = 'fx-overlay';
    this.fxCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;';
    if (canvas && canvas.parentElement) {
      canvas.parentElement.appendChild(this.fxCanvas);
    }
    this.fxCtx = this.fxCanvas.getContext('2d');

    // WebGL2 Three.js 초기화
    this.initWebGL();
  }

  initWebGL() {
    const renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false, // MSAA RenderTarget(WebGL2) 사용
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.gl = renderer;
    this.isWebGL2 = !!(renderer.capabilities && renderer.capabilities.isWebGL2);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.localClippingEnabled = true;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.info.autoReset = false;

    // 씬 · 카메라 (다크 인더스트리얼 격리실 2D 배경 매칭)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#070c16');
    this.scene.fog = new THREE.FogExp2('#070c16', 0.036);

    this.fov = 38;
    this.baseCamZ = 10.0;
    this.camera = new THREE.PerspectiveCamera(this.fov, 16 / 9, 0.1, 80);
    this.camera.position.set(0, 0, this.baseCamZ);

    // PMREM 스튜디오 환경맵 (황동·티타늄·흑요석 PBR 반사)
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.78;
    roomEnv.dispose();
    pmrem.dispose();

    // Post-Processing 파이프라인 (WebGL2 MSAA RenderTarget + Bloom + 색수차/비네트 + OutputPass)
    const rt = new THREE.WebGLRenderTarget(1280, 720, {
      type: THREE.HalfFloatType,
      samples: this.isWebGL2 ? 4 : 0,
    });
    this.composer = new EffectComposer(renderer, rt);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(640, 360), 0.28, 0.35, 0.95);
    this.composer.addPass(this.bloomPass);

    this.fxPass = new ShaderPass(CinematicFXShader);
    this.composer.addPass(this.fxPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    // 조명 · 무대 · 풀 구축
    this.buildLights();
    this.buildStage();
    this.buildGpuParticles();
    this.buildDynamicPools();

    // 보스 컨테이너
    this.bossContainer = new THREE.Group();
    this.scene.add(this.bossContainer);
    this.boss3D = null;
    this.splitGroup = new THREE.Group();
    this.scene.add(this.splitGroup);
    this.splitState = null;

    // 파괴 잔광(고스트)
    const ghostGeo = new THREE.SphereGeometry(1.15, 20, 16);
    this.ghostMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#bfe9ff'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ghostMesh = new THREE.Mesh(ghostGeo, this.ghostMat);
    this.ghostMesh.visible = false;
    this.scene.add(this.ghostMesh);
  }

  buildLights() {
    // 다크 인더스트리얼 격리실 저조도 반구광 (3D 모노리스 묵직한 암부·균열 발광 대비 강화)
    this.hemiLight = new THREE.HemisphereLight('#3b5575', '#060a10', 0.34);
    this.scene.add(this.hemiLight);

    // 위에서 내리쬐는 차가운 격리실 스포트라이트 (그림자 투사)
    this.spotLight = new THREE.SpotLight('#d8ebff', 22, 22, Math.PI * 0.24, 0.72, 1.5);
    this.spotLight.position.set(0, 6.2, 2.2);
    this.spotLight.castShadow = true;
    this.spotLight.shadow.mapSize.set(1024, 1024);
    this.spotLight.shadow.bias = -0.0005;
    this.spotLight.shadow.radius = 4;
    this.scene.add(this.spotLight);
    this.scene.add(this.spotLight.target);

    // 전면 좌상단 키 라이트 (옵시디언 다면체 엣지 대비만 살리고 과노출 방지)
    this.keyLight = new THREE.DirectionalLight('#b4d2f0', 0.9);
    this.keyLight.position.set(-4.6, 5.2, 5.2);
    this.scene.add(this.keyLight);

    // 티어별 배후 네온 시안 림 라이트 (실루엣 분리 — 보스 크기에 맞춰 위치·세기 갱신)
    this.rimLight = new THREE.PointLight('#00e5ff', 26, 18, 1.35);
    this.rimLight.position.set(2.4, 1.2, -3.2);
    this.scene.add(this.rimLight);

    // v9.2.0: 정면 저광 필 — 모델의 움푹 팬 홈·암부가 새까만 구멍으로 보이지 않게 밀어올림
    this.fillLight = new THREE.DirectionalLight('#8fb6d8', 0.35);
    this.fillLight.position.set(2.2, 0.6, 6.0);
    this.scene.add(this.fillLight);

    // v9.2.0: 반대편 웜 오렌지 림 — 흑요석 실루엣을 양쪽에서 잘라내는 이중 림
    this.rimWarm = new THREE.PointLight('#ff6a1a', 18, 18, 1.4);
    this.rimWarm.position.set(-2.6, 0.4, -2.8);
    this.scene.add(this.rimWarm);

    // 바닥 반사 용암 오렌지 언더 라이트
    this.underLight = new THREE.PointLight('#ff6a00', 18, 10, 1.5);
    this.underLight.position.set(0, -2.2, 1.1);
    this.scene.add(this.underLight);

    // 타격 시 즉각 번쩍이는 동적 임팩트 라이트
    this.impactLight = new THREE.PointLight('#ff9a3c', 0, 8, 1.8);
    this.scene.add(this.impactLight);
  }

  buildStage() {
    // 1) 볼류메트릭 스포트라이트 원뿔
    const coneGeo = new THREE.CylinderGeometry(0.42, 2.55, 7.2, 36, 1, true);
    this.coneMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(VolumetricConeShader.uniforms),
      vertexShader: VolumetricConeShader.vertexShader,
      fragmentShader: VolumetricConeShader.fragmentShader,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.spotCone = new THREE.Mesh(coneGeo, this.coneMat);
    this.spotCone.position.set(0, 2.1, -0.4);
    this.scene.add(this.spotCone);

    // 상단 광원 헤일로
    const lampMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#dcebff'),
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.lampMesh = new THREE.Mesh(new THREE.CircleGeometry(0.62, 24), lampMat);
    this.lampMesh.position.set(0, 4.2, -0.4);
    this.scene.add(this.lampMesh);

    // 2) 딥 네이비 반사 바닥 + 원근 시안 좌표 그리드 (레퍼런스 스팀 인디 톤)
    const floorTex = createFloorTextures();
    const floorGeo = new THREE.PlaneGeometry(24, 24);
    this.floorMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#091322'),
      alphaMap: floorTex.alphaMap,
      transparent: true,
      roughness: 0.82,
      metalness: 0.22,
      emissive: new THREE.Color('#06101f'),
      emissiveIntensity: 0.45,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, this.floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.set(0, -1.75, 0);
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    // 미세 시안 좌표 그리드 평면
    this.gridMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(CoordGridShader.uniforms),
      vertexShader: CoordGridShader.vertexShader,
      fragmentShader: CoordGridShader.fragmentShader,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.gridMesh = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), this.gridMat);
    this.gridMesh.rotation.x = -Math.PI / 2;
    this.gridMesh.position.set(0, -1.735, 0);
    this.scene.add(this.gridMesh);

    // 바닥 반사광 풀 (모노리스 아래 은은한 시안 반사 — 하드 경계 없음)
    const reflGeo = new THREE.PlaneGeometry(5.8, 5.8);
    this.floorGlowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#22f3ff'),
      map: floorTex.softGlow,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.floorGlow = new THREE.Mesh(reflGeo, this.floorGlowMat);
    this.floorGlow.rotation.x = -Math.PI / 2;
    this.floorGlow.position.set(0, -1.725, 0);
    this.scene.add(this.floorGlow);

    // 3) 벽 보스 전용 8분할 3D 발치 결계 고리
    this.wallRingGroup = new THREE.Group();
    this.wallSegs = [];
    const segArc = (TAU / 8) * 0.64;
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * TAU;
      const geo = new THREE.TorusGeometry(1.65, 0.045, 10, 18, segArc);
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ff8c52'),
        emissive: new THREE.Color('#ff5e2e'),
        emissiveIntensity: 2.0,
        roughness: 0.2,
        metalness: 0.5,
      });
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = Math.PI / 2;
      m.rotation.z = a0;
      this.wallRingGroup.add(m);
      this.wallSegs.push(m);
    }
    this.wallRingGroup.visible = false;
    this.scene.add(this.wallRingGroup);

    // 2D 5챕터 배경 크로스페이드 상태 (assets/bg/bg_01~05) + 2D VFX 텍스처 캐시 (assets/vfx/)
    this.bgTexLoader = new THREE.TextureLoader();
    this.bgTextures = {};
    this.chapterEnv = {};
    this.bgCurUrl = '';
    this.bgPrevUrl = '';
    this.bgFade = 1;
    this.runeFx = [];
    this.skillCine = null;
    this.skillSplit = 0;
    this.vfxTexCache = new Map();
    this.vfxPlaneGeo = new THREE.PlaneGeometry(1, 1);
    this.vfxQuadPool = [];
    this.crackDecals = [];
    this.scarBursts = [];
    this.coreAbsorbs = [];
    this.crackUniform = { value: 0 };
    // 피격 순간 얇은 외곽(림)만 용암 주황으로 0.045초 점등 — 메시 전체를 덮는 색 플래시 금지
    this.rimUniform = { value: 0 };
    this.rimT = 0;
    this.recoilKick = { x: 0, y: 0, vx: 0, vy: 0 };
    this.MAX_SHADER_SCARS = 20;
    this.scarVecs = Array.from({ length: 20 }, () => new THREE.Vector4(1, 0, 0, 0));
    this.scarTimes = new Float32Array(20);
    this.scarCountUni = { value: 0 };
    this.scarVecsUni = { value: this.scarVecs };
    this.scarWriteIdx = 0;
    this.hitCrackBoost = 0;
    this.preloadVfxTextures();

    // 4) 티어별 3D 배경 무대 프롭 (2D 배경 아레나를 가리지 않도록 숨김 유지)
    this.envRoot = new THREE.Group();
    this.envRoot.visible = false;
    this.scene.add(this.envRoot);
    this.envGroups = {};

    // 5) 다크 인더스트리얼 격리실 2D 배경 평면 (bg_01~05 / bg_title / bg_result_cctv)
    const bgGeo = new THREE.PlaneGeometry(1, 1);
    this.bgMatA = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: false, depthWrite: false, depthTest: true, fog: false, toneMapped: false });
    this.bgMatB = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, depthTest: true, fog: false, toneMapped: false });
    this.bgDimMat = new THREE.MeshBasicMaterial({ color: 0x05080f, transparent: true, opacity: 0, depthWrite: false, depthTest: true, fog: false, toneMapped: false });
    this.bgPlaneA = new THREE.Mesh(bgGeo, this.bgMatA);
    this.bgPlaneB = new THREE.Mesh(bgGeo, this.bgMatB);
    this.bgDimPlane = new THREE.Mesh(bgGeo, this.bgDimMat);
    this.bgPlaneA.position.set(0, 0, -24);
    this.bgPlaneB.position.set(0, 0, -23.9);
    this.bgDimPlane.position.set(0, 0, -22);
    this.bgPlaneA.renderOrder = -100;
    this.bgPlaneB.renderOrder = -99;
    this.bgDimPlane.renderOrder = -98;
    this.bgPlaneA.visible = false;
    this.bgPlaneB.visible = false;
    this.bgDimPlane.visible = false;
    this.scene.add(this.bgPlaneA, this.bgPlaneB, this.bgDimPlane);

    // 6) 3D 보스 보호막 오라 (10R 특수 보스)
    // 가장자리만 빛나는 에너지 막 (정면은 투명해 보스가 가려지지 않음)
    this.shieldMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color('#7fd0e6') }, uOpacity: { value: 0.35 }, uTime: { value: 0 } },
      vertexShader: `
        varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uOpacity; uniform float uTime;
        varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main() {
          float rim = pow(1.0 - clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0), 4.5);
          float band = 0.5 + 0.5 * sin(vP.y * 16.0 - uTime * 2.2);
          gl_FragColor = vec4(uColor, (rim * (0.8 + 0.4 * band) + 0.05 * band) * uOpacity);
        }`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1.24, 48, 32), this.shieldMat);
    this.shieldMesh.visible = false;
    this.scene.add(this.shieldMesh);

    // 7) #7 B-2: 보스 발밑 접지 그림자 + 뒤쪽 후광
    const shadCan = document.createElement('canvas'); shadCan.width = 256; shadCan.height = 256;
    const sc = shadCan.getContext('2d');
    const sg = sc.createRadialGradient(128, 128, 6, 128, 128, 124);
    sg.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    sg.addColorStop(0.55, 'rgba(0, 0, 0, 0.24)');
    sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sc.fillStyle = sg;
    sc.fillRect(0, 0, 256, 256);
    const shadTex = new THREE.CanvasTexture(shadCan);
    this.bossShadowMat = new THREE.MeshBasicMaterial({ map: shadTex, transparent: true, opacity: 0.52, depthWrite: false });
    this.bossShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.bossShadowMat);
    this.bossShadow.rotation.x = -Math.PI / 2;
    this.bossShadow.position.set(0, -1.73, 0);
    this.scene.add(this.bossShadow);

    const haloCan = document.createElement('canvas'); haloCan.width = 256; haloCan.height = 256;
    const hc = haloCan.getContext('2d');
    const hg = hc.createRadialGradient(128, 128, 6, 128, 128, 124);
    hg.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    hg.addColorStop(0.42, 'rgba(255, 255, 255, 0.35)');
    hg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    hc.fillStyle = hg;
    hc.fillRect(0, 0, 256, 256);
    const haloTex = new THREE.CanvasTexture(haloCan);
    this.bossHaloMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: new THREE.Color('#4fd8ff'),
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.bossHalo = new THREE.Sprite(this.bossHaloMat);
    this.bossHalo.position.set(0, 0, -0.6);
    this.scene.add(this.bossHalo);
    this.haloFlash = 0;

    this.bossReflectionGroup = new THREE.Group();
    this.bossReflectionMats = [];
    this.bossReflectionPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), -1.75);
    this.scene.add(this.bossReflectionGroup);

    // 기존 어두운 불투명 바닥은 숨기고 2D 배경 원형 아레나와 어우러지는 은은한 바닥 반사만 유지
    this.floorMesh.visible = false;
    this.gridMesh.visible = false;
    this.spotCone.visible = false;
    this.lampMesh.visible = false;

    // 1티어: 어두운 동굴 암석 기둥
    const rockEnv = new THREE.Group();
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#141922', roughness: 0.95, metalness: 0.08, flatShading: true });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const g = new THREE.CylinderGeometry(0.4 + i * 0.15, 0.8 + i * 0.2, 8.5, 6);
        const m = new THREE.Mesh(g, pillarMat);
        m.position.set(side * (4.4 + i * 1.1), 0.2, -3.2 - i * 1.3);
        m.rotation.z = side * (0.08 - i * 0.03);
        rockEnv.add(m);
      }
    }
    this.envGroups.rock = rockEnv;
    this.envRoot.add(rockEnv);

    // 2티어: 증기 금고 철골 배관
    const vaultEnv = new THREE.Group();
    const pipeMat = new THREE.MeshStandardMaterial({ color: '#2b2014', roughness: 0.45, metalness: 0.8 });
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14 - i * 0.02, 0.14 - i * 0.02, 16, 12), pipeMat);
      p.rotation.z = Math.PI / 2;
      p.position.set(0, 2.75 - i * 0.58, -3.5 - i * 0.6);
      vaultEnv.add(p);
    }
    this.envGroups.vault = vaultEnv;
    this.envRoot.add(vaultEnv);

    // 3티어: 티타늄 융합로 플라즈마 바닥 격자
    const sphereEnv = new THREE.Group();
    const grid = new THREE.PolarGridHelper(4.8, 12, 6, 48, '#38c8ff', '#1b4868');
    grid.position.set(0, -1.72, 0);
    grid.material.transparent = true;
    grid.material.opacity = 0.22;
    sphereEnv.add(grid);
    this.envGroups.sphere = sphereEnv;
    this.envRoot.add(sphereEnv);

    // 4티어: 흑요석 거신 화산 마그마 바닥 균열광 (부드러운 방사형 페이드)
    const crystalEnv = new THREE.Group();
    const magmaRing = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 7.2),
      new THREE.MeshBasicMaterial({
        color: '#ff4818',
        map: floorTex.softGlow,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    magmaRing.rotation.x = -Math.PI / 2;
    magmaRing.position.set(0, -1.72, 0);
    crystalEnv.add(magmaRing);
    this.envGroups.crystal = crystalEnv;
    this.envRoot.add(crystalEnv);

    // 5티어: 공허 모노리스 성운 빛기둥
    const monoEnv = new THREE.Group();
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#8f7bff',
      transparent: true,
      opacity: 0.075,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const pillarBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 11, 24, 1, true), beamMat);
    pillarBeam.position.set(0, 0.5, -2.5);
    monoEnv.add(pillarBeam);
    this.envGroups.monolith = monoEnv;
    this.envRoot.add(monoEnv);
  }

  buildGpuParticles() {
    const rng = mulberry32(9973);

    // 1) 심연의 별 (GPU 트윙클)
    const starN = 220;
    const sPos = new Float32Array(starN * 3);
    const sSize = new Float32Array(starN);
    const sPhase = new Float32Array(starN);
    const sSpeed = new Float32Array(starN);
    for (let i = 0; i < starN; i++) {
      sPos[i * 3] = (rng() - 0.5) * 24;
      sPos[i * 3 + 1] = (rng() - 0.5) * 14;
      sPos[i * 3 + 2] = -6 - rng() * 14;
      sSize[i] = 1.6 + rng() * 3.4;
      sPhase[i] = rng() * TAU;
      sSpeed[i] = 0.2 + rng() * 0.6;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    sGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
    sGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPhase, 1));
    sGeo.setAttribute('aSpeed', new THREE.BufferAttribute(sSpeed, 1));
    this.starsMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(GpuPointsShader.uniforms),
      vertexShader: GpuPointsShader.vertexShader,
      fragmentShader: GpuPointsShader.fragmentShader,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.starsMat.uniforms.uDrift.value = 0.0;
    this.starsMat.uniforms.uOpacity.value = 0.5;
    this.scene.add(new THREE.Points(sGeo, this.starsMat));

    // 2) 부유 먼지 · 불티 (GPU 드리프트)
    const dustN = 180;
    const dPos = new Float32Array(dustN * 3);
    const dSize = new Float32Array(dustN);
    const dPhase = new Float32Array(dustN);
    const dSpeed = new Float32Array(dustN);
    for (let i = 0; i < dustN; i++) {
      dPos[i * 3] = (rng() - 0.5) * 12;
      dPos[i * 3 + 1] = (rng() - 0.5) * 9;
      dPos[i * 3 + 2] = (rng() - 0.5) * 6;
      dSize[i] = 2.0 + rng() * 4.5;
      dPhase[i] = rng() * TAU;
      dSpeed[i] = 0.14 + rng() * 0.42;
    }
    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
    dGeo.setAttribute('aSize', new THREE.BufferAttribute(dSize, 1));
    dGeo.setAttribute('aPhase', new THREE.BufferAttribute(dPhase, 1));
    dGeo.setAttribute('aSpeed', new THREE.BufferAttribute(dSpeed, 1));
    this.dustMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(GpuPointsShader.uniforms),
      vertexShader: GpuPointsShader.vertexShader,
      fragmentShader: GpuPointsShader.fragmentShader,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustMat.uniforms.uDrift.value = 1.0;
    this.dustMat.uniforms.uOpacity.value = 0.42;
    this.scene.add(new THREE.Points(dGeo, this.dustMat));
  }

  buildDynamicPools() {
    // 1) #7 A-2: 3D 날카로운 에너지 샤드 (InstancedMesh — 둥근 돌멩이 대신 가산 발광 칼날 샤드)
    this.MAX_SHARDS = 96;
    const shardGeo = new THREE.TetrahedronGeometry(1, 0);
    const shardMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffffff'),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, this.MAX_SHARDS);
    this.shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shardMesh.count = 0;
    this.scene.add(this.shardMesh);

    // 1.5) v9.2.0: 묵직한 암석 파편 (라이트 받는 저폴리 록 — 가산 합성 샤드와 달리 실제 부피감)
    this.MAX_ROCKS = 44;
    this.rocks = [];
    const rockGeo = new THREE.IcosahedronGeometry(1, 0);
    this.rockMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#2b333d'),
    });
    this.rockMesh = new THREE.InstancedMesh(rockGeo, this.rockMat, this.MAX_ROCKS);
    this.rockMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.rockMesh.frustumCulled = false;
    this.rockMesh.count = 0;
    this.scene.add(this.rockMesh);

    // 2) 3D 발광 스파크(InstancedMesh — 속도 방향 스트레치 + Bloom)
    this.MAX_SPARKS = 320;
    const sparkGeo = new THREE.BoxGeometry(0.018, 0.018, 0.18);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffffff'),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, this.MAX_SPARKS);
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparkMesh.count = 0;
    this.scene.add(this.sparkMesh);

    // 2.5) #8 Part B-2: 직선 광선 칼날 빔 풀 (12개 · 양끝 바늘형 리본 + 3겹 코어/시안/오렌지)
    const mkNeedleGeo = (w) => {
      const g = new THREE.BufferGeometry();
      const hw = w * 0.5;
      // 4정점 다이아몬드(양끝 0.012 바늘, 중앙 hw)
      const tip = 0.006;
      const verts = new Float32Array([
        -0.5, -tip, 0,   0.0, -hw, 0,   0.5, -tip, 0,
        -0.5,  tip, 0,   0.0,  hw, 0,   0.5,  tip, 0,
      ]);
      const idx = [0, 1, 3, 1, 4, 3, 1, 2, 4, 2, 5, 4];
      g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      g.setIndex(idx);
      return g;
    };
    const coreGeo = mkNeedleGeo(0.055);
    const bodyGeo = mkNeedleGeo(0.14);
    const edgeGeo = mkNeedleGeo(0.24);
    this.beamPool = [];
    for (let i = 0; i < 12; i++) {
      const grp = new THREE.Group();
      const mkMat = (col) => new THREE.MeshBasicMaterial({
        color: new THREE.Color(col),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
        toneMapped: false,
      });
      const edgeMat = mkMat('#ff8a3d');
      const bodyMat = mkMat('#22f3ff');
      const coreMat = mkMat('#ffffff');
      const edgeMesh = new THREE.Mesh(edgeGeo, edgeMat);
      const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      edgeMesh.renderOrder = 21;
      bodyMesh.renderOrder = 22;
      coreMesh.renderOrder = 23;
      grp.add(edgeMesh, bodyMesh, coreMesh);
      grp.visible = false;
      this.scene.add(grp);
      this.beamPool.push({
        grp, edgeMat, bodyMat, coreMat,
        active: false, life: 0, maxLife: 0.11, len: 1, thick: 1,
      });
    }

    // 3) 3D 표면 정렬 약점 마커 풀 (최대 5개 · vfx_weakpoint_reticle + vfx_weakpoint_core, 밝은 배경 alpha/ 자동 전환)
    this.sealPool = [];
    for (let i = 0; i < 5; i++) {
      const grp = new THREE.Group();
      const reticleMat = new THREE.MeshBasicMaterial({
        map: this.getVfxTex('wpReticle', false),
        color: new THREE.Color('#ffffff'),
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        fog: false,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const coreMat = new THREE.MeshBasicMaterial({
        map: this.getVfxTex('wpCore', false),
        color: new THREE.Color('#ffffff'),
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        fog: false,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      const reticle = new THREE.Mesh(this.vfxPlaneGeo, reticleMat);
      reticle.scale.set(0.76, 0.76, 1);
      reticle.position.z = 0.012;
      reticle.renderOrder = 34;
      const core = new THREE.Mesh(this.vfxPlaneGeo, coreMat);
      core.scale.set(0.46, 0.46, 1);
      core.position.z = 0.004;
      core.renderOrder = 33;
      grp.add(core, reticle);
      grp.visible = false;
      this.scene.add(grp);
      this.sealPool.push({ grp, reticle, core, reticleMat, coreMat, brightMode: null });
    }

    // 3-B) 제로 GC 2D VFX 텍스처 평면 풀 (28장 재사용 · 참격/치명/관통/임팩트/충격파/스파크)
    this.vfxGroup = new THREE.Group();
    this.scene.add(this.vfxGroup);
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.getVfxTex('impactFlash', false),
        color: new THREE.Color('#ffffff'),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        fog: false,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(this.vfxPlaneGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 20;
      this.vfxGroup.add(mesh);
      this.vfxQuadPool.push({
        mesh, mat, active: false, life: 0, maxLife: 0.15,
        sx0: 1, sy0: 1, sx1: 1, sy1: 1, rot0: 0, rotSpd: 0,
        baseOpacity: 1, ease: 'out', age: 0,
      });
    }

    // 4) 3D 위성 칼날 풀 (최대 9기)
    this.orbitalPool = [];
    const orbBladeGeo = new THREE.ConeGeometry(0.055, 0.24, 4);
    orbBladeGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 9; i++) {
      const grp = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#eef6ff'),
        emissive: new THREE.Color('#7ceaff'),
        emissiveIntensity: 1.9,
        roughness: 0.15,
        metalness: 0.85,
      });
      const blade = new THREE.Mesh(orbBladeGeo, mat);
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 10, 8),
        new THREE.MeshBasicMaterial({
          color: '#7ceaff',
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      grp.add(blade, halo);
      grp.visible = false;
      this.scene.add(grp);
      this.orbitalPool.push({ grp, mat, halo });
    }

    // 5) 3D 관통 열선 레이저 빔 + 접점 화염 코어
    this.beamGroup = new THREE.Group();
    const beamOuterGeo = new THREE.CylinderGeometry(0.055, 0.09, 1, 10, 1, true);
    beamOuterGeo.translate(0, 0.5, 0);
    beamOuterGeo.rotateX(Math.PI / 2);
    this.beamOuterMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff7a30'),
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.beamOuter = new THREE.Mesh(beamOuterGeo, this.beamOuterMat);

    const beamCoreGeo = new THREE.CylinderGeometry(0.018, 0.026, 1, 8, 1, true);
    beamCoreGeo.translate(0, 0.5, 0);
    beamCoreGeo.rotateX(Math.PI / 2);
    this.beamCoreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fff9e8'),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.beamCore = new THREE.Mesh(beamCoreGeo, this.beamCoreMat);

    this.beamFlare = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 14, 12),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffda9e'),
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.beamGroup.add(this.beamOuter, this.beamCore, this.beamFlare);
    this.beamGroup.visible = false;
    this.scene.add(this.beamGroup);

    // 6) 일회성 3D VFX 컨테이너 (vfxGroup은 상단 3-B에서 생성 완료)
    this.craterGroup = new THREE.Group();
    this.crackGroup = new THREE.Group();
  }

  // ─────────────────────────────────────────────── 좌표 변환 (2D 화면 ↔ 3D 월드)
  worldHeightAtZ(z = 0) {
    const dist = Math.max(0.5, this.baseCamZ - z);
    return 2 * dist * Math.tan(THREE.MathUtils.degToRad(this.fov * 0.5));
  }

  pxToWorld(z = 0) {
    return this.worldHeightAtZ(z) / Math.max(1, this.h);
  }

  screenToWorld(sx, sy, z = 0, out = new THREE.Vector3()) {
    const k = this.pxToWorld(z);
    out.set((sx - this.w * 0.5) * k, -(sy - this.h * 0.5) * k, z);
    return out;
  }

  floorWorldY() {
    const k = this.pxToWorld(0);
    return -(this.cy + this.baseR * 0.96 - this.h * 0.5) * k;
  }

  setSize(w, h, dpr = 1) {
    this.w = Math.max(320, w);
    this.h = Math.max(260, h);
    this.dpr = Math.min(1.75, dpr || 1);

    this.gl.setPixelRatio(this.dpr);
    this.gl.setSize(this.w, this.h, false);
    this.canvas.style.width = this.w + 'px';
    this.canvas.style.height = this.h + 'px';

    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();

    this.composer.setPixelRatio(this.dpr);
    this.composer.setSize(this.w, this.h);
    this.bloomPass.setSize(Math.max(1, Math.floor(this.w * 0.5)), Math.max(1, Math.floor(this.h * 0.5)));

    if (this.starsMat) this.starsMat.uniforms.uPixelRatio.value = this.dpr;
    if (this.dustMat) this.dustMat.uniforms.uPixelRatio.value = this.dpr;

    // 2D 오버레이 캔버스 리사이즈
    const hudDpr = Math.min(2, dpr || 1);
    this.fxCanvas.width = Math.round(this.w * hudDpr);
    this.fxCanvas.height = Math.round(this.h * hudDpr);
    this.fxDpr = hudDpr;
  }

  layout(game) {
    this.cx = game.cx;
    this.cy = game.cy;
    this.baseR = game.baseR;
    this.shape = game.shape;
  }

  // ─────────────────────────────────────────────── 20종 보스 GLB 비동기 로드 · 캐시 · 정규화
  loadGlbTemplate(url) {
    if (!url) return Promise.resolve(null);
    if (this.glbTemplates.has(url)) return Promise.resolve(this.glbTemplates.get(url));
    if (this.glbLoading.has(url)) return this.glbLoading.get(url);
    const p = this.gltfLoader.loadAsync(url).then((gltf) => {
      const root = gltf.scene || (gltf.scenes && gltf.scenes[0]);
      if (!root) return null;
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const maxDim = Math.max(0.1, size.x, size.y, size.z);
      const tmpl = { scene: root, center, size, maxDim };
      this.glbTemplates.set(url, tmpl);
      this.glbLoading.delete(url);
      return tmpl;
    }).catch(() => {
      this.glbLoading.delete(url);
      return null;
    });
    this.glbLoading.set(url, p);
    return p;
  }

  preloadGlb(url) {
    if (!url || this.glbTemplates.has(url) || this.glbLoading.has(url)) return;
    this.loadGlbTemplate(url);
  }

  createBoss3DFromGlb(tmpl, tier, spec) {
    const group = new THREE.Group();
    const cloned = tmpl.scene.clone(true);
    const normScale = 1.98 / tmpl.maxDim;
    cloned.position.set(-tmpl.center.x * normScale, -tmpl.center.y * normScale, -tmpl.center.z * normScale);
    cloned.scale.setScalar(normScale);
    // assets/models/README.md 스펙: Y-up, -Z 전면 → 카메라(+Z)를 향하도록 Y축 180° 회전
    const inner = new THREE.Group();
    inner.rotation.y = Math.PI;
    inner.add(cloned);
    group.add(inner);

    const bodyMats = [];
    let hitMesh = null;
    let bestVerts = -1;
    cloned.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const clonedMats = mats.map((m) => {
          const nm = m.clone();
          nm.side = THREE.DoubleSide; // 2분할 ClippingPlane 절단 시 내부 비어 보임 방지
          if (nm.isMeshStandardMaterial) {
            nm.envMapIntensity = 1.5;
            if (nm.color) nm.color.multiplyScalar(0.54); // 옵시디언 흑체 명도 대비 확보
            if (!nm.emissive) nm.emissive = new THREE.Color(0x000000);
            nm._baseEmissive = nm.emissive.clone();
            nm._baseEmissiveIntensity = nm.emissiveIntensity || 0;
            const crackUni = this.crackUniform;
            const rimUni = this.rimUniform;
            const scarCountUni = this.scarCountUni;
            const scarVecsUni = this.scarVecsUni;
            nm.customProgramCacheKey = () => 'monolith_crack_v2';
            nm.onBeforeCompile = (shader) => {
              shader.uniforms.uCrack = crackUni;
              shader.uniforms.uRim = rimUni;
              shader.uniforms.uScarCount = scarCountUni;
              shader.uniforms.uScar = scarVecsUni;
              shader.vertexShader = shader.vertexShader
                .replace('#include <common>', '#include <common>\nvarying vec3 vLocalPos;\nvarying vec3 vViewNrm;')
                .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocalPos = position;\nvViewNrm = normalize(normalMatrix * normal);');
              shader.fragmentShader = shader.fragmentShader
                .replace('#include <common>', `#include <common>
varying vec3 vLocalPos; varying vec3 vViewNrm;
uniform float uCrack; uniform float uRim; uniform int uScarCount; uniform vec4 uScar[20];
float crackPattern(vec3 p){
  vec3 q = p * 4.2;
  float a = abs(sin(q.x*2.1 + q.y*1.7 + sin(q.z*3.0)));
  float b = abs(sin(q.y*2.6 - q.z*2.2 + cos(q.x*2.5)));
  float c = abs(sin(q.z*1.9 + q.x*2.8));
  return smoothstep(0.045*uCrack, 0.0, min(a, min(b, c)));
}`)
                .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float frontMask = smoothstep(0.0, 0.25, max(dot(normalize(vViewNrm), vec3(0.0, 0.0, 1.0)), 0.0));
if (uCrack > 0.001) {
  float cr = crackPattern(vLocalPos);
  // v9.2.0: 균열 발광을 밝기 클램프 + 열색(오렌지→백열) 그레이딩으로 강화 (과노출 방지)
  float heat = clamp(uCrack, 0.0, 2.0);
  vec3 glow = mix(vec3(1.0, 0.22, 0.01), vec3(1.0, 0.48, 0.14), smoothstep(0.35, 1.75, heat));
  float edge = 0.55 + 0.45 * frontMask;
  totalEmissiveRadiance += glow * cr * edge * min(2.05, 0.7 + heat * 0.92);
}
if (uRim > 0.001) {
  // 피격 미세 림라이트: 실루엣 외곽만 용암 주황으로 살짝 점등
  float rimF = pow(1.0 - clamp(dot(normalize(vViewNrm), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 2.6);
  totalEmissiveRadiance += vec3(1.0, 0.36, 0.03) * rimF * uRim * 0.85;
}
if (uScarCount > 0 && frontMask > 0.01) {
  float wob = sin(vLocalPos.x * 16.0 + vLocalPos.y * 13.0) * 0.006;
  for (int i = 0; i < 20; i++) {
    if (i >= uScarCount) break;
    vec4 sc = uScar[i];
    vec2 nrm = normalize(sc.xy + vec2(1e-5, 0.0));
    float band = abs(dot(vLocalPos.xy, nrm) - sc.z + wob);
    float aa = max(0.0024, fwidth(band) * 1.1);
    float line = 1.0 - smoothstep(0.0036, 0.0036 + aa, band);
    float hot = clamp((sc.w - 0.45) / 0.65, 0.0, 1.0);
    vec3 col = mix(vec3(1.0, 0.30, 0.0), vec3(1.0, 0.70, 0.42), hot);
    totalEmissiveRadiance += col * line * frontMask * min(2.4, 0.55 + sc.w * 0.75 + uCrack * 0.3);
  }
}`);
            };
          }
          bodyMats.push(nm);
          return nm;
        });
        obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];
        obj.castShadow = true;
        obj.receiveShadow = true;
        const vCount = obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position
          ? obj.geometry.attributes.position.count : 0;
        if (vCount > bestVerts) { bestVerts = vCount; hitMesh = obj; }
      }
    });

    return {
      group,
      hitMesh,
      bodyMats,
      coreMats: [],
      gyroRings: [],
      armorPlates: [],
      orbitShards: [],
      steamNozzles: [],
      floaters: [],
      isGlb: true,
      modelId: spec ? spec.id : '',
      dispose() {
        for (const m of bodyMats) {
          if (m && m.dispose) m.dispose();
        }
      },
    };
  }

  // ─────────────────────────────────────────────── 보스 3D 준비 및 티어 분위기 전환 (20종 GLB 우선 로드 + 절차적 즉시 폴백)
  prepare(game) {
    const t = game.target;
    if (!t) return;
    const spec = t.model || bossModelSpec(t.round, t.trial);
    const key = `${t.seed}:${spec.id}`;
    if (key === this.meshKey && this.boss3D) {
      if (t.stage !== this.lastStage) {
        this.syncStageDamage(t, game);
        this.lastStage = t.stage;
      }
      return;
    }
    const wasEmpty = !this.meshKey;
    this.meshKey = key;
    this.activeModelId = spec.id;
    this.lastStage = t.stage || 0;
    const genId = ++this._bossGenId;

    // 이전 보스 & 절단 상태 정리
    this.clearSplit();
    this.clearCracksAndCraters();
    this.clearVfxMeshes();
    this.popups = [];
    this.sparks = [];
    this.shards = [];
    this.fallingPlates = [];
    if (this.boss3D) {
      this.bossContainer.remove(this.boss3D.group);
      this.boss3D.dispose();
      this.boss3D = null;
    }

    const rng = mulberry32(t.seed);
    const cached = this.glbTemplates.get(spec.glb);
    if (cached) {
      this.boss3D = this.createBoss3DFromGlb(cached, t.tier, spec);
    } else {
      // GLB 스트리밍 동안 0프레임 지연을 위해 절차적 메시 즉시 표시 후 로드 완료 시 무중단 교체!
      this.boss3D = buildBoss3D(THREE, t.tier, t.seed, rng);
      this.loadGlbTemplate(spec.glb).then((tmpl) => {
        if (!tmpl || genId !== this._bossGenId || this.meshKey !== key) return;
        const old = this.boss3D;
        if (old) {
          old.group.remove(this.craterGroup);
          old.group.remove(this.crackGroup);
          this.bossContainer.remove(old.group);
          old.dispose();
        }
        this.boss3D = this.createBoss3DFromGlb(tmpl, t.tier, spec);
        this.bossContainer.add(this.boss3D.group);
        this.rebuildBossReflection();
        this.boss3D.group.add(this.craterGroup);
        this.boss3D.group.add(this.crackGroup);
      });
    }
    this.bossContainer.add(this.boss3D.group);
    this.rebuildBossReflection();
    this.boss3D.group.add(this.craterGroup);
    this.boss3D.group.add(this.crackGroup);

    // 다음 구간 보스 GLB 선제 프리로드 (전환 지연 0ms)
    this.preloadGlb(bossModelSpec(t.round + 1, null).glb);
    this.preloadGlb(bossModelSpec(t.round + 3, null).glb);

    if (!wasEmpty || this.yawPhase == null) this.yawPhase = rng() * TAU;

    this.applyTierAtmosphere(t.tier);
    this.syncStageDamage(t, game);
  }

  rebuildBossReflection() {
    if (!this.bossReflectionGroup) return;
    while (this.bossReflectionGroup.children.length) {
      this.bossReflectionGroup.remove(this.bossReflectionGroup.children[0]);
    }
    for (const m of this.bossReflectionMats) {
      if (m && m.dispose) m.dispose();
    }
    this.bossReflectionMats = [];
    if (!this.boss3D || !this.boss3D.group) return;
    const refl = this.boss3D.group.clone(true);
    refl.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const cloned = mats.map((m) => {
          const rm = m.clone();
          rm.transparent = true;
          rm.opacity = 0.12;
          rm.depthWrite = false;
          rm.clippingPlanes = [this.bossReflectionPlane];
          this.bossReflectionMats.push(rm);
          return rm;
        });
        obj.material = Array.isArray(obj.material) ? cloned : cloned[0];
        obj.castShadow = false;
        obj.receiveShadow = false;
      }
    });
    this.bossReflectionGroup.add(refl);
  }

  applyTierAtmosphere(tier) {
    const kind = tier.shape;
    this.activeTierShape = kind;
    for (const [k, grp] of Object.entries(this.envGroups)) {
      grp.visible = k === kind;
    }
    this.starsMat.uniforms.uColor.value.copy(new THREE.Color('#b8c3d4'));
    this.starsMat.uniforms.uOpacity.value = 0.14;
    if (this.gridMat) {
      this.gridMat.uniforms.uColor.value.set('#c4ccd9');
    }

    // 다크 인더스트리얼 격리실 팔레트 (bg_01~05 매칭)
    const bgHex = {
      rock: '#070c16',
      vault: '#08111c',
      sphere: '#0a0f1a',
      crystal: '#120a10',
      monolith: '#090714',
    }[kind] || '#070c16';
    this.scene.background.set(bgHex);
    this.scene.fog.color.set(bgHex);
  }

  // 챕터 배경의 광원색·반사를 보스에 입힌다 (균열·참격 자국의 주황은 파괴 표시라 그대로 둔다)
  applyChapterLight(ch) {
    const l = ch.light;
    if (this.lightChapterId !== ch.id) {
      this.lightChapterId = ch.id;
      for (const c of [
        this.rimLight.color, this.underLight.color, this.floorGlowMat.color,
        this.dustMat.uniforms.uColor.value, this.coneMat.uniforms.uColor.value,
      ]) c.set(l.accent);
      for (const c of [this.rimWarm.color, this.spotLight.color, this.hemiLight.color]) c.set(l.soft);
      this.shieldMat.uniforms.uColor.value.set(l.shield);
    }
    if (!this.chapterEnv[ch.id]) this.chapterEnv[ch.id] = this.bakeChapterEnv(l);
    this.scene.environment = this.chapterEnv[ch.id];
  }

  // 반사용 방의 조명만 챕터 색으로 물들여 환경맵으로 굽는다 (배경 그림은 너무 어두워 반사 광원으로 못 씀)
  bakeChapterEnv(l) {
    const tint = new THREE.Color(l.soft).lerp(new THREE.Color(l.accent), 0.4);
    const room = new RoomEnvironment();
    const seen = new Set();
    room.traverse((o) => {
      if (o.isLight) o.color.multiply(tint);
      const m = o.material;
      if (m && m.emissive && !seen.has(m)) { seen.add(m); m.emissive.multiply(tint); }
    });
    const pmrem = new THREE.PMREMGenerator(this.gl);
    const tex = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
    return tex;
  }

  // 체력 단계에 따른 3D 깊이감 분화구 생성 + 2티어 증기 금고 장갑판 물리 탈락
  syncStageDamage(t, game) {
    if (!this.boss3D) return;
    const stage = clamp(t.stage | 0, 0, 4);
    const rng = mulberry32(t.seed ^ 0x77e1);

    // 1) 깊이감 있는 3D 분화구 (구멍)
    const targetCraters = [0, 1, 2, 3, 4][stage] || 0;
    while (this.craters3D.length < targetCraters) {
      const idx = this.craters3D.length;
      const th = (idx * 1.9 + rng() * 0.9) - 1.2;
      const ph = (rng() - 0.5) * 1.1;
      const dir = new THREE.Vector3(Math.sin(th) * Math.cos(ph), Math.sin(ph), Math.cos(th) * Math.cos(ph)).normalize();
      this.spawnCrater3D(dir, 0.14 + rng() * 0.08, t.tier);
    }

    // 2) 2티어(증기 금고) 장갑판 물리 탈락
    if (this.boss3D.armorPlates.length && stage > 0) {
      const wantDetached = Math.min(this.boss3D.armorPlates.length, stage * 2);
      let detachedCount = this.boss3D.armorPlates.filter((p) => p.detached).length;
      for (const pl of this.boss3D.armorPlates) {
        if (detachedCount >= wantDetached) break;
        if (pl.detached) continue;
        this.detachArmorPlate(pl, game);
        detachedCount++;
      }
    }
  }

  spawnCrater3D(localDir, radius, tier) {
    if (!this.boss3D || !this.boss3D.hitMesh) return;
    // 본체 표면까지의 정확한 로컬 반경 구하기
    this.boss3D.group.updateMatrixWorld(true);
    const invMat = new THREE.Matrix4().copy(this.boss3D.group.matrixWorld).invert();
    const originLocal = localDir.clone().multiplyScalar(2.4);
    const dirLocal = localDir.clone().negate();

    // 로컬 공간에서 직접 광선 발사
    const worldOrigin = originLocal.clone().applyMatrix4(this.boss3D.group.matrixWorld);
    const worldTarget = new THREE.Vector3(0, 0, 0).applyMatrix4(this.boss3D.group.matrixWorld);
    const worldDir = worldTarget.sub(worldOrigin).normalize();
    this._raycaster.set(worldOrigin, worldDir);
    const hits = this._raycaster.intersectObject(this.boss3D.hitMesh, false);

    let pos = localDir.clone().multiplyScalar(0.86);
    let normal = localDir.clone().normalize();
    if (hits.length > 0) {
      pos = hits[0].point.clone().applyMatrix4(invMat);
      if (hits[0].face) normal = hits[0].face.normal.clone().normalize();
    }

    const cGrp = new THREE.Group();
    cGrp.position.copy(pos);
    cGrp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);

    // 오목 음영 + 내부 균열 발광 프로시저럴 텍스처 (볼록한 원판 대신 깊게 패인 동굴/균열감)
    const cCan = document.createElement('canvas');
    cCan.width = 128; cCan.height = 128;
    const cc = cCan.getContext('2d');
    const cx = 64, cy = 64;
    // 외곽 오목 그림자 (표면으로 부드럽게 녹아듦)
    const ao = cc.createRadialGradient(cx, cy, 18, cx, cy, 62);
    ao.addColorStop(0, 'rgba(2,2,4,0.98)');
    ao.addColorStop(0.55, 'rgba(6,4,6,0.92)');
    ao.addColorStop(0.82, 'rgba(14,10,12,0.45)');
    ao.addColorStop(1, 'rgba(0,0,0,0)');
    cc.fillStyle = ao;
    cc.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const rr = 52 + Math.sin(i * 3.7 + pos.x * 9) * 9;
      if (i === 0) cc.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      else cc.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    cc.closePath();
    cc.fill();

    // 깊은 구멍 안쪽의 어두운 틈
    const pit = cc.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, 38);
    pit.addColorStop(0, '#010102');
    pit.addColorStop(0.75, '#070508');
    pit.addColorStop(1, 'rgba(0,0,0,0)');
    cc.fillStyle = pit;
    cc.beginPath(); cc.arc(cx, cy, 38, 0, TAU); cc.fill();

    const craterTex = new THREE.CanvasTexture(cCan);
    craterTex.colorSpace = THREE.SRGBColorSpace;

    // 1) 표면에 밀착된 오목 음영 데칼 (polygonOffset으로 Z-fighting 방지)
    const cavityGeo = new THREE.PlaneGeometry(radius * 2.5, radius * 2.5);
    const cavityMat = new THREE.MeshBasicMaterial({
      map: craterTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const cavity = new THREE.Mesh(cavityGeo, cavityMat);
    cavity.position.z = 0.004;

    // 2) 안쪽으로 패인 원뿔형 깊은 어둠 + 바닥 용융 불씨 (BackSide로 오목한 3D 깊이감 형성)
    const pitGeo = new THREE.ConeGeometry(radius * 0.68, radius * 0.62, 10, 1, true);
    pitGeo.rotateX(Math.PI / 2);
    const pitMat = new THREE.MeshBasicMaterial({
      color: '#030205',
      side: THREE.BackSide,
    });
    const pitMesh = new THREE.Mesh(pitGeo, pitMat);
    pitMesh.position.z = -radius * 0.26;

    // 3) 구멍 심부에서 은은하게 새어 나오는 내부 발광 (볼록하지 않고 중심부만 어둡게 타오름)
    const lavaGeo = new THREE.CircleGeometry(radius * 0.36, 10);
    const lavaMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(tier.shape === 'sphere' ? '#3ac8e8' : tier.shape === 'monolith' ? '#8c72e8' : '#e05818'),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const lava = new THREE.Mesh(lavaGeo, lavaMat);
    lava.position.z = 0.006;

    cGrp.add(pitMesh, cavity, lava);
    this.craterGroup.add(cGrp);
    this.craters3D.push({ grp: cGrp, lavaMat, geos: [cavityGeo, pitGeo, lavaGeo], mats: [cavityMat, pitMat, lavaMat, craterTex] });
  }

  detachArmorPlate(plateInfo, game) {
    if (plateInfo.detached) return;
    plateInfo.detached = true;
    const m = plateInfo.mesh;
    m.updateMatrixWorld(true);
    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    const worldScale = new THREE.Vector3();
    m.matrixWorld.decompose(worldPos, worldQuat, worldScale);

    // 보스 그룹에서 분리해 씬 월드의 물리 낙하 오브젝트로 전환
    this.boss3D.group.remove(m);
    m.position.copy(worldPos);
    m.quaternion.copy(worldQuat);
    m.scale.copy(worldScale);
    this.scene.add(m);

    const outDir = worldPos.clone().sub(this.bossContainer.position).normalize();
    if (outDir.lengthSq() < 0.01) outDir.set(Math.random() - 0.5, 0.5, 1).normalize();
    this.fallingPlates.push({
      mesh: m,
      vx: outDir.x * (2.6 + Math.random() * 2.2),
      vy: 1.8 + Math.random() * 2.0,
      vz: outDir.z * (1.5 + Math.random() * 1.8) + 0.8,
      rx: (Math.random() - 0.5) * 9,
      ry: (Math.random() - 0.5) * 9,
      rz: (Math.random() - 0.5) * 9,
      life: 2.2,
      maxLife: 2.2,
    });
  }

  // ─────────────────────────────────────────────── #7 A-3: 처치(막타) 전용 실시간 3D 메시 절단 (재합체 금지, 갈라진 채 소멸)
  triggerSplit3D(ev, game) {
    if (!this.boss3D) return;
    if (this.splitState) return;
    this.clearSplit();

    const x1 = ev && ev.x1 != null ? ev.x1 : this.cx - this.baseR * 1.6;
    const y1 = ev && ev.y1 != null ? ev.y1 : this.cy + this.baseR * 0.35;
    const x2 = ev && ev.x2 != null ? ev.x2 : this.cx + this.baseR * 1.6;
    const y2 = ev && ev.y2 != null ? ev.y2 : this.cy - this.baseR * 0.35;

    const p1 = this.screenToWorld(x1, y1, 0);
    const p2 = this.screenToWorld(x2, y2, 0);
    const mid = p1.clone().add(p2).multiplyScalar(0.5);
    const dir = p2.clone().sub(p1);
    if (dir.lengthSq() < 0.0001) dir.set(1, 0, 0);
    dir.normalize();
    const normal = new THREE.Vector3(-dir.y, dir.x, 0).normalize();

    const planeA = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, mid);
    const planeB = new THREE.Plane().setFromNormalAndCoplanarPoint(normal.clone().negate(), mid);

    const clonedMats = [];
    const cloneHalf = (plane) => {
      const clone = this.boss3D.group.clone(true);
      clone.traverse((obj) => {
        if (obj.isMesh && obj.material) {
          const m = obj.material.clone();
          m.clippingPlanes = [plane];
          m.clipShadows = true;
          m.transparent = true;
          m._baseOpacity = m.opacity != null ? m.opacity : 1.0;
          m.needsUpdate = true;
          obj.material = m;
          clonedMats.push(m);
        }
      });
      return clone;
    };

    const halfA = new THREE.Group();
    const halfB = new THREE.Group();
    halfA.position.copy(this.bossContainer.position);
    halfA.rotation.copy(this.bossContainer.rotation);
    halfA.scale.copy(this.bossContainer.scale);
    halfB.position.copy(this.bossContainer.position);
    halfB.rotation.copy(this.bossContainer.rotation);
    halfB.scale.copy(this.bossContainer.scale);

    halfA.add(cloneHalf(planeA));
    halfB.add(cloneHalf(planeB));

    const tier = game.target ? game.target.tier : tierForRound(game.round);
    const capR = Math.max(0.7, Math.min(this.shape.rx, this.shape.ry) * this.pxToWorld(0) * 0.84);
    const capGeo = new THREE.PlaneGeometry(capR * 2.0, capR * 2.0);
    const capMat = new THREE.ShaderMaterial({
      uniforms: {
        uHot: { value: 1.0 },
        uColorA: { value: new THREE.Color('#fff9e4') },
        uColorB: { value: new THREE.Color(tier.shape === 'crystal' ? '#ff9442' : '#4fd8ff') },
        uColorC: { value: new THREE.Color('#ffd166') },
      },
      vertexShader: CutCapShader.vertexShader,
      fragmentShader: CutCapShader.fragmentShader,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const capA = new THREE.Mesh(capGeo, capMat);
    capA.position.copy(mid);
    capA.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    const capB = new THREE.Mesh(capGeo, capMat);
    capB.position.copy(mid);
    capB.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal.clone().negate());

    this.splitGroup.add(halfA, halfB, capA, capB);
    this.bossContainer.visible = false;

    const isOk = !!(ev && ev.overkill);
    const dur = isOk ? 0.13 : 0.78;
    this.splitState = {
      halfA, halfB, capA, capB, capGeo, capMat, clonedMats,
      planeA, planeB, mid, normal,
      basePos: this.bossContainer.position.clone(),
      baseRotZ: this.bossContainer.rotation.z,
      life: dur,
      max: dur,
      gap: isOk ? 1.25 : 1.65,
    };
  }

  clearSplit() {
    if (!this.splitState) return;
    const s = this.splitState;
    this.splitGroup.remove(s.halfA, s.halfB, s.capA, s.capB);
    s.capGeo.dispose();
    s.capMat.dispose();
    for (const m of s.clonedMats) m.dispose();
    this.splitState = null;
  }

  clearCracksAndCraters() {
    this.hitCrackBoost = 0;
    if (this.crackUniform) this.crackUniform.value = 0;
    if (this.scarCountUni) this.scarCountUni.value = 0;
    this.scarWriteIdx = 0;
    if (this.scarTimes) this.scarTimes.fill(0);
    for (const c of this.craters3D) {
      this.craterGroup.remove(c.grp);
      c.geos.forEach((g) => g.dispose());
      c.mats.forEach((m) => m.dispose());
    }
    this.craters3D = [];
    for (const cr of this.cracks3D) {
      this.crackGroup.remove(cr.line);
      cr.geo.dispose();
      cr.mat.dispose();
    }
    this.cracks3D = [];
    // vfx_weakpoint_crack 표면 데칼 정리 (공유 vfxPlaneGeo는 dispose 금지!)
    for (const dc of this.crackDecals) {
      this.crackGroup.remove(dc.mesh);
      dc.mat.dispose();
    }
    this.crackDecals = [];
  }

  clearVfxMeshes() {
    for (const r of this.rings) { this.vfxGroup.remove(r.mesh); r.geo.dispose(); r.mat.dispose(); }
    this.rings = [];
    for (const s of this.slashes) { this.vfxGroup.remove(s.mesh); s.geo.dispose(); s.mat.dispose(); }
    this.slashes = [];
    for (const l of this.lightning) { this.vfxGroup.remove(l.line); l.geo.dispose(); l.mat.dispose(); }
    this.lightning = [];
    for (const sm of this.smokes) { this.vfxGroup.remove(sm.mesh); sm.geo.dispose(); sm.mat.dispose(); }
    this.smokes = [];
    for (const fp of this.fallingPlates) this.scene.remove(fp.mesh);
    this.fallingPlates = [];
    for (const q of this.vfxQuadPool) {
      q.active = false;
      q.life = 0;
      q.mesh.visible = false;
    }
  }

  // ─────────────────────────────────────────────── 2D VFX 텍스처 로더 & 제로 GC 평면 풀 (assets/vfx/)
  getVfxTex(key, useAlpha = false) {
    const cacheKey = `${useAlpha ? 'a:' : ''}${key}`;
    if (this.vfxTexCache.has(cacheKey)) return this.vfxTexCache.get(cacheKey);
    const url = useAlpha ? (ASSETS.vfxAlpha && ASSETS.vfxAlpha[key]) : (ASSETS.vfx && ASSETS.vfx[key]);
    if (!url) return null;
    const t = this.bgTexLoader.load(`${url}?v=20261207v43`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    this.vfxTexCache.set(cacheKey, t);
    return t;
  }

  preloadVfxTextures() {
    if (!ASSETS) return;
    if (ASSETS.bg) {
      if (ASSETS.bg.title) this.getBgTexture(ASSETS.bg.title);
      if (ASSETS.bg.resultCctv) this.getBgTexture(ASSETS.bg.resultCctv);
    }
    if (CHAPTERS && CHAPTERS[0] && CHAPTERS[0].bg) this.getBgTexture(CHAPTERS[0].bg);
    if (!ASSETS.vfx) return;
    for (const key of Object.keys(ASSETS.vfx)) this.getVfxTex(key, false);
    if (ASSETS.vfxAlpha) {
      for (const key of Object.keys(ASSETS.vfxAlpha)) this.getVfxTex(key, true);
    }
  }

  spawnVfxQuad(texKey, opts = {}) {
    if (!this.vfxQuadPool.length) return null;
    let slot = null;
    for (let i = 0; i < this.vfxQuadPool.length; i++) {
      if (!this.vfxQuadPool[i].active) { slot = this.vfxQuadPool[i]; break; }
    }
    if (!slot) {
      // 가장 오래된 활성 슬롯 재사용
      slot = this.vfxQuadPool.reduce((a, b) => (a.life < b.life ? a : b));
    }
    const tex = this.getVfxTex(texKey, !!opts.alpha);
    if (!tex) return null;
    slot.active = true;
    slot.life = opts.life || 0.16;
    slot.maxLife = slot.life;
    slot.sx0 = opts.sx0 != null ? opts.sx0 : (opts.s0 != null ? opts.s0 : 1);
    slot.sy0 = opts.sy0 != null ? opts.sy0 : (opts.s0 != null ? opts.s0 : 1);
    slot.sx1 = opts.sx1 != null ? opts.sx1 : (opts.s1 != null ? opts.s1 : slot.sx0);
    slot.sy1 = opts.sy1 != null ? opts.sy1 : (opts.s1 != null ? opts.s1 : slot.sy0);
    slot.rot0 = opts.rot || 0;
    slot.rotSpd = opts.rotSpd || 0;
    slot.baseOpacity = opts.opacity != null ? opts.opacity : 1;
    slot.ease = opts.ease || 'out';

    slot.mat.map = tex;
    slot.mat.color.set(opts.color || '#ffffff');
    slot.mat.blending = opts.alpha ? THREE.NormalBlending : THREE.AdditiveBlending;
    slot.mat.opacity = slot.baseOpacity;
    slot.mat.needsUpdate = true;

    slot.mesh.position.set(opts.x || 0, opts.y || 0, opts.z != null ? opts.z : 1.05);
    slot.mesh.rotation.set(0, 0, slot.rot0);
    slot.mesh.scale.set(slot.sx0, slot.sy0, 1);
    slot.mesh.renderOrder = opts.renderOrder || 20;
    slot.mesh.visible = true;
    return slot;
  }

  /** #8 Part B-2: 직선 광선 칼날 빔 스폰 (양끝 바늘형 + 3겹 + 길이 1.35배) */
  spawnBeam3D(x1, y1, x2, y2, opts = {}) {
    if (!this.beamPool || !this.beamPool.length) return;
    const p1 = this.screenToWorld(x1, y1, 1.08);
    const p2 = this.screenToWorld(x2, y2, 1.08);
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const rawLen = Math.hypot(dx, dy);
    const len = clamp(rawLen * 1.18, 1.4, 7.2) * (opts.scale || 1);
    const ang = rawLen > 0.001 ? Math.atan2(dy, dx) : (opts.rot || 0);

    let slot = null;
    for (let i = 0; i < this.beamPool.length; i++) {
      if (!this.beamPool[i].active) { slot = this.beamPool[i]; break; }
    }
    if (!slot) {
      slot = this.beamPool.reduce((a, b) => (a.life < b.life ? a : b), this.beamPool[0]);
    }
    slot.active = true;
    slot.life = opts.life || 0.11;
    slot.maxLife = slot.life;
    slot.len = len;
    slot.thick = opts.thick || 0.5;
    slot.coreMat.color.set(opts.coreColor || '#ffffff');
    slot.bodyMat.color.set(opts.bodyColor || '#ff5500');
    slot.edgeMat.color.set(opts.edgeColor || '#ff7a00');
    slot.grp.position.set((p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5, 1.08);
    slot.grp.rotation.set(0, 0, ang);
    slot.grp.scale.set(len, slot.thick, 1);
    slot.grp.visible = true;
  }

  /** #8 Part C: 실제 참격 각도·오프셋을 보스 로컬 좌표계 검흔 유니폼 배열에 기록 */
  pushSurfaceScar(x1, y1, x2, y2, heavy = false) {
    if (!this.boss3D || !this.boss3D.group || !this.scarVecs) return;
    this.boss3D.group.updateMatrixWorld(true);
    const w1 = this.screenToWorld(x1, y1, 0);
    const w2 = this.screenToWorld(x2, y2, 0);
    const l1 = this.boss3D.group.worldToLocal(w1.clone());
    const l2 = this.boss3D.group.worldToLocal(w2.clone());
    const dx = l2.x - l1.x;
    const dy = l2.y - l1.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.01) return;
    const nx = -dy / len;
    const ny = dx / len;
    const mx = (l1.x + l2.x) * 0.5;
    const my = (l1.y + l2.y) * 0.5;
    const offset = mx * nx + my * ny;

    const cap = Math.min(this.MAX_SHADER_SCARS, BALANCE.scarMaxVisible || 8);
    const idx = this.scarWriteIdx % cap;
    this.scarWriteIdx = (this.scarWriteIdx + 1) % cap;
    this.scarVecs[idx].set(nx, ny, offset, heavy ? 1.1 : 0.9);
    this.scarTimes[idx] = 0.55;
    if (this.scarCountUni.value < cap) {
      this.scarCountUni.value += 1;
    }
  }

  /** 타격 순간 십자 성광 플래시 (vfx_impact_flash: 90~120ms) */
  spawnImpactFlash3D(sx, sy, scale = 1, color = '#ffffff') {
    const wp = this.screenToWorld(sx, sy, 1.16);
    const base = 1.65 * scale;
    this.spawnVfxQuad('impactFlash', {
      x: wp.x, y: wp.y, z: 1.16,
      s0: base * 0.62, s1: base * 1.24,
      rot: (Math.random() - 0.5) * 0.45,
      life: 0.115,
      color,
      opacity: 0.98,
      renderOrder: 24,
    });
  }

  /** 방사형 스파크 버스트 (vfx_sparks_additive: 220~320ms) */
  spawnSparksBurst3D(sx, sy, scale = 1, color = '#ffffff') {
    const wp = this.screenToWorld(sx, sy, 1.02);
    const base = 1.9 * scale;
    this.spawnVfxQuad('sparks', {
      x: wp.x, y: wp.y, z: 1.02,
      s0: base * 0.48, s1: base * 1.48,
      rot: Math.random() * TAU,
      rotSpd: (Math.random() - 0.5) * 0.8,
      life: 0.26,
      color,
      opacity: 0.92,
      renderOrder: 19,
    });
  }

  // ─────────────────────────────────────────────── 게임 이벤트 → 3D 연출
  burst(events, game) {
    for (const ev of events) {
      switch (ev.type) {
        case 'slash': this.addSlash(ev); break;
        case 'cut': this.addCut(ev, game); break;
        case 'overkill': this.addOverkill(ev, game); break;
        case 'runeSkill': this.addRuneSkill(ev, game); break;
        case 'scarResonance': this.addScarResonance(ev, game); break;
        case 'shieldBreak': this.addShieldBreak(ev); break;
        case 'bossSkill': this.addBossSkill(ev); break;
        case 'rebirth': this.addRebirthFx(); break;
        case 'trialClear': this.addRebirthFx(); break;
        case 'hit': this.addHit(ev, game); break;
        case 'stage': this.addStage(ev, game); break;
        case 'break': this.addBreak(ev, game); break;
        case 'core': this.addCore(ev); break;
        case 'seal': break;
        case 'sealHit': this.addSealHit(ev, game); break;
        case 'proc': this.addProc(ev); break;
        case 'starBuy': this.spawnRing3D(this.cx, this.cy - this.baseR * 0.65, 0.25, 1.35, 0.55, '#ffd98a', 0.035); break;
        default: break;
      }
    }
  }

  addOverkill(ev, game) {
    this.shake = Math.min(2.6, this.shake + 0.78);
    this.flash = Math.min(0.45, this.flash + 0.16);
    this.zoom = Math.min(0.11, this.zoom + 0.055);
    this.chroma = Math.min(0.011, this.chroma + 0.0065);
    const tier = game.target ? game.target.tier : tierForRound(game.round);
    const c = this.bossContainer.position;
    // #21: 연쇄 대상 관통 절단선 + 임팩트 + 충격파 + 파편 폭발 + OVERKILL xN 팝업
    if (ev.x1 != null && ev.x2 != null) {
      this.spawnBeam3D(ev.x1, ev.y1, ev.x2, ev.y2, { thick: 1.5, life: 0.13, bodyColor: '#ff9442', edgeColor: '#ffd166' });
    }
    this.spawnImpactFlash3D(this.cx, this.cy, 1.35);
    this.spawnSparksBurst3D(this.cx, this.cy, 1.3);
    this.spawnSparksBurst3D(this.cx, this.cy, 1.05, '#ffd166');
    this.spawnRing3D(this.cx, this.cy, 0.35, 3.0, 0.36, '#ff9c54', 0.055);
    for (let i = 0; i < 6; i++) this.spawnShard3D(c.x, c.y, c.z + 0.3, tier, 1.35);
    this.popups.push({
      x: this.cx, y: this.cy - this.baseR * 0.56,
      vx: 0, vy: -200, g: 380, life: 0.92, max: 0.92,
      text: `OVERKILL ×${ev.chain}`, kind: 'skill', scale: 0.72,
    });
  }

  /** 스킬 도형 궤적 세그먼트 (2단 플라즈마 빔 · 4단 작열 잔상 공용) */
  skillSegments(id, cx, cy, r) {
    const segs = [];
    const add = (ax, ay, bx, by) => segs.push([cx + ax * r, cy + ay * r, cx + bx * r, cy + by * r]);
    if (id === 'vcut' || id === 'circle') {
      add(-0.85, -0.8, 0, 0.85);
      add(0, 0.85, 0.85, -0.8);
    } else if (id === 'zslash' || id === 'triangle') {
      add(-0.85, -0.78, 0.85, -0.78);
      add(0.85, -0.78, -0.85, 0.78);
      add(-0.85, 0.78, 0.85, 0.78);
    } else if (id === 'tristrike' || id === 'hourglass') {
      add(0, -0.9, 0.9, 0.75);
      add(0.9, 0.75, -0.9, 0.75);
      add(-0.9, 0.75, 0, -0.9);
    } else {
      add(-1, -0.85, 1, 0.85);
      add(1, -0.85, -1, 0.85);
    }
    return segs;
  }

  // ═════════ 스킬 발동 4단 시네마틱 임팩트: 암전·히트스톱 → 플라즈마 빔 → 폭발·충격 → 작열 절단 잔상 ═════════
  addRuneSkill(ev, game) {
    const id = ev.skillId;
    const sk = RUNE_SKILL_BY_ID[id] || { color: '#00e5ff', color2: '#ff6a00', kr: '패턴 알고리즘', tierIdx: 0 };
    const tierIdx = typeof sk.tierIdx === 'number' ? sk.tierIdx : 0;
    const grade = tierIdx + 1;
    const r = this.baseR * 1.65;
    const segs = this.skillSegments(id, this.cx, this.cy, r);

    // 1단계 예비 암전 + 미세 카메라 줌 펀치 (히트스톱은 game.castRuneSkill이 걸어 준다)
    this.skillCine = {
      id, t: 0, dur: 1.45, grade,
      color: sk.color || '#00e5ff', color2: sk.color2 || '#ff6a00',
      segs, cx: this.cx, cy: this.cy, r,
    };
    this.skillSplit = 1;
    this.shake = Math.min(3.4, this.shake + 0.95 + tierIdx * 0.42);
    if (segs.length) {
      const s0 = segs[0];
      this.shakeDirX = clamp((s0[2] - s0[0]) / Math.max(1, r), -1, 1);
      this.shakeDirY = clamp((s0[3] - s0[1]) / Math.max(1, r), -1, 1);
    }
    // 1단계는 밝은 플래시가 아니라 암전이므로 전면 화이트 플래시는 넣지 않는다
    this.zoom = Math.min(0.15, this.zoom + 0.045 + tierIdx * 0.014);
    this.chroma = Math.min(0.02, this.chroma + 0.008 + tierIdx * 0.002);
    this.runeFx.push({ skillId: id, color: sk.color, life: 0.78, max: 0.78, pts: ev.pts || [] });

    // 3단계 충격파 링 — 등급 비례 (1~4중)
    for (let k = 0; k < grade; k++) {
      this.spawnRing3D(this.cx, this.cy, 0.18 + k * 0.1, 1.9 + grade * 0.30 + k * 0.26, 0.42 + k * 0.07,
        k % 2 ? '#ff7a00' : (sk.color || '#00e5ff'), 0.05 + k * 0.014);
    }

    if (ev.synergyStacks > 0) {
      this.popups.push({
        x: this.cx, y: this.cy - this.baseR * 0.82,
        vx: 0, vy: -140, g: 240, life: 0.95, max: 0.95,
        text: `스킬 충전 ×${ev.synergyMul.toFixed(2)} 증폭!`, core: true, scale: 1.08,
      });
    }

    const c = this.bossContainer.position;
    const tier = game.target ? game.target.tier : tierForRound(game.round);
    const sparkN = 24 + grade * 24;
    for (let i = 0; i < sparkN; i++) {
      const a = Math.random() * TAU, sp = 2.6 + Math.random() * (7 + grade * 2.4);
      this.spawnSpark3D(c.x, c.y, c.z + 0.4, Math.cos(a) * sp, Math.sin(a) * sp, 1.5 + Math.random() * (3.2 + grade), i % 2 ? sk.color : '#ff6b00', 0.58);
    }
    for (let i = 0; i < 4 + grade * 2; i++) this.spawnShard3D(c.x, c.y, c.z + 0.35, tier, 1.35 + grade * 0.1);
    this.spawnImpactFlash3D(this.cx, this.cy, 1.2 + grade * 0.16);
    this.spawnSparksBurst3D(this.cx, this.cy, 1.0 + grade * 0.16);
    this.spawnSparksBurst3D(this.cx, this.cy, 0.9 + grade * 0.12, sk.color);

    // 2단계 3D 플라즈마 빔 (두께·수명 등급 비례) + 표면 작열 검흔 기록
    segs.forEach((s, i) => {
      this.spawnBeam3D(s[0], s[1], s[2], s[3], {
        thick: 1.1 + grade * 0.24, life: 0.13 + grade * 0.012,
        bodyColor: i % 2 ? (sk.color2 || '#ff6a00') : (sk.color || '#00e5ff'),
      });
      this.pushSurfaceScar(s[0], s[1], s[2], s[3], true);
    });
    if (id === 'zslash' || id === 'triangle') {
      for (let k = 0; k < grade; k++) this.addChain(game);
    }
    if (id === 'timecross' || id === 'star') {
      this.spawnRing3D(this.cx, this.cy, 0.35, 3.8 + grade * 0.4, 0.42, '#ff7a00', 0.085);
    }
  }

  addScarResonance(ev, game) {
    // #9 Part 1.4: 공명 폭파 시 3D 셰이더 검흔(uScar) 즉시 소거
    if (this.scarCountUni) this.scarCountUni.value = 0;
    this.scarWriteIdx = 0;
    if (this.scarTimes) this.scarTimes.fill(0);

    const scars = ev.scars || [];
    if (!scars.length) return;
    const lowFx = !!(game && game.save && game.save.settings && game.save.settings.lowFx);
    const tier = game && game.target ? game.target.tier : tierForRound(game ? game.round : 1);
    scars.forEach((sc, i) => {
      this.scarBursts.push({
        dx1: sc.dx1, dy1: sc.dy1, dx2: sc.dx2, dy2: sc.dy2,
        kind: sc.kind,
        delay: i * 0.02,
        life: 0.22,
        maxLife: 0.22,
        fired: false,
        tier,
        lowFx,
      });
    });
    if (ev.mul > 1.05) {
      this.popups.push({
        x: this.cx, y: this.cy - this.baseR * 0.72,
        vx: 0, vy: -170, g: 340, life: 0.85, max: 0.85,
        text: `균열 공명 ×${ev.mul.toFixed(2)}`, crit: true, scale: 1.18,
      });
    }
  }

  addShieldBreak(ev) {
    this.spawnRing3D(ev.x || this.cx, ev.y || this.cy, 0.3, 2.8, 0.5, '#7ef3ff', 0.06);
    this.shake = Math.min(2.2, this.shake + 0.7);
    this.popups.push({
      x: this.cx, y: this.cy - this.baseR * 0.35,
      vx: 0, vy: -180, g: 360, life: 0.9, max: 0.9,
      text: '보호막 붕괴!', core: true, scale: 1.25,
    });
  }

  addBossSkill(ev) {
    this.spawnRing3D(this.cx, this.cy, 0.2, 2.4, 0.52, '#ff6e5c', 0.055);
    this.shake = Math.min(2.0, this.shake + 0.5);
  }

  addRebirthFx() {
    this.flash = 0.85;
    this.shake = 2.4;
    this.chroma = 0.014;
    this.zoom = 0.12;
    this.spawnRing3D(this.cx, this.cy, 0.2, 4.6, 0.9, '#c9a227', 0.09);
    this.spawnRing3D(this.cx, this.cy, 0.15, 3.8, 0.75, '#4fd8ff', 0.07);
  }

  addSlash() {}

  addCut(ev, game) {
    const iai = ev.kind === 'iai';
    if (ev.combo >= 5) this.comboPop = 1;
    this.pushSurfaceScar(ev.x1, ev.y1, ev.x2, ev.y2, iai || ev.seal);
    const didHit = ev.dmg > 0;
    if (iai) {
      this.spawnBeam3D(ev.x1, ev.y1, ev.x2, ev.y2, { thick: 0.95, life: 0.14 });
      this.spawnImpactFlash3D(ev.mx, ev.my, 1.15);
      this.spawnSparksBurst3D(ev.mx, ev.my, 1.05);
      this.spawnRing3D(ev.mx, ev.my, 0.2, 2.0, 0.3, '#fff2cf', 0.05);
    } else {
      this.spawnBeam3D(ev.x1, ev.y1, ev.x2, ev.y2, { thick: 0.62, life: 0.11 });
      if (didHit) {
        this.spawnImpactFlash3D(ev.mx, ev.my, 0.72);
        this.shake = Math.min(2.4, this.shake + 0.14);
      }
    }
    // v9.2.0: 칼자국을 따라 튀는 암석 파편
    if (didHit) {
      const pA = this.screenToWorld(ev.x1, ev.y1, 0.5);
      const pB = this.screenToWorld(ev.x2, ev.y2, 0.5);
      for (let i = 0; i < 3; i++) {
        const f = 0.2 + Math.random() * 0.6;
        this.spawnRock3D(lerp(pA.x, pB.x, f), lerp(pA.y, pB.y, f), 0.45 + Math.random() * 0.2, iai ? 1.4 : 1.0);
      }
    }

    if (iai) {
      this.haloFlash = 1.0;
      this.shake = Math.min(2.2, this.shake + 0.58);
      this.flash = Math.min(0.45, this.flash + 0.14);
      this.zoom = Math.min(0.095, this.zoom + 0.055);
      this.chroma = Math.min(0.0085, this.chroma + 0.0055);
      // #7 A-1: 일반 타격(비치명)에서는 절대 메시를 두 동강 내지 않고 칼자국·스파크·에너지 샤드만 누적
      const p1 = this.screenToWorld(ev.x1, ev.y1, 0.4);
      const p2 = this.screenToWorld(ev.x2, ev.y2, 0.4);
      const tier = game.target ? game.target.tier : tierForRound(game.round);
      for (let i = 0; i < 32; i++) {
        const f = Math.random();
        const px = lerp(p1.x, p2.x, f), py = lerp(p1.y, p2.y, f);
        this.spawnSpark3D(px, py, 0.45, (Math.random() - 0.5) * 7.5, (Math.random() - 0.5) * 7.5, 1.5 + Math.random() * 3.5, i % 2 ? '#22f3ff' : '#ffd166', 0.48);
      }
      this.spawnSparksBurst3D(ev.mx, ev.my, 1.0, '#ffd166');
      for (let i = 0; i < 7; i++) {
        const f = 0.15 + Math.random() * 0.7;
        this.spawnShard3D(lerp(p1.x, p2.x, f), lerp(p1.y, p2.y, f), 0.35, tier, 1.35);
      }
    }
  }

  addSlam(ev, game) {
    // 2번 무기 '연속 찌르기' — 둔기 원형 대신 날카로운 시안-골드 관통 찌르기 궤적 + 충격파
    const ang = (Math.random() - 0.5) * 1.1 - 0.4;
    const len = ev.hit ? 145 : 90;
    const dx = Math.cos(ang) * len, dy = Math.sin(ang) * len;
    this.spawnSlashRibbon3D(ev.x - dx, ev.y - dy, ev.x + dx, ev.y + dy, ev.hit ? 0.11 : 0.06, 0.24, '#22f3ff', false);
    this.spawnSlashRibbon3D(ev.x - dx * 0.8, ev.y - dy * 0.8, ev.x + dx * 0.8, ev.y + dy * 0.8, 0.042, 0.2, '#fff5cc', false);
    this.spawnRing3D(ev.x, ev.y, 0.14, ev.hit ? 1.65 : 0.95, 0.34, ev.hit ? '#ffd166' : '#7ff7ff', 0.036);
    this.shake = Math.min(2.2, this.shake + (ev.hit ? 0.72 : 0.2));
    if (ev.hit) {
      this.chroma = Math.min(0.008, this.chroma + 0.0032);
      this.zoom = Math.min(0.085, this.zoom + 0.024);
      const p = this.screenToWorld(ev.x, ev.y, 0.55);
      for (let i = 0; i < 20; i++) {
        const a = Math.random() * TAU, sp = 2.5 + Math.random() * 6.5;
        this.spawnSpark3D(p.x, p.y, p.z, Math.cos(a) * sp, Math.sin(a) * sp + 1.1, 1.5 + Math.random() * 3.5, i % 2 ? '#22f3ff' : '#ffd166', 0.4);
      }
    }
  }

  addHit(ev, game) {
    const t = game.target;
    if (!t) return;
    const tier = t.tier;
    const x = ev.x || this.cx;
    const y = ev.y || this.cy;
    const wp = this.screenToWorld(x, y, 0.6);

    // 얇은 외곽 림라이트 0.045초 점등 + 절단 방향 미세 반동 (메시 전체 색 플래시 없음)
    this.rimT = Math.max(this.rimT || 0, ev.crit || ev.seal || ev.heavy ? 0.055 : 0.045);
    {
      let dx = 0, dy = 0;
      if (ev.x1 != null && ev.x2 != null && Math.hypot(ev.x2 - ev.x1, ev.y2 - ev.y1) > 1) {
        const vx = ev.x2 - ev.x1, vy = ev.y2 - ev.y1;
        const l = Math.hypot(vx, vy) || 1;
        dx = vx / l; dy = vy / l;
      } else if (this.shape) {
        const vx = x - this.cx, vy = y - this.cy;
        const l = Math.hypot(vx, vy) || 1;
        dx = vx / l; dy = vy / l;
      }
      const Rw = Math.max(this.shape ? this.shape.rx : 100, this.shape ? this.shape.ry : 100) * this.pxToWorld(0);
      const punch = (ev.crit || ev.seal || ev.heavy ? 0.06 : 0.038) * Rw;
      this.recoilKick.x = dx * punch;
      this.recoilKick.y = dy * punch;
    }

    // 3D 표면에 부착되는 균열 데칼 + 셰이더 균열 누적 (vfx_weakpoint_crack · 보스 회전 추종)
    this.haloFlash = Math.min(1.0, (this.haloFlash || 0) + (ev.crit || ev.heavy ? 0.85 : 0.5));
    this.hitCrackBoost = Math.min(2.0, (this.hitCrackBoost || 0) + (ev.crit || ev.heavy ? 0.12 : 0.06));
    if (ev.source !== 'beam' || Math.random() < 0.38) {
      this.addCrack3D(x, y, !!ev.crit || !!ev.heavy, tier, !!ev.seal, game);
    }

    // 2D VFX 텍스처 타격 연출 (v9.2.0: 모든 타격에 성광 · 스파크 버스트 — 맞는 감이 즉각 오게)
    const heavy = ev.heavy || ev.crit;
    // 국소 임팩트만: 교차점 크기에 맞춰 축소해 보스 실루엣을 덮지 않는다
    this.spawnImpactFlash3D(x, y, ev.seal ? 0.82 : heavy ? 0.66 : 0.44);
    if (ev.crit || ev.seal || heavy) {
      this.spawnSparksBurst3D(x, y, ev.seal ? 0.9 : 0.72);
    }
    // 카메라 미세 흔들림 (모든 타격)
    this.shake = Math.min(2.4, this.shake + (heavy ? 0.5 : 0.16));

    // 동적 임팩트 라이트 번쩍임
    this.impactLight.position.set(wp.x, wp.y, wp.z + 1.1);
    this.impactLight.color.set(ev.crit ? '#ffe8b8' : tier.accent || '#ffcf8a');
    this.impactLight.intensity = ev.crit || ev.heavy ? 18 : 10;

    const count = ev.proc ? 5 : ev.source === 'beam' ? 4 : ev.source === 'orbital' ? 5 : ev.kind === 'iai' ? 8 : 7;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = 1.6 + Math.random() * (heavy ? 7.2 : 4.6);
      this.spawnSpark3D(
        wp.x, wp.y, wp.z,
        Math.cos(a) * sp, Math.sin(a) * sp + 0.8, 1.2 + Math.random() * 3.6,
        Math.random() > 0.5 ? tier.ember : tier.accent,
        0.28 + Math.random() * 0.35,
      );
    }

    // #9 Part 1.2: source/kind 기반 3D 에너지 샤드 파편 (v9.2.0: 개수·크기 상향으로 덩치 무게감)
    if (ev.source === 'slash' || ev.source === 'orbital' || ev.source === 'auto' || ev.crit) {
      const n = (ev.kind === 'iai' || ev.crit) ? 4 : 3;
      for (let i = 0; i < n; i++) {
        this.spawnShard3D(wp.x, wp.y, wp.z, tier, (ev.kind === 'iai' || heavy) ? 1.35 : 0.95);
      }
      if (heavy) this.spawnSparksBurst3D(x, y, 1.05, tier.accent);
    }
    // v9.2.0: 묵직한 암석 파편 — 맞은 지점에서 실제 부피가 있는 돌덩이가 튄다
    {
      const rn = heavy ? 2 : 1;
      for (let i = 0; i < rn; i++) this.spawnRock3D(wp.x, wp.y, wp.z + 0.1, heavy ? 1.25 : 0.9);
    }

    // 충격파 링 (치명타·약점 적중 시에만)
    if (ev.crit || ev.seal) {
      this.spawnRing3D(x, y, 0.16, 1.35, 0.34, '#ffd898', 0.042);
    }

    // 피해 숫자 (설정 showDmgNums 반영 + 동시 표시 상한 48개)
    const showNums = !(game.save && game.save.settings && game.save.settings.showDmgNums === false);
    const maxHp = t.maxHp || 1000;
    const minPop = maxHp * BASE.popupMinFrac;
    if (showNums && this.popups.length < 48 && (ev.dmg >= minPop || ev.crit || ev.heavy || ev.seal || ev.edge || ev.overkill)) {
      const scale = ev.edge ? 0.72 : popupScale(ev.dmg, maxHp);
      // Part 2/3: "치명/약점/CRITICAL/WEAK" 문자 라벨 전면 삭제 — 숫자·색·크기·아이콘·팝인만으로 구분
      const kind = ev.edge ? 'edge'
        : (ev.overkill || ev.source === 'rune') ? 'skill'
          : ev.seal ? 'weak'
            : ev.crit ? 'crit' : 'normal';
      const rad = Math.random() * TAU;
      const off = 18 + Math.random() * 40;
      const spd = 70 + Math.random() * 120;
      let popX = x + Math.cos(rad) * off;
      let popY = y + Math.sin(rad) * off * 0.75 - 26;
      // 방사형 오프셋 + 기존 숫자와 겹치면 한 번 더 밀어내 서로 뭉개지지 않게
      for (let tries = 0; tries < 6; tries++) {
        const near = this.popups.some((q) => Math.hypot(q.x - popX, q.y - popY) < 76);
        if (!near) break;
        const a2 = Math.random() * TAU;
        popX += Math.cos(a2) * 58;
        popY += Math.sin(a2) * 36 - 10;
      }
      this.popups.push({
        x: popX, y: popY,
        vx: Math.cos(rad) * spd,
        ax: -Math.cos(rad) * spd * 0.9,
        vy: (kind === 'skill' ? -300 : ev.edge ? -220 : -330) - Math.random() * 110,
        g: kind === 'skill' ? 620 : 980,
        life: ev.edge ? 0.6 : kind === 'skill' ? 0.95 : 0.86, max: ev.edge ? 0.6 : kind === 'skill' ? 0.95 : 0.86,
        text: fmt(ev.dmg),
        kind, crit: !!ev.crit && !ev.edge, big: !!ev.heavy && !ev.edge, seal: !!ev.seal, edge: !!ev.edge,
        scale: scale * (ev.crit ? 1.08 : 1),
      });
    }
    if (ev.gold > 0.6) {
      this.goldSum += ev.gold;
      this.goldT -= 0.001;
      if (this.goldT <= 0) {
        this.popups.push({
          x: x + (Math.random() - 0.5) * 150, y: y + 96,
          vx: (Math.random() - 0.5) * 60, vy: -120,
          g: 520, life: 0.6, max: 0.6,
          text: '+' + fmt(this.goldSum), gold: true, scale: 0.72,
        });
        this.goldSum = 0;
        this.goldT = 0.22;
      }
    }

    if (ev.crit) {
      this.shake = Math.min(1.6, this.shake + 0.25);
      this.chroma = Math.min(0.008, this.chroma + 0.0032);
      this.zoom = Math.min(0.075, this.zoom + 0.018);
    }
    this.shakeDirX = clamp((x - this.cx) / Math.max(1, this.shape.rx), -1, 1);
    this.shakeDirY = clamp((y - this.cy) / Math.max(1, this.shape.ry), -1, 1);
  }

  addCrack3D(sx, sy, heavy, tier, isWeak = false, game = null) {
    if (!this.boss3D || !this.boss3D.hitMesh) return;
    this.boss3D.group.updateMatrixWorld(true);
    this._ndc.set((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1);
    this._raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this._raycaster.intersectObject(this.boss3D.hitMesh, false);
    if (!hits.length) return;

    const invMat = new THREE.Matrix4().copy(this.boss3D.group.matrixWorld).invert();
    const hitPt = hits[0].point.clone().applyMatrix4(invMat);
    const nrm = hits[0].face ? hits[0].face.normal.clone().normalize() : hitPt.clone().normalize();
    const posLocal = hitPt.clone().addScaledVector(nrm, 0.032);

    // #7 A-1: 피격 누적에 따라 기존 근접 균열 데칼 불투명도를 +0.35씩 올려 최대 1.0, 라운드 동안 유지
    for (const dc of this.crackDecals) {
      if (dc.pos.distanceTo(posLocal) < 0.26) {
        dc.baseOpacity = Math.min(1.0, dc.baseOpacity + 0.35);
        dc.mesh.scale.setScalar(Math.min(1.12, dc.mesh.scale.x * 1.12));
        return;
      }
    }

    if (this.crackDecals.length >= 28) {
      const old = this.crackDecals.shift();
      this.crackGroup.remove(old.mesh);
      old.mat.dispose();
    }

    const ch = game && game.currentChapter ? game.currentChapter() : null;
    const isBright = !!(ch && (ch.tone === 'bright' || ch.tone === 'frost'));
    // v9.2.0: 어두운 흑요석 몸통 위에서 검은 구멍처럼 보이지 않도록 균열 데칼은 항상 가산 발광
    const tex = this.getVfxTex('wpCrack', false);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: new THREE.Color(isBright ? '#ffb27a' : '#ffc896'),
      transparent: true,
      opacity: isWeak ? 0.95 : heavy ? 0.62 : 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(this.vfxPlaneGeo, mat);
    mesh.position.copy(posLocal);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrm);
    mesh.rotateZ(Math.random() * TAU);
    const s = isWeak ? 0.7 : heavy ? 0.55 : 0.42;
    mesh.scale.set(s, s, 1);
    mesh.renderOrder = 18;
    this.crackGroup.add(mesh);
    this.crackDecals.push({ mesh, mat, pos: posLocal, baseOpacity: mat.opacity, baseScale: s });
  }

  addStage(ev, game) {
    const t = game.target;
    if (t) {
      this.syncStageDamage(t, game);
      this.lastStage = t.stage;
    }
    const tier = t ? t.tier : tierForRound(game.round);
    this.spawnRing3D(this.cx, this.cy, 0.35, 2.35, 0.52, '#ffbe78', 0.07);
    this.shake = Math.min(2.3, this.shake + 1.05);
    this.flash = Math.min(0.7, this.flash + 0.25);
    this.chroma = Math.min(0.022, this.chroma + 0.009);
    const c = this.bossContainer.position;
    for (let i = 0; i < 12; i++) this.spawnShard3D(c.x, c.y, c.z + 0.3, tier, 1.4);
    for (let i = 0; i < 36; i++) {
      const a = Math.random() * TAU, sp = 2.5 + Math.random() * 6.5;
      this.spawnSpark3D(c.x, c.y, c.z + 0.4, Math.cos(a) * sp, Math.sin(a) * sp + 1.2, 1.5 + Math.random() * 3.5, tier.accent, 0.55);
    }
    this.spawnSparksBurst3D(this.cx, this.cy, 1.35, tier.accent);
  }

  // 벽 보스 60%/20% 격노 페이즈!
  addPhase(ev, game) {
    const t = game.target;
    const tier = t ? t.tier : tierForRound(game.round);
    this.shake = Math.min(2.8, this.shake + 1.45);
    this.flash = Math.min(0.55, this.flash + 0.22);
    this.zoom = Math.min(0.11, this.zoom + 0.055);
    this.chroma = Math.min(0.0085, this.chroma + 0.0072);
    this.spawnRing3D(this.cx, this.cy, 0.4, 2.9, 0.65, '#ff7a4c', 0.062);

    const c = this.bossContainer.position;
    for (let i = 0; i < 16; i++) this.spawnShard3D(c.x, c.y, c.z + 0.4, tier, 1.6);
    for (let i = 0; i < 48; i++) {
      const a = Math.random() * TAU, sp = 3 + Math.random() * 8;
      this.spawnSpark3D(c.x, c.y, c.z + 0.5, Math.cos(a) * sp, Math.sin(a) * sp + 1.5, 2 + Math.random() * 4, '#ff9d66', 0.65);
    }
    this.spawnSparksBurst3D(this.cx, this.cy, 1.45, '#ff9d66');
    // 금고 벽 보스면 페이즈 전환 시 추가 장갑 탈락
    if (this.boss3D && this.boss3D.armorPlates.length) {
      let n = 0;
      for (const pl of this.boss3D.armorPlates) {
        if (!pl.detached && n < 2) { this.detachArmorPlate(pl, game); n++; }
      }
    }
  }

  addBreak(ev, game) {
    const tier = ev.tier || tierForRound(game.round);
    // #7 A-3: 처치(막타)에서만 마지막 일격 각도 그대로 두 동강 + 절단면 발광 + 재합체 없이 소멸
    if (this.boss3D && !this.splitState) {
      this.triggerSplit3D(ev, game);
    }
    this.bossContainer.visible = false;
    this.flash = 0.65;
    this.shake = 2.4;
    this.zoom = Math.min(0.12, this.zoom + 0.07);
    this.chroma = Math.min(0.009, this.chroma + 0.008);
    this.spawnImpactFlash3D(ev.x, ev.y, 1.85);
    this.spawnSparksBurst3D(ev.x, ev.y, 1.9);
    this.spawnSparksBurst3D(ev.x, ev.y, 1.55, '#4fd8ff');
    this.spawnRing3D(ev.x, ev.y, 0.4, 3.6, 0.38, '#ffffff', 0.075);
    this.spawnRing3D(ev.x, ev.y, 0.25, 2.5, 0.30, '#ffb066', 0.045);

    const p1 = this.screenToWorld(ev.x1 != null ? ev.x1 : this.cx - this.baseR * 1.4, ev.y1 != null ? ev.y1 : this.cy + this.baseR * 0.3, 0.3);
    const p2 = this.screenToWorld(ev.x2 != null ? ev.x2 : this.cx + this.baseR * 1.4, ev.y2 != null ? ev.y2 : this.cy - this.baseR * 0.3, 0.3);
    const c = this.screenToWorld(ev.x, ev.y, 0.3);
    for (let i = 0; i < 28; i++) {
      const f = Math.random();
      this.spawnShard3D(lerp(p1.x, p2.x, f), lerp(p1.y, p2.y, f), c.z, tier, 1.65);
    }
    // v9.2.0: 막타 — 화면을 가로지르는 대량 암석 파편
    for (let i = 0; i < 14; i++) {
      const f = Math.random();
      this.spawnRock3D(lerp(p1.x, p2.x, f), lerp(p1.y, p2.y, f), c.z, 1.2 + Math.random() * 0.9);
    }
    // #7 Module B: 절단 틈새에서 뿜어져 나와 좌상단 재화 HUD로 흡수되는 에너지 코어 입자
    const lowFx = !!(game && game.save && game.save.settings && game.save.settings.lowFx);
    const absorbN = lowFx ? 4 : 8;
    for (let i = 0; i < absorbN; i++) {
      const a = Math.random() * TAU;
      const spd = 180 + Math.random() * 220;
      const life = 0.45 + Math.random() * 0.22;
      this.coreAbsorbs.push({
        x: ev.x + (Math.random() - 0.5) * 24,
        y: ev.y + (Math.random() - 0.5) * 24,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        tx: 84,
        ty: 48,
        life,
        maxLife: life,
        col: i % 2 ? '#4fd8ff' : '#ffb020',
      });
    }
    for (let i = 0; i < 95; i++) {
      const a = Math.random() * TAU, sp = 2.5 + Math.random() * 10.5;
      this.spawnSpark3D(c.x, c.y, c.z, Math.cos(a) * sp, Math.sin(a) * sp + 1.8, (Math.random() - 0.3) * 7, Math.random() > 0.4 ? tier.ember : tier.accent, 0.65 + Math.random() * 0.6);
    }
    // 연기/파괴 플룸
    for (let i = 0; i < 12; i++) {
      const geo = new THREE.SphereGeometry(0.28 + Math.random() * 0.25, 10, 8);
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(tier.accent),
        transparent: true,
        opacity: 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(c.x + (Math.random() - 0.5) * 1.4, c.y - 0.6 + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 1.2);
      this.vfxGroup.add(mesh);
      this.smokes.push({ mesh, geo, mat, vx: (Math.random() - 0.5) * 2.2, vy: 0.6 + Math.random() * 1.1, life: 1.0 + Math.random() * 0.6, max: 1.6 });
    }
    // 잔광 활성화
    this.ghostMat.color.set(tier.accent);
    this.ghostMat.opacity = 0.45;
    this.ghostMesh.position.copy(this.bossContainer.position);
    this.ghostMesh.scale.setScalar(this.baseR * this.pxToWorld(0) * 0.9);
    this.ghostMesh.visible = true;
  }

  addCore(ev) {
    this.popups.push({
      x: this.cx, y: this.cy - this.baseR * 0.3,
      vx: 0, vy: -420, g: 700, life: 1.15, max: 1.15,
      text: `+${ev.amount} 코어`, core: true, scale: 1.6,
    });
    const c = this.bossContainer.position;
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * TAU, sp = 1.6 + Math.random() * 4.8;
      this.spawnSpark3D(c.x, c.y + 0.3, c.z + 0.4, Math.cos(a) * sp, Math.sin(a) * sp + 2.4, 1 + Math.random() * 2.5, '#d2beff', 0.85);
    }
  }

  addSealHit(ev, game) {
    // 약점 적중: 코어 1.6배 번쩍 + 임팩트 + 충격파 + 스파크 + 균열 데칼
    const p = this.screenToWorld(ev.x, ev.y, 1.15);
    this.spawnImpactFlash3D(ev.x, ev.y, 1.45);
    this.spawnSparksBurst3D(ev.x, ev.y, 1.35);
    this.spawnVfxQuad('wpCore', {
      x: p.x, y: p.y, z: 1.18,
      s0: 0.72, s1: 1.65,
      life: 0.22,
      color: '#ffffff',
      opacity: 1.0,
      renderOrder: 25,
    });
    this.spawnRing3D(ev.x, ev.y, 0.25, 2.1, 0.34, '#ffffff', 0.055);
    const tier = game && game.target ? game.target.tier : tierForRound(1);
    this.addCrack3D(ev.x, ev.y, true, tier, true, game);
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * TAU, sp = 1.8 + Math.random() * 4.5;
      this.spawnSpark3D(p.x, p.y, 0.65, Math.cos(a) * sp, Math.sin(a) * sp + 1.0, 1.5 + Math.random() * 2.8, '#ffe7b0', 0.55);
    }
    this.flash = Math.min(0.5, this.flash + 0.12);
    this.chroma = Math.min(0.018, this.chroma + 0.006);
  }

  addSealMiss(ev) {
    this.spawnRing3D(ev.x, ev.y, 0.45, 0.06, 0.38, '#788ca8', 0.02);
  }

  addFever(ev, game) {
    if (ev.on) {
      this.feverFx = 1;
      this.flash = Math.min(0.85, this.flash + 0.42);
      this.shake = Math.min(2.2, this.shake + 0.85);
      this.chroma = Math.min(0.025, this.chroma + 0.016);
      this.zoom = Math.min(0.1, this.zoom + 0.05);
      const tier = game.target ? game.target.tier : tierForRound(game.round);
      this.spawnRing3D(this.cx, this.cy, 0.25, 4.4, 0.95, '#ffbe6b', 0.11);
      const c = this.bossContainer.position;
      for (let i = 0; i < 48; i++) {
        const a = Math.random() * TAU, sp = 2.8 + Math.random() * 7.5;
        this.spawnSpark3D(c.x, c.y, c.z + 0.4, Math.cos(a) * sp, Math.sin(a) * sp, (Math.random() - 0.5) * 4, tier.accent, 0.65);
      }
    } else {
      this.feverFx = 0;
    }
  }

  addChain(game) {
    const tier = game.target ? game.target.tier : tierForRound(game.round);
    const pts = [];
    const c = this.bossContainer.position;
    let x = c.x + (Math.random() - 0.5) * 1.8;
    let y = c.y + 1.8;
    let z = 0.8 + (Math.random() - 0.5) * 0.5;
    for (let i = 0; i < 7; i++) {
      pts.push(x, y, z);
      x += (Math.random() - 0.5) * 0.9;
      y -= 0.62;
      z += (Math.random() - 0.5) * 0.4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({
      color: new THREE.Color(tier.accent || '#ffe4a8'),
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
    });
    const line = new THREE.Line(geo, mat);
    this.vfxGroup.add(line);
    this.lightning.push({ line, geo, mat, life: 0.24, max: 0.24 });
  }

  addProc(ev) {
    const x = ev.x || this.cx, y = ev.y || this.cy;
    if (ev.kind === 'afterimage' || ev.kind === 'aura') {
      const a = Math.random() * Math.PI - Math.PI * 0.5;
      const len = ev.kind === 'aura' ? 200 : 150;
      const dx = Math.cos(a) * len, dy = Math.sin(a) * len;
      this.spawnSlashRibbon3D(x - dx, y - dy, x + dx, y + dy, 0.11, 0.3, ev.kind === 'aura' ? '#ffd166' : '#22f3ff', false);
      this.spawnRing3D(x, y, 0.16, 1.55, 0.36, ev.kind === 'aura' ? '#ffd166' : '#7ff7ff', 0.036);
      return;
    }
    const col = ev.kind === 'nova' ? '#ffd166' : ev.kind === 'sear' ? '#ff9452' : ev.kind === 'vent' ? '#ffb86c' : '#22f3ff';
    this.spawnRing3D(x, y, 0.14, ev.kind === 'nova' ? 1.85 : 1.3, 0.36, col, 0.038);
  }

  // ─────────────────────────────────────────────── 3D 이펙트 생성 헬퍼
  spawnSpark3D(x, y, z, vx, vy, vz, colorHex, life = 0.4) {
    if (this.sparks.length >= this.MAX_SPARKS) this.sparks.shift();
    this.sparks.push({ x, y, z, vx, vy, vz, color: new THREE.Color(colorHex || '#ffd699'), life, maxLife: life });
  }

  spawnShard3D(x, y, z, tier, power = 1) {
    if (this.shards.length >= this.MAX_SHARDS) this.shards.shift();
    const isCyan = (this._shardAlt = !this._shardAlt);
    const bladeScale = 0.26 * power;
    // v9.2.0: 얇은 칼날 조각 + 작은 암석 덩이를 섞어 파편이 더 묵직하게 보이게
    const chunk = Math.random() < 0.22;
    const life = 0.5 + Math.random() * 0.45;
    this.shards.push({
      x: x + (Math.random() - 0.5) * 0.36,
      y: y + (Math.random() - 0.5) * 0.36,
      z: z + (Math.random() - 0.5) * 0.28,
      vx: (Math.random() - 0.5) * (6.0 + 7.0 * power),
      vy: 1.6 + Math.random() * 4.4 * power,
      vz: 0.4 + (Math.random() - 0.3) * (4.0 + 4.5 * power),
      rx: Math.random() * TAU, ry: Math.random() * TAU, rz: Math.random() * TAU,
      vrx: (Math.random() - 0.5) * 44, vry: (Math.random() - 0.5) * 44, vrz: (Math.random() - 0.5) * 44,
      sx: (chunk ? 0.46 + Math.random() * 0.18 : 0.55 + Math.random() * 0.30) * bladeScale,
      sy: (chunk ? 0.24 + Math.random() * 0.14 : 0.06 + Math.random() * 0.04) * bladeScale,
      sz: (chunk ? 0.30 + Math.random() * 0.14 : 0.16 + Math.random() * 0.08) * bladeScale,
      life,
      maxLife: life,
      hot: 1.0,
      bodyCol: new THREE.Color(isCyan ? '#ff5500' : '#11161d'),
      hotCol: new THREE.Color('#ff8a3d'),
    });
  }

  /** v9.2.0: 타격 지점에서 튀는 묵직한 저폴리 암석 파편 (라이트·그림자 반응) */
  spawnRock3D(x, y, z, power = 1) {
    if (!this.rocks) return;
    if (this.rocks.length >= this.MAX_ROCKS) this.rocks.shift();
    const a = Math.random() * TAU;
    const sp = 1.2 + Math.random() * 3.8 * power;
    const life = 0.85 + Math.random() * 0.4;
    this.rocks.push({
      x: x + (Math.random() - 0.5) * 0.3,
      y: y + (Math.random() - 0.5) * 0.3,
      z: z + (Math.random() - 0.5) * 0.25,
      vx: Math.cos(a) * sp,
      vy: 1.4 + Math.random() * 3.2 * power,
      vz: 0.8 + Math.random() * 2.8,
      rx: Math.random() * TAU, ry: Math.random() * TAU, rz: Math.random() * TAU,
      vrx: (Math.random() - 0.5) * 16, vry: (Math.random() - 0.5) * 16, vrz: (Math.random() - 0.5) * 16,
      s: (0.06 + Math.random() * 0.07) * power,
      life, maxLife: life,
    });
  }

  spawnRing3D(sx, sy, r0, rMax, life, colorHex) {
    // 제로 GC 풀 기반 vfx_shockwave_ring 전개 (0.4 → 3.2 월드, 260~380ms)
    const wp = this.screenToWorld(sx, sy, 0.92);
    const dur = clamp(life || 0.32, 0.22, 0.45);
    this.spawnVfxQuad('shockwave', {
      x: wp.x, y: wp.y, z: wp.z,
      s0: Math.max(0.35, r0 * 1.85),
      s1: Math.max(1.1, rMax * 2.05),
      rot: Math.random() * TAU,
      rotSpd: 0.35,
      life: dur,
      color: colorHex || '#ffffff',
      opacity: 0.92,
      renderOrder: 19,
    });
  }

  spawnSlashRibbon3D(x1, y1, x2, y2, width, life, colorHex, faint) {
    if (this.slashes.length > 24) {
      const old = this.slashes.shift();
      this.vfxGroup.remove(old.mesh); old.geo.dispose(); old.mat.dispose();
    }
    const p1 = this.screenToWorld(x1, y1, 0.95);
    const p2 = this.screenToWorld(x2, y2, 0.95);
    const dir = p2.clone().sub(p1);
    const len = dir.length();
    if (len < 0.02) return;
    dir.normalize();
    const perp = new THREE.Vector3(-dir.y, dir.x, 0);

    const w0 = width * (faint ? 0.45 : 1.0);
    const w1 = w0 * 0.08;
    const verts = new Float32Array([
      p1.x + perp.x * w0, p1.y + perp.y * w0, p1.z,
      p2.x + perp.x * w1, p2.y + perp.y * w1, p2.z,
      p2.x - perp.x * w1, p2.y - perp.y * w1, p2.z,
      p1.x + perp.x * w0, p1.y + perp.y * w0, p1.z,
      p2.x - perp.x * w1, p2.y - perp.y * w1, p2.z,
      p1.x - perp.x * w0, p1.y - perp.y * w0, p1.z,
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex || '#d8f2ff'),
      transparent: true,
      opacity: faint ? 0.32 : 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    this.vfxGroup.add(mesh);
    this.slashes.push({ mesh, geo, mat, life, maxLife: life, faint });
  }

  // ─────────────────────────────────────────────── 매 프레임 메인 드로우
  draw(game, dt) {
    if (dt > 0.0005) {
      this.frameAvg = this.frameAvg * 0.92 + dt * 1000 * 0.08;
      this.fps = Math.round(1000 / Math.max(1, this.frameAvg));
      const targetQ = this.frameAvg > 24 ? 0.65 : this.frameAvg > 19 ? 0.85 : 1;
      this.quality += (targetQ - this.quality) * 0.05;
    }

    this.t += dt;
    this.cx = game.cx;
    this.cy = game.cy;
    this.baseR = game.baseR;
    this.shape = game.shape;
    this.pointer = game.pointer || this.pointer;
    this.prepare(game);

    const tier = game.target ? game.target.tier : tierForRound(game.round);
    const title = game.mode === 'title';

    // 멈춤/타이틀에서도 보스 등장 애니메이션 마무리 (v4 보존)
    if ((game.paused || title) && game.target && game.target.spawnT < 1) {
      game.target.spawnT = Math.min(1, game.target.spawnT + dt * (title ? 1.4 : 3.2));
    }

    const simDt = game.paused ? 0 : dt;
    this.updateBossTransform(game, tier, title, simDt);
    this.updateStageAndWall(game, tier, title);
    this.updateSeals3D(game, simDt);
    this.updateOrbitals3D(game, tier);
    this.updateBeam3D(game, simDt);
    this.updateSplit3D(simDt);
    this.updateParticles3D(simDt);
    this.updatePopups(simDt);
    this.updateCameraAndPostFX(game, tier, title, dt);

    // 1) WebGL2 3D + Post-Processing 렌더링
    this.gl.info.reset();
    this.composer.render();
    if (this.gl.info && this.gl.info.render) {
      this.drawCalls = this.gl.info.render.calls;
      this.triangles = this.gl.info.render.triangles;
    }

    // 2) 선명한 2D 오버레이 렌더링 (체력바 · 피해 숫자 · 초반 힌트 · 조준선)
    this.drawOverlay2D(game, tier);
  }

  updateBossTransform(game, tier, title, dt) {
    const t = game.target;
    const k = this.pxToWorld(0);
    const bossX = (this.cx - this.w * 0.5) * k;
    let bossY = -(this.cy - this.h * 0.5) * k;
    // 결산: 살아남은 보스를 좌우 패널 사이에 작게 세워 둔다
    const results = game.mode === 'results';
    const scaleMul = results ? 0.74 : 1;

    if (title || (results && (!t || t.broken))) {
      if (title) {
        const p = game.pointer || { x: this.w * 0.5, y: this.h * 0.5 };
        const tx = clamp((p.x / Math.max(1, this.w) - 0.5) * 2, -1, 1);
        const ty = clamp((p.y / Math.max(1, this.h) - 0.5) * 2, -1, 1);
        this._titlePtrX = lerp(this._titlePtrX || 0, tx, Math.min(1, dt * 4.5));
        this._titlePtrY = lerp(this._titlePtrY || 0, ty, Math.min(1, dt * 4.5));
      }
      // bg_title.png / bg_result_cctv.png 키 아트가 대형 모노리스를 중앙에 담고 있으므로 3D 모노리스·전투 VFX 숨김
      this.bossContainer.visible = false;
      if (this.vfxGroup) this.vfxGroup.visible = false;
      if (this.sealPool) this.sealPool.forEach((s) => { s.grp.visible = false; });
      if (this.bossShadow) this.bossShadow.visible = false;
      if (this.bossHalo) this.bossHalo.visible = false;
      if (this.bossReflectionGroup) this.bossReflectionGroup.visible = false;
      this.ghostMesh.visible = false;
      return;
    }

    if (!t || t.broken) {
      this.bossContainer.visible = false;
      if (this.bossShadow) this.bossShadow.visible = false;
      if (this.bossHalo) this.bossHalo.visible = false;
      if (this.bossReflectionGroup) this.bossReflectionGroup.visible = false;
      if (this.ghostMesh.visible) {
        this.ghostMat.opacity = Math.max(0, this.ghostMat.opacity - dt * 1.15);
        this.ghostMesh.scale.multiplyScalar(1 + dt * 0.65);
        if (this.ghostMat.opacity <= 0.005) this.ghostMesh.visible = false;
      }
      return;
    }

    if (this.vfxGroup) this.vfxGroup.visible = !results;
    if (!this.splitState) this.bossContainer.visible = true;
    if (this.bossShadow) this.bossShadow.visible = true;
    this.ghostMesh.visible = false;

    const spawnS = easeOutBack(results ? 1 : clamp(t.spawnT, 0, 1));
    const bob = Math.sin(this.t * (tier.shape === 'monolith' ? 1.35 : 0.85)) * (tier.shape === 'monolith' ? 0.075 : 0.032);
    const rec = results ? 0 : t.recoil || 0;
    const rx = this.shape.rx * k * 0.88 * spawnS * scaleMul;
    const ry = this.shape.ry * k * 0.88 * spawnS * scaleMul;
    const rz = Math.min(rx, ry);
    // v9.2.0: 타격 흔들림·스케일 펀치를 보스 몸집에 비례시켜 거대한 덩치가 실제로 '욱' 밀리게
    const joltU = Math.max(rx, ry) * 0.17;
    // Part 2/3: 피격 순간 절단 방향으로 미세 반동 후 0.03~0.05초 탄성 복귀
    const kick = this.recoilKick;
    if (kick && dt > 0) {
      const kd = Math.exp(-dt / 0.022);
      kick.x *= kd; kick.y *= kd;
      if (Math.abs(kick.x) < 0.0004) kick.x = 0;
      if (Math.abs(kick.y) < 0.0004) kick.y = 0;
    }
    const kickX = kick ? kick.x : 0, kickY = kick ? kick.y : 0;

    const slideOff = results ? 0 : (t.overkillSlideIn || 0) * 5.2;
    let parX = 0, parY = 0;
    if (title) {
      const p = game.pointer || { x: this.w * 0.5, y: this.h * 0.5 };
      const tx = clamp((p.x / Math.max(1, this.w) - 0.5) * 2, -1, 1);
      const ty = clamp((p.y / Math.max(1, this.h) - 0.5) * 2, -1, 1);
      this._titlePtrX = lerp(this._titlePtrX || 0, tx, Math.min(1, dt * 4.5));
      this._titlePtrY = lerp(this._titlePtrY || 0, ty, Math.min(1, dt * 4.5));
      parX = this._titlePtrX * 0.36;
      parY = -this._titlePtrY * 0.24 + 0.35;
    }
    this.bossContainer.position.set(
      bossX + slideOff + parX + kickX + (Math.random() - 0.5) * rec * joltU * 1.4,
      bossY + bob + parY + kickY + (Math.random() - 0.5) * rec * joltU * 1.1,
      title ? 0.55 : 0.26 - rec * joltU * 0.9,
    );
    const titleScaleBoost = title ? 1.28 : 1;
    const recPunch = 1 + rec * 0.03;
    if (this.boss3D && this.boss3D.isGlb) {
      const u = Math.max(rx, ry) * 1.12 * titleScaleBoost * recPunch;
      this.bossContainer.scale.set(u, u, u);
    } else {
      this.bossContainer.scale.set(rx * titleScaleBoost * recPunch, ry * titleScaleBoost * recPunch, rz * titleScaleBoost);
    }

    const yaw = Math.sin(this.t * 0.28 + this.yawPhase) * 0.45 + (t.rot || 0) * 0.14 + (title ? (this._titlePtrX || 0) * 0.26 : 0);
    // v9.2.0: 카메라가 아래에서 올려다보는 로우앵글 — 윗면이 뒤로 젖혀져 거대감이 커지고, 타격 시 앞뒤로 흔들린다
    const pitch = -0.15 + rec * 0.05 + Math.sin(this.t * 0.34) * 0.045 + (title ? (this._titlePtrY || 0) * 0.16 : 0);
    this.bossContainer.rotation.set(pitch, yaw, Math.sin(this.t * 0.22) * 0.025 + (Math.random() - 0.5) * rec * 0.035);

    // v9.2.0: 림 라이트를 보스 실루엣 바로 뒤·측면에 붙여 거대한 몸통 윤곽을 잘라낸다
    if (this.rimLight) {
      this.rimLight.position.set(this.bossContainer.position.x + rx * 0.92, this.bossContainer.position.y + ry * 0.45, -rx * 1.25);
      this.rimLight.intensity = 20 + rx * 14;
    }
    if (this.rimWarm) {
      this.rimWarm.position.set(this.bossContainer.position.x - rx * 1.02, this.bossContainer.position.y - ry * 0.55, -rx * 0.85);
      this.rimWarm.intensity = 14 + rx * 11;
    }

    // #9 Part 1.4: 3D 보스 중심을 2D 화면 좌표로 투영해 2D 오버레이 부유와 완벽 동기화
    this._vecA.copy(this.bossContainer.position).project(this.camera);
    this._bossScreenX = (this._vecA.x * 0.5 + 0.5) * this.w;
    this._bossScreenY = (-this._vecA.y * 0.5 + 0.5) * this.h;

    // 티어별 고유 3D 애니메이션 + 체력 비례 내부 발광 + #7 A-1 표면 균열 셰이더 + #7 B-2 후광/접지 그림자
    const bobNorm = clamp((bob + 0.075) / 0.15, 0, 1);
    const fy = this.floorWorldY();
    if (this.bossShadow) {
      this.bossShadow.visible = !this.splitState;
      const shBase = Math.max(rx, ry) * 0.95 * titleScaleBoost;
      const shBob = lerp(0.94, 1.06, bobNorm);
      this.bossShadow.scale.set(shBase * shBob, shBase * shBob, 1);
      this.bossShadow.position.set(this.bossContainer.position.x, fy + 0.01, 0);
      if (this.bossShadowMat) this.bossShadowMat.opacity = lerp(0.60, 0.45, bobNorm);
    }
    this.haloFlash = Math.max(0, (this.haloFlash || 0) - dt * 5.0);
    if (this.bossHalo) {
      this.bossHalo.visible = !this.splitState;
      const haloSize = Math.max(rx, ry) * 1.62 * titleScaleBoost;
      this.bossHalo.position.set(this.bossContainer.position.x, this.bossContainer.position.y, this.bossContainer.position.z - 0.6);
      this.bossHalo.scale.set(haloSize, haloSize, 1);
      if (this.bossHaloMat) {
        // 피격 시 뒤편 후광까지 시안으로 번쩍이던 연출 제거 — 균열 열기(용암 주황)만 미세하게
        this.bossHaloMat.color.set('#ff5a12');
        this.bossHaloMat.opacity = 0.10 + this.haloFlash * 0.14;
      }
    }
    if (this.bossReflectionGroup) {
      this.bossReflectionGroup.visible = !this.splitState && this.bossContainer.visible;
      if (this.bossReflectionPlane) this.bossReflectionPlane.constant = fy + 0.02;
      this.bossReflectionGroup.position.set(
        this.bossContainer.position.x,
        fy - Math.max(0.05, (this.bossContainer.position.y - fy) * 0.35),
        this.bossContainer.position.z,
      );
      this.bossReflectionGroup.scale.set(
        this.bossContainer.scale.x,
        -this.bossContainer.scale.y * 0.35,
        this.bossContainer.scale.z,
      );
      this.bossReflectionGroup.rotation.set(
        -this.bossContainer.rotation.x,
        this.bossContainer.rotation.y,
        -this.bossContainer.rotation.z,
      );
    }

    if (this.boss3D) {
      const frac = clamp(t.hp / Math.max(1, t.maxHp), 0, 1);
      const dmgHeat = 1 - frac;
      this._lastDmgHeat = dmgHeat;
      if (this.crackUniform) {
        // v9.2.0: 타격마다 균열이 즉각 밝아지고 서서히 식는다 (누적 · 상한 클램프)
        this.hitCrackBoost = Math.max(0, (this.hitCrackBoost || 0) - dt * 0.55);
        const maxByHp = 0.55 + 2.0 * dmgHeat;
        this.crackUniform.value = dmgHeat <= 0.001 ? 0 : Math.min(maxByHp, Math.max(this.hitCrackBoost || 0, dmgHeat * 1.45));
      }
      if (this.scarCountUni && this.scarCountUni.value > 0) {
        for (let i = 0; i < this.scarCountUni.value; i++) {
          if (this.scarTimes[i] > 0) {
            this.scarTimes[i] = Math.max(0, this.scarTimes[i] - dt);
            const cool = this.scarTimes[i] / 0.55;
            this.scarVecs[i].w = lerp(0.45, 1.1, cool);
          } else {
            this.scarVecs[i].w = Math.max(0.45, this.scarVecs[i].w - dt * 0.9);
          }
        }
      }

      // 자이로 링 / 금고 휠 회전
      if (this.boss3D.gyroRings.length) {
        const boost = 1 + dmgHeat * 1.8 + (t.wall && t.phase ? t.phase * 0.7 : 0);
        if (tier.shape === 'vault') {
          this.boss3D.gyroRings[0].rotation.z = this.t * 0.45 * boost;
        } else {
          this.boss3D.gyroRings.forEach((rg, i) => {
            rg.rotation.z += dt * (0.9 + i * 0.55) * boost * (i % 2 ? -1 : 1);
            rg.rotation.x += dt * (0.35 + i * 0.2) * boost;
          });
        }
      }

      // 내부 코어 박동
      if (this.boss3D.innerCore) {
        const pulse = 1 + Math.sin(this.t * (3.2 + dmgHeat * 4)) * (0.04 + dmgHeat * 0.06);
        this.boss3D.innerCore.scale.setScalar(pulse);
        this.boss3D.innerCore.rotation.y += dt * 0.9;
        if (tier.shape === 'monolith') {
          this.boss3D.innerCore.position.y = 1.38 + Math.sin(this.t * 2.4) * 0.07;
        }
      }

      // 궤도 파편 (1/4/5티어)
      for (const sh of this.boss3D.orbitShards) {
        const a = sh.a + this.t * sh.sp;
        sh.mesh.position.set(Math.cos(a) * sh.r, sh.y + Math.sin(this.t * 1.4 + sh.a) * 0.08, Math.sin(a) * sh.r);
        sh.mesh.rotation.set(a * 0.7 + sh.tilt, a, sh.tilt);
      }

      // 5티어 발치 결계
      if (this.boss3D.footRing) {
        this.boss3D.footRing.rotation.y = this.t * 0.35;
      }

      // 2티어 증기 분출
      if (tier.shape === 'vault' && !title && Math.random() < dt * (2.5 + dmgHeat * 5)) {
        for (const noz of this.boss3D.steamNozzles) {
          const wp = noz.clone().applyMatrix4(this.boss3D.group.matrixWorld);
          this.spawnSpark3D(wp.x, wp.y, wp.z, (Math.random() - 0.5) * 0.8, 1.4 + Math.random() * 1.2, (Math.random() - 0.5) * 0.6, '#ffe6c8', 0.45);
        }
      }

      // 피격 플래시 · 파괴 임계 발광 (백화 방지 상한)
      const baseEm = tier.shape === 'crystal' ? 0.9 + dmgHeat * 1.4
        : tier.shape === 'monolith' ? 0.72 + dmgHeat * 0.65 + Math.sin(this.t * 2.0) * 0.1
          : tier.shape === 'sphere' ? 0.85 + dmgHeat * 1.0
            : tier.shape === 'vault' ? 0.28 + dmgHeat * 0.72
              : dmgHeat * 0.35;
      // Part 2/3: 타격 시 메시 전체를 하늘색/파란색으로 덮던 emissive 플래시를 완전 제거.
      // 남는 피드백은 균열 틈새 발광(+hitCrackBoost)과 0.045초 얇은 외곽 림라이트뿐이다.
      if (this.rimT > 0) this.rimT = Math.max(0, this.rimT - dt);
      if (this.rimUniform) this.rimUniform.value = this.rimT > 0 ? Math.min(1, this.rimT / 0.045) * 0.9 : 0;
      if (this.boss3D.isGlb) {
        for (const m of this.boss3D.bodyMats || []) {
          if (m && m.isMeshStandardMaterial) {
            if (m._baseEmissive) m.emissive.copy(m._baseEmissive);
            m.emissiveIntensity = (m._baseEmissiveIntensity || 0) + dmgHeat * 0.10;
          }
        }
      } else if (this.boss3D.hitMesh && this.boss3D.hitMesh.material) {
        const m = this.boss3D.hitMesh.material;
        if ('emissiveIntensity' in m) {
          m.emissiveIntensity = baseEm * 0.9 + (this.rimUniform ? this.rimUniform.value : 0) * 0.1;
        }
      }
      // 분화구 용암 코어 박동
      for (const cr of this.craters3D) {
        cr.lavaMat.opacity = 0.68 + 0.32 * Math.sin(this.t * 4.5 + dmgHeat * 3);
      }
    }
  }

  updateStageAndWall(game, tier, title) {
    const fy = this.floorWorldY();
    const k = this.pxToWorld(0);
    const bx = (this.cx - this.w * 0.5) * k;

    this.floorMesh.position.set(bx, fy, 0);
    if (this.gridMesh) {
      this.gridMesh.position.set(bx, fy + 0.012, 0);
      this.gridMat.uniforms.uTime.value = this.t;
    }
    this.floorGlow.position.set(bx, fy + 0.02, 0);
    this.spotCone.position.set(bx, fy + 3.6, -0.35);
    this.spotLight.position.set(bx, fy + 7.6, 2.2);
    this.spotLight.target.position.set(bx, fy + 1.4, 0);
    this.lampMesh.position.set(bx, fy + 6.6, -0.35);
    this.coneMat.uniforms.uTime.value = this.t;
    this.coneMat.uniforms.uOpacity.value = title ? 0.13 : 0.09;

    // 3티어/4티어 바닥 프롭 높이 맞춤
    if (this.envGroups.sphere) this.envGroups.sphere.children[0].position.set(bx, fy + 0.02, 0);
    if (this.envGroups.crystal) this.envGroups.crystal.children[0].position.set(bx, fy + 0.02, 0);

    // 벽 보스 3D 결계 고리
    const wt = game.target;
    if (wt && wt.wall && !wt.broken && !title) {
      this.wallRingGroup.visible = true;
      this.wallRingGroup.position.set(bx, fy + 0.14, 0);
      const rScale = this.baseR * k * 0.82;
      this.wallRingGroup.scale.setScalar(rScale);
      const phase = wt.phase || 0;
      this.wallRingGroup.rotation.y = this.t * (0.28 + phase * 0.42);
      const gone = Math.max(0, Math.min(8, (wt.stage | 0) * 1));
      this.wallSegs.forEach((seg, i) => {
        seg.visible = i >= gone;
        seg.material.emissiveIntensity = 1.05 + phase * 0.45 + Math.sin(this.t * 6 + i) * 0.2;
        seg.material.emissive.set(phase >= 2 ? '#ff3a1f' : phase >= 1 ? '#ff6428' : '#ff8a4c');
      });
    } else {
      this.wallRingGroup.visible = false;
    }
  }

  updateSeals3D(game, dt) {
    if (game.mode !== 'run') {
      for (let i = 0; i < this.sealPool.length; i++) this.sealPool[i].grp.visible = false;
      return;
    }
    const seals = game.seals || [];
    let used = 0;
    const canRay = !!(this.boss3D && this.boss3D.hitMesh && this.bossContainer.visible);
    if (canRay) this.boss3D.group.updateMatrixWorld(true);
    // README §5-1: 1~2챕터 밝은 배경에서는 alpha/ RGBA + NormalBlending으로 대비 확보, 3~5챕터는 Additive 네온 글로우!
    const ch = game.currentChapter ? game.currentChapter() : CHAPTERS[0];
    const isBright = ch.tone === 'bright' || ch.tone === 'frost';

    for (let i = 0; i < seals.length && used < this.sealPool.length; i++) {
      const s = seals[i];
      if (s.hit || s.dead) continue;
      const p = game.sealWorld(s);
      const poolItem = this.sealPool[used++];
      const life = clamp(1 - s.t / Math.max(0.01, s.life), 0, 1);
      // 코어 0.9~1.4s 사인 맥동 (약 1.15s 주기)
      const corePulse = 1 + Math.sin(this.t * 5.5 + s.id * 1.7) * 0.16;

      // v9.2.0: 보스 몸통이 어두운 흑요석이라 약점 마커는 챕터와 무관하게 항상 가산 발광 (검은 구멍처럼 보이던 문제)
      if (poolItem.brightMode !== false) {
        poolItem.brightMode = false;
        poolItem.reticleMat.map = this.getVfxTex('wpReticle', false);
        poolItem.coreMat.map = this.getVfxTex('wpCore', false);
        poolItem.reticleMat.blending = THREE.AdditiveBlending;
        poolItem.coreMat.blending = THREE.AdditiveBlending;
        poolItem.reticleMat.needsUpdate = true;
        poolItem.coreMat.needsUpdate = true;
      }

      let pos = this.screenToWorld(p.x, p.y, 0.98);
      let normal = new THREE.Vector3(0, 0, 1);
      if (canRay) {
        this._ndc.set((p.x / this.w) * 2 - 1, -(p.y / this.h) * 2 + 1);
        this._raycaster.setFromCamera(this._ndc, this.camera);
        const hits = this._raycaster.intersectObject(this.boss3D.hitMesh, false);
        if (hits.length > 0) {
          pos.copy(hits[0].point);
          if (hits[0].face) {
            normal.copy(hits[0].face.normal).transformDirection(this.boss3D.hitMesh.matrixWorld).normalize();
          }
          pos.addScaledVector(normal, 0.065);
        }
      }

      poolItem.grp.visible = true;
      poolItem.grp.position.copy(pos);
      poolItem.grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
      poolItem.grp.scale.setScalar(0.84 + life * 0.24);
      // vfx_weakpoint_reticle: Z축 시계 방향 0.15 rev/s 회전 (README §5)
      poolItem.reticle.rotation.z = -this.t * (0.15 * TAU) + s.id;
      poolItem.core.scale.setScalar(0.46 * corePulse);
      poolItem.reticleMat.opacity = clamp(0.55 + life * 0.45, 0, 1);
      poolItem.coreMat.opacity = clamp((0.62 + 0.34 * Math.sin(this.t * 5.5 + s.id)) * (0.45 + life * 0.55), 0, 1);
    }
    for (let i = used; i < this.sealPool.length; i++) {
      this.sealPool[i].grp.visible = false;
    }
  }

  updateOrbitals3D(game, tier) {
    const list = game.orbital || [];
    const k = this.pxToWorld(0);
    for (let i = 0; i < this.orbitalPool.length; i++) {
      const item = this.orbitalPool[i];
      if (i >= list.length || game.mode === 'title') {
        item.grp.visible = false;
        continue;
      }
      const o = list[i];
      const wp = this.screenToWorld(o.x, o.y, Math.sin(o.angle) * this.baseR * k * 0.65);
      item.grp.visible = true;
      item.grp.position.copy(wp);
      item.grp.lookAt(this.bossContainer.position);
      item.mat.emissive.set(tier.accent || '#7ceaff');
      item.halo.material.color.set(tier.accent || '#7ceaff');
    }
  }

  updateBeam3D(game, dt) {
    const tb = game.thermalBeam;
    const on = !!(tb && tb.active && game.mode === 'run' && game.target && !game.target.broken);
    this.beamGroup.visible = on;
    if (!on) return;

    const tx = tb.tx || this.cx;
    const ty = tb.ty || this.cy;
    const heat = clamp(tb.heat || 0, 0, 1);
    const origin = this.screenToWorld(this.cx + (tx - this.cx) * 0.12, this.h * 1.04, 2.2);
    const target = this.screenToWorld(tx, ty, 0.72);
    if (this.boss3D && this.boss3D.hitMesh && this.bossContainer.visible) {
      this._ndc.set((tx / this.w) * 2 - 1, -(ty / this.h) * 2 + 1);
      this._raycaster.setFromCamera(this._ndc, this.camera);
      const hits = this._raycaster.intersectObject(this.boss3D.hitMesh, false);
      if (hits.length > 0) target.copy(hits[0].point);
    }

    const dir = target.clone().sub(origin);
    const dist = Math.max(0.1, dir.length());
    this.beamOuter.position.copy(origin);
    this.beamOuter.lookAt(target);
    this.beamOuter.scale.set(0.8 + heat * 0.9, 0.8 + heat * 0.9, dist);

    this.beamCore.position.copy(origin);
    this.beamCore.lookAt(target);
    this.beamCore.scale.set(0.85 + heat * 0.8, 0.85 + heat * 0.8, dist);

    this.beamFlare.position.copy(target);
    this.beamFlare.scale.setScalar(0.85 + heat * 1.15 + Math.sin(this.t * 45) * 0.18);
    // 차원 관통검: 시안 에너지 검기 → 고열 시 황금빛으로 과열
    this.beamOuterMat.color.setRGB(lerp(0.13, 1.0, heat), lerp(0.95, 0.82, heat), lerp(1.0, 0.38, heat));

    // 관통 검기 스파크 방출
    if (dt > 0 && Math.random() < 0.85) {
      this.spawnSpark3D(target.x, target.y, target.z, (Math.random() - 0.5) * 4.5, 1.2 + Math.random() * 3.8, 1.5 + Math.random() * 2.5, heat > 0.5 ? '#ffd166' : '#22f3ff', 0.35);
    }
  }

  updateSplit3D(dt) {
    if (!this.splitState) return;
    const s = this.splitState;
    s.life -= dt;
    if (s.life <= 0) {
      this.clearSplit();
      return;
    }
    const k = clamp(s.life / s.max, 0, 1);

    // #7 A-3: 처치 시 두 조각이 절대로 다시 붙지 않고, 단조 증가로 멀어지며 회전 + 마지막 0.15초에 절단면과 함께 소멸
    const prog = 1 - k;
    const open = (0.14 + Math.pow(prog, 0.72) * 1.15) * s.gap;
    const drop = prog * prog * 0.55;

    s.halfA.position.copy(s.basePos).addScaledVector(s.normal, open);
    s.halfB.position.copy(s.basePos).addScaledVector(s.normal, -open);
    s.halfA.position.y -= drop;
    s.halfB.position.y -= drop;
    s.halfA.rotation.z = s.baseRotZ + open * 0.38;
    s.halfB.rotation.z = s.baseRotZ - open * 0.38;

    const ptA = s.mid.clone().addScaledVector(s.normal, open);
    const ptB = s.mid.clone().addScaledVector(s.normal, -open);
    ptA.y -= drop;
    ptB.y -= drop;
    s.planeA.setFromNormalAndCoplanarPoint(s.normal, ptA);
    s.planeB.setFromNormalAndCoplanarPoint(s.normal.clone().negate(), ptB);

    s.capA.position.copy(ptA);
    s.capB.position.copy(ptB);
    const endFade = s.life < 0.15 ? clamp(s.life / 0.15, 0, 1) : 1.0;
    s.capMat.uniforms.uHot.value = endFade;

    const fade = s.life < 0.22 ? clamp(s.life / 0.22, 0, 1) : 1.0;
    for (const m of s.clonedMats) m.opacity = (m._baseOpacity || 1) * fade;
  }

  updateParticles3D(dt) {
    this._lastDt = dt;
    const floorY = this.floorWorldY() + 0.06;

    // GPU 먼지/별 시간 갱신
    this.starsMat.uniforms.uTime.value = this.t;
    this.dustMat.uniforms.uTime.value = this.t;

    // 1) 3D 스파크
    let sCount = 0;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.life -= dt;
      if (p.life <= 0) { this.sparks.splice(i, 1); continue; }
      p.vy -= 11.5 * dt;
      p.vx *= 1 - 1.2 * dt;
      p.vz *= 1 - 1.2 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < floorY && p.vy < 0) {
        p.y = floorY;
        p.vy *= -0.45;
        p.vx *= 0.72;
        p.vz *= 0.72;
      }

      const a = clamp(p.life / p.maxLife, 0, 1);
      const speed = Math.hypot(p.vx, p.vy, p.vz);
      this._dummy.position.set(p.x, p.y, p.z);
      this._vecA.set(p.x + p.vx, p.y + p.vy, p.z + p.vz);
      this._dummy.lookAt(this._vecA);
      this._dummy.scale.set(a * 1.1, a * 1.1, Math.max(0.4, speed * 0.22) * a);
      this._dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(sCount, this._dummy.matrix);
      this.sparkMesh.setColorAt(sCount, p.color);
      sCount++;
    }
    this.sparkMesh.count = sCount;
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;

    // 2) #7 A-2: 날카로운 에너지 샤드 (바닥에 구르지 않고 빠르게 스쳐 사라짐)
    let shCount = 0;
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const p = this.shards[i];
      p.life -= dt;
      if (p.life <= 0) { this.shards.splice(i, 1); continue; }
      p.vy -= 9.0 * dt;
      p.vx *= 1 - 1.4 * dt;
      p.vz *= 1 - 1.4 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;
      p.hot = Math.max(0, p.hot - dt * 2.6);

      const fade = clamp(p.life / 0.22, 0, 1);
      this._dummy.position.set(p.x, p.y, p.z);
      this._dummy.rotation.set(p.rx, p.ry, p.rz);
      this._dummy.scale.set(p.sx * fade, p.sy * fade, p.sz * fade);
      this._dummy.updateMatrix();
      this.shardMesh.setMatrixAt(shCount, this._dummy.matrix);
      this._color.copy(p.bodyCol).lerp(p.hotCol, p.hot * 0.65);
      this.shardMesh.setColorAt(shCount, this._color);
      shCount++;
    }
    this.shardMesh.count = shCount;
    this.shardMesh.instanceMatrix.needsUpdate = true;
    if (this.shardMesh.instanceColor) this.shardMesh.instanceColor.needsUpdate = true;

    // 2.5) v9.2.0: 묵직한 암석 파편 물리 업데이트
    if (this.rockMesh && this.rocks) {
      let rCount = 0;
      const floorY = this.floorWorldY() + 0.04;
      for (let i = this.rocks.length - 1; i >= 0; i--) {
        const p = this.rocks[i];
        p.life -= dt;
        if (p.life <= 0) { this.rocks.splice(i, 1); continue; }
        p.vy -= 11.0 * dt;
        p.vx *= 1 - 0.9 * dt;
        p.vz *= 1 - 0.9 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.rx += p.vrx * dt; p.ry += p.vry * dt; p.rz += p.vrz * dt;
        if (p.y < floorY && p.vy < 0) { p.y = floorY; p.vy *= -0.34; p.vx *= 0.7; p.vz *= 0.7; p.vrx *= 0.5; p.vrz *= 0.5; }
        const fade = clamp(p.life / 0.3, 0, 1);
        this._dummy.position.set(p.x, p.y, p.z);
        this._dummy.rotation.set(p.rx, p.ry, p.rz);
        this._dummy.scale.setScalar(Math.max(0.001, p.s * fade));
        this._dummy.updateMatrix();
        this.rockMesh.setMatrixAt(rCount, this._dummy.matrix);
        rCount++;
      }
      this.rockMesh.count = rCount;
      this.rockMesh.instanceMatrix.needsUpdate = true;
    }

    // 3) 2티어 탈락 장갑판 물리 낙하
    for (let i = this.fallingPlates.length - 1; i >= 0; i--) {
      const fp = this.fallingPlates[i];
      fp.life -= dt;
      if (fp.life <= 0) { this.scene.remove(fp.mesh); this.fallingPlates.splice(i, 1); continue; }
      fp.vy -= 12.5 * dt;
      fp.mesh.position.x += fp.vx * dt;
      fp.mesh.position.y += fp.vy * dt;
      fp.mesh.position.z += fp.vz * dt;
      fp.mesh.rotation.x += fp.rx * dt;
      fp.mesh.rotation.y += fp.ry * dt;
      fp.mesh.rotation.z += fp.rz * dt;
      if (fp.mesh.position.y < floorY + 0.1 && fp.vy < 0) {
        fp.mesh.position.y = floorY + 0.1;
        fp.vy *= -0.38;
        fp.vx *= 0.68;
        fp.vz *= 0.68;
        fp.rx *= 0.5; fp.ry *= 0.5; fp.rz *= 0.5;
      }
      if (fp.life < 0.45) {
        fp.mesh.scale.multiplyScalar(1 - dt * 2.2);
      }
    }

    // 4) 충격파 링
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) { this.vfxGroup.remove(r.mesh); r.geo.dispose(); r.mat.dispose(); this.rings.splice(i, 1); continue; }
      const a = clamp(r.life / r.maxLife, 0, 1);
      r.r = lerp(r.r, r.max, 1 - Math.pow(0.004, dt));
      r.mesh.scale.setScalar(Math.max(0.01, r.r));
      r.mat.opacity = a * a * 0.85;
    }

    // 5) 참격 리본
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.life -= dt;
      if (s.life <= 0) { this.vfxGroup.remove(s.mesh); s.geo.dispose(); s.mat.dispose(); this.slashes.splice(i, 1); continue; }
      const a = clamp(s.life / s.maxLife, 0, 1);
      s.mat.opacity = (s.faint ? 0.3 : 0.95) * a;
    }

    // 6) 번개
    for (let i = this.lightning.length - 1; i >= 0; i--) {
      const l = this.lightning[i];
      l.life -= dt;
      if (l.life <= 0) { this.vfxGroup.remove(l.line); l.geo.dispose(); l.mat.dispose(); this.lightning.splice(i, 1); continue; }
      l.mat.opacity = clamp(l.life / l.max, 0, 1);
    }

    // 7) 연기 플룸
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const sm = this.smokes[i];
      sm.life -= dt;
      if (sm.life <= 0) { this.vfxGroup.remove(sm.mesh); sm.geo.dispose(); sm.mat.dispose(); this.smokes.splice(i, 1); continue; }
      sm.mesh.position.x += sm.vx * dt;
      sm.mesh.position.y += sm.vy * dt;
      sm.mesh.scale.multiplyScalar(1 + dt * 1.15);
      sm.mat.opacity = clamp(sm.life / sm.max, 0, 1) * 0.24;
    }

    // 7.5) #7 Module A: 절단 흔적 공명 순차 발광 & 법선 파편 폭발
    for (let i = this.scarBursts.length - 1; i >= 0; i--) {
      const sb = this.scarBursts[i];
      if (sb.delay > 0) { sb.delay -= dt; continue; }
      if (!sb.fired) {
        sb.fired = true;
        const mx = this.cx + (sb.dx1 + sb.dx2) * 0.5;
        const my = this.cy + (sb.dy1 + sb.dy2) * 0.5;
        const len = Math.max(1, Math.hypot(sb.dx2 - sb.dx1, sb.dy2 - sb.dy1));
        const nx = -(sb.dy2 - sb.dy1) / len;
        const ny = (sb.dx2 - sb.dx1) / len;
        const wp = this.screenToWorld(mx, my, 0.55);
        const spCount = sb.lowFx ? 3 : 7;
        for (let k = 0; k < spCount; k++) {
          const sign = k % 2 ? 1 : -1;
          const sp = 2.5 + Math.random() * 5.2;
          this.spawnSpark3D(wp.x, wp.y, wp.z, nx * sign * sp + (Math.random() - 0.5) * 2.0, -ny * sign * sp + (Math.random() - 0.5) * 2.0, 1.2 + Math.random() * 2.4, k % 2 ? '#4fd8ff' : '#fff4d6', 0.36);
        }
        if (!sb.lowFx) this.spawnShard3D(wp.x, wp.y, wp.z, sb.tier, 0.85);
      }
      sb.life -= dt;
      if (sb.life <= 0) this.scarBursts.splice(i, 1);
    }

    // 7.6) #7 Module B: 에너지 코어 흡수 입자 업데이트
    for (let i = this.coreAbsorbs.length - 1; i >= 0; i--) {
      const ca = this.coreAbsorbs[i];
      ca.life -= dt;
      if (ca.life <= 0) { this.coreAbsorbs.splice(i, 1); continue; }
      const p = 1 - clamp(ca.life / ca.maxLife, 0, 1);
      if (p < 0.28) {
        ca.x += ca.vx * dt;
        ca.y += ca.vy * dt;
        ca.vx *= 1 - 4 * dt;
        ca.vy *= 1 - 4 * dt;
      } else {
        const pull = 1 - Math.pow(0.0005, dt);
        ca.x = lerp(ca.x, ca.tx, pull);
        ca.y = lerp(ca.y, ca.ty, pull);
      }
    }

    // 8) #7 A-1: 3D 표면 균열 냉각 + vfx_weakpoint_crack 표면 데칼 라운드 내내 누적·HP 비례 발광
    for (const cr of this.cracks3D) {
      cr.heat = Math.max(0.24, cr.heat - dt * 0.55);
      cr.mat.opacity = 0.35 + cr.heat * 0.65;
    }
    const hpHeat = this._lastDmgHeat || 0;
    for (let i = 0; i < this.crackDecals.length; i++) {
      const dc = this.crackDecals[i];
      dc.mat.opacity = clamp(dc.baseOpacity * (0.72 + hpHeat * 0.45), 0, 1);
    }

    // 9) 제로 GC 2D VFX 텍스처 평면 풀 업데이트 (참격/치명/관통/임팩트/충격파/스파크)
    for (let i = 0; i < this.vfxQuadPool.length; i++) {
      const q = this.vfxQuadPool[i];
      if (!q.active) continue;
      q.life -= dt;
      if (q.life <= 0) {
        q.active = false;
        q.mesh.visible = false;
        continue;
      }
      const p = 1 - clamp(q.life / Math.max(0.001, q.maxLife), 0, 1);
      const easeOut = 1 - Math.pow(1 - p, 2.2);
      const sx = lerp(q.sx0, q.sx1, easeOut);
      const sy = lerp(q.sy0, q.sy1, easeOut);
      q.mesh.scale.set(sx, sy, 1);
      if (q.rotSpd) q.mesh.rotation.z += q.rotSpd * dt;
      const a = 1 - p;
      q.mat.opacity = q.baseOpacity * a * (0.45 + 0.55 * a);
    }

    // 9.5) #8 Part B-2: 직선 광선 칼날 빔 풀 업데이트 (30ms 팽창 → 수축 소멸)
    if (this.beamPool) {
      for (let i = 0; i < this.beamPool.length; i++) {
        const b = this.beamPool[i];
        if (!b.active) continue;
        b.life -= dt;
        if (b.life <= 0) {
          b.active = false;
          b.grp.visible = false;
          continue;
        }
        const elapsed = b.maxLife - b.life;
        const p = 1 - clamp(b.life / Math.max(0.001, b.maxLife), 0, 1);
        const swell = elapsed < 0.03 ? lerp(0.85, 1.6, elapsed / 0.03) : lerp(1.6, 0.0, (elapsed - 0.03) / Math.max(0.01, b.maxLife - 0.03));
        const alpha = 1 - p * p;
        b.grp.scale.set(b.len, Math.max(0.01, b.thick * swell), 1);
        b.coreMat.opacity = alpha;
        b.bodyMat.opacity = alpha * 0.75;
        b.edgeMat.opacity = alpha * 0.50;
      }
    }

    // 임팩트 라이트 감쇠
    this.impactLight.intensity = Math.max(0, this.impactLight.intensity - dt * 140);
  }

  updatePopups(dt) {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      if (p.life <= 0) { this.popups.splice(i, 1); continue; }
      p.vy += (p.g || 0) * dt;
      p.vx += (p.ax || 0) * dt;
      p.x += (p.vx || 0) * dt;
      p.y += p.vy * dt;
    }
    this.comboPop = Math.max(0, this.comboPop - dt * 3.2);
  }

  updateCameraAndPostFX(game, tier, title, dt) {
    const st = (game.save && game.save.settings) || {};
    const lowFx = !!(st.lowFx || (game.save && game.save.reduced));
    const shakeOn = st.shake !== false;
    const calm = lowFx ? 0.25 : 1;
    const sh = shakeOn ? this.shake * calm : 0;
    this.shake = Math.max(0, this.shake - dt * 3.6);

    const sx = ((Math.random() - 0.5) * 0.30 + (this.shakeDirX || 0) * 0.12) * sh;
    const sy = ((Math.random() - 0.5) * 0.25 - (this.shakeDirY || 0) * 0.10) * sh;
    const zPunch = this.zoom * calm * 3.0;
    this.camera.position.set(sx, sy, this.baseCamZ - zPunch);
    this.camera.lookAt(sx * 0.2, sy * 0.2, 0);

    // 줌 펀치 & 색수차 & 플래시 감쇠
    this.zoom = Math.max(0, this.zoom - dt * 0.45);
    this.chroma = Math.max(0, this.chroma - dt * 0.055);
    this.flash = Math.max(0, this.flash - dt * 2.8);

    // 5챕터 2D 배경 + 타이틀(bg_title.png) + 결산 CCTV(bg_result_cctv.png) 크로스페이드 갱신
    // 결산에서는 시련 정보가 이미 지워지므로 마지막 전투의 챕터를 기억해 쓴다
    const results = game.mode === 'results';
    if (!results || !this.lastChapter) this.lastChapter = game.currentChapter ? game.currentChapter() : CHAPTERS[0];
    const ch = this.lastChapter;
    const bgSpec = title && ASSETS.bg && ASSETS.bg.title
      ? { bg: ASSETS.bg.title }
      : results && (!game.target || game.target.broken) && ASSETS.bg && ASSETS.bg.resultCctv
        ? { bg: ASSETS.bg.resultCctv }
        : ch;
    this.syncChapterBg(bgSpec, dt, title);

    this.applyChapterLight(ch);

    // 3D 보스 보호막 오라 갱신
    if (this.shieldMesh) {
      const hasShield = !!(game.target && !game.target.broken && game.target.shield > 0 && !title && !results);
      this.shieldMesh.visible = hasShield;
      if (hasShield) {
        this.shieldMesh.position.copy(this.bossContainer.position);
        const s = Math.max(this.bossContainer.scale.x, this.bossContainer.scale.y) * 0.72;
        this.shieldMesh.scale.setScalar(s);
        this.shieldMesh.rotation.y = this.t * 0.55;
        this.shieldMesh.rotation.x = this.t * 0.3;
        this.shieldMat.uniforms.uTime.value = this.t;
        this.shieldMat.uniforms.uOpacity.value = 0.36 + 0.08 * Math.sin(this.t * 5);
      }
    }

    // 챕터 밝기에 맞춘 노출/블룸/비네트 자동 보정 (초반 밝은 연구소 백화 방지!)
    const isBright = ch.tone === 'bright' || ch.tone === 'frost';
    const targetExp = title ? 1.08 : isBright ? 0.96 : 1.04;
    this.gl.toneMappingExposure = lerp(this.gl.toneMappingExposure, targetExp, Math.min(1, dt * 6));
    this.bloomPass.threshold = isBright ? 1.08 : 0.92;
    this.bloomPass.strength = lowFx ? 0.04 : (isBright ? 0.16 : 0.28);

    this.fxPass.uniforms.uChroma.value = this.chroma * calm + this.skillSplit * 0.010 * calm;
    this.fxPass.uniforms.uFlash.value = this.flash * calm;
    this.fxPass.uniforms.uFever.value = game.freezeT > 0 ? 0 : 0;
    this.fxPass.uniforms.uVignette.value = isBright ? 0.28 : 0.52;
    this.fxPass.uniforms.uTime.value = this.t;

    // 2D 문양 폭발 잔상 수명 감소
    for (let i = this.runeFx.length - 1; i >= 0; i--) {
      this.runeFx[i].life -= dt;
      if (this.runeFx[i].life <= 0) this.runeFx.splice(i, 1);
    }
    // 스킬 4단 시네마틱 타임라인 + 80ms RGB 스플릿
    if (this.skillCine) {
      this.skillCine.t += dt;
      if (this.skillCine.t >= this.skillCine.dur) this.skillCine = null;
    }
    this.skillSplit = Math.max(0, (this.skillSplit || 0) - dt / 0.08);
  }

  getBgTexture(url) {
    if (!url) return null;
    if (!this.bgTextures[url]) {
      const tex = this.bgTexLoader.load(`${url}?v=20261207v43`);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.bgTextures[url] = tex;
    }
    return this.bgTextures[url];
  }

  syncChapterBg(ch, dt, title = false) {
    if (!this.bgPlaneA || !ch || !ch.bg) return;
    if (this.bgDimPlane) this.bgDimPlane.visible = false;
    this.bgPlaneA.visible = true;
    if (this.bgCurUrl !== ch.bg) {
      const modeBgs = ASSETS.bg ? [ASSETS.bg.title, ASSETS.bg.resultCctv] : [];
      const isModeCut = !this.bgCurUrl || modeBgs.includes(this.bgCurUrl) || modeBgs.includes(ch.bg);
      if (!isModeCut) {
        this.bgPrevUrl = this.bgCurUrl;
        this.bgMatA.map = this.getBgTexture(this.bgPrevUrl);
        this.bgMatA.needsUpdate = true;
        this.bgMatB.map = this.getBgTexture(ch.bg);
        this.bgMatB.needsUpdate = true;
        this.bgPlaneB.visible = true;
        this.bgFade = 0;
      } else {
        this.bgMatA.map = this.getBgTexture(ch.bg);
        this.bgMatA.needsUpdate = true;
        this.bgMatB.opacity = 0;
        this.bgPlaneB.visible = false;
        this.bgFade = 1;
      }
      this.bgCurUrl = ch.bg;
    }
    if (this.bgFade < 1) {
      this.bgFade = Math.min(1, this.bgFade + dt * 3.8);
      this.bgMatB.opacity = this.bgFade;
      if (this.bgFade >= 1) {
        if (this.bgMatB.map) {
          this.bgMatA.map = this.bgMatB.map;
          this.bgMatA.needsUpdate = true;
        }
        this.bgMatB.opacity = 0;
        this.bgPlaneB.visible = false;
      }
    }
    const dist = this.baseCamZ - (-24);
    const visH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(this.fov * 0.5));
    const visW = visH * (this.w / Math.max(1, this.h));
    const imgAspect = 1376 / 768;
    let pw = visW, ph = visH;
    if (visW / visH > imgAspect) ph = visW / imgAspect;
    else pw = visH * imgAspect;
    const pad = title ? 1.08 : 1.04;
    this.bgPlaneA.scale.set(pw * pad, ph * pad, 1);
    this.bgPlaneB.scale.set(pw * pad, ph * pad, 1);
    const ox = title ? -(this._titlePtrX || 0) * 0.55 : 0;
    const oy = title ? (this._titlePtrY || 0) * 0.35 : 0;
    this.bgPlaneA.position.set(ox, oy, -24);
    this.bgPlaneB.position.set(ox, oy, -23.9);
  }

  // ─────────────────────────────────────────────── 선명한 2D 오버레이 (라이브 타이틀 스캔 · 문양 드래그 · 논블로킹 튜토리얼 · 피해 숫자 · 조준선)
  drawOverlay2D(game, tier) {
    const c = this.fxCtx;
    if (!c) return;
    c.setTransform(this.fxDpr, 0, 0, this.fxDpr, 0, 0);
    c.clearRect(0, 0, this.w, this.h);

    if (game.mode === 'title') {
      this.drawTitleLiveFX(c, game);
      return;
    }

    if (game.freezeT > 0 || game.overkillTimerFreeze) this.drawFreezeOverlay(c, game);
    this.drawRuneExplosions(c);
    this.drawSkillCine(c);
    // #22: 섹터 전환(break)·오버킬 연쇄 중에도 드로잉 궤적과 커서를 끊김 없이 유지!
    if (game.mode === 'run' || game.mode === 'break') {
      this.drawCoreExposure2D(c, game);
      this.drawScars2D(c, game);
      this.drawCoreAbsorbs2D(c);
      this.drawTrail2D(c, game);
      this.drawGestureOverlay(c, game);
    }
    this.drawHints(c, game);
    // 남은 시간 3.0초 이하: 화면 네 가장자리 미세 적색 경고 비네팅 펄스
    if ((game.mode === 'run' || game.mode === 'break') && game.timeLeft <= 3.0 && !(game.freezeT > 0)) {
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 9.5);
      const a = 0.13 + 0.11 * pulse;
      const g = c.createRadialGradient(this.w * 0.5, this.h * 0.5, Math.min(this.w, this.h) * 0.30, this.w * 0.5, this.h * 0.5, Math.max(this.w, this.h) * 0.72);
      g.addColorStop(0, 'rgba(255, 20, 20, 0)');
      g.addColorStop(0.72, `rgba(255, 26, 26, ${(a * 0.38).toFixed(3)})`);
      g.addColorStop(1, `rgba(255, 8, 8, ${a.toFixed(3)})`);
      c.save();
      c.fillStyle = g;
      c.fillRect(0, 0, this.w, this.h);
      c.restore();
    }
    this.drawPopups(c);
    if (game.mode === 'run' || game.mode === 'break') this.drawCursor(c, game);
  }

  // #15: 라이브 타이틀 — 모노리스 위 스캔 레이저 + 미세 부유 파티클 + 마우스 시차 반응
  drawTitleLiveFX(c, game) {
    const px = (this._titlePtrX || 0) * 18;
    const py = (this._titlePtrY || 0) * 12;
    const cx = this.cx + px * 0.5;
    const cy = this.cy + py * 0.5;
    const R = this.baseR * 1.15;

    c.save();
    // 1) 미세 부유 파티클 (20개 결정론적 루프)
    for (let i = 0; i < 20; i++) {
      const seed = i * 1.618033;
      const fx = ((seed * 317.3) % 1) * this.w + Math.sin(this.t * 0.6 + i) * 14 + px * (0.3 + (i % 3) * 0.25);
      const fy = ((1 - ((this.t * (0.045 + (i % 4) * 0.012) + seed) % 1)) * this.h) + py * 0.35;
      const rad = 1.4 + (i % 3) * 0.9;
      const a = 0.22 + 0.35 * (0.5 + 0.5 * Math.sin(this.t * 1.8 + i * 2.1));
      c.fillStyle = i % 5 === 0 ? `rgba(255, 107, 0, ${a.toFixed(3)})` : `rgba(0, 229, 255, ${a.toFixed(3)})`;
      c.beginPath();
      c.arc(fx, fy, rad, 0, TAU);
      c.fill();
    }

    // 2) 스캔 레이저 수평 스윕
    const sweep = 0.5 - 0.5 * Math.cos(this.t * 1.15);
    const scanY = cy - R + sweep * (R * 2);
    const bandW = Math.min(this.w * 0.68, R * 3.1);
    const x0 = cx - bandW * 0.5;
    const x1 = cx + bandW * 0.5;

    const grad = c.createLinearGradient(0, scanY - 34, 0, scanY + 34);
    grad.addColorStop(0, 'rgba(0, 229, 255, 0)');
    grad.addColorStop(0.5, 'rgba(0, 229, 255, 0.16)');
    grad.addColorStop(1, 'rgba(0, 229, 255, 0)');
    c.fillStyle = grad;
    c.fillRect(x0, scanY - 34, bandW, 68);

    const lineG = c.createLinearGradient(x0, 0, x1, 0);
    lineG.addColorStop(0, 'rgba(0, 229, 255, 0)');
    lineG.addColorStop(0.2, 'rgba(0, 229, 255, 0.72)');
    lineG.addColorStop(0.5, 'rgba(210, 252, 255, 0.95)');
    lineG.addColorStop(0.8, 'rgba(0, 229, 255, 0.72)');
    lineG.addColorStop(1, 'rgba(0, 229, 255, 0)');
    c.strokeStyle = lineG;
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(x0, scanY);
    c.lineTo(x1, scanY);
    c.stroke();

    // 스캔 프레임 코너 브래킷
    const bx = R * 1.28, by = R * 1.02, br = 16;
    c.strokeStyle = 'rgba(0, 229, 255, 0.28)';
    c.lineWidth = 1.4;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const ex = cx + sx * bx, ey = cy + sy * by;
      c.beginPath();
      c.moveTo(ex - sx * br, ey); c.lineTo(ex, ey); c.lineTo(ex, ey - sy * br);
      c.stroke();
    }
    c.restore();
  }

  drawFreezeOverlay(c, game) {
    const a = game.freezeT > 0 ? clamp(game.freezeT / 2.2, 0, 1) : 0.45;
    c.save();
    const g = c.createRadialGradient(this.cx, this.cy, this.baseR * 0.9, this.cx, this.cy, Math.max(this.w, this.h) * 0.65);
    g.addColorStop(0, 'rgba(0, 229, 255, 0)');
    g.addColorStop(1, `rgba(0, 229, 255, ${(0.26 * a).toFixed(3)})`);
    c.fillStyle = g;
    c.fillRect(0, 0, this.w, this.h);
    c.restore();
  }

  drawRuneExplosions(c) {
    for (const fx of this.runeFx) {
      const a = clamp(fx.life / fx.max, 0, 1);
      const R = this.baseR * (1.2 + (1 - a) * 0.9);
      c.save();
      c.globalAlpha = a * 0.9;
      c.strokeStyle = fx.color || '#00e5ff';
      c.shadowColor = fx.color || '#00e5ff';
      c.shadowBlur = 24;
      c.lineWidth = 4 + a * 4;
      if (fx.skillId === 'vcut' || fx.skillId === 'circle') {
        this.traceVcut(c, this.cx, this.cy, R * 0.88);
        c.stroke();
      } else if (fx.skillId === 'zslash' || fx.skillId === 'triangle') {
        this.traceZslash(c, this.cx, this.cy, R * 0.88);
        c.stroke();
      } else if (fx.skillId === 'tristrike' || fx.skillId === 'hourglass') {
        this.traceTriangle(c, this.cx, this.cy, R * 0.92);
        c.stroke();
      } else if (fx.skillId === 'timecross' || fx.skillId === 'star') {
        this.traceHourglass(c, this.cx, this.cy, R * 0.86);
        c.stroke();
      }
      c.restore();
    }
  }

  // 스킬 발동 4단 시네마틱 시퀀스 (2D 가산 레이어 · 등급 비례 스케일링)
  drawSkillCine(c) {
    const fx = this.skillCine;
    if (!fx) return;
    const t = fx.t, g = fx.grade;
    const cx = fx.cx, cy = fx.cy, R = fx.r;

    // 1단계 — 예비 암전 (0~70ms, rgba(2,6,12,0.45) → 0)
    if (t < 0.07) {
      const k = 1 - t / 0.07;
      c.save();
      c.globalAlpha = 0.45 * k;
      c.fillStyle = '#02060c';
      c.fillRect(0, 0, this.w, this.h);
      c.restore();
    }

    // 2단계 — 가산 혼합 플라즈마 빔 (70~320ms, 순백 코어 + 시안/용암 주황 3중 레이어)
    if (t >= 0.06 && t <= 0.34) {
      const p = clamp((t - 0.07) / 0.18, 0, 1);
      const grow = 1 - Math.pow(1 - p, 3);
      const fade = t < 0.24 ? 1 : Math.max(0, 1 - (t - 0.24) / 0.10);
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (const s of fx.segs) {
        const len = Math.hypot(s[2] - s[0], s[3] - s[1]);
        c.setLineDash([Math.max(1, len * grow), 1e5]);
        c.beginPath(); c.moveTo(s[0], s[1]); c.lineTo(s[2], s[3]);
        c.strokeStyle = fx.color2;
        c.globalAlpha = 0.34 * fade;
        c.lineWidth = 9 + g * 7;
        c.shadowColor = fx.color2;
        c.shadowBlur = 28 + g * 7;
        c.stroke();
        c.strokeStyle = '#22f3ff';
        c.globalAlpha = 0.82 * fade;
        c.lineWidth = 2.8 + g * 3.4;
        c.shadowColor = '#00e5ff';
        c.shadowBlur = 20 + g * 4;
        c.stroke();
        c.strokeStyle = '#ffffff';
        c.globalAlpha = 0.97 * fade;
        c.lineWidth = Math.max(1.2, 1.2 + g * 0.7);
        c.shadowColor = '#ffffff';
        c.shadowBlur = 10;
        c.stroke();
      }
      c.restore();
    }

    // 3단계 — 다중 VFX 폭발 & 충격파 링 (140~500ms, 등급 비례)
    if (t >= 0.14 && t <= 0.52) {
      const p = clamp((t - 0.14) / 0.34, 0, 1);
      const a = (1 - p) * (1 - p);
      c.save();
      c.globalCompositeOperation = 'lighter';
      const rad = R * (0.5 + p * 1.65);
      const gr = c.createRadialGradient(cx, cy, 0, cx, cy, rad);
      gr.addColorStop(0, `rgba(255,250,235,${(0.72 * a).toFixed(3)})`);
      gr.addColorStop(0.35, `rgba(255,150,40,${(0.40 * a).toFixed(3)})`);
      gr.addColorStop(1, 'rgba(255,80,0,0)');
      c.fillStyle = gr;
      c.beginPath(); c.arc(cx, cy, rad, 0, TAU); c.fill();
      for (let k = 0; k < g + 1; k++) {
        const rp = clamp(p * 1.3 - k * 0.13, 0, 1);
        if (rp <= 0) continue;
        c.globalAlpha = (1 - rp) * 0.62;
        c.strokeStyle = k % 2 ? '#ff7a00' : '#8ef5ff';
        c.lineWidth = 2.2 + (1 - rp) * 2.4;
        c.beginPath();
        c.ellipse(cx, cy, R * (0.5 + rp * 1.7), R * (0.4 + rp * 1.35), k * 0.33, 0, TAU);
        c.stroke();
      }
      c.restore();
    }

    // 4단계 — 작열 절단 잔상 + 불티 파편 (0.4~1.45s, 서서히 식으며 소멸)
    if (t >= 0.36) {
      const p = clamp((t - 0.40) / Math.max(0.2, fx.dur - 0.40), 0, 1);
      const a = Math.pow(1 - p, 2.1);
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (let i = 0; i < fx.segs.length; i++) {
        const s = fx.segs[i];
        c.beginPath(); c.moveTo(s[0], s[1]); c.lineTo(s[2], s[3]);
        c.globalAlpha = 0.78 * a;
        c.strokeStyle = i % 2 ? '#ffb347' : '#ff5a12';
        c.shadowColor = '#ff4d00';
        c.shadowBlur = 22 * a;
        c.lineWidth = (5 + g * 2.2) * (0.5 + 0.5 * a);
        c.stroke();
        c.globalAlpha = 0.9 * a;
        c.strokeStyle = 'rgba(255, 232, 190, 0.85)';
        c.lineWidth = 1.5 + a * 1.2;
        c.stroke();
        const n = 6 + g * 5;
        for (let k = 0; k < n; k++) {
          const seed = ((i * 37 + k * 17) % 100) / 100;
          const tt = (this.t * 0.85 + seed) % 1;
          const ex = s[0] + (s[2] - s[0]) * seed + Math.sin(this.t * 3 + k * 1.7) * 10 * tt;
          const ey = s[1] + (s[3] - s[1]) * seed + tt * (46 + g * 8) - (k % 3) * 7;
          c.globalAlpha = a * (1 - tt) * 0.95;
          c.fillStyle = k % 3 ? '#ffb020' : '#fff2c8';
          c.beginPath(); c.arc(ex, ey, 1.2 + (k % 2) * 1.0, 0, TAU); c.fill();
        }
      }
      c.restore();
    }
  }

  drawCoreExposure2D(c, game) {
    const t = game.target;
    if (!t || t.broken) return;
    const hpRatio = clamp(t.hp / Math.max(1, t.maxHp), 0, 1);
    if (hpRatio > 0.70) return;

    const ox = this._bossScreenX != null ? this._bossScreenX : this.cx;
    const oy = this._bossScreenY != null ? this._bossScreenY : this.cy;

    const stage = hpRatio <= 0.15 ? 3 : hpRatio <= 0.40 ? 2 : 1;
    const pulseHz = stage === 3 ? 14.0 : stage === 2 ? 6.0 : 3.2;
    const pulse = 0.72 + 0.28 * Math.sin(this.t * pulseHz);
    const radius = this.baseR * (stage === 3 ? 0.62 : stage === 2 ? 0.44 : 0.28) * pulse;
    const alpha = (stage === 3 ? 0.56 : stage === 2 ? 0.36 : 0.20) * pulse;

    c.save();
    c.globalCompositeOperation = 'source-over';
    const g = c.createRadialGradient(ox, oy, 0, ox, oy, radius);
    g.addColorStop(0, `rgba(255, 240, 214, ${alpha})`);
    g.addColorStop(0.45, `rgba(255, 85, 0, ${alpha * 0.78})`);
    g.addColorStop(1, 'rgba(255, 85, 0, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(ox, oy, radius, 0, TAU);
    c.fill();

    const rays = stage === 3 ? 7 : stage === 2 ? 5 : 3;
    c.strokeStyle = `rgba(255, 122, 0, ${alpha * 0.9})`;
    c.lineWidth = stage === 3 ? 2.2 : 1.5;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * TAU + (t.seed % 7) * 0.4;
      const len = radius * (0.75 + (i % 2) * 0.35);
      c.beginPath();
      c.moveTo(ox, oy);
      c.lineTo(ox + Math.cos(a) * len, oy + Math.sin(a) * len);
      c.stroke();
    }
    c.restore();
  }

  drawCoreAbsorbs2D(c) {
    if (!this.coreAbsorbs || !this.coreAbsorbs.length) return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const ca of this.coreAbsorbs) {
      const a = clamp(ca.life / ca.maxLife, 0, 1);
      c.fillStyle = ca.col;
      c.shadowColor = ca.col;
      c.shadowBlur = 12;
      c.globalAlpha = a;
      c.beginPath();
      c.arc(ca.x, ca.y, 4.5 * (0.6 + 0.4 * a), 0, TAU);
      c.fill();
    }
    c.restore();
  }

  drawTrail2D(c, game) {
    const tr = game.trail;
    if (!tr || tr.length < 2) return;
    c.save();
    c.globalCompositeOperation = 'source-over';
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let i = 1; i < tr.length; i++) {
      const a = tr[i - 1], b = tr[i];
      const frac = i / (tr.length - 1);
      const alpha = clamp(b.life / (b.maxLife || 0.12), 0, 1) * frac;
      if (alpha <= 0.01) continue;
      const w = 0.6 + 1.5 * frac;
      c.strokeStyle = `rgba(255, 85, 0, ${alpha * 0.68})`;
      c.lineWidth = w * 2.2;
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();

      c.strokeStyle = `rgba(17, 22, 29, ${alpha * 0.88})`;
      c.lineWidth = w * 0.85;
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();
    }
    c.restore();
  }

  drawScars2D(c, game) {
    const hasBursts = this.scarBursts && this.scarBursts.length > 0;
    if (!hasBursts) return;

    const t = game.target;
    const ox = this._bossScreenX != null ? this._bossScreenX : this.cx;
    const oy = this._bossScreenY != null ? this._bossScreenY : this.cy;
    const rx = this.shape.rx * 0.94;
    const ry = this.shape.ry * 0.94;

    c.save();
    c.beginPath();
    c.ellipse(ox, oy, Math.max(12, rx), Math.max(12, ry), 0, 0, TAU);
    c.clip();
    c.globalCompositeOperation = 'source-over';
    for (const sb of this.scarBursts) {
      if (sb.delay > 0) continue;
      const a = clamp(sb.life / sb.maxLife, 0, 1);
      c.beginPath();
      c.moveTo(ox + sb.dx1, oy + sb.dy1);
      c.lineTo(ox + sb.dx2, oy + sb.dy2);
      c.strokeStyle = `rgba(255, 85, 0, ${0.72 * a})`;
      c.lineWidth = 2.1 * a;
      c.shadowColor = '#ff5500';
      c.shadowBlur = 6;
      c.stroke();
    }
    c.restore();
  }

  traceVcut(c, cx, cy, R) {
    c.beginPath();
    c.moveTo(cx - R * 0.82, cy - R * 0.72);
    c.lineTo(cx, cy + R * 0.78);
    c.lineTo(cx + R * 0.82, cy - R * 0.72);
  }

  traceZslash(c, cx, cy, R) {
    const hw = R * 0.80, hh = R * 0.72;
    c.beginPath();
    c.moveTo(cx - hw, cy - hh);
    c.lineTo(cx + hw, cy - hh);
    c.lineTo(cx - hw, cy + hh);
    c.lineTo(cx + hw, cy + hh);
  }

  traceTriangle(c, cx, cy, R) {
    c.beginPath();
    c.moveTo(cx, cy - R * 0.92);
    c.lineTo(cx + R * 0.92, cy + R * 0.72);
    c.lineTo(cx - R * 0.92, cy + R * 0.72);
    c.closePath();
  }

  traceHourglass(c, cx, cy, R) {
    const hw = R * 0.78, hh = R * 0.86;
    c.beginPath();
    c.moveTo(cx - hw, cy - hh);
    c.lineTo(cx + hw, cy - hh);
    c.lineTo(cx - hw, cy + hh);
    c.lineTo(cx + hw, cy + hh);
    c.closePath();
  }

  traceStar(c, cx, cy, R) {
    const order = [0, 2, 4, 1, 3, 0];
    c.beginPath();
    order.forEach((idx, i) => {
      const a = -Math.PI / 2 + (idx / 5) * TAU;
      const x = cx + Math.cos(a) * R;
      const y = cy + Math.sin(a) * R;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    });
  }

  drawGestureOverlay(c, game) {
    const armed = game.armedSkill;
    if (armed) {
      const sk = RUNE_SKILL_BY_ID[armed];
      const R = this.baseR * 0.95;
      c.save();
      c.strokeStyle = 'rgba(255, 85, 0, 0.72)';
      c.setLineDash([10, 8]);
      c.lineWidth = 3;
      if (armed === 'vcut' || armed === 'circle') {
        this.traceVcut(c, this.cx, this.cy, R * 0.86);
        c.stroke();
      } else if (armed === 'zslash' || armed === 'triangle') {
        this.traceZslash(c, this.cx, this.cy, R * 0.86);
        c.stroke();
      } else if (armed === 'tristrike' || armed === 'hourglass') {
        this.traceTriangle(c, this.cx, this.cy, R * 0.9);
        c.stroke();
      } else if (armed === 'timecross' || armed === 'star') {
        this.traceHourglass(c, this.cx, this.cy, R * 0.84);
        c.stroke();
      }
      c.setLineDash([]);
      c.font = '700 18px "Paperlogy", "Pretendard", sans-serif';
      c.fillStyle = '#ff5500';
      c.textAlign = 'center';
      c.fillText(`${sk ? sk.kr : ''} 대기 중 — 한 붓으로 ${sk ? sk.shapeKr : '패턴을 그리세요'} (우클릭 취소)`, this.cx, this.cy - R - 24);
      c.restore();
    }

    // #22: 입력 버퍼 예약 표시
    if (game.bufferedPattern) {
      const bsk = RUNE_SKILL_BY_ID[game.bufferedPattern.skillId];
      c.save();
      c.font = '700 15px "Paperlogy", "Pretendard", sans-serif';
      c.fillStyle = '#ff9848';
      c.textAlign = 'center';
      c.shadowColor = 'rgba(0,0,0,0.95)';
      c.shadowBlur = 8;
      c.fillText(`▲ 입력 버퍼 예약: ${bsk ? bsk.kr : '패턴'} (즉시 발동 대기)`, this.cx, this.cy + this.baseR + 36);
      c.restore();
    }

    // 드래그 중인 검기 문양 잔상
    const pts = game.gesturePts || [];
    if (pts.length >= 2) {
      c.save();
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.strokeStyle = 'rgba(79, 216, 255, 0.85)';
      c.shadowColor = '#4fd8ff';
      c.shadowBlur = 18;
      c.lineWidth = 10;
      c.beginPath();
      pts.forEach((pt, i) => { if (i === 0) c.moveTo(pt.x, pt.y); else c.lineTo(pt.x, pt.y); });
      c.stroke();
      c.strokeStyle = '#fff8dc';
      c.lineWidth = 3.5;
      c.stroke();
      c.restore();
    }
  }

  // #16: 10초 논블로킹 튜토리얼 (1R 점선 화살표 → 첫 참격 시 페이드아웃 · 첫 패턴 충전 시 ○ 1회 가이드)
  drawHints(c, game) {
    if (game.mode !== 'run') return;
    const R = this.baseR;

    // 1) #8 Part D + Phase 4: 첫 1타 성공 전까지 시간 정지 + #ff5500 절단 가이드
    const showGuide = !!(game.tutorialFreeze || (game.save && !game.save.slashGuideDone && game.round === 1 && game.hits === 0 && game.mode === 'run'));
    if (showGuide) {
      const a = 1;
      const p = (this.t % 2.2) / 2.2;
      const x1 = this.cx - R * 1.28, x2 = this.cx + R * 1.28;
      const y1 = this.cy + R * 0.34, y2 = this.cy - R * 0.30;
      const ang = Math.atan2(y2 - y1, x2 - x1);
      c.save();
      c.globalAlpha = a;
      c.setLineDash([9, 10]);
      c.strokeStyle = 'rgba(255, 85, 0, 0.85)';
      c.lineWidth = 3.0;
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
      c.setLineDash([]);

      // 화살표 촉
      c.fillStyle = '#ff5500';
      c.beginPath();
      c.moveTo(x2, y2);
      c.lineTo(x2 - Math.cos(ang - 0.45) * 14, y2 - Math.sin(ang - 0.45) * 14);
      c.lineTo(x2 - Math.cos(ang + 0.45) * 14, y2 - Math.sin(ang + 0.45) * 14);
      c.closePath();
      c.fill();

      // 이동 글로우 헤드
      const hx = lerp(x1, x2, p), hy = lerp(y1, y2, p);
      const gr = c.createRadialGradient(hx, hy, 0, hx, hy, 26);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)');
      gr.addColorStop(0.45, 'rgba(255,85,0,0.55)');
      gr.addColorStop(1, 'rgba(255,85,0,0)');
      c.fillStyle = gr;
      c.beginPath(); c.arc(hx, hy, 26, 0, TAU); c.fill();

      const capTxt = '모노리스를 가로질러 1회 그어 절단하세요 · 첫 절단 전까지 시간 정지';
      c.font = '800 15px "Paperlogy", "Pretendard", sans-serif';
      const tw = c.measureText(capTxt).width + 28;
      const capY = Math.min(this.h - 258, this.cy + R * 1.15);
      c.fillStyle = 'rgba(17, 22, 29, 0.90)';
      c.strokeStyle = 'rgba(255, 85, 0, 0.85)';
      c.lineWidth = 1.6;
      c.fillRect(this.cx - tw / 2, capY - 21, tw, 30);
      c.strokeRect(this.cx - tw / 2, capY - 21, tw, 30);
      c.fillStyle = '#ffffff';
      c.textAlign = 'center';
      c.fillText(capTxt, this.cx, capY);
      c.restore();
      return;
    }

    // 2) 10배수 격벽 보스 공전 보호 노드 & 5/10배수 일섬 가이드라인
    if (game.orbitNodes && game.orbitNodes.length) {
      c.save();
      for (const nd of game.orbitNodes) {
        c.strokeStyle = 'rgba(255, 85, 0, 0.45)';
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(this.cx, this.cy);
        c.lineTo(nd.x, nd.y);
        c.stroke();

        c.fillStyle = '#11161d';
        c.strokeStyle = '#ff5500';
        c.lineWidth = 2.5;
        c.beginPath();
        c.arc(nd.x, nd.y, 13, 0, TAU);
        c.fill();
        c.stroke();

        c.fillStyle = '#ff5500';
        c.beginPath();
        c.arc(nd.x, nd.y, 4.5, 0, TAU);
        c.fill();
      }
      c.restore();
    }

    if (game.guideLine && game.guideLine.life > 0) {
      const gl = game.guideLine;
      const gx = Math.cos(gl.angle) * R * 1.35;
      const gy = Math.sin(gl.angle) * R * 1.35;
      const pulse = 0.65 + 0.35 * Math.sin(this.t * 14);
      c.save();
      c.strokeStyle = `rgba(255, 85, 0, ${pulse})`;
      c.lineWidth = 3.5;
      c.setLineDash([12, 8]);
      c.beginPath();
      c.moveTo(this.cx - gx, this.cy - gy);
      c.lineTo(this.cx + gx, this.cy + gy);
      c.stroke();
      c.setLineDash([]);
      c.font = '800 13px "Paperlogy", "Pretendard", sans-serif';
      c.fillStyle = '#ff5500';
      c.textAlign = 'center';
      c.fillText(`일섬 가이드 3.0× (${gl.life.toFixed(1)}s)`, this.cx, this.cy - R * 1.12);
      c.restore();
    }

    // 3) 첫 패턴 해금/스택 충전 시 1회만 모노리스 위 반투명 V 패턴 가이드 표시 (#7 B-3: 1초 후 소멸)
    const showCircleGuide = !!(
      !this._circleGuideDone
      && game.save && game.save.tutorial && !game.armedSkill
      && game.runeCasts === 0 && game.slashStacks >= game.skillStackCost('vcut')
      && (game.skillCd.vcut || 0) <= 0
    );
    if (showCircleGuide) {
      this._circleGuideT = (this._circleGuideT || 0) + (this._lastDt || 0.016);
      if (this._circleGuideT > 1.0) {
        this._circleGuideDone = true;
        return;
      }
      // 1단계 V자(∨) 패턴 안내 — 모노리스 실루엣을 가리지 않도록 하단에 콤팩트 배치
      const p = (this.t % 1.8) / 1.8;
      const capY2 = Math.min(this.h - 258, this.cy + R * 0.94 + 28);
      const capTxt2 = '1단계 V 꺾기 충전됨 · 좌클릭 한 붓으로 V자(∨) 드래그';
      c.save();
      c.font = '700 13.5px "Paperlogy", "Pretendard", sans-serif';
      const tw2 = c.measureText(capTxt2).width + 52;
      const bx = this.cx - tw2 / 2;
      const by = capY2 - 18;
      c.fillStyle = 'rgba(7, 11, 16, 0.88)';
      c.strokeStyle = 'rgba(0, 229, 255, 0.65)';
      c.lineWidth = 1.4;
      c.fillRect(bx, by, tw2, 28);
      c.strokeRect(bx, by, tw2, 28);
      // 미니 V자 진행 궤적
      const vx0 = bx + 14, vy0 = by + 8;
      const vx1 = bx + 22, vy1 = by + 21;
      const vx2 = bx + 30, vy2 = by + 8;
      c.strokeStyle = '#ff8a3d';
      c.lineWidth = 2.2;
      c.beginPath(); c.moveTo(vx0, vy0); c.lineTo(vx1, vy1); c.lineTo(vx2, vy2); c.stroke();
      const hx = p < 0.5 ? lerp(vx0, vx1, p * 2) : lerp(vx1, vx2, (p - 0.5) * 2);
      const hy = p < 0.5 ? lerp(vy0, vy1, p * 2) : lerp(vy1, vy2, (p - 0.5) * 2);
      c.fillStyle = '#ffffff';
      c.beginPath(); c.arc(hx, hy, 2.8, 0, TAU); c.fill();
      c.fillStyle = '#8ef5ff';
      c.textAlign = 'left';
      c.fillText(capTxt2, bx + 40, by + 19);
      c.restore();
    }
  }

  drawPopups(c) {
    if (!this.popups.length) return;
    c.save();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'miter';
    c.miterLimit = 2;
    for (const p of this.popups) {
      const a = clamp(p.life / p.max, 0, 1);
      const born = 1 - a;
      // ── 오버슈트 팝인: 치명 1.4배 / 약점 1.65배 / 스킬 1.7배 ──
      const kind = p.kind || (p.core ? 'core' : p.gold ? 'gold' : p.seal ? 'weak' : p.crit ? 'crit' : p.edge ? 'edge' : 'normal');
      const popMax = kind === 'skill' ? 1.72 : kind === 'weak' ? 1.65 : kind === 'crit' ? 1.4 : 1.14;
      const popT = clamp(born / 0.17, 0, 1);
      const punch = 1 + (popMax - 1) * (1 - popT) * (1 - popT);
      const wobble = kind === 'weak' ? 1 + Math.sin(born * 46) * 0.045 * (1 - born) : 1;
      if (p.gold) {
        const size = 18 * (p.scale || 1);
        c.globalAlpha = Math.min(1, a * 1.7);
        c.font = `800 ${size.toFixed(1)}px "Oxanium", "Chakra Petch", sans-serif`;
        c.shadowColor = 'rgba(255, 190, 60, 0.7)';
        c.shadowBlur = 10;
        c.lineWidth = 3.4;
        c.strokeStyle = 'rgba(4, 8, 16, 0.95)';
        c.strokeText(p.text, p.x, p.y);
        c.shadowBlur = 0;
        c.fillStyle = '#ffd166';
        c.fillText(p.text, p.x, p.y);
        continue;
      }
      const base = kind === 'skill' ? 48 : kind === 'weak' ? 41 : kind === 'crit' ? 34 : p.big ? 28 : p.core ? 32 : kind === 'edge' ? 18 : 23;
      const size = base * (p.scale || 1) * punch * wobble;
      c.globalAlpha = Math.min(1, a * 1.9) * (a < 0.26 ? a / 0.26 : 1);
      c.font = `800 ${size.toFixed(1)}px "Oxanium", "Chakra Petch", sans-serif`;
      const tw = c.measureText(p.text).width;
      const jx = kind === 'weak' ? Math.sin(born * 62) * 1.6 * (1 - born) : 0;
      const px = p.x + jx, py = p.y;

      // 스킬/오버킬: 숫자 뒤 충격파 링
      if (kind === 'skill') {
        const r0 = size * (0.5 + born * 2.1);
        c.save();
        c.globalAlpha *= 0.55;
        c.strokeStyle = 'rgba(255, 122, 0, 0.9)';
        c.lineWidth = Math.max(1.5, 3 - born * 2.4);
        c.shadowColor = 'rgba(255, 90, 0, 0.9)';
        c.shadowBlur = 14;
        c.beginPath();
        c.ellipse(px, py, r0, r0 * 0.55, 0, 0, TAU);
        c.stroke();
        c.restore();
      }
      // 약점: 십자 조준 섬광 마크
      if (kind === 'weak') {
        c.save();
        c.strokeStyle = 'rgba(214, 252, 255, 0.95)';
        c.shadowColor = 'rgba(255, 106, 0, 1)';
        c.shadowBlur = 14;
        c.lineWidth = 2.4;
        const arm = size * 0.9, gap = tw * 0.5 + size * 0.26;
        for (const s of [-1, 1]) {
          c.beginPath(); c.moveTo(px + s * gap, py); c.lineTo(px + s * (gap + arm * 0.5), py); c.stroke();
          c.beginPath(); c.moveTo(px, py + s * size * 0.62); c.lineTo(px, py + s * (size * 0.62 + arm * 0.42)); c.stroke();
        }
        c.restore();
      }
      // 치명: 숫자 좌상단 작은 ✦ 심볼 + 짧은 섬광
      if (kind === 'crit') {
        c.save();
        c.fillStyle = '#fff3c2';
        c.shadowColor = 'rgba(255, 200, 80, 1)';
        c.shadowBlur = 14;
        c.font = `800 ${Math.max(12, size * 0.5).toFixed(1)}px "Oxanium", sans-serif`;
        c.fillText('✦', px - tw * 0.5 - size * 0.36, py - size * 0.52);
        c.restore();
      }

      // 두꺼운 다크 외곽선
      c.lineJoin = 'miter';
      c.miterLimit = 2;
      c.lineWidth = Math.max(3, size * 0.135);
      c.strokeStyle = 'rgba(3, 6, 12, 0.98)';
      c.shadowBlur = 0;
      c.strokeText(p.text, px, py);

      // 종류별 색·그라데이션·네온 글로우
      if (kind === 'crit') {
        const gr = c.createLinearGradient(0, py - size * 0.55, 0, py + size * 0.55);
        gr.addColorStop(0, '#FFF099');
        gr.addColorStop(1, '#FF7A00');
        c.shadowColor = 'rgba(255, 138, 0, 0.95)';
        c.shadowBlur = 18;
        c.fillStyle = gr;
      } else if (kind === 'skill') {
        const gr = c.createLinearGradient(0, py - size * 0.55, 0, py + size * 0.55);
        gr.addColorStop(0, '#FF4D2E');
        gr.addColorStop(1, '#FFB800');
        c.shadowColor = 'rgba(255, 60, 0, 0.95)';
        c.shadowBlur = 22;
        c.fillStyle = gr;
      } else if (kind === 'weak') {
        c.shadowColor = 'rgba(255, 106, 0, 1)';
        c.shadowBlur = 24;
        c.strokeStyle = 'rgba(255, 140, 30, 0.85)';
        c.lineWidth = Math.max(2, size * 0.1);
        c.strokeText(p.text, px, py);
        c.strokeStyle = 'rgba(3, 6, 12, 0.98)';
        c.lineWidth = Math.max(3, size * 0.115);
        c.strokeText(p.text, px, py);
        c.fillStyle = '#E8FFFF';
      } else if (kind === 'edge') {
        c.shadowColor = 'rgba(0,0,0,0.9)';
        c.shadowBlur = 4;
        c.fillStyle = '#8aa2bc';
      } else if (p.core) {
        c.shadowColor = 'rgba(0, 229, 255, 0.85)';
        c.shadowBlur = 14;
        c.fillStyle = '#7ff7ff';
      } else {
        c.shadowColor = 'rgba(0, 0, 0, 0.9)';
        c.shadowBlur = 5;
        c.fillStyle = '#F4F7FA';
      }
      c.fillText(p.text, px, py);
    }
    c.restore();
  }

  drawCursor(c, game) {
    const p = game.pointer || { x: 0, y: 0 };
    if (!p.x && !p.y) return;
    c.save();
    if (game.armedSkill) {
      // 문양 스킬 그리기 펜 커서 (골드-시안 글로우)
      c.strokeStyle = '#ffd166';
      c.lineWidth = 2.2;
      c.beginPath(); c.arc(p.x, p.y, 12, 0, TAU); c.stroke();
      c.fillStyle = '#4fd8ff';
      c.beginPath(); c.arc(p.x, p.y, 4, 0, TAU); c.fill();
      c.restore();
      return;
    }

    // #8 Part A-4: 연속 참격 콤보 링 (0.6초 유지 창)
    const comboT = game.comboTimer || 0;
    const comboStacks = game.comboStacks || 0;
    if (comboT > 0 && comboStacks > 0) {
      const frac = clamp(comboT / BALANCE.slashComboWindow, 0, 1);
      c.strokeStyle = 'rgba(10, 15, 30, 0.55)';
      c.lineWidth = 2.6;
      c.beginPath(); c.arc(p.x, p.y, 19, 0, TAU); c.stroke();
      c.strokeStyle = comboStacks >= 5 ? '#ffb020' : '#4fd8ff';
      c.lineWidth = 2.6;
      c.beginPath(); c.arc(p.x, p.y, 19, -Math.PI / 2, -Math.PI / 2 + frac * TAU); c.stroke();
    }

    // 참격 단일화 시안-골드 크로스 조준선
    c.strokeStyle = comboStacks >= 5 ? '#ffd166' : '#4fd8ff';
    c.lineWidth = 2.0;
    c.beginPath();
    c.moveTo(p.x - 14, p.y); c.lineTo(p.x + 14, p.y);
    c.moveTo(p.x, p.y - 14); c.lineTo(p.x, p.y + 14);
    c.stroke();
    c.fillStyle = '#ffffff';
    c.beginPath(); c.arc(p.x, p.y, 2.6, 0, TAU); c.fill();
    if (game.stroke && game.stroke.len > 20) {
      c.strokeStyle = 'rgba(255, 209, 102, 0.62)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(game.stroke.x1, game.stroke.y1);
      c.lineTo(game.stroke.x2, game.stroke.y2);
      c.stroke();
    }
    c.restore();
  }
}
