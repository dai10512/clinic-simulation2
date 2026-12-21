import type { CaseProps } from './game'

export function Portrait({ data: { patient } }: CaseProps) {
  const older = patient.age >= 60
  const woman = patient.sex === '女性'
  const hair = older ? '#97a29f' : woman ? '#644137' : '#283e48'
  const shirt = older ? '#5086a8' : woman ? '#cc7762' : '#508d80'
  return <svg className="portrait" viewBox="0 0 120 120" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
    <circle cx="60" cy="60" r="60" fill={older ? '#dfedf7' : woman ? '#fbe9de' : '#ddf0e6'}/>
    {woman && <path fill={hair} d="M31 45Q29 11 60 12Q92 11 90 49Q88 72 96 77Q78 93 26 78Q32 72 31 45"/>}
    <path fill={shirt} d="M8 130Q12 90 49 85h22Q108 90 112 130"/>
    <path fill="#fffaf0" d="M42 88Q60 77 78 88l-12 36H54z"/>
    <path fill="#f4b98f" d="M49 72h22v16q-11 15-22 0z"/>
    <path fill="#e79f79" d="M49 72h22v7q-9 9-22 5z"/>
    <g fill="#ffd1aa">
      <ellipse cx="35" cy="56" rx="6" ry="8"/><ellipse cx="85" cy="56" rx="6" ry="8"/>
      <path d="M35 44Q34 17 60 17Q86 17 85 44L83 63Q80 79 60 82Q40 79 37 63Z"/>
    </g>
    <path fill={hair} d={woman
      ? 'M33 51Q24 13 59 12Q92 10 87 52Q79 45 68 28Q61 41 38 44L36 54Z'
      : older ? 'M35 57Q29 39 35 30Q37 17 49 18Q64 8 77 21Q94 27 85 55L80 41Q80 26 59 30Q39 26 40 43Z'
        : 'M35 54Q30 44 31 33L27 34Q29 22 45 19L40 16Q62 5 76 17Q96 21 86 53L81 45L75 31Q63 41 46 39L51 34L39 40Z'}/>
    <path fill="none" stroke={hair} strokeWidth="2.5" strokeLinecap="round" d="M43 46q5-3 10-1m14 0q5-2 10 1"/>
    <g fill="#433634"><ellipse cx="49" cy="54" rx="2" ry="2.7"/><ellipse cx="71" cy="54" rx="2" ry="2.7"/></g>
    <path stroke="#d5896e" strokeLinecap="round" fill="none" strokeWidth="1.7" d="M60 56l-1 5 2 1"/>
    <path stroke="#8e5044" strokeLinecap="round" fill="none" strokeWidth="2" d="M54 68q6 5 12 0"/>
    {older && <g fill="none" stroke="#435663" strokeWidth="2">
      <rect x="39" y="49" width="18" height="12" rx="5"/><rect x="63" y="49" width="18" height="12" rx="5"/>
      <path d="M57 53h6M39 52l-5-1m47 1 5-1"/>
    </g>}
    {woman ? <g fill="#fff7da"><circle cx="34" cy="64" r="3"/><circle cx="86" cy="64" r="3"/></g> :
      <path fill="#fff" opacity=".26" d="M48 82l-13 8 11 7-5 5 15 18zm24 0 13 8-11 7 5 5-15 18z"/>}
  </svg>
}
