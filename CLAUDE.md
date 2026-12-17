# 쿠룽v 사이트 (kurungsite)

SOOP 스트리머 **쿠룽v**의 개인 사이트. Cloudflare Pages + Functions + D1 + R2 로 돌아간다.
공개 주소: https://kurungsite.pages.dev / 관리자: /admin.html

## 작업 규칙 (사용자 요청사항)

- 대화는 **존댓말**. 코드를 보여줄 때는 스니펫이 아니라 **파일 전문**으로.
- **요청받지 않은 파일은 건드리지 않는다.** 필요해 보여도 먼저 물어본다.
- 변경은 `main`에 직접 커밋·푸시하면 Cloudflare Pages가 자동 배포한다. 커밋 메시지는 한국어로.
- 로컬 저장소: `C:\Users\vkuru\OneDrive\문서\GitHub\kurungsite` (Windows, 파일은 CRLF).
- 서버 코드를 고치면 `node --check`, HTML 안 스크립트는 뽑아서 문법 확인을 한 뒤 올린다.

## 구조

```
index.html        메인 (프로필 + 주간 일정: 구글 캘린더 공개 캘린더 폴링)
songs.html        노래책 (가수·제목·태그만 공개)
monthly.html      월간쿠룽 (화보집, R2 이미지)
orders.html       주문내역 (룰렛 숙제 — 후원자가 코드로 인증해 요청을 남김)
summary.html      방송 히스토리 (메뉴에서 숨김, 주소로는 접근 가능)
embed.html        SOOP 임베드용 (현재 SOOP이 iframe을 막아 사용 불가)
admin.html        관리자 (탭: 방송 히스토리 / 노래책 / 월간쿠룽 / 문의 / 프로필 / 룰렛 숙제)
admin-songs.js    관리자 노래책 탭 (#p-songs 에 자기 화면을 그린다)
admin-roulette.js 관리자 룰렛 숙제 탭 (#p-roulette)
admin-profile.js  관리자 프로필 탭
config.js         사이트 설정 (메뉴, 테마, 문구) — 데이터가 아닌 "설정"은 전부 여기
common.js         공통 (테마 적용, 상단바/푸터, DB 헬퍼 = fetch 래퍼)
CSS/style.css     방문자용 스타일 (파스텔 핑크)
CSS/admin.css     관리자 스타일 (업무용 블루, 토스풍)
functions/api/[[route]].js       API 라우터 (broadcasts·gallery·songs·inquiries·settings·upload·img·auth·roulette/*)
functions/api/_lib/roulette.js   룰렛 숙제 로직 (위플랩 동기화, 목록, 쿠폰, 요청, 코드)
functions/api/_lib/roulette-sets.js  위플랩 확률표(세트) 동기화
```

- 관리자 인증: 환경변수 `ADMIN_TOKEN` 과 요청 헤더 `X-Admin-Token` 비교. 관리자 페이지는 토큰을 localStorage `adminToken`에 둔다.
- 관리자 탭 모듈은 `window.tab`을 감싸서 자기 탭이 처음 열릴 때 초기화한다 (admin-roulette.js 패턴).
- 공개 API는 **비공개 컬럼을 아예 SELECT 하지 않는다** (노래책 MR·가사·키 메모, 숙제 요청 내용·게시글 주소·작업 스크린샷). 관리자 토큰이 있을 때만 포함.

## D1 — 반드시 알아야 할 것

- **무료 플랜 하루 읽기 한도(500만 행)에 걸린 적 있음.** 원인은 인덱스 없음(주문마다 items 전체 스캔). 지금은 `roulette.js`의 `ensureIndexes()`가 워커 기동 시 인덱스를 보장한다. 새 표를 만들면 조회 컬럼에 인덱스를 같이 만든다.
- **LIKE 패턴은 길이 제한에 걸린다** ("LIKE or GLOB pattern too complex"). 검색은 `instr(lower(col), ?)` 로 한다.
- 표는 코드에서 `CREATE TABLE IF NOT EXISTS` + `ALTER TABLE ADD COLUMN`(try/catch)로 스스로 보강한다. 별도 마이그레이션 파일 없음.
- `roulette_orders`(후원 건) / `roulette_items`(뽑힌 항목) / `roulette_codes`(후원자 코드) / `roulette_menu`(항목 분류) / `roulette_bonus_rules` / `songs` / `broadcasts` / `gallery` / `inquiries` / `settings`.

## 룰렛 숙제 규칙

- 위플랩(weflab) 룰렛 후원 알림을 동기화해 숙제로 만든다. 위플랩 API는 한 번에 100건, 조회 기간 최대 1개월 → 짧게 끊어 가져온다. 33개 단차는 `list`가 비어 있고 `roulette/percent`만 온다.
- 항목 kind: 숙제(task) / `coupon`(교환권, "단독 사용 불가") / `instant` / `meta`. 쿠폰은 숙제 줄로 보이지 않고, **그 후원자의 남은 숙제 카드에 태그**로 모아 보인다(월·페이지 무관, 서버 `wallet`). 쿠폰에 요청이 적혀 있으면 태그가 파란색 + 💬, 올리면 풍선.
- 보유 쿠폰만 남은 건은 대기 탭에서 숨김. 달(月) 칩은 "그 탭에 실제로 보일 숙제가 있는 달"만, 오래된 순.
- 요청 배지: `요청 대기`(회색) → `요청`(파랑, 📷 사진) → `요청 · 답변`(초록). 올리면 내용 풍선. 방문자 페이지는 코드 입력 전에도 `has_request`(참/거짓만)로 `입력 완료`를 보여준다.
- 검색은 닉네임·아이디·보상·비고·게시글 주소(`/post/숫자`)·요청·답변.

## SOOP 게시판

- **SOOP은 게시글 iframe을 막았다.** 사이트를 게시글에 띄울 수 없다.
- 숲 편집기는 `data-soop-custom-block="true"` div + 인라인 스타일(flex, figure/img, 글자 크기·색)을 살려준다. 대안은 노래책·숙제 현황을 그런 HTML 블록으로 뽑아 붙여 넣는 "📋 게시글용 HTML 복사" 버튼 (아직 미구현, 보류 중).

## 노래책

- 공개: 가수·제목·태그, 검색·태그 필터. 클릭 복사 기능은 요청으로 제거됨.
- 관리자 전용: MR 주소, 가사, 키 메모(`key_note`). 드래그 순서(`sort_order`).

## 로드맵 (2027년 1월부터, 구독 서비스화)

**⚠ 이 저장소(kurungsite)는 건드리지 않는다. 구독 플랫폼은 별도 새 저장소·새 Cloudflare 프로젝트로 만든다.**
kurungsite 코드는 재료(복사해 갈 참고)이고, 쿠룽v를 그 플랫폼의 테넌트로 옮길지는 나중에 따로 결정한다.

목표: 스트리머용 플랫폼을 **월 구독**으로 제공 (100명 규모). 인프라 원가는 Workers Paid $5 + 사용량 ≈ 월 $10~20.

- **요금제**: 기본 1만 원(개인 사이트·노래책·화보·기본 테마, 저장 3GB) / 프로 2만 원(+룰렛 숙제·방셀·주루마블·오버레이·시그풍 테마 전부, 저장 15GB) / 저장공간 추가 10GB당 월 2천 원. 기능별 애드온 쪼개기는 수요 보고 나중에.
- **비용 감각**: 방문자 트래픽은 거의 0원(Workers 요청 100만 건 $0.30, R2 egress 무료). 오버레이는 OBS 쪽 연산이라 0원. 방셀 이미지는 R2 GB당 $0.015(10GB=월 220원). 방셀 렌더링은 반드시 브라우저에서(서버 렌더링 금지). 매주 바뀌는 방셀·시그풍 템플릿은 플랫폼이 한 번 저장해 전 테넌트가 공유 → 비용 아닌 상품성 요소.
- **용량 계량**: 업로드·삭제 때 `tenants.storage_bytes`를 가감, 업로드 API에서 한도 초과 거부, 관리자에 게이지, 통합 어드민에 용량 순위. 업로드 시 WebP 자동 축소(원본 보관은 프로만).
- **공개 페이지 캐시**: 주문내역·노래책·일정 등 공개 API는 30초~1분 캐시 → 시청자가 많아도 D1은 분당 한 번. (예전 D1 읽기 한도 사고는 인덱스 부재가 원인이었고 방문자 때문이 아님. Paid 플랜은 하루 한도가 없다.)
- **스트리머 관리자 화면**: 왼쪽 사이드바 구조(CubeX 참고) — 대시보드 / 개인 사이트(프로필·일정·노래책·화보·주문내역) / 룰렛 숙제 / 방셀 / 주루마블 / 오버레이(신청곡·미션) / 디자인(테마·시그풍) / 구독·결제 / 설정(SOOP·위플랩). 꺼진 기능은 잠금 표시로 두고 업셀.

- **3벌 구조**: ① 시청자용(지금 방문자 페이지, `닉네임.도메인`) ② 스트리머용 관리자(자기 테넌트만) ③ 통합 어드민(사장 전용: 가입 키 발급, 권한/플랜, 정지, 인사이트, 공지).
- **멀티테넌트**: DB 하나에 `tenant_id` 컬럼(테넌트별 D1은 자동 가입과 안 맞음). 서브도메인은 Pages 대신 **Workers + 와일드카드 도메인**. Pages 프로젝트는 계정당 100개 한도.
- 추가 표: `tenants` / `users`(role: owner·streamer) / `invite_keys` / `subscriptions` / `tenant_features`(기능 플래그: site, roulette, songbook, bangsel, jurumarble, song_request …) / `events`.
- **기능 플래그는 서버(API)에서 검사**한다. 메뉴만 숨기지 않는다. 플랜 + 애드온 조합(기본 1만 / 프로 2만 / 애드온).
- 방셀·주루마블·신청곡 오버레이는 별도 프로젝트 → 플랫폼 안으로 들여와 테넌트별 오버레이 주소로.
- **SOOP 연동**: SOOP은 채팅·후원 데이터를 "채팅 SDK + 스트리머 본인 계정 로그인, 본인 방송만" 방식으로만 준다. 테넌트 구조와 정확히 맞음. 후원 이벤트를 직접 받으면 위플랩 의존을 줄일 수 있다. SOOP Developers 재문의 시 협의 스트리머·적용 범위·기능을 회신.
- **결제**: 토스페이먼츠 빌링키 정기결제. 사업자등록·통신판매업 신고는 이미 있음.
- 순서: 테스터 3~5명(무료/5천 원) → 멀티테넌트 → 결제 → 확대.

## 보류 중인 작업

- 📋 게시글용 HTML 복사 버튼 (노래책 · 룰렛 숙제 현황). 주간 일정은 그 다음.
- 화보 업로드 시 브라우저에서 WebP 축소(20MB 원본 대비 R2·로딩 절감).
- 관리자 탭 순서 조정(방송 히스토리가 첫 탭).
