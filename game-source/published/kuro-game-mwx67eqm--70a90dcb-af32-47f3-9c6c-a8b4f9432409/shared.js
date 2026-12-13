// 単語データバンク
const WORD_BANK = {
 // ===== 初級：2〜5文字程度の短くてやさしい単語 =====
 beginner: [
  // --- ネタ（魚介） ---
  {kana:"すし",romaji:"sushi"},{kana:"まぐろ",romaji:"maguro"},{kana:"たまご",romaji:"tamago"},
  {kana:"さけ",romaji:"sake"},{kana:"えび",romaji:"ebi"},{kana:"いか",romaji:"ika"},
  {kana:"たい",romaji:"tai"},{kana:"ほたて",romaji:"hotate"},{kana:"あなご",romaji:"anago"},
  {kana:"うに",romaji:"uni"},{kana:"いくら",romaji:"ikura"},{kana:"かっぱまき",romaji:"kappamaki"},
  {kana:"ぶり",romaji:"buri"},{kana:"さば",romaji:"saba"},{kana:"あじ",romaji:"aji"},
  {kana:"たこ",romaji:"tako"},{kana:"かに",romaji:"kani"},{kana:"ひらめ",romaji:"hirame"},
  {kana:"かつお",romaji:"katsuo"},{kana:"はまち",romaji:"hamachi"},{kana:"いわし",romaji:"iwashi"},
  {kana:"あわび",romaji:"awabi"},{kana:"あさり",romaji:"asari"},{kana:"かんぱち",romaji:"kanpachi"},
  {kana:"さわら",romaji:"sawara"},{kana:"ふぐ",romaji:"fugu"},{kana:"さんま",romaji:"sanma"},
  {kana:"ほっけ",romaji:"hokke"},{kana:"たら",romaji:"tara"},{kana:"えんがわ",romaji:"engawa"},
  // --- 巻き物・形 ---
  {kana:"まき",romaji:"maki"},{kana:"てまき",romaji:"temaki"},{kana:"にぎり",romaji:"nigiri"},
  {kana:"いなり",romaji:"inari"},{kana:"おにぎり",romaji:"onigiri"},{kana:"ぐんかん",romaji:"gunkan"},
  // --- お店の言葉 ---
  {kana:"のり",romaji:"nori"},{kana:"ごはん",romaji:"gohan"},{kana:"わさび",romaji:"wasabi"},
  {kana:"がり",romaji:"gari"},{kana:"おちゃ",romaji:"ocha"},{kana:"あがり",romaji:"agari"},
  {kana:"さら",romaji:"sara"},{kana:"はし",romaji:"hashi"},{kana:"ゆのみ",romaji:"yunomi"},
  {kana:"おかわり",romaji:"okawari"},{kana:"おあいそ",romaji:"oaiso"},{kana:"かいてん",romaji:"kaiten"},
  {kana:"おまかせ",romaji:"omakase"},{kana:"おしぼり",romaji:"oshibori"},{kana:"まいど",romaji:"maido"},
  {kana:"いらっしゃい",romaji:"irasshai"},{kana:"おいしい",romaji:"oishii"},{kana:"うまい",romaji:"umai"},
  {kana:"ありがとう",romaji:"arigatou"},{kana:"ひとつ",romaji:"hitotsu"},{kana:"ふたつ",romaji:"futatsu"},
  // --- サイドメニュー ---
  {kana:"えだまめ",romaji:"edamame"},{kana:"ちくわ",romaji:"chikuwa"},{kana:"ねぎ",romaji:"negi"},
  {kana:"しそ",romaji:"shiso"},{kana:"そば",romaji:"soba"},{kana:"うどん",romaji:"udon"},
  {kana:"おでん",romaji:"oden"},{kana:"とうふ",romaji:"toufu"},{kana:"たまねぎ",romaji:"tamanegi"},
  {kana:"きゅうり",romaji:"kyuuri"},{kana:"しょうが",romaji:"shouga"},{kana:"みそしる",romaji:"misoshiru"}
 ],

 // ===== 中級：4〜7文字程度のネタ・メニュー =====
 intermediate: [
  // --- 定番ネタ ---
  {kana:"てんぷら",romaji:"tempura"},{kana:"しんこまき",romaji:"shinkomaki"},
  {kana:"ねぎとろ",romaji:"negitoro"},{kana:"あぶりさーもん",romaji:"aburisa-mon"},
  {kana:"こはだ",romaji:"kohada"},{kana:"しめさば",romaji:"shimesaba"},
  {kana:"かにみそ",romaji:"kanimiso"},{kana:"てっかまき",romaji:"tekkamaki"},
  {kana:"おおとろ",romaji:"ootoro"},{kana:"ちゅうとろ",romaji:"chuutoro"},
  {kana:"ぶりとろ",romaji:"buritoro"},{kana:"あかみ",romaji:"akami"},
  {kana:"はまちとろ",romaji:"hamachitoro"},{kana:"さーもん",romaji:"sa-mon"},
  {kana:"あぶりさけ",romaji:"aburisake"},{kana:"ひらまさ",romaji:"hiramasa"},
  {kana:"しまあじ",romaji:"shimaaji"},{kana:"きんめだい",romaji:"kinmedai"},
  {kana:"のどぐろ",romaji:"nodoguro"},{kana:"ししゃも",romaji:"shishamo"},
  // --- 魚卵 ---
  {kana:"たらこ",romaji:"tarako"},{kana:"めんたいこ",romaji:"mentaiko"},
  {kana:"すじこ",romaji:"sujiko"},{kana:"かずのこ",romaji:"kazunoko"},
  {kana:"とびこ",romaji:"tobiko"},{kana:"いくらぐんかん",romaji:"ikuragunkan"},
  {kana:"うにぐんかん",romaji:"unigunkan"},
  // --- 貝・甲殻類 ---
  {kana:"ほっきがい",romaji:"hokkigai"},{kana:"つぶがい",romaji:"tsubugai"},
  {kana:"あかがい",romaji:"akagai"},{kana:"とりがい",romaji:"torigai"},
  {kana:"みるがい",romaji:"mirugai"},{kana:"あおやぎ",romaji:"aoyagi"},
  {kana:"ばいがい",romaji:"baigai"},{kana:"しゃこ",romaji:"shako"},
  {kana:"はまぐり",romaji:"hamaguri"},{kana:"しじみ",romaji:"shijimi"},
  {kana:"あまえび",romaji:"amaebi"},{kana:"ぼたんえび",romaji:"botannebi"},
  {kana:"くるまえび",romaji:"kurumaebi"},{kana:"さくらえび",romaji:"sakuraebi"},
  {kana:"たらばがに",romaji:"tarabagani"},{kana:"ずわいがに",romaji:"zuwaigani"},
  {kana:"かにかま",romaji:"kanikama"},
  // --- いか・たこ ---
  {kana:"いかそうめん",romaji:"ikasoumen"},{kana:"げそ",romaji:"geso"},
  {kana:"やりいか",romaji:"yariika"},{kana:"すみいか",romaji:"sumiika"},
  {kana:"あおりいか",romaji:"aoriika"},{kana:"たこわさ",romaji:"takowasa"},
  // --- 巻き物・押し寿司・丼 ---
  {kana:"かんぴょうまき",romaji:"kanpyoumaki"},{kana:"ふとまき",romaji:"futomaki"},
  {kana:"えほうまき",romaji:"ehoumaki"},{kana:"ねぎとろまき",romaji:"negitoromaki"},
  {kana:"ちらしずし",romaji:"chirashizushi"},{kana:"おしずし",romaji:"oshizushi"},
  {kana:"はこずし",romaji:"hakozushi"},{kana:"さばずし",romaji:"sabazushi"},
  {kana:"あなきゅう",romaji:"anakyuu"},{kana:"てっかどん",romaji:"tekkadon"},
  // --- 一品・汁物 ---
  {kana:"だしまき",romaji:"dashimaki"},{kana:"たまごやき",romaji:"tamagoyaki"},
  {kana:"ちゃわんむし",romaji:"chawanmushi"},{kana:"あらじる",romaji:"arajiru"},
  {kana:"しらす",romaji:"shirasu"},{kana:"かんぴょう",romaji:"kanpyou"},
  {kana:"ひかりもの",romaji:"hikarimono"},{kana:"ぎょくにぎり",romaji:"gyokunigiri"},
  {kana:"ちらし",romaji:"chirashi"},{kana:"あおさ",romaji:"aosa"}
 ],

 // ===== 上級：長めのメニュー名・フレーズ =====
 advanced: [
  // --- 豪華メニュー ---
  {kana:"かいせんちらし",romaji:"kaisenchirashi"},{kana:"しんせんまぐろ",romaji:"shinsenmaguro"},
  {kana:"サーモンアボカド",romaji:"sa-monnabokado"},{kana:"ほたてのバターやき",romaji:"hotatenobata-yaki"},
  {kana:"あぶりえんがわ",romaji:"aburiengawa"},{kana:"とろサーモン",romaji:"torosa-mon"},
  {kana:"かにクリームコロッケ",romaji:"kanikuri-mukorokke"},{kana:"まぐろづくし",romaji:"magurozukushi"},
  {kana:"ねぎとろぐんかん",romaji:"negitorogunkan"},{kana:"ぜいたくにぎり",romaji:"zeitakunigiri"},
  {kana:"あぶりとろサーモン",romaji:"aburitorosa-mon"},{kana:"おおとろづくし",romaji:"ootorozukushi"},
  {kana:"ちゅうとろづくし",romaji:"chuutorozukushi"},{kana:"とくじょうにぎり",romaji:"tokujounigiri"},
  {kana:"さしみもりあわせ",romaji:"sashimimoriawase"},{kana:"にぎりのもりあわせ",romaji:"nigirinomoriawase"},
  // --- 変わりネタ・洋風 ---
  {kana:"えびアボカドまき",romaji:"ebiabokadomaki"},{kana:"カリフォルニアロール",romaji:"kariforuniaro-ru"},
  {kana:"こんがりチーズやき",romaji:"kongarichi-zuyaki"},{kana:"サーモンチーズやき",romaji:"sa-monchi-zuyaki"},
  {kana:"てりやきチキンにぎり",romaji:"teriyakichikinnnigiri"},{kana:"ローストビーフにぎり",romaji:"ro-sutobi-funigiri"},
  {kana:"ほたてマヨやき",romaji:"hotatemayoyaki"},{kana:"とろたくまき",romaji:"torotakumaki"},
  // --- 軍艦 ---
  {kana:"やきとりぐんかん",romaji:"yakitorigunkan"},{kana:"とびこぐんかん",romaji:"tobikogunkan"},
  {kana:"ツナマヨぐんかん",romaji:"tsunamayogunkan"},{kana:"コーンマヨぐんかん",romaji:"ko-nmayogunkan"},
  {kana:"たまごサラダぐんかん",romaji:"tamagosaradagunkan"},
  // --- 丼・一品 ---
  {kana:"うにいくらどん",romaji:"uniikuradon"},{kana:"まぐろどん",romaji:"magurodon"},
  {kana:"ねぎとろどん",romaji:"negitorodon"},{kana:"いくらのしょうゆづけ",romaji:"ikuranoshouyuzuke"},
  {kana:"うなぎのかばやき",romaji:"unaginokabayaki"},{kana:"あなごのてんぷら",romaji:"anagonotempura"},
  {kana:"さんまのしおやき",romaji:"sanmanoshioyaki"},{kana:"はまちのあぶり",romaji:"hamachinoaburi"},
  {kana:"ぶりだいこん",romaji:"buridaikon"},{kana:"いかげそのからあげ",romaji:"ikagesonokaraage"},
  {kana:"やさいてんぷらもりあわせ",romaji:"yasaitempuramoriawase"},{kana:"たこやき",romaji:"takoyaki"},
  // --- 店内フレーズ ---
  {kana:"おすすめせっと",romaji:"osusumesetto"},{kana:"きょうのおすすめ",romaji:"kyounoosusume"},
  {kana:"ほんじつのにぎり",romaji:"honjitsunonigiri"},{kana:"しゅんのさかな",romaji:"shunnnosakana"},
  {kana:"いかのおさしみ",romaji:"ikanoosashimi"},{kana:"いらっしゃいませ",romaji:"irasshaimase"},
  {kana:"ありがとうございます",romaji:"arigatougozaimasu"},{kana:"ごちそうさまでした",romaji:"gochisousamadeshita"}
 ]
};


// ===== 漢字表記（ふりがな付きで表示）と追加ワード =====
const KANJI_MAP = {};
function parsePairs(str){ return str.trim().split(/\s+/).map(p=>p.split("|")); }
parsePairs(`すし|寿司 まぐろ|鮪 たまご|玉子 さけ|鮭 えび|海老 いか|烏賊 たい|鯛 ほたて|帆立 あなご|穴子 うに|雲丹
かっぱまき|河童巻き ぶり|鰤 さば|鯖 あじ|鯵 たこ|蛸 かに|蟹 ひらめ|平目 かつお|鰹 いわし|鰯 あわび|鮑
あさり|浅蜊 かんぱち|間八 さわら|鰆 ふぐ|河豚 さんま|秋刀魚 たら|鱈 えんがわ|縁側
まき|巻き てまき|手巻き にぎり|握り いなり|稲荷 おにぎり|お握り ぐんかん|軍艦
のり|海苔 ごはん|ご飯 わさび|山葵 おちゃ|お茶 あがり|上がり さら|皿 はし|箸 ゆのみ|湯呑
おかわり|お代わり おあいそ|お愛想 かいてん|回転 おまかせ|お任せ おしぼり|お絞り まいど|毎度
おいしい|美味しい うまい|美味い ひとつ|一つ ふたつ|二つ
えだまめ|枝豆 ちくわ|竹輪 ねぎ|葱 しそ|紫蘇 そば|蕎麦 とうふ|豆腐 たまねぎ|玉葱 きゅうり|胡瓜
しょうが|生姜 みそしる|味噌汁
てんぷら|天ぷら しんこまき|新香巻き ねぎとろ|ネギトロ あぶりさーもん|炙りサーモン こはだ|小鰭
しめさば|〆鯖 かにみそ|蟹味噌 てっかまき|鉄火巻き おおとろ|大トロ ちゅうとろ|中トロ ぶりとろ|鰤トロ
あかみ|赤身 はまちとろ|ハマチトロ さーもん|サーモン あぶりさけ|炙り鮭 ひらまさ|平政 しまあじ|縞鯵
きんめだい|金目鯛 のどぐろ|喉黒 ししゃも|柳葉魚 たらこ|鱈子 めんたいこ|明太子 すじこ|筋子
かずのこ|数の子 とびこ|飛び子 いくらぐんかん|イクラ軍艦 うにぐんかん|雲丹軍艦
ほっきがい|北寄貝 つぶがい|螺貝 あかがい|赤貝 とりがい|鳥貝 みるがい|海松貝 あおやぎ|青柳
しゃこ|蝦蛄 はまぐり|蛤 しじみ|蜆 あまえび|甘海老 ぼたんえび|牡丹海老 くるまえび|車海老
さくらえび|桜海老 たらばがに|鱈場蟹 ずわいがに|ずわい蟹 かにかま|カニカマ
いかそうめん|烏賊素麺 げそ|ゲソ やりいか|槍烏賊 すみいか|墨烏賊 たこわさ|蛸わさ
かんぴょうまき|干瓢巻き ふとまき|太巻き えほうまき|恵方巻き ねぎとろまき|ネギトロ巻き
ちらしずし|ちらし寿司 おしずし|押し寿司 はこずし|箱寿司 さばずし|鯖寿司 あなきゅう|穴きゅう
てっかどん|鉄火丼 だしまき|出汁巻き たまごやき|玉子焼き ちゃわんむし|茶碗蒸し あらじる|あら汁
かんぴょう|干瓢 ひかりもの|光り物 ぎょくにぎり|玉握り あおさ|アオサ
かいせんちらし|海鮮ちらし しんせんまぐろ|新鮮鮪 ほたてのバターやき|帆立のバター焼き
あぶりえんがわ|炙り縁側 とろサーモン|トロサーモン かにクリームコロッケ|蟹クリームコロッケ
まぐろづくし|鮪づくし ねぎとろぐんかん|ネギトロ軍艦 ぜいたくにぎり|贅沢握り
あぶりとろサーモン|炙りトロサーモン おおとろづくし|大トロづくし ちゅうとろづくし|中トロづくし
とくじょうにぎり|特上握り さしみもりあわせ|刺身盛り合わせ にぎりのもりあわせ|握りの盛り合わせ
えびアボカドまき|海老アボカド巻き こんがりチーズやき|こんがりチーズ焼き
サーモンチーズやき|サーモンチーズ焼き てりやきチキンにぎり|照り焼きチキン握り
ローストビーフにぎり|ローストビーフ握り ほたてマヨやき|帆立マヨ焼き とろたくまき|トロたく巻き
やきとりぐんかん|焼き鳥軍艦 とびこぐんかん|飛び子軍艦 ツナマヨぐんかん|ツナマヨ軍艦
コーンマヨぐんかん|コーンマヨ軍艦 たまごサラダぐんかん|玉子サラダ軍艦
うにいくらどん|雲丹イクラ丼 まぐろどん|鮪丼 ねぎとろどん|ネギトロ丼
いくらのしょうゆづけ|イクラの醤油漬け うなぎのかばやき|鰻の蒲焼き あなごのてんぷら|穴子の天ぷら
さんまのしおやき|秋刀魚の塩焼き はまちのあぶり|ハマチの炙り ぶりだいこん|鰤大根
いかげそのからあげ|烏賊ゲソの唐揚げ やさいてんぷらもりあわせ|野菜天ぷら盛り合わせ たこやき|たこ焼き
おすすめせっと|おすすめセット きょうのおすすめ|今日のおすすめ ほんじつのにぎり|本日の握り
しゅんのさかな|旬の魚 いかのおさしみ|烏賊のお刺身 ごちそうさまでした|ご馳走様でした`).forEach(([k,d])=>{ KANJI_MAP[k]=d; });
Object.values(WORD_BANK).forEach(list=>list.forEach(w=>{ if(KANJI_MAP[w.kana]) w.disp=KANJI_MAP[w.kana]; }));
function addWords(level,str){
  const have=new Set(Object.values(WORD_BANK).flat().map(w=>w.kana));
  parsePairs(str).forEach(([kana,disp])=>{
    if(have.has(kana)) return;
    have.add(kana);
    WORD_BANK[level].push({kana,disp:disp||kana});
  });
}
addWords("beginner",`あゆ|鮎 うなぎ|鰻 かれい|鰈 すずき|鱸 かき|牡蠣 さざえ|栄螺 ほや|海鞘 なまこ|海鼠 くらげ|海月
わかめ|若布 こんぶ|昆布 もずく|水雲 くじら|鯨 さめ|鮫 こい|鯉 あんこう|鮟鱇 たちうお|太刀魚
いせえび|伊勢海老 さしみ|刺身 しょうゆ|醤油 しお|塩 みそ|味噌 だし|出汁 こめ|米 すしめし|寿司飯
しゃり|シャリ ねた|ネタ あぶり|炙り にんじん|人参 だいこん|大根 やさい|野菜 さかな|魚
ちゃわん|茶碗 おおもり|大盛り ひとり|一人 ふたり|二人 いただきます|頂きます あおのり|青海苔
ごま|胡麻 ゆず|柚子 すだち|酢橘 れもん|レモン かつおぶし|鰹節 みず|水 にぎる|握る たべる|食べる
のむ|飲む うれしい|嬉しい たのしい|楽しい はやい|速い やすい|安い おいしさ|美味しさ すしや|寿司屋
さかなや|魚屋 たいやき|鯛焼き おやつ|おやつ いわな|岩魚 ます|鱒 はも|鱧 きす|鱚 しろうお|白魚
うめ|梅 もも|桃 かぼちゃ|南瓜 ごぼう|牛蒡 れんこん|蓮根`);
addWords("intermediate",`あぶりさば|炙り鯖 あぶりとろ|炙りトロ ほたてがい|帆立貝 かいばしら|貝柱 あかえび|赤海老 しろえび|白海老
えびてん|海老天 いかてん|烏賊天 えびまよ|海老マヨ たまごにぎり|玉子握り いなりずし|稲荷寿司
のりまき|海苔巻き ぐんかんまき|軍艦巻き てまきずし|手巻き寿司 にぎりずし|握り寿司
かつおのたたき|鰹のたたき あじのたたき|鯵のたたき あまだい|甘鯛 かわはぎ|皮剥 いさき|伊佐木
めじまぐろ|めじ鮪 きはだまぐろ|黄肌鮪 いくらどん|イクラ丼 うにどん|雲丹丼 かいせんどん|海鮮丼
てんどん|天丼 かつどん|カツ丼 おやこどん|親子丼 ぎゅうどん|牛丼 うなどん|鰻丼 あなごどん|穴子丼
たまごぐんかん|玉子軍艦 しらすぐんかん|しらす軍艦 なっとうまき|納豆巻き なっとうぐんかん|納豆軍艦
うめしそまき|梅しそ巻き きゅうりまき|胡瓜巻き しんこ|新香 おしんこ|お新香 たくあん|沢庵
ごちそうさま|ご馳走様 おいなりさん|お稲荷さん おまたせ|お待たせ おまちどおさま|お待ちどおさま
おすすめ|おすすめ かいてんずし|回転寿司 おちゃづけ|お茶漬け とろたく|トロたく
えびふらい|海老フライ からあげ|唐揚げ ぎょうざ|餃子 ぽてと|ポテト さらだ|サラダ ぷりん|プリン
あいす|アイス ちーずけーき|チーズケーキ わらびもち|わらび餅 あんみつ|あんみつ みたらしだんご|みたらし団子
しゅんのあじ|旬の味 いっぴん|一品 さかなのあら|魚のあら ぶりのあら|鰤のあら かにじる|蟹汁
おすましじる|お澄まし汁 とんじる|豚汁 おこのみやき|お好み焼き ちらしどん|ちらし丼
いくらまき|イクラ巻き さーもんまき|サーモン巻き かっぱ|河童 てっか|鉄火 ふぐさし|河豚刺し
たいのあら|鯛のあら やきあなご|焼き穴子 やきたまご|焼き玉子 はまちのかま|ハマチのかま`);
addWords("advanced",`ほたてとえびのてんぷら|帆立と海老の天ぷら さーもんといくらのおやこどん|サーモンといくらの親子丼
まぐろのたたきサラダ|鮪のたたきサラダ あぶりさーもんちーず|炙りサーモンチーズ えびてんにぎり|海老天握り
あなごのしらやき|穴子の白焼き うなぎのしらやき|鰻の白焼き ぶりのてりやき|鰤の照り焼き
さばのみそに|鯖の味噌煮 いわしのつみれじる|鰯のつみれ汁 あじのなめろう|鯵のなめろう
かつおのたたきにぎり|鰹のたたき握り いかのしおからぐんかん|烏賊の塩辛軍艦 たこのからあげ|蛸の唐揚げ
えびのてんぷらそば|海老の天ぷら蕎麦 きつねうどん|きつねうどん ちらしずしのもりあわせ|ちらし寿司の盛り合わせ
てんぷらもりあわせ|天ぷら盛り合わせ かいせんどんぶり|海鮮丼ぶり
なまこのすのもの|海鼠の酢の物 きゅうりとわかめのすのもの|胡瓜とわかめの酢の物
たまごやきにぎり|玉子焼き握り いくらとうにのぐんかん|イクラと雲丹の軍艦
ほんまぐろのおおとろ|本鮪の大トロ みなみまぐろのちゅうとろ|南鮪の中トロ
おかいけいをおねがいします|お会計をお願いします おみずをください|お水をください
おちゃのおかわりをください|お茶のおかわりをください ちゅうもんをおねがいします|注文をお願いします
まいどありがとうございます|毎度ありがとうございます おいしいおすしをどうぞ|美味しいお寿司をどうぞ
かいてんずしでおなかいっぱい|回転寿司でお腹いっぱい さかなのしんせんさがじまん|魚の新鮮さが自慢
あじのひらきとごはん|鯵の開きとご飯 びんちょうまぐろのにぎり|鬢長鮪の握り
ほたてのバターしょうゆやき|帆立のバター醤油焼き えびとアボカドのサラダまき|海老とアボカドのサラダ巻き
さーもんとあぼかどのまき|サーモンとアボカドの巻き さしみのつまとわさび|刺身のつまと山葵
しろみざかなのこぶじめ|白身魚の昆布〆 いわしのかばやきどん|鰯の蒲焼き丼
かにみそのこうらやき|蟹味噌の甲羅焼き ふぐのてっさとひれざけ|河豚のてっさとひれ酒
あなごのてんぷらそば|穴子の天ぷら蕎麦 すしざんまいでおなかいっぱい|寿司三昧でお腹いっぱい
ごはんをおおもりでください|ご飯を大盛りでください`);

// ローマ字・別表記マッピング（si / shi などの入力を完璧にサポート）
const ALIASES = {
 し:["shi","si"],じ:["ji","zi"],ち:["chi","ti"],つ:["tsu","tu"],ふ:["fu","hu"],
 しゃ:["sha","sya"],しゅ:["shu","syu"],しょ:["sho","syo"],
 じゃ:["ja","jya","zya"],じゅ:["ju","jyu","zyu"],じょ:["jo","jyo","zyo"],
 ちゃ:["cha","tya","cya"],ちゅ:["chu","tyu","cyu"],ちょ:["cho","tyo","cyo"],
 ぢ:["ji","di","zi"],づ:["zu","du"],ぢゃ:["dya"],ぢゅ:["dyu"],ぢょ:["dyo"],
 きゃ:["kya"],きゅ:["kyu"],きょ:["kyo"],ぎゃ:["gya"],ぎゅ:["gyu"],ぎょ:["gyo"],
 にゃ:["nya"],にゅ:["nyu"],にょ:["nyo"],ひゃ:["hya"],ひゅ:["hyu"],ひょ:["hyo"],
 びゃ:["bya"],びゅ:["byu"],びょ:["byo"],ぴゃ:["pya"],ぴゅ:["pyu"],ぴょ:["pyo"],
 みゃ:["mya"],みゅ:["myu"],みょ:["myo"],りゃ:["rya"],りゅ:["ryu"],りょ:["ryo"],
 ふぁ:["fa"],ふぃ:["fi"],ふぇ:["fe"],ふぉ:["fo"],ふゃ:["fya"],ふゅ:["fyu"],ふょ:["fyo"],
 うぃ:["wi"],うぇ:["we"],ゔぁ:["va"],ゔぃ:["vi"],ゔ:["vu"],ゔぇ:["ve"],ゔぉ:["vo"],
 てぃ:["thi"],てゅ:["thu"],でぃ:["dhi"],でゅ:["dhu"],ちぇ:["che"],しぇ:["she"],じぇ:["je"],
 つぁ:["tsa"],つぃ:["tsi"],つぇ:["tse"],つぉ:["tso"],
 ぁ:["xa","la"],ぃ:["xi","li"],ぅ:["xu","lu"],ぇ:["xe","le"],ぉ:["xo","lo"],
 っ:["xtu","ltu","xtsu","ltsu"],ゃ:["xya","lya"],ゅ:["xyu","lyu"],ょ:["xyo","lyo"],
 ん:["nn","n","xn","ln"],ー:["-"]
};
const KANA_MAP = {"か":"ka","き":"ki","く":"ku","け":"ke","こ":"ko","さ":"sa","す":"su","せ":"se","そ":"so","た":"ta","て":"te","と":"to","な":"na","に":"ni","ぬ":"nu","ね":"ne","の":"no","は":"ha","ひ":"hi","ふ":"fu","へ":"he","ほ":"ho","ま":"ma","み":"mi","む":"mu","め":"me","も":"mo","や":"ya","ゆ":"yu","よ":"yo","ら":"ra","り":"ri","る":"ru","れ":"re","ろ":"ro","わ":"wa","を":"wo","が":"ga","ぎ":"gi","ぐ":"gu","げ":"ge","ご":"go","ざ":"za","ず":"zu","ぜ":"ze","ぞ":"zo","だ":"da","で":"de","ど":"do","ば":"ba","び":"bi","ぶ":"bu","べ":"be","ぼ":"bo","ぱ":"pa","ぴ":"pi","ぷ":"pu","ぺ":"pe","ぽ":"po","あ":"a","い":"i","う":"u","え":"e","お":"o"};

// お皿の色（リアルな和風磁器カラー）
const PLATE_COLORS = [
  'linear-gradient(135deg, #e63946, #b71c1c)', // 赤・大トロ
  'linear-gradient(135deg, #f4a261, #e76f51)', // サーモン
  'linear-gradient(135deg, #2a9d8f, #1d3557)', // 紺・アナゴ
  'linear-gradient(135deg, #e9c46a, #f4a261)', // 黄・玉子
  'linear-gradient(135deg, #8338ec, #3a86ff)', // 紫・ウニ
  'linear-gradient(135deg, #06d6a0, #118ab2)'  // 緑・えんがわ
];

function normalizeKana(s){ return s.replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60)); }

// かな文字列を「入力単位」（拗音・撥音・促音を含む）に分解
function tokensOf(s){
 const units=[];
 for(let i=0;i<s.length;){
  let part=null;
  for(const n of [2,1]){
   const p=s.slice(i,i+n);
   if(ALIASES[p]||(n===1&&KANA_MAP[p])){part=p;break;}
  }
  if(!part) part=s[i];
  units.push(part); i+=part.length;
 }
 return units;
}

function romajiOf(u){
 return ALIASES[u]||(KANA_MAP[u]?[KANA_MAP[u]]:[u]);
}

// かな → 入力できるローマ字パターンを全部つくる（かな1文字ぶんごとの区切り位置つき）
// し→shi/si、ち→chi/ti、つ→tsu/tu、ふ→fu/hu、じ→ji/zi など。「ん」は nn（または xn）の2回打ち。
function variantsDetailed(kana){
 const units=tokensOf(normalizeKana(kana));
 let out=[{s:"",b:[]}];
 for(let k=0;k<units.length;k++){
  const u=units[k], next=units[k+1];
  let opts;
  if(u==="っ"){
   // 次の子音を重ねる（母音・な行・ん の前は重ねられない）
   const firsts=next?romajiOf(next).map(r=>r[0]).filter(c=>c&&!"aiueonyx".includes(c)):[];
   opts=firsts.length?[...new Set(firsts)]:ALIASES["っ"];
  } else if(u==="ん"){
   opts=["nn","xn"];
  } else {
   opts=romajiOf(u);
  }
  const nextOut=[];
  for(const p of out)for(const o of opts){ const str=p.s+o; nextOut.push({s:str,b:[...p.b,str.length]}); }
  out=nextOut;
 }
 const seen=new Set();
 return out.filter(d=>!seen.has(d.s)&&seen.add(d.s));
}
function variantsFor(kana){ return variantsDetailed(kana).map(d=>d.s); }
function patternsFor(word){ return variantsFor(word.kana); }

const $=id=>document.getElementById(id);

let selected="beginner", running=false, timeLeft=60, score=0, miss=0, combo=0, maxCombo=0, completed=0;
let current=null, accepted=[], acceptedDetail=[], kanaParts=[], typed="", timer=null, queue=[];
let leftPlateColors = []; // 左側の皿の色スタック
let rightPlateColors = []; // 右側の皿の色スタック
let isCraneBusy = false;

const levelNames={beginner:"初級",intermediate:"中級",advanced:"上級"};
let mode="normal";   // normal=通常 / sudden=一発勝負 / endless=無限
const modeNames={normal:"通常",sudden:"一発勝負",endless:"無限"};

function updateBank(){
  $("bankInfo").textContent=Object.entries(WORD_BANK).map(([k,v])=>`${levelNames[k]}: ${v.length}ネタ`).join(" / ");
}

function chooseLevel(level){
  selected=level;
  document.querySelectorAll(".level-card").forEach(b=>{
    const isSel = b.dataset.level===level;
    b.classList.toggle("selected", isSel);
    b.classList.toggle("bg-orange-100/90", isSel);
    b.classList.toggle("border-orange-600", isSel);
    b.classList.toggle("bg-white/60", !isSel);
    b.classList.toggle("border-stone-300", !isSel);
  });
}

document.querySelectorAll(".level-card").forEach(b=>b.addEventListener("click",()=>chooseLevel(b.dataset.level)));

function applyModeUI(){
  const lim={normal:"制限時間 60秒",sudden:"一発勝負・1ミスで終了",endless:"時間無限（ゲージで延長）"};
  const badge={normal:"🍣 通常モード",sudden:"⚡ 一発勝負",endless:"♾️ 無限モード"};
  $("limitLabel").textContent=lim[mode];
  $("modeBadge").textContent=badge[mode];
  $("gaugeLabel").textContent=(mode==="endless"?"♾ 上限なし！ ":"⏱ ")+"ゲージMAXで +"+CFG[mode].bonus+"秒";
  $("diffGauge").classList.toggle("hidden",mode!=="endless");
}
function chooseMode(m){
  mode=m;
  document.querySelectorAll(".mode-card").forEach(b=>b.classList.toggle("selected",b.dataset.mode===m));
  applyModeUI();
}
document.querySelectorAll(".mode-card").forEach(b=>b.addEventListener("click",()=>chooseMode(b.dataset.mode)));

// ================= お皿・クレーンの演出 =================
let gen = 0;               // 世代番号（リセット時に古いアニメーションを止める）
let transferring = false;

const easeInOut = t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2;
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const wait = ms => new Promise(r => setTimeout(r, ms));

function makePlateEl(color){
  const el = document.createElement("div");
  el.className = "sushi-plate-real w-9 sm:w-12 h-3.5 sm:h-4";
  el.style.background = color;
  el.style.marginTop = "-6px";
  return el;
}

// 右の山の「次の1枚が置かれる場所」を示す透明な目印（常に一番上）。飛んでくる皿もクレーンもこれを基準にする
function ensureProbe(){
  const rc = $("platesRight");
  let pr = rc.querySelector(".probe");
  if(!pr){ pr = makePlateEl("transparent"); pr.classList.add("probe"); pr.style.visibility = "hidden"; rc.appendChild(pr); }
  return pr;
}

// 皿を1枚追加。rise:下から せり上がる
function pushPlate(container, color, opts = {}){
  const el = makePlateEl(color);
  container.appendChild(el);
  if(opts.rise){
    el.animate([
      { transform: "translateY(34px) scale(.9)", opacity: 0 },
      { transform: "translateY(-3px) scale(1.02,.98)", opacity: 1, offset: .7 },
      { transform: "translateY(0) scale(1)", opacity: 1 }
    ], { duration: 260, easing: "ease-out" });
  }
  return el;
}

function updateCounter(){ $("plateCounter").textContent = completed; }

let nextLaunchAt = 0, craneCount = 0, craneActive = false, craneEpoch = 0;

function resetPlates(){
  leftPlateColors = [];
  rightPlateColors = [];
  $("platesLeft").innerHTML = "";
  $("platesRight").innerHTML = "";
  ensureProbe();
  updateCounter();
  updateRightTower();
}

function abortEffects(){
  gen++;
  transferring = false;
  isCraneBusy = false;
  craneActive = false;
  craneCount = 0;
  nextLaunchAt = 0;
  document.querySelectorAll(".fly-plate, .crane-root").forEach(e => e.remove());
  clearBelt();
  clearTimeout(pumpTimer); pumpTimer = 0; inFlight = 0;
  document.body.classList.remove("fever-on");
  document.querySelectorAll(".chef-bubble").forEach(e => e.remove()); chefBusy = false;
  const fl = document.getElementById("fxLayer"); if(fl) fl.innerHTML = "";
  $("promptBox").style.opacity = "";
  resetPlates();
}

// 単語を打ち終えたら：皿が下からせり上がって左の山に積まれる。
// クレーン側（右）が5皿未満のときだけ、左の山の一番上から右へ飛んでいく。5皿たまっている間は左にためておく
const RIGHT_MAX = 5;
let inFlight = 0, pumpTimer = 0;       // inFlight：空中を飛んでいる皿（右の枚数に数える）
function addPlate(gold){
  const color = gold ? GOLD_COLOR : PLATE_COLORS[Math.floor(Math.random() * PLATE_COLORS.length)];
  const el = pushPlate($("platesLeft"), color, { rise: true });
  el._color = color;
  el._readyAt = performance.now() + 280;             // せり上がりを見せてから発射
  updateCounter();
  pumpLeft();
}

// 右に空きがあれば、左の山の一番上を1枚ずつ飛ばす（連打しても1枚ずつ）。空きがなければ何もしない
function pumpLeft(){
  if(pumpTimer) return;
  const left = $("platesLeft");
  const el = left.lastElementChild;
  if(!el) return;
  if(rightPlateColors.length + inFlight >= RIGHT_MAX) return;
  const token = gen, now = performance.now();
  const at = Math.max(now, nextLaunchAt, el._readyAt || 0);
  nextLaunchAt = at + 170;
  pumpTimer = setTimeout(() => {
    pumpTimer = 0;
    if(token !== gen) return;
    const top = left.lastElementChild;               // 待っている間に積まれていたら、いちばん上の皿を飛ばす
    if(!top) return;
    if(rightPlateColors.length + inFlight >= RIGHT_MAX) return;
    inFlight++;
    flyToRight(top, top._color, token);
    pumpLeft();
  }, at - now);
}

// 弧を描いて右の山へ。着地点は毎フレーム「目印」を追いかけるので、クレーンが皿を取っても着地がずれない
function flyToRight(srcEl, color, token){
  const from = srcEl.getBoundingClientRect();
  const bg = srcEl.style.background;
  srcEl.remove();
  const fly = document.createElement("div");
  fly.className = "sushi-plate-real fly-plate";
  fly.style.cssText = `left:0;top:0;width:${from.width}px;height:${from.height}px;background:${bg};`;
  document.body.appendChild(fly);
  const dur = 620, t0 = performance.now();
  const lift = 58;
  function step(now){
    if(token !== gen){ fly.remove(); return; }
    const u = Math.min(1, Math.max(0, (now - t0) / dur));
    const probe = $("platesRight").querySelector(".probe");
    if(!probe){ fly.remove(); inFlight = Math.max(0, inFlight - 1); return; }
    const to = probe.getBoundingClientRect();
    const e = easeInOut(u), arc = Math.sin(Math.PI * u);
    const x = from.left + (to.left - from.left) * e;
    const y = from.top + (to.top - from.top) * e - lift * arc;
    fly.style.transform = `translate(${x}px,${y}px) rotate(${-9 * arc}deg) scale(${1 + .08 * arc})`;
    if(u < 1){ requestAnimationFrame(step); return; }
    fly.remove();
    const rc = $("platesRight");
    const landed = makePlateEl(color);
    rc.insertBefore(landed, probe);
    inFlight = Math.max(0, inFlight - 1);
    rightPlateColors.push(color);
    updateRightTower();
    SFX.clink();
    landed.animate([
      { transform: "translateY(-5px) scale(1.03,.96)" },
      { transform: "translateY(1.5px) scale(.99,1.02)", offset: .55 },
      { transform: "translateY(0) scale(1)" }
    ], { duration: 280, easing: "ease-out" });
    ensureCrane();
    pumpLeft();
  }
  requestAnimationFrame(step);
}

// ================= 回転レール（画面下） =================
// 長円の周回コース。手前のレーンは右→左、奥のレーンは左→右。
// 皿は右端で置かれ → 手前を左へ → 奥を右へ（途中でにぎり機が寿司を載せる）→ また手前を左へ → 寿司付きなら出口へ
const BELT_SPEED = 110, MACHINE_FRAC = .38;
const CRANE_SINK = 6;                                            // クレーンが置くとき、レーンの皿の位置よりさらに下ろすpx（大きいほどレーンに近づく）
const isGoldColor = c => /255,\s*243,\s*176|#fff3b0/i.test(c || "");
let chefBusy = false;
const SUSHI_TOPS = ["🍣", "🍣", "🍣", "🍤", "🍙", "🍥"];
let beltItems = [], beltRaf = 0, beltLast = 0;

function beltGeom(){
  const c = $("conveyor");
  if(!c || !c.clientWidth) return null;
  const wide = c.clientWidth >= 520;
  const pw = wide ? 48 : 36, ph = wide ? 16 : 14;
  const MT = wide ? 40 : 34, Hb = wide ? 68 : 56, EW = pw + 16;
  const H = MT + Hb;
  if(c.style.height !== H + "px") c.style.height = H + "px";
  c.style.setProperty("--ew", EW + "px");
  c.style.setProperty("--mt", MT + "px");
  const Wb = c.clientWidth;
  const yF = MT + Hb * .7, yB = MT + Hb * .3, yc = MT + Hb / 2, r = (yF - yB) / 2;
  const xL = EW + pw / 2 + r + 2, xR = Wb - (pw / 2 + r + 2);
  const Lx = Math.max(20, xR - xL), half = Math.PI * r, P = 2 * Lx + 2 * half;
  return { pw, ph, MT, Hb, EW, Wb, yF, yB, yc, r, xL, xR, Lx, half, P,
           sM: Lx + half + Lx * MACHINE_FRAC,     // にぎり機の位置（奥のレーン上）
           exitS: P + Lx,                          // 2周目の手前レーンの左端 = 出口レーンへ
           exitEnd: EW - 6 - pw / 2 };             // 出口の暖簾の奥まで入ったら消す
}
function beltPos(g, s){
  if(s >= g.exitS) return { x: g.xL - (s - g.exitS), y: g.yF, exit: true };
  s %= g.P;
  if(s < g.Lx) return { x: g.xR - s, y: g.yF };
  s -= g.Lx;
  if(s < g.half){ const a = s / g.r; return { x: g.xL - g.r * Math.sin(a), y: g.yc + g.r * Math.cos(a) }; }
  s -= g.half;
  if(s < g.Lx) return { x: g.xL + s, y: g.yB };
  s -= g.Lx;
  const a = s / g.r;
  return { x: g.xR + g.r * Math.sin(a), y: g.yc - g.r * Math.cos(a) };
}
function placeBeltItem(g, it, p){
  const d = p.exit ? 1 : (p.y - g.yB) / (g.yF - g.yB);          // 0=奥 1=手前
  it.el.style.transform = `translate(${(p.x - g.pw / 2).toFixed(1)}px,${(p.y - g.ph / 2).toFixed(1)}px) scale(${(.8 + .2 * d).toFixed(3)})`;
  it.el.style.zIndex = Math.round(p.y);
  it.el.style.filter = `brightness(${(.86 + .14 * d).toFixed(2)})`;
}
function layoutBelt(g){
  const m = $("sushiMachine"), ex = $("beltExit"), rl = $("exitRail");
  m.style.left = (g.xL + g.Lx * MACHINE_FRAC) + "px";
  ex.style.cssText = `top:${g.yF - g.ph / 2 - 8}px;height:${g.ph + 16}px;width:${g.EW - 6}px;`;
  rl.style.cssText = `left:${g.EW - 6}px;width:34px;top:${g.yF + g.ph / 2 - 3}px;height:6px;`;
}
function loadSushi(it){
  it.loaded = true;
  const sp = document.createElement("span");
  sp.className = "sushi-top";
  sp.textContent = SUSHI_TOPS[Math.floor(Math.random() * SUSHI_TOPS.length)];
  it.el.appendChild(sp);
  sp.animate([
    { transform: "translate(-50%,-30px)", opacity: 0 },
    { transform: "translate(-50%,2px)", opacity: 1, offset: .75 },
    { transform: "translate(-50%,0)", opacity: 1 }
  ], { duration: 280, easing: "ease-in" });
  const m = $("sushiMachine");
  m.classList.add("on"); clearTimeout(m._t); m._t = setTimeout(() => m.classList.remove("on"), 320);
  tone(700, .05, "triangle", .03);
  chefSay();
}
function beltTick(now){
  beltRaf = 0;
  const dt = Math.min(.05, Math.max(0, (now - beltLast) / 1000)); beltLast = now;
  const g = beltGeom();
  if(g){
    layoutBelt(g);
    for(let i = beltItems.length - 1; i >= 0; i--){
      const it = beltItems[i];
      it.s += BELT_SPEED * dt;
      if(!it.loaded && it.s >= g.sM) loadSushi(it);
      if(!it.loaded && it.s >= g.exitS) it.s -= g.P;            // 万一寿司がまだなら、もう1周
      const p = beltPos(g, it.s);
      if(p.exit && p.x <= g.exitEnd){ onBeltExit(it, g); it.el.remove(); beltItems.splice(i, 1); continue; }
      placeBeltItem(g, it, p);
    }
  }
  if(beltItems.length) beltRaf = requestAnimationFrame(beltTick);
}
function startBelt(){ if(!beltRaf){ beltLast = performance.now(); beltRaf = requestAnimationFrame(beltTick); } }
function addBeltPlate(color){
  const g = beltGeom(); if(!g) return;
  const el = document.createElement("div");
  el.className = "sushi-plate-real belt-plate";
  el.style.cssText = `position:absolute;left:0;top:0;width:${g.pw}px;height:${g.ph}px;background:${color};will-change:transform;`;
  $("conveyor").appendChild(el);
  const it = { el, s: 0, loaded: false, gold: isGoldColor(color) };                       // s=0：手前レーンの右端（クレーンの置き場所）
  beltItems.push(it);
  placeBeltItem(g, it, beltPos(g, 0));
  // 置かれた直後に、ちょこんと着地（クレーンが少し下ろした分から戻る）
  el.animate([{ translate: `0 ${CRANE_SINK}px` }, { translate: "0 -2px", offset: .5 }, { translate: "0 0" }], { duration: 220, easing: "ease-out" });
  startBelt();
}
function clearBelt(){
  cancelAnimationFrame(beltRaf); beltRaf = 0;
  beltItems = [];
  document.querySelectorAll(".belt-plate").forEach(e => e.remove());
}
// クレーンの下の皿（右の山）がたまってくると、ぐらぐら揺れる（3皿〜。5皿でいちばん大きい）
function updateRightTower(){
  const el = $("platesRight"), n = rightPlateColors.length;
  el.classList.toggle("sway3", n === 3);
  el.classList.toggle("sway4", n === 4);
  el.classList.toggle("sway5", n >= 5);
}

// 大将のひとこと（にぎり機の上にふきだし）
const CHEF_LINES = ["へい、お待ち！", "いいネタ入ってるよ！", "今日も新鮮！", "どんどん食べてね！", "大将、気合い入ってます！", "ごちそうさま！"];
function chefSay(){
  const m = $("sushiMachine");
  if(chefBusy || !m || Math.random() > .16) return;
  chefBusy = true;
  const b = document.createElement("div");
  b.className = "chef-bubble";
  b.textContent = "👨‍🍳 " + CHEF_LINES[Math.floor(Math.random() * CHEF_LINES.length)];
  m.appendChild(b);
  b.animate([
    { opacity: 0, transform: "translate(-50%,6px) scale(.8)" },
    { opacity: 1, transform: "translate(-50%,0) scale(1)", offset: .15 },
    { opacity: 1, transform: "translate(-50%,0) scale(1)", offset: .8 },
    { opacity: 0, transform: "translate(-50%,-6px) scale(.95)" }
  ], { duration: 2200 }).onfinish = () => { b.remove(); chefBusy = false; };
}

// 寿司が出口から出ていくとき：暖簾が揺れて、お持ち帰りボーナス（金の皿は大きい）。時間切れ後は音だけ
function onBeltExit(it, g){
  const c = $("conveyor").getBoundingClientRect();
  const x = c.left + g.EW / 2, y = c.top + g.yF - 14;
  $("beltExit").animate([{ transform: "translateX(0)" }, { transform: "translateX(-4px)" }, { transform: "translateX(0)" }], { duration: 200, easing: "ease-out" });
  if(!running){ SFX.exit(false); return; }
  const gain = it.gold ? 30 : 5;
  score += gain;
  renderStats(); popNumber($("score"));
  floatText("+" + gain, x, y, it.gold ? "#d97706" : "#0f766e");
  if(it.gold) burst(x, y, GOLD_EMOJI, 8);
  SFX.exit(it.gold);
}

// 置き場所のまわりに、皿とクレーンの爪が入る隙間があるか（皿は絶対に重ねない）
function canDrop(g){
  const need = g.pw + 10, approach = need + BELT_SPEED * .4;    // 近づいてくる皿は、置いて爪を上げ切るまでの時間ぶん余裕を見る
  for(const it of beltItems){
    if(it.s >= g.exitS) continue;
    const d = it.s % g.P;
    if(d < need) return false;                                  // 置き場所を通り過ぎたばかりの皿
    if(g.P - d < approach) return false;                        // 置き場所へ近づいてくる皿
  }
  return true;
}

// ================= クレーン =================
// 右の山に皿が着いたら、一番上の皿を1枚ずつ掴んで、レーンの隙間に置く。皿がなくなったら待機→退場
function ensureCrane(){
  if(craneActive) return;
  craneWorker(gen, craneEpoch);
}

async function craneWorker(token, epoch){
  /* ゲーム枠の縮尺を確定してから、皿・レーンの実画面座標でクレーンを配置 */
  const g = beltGeom();
  if(!g) return;
  craneActive = true; isCraneBusy = true;

  const rightC = $("platesRight"), probe = ensureProbe();
  const stageScale = $("conveyor").getBoundingClientRect().width / Math.max(1, $("conveyor").clientWidth);
  const W = g.pw * stageScale, PH = g.ph * stageScale;
  const rc = rightC.getBoundingClientRect();
  const cx = rc.left + rc.width / 2;
  const cr = $("conveyor").getBoundingClientRect();
  const signEl = document.querySelector(".wooden-sign");
  const sign = signEl.getBoundingClientRect();
  const railY = Math.max(6, sign.top - 28);
  let y0 = railY + 12;
  const HEAD_H = 16, GAP = 8, ARM_TOP = 9, LOAD_TOP = HEAD_H + GAP;
  const OPEN = 36, CLOSED = -3;

  const dX = cr.left + g.xR * stageScale - cx;                                // レーンの置き場所までの横移動
  const dropTop = cr.top + g.yF * stageScale - PH / 2;
  const Ldrop = dropTop - LOAD_TOP - y0;                         // 置く高さ
  const Lhover = Ldrop - 30;                                     // 隙間待ちの高さ（爪がレーンの皿に当たらない）

  const lerp = (a, b, u) => a + (b - a) * u;
  const clamp01 = u => Math.min(1, Math.max(0, u));
  const e = easeInOut;
  const lastLanded = () => { const c = rightC.children; for(let i = c.length - 1; i >= 0; i--) if(!c[i].classList.contains("probe")) return c[i]; return null; };
  const landedCount = () => rightC.children.length - 1;
  const Lclear = () => Math.max(8, probe.getBoundingClientRect().top - 40 - LOAD_TOP - y0);   // 山の上を通る高さ
  const Lgrab = el => el.getBoundingClientRect().top - LOAD_TOP - y0;

  // ---- DOM ----
  const root = document.createElement("div");
  root.className = "crane-root";
  root.style.position = "fixed"; root.style.left = cx + "px";
  root.style.top = railY + "px";
  root.innerHTML = `
    <div class="crane-rail"></div>
    <div class="crane-hang">
      <div class="crane-trolley"></div>
      <div class="crane-swing">
        <div class="crane-cable"></div>
        <div class="crane-claw">
          <div class="crane-load"></div>
          <div class="crane-arm crane-arm-l"><i></i></div>
          <div class="crane-arm crane-arm-r"><i></i></div>
          <div class="crane-head"></div>
        </div>
      </div>
    </div>`;
  // クレーンは画面座標で動く演出なので、クリップされないようbody直下に固定。
  document.body.appendChild(root);
  /* ページ/全画面内スクロールでゲーム本体が動いた分だけ、固定クレーンも追従 */
  let lastSignTop = sign.top;
  const followGameOnScroll = () => {
    const currentTop = signEl.getBoundingClientRect().top;
    const delta = currentTop - lastSignTop;
    if(Math.abs(delta) > 0.01){
      root.style.top = (parseFloat(root.style.top || "0") + delta) + "px";
      y0 += delta;
      lastSignTop = currentTop;
    }
  };
  document.addEventListener("scroll", followGameOnScroll, true);
  const q = s => root.querySelector(s);
  const hang = q(".crane-hang"), swing = q(".crane-swing"), cable = q(".crane-cable"), claw = q(".crane-claw");
  const load = q(".crane-load"), armL = q(".crane-arm-l"), armR = q(".crane-arm-r"), head = q(".crane-head");
  q(".crane-rail").style.cssText = `left:-40px;width:${dX + 90}px;`;
  const pivot = W / 2 + 6;
  head.style.cssText = `left:${-(W / 2 + 10)}px;width:${W + 20}px;height:${HEAD_H}px;`;
  armL.style.left = (-pivot - 3) + "px";
  armR.style.left = (pivot - 3) + "px";
  armL.style.top = armR.style.top = ARM_TOP + "px";
  load.style.cssText = `left:${-W / 2}px;top:${LOAD_TOP}px;width:${W}px;height:${PH}px;display:none;`;

  // ---- 状態と描画（振り子の揺れ込み） ----
  const st = { tx: dX + 45, L: Math.min(34, Lclear()), arm: OPEN, op: 0 };
  let done = false, prevTx = st.tx, prevVx = 0, ang = 0, angV = 0, prevT = performance.now();
  const fin = () => { done = true; document.removeEventListener("scroll", followGameOnScroll, true); root.remove(); craneActive = false; isCraneBusy = false; };
  function render(now){
    if(done) return;
    if(token !== gen || epoch !== craneEpoch){ fin(); return; }
    const dt = Math.max(.001, Math.min(.05, (now - prevT) / 1000)); prevT = now;
    const vx = (st.tx - prevTx) / dt, ax = (vx - prevVx) / dt;
    prevTx = st.tx; prevVx = vx;
    const Lc = Math.max(70, st.L + 70), wn = Math.sqrt(1400 / Lc), zeta = .5;
    const force = Math.max(-4000, Math.min(4000, ax)) * .05 / Lc;
    angV += (-wn * wn * ang - 2 * zeta * wn * angV + force) * dt;
    ang = Math.max(-.12, Math.min(.12, ang + angV * dt));
    hang.style.transform = `translate3d(${st.tx}px,0,0)`;
    swing.style.transform = `rotate(${ang}rad)`;
    claw.style.transform = `translate3d(0,${st.L}px,0)`;
    cable.style.height = (st.L + 4) + "px";
    armL.style.transform = `rotate(${st.arm}deg)`;
    armR.style.transform = `rotate(${-st.arm}deg)`;
    root.style.opacity = st.op;
    requestAnimationFrame(render);
  }
  requestAnimationFrame(render);

  // ---- 動作のヘルパー（false が返ったらゲームが中断された） ----
  const go = (dur, fn) => new Promise(res => {
    const t0 = performance.now();
    const step = now => {
      if(token !== gen || epoch !== craneEpoch){ res(false); return; }
      const u = clamp01((now - t0) / dur);
      fn(u);
      if(u >= 1){ res(true); return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => r(token === gen && epoch === craneEpoch)));
  const sleep = ms => new Promise(r => setTimeout(() => r(token === gen && epoch === craneEpoch), ms));
  // 山より上まで上がる → 横へ → 目標の高さへ下りる
  const via = (dur, tx0, tx1, L0, L1, Lm) => {
    Lm = Math.min(Lm, L0);
    return go(dur, u => {
      st.tx = lerp(tx0, tx1, e(clamp01((u - .28) / .54)));
      st.L = u < .5 ? lerp(L0, Lm, e(clamp01(u / .38))) : lerp(Lm, L1, e(clamp01((u - .62) / .38)));
    });
  };

  // 置く瞬間の「レーンの皿の位置」を測り直す（画面がずれていても、ちゃんとレーンに届く）
  const liveDrop = () => {
    const c = $("conveyor").getBoundingClientRect(), r0 = root.getBoundingClientRect();
    const s = c.width / Math.max(1, $("conveyor").clientWidth);
    return { L: c.top + g.yF * s - PH / 2 - LOAD_TOP - (r0.top + 12), dx: c.left + g.xR * s - r0.left, y: c.top + g.yF * s };
  };

  // ---- 入場 ----
  {
    const tx0 = st.tx, L0 = st.L, L1 = Lclear();
    if(!await go(600, u => { st.tx = lerp(tx0, 0, e(u)); st.L = lerp(L0, L1, e(u)); st.op = clamp01(u * 2.5); })) return fin();
  }

  // ---- 1枚ずつ運ぶ ----
  while(true){
    if(!lastLanded()){
      let waited = 0;                                            // 次の皿が来るのを少し待つ
      while(!lastLanded() && waited < 1800){ if(!await sleep(60)) return fin(); waited += 60; }
      if(!lastLanded()){
        const tx0 = st.tx, L0 = st.L, L1 = Lclear();
        if(!await go(450, u => { st.tx = lerp(tx0, dX + 45, e(u)); st.L = lerp(L0, L1, e(u)); st.op = 1 - u; })) return fin();
        return fin();
      }
    }
    const k = Math.max(.62, 1 - .07 * (landedCount() - 1));      // 皿がたまっているときは少し速く

    // 1. 一番上の皿まで下りる（その間に新しい皿が着いたら高さを合わせ直す）
    {
      const L0 = st.L, tg = Lgrab(lastLanded());
      if(!await go(170 * k, u => { st.L = lerp(L0, tg, e(u)); })) return fin();
      const L1 = st.L, tg2 = Lgrab(lastLanded());
      if(Math.abs(tg2 - L1) > 1.5 && !await go(70, u => { st.L = lerp(L1, tg2, e(u)); })) return fin();
    }
    // 2. 爪を閉じて掴む
    if(!await go(60 * k, u => { st.arm = lerp(OPEN, CLOSED, e(u)); })) return fin();
    const plate = lastLanded();
    const color = plate.style.background;
    plate.remove(); rightPlateColors.pop();
    updateRightTower();
    pumpLeft();                                                // 右に空きができたので、左にためた皿を1枚送る
    load.innerHTML = `<div class="sushi-plate-real" style="left:0;top:0;width:${W}px;height:${PH}px;background:${color};"></div>`;
    load.style.display = "block";

    // 3. 持ち上げて、レーンの置き場所の上へ
    if(!await via(400 * k, 0, dX, st.L, Lhover, Lclear())) return fin();

    // 4. 隙間があくまで上で待つ（皿は絶対に重ねない）
    while(!canDrop(g)) if(!await nextFrame()) return fin();

    // 5. レーンの皿の位置まで（さらに少し）下ろして、爪を開いて置く。待つ高さはそのまま
    const dd = liveDrop();
    { const L0 = st.L, tx0 = st.tx, Lend = dd.L + CRANE_SINK;
      if(!await go(180 * k, u => { st.L = lerp(L0, Lend, easeOutCubic(u)); st.tx = lerp(tx0, dd.dx, e(u)); })) return fin(); }
    load.style.display = "none";
    addBeltPlate(color);
    burst(root.getBoundingClientRect().left + dd.dx, dd.y, ["✨"], 3);
    SFX.clink();
    craneCount++;
    if(craneCount % 10 === 0) craneBonus(cx, probe.getBoundingClientRect().top);
    if(!await go(50 * k, u => { st.arm = lerp(CLOSED, OPEN, e(u)); })) return fin();

    // 6. 次の皿へ（なければ山の上へ戻る）
    {
      const nx = lastLanded(), L0 = st.L;
      const Lt = nx ? Lgrab(nx) : Lclear();
      if(!await via(260 * k, dX, 0, L0, Lt, Lclear())) return fin();
    }
  }
}

// ================= サウンド & 演出 =================
let soundOn = true, actx = null;
const GOLD_COLOR = 'linear-gradient(135deg, #fff3b0, #f6c244 45%, #b8860b)';
const EMOJIS = ["🍣","🍙","🍤","🍥","✨","⭐"];
const GOLD_EMOJI = ["🌟","✨","💰","🪙"];

function ac(){
  if(!actx){ try{ actx = new (window.AudioContext || window.webkitAudioContext)(); }catch(e){} }
  if(actx && actx.state === "suspended") actx.resume();
  return actx;
}
function tone(freq, dur = .08, type = "sine", vol = .06, delay = 0, slideTo){
  if(!soundOn) return;
  const c = ac(); if(!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if(slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g); g.connect(c.destination);
  o.start(t); o.stop(t + dur + .02);
}
const SFX = {
  key:   () => tone(900, .035, "triangle", .025),
  word:  c  => { const b = 520 + Math.min(c, 14) * 28; tone(b, .09, "triangle", .07); tone(b * 1.5, .13, "triangle", .055, .06); },
  gold:  () => [1319, 1568, 2093].forEach((f, i) => tone(f, .14, "sine", .05, i * .06)),
  miss:  () => tone(170, .16, "sawtooth", .05, 0, 80),
  combo: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .13, "square", .04, i * .07)),
  tick:  () => tone(1000, .05, "square", .03),
  go:    () => [784, 988, 1319].forEach((f, i) => tone(f, .16, "square", .045, i * .08)),
  clink: () => tone(1800 + Math.random() * 400, .07, "sine", .03),
  crane: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, .16, "triangle", .06, i * .09)),
  exit:  g  => g ? [1319, 1568, 2093].forEach((f, i) => tone(f, .12, "sine", .05, i * .05)) : (tone(1480, .09, "sine", .035), tone(1976, .12, "sine", .03, .07)),
  timeup:() => [659, 784, 988, 1319].forEach((f, i) => tone(f, .14, "triangle", .06, i * .06)),
  end:   () => [784, 659, 523, 392].forEach((f, i) => tone(f, .2, "triangle", .06, i * .14))
};

function fxLayer(){
  let f = document.getElementById("fxLayer");
  if(!f){
    f = document.createElement("div");
    f.id = "fxLayer";
    f.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:90;overflow:hidden;";
    document.body.appendChild(f);
  }
  return f;
}

// 絵文字がぱっと弾ける
function burst(x, y, list, n){
  for(let i = 0; i < n; i++){
    const el = document.createElement("span");
    el.className = "fx-particle";
    el.textContent = list[Math.floor(Math.random() * list.length)];
    el.style.left = x + "px"; el.style.top = y + "px";
    el.style.fontSize = (14 + Math.random() * 14) + "px";
    fxLayer().appendChild(el);
    const ang = Math.random() * Math.PI * 2, dist = 50 + Math.random() * 90;
    const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist, rot = (Math.random() - .5) * 360;
    el.animate([
      { transform: "translate(-50%,-50%) scale(.4) rotate(0deg)", opacity: 1 },
      { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy - 30}px)) scale(1.1) rotate(${rot / 2}deg)`, opacity: 1, offset: .45 },
      { transform: `translate(calc(-50% + ${dx * 1.1}px),calc(-50% + ${dy + 70}px)) scale(.7) rotate(${rot}deg)`, opacity: 0 }
    ], { duration: 700 + Math.random() * 350, easing: "cubic-bezier(.2,.6,.4,1)" }).onfinish = () => el.remove();
  }
}

// ふわっと浮かぶ「+12」
function floatText(text, x, y, color){
  const el = document.createElement("div");
  el.className = "fx-float";
  el.textContent = text;
  el.style.cssText = `left:${x}px;top:${y}px;color:${color};`;
  fxLayer().appendChild(el);
  el.animate([
    { transform: "translate(-50%,0) scale(.6)", opacity: 0 },
    { transform: "translate(-50%,-18px) scale(1.15)", opacity: 1, offset: .25 },
    { transform: "translate(-50%,-64px) scale(1)", opacity: 0 }
  ], { duration: 850, easing: "ease-out" }).onfinish = () => el.remove();
}

// 画面中央のドーンと出る大文字（カウントダウン・コンボ表示など）
function bigText(text, o = {}){
  const { color = "#b91c1c", size = "min(96px,20vw)", top = "38%", sub = "", hold = 450 } = o;
  const el = document.createElement("div");
  el.className = "fx-big";
  el.style.cssText = `top:${top};color:${color};font-size:${size};`;
  el.innerHTML = `<span>${text}</span>${sub ? `<small>${sub}</small>` : ""}`;
  fxLayer().appendChild(el);
  const total = hold + 500, mid = Math.max(.36, hold / total);
  el.animate([
    { transform: "translate(-50%,-50%) scale(.3) rotate(-6deg)", opacity: 0 },
    { transform: "translate(-50%,-50%) scale(1.25) rotate(2deg)", opacity: 1, offset: .18 },
    { transform: "translate(-50%,-50%) scale(1) rotate(0deg)", opacity: 1, offset: .3 },
    { transform: "translate(-50%,-50%) scale(1) rotate(0deg)", opacity: 1, offset: mid },
    { transform: "translate(-50%,-62%) scale(1.1) rotate(0deg)", opacity: 0 }
  ], { duration: total }).onfinish = () => el.remove();
}

function popNumber(el){
  el.animate([{ transform: "scale(1.5)" }, { transform: "scale(1)" }], { duration: 220, easing: "ease-out" });
}

// 正解したときの演出
function wordFx(gain, gold, fever){
  const r = $("promptBox").getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  floatText(`+${gain}${gold ? " ✨金の皿!" : ""}`, cx, r.top + 14, gold ? "#d97706" : (fever ? "#ea580c" : "#15803d"));
  burst(cx, cy, gold ? GOLD_EMOJI : EMOJIS, gold ? 16 : Math.min(5 + combo, 14));
  SFX.word(combo);
  if(gold) SFX.gold();
  $("promptBox").animate([{ transform: "scale(1)" }, { transform: "scale(1.03)" }, { transform: "scale(1)" }], { duration: 140 });
}

// ミスしたときの演出
function missFx(wasFever){
  const pb = $("promptBox");
  pb.classList.remove("shake"); void pb.offsetWidth; pb.classList.add("shake");
  SFX.miss();
  const f = document.createElement("div");
  f.className = "fx-flash";
  f.style.background = "rgba(220,38,38,.22)";
  fxLayer().appendChild(f);
  f.animate([{ opacity: 0 }, { opacity: 1, offset: .25 }, { opacity: 0 }], { duration: 220 }).onfinish = () => f.remove();
  if(wasFever){
    const r = pb.getBoundingClientRect();
    floatText("FEVER終了…", r.left + r.width / 2, r.top + 14, "#6b7280");
  }
}

// コンボ達成
const MILESTONES = {
  5:   ["いい調子！", "5 COMBO", "#ea580c"],
  10:  ["🔥 FEVER！", "得点2倍スタート！", "#dc2626"],
  20:  ["大将級！", "20 COMBO", "#b91c1c"],
  30:  ["寿司神…！？", "30 COMBO", "#7e22ce"],
  50:  ["伝説の職人", "50 COMBO", "#0e7490"],
  75:  ["人間国宝", "75 COMBO", "#a16207"],
  100: ["タイピング神", "100 COMBO!!", "#be185d"]
};
function comboMilestone(c){
  const [t, sub, col] = MILESTONES[c];
  bigText(t, { color: col, size: c >= 10 ? "min(64px,14vw)" : "min(52px,12vw)", top: "22%", sub, hold: 520 });
  SFX.combo();
  if(typeof confetti === "function") confetti({ particleCount: Math.min(30 + c, 120), spread: 70, origin: { y: .35 }, scalar: .9 });
}

// ===== タイムゲージ =====
// 単語を打つとたまる（FEVER中は多め・金の皿でボーナス）。ミスで少し減る。MAXで時間がのび、あふれた分は次に持ち越し。
// のばすたびに少しずつたまりにくくなる（最低でも半分の速さ）。
// モードごとの設定（gain=1語, fever=FEVER中, gold=金の皿の追加, miss=ミス時の減少, bonus=MAX時の延長秒, cap=時間の上限）
// 無限モードは上限なし。そのぶんゲージは多めにたまるが、時間をのばすたびに難しさがたまり、難しさが高いほどたまりにくくなる。
const CFG = {
  normal:  { gain: 10, fever: 15, gold: 10, miss: 10, bonus: 5, cap: 99 },
  sudden:  { gain: 10, fever: 15, gold: 10, miss: 10, bonus: 5, cap: 99 },
  endless: { gain: 25, fever: 35, gold: 15, miss: 10, bonus: 8, cap: Infinity }
};
let gauge = 0, gaugeLevel = 0;
let diffValue = 0;   // 無限モードの難しさ 0〜100（ゲージMAXで時間がのびるたびに増える）
const DIFF_STEP = 8;
function renderGauge(){
  $("gaugeFill").style.width = Math.min(100, gauge) + "%";
  $("timeGauge").classList.toggle("gauge-hot", gauge >= 80);
}
function resetGauge(){ gauge = 0; gaugeLevel = 0; renderGauge(); }
function addGauge(fever, gold){
  const c = CFG[mode];
  gauge += ((fever ? c.fever : c.gain) + (gold ? c.gold : 0)) * gaugeRate();
  if(gauge >= 100){ gauge -= 100; gaugeLevel++; extendTime(); }
  renderGauge();
}
function gaugeMiss(){ gauge = Math.max(0, gauge - CFG[mode].miss); renderGauge(); }

// ゲージのたまりやすさ（通常・一発勝負は最低でも半分、無限は難しさLvに応じて下がり続ける）
function gaugeRate(){
  return mode === "endless" ? Math.max(.1, 1 - .9 * diffValue / 100) : Math.max(.5, 1 - .1 * gaugeLevel);
}
function renderDiff(){
  $("diffLv").textContent = Math.round(diffValue);
  $("diffRate").textContent = "×" + gaugeRate().toFixed(2);
  const f = $("diffFill");
  f.style.width = diffValue + "%";
  f.style.background = "hsl(" + Math.round(47 - diffValue * .47) + ",90%,50%)";
}
function resetDiff(){ diffValue = 0; renderDiff(); }
// 時間がのびるたびに呼ぶ：難しさがたまり、青いゲージがたまりにくくなる
function addDiff(){
  diffValue = Math.min(100, diffValue + DIFF_STEP);
  const box = $("diffGauge"), r = box.getBoundingClientRect();
  floatText(diffValue >= 100 ? "難しさ MAX!" : "難しさ UP! " + Math.round(diffValue) + "%", r.left + r.width / 2, r.top - 4, "#b91c1c");
  box.animate([{ transform: "scale(1)" }, { transform: "scale(1.03,1.25)" }, { transform: "scale(1)" }], { duration: 320, easing: "ease-out" });
  renderDiff();
}
function extendTime(){
  const GAUGE_BONUS_SEC = CFG[mode].bonus;
  timeLeft = Math.min(CFG[mode].cap, timeLeft + GAUGE_BONUS_SEC);
  renderStats();
  const tb = $("time").parentElement, r = tb.getBoundingClientRect();
  popNumber($("time"));
  floatText("+" + GAUGE_BONUS_SEC + "秒", r.left + r.width / 2, r.top + 4, "#0369a1");
  bigText("TIME +" + GAUGE_BONUS_SEC, { color: "#0369a1", size: "min(64px,14vw)", top: "22%", sub: "ゲージMAX！ 時間がのびた", hold: 450 });
  $("timeGauge").animate([{ transform: "scale(1)" }, { transform: "scale(1.04,1.5)" }, { transform: "scale(1)" }], { duration: 320, easing: "ease-out" });
  tb.animate([{ boxShadow: "0 0 0 0 rgba(56,189,248,.9)" }, { boxShadow: "0 0 0 14px rgba(56,189,248,0)" }], { duration: 600 });
  SFX.timeup();
  if(mode === "endless") addDiff();
  if(typeof confetti === "function") confetti({ particleCount: 40, spread: 60, origin: { y: .2 }, colors: ["#38bdf8", "#22d3ee", "#34d399", "#ffffff"], scalar: .9 });
}

// クレーンが10皿をつかんだときのボーナス
function craneBonus(x, y){
  if(!running) return;
  score += 100;
  renderStats(); popNumber($("score"));
  bigText("10皿ゲット！", { color: "#0f766e", size: "min(56px,12vw)", top: "24%", sub: "クレーンボーナス +100", hold: 600 });
  burst(x, y, ["🍣","🍙","✨","🌟"], 18);
  floatText("+100", x, y - 10, "#0f766e");
  SFX.crane();
  if(typeof confetti === "function") confetti({ particleCount: 70, spread: 80, origin: { x: Math.min(.95, x / innerWidth), y: Math.max(.1, y / innerHeight) } });
}

// 3・2・1・GO!
async function countdown(token){
  const items = [["3", "#f59e0b"], ["2", "#f97316"], ["1", "#ef4444"], ["GO!", "#16a34a"]];
  for(const [txt, col] of items){
    if(token !== gen) return;
    const go = txt === "GO!";
    bigText(txt, { color: col, size: "min(120px,30vw)", top: "40%", hold: go ? 350 : 200 });
    go ? SFX.go() : SFX.tick();
    await wait(go ? 450 : 650);
  }
}

// 終了時の紙吹雪
function celebrate(sc, isNew){
  if(typeof confetti !== "function") return;
  const n = sc > 1800 ? 4 : sc > 1200 ? 3 : sc > 700 ? 2 : sc > 300 ? 1 : 0;
  for(let i = 0; i < n; i++){
    setTimeout(() => confetti({ particleCount: 90, spread: 75 + i * 10, origin: { x: Math.random() * .6 + .2, y: .55 } }), i * 350);
  }
  if(isNew || sc > 1800){
    setTimeout(() => confetti({ particleCount: 200, spread: 120, startVelocity: 45, origin: { y: .4 } }), n * 350 + 100);
  }
}

// 漢字が2文字以上つながる語の、1文字ごとの読みの割り当て（"漢字=かん|じ" の形）
const KANJI_SPLIT={};
`寿司=す|し 玉子=たま|ご 海老=え|び 烏賊=い|か 帆立=ほ|たて 穴子=あな|ご 雲丹=う|に 河童巻=かっ|ぱ|ま 平目=ひら|め
浅蜊=あ|さり 間八=かん|ぱち 河豚=ふ|ぐ 秋刀魚=さ|ん|ま 縁側=えん|がわ 手巻=て|ま 稲荷=いな|り 軍艦=ぐん|かん
海苔=の|り 山葵=わ|さび 湯呑=ゆ|のみ 愛想=あい|そ 回転=かい|てん 毎度=まい|ど 美味=お|い 美味=う|ま
枝豆=えだ|まめ 竹輪=ちく|わ 紫蘇=し|そ 蕎麦=そ|ば 豆腐=とう|ふ 玉葱=たま|ねぎ 胡瓜=きゅう|り 生姜=しょう|が
味噌汁=み|そ|しる 牡蠣=か|き 栄螺=さ|ざえ 海鞘=ほ|や 海鼠=な|まこ 海月=く|らげ 若布=わ|かめ 昆布=こん|ぶ
水雲=も|ずく 鮟鱇=あん|こう 太刀魚=た|ち|うお 伊勢海老=い|せ|え|び 刺身=さし|み 醤油=しょう|ゆ 味噌=み|そ
出汁=だ|し 寿司飯=す|し|めし 人参=にん|じん 大根=だい|こん 野菜=や|さい 茶碗=ちゃ|わん 大盛=おお|も
一人=ひと|り 二人=ふた|り 青海苔=あお|の|り 胡麻=ご|ま 柚子=ゆ|ず 酢橘=す|だち 鰹節=かつお|ぶし
寿司屋=す|し|や 魚屋=さかな|や 鯛焼=たい|や 岩魚=いわ|な 白魚=しろ|うお 南瓜=かぼ|ちゃ 牛蒡=ご|ぼう
蓮根=れん|こん 新香巻=しん|こ|ま 小鰭=こ|はだ 〆鯖=しめ|さば 蟹味噌=かに|み|そ 鉄火巻=てっ|か|ま
赤身=あか|み 平政=ひら|まさ 縞鯵=しま|あじ 金目鯛=きん|め|だい 喉黒=のど|ぐろ 柳葉魚=し|しゃ|も
鱈子=たら|こ 明太子=めん|たい|こ 筋子=すじ|こ 雲丹軍艦=う|に|ぐん|かん 北寄貝=ほっ|き|がい 螺貝=つぶ|がい
赤貝=あか|がい 鳥貝=とり|がい 海松貝=み|る|がい 青柳=あお|やぎ 蝦蛄=しゃ|こ 甘海老=あま|え|び
牡丹海老=ぼ|たん|え|び 車海老=くるま|え|び 桜海老=さくら|え|び 鱈場蟹=たら|ば|がに 烏賊素麺=い|か|そう|めん
槍烏賊=やり|い|か 墨烏賊=すみ|い|か 干瓢巻=かん|ぴょう|ま 太巻=ふと|ま 恵方巻=え|ほう|ま
寿司=ず|し 箱寿司=はこ|ず|し 鯖寿司=さば|ず|し 鉄火丼=てっ|か|どん 出汁巻=だ|し|ま 玉子焼=たま|ご|や
茶碗蒸=ちゃ|わん|む 干瓢=かん|ぴょう 玉握=ぎょく|にぎ 帆立貝=ほ|たて|がい 貝柱=かい|ばしら
赤海老=あか|え|び 白海老=しろ|え|び 海老天=え|び|てん 烏賊天=い|か|てん 玉子握=たま|ご|にぎ
稲荷寿司=いな|り|ず|し 海苔巻=の|り|ま 軍艦巻=ぐん|かん|ま 甘鯛=あま|だい 皮剥=かわ|はぎ 伊佐木=い|さ|き
黄肌鮪=き|はだ|まぐろ 雲丹丼=う|に|どん 海鮮丼=かい|せん|どん 天丼=てん|どん 親子丼=おや|こ|どん
牛丼=ぎゅう|どん 鰻丼=うな|どん 穴子丼=あな|ご|どん 玉子軍艦=たま|ご|ぐん|かん 納豆巻=なっ|とう|ま
納豆軍艦=なっ|とう|ぐん|かん 胡瓜巻=きゅう|り|ま 新香=しん|こ 沢庵=たく|あん 馳走様=ち|そう|さま
回転寿司=かい|てん|ず|し 茶漬=ちゃ|づ 唐揚=から|あ 餃子=ぎょう|ざ 団子=だん|ご 一品=いっ|ぴん
蟹汁=かに|じる 豚汁=とん|じる 河童=かっ|ぱ 鉄火=てっ|か 河豚刺=ふ|ぐ|さ 海鮮=かい|せん
新鮮鮪=しん|せん|まぐろ 贅沢握=ぜい|たく|にぎ 特上握=とく|じょう|にぎ 刺身盛=さし|み|も
鳥軍艦=とり|ぐん|かん 子軍艦=こ|ぐん|かん 鮪丼=まぐろ|どん 醤油漬=しょう|ゆ|づ 蒲焼=かば|や 塩焼=しお|や
鰤大根=ぶり|だい|こん 野菜天=や|さい|てん 今日=きょ|う 本日=ほん|じつ 海老天握=え|び|てん|にぎ 白焼=しら|や
味噌煮=み|そ|に 塩辛軍艦=しお|から|ぐん|かん 本鮪=ほん|まぐろ 南鮪=みなみ|まぐろ 会計=かい|けい
注文=ちゅう|もん 新鮮=しん|せん 自慢=じ|まん 鬢長鮪=びん|ちょう|まぐろ 醤油焼=しょう|ゆ|や
白身魚=しろ|み|ざかな 昆布〆=こ|ぶ|じめ 甲羅焼=こう|ら|や 寿司三昧=す|し|ざん|まい`.split(/\s+/).forEach(t=>{
  const [run,parts]=t.split("=");
  KANJI_SPLIT[run+"="+parts.replace(/\|/g,"")]=parts.split("|");
});

// 表示文字（漢字まじり）と読みを突き合わせて、漢字のかたまりごとに読みを割り当てる
const isKanjiCh=c=>/[㐀-鿿々〆]/.test(c);
function alignRuns(disp,reading){
  const runs=[];
  for(const ch of disp){
    const k=isKanjiCh(ch);
    if(runs.length&&runs[runs.length-1].k===k) runs[runs.length-1].t+=ch; else runs.push({k,t:ch});
  }
  const rd=normalizeKana(reading), res=[];
  function go(ri,p){
    if(ri===runs.length) return p===rd.length;
    const r=runs[ri];
    if(!r.k){
      const t=normalizeKana(r.t);
      if(!rd.startsWith(t,p)) return false;
      res[ri]=[p,p+t.length];
      return go(ri+1,p+t.length);
    }
    for(let e=p+1;e<=rd.length;e++){ res[ri]=[p,e]; if(go(ri+1,e)) return true; }
    return false;
  }
  return go(0,0)?runs.map((r,i)=>({k:r.k,t:r.t,a:res[i][0],b:res[i][1]})):null;
}

// u0〜u1：この文字（のかたまり）に対応する、かな入力の範囲
function mkSpan(text,u0,u1,parent){
  const sp=document.createElement("span");
  sp.className="kn";
  sp.textContent=text;
  parent.appendChild(sp);
  kanaParts.push({el:sp,u0,u1});   // かな u0〜u1-1 番目の入力に対応
  return sp;
}

function renderKana(w){
  const disp=w.disp||w.kana, reading=w.kana;
  const hasKanji=[...disp].some(isKanjiCh);
  const lens=tokensOf(normalizeKana(reading)).map(u=>u.length);   // かな1入力ぶんの文字数
  const offs=[0]; lens.forEach(n=>offs.push(offs[offs.length-1]+n));
  const el=$("kana");
  el.textContent="";
  kanaParts=[];
  const runs=alignRuns(disp,reading);
  const ok=!!runs&&runs.every(r=>offs.includes(r.a)&&offs.includes(r.b));

  if(!hasKanji){
    // かな・カナだけの語：1入力ごとに色変え（上は高さ合わせの空欄）
    const ruby=document.createElement("ruby");
    if(ok&&disp.length===reading.length) lens.forEach((n,u)=>mkSpan(disp.slice(offs[u],offs[u]+n),u,u+1,ruby));
    else ruby.appendChild(document.createTextNode(disp));
    const rt=document.createElement("rt"); rt.textContent=" ";
    ruby.appendChild(rt); el.appendChild(ruby);
    return;
  }

  if(ok){
    for(const r of runs){
      const ua=offs.indexOf(r.a), ub=offs.indexOf(r.b);
      if(!r.k){
        for(let u=ua;u<ub;u++) mkSpan(r.t.slice(offs[u]-r.a,offs[u]-r.a+lens[u]),u,u+1,el);
      } else {
        // 漢字：1文字ごとに、その文字の読みを打ち終えたら色が変わる（上のふりがなは1入力ごと）
        const chars=[...r.t];
        const split=chars.length>1?KANJI_SPLIT[r.t+"="+normalizeKana(reading).slice(r.a,r.b)]:null;
        let bounds=null;
        if(split&&split.length===chars.length){
          let pos=r.a; const bs=[];
          for(const p of split){ bs.push([pos,pos+p.length]); pos+=p.length; }
          if(pos===r.b&&bs.every(([x,y])=>offs.includes(x)&&offs.includes(y))) bounds=bs;
        }
        const groups=bounds?chars.map((ch,i)=>({t:ch,a:bounds[i][0],b:bounds[i][1]})):[{t:r.t,a:r.a,b:r.b}];
        for(const g of groups){
          const u0=offs.indexOf(g.a), u1=offs.indexOf(g.b);
          const ruby=document.createElement("ruby");
          mkSpan(g.t,u0,u1,ruby);
          const rt=document.createElement("rt"); rt.className="yomi";
          for(let u=u0;u<u1;u++) mkSpan(reading.slice(offs[u],offs[u]+lens[u]),u,u+1,rt);
          ruby.appendChild(rt); el.appendChild(ruby);
        }
      }
    }
  } else {
    // 割り当てできなかった場合は、単語全体をひとかたまりとして扱う
    const ruby=document.createElement("ruby");
    mkSpan(disp,0,lens.length,ruby);
    const rt=document.createElement("rt"); rt.className="yomi";
    lens.forEach((n,u)=>mkSpan(reading.slice(offs[u],offs[u]+n),u,u+1,rt));
    ruby.appendChild(rt); el.appendChild(ruby);
  }
}

// 打ったローマ字の文字数に比例して、各文字を左から塗っていく
function updateKanaProgress(d,t){
  const bs=d.b;
  kanaParts.forEach(p=>{
    const start=p.u0===0?0:bs[p.u0-1], end=bs[p.u1-1];
    let f=end>start?(t-start)/(end-start):0;
    f=Math.max(0,Math.min(1,f));
    p.el.style.setProperty("--p",(f*100).toFixed(1)+"%");
    p.el.classList.toggle("done",f>=1);
  });
}

function nextWord(serverWord){
  if(serverWord&&typeof serverWord.kana==="string") current=serverWord;
  else {
    if(!queue.length) queue=[...WORD_BANK[selected]].sort(()=>Math.random()-.5);
    current=queue.pop();
  }
  acceptedDetail=variantsDetailed(current.kana);
  accepted=acceptedDetail.map(d=>d.s);
  typed="";
  
  renderKana(current);
  updateTypingView();

  const pb = $("promptBox");
  pb.classList.remove("pop-in");
  void pb.offsetWidth;
  pb.classList.add("pop-in");
}

function renderStats(){
  $("time").textContent=timeLeft;
  const tb=$("timeBar");
  tb.style.width=Math.min(100,Math.max(0,timeLeft/60*100))+"%";
  tb.style.background=timeLeft<=10?"#dc2626":"";
  $("score").textContent=score;
  $("miss").textContent=miss;
  $("combo").textContent=combo;
  const fever=combo>=10;
  document.body.classList.toggle("fever-on",fever&&running);
  $("combo").parentElement.classList.toggle("fever-box",fever);
  $("promptBox").classList.toggle("prompt-fever",fever);
  $("time").parentElement.classList.toggle("time-warn",running&&timeLeft<=10);
}

async function startGame(){
  clearInterval(timer);
  running=false;
  timeLeft=60;
  score=miss=combo=maxCombo=completed=0;
  resetGauge();
  resetDiff();
  abortEffects();
  const token=gen;

  $("menu").classList.add("hidden");
  $("result").classList.add("hidden");
  $("game").classList.remove("result-mode");
  $("game").classList.remove("hidden");

  queue=[];
  nextWord();
  renderStats();
  $("typing").value="";
  $("typing").focus();

  // 3・2・1・GO! の間は単語をうっすら表示
  $("promptBox").style.opacity=".35";
  await countdown(token);
  if(token!==gen) return;
  $("promptBox").style.opacity="";
  sushiServerSession=null;
  try{
    await ensureSushiRanking();
    const opened=await requestSushiOnline("sushi_start",{mode:mode,level:selected});
    if(!opened||!opened.sessionId||!opened.nonce||!opened.currentWord) throw new Error("サーバーから開始情報を取得できませんでした。");
    sushiServerSession={sessionId:opened.sessionId,nonce:opened.nonce};
    syncSushiSnapshot(opened);
    nextWord(opened.currentWord);
    setSushiRankingStatus("サーバーが単語・正答・得点を検証中です。",false);
  }catch(error){
    sushiServerSession=null;
    setSushiRankingStatus("サーバー認証を利用できないため、今回のプレイはランキング対象外です。",true);
  }

  running=true;
  $("typing").focus();
  timer=setInterval(()=>{
    timeLeft--;
    if(timeLeft<=10&&timeLeft>0) SFX.tick();
    renderStats();
    if(timeLeft<=0) finishGame();
  },1000);
}

function getRank(sc){
  if(mode==="endless") sc=sc/3;   // 無限モードは長く遊べるぶん、基準を3倍に
  if(sc > 1800) return "🍣 寿司神（タイピングマスター）";
  if(sc > 1200) return "🍱 大将クラス";
  if(sc > 700) return "🍤 一人前職人";
  if(sc > 300) return "🍵 見習い職人";
  return "🥚 ひよこ職人";
}

function finishGame(reason){
  if(!running) return;
  running=false;
  clearInterval(timer);
  renderStats();
  SFX.end();
  if(reason==="miss") bigText("MISS!",{color:"#b91c1c",size:"min(110px,22vw)",top:"40%",sub:"一発勝負 終了…",hold:800});
  else if(mode==="sudden") bigText("NO MISS!",{color:"#047857",size:"min(110px,22vw)",top:"40%",sub:"ノーミスで走りきった！",hold:800});
  else bigText("TIME UP!",{color:"#b91c1c",size:"min(110px,22vw)",top:"40%",hold:800});
  const token=gen;

  setTimeout(()=>{
    if(token!==gen) return;
    // お皿・クレーン・レールは止めない（残りの皿もそのまま流れていく）
    $("game").classList.add("result-mode");   // ゲーム画面は見せたまま、結果画面を上に重ねる
    $("result").classList.remove("hidden");

    $("finalScore").textContent=score;
    $("finalMiss").textContent=miss;
    $("finalCombo").textContent=maxCombo;
    $("finalCount").textContent=completed;
    $("rankTitle").textContent=getRank(score);

    // ベストスコア（このブラウザに保存）
    const key=(mode==="normal"?"sushiBest_":"sushiBest_"+mode+"_")+selected;
    const label=(mode==="normal"?"":modeNames[mode]+" ")+levelNames[selected]+"コース";
    $("resultTitle").textContent=mode==="sudden"?(reason==="miss"?"ミスで終了！":"ノーミスクリア！！"):"おつかれさまでした！";
    let best=0;
    try{ best=+localStorage.getItem(key)||0; }catch(e){}
    const isNew=score>best&&score>0;
    if(isNew){ try{ localStorage.setItem(key,String(score)); }catch(e){} }
    $("recordInfo").textContent=(isNew
      ? `🎉 NEW RECORD！（${label} ベスト更新）`
      : `${label} ベスト: ${best}`)+(mode==="endless"?` ／ 難しさ ${Math.round(diffValue)}% まで到達`:"");

    if(sushiServerSession) void finishSushiSession();
    else setSushiRankingStatus("サーバー検証のないプレイはランキングに登録されません。",true);
    celebrate(score,isNew);
  },1300);
}

function showMenu(){
  running=false;
  clearInterval(timer);
  abortEffects();
  $("result").classList.add("hidden");
  $("game").classList.remove("result-mode");
  $("game").classList.add("hidden");
  $("menu").classList.remove("hidden");
}

function updateTypingView(){
  $("typed").textContent=typed;
  const d=acceptedDetail.find(x=>x.s.startsWith(typed))||acceptedDetail[0]||{s:"",b:[]};
  updateKanaProgress(d,typed.length);
  const rest=d.s.slice(typed.length);
  // 次に打つ1文字だけ目立たせる（文字は a-z と - のみ）
  $("remaining").innerHTML=rest?`<span class="next-key">${rest[0]}</span>${rest.slice(1)}`:"";
  fitPrompt();
}

// 長い単語でも折り返さず、枠の幅に収まるまで文字サイズを自動で小さくする
function fitEl(el,max,min,avail){
  let size=max;
  el.style.fontSize=size+"px";
  while(size>min && el.scrollWidth>avail){ size--; el.style.fontSize=size+"px"; }
}
function fitPrompt(){
  const pb=$("promptBox");
  if(!pb||!pb.offsetWidth) return;
  const cs=getComputedStyle(pb);
  const avail=pb.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)-2;
  if(avail<=0) return;
  const wide=pb.clientWidth >= 500;
  fitEl($("kana"),wide?48:30,13,avail);
  fitEl($("romajiBox"),wide?30:20,10,avail);
}
window.addEventListener("resize",()=>{fitPrompt();fitGameStage();});

/* 全画面の切替時は古い画面座標のクレーンを破棄して位置を取り直す */
function resetCranePosition(){
  craneEpoch++;
  document.querySelectorAll(".crane-root").forEach(el=>el.remove());
  craneActive=false;
  isCraneBusy=false;
  requestAnimationFrame(()=>{fitPrompt();fitGameStage();beltGeom();});
}
document.addEventListener("fullscreenchange",resetCranePosition);
document.addEventListener("webkitfullscreenchange",resetCranePosition);
if(document.fonts&&document.fonts.ready) document.fonts.ready.then(()=>{fitPrompt();fitGameStage();});
requestAnimationFrame(fitGameStage);
/* 通常表示は850pxのプレイヤー枠内でゲームだけを小さく中央配置。全画面も中央に配置 */
function fitGameStage(){
  const app=$("game-app"), stage=$("game-stage");
  if(!app||!stage) return;
  const baseWidth=850;
  const available=Math.max(1,app.clientWidth);
  const fullscreen=!!(document.fullscreenElement || document.webkitFullscreenElement);
  const widthScale=available/baseWidth;
  const heightScale=fullscreen ? Math.max(.35,(window.innerHeight-110)/Math.max(1,stage.offsetHeight)) : 1;
  const scale=Math.min(widthScale,1,heightScale);
  const offset=Math.max(0,(available-baseWidth*scale)/2);
  stage.style.transform="translateX("+offset+"px) scale("+scale+")";
  app.style.height=(stage.offsetHeight*scale+(fullscreen?58:52))+"px";
}
/* ブラウザ全体ではなく、実際のゲーム枠の幅変化に追従 */
if("ResizeObserver" in window){
  const gameSizeObserver=new ResizeObserver(()=>{
    fitPrompt();
    beltGeom();
    fitGameStage();
  });
  const gameRoot=$("game-app");
  const promptRoot=$("promptBox");
  const conveyorRoot=$("conveyor");
  if(gameRoot) gameSizeObserver.observe(gameRoot);
  const stageRoot=$("game-stage");
  if(stageRoot) gameSizeObserver.observe(stageRoot);
  if(promptRoot) gameSizeObserver.observe(promptRoot);
  if(conveyorRoot) gameSizeObserver.observe(conveyorRoot);
}

function processKey(key){
  if(!running||!current||sushiSubmitting) return;

  if(key==="Backspace"){
    typed=typed.slice(0,-1);
    updateTypingView();
    return;
  }

  if(!/^[a-z-]$/i.test(key)) return;

  const candidate=(typed+key.toLowerCase());

  if(accepted.some(v=>v.startsWith(candidate))){
    typed=candidate;
    updateTypingView();
    SFX.key();

    if(accepted.includes(typed)){
      if(sushiServerSession){ void submitSushiWord(typed); return; }
      const fever=combo>=10;
      const gold=Math.random()<.1;
      let gain=10+Math.min(combo,20);
      if(fever) gain*=2;
      if(gold) gain+=50;
      score+=gain;
      combo++;
      maxCombo=Math.max(maxCombo,combo);
      completed++;
      addGauge(fever,gold);

      wordFx(gain,gold,fever);
      addPlate(gold);
      renderStats();
      popNumber($("score"));
      popNumber($("combo"));
      if(MILESTONES[combo]) comboMilestone(combo);
      nextWord();
    }
  } else {
    if(sushiServerSession) void submitSushiMiss();
    const wasFever=combo>=10;
    miss++;
    combo=0;
    renderStats();
    gaugeMiss();
    missFx(wasFever);
    if(mode==="sudden") finishGame("miss");   // 一発勝負：1ミスで即終了
  }
}

$("typing").addEventListener("keydown", e=>{
  if(e.key==="Backspace"){
    e.preventDefault();
    processKey("Backspace");
  } else if(e.key.length===1){
    e.preventDefault();
    processKey(e.key);
  }
});

$("start").addEventListener("click", startGame);
$("again").addEventListener("click", startGame);
$("back").addEventListener("click", showMenu);
$("typing").addEventListener("blur", ()=>{ if(running) setTimeout(()=>$("typing").focus(), 0); });
$("sound").addEventListener("mousedown", e=>e.preventDefault());
$("sound").addEventListener("click", ()=>{
  soundOn = !soundOn;
  $("sound").textContent = soundOn ? "🔊" : "🔇";
  if(soundOn) SFX.key();
});

// Esc：プレイ中・結果画面からコース選択に戻る（記録は保存しない）
document.addEventListener("keydown", e=>{
  if(e.key!=="Escape") return;
  if(!$("game").classList.contains("hidden")||!$("result").classList.contains("hidden")){
    e.preventDefault();
    showMenu();
  }
});
$("quit").addEventListener("mousedown", e=>e.preventDefault());
$("quit").addEventListener("click", showMenu);

document.addEventListener("keydown", e=>{
  if(e.key!=="Enter") return;
  if(!running && !$("menu").classList.contains("hidden")){
    e.preventDefault();
    startGame();
  } else if(!running && !$("result").classList.contains("hidden")){
    e.preventDefault();
    startGame();
  }
});

$("score").style.display = $("combo").style.display = "inline-block";
updateBank();
chooseMode("normal");

/* 全画面ボタンはゲーム本体だけを対象にする */
(()=>{
  const button=document.getElementById("fullscreenButton");
  const target=document.getElementById("game-app");
  if(!button || !target) return;
  const refresh=()=>{
    const active=document.fullscreenElement || document.webkitFullscreenElement;
    button.textContent=active ? "⤢ 全画面を終了" : "⛶ 全画面";
    button.setAttribute("aria-label",active ? "全画面を終了" : "全画面表示");
  };
  button.addEventListener("click",async(event)=>{
    event.preventDefault();
    event.stopPropagation();
    try{
      const active=document.fullscreenElement || document.webkitFullscreenElement;
      if(active){
        if(document.exitFullscreen) await document.exitFullscreen();
        else if(document.webkitExitFullscreen) document.webkitExitFullscreen();
        else throw new Error("fullscreen exit unavailable");
        return;
      }
      if(target.requestFullscreen) await target.requestFullscreen({navigationUI:"hide"});
      else if(target.webkitRequestFullscreen) target.webkitRequestFullscreen();
      else {
        const game=document.getElementById("game-app");
        if(game && game.requestFullscreen) await game.requestFullscreen();
        else if(game && game.webkitRequestFullscreen) game.webkitRequestFullscreen();
        else throw new Error("fullscreen unavailable");
      }
    }catch(error){
      button.textContent="全画面にできません";
      setTimeout(refresh,2200);
    }
  });
  document.addEventListener("fullscreenchange",()=>{refresh();requestAnimationFrame(()=>{if(window.fitGameStage) window.fitGameStage();});});
  document.addEventListener("webkitfullscreenchange",()=>{refresh();requestAnimationFrame(()=>{if(window.fitGameStage) window.fitGameStage();});});
  refresh();
})();

(function(){function fit(){try{var meta=document.querySelector('meta[name=\"kuro-game-frame\"]'),m=meta&&meta.content.match(/(\d+)x(\d+)/),tw=m?+m[1]:960,th=m?+m[2]:540,b=document.body,d=document.documentElement;if(!b)return;b.style.transform='none';b.style.width='auto';b.style.height='auto';var cw=Math.max(tw,b.scrollWidth,d.scrollWidth),ch=Math.max(th,b.scrollHeight,d.scrollHeight),scale=Math.min(1,tw/Math.max(1,cw),th/Math.max(1,ch));if(scale<.999){b.style.width=cw+'px';b.style.height=ch+'px';b.style.transformOrigin='top left';b.style.transform='scale('+scale+')';d.style.overflow='hidden';b.dataset.kuroAutoFit='1';}else{b.style.transform='';b.style.width='';b.style.height='';d.style.overflow='';delete b.dataset.kuroAutoFit;}}catch(e){console.warn('KURO auto-fit:',e);}}if(document.readyState==='complete')setTimeout(fit,60);else window.addEventListener('load',function(){setTimeout(fit,60)});window.addEventListener('resize',function(){setTimeout(fit,80)});})();

const SUSHI_STUDIO_GAME_ID = "5c1e658b-f6d3-412a-8b97-61d2c0457e95";
let sushiRankingInitPromise = null;
let sushiRankingKuroId = null;
let sushiServerSession=null;
let sushiSubmitting=false;
let sushiActionChain=Promise.resolve();
function sushiRankingMode(){const m=document.querySelector(".mode-card.selected")?.dataset.mode||"normal";const l=document.querySelector(".level-card.selected")?.dataset.level||"beginner";return m+"_"+l;}
function encodeSushiProxyBase64(value){return btoa(unescape(encodeURIComponent(value)));}
function decodeSushiProxyBase64(value){
  const binary=atob(value||"");const bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function requestSushiOnline(action,data={}){
  return new Promise((resolve,reject)=>{
    const requestId="sushi-"+(crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(36).slice(2));
    const timer=setTimeout(()=>{window.removeEventListener("message",onMessage);reject(new Error("サーバー通信がタイムアウトしました。"));},18000);
    function onMessage(event){
      if(event.source!==window.parent||!event.data||event.data.type!=="kuro-online-proxy-response"||event.data.requestId!==requestId)return;
      clearTimeout(timer);window.removeEventListener("message",onMessage);
      if(event.data.error){reject(new Error(String(event.data.error)));return;}
      const response=event.data.response||{};
      let payload={};
      try{payload=JSON.parse(decodeSushiProxyBase64(response.bodyBase64||""));}
      catch(error){reject(new Error("サーバーの応答を読み取れませんでした。"));return;}
      const status=Number(response.status)||502;
      if(status<200||status>=300||payload.error){reject(new Error(payload.error||"サーバー通信に失敗しました。"));return;}
      resolve(payload);
    }
    window.addEventListener("message",onMessage);
    window.parent.postMessage({
      type:"kuro-online-proxy-request",requestId,path:"/functions/v1/kurogames-online",method:"POST",
      headers:{"Content-Type":"application/json"},
      bodyBase64:encodeSushiProxyBase64(JSON.stringify({gameId:"5c1e658b-f6d3-412a-8b97-61d2c0457e95",action,...data}))
    },"*");
  });
}
function enqueueSushiAction(callback){
  const task=sushiActionChain.catch(()=>{}).then(callback);
  sushiActionChain=task.catch(()=>{});
  return task;
}
function syncSushiSnapshot(result){
  score=Number(result.score)||0;miss=Number(result.miss)||0;combo=Number(result.combo)||0;
  maxCombo=Number(result.maxCombo)||0;completed=Number(result.completed)||0;
  gauge=Number(result.gauge)||0;gaugeLevel=Number(result.gaugeLevel)||0;diffValue=Number(result.diffValue)||0;
  if(Number.isFinite(Number(result.timeLeft)))timeLeft=Number(result.timeLeft);
  renderStats();renderGauge();renderDiff();
}
function submitSushiWord(answer){
  if(!sushiServerSession||sushiSubmitting)return;
  sushiSubmitting=true;
  const session=sushiServerSession;
  void enqueueSushiAction(async()=>{
    if(session!==sushiServerSession)return;
    const result=await requestSushiOnline("sushi_word",{sessionId:session.sessionId,nonce:session.nonce,answer});
    if(session!==sushiServerSession)return;
    if(!result||!result.nonce||!result.currentWord)throw new Error("サーバーの回答結果が正しくありません。");
    session.nonce=result.nonce;syncSushiSnapshot(result);
    wordFx(Number(result.gain)||0,result.gold===true,result.fever===true);
    addPlate(result.gold===true);
    popNumber($("score"));popNumber($("combo"));
    if(MILESTONES[combo])comboMilestone(combo);
    nextWord(result.currentWord);
    if(timeLeft<=0)finishGame();
  }).catch(error=>{
    setSushiRankingStatus(error&&error.message?error.message:"サーバーの採点に失敗しました。",true);
    typed="";updateTypingView();
  }).finally(()=>{sushiSubmitting=false;});
}
function submitSushiMiss(){
  if(!sushiServerSession)return;
  const session=sushiServerSession;
  void enqueueSushiAction(async()=>{
    if(session!==sushiServerSession)return;
    const result=await requestSushiOnline("sushi_miss",{sessionId:session.sessionId,nonce:session.nonce});
    if(session!==sushiServerSession)return;
    if(!result||!result.nonce)throw new Error("サーバーのミス判定を取得できませんでした。");
    session.nonce=result.nonce;syncSushiSnapshot(result);
  }).catch(error=>setSushiRankingStatus(error&&error.message?error.message:"ミス判定を同期できませんでした。",true));
}
function finishSushiSession(){
  if(!sushiServerSession)return;
  const session=sushiServerSession;
  void enqueueSushiAction(async()=>{
    if(session!==sushiServerSession)return;
    const result=await requestSushiOnline("sushi_finish",{sessionId:session.sessionId,nonce:session.nonce});
    if(session!==sushiServerSession)return;
    sushiServerSession=null;
    if(result&&result.recorded)setSushiRankingStatus("サーバー検証済みスコアをランキングに登録しました。",false);
    else setSushiRankingStatus("今回の記録は0点のためランキング対象外です。",false);
  }).catch(error=>setSushiRankingStatus(error&&error.message?error.message:"サーバーで記録を確定できませんでした。",true));
}

async function ensureSushiRanking(){if(!window.KuroGames)throw new Error("オンラインランキングSDKを読み込めませんでした。");if(!sushiRankingInitPromise){sushiRankingInitPromise=window.KuroGames.init({gameId:SUSHI_STUDIO_GAME_ID}).then(async config=>{if(!config.features||config.features.ranking!==true)throw new Error("ランキング機能が無効です。Studioのオンライン設定を確認してください。");try{sushiRankingKuroId=await window.KuroGames.auth.getKuroId();}catch(e){}return config;}).catch(error=>{sushiRankingInitPromise=null;throw error;});}return sushiRankingInitPromise;}
function setSushiRankingStatus(message,isError){const el=document.getElementById("sushiRankingStatus");if(!el)return;el.textContent=message;el.classList.toggle("text-red-700",!!isError);el.classList.toggle("text-stone-600",!isError);}
function renderSushiRanking(rows){const list=document.getElementById("sushiRankingList");list.replaceChildren();if(!rows||!rows.length){const li=document.createElement("li");li.className="text-sm text-stone-600 py-3 text-center";li.textContent="まだランキング記録がありません。最初のランカーを目指そう！";list.appendChild(li);return;}rows.forEach(row=>{const li=document.createElement("li");li.className="sushi-ranking-row"+(sushiRankingKuroId&&row.user&&row.user.kuroId===sushiRankingKuroId?" is-me":"");const place=document.createElement("span");place.className="sushi-ranking-place";place.textContent=Number(row.rank)===1?"🥇":Number(row.rank)===2?"🥈":Number(row.rank)===3?"🥉":String(row.rank);const name=document.createElement("span");name.className="sushi-ranking-name";name.textContent=(row.user&&(row.user.display_name||row.user.username))||"プレイヤー";const points=document.createElement("span");points.className="sushi-ranking-score";points.textContent=Number(row.score||0).toLocaleString("ja-JP")+" 点";li.append(place,name,points);list.appendChild(li);});}
async function loadSushiRanking(){setSushiRankingStatus("ランキングを読み込み中…");try{await ensureSushiRanking();const rows=await window.KuroGames.ranking.get({mode:sushiRankingMode(),limit:100});renderSushiRanking(rows);setSushiRankingStatus("最新ランキングを表示中です。自分の記録は黄色で表示されます。");}catch(error){setSushiRankingStatus(error&&error.message?error.message:"ランキングを取得できませんでした。KUROアカウントでログインしているか確認してください。",true);}}
async function submitSushiRanking(state){const scoreValue=Number(state&&state.score);if(!Number.isSafeInteger(scoreValue)||scoreValue<=0)return;try{await ensureSushiRanking();await window.KuroGames.ranking.submit(Math.floor(scoreValue),{mode:sushiRankingMode(),metadata:{level:state.selected,gameMode:state.mode,completed:state.completed,maxCombo:state.maxCombo,miss:state.miss}});document.getElementById("sushiRankingPanel").classList.remove("hidden");document.getElementById("sushiRankingToggle").textContent="🏆 ランキングを更新";await loadSushiRanking();setSushiRankingStatus("スコアを登録しました！");}catch(error){setSushiRankingStatus(error&&error.message?error.message:"スコアを登録できませんでした。",true);}}
document.getElementById("sushiRankingToggle").addEventListener("click",()=>{const panel=document.getElementById("sushiRankingPanel");panel.classList.remove("hidden");panel.setAttribute("aria-modal","true");panel.setAttribute("role","dialog");void loadSushiRanking();});
document.getElementById("sushiRankingRefresh").addEventListener("click",()=>void loadSushiRanking());

(function(){const b=document.getElementById("sushiRankingToggleMenu");const p=document.getElementById("sushiRankingPanel");if(b&&p){b.addEventListener("click",function(){const t=document.getElementById("sushiRankingToggle");if(t)t.click();else p.classList.toggle("hidden");});}const close=document.createElement("button");close.type="button";close.textContent="✕ 閉じる";close.className="w-full mt-4 py-3 rounded-xl bg-stone-800 text-white font-black";close.addEventListener("click",()=>p&&p.classList.add("hidden"));if(p&&!p.querySelector("[data-ranking-close]")){close.dataset.rankingClose="1";p.appendChild(close);}if(p){p.addEventListener("click",e=>e.stopPropagation());document.addEventListener("keydown",e=>{if(e.key==="Escape")p.classList.add("hidden");});}})();