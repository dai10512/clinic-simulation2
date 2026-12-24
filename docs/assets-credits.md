# 3D 素材のクレジットと組み込み計画

今の画面は、下の素材を使っていない（2026-12-24）。人物と家具は `scripts/blender/` のスクリプトで自作したもので、外の素材を含まない。

| 自作したもの | 作るスクリプト |
|---|---|
| `src/presentation/scene/people/figures.glb`（人物） | `people.py` |
| `src/presentation/scene/furniture.glb`（家具・備品 31 種類） | `furniture.py`・`parts.py`・`fixtures.py` |

下の素材は `public/models/` に残っている。「追加したファイル」から先は、使うことを考えていたころの計画で、今のコードとは違う。

すべて CC0（著作権表示は不要。ただし出典は記録しておく）。public/models の合計は約 5.1MB。

## 素材一覧

| 種類 | 配置 | 元の素材 | ライセンス | 入手元（実際に取った場所） | 大きさ |
|---|---|---|---|---|---|
| 医師 | people/doctor.glb | Quaternius Ultimate Animated Character Pack「Doctor_Male_Old」 | CC0 | https://github.com/dancerphil/games （shared/models/characters, commit 7d5790f）。元: https://quaternius.com/packs/ultimatedanimatedcharacter.html | 1.16MB |
| 患者（男） | people/patient_m.glb | 同「OldClassy_Male」 | CC0 | 同上 | 1.19MB |
| 患者（女） | people/patient_f.glb | 同「OldClassy_Female」 | CC0 | 同上 | 1.28MB |
| 看護師 | people/nurse.glb | 同「Doctor_Female_Young」 | CC0 | 同上 | 1.34MB |
| 家具・小物 13点 | props/*.glb | Kenney Furniture Kit 2.0（desk, chairDesk, monitor, keyboard, bench, bookcaseClosed, sink, toilet, pottedPlant, plantSmall1, bedSingle, loungeSofa） | CC0 | https://github.com/RetroDECK/RetroQUEST （assets/kenney_furniture-kit）。元: https://kenney.nl/assets/furniture-kit | 各 3〜40KB |
| 木 | props/tree.glb | Kenney Nature Kit（tree_default） | CC0 | https://github.com/DanWBR/dwsim11 （ui/DWSIM.Viewer3D/assets/models/kenney/nature）。元: https://kenney.nl/assets/nature-kit | 数 KB |
| 車 | props/car.glb と props/Textures/colormap.png | Kenney Car Kit 3.1（sedan） | CC0 | https://github.com/leaukojo/carlito （src/vehicles/kenney/models） | 172KB + 12KB |

- 人物は全員が同じ 23 ボーンの骨格を共有し、クリップも共通: Idle / Walk / SitDown / StandUp ほか。
- 患者の山高帽は、見せないようにしてある（Human.tsx の HIDDEN）。
- 取得元は第三者の GitHub ミラー。公式配布は容量・認証の都合で直接取れなかった。公式の配布物と同一かは未照合。
- 他の素材（Casual_Female など）は使っていないので、public には入れていない。

## 追加したファイル

- src/presentation/scene/visualStyle.ts: 見た目の切り替え（zustand。'assets' / 'primitive'。既定 'primitive'。localStorage に保存）
- src/presentation/scene/models/Human.tsx: 人物（役・アニメ・速度・色・ボーン取得）
- src/presentation/scene/models/Prop.tsx: 小物（目標寸法に自動で合わせる）
- src/presentation/scene/models/AssetShowcase.tsx: 開発用の見本。`/?showcase=1`（DEV のみ。本番ビルドには入らない）。`&cam=x,y,z,tx,ty,tz` で撮影位置を指定できる
- src/main.tsx: 見本へ分岐する数行だけ変更

## 組み込み計画

### 切り替えの形

`useVisualStyle` を見て、素材版か手作り版かを選ぶ薄いラッパーを作る（例: `PatientView` = `style === 'assets' ? <PatientAsset/> : <Patient/>`）。既存の Patient / Nurse / Doctor / 家具には手を入れない。

UI のスイッチは、Sidebar の「全体を見る」ボタンの隣に「見た目：素材／手作り」を小さく置く。

### 人物（Patient / Nurse / Doctor → Human）

- 歩く経路の状態機械は今のまま使う。外側の group で位置と向き（yaw）を動かし、中の Human には `anim` だけ渡す（止まっている間は idle、歩く間は walk）。
- 向きは glTF の +z が正面。今の Patient の向きの定義と合わなければ、Human の外側で yaw を補正する。
- 座る: `anim="sit"` を渡す（SitDown を最後のコマで止める）。立つときは `standUp`。座り用のループは素材にないので、座っている間は最後のコマを保持する。
- 座面の高さ: 骨盤の高さが椅子の座面に合うよう、座っている間だけ y を下げる。値は実際の椅子に合わせて調整する。
- 診察の動き（振戦・腕の曲げ伸ばし・膝蓋腱反射・すり足）:
  - 振戦: `HumanHandle.leftHand / rightHand`（Fist ボーン）の回転に、小さな揺れを足す。
  - 腕の曲げ伸ばし: UpperArm / LowerArm ボーンの回転を足す。
  - 膝の反射: `leftKnee / rightKnee`（LowerLeg ボーン）を回す。
  - すり足: `speed`（timeScale）を下げ、Torso ボーンを少し前に傾ける。
  - いずれもアニメの更新のあとに適用する（useFrame の優先度を高くして、mixer の後に回す）。mixer が毎フレームボーンを上書きするので、順序を間違えると効かない。
- 一人称で座っているときの体: 頭（Head ボーン）のスケールを 0 にして視点を邪魔しないようにし、膝と手は `HumanHandle` のボーン位置を見て表示する。腕・脚は SitDown の姿勢をそのまま使えるか、実機で確認する。

### 家具（→ Prop）

`<Prop name="desk" size={{ w: 1.4 }} />` のように、今の箱のサイズ（メートル）を渡すだけで合わせる。箱の縦横比を厳密に合わせたいものは `stretch` を付ける。原点は底の中央（`origin="center"` で箱の中心）。向きは素材のまま +z が正面なので、今の配置に合わせて rotation で直す。

### リスク

- 座りのループがない。SitDown の最後のコマを保持するだけなので、呼吸などの微動はない。
- 座ったときの高さ・位置が、手作り版と違う。椅子・机との合わせが要る。
- ボーンの回転の上書きは、mixer のあとに適用しないと効かない。
- 手は握りこぶしのメッシュだけで、指はない。
- 色の塗り替えは材質名に頼っている（素材の肌は黒く出るので、肌色を明示して塗っている）。
- 素材は低ポリで、手作りの見た目とは雰囲気が違う。顔の目は白い点だけ。
- 取得元が第三者のミラー（LFS）で、将来 URL が消える可能性がある。ファイルは public にコピー済み。
- 素材の車・木のテクスチャは、`props/Textures/colormap.png` が要る（車のみ。消すと真っ白になる）。
- バンドルへの影響: 素材は public の静的ファイルで、JS のバンドルは増えない（見本は DEV のみ）。
