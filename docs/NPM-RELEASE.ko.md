# npm 자동 배포

`main` 브랜치에 push하기 전과 후의 `package.json` 버전이 다르면
GitHub Actions의 `Publish npm package` 워크플로가 npm 배포를 실행한다.
버전 번호는 자동으로 변경하지 않는다.

## 최초 연결

워크플로 파일 `.github/workflows/publish.yml`을 GitHub에 반영하고,
npm의 `@bakerleebb/bakeflow` 패키지 Settings에서 Trusted Publisher를 등록한다.

| 설정 | 값 |
| --- | --- |
| Provider | GitHub Actions |
| Organization or user | `BowonLee` |
| Repository | `engineering-skills` |
| Workflow filename | `publish.yml` |
| Environment name | 비워 둠 |
| Allowed actions | 직접 배포하는 `npm publish` 허용 |

OIDC 인증을 사용하므로 `NPM_TOKEN` GitHub secret은 필요하지 않다.
설정 방법은 [npm Trusted Publishing 문서](https://docs.npmjs.com/trusted-publishers/)를 따른다.

## 버전 배포

1. 원하는 버전을 명시해서 `npm version 0.1.9 --no-git-tag-version`처럼 실행한다.
2. `package.json`과 `package-lock.json`을 배포할 코드와 함께 커밋한다.
3. 해당 변경을 `main`에 push하거나 PR을 병합한다.
4. GitHub Actions에서 `Publish npm package` 실행 결과를 확인한다.

워크플로는 `npm ci` 후 `npm publish`를 실행한다. 기존 `prepublishOnly`가
테스트와 패키지 구성 검사를 실행하며, 실패하면 배포하지 않는다.
이미 npm에 존재하는 버전은 재배포하지 않는다. 레지스트리 조회 오류는 실패로 처리한다.

## 실행 기준

- 버전이 같으면 코드나 문서가 변경되어도 배포하지 않는다.
- 여러 커밋을 한 번에 push하면 push 이전 버전과 마지막 커밋의 버전을 비교하고,
  마지막 커밋의 전체 코드를 배포한다.
- 브랜치를 처음 생성하는 push는 배포하지 않는다.
- GitHub Release나 태그 생성은 필요하지 않으며 자동으로 생성하지 않는다.
- 실패한 실행은 원인을 해결한 뒤 GitHub Actions에서 다시 실행할 수 있다.
- 배포 브랜치를 바꾸려면 `publish.yml`의 `on.push.branches`를 수정한다.
- 기본 npm 태그는 `latest`이다. 사전 배포 버전용 별도 태그 정책은 포함하지 않는다.

## 0.1.8 최초 자동 배포 기록

2026-11-29 커밋 `28bc96d`의 버전 변경으로 [배포 실행](https://github.com/BowonLee/engineering-skills/actions/runs/46240957411)이 성공했습니다. 테스트 21개, 패키지 검사, OIDC 서명과 npm 게시를 통과했습니다. npm이 비동기 처리를 마친 후 `latest=0.1.8`을 확인하고 tarball 61개 파일을 당시 로컬 릴리스와 대조했습니다. Trusted Publisher 상태도 `Valid`로 확인했습니다. 이 기록은 이후 로컬 문서 수정본까지 npm에 반영됐다는 의미가 아닙니다.

게시 명령 성공 직후에는 npm의 비동기 처리 때문에 버전 조회가 잠시 404를 반환할 수 있습니다. Actions 로그와 레지스트리 공개 여부를 각각 확인합니다. 이미 성공한 버전을 다시 올리거나 같은 버전으로 수정 파일을 덮어쓸 수는 없습니다.

## 0.1.9 릴리스 범위

서브에이전트 비용 프로필의 정적 설정 생성·명시적 설치·복구·doctor와 프로젝트 문서 정리를 포함합니다. 모델 정책은 교체 가능한 YAML 스냅샷이며 실시간 실행기나 비용 계측 엔진이 아닙니다. 자동 검증 결과와 CLI/App 미완료 항목은 [비용 프로필 검증 기록](verification/agent-cost-profiles.md), 재개 방법은 [추가 검증 계획](verification/agent-cost-profiles-followup.md)에 유지합니다. 릴리스가 CP-07 실환경 검증 완료를 의미하지 않습니다.

## 0.1.10 릴리스 범위

Codex·Claude의 공통 설계 참조 생성, adapter별 source snapshot과 stale/diverged 진단, 사용자 지침을 보존하는 진입 블록, 작업 인계 양식을 포함합니다. [검증 기록](verification/shared-context.md)에 정적 검증 결과와 런타임 준수 미검증 범위를 구분합니다.

## 0.1.11 릴리스 범위

Codex의 `agents.mode`에 기본값 `native`와 외부 리더용 `external`을 지원합니다. [구성 모드 검증 기록](verification/agent-coordination.md)에 설치 전환과 복구 결과를 기록했습니다. 외부 Team 자동 감지와 직접 실행은 포함하지 않습니다.
