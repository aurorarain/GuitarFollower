#version 330
in vec3 xyz, normal, bary;
in vec4 info;
in vec4 enter;
uniform mat4 VP, lightVP;
uniform float assembly, fly, elapsed, vibrate;
out vec3 p, N, original, bc;
out vec4 data, shadowPos;
out float phase;
void main(){
    float start=info.y, span=info.z;
    float t=clamp((assembly-start)/span,0.,1.);
    float k=smoothstep(0.,1.,t);
    float gr=info.w;
    vec3 v=xyz;
    phase=t;
    if(gr==9. && v.x>0.&&v.x<642.) {
        float s=round(3.5-v.y/(7.28+.00642*v.x));
        float u=v.x/642.;
        float age=mod(elapsed+1.3*s,.94);
        v.y+=vibrate*.9*sin(u*3.14159)*exp(-4.9*age)*sin(age*(44.+s*2.7)+s*.36);
    }
    if(gr==1.&&info.x==13.&&v.z> -102. && v.z< -11.){
       v.z=mix(-100.8,v.z,k);
    }
    if(gr==7.&&info.x==4.){
       v.y*=.08+.92*smoothstep(0.,.68,t);
    }
    N=normal;
    original=xyz;
    v+=enter.xyz*(1.-k)+vec3(.025*enter.x,.13*enter.y,enter.w)*fly;
    p=v;
    bc=bary;
    data=info;
    shadowPos=lightVP*vec4(v,1.);
    gl_Position=t<=0.?vec4(-5.,-5.,-5.,1.):VP*vec4(v,1.);
}