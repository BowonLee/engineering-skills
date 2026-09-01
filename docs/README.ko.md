# Bakeflow 문서 지도

이 디렉토리는 두 종류의 문서를 함께 둡니다.

첫째, `@bakerleebb/bakeflow` 패키지를 설명하는 문서입니다. CLI 사용법, 기본 스킬, 패키지의 설계 의도를 확인할 때 사용합니다.

둘째, Bakeflow를 도입한 프로젝트가 자신의 아키텍처, ADR, 디자인 시스템, 기능 스펙을 채워 넣기 위한 컨텍스트 디렉토리입니다. 이 디렉토리는 모든 프로젝트가 같은 결정을 따르게 하려는 위치가 아니라, 공통 스킬이 프로젝트별 맥락을 읽을 수 있게 하는 기준 위치입니다.

## 패키지 설명 문서

- [사용법](USAGE.ko.md): `npx`, `setup`, `sync`, `prepare`, `doctor` 실행 방법
- [기본 스킬 문서](SKILLS.ko.md): Bakeflow가 제공하는 기본 스킬의 목적, 실행 흐름, 피해야 할 패턴
- [English usage](USAGE.md): 영어 사용법 문서
- [Architecture note](../engineering-skills-architecture.md): 패키지 설계 배경과 구현 방향

## 도입 프로젝트 컨텍스트 디렉토리

Bakeflow는 기본 manifest에서 다음 위치를 프로젝트 컨텍스트로 사용합니다.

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
