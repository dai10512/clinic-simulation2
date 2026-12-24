const paths = {
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.2c-1.3 1-2 1.2-2 2.8m0 3v.1',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 16v-5m0-3V7.9',
  chevron: 'm9 5 7 7-7 7',
  next: 'M4 12h16m-6-6 6 6-6 6',
  back: 'M20 12H4m6-6-6 6 6 6',
  undo: 'M8 4 3 9l5 5M3 9h12a6 6 0 1 1 0 12h-4',
  check: 'm4 12 5 5L20 6',
  close: 'M5 5l14 14M5 19 19 5',
  cup: 'M6 3h12v6a6 6 0 0 1-12 0zM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v5m-5 1h10',
  folder: 'M2 18V6q0-2 2-2h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2zM2 10h20',
  chat: 'M6 18l-3 3V6q0-3 3-3h12q3 0 3 3v9q0 3-3 3zM8 9h8m-8 4h5',
  exam: 'M6 3H3v6a5 5 0 0 0 10 0V3h-3M8 14v1a5.5 5.5 0 0 0 11 0v-3m2.5-2.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
  chart: 'M8 5H5v16h14V5h-3M9 3h6v4H9zM9 12h6m-6 4h4',
  retry: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  // たたむ：角へ縮める L 字の矢印。ひらく：角へ広げる L 字の矢印。
  fold: 'M20 4l-9 9M11 7v6h6',
  unfold: 'M11 13l9-9M14 4h6v6',
  grip: 'M9 6v.2M9 12v.2M9 18v.2M15 6v.2M15 12v.2M15 18v.2',
}

export function Icon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"
    stroke="currentColor" strokeWidth={name === 'grip' ? 3 : 1.9} strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>
}
