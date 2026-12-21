#version 330
in vec2 uv;
out vec4 color;
uniform float elapsed,blueprint;
uniform vec2 size;
float hash(vec2 p){
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.17);return fract((q.x+q.y)*q.z);
}
float glow(vec2 p,vec2 delta,vec2 wh){
    vec2 x=(p-delta)/wh;
    return exp(-dot(x,x));
}
void main(){
    vec2 v=uv;
    float t=elapsed;
    vec3 c=vec3(.039,.052,.062);
    c+=vec3(.105,.061,.021)*glow(v,vec2(.79,.59),vec2(.54,.56));
    c+=vec3(.047,.077,.104)*glow(v,vec2(.15+.11*cos(t*.27),.89),vec2(.59,.57));
    c+=vec3(.075,.037,.011)*glow(v,vec2(.69,.14),vec2(.83,.35));
    c+=vec3(.035,.033,.029)*glow(v,vec2(.82,.71),vec2(.29,.57));
    c*=1.-.65*glow(v,vec2(.6,.185),vec2(.34,.051));
    c*=1.-.43*glow(v,vec2(.41,.172),vec2(.46,.019));
    if(blueprint>0.){
      vec2 st=(v-.5)*size/(size.x*.03);st.x+=.22*t;
      vec2 a=abs(fract(st)-.5);
      float grid=1.-smoothstep(.001,.017,min(a.x,a.y));
      float tick=1.-smoothstep(.02,.027,length(a));
      c=mix(c,vec3(.045,.089,.11)+.014*grid+.105*tick+vec3(.051,.063,.074)*v.y,blueprint);
    }
    c+=.016*(hash(floor(gl_FragCoord.xy))-.5);
    color=vec4(c,.5);
}