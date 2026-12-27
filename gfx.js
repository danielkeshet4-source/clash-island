// Graphics upgrades: physically based materials with generated relief, an atmosphere sky
// with matching haze, shared water shading, and a motion blur + colour grading pass.
window.GFX = (() => {
  'use strict';
  const T3 = THREE;
  const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const TOUCH = window.matchMedia('(pointer:coarse)').matches;
  const quality = () => read('icQuality') || 'balanced';
  // Materials are chosen when the island is built, so the preset counts from the next reload.
  const PBR = quality() === 'high';
  const SUN = new T3.Vector3(-.55, .5, .42).normalize();
  const vec = 'vec3(' + SUN.x.toFixed(4) + ',' + SUN.y.toFixed(4) + ',' + SUN.z.toFixed(4) + ')';

  // ---------- the air ----------
  // Rayleigh makes the sky deep blue overhead and pale at the horizon, Mie puts a warm glow around the sun.
  const SKY = `
  vec3 skyColor(vec3 d){
    float mu=max(dot(d,${vec}),0.),up=clamp(d.y,0.,1.);
    float path=1./(up+.14);
    vec3 beta=vec3(.055,.135,.33);
    vec3 scatter=(1.-exp(-beta*path*1.35));
    float cs=dot(d,${vec}),ray=.75*(1.+cs*cs);
    vec3 c=scatter*mix(vec3(.62,.86,1.08),vec3(.98,1.,1.),smoothstep(.0,.35,up))*(.82+.18*ray);
    c=mix(c,vec3(.80,.90,.98),pow(1.-up,7.));
    c+=vec3(1.,.78,.48)*(pow(mu,8.)*.20+pow(mu,90.)*.35);
    return c;
  }`;

  // Distance haze takes the colour of the sky in the direction you look.
  const C = T3.ShaderChunk;
  C.fog_pars_vertex = C.fog_pars_vertex.replace('varying float fogDepth;', 'varying float fogDepth; varying vec3 vFogDir;');
  C.fog_vertex = C.fog_vertex.replace('fogDepth = - mvPosition.z;', 'fogDepth = - mvPosition.z; vFogDir = (vec4(mvPosition.xyz, 0.) * viewMatrix).xyz;');
  C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float fogDepth;', 'varying float fogDepth; varying vec3 vFogDir;');
  C.fog_fragment = C.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `
    vec3 fd = normalize(vFogDir); float fmu = max(dot(fd, ${vec}), 0.);
    vec3 air = mix(fogColor, vec3(1., .88, .68), pow(fmu, 6.) * .55);
    air = mix(air, fogColor * vec3(.82, .9, 1.04), clamp(fd.y * 2., 0., 1.));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, air, fogFactor);`);

  // forLight: r128 bakes reflections into an encoded buffer, so that copy must be written linear and encoded.
  function skyDome(radius, forLight) {
    const m = new T3.ShaderMaterial({ side: T3.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `varying vec3 vW;${SKY}
      void main(){vec3 d=normalize(vW-cameraPosition);vec3 c=skyColor(d);
        float mu=max(dot(d,${vec}),0.);c+=vec3(1.,.95,.8)*smoothstep(.99935,.99975,mu)*1.4;
        if(d.y<0.)c=mix(c,vec3(.55,.66,.74),clamp(-d.y*4.,0.,1.));
        ${forLight ? 'gl_FragColor=vec4(pow(c,vec3(2.2)),1.);\n#include <encodings_fragment>\n' : 'gl_FragColor=vec4(c,1.);'}}` });
    return new T3.Mesh(new T3.SphereGeometry(radius, 32, 18), m);
  }

  // ---------- water ----------
  // Several crossing wave trains give a normal; the surface then reflects the sky and catches the sun.
  const WATER = (PBR ? '' : '\n#define LITE_WATER\n') + SKY + `
  vec3 waveNormal(vec2 p,float t,float fine){
    vec2 g=vec2(0.);
    vec2 d;float k,a,w;
    #define W(DX,DY,L,H,S) d=normalize(vec2(DX,DY));k=6.2831/L;w=k*dot(d,p)+t*S;a=H*k*cos(w)*exp(sin(w)-1.);g+=d*a;
    W(1.,.3,17.,.20,1.3) W(-.4,1.,9.5,.11,1.7) W(.7,-.8,5.2,.065,2.2)
    #ifdef LITE_WATER
    return normalize(vec3(-g.x,1.,-g.y));
    #endif
    vec2 g2=g;g=vec2(0.);
    W(-1.,-.25,2.7,.036,3.1) W(.2,1.,1.4,.018,4.3) W(.9,.55,.8,.010,5.6)
    g=g2+g*fine;
    return normalize(vec3(-g.x,1.,-g.y));
  }
  vec3 waterShade(vec3 base,vec3 n,vec3 v,float crest){
    float fres=.025+.975*pow(1.-clamp(dot(n,v),0.,1.),5.);
    vec3 r=reflect(-v,n);r.y=abs(r.y);
    vec3 c=mix(base,skyColor(r),clamp(fres,0.,.85));
    float mu=max(dot(r,${vec}),0.);
    c+=vec3(1.,.9,.68)*(pow(mu,420.)*2.2+pow(mu,48.)*.16);
    float through=pow(max(dot(v,-vec3(${vec}.x,0.,${vec}.z)),0.),3.)+.35;
    c+=vec3(.02,.32,.26)*crest*through*(1.-fres)*.55;
    return c;
  }`;

  // ---------- surfaces ----------
  const bumps = new Map();
  // A relief map read from a painted texture: darker paint (mortar, gaps, pebbles) sits lower.
  function normalFrom(tex, strength) {
    const img = tex && tex.image; if (!img || !img.width || !img.getContext) return null;
    const key = tex.uuid + ':' + strength; if (bumps.has(key)) return bumps.get(key);
    const w = img.width, h = img.height, src = img.getContext('2d').getImageData(0, 0, w, h).data, c = document.createElement('canvas'); c.width = w; c.height = h;
    const q = c.getContext('2d'), out = q.createImageData(w, h), L = (x, y) => { const i = (((y + h) % h) * w + (x + w) % w) * 4; return (src[i] * .3 + src[i + 1] * .6 + src[i + 2] * .1) / 255; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const gx = (L(x + 1, y) - L(x - 1, y)) * strength, gy = (L(x, y + 1) - L(x, y - 1)) * strength, l = Math.hypot(gx, gy, 1), i = (y * w + x) * 4;
      out.data[i] = (-gx / l * .5 + .5) * 255; out.data[i + 1] = (gy / l * .5 + .5) * 255; out.data[i + 2] = (1 / l * .5 + .5) * 255; out.data[i + 3] = 255;
    }
    q.putImageData(out, 0, 0); const t = new T3.CanvasTexture(c); t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.anisotropy = tex.anisotropy; bumps.set(key, t); return t;
  }
  // Same settings a Lambert material takes, plus roughness, metalness and relief.
  function mat(params, surface) {
    if (!PBR) return new T3.MeshLambertMaterial(params);
    const s = Object.assign({ roughness: .9, metalness: 0, relief: 1.6 }, surface), m = new T3.MeshStandardMaterial(Object.assign({ roughness: s.roughness, metalness: s.metalness, envMapIntensity: s.env === undefined ? .45 : s.env }, params));
    if (m.map && s.relief) { const n = normalFrom(m.map, s.relief); if (n) m.normalMap = n; }
    return m;
  }

  // The sky as a light source, so that glass, metal and water have something to reflect.
  let envTex = null;
  function environment(ren) {
    if (!PBR) return null; if (envTex) return envTex;
    const gen = new T3.PMREMGenerator(ren), s = new T3.Scene(), ground = new T3.Mesh(new T3.CircleGeometry(60, 24), new T3.MeshBasicMaterial({ color: 0x6f7f55 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -2; s.add(skyDome(80, true), ground);
    const tm = ren.toneMapping; ren.toneMapping = T3.NoToneMapping; envTex = gen.fromScene(s, .02).texture; ren.toneMapping = tm; gen.dispose(); return envTex;
  }

  // ---------- the lens: motion blur and colour grade ----------
  let target = null, quad = null, qScene = null, qCam = null, tw = 0, th = 0, level = '';
  const last = new T3.Matrix3(), now = new T3.Matrix3(), lastPos = new T3.Vector3(); let fresh = true, speed = 0;
  const blurOn = () => read('icBlur') !== 'off' && !window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  function build(ren, q) {
    const size = ren.getDrawingBufferSize(new T3.Vector2()), w = size.x, h = size.y;
    if (target && w === tw && h === th && q === level) return;
    if (target) target.dispose(); tw = w; th = h; level = q;
    const opts = { minFilter: T3.LinearFilter, magFilter: T3.LinearFilter, format: T3.RGBAFormat, stencilBuffer: false };
    const smoothEdges = q === 'high' && !TOUCH && ren.capabilities.isWebGL2;
    target = smoothEdges ? new T3.WebGLMultisampleRenderTarget(w, h, opts) : new T3.WebGLRenderTarget(w, h, opts);
    target.texture.encoding = ren.outputEncoding;
    if (!quad) {
      qScene = new T3.Scene(); qCam = new T3.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      quad = new T3.Mesh(new T3.PlaneGeometry(2, 2), new T3.ShaderMaterial({ depthTest: false, depthWrite: false,
        uniforms: { frame: { value: null }, turn: { value: new T3.Matrix3() }, lens: { value: new T3.Vector2(1, 1) }, rush: { value: 0 }, amount: { value: 1 } },
        vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `uniform sampler2D frame;uniform mat3 turn;uniform vec2 lens;uniform float rush,amount;varying vec2 vUv;
        void main(){
          vec2 p=vUv*2.-1.;vec3 ray=turn*vec3(p*lens,-1.);
          vec2 was=(ray.xy/max(-ray.z,.2))/lens;
          vec2 vel=(p-was)*.5*.55*amount;
          vec2 from=vUv-vec2(.5,.42);
          vel+=from*rush*.07*smoothstep(.16,.62,length(from));
          // The middle stays sharp so you can always aim.
          vel*=smoothstep(.04,.45,length(from));
          float len=length(vel);if(len>.035)vel*=.035/len;
          vec3 c=vec3(0.);
          if(len<.0006)c=texture2D(frame,vUv).rgb;
          else{for(int i=0;i<SAMPLES;i++)c+=texture2D(frame,vUv-vel*(float(i)/float(SAMPLES-1)-.5)).rgb;c/=float(SAMPLES);}
          // Grade: a gentle S curve, richer colour, cool shadows, warm light, soft corners.
          c=mix(c,c*c*(3.-2.*c),.22);
          float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.12);
          c*=mix(vec3(.95,.99,1.07),vec3(1.05,1.01,.94),smoothstep(.15,.85,l));
          c*=1.-.22*smoothstep(.42,.95,length(vUv-.5));
          gl_FragColor=vec4(clamp(c,0.,1.),1.);
        }` }));
      qScene.add(quad);
    }
    const n = 8; if (quad.material.defines.SAMPLES !== n) { quad.material.defines.SAMPLES = n; quad.material.needsUpdate = true; }
  }
  // Draws one frame of a match through the lens. draw() renders the world as usual.
  function frame(ren, cam, dt, playing, draw) {
    const q = quality();
    if (!playing || q !== 'high') { fresh = true; draw(); return; }
    build(ren, q);
    ren.setRenderTarget(target); draw(); ren.setRenderTarget(null);
    now.setFromMatrix4(cam.matrixWorld);
    const moved = fresh ? 0 : lastPos.distanceTo(cam.position), cut = fresh || moved > 12;
    const u = quad.material.uniforms, t = Math.tan(cam.fov * Math.PI / 360);
    u.frame.value = target.texture; u.lens.value.set(t * cam.aspect, t);
    // How the view turned since the last frame, as seen from the camera.
    if (cut) u.turn.value.identity(); else u.turn.value.copy(last).transpose().multiply(now);
    speed += ((cut || dt <= 0 ? 0 : moved / dt) - speed) * .15;
    u.rush.value = blurOn() && !cut ? Math.max(0, Math.min(1, (speed - 11) / 22)) : 0;
    u.amount.value = blurOn() && !cut ? Math.min(1, .016 / Math.max(dt, .008)) : 0;
    last.copy(now); lastPos.copy(cam.position); fresh = false;
    ren.render(qScene, qCam);
  }
  return { PBR, SUN, SKY, WATER, skyDome, mat, normalFrom, environment, frame };
})();
