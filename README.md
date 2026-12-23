<div align="center">

# 🏛️ KOREA ARCHIVE 통합검색

> **10초** — 공공기관 담당자·기록관 실무자가 매달 반복하는 일(해외 문서고 43곳에서 원문 찾기 · 출처와 이용 권리 확인 · 보고서로 정리)을 **수작업 반나절 → 한 문장 10~13초**로 줄입니다. 기관 이름은 두 번째 문장부터 나옵니다 — 채널 목록만 바꾸면 다른 기관·주제에도 그대로 씁니다.

**전 세계 문서고에 흩어진 한국 기록을, 한국어 한 문장으로 찾아 주는 AI 도구**

[![8개국 43개 채널](https://img.shields.io/badge/채널-43개_·_8개국_+_EU·국제기구_3곳-1f6feb?style=for-the-badge)](#-어디서-찾아-주나요)
[![설치 불필요](https://img.shields.io/badge/설치-필요_없음-2da44e?style=for-the-badge)](#-3분-만에-시작하기)
[![무료](https://img.shields.io/badge/이용-무료-d4a72c?style=for-the-badge)](#-3분-만에-시작하기)

[**소개 페이지**](https://changgi.github.io/korea-archive-mcp/) · [**43개 채널 라이브 현황**](https://korea.archives.ai.kr/channels) · [**에이전트 웹 (Open Agentic Web)**](https://korea-archive-mcp.vercel.app/agentic-web) · [**예제 15선**](https://changgi.github.io/korea-archive-mcp/examples.html) · [**30곳 탐방 시리즈**](https://changgi.github.io/korea-archive-mcp/series.html) · [**사용 안내**](https://korea-archive-mcp.vercel.app/help.html) · [English](https://korea-archive-mcp.vercel.app/help-en.html) · [플러그인 버전](https://github.com/changgi/korea-archive-marketplace)

</div>

---

## ⏱️ 10초 — 반복 업무가 어떻게 줄어드나

| 반복 업무 (공공기관·기록관 담당자) | 지금 (수작업) | 이 도구 (자동) |
|---|---|---|
| 해외 문서고까지 원문 찾기 | 사이트 43곳을 하나씩, 그 시대 표기(Keijo·Chosen)로 바꿔 가며 반나절 | 한국어 한 문장 → 43채널 동시 조회 **10.3~13.1초**(실측 3회) |
| 출처와 이용 권리 확인 | 기관마다 다른 저작권 페이지를 눈으로 대조 | 카드마다 KCI 각주·공문서 표기·BibTeX **자동 생성**, 권리 판단 도구 제공 |
| 보고서로 정리 | 엑셀에 옮겨 표·각주를 손으로 | 비교표 CSV·연구 요약서(.doc)·통합 패키지(.zip) **브라우저에서 바로**(외부 전송 0B) |

기관 고유명은 두 번째 문장부터 — 채널 목록(`lib/channels.js`)과 프리셋만 바꾸면 다른 기관·주제에 그대로 씁니다.

**성분은 맨 아래** — 이 숫자를 어떻게 쟀는지(검증 게이트·실측 수치·재현 명령)는 문서 맨 아래 「성분 — 이 숫자는 어떻게 쟀나」에 한 표로 모았습니다.

## 📊 실측 벤치마크 — 표본 · 조건 · 한계

2026-12-14 19:08 KST에 실제로 잰 값입니다. 다시 돌리면 채널 상태에 따라 달라지므로 조건을 함께 적습니다.

| 항목 | 표본 | 측정 조건 | 측정값 | Before → After | 한계 · 가정 |
|---|---|---|---|---|---|
| 43채널 라이브 상태 | 등록 43채널 중 대표 질의가 있는 **42채널** | `GET /api/channels/status?fresh=1` · 서버에서 대표 질의 1건씩 실호출 · 2026-12-14 19:08 KST | **정상 38 · 실패 2 · 차단 2**(성공률 **90.5%**) · 채널별 응답 중앙값 **2.6초** · p90 3.3초 · 최대 **6.1초** · 42채널 전체 **8.0초** | 상태를 손으로 확인하던 30분(가정) → 8초 | 자체 원장 1채널은 대표 질의가 없어 제외 · 기관 서버 상태·해외망에 따라 매번 달라짐 · 차단 2곳(LoC 403·서울정보소통광장 시간 초과)은 **우회하지 않고 실패로 표시** |
| 교차검색 `cross_search` | 질의 1개(`장진호`) · 3회 | `POST https://korea.archives.ai.kr/api/mcp` · HTTPS · 웜 | **10.28초 · 13.05초 · 10.28초** · 채널별 회신(tna 0 · ia 8 · gallica 2 · nlk 8 · nedb 8 · ndl 5 · oldnews 8 …) | 사이트 43곳 손 조회 반나절(가정) → 10~13초 | 가장 느린 채널이 전체를 결정(최대 6.1초 + 재시도) · 응답 없음(—)과 0건(0)을 구분해 표시 |
| 정밀도·재현율 | — | — | **미측정** | — | 사람이 "정답 기록 목록"을 만든 표본이 아직 없습니다. **미측정을 100%라고 적지 않습니다** |

실패 2건은 0건이 아닙니다 — 미국 NARA(HTTP 429 과부하)·국가기록원(코드 04 점검)이고, 화면은 이를 「0건 아님 · 잠시 후 재시도」로 구분해 보여 줍니다.

## 🔒 망분리·로컬 sLLM에서도

- **원본이 나가지 않습니다** — 검색 조건·바구니·내보내기 문서는 브라우저 안에서 만들어 외부 전송 **0바이트**입니다(밖으로 나가는 것은 기관 공개 검색 질의뿐).
- **내 PC에서 띄웁니다** — `npm ci && npm run dev` → `http://127.0.0.1:3000`. 채널 인벤토리·발견 원장·검증 대기열은 저장소 안 데이터로 동작합니다(외부 채널 조회만 인터넷 필요).
- **로컬 sLLM** — Ollama(`http://127.0.0.1:11434/v1`)·vLLM(`--host 127.0.0.1`)·llama.cpp에 **EXAONE 3.5·Gemma 3·HyperCLOVA X SEED·Qwen2.5**를 두고 **한국어→시대 표기 질의 확장**(Keijo·Chosen)과 **결과 요약·권리 판단 초안**만 맡깁니다. 원격 주소는 기본 거부, `temperature 0`.
- **사람이 판단합니다** — 권리(써도 되나)는 모델이 단정하지 않고 근거·라이선스 링크만 제시하며, 최종 판단은 담당자가 합니다.

---

## 💡 한 줄 요약

> 미국·영국·프랑스·일본·호주·뉴질랜드·네덜란드·한국 **8개국 43개 채널**(EU 집계·국제기구 포함)을
> **한 번에 검색**하고, 찾은 기록의 **원문·출처·이용 권리까지 정리**해 주는 도구입니다.
> Claude(AI 비서)에 연결해서 대화하듯 쓰면 됩니다.

### 이런 분께 필요합니다

- 📚 **연구자·학생** — 논문에 쓸 1차 사료를 해외 문서고까지 뒤져야 할 때
- 🏛️ **기록관·박물관 실무자** — 전시·콘텐츠에 쓸 실물 사진과 그 출처·권리를 확인해야 할 때
- ✍️ **기자·작가·PD** — 특정 사건·인물의 원본 기록을 빠르게 모아야 할 때
- 🙋 **역사에 관심 있는 누구나** — "우리 동네 옛 모습", "할아버지가 겪은 전쟁"을 직접 찾아보고 싶을 때

---

## 🤔 왜 만들었나요?

한국 관련 기록은 전 세계 문서고에 수백만 건이 있지만, **일반 검색으로는 대부분 찾을 수 없습니다.**

**이유 ① 기록은 그 시대의 말로 적혀 있습니다.**
1910~45년 기록에서 서울은 "Seoul"이 아니라 **"Keijo"**, 부산은 **"Fusan"**, 한국은 **"Chosen"·"Corea"** 입니다. 오늘의 단어로 검색하면 그 시대 기록 대부분을 놓칩니다.

**이유 ② 문서고마다 언어와 검색 방식이 다릅니다.**
"장진호"를 찾으려면 미국 문서고에선 `Chosin Reservoir`, 일본에선 `長津湖`로 검색해야 하고, 사이트마다 사용법도 제각각입니다.

**이 도구는 이 두 벽을 대신 넘어 줍니다.** 한국어로 물으면 각 문서고의 언어와 그 시대 표기로 바꿔서 43개 채널을 동시에 찾습니다.

---

## 🚀 3분 만에 시작하기

설치할 프로그램은 없습니다. AI 비서에 주소 하나만 등록하면 됩니다.

**Claude 웹·앱을 쓰는 경우**
1. Claude 설정 → **커넥터** → **커스텀 커넥터 추가**
2. 아래 주소를 붙여 넣기

```
https://korea.archives.ai.kr/api/mcp
```

3. 대화창에 **"창기창기 도와줘"** 라고 입력하면 사용법을 안내해 줍니다.

<details>
<summary>Claude Code(개발자용 터미널)를 쓰는 경우</summary>

```bash
claude mcp add --transport http korea-archive https://korea.archives.ai.kr/api/mcp
```
</details>

<details>
<summary>카카오 PlayMCP를 쓰는 경우</summary>

PlayMCP에서 **"KOREA ARCHIVE 통합검색"** 을 검색해 연결합니다.
</details>

---

## 💬 이렇게 말해 보세요

평소 말투로 부탁하면 됩니다. 아래는 **실제로 돌려 본 결과**입니다.

### 1. 여러 나라 문서고를 한 번에 찾기
> 🗣️ **"장진호 전투 기록 찾아줘"**

→ "장진호"를 영어 `Chosin Reservoir`로 자동으로 바꿔서 미국 국립기록관리청에서만 **512건**을 찾고, 다른 문서고 결과와 합쳐 보여 줍니다. 두 곳 이상에서 나온 기록은 **"교차확인됨"** 으로 표시됩니다.

### 2. 인물의 공식 기록 모아 보기
> 🗣️ **"유관순 공훈록 보여줘"**

→ 국가보훈부 공훈전자사료관에서 **공적조서·공훈록 전문·수형 기록(판결문)·묘소·현충시설**을 한 번에 가져옵니다.
"유관순 종합 정리해줘"처럼 물으면 공훈록·한국독립운동인명사전·판결문 세 곳을 함께 대조해, 이름이 같은 다른 사람과도 구분해 줍니다.

### 3. 당시 신문에서 찾기
> 🗣️ **"안중근 의거 당시 신문 기사 찾아줘"**

→ 대한민국신문아카이브에서 이렇게 찾아 줍니다.
```
안중근소식 — 대한매일신보 [3면 3단] (1909년 11월 9일)
```
**신문 이름·날짜·몇 면 몇 단**까지 나오니 논문 각주에 바로 옮길 수 있습니다.

### 4. 이 사진, 써도 되나요?
> 🗣️ **"이 미국 기록 사진 게재해도 되는지 확인해줘"** (기록 번호 276537577)

→ 미국 국립기록관리청 목록을 직접 조회해서 알려 줍니다. (실제 응답 일부)
```
Class: A — 이용 제한 없음(Unrestricted) 실확인, 출처 표기 권장
생산: 1950-11-02
소장단위: National Archives at College Park - Still Pictures
디지털 객체 2점 — 원본 JPG 직링크
【범위·내용】 Original Caption: 1st Mar Div Korea 2 Nov 50 … Fifth Marine Regiment
             gets into hills and cold weather around Chosin Reservoir.
```
등급, 촬영일, 실물이 있는 곳, 원본 파일, 당시 사진 설명까지 한 번에 확인할 수 있습니다.

### 5. 찾은 결과를 엑셀로 받기
> 🗣️ **"장진호 기록 찾아서 표로 정리해줘"**

→ 기록마다 **제목·날짜·소장 기관·소속 분류·원본 이미지 주소**가 한 줄씩 담긴 표(CSV)를 줍니다. 엑셀이나 구글 시트에 그대로 붙여 넣을 수 있습니다.

### 6. 한 문장으로 결과물까지
> 🗣️ **"장진호 풀패키지로 만들어줘"**

→ 조사부터 시작해 **잡지형 보고서, 인스타그램 카드뉴스 8장, 포스터, 발표 자료**까지 이어서 만듭니다. 모든 결과물에는 실제 기록과 출처만 들어갑니다.

### 7. 같은 기록을 하나로 묶기
> 🗣️ **"장진호 기록 찾아줘"** (미국 국립기록관리청 + 6·25전쟁 아카이브센터)

→ 한국 기관이 다시 수집한 영상과 미국에 있는 원본을 **같은 기록으로 묶어** 보여 줍니다. 제목이 한글과 영어로 달라도 원본 번호로 알아봅니다.
```
- [nara·원본확인+koreanwar] MARINE RETREAT IN KOREA (1950-12)
  ↔ 동일 기록: 장진호 전투에서 퇴각하는 미 제1해병사단 기록영상
```
이 검색에서는 9건 중 **5건이 두 기관에서 확인된 기록**으로 나왔습니다. 인터넷 아카이브·위키미디어 공용에 다시 올라간 미국 기록도 같은 방식으로 원본과 묶입니다.

---

## 🌏 어디서 찾아 주나요?

**8개국 43개 채널 + EU·국제기구 3곳**의 문서고·도서관·박물관을 동시에 찾습니다.

<sub>43채널 = 국내 20 · 국외 21 · 자체 2. 국외 21 = 미국·영국·프랑스·네덜란드·일본·호주·뉴질랜드 7개국 17채널 + 유럽연합 집계(Europeana) 1 + 국제기구 3(인터넷 아카이브·위키미디어 공용·UN 디지털도서관).</sub>

| 지역 | 기관 |
|---|---|
| 🇺🇸 미국 | 국립기록관리청(NARA) · 스미스소니언 · 디지털공공도서관(DPLA) · 메트로폴리탄·시카고·클리블랜드 미술관 · 국무부 외교문서(FRUS) · 의회도서관 사진·판화(LoC) |
| 🇬🇧 영국 | 국립기록관(TNA) · 웰컴 컬렉션(선교·의료 사진·문서) |
| 🇫🇷 프랑스 | 국립도서관(Gallica) |
| 🇪🇺 유럽 | 유로피아나(유럽 4,000여 기관 통합) |
| 🇳🇱 네덜란드 | 국립문서보관소 · 왕립도서관 Delpher(신문·ANP 라디오 뉴스) |
| 🇯🇵 일본 | 아시아역사자료센터 · 국립공문서관 · 국립국회도서관 |
| 🇦🇺 호주 | 전쟁기념관 |
| 🇳🇿 뉴질랜드 | 국립기록원 · 디지털NZ |
| 🌐 국제 | 인터넷 아카이브 · 위키미디어 공용(저작권 만료 사진) · UN 디지털도서관 |
| 🇰🇷 한국 | **6·25전쟁 아카이브센터(협약기관)** · 한국고전종합DB(문집·실록·승정원일기·일성록) · 국가기록원 · 국립중앙도서관 · 대한민국신문아카이브 · 서울기록원 · 국사편찬위원회 · 공훈전자사료관 · 독립기념관 · 독립운동판결문 · 국가유산포털 · 대한민국역사박물관 · KTV 영상역사관 · 장서각 · 규장각 · 한국고문서자료관 · 국외소재문화유산재단 · 국립문화유산연구원 · 정보공개포털 |

---

## 🧰 무엇을 할 수 있나요? — 핵심 기능 8가지

### 1. 🌐 우리말로 묻고, 그 나라 말로 찾기
한국어로 물으면 각 문서고의 언어로 바꿔 찾습니다.
**예)** 장진호 → `Chosin Reservoir`(미국) · `長津湖`(일본) / 병인양요 → `expédition de Corée 1866`(프랑스)

### 2. 🕰️ 그 시대 이름으로도 찾기
옛 지명·옛 국호로 적힌 기록까지 함께 찾습니다.
**예)** 서울 → Keijo · 부산 → Fusan · 인천 → Chemulpo · 한국 → Chosen, Corea

### 3. ✅ 여러 곳에서 확인된 기록 표시
같은 기록이 두 문서고 이상에서 나오면 **교차확인** 표시가 붙습니다. 믿을 만한 기록을 먼저 고를 수 있습니다.

### 4. 📖 찾은 기록의 원문까지 읽기
목록만 보여 주고 끝나지 않습니다. 기록 번호를 다시 넣으면 **본문을 직접 가져옵니다.**
공훈록 전문, 판결문 사건 개요, 장서각 고문헌 해제, 국가유산 해설, 옛 신문 원문, UN 문서 요약 등 **14곳**에서 이렇게 깊이 읽을 수 있습니다.

### 5. 🔍 하나 찾으면 옆 번호도 훑기
문서고 기록은 번호가 이어진 묶음으로 보관됩니다. 한 건을 찾으면 **앞뒤 번호를 자동으로 확인**해 같은 묶음의 기록을 찾아냅니다.
**예)** 인천상륙작전 영상 1건 → 앞뒤 4건을 더 찾아 D-DAY 연속 필름 5편 확보

### 6. ⚖️ 써도 되는지 알려 주기
기록마다 이용 권리를 **A(자유 이용)부터 D(이용 불가)까지** 등급으로 표시합니다. 공공누리 1~4유형을 자동으로 읽고, 미국 기록은 목록의 이용 제한 항목을 직접 조회합니다.
권리가 걸려 있어도 **찾는 것 자체는 막지 않고 표시만** 합니다. 최종 판단은 사람이 합니다.

### 7. 🔗 같은 기록은 하나로 묶기
국내 기관이 다시 수집했거나 인터넷 아카이브·위키미디어 공용에 다시 올라간 기록은 원본이 미국 국립기록관리청인 경우가 많습니다. 사본에 적힌 **원본 번호를 읽어 원본과 한 건으로 묶고**, 원본이 검색 결과에 없으면 미국 쪽 목록을 직접 조회해 실제로 있는지 확인합니다.
**예)** 6·25전쟁 아카이브센터 "장진호 전투에서 퇴각하는 미 제1해병사단 기록영상" = 미국 NAID 24033 "MARINE RETREAT IN KOREA"

### 8. 📦 찾은 결과를 "기록"으로 남기기
검색 결과를 그냥 흘려보내지 않고, 나중에 다시 확인할 수 있는 형태로 정리해 줍니다.

| 받을 수 있는 형태 | 쓰임 |
|---|---|
| 📊 **표(CSV)** | 엑셀·통계 분석에 바로 사용 |
| 🕸️ **관계도(그래프)** | 기록·기관·분류의 연결을 그림으로 보기 |
| 📜 **수집 기록서(매니페스트)** | 언제, 어디서, 어떻게 찾았는지 적힌 증빙. 기록관리시스템 등록용 |

---

## 🧾 신뢰 표기 — 사실 라벨 · 철회 기록 · 온보딩

AI 신뢰성 사실 라벨(AI-TFL)로 **어느 정도 믿어도 되는지**를 한 장에 적었습니다. 화면에도 같은 라벨이 붙어 있습니다 — [첫 화면 「신뢰 표기」](https://korea.archives.ai.kr/#trust) · [llms.txt](https://korea.archives.ai.kr/llms.txt).

### AI 신뢰성 사실 라벨 (AI-TFL)

- 종합 등급 **B** (최저 E) · claim 8 × TCM 6
- L1 1 · L2 7 · L3 0 · 실측 7 · 측정불가 3
- 전송 **0바이트 무전송** · 승인 게이트 P0 읽기(검색·조회) / P1 사람이 원문·권리를 확인한 뒤 인용 / P2 외부 쓰기 없음 · 강등 채널 조회 실패 → «0건 아님 · 조회 실패» 표시 + 과거 관측·원장 축적본(인용 전 재확인) → 사람이 원 기관 확인

| claim | 값 | 등급 | 근거 |
|---|---|---|---|
| 8개국 43개 기록 채널 동시 검색 (L2/measured) | 43 채널 | B | https://github.com/changgi/korea-archive-mcp/blob/main/lib/channels.js |
| 채널 상태 점검 성공률 90.5%(정상 38 · 실패 2 · 차단 2) (L2/measured) | 90.5 % | B | https://github.com/changgi/korea-archive-mcp/blob/main/README.md |
| 42채널 전체 상태 응답 8.0초(채널별 중앙값 2.6초) (L2/measured) | 8.0 초 | B | https://github.com/changgi/korea-archive-mcp/blob/main/README.md |
| 교차검색 응답 10.28~13.05초(질의 «장진호» 3회) (L2/measured) | 10.28 초 | B | https://github.com/changgi/korea-archive-mcp/blob/main/README.md |
| 발견 누적 원장 1,434건(지우지 않고 중복만 묶음) (L2/measured) | 1434 건 | B | https://korea.archives.ai.kr/api/mcp |
| 원격 MCP 도구 20종 (L2/measured) | 20 종 | B | https://korea.archives.ai.kr/api/mcp |
| 바구니·비교표·내보내기 문서는 브라우저에서 만들어 외부 전송 0바이트 (L2/measured) | 0 바이트 | B | https://github.com/changgi/korea-archive-mcp/blob/main/README.md |
| 로컬 sLLM은 질의 확장·요약·권리 판단 초안만 맡고 확정하지 않음 (L1/ai) | — | E | — |

## 측정불가 (감점 없음)
- 검색 정밀도·재현율 — 사람이 만든 «정답 기록 목록» 표본이 아직 없다 — 미측정을 100%로 적지 않는다
- 기관별 응답 시간의 대표값 — 기관 서버 상태·해외망에 따라 매번 달라져 고정값을 주장하지 않는다
- 동시 사용자 처리량 — 부하 시험 표본이 없다

### 철회·수정 기록 3건

- 공개 철회 **3건** 철회 1 · 수정 2
- 판정 대조 0건 · 판정 **PASS** · 엔진 1.0.0

| 항목 | 이전 판정 | 현재 | 사유 | 근거 | 확인일 |
|---|---|---|---|---|---|
| 한국사DB 법전 검색 — «조운은 법전에 없음» (`KR-R01`) | 응답이 끊긴 것을 0건으로 읽어 «조운(漕運)은 법전에 없다»고 단정 | 철회 | 조회 실패·응답 끊김·건수 표기를 못 읽은 경우를 0건과 구분하지 않았다 — 부재 결론은 기관 응답이 0건을 명시했을 때만 내고, 확인 불가는 -1(확인 불가)로 두며 «부재로 단정하지 마십시오»로 안내하도록 규칙을 세웠다(0건 표지 확정 v2.47·v2.48) | MAINTAINING.md — 부재 주장은 '확정 0'일 때만(v2.47) · 2026-11-24 실측 | 2026-11-24 |
| 서울정보소통광장(foia) «고정 링크의 거짓 결과» (`KR-R02`) | 무의미 질의에 결재문서 1건이 나온 것을 «고정 링크의 거짓 결과»로 적음 | 수정 | 축적 회신을 대조하니 그 링크가 다른 질의에 한 번도 반복되지 않았고(고정 장식 근거 없음), 본문 전문 검색이 질의 낱말과 실제 일치했을 수 있어 거짓으로 단정하지 않는다 — 0건 표지는 HTML로 확인해야 확정하도록 바꿨다(v3.60.1) | MAINTAINING.md — (v3.60.1 정정) · 골든 foia-no-false-result | 2026-12-01 |
| 같은 기록인데 날짜가 다르다(검증 대기열 2건) (`KR-R03`) | 111-ADC-8417 — NARA·6·25센터 1950-10-08 ↔ IA 1950-10-21을 «날짜 불일치»로 대기열에 올림 | 수정 | IA 표기 «October 21, 1950–October 8, 1950»(릴 합본이라 범위가 거꾸로 적힘)를 «범위면 첫 날짜»로 읽어 생긴 거짓 불일치였다 — 영문 범위는 가장 이른 날짜로 읽고 원문 범위는 근거에 남기도록 고쳤다(대기열 0건) | MAINTAINING.md — (v3.87.1) IA 날짜 범위 판독 정정 · ci-ledger-offline 단언 4종 | 2026-12-01 |

판정: 철회 항목이 결과·페이지에 남아 있지 않고, 사유·근거·확인일이 공개되어 있다.

### 에이전트 준비도 — 7기둥 실측

레벨 **3** · 단계 **Enabled** (종합 1.833). 측정불가는 감점하지 않습니다.
- 기준: [docs/AGENTIC_GUIDELINES.md](docs/AGENTIC_GUIDELINES.md) · 점수: [docs/readiness/readiness.md](docs/readiness/readiness.md)

### 설치 없이 — 비개발자 온보딩

## 비개발자용 체험 — 설치 없이 1분

**모바일 CSV 체험**: `mobile-csv.html` 을 열어 두 표를 붙여넣고 «비교»를 누르면 바뀐 행만 보입니다. 파일은 기기 밖으로 나가지 않습니다(0바이트).

<details><summary>Claude 로 설치·실행하기 (복붙)</summary>

```text
프로젝트: korea-archive-mcp
저장소: https://github.com/changgi/korea-archive-mcp
목표: 이 저장소를 내 컴퓨터에서 실행해서 결과를 확인하고 싶습니다.

지켜야 할 규칙(어기면 작업을 멈추고 저에게 물어보세요):
1. 기존 환경 파일이 있으면 먼저 백업하세요 — `.env` 가 있으면 `.env.bak-오늘날짜` 로 복사한 뒤 작업합니다.
2. 비밀키 값을 화면·로그·커밋에 출력하지 마세요. 확인이 필요하면 앞 4자만 보여 주세요.
   새 키가 필요하면 값을 만들어 제가 vault/비밀번호 관리자에 넣게 하고, 채팅에는 남기지 마세요.
3. 파일을 바꾸기 전에 무엇을 왜 바꿀지 먼저 알려 주세요. 제가 "진행"이라고 하면 실행합니다.
4. 설치·실행이 끝나면 테스트를 돌리고 결과를 숫자로 알려 주세요: `node scripts/ci-channels-preset-unit.mjs`
5. 실패하면 추측으로 고치지 말고, 실패한 명령과 오류 문장을 그대로 보여 주세요.

저는 Claude Code 를 씁니다. 저장소를 클론하고, 위 규칙대로 설치·실행·테스트까지 진행해 주세요.
먼저 `README` 의 빠른 시작을 읽고 계획을 3줄로 보여 주세요. 제가 "진행"이라고 하면 이어서 하세요.
```

</details>

<details><summary>ChatGPT 로 설치·실행하기 (복붙)</summary>

```text
프로젝트: korea-archive-mcp
저장소: https://github.com/changgi/korea-archive-mcp
목표: 이 저장소를 내 컴퓨터에서 실행해서 결과를 확인하고 싶습니다.

지켜야 할 규칙(어기면 작업을 멈추고 저에게 물어보세요):
1. 기존 환경 파일이 있으면 먼저 백업하세요 — `.env` 가 있으면 `.env.bak-오늘날짜` 로 복사한 뒤 작업합니다.
2. 비밀키 값을 화면·로그·커밋에 출력하지 마세요. 확인이 필요하면 앞 4자만 보여 주세요.
   새 키가 필요하면 값을 만들어 제가 vault/비밀번호 관리자에 넣게 하고, 채팅에는 남기지 마세요.
3. 파일을 바꾸기 전에 무엇을 왜 바꿀지 먼저 알려 주세요. 제가 "진행"이라고 하면 실행합니다.
4. 설치·실행이 끝나면 테스트를 돌리고 결과를 숫자로 알려 주세요: `node scripts/ci-channels-preset-unit.mjs`
5. 실패하면 추측으로 고치지 말고, 실패한 명령과 오류 문장을 그대로 보여 주세요.

저는 ChatGPT 에서 파일을 붙여넣으며 진행합니다. 먼저 저장소 구조와 실행 순서를 3단계로 알려 주세요.
제가 파일 내용을 붙여넣으면, 바꿀 부분만 정확히 표시해 주세요(전체 덮어쓰기 금지).
설치 명령은 한 줄씩, 복사해 붙일 수 있게 주세요.
```

</details>

<details><summary>Gemini 로 설치·실행하기 (복붙)</summary>

```text
프로젝트: korea-archive-mcp
저장소: https://github.com/changgi/korea-archive-mcp
목표: 이 저장소를 내 컴퓨터에서 실행해서 결과를 확인하고 싶습니다.

지켜야 할 규칙(어기면 작업을 멈추고 저에게 물어보세요):
1. 기존 환경 파일이 있으면 먼저 백업하세요 — `.env` 가 있으면 `.env.bak-오늘날짜` 로 복사한 뒤 작업합니다.
2. 비밀키 값을 화면·로그·커밋에 출력하지 마세요. 확인이 필요하면 앞 4자만 보여 주세요.
   새 키가 필요하면 값을 만들어 제가 vault/비밀번호 관리자에 넣게 하고, 채팅에는 남기지 마세요.
3. 파일을 바꾸기 전에 무엇을 왜 바꿀지 먼저 알려 주세요. 제가 "진행"이라고 하면 실행합니다.
4. 설치·실행이 끝나면 테스트를 돌리고 결과를 숫자로 알려 주세요: `node scripts/ci-channels-preset-unit.mjs`
5. 실패하면 추측으로 고치지 말고, 실패한 명령과 오류 문장을 그대로 보여 주세요.

저는 Gemini 를 씁니다. 저장소를 읽고 실행 순서를 표로 정리해 주세요(명령·기대 결과·실패 시 확인).
긴 파일은 필요한 부분만 인용하고, 비밀키가 들어간 줄은 절대 인용하지 마세요.
```

</details>

> 규칙: 기존 `.env` 는 `.env.bak-날짜` 로 백업하고, 비밀키 값은 출력·커밋하지 않습니다. 파일을 바꾸기 전에 먼저 확인을 받습니다.

## 🛡️ 믿을 수 있게 만들었습니다

- **실제 기록만** — AI가 그린 인물이나 장면은 쓰지 않습니다.
- **직접 확인한 링크만** — 모든 주소와 수치는 각 기관 시스템을 실제로 조회한 결과입니다.
- **원문이 바뀌면 알아챕니다** — 공훈록·판결문·장서각 해제 같은 주요 기록 8건의 확인값을 [공개 확인 장부](https://korea-archive-mcp.vercel.app/fixity-ledger.json)에 올려 두고, 매주 자동으로 다시 계산해 대조합니다.
- **매일 스스로 점검합니다** — 43개 채널이 정상 작동하는지 자동으로 확인하고(06:23 KST), 실시간 상태와 대표 질의 3종은 [라이브 현황판](https://korea-archive-mcp.vercel.app/channels)에서 직접 누르면 보입니다(0건과 조회 불가를 구분). 현황판은 상태를 **정상·주의·지연** 세 숫자와 **유형별(국내·국외·집계·국제기구·자체) 요약 바로** 접어 보여 주고, 상태·권역 필터와 기관명 검색, 채널별 응답시간 막대, 상태표 **JSON/CSV 내려받기**를 갖고 있습니다.
- **43채널 통합검색 + 인용 각주 자동 생성기** — 검색어 하나를 선택한 채널에 동시에 보내고(국내 20·국외·국제기구 21·자체 2), 결과 카드마다 **① KCI 학술 각주 · ② 공문서 출처 표기 · ③ BibTeX**를 만들어 한 번에 복사합니다(`/api/channels/search`, 인용은 `lib/cite.js`). 응답하지 못한 채널은 빨간 칩으로 남기고 **실패 채널만 다시** 묻습니다.
- **🎯 연구 목적별 채널 묶음 프리셋 + 🔗 검색 조건 딥링크** — 독립운동·근현대사 / 고문서·족보·왕실 / 공공기록·행정 / 해외 소재 한국학 / 국제기구·정전·참전 다섯 묶음을 버튼 한 번으로 골라 **그 기관만** 바로 조회합니다(43곳 전부보다 빠름). 채널 카드의 **＋ 선택**으로 직접 고를 수도 있고, 지금 검색어와 선택 채널은 **🔗 검색 조건 링크 복사**로 `?q=…&ch=…` 주소가 되어 같은 조건을 그대로 되살립니다(서버 저장·외부 전송 0B). 프리셋 정의는 `lib/presets.js`, 주소 왕복은 `lib/channel_link.js`.
- **📊 기관·주제별 채널 전략 + 전략·탐색 결과서(.doc)** — 실측 상태(정상·지연·응답·0건·점검 중)·응답시간·지원 기능(원문 링크·IIIF·3종 인용)을 주제 10종(독립운동·고문서·공공기록·해외 한국학·국제기구·시청각·신문·문화유산·인물·원문 확인)의 **1차/교차 채널 조합**으로 접고, 같은 내용을 **A4 결재란(담당·검토·승인) 포함 Word 호환 .doc**으로 내려받습니다(UTF-8 BOM · 브라우저 생성 · 외부 전송 0B). 주제 카드의 **이 조합으로 검색**을 누르면 그 채널들만 선택되어 대표 질의로 바로 조회합니다. 계산과 문서는 `lib/channel_strategy.js` 하나를 화면·CI가 같이 씁니다.
- **다중 키워드 비교 + 연구 조사 보고서(.doc)** — 키워드 2~3개(예: `유관순`·`의궤`·`독도`)를 차례로 전 채널에 조회해 **채널별·키워드별 회신 건수 비교표**를 그리고, 검색 결과와 3종 인용 각주를 묶은 **Word 호환 .doc 보고서**를 브라우저에서 바로 내려받습니다(서버 저장·외부 전송 없음). 표·문서 생성은 `lib/report_doc.js` 하나를 화면과 CI가 같이 씁니다.
- **연표(타임라인) 보기 + RIS·BibTeX·CSV·연구 요약서 4종 일괄 내보내기 + 🗜️ 통합 연구 패키지(.zip) + 🕘 최근 검색 히스토리** — 통합검색 결과를 **목록/연표**로 전환해 보고, 연표는 기관이 준 날짜에서 먼저·없을 때만 제목에서 연도를 뽑아 **연대별로 묶습니다**(확인할 수 없는 자료는 ‘연대 미상’, 연도를 지어내지 않음). 결과 상단의 **일괄 내보내기**는 **이번 결과 전체** 또는 **카드의 ☑ 체크로 고른 것만**을 네 형식으로 한 번에 내려받습니다 — `.ris`(EndNote/Zotero/RefWorks) · `.bib`(BibTeX) · `.csv`(UTF-8 BOM — 소장기관·자료명·연대·식별번호·원문 URL·KCI/공문서 각주) · **연구 요약서(.doc — 검색어·검색 일시·채널별 건수·연대 분포·항목 표·KCI 각주, 선택 내보내기는 수록 범위 명시)**. 여기에 **🗜️ 통합 연구 패키지(.zip)** 버튼을 더해, 한 번의 클릭으로 `00-안내.txt` · `01-조사결과.csv` · `02-서지.bib` · `03-서지.ris` · `04-연구-요약서.doc` · `05-43채널-현황.csv` 여섯 개를 한 파일로 묶습니다 — **브라우저 안에서 무압축(store) ZIP**으로 만들고(파일 이름 UTF-8 플래그 `0x0800`, CRC-32, CSV·DOC·TXT는 UTF-8 BOM), 내려받기 전에 ZIP 서명·항목 수·항목별 CRC를 바이트로 검사해 통과한 그 바이트를 그대로 내려받습니다(외부 전송 0B, `lib/zip.js`·`lib/research_package.js`). 모두 브라우저에서 만들며 외부 전송 0B. 검색어·범위·선택 채널 조합은 **🕘 최근 검색 히스토리**로 `localStorage`에 최대 10건 남아 칩 하나로 같은 조건을 다시 조회합니다. 연표는 `lib/timeline.js`, RIS·BibTeX은 `lib/cite.js`, CSV는 `lib/record_export.js`, 요약서는 `lib/report_doc.js`, 히스토리는 `lib/search_history.js`.
- **KO / EN 전환 — `/channels`와 쇼케이스(예제 15선)** — 상단의 **한국어 / EN** 버튼으로 핵심 UI·배지(정상·조회 실패·기관 차단 등)·안내문과 **내려받기 파일 이름·안내문**이 영어로 바뀝니다. 언어는 **주소 `?lang=en` → 이 브라우저(`localStorage` `ka-lang-v1`) → 한국어** 순으로 정하고, 주소에도 실려 링크로 그대로 건넬 수 있습니다. 값(기관이 준 제목·연대·소장기관·메시지)과 예시 문장은 **번역하지 않습니다** — 원문 대조가 목적이기 때문입니다. 문구는 `lib/i18n.js` 한 곳에 있습니다.
- **🧺 연구 바구니 — 여러 검색에 걸친 다중 선택 큐레이션** — 결과 카드마다 **🧺 바구니 담기** 체크, 하단 플로팅 바(담긴 건수·전체 해제·비우기), 패널에서 **담은 기록만** `.bib` · `.ris` · **큐레이션 공문서(.doc, UTF-8 BOM)**로 한 번에 내려받습니다. 내보내기 전 **📌 문서 제목·소속 기관명·작성자(선택)**를 적으면 `.doc` 머리에 그대로 실리고(파일 이름도 제목으로), 그 값은 이 브라우저에만 남습니다. 바구니는 이 브라우저의 `localStorage`에 남아 **다른 검색어로 더 찾아도 그대로**이고, 같은 기록(응답 `node`)은 다시 담아도 한 건입니다. 화면·문서가 같은 계산(`lib/basket.js`)을 쓰고, RIS는 레코드마다 담긴 검색어를 `KW`로 남깁니다(`lib/cite.js`).
- **📊 검색 결과 분포 요약 바 — 소장기관·자료유형 100% 누적 막대** — 통합검색 결과 위에 이번 응답 기록의 **소장기관별·자료유형별(문서·사진·신문·영상·유물)** 분포를 100% 누적 막대와 **상위 기관 칩**으로 보여 줍니다. 소장기관은 기관이 준 소장처(없으면 첫 채널), 자료유형은 **① 원문 파일 형식(media) ② 채널 대표 매체** 순으로 판정하고 근거가 없으면 **미상**으로 남깁니다(문서로 지어내지 않음). 계산은 `lib/distribution.js` 하나를 화면과 CI가 같이 씁니다.
- **📥 비교표 CSV(UTF-8 BOM) 내려받기** — 다중 키워드 비교표를 화면과 같은 값·같은 정렬 그대로 **엑셀이 바로 읽는 UTF-8 BOM CSV**로 내려받습니다. 0(응답했지만 0건)과 —(응답 없음)를 바꾸지 않고, 키워드별 병합 건수·실호출 채널 수·응답 상태와 채널별 국가·권역을 머리에 담습니다(서버 저장·외부 전송 없음). 생성은 `lib/report_doc.js`(`buildCompareCsv`).
- **협약기관 출처를 표기합니다** — 6·25전쟁 아카이브센터 기록에는 출처를 반드시 함께 적습니다.

---

## 🌐 Open Agentic Web — 에이전트가 묻는 기록관

이 배포는 **Worldwide Agentic Web MVP 0.3**(Cognizant AI Lab, 2026-11-18)을 따르는 **에이전트 웹 사이트**이기도 합니다.
브라우저가 공개 규격 파일을 읽어 이 사이트의 에이전트 네트워크를 **방문자의 브라우저에서, 방문자의 모델·키로** 실행합니다.

- 페이지: <https://korea-archive-mcp.vercel.app/agentic-web> (네트워크 URL 별칭 `/archive_agent`)
- 네트워크 이름: `archive_agent` · front agent: `librarian` (+ 권리 전문 `registrar`)
- 사이트 도구 5종(`website_get_archive_state` · `website_search_records` · `website_show_results` · `website_add_to_basket` · `website_check_reuse_rights`) — 페이지 버튼·에이전트가 **같은 함수**를 부릅니다.
- MCP 브리지: `POST /api/agentic/mcp` (JSON-RPC 2.0 · 프로토콜 `2025-06-18` · CORS `*`) — 사이트의 MCP 서버(`/api/mcp`) 도구 10종을 그대로 중계합니다.
- 키: 방문자가 ⚙ AI 모델 설정에서 넣고, 이 브라우저(localStorage)에만 남습니다. **서버는 키를 받지도 저장하지도 않습니다.**

### 공개 파일

| 파일 | 내용 |
|---|---|
| `/agent-manifest.json` | 네트워크 이름·front agent·네트워크 정의 위치·라우터·피어 정책·등록 도구 |
| `/archive_agent.network.json` | 해석이 끝난 Neuro SAN 네트워크(JSON = 유효한 HOCON). 브라우저가 이것을 읽습니다. |
| `/archive_agent.hocon` | 사람이 읽는 원본(빌드 입력) |
| `/links.json` | 이름 있는 피어 참조의 기본 바인딩(이 배포는 피어 없음) |
| `/agent-mcp.json` · `/.well-known/nsdeploy.json` · `/.well-known/nsdeploy-agent.json` | 발견용 메타데이터(`build_network.mjs` 생성 — 손으로 고치지 않음) |
| `/bridge/action-bridge.html` + `bridge-actions.js` | 다른 에이전트 사이트가 부르는 다리(공유하는 것은 **읽기 2종**뿐 — 등록부·검색) |
| `/runtime/` | nsdeploy 브라우저 런타임(에이전트웹 규격용 수정본) — 수정 없이 그대로 복사 |
| `/site-actions.js` · `/agent-assistant.js` · `/agentic-assistant.css` | 사이트 도구 등록 · 마운트 · 스타일 |

### 빌드·검증

네트워크는 **HOCON이 원본**입니다. 고친 뒤에는 빌드 스크립트로 공개 파일을 다시 만듭니다(생성물 손편집 금지).

```bash
# SKILL_DIR = agentic-web 저장소 skills/agentify-website
node SKILL_DIR/scripts/build_network.mjs public/archive_agent.hocon --manifest public/agent-manifest.json --check
node scripts/ci-agentic-web-unit.mjs   # 규격 파일·네트워크·도구·브리지 (ci-verify에 포함)
npx next build
```

`ci-agentic-web-unit.mjs`는 공개 네트워크를 **브라우저 런타임 자신의 파서·검증기**(`public/runtime/kernel.js`)로 검사합니다 — 우리 검증기가 아니라 실제 실행 코드가 통과해야 합니다.

### 게이트 자기시험 · 문서–코드 수치 동기화

채널 수 표기 정합(`scripts/ci-counts.mjs`)은 이미 **문장**에 남은 옛 서비스 범위 표기를 잡습니다.
그 위에 두 층을 더 뒀습니다 — **숫자**를 등록 원본에서 다시 재는 층과, 그 게이트가 정말 멈추는지 확인하는 층.

```bash
node scripts/measure-facts.mjs              # 등록 원본에서 다시 잰 수치 (채널 43 · 도구 20 · 프롬프트 6 · 골든 182)
python3 scripts/verify_doc_sync.py --gate   # 문서 수치 ↔ 코드 실물 대조 (지난 채널 수·골든 옛 케이스 수가 남으면 실패)
python3 scripts/gate_selftest.py            # 게이트 자기시험 — 결함을 넣어 실제로 멈추는지(4케이스)
```

`gate_selftest.py` 가 넣어 보는 결함: 랜딩에 옛 서비스 범위 문구 삽입 → `ci-counts` 실패 · `server.tool(`
등록 하나 제거 → `ci-verify` 「도구 수 19 ≠ 20」 · 도구 설명에 붙는 `SVC` 상수 제거 → `ci-verify` 실패.
결함을 넣은 파일은 끝나면 원본 바이트로 되돌리고 sha256·`git status` 로 확인합니다.

---

## 📖 용어 풀이

| 용어 | 쉬운 설명 |
|---|---|
| **MCP 커넥터** | AI 비서(Claude 등)에 새 능력을 붙이는 연결 주소. 이 도구는 주소 하나로 연결됩니다. |
| **교차확인** | 같은 기록이 두 곳 이상의 문서고에서 나온 경우 |
| **원본확인** | 사본에 적힌 원본 번호로 미국 국립기록관리청 목록을 직접 조회해 원본이 실제로 있는지 확인한 것 |
| **판독** | 목록이 아니라 기록 본문·상세 정보를 가져와 읽는 것 |
| **인접 채굴** | 찾은 기록의 앞뒤 번호를 훑어 같은 묶음의 기록을 찾는 방법 |
| **소속 분류(계층)** | 기록이 속한 상위 묶음. 예) 미국 해병대 기록군 › 해병대 사진철 |
| **원본 직링크** | 기록 이미지·문서 파일로 바로 이어지는 주소 |
| **매니페스트** | 무엇을, 언제, 어디서, 어떤 검색어로 찾았는지 적은 수집 증빙 문서 |
| **지문(확인값)** | 기록 내용으로 만든 고유 확인값. 원문이 조금만 바뀌어도 값이 달라져 변경을 알아챕니다. |

---

## 👩‍💻 개발자·운영자 정보

<details>
<summary><b>도구 20종 목록</b></summary>

| 묶음 | 도구 |
|---|---|
| 해외 (6) | `tna_search` · `tna_adjacent_mine` · `nara_search` · `ia_search` · `gallica_search` · `europeana_search` |
| 국내 (9) | `nedb_search`(판독 14모드) · `archives_search` · `nlk_search` · `seoul_archives_search` · `foia_search` · `warmemo_search` · `koreanwar_search` · `koreanwar_item` · `scrape_plan` |
| 유틸 (5) | `cross_search`(43개 채널 동시 검색 · `format=text/csv/karda/manifest`) · `judge_rights` · `query_bank` · `report_template` · `source_profile`(`health`=43개 채널 상태 점검) |

카카오 PlayMCP 기준(도구 20개 이하, 응답 24KB 이하, 읽기 전용)을 코드를 올릴 때마다 자동으로 검사합니다.
</details>

**Tool Search · Code Execution 요약 (2026-12-23)** — PlayMCP 20도구 상한을 지키기 위해 21번째 도구를 만들지 않고, 경량 도구 인덱스(`lib/tool_index.js`, 20종)를 `source_profile(institution="tools", query="장진호", category="search", limit=5)`(또는 리소스 `ka://tools/index`)로 찾게 했습니다 — 전체 inputSchema 대신 이름·분류·한 줄 요약·인자만 돌려주고 `schema_loaded=false`. 대용량 검색 결과는 `summary_only=true` 로 원문 목록 대신 집계 요약(레코드 수·연대 분포·표본 3건 + `원문 {n}토큰 → 요약 {m}토큰 ({saved}% 절감 · bytes_div_4)`)만 받습니다 — `cross_search` 와 기관 검색 14종(`tna_search`·`tna_adjacent_mine`·`nara_search`·`ia_search`·`gallica_search`·`europeana_search`·`nedb_search`·`archives_search`·`nlk_search`·`seoul_archives_search`·`warmemo_search`·`koreanwar_search`·`koreanwar_item`·`foia_search`)이 지원하며 기본값 `false` 는 기존 응답과 바이트까지 같습니다. 실측 리포트: `deliverables/agent-patterns-20261223/TOKEN_BENCHMARK_REPORT.md`.

<details>
<summary><b>프롬프트 6종 · 리소스 3종 (MCP 풀스펙 — prompts/list · resources/list)</b></summary>

클라이언트의 프롬프트 메뉴에 그대로 뜨는 실무 절차입니다. 프롬프트를 고르면 도구를 어떤 순서로 부를지가 함께 전달됩니다.

| 프롬프트 | 인자 | 하는 일 |
|---|---|---|
| `full-package` | `topic` | 매직 키워드 '풀패키지' — 발굴부터 보고서·카드뉴스·포스터·PPTX·KARDA까지 |
| `changgi-help` | — | 매직 키워드 '창기창기 도와줘' — 처음 사용자 안내 |
| `cross-archive-investigation` | `topic` · `period` · `focus` | 국내외 교차 아카이브 조사 — 표기 변형 팬아웃 → 전문 채널 심층 → 인접 채굴 → 원문 재확인 → 권리 초판 → 조사표(0건·실패 채널과 원인 포함) |
| `multi-archive-compare` | `subject` · `lens` | 기관 비교 — 국가기록원·대한민국역사박물관(e뮤지엄 계열)·스미스소니언·DPLA를 같은 대상으로 병렬 조회해 소장 계보·기술 관점·사본 관계·권리를 축으로 비교표와 1차 사료 판정 |
| `source-of-record-check` | `record` · `concern` | 원문 소장처·충실도 — 식별자별 경로로 원 소장 기관 확인, 원본/사본/집계본 3층 구분, IIIF canvases·쪽번호로 결락 점검, 판본 비교 |
| `citation-digest` | `topic` · `audience` | 다기관 인용 정리 — 인용 5요소·원문 인용 가능/국역만 구분·권리 등급·기관별 참고문헌 |

| 리소스 | URI | 내용 |
|---|---|---|
| `channel-inventory` | `ka://channels` | 43채널·기관 현황 + 서버 키 설정 여부(값 아님) — 등록 현황(COLLECT)과 환경변수에서 매 읽기마다 계산해 채널이 늘어도 낡지 않음 |
| `cross-search-guide` | `ka://guide/cross-search` | 연합 검색 팁·오류 대응표 — 0건은 부재가 아니다(4가지 전환)·키 미설정/403/기관 점검/24KB 절단/🟡🔴⛔ 처리·하지 말 것 |

로컬 실측: `npx next build && npx next start -p 3999 &` 뒤 `node scripts/mcp-spec-test.mjs` (prompts/list·prompts/get·resources/list·resources/read·tools/list를 모두 호출해 검사).
</details>

<details>
<summary><b>직접 배포하기 (Vercel)</b></summary>

1. 이 저장소를 Vercel에 연결해 배포합니다. Next.js로 자동 인식됩니다.
2. **실행 지역은 서울(icn1)이어야 합니다.** 국내 공공 사이트가 해외 서버 접속을 막기 때문입니다. 코드에 고정돼 있지만, 적용되지 않으면 Project Settings → Functions → Function Region에서 Seoul을 직접 고릅니다.
3. 환경변수는 모두 선택 사항입니다.
   - `NARA_API_KEY` — 미국 국립기록관리청 검색 (무료 발급: Catalog_API@nara.gov)
   - `ARCHIVES_API_KEY` — 국가기록원 (data.go.kr 15000153)
   - `NLK_API_KEY` — 국립중앙도서관
   - `EUROPEANA_API_KEY` — 유로피아나 대량 이용 시
   - `KOREANWAR_API_TOKEN` — 6·25전쟁 아카이브센터 공식 API
   - `NEDB_INDEX_URL` — 한국사DB 공식 개방 파일 색인 (`scripts/ingest-opendata.mjs`로 생성)
   - `FETCH_PROXY_PREFIX` — 차단 사이트 우회용 프록시 (기본은 꺼져 있음)
4. **공개 엔드포인트 보호** — `/api/mcp`는 인증 없는 공개 주소라 IP별 요청 상한을 둡니다: 분당 60회(기관 20곳 이상을 한 번에 부르는 `cross_search`는 3회로 계산), 자체 점검 트래픽(`X-KA-Probe` — golden·health·원장 보강)은 분당 400회. `KA_RATE_LIMIT`·`KA_RATE_PROBE_LIMIT`·`KA_RATE_WINDOW_SEC`로 조정하고, Upstash(`KV_REST_API_URL`)가 설정되면 전역으로, 없으면 인스턴스별로 셉니다. 저장소(Upstash)가 응답하지 않아도 검색을 막지 않고 인스턴스 메모리로 계속 셉니다 — 상한 장치의 고장이 검색 고장이 되지 않게. CSV 내려받기 링크(`/export/csv/[tok]`)의 압축 해제도 1MB·토큰 10만 자 상한을 둡니다(정상 링크는 URL 12,000자·CSV 45행 안에서 만들어져 닿지 않습니다).
</details>

<details>
<summary><b>자동 점검 (GitHub Actions, 매주)</b></summary>

| 작업 | 하는 일 |
|---|---|
| `health` | 43개 채널의 정상 작동 여부와 응답 속도 확인 |
| `retry-blocked` | 접속이 막힌 6곳이 다시 열렸는지 확인 |
| `nz-harvest` | 뉴질랜드 국립기록원 목록을 미리 받아 두기(접속 불안정 대비) |
| `fixity-watch` | 주요 기록 8건의 내용 변경 여부 확인 → [공개 장부](https://korea-archive-mcp.vercel.app/fixity-ledger.json) 갱신 |
</details>

<details>
<summary><b>저장소 구조와 원칙</b></summary>

- 원격 서버 본체: `app/api/[transport]/route.js`
- 같은 기능의 파이썬 버전은 [korea-archive-marketplace](https://github.com/changgi/korea-archive-marketplace)에 있습니다. 두 저장소는 코드를 올릴 때마다 기능이 같은지 자동으로 검사합니다(`scripts/ci-parity.mjs`).
- 같은 배포에서 웹 페이지도 제공합니다: `/channels`(43개 채널 라이브 현황·**정상/주의/지연 유형별 요약 바**·상태/권역 필터·기관명 검색·응답시간 막대·상태표 JSON/CSV 내려받기·대표 질의 체험·**🎯 연구 목적별 채널 프리셋과 🔗 검색 조건 딥링크(?q=…&ch=…)**, **43채널 통합검색과 3종 인용 각주 복사**·**목록/연표 전환과 RIS·BibTeX·CSV·연구 요약서 4종 일괄 내보내기(전체/체크)**·**🗜️ 통합 연구 패키지(.zip — 안내문·CSV·BIB·RIS·DOC·43채널 현황 6종)**·**KO/EN 전환(?lang=en · localStorage 유지)**·**🕘 최근 검색 히스토리(localStorage 10건)**·**검색 결과 소장기관·자료유형 분포 막대**·**🧺 연구 바구니(다중 선택 큐레이션, localStorage 유지)**·**기관·주제별 채널 전략(주제 10종 1차/교차 조합)과 A4 결재란 포함 .doc 전략·탐색 결과서**, **다중 키워드 비교와 .doc 연구 보고서·UTF-8 BOM 비교표 CSV 내려받기**) · `/agentic-web`(Open Agentic Web — 에이전트 네트워크·브리지·BYOK) · `/help.html` · `/help-en.html` · `/ingitda.html`(브라우저 즉석 검색) · `/examples/`(실제 결과물 예시)
- 채널 목록의 원본은 `lib/channels.js` 하나입니다 — MCP 리소스 `ka://channels`·`/api/channels`·`/channels` 화면이 같은 계산을 씁니다. 연구 프리셋(`lib/presets.js`)도 인벤토리에 실려 나가고(`/api/channels` → `presets`), 딥링크는 `lib/channel_link.js`가 만들고 읽으며, 상태 요약(정상/주의/지연)은 `lib/health_summary.js`가 실측 ms에서 계산합니다 — 셋 다 `scripts/ci-channels-preset-unit.mjs`가 시험합니다.
</details>

## 🔗 배포 주소

| 용도 | 주소 | 상태 |
|---|---|---|
| 원격 MCP 엔드포인트 | `https://korea.archives.ai.kr/api/mcp` | 라이브 |
| 43채널 라이브 현황 | <https://korea.archives.ai.kr/channels> | 라이브 |
| 에이전트 웹 (Open Agentic Web) | <https://korea-archive-mcp.vercel.app/agentic-web> | 라이브 |
| MCP 브리지 (브라우저용) | <https://korea-archive-mcp.vercel.app/api/agentic/mcp> | 라이브 |
| 소개·문서 (GitHub Pages) | <https://korea-archive-mcp-web.archives.ai.kr/> | 라이브 |
| Vercel 기본 주소 | <https://korea-archive-mcp.vercel.app/> | 라이브 |
| 별칭 도메인 | `korea-archive-mcp.archives.ai.kr` | **DNS 미등록 (2026-12-07 확인)** — `korea`와 같은 Vercel 프로젝트이므로 `CNAME korea-archive-mcp → 5cb63349ade52c47.vercel-dns-016.com`(TTL 180)을 추가하면 살아납니다 |

- `korea.archives.ai.kr` · `korea-archive-mcp.archives.ai.kr`는 같은 Vercel 프로젝트의 도메인입니다. 지금은 `korea`만 DNS에 등록돼 있습니다(Google DNS `NXDOMAIN` 확인).

---

## 🔗 이어서 분석 — 3도구 `?q=` 연계 · 공통 내비게이션

43채널에서 찾은 기록을 그대로 기록관리 3도구에 넘깁니다. `/channels` 통합검색 상자 아래
**「이어서 분석」** 줄이 지금 검색어(`?q=`)로 세 도구를 엽니다.

| 도구 | 여는 주소 |
|---|---|
| ⚖️ 법령·조문 챗봇 | `https://archives-law-chatbot.onrender.com/?q=<검색어>` |
| ⏱️ 보존기간 판정 | `https://archive-bm-tools-web.archives.ai.kr/promo/?q=<검색어>` |
| 🏛️ NARA 사례 검색 | `https://nara-ai-project.archives.ai.kr/?q=<검색어>` |

- 검색어는 제어문자 제거 → 공백 정리 → 120자 제한, 링크는 `encodeURIComponent`(화면에는 React 텍스트로만).
- 이 사이트는 이미 `?q=…&ch=…` 딥링크를 읽습니다(`lib/channel_link.js`) — 받는 쪽도 같은 말로 다시 찾습니다.
- 모든 화면(`/`·`/channels`·`/agentic-web`·`/help.html`·GitHub Pages 미러) 아래에 제품군 공통 내비게이션(**G1**)이 붙습니다.

---

## 🧪 성분 — 이 숫자는 어떻게 쟀나

위의 효능은 모두 실측입니다. 재현 명령이 없는 숫자는 광고이므로, 재는 방법을 함께 적습니다.

| 성분 | 지금 값 | 재는 것 | 명령 |
|---|---|---|---|
| 등록 원본 계수 | 채널 **43**(국내 20·국외 21·자체 2·8개국) · 도구 **20** · 프롬프트 6 · 리소스 3 · 골든 **182** | `lib/channels.js`·등록 원본에서 다시 센다(문서가 아니라 코드) | `npm run facts` |
| 문서–코드 수치 동기화 | **어긋남 0** (README·랜딩·콘솔·도움말 9면) | 옛 표기(채널 수 42·문서고 30곳·골든 회귀 180 같은 지난 값)가 현재 주장으로 남아 있으면 실패 | `python3 scripts/verify_doc_sync.py --gate` |
| 게이트 자기시험 | **4/4** | 금지어·도구 수 가드를 일부러 깨서 게이트가 실제로 멈추는가 | `python3 scripts/gate_selftest.py` |
| **E2E 배포 관문** | **4/4** | 라이브 랜딩 HTTP 200 · 배포 MCP `tools/list` 20종 · `report_template(help)` 실제 호출 · 저장소 원본 계수 | `python3 scripts/e2e_gate.py` |
| 회귀 게이트 13종 | 전부 rc 0 | 채널·프리셋·내보내기·재시도·WAF·속도제한·원장·적합성·헬스워치독 | `npm run test:gates` · `node scripts/ci-verify.mjs` |

```bash
npm run facts      # 등록 원본 다시 세기
npm run test:gates # 자기시험 + 문서 수치 동기화
python3 scripts/e2e_gate.py --json reports/e2e.json   # 실제 MCP 왕복
```

E2E 관문은 네트워크가 없으면 라이브 check 를 **건너뜀**으로 남깁니다(통과로 세지 않음 — `--strict` 면 실패).
실패·건너뜀은 `--issue reports/issues` 로 이슈 초안이 됩니다.

## 📄 라이선스 · 기여 · 보안

| 무엇 | 어디 |
|---|---|
| **코드** — MIT | [LICENSE](LICENSE) |
| **문서** — CC BY 4.0 · 기록·이미지 권리는 소장 기관 | [NOTICE.md](NOTICE.md) |
| **기여** — 설치·시험·채널 추가 절차, 초록불의 뜻(차단 vs 회귀) | [CONTRIBUTING.md](CONTRIBUTING.md) |
| **보안 제보** — 비공개 경로·범위·응답 기한 | [SECURITY.md](SECURITY.md) |
| **운영·유지** — 채널이 바뀌었을 때의 절차 | [MAINTAINING.md](MAINTAINING.md) |
| **커뮤니티 기준** — Contributor Covenant v2.1 | [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) |

이 프로젝트는 기록을 소장하지 않습니다 — 결과의 원문·이미지 권리는 각 소장 기관에 있고,
도구는 기관이 표시한 권리(KOGL·PDM·In copyright 등)를 그대로 전달합니다.
기관이 접근을 막으면 **우회하지 않고 사실대로** 표시합니다.

---

<div align="center">

MIT License · 방법론: 송창기 (2026), 국가기록원
협약: KOREAN WAR ARCHIVES 6·25전쟁 아카이브센터

</div>
