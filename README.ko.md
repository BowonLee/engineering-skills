# Bakeflow

[English](README.md) | 한국어

Bakeflow는 언어와 제품 방향이 서로 다른 프로젝트에서도 반복되는 개발 원칙, 아키텍처 검토, 문서화, 스펙-구현 일치성 검토를 균일하게 관리하기 위한 CLI입니다.

여기서 "균일함"은 모든 프로젝트가 같은 규칙을 그대로 따라야 한다는 뜻이 아닙니다. Bakeflow는 공통으로 반복되는 추상 스킬 구조를 제공하고, 각 프로젝트는 그 스킬을 자신의 아키텍처, ADR, 디자인 시스템, 개발 사양에 맞게 적용하고 발전시킵니다.

핵심 목적은 간단합니다.

- 프로젝트마다 반복해서 설명해야 하는 구현/리뷰 규칙을 스킬로 관리합니다.
- `engineering.yaml` manifest를 기준으로 필요한 스킬과 문서 위치를 선언합니다.
- 공통 스킬과 프로젝트 고유 컨텍스트를 분리합니다.
- 문서, ADR, 아키텍처, 스펙, 구현이 서로 어긋나는 drift를 발견하기 쉽게 만듭니다.
- Codex와 Claude Code가 읽을 수 있는 프로젝트 로컬 산출물을 생성합니다.
- `bakeflow doctor`로 설정이 정상인지 검증합니다.

문서 전체 구조는 [docs/README.ko.md](docs/README.ko.md)를 보세요. 자세한 사용법은 [docs/USAGE.ko.md](docs/USAGE.ko.md)에, 기본 스킬 설명은 [docs/SKILLS.ko.md](docs/SKILLS.ko.md)에 있습니다. 영어 문서는 [docs/README.md](docs/README.md)와 [docs/USAGE.md](docs/USAGE.md)에 있습니다.

## 빠른 시작

Codex용으로 설정:

```bash
npx --yes @bakerleebb/bakeflow setup --codex
```

Claude Code용으로 설정:

```bash
npx --yes @bakerleebb/bakeflow setup --claude
```

둘 다 설정:

```bash
npx --yes @bakerleebb/bakeflow setup all
```

배포된 패키지 확인:

```bash
npm view @bakerleebb/bakeflow version
npx --yes @bakerleebb/bakeflow --help
```

CLI `0.1.8`과 기본 스킬 `0.1.1`은 2026-11-29 npm에 배포했습니다. 같은 버전을 재현하려면 `npx --yes @bakerleebb/bakeflow@0.1.8 setup --codex`를 사용합니다. 버전을 생략한 npx 명령은 npm 배포본을 사용하며 로컬 체크아웃의 수정 내용을 읽지 않습니다. [배포 기록](docs/NPM-RELEASE.ko.md)을 참고하세요.

## 생성되는 파일

Codex 설정은 다음을 만듭니다.

```text
.engineering/generated/context.md
.engineering/generated/skills/
.codex/skills/
```

Claude Code 설정은 다음을 만듭니다.

```text
.engineering/generated/claude-context.md
.claude/CLAUDE.md
.claude/skills/
```

`setup`은 manifest가 없을 때만 `.engineering/registry`에 기본 스킬을 복사합니다. 기존 manifest가 있으면 지정된 registry를 사용합니다. 캐시는 기본 `.engineering/cache`이며 `ENGINEERING_HOME`으로 바꿀 수 있습니다. 문서 4종과 템플릿 9종을 없는 경로에만 설치하고 `.gitignore`에 생성물 경로를 추가합니다. 실제 프로젝트 문서의 내용 대조·갱신은 에이전트가 별도로 수행해야 합니다.

## 기본 스킬

Bakeflow의 기본 스킬은 특정 언어나 프레임워크가 아니라 대부분의 프로젝트에서 반복되는 엔지니어링 관리 문제를 다룹니다.

- `feature-design`: 기능 요청과 스펙을 구현 가능한 설계 단위로 분해하고, 요구 추가·축소 때 기존 명세와 비목표를 다시 확인합니다.
- `architecture-design`: 시스템, 모듈, 기능의 아키텍처 대안과 선택안을 설계하며 현재 구조·선택한 변경·미구현 제안을 구분합니다.
- `adr-authoring`: 아키텍처 결정의 배경, 대안, 결과, 검증 기준, 기존 결정과의 대체·보완 관계를 ADR로 기록합니다.
- `system-diagram`: 아키텍처와 데이터 흐름을 Mermaid/C4 스타일 다이어그램으로 표현합니다.
- `implementation-guidelines`: 아키텍처, ADR, 검증 기대치를 지키며 구현하고 변경 동작을 설명하는 기존 문서까지 확인합니다.
- `clean-architecture-docs`: Clean Architecture 경계와 코드-문서 대응을 검증하되, 작은 프로젝트의 중앙 아키텍처 문서도 인정합니다.
- `code-review`: 변경 사항을 아키텍처, 문서, 테스트 증거, 검증 공백 기준으로 리뷰합니다.
- `documentation-consistency`: 문서, ADR, 설계 노트, 구현이 서로 맞는지 확인하고 영향 문서별 처리 상태를 구분합니다.
- `architecture-drift-review`: 구현이 문서화된 아키텍처와 의존 방향에서 벗어났는지 검토하고 의도됨·우발적·미기록·무해를 구분합니다.
- `spec-to-implementation-review`: 스펙, 수용 기준, 테스트, 구현, 문서, 미검증 상태 사이의 누락을 찾습니다.

## 프로젝트별 발전 방식

가져간 프로젝트는 `.engineering/registry/skills`에 복사된 기본 스킬을 출발점으로 사용할 수 있습니다.

권장 흐름:

1. 공통 스킬을 그대로 적용합니다.
2. 설치된 `docs/README.md`와 `docs/document-guide.md`를 읽고 프로젝트의 공통 절차와 기능을 문서화합니다.
3. 반복되는 프로젝트 고유 규칙은 프로젝트 내부 스킬이나 문서로 먼저 기록합니다.
4. 여러 기능에서 검증된 규칙만 공통 스킬 후보로 승격합니다.
5. 공통화할 수 없는 규칙은 프로젝트 컨텍스트로 남깁니다.

이 구조는 공통 원칙을 유지하면서도 프로젝트별 차이를 억지로 지우지 않기 위한 것입니다.

기존 프로젝트에서 `bakeflow setup`을 다시 실행하면 현재 `engineering.yaml`에 지정된 registry를 재사용합니다. 이미 복사된 프로젝트 로컬 스킬을 새 기본 스킬로 자동 교체하지 않습니다. 로컬 체크아웃의 스킬을 적용하려면 프로젝트의 `engineering.yaml`에서 `registry.path`를 실제 체크아웃 루트로 지정하고 필요한 스킬을 `0.1.1`로 고정한 뒤 `bakeflow sync`와 `bakeflow prepare codex --install-skills` 또는 `bakeflow prepare claude`를 실행하세요. manifest는 하나의 registry root만 가리키므로, 프로젝트 고유 스킬이 이 체크아웃에 없다면 기존 프로젝트 registry를 유지하고 필요한 공유 스킬 폴더와 `skill.yaml` metadata만 병합하세요.

## 주요 명령

```bash
bakeflow setup --codex
bakeflow setup --claude
bakeflow setup all
bakeflow sync
bakeflow prepare codex --install-skills
bakeflow prepare claude
bakeflow doctor
```

## 패키지 포함물

npm 패키지에는 다음이 포함됩니다.

- CLI 소스: `src/`
- 기본 스킬: `skills/`
- 스키마: `schemas/`
- 영어 문서: `README.md`, `docs/README.md`, `docs/USAGE.md`
- 한글 문서: `README.ko.md`, `docs/README.ko.md`, `docs/USAGE.ko.md`, `docs/SKILLS.ko.md`
- 설치용 문서 원본: `docs/blueprints/`의 목차·가이드 4종과 템플릿 9종. 기존 대상 문서는 보존
- 설계 문서: `engineering-skills-architecture.md`

## 개발

```bash
npm install
npm test
npm run pack:check
```

## 공통 설계 참조 (0.1.10)

두 어댑터가 문서 참조와 읽기 절차를 공유하고, doctor가 stale·참조 불일치를 확인합니다. 설치 경계와 작업 인계, 검증 범위는 [공통 설계 참조](docs/shared-design-context.md)를 참고하세요.
