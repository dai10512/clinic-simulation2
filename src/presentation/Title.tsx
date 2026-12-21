import { useGame } from '../application/gameStore'
import { Portrait } from './Portrait'
import { ClinicArt } from './ClinicArt'
import { Steps } from './Steps'
import { Icon } from './Icon'

export function Title({ next }: { next: string }) {
  const { cases, bestScores, startCase } = useGame()
  return <>
    <section className="hero">
      <div className="wrap">
        <ClinicArt />
        <div className="intro">
          <h1 tabIndex={-1}>クリニック診察<span>シミュレーション</span></h1>
          <p>あなたは脳神経内科クリニック（架空）の医師です。<wbr/>症例を選んでください。</p>
          <Steps current={-1} />
        </div>
      </div>
    </section>
    <section className="wrap selection">
      <h2><Icon name="folder" size={24}/>{next}<small>全 {cases.length} 件</small></h2>
      <div className="cases">
        {cases.map((data, i) => {
          const best = bestScores[data.id]
          const { patient } = data
          return <button key={data.id} className="case panel" onClick={() => startCase(data)}>
            <span className="case-meta">
              <span className="case-id">症例 {i + 1}</span>
              {data.reviewedBy === null && <span>医師の監修前</span>}
            </span>
            <Portrait data={data} />
            <span className="case-text">
              <strong>{data.title}</strong>
              <span>{patient.age}歳 {patient.sex}・主訴「{patient.chiefComplaint}」</span>
            </span>
            <span className="case-bottom">
              <span className={best ? 'best' : ''}><Icon name="cup" size={17}/>
                {best ? `最高 ${best.score}/${best.max} 点` : '未挑戦'}</span>
              <b>受付へ <Icon name="next" size={18}/></b>
            </span>
          </button>
        })}
      </div>
    </section>
  </>
}
