import {
  AdditiveBlending, AmbientLight, BoxGeometry, BufferGeometry, CatmullRomCurve3, Color,
  DirectionalLight, ExtrudeGeometry, Float32BufferAttribute, FogExp2,
  Group, LineBasicMaterial, LineSegments, MathUtils, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Points,
  PointsMaterial, Scene, ShaderMaterial, ShapePath, SRGBColorSpace,
  Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import lettering from './wordmark.js';

const RAD = Math.PI / 180;
const FLIGHT_END = 7.8;
const ORBIT_START = 10.2;
const FRAME_INTERVAL = 1000 / 60 - 1;
const box = new BoxGeometry(1, 1, 1);

function surface(color, roughness, metalness = 0, extra = {}) {
  return new MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function lineGrid() {
  const points = [];
  for (let x = -16; x <= 16; x++) points.push(x * .55, -1.52, 3.4, x * .55, -1.52, -16);
  for (let z = 6; z >= -31; z--) points.push(-8.8, -1.52, z * .55, 8.8, -1.52, z * .55);
  const geo = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3));
  return new LineSegments(geo, new LineBasicMaterial({ color: 0x633b82, transparent: true, opacity: .26 }));
}

function skyDust() {
  const points = [];
  let seed = 689;
  const next = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
  for (let i = 0; i < 160; i++) points.push(34 * next() - 17, 9 * next() - 1, -12 - 6 * next());
  const geo = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3));
  return new Points(geo, new PointsMaterial({ color: 0xb59cda, size: .025, transparent: true, opacity: .64 }));
}

function sunset() {
  const mat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      top: { value: new Color(0xffc071) },
      bottom: { value: new Color(0xf24c92) },
    },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: [
      'varying vec2 vUv; uniform vec3 top; uniform vec3 bottom;',
      'void main(){',
      '  vec2 p = 2.0 * vUv - 1.0;',
      '  float r = length(p);',
      '  float disc = 1.0-smoothstep(.705,.725,r);',
      '  float stripe = smoothstep(.15,.30,fract((p.y+.73)*13.));',
      '  float bands = mix(stripe,1.0,smoothstep(.05,.44,p.y));',
      '  float halo = .13*(1.-smoothstep(.49,1.,r));',
      '  vec3 color = mix(bottom,top,smoothstep(-.70,.67,p.y));',
      '  gl_FragColor=vec4(color,.91*disc*bands+halo*(1.-disc));',
      '  #include <tonemapping_fragment>',
      '  #include <colorspace_fragment>',
      '}',
    ].join('\n'),
  });
  return new Mesh(new PlaneGeometry(3.6, 3.6), mat);
}

function addLight(scene, color, intensity, x, y, z) {
  const lamp = new DirectionalLight(color, intensity);
  lamp.position.set(x, y, z);
  scene.add(lamp);
  return lamp;
}

function localBox(parent, material, w, h, d, x, y, z) {
  const mesh = new Mesh(box, material);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  parent.add(mesh);
}

function trafficStream(scene) {
  const shell = new MeshBasicMaterial({ color: 0x291a3a });
  const head = new MeshBasicMaterial({ color: 0xc4f5ff });
  const tail = new MeshBasicMaterial({ color: 0xff426d });
  const specs = [
    [0x72e6ff, 2.4, .34, -4.5, .95, .15],
    [0xdd7fff, 2.8, .61, -5.7, -.72, .72],
    [0xff70b7, 1.46, -.19, -3.6, -1.48, .42],
    [0x6f91ff, 1.40, .19, -4.8, 1.16, .86],
    [0xffb262, 1.52, -.46, -3.9, -1.20, .05],
  ];
  const streams = [];
  for (const [color, length, y, z, speed, phase] of specs) {
    const car = new Group();
    const lamp = new MeshBasicMaterial({ color });
    const halo = new MeshBasicMaterial({
      color, transparent: true, opacity: .15, depthWrite: false, blending: AdditiveBlending,
    });
    car.position.set(0, y, z);
    if (speed < 0) car.rotation.y = Math.PI;
    localBox(car, shell, length, .20, .13, 0, 0, 0);
    localBox(car, lamp, length * .94, .025, .147, 0, -.066, 0);
    localBox(car, halo, length, .073, .149, 0, -.066, 0);
    if (length > 2) {
      for (let i = -2; i <= 2; i++) localBox(car, lamp, length * .145, .074, .143, i * length * .178, .037, 0);
    } else {
      localBox(car, shell, length * .43, .12, .13, -.06, .135, 0);
      localBox(car, lamp, length * .35, .034, .143, -.06, .16, 0);
    }
    localBox(car, head, .054, .046, .152, length * .5, -.031, 0);
    localBox(car, tail, .034, .042, .152, -length * .5, -.031, 0);
    scene.add(car);
    streams.push({ car, speed, phase });
  }
  return streams;
}

function laser(scene, color, y, depth, tilt, cue) {
  const beam = new Group();
  const layers = [[.009, .72], [.028, .12]].map(([width, opacity]) => {
    const mat = new MeshBasicMaterial({
      color, opacity, transparent: true, depthWrite: false, blending: AdditiveBlending,
    });
    const line = new Mesh(new PlaneGeometry(15, width), mat);
    beam.add(line);
    return { mat, opacity };
  });
  beam.position.set(0, y, depth);
  scene.add(beam);
  return { beam, layers, tilt, cue };
}

function shipWordmark() {
  const ship = new Group();
  ship.position.set(0, -.53, -.29);
  const face = surface(0xb1bdca, .44, .55);
  const sides = surface(0x4b506b, .39, .55, { emissive: 0x251233, emissiveIntensity: .31 });
  face.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n varying vec3 vHull;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vHull = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n varying vec3 vHull;')
      .replace('#include <color_fragment>', [
        '#include <color_fragment>',
        'vec2 plate = fract(vHull.xy*vec2(8.,6.) + vec2(mod(floor(vHull.y*6.),2.)*.5,0.));',
        'float seam = smoothstep(.015,.045,min(plate.x,plate.y));',
        'float finish = .86 + .14*fract(sin(dot(floor(vHull.xy*vec2(8.,6.)),vec2(19.1,73.))) * 43758.);',
        'diffuseColor.rgb *= mix(.54,finish,seam);',
      ].join('\n'));
  };

  const word = 'SUPERPOSITION';
  const gap = .037;
  const width = [...word].reduce((w, ch) => w + lettering[ch][0] + gap, -gap);
  let offset = -width / 2;
  const meshes = new Map();
  for (const ch of word) {
    const [advance, contours] = lettering[ch];
    if (!meshes.has(ch)) {
      const path = new ShapePath();
      for (const contour of contours) {
        path.moveTo(...contour[0]);
        for (const [x, y] of contour.slice(1)) path.lineTo(x, y);
        path.currentPath.closePath();
      }
      const shapes = path.toShapes();
      meshes.set(ch, new ExtrudeGeometry(shapes, {
        depth: .32, bevelEnabled: true, bevelSize: .022, bevelThickness: .027,
        bevelSegments: 2, curveSegments: 1,
      }));
    }
    const letter = new Mesh(meshes.get(ch), [face, sides]);
    letter.position.x = offset;
    ship.add(letter);
    offset += advance + gap;
  }
  const keels = surface(0x39384c, .52, .48);
  const running = new MeshBasicMaterial({ color: 0x57d8ee });
  const signal = new MeshBasicMaterial({ color: 0xf3a470 });
  localBox(ship, keels, width * 1.02, .055, .35, 0, -.063, .127);
  localBox(ship, sides, width * .96, .024, .11, 0, -.111, .08);
  localBox(ship, running, width * .95, .006, .01, 0, -.041, .308);
  for (let i = -27; i <= 27; i++) {
    localBox(ship, i % 11 === 0 ? signal : running,
      i % 6 === 0 ? .045 : .013, .015, .017, i * width / 58, -.075, .306);
  }

  const aim = new CatmullRomCurve3([
    new Vector3(-width * .30, -.07, -.17),
    new Vector3(-width * .06, -.14, -.15),
    new Vector3(width * .34, -.16, -.15),
    new Vector3(width * .19, -.04, -.21),
    new Vector3(0, -.05, -.18),
  ]);
  function track(aspect) {
    const reveal = Math.max(5.8, width / (2 * Math.tan(20 * RAD) * aspect * .84));
    return new CatmullRomCurve3([
      new Vector3(-width * .60, .14, 1.25),
      new Vector3(-width * .25, .27, .56),
      new Vector3(width * .06, .57, .37),
      new Vector3(width * .49, .54, 1.55),
      new Vector3(0, .34, reveal),
    ]);
  }
  return { ship, aim, track, width };
}

function softBackdrop() {
  const target = new WebGLRenderTarget(1, 1);
  const pixel = new Vector2(1, 1);
  const blur = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { backdrop: { value: target.texture }, pixel: { value: pixel } },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: [
      'varying vec2 vUv; uniform sampler2D backdrop; uniform vec2 pixel;',
      'void main(){',
      '  vec2 d = 1.7 * pixel;',
      '  vec4 c = texture2D(backdrop, vUv) * .24;',
      '  c += .12 * (texture2D(backdrop, vUv+vec2(d.x,0.))+texture2D(backdrop, vUv-vec2(d.x,0.)));',
      '  c += .12 * (texture2D(backdrop, vUv+vec2(0.,d.y))+texture2D(backdrop, vUv-vec2(0.,d.y)));',
      '  c += .07 * (texture2D(backdrop, vUv+d)+texture2D(backdrop, vUv-d));',
      '  c += .07 * (texture2D(backdrop, vUv+vec2(d.x,-d.y))+texture2D(backdrop, vUv+vec2(-d.x,d.y)));',
      '  gl_FragColor = c;',
      '  #include <colorspace_fragment>',
      '}',
    ].join('\n'),
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), blur);
  quad.frustumCulled = false;
  const composite = new Scene();
  composite.add(quad);
  return { target, pixel, composite };
}

export function mountOrbit(root, reducedMotion) {
  if (!root || reducedMotion.matches) return;
  const canvas = root.querySelector('canvas');
  const button = root.querySelector('[data-medley-toggle]');
  const replay = root.querySelector('[data-medley-replay]');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' });
  if (!gl) return;

  const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  renderer.setClearColor(0x100c19, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.autoClear = false;
  const scene = new Scene();
  const background = new Scene();
  const { target, pixel, composite } = softBackdrop();
  background.fog = new FogExp2(0x130e23, .055);
  const camera = new PerspectiveCamera(36, 1, .08, 42);
  const mount = new Group();
  const board = new Group();
  mount.add(board);
  const sun = sunset();
  const { ship, aim, track, width } = shipWordmark();
  const ambient = new AmbientLight(0xb9b4d9, 1.13);
  scene.add(mount, ship, ambient);
  background.add(sun, lineGrid(), skyDust());
  const key = addLight(scene, 0xffe5cd, 2.25, -2, 4, 4);
  const rim = addLight(scene, 0xff6bbd, 2, 3, 2, -2);
  addLight(scene, 0x5af4ff, 1.4, -4, -1, 1);

  const streams = trafficStream(background);
  const bursts = [
    laser(background, 0x79dcff, .98, -5.2, .30, 2.1),
    laser(background, 0xff52b0, 1.43, -5.9, -.26, 6.6),
    laser(background, 0x9e78ff, .83, -4.7, .39, 11.4),
  ];
  const pointer = new Vector2();
  const aimBoard = new Vector3();
  const cameraBoard = new Vector3();
  const sight = new Vector3();
  const { lerp, smoothstep } = MathUtils;
  let compact = false, elapsed = 0, last = null, token = 0;
  let inView = true, paused = false, lost = false, lastPaint = 0;
  let flight = track(1);
  let flyThrough = false;
  let detailed = false;
  let modelError = false;
  let drift = 0;

  function showingPoster() {
    return modelError && elapsed >= FLIGHT_END;
  }

  function draw(t) {
    const mix = smoothstep(t, FLIGHT_END, ORBIT_START);
    const hideHeading = mix < .80 && !showingPoster();
    if (hideHeading !== flyThrough) {
      flyThrough = hideHeading;
      root.classList.toggle('is-flythrough', flyThrough);
    }
    if (showingPoster()) {
      root.classList.remove('is-rendering');
      button.hidden = true;
      return;
    }
    ship.visible = t < ORBIT_START;
    mount.visible = detailed && t >= FLIGHT_END;
    const fov = lerp(40, 36, mix);
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (t < FLIGHT_END) {
      // Preserve the close pass and the wide wordmark reveal.
      const portion = Math.min(t / 6.6, 1);
      const heading = .42 * portion + .58 * (portion * portion * (3 - 2 * portion));
      camera.position.copy(flight.getPoint(heading));
      camera.lookAt(aim.getPoint(heading));
      camera.rotation.z += .05 * Math.sin(Math.PI * heading);
      ship.position.set(0, -.53, -.29);
      ship.rotation.y = 0;
    } else {
      const orbitTime = Math.max(0, t - ORBIT_START);
      const phase = orbitTime * .29;
      const approach = .5 - .5 * Math.cos(.16 * orbitTime);
      const detailDistance = compact ? 3.57 : 3.46;
      const centerX = compact ? .02 : .74;
      aimBoard.set(0, compact ? -.075 : .014, 0);
      cameraBoard.set(Math.sin(phase) * .33 + drift * .18,
        .19 + .17 * Math.cos(phase), detailDistance + .26 - .40 * approach);
      if (mix < 1) {
        const reveal = flight.getPoint(1);
        camera.position.copy(reveal).lerp(cameraBoard, mix);
        sight.copy(aim.getPoint(1)).lerp(aimBoard, mix);
        camera.lookAt(sight);
        const offscreen = reveal.z * Math.tan(20 * RAD) * camera.aspect + 1.6;
        mount.position.set(lerp(offscreen, centerX, mix), lerp(-1.08, -.16, mix), 0);
        ship.position.set(-width * 1.25 * mix, -.53 + .52 * mix, -.29 - .58 * mix);
        ship.rotation.y = -.24 * mix;
      } else {
        camera.position.copy(cameraBoard);
        camera.lookAt(aimBoard);
        mount.position.set(centerX, -.16, 0);
      }
      mount.rotation.set(-.47 - .11 * Math.sin(phase * .9), -.19 + .12 * Math.sin(phase), .12);
      mount.scale.setScalar(compact ? Math.min(.98, camera.aspect * 1.05) : 1.08);
      board.rotation.z = .49 + orbitTime * .136;
    }
    ambient.intensity = lerp(1.13, .94, mix);
    key.intensity = lerp(2.25, 1.92, mix);
    rim.intensity = lerp(2, 1.70, mix);
    sun.position.set(compact ? 1 : 3.35, compact ? 1.22 : 1.42, -6.8);
    sun.scale.setScalar(compact ? .79 : 1.08);
    for (const { car, speed, phase: offset } of streams) {
      const u = ((t * Math.abs(speed) / 17 + offset) % 1 + 1) % 1;
      car.position.x = Math.sign(speed) * (17 * u - 8.5);
    }
    for (const { beam, layers, tilt, cue } of bursts) {
      const pulse = t % 15 - cue;
      beam.visible = pulse > 0 && pulse < .85;
      if (beam.visible) {
        beam.rotation.z = tilt - .22 * pulse;
        for (const { mat, opacity } of layers) mat.opacity = opacity * Math.sin(Math.PI * pulse / .85);
      }
    }
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(background, camera);
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(composite, camera);
    renderer.render(scene, camera);
  }

  function active() {
    return inView && !paused && !lost && !document.hidden && !reducedMotion.matches && !showingPoster();
  }
  function update(now) {
    token = 0;
    if (!active()) { last = null; return; }
    if (last !== null) {
      const dt = Math.min(.1, (now - last) / 1000);
      elapsed += dt;
      if (!detailed && !modelError) elapsed = Math.min(elapsed, FLIGHT_END);
      drift = lerp(drift, pointer.x, 1 - Math.exp(-4 * dt));
    }
    last = now;
    if (now - lastPaint >= FRAME_INTERVAL || showingPoster()) {
      draw(elapsed);
      lastPaint = now;
    }
    if (active()) token = requestAnimationFrame(update);
  }
  function sync() {
    if (active() && !token) token = requestAnimationFrame(update);
    if (!active() && token) {
      cancelAnimationFrame(token);
      token = 0;
      last = null;
    }
  }
  function resize() {
    if (lost) return;
    const w = root.clientWidth, h = root.clientHeight;
    if (!w || !h) return;
    compact = w < 740;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    flight = track(camera.aspect);
    const budget = compact ? 620000 : 1350000;
    const dpr = Math.min(window.devicePixelRatio, 1.5, Math.sqrt(budget / (w * h)));
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    // Keep the background pass under a fifth of the foreground's pixel count.
    const rearWidth = Math.max(16, Math.round(w * dpr * .42));
    const rearHeight = Math.max(16, Math.round(h * dpr * .42));
    target.setSize(rearWidth, rearHeight);
    pixel.set(1 / rearWidth, 1 / rearHeight);
    if (inView && !document.hidden && !reducedMotion.matches) draw(elapsed);
  }
  resize();
  root.classList.add('is-rendering');
  button.hidden = false;
  replay.hidden = false;

  replay.addEventListener('click', () => {
    elapsed = 0;
    last = null;
    paused = false;
    button.textContent = 'Pause scene';
    button.hidden = false;
    root.classList.add('is-rendering');
    draw(elapsed);
    sync();
  });
  button.addEventListener('click', () => {
    paused = !paused;
    button.textContent = paused ? 'Play scene' : 'Pause scene';
    sync();
  });
  root.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    const bounds = root.getBoundingClientRect();
    pointer.x = (event.clientX - bounds.left) / bounds.width - .5;
  }, { passive: true });
  root.addEventListener('pointerleave', () => { pointer.x = 0; });
  document.addEventListener('visibilitychange', sync);
  reducedMotion.addEventListener('change', () => {
    const show = !reducedMotion.matches && !lost;
    root.classList.toggle('is-rendering', show && !showingPoster());
    button.hidden = !show || showingPoster();
    replay.hidden = !show;
    if (show) resize();
    sync();
  });
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    lost = true;
    root.classList.remove('is-rendering');
    button.hidden = true;
    replay.hidden = true;
    sync();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    resize();
    if (!reducedMotion.matches) {
      root.classList.toggle('is-rendering', !showingPoster());
      button.hidden = showingPoster();
      replay.hidden = false;
    }
    sync();
  });
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(root);
  else window.addEventListener('resize', resize, { passive: true });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    }, { threshold: .02 }).observe(root);
  }
  sync();

  async function loadBoard() {
    try {
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      const { scene: model } = await loader.loadAsync(root.dataset.boardSrc);
      await renderer.compileAsync(model, camera, scene);
      board.add(model);
      detailed = true;
      if (paused && elapsed >= FLIGHT_END) draw(elapsed);
    } catch {
      modelError = true;
      if (showingPoster()) draw(elapsed);
    }
  }

  // Stage the model during the wordmark shot.
  if ('requestIdleCallback' in window) requestIdleCallback(loadBoard, { timeout: 400 });
  else setTimeout(loadBoard, 0);
}
