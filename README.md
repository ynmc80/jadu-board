# 통합 현황판 (jadu-board)

한 주소에서 두 화면을 오가며 보는 개인용 현황판입니다.

- 🏆 **공모전·이벤트 현황판** — 접수 일정, 발표일, 마감, 당첨·수상
- 💰 **쌀먹 대시보드** — 설문 패널 잔액, 일별 수익, 경품 응모 후보, 가동 루틴

주소: <https://ynmc80.github.io/jadu-board/>

## 구성

| 파일 | 역할 |
| --- | --- |
| `index.html` | 상단 스위처 + 두 화면 |
| `contest.html` | 공모전·이벤트 현황판 |
| `ssalmeok.html` | 쌀먹 대시보드 |
| `data/entries.json` | 공모전·서평단·경품 일정 (단일 원본) |
| `data/panels.json` | 패널 잔액·일별 수익·루틴 |

Flask 백엔드 없이 `data/*.json`을 `fetch`로 읽는 정적 사이트입니다. 두 화면 모두
`data/entries.json`을 함께 읽어서, 일정은 한 곳만 고치면 됩니다.

## 일정 고치기

`data/entries.json`의 `entries` 배열에 항목을 더하거나 고칩니다.

```json
{
  "category": "체험단·서평",
  "title": "『책 제목』 서평",
  "organizer": "출판사",
  "reward": "도서 제공",
  "deadline": "2026-12-13",
  "announce_date": "2026-12-09",
  "applied_at": "2026-12-07",
  "status": "신청 완료",
  "summary": "한 줄 메모",
  "proof": ""
}
```

- `category`: `공모전·해커톤` · `경품·이벤트` · `체험단·서평`
- `status`: `신청 완료` · `선정 완료` · `미응모(후보)` · `수상` · `미선정`
- `deadline`(마감)과 `announce_date`(발표)는 `YYYY-MM-DD`
- `proof`에 제출 증빙을 적으면 '오늘 마감' 화면에서 제출 완료로 표시됩니다.

`data/panels.json`의 `panels`에 잔액을 채우면 쌀먹 대시보드에 바로 반영됩니다.
`daily`가 비어 있으면 최근 14일을 0원으로 그립니다.

## 개인정보

이 저장소는 공개되어 있습니다. 실명·연락처·주소·이메일·블로그 아이디는 넣지 않고,
일정과 금액만 담습니다. 검색엔진에는 `noindex`로 노출하지 않습니다.
