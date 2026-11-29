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

1. 원하는 버전을 명시해서 `npm version 0.1.8 --no-git-tag-version`처럼 실행한다.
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
