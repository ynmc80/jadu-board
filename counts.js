/* counts.js — jadu-board 집계 기준 (단일 정의)  ·  2026-12-12
 *
 * 이 사이트의 모든 건수는 data/entries.json의 entries 배열 하나에서만 계산한다.
 * 화면에 숫자를 상수로 적지 않는다. (panels.json의 summary는 이 파일과 같은 규칙으로
 *  만든 스냅숏이며, 화면은 summary를 쓰지 않고 entries로 다시 계산한다.)
 *
 * ■ 범위
 *   1) 공모전·이벤트 범위 = category가 공모전·해커톤 / 경품·이벤트 / 체험단·서평 / 혜택·지원금
 *      → contest.html의 '전체 누적'과 ssalmeok.html의 '전체 항목'이 같은 값이다.
 *   2) 공연·전시 범위 = category가 공연·전시 (culture.html)
 *   3) 맛집·나들이 범위 = category가 맛집·나들이 (places.html)
 *   세 범위는 서로 겹치지 않으므로 1)+2)+3) = entries 전체 길이.
 *
 * ■ 상태 분류 (status 문자열 → 집계 상태). 위에서부터 먼저 맞는 것을 쓴다.
 *   candidate  : status에 '미응모' 또는 '후보'      → 응모 건수에 넣지 않는다
 *   lost       : '미선정' '탈락' '낙선'
 *   cancelled  : '취소'
 *   won        : '당첨' '수상' '입상' '선정'
 *   planned    : '접수 예정'                        → 아직 접수 전
 *   pending    : 그 밖에 응모·신청·접수 기록이 있는 상태 ('응모 완료'·'신청 완료' 등)
 *
 * ■ 파생 수치
 *   total      = 범위 안 전체 항목
 *   submitted  = total - candidate - planned   (응모·접수 기록이 있는 항목)
 *   pending    = 발표 대기 (submitted 중 결과가 나오지 않은 항목)
 *   won/lost/cancelled = 결과가 확정된 항목
 *   candidate  = 미응모 후보(마감 지난 후보 포함, closed로 따로 셈)
 *   today      = applied_at이 오늘(KST)인 항목
 *   검산: submitted = pending + won + lost + cancelled,  total = submitted + planned + candidate
 */
(function () {
  'use strict';

  var CONTEST = ['공모전·해커톤', '경품·이벤트', '체험단·서평', '혜택·지원금'];
  var CULTURE = '공연·전시';
  var PLACES = '맛집·나들이';

  function text(value) { return String(value == null ? '' : value); }

  function kstToday() {
    return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function dateOf(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(text(value));
    return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
  }

  function classify(entry) {
    var status = text(entry && entry.status);
    if (/미응모|후보/.test(status)) return 'candidate';
    if (/미선정|탈락|낙선/.test(status)) return 'lost';
    if (/취소/.test(status)) return 'cancelled';
    if (/당첨|수상|입상|선정/.test(status)) return 'won';
    if (/접수\s*예정/.test(status)) return 'planned';
    return 'pending';
  }

  function classifyLabel(entry) {
    var status = text(entry && entry.status);
    switch (classify(entry)) {
      case 'candidate': return /마감/.test(status) ? '미응모(마감)' : '미응모';
      case 'lost': return '미선정';
      case 'cancelled': return '선정 취소';
      case 'won':
        if (/수상|입상/.test(status)) return '수상';
        if (/당첨/.test(status)) return '당첨';
        return '선정';
      case 'planned': return '접수 예정';
      default: return '발표 대기';
    }
  }

  function emptyCounts() {
    return { total: 0, submitted: 0, planned: 0, candidate: 0, candidateClosed: 0,
             pending: 0, won: 0, lost: 0, cancelled: 0, today: 0, byCategory: {} };
  }

  function tally(entries, today) {
    var out = emptyCounts();
    (entries || []).forEach(function (entry) {
      var state = classify(entry);
      out.total += 1;
      var cat = text(entry && entry.category);
      out.byCategory[cat] = (out.byCategory[cat] || 0) + 1;
      if (state === 'candidate') {
        out.candidate += 1;
        var deadline = dateOf(entry && entry.deadline);
        if (deadline && deadline < today) out.candidateClosed += 1;
      } else if (state === 'planned') {
        out.planned += 1;
      } else {
        out.submitted += 1;
        out[state] += 1;
      }
      if (dateOf(entry && entry.applied_at) === today) out.today += 1;
    });
    return out;
  }

  function contest(entries, today) {
    var list = (entries || []).filter(function (entry) {
      return CONTEST.indexOf(text(entry && entry.category)) >= 0;
    });
    var out = tally(list, today || kstToday());
    out.scope = '공모전·이벤트';
    out.categories = CONTEST.slice();
    return out;
  }

  function culture(entries, today) {
    var day = today || kstToday();
    var list = (entries || []).filter(function (entry) { return text(entry && entry.category) === CULTURE; });
    var out = { scope: '공연·전시', total: list.length, ended: 0, upcoming: 0,
                byRegion: {}, byGenre: {} };
    list.forEach(function (entry) {
      var end = dateOf(entry && entry.end) || dateOf(entry && entry.start);
      if (end && end < day) out.ended += 1; else out.upcoming += 1;
      var region = text(entry && entry.region) || '기타';
      var genre = text(entry && entry.genre) || '기타';
      out.byRegion[region] = (out.byRegion[region] || 0) + 1;
      out.byGenre[genre] = (out.byGenre[genre] || 0) + 1;
    });
    return out;
  }

  function places(entries) {
    var list = (entries || []).filter(function (entry) { return text(entry && entry.category) === PLACES; });
    var out = { scope: '맛집·나들이', total: list.length, bakery: 0, byRegion: {}, byType: {} };
    list.forEach(function (entry) {
      if (entry && entry.bakery === true) out.bakery += 1;
      var region = text(entry && entry.region) || '기타';
      var type = text(entry && entry.genre) || '가볼만한곳';
      out.byRegion[region] = (out.byRegion[region] || 0) + 1;
      out.byType[type] = (out.byType[type] || 0) + 1;
    });
    return out;
  }

  function all(entries, today) {
    var day = today || kstToday();
    return {
      asof: day,
      entries: (entries || []).length,
      contest: contest(entries, day),
      culture: culture(entries, day),
      places: places(entries)
    };
  }

  window.JaduCounts = {
    CONTEST: CONTEST,
    CULTURE: CULTURE,
    PLACES: PLACES,
    kstToday: kstToday,
    dateOf: dateOf,
    classify: classify,
    classifyLabel: classifyLabel,
    emptyCounts: emptyCounts,
    contest: contest,
    culture: culture,
    places: places,
    all: all
  };
})();
