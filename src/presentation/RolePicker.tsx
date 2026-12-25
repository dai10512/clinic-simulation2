import { useLayoutEffect, useRef } from 'react'
import { useGame } from '../application/gameStore'
import { DEV_BADGE } from '../application/notices'
import { roles, useRole } from '../application/role'
import { useShift, type Role } from '../application/shift'
import { Disclaimer } from './DockHead'
import { Icon } from './Icon'
import './shift.css'

const about: Record<Role, { icon: 'exam' | 'chat' | 'folder'; work: string; tasks: string }> = {
  医師: { icon: 'exam', work: '患者さんを診察し、カルテを書いて判断します。', tasks: '問診・診察・カルテ・判断' },
  看護師: { icon: 'chat', work: '診察の前に話を聞き、医師に伝え、患者さんを案内します。', tasks: '予診・申し送り・誘導・介助' },
  医療事務: { icon: 'folder', work: '受付で保険証を確かめ、患者さんを呼び、会計と予約をします。', tasks: '電話・受付・呼び出し・会計・予約' },
}

// 起動したときの最初の画面。役割を選ぶと、その役割の画面に移る。
export function RolePicker() {
  const { last, choose } = useRole()
  const doctorBest = useGame(game => Object.keys(game.bestScores).length)
  const best = useShift(s => s.best)
  const first = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => { if (matchMedia('(hover: hover)').matches) first.current?.focus({ preventScroll: true }) }, [])
  const record = (role: Role) => role === '医師'
    ? doctorBest ? `${doctorBest}人の患者さんを診察済み` : '未挑戦'
    : best[role] ? `最高 ${best[role].score}/${best[role].max} 点` : '未挑戦'
  return <main className="role-picker">
    <header className="masthead">
      <div className="brand"><img src="./favicon.svg" width="26" height="26" alt="" /><span>脳神経内科クリニック</span></div>
      <span className="dev-badge">{DEV_BADGE}</span>
    </header>
    <section className="role-body" aria-labelledby="role-title">
      <h1 id="role-title">今日の役割を選んでください</h1>
      <p>同じクリニックで、医師・看護師・医療事務の仕事を体験できます。</p>
      <div className="role-cards">
        {roles.map(role => <button key={role} ref={role === (last ?? '医師') ? first : undefined}
          className="role-card" data-last={role === last} onClick={() => choose(role)}>
          <span className="role-icon"><Icon name={about[role].icon} size={28} /></span>
          <strong>{role}</strong>
          <span>{about[role].work}</span>
          <small>{about[role].tasks}</small>
          <small className="role-record">{role === last && '前回の役割・'}{record(role)}</small>
        </button>)}
      </div>
    </section>
    <Disclaimer />
  </main>
}
