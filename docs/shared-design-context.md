# Codex·Claude 공통 설계 참조

이 기능은 두 도구가 같은 설계·결정·완료 기준을 찾도록 돕습니다. 출력 코드나 설명을 동일하게 만들거나, 에이전트가 문서를 실제로 읽고 따랐음을 증명하지 않습니다. 0.1.10 릴리스에 포함한 기능입니다.

## 공통 원본 지정

설계 원본은 프로젝트 문서에 한 번만 유지하고 `engineering.yaml`에서 연결합니다. 기존 manifest schema를 그대로 사용합니다.

```yaml
context:
  principles: ./docs/project-principles.md
  architecture: ./docs/architecture
  adr: ./docs/adr
  specs: ./docs/specs
```

위 파일·디렉터리는 실제 프로젝트에 맞게 작성하거나 경로를 바꿉니다. 누락된 문서를 이미 존재하는 설계로 간주하지 않습니다. 개발 절차·문서 가이드·한국어 기준·문서 목차·작업 인계 양식은 존재하면 함께 참조합니다.

```sh
bakeflow setup all
bakeflow doctor
```

기존 설치에서 문서 원본만 바뀌었다면 다음 명령으로 양쪽 인덱스를 갱신합니다.

```sh
bakeflow prepare codex
bakeflow prepare claude
bakeflow doctor
```

Codex의 일반 prepare는 설정 생성만 수행합니다. 처음 `AGENTS.md` 진입 지침과 native skills를 설치할 때는 `bakeflow prepare codex --install-skills` 또는 setup을 사용합니다. Claude prepare는 기존 동작대로 native skills와 `.claude/CLAUDE.md` 관리 블록을 설치합니다. 두 진입 파일의 사용자 내용과 별도 OMX/비용 프로필 관리 블록은 보존합니다.

## 참조 기록과 진단

| 표면 | 인덱스 | 참조 기록 |
| --- | --- | --- |
| Codex | `.engineering/generated/context.md` | `.engineering/generated/codex-context.snapshot.json` |
| Claude | `.engineering/generated/claude-context.md` | `.engineering/generated/claude-context.snapshot.json` |

공통 모듈이 동일한 문서 목록·읽기 절차를 생성합니다. 참조 기록에는 선언된 스킬 이름/버전, 문서 파일 경로와 SHA-256, 공통 source digest 및 생성 인덱스 digest가 포함됩니다. 본문·현재 시각·프로젝트 절대 경로를 복제하지 않습니다. 같은 상대 경로와 파일 내용으로 만든 기록은 checkout 위치와 무관하게 비교할 수 있습니다.

- `context-current`: 현재 원본과 생성 인덱스가 정적으로 일치함.
- `context-stale`: 원본 파일·목록·참조·스킬 선언이 바뀜. 표시된 adapter를 재생성해야 함.
- `context-adapters-diverged`: 양쪽이 서로 다른 source digest를 기록함. 한쪽만 갱신해도 다른 쪽 상태를 숨기지 않음.
- `context-snapshot-missing`: 이전 형식 인덱스. 재생성 전에는 최신 여부 미검증.
- `context-source-incomplete` / `context-unverified`: 누락·읽기 실패·지원하지 않는 참조 때문에 전체 기준을 확인하지 못함.
- `context-artifact-modified`, `context-entry-modified`, `context-entry-missing`, `context-invalid`: 생성물·설치 지침 또는 metadata를 확인하고 의도한 기준으로 재생성해야 함.

한 도구만 준비한 프로젝트에서 다른 도구 설치를 요구하지 않습니다. 생성-only Codex의 진입 지침 부재는 info이며, 설치를 기록한 이후 지침이 사라지면 실패로 보고합니다. Fail 진단은 doctor 종료 코드 1, 미완전·legacy 경고만 있으면 0입니다.

문서 디렉터리는 파일 변경뿐 아니라 추가·삭제도 검사합니다. 심볼릭 링크는 따라가지 않으며 프로젝트 밖 참조, 일반 파일이 아닌 항목, 읽기 한도 초과는 미완전 상태입니다. 읽기 한도는 깊이 64, 디렉터리 항목 10,000개, 파일당 8 MiB, 총 64 MiB입니다. 생성물 자기 참조를 피하기 위해 프로젝트 루트 `.engineering`, `.codex`, `.claude`, `.omx`, `AGENTS.md`와 VCS/node_modules 경로를 제외합니다. 공통 설계는 AGENTS/CLAUDE의 도구 지침 파일에 중복 작성하지 말고 문서 원본에 둡니다.

스킬 snapshot은 **선언된 이름과 버전**을 비교하며 모든 설치된 스킬 내용의 동등성을 인증하지 않습니다. 캐시 metadata의 이름/버전이 선언과 다르면 prepare가 거부합니다. 서로 다른 도구가 같은 원본을 참조하더라도 실제 모델 해석과 도구 동작은 별도 검토해야 합니다.

## 작업 인계

새 setup은 [작업 인계 양식](templates/task-handoff.md)을 누락된 경로에만 복사합니다. 기존 프로젝트 양식은 덮어쓰지 않습니다. 작업별 기록은 프로젝트의 적절한 문서 경로에 작성하고 다음 담당자에게 전달합니다.

최소한 기준 명세·ADR·commit/digest, 목표/비목표, 완료/남음, 변경 경계, 검증 결과/공백을 남깁니다. 다음 담당자는 기록과 현재 문서를 대조하고 stale 여부를 확인한 뒤 이어갑니다. 채팅 자동 동기화나 인계 상태 엔진은 추가하지 않았습니다.

[계획](plans/shared-context.md) · [검증 결과](verification/shared-context.md)
