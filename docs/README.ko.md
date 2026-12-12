# Bakeflow 문서 지도

이 디렉토리는 두 종류의 문서를 함께 둡니다.

첫째, `@bakerleebb/bakeflow` 패키지를 설명하는 문서입니다. CLI 사용법, 기본 스킬, 패키지의 설계 의도를 확인할 때 사용합니다.

둘째, 이 저장소의 현재 아키텍처와 CLI 동작 명세를 담습니다. 도입 프로젝트에 복사할 가이드·템플릿 원본은 `docs/blueprints/`로 분리되어 있습니다. 도입 프로젝트의 기존 기능 명세를 대체하지 않습니다.

## 패키지 설명 문서

- [사용법](USAGE.ko.md): `npx`, `setup`, `sync`, `prepare`, `doctor` 실행 방법
- [기본 스킬 문서](SKILLS.ko.md): Bakeflow가 제공하는 기본 스킬의 목적, 실행 흐름, 피해야 할 패턴
- [English usage](USAGE.md): 영어 사용법 문서
- [Architecture note](../engineering-skills-architecture.md): 패키지 설계 배경과 구현 방향

## 도입 프로젝트 컨텍스트 디렉토리

이 저장소의 manifest는 다음 위치를 컨텍스트로 선언합니다. 새 프로젝트의 기본 manifest는 discovery가 실제로 찾은 컨텍스트 디렉터리만 추가합니다.

```text
docs/architecture     아키텍처, 경계, 의존 방향
docs/adr              아키텍처 결정 기록
docs/design-system    디자인 시스템, UI 규칙, 상호작용 기준
docs/specs            기능 스펙, 수용 기준, 제품 요구사항
```

이 위치의 문서는 프로젝트마다 달라지는 세부 규칙을 담습니다. 여러 프로젝트에서 반복 검증된 내용만 Bakeflow의 공통 스킬로 승격하는 것이 권장 흐름입니다.

## 에이전트가 읽는 순서

1. `.engineering/generated/context.md` 또는 `.engineering/generated/claude-context.md`를 먼저 읽습니다.
2. 현재 작업에 필요한 스킬만 선택해서 읽습니다.
3. 선택한 스킬이 요구하는 프로젝트 컨텍스트 문서만 추가로 읽습니다.
4. 코드, 문서, ADR, 스펙 사이의 불일치가 있으면 작업 결과에 명시합니다.

이 순서는 공통 스킬 구조는 유지하되, 프로젝트별 판단은 각 프로젝트의 문서에서 가져오게 하기 위한 것입니다.

## Bakeflow 작업 기준

- [설치와 갱신](bakeflow-setup.md): CLI 0.1.8, 스킬 0.1.1, 원본·생성 파일 구분과 검증 기록
- [개발 절차](development-workflow.md): 계획, 구현, 기준별 검증, 문서 반영
- [문서 작성 가이드](document-guide.md)와 [한국어 작성 기준](korean-writing.md)
- [설계 계획](templates/design-plan.md), [기능 명세](templates/feature-spec.md), [QA 결과](templates/qa-result.md) 양식

기존 `architecture/`, `adr/`, `design-system/`, `specs/`의 책임을 유지합니다. 가이드의 `core/`·`feature/`는 필요한 경우에만 도입하며 기존 문서를 일괄 이동하지 않습니다.

## 현재 구현과 검증

- [현재 아키텍처](architecture/README.md): 실제 모듈 책임, 원본·생성 파일, 오류 한계
- [CLI 동작과 검증 대응](specs/cli.md): 입력·결과와 코드·테스트 연결
- [문서 정합성 검증](verification.md): 수정한 불일치와 직접 실행한 근거
- [npm 배포](NPM-RELEASE.ko.md): 버전 변경 조건과 0.1.8 배포 기록

루트의 초기 아키텍처 문서는 설계 이력과 확장 제안입니다. 스킬 평가·피드백 문서는 작성 시점의 관측이며 현재 배포·설치 상태와 구분합니다.

## 서브에이전트 비용 프로필

[설정 생성·설치 안내](agent-cost-profiles.md) · [실환경 QA 양식](templates/agent-policy-qa.md) · [구현 검증 기록](verification/agent-cost-profiles.md)

## 공통 설계와 작업 인계

[Codex·Claude 공통 설계 참조](shared-design-context.md) · [작업 인계 양식](templates/task-handoff.md) · [검증 기록](verification/shared-context.md)
