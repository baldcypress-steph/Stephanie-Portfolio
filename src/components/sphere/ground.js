// Soft shadow on the table: darkest where something nearly touches it, fading out with height.
import * as THREE from 'three';
export function softGround(renderer, scene, z, hide) {
  const HALF = 26, opts = { type: THREE.HalfFloatType }, a = new THREE.WebGLRenderTarget(768, 768, opts), b = new THREE.WebGLRenderTarget(768, 768, { ...opts, depthBuffer: false });
  const cam = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 0, 8.5); cam.position.set(0, 0, z - 0.02); cam.up.set(0, 1, 0); cam.lookAt(0, 0, z + 5); cam.updateMatrixWorld();
  const height = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float d; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); d = gl_Position.z * 0.5 + 0.5; }', fragmentShader: 'varying float d; void main(){ float k = 1.0 - d; gl_FragColor = vec4(k * k, 0.0, 0.0, 1.0); }' });
  const blur = new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: null }, s: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'varying vec2 u; uniform sampler2D t; uniform vec2 s; void main(){ float v = 0.0, w = 0.0; for (int i = -10; i <= 10; i++) { float x = float(i) / 5.0, k = exp(-0.5 * x * x); v += k * texture2D(t, u + s * float(i)).r; w += k; } gl_FragColor = vec4(v / w, 0.0, 0.0, 1.0); }' });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur); quad.frustumCulled = false; const qs = new THREE.Scene(); qs.add(quad); const flat = new THREE.Camera();
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,   // painted first, so it can never cover a piece
    uniforms: { t: { value: a.texture }, m: { value: new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse) } },
    vertexShader: 'varying vec2 u; uniform mat4 m; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vec4 q = m * w; u = q.xy * 0.5 + 0.5; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'varying vec2 u; uniform sampler2D t; void main(){ gl_FragColor = vec4(0.09, 0.07, 0.16, 0.5 * texture2D(t, u).r); }' }));
  plane.position.z = z; plane.renderOrder = -1; scene.add(plane);
  return (level = z) => {
    plane.position.z = level; cam.position.z = level - 0.02; cam.updateMatrixWorld();
    const seen = hide().filter((o) => o.visible), env = scene.environment, auto = renderer.shadowMap.autoUpdate; seen.forEach((o) => { o.visible = false; }); plane.visible = false;
    renderer.shadowMap.autoUpdate = false; scene.overrideMaterial = height; scene.environment = null; renderer.setRenderTarget(a); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(scene, cam); scene.overrideMaterial = null; scene.environment = env;
    for (const r of [1, 0.45]) for (const [from, to, x, y] of [[a, b, r, 0], [b, a, 0, r]]) { blur.uniforms.t.value = from.texture; blur.uniforms.s.value.set(x * 3.2 / 768, y * 3.2 / 768); renderer.setRenderTarget(to); renderer.render(qs, flat); }
    renderer.setRenderTarget(null); renderer.setClearColor(0, 0); renderer.shadowMap.autoUpdate = auto; plane.visible = true; seen.forEach((o) => { o.visible = true; });
  };
}
