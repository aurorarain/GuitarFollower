#version 330
in vec2 uv;
out vec4 pixel;
uniform sampler3D field;
uniform sampler2D ridges;
uniform vec2 viewsize;
uniform vec3 wind;
uniform float phase;
float sat(float x){return clamp(x,0.,1.);}
float noise(vec3 p){return textureLod(field,p/128.,0.).r;}
mat3 rot=mat3(.00,.80,.60,-.80,.36,-.48,-.60,-.48,.64);
float fb(vec3 p){
    float v=.53*noise(p);
    p=rot*p*2.05;v+=.262*noise(p);
    p=rot*p*2.1;v+=.122*noise(p);
    p=rot*p*2.06;v+=.057*noise(p);
    p=rot*p*2.12;v+=.029*noise(p);
    return v;
}
float cloud(vec3 pos){
    float h=(pos.y-1.08)/2.5;
    float edge=max(0.,h-.113)*.23+max(0.,.125-h);
    pos.xz+=wind.xz;
    vec3 p=pos*vec3(.63,1.32,.56)+vec3(37.21,4.3,9.3);
    float v=fb(p);
    return max(0.,v-edge-.435)*5.3*smoothstep(-.12,.118,h)*(1.-smoothstep(.43,1.29,h));
}
float lower(vec3 pos){
    pos.xz+=wind.xz*1.4;
    vec3 p=pos*vec3(.82,1.53,.68)+vec3(1.031,39.,61.8);
    float v=fb(p);
    return max(0.,v-.47-.32*max(0.,pos.y+.24))*4.72;
}
float expgg(float x){return exp(-x*x);}
void main(){
    vec2 p=(uv-.5)*vec2(viewsize.x/viewsize.y,1.);
    p.y+=.004;
    vec3 rd=normalize(vec3(p,1.38));
    vec3 light=normalize(vec3(.27,.065,1.38));
    float dist=length(rd-light);
    float dusk=pow(sat(1.-abs(rd.y)),7.);
    float gold=expgg(dist*3.52);
    float glow=expgg(dist*6.08);
    vec3 blue=vec3(.018,.138,.223),fog=vec3(.56,.64,.66);
    vec3 sky=mix(blue,fog,dusk);
    sky=mix(sky,vec3(.98,.727,.466),.735*gold);
    float veil=fb(vec3(rd.x*6.,rd.y*15.5,3.)+vec3(wind.x*.42,0,0));
    sky+=vec3(.25,.20,.161)*smoothstep(.427,.69,veil)*(.13+gold*.31);
    sky+=vec3(1.,.66,.24)*(.143*glow+.234*expgg(dist*22.));
    sky+=vec3(.83,1.07,.97)*(1.-smoothstep(.0124,.0134,dist));
    vec3 sum=vec3(0);
    float transmission=1.;
    float hash=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    if(rd.y>.014){
        float a=.82/rd.y, b=min(62.,3.57/rd.y);
        float stride=max(.00001,(b-a)/100.);
        for(int i=0;i<100;i++){
            float d=a+(float(i)+hash)*stride;
            if(d>=b || transmission<.006)break;
            vec3 pt=rd*d;
            float dens=cloud(pt);
            if(dens>.0005){
                float sc=exp(-1.11*cloud(pt+light*.13)-1.92*cloud(pt+light*.365)-1.27*cloud(pt+light*.79)-.7*cloud(pt+light*1.54));
                float clear=1.-exp(-dens*stride*3.15);
                float tr=exp(-d*.022);
                vec3 col=vec3(.118,.214,.289)+vec3(.135,.113,.095)*smoothstep(.94,2.8,pt.y);
                col+=vec3(.69,.425,.225)*sc*(.32+1.46*gold+.25*glow);
                col+=vec3(.126,.103,.064)*exp(-.87*dens);
                sum+=transmission*clear*mix(sky,col,tr);
                transmission*=1.-clear;
            }
        }
    }
    vec3 color=sky*transmission+sum;
    // Fading mountain silhouettes, lit along their ridges.
    vec4 hills=textureLod(ridges,uv,0.);
    color=color*(1.-hills.a)+hills.rgb;
    if(rd.y<.059){
        float d=.89+hash*.023;
        float alpha=1.;sum=vec3(0.);
        for(int i=0;i<104;i++){
            vec3 pt=rd*d;
            float stride=.025+d*.028;
            float den=lower(pt);
            if(den>.001){
                float sc=exp(-1.14*lower(pt+light*.14)-1.81*lower(pt+light*.51)-1.1*lower(pt+light*1.18));
                float clear=1.-exp(-den*stride*3.7);
                vec3 col=vec3(.196,.268,.314)+vec3(.12,.12,.123)*smoothstep(-.51,.12,pt.y);
                col+=vec3(.57,.399,.24)*sc*(.39+.75*gold);
                col=mix(col,sky,.56*smoothstep(3.,15.,d));
                sum+=alpha*clear*col;
                alpha*=1.-clear;
            }
            d+=stride;
            if(alpha<.004)break;
        }
        color=mix(color,sum+alpha*color,(1.-smoothstep(-.18,.033,rd.y))*(1.-.59*hills.a));
    }
    color+=vec3(.14,.082,.032)*glow;
    color=mix(vec3(.032,.073,.101),color,1.-.39*smoothstep(.0,.41,-rd.y));
    color+=vec3(hash-.5)*.0041;
    color=clamp((color-vec3(.12,.118,.115))*vec3(1.1,1.08,1.09)+vec3(.091,.111,.122),0.,1.);
    pixel=vec4(color,1.);
}