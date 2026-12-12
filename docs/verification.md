# Bakeflow 문서 정합성 검증

기준일: 2026-11-29. 소스 기준 커밋 `28bc96d`(CLI 0.1.8)에 후속 로컬 설치·문서 변경이 있는 상태를 검토했습니다. 이 기록은 에이전트가 소스를 대조하고 명령을 실행한 결과이며, 과거 스킬 호출의 런타임 관측 기록은 아닙니다.

## 검토 범위와 적용 기준

`documentation-consistency`, `architecture-drift-review`, `spec-to-implementation-review` 0.1.1 지침에 따라 `src/` 10개 모듈, `test/eng.test.js`, 배포 workflow, manifest·두 종류의 스키마를 README 양언어본, 사용법 양언어본, 초기 설계 문서, 스킬 가이드·평가 기록, 배포 안내와 대조했습니다. 문서 양식의 형식 충족을 구현 검증으로 대신하지 않았습니다.

## 발견 사항과 처리

| 구분 | 기존 설명 또는 누락 | 코드·근거 | 처리 문서 |
| --- | --- | --- | --- |
| 오래된 배포 설명 | 0.1.8을 배포 전 변경으로 설명 | npm 0.1.8, Actions 배포 성공·tarball 대조 기록 | README·USAGE 양언어본 갱신, 배포 기록 추가 |
| 자동 처리 오인 | setup이 소스를 대조하고 실제 문서 구조를 구성하는 것처럼 목록에 포함 | `installDocumentation`은 파일 없는 경로만 복사 | USAGE 양언어본에서 에이전트 책임과 분리 |
| registry 조건 누락 | 모든 setup이 registry를 복사한다고 설명 | `writeDefaultManifest`는 기존 manifest가 있으면 복사하지 않음 | README·USAGE·초기 설계의 현재 흐름 수정 |
| 설치 부작용 누락 | 문서·AGENTS 갱신과 사본 교체·잔존 스킬 누락 | setup, prepare, claude, cache 모듈 | USAGE·현재 아키텍처 보완 |
| doctor 보장 과장 | 고정 14개 검사 예, 설치 무결성과 구분 불충분 | `runDoctor`는 존재·metadata 중심, warnings만 있으면 CLI 종료 0 | USAGE 검사 범위·종료 코드 명시 |
| 현재와 계획 혼재 | adapter 1개, doctor·templates를 미래 기능으로 설명 | Codex·Claude, doctor, blueprints 이미 구현 | 초기 설계의 해당 절을 이력으로 표시, 현재 구조 갱신 |
| 런타임 계약 누락 | JSON Schema와 Zod 검증이 동일한지 설명 없음 | Zod는 추가 키 제거·빈 skills 허용, JSON Schema는 금지 | 현재 아키텍처에 구현 차이와 한계 명시 |

[현재 아키텍처](architecture/README.md)와 [CLI 동작·검증 대응](specs/cli.md)는 빈 컨텍스트 영역에 실제 책임과 입력·결과를 채웠습니다. [스킬 가이드](SKILLS.ko.md)는 원본 10개 스킬과 대조해 요약에서 빠진 대안이 하나인 경우의 설명, 구현 단계의 문서 영향 처리, 리뷰의 변경 목록 밖 검색을 보완했습니다. 나머지 목적·절차는 유지했습니다. [스킬 평가](SKILL-EVALUATION.ko.md)의 합성 평가 결과와 [피드백](feedback260925.md)은 과거 관측으로 보존하며, 과거에 실프로젝트를 수정하지 않았다는 설명의 시점을 명확히 했습니다. 새로운 설계 선택을 한 것이 아니므로 ADR을 소급 작성하지 않았습니다.

## 직접 실행한 검증

- 기존 `npm test`: 21개 테스트로 manifest, registry/cache, Codex·Claude 본문 전달, setup 문서 보존, 누락 오류, CLI 경로 선택과 discovery를 검증합니다.
- 임시 프로젝트의 CLI 추가 시나리오: 문서 12개 설치, 기존 문서 본문 보존, context 누락 시 warning/종료 코드 0, Codex 본문 훼손을 doctor가 검출하지 못함, 끊어진 generated 링크를 doctor가 검출하지 못함, 선택에서 제거한 스킬 폴더 잔존, invalid manifest 실패 전 문서 생성, Zod의 빈 skills·추가 키 처리, manifest가 없는 기존 registry 교체까지 총 9개를 확인했습니다. 이런 한계는 수정 없이 문서에 공개했습니다.
- `npm pack --dry-run`: 현재 문서와 소스의 배포 포함 여부를 확인합니다. 이번 문서 수정본은 새 npm 버전으로 게시하지 않습니다.
- 수정 문서의 상대 링크·앵커·코드 경로와 `git diff --check`를 확인합니다. 외부 링크의 실시간 가용성은 이번 소스 대조 범위에 포함하지 않습니다.

실행 결과는 아래 완료 기록을 기준으로 읽습니다. 내부 API의 모든 조합이나 임의 입력 보안성을 검증한 것은 아닙니다. 별도 lint/typecheck 스크립트는 패키지에 없습니다. npm 0.1.8 게시 성공과 이번 로컬 문서 수정의 검증은 서로 다른 시점의 근거입니다.

### 완료 기록

2026-11-29 실행 결과: 기존 테스트 21/21 통과, 추가 CLI 계약 시나리오 9/9 통과, 패키지 dry-run 성공. 이 저장소의 Markdown 39개를 목록화하고 템플릿의 예시 링크를 제외한 상대 링크·앵커 105개를 검사해 누락 0건을 확인했습니다. 이 수치는 링크 연결 검증이며 위의 소스 대조를 대체하지 않습니다.
