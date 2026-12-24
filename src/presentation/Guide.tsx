import { planKeys } from './game'

function Keys({ labels }: { labels: string[] }) {
  return <span className="keys">{labels.map(label => <kbd key={label}>{label}</kbd>)}</span>
}

export function Guide() {
  return <div className="modal-body guide">
    <section>
      <h3>患者さんを選ぶ</h3>
      <p>最初は診察室の医師席です。一覧から<span className="key-guide">クリックか <kbd>数字</kbd> キー</span><span className="touch-guide">タップ</span>で選ぶと、患者さんが診察室に来ます。</p>
      <p>「待合」では待っている患者さんを見て選べます。</p>
    </section>
    <section>
      <h3>見回す・歩く</h3>
      <p>ドラッグで見回します。</p>
      <div className="key-guide">
        <p><Keys labels={['W', 'A', 'S', 'D']}/> か矢印キーで歩きます。</p>
        <p><kbd>スペース</kbd> で立つ／座るを切り替えます。</p>
      </div>
      <div className="touch-guide">
        <p>左下のスティックで歩きます。</p>
        <p>3D の端のボタンは、見え方（肩ごし・目線・全体）と動作（席を立つ・ドア）に分かれています。</p>
      </div>
    </section>
    <section>
      <h3>椅子・ドア・モニターを使う</h3>
      <div className="key-guide">
        <p>中央の点を合わせ、色が変わったら <kbd>E</kbd> を押します。</p>
        <p>丸い印のクリックやタップでも使えます。</p>
      </div>
      <p className="touch-guide">丸い印をタップします。</p>
    </section>
    <section>
      <h3>全体の地図</h3>
      <p>「全体」ではドラッグで回します。</p>
      <p className="key-guide">右ドラッグで移動、ホイールで拡大します。</p>
      <p>タッチでは2本指で移動・拡大できます。</p>
    </section>
    <section>
      <h3>問診・診察</h3>
      <p>項目を選ぶと、返答や所見がメモに残ります。<span className="key-guide"><kbd>数字</kbd> キーでも選べます。</span></p>
      <p>必要のない質問・診察は1つ1点の減点です。</p>
    </section>
    <section>
      <h3>カルテ</h3>
      <div className="key-guide">
        <p>メモを S と O に振り分けます。問診・診察・カルテはいつでも行き来できます。</p>
        <p><kbd>Esc</kbd> でカルテを閉じます。</p>
      </div>
      <p className="touch-guide">メモの S・O をタップして振り分けます。</p>
    </section>
    <section>
      <h3>判断・答え合わせ</h3>
      <div className="key-guide">
        <p><kbd>数字</kbd> で A、<Keys labels={planKeys}/> で P を選びます。</p>
        <p><kbd>Enter</kbd> で答え合わせができます。</p>
      </div>
      <p className="touch-guide">A と P を1つずつ選び、答え合わせに進みます。</p>
    </section>
  </div>
}
