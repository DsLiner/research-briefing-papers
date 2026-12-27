# AI 브리핑

[English](README.md) · **한국어**

[Hugging Face Trending Papers](https://huggingface.co/papers/trending)에서 선별한 AI 논문을 매일 한국어로 소개합니다. 각 브리핑은 연구 질문과 핵심 방법을 세 단계로 풀어 쓰고 실험 결과와 한계를 함께 짚습니다. 자세한 내용은 연결된 논문 원문에서 확인할 수 있습니다.

[브리핑 열기](https://research-briefing-papers.dsliner.chatgpt.site/) · [논문 목록](data/papers/) · [날짜별 순위](data/trending.json)

운영 사이트는 로그인이 필요할 수 있습니다. 공개 자료는 계정 없이 로컬에서 열람할 수 있습니다. 화면과 논문 해설은 한국어로 제공됩니다.

## 로컬에서 보기

Node.js 22 이상이 필요합니다. 추가 패키지 설치는 필요 없습니다.

```sh
git clone https://github.com/DsLiner/research-briefing-papers.git
cd research-briefing-papers
node scripts/preview.mjs
```

[로컬 브리핑](http://127.0.0.1:4173/)에서 논문을 검색하고 연구 흐름과 날짜별 순위를 확인할 수 있습니다. 보관함은 사용 중인 브라우저에만 저장됩니다. 포트를 바꾸려면 실행 전에 환경 변수 `PORT`를 지정합니다.

## 공개 범위

운영 사이트의 화면에서 HTML 구조를 추출하고 배포된 CSS와 JavaScript를 함께 저장했습니다. 동적으로 채워지는 목록은 로드 시 생성합니다. 호스팅 도구 모음과 계정 정보는 제거했습니다.

`scripts/preview.mjs`는 저장소의 JSON을 읽어 로컬에서만 동작하는 서버입니다. 운영 서버의 수집·게시·인증 처리 코드와 데이터베이스는 포함되지 않습니다. 원논문의 그림과 캡션 사본은 제외하고 원문으로 연결합니다. 일부 그림 영역은 한국어 설명으로 대체되거나 생략됩니다. 아카이브는 목차만 제공합니다.

| 경로 | 내용 |
|---|---|
| [site/index.html](site/index.html) | 브리핑 화면, 검색·필터, 상세 보기와 그림 표시 로직 |
| [site/archive-files/](site/archive-files/) | 대표 일러스트와 주제별 이미지 |
| [data/index.json](data/index.json) · [data/papers/](data/papers/) | arXiv 색인과 ID별 한국어 해설, 요약, 세 단계 설명 |
| [data/technical-posts.json](data/technical-posts.json) | vLLM 공식 기술 글과 한국어 해설 |
| [data/trending.json](data/trending.json) | 날짜별 전체 집계 수와 게시 완료 항목의 순위 |
| [data/collections.json](data/collections.json) | 연구 흐름과 아카이브 목차 |
| [scripts/preview.mjs](scripts/preview.mjs) · [scripts/export-papers.mjs](scripts/export-papers.mjs) | 로컬 서버와 게시 데이터 변환 도구 |

## 게시 데이터 갱신

사이트에서 권한을 갖고 가져온 `/api/feed` 응답은 저장소 밖에 둡니다. 아래 명령은 Bash 기준입니다.

```sh
node scripts/export-papers.mjs --feed < ../feed.json
node --test
```

`--feed`는 검토가 끝난 항목만 선택합니다. 각 항목에서 공개 필드를 추리고 원문 날짜(`originalDate`)와 브리핑 게시일(`publishedAt`)을 분리합니다. arXiv 논문은 버전 접미사를 뺀 ID로 저장합니다. 기술 글과 순위는 별도 목록으로 관리합니다. 일부 자료만 입력해도 기존 논문을 삭제하지 않습니다.

확인한 arXiv 항목의 배열만 추가하려면 `node scripts/export-papers.mjs < ../verified.json`을 사용합니다. 필수 필드는 `id`, `title`, `category`, `summary`입니다. 새 브리핑은 날짜, `steps` 세 단계와 `guide`의 질문·답변·예시·결과·한계도 포함해야 저장소 검사를 통과합니다.

## 동기화와 릴리스

매일 한국시간 오전 9시 브리핑 작업에서 코드 변경과 게시 자료를 대조합니다. GitHub의 변경은 운영 사이트로 자동 배포되지 않습니다. [Git Flow 규칙](AGENTS.md)에 따라 `feature/*`에서 작업하고 PR 검사를 거쳐 `develop`에 통합합니다. `release/*` 또는 `hotfix/*`가 `main`에 병합되면 버전 태그가 생성됩니다.
