# Agent policy runtime QA

이 문서는 편집 가능한 관찰 기록입니다. Bakeflow doctor는 존재 여부만 보고하며, 호스트 인증이나 실제 실행 성공으로 해석하지 않습니다.

- policy/model-policy revision 및 digest:
- adapter revision / Codex version 또는 App build:
- 실행 표면: CLI / App (각각 별도 기록)
- 격리 프로젝트와 새 session/chat:
- 확인 시각, 관찰자:
- 실행 파일 realpath, 정확한 argv 또는 App 설정 통합 절차:
- raw stdout/stderr/activity/screenshot의 보관 경로와 SHA-256:
- 독립 검토자, 검토 판정:

| 항목 | 양성/음성 대조 | 실제 관찰 | 상태 | 근거 |
| --- | --- | --- | --- | --- |
| 설정 로드 | 유효 설정 / 잘못된 설정 | | unverified | |
| 역할 로드 | 고유 probe / 잘못된 역할 파일 | | unverified | |
| 모델·옵션 | 선택된 모델/옵션의 실행 기록 | | unverified | |
| cap 1, 3, 6 | N개 열린 자식 + N+1 요청 | | unverified | |
| cap 1 순차 리뷰 | 구현 결과 수집·slot 해제·별도 검토자 | | unverified | |
| 필수/추가 리뷰 | 독립 필수 리뷰 + 0/1/2 추가 결과 | | unverified | |

상태는 unverified, failed, observed(CLI), manual-observed(App), unsupported를 구분하고 별도 reviewed 판정을 남깁니다. Unsupported에는 실행한 검사로 기능 부재를 보인 근거가 필요합니다. 인증·네트워크 오류나 공개 API 미발견은 unsupported 근거가 아닙니다. CLI 결과를 App에 복사하지 않습니다. 정책 digest, 어댑터 또는 실행 표면 범위가 바뀌면 관련 관찰은 stale입니다.
