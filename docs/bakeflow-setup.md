# Bakeflow 설치와 문서 구조

기준일: 2026-11-29. CLI 0.1.8, 기본 스킬 0.1.1을 사용합니다.

## 변경 계획과 완료 기준

- V1: CLI와 잠금 파일의 버전을 0.1.8로 맞춥니다.
- V2: 기존 선택 스킬을 유지하고 원본·캐시·설치본이 0.1.1과 일치하는지 확인합니다.
- V3: 문서 목차·작성 가이드·개발 절차·한국어 기준과 템플릿을 연결합니다. 기존 기능 문서를 보존합니다.
- V4: doctor, 반복 setup, 비어 있는 생성 디렉터리에서 재설치를 확인합니다.

## 원본과 생성 파일

이 저장소의 `skills/`가 원본입니다. 패키지를 자기 자신에게 설치하지 않고 `npm run bakeflow -- setup codex`로 스킬을 갱신합니다.

`.engineering/cache/`, `.engineering/generated/`, `.codex/skills/`는 재생성 가능한 산출물입니다. Codex 어댑터를 사용합니다.

## 재설치

```sh
npm ci
npm run bakeflow -- setup codex
npm run bakeflow -- doctor
```

CLI를 갱신할 때는 package.json과 package-lock.json, engineering.yaml의 스킬 버전을 함께 확인하고 setup을 다시 실행합니다. 프로젝트 전용 스킬이 필요해지면 버전 관리되는 별도 레지스트리를 구성합니다.

## 문서 읽는 순서

1. [문서 목차](README.md)에서 현재 기능·아키텍처 문서를 찾습니다.
2. [개발 절차](development-workflow.md)와 [문서 작성 가이드](document-guide.md)를 따릅니다.
3. [한국어 작성 기준](korean-writing.md)과 [계획 양식](templates/design-plan.md)을 필요한 작업에 적용합니다.
4. 생성 컨텍스트는 경로 인덱스로 사용하고 현재 요구사항은 프로젝트 명세에서 확인합니다.

## 검증 결과

검증일: 2026-11-29. 에이전트가 명령 실행과 파일 비교로 확인했습니다.

| 기준 | 확인 방법 | 결과 |
| --- | --- | --- |
| V1 | package.json, package-lock.json, 실제 CLI 메타데이터 비교 | CLI 0.1.8 일치 |
| V2 | 원본·캐시·생성 링크·설치본 파일 내용 비교 | 스킬 10개, 0.1.1 일치 (Codex) |
| V3 | manifest의 문서 경로와 목차·가이드의 상대 링크 확인 | 연결 정상 |
| V4 | doctor 실행, setup 전후 파일 해시 비교, 임시 디렉터리 재설치 | Results: 51 passed, 0 warnings, 0 failed; 반복 실행과 새 설치 통과 |

사용 프로젝트의 새 설치는 package.json·잠금 파일·manifest만 복사한 임시 디렉터리에서 `npm ci --ignore-scripts` 후 setup으로 검증했습니다. 라이브러리 자체는 원본 스킬을 복사한 임시 디렉터리에서 setup으로 검증했습니다. 사용자별 서명 키나 Garmin 도구를 호출하지 않았습니다.

이번 검증은 Bakeflow 설정과 문서 연결에 한정합니다. 기존 기능 명세·ADR·실기기 검증 기록은 보존했으며 앱 빌드·시뮬레이터·실기기 동작은 다시 검증하지 않았습니다.
