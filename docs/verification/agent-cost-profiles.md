# 비용 프로필 구현 검증

2026-12-12 기준 **설정 생성·명시적 설치·정적 진단 구현은 검증 완료**, **CP-07 실제 CLI/App 적용 검증은 미완료**입니다. 이 구현은 0.1.9 릴리스에 포함합니다. 게시 여부와 별개로 아래 실환경 검증 한계는 유지합니다.

승인된 revision 6 계획과 테스트 명세를 재사용했습니다. 두 구현 담당자가 정책/직렬화와 설치/복구를 나눠 구현했고, 별도의 native Critic이 읽기 전용으로 검토했습니다. 이 작업의 실행 모델은 현재 App 표면에서 실제 실행된 `gpt-6.2-sol/high`입니다. 제품의 모델 정책은 교체 가능한 YAML 스냅샷입니다.

## 자동 검증

환경: macOS, Node.js 20.17.0, Codex CLI 0.147.0. 실행 방법은 소스 분석, 자동 테스트, 실제 tarball 설치, CLI 설정 로드 검사입니다. 별도 lint/typecheck/build 명령은 이 Node ESM 프로젝트에 정의돼 있지 않아 모든 source/test 파일의 `node --check`와 `git diff --check`를 실행했습니다.

| 기준 | 입력·기대 결과 | 실제 결과 | 판정 |
| --- | --- | --- | --- |
| CP-01~03 | 세 프로필/30개 배정, 동일 품질 기준, 잘못된 profile 거부 | 정책 테스트 및 독립 TOML 파싱 통과 | 통과 |
| CP-04~06 | 모델 교체, 정확한 override, path/type/capability 경계 | 합성 정책 및 양성·음성 fixture 통과 | 통과 |
| CP-07 | CLI/App 역할·모델·동시성·리뷰 관찰 | 아래 실환경 표 참조 | 미완료 |
| CP-08 | root/child 책임 분리와 명시 상향 승인 지침 | 생성 텍스트·공유 불변식 검증 통과; 실행 강제 주장은 없음 | 정적 통과 |
| CP-09 | 결정적 생성, 소유권, 충돌, 중단 복구, protected bytes | 설치 테스트 31개 및 통합 테스트 통과 | 통과 |
| CP-10 | opt-in 없음/설치 flag 없음/기존 setup·Claude 동작 | 기존 회귀 21개와 새 통합 테스트 통과 | 통과 |
| CP-11 | 실제 패키지 설치 후 기본 snapshot 해석 | tarball을 격리 프로젝트에 offline 설치; explicit 교체 및 bundled 파일 누락 실패까지 확인 | 통과 |
| CP-12 | 정적 진단과 editable QA 기록의 구분 | 존재 여부만 info; invalid 정책에서도 설치·lock 진단 유지 | 통과 |
| CP-13~14 | 제공자별 schema와 adapter 경계 | 합성 OpenAI/Anthropic 정책 해석; 미지원 조합·옵션 거부 | 통과 |
| CP-15~16 | digest/stale/호스트 배정 경계 | snapshot 변경 감지, silent fallback 없음, 글로벌 역할 무수정 | 정적 통과 |

- `npm test`: **74 passed, 0 failed, 0 skipped**.
- `npm run pack:check`: 통과. 로컬 기본 npm cache 쓰기 제한을 피하려고 임시 cache를 지정했습니다.
- 실제 패키지 테스트는 이미 설치된 lockfile 버전의 yaml/zod를 각각 tarball로 만들어 격리 cache에서 사용합니다. 네트워크나 source checkout의 Bakeflow 파일로 fallback하지 않습니다.
- 전체 JS 문법 검사 및 whitespace 검사: 통과.
- 기존 미커밋 파일 28개: 원래 내용 보존 확인. 문서 목차 2개에는 링크만 덧붙였고 기존 바이트는 그대로입니다.

설치 검증은 파일명뿐 아니라 recursive role name, Unicode 공백 정규화, config_file alias, absent/blank 구분, symlink, 동일 등록 파일 중복, 수정·분실 소유권, 관리 블록, 동시 프로세스, 실제 process exit 및 commit 경계 복구를 포함합니다. 독립 검토에서 발견한 capability 약화, 이름 정규화, 부분 I/O 실패, invalid 정책의 진단 누락, hardlink에 의한 진단 파일 덮어쓰기를 수정하고 회귀 검증했습니다.

## 실환경 결과와 남은 기준

| 표면·검사 | 실제 관찰 | 상태 |
| --- | --- | --- |
| CLI 0.147.0 설정 로드 | cap=3은 `config.load=ok`, 문자열 invalid는 `config.load=fail` | 설정 로드 대조 통과 |
| CLI 모델 실행 | ChatGPT 계정 경로에서 `gpt-6.2-sol/high` 요청이 `model_not_found / model_not_in_accessible_catalog`로 거부 | 해당 실행 범위 모델 미지원 관찰 |
| CLI 생성 역할 로드, 유효 model/effort, cap 1/3/6, cap-1 slot 해제·독립 리뷰 | 모델 요청 실패가 역할 호출보다 먼저 발생; child 이벤트 없음 | 미검증 |
| App 생성 역할·설정 적용과 동시성·리뷰 | 격리 프로젝트에 설정을 통합한 새 App 채팅에서 대조 검사 미실행 | 미검증 |

CLI doctor 프로세스 전체 exit code는 두 경우 모두 1이었습니다. 격리 CODEX_HOME의 auth 등 다른 진단까지 포함하므로 `config.load` 항목만 판정 근거로 사용했습니다. 초기 기본 sandbox의 app-server 초기화 실패 후 승인된 확장 실행으로 모델 거부를 확인했습니다. 모델 거부는 해당 CLI·계정·시간 범위의 결과이며 App의 모델 가용성이나 전역 모델 폐기를 뜻하지 않습니다. Native App 검토자 실행은 Bakeflow가 생성한 역할의 적용 증거가 아닙니다.

재개 조건: 같은 CLI 계정에서 실행 가능한 모델과 비용·capability 범위를 확인해 프로젝트 model_policy를 갱신하고, 역할 양성/음성 대조 및 caps를 다시 관찰합니다. App은 신뢰된 프로젝트 config에 검토한 snippet을 통합한 새 채팅에서 [QA 양식](../templates/agent-policy-qa.md)의 각 항목을 수행해야 합니다. 확인하지 못한 항목을 unsupported나 통과로 바꾸지 않았습니다.

## 근거 위치

로컬 작업 기록은 `.omx/qa/subagent-cost-profiles/`의 npm-test.log, pack-check.log, cli-config-*.json, cli-runtime.jsonl, cli-runtime-invocation.json, preexisting-files.json에 있습니다. 독립 검토 결과는 `.omx/plans/implementation-review-subagent-cost-profiles.md`에 기록합니다. `.omx/`는 git ignore 대상이므로 공유 가능한 검증 요약은 이 문서에 보존합니다.

[기능 사용 안내](../agent-cost-profiles.md)

[추가 실환경 검증 계획·실행 가능성과 생략 시 잔여 범위](agent-cost-profiles-followup.md)
