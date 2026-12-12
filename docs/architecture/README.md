# Bakeflow 현재 아키텍처

CLI `0.1.10`, 기본 스킬 `0.1.1`의 소스 기준입니다. Bakeflow는 manifest에 선택된 스킬을 파일로 배포하고 에이전트용 인덱스를 만듭니다. 실제 프로젝트 코드를 분석해 문서를 수정하거나 스킬을 실행하는 엔진은 아닙니다.

## 진입점과 책임

| 모듈 | 실제 책임 | 경계 |
| --- | --- | --- |
| [`src/cli.js`](../../src/cli.js) | 명령·대상 파싱, 현재 디렉터리 또는 `--project` 선택, 오류 출력·종료 코드 | 루트 자동 탐색·대화형 init 없음 |
| [`src/manifest.js`](../../src/manifest.js), [`src/schemas.js`](../../src/schemas.js) | YAML 읽기와 Zod 검증 | 배포 JSON Schema를 런타임에서 실행하지 않음 |
| [`src/setup.js`](../../src/setup.js) | 없는 문서 설치, 새 manifest와 registry 생성, sync/prepare/doctor 조합 | 기존 manifest·문서는 보존, 중간 실패 롤백 없음 |
| [`src/cache.js`](../../src/cache.js) | local registry의 선택 스킬 이름·버전 확인 후 캐시 교체 | Git registry, 의존성 해석, 자동 버전 선택 없음 |
| [`src/prepare.js`](../../src/prepare.js) | generated symlink·Codex 인덱스·snapshot, 선택 시 `.codex/skills` 복사와 AGENTS 컨텍스트 관리 블록 추가 | 기존 설치 스킬은 교체, 선택에서 빠진 폴더는 자동 삭제하지 않음 |
| [`src/claude.js`](../../src/claude.js) | Claude frontmatter 추가, 지원 파일 복사, 인덱스와 관리 블록 작성 | `.claude/CLAUDE.md`의 관리 블록 밖 내용 보존 |
| [`src/discover.js`](../../src/discover.js) | 정해진 후보 디렉터리 존재와 루트 `skills/` 목록 탐색 | 코드 의미 분석·설치 스킬 사용량 측정 없음 |
| [`src/doctor.js`](../../src/doctor.js) | 설정·원본 metadata·파일/링크 및 공통 컨텍스트 snapshot·agent policy 설치 상태 검사 | 일반 skills 전체 무결성, 실제 도구의 문서 읽음·준수, 문서 의미는 검사하지 않음 |
| [`src/shared-context.js`](../../src/shared-context.js), [`src/context-output.js`](../../src/context-output.js) | 공통 문서 참조·bounded digest, adapter별 snapshot, managed 진입 지침, stale/diverged 진단 | 문서 본문 복제·실행 준수 인증·채팅 동기화 없음 |
| [`src/paths.js`](../../src/paths.js) | 프로젝트 상대 경로와 캐시 경로 계산 | CLI는 프로젝트 cache 기본값을 주입; 내부 API 직접 호출 시 기본 home cache와 다름 |

## 데이터 흐름과 원본 소유권

```mermaid
flowchart LR
  M[engineering.yaml] --> S[sync]
  R[선언된 local registry / skills] --> S
  S --> C[ENGINEERING_HOME / cache / 이름 / 버전]
  C --> P[prepare]
  P --> G[프로젝트 generated 인덱스와 링크]
  P --> A[Codex 또는 Claude 설치 사본]
  D[프로젝트 docs] --> G
```

새 manifest를 만드는 setup만 npm 내장 스킬을 `.engineering/registry/skills`로 복사합니다. 이때 같은 디렉터리가 이미 있으면 교체하므로 manifest를 잃은 맞춤 registry의 복구 수단으로 사용하면 안 됩니다. 기존 프로젝트에서는 manifest가 지정한 npm 설치 경로, 체크아웃 또는 맞춤 registry를 사용합니다. 이 저장소는 `registry.path: .`로 `skills/`를 원본으로 사용합니다. `.engineering/generated`, `.codex/skills`, `.claude/skills`는 수정 원본이 아닙니다.

문서 배포 원본은 `docs/blueprints/`입니다. setup은 목차·가이드 4종과 템플릿 9종을 누락된 경로에만 복사합니다. 이 저장소의 `docs/`는 패키지 사용법과 자체 개발 문서를 담으며 blueprint 수정이 설치된 프로젝트에 자동 전파되지는 않습니다.

## 설정 검증과 오류 한계

`schemas/engineering.schema.json`은 편집기용 계약이며 `src/schemas.js`의 런타임 검증과 완전히 같지 않습니다. JSON Schema는 추가 속성과 빈 skills 목록을 금지하지만 Zod 객체는 추가 속성을 제거하고 빈 skills record를 허용합니다. 두 스키마 모두 `git` 값을 표현할 수 있어도 sync/doctor는 local만 지원합니다. 이 차이는 현재 구현 한계로 남으며 새 기능으로 해석하지 않습니다.

경로 값은 신뢰할 수 있는 프로젝트 설정을 전제로 해석합니다. 임의 manifest를 안전하게 실행하는 sandbox나 registry 신뢰성 인증은 구현하지 않았습니다. sync와 prepare는 순차 파일 작업이므로 실패 전에 일부 산출물이 갱신될 수 있습니다.

## 설계 이력과 검증

[초기 설계 문서](../../engineering-skills-architecture.md)는 원격 registry, lockfile, 확장 병합, 인터뷰와 추가 어댑터 제안을 포함합니다. 현재 구현 기준은 이 문서와 [사용법](../USAGE.ko.md)이며 제안을 구현 완료로 해석하지 않습니다. 현재 동작을 설명하는 보완이므로 새 제품 아키텍처 결정이나 소급 ADR 승인은 만들지 않았습니다.

[CLI 동작·검증 대응](../specs/cli.md)과 [검증 결과](../verification.md)를 함께 읽습니다.

공통 컨텍스트는 [설계 참조 명세](../shared-design-context.md), 비용 프로필은 [설정 생성 명세](../agent-cost-profiles.md)를 따릅니다. 두 기능의 managed markers와 검증 책임은 분리됩니다.
