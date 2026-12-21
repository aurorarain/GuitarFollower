#version 330
in vec2 uv;
out vec4 color;
uniform float elapsed,blueprint,portrait;
uniform sampler2D sky;
uniform vec2 size;
float hash(vec2 p){
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.17);return fract((q.x+q.y)*q.z);
}
void main(){
    vec2 st=uv;
    if(portrait>.5)st=vec2(uv.x*.486+.345,uv.y*1.293-.25);
    else st=vec2(uv.x,.92*uv.y+.039);
    vec3 c=texture(sky,clamp(st,vec2(.0,.01),vec2(1.,.99))).rgb;
    c*=vec3(.96,1.,1.014);
    c=mix(vec3(.027,.059,.078),c,smoothstep(.0,.23,uv.y));
    vec2 v=(uv-.5)*vec2(size.x/size.y,1.);
    float halo=exp(-9.*dot(v-vec2(.29,.0),v-vec2(.29,.0)));
    c+=vec3(.115,.071,.033)*halo;
    float l=1.-.68*smoothstep(.58,1.,uv.y)-.41*smoothstep(.57,.95,1.-uv.y);
    c*=l;
    if(blueprint>0.){
      vec2 pos=(uv-.5)*size/(size.x*.048);pos.x+=.12*elapsed;
      vec2 a=abs(fract(pos)-.5);
      float grid=1.-smoothstep(.001,.022,min(a.x,a.y));
      float tick=1.-smoothstep(.015,.044,length(a));
      c=mix(c,vec3(.034,.081,.105)+.024*grid+.104*tick+vec3(.049,.066,.078)*uv.y,blueprint);
    }
    color=vec4(c,.674);
}