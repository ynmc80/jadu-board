#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""counts.py — data/entries.json 하나에서 모든 건수를 다시 계산한다.

counts.js(화면)와 같은 규칙을 파이썬으로 옮긴 것으로,
1) 점검용으로 건수를 표로 찍고
2) --write 로 data/panels.json의 summary 수치를 같은 값으로 맞춘다.

    python3 tools/counts.py                # 계산 결과만 출력
    python3 tools/counts.py --write        # panels.json summary 갱신
    python3 tools/counts.py --today 2026-12-12
"""
import argparse
import datetime
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTEST = ["공모전·해커톤", "경품·이벤트", "체험단·서평", "혜택·지원금"]
CULTURE = "공연·전시"
PLACES = "맛집·나들이"
CAND = re.compile(r"미응모|후보")
LOST = re.compile(r"미선정|탈락|낙선")
CANCEL = re.compile(r"취소")
WIN = re.compile(r"당첨|수상|입상|선정")
PLANNED = re.compile(r"접수\s*예정")


def date_of(value):
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})", str(value or ""))
    return "-".join(m.groups()) if m else ""


def classify(entry):
    status = str(entry.get("status") or "")
    if CAND.search(status):
        return "candidate"
    if LOST.search(status):
        return "lost"
    if CANCEL.search(status):
        return "cancelled"
    if WIN.search(status):
        return "won"
    if PLANNED.search(status):
        return "planned"
    return "pending"


def tally(entries, today):
    out = {"total": 0, "submitted": 0, "planned": 0, "candidate": 0,
           "candidateClosed": 0, "pending": 0, "won": 0, "lost": 0,
           "cancelled": 0, "today": 0, "byCategory": {}}
    for entry in entries:
        state = classify(entry)
        out["total"] += 1
        cat = str(entry.get("category") or "")
        out["byCategory"][cat] = out["byCategory"].get(cat, 0) + 1
        if state == "candidate":
            out["candidate"] += 1
            deadline = date_of(entry.get("deadline"))
            if deadline and deadline < today:
                out["candidateClosed"] += 1
        elif state == "planned":
            out["planned"] += 1
        else:
            out["submitted"] += 1
            out[state] += 1
        if date_of(entry.get("applied_at")) == today:
            out["today"] += 1
    return out


def contest(entries, today):
    return tally([e for e in entries if e.get("category") in CONTEST], today)


def culture(entries, today):
    rows = [e for e in entries if e.get("category") == CULTURE]
    out = {"total": len(rows), "ended": 0, "upcoming": 0, "byRegion": {}, "byGenre": {}}
    for e in rows:
        end = date_of(e.get("end")) or date_of(e.get("start"))
        if end and end < today:
            out["ended"] += 1
        else:
            out["upcoming"] += 1
        out["byRegion"][e.get("region") or "기타"] = out["byRegion"].get(e.get("region") or "기타", 0) + 1
        out["byGenre"][e.get("genre") or "기타"] = out["byGenre"].get(e.get("genre") or "기타", 0) + 1
    return out


def places(entries):
    rows = [e for e in entries if e.get("category") == PLACES]
    out = {"total": len(rows), "bakery": 0, "byRegion": {}, "byType": {}}
    for e in rows:
        if e.get("bakery") is True:
            out["bakery"] += 1
        out["byRegion"][e.get("region") or "기타"] = out["byRegion"].get(e.get("region") or "기타", 0) + 1
        out["byType"][e.get("genre") or "가볼만한곳"] = out["byType"].get(e.get("genre") or "가볼만한곳", 0) + 1
    return out


def build(entries, today):
    c = contest(entries, today)
    cu = culture(entries, today)
    pl = places(entries)
    return {"asof": today, "entries": len(entries), "contest": c, "culture": cu, "places": pl}


def summary_fields(entries, today):
    """panels.json summary에 넣을 값 (기존 머니 필드는 건드리지 않는다)."""
    c = contest(entries, today)
    cu = culture(entries, today)
    pl = places(entries)
    return {
        "entry_count": c["total"],
        "today_entries": c["today"],
        "pending_count": c["pending"],
        "won_count": c["won"],
        "lost_count": c["lost"],
        "cancelled_count": c["cancelled"],
        "candidate_count": c["candidate"],
        "planned_count": c["planned"],
        "contest_category_count": {"공모전·해커톤": c["byCategory"].get("공모전·해커톤", 0),
                                   "경품·이벤트": c["byCategory"].get("경품·이벤트", 0),
                                   "체험단·서평": c["byCategory"].get("체험단·서평", 0),
                                   "혜택·지원금": c["byCategory"].get("혜택·지원금", 0)},
        "culture_count": cu["total"],
        "culture_gumi": cu["byRegion"].get("구미", 0),
        "culture_daegu": cu["byRegion"].get("대구", 0),
        "culture_gyeongbuk": cu["byRegion"].get("경북", 0),
        "culture_national": cu["byRegion"].get("전국", 0),
        "places_count": pl["total"],
        "places_gumi": pl["byRegion"].get("구미·칠곡·김천", 0),
        "places_daegu": pl["byRegion"].get("대구", 0),
        "places_gyeongbuk": pl["byRegion"].get("경북", 0),
        "places_cafe": pl["byType"].get("카페", 0),
        "places_food": pl["byType"].get("맛집", 0),
        "places_spot": pl["byType"].get("가볼만한곳", 0),
        "places_bakery": pl["bakery"],
        "count_rule": "counts.js·tools/counts.py와 같은 규칙. entries.json 하나에서 계산하며 "
                      "공모전·이벤트 범위=공모전·해커톤+경품·이벤트+체험단·서평+혜택·지원금, "
                      "공연·전시·맛집·나들이는 각 범위. status: 미응모·후보는 후보, 미선정/취소/당첨·수상·선정, "
                      "접수 예정은 접수 전, 나머지는 발표 대기.",
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--today", default=datetime.date.today().isoformat())
    ap.add_argument("--write", action="store_true")
    args = ap.parse_args()

    entries_path = os.path.join(ROOT, "data", "entries.json")
    panels_path = os.path.join(ROOT, "data", "panels.json")
    entries = json.load(open(entries_path, encoding="utf-8"))["entries"]
    data = build(entries, args.today)
    print(json.dumps(data, ensure_ascii=False, indent=1))

    c = data["contest"]
    print("\n[검산]")
    print(f"  전체 {c['total']} = 응모·접수 {c['submitted']} + 접수 예정 {c['planned']} + 후보 {c['candidate']}")
    print(f"  응모·접수 {c['submitted']} = 발표 대기 {c['pending']} + 당첨·선정 {c['won']} "
          f"+ 미선정 {c['lost']} + 취소 {c['cancelled']}")
    print(f"  범위 합계 {c['total']} + 공연·전시 {data['culture']['total']} "
          f"+ 맛집·나들이 {data['places']['total']} = "
          f"{c['total'] + data['culture']['total'] + data['places']['total']} (entries {data['entries']})")

    if args.write:
        panels = json.load(open(panels_path, encoding="utf-8"))
        panels.setdefault("summary", {}).update(summary_fields(entries, args.today))
        panels["counts_asof"] = args.today
        with open(panels_path, "w", encoding="utf-8") as fp:
            json.dump(panels, fp, ensure_ascii=False, indent=2)
        print(f"\n{panels_path} summary 갱신 완료")


if __name__ == "__main__":
    main()
