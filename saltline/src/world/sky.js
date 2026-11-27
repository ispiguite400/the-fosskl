/*
 * Sky, sun, fog and weather. One game day lasts 24 real minutes by default.
 * The sun is the shadow-casting key light; its shadow box follows the player.
 */
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/util.js';

const KEYS = [   // hour, zenith, horizon, sun colour, sun intensity, ambient
  [0, '#060b1a', '#16213a', '#7f93c9', 0.42, 0.4],
  [5, '#0d1630', '#3a3550', '#8d8fc0', 0.42, 0.4],
  [6, '#3b5a8c', '#f0a46a', '#ffb070', 1.2, 0.35],
  [8, '#4f8fd0', '#cfe2ee', '#fff0d8', 2.6, 0.5],
  [12, '#3c86d8', '#d8ecf6', '#fffaf0', 3.1, 0.55],
  [16, '#4a8bd0', '#d6e6ee', '#fff2dc', 2.8, 0.52],
  [18, '#4b5f9c', '#f29a5c', '#ffa060', 1.6, 0.4],
  [19.2, '#1c2552', '#8a4a5a', '#c07090', 0.5, 0.3],
  [20.5, '#080f24', '#1c2440', '#8090c8', 0.4, 0.38],
  [24, '#060b1a', '#16213a', '#7f93c9', 0.42, 0.4]
];

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.hemi = new THREE.HemisphereLight('#bcd6ff', '#6b5a44', 0.5);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffffff', 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    const c = this.sun.shadow.camera; c.left = -70; c.right = 70; c.top = 70; c.bottom = -70; c.near = 1; c.far = 600;
    scene.add(this.sun, this.sun.target);
    scene.fog = new THREE.Fog('#cfe2ee', 250, 1500);
    this.uni = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uNight: { value: 0 }, uTime: { value: 0 } };
    const dome = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.uni,
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }`,
      fragmentShader: `uniform vec3 uTop, uHor, uSunDir, uSunCol; uniform float uNight, uTime; varying vec3 vD;
        float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
        void main(){
          float h = max(vD.y, 0.);
          vec3 col = mix(uHor, uTop, pow(h, 0.55));
          if (vD.y < 0.) col = uHor * 0.9;
          float s = max(dot(vD, normalize(uSunDir)), 0.);
          col += uSunCol * (pow(s, 900.) * 6. + pow(s, 12.) * 0.25);
          // stars at night
          vec3 q = floor(vD * 420.);
          float st = step(0.9975, hash(q)) * uNight * smoothstep(0.05, 0.3, vD.y);
          col += vec3(st) * (0.6 + 0.4 * sin(uTime * 3. + hash(q) * 50.));
          // a soft band of cloud
          float cl = smoothstep(0.55, 0.85, sin(vD.x * 7. + uTime * 0.01) * sin(vD.z * 5. - uTime * 0.013) * 0.5 + 0.5) * smoothstep(0.02, 0.25, vD.y) * (1. - smoothstep(0.35, 0.7, vD.y));
          col = mix(col, mix(uHor, vec3(1.), 0.6 - uNight * 0.5), cl * 0.35);
          gl_FragColor = vec4(col, 1.);
          #include <colorspace_fragment>
        }`
    }));
    dome.renderOrder = -1; dome.frustumCulled = false;
    scene.add(dome); this.dome = dome;
    // rain: streaks that follow the camera
    const N = 5000, pos = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * 80, y = Math.random() * 40, z = (Math.random() - 0.5) * 80; pos.set([x, y, z, x + 0.05, y - 0.9, z + 0.05], i * 6); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#a8b8c8', transparent: true, opacity: 0.35, fog: false }));
    this.rain.frustumCulled = false; this.rain.visible = false; scene.add(this.rain);
    this.weather = 'clear'; this.wet = 0; this.rainK = 0; this.weatherTimer = 240;
    this.envT = 0; this.envScene = new THREE.Scene();
    this.envMat = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGround: { value: new THREE.Color('#5c574c') } },
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `uniform vec3 uTop, uHor, uGround; varying vec3 vD; void main(){ vec3 c = vD.y > 0. ? mix(uHor, uTop, pow(vD.y, 0.6)) : mix(uHor * 0.8, uGround, smoothstep(0., 0.3, -vD.y)); gl_FragColor = vec4(c, 1.); }` });
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), this.envMat));
    this.night = 0;
    this.tmp = [new THREE.Color(), new THREE.Color(), new THREE.Color()];
  }
  // re-bake the sky into a prefiltered environment map every few seconds (reflections and soft fill)
  bakeEnv(renderer) {
    if (!this.pmrem) this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envMat.uniforms.uTop.value.copy(this.uni.uTop.value); this.envMat.uniforms.uHor.value.copy(this.uni.uHor.value);
    this.envMat.uniforms.uGround.value.set('#5c574c').multiplyScalar(0.3 + (1 - this.night) * 0.7);
    const rt = this.pmrem.fromScene(this.envScene, 0, 0.1, 100);
    if (this.envRT) this.envRT.dispose();
    this.envRT = rt; this.scene.environment = rt.texture;
  }
  // hours 0..24; focus: the point the shadows should cover
  update(hours, dt, focus, camera, t, renderer) {
    // weather changes now and then
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) { this.weather = Math.random() < 0.25 ? 'rain' : 'clear'; this.weatherTimer = 180 + Math.random() * 300; }
    this.rainK = clamp(this.rainK + (this.weather === 'rain' ? dt : -dt) * 0.08, 0, 1);
    this.wet = this.rainK;
    let a = KEYS[0], b = KEYS[1];
    for (let i = 0; i < KEYS.length - 1; i++) if (hours >= KEYS[i][0] && hours < KEYS[i + 1][0]) { a = KEYS[i]; b = KEYS[i + 1]; break; }
    const k = (hours - a[0]) / (b[0] - a[0]);
    const [top, hor, sc] = this.tmp;
    top.set(a[1]).lerp(this.tmp[2].set(b[1]), k); const topC = top.clone();
    hor.set(a[2]).lerp(this.tmp[2].set(b[2]), k); const horC = hor.clone();
    const sunC = new THREE.Color(a[3]).lerp(new THREE.Color(b[3]), k);
    let sunI = lerp(a[4], b[4], k), amb = lerp(a[5], b[5], k);
    // rain greys everything out
    const grey = new THREE.Color('#7d868f').multiplyScalar(0.4 + amb);
    topC.lerp(grey, this.rainK * 0.7); horC.lerp(grey, this.rainK * 0.6);
    sunI *= 1 - this.rainK * 0.65;
    // the sun's arc: rises in the east at 6, sets in the west at 18; the moon takes over at night
    const day = (hours - 6) / 12 * Math.PI, isDay = hours > 5.6 && hours < 18.6;
    const dir = isDay ? new THREE.Vector3(Math.cos(day), Math.max(0.08, Math.sin(day)), 0.35).normalize()
                      : new THREE.Vector3(-0.4, 0.75, -0.3).normalize();
    this.night = 1 - smooth((Math.min(Math.abs(hours - 12), 12) < 6.8 ? 1 : 0) * 1) ;
    this.night = hours > 19.4 || hours < 5.2 ? 1 : hours > 18 ? smooth((hours - 18) / 1.4) : hours < 6.5 ? 1 - smooth((hours - 5.2) / 1.3) : 0;
    this.sun.color.copy(sunC); this.sun.intensity = sunI;
    this.hemi.intensity = amb * 1.25; this.hemi.color.copy(topC).lerp(new THREE.Color('#ffffff'), 0.4);
    this.uni.uTop.value.copy(topC); this.uni.uHor.value.copy(horC); this.uni.uSunDir.value.copy(isDay ? dir : dir.clone().multiplyScalar(-1));
    this.uni.uSunCol.value.copy(isDay ? sunC : new THREE.Color('#000000')); this.uni.uNight.value = this.night; this.uni.uTime.value = t;
    this.scene.fog.color.copy(horC);
    this.scene.fog.near = lerp(260, 60, this.rainK); this.scene.fog.far = lerp(1600, 520, this.rainK);
    this.fogColor = horC; this.skyColor = topC; this.sunDir = dir; this.sunColor = sunC;
    this.envT -= dt;
    if (renderer && this.envT <= 0) { this.envT = 4; this.bakeEnv(renderer); }
    // shadows: a tight box round the focus, snapped to texels so it does not shimmer
    const snap = 140 / 2048;
    const fx = Math.round(focus.x / snap) * snap, fz = Math.round(focus.z / snap) * snap;
    this.sun.target.position.set(fx, focus.y, fz);
    this.sun.position.set(fx + dir.x * 250, focus.y + dir.y * 250, fz + dir.z * 250);
    // rain follows the camera
    this.rain.visible = this.rainK > 0.02;
    if (this.rain.visible) {
      this.rain.material.opacity = 0.35 * this.rainK;
      this.rain.position.set(camera.position.x, camera.position.y - 20 + ((t * 30) % 1) * 0, camera.position.z);
      const p = this.rain.geometry.attributes.position, arr = p.array;
      for (let i = 0; i < arr.length; i += 6) { arr[i + 1] -= dt * 28; arr[i + 4] -= dt * 28; if (arr[i + 1] < 0) { arr[i + 1] += 40; arr[i + 4] += 40; } }
      p.needsUpdate = true;
    }
  }
}
