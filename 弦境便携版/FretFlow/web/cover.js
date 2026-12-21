// Original miniature studies for the library, kept scalable for HiDPI.
const colors=[
  ['#132538','#c6794e','#ffcb70','#fae9cb','#493239','#202433','#151e26'],
  ['#122032','#38656a','#89c4ae','#fee1a2','#214149','#122b32','#142431'],
  ['#752f37','#e48253','#f9d497','#fcf6d6','#813c43','#523040','#211e2d'],
  ['#122139','#40576a','#cf8869','#ffdc96','#314054','#182636','#0d1728'],
  ['#28242d','#c37550','#fdc47a','#ffe4ae','#5c3231','#2a2328','#131820'],
  ['#0d1130','#3b2f6b','#c46aa0','#fff1c4','#1b1f45','#121535','#0a0c20'],
  ['#0f2430','#1e4f55','#8fe3c4','#fff6dc','#173b3f','#0f2a2e','#0a1a1d'],
  ['#2a1020','#9a3a2c','#f5ad7d','#ffe2b8','#5a2218','#2c1410','#140a08']
]
function painting(k){
  if(k===5)return `
    <g fill="#fff4cf">`+Array.from({length:38},(_,i)=>'<circle cx="'+(i*37%100)+'" cy="'+(i*53%58)+'" r="'+(.25+(i%4)*.22)+'" opacity="'+(.4+(i%3)*.2)+'"/>').join('')+`</g>
    <path fill="#2a1f4d" d="M0 70q22-14 44-6t56-10v46H0z"/>
    <path fill="#0d0f24" d="M0 78q30-8 52 0t48-4v26H0z"/>
    <g fill="#0d0f24"><rect x="62" y="44" width="1.6" height="36"/><circle cx="62.8" cy="43" r="2.6" fill="#ffe7a6"/></g>
    <circle cx="62.8" cy="43" r="9" fill="url(#l)" opacity=".55"/>
    <path d="M30 76q4-6 6 0M38 76q3-5 5 0" stroke="#ffe7a6" stroke-width=".8" fill="none"/>
    <g fill="#f2f2f2" opacity=".92"><path d="M14 92h72v4H14z"/></g>
    <g fill="#14152a">`+Array.from({length:8},(_,i)=>'<rect x="'+(19+i*9)+'" y="92" width="3" height="2.5"/>').join('')+`</g>`
  if(k===6)return `
    <g fill="#fff">`+Array.from({length:40},(_,i)=>'<circle cx="'+(i*41%100)+'" cy="'+(i*29%80)+'" r="'+(.4+(i%3)*.3)+'" opacity=".75"/>').join('')+`</g>
    <path fill="#e9f4f1" d="M0 78q30-10 58-2t42-4v28H0z"/>
    <path fill="#1d5a4c" d="m50 30-9 14h5l-8 12h6l-10 14h32L56 56h6l-8-12h5z"/>
    <path fill="#ffd27a" d="m50 25 1.4 3 3.2.3-2.4 2 .8 3.2-3-1.7-3 1.7.8-3.2-2.4-2 3.2-.3z"/>
    <g fill="#ff8a6a"><circle cx="45" cy="50" r="1.4"/><circle cx="55" cy="61" r="1.4"/><circle cx="48" cy="64" r="1.4"/></g>
    <g fill="#ffe08a"><circle cx="53" cy="47" r="1.2"/><circle cx="44" cy="60" r="1.2"/></g>
    <rect x="47.5" y="70" width="5" height="6" fill="#5a3a24"/>
    <path fill="#c96a3a" d="M70 83h12v8H70z"/><path stroke="#ffe7a6" stroke-width="1.1" d="M76 83v8M70 87h12"/>`
  if(k===7)return `
    <circle cx="50" cy="50" r="20" fill="#ffd9a8"/>
    <circle cx="50" cy="50" r="34" fill="url(#l)" opacity=".45"/>
    <path fill="#6b2416" d="M0 62q25-8 50-2t50-3v43H0z"/>
    <path fill="url(#sea)" d="M0 64h100v36H0z"/>
    <path fill="none" stroke="#ffcf9a" stroke-width=".7" d="M30 68h40m-34 4h28m-22 4h16m-12 4h9"/>
    <path fill="#1a0c08" d="M68 30q4-3 8 0l-2 4q4 2 4 7t-5 9q-4 3-4 8l-1 12h-2l-1-12q0-5-4-8t-5-9 4-7z" transform="rotate(18 72 50)"/>
    <path stroke="#1a0c08" stroke-width=".9" d="m58 22 30 52" />`
  if(k===3)return `
    <circle cx="57" cy="36" r="25" fill="url(#l)" opacity=".35"/>
    <circle cx="57" cy="36" r="15.75" fill="#ffe1a3"/>
    <path fill="#5c6072" d="M0 54 26 44 49 51 82 46 100 39V100H0Z"/>
    <path fill="url(#sea)" d="M0 53h100v47H0z"/>
    <path fill="none" stroke="#ffbc79" stroke-width=".68" d="M43 54h28m-31 3h23m-9 2h14m-22 2h14m-9 3h15m-20 2h13m-5 3h8m-12 3h11m-9 4h5"/>
    <path fill="#101c2a" d="m0 47 29 6 5 4-17 2L0 57zm100 8L77 60l-8 4 24-1 7 3zM0 64q39-1 54 22l46-12v26H0z"/>
    <path fill="#101c2a" d="M12 63v-8h1v-8h1v-5h2v-7l2-2v-8l2-7 2 7v8l2 2v8h2v6h1v17z"/>
    <path fill="#fed690" d="M18 27h4v4h-4zm-1 13h2v4h-2zm5 7h2v4h-2z"/>
    <path fill="#ffd593" opacity=".23" d="m21 27 71-6-1 10-70-1z"/>
    <path stroke="#f2ca8d" stroke-width=".68" d="m33 16 4 2 4-2m33 23 3 2 4-3m-6-5 2 1 2-1" fill="none"/>`
  if(k===1)return `
    <path fill="#173a4a" d="M-2 62Q32 44 45 58T108 41v59H0z"/>
    <path fill="#132937" d="m0 74 20-11 11 8 15-9 24 10 30-17v45H0z"/>
    <path d="M12 0v100M72 0v100M0 27h100M0 88h100" stroke="#0e202d" stroke-width="5"/>
    <path fill="#0c202c" d="M26 85V59l15-18 23 24v20z"/><path fill="#ffd28e" d="M34 64h8v10h-8zm11 0h8v10h-8z"/>
    <circle cx="43" cy="70" r="29" fill="url(#l)" opacity=".33"/>
    <g stroke="#e2f5de" opacity=".47" stroke-width=".95">`+Array.from({length:45},(_,i)=>'<path d="M'+(i*47%103)+' '+(i*71%95)+'l-2 '+(i%7+3)+'"/>').join('')+'</g>'
  if(k===2)return `
    <circle cx="32" cy="46" r="21" fill="#ffdf9d"/>
    <path fill="#ab5251" d="m0 66 30-7 28-13 13 3 29-21v72H0z"/>
    <path fill="#553948" d="m100 50-23 9-8 12-38 4-17-7-14 1v31h100z"/>
    <path fill="#282638" d="M100 40 66 65 40 81 0 84v16h100z"/>
    <g fill="none" stroke="#fae8bc"><path d="M0 76q18 4 34-1t35-5M0 79q17 3 36-1m-19-6h16m4-3h16M64 23l4 3 6-5m-22 8 3 2 4-3"/>
    <path d="M49 100q4-13 27-20t9-12l-9-1q-7-4 24-13" stroke-width="2"/></g>`
  if(k===0)return `
    <circle cx="59" cy="41" r="19" fill="#ffdf98"/>
    <path fill="#513335" d="M0 59 23 47 44 54 68 41 100 32V100H0Z"/>
    <path fill="#252e38" d="M0 47 17 52 41 68 72 68 100 61V100H0Z"/>
    <path fill="#14232d" d="M0 81q44-28 79-12l21 3v28H0Z"/>
    <path fill="none" stroke="#ffcb80" stroke-width=".9" d="M0 68Q26 62 59 67t41 4M15 73Q33 69 60 72t21 6M38 77h26m-10 3h14m-26 3h14m-10 4h7m-6 4h5M13 25l5 2 6-4m3 10 4 2 3-2"/>`
  return `<circle cx="50" cy="52" r="35" fill="none" stroke="#fee3aa" stroke-width=".9" opacity=".55"/>`+
    Array.from({length:9},(_,i)=>'<rect x="'+(25+6*i)+'" y="'+(42-(4-Math.abs(4-i))*5)+'" width="3" rx="1.5" height="'+(16+(4-Math.abs(4-i))*10)+'" fill="#fff0c2"/>').join('')
}
let counter=0
export function cover(k){
  if(!Number.isInteger(k)||!colors[k])k=4
  const [high,mid,low,sun,coast,land,deep]=colors[k]
  const id='a'+(++counter)+'-'
  return (`<svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="sky" x1=".32" x2=".5" y1="0" y2="1"><stop stop-color="${high}"/><stop offset=".52" stop-color="${mid}"/><stop offset=".74" stop-color="${low}"/></linearGradient>
    <linearGradient id="sea" x1="0" x2="0" y1="0" y2="1"><stop stop-color="${coast}"/><stop offset=".35" stop-color="${land}"/><stop offset="1" stop-color="${deep}"/></linearGradient>
    <radialGradient id="l"><stop stop-color="${sun}"/><stop offset="1" stop-color="${sun}" stop-opacity="0"/></radialGradient>
    <filter id="paper"><feTurbulence type="fractalNoise" baseFrequency=".68" numOctaves="3" stitchTiles="stitch"/></filter>
  </defs>
  <path fill="url(#sky)" d="M0 0h100v100H0z"/>${painting(k)}
  <path fill="white" d="M0 0h100v100H0z" opacity=".17" filter="url(#paper)"/>
  </svg>`).replaceAll('id="','id="'+id).replaceAll('url(#','url(#'+id)
}