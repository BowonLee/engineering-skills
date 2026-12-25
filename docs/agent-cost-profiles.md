# 서브에이전트 비용 프로필

Bakeflow는 역할·작업 정책과 모델 정책을 결합해 Codex 설정 파일을 생성합니다. 모델을 실행하거나 비용을 측정하지 않습니다. `low`, `middle`, `high`는 모델 배정, 동시 작업 상한과 추가 리뷰 횟수를 선택합니다. 모든 프로필에서 필수 테스트, 구현자와 다른 검토자, 완료 기준, 상향 승인 규칙은 같습니다.

| 프로필 | 열린 자식 스레드 상한 | 필수 리뷰 이후 추가 리뷰 |
| --- | ---: | ---: |
| low | 1 | 0 |
| middle | 3 | 1 |
| high | 6 | 2 |

## 사용

기존 `engineering.yaml`에 다음 설정을 추가합니다. 설정이 없으면 기존 skills/context 동작을 유지합니다.

```yaml
agents:
  runtime: codex
  mode: native  # 외부 팀이 작업을 배분하면 external
  profile: middle
  namespace: bakeflow
  # policy: ./engineering-agents.yaml
  # model_policy: ./engineering-models.yaml
```

```sh
bakeflow prepare codex
bakeflow doctor
bakeflow prepare codex --install-agent-policy
```

첫 명령은 `.engineering/generated/codex/agent-policy/`에 설정 초안을 생성합니다. 마지막 명령이 명시적으로 설치를 허용하며, 프로젝트의 `.codex/agents/`와 `AGENTS.md` 관리 블록에만 역할과 지침을 설치합니다. `--install-skills`만으로 역할 설치를 허용하지 않습니다. `bakeflow setup codex --install-agent-policy`도 같은 설치 옵션을 지원합니다.

`model_policy`를 생략하면 패키지에 포함된 `policies/model-policies/codex-default-2026-12-12.yaml`을 사용합니다. 프로젝트 파일을 지정하면 해당 스냅샷으로 완전히 교체합니다. `policy`와 `model_policy`는 프로젝트 내부의 일반 파일이어야 합니다. 절대 경로, 상위 디렉터리 이동, 프로젝트 밖을 가리키는 심볼릭 링크는 허용하지 않습니다.

## 에이전트 구성 권한

- `native`(기본값)에서는 Codex 주 에이전트가 역할을 배정하고 위 표의 스레드 상한과 리뷰 절차를 적용합니다.
- `external`에서는 OMX Team처럼 외부 리더가 워커를 구성하는 환경을 전제로 합니다. 기능별 모델과 추론 강도, 병렬 수와 추가 리뷰 횟수는 팀 전체에 한 번 적용할 권고입니다. 워커마다 별도 팀을 만들거나 리뷰를 반복하지 않습니다. 동일 변경에 대한 독립 검토 증거를 재사용하고 부족한 검증은 리더에게 보고합니다. 필수 테스트, 독립 리뷰와 상향 승인 조건은 유지합니다.

`agents.mode`를 바꾸고 위 설치 명령을 다시 실행하세요. 일반 생성만으로는 설치된 지침이 전환되지 않습니다. `external` 설치는 관리 블록에 권고를 기록하고 이전에 Bakeflow가 설치한 변경 없는 역할을 정리합니다. 생성된 CLI 인자는 빈 배열이고 App 설정 조각에는 설명만 남습니다. 이전에 수동으로 적용한 상한은 유지되므로 별도로 확인하세요. `role-inventory.json`은 설치 전 검사 목록으로, 전환 중 제거한 역할도 포함할 수 있습니다.

외부 도구에 인자를 전달하거나 실제 배정을 확인하지 않습니다. 고정 모델과 권고가 다르면 호스트 설정을 유지하고 승인·검증 충돌을 보고합니다. 자동 감지(`auto`)와 OMX·OMC 전용 어댑터는 지원하지 않습니다. [계획](plans/agent-coordination.md) · [검증 기록](verification/agent-coordination.md)

## 모델 교체

역할은 `binding`과 `preset`을 참조합니다. 실제 모델 ID는 모델 정책의 catalog에만 둡니다. 제공자, 모델, 실행 도구, CLI/App 표면을 구분하며 제공자별 옵션을 공통 effort 이름으로 바꾸지 않습니다. 번들 YAML을 복사해 프로젝트 `model_policy`로 지정한 뒤 catalog와 bindings/presets를 함께 변경하세요. 필수 capability, 제공자 옵션 schema, Codex 어댑터의 허용 옵션을 모두 만족해야 생성됩니다.

모델 목록은 확인 날짜와 근거를 가진 스냅샷입니다. 새 모델을 자동 검색하거나 실패한 모델을 임의 교체하지 않습니다. 가격·구독 사용량 비교 근거가 없으면 unknown이며, 저렴하거나 동등하다고 추정하지 않습니다. 상향은 사유와 명시적인 사용자 판단이 필요합니다. 이 절차는 생성되는 지침이고 Bakeflow 실행 엔진의 강제 기능은 아닙니다.

## 설치와 제거

설치 상태는 `.engineering/agent-policy-install.json`에 저장합니다. 기존 역할이나 관리 블록이 소유권 기록과 일치하지 않으면 변경을 중단합니다. 다른 namespace, 중첩 역할, 사용자 설정, skills, OMX 파일을 인수하지 않습니다. 별도 파일을 참조하는 등록과 중첩 역할도 이름 충돌 검사 대상이며 읽기만 합니다. 해석할 수 없는 등록은 설치를 차단합니다.

프로필/namespace 변경 후 명시적 설치를 다시 실행하면 이전에 설치한 수정되지 않은 역할만 갱신·정리합니다. `agents`를 제거한 뒤 일반 prepare는 역할을 삭제하지 않습니다. 같은 명시적 설치 명령을 실행해야 역할과 관리 블록을 제거하고 disabled 상태를 기록합니다.

여러 설치가 겹치면 lock으로 차단합니다. 중단된 설치는 journal과 소유권의 transaction ID로 복구하고, 이미 commit된 설치는 cleanup만 재시도합니다. 자동으로 오래된 lock을 빼앗지 않습니다. 남은 lock은 실행 중인 설치가 없는지 확인한 뒤 운영자가 정리해야 합니다. 소유권이나 backup 증거가 불명확하면 복구를 추정하지 않습니다.

## 실제 Codex 적용

`native`에서는 CLI용 `launch-args.json`과 App용 `config-snippet.toml`, `app-instructions.md`를 생성하지만 자동 실행하거나 사용자 `.codex/config.toml`을 수정하지 않습니다. App에서는 생성한 `[agents]` 상한을 신뢰된 프로젝트 설정에 검토·통합한 뒤 새 채팅을 시작해야 합니다.

`doctor`는 입력, 생성물, 설치 해시, 중단 상태를 정적으로 검사합니다. 설정 생성 성공은 실제 모델 지원·역할 로드·동시성 제한의 증거가 아닙니다. CLI와 App 각각의 양성·음성 대조 및 독립 검토는 [실환경 QA 양식](templates/agent-policy-qa.md)에 기록합니다. 프로필 1/3/6마다 N개의 자식이 열린 상태에서 N+1번째 생성 결과를 관찰합니다. 관찰하지 못한 항목은 미검증으로 남깁니다.

첫 실행 어댑터는 Codex입니다. 제공자 독립 정책 fixture가 해석돼도 Codex가 Claude 모델을 실행한다는 뜻은 아닙니다. 구현하지 않은 어댑터와 미지원 제공자 조합은 명시적으로 실패합니다.

[구현 검증 기록](verification/agent-cost-profiles.md)
