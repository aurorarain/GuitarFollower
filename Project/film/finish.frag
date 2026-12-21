#version 330
in vec2 uv;
out vec4 pixel;
uniform sampler2D source, graphics;
uniform vec2 size;
uniform float blur, printLayer, frame, shutter;
float hash(vec2 p){
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.17);
    return fract((q.x+q.y)*q.z);
}
void main(){
    vec4 v=texture(source,uv);
    vec3 c=v.rgb;
    float radius=clamp(abs(v.a-.5)*2.,0.,1.)*blur*size.x/1920.;
    if(radius>.55){
       float wt=1.;
       vec2 q=vec2(.91,.42);
       mat2 rot=mat2(-.73737,.67549,-.67549,-.73737);
       for(int j=0;j<19;j++){
         q=rot*q;
         vec2 st=uv+q*radius*sqrt((float(j)+.5)/19.)/size;
         vec4 other=texture(source,st);
         float w=mix(.22,1.,smoothstep(.0,.07,abs(other.a-.5)));
         w*=1.+.72*smoothstep(.63,1.0,other.r);
         c+=other.rgb*w; wt+=w;
       }
       c/=wt;
    }
    float vign=dot(uv-.5,uv-.5);
    c*=1.035-.58*vign;
    c+=.008*(hash(gl_FragCoord.xy+vec2(frame*13.4,frame))-.5);
    if(printLayer>.0){
      vec4 ink=texture(graphics,vec2(uv.x,1.-uv.y));
      c=mix(c,ink.rgb,ink.a*printLayer);
    }
    pixel=vec4(c*shutter,1.);
}