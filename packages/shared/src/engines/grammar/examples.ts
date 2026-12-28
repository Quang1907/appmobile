// Anti-repeat ring buffer for context-aware randomized 2nd clauses
const recentFollowJaHistory: string[] = [];

export function pickNonRepeatingClause<T extends { ja: string; kana: string; vi: string }>(pool: T[]): T {
  const fresh = pool.filter((item) => !recentFollowJaHistory.includes(item.ja));
  const candidates = fresh.length > 0 ? fresh : pool;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0]!;
  recentFollowJaHistory.push(chosen.ja);
  if (recentFollowJaHistory.length > Math.min(6, Math.max(2, pool.length - 1))) {
    recentFollowJaHistory.shift();
  }
  return chosen;
}

/**
 * Context-Aware Randomized 2nd Clause Generator.
 * Ensures natural semantic alignment with the 1st clause (e.g. ～代わりに, ～おかげで, ～せいで, ～反面)
 * and prevents repetitive hardcoded fallback predicates via a ring buffer.
 */
export function pickContextAwareFollow(params: {
  expectedSegmentKanji: string;
  actionVi: string;
  meaningShort: string;
  isAdj: boolean;
  vocabKana: string;
}): { ja: string; kana: string; vi: string } {
  const { expectedSegmentKanji, actionVi, meaningShort, isAdj, vocabKana } = params;
  const s = expectedSegmentKanji;

  if (/(代わりに|かわりに)$/.test(s)) {
    if (/(のむ|たべる|りょうり)/.test(vocabKana)) {
      return pickNonRepeatingClause([
        { ja: '、水を飲みます。', kana: '、みずをのみます。', vi: `Thay vì ${actionVi}, tôi uống nước.` },
        { ja: '、温かいお茶を飲むことにしました。', kana: '、あたたかいおちゃをのむことにしました。', vi: `Thay vì ${actionVi}, tôi quyết định uống trà nóng.` },
        { ja: '、自分で料理を作りました。', kana: '、じぶんでりょうりをつくりました。', vi: `Thay vì ${actionVi}, tôi đã tự nấu ăn.` },
        { ja: '、健康のために果物を食べています。', kana: '、けんこうのためにくだものをたべています。', vi: `Thay vì ${actionVi}, tôi ăn trái cây cho khỏe.` },
      ]);
    }
    if (/(いく|くる|かえる|あるく|はしる|うんてん)/.test(vocabKana)) {
      return pickNonRepeatingClause([
        { ja: '、電車で行きます。', kana: '、でんしゃでいきます。', vi: `Thay vì ${actionVi}, tôi đi bằng tàu điện.` },
        { ja: '、自転車で通っています。', kana: '、じてんしゃでかよっています。', vi: `Thay vì ${actionVi}, tôi đi lại bằng xe đạp.` },
        { ja: '、歩いて駅まで行きました。', kana: '、あるいてえきまでいきました。', vi: `Thay vì ${actionVi}, tôi đã đi bộ ra ga.` },
      ]);
    }
    return pickNonRepeatingClause([
      { ja: '、家でゆっくり休みます。', kana: '、いえでゆっくりやすみます。', vi: `Thay vì ${actionVi}, tôi nghỉ ngơi thư giãn ở nhà.` },
      { ja: '、本を読むことにしました。', kana: '、ほんをよむことにしました。', vi: `Thay vì ${actionVi}, tôi quyết định đọc sách.` },
      { ja: '、先に宿題を終わらせました。', kana: '、さきにしゅくだいをおわらせました。', vi: `Thay vì ${actionVi}, tôi đã làm xong bài tập trước.` },
      { ja: '、友達と散歩に出かけました。', kana: '、ともだちとさんぽにでかけました。', vi: `Thay vì ${actionVi}, tôi đã đi dạo cùng bạn.` },
    ]);
  }

  if (/(おかげで|おかげだ)$/.test(s)) {
    return pickNonRepeatingClause([
      { ja: '、試験に合格できました。', kana: '、しけんにごうかくできました。', vi: `Nhờ ${actionVi} mà tôi đã đỗ kỳ thi.` },
      { ja: '、仕事がスムーズに進みました。', kana: '、しごとがスムーズにすすみました。', vi: `Nhờ ${actionVi} mà công việc tiến triển suôn sẻ.` },
      { ja: '、毎日元気に過ごせています。', kana: '、まいにちげんきにすごせています。', vi: `Nhờ ${actionVi} mà mỗi ngày tôi đều khỏe mạnh.` },
      { ja: '、日本語がずいぶん上手になりました。', kana: '、にほんごがずいぶんじょうずになりました。', vi: `Nhờ ${actionVi} mà tiếng Nhật tiến bộ rõ rệt.` },
    ]);
  }

  if (/(せいで|せいだ)$/.test(s)) {
    return pickNonRepeatingClause([
      { ja: '、約束に遅れてしまいました。', kana: '、やくそくにおくれてしまいました。', vi: `Tại ${actionVi} nên tôi đã bị trễ hẹn.` },
      { ja: '、予定が変わってしまいました。', kana: '、よていがかわってしまいました。', vi: `Tại ${actionVi} nên kế hoạch đã bị thay đổi.` },
      { ja: '、あまり集中できませんでした。', kana: '、あまりしゅうちゅうできませんでした。', vi: `Tại ${actionVi} nên tôi không tập trung được mấy.` },
      { ja: '、すっかり疲れてしまいました。', kana: '、すっかりつかれてしまいました。', vi: `Tại ${actionVi} nên tôi đã mệt lử.` },
    ]);
  }

  if (/(うちに|あいだに)$/.test(s)) {
    return pickNonRepeatingClause([
      { ja: '、早めに準備しておきます。', kana: '、はやめにじゅんびしておきます。', vi: `Tranh thủ lúc ${actionVi}, tôi chuẩn bị sớm trước.` },
      { ja: '、忘れないようにメモします。', kana: '、わすれないようにメモします。', vi: `Trong lúc ${actionVi}, tôi ghi chú lại để khỏi quên.` },
      { ja: '、たくさん経験したいです。', kana: '、たくさんけいけんしたいです。', vi: `Tranh thủ lúc ${actionVi}, tôi muốn trải nghiệm thật nhiều.` },
    ]);
  }

  if (/(反面|はんめん|一方で|いっぽうで|ものの|にもかかわらず|のに|けれど|けれども|わりに|つつも|ながらも)$/.test(s)) {
    const label = isAdj ? meaningShort : actionVi;
    return pickNonRepeatingClause([
      { ja: '、少し不便な面もあります。', kana: '、すこしふべんなめんもあります。', vi: `Một mặt ${label}, nhưng mặt khác cũng có điểm hơi bất tiện.` },
      { ja: '、値段が高いという欠点もあります。', kana: '、ねだんがたかいというけってんもあります。', vi: `Một mặt ${label}, nhưng mặt khác lại có nhược điểm là giá cao.` },
      { ja: '、時間がかかるのが難点です。', kana: '、じかんがかかるのがなんてんです。', vi: `Một mặt ${label}, nhưng mặt khác lại mất khá nhiều thời gian.` },
      { ja: '、まだ課題も残っています。', kana: '、まだかだいものこっています。', vi: `Tuy ${label}, nhưng vẫn còn một số vấn đề cần khắc phục.` },
    ]);
  }

  return pickNonRepeatingClause([
    { ja: '、とても役に立ちました。', kana: '、とてもやくにたちました。', vi: `${actionVi}, và điều đó rất có ích.` },
    { ja: '、友達にも勧めたいです。', kana: '、ともだちにもすすめたいです。', vi: `${actionVi}, nên tôi cũng muốn giới thiệu cho bạn bè.` },
    { ja: '、毎日の習慣にしています。', kana: '、まいにちのしゅうかんにしています。', vi: `${actionVi}, tôi biến đó thành thói quen hằng ngày.` },
    { ja: '、次の予定を決めました。', kana: '、つぎのよていをきめました。', vi: `${actionVi}, rồi tôi quyết định kế hoạch tiếp theo.` },
  ]);
}
