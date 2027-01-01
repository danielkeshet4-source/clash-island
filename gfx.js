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

  // A copy of the sky to reflect, whatever the preset: used by the few things that must shine.
  function reflections(ren) {
    if (envTex) return envTex;
    const gen = new T3.PMREMGenerator(ren), s = new T3.Scene(), ground = new T3.Mesh(new T3.CircleGeometry(60, 24), new T3.MeshBasicMaterial({ color: 0x6f7f55 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -2; s.add(skyDome(80, true), ground);
    const tm = ren.toneMapping; ren.toneMapping = T3.NoToneMapping; envTex = gen.fromScene(s, .02).texture; ren.toneMapping = tm; gen.dispose(); return envTex;
  }

  // ---------- building fronts ----------
  // Masonry, floor ledges and windows drawn by the shader, so every building has them at no cost in triangles.
  // Styles: 0 red brick, 1 sandstone, 2 concrete panels, 3 white render, 4 glass tower, 5 brown brick, 6 house boards.
  const FRONTS = [0x8f4a37, 0xbfa57c, 0x9b9a95, 0xd8d2c4, 0x50687a, 0x6e4c3c];
  const FACADE = `
    float line(float v,float at,float half_,float w){return 1.-smoothstep(half_-w,half_+w,abs(v-at));}
    float band(float v,float a,float b,float w){return smoothstep(a-w,a+w,v)*(1.-smoothstep(b-w,b+w,v));}
    float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    vec3 masonry(vec3 c,float st,float u,float y){
      float w=max(fwidth(u),fwidth(y))+.001;
      if(st<.5||abs(st-5.)<.5){ // bricks
        vec2 q=vec2(u/.5,y/.17);q.x+=mod(floor(q.y),2.)*.5;vec2 f=fract(q);float detail=clamp(1.-w*9.,0.,1.);
        float m=max(1.-band(f.x,.04,.96,w*2.),1.-band(f.y,.1,.9,w*6.));
        c*=1.+(rnd(floor(q))-.5)*.36*detail;c=mix(c,vec3(.55,.5,.44),m*.7*detail);
      }else if(st<1.5){ // stone blocks
        vec2 q=vec2(u/1.35,y/.62);q.x+=mod(floor(q.y),2.)*.5;vec2 f=fract(q);float detail=clamp(1.-w*3.,0.,1.);
        c*=1.+(rnd(floor(q))-.5)*.22*detail;c*=1.-.3*max(1.-band(f.x,.012,.988,w),1.-band(f.y,.03,.97,w*2.))*detail;
      }else if(st<2.5){ // concrete panels
        vec2 q=vec2(u/2.7,(y-.15)/3.1);c*=1.+(rnd(floor(q*vec2(1.,2.)))-.5)*.1;c*=1.-.32*line(fract(q.x+.5),0.,.006,w*.4)-.2*line(fract(q.x),.0,.004,w*.4);
      }else if(st>5.5){ // boards
        float f=fract(y/.24);c*=1.-.22*(1.-band(f,.1,1.,w*4.))*clamp(1.-w*6.,0.,1.);
      }
      c*=1.+(rnd(floor(vec2(u,y)*7.))-.5)*.08*clamp(1.-w*7.,0.,1.);
      return c;
    }`;
  // instanced: the far shape of every building (windows are drawn too). Otherwise: real walls with real holes.
  function facade(m, instanced, style) {
    m.extensions = { derivatives: true };
    m.onBeforeCompile = s => {
      if (!instanced) s.uniforms.uStyle = { value: style };
      s.vertexShader = 'varying vec3 vP,vWN,vW;varying float vSt,vTop;' + (instanced ? 'attribute float aStyle;' : 'uniform float uStyle;') + '\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        ${instanced ? `vec4 wp=modelMatrix*instanceMatrix*vec4(position,1.);vec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vP=vec3(position.x*sc.x,wp.y,position.z*sc.z);vWN=normalize(mat3(instanceMatrix)*(normal/(sc*sc)));vSt=aStyle;vTop=instanceMatrix[3].y+sc.y*.5;`
        : `vec4 at=vec4(position,1.);
        #ifdef USE_INSTANCING
        at=instanceMatrix*at; // one storey repeated up the building
        #endif
        vec4 wp=modelMatrix*at;vP=vec3(position.x,wp.y,position.z);vWN=normalize(mat3(modelMatrix)*normal);vSt=uStyle;vTop=999.;`}
        vW=wp.xyz;`);
      s.fragmentShader = 'varying vec3 vP,vWN,vW;varying float vSt,vTop;float vGlass=0.;vec3 vShine=vec3(0.);\n' + SKY + FACADE + '\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if(abs(vWN.y)<.5){
          // in the building's own frame, u runs along the wall
          float u=abs(vWN.x)>abs(vWN.z)?vW.z:vW.x;if(vSt<5.5)u=abs(vWN.x)>abs(vWN.z)?vP.z:vP.x;
          float y=vP.y,st=floor(vSt+.5);vec3 base=diffuseColor.rgb;
          base=masonry(base,st,u,y);
          vec2 q=vec2(u/2.7+.5,(y-.15)/3.1),g=fract(q),id=floor(q),w=fwidth(q)+.001;float blur=clamp(1.7-max(w.x,w.y)*2.6,0.,1.);
          ${instanced ? `
          float roofLine=vTop-y,win=0.,frame=0.,sill=0.,shadow=0.;
          if(st>3.5&&st<4.5){ // glass curtain wall
            win=1.;frame=max(line(fract(q.x*2.),0.,.025,w.x*2.),line(g.y,0.,.02,w.y))*blur;
            float spandrel=band(g.y,0.,.2,w.y);win-=spandrel*.7*blur;base=mix(base,base*.55,spandrel*blur);
          }else{
            vec2 lo=vec2(.2,.3),hi=vec2(.8,.8);
            if(st==2.){lo=vec2(.07,.34);hi=vec2(.93,.78);}else if(st==1.){lo=vec2(.27,.22);hi=vec2(.73,.84);}else if(st==6.){lo=vec2(.3,.34);hi=vec2(.7,.76);}
            if(y<3.2&&st<5.5){lo=vec2(.06,.04);hi=vec2(.94,.76);} // shop fronts
            float hole=band(g.x,lo.x,hi.x,w.x)*band(g.y,lo.y,hi.y,w.y),outer=band(g.x,lo.x-.035,hi.x+.035,w.x)*band(g.y,lo.y-.03,hi.y+.03,w.y);
            frame=(outer-hole)+hole*max(line(g.x,(lo.x+hi.x)*.5,.008,w.x),line(g.y,mix(lo.y,hi.y,.68),.007,w.y));
            win=hole;sill=band(g.x,lo.x-.07,hi.x+.07,w.x)*band(g.y,lo.y-.085,lo.y-.03,w.y);
            shadow=band(g.x,lo.x-.06,hi.x+.06,w.x)*band(g.y,lo.y-.17,lo.y-.085,w.y)+hole*band(g.y,hi.y-.09,hi.y,w.y);
          }
          float lit=rnd(id+st);
          vec3 room=mix(vec3(.015,.03,.05),vec3(.09,.13,.17),lit);
          room=mix(room,vec3(.62,.58,.48),step(.72,fract(lit*7.3))*band(g.y,.55+fract(lit*3.7)*.2,1.,w.y)); // blinds
          room=mix(room,vec3(.95,.72,.36),step(.93,fract(lit*13.1))*.55);
          if(y<3.2&&st<5.5){float awn=band(g.y,.78,.9,w.y)*band(g.x,.04,.96,w.x);vec3 cloth=rnd(vec2(id.x,3.))<.5?vec3(.35,.04,.03):vec3(.02,.12,.2);base=mix(base,cloth*(1.+.5*step(.5,fract(g.x*8.))),awn*blur);}
          vec3 wall=base;
          wall*=1.-.45*clamp(shadow,0.,1.)*blur;
          wall=mix(wall,vec3(.66,.63,.56),clamp(sill,0.,1.)*blur);
          if(st<5.5){ // floor ledges, parapet and the dark foot of the wall
            float ledge=line(g.y,.985,.02,w.y)*(st==4.?0.:1.);wall=mix(wall,vec3(.6,.57,.5),ledge*blur*.8);
            wall*=1.-.25*line(g.y,.945,.018,w.y)*blur;
            if(roofLine<.75){wall=mix(vec3(.62,.6,.55),base*.7,step(.45,roofLine));win=0.;frame=0.;}
          }
          if(y<.5)wall*=.55;
          vec3 frameCol=st==4.?vec3(.06,.08,.09):st==0.||st==5.||st==6.?vec3(.78,.76,.7):vec3(.12,.13,.14);
          vec3 glassCol=mix(room,frameCol,clamp(frame,0.,1.));
          float area=clamp(win,0.,1.),far_=mix(.34,area,blur);
          diffuseColor.rgb=mix(wall,glassCol,far_);
          if(st==4.&&roofLine>=.75)diffuseColor.rgb=mix(wall*.5,glassCol,mix(.8,area,blur));
          vGlass=far_*(1.-clamp(frame,0.,1.));
          ` : `
          if(dot(vWN.xz,vP.xz)<0.){diffuseColor.rgb=vec3(.84,.79,.69)*(y-floor((y-.15)/3.1)*3.1<.27?.6:1.);} // painted walls inside, with a skirting board
          else{
          diffuseColor.rgb=base*(y<.5?.55:1.);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.6,.57,.5),line(g.y,.985,.022,w.y)*blur*.8);
          }`}
          // soft darkening near the ground and grime under the ledges
          diffuseColor.rgb*=mix(.72,1.,smoothstep(0.,4.,y))*(1.-.1*smoothstep(.7,.98,g.y)*rnd(floor(vec2(u*3.,id.y))));
          if(vGlass>0.){
            vec3 v=normalize(cameraPosition-vW),n=normalize(vWN),r=reflect(-v,n);
            r.y=abs(r.y)*(st==4.?1.:.8)+.02;
            float fres=(st==4.?.3:.14)+.7*pow(1.-clamp(dot(n,v),0.,1.),4.);
            vShine=pow(skyColor(r),vec3(2.2))*fres*vGlass*(.8+.4*rnd(id*3.+1.));
          }
        }else diffuseColor.rgb*=.6;`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vShine;');
    };
    return m;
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
  return { PBR, SUN, SKY, WATER, FRONTS, skyDome, mat, normalFrom, environment, reflections, facade, frame };
})();

/* Memory: what a match built and threw away stays with the graphics card until somebody says it is done with.
   Back in the lobby, every shape, picture and surface that nothing on the stage uses any more is let go.
   Letting go of something that is needed again later is harmless: it is simply sent to the card once more. */
(() => {
  const sent = new Set();
  for (const Kind of [THREE.BufferGeometry, THREE.Texture, THREE.Material]) {
    const base = Kind.prototype.addEventListener;
    Kind.prototype.addEventListener = function (type, fn) { if (type === 'dispose') sent.add(this); return base.call(this, type, fn); };
  }
  function sweep() {
    const used = new Set();
    const keep = m => { if (!m || used.has(m)) return; used.add(m); for (const k in m) if (m[k] && m[k].isTexture) used.add(m[k]); if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k] && m.uniforms[k].value; if (v && v.isTexture) used.add(v); } };
    scene.traverse(o => { if (o.geometry) used.add(o.geometry); if (Array.isArray(o.material)) o.material.forEach(keep); else keep(o.material); if (o.customDepthMaterial) keep(o.customDepthMaterial); if (o.skeleton && o.skeleton.boneTexture) used.add(o.skeleton.boneTexture); if (o.shadow && o.shadow.map) used.add(o.shadow.map.texture); });
    for (const t of [scene.background, scene.environment]) if (t && t.isTexture) used.add(t);
    let n = 0; for (const x of [...sent]) if (!used.has(x) && !x.isWebGLRenderTarget && !(x.isTexture && x.isRenderTargetTexture)) { sent.delete(x); x.dispose(); n++; }
    return n;
  }
  let last = 'lobby';
  setInterval(() => { if (typeof mode === 'undefined') return; if (mode === 'lobby' && last !== 'lobby') setTimeout(() => { if (mode === 'lobby') sweep(); }, 1200); last = mode; }, 500);
  window.icSweep = sweep;
})();
