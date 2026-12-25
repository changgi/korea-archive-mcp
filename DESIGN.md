# korea-archive-mcp — 디자인 규칙 (DESIGN.md)

> 화면의 색 · 글꼴 · 간격 · 컴포넌트를 이 문서의 토큰만으로 정한다. 토큰 원본은 `app/page.jsx` · `app/channels/page.jsx` 의 `:root` 이고, 아래 값은 그 사본이다 — 바꾸면 양쪽을 함께 고친다. 상세 점검은 `design-md` 스킬을 쓴다.
> 최종 갱신: 2026-12-25

## 색 (Color)

종이 · 먹 · 진홍 세 색이 뼈대다. 상태 색은 글자 배지와 함께만 쓴다.

- 바탕: `--paper` #f6f1e6 · `--paper2` #efe7d8 · 카드 `--card` #fffdf8 · 테두리 `--line` #e2d9c7 / `--line2` #cfc3ab
- 글자: `--ink` #1a1611 · `--ink2` #3d352b · 보조 `--sub` #6f6557
- 강조: `--crimson` #8a3033 · 눌림 `--crimson-d` #6d2427 · 금빛 `--gold` #b8892f · `--gold-l` #e8b45a · `--gold-ink` #8a6218
- 상태: `--green` #2f7d4f(정상) · `--amber` #a9771b(지연) · `--red` #a5322f(실패) · `--blocked` #6b5b4a(기관 차단) · `--self` #5a6b7a(자체 원장)
- 히어로 · 바닥: #171412 ~ #12100e 짙은 흑갈색, 히어로 글자 #efe6d6 · #d8cdba. 브라우저 UI 색 `viewport.themeColor` = #f6f1e6 (`app/layout.jsx`)

## 글꼴 (Font)

- 제목 · 숫자 `--serif`: `Georgia, 'Times New Roman', serif` — 인쇄 문헌 느낌
- 본문 · UI `--sans`: `'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', system-ui, sans-serif`
- 코드 · 채널 키: `ui-monospace, SFMono-Regular, Menlo, monospace` (11~12px)
- 크기 단계: 페이지 제목 `clamp(2rem, 5vw, 3.05rem)` · 섹션 제목 `clamp(1.35rem, 2.4vw, 1.65rem)` · 본문 17px / 1.75 · 보조 13~14px · 본문 기본 행간 1.7

## 간격 (Spacing)

- 4px 배수: 8 · 12 · 14 · 16 · 18 · 20 · 24 · 32 · 44 · 56px
- 콘텐츠 폭 `max-width: 1080px`, 좌우 여백 24px. 섹션 세로 여백 `clamp(44px, 6vw, 68px)`, 머리 상자 최소 높이 60px
- 모서리: `--radius` 12px · `--radius-sm` 8px · 문서 카드 3px · 씰 7px
- 그림자 `--shadow-1` · `--shadow-2`, 움직임 `--dur` 180ms · `--ease` `cubic-bezier(.2,.8,.2,1)`

## 컴포넌트 (Component)

- **버튼 `.btn`** — 최소 높이 44~48px, 좌우 여백 18~20px, 모서리 10px. primary 는 진홍 바탕 흰 글자, ghost 는 반투명 유리 + 1px 테두리. 눌림은 `translateY(1px)`.
- **상단 머리 `.top`** — sticky, 내비 링크와 KO/EN 언어 버튼은 `min-height: 44px`, 선택된 언어는 진홍색.
- **채널 탭 `.tab` · 패널 `.panel`** — 카드 바탕 + 1px `--line` 테두리. 활성 탭은 진홍 강조, 패널 최소 높이 160px.
- **결과 카드 `.rec`** — 제목 링크는 44×44px 터치 영역, 채널 키는 모노스페이스 배지, 상태는 위 상태 색 배지.
- **표 · 비교표** — 0(응답 · 0건)과 —(응답 없음)을 글자로 구분한다. 색만으로 구분하지 않는다.
- **내보내기(.doc · .csv · .bib · .ris)** — 문서 본문의 색 · 글꼴 규칙은 `lib/report_doc.js` · `lib/record_export.js` 가 같은 토큰을 쓴다.

## 접근성 (Accessibility)

- `<html lang="ko">` — KO/EN 전환 시 `lang` · `aria-pressed` 를 함께 갱신한다(`app/layout.jsx` LANG_BOOT).
- 대비: 먹 #1a1611 on 종이 #f6f1e6 ≈ 16:1 · 진홍 #8a3033 on 카드 #fffdf8 ≈ 8:1 · 보조 #6f6557 on 종이 ≈ 5:1 · 흰 글자 on 진홍 ≈ 8:1 — 본문 4.5:1 이상을 지킨다.
- 키보드 초점: `:focus-visible` 에 진홍빛 2px 윤곽선(`outline-offset: -3px`). 모달 · 알림은 `aria-modal` · `aria-live` · `aria-expanded` · `aria-controls` 를 쓴다.
- 터치 목표 44×44px 이상 — 언어 버튼 · 내비 링크 · 결과 제목 · 건너뛰기 링크. 390px 화면에서 가로 넘침 0.
- 모션: `@media (prefers-reduced-motion: reduce)` 에서 애니메이션을 끈다. 아이콘 · 그림에는 대체 텍스트(`alt` · `aria-label`)를 둔다.
