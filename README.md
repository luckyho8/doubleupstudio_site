# doubleupstudio.com

DoubleUp Studio 공식 사이트. 빌드 도구 없는 순수 정적 HTML/CSS/JS이며,
GitHub Pages가 `main` 브랜치 루트를 그대로 서빙합니다.

## 배포

| 항목 | 값 |
| --- | --- |
| 호스팅 | GitHub Pages (`main` 브랜치 / 루트) |
| 커스텀 도메인 | `doubleupstudio.com` (`CNAME` 파일) |
| 빌드 단계 | 없음 — `main`에 push하면 1~2분 내 반영 |
| Jekyll | `.nojekyll`로 비활성화 |

## 구조

한국어가 기본 주소이고, 영어는 같은 주소 뒤에 `en/`을 붙입니다.

```
.
├── index.html · en/                 홈 (첫 화면이 곧 벽돌깨기 — 아래 참고)
├── games/ · games/en/               게임 목록
├── games/sortini/ · en/             소르티니
├── games/energypang/ · en/          에너지팡
├── games/mazehold/ · en/            메이즈홀드 게임 가이드
│   ├── guide/ · rewards/            초보 가이드, 보상 모아보기 (각각 en/)
│   └── probability/ · delete-account/   확률 정보, 계정 삭제 안내 (각각 en/)
├── about/ · about/en/               스튜디오 소개
├── contact/ · contact/en/           문의
├── privacy/ · privacy/en/           개인정보처리방침
├── discord/                         Discord 초대로 넘겨 주는 주소
├── 404.html
├── assets/
│   ├── css/style.css                모든 페이지가 쓰는 스타일
│   ├── css/home.css                 홈 첫 화면 전용
│   ├── js/site.js                   메뉴 열고 닫기, 이름 이야기, 푸터 연도
│   ├── js/hero.js                   홈 첫 화면 게임
│   └── img/                         로고(favicon · logo-mark · logo-wordmark), 공유 그림(og · og-en), 게임 그림
├── doubleupstudio_logo_01.png       2026년 로고 (옛 링크 미리보기용으로 유지)
├── doubleupstudio_logo_02.png       2026년 로고 (옛 링크 미리보기용으로 유지)
├── CNAME
├── robots.txt
└── sitemap.xml
```

헤더와 푸터는 빌드 도구가 없으므로 각 HTML 파일에 그대로 복사되어 있습니다.
메뉴를 바꿀 때는 메뉴가 있는 페이지(홈, 게임 목록, 스튜디오, 문의, 개인정보처리방침의 한국어 · 영어판과 `404.html`)를 함께 수정하세요.
게임 페이지에는 메뉴 없이 로고와 언어 선택만 있습니다.

`/games/mazehold/`, `/games/mazehold/probability/`, `/games/mazehold/delete-account/`, `/contact/`, `/discord/`는
게임과 스토어가 여는 주소라 옮기지 않습니다.

## 로컬에서 보기

절대 경로(`/assets/...`)를 쓰기 때문에 파일을 직접 열지 말고 로컬 서버로 띄워야 합니다.

```bash
python -m http.server 8000
```

`http://localhost:8000` 접속.

## 디자인

- 흰 종이에 검은 글자, 굵은 글자와 2.5px 선이 기본입니다. 페이지마다 색 한 벌을 입습니다.
  `<body class="w-…">`로 고르며 `w-paper`, `w-coral`, `w-yellow`, `w-pink`, `w-green`, 게임용 `w-sortini`, `w-mazehold`, `w-energypang`이 있습니다.
  색은 `style.css` 맨 위의 `--w-bg`(바탕), `--w-fg`(글자), `--w-acc`(로고와 강조), `--soft`(옅은 상자) 등으로 정합니다.
- 로고는 D와 U가 나란히 서면 웃는 얼굴이 되는 그림입니다. 눈은 뚫려 있어 바탕색이 비치고, 주황 바탕에서만 검은색으로 채웁니다.
  주황은 `#ff5b36`, 검정은 `#14121a`. D와 U는 늘 같은 색으로 씁니다.
- CSS나 JS를 고치면 모든 페이지의 `?v=` 번호를 올립니다(브라우저에 남은 옛 파일 때문).

## 자주 하는 작업

### 게임 추가

`games/index.html`과 `games/en/index.html`에서 `<a class="game-card …">` 블록을 복사해 내용을 바꾸고,
홈(`index.html`, `en/index.html`)의 `.games-row`에도 같은 게임을 넣습니다. 새 게임 색은 `style.css` 위쪽에 `.w-게임이름`으로 추가합니다.

### AdMob 도입

`privacy/index.html` 상단의 유지보수 주석에 수정할 섹션(S4·S5·S6·S7)과
교체용 문안이 들어 있습니다. `privacy/en/index.html`도 동일하게 수정하고,
Play Console 데이터 보안 양식과 App Store Connect 개인정보 라벨도 함께 갱신해야 합니다.

## 홈 첫 화면 「말하면, 게임이 됩니다」

입력창에 말을 보내면 보내기 단추가 공이 되고, 제목 글자가 벽돌이 되고, 입력창이 채가 되는 벽돌깨기입니다.
바닐라 JS 파일 하나(`assets/js/hero.js`), 의존성과 서버 없음.

- **시작은 방문자가 정함.** 보내기 단추(또는 Enter)를 누르기 전에는 혼자 시연만 돌고, 스크롤은 가로채지 않습니다.
- **말에 따라 바뀜.** "공 두 배로", "젤리처럼", "밤으로", "고양이로" 같은 정해 둔 말에 반응합니다. 실제 AI를 부르지 않습니다.
- **멈추기와 나가기**: 머리말의 멈춤 단추(또는 Esc)로 멈추고 ✕로 나갑니다. 화면 밖으로 스크롤하거나 탭을 벗어나면 저절로 멈춥니다.
- **JS가 없거나 움직임 줄이기를 켠 경우**에도 제목과 소개 글은 HTML 그대로 보입니다.
- 최고 점수와 소리 설정은 방문자 브라우저의 localStorage(`dus-best-word`, `dus-mute`)에만 남습니다.
- 디버그: 콘솔에서 `__hero` (`__hero.info()`, `__hero.step(밀리초)`, `__hero.say("밤으로")`).

## 폰트

**Wanted Sans**(SIL OFL) 하나만 씁니다. jsDelivr에서 쓰는 글자 조각만 내려받습니다.
