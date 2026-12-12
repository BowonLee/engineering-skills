# Bakeflow Documentation Map

This directory contains two kinds of documentation.

First, it contains package documentation for `@bakerleebb/bakeflow`: CLI usage, built-in skills, and the design intent behind the package.

Second, it contains this repository's current architecture and CLI behavior specifications. `docs/blueprints/` is the separate source of guides and templates copied into adopting projects; it does not replace those projects' own specifications.

## Package Documentation

- [Usage](USAGE.md): `npx`, `setup`, `sync`, `prepare`, and `doctor`
- [Korean usage](USAGE.ko.md): Korean usage guide
- [Korean skill guide](SKILLS.ko.md): built-in skill purposes, workflows, and anti-patterns
- [Architecture note](../engineering-skills-architecture.md): package design background and implementation direction

## Adopting Project Context

This repository's manifest declares these context locations. New-project setup declares context folders only when discovery finds them:

```text
docs/architecture     architecture, boundaries, dependency direction
docs/adr              architecture decision records
docs/design-system    design system, UI rules, interaction standards
docs/specs            feature specs, acceptance criteria, product requirements
```

These documents hold project-specific details. Promote only repeated, validated rules back into shared Bakeflow skills.

## Agent Reading Order

1. Read `.engineering/generated/context.md` or `.engineering/generated/claude-context.md` first.
2. Open only the skills relevant to the current task.
3. Open only the project context documents required by those skills.
4. Report any mismatch between code, docs, ADRs, and specs.

This keeps the shared skill structure consistent while preserving project-specific judgment in each adopting repository.

## Bakeflow 작업 기준

- [설치와 갱신](bakeflow-setup.md): CLI 0.1.8, 스킬 0.1.1, 원본·생성 파일 구분과 검증 기록
- [개발 절차](development-workflow.md): 계획, 구현, 기준별 검증, 문서 반영
- [문서 작성 가이드](document-guide.md)와 [한국어 작성 기준](korean-writing.md)
- [설계 계획](templates/design-plan.md), [기능 명세](templates/feature-spec.md), [QA 결과](templates/qa-result.md) 양식

기존 `architecture/`, `adr/`, `design-system/`, `specs/`의 책임을 유지합니다. 가이드의 `core/`·`feature/`는 필요한 경우에만 도입하며 기존 문서를 일괄 이동하지 않습니다.

## 현재 구현과 검증

- [현재 아키텍처](architecture/README.md): 실제 모듈 책임, 원본·생성 파일, 오류 한계
- [CLI 동작과 검증 대응](specs/cli.md): 입력·결과와 코드·테스트 연결
- [문서 정합성 검증](verification.md): 수정한 불일치와 직접 실행한 근거
- [npm 배포](NPM-RELEASE.ko.md): 버전 변경 조건과 0.1.8 배포 기록

루트의 초기 아키텍처 문서는 설계 이력과 확장 제안입니다. 스킬 평가·피드백 문서는 작성 시점의 관측이며 현재 배포·설치 상태와 구분합니다.

## 서브에이전트 비용 프로필

[설정 생성·설치 안내](agent-cost-profiles.md) · [실환경 QA 양식](templates/agent-policy-qa.md) · [구현 검증 기록](verification/agent-cost-profiles.md)

## 공통 설계와 작업 인계

[Codex·Claude 공통 설계 참조](shared-design-context.md) · [작업 인계 양식](templates/task-handoff.md) · [검증 기록](verification/shared-context.md)
