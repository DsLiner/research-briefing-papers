# AI 브리핑

[AI 브리핑 사이트](https://research-briefing-papers.dsliner.chatgpt.site/)는 Hugging Face Trending Papers에서 선별한 AI 논문의 연구 질문, 핵심 방법, 실험 결과와 한계를 한국어로 소개합니다. 사이트 열람에는 로그인이 필요할 수 있습니다.

## 저장소 구성

현재는 일부 자료와 사이트 일러스트, 논문 내보내기 도구를 제공합니다. 사이트 실행 코드와 전체 게시물 이관은 진행 중입니다.

| 경로 | 용도 |
| --- | --- |
| [data/index.json](data/index.json) | 수록한 arXiv 논문 목록과 원문 링크 |
| [data/papers/](data/papers/) | 논문별 한국어 브리핑 |
| [data/technical-posts.json](data/technical-posts.json) | vLLM 공식 기술 글의 링크와 한국어 요약·발췌 |
| [site/archive-files/](site/archive-files/) | 사이트의 대표 일러스트와 주제별 이미지 |
| [scripts/export-papers.mjs](scripts/export-papers.mjs) | 게시가 검증된 논문을 공개 필드만 남긴 JSON으로 변환 |
| [test/export-papers.test.mjs](test/export-papers.test.mjs) | 누적 저장, 입력 검증, 기존 자료 보호 테스트 |
| [.github/workflows](.github/workflows) | PR의 브랜치 규칙과 데이터 무결성 검사, 릴리스 태그 생성 |
| [AGENTS.md](AGENTS.md) | 브랜치 운영과 공개 전 점검 절차 |

## 논문 색인 생성

Node.js 22에서 별도 패키지를 설치하지 않고 실행할 수 있습니다. 게시가 확인된 논문을 담은 UTF-8 JSON 배열을 표준 입력으로 전달합니다. 입력 파일은 저장소 밖에 보관합니다.

```sh
node --test test/export-papers.test.mjs
node scripts/export-papers.mjs < ../verified.json
```

필수 필드는 `id`(arXiv ID), `title`, `category`, `summary`입니다. `category`는 `agents`, `rag`, `runtime`, `benchmark`, `rl`, `evolution`, `other` 중 하나입니다. `publishedAt`에는 브리핑 게시일이나 게시 UTC 시각을, `steps`에는 세 단계의 설명을 선택적으로 넣을 수 있습니다.

변환기는 버전 접미사를 제외한 ID로 `data/papers/<id>.json`을 저장하고 `data/index.json`에 arXiv ID 역순으로 색인을 만듭니다. 일부 논문만 입력해도 나머지는 보존합니다. 원문 URL은 ID에서 생성합니다. 운영용 데이터, 인증 정보, 논문 원본 그림과 캡션 사본은 공개 대상에서 제외합니다.

## 동기화와 릴리스

매일 한국시간 오전 9시 브리핑 작업에서 운영 사이트의 변경분을 확인합니다. 검토를 마친 사이트 코드는 `site/`, 논문은 `data/`에 반영합니다. GitHub의 변경은 운영 사이트로 자동 배포되지 않습니다.

변경은 `develop`에서 분기한 `feature/*`에서 준비합니다. 검증된 변경은 PR로 `develop`에 통합하고 `release/YYYY.MM.DD`를 거쳐 `main`에 병합합니다. 긴급 수정은 `main`에서 `hotfix/*`로 분기합니다. 릴리스와 긴급 수정의 변경 내용은 `develop`에도 반영합니다.
