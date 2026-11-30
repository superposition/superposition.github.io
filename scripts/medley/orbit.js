import {
  AdditiveBlending, AmbientLight, BoxGeometry, BufferGeometry, CatmullRomCurve3, Color,
  CylinderGeometry, DirectionalLight, ExtrudeGeometry, Float32BufferAttribute, FogExp2,
  Group, InstancedMesh, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, Path, PerspectiveCamera, PlaneGeometry, Points,
  PointsMaterial, RingGeometry, Scene, ShaderMaterial, Shape, ShapePath, SRGBColorSpace,
  Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import layout from './board.js';
import lettering from './wordmark.js';

const TAU = 2 * Math.PI;
const MM = .02;
const RAD = Math.PI / 180;
const FLIGHT_END = 7.8;
const box = new BoxGeometry(1, 1, 1);
const instance = new Object3D();

function surface(color, roughness, metalness = 0, extra = {}) {
  return new MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function instances(group, geometry, material, values) {
  if (!values.length) return;
  const batch = new InstancedMesh(geometry, material, values.length);
  values.forEach(([x, y, z, w, h, d, angle], i) => {
    instance.position.set(x * MM, y * MM, z * MM);
    instance.scale.set(w * MM, h * MM, d * MM);
    instance.rotation.set(0, 0, angle * RAD);
    instance.updateMatrix();
    batch.setMatrixAt(i, instance.matrix);
  });
  batch.instanceMatrix.needsUpdate = true;
  group.add(batch);
}

function buildBoard() {
  const board = new Group();
  const [radius, bore, height] = layout.outline;
  const shape = new Shape();
  shape.absarc(0, 0, radius * MM, 0, TAU);
  for (const [x, y, r] of [[0, 0, bore], ...layout.holes]) {
    const hole = new Path();
    hole.absarc(x * MM, y * MM, r * MM, 0, TAU, true);
    shape.holes.push(hole);
  }
  const laminate = new ExtrudeGeometry(shape, {
    depth: height * MM, bevelEnabled: false, curveSegments: 32,
  });
  board.add(new Mesh(laminate, [surface(0x164b43, .60, .18), surface(0x583e32, .80, .16)]));
  const edge = new Mesh(new RingGeometry((radius - .18) * MM, radius * MM, 96),
    surface(0x488d73, .45, .20));
  edge.position.z = height * MM + .0003;
  board.add(edge);

  const gold = surface(0xd29a56, .36, .42, { emissive: 0x472616, emissiveIntensity: .2 });
  const plated = layout.holes.filter(([, , , copper]) => copper);
  const rings = plated.map(([x, y, r]) => [x, y, height + .014, r * 3, r * 3, 1, 0]);
  instances(board, new RingGeometry(.3333, .5, 24), gold, rings);
  const squarePads = [], roundPads = [];
  for (const [x, y, w, h, angle, round] of layout.pads) {
    if (round && plated.some(([x0, y0]) => x0 === x && y0 === y)) continue;
    (round ? roundPads : squarePads).push([x, y, height + .024, w, h, .042, angle]);
  }
  instances(board, box, gold, squarePads);
  const button = new CylinderGeometry(.5, .5, 1, 12).rotateX(Math.PI / 2);
  instances(board, button, gold, roundPads);

  const colors = [
    surface(0x272431, .72), surface(0xa96f51, .65), surface(0x222433, .82),
    surface(0x343345, .76), surface(0x191a26, .58), surface(0x7d838b, .34, .62),
  ];
  const bodies = colors.map(() => []);
  const pins = [], silk = [], indices = [];
  for (const [x, y, w, h, z, angle, material] of layout.parts) {
    const chip = material === 2;
    const width = chip ? w * (w > 2.5 ? .74 : .87) : w;
    const depth = material === 4 ? h * .83 : h;
    const azimuth = angle * RAD;
    const cos = Math.cos(azimuth), sin = Math.sin(azimuth);
    bodies[material].push([x, y, height + z * .5 + .015, width, depth, z, angle]);
    if (material === 0 || material === 1 || material === 5) {
      for (const side of [-1, 1]) {
        const shift = side * w * .405;
        pins.push([x + cos * shift, y + sin * shift, height + z * .49,
          w * .22, h * 1.014, z * .97, angle]);
      }
    }
    if (Math.min(w, h) >= 1.25) {
      for (const side of [-1, 1]) {
        const shift = side * (depth / 2 + .13);
        silk.push([x - sin * shift, y + cos * shift, height + .055,
          width * .85, .061, .025, angle]);
      }
    }
    if (chip && w > 2.6 && h > 2.6) {
      const offX = -width * .29, offY = depth * .28;
      indices.push([x + cos * offX - sin * offY, y + sin * offX + cos * offY,
        height + z + .04, .22, .22, .03, angle]);
    }
  }
  colors.forEach((mat, i) => instances(board, box, mat, bodies[i]));
  instances(board, box, surface(0xb0aaa2, .38, .57), pins);
  instances(board, box, new MeshBasicMaterial({ color: 0x9bb5ad }), silk);
  instances(board, button, new MeshBasicMaterial({ color: 0xbec2b9 }), indices);
  return board;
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
  return { ship, aim, track };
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
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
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
  const board = buildBoard();
  mount.add(board);
  const sun = sunset();
  const { ship, aim, track } = shipWordmark();
  scene.add(mount, ship, new AmbientLight(0xb9b4d9, 1.13));
  background.add(sun, lineGrid(), skyDust());
  addLight(scene, 0xffe5cd, 2.25, -2, 4, 4);
  addLight(scene, 0x5af4ff, 1.4, -4, -1, 1);
  addLight(scene, 0xff6bbd, 2, 3, 2, -2);

  const streams = trafficStream(background);
  const bursts = [
    laser(background, 0x79dcff, .98, -5.2, .30, 2.1),
    laser(background, 0xff52b0, 1.43, -5.9, -.26, 6.6),
    laser(background, 0x9e78ff, .83, -4.7, .39, 11.4),
  ];
  const pointer = new Vector2();
  let compact = false, elapsed = 0, last = null, token = 0;
  let inView = true, paused = false, lost = false, lastPaint = 0;
  let flight = track(1);
  let flyThrough = false;

  function draw(t) {
    const inFlight = t < FLIGHT_END;
    if (inFlight !== flyThrough) {
      flyThrough = inFlight;
      root.classList.toggle('is-flythrough', inFlight);
    }
    ship.visible = inFlight;
    mount.visible = !inFlight;
    const fov = inFlight ? 40 : 36;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (inFlight) {
      const portion = Math.min(t / 6.6, 1);
      const heading = .42 * portion + .58 * (portion * portion * (3 - 2 * portion));
      camera.position.copy(flight.getPoint(heading));
      camera.lookAt(aim.getPoint(heading));
      camera.rotation.z += .05 * Math.sin(Math.PI * heading);
    } else {
      const orbitTime = t - FLIGHT_END;
      const phase = orbitTime * .52;
      const gx = Math.sin(phase) * .44 + pointer.x * .12;
      camera.position.set(gx, .12 + .20 * Math.cos(phase), (compact ? 4.48 : 4.12) + .32 * Math.cos(phase * .76));
      camera.lookAt(0, .02, 0);
      mount.position.set(compact ? .02 : .72, compact ? -.05 : -.23, 0);
      mount.rotation.set(-.44 - .16 * Math.sin(phase * .85), -.16 + .13 * Math.sin(phase), .15);
      mount.scale.setScalar(compact ? .81 : 1.08);
      board.rotation.z = orbitTime * .30 + .42;
    }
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
    return inView && !paused && !lost && !document.hidden && !reducedMotion.matches;
  }
  function update(now) {
    token = 0;
    if (!active()) { last = null; return; }
    if (last !== null) elapsed += Math.min(.08, (now - last) / 1000);
    last = now;
    if (now - lastPaint >= 31) {
      draw(elapsed);
      lastPaint = now;
    }
    token = requestAnimationFrame(update);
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
    const budget = compact ? 740000 : 1480000;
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
    root.classList.toggle('is-rendering', show);
    button.hidden = !show;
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
      root.classList.add('is-rendering');
      button.hidden = false;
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
}
