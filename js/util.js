import * as THREE from 'three';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pick = (a) => a[(Math.random() * a.length) | 0];
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

// Seeded generator so the field looks the same on every visit.
export function seeded(s) {
  return () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(h2(ix, iy), h2(ix + 1, iy), fx), lerp(h2(ix, iy + 1), h2(ix + 1, iy + 1), fx), fy);
}

// Uniforms shared by every shader in the scene.
export const U = {
  uTime: { value: 0 }, uWind: { value: 1 },
  uP0: { value: V(0, 0, -99) }, uP1: { value: V(0, 0, 99) },
  uWave: { value: new THREE.Vector4(0, 0, -10, 0) },
  uSunDir: { value: V(0, 0.2, 1).normalize() }, uSunCol: { value: new THREE.Color(1, 0.6, 0.3) },
  uSnow: { value: 0 }, uWet: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uLeaf: { value: new THREE.Color(1, 1, 1) },
  uKey: { value: new THREE.Color(0, 0, 0) }, uKeyP: { value: V(0, 3, 0) },
};

export const NOISE = `
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
`;

// Fighter and prop material: standard PBR plus a surface kind (weave, lacquer, skin, hair, steel...), sun rim light and a burn-away dissolve.
const KIND = { cloth: 0, lacq: 1, metal: 2, skin: 3, hair: 4, straw: 5, bone: 6, feather: 4, mask: 7 };
export function M(color, rough = 0.8, metal = 0, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, emissive: o.emissive || 0, emissiveIntensity: o.ei ?? 1, side: o.side ?? THREE.FrontSide, vertexColors: !!o.vc, alphaTest: o.cut ? 0.5 : 0 });
  const dis = o.dis || { value: 0 }, rim = { value: o.rim ?? 1 }, grain = { value: o.grain ?? 1 }, kind = KIND[o.kind] ?? 0;
  m.defines = { ...m.defines, KIND: kind, MK: o.mk || 0 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uDis: dis, uRim: rim, uGrain: grain, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uWet: U.uWet, uKey: U.uKey, uKeyP: U.uKeyP });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDp='+(o.uvw?'vec3((uv.x-.5)*'+o.uvw[0].toFixed(2)+',uv.y*'+o.uvw[1].toFixed(2)+',0.);':'position;'));
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vDp;uniform float uDis,uRim,uGrain,uWet;uniform vec3 uSunDir,uSunCol,uKey,uKeyP;` + NOISE + `
        #if KIND==7
        // worn masks: q is the face in sculpt units, alpha is the distance to the nearest broken edge
        float sg(vec2 p,vec2 a,vec2 b){vec2 d=b-a;return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));}
        vec2 mq(vec3 p){vec2 q=vec2(p.x*10.,(p.y-.125)*10.);return q+vec2(vn(q*7.)-.5,vn(q*7.+9.)-.5)*.1+vec2(vn(q*31.)-.5,vn(q*31.+5.)-.5)*.026;}
        float gold(vec3 p){vec2 q=mq(p);float d=9.;
        #if MK==2
          d=min(sg(q,vec2(.05,.12),vec2(.2,-.2)),sg(q,vec2(.2,-.2),vec2(.42,-.3)));d=min(d,sg(q,vec2(.42,-.3),vec2(.74,-.24)));d=min(d,sg(q,vec2(.42,-.3),vec2(.6,-.56)));d=min(d,sg(q,vec2(.6,-.56),vec2(.34,-.9)));d=min(d,sg(q,vec2(.34,-.9),vec2(.08,-1.16)));d=min(d,sg(q,vec2(.34,-.9),vec2(.5,-1.05)));d=min(d,sg(q,vec2(-.12,.98),vec2(-.24,.6)));d=min(d,sg(q,vec2(-.24,.6),vec2(-.6,.36)));d=min(d,sg(q,vec2(-.24,.6),vec2(.02,.42)));
        #elif MK==3
          d=min(sg(q,vec2(.02,1.),vec2(.16,.62)),sg(q,vec2(.16,.62),vec2(.5,.5)));d=min(d,sg(q,vec2(.16,.62),vec2(.1,.3)));d=min(d,sg(q,vec2(-.7,-.1),vec2(-.44,-.34)));d=min(d,sg(q,vec2(-.44,-.34),vec2(-.5,-.8)));
        #elif MK==5
          d=min(sg(q,vec2(.3,.3),vec2(.12,.62)),sg(q,vec2(.12,.62),vec2(.2,1.)));d=min(d,sg(q,vec2(.12,.62),vec2(-.3,.8)));d=min(d,sg(q,vec2(.4,-.14),vec2(.3,-.44)));d=min(d,sg(q,vec2(.3,-.44),vec2(.44,-.85)));d=min(d,sg(q,vec2(.3,-.44),vec2(.02,-.4)));d=min(d,sg(q,vec2(.02,-.4),vec2(-.2,-1.1)));
        #elif MK==6
          {vec2 g=vec2(abs(p.x)*10.,(p.y-.125)*10.);d=min(sg(g,vec2(.05,.09),vec2(.2,.115)),sg(g,vec2(.2,.115),vec2(.4,.19)));d=min(d,sg(g,vec2(.4,.19),vec2(.6,.2)));}
        #endif
          return d+(p.z<0.?.3:0.);}
        float hair1(vec3 p,float a){vec2 q=mq(p);float n=abs(vn(q*3.3+17.)-.5)+abs(vn(q*8.)-.5)*.12;return n+smoothstep(.62,.95,a)*.1;} // hairline cracks run in from the broken edge
        float pits(vec3 p){float a=vn(mat2(.8,.6,-.6,.8)*p.xy*820.+p.z*390.),b=vn(mat2(.6,-.8,.8,.6)*p.xy*430.+p.z*260.+40.);return smoothstep(.8,.92,a)*.6+smoothstep(.86,.95,b);}
        float spir(vec2 p,float r){float l=length(p);return l>r||l<.018?9.:abs(fract(l/r*2.7-atan(p.y,p.x)/6.2832)-.5)*r/2.7;}
        float carve(vec3 p){vec2 q=vec2(abs(p.x)*10.,(p.y-.125)*10.);float d=9.;if(p.z<.02)return d;
        #if MK==6
          d=min(spir(q-vec2(.31,.37),.165),spir(q-vec2(.15,-1.02),.12));if(length(q-vec2(.31,.37))>.19&&q.y>.3&&q.x<.62)d=min(d,abs(fract((q.y-.55*q.x*q.x+.18*exp(-q.x*q.x*30.))*8.)-.5)/8.);
          if(q.x<.1-.0*q.y&&q.y<.1&&q.y>-.33)d=min(min(d,abs(fract((q.y-q.x*1.1)*14.)-.5)/14.),q.x);
        #elif MK==7
          d=min(spir(q-vec2(.13,.36),.1),sg(q,vec2(0.,.42),vec2(0.,.72)));d=min(d,min(sg(q,vec2(.06,.7),vec2(.3,.45)),sg(q,vec2(.3,.45),vec2(.56,.36))));d=min(d,min(sg(q,vec2(.12,.78),vec2(.36,.56)),sg(q,vec2(.36,.56),vec2(.62,.47))));
        #endif
          return d;}
        float mAl;
        #endif
        float micro(vec3 p,float fw){
        #if KIND==7
          float a=1.-smoothstep(.0005,.0022,fw),g=gold(p),h=vn(p.xy*70.+p.z*55.)*.0006+vn(p.xy*230.+p.z*150.)*.00018*a;
          h+=(1.-smoothstep(.006,.024,g))*.0011;h-=smoothstep(.62,.5,mAl)*.0016;h-=pits(p)*(MK==1?.00045:.0002)*a;
          h-=(1.-smoothstep(.004,.016,carve(p)))*.0022*(1.-smoothstep(.0004,.0013,fw));
          #if MK!=1&&MK!=4&&MK<6||MK==9
          h-=(1.-smoothstep(.004,.014,hair1(p,mAl)))*.0007*a;
          #else
          h+=(vn(p.xy*vec2(36.,44.)+p.z*40.)-.5)*.0011;h-=smoothstep(.72,.8,vn(vec2(p.x*90.+p.y*260.,p.y*24.-p.x*18.)))*.00025*a;
          #endif
          return h;
        #endif
        #if KIND==0
          float a=1.-smoothstep(.0004,.0016,fw);return (vn(p.xy*vec2(620.,210.)+p.z*430.)*.6+vn(vec2(p.x+p.z,p.y)*vec2(190.,900.))*.5)*a*.0011+vn(p.xy*60.+p.z*47.)*.0016;
        #elif KIND==1
          float a=1.-smoothstep(.0006,.003,fw);return vn(p.xy*340.+p.z*210.)*.00016*a+vn(p.xy*70.+p.z*55.)*.0006;
        #elif KIND==2
          float a=1.-smoothstep(.0006,.003,fw);return vn(p.xy*vec2(80.,520.)+p.z*80.)*.0002*a;
        #elif KIND==3
          float a=1.-smoothstep(.0003,.0013,fw);return (vn(p.xy*1500.+p.z*900.)*.00022+vn(p.xy*620.+p.z*410.)*.0003)*a+vn(p.xy*190.+p.z*120.)*.00035;
        #elif KIND==5
          return vn(p.xz*vec2(260.,260.)+p.y*400.)*.0012;
        #else
          return vn(p.xy*220.+p.z*120.)*.0003;
        #endif
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float dn=vn(vDp.xy*23.+vDp.z*17.)*.6+vn(vDp.zy*61.)*.4; if(uDis>0.&&dn<uDis)discard;
        #if KIND==0
          diffuseColor.rgb*=mix(1.,.72+.42*vn(vDp.xy*vec2(26.,9.)+vDp.z*31.)+.0,uGrain*.6);
        #elif KIND==1
          {float w=vn(vDp.xy*90.+vDp.z*70.)*vn(vDp.zy*31.+3.);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.9+.02,smoothstep(.42,.62,w)*uGrain*.5);}
        #elif KIND==7
          {mAl=diffuseColor.a;vec2 q=vec2(vDp.x*10.,(vDp.y-.125)*10.);float g=gold(vDp),pt=pits(vDp),big=vn(q*4.+vDp.z*30.),ed=smoothstep(.6+.05*vn(q*22.),.52,mAl);vec3 c=diffuseColor.rgb;
          #if MK==1||MK==4||MK>5&&MK<9
            c*=.72+.6*big;float wr=smoothstep(.56,.8,vn(q*11.+vDp.z*60.)*.55+vn(q*37.)*.45);c=mix(c,MK==1?c*.45+vec3(.05,.028,.016):vec3(.016,.011,.012),wr*(MK==1?.7:.55));c*=1.-.55*pt;c=mix(c,MK==1?vec3(.3,.27,.25):vec3(.03,.02,.02),ed*.75);c*=1.-.8*(1.-smoothstep(.003,.014,carve(vDp)));
          #else
            c*=.8+.3*big;c=mix(c,c*vec3(.62,.5,.36),smoothstep(.45,.8,vn(q*2.3+5.))*.5);c=mix(c,vec3(.07,.045,.03),clamp(pt*(.08+.75*smoothstep(.45,.8,vn(q*3.+31.))),0.,.75));c=mix(c,vec3(.035,.022,.016),(1.-smoothstep(.003,.012,hair1(vDp,mAl)))*.85);c=mix(c,vec3(.24,.17,.11),ed*.8);
          #endif
          c=mix(c,vec3(.95,.6,.2),1.-smoothstep(.011,.018,g));
          #if MK==2
            {vec2 w=q+vec2(0.,(vn(q*vec2(9.,40.))-.5)*.05);float bl=min(sg(w,vec2(.13,-.4),vec2(.36,-.27)),sg(w,vec2(.3,-.98),vec2(.38,-1.06)));c=mix(c,vec3(.3,.01,.008),(1.-smoothstep(.01,.03,bl+vn(q*24.)*.018))*.85);}
          #endif
          diffuseColor.rgb=c;}
        #elif KIND==4
          ${o.uvw ? 'float st=vn(vec2(vDp.x*620.,vDp.y*4.));if(vDp.y>.55+.42*st)discard;diffuseColor.rgb*=.35+1.7*st*st;' : ''}
        #elif KIND==5
          diffuseColor.rgb*=.55+.8*vn(vec2(atan(vDp.x,vDp.z)*60.,length(vDp.xz)*30.));
        #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor*=mix(1.,.5,uWet);
        #if KIND==1
          roughnessFactor+=.22*vn(vDp.xy*75.+vDp.z*60.);
        #elif KIND==7
          roughnessFactor+=.34*(vn(vDp.xy*62.+vDp.z*60.)-.35)+pits(vDp)*.3;roughnessFactor=mix(roughnessFactor,.24,1.-smoothstep(.011,.018,gold(vDp)));
        #elif KIND==3
          roughnessFactor*=.82+.4*vn(vDp.xy*60.);
        #endif`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        #if KIND==7
          metalnessFactor=max(metalnessFactor,1.-smoothstep(.011,.018,gold(vDp)));
        #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);float hh=micro(vDp,length(fwidth(vDp)));float hx=dFdx(hh),hy=dFdy(hh);vec3 r1=cross(py,normal),r2=cross(normal,px);float dt=dot(px,r1)*faceDirection;vec3 g=sign(dt)*(hx*r1+hy*r2);normal=normalize(max(abs(dt),1e-12)*normal-g*uGrain);}`)
      .replace('#include <opaque_fragment>', `
        float rf=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.2);
        vec3 sd=normalize((viewMatrix*vec4(uSunDir,0.)).xyz);
        #if KIND==3
          float nl=dot(normal,sd);outgoingLight+=diffuseColor.rgb*vec3(1.,.2,.09)*uSunCol*smoothstep(-.6,.05,nl)*smoothstep(.55,0.,nl)*.55;
        #endif
        // soft cinematic key so faces read against a low sun
        {vec3 kp=(viewMatrix*vec4(uKeyP,1.)).xyz+vViewPosition;float kd=length(kp);kp/=kd;float kn=dot(normal,kp)*.5+.5;vec3 hv=normalize(kp+normalize(vViewPosition));
        outgoingLight+=(diffuseColor.rgb*kn*kn+vec3(.05)*pow(saturate(dot(normal,hv)),mix(90.,14.,roughnessFactor))*(1.4-roughnessFactor)*2.)*uKey/(1.+kd*kd*.12);}
        outgoingLight+=rf*uSunCol*uRim*(.12+.9*saturate(dot(normal,sd)*.7+.35));
        if(uDis>0.)outgoingLight+=vec3(6.,.7,.25)*smoothstep(.09,0.,dn-uDis);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'fighter' + kind + (o.vc ? 'v' : '') + (o.cut ? 'c' : '') + (o.uvw || '');
  return m;
}
