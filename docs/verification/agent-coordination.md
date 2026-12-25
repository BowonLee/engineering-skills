# 에이전트 구성 모드 검증

2026-12-25 23:05 KST 기준 Codex App native 세션, Node.js v20.17.0. [계획](../plans/agent-coordination.md) · [사용법](../agent-cost-profiles.md)

| 기준 | 방법 | 관찰 및 판정 |
| --- | --- | --- |
| AC-1 | test/codex-agent-policy.test.js 및 JSON Schema enum/default 확인 | 생략과 native 정책 일치, auto 거부. 통과 |
| AC-2 | 동일 프로젝트에서 native 생성 후 external 생성 | 모델 배정 보존, 역할 0개, CLI 빈 배열, App 상한 없음, 필수 검증 및 승인 지침 유지. 통과 |
| AC-3 | 위 통합 테스트와 test/agent-policy-install.test.js | 최초 설치, 양방향 전환, 재설치, 사용자 역할 보존, doctor, 양방향 after-role 예외 시 복원 및 해제 통과 |

구현 전 새 통합 테스트 2건은 mode 키 거부로 실패했다. 구현 후 npm test 97건 모두 통과했다. 변경 JS의 node --check와 git diff --check도 통과했다. 독립 critic은 설치 안전성에 차단 사항이 없다고 검토했다. 검토 의견을 반영해 설치 전 역할 목록에 preflight를 표시하고 복원 테스트를 추가했다.

현재 native 모델 목록과 설치 역할을 대조했다. critic은 gpt-6.2-sol/high 고정 역할로 요청했으며 override와 모델 상향은 없었다. 실제 추론 모델은 별도 확인하지 않았다. 외부 팀 실행, 모델 적용, 실제 비용과 처리 시간은 측정하지 않았다.
