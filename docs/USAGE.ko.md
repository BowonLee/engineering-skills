# Bakeflow 사용법

[문서 지도](README.ko.md) | [English](USAGE.md) | 한국어

Bakeflow는 프로젝트의 엔지니어링 스킬과 컨텍스트 문서를 에이전트별 형식으로 준비하는 CLI입니다.

## 기본 개념

흐름은 다음과 같습니다.

```text
engineering.yaml
  -> bakeflow sync
  -> .engineering/cache
  -> bakeflow prepare codex 또는 bakeflow prepare claude
  -> .engineering/generated/*
  -> .codex/skills 또는 .claude/skills
```

`engineering.yaml`은 프로젝트 manifest입니다. 어떤 스킬을 사용할지, 프로젝트 문서가 어디에 있는지 선언합니다.

Bakeflow의 목적은 모든 프로젝트를 동일하게 만드는 것이 아니라, 공통적으로 반복되는 엔지니어링 검토 구조를 제공하고 프로젝트별 세부 규칙은 각 프로젝트의 문서와 스킬에서 발전시키는 것입니다.

적용 전에는 항상 대상 프로젝트 루트를 확인해야 합니다. `engineering.yaml`이나 생성된 컨텍스트가 없는 프로젝트는 Bakeflow 미설정 상태로 보고하고, 같은 workspace의 다른 프로젝트 설정을 물려받았다고 가정하지 않습니다.

## npx 한 줄 설정

Codex용:

```bash
npx --yes @bakerleebb/bakeflow setup --codex
```

Claude Code용:

```bash
npx --yes @bakerleebb/bakeflow setup --claude
```

둘 다:

```bash
npx --yes @bakerleebb/bakeflow setup all
```

이 명령은 다음을 자동 처리합니다.

- `engineering.yaml`이 없으면 생성
- manifest가 없을 때만 `.engineering/registry`에 기본 스킬 복사
- `.engineering/cache`를 프로젝트 로컬 캐시로 사용
- `docs/README.md`, `docs/document-guide.md`, `docs/development-workflow.md`, `docs/korean-writing.md`와 `docs/templates/`의 양식 8개 설치
- 기존 프로젝트에서 setup을 다시 실행해도 같은 경로의 문서 및 기존 매니페스트 보존
- 스킬 동기화
- Codex 또는 Claude Code용 산출물 생성
- `bakeflow doctor` 실행
- `.gitignore`에 생성물/캐시 경로 추가
- Codex 설치 시 개발 절차 문서가 있으면 `AGENTS.md`에 참조 지침 추가

`setup`은 애플리케이션 코드를 분석하거나 기존 프로젝트 문서를 갱신하지 않습니다. 에이전트가 별도로 실제 코드와 문서를 대조해야 합니다. `core/`·`feature/`는 필요한 경우 채택하는 문서 구조이며 자동 생성하지 않습니다.

기존 `engineering.yaml`이 있으면 `setup`은 그 manifest에 지정된 registry를 그대로 사용합니다. 이미 복사된 프로젝트 스킬을 새 기본 스킬로 자동 교체하지 않습니다.

CLI `0.1.8`과 기본 스킬 `0.1.1`은 2026-11-29 npm에 배포했습니다. 같은 버전을 재현하려면 `@bakerleebb/bakeflow@0.1.8`로 지정합니다. 버전을 생략한 npx 명령도 로컬 수정본이 아닌 npm 배포본을 사용합니다.

## 생성 파일

공통:

```text
.engineering/
├── cache/
├── generated/
└── registry/
```

Codex:

```text
.engineering/generated/context.md
.codex/skills/
```

Claude Code:

```text
.engineering/generated/claude-context.md
.claude/CLAUDE.md
.claude/skills/
```

## 기존 프로젝트에 적용

프로젝트 루트에서 실행합니다.
`/path/to/project`는 예시 경로이므로 실제 프로젝트 경로로 바꿔야 합니다.

```bash
cd /path/to/project
npx --yes @bakerleebb/bakeflow setup all
```

설정 후 Codex에는 이렇게 지시하면 됩니다.

```text
Read .engineering/generated/context.md first.
Use the relevant generated skills and project context files for this task.
```

Claude Code는 `.claude/CLAUDE.md`와 `.claude/skills/`를 자동으로 읽을 수 있습니다. Bakeflow는 `.claude/CLAUDE.md`에 관리 블록을 추가합니다.

로컬 체크아웃의 `0.1.1` 스킬을 기존 프로젝트에 시험 적용하려면 프로젝트의 `engineering.yaml`에서 `registry.path`를 실제 체크아웃 루트로 지정하고 필요한 스킬 버전을 `0.1.1`로 고정한 뒤 동기화와 prepare를 다시 실행합니다.

```yaml
registry:
  type: local
  path: /absolute/path/to/engineering-skills

skills:
  implementation-guidelines: 0.1.1
  documentation-consistency: 0.1.1
  architecture-drift-review: 0.1.1
```

```bash
bakeflow sync
bakeflow prepare codex --install-skills
# 또는
bakeflow prepare claude
```

프로젝트 고유 스킬이나 설정을 지우지 말고, 공유 스킬 변경과 로컬 규칙을 의도적으로 병합하세요. manifest는 하나의 registry root만 가리키므로, 커스텀 선언 스킬이 이 체크아웃에 없다면 기존 프로젝트 registry를 유지하고 필요한 공유 스킬 폴더와 `skill.yaml` metadata만 그 registry에 복사하거나 병합하세요.

## 명령어

```bash
bakeflow setup --codex
bakeflow setup --claude
bakeflow setup all
bakeflow init --discover
bakeflow sync
bakeflow prepare codex --install-skills
bakeflow prepare claude
bakeflow doctor
```

## 기본 스킬과 적용 대상

기본 스킬 metadata의 현재 버전은 `0.1.1`입니다. CLI 패키지 버전과 별도로 관리됩니다.

```text
feature-design                 기능 추가·축소와 기존 명세/비목표 재확인
architecture-design            현재 구조·선택한 변경·미구현 제안 분리
adr-authoring                  결정, 대안, 검증, 부분 대체·보완 관계 기록
system-diagram                 필요한 구조 변화만 Mermaid/C4 다이어그램으로 연결
implementation-guidelines       구현 전후 문서 영향과 검증 상태 확인
clean-architecture-docs         논리적 경계와 중앙 아키텍처 문서의 충분성 검토
code-review                     코드, 문서, 테스트, 검증 공백 리뷰
documentation-consistency       상충 설명 검색과 영향 문서별 처리 상태 분류
architecture-drift-review       의도됨·우발적·미기록·무해 drift 분류
spec-to-implementation-review   요구사항별 구현·테스트·문서·미검증 상태 매핑
```

프로젝트별 세부 규칙은 설치된 `docs/document-guide.md`를 기준으로 실제 책임에 맞는 문서에 기록합니다. 여러 프로젝트에서 반복 검증된 규칙만 공통 스킬로 승격하는 것이 권장 흐름입니다.

각 스킬의 목적, 실행 흐름, 피해야 할 패턴은 [기본 스킬 문서](SKILLS.ko.md)에 정리되어 있습니다.

스킬은 작업에 맞게 선택합니다. 모든 작업에 10개 스킬이 의무 적용되는 것은 아닙니다. 스킬이 설치됐거나 AI가 읽었다는 사실도 과거 작업에 실제로 호출됐다는 증거가 아닙니다. 런타임 관측 기록, 에이전트 자기보고, 변경 파일, 생성 context는 서로 다른 증거 수준으로 구분해야 합니다.

완료 보고에서는 구현, 문서, 검증을 분리합니다. 영향 문서는 갱신, 유지(이유), 과거 기록 전환, 미해결 중 하나로 표현하고, 빌드·시뮬레이터·실기기·외부 서비스 검증을 구분합니다. 현재 Bakeflow는 새 telemetry, 자동 semantic adequacy 점수, heading 존재만으로 의미 충족을 증명하는 기능을 제공하지 않습니다.

## 패키지 확인

npm에 배포된 패키지를 확인합니다.

```bash
npm view @bakerleebb/bakeflow name version bin files --json
npx --yes @bakerleebb/bakeflow --help
```

패키지 tarball에 문서가 포함되는지 확인합니다.

```bash
npm pack @bakerleebb/bakeflow --dry-run
```

로컬 개발 중에는 다음을 사용합니다.

```bash
npm test
npm run pack:check
```

## 현재 한계

현재 지원 범위:

- local registry
- Codex adapter
- Claude Code adapter
- 프로젝트 로컬 스킬 설치
- 기본 구현/리뷰 스킬

아직 남은 확장:

- Git registry resolution
- lockfile
- 스킬 의존성 해석
- OMC/OMX adapter

## npm 설치본을 스킬 원본으로 사용하기

프로젝트 전용으로 수정한 스킬이 없다면 npm 잠금 파일로 원본 버전을 고정할 수 있습니다.

```sh
npm install --save-dev --save-exact @bakerleebb/bakeflow@0.1.8
```

기존 manifest의 `registry.path`를 `./node_modules/@bakerleebb/bakeflow`로 바꾸고, 선택 스킬의 버전을 `0.1.1`로 맞춥니다. 이후 `npx bakeflow setup codex` 또는 `npx bakeflow setup all`을 실행합니다. 새 환경에서는 `npm ci` 후 같은 setup을 실행합니다. 기존 `.engineering/registry`는 자동 삭제되지 않지만, manifest가 가리키지 않으면 사용하지 않습니다. 맞춤 스킬이 있으면 단일 registry에 필요한 스킬을 함께 유지하고 내용을 먼저 병합해야 합니다.

## 재실행과 오류 처리

- `sync`는 이름·버전을 검사한 뒤 선택 스킬의 캐시 디렉터리를 교체합니다. `prepare codex --install-skills`와 `prepare claude`도 선택 스킬 설치 디렉터리를 교체합니다. 설치본 직접 편집은 다음 실행 때 사라질 수 있습니다.
- manifest에서 제거한 스킬의 오래된 캐시·설치 디렉터리는 자동 정리하지 않습니다. 생성 인덱스의 선택 목록과 남아 있는 디렉터리를 구분합니다.
- 기존 `docs/` 문서는 보존합니다. 가이드·템플릿의 새 배포 내용도 같은 경로에 파일이 있으면 자동 덮어쓰지 않습니다.
- `setup`은 문서 설치 → manifest가 없으면 기본 manifest 생성 → ignore 갱신 → manifest 파싱·검증 → sync → prepare → doctor 순으로 진행합니다. 실패 전 생성한 파일을 되돌리는 트랜잭션은 없습니다.
- `ENGINEERING_HOME`은 캐시 위치만 바꿉니다. 생성 인덱스와 어댑터 설치 파일은 대상 프로젝트 안에 남습니다. CLI에서 `--project`를 생략하면 현재 작업 디렉터리가 루트이며 상위 프로젝트를 자동 검색하지 않습니다.

## doctor가 보장하는 범위

`doctor`는 manifest, registry의 스킬 metadata, 캐시 존재, generated 링크의 종류, Codex `SKILL.md` 존재, context 경로 존재를 확인합니다. 현재 저장소는 2026-11-29 기준 `51 passed, 0 warnings, 0 failed`이며, 개수는 선택 스킬과 context 수에 따라 달라집니다. 실패가 있으면 종료 코드 1, 경고만 있으면 종료 코드 0입니다.

Codex·Claude 인덱스 중 하나만 있어도 generated context 검사는 통과하고 `.codex/skills` 전체가 없으면 선택 설치가 없는 것으로 통과합니다. 캐시·설치본의 본문이나 버전 일치, symlink 대상의 유효성, Claude 설치본 전체, 문서 내용의 정확성, 스킬 실제 실행 여부는 검사하지 않습니다. `doctor` 통과만으로 문서 정합성이나 스킬 배포 무결성을 주장하지 마세요. 이 작업의 별도 검증 근거는 [문서 정합성 검증](verification.md)에 있습니다.

manifest가 없는데 `.engineering/registry/skills`가 남아 있으면 기본 setup은 그 디렉터리를 내장 스킬로 교체합니다. 맞춤 원본을 보존하고 기존 manifest를 복구한 뒤 실행해야 합니다. `AGENTS.md`와 `.claude/CLAUDE.md`는 setup이 추가하는 ignore 대상이 아닙니다. 공통 생성 파일 예시의 registry는 새 manifest 생성 때만 생기며 캐시 위치는 `ENGINEERING_HOME`에 따라 달라집니다.
