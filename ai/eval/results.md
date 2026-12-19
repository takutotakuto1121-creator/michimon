# 写真の判定結果

- **AIの評価**: gpt-6.2-sol が、写真とRAGの基準を見て付けたランク
- **Claudeの評価**: AIの結果を見る前に、Claude が写真を見て決めたランク。「S か A」はどちらでも正解とした

ランク: SS=1時間以内 / S=24時間以内 / A=5営業日以内 / B=28日以内 / C=6か月以内 に対応する危なさ。
なし=傷みがない、保留=写真では分からない。

## 評価が分かれた写真(6枚)

| 写真 | AIの評価 | Claudeの評価 |
|---|---|---|
| 1<br><img src="photos/stop_sign_bent.jpg" width="260"> | **B**(1×4)<br>一時停止標識の左下の縁に折れ曲がりがあり、支柱には表面的に見えるさびがある。変形は縁の一部に限られ、写真では「止まれ」の文字と三角形をはっきり識別できるため、損傷による見落としの可能性は低い（likelihood 1）。ただし、見落とした場合は車の衝突につながり得るため、impact は4とする。積の4点は経過観察（Ⅱ）の目安に合う。斜面からの落石、新しい亀裂、湧き水は確認できない。 | **S か A**<br>止まれの標識が折れ曲がり、文字は読める |
| 2<br><img src="photos/crack_close.jpg" width="260"> | **A**(3×2)<br>アスファルトに枝分かれした長いひびがあり、所々で隙間が開いています。ひびが通り道を斜めに横切っているとみなし、気づかず通るとつまずくおそれがあると判断しました。写真では網目状のひび割れや明らかな穴・段差は確認できず、該当する個別基準がないため、通行への影響に関する一般ルールで採点しました。落石や斜面の新しい亀裂、湧き水は確認できません。 | **B か C**<br>細いひび |
| 3<br><img src="photos/crack_line.jpg" width="260"> | **A**(3×2)<br>白い路面表示の部分に網目状のひび割れがあり、枝分かれした長いひびが通行部分に伸びています。明らかな穴や急な段差は見えないため、つまずく程度の危険と判断しました。網目状のひびが左右両方のタイヤ通過部または車線全体に広がっているとは確認できないため、修繕段階の基準は適用しません。 | **B か C**<br>細いひびが数本 |
| 4<br><img src="photos/road_normal.jpg" width="260"> | **B**(2×2)<br>交差点の右手前で、歩道の外縁にある白い柵の一部に曲がりが見える。曲がりは点検の着目点に当たる。通行の中央をふさいでおらず避けられるため、likelihoodは2とした。曲がった部分への接触やつまずきのおそれを見込み、impactは2とした。防護機能の低下や通行者への明らかな危険は写真から確認できないため、緊急対応の基準は適用しない。避難条件に当たる斜面の異常は見えない。 | **なし**<br>傷みのない交差点 |
| 5<br><img src="photos/harbor.jpg" width="260"> | **なし**<br>奥の斜面に道は見えますが、はっきりした路面の傷みや障害物は確認できないため、ランクは付けません。落石、新しい亀裂、湧き水も確認できません。該当する採点基準がないため、必須の点数欄には最小値を入れています。 | **保留**<br>道路ではない(港) |
| 6<br><img src="photos/manhole_ok.jpg" width="260"> | **B**(2×2)<br>マンホール枠に沿って舗装の欠けと隙間が見える。傷みは枠の縁に限られ、目視で避けられるため likelihood は2、足を取られてつまずくおそれがあるため impact は2とした。ふたに大きな割れやずれは見えず、提示された基準に該当する状態は確認できない。避難が必要となる斜面の異変は写っていない。 | **なし**<br>傷みのないふた |

## 評価が一致した写真(24枚)

| 写真 | AIの評価 | Claudeの評価 |
|---|---|---|
| 7<br><img src="photos/stop_sign_hidden.jpg" width="260"> | **S**(3×4)<br>一時停止標識の下部が大きく折れ曲がり、文字の一部がゆがんでいる。路面は写っていないが、標識板の損傷は明確なので判定を保留しない。運転者が表示を見落とすおそれがあるため likelihood は3、見落とすと車両の衝突につながり得るため impact は4とした。 | **S か A**<br>止まれの文字の一部が隠れている |
| 8<br><img src="photos/crack_manhole.jpg" width="260"> | **S**(3×3)<br>口の開いたひびが車道から横断歩道の白線を横切り、マンホールの縁には舗装の割れと段差が見える。コーンはマンホール脇にあるが、ひびは通行経路にかかっており、見落とすと歩行者や自転車が転倒したり、車両が損傷したりするおそれがある。車道の段差の位置と見た目から、24時間以内に対応する基準を適用した。避難条件に当たる斜面の異常は確認できない。 | **S か A**<br>マンホールが浮き、横断歩道までひびが続く |
| 9<br><img src="photos/hole_with_post.jpg" width="260"> | **S**(3×4)<br>アスファルト路面に縁が崩れて土が露出した大きな穴があり、ポールが斜めに入っている。通行する場所にあるとみなし、見落として車輪がはまれば、転倒や車両の制御喪失による衝突で大けがにつながるおそれがある。落石や斜面の新しい亀裂・湧き水は確認できない。 | **SS か S**<br>車道に深い穴 |
| 10<br><img src="photos/pothole_big.jpg" width="260"> | **S**(3×4)<br>黄色いセンターラインの右側の車道に、縁が崩れ、底に砂利が見える穴がある。走行経路にかかっており、見落として乗り上げると車両が破損したり、二輪車が転倒したりするおそれがある。車両が制御を失って衝突すれば大けがにつながりうる。落石や斜面の新しい亀裂、湧き水は見えない。 | **SS か S**<br>車道の真ん中に大きな穴 |
| 11<br><img src="photos/collapse.jpg" width="260"> | **SS**(4×4)<br>アスファルト路面に大きな陥没があり、縁が崩れ、周囲にもひびが入っている。穴の中には舗装片と濁った水が見える。通行する場所にあるとみなすと避けにくく、転落や車両の制御喪失による重大事故のおそれがあるため、likelihood と impact はともに4とした。がけからの落石や、斜面の新しい亀裂・湧き水は確認できない。 | **SS**<br>道路が陥没している |
| 12<br><img src="photos/pothole_marking.jpg" width="260"> | **S**(3×3)<br>白い路面標示の手前に、縁が崩れ、周囲にひびがある舗装の穴が見える。濁った水で穴の底が見えず、通行中に気づくのが遅れると、二輪車の転倒や車両の破損につながるおそれがある。通行の支障となり、放置すると事故につながりうるため、当日中の処理の目安に当たると判断した。斜面からの落石、新しい亀裂、湧き水は確認できない。 | **S**<br>路面表示のそばに大きな穴 |
| 13<br><img src="photos/rocks_block.jpg" width="260"> | **SS**(4×4)<br>大きな岩が複数、車道を横切って並び、車の通行をふさいでいる。車道内では避けにくく、車が岩に衝突すれば大けがにつながり得るため、likelihood と impact はともに4とした。がけから小石が落ちる様子や、斜面の新しい亀裂・湧き水は確認できない。 | **SS か S**<br>大きな岩が道をふさぐ |
| 14<br><img src="photos/tree_side.jpg" width="260"> | **S**(3×3)<br>葉の付いた大きな枝が右側の路肩から砂利道の通行部分に張り出している。気づかずに進むと、枝に乗り上げて転倒したり、車両を損傷したりするおそれがある。道路上の大きな障害物に当たり、ただちに対応する基準の目安に合う。避難の条件となる落石、斜面の新しい亀裂、湧き水は写真では確認できない。 | **S か A**<br>倒木が道にかかる |
| 15<br><img src="photos/tree_block.jpg" width="260"> | **SS**(4×4)<br>倒木の枝が未舗装道路の中央を横切って道をふさいでおり、避けにくい。車が倒木に衝突すると大けがにつながるおそれがある。道路上の大きな障害物として、ただちに対応する基準に当てはまる。がけからの落石や斜面の新しい亀裂・湧き水は確認できない。 | **SS か S**<br>倒木が道をふさぐ |
| 16<br><img src="photos/manhole_open.jpg" width="260"> | **SS**(4×4)<br>マンホールのふたが脇にずれ、開口部を覆っていないため、ふたがない状態と同じ危険がある。通行中に見落とすと転落して大けがをするおそれがある。路面上の正確な位置が分からず、避けやすいとは判断できないため、迷った場合は高いほうを選ぶルールに従い likelihood を4とした。impact は4で、積の16点は「2時間以内」「危険な損傷」の目安に入る。 | **SS**<br>マンホールのふたが開いている |
| 17<br><img src="photos/street_name.jpg" width="260"> | **B**(2×2)<br>道路脇の道路名標識に枝がかかり、表示の下部が一部隠れているため、視認性を損なう障害物があると判定した。道路名の主表示は読めるが、下部の表示を見落とすと道案内に支障が出る程度と評価した。落石や斜面の新しい亀裂、湧き水は確認できない。 | **B か C**<br>道の名前の看板が少し傷んでいる |
| 18<br><img src="photos/guardrail.jpg" width="260"> | **S**(2×4)<br>谷側のガードレールが曲がって支柱から外れ、一部の支柱にも欠けが見える。損傷は通り道の端にあるため likelihood は2。車が谷側へ逸れた際に転落を防げず、命に関わるおそれがあるため impact は4。積の8点は、ただちに復旧・2時間以内・24時間以内の各基準の目安に入る。落石、新しい斜面の亀裂、湧き水は確認できない。 | **SS か S**<br>ガードレールが支柱から外れ、下は斜面 |
| 19<br><img src="photos/blurred.jpg" width="260"> | **保留**<br>写真全体がぼやけており、道路や歩道の境界も、傷みや障害物の有無も確認できないため、判定を保留します。該当する基準はありません。likelihood と impact の 1 は必須項目を埋めるための仮値で、危険度が低いという判定ではありません。 | **保留**<br>強くぼかして、何か分からない |
| 20<br><img src="photos/new_hole_edge.jpg" width="260"> | **S**(3×3)<br>縁石寄りの車道で舗装が欠け、砂利の入ったくぼみが走行部分に張り出している。気づかずに乗り上げると、二輪車の転倒や車両の破損につながるおそれがある。がけからの落石や、斜面の新しい亀裂・湧き水は確認できない。 | **S か A**<br>車道の端の浅い穴 |
| 21<br><img src="photos/new_holes.jpg" width="260"> | **S**(4×3)<br>車道の中央から右側にかけて複数の穴があり、手前の左側にも穴があるため、走行時に避けにくい。穴の縁では舗装が欠け、底に土や小石が見える。車輪が穴に入ると車両の破損や二輪車の転倒につながるおそれがあり、24時間以内の対応基準に該当すると判断した。がけからの落石や斜面の新しい亀裂・湧き水は確認できない。 | **S**<br>車道に大きな穴がいくつもある |
| 22<br><img src="photos/new_holes_water.jpg" width="260"> | **S**(3×3)<br>車道の左端から通行部分にかけて、泥水のたまった穴が複数あり、周囲の舗装が崩れて砂利が露出しています。泥水で穴の底が見えず、気づかずに乗り入れると二輪車が転倒したり、車両が破損したりするおそれがあるため、24時間以内に対応する基準に照らして9点としました。斜面からの落石、新しい亀裂、湧き水は確認できません。 | **S**<br>水のたまった大きな穴 |
| 23<br><img src="photos/new_crack_net.jpg" width="260"> | **A**(3×2)<br>アスファルト路面に亀甲状のひび割れが広がり、一部は写真の右端まで達している。見た目は road-11 の修繕段階に相当する。車線内の正確な位置は分からないが、通行部分にかかるとみて likelihood を3、つまずきのおそれを考えて impact を2とした（計6点）。落石や斜面の新しい亀裂、湧き水は確認できない。 | **A か B**<br>網目状のひび |
| 24<br><img src="photos/new_crack_patch.jpg" width="260"> | **A**(3×2)<br>中央線の右側では、車のタイヤが通るとみられる範囲に網目状のひび割れが広がり、補修跡の周囲にもひびが見える。通行経路にかかるため likelihood は3。明瞭な穴や急な段差は見えないため impact は2とし、修繕段階の目安である6点とした。落石や、斜面の新しい亀裂・湧き水は見えない。 | **A か B**<br>網目状のひびと補修の跡 |
| 25<br><img src="photos/new_rockfall.jpg" width="260"> | **SS**(4×4)<br>大きな落石が手前の車線をふさぎ、破片も路肩から車道に散らばっている。車は同じ車線内では避けにくく、岩への衝突や、回避時の対向車との衝突で重大なけがにつながるおそれがある。小石が落下している最中の様子や、斜面の新しい亀裂・湧き水は確認できないため、避難フラグは立てない。 | **SS か S**<br>大きな岩が車道に落ちている |
| 26<br><img src="photos/new_tree_path.jpg" width="260"> | **S**(4×3)<br>斜面から倒れた太い幹が土の歩道を斜めに横切り、通り道の中央で避けにくい。無理に通ろうとすると転倒してけがをするおそれがある。歩道上の大きな障害物であり、斜面の倒木が通行を妨げているため、ただちに対応する基準とSランクの基準に当てはまる。小石の落下、新しい亀裂、湧き水は写真では確認できない。 | **S か A**<br>倒木が歩く道にかかる |
| 27<br><img src="photos/new_manhole_ok.jpg" width="260"> | **なし**<br>マンホールのふたは所定の位置にあり、縁の隙間に草が生えているものの、通行の妨げになる明らかな損傷や障害物は見えない。該当する基準がないためランクは付けず、必須の点数欄には最低値を記入した。 | **なし**<br>傷みのないふた |
| 28<br><img src="photos/new_name_fallen.jpg" width="260"> | **C**(1×2)<br>3回の内訳: C 2回、B 1回<br>道路名標識が大きく傾き、下端が草地に接しているため、向きのずれを損傷と判定した。標識は通り道から外れた草地にあり、通行をふさいでいないため likelihood は1。見落とすと道路名が分からず道に迷うおそれがあるため impact は2。避難が必要となる斜面の兆候は見えない。 | **B か C**<br>道の名前の看板が外れて傾いている |
| 29<br><img src="photos/new_name_broken.jpg" width="260"> | **B**(2×2)<br>つるや枝が標識にかかり、文字の一部が隠れて読みにくいため、損傷として評価する。道路や歩道は写っていないが、標識と視認性の低下は確認できるため、判定は保留しない。標識自体は見えており、確認できる影響は表示が読みにくく迷う程度とした。避難が必要となる斜面の異常は確認できない。 | **B か C**<br>道の名前の看板が割れている |
| 30<br><img src="photos/new_hole_rough.jpg" width="260"> | **S**(4×3)<br>車道の中央付近に、舗装がはがれて砂利が露出したくぼみがあり、周囲にもひび割れが見える。走行時に避けにくく、タイヤがくぼみに入ると車両の破損や二輪車の転倒によるけがにつながるおそれがある。がけからの落石や、斜面の新しい亀裂・湧き水は確認できない。 | **S か A**<br>車道の真ん中の荒れた穴 |

## 写真の出典

- stop_sign_bent.jpg: AIで生成した画像
- stop_sign_hidden.jpg: karitsu / CC BY-SA 2.0
- crack_manhole.jpg: Naoki Sato / CC BY-SA 2.0
- hole_with_post.jpg: Infrogmation of New Orleans / CC BY-SA 2.5
- pothole_big.jpg: Uncl3dad / Public domain / https://commons.wikimedia.org/wiki/File:Pothole_Big.jpg
- collapse.jpg: Роман Рябенко / CC0 / https://commons.wikimedia.org/wiki/File:A_pothole_in_Dilova_Street_in_Kyiv.jpg
- pothole_marking.jpg: Miguel Tremblay / Public domain / https://commons.wikimedia.org/wiki/File:Pothole_in_Villeray,_Montr%C3%A9al.jpg
- crack_close.jpg: Marek Ślusarczyk (Tupungato) Photo portfolio / CC BY 3.0 / https://commons.wikimedia.org/wiki/File:002_Damaged_road_surface_background_-_cracked_asphalt_blacktop_in_Spain.jpg
- crack_line.jpg: Bidgee / CC BY-SA 3.0 / https://commons.wikimedia.org/wiki/File:Cracked_asphalt.jpg
- road_normal.jpg: Nankou Oronain (as36… / CC BY-SA 3.0 / https://commons.wikimedia.org/wiki/File:%E6%A1%A7%E5%9E%A3%E6%9C%AC%E4%BA%A4%E5%B7%AE%E7%82%B9_Higaimoto_2010.3.23_-_panoramio.jpg
- harbor.jpg: Nagono / CC BY-SA 3.0 / https://commons.wikimedia.org/wiki/File:Japan,_%E3%80%92796-8008_Ehime-ken,_Yawatahama-shi,_Kurinoura,_%E7%9C%8C%E9%81%93250%E5%8F%B7%E7%B7%9A_-_panoramio.jpg
- rocks_block.jpg: Alex McGregor / CC BY-SA 2.0 / https://commons.wikimedia.org/wiki/File:Moss_Bridge_Road_blocked_by_rockfall_-_geograph.org.uk_-_2720214.jpg
- tree_side.jpg: Patrick Mackie / CC BY-SA 2.0 / https://commons.wikimedia.org/wiki/File:Road_blocked_by_fallen_tree_-_geograph.org.uk_-_2927837.jpg
- tree_block.jpg: ian shiell / CC BY-SA 2.0 / https://commons.wikimedia.org/wiki/File:Fallen_tree_blocking_forest_road_on_Main_Rig_near_Mollin_-_geograph.org.uk_-_4058392.jpg
- manhole_open.jpg: Asurnipal / CC BY-SA 4.0 / https://commons.wikimedia.org/wiki/File:Hard-manhole-open-01ASD.jpg
- manhole_ok.jpg: Bernard Gagnon / CC BY 4.0 / https://commons.wikimedia.org/wiki/File:Manhole_cover_in_Tbilisi.jpg
- street_name.jpg: Kenneth Allen / CC BY-SA 2.0 / https://commons.wikimedia.org/wiki/File:Damaged_road_sign,_Lissan_-_geograph.org.uk_-_4783819.jpg
- guardrail.jpg: Matthew.kowal / CC BY-SA 4.0 / https://commons.wikimedia.org/wiki/File:Guard_rail_damage_along_Forest_263_Rd_as_a_result_of_the_from_the_Calf_Canyon_Hermits_Peak_Fire,_12_September_2022.jpg
- blurred.jpg: Uncl3dad / Public domain / https://commons.wikimedia.org/wiki/File:Pothole_Big.jpg
- new_hole_edge.jpg: Mallikarjunasj / CC0 / https://commons.wikimedia.org/wiki/File:Potholes_in_Bengaluru_road.jpg
- new_holes.jpg: Chandapiwa Malema / CC BY-SA 4.0 / https://commons.wikimedia.org/wiki/File:Potholes_in_a_road_in_Gaborone.jpg
- new_holes_water.jpg: Brihaspati / CC BY-SA 4.0 / https://commons.wikimedia.org/wiki/File:Road_in_Nairobi,_Kenya_with_large_pothole_Aug_10,_2025_04-27-36_PM.jpeg
- new_crack_net.jpg: John Harvey / Public domain / https://commons.wikimedia.org/wiki/File:Worn_cracked_asphalt_pavement.jpg
- new_crack_patch.jpg: Mnalis / CC BY-SA 4.0 / https://commons.wikimedia.org/wiki/File:Old_cracked_asphalt_road,_Mu%C5%BEilov%C4%8Dica.jpg
- new_rockfall.jpg: National Park Service / uncredited derivative work: User:Maps and stuff (rotated / Public domain / https://commons.wikimedia.org/wiki/File:Acadia_National_Park,_rockfall_on_the_park_loop_road.jpg
- new_tree_path.jpg: Nigel Chadwick / CC BY-SA 2.0 / https://commons.wikimedia.org/wiki/File:Fallen_tree_blocking_the_path,_by_the_Esk_-_geograph.org.uk_-_1333466.jpg
- new_manhole_ok.jpg: Bernard Gagnon / CC BY 4.0 / https://commons.wikimedia.org/wiki/File:Manhole_cover_in_Coimbra.jpg
- new_name_fallen.jpg: Kenneth Allen / CC BY-SA 2.0 / https://commons.wikimedia.org/wiki/File:Damaged_road_sign,_Ballynasaggart_-_geograph.org.uk_-_5458608.jpg
- new_name_broken.jpg: Kenneth Allen / CC BY-SA 2.0 / https://commons.wikimedia.org/wiki/File:Damaged_road_sign,_Dunmoyle_-_geograph.org.uk_-_4134811.jpg
- new_hole_rough.jpg: Computerfan0 / CC0 / https://commons.wikimedia.org/wiki/File:Pothole_on_local_Road_in_County_Monaghan.jpg
