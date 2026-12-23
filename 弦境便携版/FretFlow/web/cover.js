// Original miniature studies for the library, kept scalable for HiDPI.
const colors=[
  ['#132538','#c6794e','#ffcb70','#fae9cb','#493239','#202433','#151e26'],
  ['#122032','#38656a','#89c4ae','#fee1a2','#214149','#122b32','#142431'],
  ['#752f37','#e48253','#f9d497','#fcf6d6','#813c43','#523040','#211e2d'],
  ['#122139','#40576a','#cf8869','#ffdc96','#314054','#182636','#0d1728'],
  ['#28242d','#c37550','#fdc47a','#ffe4ae','#5c3231','#2a2328','#131820'],
  ['#0d1130','#3b2f6b','#c46aa0','#fff1c4','#1b1f45','#121535','#0a0c20'],
  ['#0f2430','#1e4f55','#8fe3c4','#fff6dc','#173b3f','#0f2a2e','#0a1a1d'],
  ['#2a1020','#9a3a2c','#f5ad7d','#ffe2b8','#5a2218','#2c1410','#140a08'],
  ['#211729','#a63841','#f88455','#fff6d7','#ffb073','#ca4446','#281c2d']
]
function painting(k){
  if(k===8)return `
    <circle cx="50" cy="50" r="42" fill="#251b2a" stroke="#ffb888" stroke-width="2"/>
    <g fill="none" stroke="#ffd7b6" opacity=".33"><circle cx="50" cy="50" r="37"/><circle cx="50" cy="50" r="34"/><circle cx="50" cy="50" r="30"/></g>
    <g fill="#ffab80" transform="rotate(-15 50 50)">
      <ellipse cx="29" cy="42" rx="6" ry="9"/><ellipse cx="42" cy="31" rx="6.5" ry="9"/>
      <ellipse cx="58" cy="31" rx="6.5" ry="9"/><ellipse cx="71" cy="42" rx="6" ry="9"/>
      <path d="M31 65Q29 58 41 48Q50 39 59 48Q72 59 69 65Q67 73 57 69Q50 66 43 69Q33 73 31 65Z"/>
    </g>`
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
    <circle cx="50" cy="44" r="24" fill="url(#l)" opacity=".5"/>
    <path fill="url(#sea)" d="M0 60h100v40H0z"/>
    <path fill="none" stroke="#fff3d8" stroke-width=".8" opacity=".7" d="M8 66q14-3 28 0t28 0 28 0M18 74q12-3 24 0t24 0 24 0M30 83q10-2 20 0t20 0"/>
    <path fill="#ff8f86" d="M50 56c-9-6-15-11-15-18 0-5 4-8 8-8 3 0 5 2 7 4 2-2 4-4 7-4 4 0 8 3 8 8 0 7-6 12-15 18z"/>
    <path fill="#ffd6cf" d="M40 36c1-2 3-3 5-3" stroke="#ffd6cf" stroke-width="1.4" stroke-linecap="round"/>
    <path fill="#0f2a2e" d="M0 92q20-6 34-2 10 3 18 0l48 0V100H0z"/>
    <g fill="#fff6dc">`+Array.from({length:14},(_,i)=>'<circle cx="'+(6+i*7%94)+'" cy="'+(6+i*13%26)+'" r=".55"/>').join('')+`</g>`
  if(k===7)return `
    <circle cx="66" cy="46" r="15" fill="#ffd9a8"/>
    <circle cx="66" cy="46" r="32" fill="url(#l)" opacity=".5"/>
    <path fill="url(#sea)" d="M0 56h100v44H0z"/>
    <path fill="none" stroke="#ffcf9a" stroke-width=".7" d="M48 60h36m-30 4h24m-18 4h14m-10 4h8"/>
    <path fill="#1a0c08" d="M-4 74 62 58l6 4-10 10-62 12z"/>
    <path fill="#2b140c" d="M-4 84 58 72l10-10 2 6-12 12-62 10z"/>
    <path stroke="#1a0c08" stroke-width=".9" fill="none" d="M20 66V36M34 63V30M20 40l14-6M14 62l6-22 14 23"/>
    <path fill="#ffe2b8" d="M8 72h3v-2H8zm9-2h3v-2h-3zm9-2h3v-2h-3zm9-2h3v-2h-3z" opacity=".8"/>`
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