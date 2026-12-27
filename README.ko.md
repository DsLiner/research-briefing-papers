# AI 브리핑

[English](README.md) · **한국어**

[Hugging Face Trending Papers](https://huggingface.co/papers/trending)에서 선별한 AI 논문을 매일 한국어와 영어로 소개합니다. 각 브리핑은 연구 질문과 핵심 방법을 세 단계로 풀어 쓰고 실험 결과와 한계를 함께 짚습니다. 자세한 내용은 연결된 논문 원문에서 확인할 수 있습니다.

[브리핑 열기](https://research-briefing-papers.dsliner.chatgpt.site/) · [논문 목록](data/papers/) · [날짜별 순위](data/trending.json)

운영 사이트는 로그인이 필요할 수 있습니다. 공개 자료는 계정 없이 로컬에서 열람할 수 있습니다. 공개 소스의 상단 언어 버튼으로 한국어와 영어를 전환할 수 있습니다. 영어판에는 연구 질문, 핵심 답변, 예시, 결과, 한계, 세 단계 방법 설명이 포함됩니다. 논문 상세에서 **운영 사이트에서 그림 보기**를 누르면 같은 ID의 원본 그림과 캡션, 보완 그림, AI 재구성 도식을 볼 수 있습니다. 공개 저장소에는 그림 파일을 복제하지 않습니다. 운영 사이트는 별도로 배포하므로 기능 반영 시점이 다를 수 있습니다.

## 로컬에서 보기

Node.js 22 이상이 필요합니다. 추가 패키지 설치는 필요 없습니다.

```sh
git clone https://github.com/DsLiner/research-briefing-papers.git
cd research-briefing-papers
node scripts/preview.mjs
```

[로컬 브리핑](http://127.0.0.1:4173/)에서 논문을 검색하고 연구 흐름과 날짜별 순위를 확인할 수 있습니다. 보관함은 사용 중인 브라우저에만 저장됩니다. 포트를 바꾸려면 실행 전에 환경 변수 `PORT`를 지정합니다.

[영어판](http://127.0.0.1:4173/?lang=en)과 [한국어판](http://127.0.0.1:4173/?lang=ko)으로 바로 열 수도 있습니다. 주소에 지정한 언어가 브라우저에 저장한 선택보다 우선합니다. `node scripts/build-snapshot.mjs ./dist`를 실행하면 같은 화면을 정적 미리보기로 생성합니다. 글꼴은 [Pretendard Variable](site/archive-files/pretendard-OFL.txt)을 사용합니다.

## 공개 범위

운영 사이트의 화면에서 HTML 구조를 추출하고 배포된 CSS와 JavaScript를 함께 저장했습니다. 동적으로 채워지는 목록은 로드 시 생성합니다. 호스팅 도구 모음과 계정 정보는 제거했습니다.

`scripts/preview.mjs`는 저장소의 JSON을 읽어 로컬에서만 동작하는 서버입니다. 운영 서버의 수집·게시·인증 처리 코드와 데이터베이스는 포함되지 않습니다. 원논문의 그림과 캡션 사본은 제외하고 원문으로 연결합니다. 일부 그림 영역은 한국어 설명으로 대체되거나 생략됩니다. 아카이브는 목차만 제공합니다.

| 경로 | 내용 |
|---|---|
| [site/index.html](site/index.html) | 브리핑 화면, 검색·필터, 상세 보기와 그림 표시 로직 |
| [site/archive-files/](site/archive-files/) | 대표 일러스트와 주제별 이미지 |
| [data/index.json](data/index.json) · [data/papers/](data/papers/) | arXiv 색인과 ID별 한국어 해설, 요약, 세 단계 설명 |
| [data/english.json](data/english.json) | 같은 논문·기술 글 ID에 대응하는 영문 해설 |
| [data/technical-posts.json](data/technical-posts.json) | vLLM 공식 기술 글과 한국어 해설 |
| [data/trending.json](data/trending.json) | 날짜별 전체 집계 수와 게시 완료 항목의 순위 |
| [data/collections.json](data/collections.json) | 연구 흐름과 아카이브 목차 |
| [scripts/preview.mjs](scripts/preview.mjs) · [scripts/export-papers.mjs](scripts/export-papers.mjs) | 로컬 서버와 게시 데이터 변환 도구 |

## 게시 데이터 갱신

사이트에서 권한을 갖고 가져온 `/api/feed` 응답은 저장소 밖에 둡니다. 아래 명령은 Bash 기준입니다.

```sh
node scripts/export-papers.mjs --feed --report < ../feed.json
node scripts/check-translations.mjs
```

`--feed`는 검토가 끝난 항목만 선택합니다. 각 항목에서 공개 필드를 추리고 원문 날짜(`originalDate`)와 브리핑 게시일(`publishedAt`)을 분리합니다. arXiv 논문은 버전 접미사를 뺀 ID로 저장합니다. 기술 글과 순위는 별도 목록으로 관리합니다. 일부 자료만 입력해도 기존 논문을 삭제하지 않습니다. 테스트 전에 `data/english.json`의 동일 ID에 `question`, `answer`, `example`, `finding`, `limit`과 세 항목의 `steps` 배열을 영어로 작성합니다. 번역이 누락되면 영어 화면에 번역 대기 안내와 한국어 원문이 표시됩니다.

변환 결과에는 논문과 기술 글의 신규·수정 ID, 순위가 변경된 날짜와 입력이 불완전해 보류한 날짜가 표시됩니다. 번역 누락이나 이전 검토 이후 바뀐 내용이 있으면 번역 검사에서 오류를 반환합니다. 수치와 단위, 예시, 한계까지 양쪽을 대조한 후 검토한 ID만 기록하고 테스트를 실행합니다. Agent Lightning을 수정했다면 다음과 같이 실행합니다.

```sh
node scripts/check-translations.mjs --reviewed 2508.03680
node --test
```

`data/translation-checks.json`은 해당 본문 수정과 함께 커밋합니다. 자동 검사는 변경과 누락을 감지하며 번역의 정확성은 원문과 대조해 확인해야 합니다.

확인한 arXiv 항목의 배열만 추가하려면 `node scripts/export-papers.mjs < ../verified.json`을 사용합니다. 필수 필드는 `id`, `title`, `category`, `summary`입니다. 새 브리핑은 날짜, `steps` 세 단계와 `guide`의 질문·답변·예시·결과·한계도 포함해야 저장소 검사를 통과합니다.

## 동기화와 릴리스

매일 한국시간 오전 9시에 새 논문이 없는 날에도 운영 코드, 기존 해설의 정정, 번역과 순위 변동을 대조합니다. 포트폴리오에서는 운영 사이트로 바로 연결합니다. GitHub의 변경은 운영 사이트로 자동 배포되지 않습니다. [Git Flow 규칙](AGENTS.md)에 따라 `feature/*`에서 작업하고 PR 검사를 거쳐 `develop`에 통합합니다. `release/*` 또는 `hotfix/*`가 `main`에 병합되면 버전 태그가 생성됩니다.
