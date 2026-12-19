import type { Connection, RowDataPacket } from 'mysql2/promise';

interface TopicRule {
  slug: string;
  jaPatterns: RegExp;
  enViPatterns: RegExp;
}

const TOPIC_RULES: TopicRule[] = [
  {
    slug: 'food_drink',
    jaPatterns:
      /[食飲飯米茶酒肉魚菜果味甘辛塩糖麺汁鍋焼煮揚炒蒸呑]|パン|コーヒー|ビール|ワイン|ジュース|ケーキ|ミルク|バター|チーズ|レストラン|カフェ|ランチ|メニュー|キッチン|スープ|サラダ|カレー|ラーメン|寿司|弁当|朝食|昼食|夕食|料理|台所|野菜|果物|お菓子|おやつ|牛乳|卵|醤油|味噌|豆腐|刺身|焼肉|定食|食堂|喫茶|満腹|空腹|喉/,
    enViPatterns:
      /\b(food|eat|eating|drink|drinking|meal|breakfast|lunch|dinner|cook|cooking|dish|cuisine|rice|bread|noodle|soup|meat|beef|pork|chicken|fish|vegetable|fruit|apple|orange|banana|tea|coffee|beer|wine|alcohol|milk|water|juice|cake|sugar|salt|sweet|sour|bitter|spicy|delicious|tasty|hungry|thirsty|restaurant|cafe|kitchen|menu|recipe|bake|boil|fry|taste|flavor|snack|ăn|uống|cơm|món ăn|ẩm thực|đồ ăn|đồ uống|nấu ăn|nhà hàng|trái cây|rau|thịt|cá|bánh|trà|cà phê|rượu|bia|ngọt|mặn|cay|đắng|ngon|bữa sáng|bữa trưa|bữa tối|nhà bếp)\b/i,
  },
  {
    slug: 'study_school',
    jaPatterns:
      /学校|大学|高校|中学|小学|勉強|学習|授業|講義|試験|受験|合格|不合格|卒業|入学|留学|先生|教師|教授|生徒|学生|教室|図書館|宿題|予習|復習|辞書|教科書|参考書|筆記|鉛筆|万年筆|黒板|成績|単位|論文|研究|実験|知識|教育|文法|単語|漢字|発音|翻訳|通訳|質問|解答|問題集|テスト|ノート|ペン|クラス|ゼミ|キャンパス|科学|数学|物理|化学|地理|文学|専攻|学科/,
    enViPatterns:
      /\b(study|studying|school|university|college|student|pupil|teacher|professor|instructor|lesson|lecture|class|classroom|exam|examination|test|quiz|homework|assignment|textbook|dictionary|library|graduate|graduation|enroll|scholarship|research|experiment|thesis|paper|knowledge|education|grammar|vocabulary|kanji|pronunciation|translate|translation|mathematics|science|physics|chemistry|academic|learn|learning|học tập|trường học|đại học|học sinh|sinh viên|giáo viên|giảng viên|bài học|kỳ thi|kiểm tra|bài tập|thư viện|từ điển|sách giáo khoa|nghiên cứu|tốt nghiệp|kiến thức|ngữ pháp|từ vựng|học hỏi)\b/i,
  },
  {
    slug: 'travel_transport',
    jaPatterns:
      /旅行|観光|出張|空港|飛行|電車|鉄道|新幹線|地下鉄|汽車|自動車|自転車|列車|船舶|港|駅|切符|乗車|下車|乗換|運転|駐車|交通|道路|高速|信号|横断|橋|地図|案内|旅館|宿泊|予約|出発|到着|帰国|出国|入国|パスポート|ビザ|ホテル|タクシー|バス|トラック|オートバイ|ツアー|ガイド|スーツケース|荷物|席|指定席|自由席|運賃|定期券|改札|ホーム|踏切|渋滞|事故|船|舟|航海|航空/,
    enViPatterns:
      /\b(travel|trip|journey|tour|tourism|tourist|sightseeing|airport|airplane|flight|train|subway|railway|station|bus|taxi|car|automobile|bicycle|bike|ship|boat|ferry|port|harbor|ticket|fare|passport|visa|hotel|inn|luggage|baggage|suitcase|map|road|street|highway|bridge|traffic|signal|drive|driving|driver|parking|depart|departure|arrive|arrival|transfer|platform|seat|vehicle|transport|transportation|du lịch|giao thông|sân bay|máy bay|tàu điện|nhà ga|xe buýt|ô tô|xe đạp|thuyền|tàu thủy|vé xe|vé tàu|khách sạn|bản đồ|đường phố|lái xe|khởi hành|đến nơi|hành lý|chuyến đi|hộ chiếu)\b/i,
  },
  {
    slug: 'people_family',
    jaPatterns:
      /家族|両親|父母|父親|母親|お父|お母|兄弟|姉妹|お兄|お姉|弟|妹|祖父|祖母|孫|夫婦|夫|妻|主人|奥さん|子供|息子|娘|赤ん坊|親戚|友達|友人|親友|仲間|恋人|彼氏|彼女|結婚|離婚|婚約|出産|育児|人間|人物|男性|女性|大人|老人|若者|身体|体|頭|顔|目|耳|鼻|口|歯|首|肩|腕|手|指|胸|腹|腰|背中|足|脚|膝|血|骨|皮膚|肌|心臓|胃|脳|健康|病気|風邪|熱|痛|医者|医師|看護|病院|薬|治療|手術|診察|健康診断|怪我|身長|体重|年齢/,
    enViPatterns:
      /\b(family|parent|parents|father|mother|dad|mom|brother|sister|sibling|grandfather|grandmother|grandchild|husband|wife|spouse|child|children|son|daughter|baby|relative|friend|companion|neighbor|lover|boyfriend|girlfriend|marriage|marry|wedding|divorce|person|human|people|man|woman|adult|elderly|youth|body|head|face|eye|ear|nose|mouth|tooth|teeth|neck|shoulder|arm|hand|finger|chest|stomach|back|leg|foot|blood|bone|skin|heart|brain|health|healthy|sick|ill|illness|disease|cold|fever|pain|headache|doctor|nurse|hospital|clinic|medicine|drug|treatment|surgery|injury|patient|gia đình|bố|mẹ|cha|anh trai|chị gái|em trai|em gái|ông bà|vợ|chồng|con cái|bạn bè|người thân|kết hôn|con người|cơ thể|sức khỏe|bệnh viện|bác sĩ|y tá|thuốc|điều trị|ốm|đau|bệnh)\b/i,
  },
  {
    slug: 'time_nature',
    jaPatterns:
      /時間|時刻|時計|今日|昨日|明日|今週|先週|来週|今月|先月|来月|今年|去年|来年|毎日|毎週|毎月|毎年|朝|昼|夕方|夜|深夜|午前|午後|週末|平日|休日|祝日|季節|春夏秋冬|春|夏|秋|冬|天気|気候|気温|湿度|晴れ|曇り|雨|大雨|小雨|雪|風|台風|雷|霧|虹|空|太陽|月|星|地球|宇宙|自然|環境|山|川|海|湖|池|島|森|林|木|草|花|桜|葉|根|種|土|石|岩|砂|火|水|空気|動物|犬|猫|鳥|虫|魚|馬|牛|豚|羊|象|猿|熊|鹿|狼|蛇|蛙|蝶|蟻|蜂|植物|森林|海岸|砂漠|火山|地震|洪水|津波|生態|温暖化|世紀|時代|瞬間|期間|期限|予定|日程|カレンダー/,
    enViPatterns:
      /\b(time|hour|minute|second|clock|watch|today|yesterday|tomorrow|week|month|year|century|era|morning|noon|afternoon|evening|night|midnight|weekend|holiday|season|spring|summer|autumn|fall|winter|weather|climate|temperature|sunny|cloudy|rain|rainy|snow|wind|storm|typhoon|thunder|lightning|fog|rainbow|sky|sun|moon|star|earth|planet|universe|nature|natural|environment|mountain|river|sea|ocean|lake|pond|island|forest|woods|tree|grass|flower|cherry blossom|leaf|seed|soil|stone|rock|sand|animal|dog|cat|bird|insect|horse|cow|plant|earthquake|volcano|flood|tsunami|thời gian|đồng hồ|hôm nay|hôm qua|ngày mai|tuần|tháng|năm|buổi sáng|buổi trưa|buổi tối|mùa xuân|mùa hạ|mùa thu|mùa đông|thời tiết|khí hậu|nắng|mưa|tuyết|gió|bão|bầu trời|mặt trời|mặt trăng|ngôi sao|thiên nhiên|môi trường|núi|sông|biển|hồ|rừng|cây|hoa|động vật|thực vật|động đất)\b/i,
  },
  {
    slug: 'feelings_state',
    jaPatterns:
      /気持|感情|気分|心理|精神|嬉し|悲し|怒|楽し|怖|恐|驚|恥|寂し|淋し|優し|親切|厳し|好き|嫌い|愛|恋|夢|希望|安心|心配|不安|緊張|感動|感謝|後悔|満足|不満|退屈|面白|つまらな|懐かし|羨まし|嫉妬|同情|尊敬|信頼|信用|疑|誇|自慢|謙遜|勇気|決心|覚悟|意欲|情熱|冷静|穏やか|激し|素直|真面目|怠け|熱心|頑固|意地|泣く|笑う|微笑|喜ぶ|悩む|苦しむ|迷う|焦る|落ち込|憧れ|癒や|ストレス|テンション|ショック|パニック/,
    enViPatterns:
      /\b(feeling|emotion|mood|heart|mind|spirit|happy|happiness|glad|joy|sad|sadness|sorrow|angry|anger|mad|fun|enjoy|fear|afraid|scared|surprise|surprised|shy|embarrassed|ashamed|lonely|kind|gentle|strict|like|love|hate|dislike|dream|hope|relief|relieved|worry|worried|anxious|anxiety|nervous|tense|moved|grateful|gratitude|regret|satisfied|satisfaction|bored|boring|interesting|nostalgic|jealous|envy|sympathy|respect|trust|doubt|pride|proud|courage|brave|passion|calm|gentle|honest|serious|lazy|stubborn|cry|weep|laugh|smile|suffer|hesitate|stress|shock|panic|cảm xúc|tâm trạng|vui vẻ|hạnh phúc|buồn|tức giận|sợ hãi|ngạc nhiên|xấu hổ|cô đơn|dịu dàng|tốt bụng|nghiêm khắc|yêu thích|ghét|ước mơ|hy vọng|yên tâm|lo lắng|căng thẳng|cảm động|biết ơn|hối hận|hài lòng|chán nản|thú vị|tôn trọng|tin tưởng|dũng cảm|khóc|cười)\b/i,
  },
  {
    slug: 'hobbies_culture',
    jaPatterns:
      /趣味|音楽|歌|曲|楽器|ピアノ|ギター|バイオリン|映画|演劇|芝居|写真|カメラ|絵|絵画|美術|芸術|博物館|美術館|文化|伝統|祭り|花火|着物|茶道|華道|書道|武道|柔道|剣道|空手|相撲|スポーツ|運動|野球|サッカー|テニス|水泳|スキー|スケート|登山|釣り|キャンプ|試合|競争|勝|負|優勝|記録|選手|チーム|応援|遊|ゲーム|アニメ|漫画|小説|詩|読書|踊|ダンス|コンサート|ライブ|劇場|歴史|時代|神社|寺|仏教|神道|宗教|遺産|城|記念|パーティー|イベント|スポーツ/,
    enViPatterns:
      /\b(hobby|hobbies|music|song|sing|melody|instrument|piano|guitar|violin|movie|film|cinema|theater|theatre|drama|play|photo|photograph|camera|picture|painting|drawing|art|museum|culture|cultural|tradition|traditional|festival|fireworks|kimono|tea ceremony|calligraphy|martial art|judo|kendo|karate|sumo|sport|sports|baseball|soccer|football|tennis|swimming|ski|skate|hiking|fishing|camping|match|game|competition|win|victory|lose|champion|athlete|player|team|anime|manga|comic|novel|poem|poetry|dance|concert|history|historical|shrine|temple|castle|religion|party|event|entertainment|sở thích|âm nhạc|bài hát|nhạc cụ|phim ảnh|nhiếp ảnh|hội họa|mỹ thuật|nghệ thuật|bảo tàng|văn hóa|truyền thống|lễ hội|thể thao|bóng đá|bóng chày|bơi lội|thi đấu|chiến thắng|trò chơi|truyện tranh|tiểu thuyết|lịch sử|đền thờ|chùa|giải trí)\b/i,
  },
  {
    slug: 'work_business',
    jaPatterns:
      /仕事|会社|企業|社員|職員|社長|部長|課長|上司|部下|同僚|取引|商売|営業|販売|経営|管理|経理|会計|総務|人事|開発|設計|製造|生産|工場|産業|工業|農業|商業|経済|金融|銀行|投資|株|証券|保険|税金|予算|利益|損失|赤字|黒字|売上|収入|支出|給料|賃金|賞与|ボーナス|残業|出勤|退勤|転職|就職|退職|解雇|採用|面接|履歴書|会議|打合|報告|連絡|相談|提案|企画|計画|契約|交渉|承諾|承認|責任|義務|権利|法律|規則|制度|政策|政治|政府|国会|選挙|大臣|首相|大統領|外交|国際|社会|組織|団体|組合|労働|職業|専門|技術|情報|システム|コンピュータ|パソコン|データ|ネット|メール|資料|書類|印鑑|名刺|事務所|オフィス|ビジネス|プロジェクト|マーケティング|コスト|サービス/,
    enViPatterns:
      /\b(work|job|occupation|career|profession|company|firm|corporation|enterprise|business|office|employee|staff|worker|president|ceo|manager|boss|colleague|client|customer|sales|trade|commerce|manage|management|accounting|finance|financial|bank|banking|investment|stock|insurance|tax|budget|profit|loss|revenue|income|expense|salary|wage|bonus|overtime|commute|hire|recruit|interview|resume|meeting|conference|report|contact|consult|proposal|plan|project|contract|negotiate|negotiation|approve|responsibility|duty|right|law|legal|rule|regulation|system|policy|politics|political|government|parliament|election|minister|diplomacy|international|society|social|organization|labor|labour|industry|factory|manufacture|production|economy|economic|technology|technical|computer|data|document|marketing|cost|service|công việc|công ty|doanh nghiệp|nhân viên|giám đốc|kinh doanh|văn phòng|kinh tế|tài chính|ngân hàng|đầu tư|thuế|ngân sách|lợi nhuận|lương|họp|hội nghị|báo cáo|hợp đồng|đàm phán|trách nhiệm|pháp luật|chính trị|chính phủ|xã hội|công nghiệp|sản xuất|công nghệ|kỹ thuật|tài liệu|hồ sơ|dự án|dịch vụ)\b/i,
  },
];

export function classifyVocabularyTopicSlug(input: {
  kanji?: string | null;
  hiragana: string;
  katakana?: string | null;
  primaryMeaningVi: string;
  primaryMeaningEn: string;
  wordTypeCode: string;
  jlptCode: string;
}): string {
  // Function words / grammatical connectors always belong to grammar_core
  if (
    ['particle', 'conjunction', 'adverb', 'pronoun', 'auxiliary_verb', 'onomatopoeia'].includes(
      input.wordTypeCode
    )
  ) {
    return 'grammar_core';
  }

  const jaText = `${input.kanji ?? ''} ${input.hiragana} ${input.katakana ?? ''}`;
  const enViText = `${input.primaryMeaningEn} ${input.primaryMeaningVi}`;

  for (const rule of TOPIC_RULES) {
    if (rule.jaPatterns.test(jaText) || rule.enViPatterns.test(enViText)) {
      return rule.slug;
    }
  }

  if (input.wordTypeCode === 'noun_time') return 'time_nature';
  if (input.wordTypeCode === 'noun_person') return 'people_family';
  if (input.wordTypeCode === 'noun_place') return 'travel_transport';

  return 'daily_life';
}

/**
 * Enriches topic classification for vocabulary rows currently placed in generic fallback
 * buckets (`daily_life`, `work_business`, or NULL) so all 10 topics are richly and
 * accurately populated for learners. Runs idempotently.
 */
export async function enrichVocabularyTopics(conn: Connection): Promise<{ updated: number }> {
  const [topicRows] = await conn.query<RowDataPacket[]>('SELECT id, slug FROM topics');
  const topicIdBySlug = new Map(topicRows.map((r) => [String(r.slug), Number(r.id)]));

  const dailyId = topicIdBySlug.get('daily_life');
  const workId = topicIdBySlug.get('work_business');
  if (!dailyId || !workId) return { updated: 0 };

  // Only re-classify if specific topics are still sparse (< 30 words in food_drink)
  const [checkRows] = await conn.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS cnt FROM vocabulary v JOIN topics t ON t.id = v.topic_id WHERE t.slug = 'food_drink'`
  );
  if (Number(checkRows[0]?.cnt ?? 0) >= 30) {
    return { updated: 0 };
  }

  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT v.id, v.kanji, v.hiragana, v.katakana, v.primary_meaning_vi, v.primary_meaning_en,
            v.topic_id, wt.code AS word_type_code, jl.code AS jlpt_code
     FROM vocabulary v
     JOIN word_types wt ON wt.id = v.word_type_id
     JOIN jlpt_levels jl ON jl.id = v.jlpt_level_id
     WHERE v.topic_id IS NULL OR v.topic_id IN (?, ?)`,
    [dailyId, workId]
  );

  const idsByTargetTopic = new Map<number, number[]>();
  let updated = 0;

  for (const r of rows) {
    const slug = classifyVocabularyTopicSlug({
      kanji: r.kanji ? String(r.kanji) : null,
      hiragana: String(r.hiragana),
      katakana: r.katakana ? String(r.katakana) : null,
      primaryMeaningVi: String(r.primary_meaning_vi ?? ''),
      primaryMeaningEn: String(r.primary_meaning_en ?? ''),
      wordTypeCode: String(r.word_type_code),
      jlptCode: String(r.jlpt_code),
    });
    const nextTopicId = topicIdBySlug.get(slug);
    if (!nextTopicId || nextTopicId === Number(r.topic_id)) continue;
    const bucket = idsByTargetTopic.get(nextTopicId) ?? [];
    bucket.push(Number(r.id));
    idsByTargetTopic.set(nextTopicId, bucket);
    updated += 1;
  }

  const CHUNK = 500;
  for (const [targetId, ids] of idsByTargetTopic.entries()) {
    for (let i = 0; i < ids.length; i += CHUNK) {
      const slice = ids.slice(i, i + CHUNK);
      await conn.query(
        `UPDATE vocabulary SET topic_id = ? WHERE id IN (${slice.map(() => '?').join(',')})`,
        [targetId, ...slice]
      );
    }
  }

  return { updated };
}
