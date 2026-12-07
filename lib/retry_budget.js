// 교차검색 소스 타임박스 안에서 채널이 '제 사유'로 실패하게 만드는 예산 계산 — 순수 함수만(route.js·단위 시험 공용).
//
// v5.2에서 NARA는 재시도(6s×3 + 대기)를 넣었지만, 그 합(≈20s)이 교차검색 타임박스(12s)보다 길어
// 결국 'timebox 12s — 응답 지연'으로 덮였다(2026-12-06 22:39Z 골든 실측과 같은 유형). 기관 장애인지
// 파서 회귀인지 가르려면 채널이 타임박스 **안에서** 자기 이름으로 실패해야 한다.
// 그래서 재시도·요청 상한을 남은 예산에서 계산한다(예산 10.5s = 타임박스 12s − 여유 1.5s).
export const SOURCE_TIMEBOX_MS = 12000;
export const SOURCE_RETRY_BUDGET_MS = 10500;
export const MIN_ATTEMPT_MS = 1200; // 이보다 짧은 시도는 하지 않는다(즉시 실패로 위장하지 않게)

export const deadlineOf = (budgetMs = SOURCE_RETRY_BUDGET_MS, now = Date.now()) => now + budgetMs;
export const remainingOf = (deadline, now = Date.now()) => Math.max(0, deadline - now);
// 다음 시도에 쓸 시간이 남아 있는가 — 시도 시간 + 재시도 대기까지 고려한다(모자라면 재시도하지 않고 제 사유로 실패).
export const canAfford = (deadline, costMs, now = Date.now()) => remainingOf(deadline, now) > costMs;
// 이번 시도의 요청 상한 — 예산을 넘지 않게 깎는다(최소 MIN_ATTEMPT_MS).
export const attemptTimeout = (deadline, wantMs, now = Date.now()) => Math.max(MIN_ATTEMPT_MS, Math.min(wantMs, remainingOf(deadline, now)));
