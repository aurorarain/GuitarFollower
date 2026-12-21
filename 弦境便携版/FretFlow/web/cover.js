// Original miniature studies for the library, kept scalable for HiDPI.
const colors=[
  ['#132538','#c6794e','#ffcb70','#fae9cb','#493239','#202433','#151e26'],
  ['#122032','#38656a','#89c4ae','#fee1a2','#214149','#122b32','#142431'],
  ['#752f37','#e48253','#f9d497','#fcf6d6','#813c43','#523040','#211e2d'],
  ['#122139','#40576a','#cf8869','#ffdc96','#314054','#182636','#0d1728'],
  ['#28242d','#c37550','#fdc47a','#ffe4ae','#5c3231','#2a2328','#131820']
]
function painting(k){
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