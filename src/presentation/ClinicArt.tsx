function Tree({ x, y, scale = 1, shade = false }: { x: number; y: number; scale?: number; shade?: boolean }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <path fill={shade ? '#65a497' : '#91c3a0'} d="M-14-37Q-63-40-42-88Q-48-112-26-119Q-23-160 8-154Q33-152 31-120Q58-101 42-77Q55-46 20-40Z"/>
    <path fill={shade ? '#8ac3a1' : '#b6da9f'} d="M-42-88Q-48-112-26-119Q-23-160 8-154Q28-151 30-127Q4-132 7-104Q-9-108-18-83Q-30-93-42-76Z"/>
    <path fill="none" stroke="#537b72" strokeWidth="4" strokeLinecap="round" d="M0 0V-116M0-84l-21-23M0-66l25-29M-1-52l-20-16"/>
  </g>
}

function Windows({ width }: { width: number }) {
  return <g>
    <rect width={width} height="89" fill="url(#glass)" stroke="#fcffff" strokeWidth="5"/>
    <path d={`M4 85l${width * .42} -82h22L26 85zm35 0L${width * .42 + 39} 3h7L46 85z`} fill="#fff" opacity=".24"/>
    {[1, 2].map(i => <path key={i} d={`M${width * i / 3} 1v86`} stroke="#eef9f8" strokeWidth="4"/>)}
    <path d={`M0 21h${width}`} stroke="#f4ffff" strokeWidth="3"/>
  </g>
}

export function ClinicArt() {
  return <svg className="clinic-art" viewBox="0 0 730 292" aria-hidden="true">
    <defs>
      <linearGradient id="glass" x2="0" y2="1">
        <stop stopColor="#538c95"/><stop offset="1" stopColor="#acd8d3"/>
      </linearGradient>
      <linearGradient id="sky" x2="0" y2="1">
        <stop stopColor="#c7e9eb"/><stop offset="1" stopColor="#f7fbee"/>
      </linearGradient>
      <pattern id="wood" width="6" height="6" patternUnits="userSpaceOnUse">
        <rect width="6" height="6" fill="#e8ba88"/><path d="M0 0v6" stroke="#cc9864" strokeWidth="2"/>
      </pattern>
    </defs>
    <path fill="url(#sky)" d="M0 0h730v292H0z"/>
    <path fill="white" opacity=".8" d="M70 85q5-16 35-16 25-49 62-7 36-10 47 23zm432-31q7-20 31-14 20-38 50-6 30-8 40 20z"/>
    <path fill="#b2d9cf" d="M0 188Q80 90 185 149T394 147T730 113V270H0"/>
    <path fill="#d5e9da" d="M0 218h730v74H0z"/>
    <Tree x={106} y={245} scale={.78}/><Tree x={170} y={242} scale={1.08} shade/>
    <Tree x={650} y={224} scale={1.15} /><Tree x={705} y={230} scale={.82} shade/>
    <path fill="#adcfc6" d="m97 252 312-36 313 20-209 41-326-4z"/>
    <path fill="#f9f5e9" d="m273 249 104 5-45 38H147z"/>
    <path fill="#bad7d4" d="m430 43 175 47v144l-175 23z"/>
    <path fill="#fcfbf4" d="m198 96 232-53v214l-232-15z"/>
    <path fill="#dfebe6" d="m198 105 232-44v11l-232 42z"/>
    <path fill="#87b6af" d="m430 61 175 43v11L430 72z"/>
    <path fill="#f9fffd" d="m188 89 242-58 186 53v18L430 56l-242 48z"/>
    <path fill="#558984" d="m430 31 186 53v18L430 56z"/>
    <path fill="#27877e" d="M188 89l242-58v25l-242 48z"/>
    <path fill="#a5dacf" d="M188 89l242-58 186 53v4L430 37 188 93z"/>
    <g transform="matrix(1 .12 0 1 446 118)"><Windows width={136}/></g>
    <path fill="#ccdfd8" d="m439 212 156 1v17l-156 18z"/>
    <path fill="url(#wood)" d="m262 106 132-21v168l-132-7z"/>
    <path fill="#fffef8" d="m309 78 42-8v57l-42 5z"/>
    <path fill="#17877b" d="m323 82 13-2v13l12-2v13l-12 2v13l-13 2v-13l-11 2V97l11-2z"/>
    <path fill="#4b7474" d="M274 153l103-7v105l-103-5z"/>
    <g transform="translate(280 156)"><Windows width={91}/></g>
    <path stroke="#f7faf6" strokeWidth="3" d="M319 203v16m10-16v16"/>
    <path fill="#74958e" opacity=".38" d="m201 160 209-13v12l-209 21z"/>
    <path fill="#f8fffc" d="m179 147 223-21 28 12v13l-28-10-223 18z"/>
    <path fill="#88afa8" d="m402 126 28 12v13l-28-10z"/>
    <path fill="#4d7973" d="m179 159 223-18 28 10-228 17z"/>
    <path stroke="#c4d7ce" strokeWidth="10" d="M200 160v84m201-98v111"/>
    <path stroke="#fff" strokeWidth="6" d="M197 160v84m201-98v111"/>
    <path fill="#ecf4ed" stroke="#abc9c1" d="m218 241 186 12-20 10-184-14z"/>
    <path fill="#528e80" d="M36 243q11-27 33-14 11-20 32-13 28-26 47 9 30-6 39 20zm386 9q9-29 33-25 21-39 50-7 20-11 32 10 24-19 41-7 14-25 42 1l-4 11z"/>
    <Tree x={586} y={253} scale={1.02} shade/><Tree x={649} y={262} scale={.67}/>
    <Tree x={224} y={244} scale={.49}/>
    <path fill="#98c486" d="M45 254q9-26 37-14 20-20 40-4 28-4 33 19zm410 11q8-27 37-15 15-21 44-1 12-26 32-14 9-16 26 0 17-10 26 10 33-8 44 20z"/>
    <path fill="#67a693" d="M507 276q16-23 45-9 17-19 42-5 20-25 48-6 34-18 54 4 24-14 41 0v32H461z"/>
    <path stroke="#fff9cf" strokeWidth="5" strokeDasharray="1 13" strokeLinecap="round" d="M527 278l68-5m16-8 27-1m-550-18h34"/>
  </svg>
}
