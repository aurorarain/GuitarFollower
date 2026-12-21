#version 330
in vec3 p,N,original,bc;
in vec4 data,shadowPos;
in float phase;
uniform vec3 sun,eye,center;
uniform mat3 eyeBasis;
uniform sampler2DShadow occlusion;
uniform float elapsed, exposure,focusScale,wire,clay,scan,polish,blueprint;
uniform vec2 size;
out vec4 pixel;
float hsh(vec2 p){
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.17);return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
    vec2 i=floor(p),x=fract(p);x=x*x*(3.-2.*x);
    return mix(mix(hsh(i),hsh(i+vec2(1.,0.)),x.x),mix(hsh(i+vec2(0.,1.)),hsh(i+1.),x.x),x.y);
}
float band(float x,float mid,float w){float y=(x-mid)/w;return exp(-y*y);}
float square(float n){return n*n;}
vec3 env(vec3 r,float rough,float t){
    // Soft boxes and black flags in the studio, evaluated along the reflection.
    float a=dot(r,vec3(.93,.32,.08));
    float b=dot(r,vec3(-.20,.88,.26));
    float fade=.6+.4*cos(.37*t+r.z*2.);
    vec3 col=vec3(.047,.054,.071);
    col+=vec3(.75,.86,.98)*.68*max(0.,r.y);
    col+=vec3(1.,.78,.52)*.60*band(r.y,-.41,.31);
    col+=vec3(.51,.65,.83)*1.7*band(b,.67,.056+.215*rough);
    col+=vec3(1.,.83,.68)*(1.1+.3*fade)*band(a,.37+.15*sin(t*.51),.038+.15*rough);
    col+=vec3(1.,.91,.79)*2.63*band(a,-.45,.046+.072*rough);
    col+=vec3(1.,.94,.8)*3.4*band(r.x,.84,.016+.12*rough);
    col*=1.-.79*band(r.y,.26,.094+rough*.05);
    col*=1.-.70*band(r.x,-.22,.11);
    return col;
}
float visibility(vec3 n){
    vec3 q=shadowPos.xyz/shadowPos.w*.5+.5;
    if(any(lessThan(q,vec3(0)))||any(greaterThan(q,vec3(1))))return 1.;
    float bias=.000077+.00026*(1.-max(dot(n,sun),0.));
    float z=q.z-bias;
    float result=0.;
    vec2 px=1./vec2(textureSize(occlusion,0));
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)result+=texture(occlusion,vec3(q.xy+vec2(i,j)*px*1.22,z));
    return result/9.;
}
vec3 tone(vec3 c){
    c*=exposure;
    c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
    c=pow(max(c,vec3(0.)),vec3(.454545));
    return clamp(c,0.,1.);
}
void main(){
    vec3 n=normalize(N),view=normalize(eye-p);
    if(dot(n,view)<-.001)n=-n;
    float x=original.x,y=original.y,z=original.z;
    int mat=int(data.x+.5),groupNo=int(data.w+.5);
    float f=fract(1.723*x+2.102*y+.546*z);
    float wide=max(fwidth(x),max(fwidth(y),fwidth(z)));
    vec3 wood=vec3(.06,.023,.012);
    float clear=.25,rough=.4,metal=0.,micro=0.,ao=1.;
    float d=length(vec2(x-526.,y));
    vec2 grainPos=vec2(x,y);
    if(mat==1||mat==2||mat==3||mat==12||mat==13||mat==15||mat==16){
      if(abs(n.z)<.65&&mat==13)grainPos=vec2(x+y,z);
      if(mat==12)grainPos=vec2(x,abs(y));
      float s=grainPos.x,t=grainPos.y;
      t+=.39*sin(s*.037+t*.042)+1.42*noise(vec2(s*.009,t*.041))+.19*sin(s*.11+t*.091);
      float slow=noise(vec2(s*.013,t*.38));
      float soft=noise(vec2(s*.027,t*1.07));
      float fine=noise(vec2(s*.061,t*3.7));
      float pore=noise(vec2(s*.46,t*3.2));
      float k=.28*slow+.26*soft+.31*fine+.15*pore;
      float stripe=pow(noise(vec2(s*.094,t*2.17)),5.);
      float curl=.5+.5*sin(s*.116+.053*t+1.65*sin(.153*t+.063*s)+soft*.76);
      float ray=.5+.5*cos(t*10.42+soft*2.7+cos(s*.027)*.94);
      k=mix(k,.51,.57*smoothstep(.44,2.3,wide));
      micro=(fine-.5)*.03*(1.-smoothstep(.33,1.,wide));
      if(mat==12||mat==15){
         vec3 honey=mix(vec3(.275,.081,.025),vec3(.94,.547,.179),k+.04);
         float b=pow(length(vec2((x-615.)/249.,y/204.)),1.53);
         float burst=smoothstep(.26,1.14,b);
         wood=mix(honey,vec3(.071,.009,.005),burst*.89);
         wood*=.92+.14*curl-.33*stripe+.08*ray;
         wood+=vec3(.024,.008,.003)*band(y,.0,2.);
         if(mat==15)wood=vec3(.45,.263,.127)*(.8+k*.42);
         rough=.27;clear=.53;
         ao*=1.-.5*band(d,48.5,2.86);
         ao*=1.-.25*band(d,58.,9.);
         ao*=1.-.55*band(x,644.,22.)*band(y,0.,68.);
         ao*=1.-.42*band(x,409.,68.)*band(y,0.,25.);
      }else if(mat==13){
         wood=mix(vec3(.026,.003,.0019),vec3(.32,.063,.014),pow(k,1.61));
         wood*=.85-.22*stripe+.38*curl;
         clear=.67;rough=.23;
      }else if(mat==1||mat==2){
         wood=mix(vec3(.008,.0023,.0017),vec3(.116,.035,.016),k*k*1.42);
         wood*=1.-.42*stripe;
         if(mat==2)wood*=.77;
         rough=.37;clear=mat==1?.095:.35;
         if(x>0.&&x<470.){
            float fret=-12.*log2(max(1.-x/642.,.001));
            float nearest=642.*(1.-exp2(-floor(fret+.5)/12.));
            ao*=1.-.54*band(x,nearest+.36,1.4);
            ao*=1.-.28*band(abs(y),21.+x*.01525,1.6);
         }
      }else if(mat==3){
        wood=mix(vec3(.066,.013,.004),vec3(.262,.057,.009),k);
        clear=.39;
      }else{wood=vec3(.023,.007,.002);clear=.01;}
      if(x<0.&&groupNo==6){
         float i=clamp(floor((-x-15.)/36.),0.,2.);
         ao*=1.-.74*exp(-length(vec2(x+33.+36.*i,abs(y)-22.75+2.05*i))/6.4);
      }
    }else if(mat==4||mat==5||mat==6||mat==7){
      metal=1.;rough=(mat==6||mat==7)?.29:.135;
      wood=mat==5?vec3(.92,.503,.18):mat==7?vec3(.91,.468,.16):vec3(.77,.81,.89);
      if(mat==7&&wide<.64){
        float wound=sin(x*23.+n.y*4.)*(1.-smoothstep(.10,.48,wide));
        wood*=.92+.17*wound;
        n=normalize(n+vec3(wound*.24,0.,0.));
      }
      if(mat==5)wood*=.92+.12*noise(vec2(x+y,z)*3.6);
    }else if(mat==8){wood=vec3(.879,.732,.509)*(.94+.12*noise(vec2(x*.7,y*4.)));rough=.31;}
    else if(mat==9||mat==14){
       vec2 reg=vec2(x,y)+.31*z;
       float u=noise(reg*.72),r=noise(reg*3.33);
       float l=.61*u+.39*r;
       if(mat==9)wood=mix(vec3(.237,.382,.37),vec3(.975,.958,.756),l+.07);
       else wood=mix(vec3(.003,.052,.046),vec3(.087,.619,.498),l*l*1.17);
       wood+=vec3(.027,.043,.057)*sin(vec3(.42,.17,.57)*x+y+u*4.+view.x*3.1);
       clear=.63; rough=.20;
    }else if(mat==10){
       wood=vec3(.638,.333,.12);
       metal=.37;rough=.31;clear=.41;
    }else{wood=vec3(.011,.007,.005);clear=.42;rough=.21;}
    if(z< -8.9&&x>355.&&d<70.)ao*=.32;
    if(z < -79. && groupNo==1 && abs(n.z)>.65&&n.z>.0)ao*=.42;
    if(groupNo==8&&z<0.)ao*=.78;
    float plane=gl_FragCoord.x/size.x+.117*(gl_FragCoord.y/size.y-.5);
    float white=clay;
    float lines=wire;
    float lacquer=polish;
    if(scan> -5.){
       lines=1.-smoothstep(.0,.009,scan-plane);
       white=smoothstep(.075,.091,plane-scan+.50);
       lacquer=smoothstep(.64,.75,scan-plane);
       white=max(white,lines*.65);
    }
    wood=mix(wood,vec3(.34,.373,.39),white);
    rough=mix(rough,.65,white);metal*=1.-white;
    clear*=1.-white;
    n=normalize(n+vec3(0.,micro,0.));
    vec3 refl=reflect(-view,n);
    vec3 v=eyeBasis*refl;
    float nl=max(0.,dot(n,sun));
    float nv=max(0.,dot(n,view));
    float fres=pow(1.-nv,4.);
    float shadow=visibility(n);
    vec3 envC=env(v,rough,elapsed);
    vec3 fill=normalize(vec3(.51,-.63,.54));
    float fillAmt=max(dot(n,fill),0.);
    float edge=max(dot(n,normalize(vec3(.65,.72,-.29))),0.);
    float soft=.69+.31*cos(x*.009-y*.011+.23*elapsed);
    vec3 diff=wood*(vec3(.066,.074,.093)+vec3(1.,.905,.748)*nl*(.69+.43*soft)*(.11+.89*shadow)+vec3(.31,.45,.66)*fillAmt*.34+edge*vec3(.65,.47,.237));
    vec3 shade=diff*ao;
    shade+=envC*(clear*.047+.16*fres)*(.15+.85*shadow)*lacquer;
    shade+=vec3(.91,.62,.32)*fres*.065*lacquer;
    float s=original.x*.0031-original.y*.0015+.38*cos(.54*elapsed);
    shade+=vec3(1.,.84,.73)*.055*clear*band(s,1.97,.19)*lacquer;
    shade=mix(shade,wood*(.096+.80*envC+nl*.064)*(.33+.67*shadow),metal);
    if(scan> -5.)shade+=vec3(.63,.437,.221)*(.36*band(plane,scan,.002)+.18*band(plane,scan-.408,.0016));
    vec3 c=tone(shade);
    vec3 edgeCoord=smoothstep(vec3(.0),fwidth(bc)*.89,bc);
    float border=1.-min(edgeCoord.x,min(edgeCoord.y,edgeCoord.z));
    vec3 ink=mix(vec3(.059,.099,.12)+.054*nl,vec3(.66,.914,.897)*(.32+.59*nl),border);
    c=mix(c,ink,lines);
    float depth=dot(p-center,normalize(eye-center));
    float coc=clamp(.5+.5*depth/focusScale,.012,.988);
    pixel=vec4(c,coc);
}