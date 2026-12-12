# 공통 설계 참조 검증

검증일: 2026-12-12. 대상: 0.1.10 릴리스, Node.js 20.17.0. [SC-01~09 계획](../plans/shared-context.md)에 따라 Codex·Claude 공통 컨텍스트, adapter별 snapshot, managed entrypoint, 작업 인계 양식을 구현했다. 릴리스 게시 여부와 별개로 아래 실환경 검증 한계는 유지한다.

## 확인한 범위

| 기준 | 실제 검사와 기대 결과 | 결과 |
| --- | --- | --- |
| SC-01 | 양쪽 공통 section/digest 동일, 스킬 이름·버전 대조, 실제 packed CLI 양쪽 prepare | 통과 |
| SC-02 | 문서 수정·추가·삭제, context 및 skills 선언 변경 시 source digest/stale 변화 | 통과 |
| SC-03 | 한쪽만 재생성 시 다른 쪽 stale 및 adapters-diverged 유지 | 통과 |
| SC-04 | key 순서·독립 checkout·선택한 root alias에서 deterministic snapshot | 통과 |
| SC-05 | 사용자 CRLF/비UTF8 bytes·suffix·OMX block 보존, 반복 설치, 나중에 추가된 workflow 안내, 설치 지침 분실 진단 | 통과 |
| SC-06 | missing/symlink/unreadable/limits, metadata 누락·손상, artifact 변조·dangling link, malformed/duplicate/overlapping markers | 통과 |
| SC-07 | Codex 생성-only, single adapter, setup all, root 범위 선언에서 자기 stale 없음 | 통과 |
| SC-08 | handoff blueprint 배포, 새 setup 설치, 기존 사용자 양식 보존 | 통과 |
| SC-09 | static only 표시, incomplete에서 false current 없음, 런타임 읽음·준수 주장 없음 | 통과 |

`npm test`: **94 passed, 0 failed, 0 skipped**. 기존 동작 74개와 새 shared-context 단위 7개·통합 13개가 모두 통과했다. 실제 패키지 테스트는 tarball 설치 후 두 CLI adapter의 snapshot digest를 대조하고 새 모듈·양식의 패키지 포함을 확인한다. `npm run pack:check` 통과(96개 파일). source/test 전체 JavaScript 문법 검사와 `git diff --check`도 통과했다. 별도 lint/typecheck/build script는 프로젝트에 없다.

독립 native Critic은 구현 파일을 수정하지 않고 검토해 **OKAY** 판정을 내렸다. 발견된 root alias 처리, 늦게 추가된 workflow 안내, 불완전 marker/중첩 marker, 캐시 metadata의 선택 스킬 불일치, sidecar 타입 문제를 수정하고 회귀 검증했다.

## 검증의 한계

이 검증은 현재 문서와 생성물·설치 지침의 정적 참조 일관성에 한정한다. 실제 Codex/Claude가 읽었는지, 해석·구현 방향이 같은지, 인계 내용을 정확히 따랐는지를 증명하지 않는다. 공통 기준에 따른 결과 검토는 별도 실행 작업이다.

Snapshot의 skills 부분은 선언 이름/버전을 포함한다. 일반 설치 스킬의 모든 body와 지원 파일을 양쪽에서 재검증하는 기능은 추가하지 않았다. 문서 snapshot은 프로젝트 내부의 bounded regular files만 대상으로 하며 심볼릭 링크·외부 경로·한도 초과는 미완전 상태로 남긴다. Managed instructions 원본 밖 bytes는 보존하지만 setup 전체를 filesystem transaction으로 만들지는 않았다.

같은 reference digest는 위조 방지 서명이나 host runtime evidence가 아니다. Task handoff는 프로젝트 문서 양식이며 자동 채팅 전달 엔진은 아니다. 두 도구 중 하나만 쓰는 프로젝트는 다른 도구 설치를 요구하지 않는다.

[사용법](../shared-design-context.md). 세부 자동 테스트 로그는 로컬 `.omx/qa/shared-context/`에 저장한다.
