# CLI 동작과 검증 대응

기준: CLI 0.1.10의 `src/`, `test/eng.test.js`, `test/shared-context*.test.js`. 아래는 현재 구현 계약이며 초기 설계의 확장 요구를 구현 완료로 간주하지 않습니다.

| ID | 입력·상태 | 결과 | 코드·기존 검증 |
| --- | --- | --- | --- |
| CLI-1 | manifest 없는 프로젝트에서 `setup all` | 기본 스킬 10개, 문서 13개, manifest, 두 어댑터 산출물 생성 | `setupProject`; `setup bootstraps…`, `setup preserves every bundled skill…` |
| CLI-2 | manifest·문서가 있는 프로젝트에서 setup | manifest와 기존 문서 보존; 선언 registry에서 선택 스킬 재설치 | `writeDefaultManifest`, `installDocumentation`; `setup fills missing documentation…` |
| CLI-3 | 이름·버전 불일치 또는 원본 누락 상태에서 sync | 오류, CLI 종료 코드 1. 앞서 처리한 스킬은 롤백하지 않음 | `syncSkills`; `sync rejects missing skills…` |
| CLI-4 | cache 없는 상태에서 prepare | sync 안내 오류. 설치 성공을 보고하지 않음 | `prepareCodex`; `prepare reports a clear error…` |
| CLI-5 | `--project` 지정 / 생략 | 지정 루트 / 현재 디렉터리를 사용; 기본 cache는 대상 프로젝트 내부 | `parseArgs`, `projectEnv`; `CLI supports --project…`, `CLI defaults cache…` |
| CLI-6 | `init --discover` | 후보 경로와 unknown 목록 출력, 파일 변경 없음 | `discoverProject`; `discovers observed project context…` |
| CLI-7 | doctor에서 context 경로 누락 | 누락/미완전 원본은 경고. 이전 snapshot과 달라진 경우 stale 실패; fail이 있을 때 종료 코드 1 | `runDoctor`, CLI doctor 분기; 추가 검증은 [검증 기록](../verification.md) |
| CLI-8 | 선택된 Codex·Claude 스킬 갱신 | Codex 원문 복사, Claude frontmatter와 원문 보존 | `prepareCodex`, `prepareClaude`; 원본 전달 회귀 테스트 |

명령 사용 예와 덮어쓰기·오래된 파일의 처리 범위는 [사용법](../USAGE.ko.md)에 있습니다. CLI가 안내 지침을 설치한다는 사실은 에이전트의 문서 검토 실행이나 결과 품질을 증명하지 않습니다.

## 공통 설계 참조

Codex/Claude의 공통 문서 참조·읽기 절차는 `src/shared-context.js`에서 생성한다. 각 adapter의 snapshot을 독립 저장해 문서 수정·추가·삭제, 선언 변경, 생성물 변조와 양쪽 참조 불일치를 doctor로 진단한다. Codex 일반 prepare는 AGENTS를 설치하지 않으며 `--install-skills` 또는 setup에서 관리 블록을 설치한다. Claude는 기존 prepare 설치 경계를 유지한다. [기능 명세](../shared-design-context.md), [SC-01~09 검증](../verification/shared-context.md)을 참고한다.
