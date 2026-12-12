# Codex·Claude 공통 설계 참조 보완

상태: 정적 구현·검증 완료, 2026-12-12. 기준: Bakeflow 0.1.9. 제품 출력 일치 대신 공통 설계·스킬 버전·완료 기준의 참조 일관성을 다룬다.

## 범위와 현재 상태

현재 두 adapter는 같은 manifest context를 별도 코드로 직렬화한다. Claude에는 컨텍스트 진입 블록이 있고 Codex는 install-skills 시 workflow 한 줄만 추가한다. doctor는 컨텍스트 존재 여부만 확인한다. 공통 문서는 프로젝트 원본이며 generated index는 locator다.

## 변경안

- 공통 모듈로 문서 참조/읽기 절차와 deterministic source snapshot을 구성한다. Context에 선언한 파일/디렉터리와 자동 참조하는 개발 절차·문서 가이드·한국어 기준·인계 양식이 대상이다. 스킬 선언 이름/버전도 identity에 포함한다. 문서 본문을 생성물에 복제하지 않는다.
- 각 adapter별 snapshot sidecar를 별도로 저장한다. 한쪽만 재생성해도 다른 쪽 stale을 숨기지 않는다. 현재 시각/absolute project root는 digest에서 제외한다. missing/unreadable/symlink/unsupported 입력은 명시해 참조 완전성을 과장하지 않는다. 순환·생성물 자기 참조를 피하고 읽기 범위를 제한한다.
- Codex install-skills/setup 시 AGENTS.md에 managed context 진입 블록을 설치한다. 일반 prepare의 생성-only 경계와 기존 workflow directive는 유지한다. Claude의 기존 managed block은 공통 절차를 참조하도록 갱신한다. 두 경우 marker 밖 bytes 보존, duplicate/broken markers는 거부한다. agent-policy 블록과 별도 marker를 쓴다.
- doctor는 원본 변경·참조/스킬 버전 변경·생성물 수정·metadata 누락·두 adapter 간 snapshot 불일치를 정적으로 진단한다. 한 adapter만 있으면 다른 adapter 설치를 강요하지 않는다. runtime 읽음/준수 여부는 판정하지 않는다.
- 배포 blueprint에 task-handoff 양식 추가: 기준 spec/ADR/revision, 목표/비목표, 완료/남음, 테스트/미검증, 결정과 변경 경계. setup은 기존 양식을 보존하고 누락 경로만 설치한다.

## 적용 순서와 소유권

공통 snapshot 모듈 및 단위 테스트 → adapter 연결/managed instructions/doctor → 인계 양식·문서 → 통합/회귀/pack 및 독립 검토. 새 의존성, 모델 실행, 도구 자동 전환, 공유 채팅 동기화는 제외한다. 기존 비용 프로필 정책 유지. 이전 릴리스 요청은 완료됐으며 이번 변경은 별도 게시를 하지 않는다.

## 검증 기준

| ID | 입력 | 기대 결과 | 방법 |
| --- | --- | --- | --- |
| SC-01 | 같은 manifest로 양쪽 prepare | 공통 참조·규칙·source digest 같음 | 통합 |
| SC-02 | 문서 변경·추가·삭제, 선언/스킬 버전 변경 | 각 기존 생성물 stale; 양쪽 재생성 후 current | 단위/통합 |
| SC-03 | 한쪽만 재생성 | 다른 쪽 stale 및 adapter 불일치 표시 | 통합 |
| SC-04 | 순서 변경·다른 임시 root의 동일 입력 | 동일 snapshot/digest | 단위 |
| SC-05 | 사용자 지침+OMX+agent-policy 블록 | 관리 블록 밖 bytes 유지, 반복 설치 idempotent | 회귀/통합 |
| SC-06 | legacy metadata 없음, 손상·중복 marker, symlink/missing 입력 | 명시적 warn/fail, false current 없음 | 음성 대조 |
| SC-07 | Codex only/Claude only/일반 prepare/setup all | 기존 명령 경계 유지, 원하는 표면만 필요 | 회귀 |
| SC-08 | 새 설치/기존 인계 양식 | 양식 배포 및 기존 문서 보존 | setup/pack |
| SC-09 | 문서/metadata 검사 성공 | 정적 참조 일치로만 보고; runtime 준수 보장 없음 | 출력/문서 검토 |

결과: `docs/verification/shared-context.md`에 기록한다.

## 완료 기록

SC-01~09 정적 검증 완료. 전체 테스트94개, 패키지 구성 검사, JS 문법·diff 검사 통과 및 독립 Critic OKAY. [검증 결과](../verification/shared-context.md)에 runtime 준수 미검증과 snapshot 범위를 구분했다.
