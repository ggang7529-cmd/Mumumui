// 화면 조각(2026-12-05, 검색 노출 정리). 예전엔 모든 화면·시트·관리자 영역이 index.html 한 장에
// hidden으로 들어 있어서, 책 페이지 85개의 서버 HTML이 거의 같은 글(홈 헤드라인·오늘의 한 줄·
// 의견 보내기·관리자 버튼…)로 채워졌다. 그래서 index.html은 머리·헤더·빈 <main>만 남은 틀이고
// 화면마다 마크업은 여기 문자열로 둔다.
//  - 서버(functions/_lib/shell.js composePage)는 그 페이지에 필요한 조각만 끼워 내보낸다
//    (홈 = intro+library, 책 = detail, /collage = collage, /u/ = profile).
//  - 브라우저(js/mount.js)는 아직 없는 조각을 문서 밖에 만들어 두고(id로 찾고 이벤트를 붙일 수 있게)
//    그 화면·시트를 열 때 문서에 붙인다. 그래서 첫 HTML에도, 그 화면을 안 연 방문자의 DOM에도 없다.
//  - 관리자 영역(adminZone, adminLinks)은 관리자 모드일 때만 붙는다.
// 조각 안의 HTML 주석은 설명용이고 내보낼 때(viewHtml) 지운다. 이 파일은 브라우저와 Functions가
// 같이 쓰므로 document에 손대지 않는다. 서버 치환(functions/book/[id].js 등)은 이 문자열을 그대로
// 찾아 바꾸므로 여는 태그를 고치면 그쪽도 같이 고칠 것.
//
// place: intro = <main> 바로 앞(.wrap 안), main = <main> 안, body = #scoreToast 앞,
//        detailCard = 책 상세 카드 끝, footerLinks = 홈 작은 링크 줄 끝. order는 같은 자리 안의 순서.

export var VIEWS = {
  intro: { place: "intro", order: 0, root: "headerIntro", html: `
<div class="header-intro" id="headerIntro">
  <!-- 닉네임 보호 안내(js/main.js renderPinNotice). 예전 닉네임의 주인 기기에는 "비밀번호를
       정해주세요"를 기간 없이, 그 밖에는 배포 뒤 2주만 "닉네임 보호 기능이 생겼어요"를 띄운다.
       닫으면 다시 안 뜬다. -->
  <div class="nick-notice" id="pinNotice" hidden>
    <p id="pinNoticeText">닉네임에 4자리 비밀번호를 걸어두세요</p>
    <button type="button" class="btn-primary nick-notice-btn" id="pinNoticeBtn">걸기</button>
    <button type="button" class="nick-notice-close" id="pinNoticeClose" aria-label="안내 닫기">×</button>
  </div>
  <!-- 제목은 휴대폰 세 줄·넓은 화면 두 줄(.br-m은 휴대폰에서만 줄을 바꾼다 — 폭에 맡기면
       말 마디 가운데서 끊긴다). -->
  <h1 class="intro-headline">책을 덮고 나면,<br> 이야기하고<br class="br-m"> 싶어지잖아요</h1>
  <p class="intro-subtext">같은 책을 읽은 사람들과 한 줄로 생각을 나눠요.</p>
  <!-- 첫 화면 장식: 글 없는 세로 책갈피 세 장을 부채꼴처럼. 순수 장식이라 데이터도 안 받고
       읽기 도구에도 숨긴다(2026-11-07 — 예전엔 오늘의 한 줄 후보 셋을 적어 넣었음). -->
  <div class="hero-bookmarks" id="heroBookmarks" aria-hidden="true">
    <div class="hero-bm hero-bm-1 bm-cobalt"></div>
    <div class="hero-bm hero-bm-2 bm-tomato"></div>
    <div class="hero-bm hero-bm-3 bm-mint"></div>
  </div>
  <!-- 첫 화면의 행동은 이것 하나다. 2단계의 "한 줄 남기기" 시트로 간다. id는 예전 헤더
       버튼 것을 그대로 써서 GA click_add_book이 끊기지 않는다. -->
  <button class="btn-primary intro-cta" id="newReviewBtn" type="button">한 줄 남기기</button>
  <p class="intro-cta-note">가입 없이 바로 남길 수 있어요</p>
  <!-- 그 밖의 길은 작은 글자 링크로. 큰 버튼과 무게를 다투지 않게 한다. "내 기록"은
       닉네임이 있는 사람에게만 js/render.js renderAuthBox가 채운다. -->
  <nav class="intro-links" aria-label="바로가기">
    <button class="quick-tile" id="recommendBtn" type="button">나를 위한 추천</button>
    <button class="quick-tile" id="collageBtn" type="button">내 책장 한&nbsp;컷</button>
    <span class="auth-box" id="authBox"></span>
    <!-- 독서 트렌드(/trends, 서버가 그리는 별도 페이지라 그냥 링크). 네 번째 색 버터(2026-11-30). -->
    <a class="quick-tile" id="trendsLink" href="/trends">독서 트렌드</a>
  </nav>
  <!-- 등급 안내 · 의견 보내기 등 작은 글자 링크. 리디자인 시안은 홈 맨 아래였지만 책이 70권을
       넘어 그리드를 끝까지 내려야 보여서(예전에도 같은 이유로 올렸다) 바로가기 바로 밑에 둔다. -->
  <nav class="home-footer-links" aria-label="더 보기">
    <button class="text-link" id="levelGuideLink" type="button">등급 안내</button>
    <button class="text-link" id="feedbackBtn" type="button">의견 보내기</button>
    <span aria-hidden="true" id="bomPastSep" hidden></span>
    <button class="text-link" id="bomPastFooter" type="button" hidden>지난 이달의 책</button>
  </nav>
  <!-- 이달의 책(js/render.js renderBookOfMonth, functions/api/book-of-month). 관리자가 정한
       기간 안에만 보이고 끝나면 저절로 사라진다. "내 생각 남기기"는 책 상세의 별점 카드로 간다. -->
  <section class="bom-card" id="bomCard" hidden aria-labelledby="bomLabel">
    <p class="bom-label" id="bomLabel"></p>
    <div class="bom-book">
      <button type="button" class="bom-cover" id="bomCover" aria-label="책 보기"></button>
      <div class="bom-info">
        <p class="bom-title" id="bomTitle"></p>
        <p class="bom-author" id="bomAuthor"></p>
      </div>
    </div>
    <p class="bom-question" id="bomQuestion"></p>
    <p class="bom-talkers" id="bomTalkers" hidden></p>
    <ul class="bom-lines" id="bomLines"></ul>
    <div class="bom-actions">
      <button type="button" class="btn-primary bom-cta" id="bomCta">내 생각 남기기</button>
      <button type="button" class="text-link bom-past-link" id="bomPastLink" hidden>지난 이달의 책 →</button>
    </div>
  </section>
  <!-- 이달의 독서 트렌드 미리보기(2026-12-05): 최신 달 30대 여성 TOP 3 + /trends 링크. 서버(functions/index.js)가
       채우고, 앱 안에서 홈으로 왔을 때는 js/render.js renderTrendPreview가 채운다. 여는 태그·빈 목록 문자열은
       서버 치환 대상. 데이터가 없으면 숨김. -->
  <section class="trend-preview" id="trendPreview" hidden aria-labelledby="trendPreviewTitle">
    <h2 class="home-section-title" id="trendPreviewTitle">이달의 독서 트렌드</h2>
    <p class="trend-preview-sub" id="trendPreviewSub"></p>
    <ol class="trend-preview-list" id="trendPreviewList"></ol>
    <a class="trend-preview-more" href="/trends">20·30·40대 남녀 순위 전체 보기 ›</a>
  </section>
  <!-- 오늘의 한 줄 — 얇은 구분선 아래 가운데 정렬로 한 문장만. 후보 5개(관리자 고정 +
       최근 7일 좋아요 순, functions/api/featured.js) 중 접속할 때마다 하나를 고른다
       (js/render.js renderFeatured). 고를 게 없으면 칸째 숨긴다. -->
  <section class="today-line" id="featuredSection" hidden aria-labelledby="featuredTitle">
    <h2 class="home-section-title" id="featuredTitle">오늘의 한 줄</h2>
    <div id="featuredTrack"></div>
  </section>
</div>
` },
  library: { place: "main", order: 1, root: "libraryView", html: `
<section id="libraryView">
  <!-- 여는 태그 문자열은 functions/book/[id].js·u/[name].js·collage.js가 그대로 찾아
       hidden을 붙인다 — 고치면 그쪽도 같이 고칠 것. -->
  <div class="library-toolbar" id="libraryToolbar">
    <div class="home-section-head">
      <h2 class="home-section-title">모두의 책장</h2>
      <span class="shelf-count" id="countLabel"></span>
    </div>
    <div class="chip-row" id="sortTabs" role="group" aria-label="정렬 방식">
      <button type="button" class="sort-tab active" data-sort="latest">최신순</button>
      <button type="button" class="sort-tab" data-sort="comments">책갈피 많은 순</button>
      <button type="button" class="sort-tab" data-sort="rating">별점순</button>
    </div>
    <!-- 분류 칩은 js/render.js renderGenreChips가 책이 있는 갈래만 그린다(js/kdc.js genreOfBook). -->
    <div class="chip-row" id="genreChips" role="group" aria-label="분류"></div>
  </div>
  <div class="shelf" id="shelfGrid"></div>
</section>
` },
  detail: { place: "main", order: 2, root: "detailView", html: `
<section id="detailView" hidden>
  <div class="panel detail-card">
    <!-- 이 책이 지금 이달의 책이면 그 질문을 맨 위에 크게(js/render.js renderDetailBom). -->
    <div class="detail-bom" id="detailBom" hidden>
      <p class="detail-bom-label" id="detailBomLabel"></p>
      <p class="detail-bom-question" id="detailBomQuestion"></p>
    </div>
    <div class="detail-top">
      <div class="detail-cover" id="detailCover"></div>
      <header id="detailHeaderInfo">
        <h2 id="detailTitle"></h2>
        <p class="detail-author" id="detailAuthor"></p>
        <p class="rating-meta" id="detailRatingMeta"></p>
        <p class="detail-want-count" id="detailWantCount" hidden></p>
        <!-- 내 책갈피를 카드 이미지로 저장(js/shareCard.js). 이 기기로 이 책에 본문 있는 한 줄을 꽂았을 때만. -->
        <button type="button" class="btn-ghost share-card-btn" id="detailShareBtn" hidden>
          <svg class="icon" aria-hidden="true" focusable="false"><use href="#i-share"></use></svg>
          내 책갈피 공유
        </button>
      </header>
    </div>

    <!-- 별점과 "읽고 싶어요"를 한 상자에. 읽은 사람은 별, 안 읽은 사람은 버튼 — 첫 화면에서
         스크롤 없이 보여야 한다. 별을 누르면 바로 저장되고(PUT /api/books/:id/mine) 아래에서
         "한 줄도 남겨볼래요?" 시트가 올라온다. 그리기는 js/render.js renderRateCard. -->
    <div class="rate-card" id="rateCard">
      <p class="rate-label" id="rateLabel">어떠셨나요? 별을 누르면 책갈피를 꽂을 수 있어요</p>
      <div class="rate-stars" id="rateStars" role="radiogroup" aria-label="내 별점"></div>
      <button type="button" class="want-btn" id="wantBtn" aria-pressed="false">
        <svg class="icon want-icon" aria-hidden="true" focusable="false"><use href="#i-bookmark"></use></svg>
        <span id="wantLabel">읽고 싶어요</span>
      </button>
    </div>

    <!-- 이 책의 기록 요약(남긴 태그·별점 분포). 서버가 첫 HTML에 미리 채우고(functions/book/[id].js)
         js/render.js renderDetailSummary가 이어받는다. 여는 태그 문자열은 SSR 치환 대상. -->
    <div class="detail-summary" id="detailSummary" hidden></div>

    <section class="comments">
      <h3>이 책에 꽂힌 책갈피 <span class="count" id="commentCount"></span></h3>
      <ul id="commentList"></ul>
      <!-- 점선 버튼: 아직 별점이 없으면 별점 카드로, 있으면 한 줄 시트를 연다(js/main.js). -->
      <button type="button" class="add-bookmark-btn" id="addBookmarkBtn">+ 내 책갈피도 꽂기</button>
    </section>

    <!-- 이 책을 꽂은 사람이 함께 꽂은 책(functions/api/books/[id]/also.js). 없으면 숨김. -->
    <section class="also-books" id="alsoBooks" hidden aria-labelledby="alsoTitle">
      <h3 class="also-title" id="alsoTitle">이 책을 꽂은 사람이 함께 꽂은 책</h3>
      <div class="also-grid" id="alsoGrid"></div>
    </section>

    <!-- 같은 갈래의 다른 책(js/relatedBooks.js pickGenreBooks). 책갈피가 있는 책끼리만 잇는다.
         두 칸 모두 서버가 첫 HTML에 미리 채운다(functions/book/[id].js) — 여는 태그 문자열은 치환 대상. -->
    <section class="also-books genre-books" id="genreBooks" hidden aria-labelledby="genreBooksTitle">
      <h3 class="also-title" id="genreBooksTitle">같은 갈래의 책</h3>
      <div class="also-grid" id="genreGrid"></div>
    </section>

    <!-- 이 책이 나온 독서 트렌드 글(/trends/YYYY-MM, functions/_lib/trends.js bookTrendLinks). 없으면 숨김.
         서버가 첫 HTML에 미리 채운다(functions/book/[id].js) — 여는 태그 문자열은 치환 대상. -->
    <section class="book-trends" id="bookTrends" hidden aria-labelledby="bookTrendsTitle">
      <h3 class="also-title" id="bookTrendsTitle">이 책이 나온 독서 트렌드</h3>
      <ul class="book-trends-list" id="bookTrendsList"></ul>
    </section>
  </div>
</section>
` },
  profile: { place: "main", order: 3, root: "profileView", html: `
<!-- 닉네임 한 명분의 기록. 헤더의 내 닉네임을 누르거나, 한줄평에 뜬 남의 닉네임을
     눌러서 들어온다. 내용은 js/render.js renderProfile이 채운다. -->
<section id="profileView" hidden>
  <div class="panel profile-card">
    <header class="profile-head">
      <!-- 이름 앞 큰 등급 책갈피(리디자인 B안, renderProfile). -->
      <span class="lv-num lv-num--xl" id="profileBadge" aria-hidden="true" hidden></span>
      <div class="profile-head-text">
        <h2 class="profile-name" id="profileName"></h2>
        <p class="profile-sub" id="profileSub"></p>
      </div>
    </header>
    <!-- 내 기록일 때만: 등급·다음 등급까지·순위(등급 안내 팝업과 같은 카드, renderProfile) -->
    <div class="level-progress profile-progress" id="profileProgress" hidden></div>
    <dl class="profile-stats" id="profileStats"></dl>

    <div class="my-tabs profile-tabs" role="tablist" aria-label="기록">
      <button type="button" class="my-tab" role="tab" id="profileTabReviews" data-ptab="reviews">꽂은 책갈피 <span class="my-tab-count" id="profileReviewCount"></span></button>
      <button type="button" class="my-tab" role="tab" id="profileTabBooks" data-ptab="books">등록한 책 <span class="my-tab-count" id="profileBookCount"></span></button>
    </div>

    <section class="profile-section" id="profileReviewsSection" role="tabpanel">
      <ul class="profile-reviews" id="profileReviews"></ul>
    </section>

    <section class="profile-section" id="profileBooksSection" role="tabpanel" hidden>
      <div class="shelf profile-shelf" id="profileShelf"></div>
    </section>
  </div>
</section>
` },
  recommend: { place: "main", order: 4, root: "recommendView", html: `
<!-- 나를 위한 추천. 내가 별점을 남긴 책의 저자·분류를 근거로 아직 안 본 책을 고른다.
     목록은 js/render.js renderRecommend가 채우고, 카드는 홈 서가와 같은 것을 쓴다. -->
<section id="recommendView" hidden>
  <div class="panel recommend-panel">
    <header class="recommend-head">
      <h2 class="recommend-title" id="recommendTitle"></h2>
      <p class="recommend-sub" id="recommendSub"></p>
    </header>
    <!-- 추천을 고르는 동안 보여주는 "기록을 살펴보는 중" 화면. 결과가 곧바로 뜨면
         무엇을 근거로 골랐는지 느낄 틈이 없어서, 별점 확인 → 작가·분류 → 책장 대조 →
         고르기 순서를 한 줄씩 보여준 뒤에 결과를 연다(js/main.js openRecommend). -->
    <div class="recommend-analyze" id="recommendAnalyze" hidden>
      <div class="ra-scan" aria-hidden="true">
        <div class="ra-track" id="recommendScanTrack"></div>
        <div class="ra-lens">
          <span class="ra-lens-line"></span>
          <svg class="ra-lens-badge" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg>
        </div>
      </div>
      <ol class="ra-steps" id="recommendSteps" aria-live="polite"></ol>
    </div>
    <div class="shelf recommend-shelf" id="recommendShelf"></div>
    <div class="recommend-empty" id="recommendEmpty" hidden>
      <p class="recommend-empty-text" id="recommendEmptyText"></p>
      <!-- 기본 행동은 "둘러보고 별점 남기기"다. 책 등록은 찾는 책이 없을 때만 필요한
           다음 단계라 작은 글씨로 뒤에 둔다 — 앞에 큰 버튼으로 두면 "책부터 등록해야
           하는 서비스"로 읽힌다. -->
      <button type="button" class="btn-primary" id="recommendCta">책장 둘러보기</button>
      <button type="button" class="recommend-empty-alt" id="recommendAddCta">찾는 책이 없다면 직접 등록하기</button>

      <!-- 닉네임은 책·한줄평을 남길 때만 이 브라우저에 저장된다. 그래서 기기를 바꾸거나
           저장소가 지워지면 기록은 서버에 그대로 있는데 "내가 누구인지"만 잃어버린다.
           이름을 다시 알려줄 입구가 여기 말고는 없어서 이 자리에 둔다. -->
      <form class="recommend-claim" id="recommendClaim">
        <label class="recommend-claim-label" id="recommendClaimLabel" for="recommendNickname">이미 기록을 남기신 적 있나요?</label>
        <div class="recommend-claim-row">
          <input type="text" id="recommendNickname" maxlength="10" placeholder="닉네임" autocomplete="nickname" aria-describedby="recommendClaimMsg">
          <button type="submit" class="btn-ghost">이어서 보기</button>
        </div>
        <p class="recommend-claim-msg" id="recommendClaimMsg" role="status"></p>
      </form>
    </div>
  </div>
</section>
` },
  myShelf: { place: "main", order: 5, root: "myShelfView", html: `
<!-- 내 책장(/my) — 이 기기가 평가한 책과 읽고 싶은 책. 닉네임 없이도 보인다(기기 = X-Anon-Id).
     그리기는 js/render.js renderMyShelf, 목록은 GET /api/my-shelf. -->
<section id="myShelfView" hidden>
  <div class="panel my-shelf">
    <h2 class="my-shelf-title">내 책장</h2>
    <p class="my-shelf-sub" id="myShelfSub"></p>
    <!-- 닉네임 없이 별점·읽고 싶어요가 3개 이상 쌓이면 한 번(닫거나 누르면 다시 안 뜸). -->
    <div class="my-nick-prompt" id="myNickPrompt" hidden>
      <p>닉네임을 정하면 <b>다른 기기에서도</b> 내 책장을 볼 수 있어요</p>
      <button type="button" class="btn-primary my-nick-prompt-btn" id="myNickPromptBtn">닉네임 정하기</button>
      <button type="button" class="my-nick-prompt-close" id="myNickPromptClose" aria-label="안내 닫기">×</button>
    </div>
    <div class="my-tabs" role="tablist" aria-label="내 책장">
      <button type="button" class="my-tab" role="tab" id="myTabRated" data-tab="rated">평가한 책 <span class="my-tab-count" id="myRatedCount"></span></button>
      <button type="button" class="my-tab" role="tab" id="myTabWants" data-tab="wants">읽고 싶은 책 <span class="my-tab-count" id="myWantsCount"></span></button>
    </div>
    <!-- 기간(평가한 책 탭에만): 빠른 선택 + 연·월 드롭다운. 주소 ?period=2026-12 / 2026 / all. -->
    <div class="my-period" id="myPeriod" hidden>
      <div class="my-period-quick" role="group" aria-label="기간 빠른 선택">
        <button type="button" class="genre-chip my-period-btn" data-quick="month">이번 달</button>
        <button type="button" class="genre-chip my-period-btn" data-quick="year">올해</button>
        <button type="button" class="genre-chip my-period-btn" data-quick="all">전체</button>
      </div>
      <div class="my-period-pick">
        <select class="my-period-select" id="myPeriodYear" aria-label="연도"></select>
        <select class="my-period-select" id="myPeriodMonth" aria-label="월"></select>
      </div>
    </div>
    <!-- 기간 요약(js/render.js renderMySummary): 기록한 책·평균 별점·많이 고른 태그·가장 높게 준 책. -->
    <div class="my-summary" id="mySummary" hidden></div>
    <button type="button" class="my-period-collage" id="myPeriodCollage" hidden>이 기간 책장 한 컷 만들기 ›</button>
    <div class="my-grid" id="myShelfGrid" role="tabpanel"></div>
    <!-- 빈 책장(리디자인 B안): 점선 책갈피 그림 + 제목 + 안내 + 책장 둘러보기 / 책 제목으로 찾기. -->
    <div class="my-empty" id="myShelfEmpty" hidden>
      <div class="my-empty-art" aria-hidden="true"><span></span><span></span><span class="is-on"></span><span></span></div>
      <p class="my-empty-title" id="myEmptyTitle"></p>
      <p class="my-empty-text" id="myEmptyText"></p>
      <button type="button" class="btn-primary my-empty-cta" id="myEmptyBrowse">책장 둘러보기</button>
      <button type="button" class="text-link" id="myEmptySearch">책 제목으로 찾기</button>
    </div>
  </div>
</section>
` },
  bomPast: { place: "main", order: 6, root: "bomPastView", html: `
<!-- 지난 이달의 책(/book-of-month, js/render.js renderBomPast). 관리자 모드에서는 지금·앞으로의
     것까지 모두 보이고 지울 수 있다. -->
<section id="bomPastView" hidden>
  <div class="panel bom-past">
    <h2>지난 이달의 책</h2>
    <p class="bom-past-sub" id="bomPastSub"></p>
    <div class="bom-past-list" id="bomPastList"></div>
  </div>
</section>
` },
  adminNick: { place: "main", order: 7, root: "adminNickView", html: `
<!-- 관리자: 닉네임 관리(관리자 모드에서 홈 아래 "닉네임 관리"). functions/api/admin/nicknames.js -->
<section id="adminNickView" hidden>
  <div class="panel admin-nick">
    <h2>닉네임 관리</h2>
    <p class="admin-nick-sub" id="adminNickSub"></p>
    <div class="admin-nick-list" id="adminNickList"></div>
  </div>
</section>
` },
  collage: { place: "main", order: 8, root: "collageView", html: `
<!-- 책표지 모음판 — 고른 책 표지를 한 장짜리 이미지로 만들어 준다. 아래에 책갈피
     마크와 주소가 늘 들어가서, 만든 사람이 그대로 올리면 소개가 된다.
     내용은 js/collage.js가 채운다. -->
<section id="collageView" hidden>
  <div class="panel">
    <!-- 제목 문자열은 functions/collage.js가 그대로 찾아 <h1>로 바꾼다 — 고치면 같이 고칠 것. -->
    <h2>내 책장 한 컷</h2>
    <p class="collage-lead">읽은 책을 모아 인스타·스레드용 이미지로</p>

    <div class="collage-layout">
      <div class="collage-controls">
        <div class="field" id="collagePicked" hidden>
          <span class="label">고른 책 <span class="count" id="collagePickedCount"></span></span>
          <div class="collage-chips" id="collagePickedStrip"></div>
        </div>

        <div class="field" id="collageSearchField">
          <label for="collageSearch">책 더 찾기</label>
          <div class="book-search-row">
            <input type="search" id="collageSearch" placeholder="읽은 책 제목을 적어보세요" autocomplete="off">
            <button type="button" class="btn-ghost" id="collageSearchBtn">검색</button>
          </div>
          <div class="collage-grid" id="collageResults" hidden></div>
        </div>

        <div class="field" id="collageTopField">
          <label for="collageTop">위 문구</label>
          <input type="text" id="collageTop" maxlength="30" placeholder="예: 올해 읽은 책">
        </div>
        <div class="field" id="collageBottomField">
          <label for="collageBottom">아래 문구</label>
          <input type="text" id="collageBottom" maxlength="30" placeholder="예: 다 좋았다">
        </div>

        <div class="field" id="collageRatioField">
          <span class="label">비율</span>
          <div class="collage-seg" id="collageRatio">
            <button type="button" data-v="portrait" aria-pressed="true">4:5 세로</button>
            <button type="button" data-v="square" aria-pressed="false">1:1 정사각</button>
          </div>
        </div>
        <div class="field" id="collageStyleField">
          <span class="label">배치</span>
          <div class="collage-seg" id="collageStyle">
            <button type="button" data-v="grid" aria-pressed="true">반듯하게</button>
            <button type="button" data-v="messy" aria-pressed="false">흩어놓기</button>
          </div>
        </div>
        <div class="field" id="collageBgField">
          <span class="label">배경</span>
          <div class="collage-seg" id="collageBg">
            <button type="button" data-v="#f3eee6" aria-pressed="true">종이</button>
            <button type="button" data-v="#ffffff" aria-pressed="false">흰색</button>
            <button type="button" data-v="#1f1b19" aria-pressed="false">어둡게</button>
          </div>
        </div>

        <div class="field" id="collageShelfField">
          <span class="label">책갈피에 쌓인 책</span>
          <div class="collage-grid collage-grid--shelf" id="collageShelf"></div>
        </div>
      </div>

      <div class="collage-side">
        <img class="collage-out" id="collageOut" alt="만들어진 독서 기록 이미지">
        <button type="button" class="btn-primary" id="collageSaveBtn" disabled>이미지로 저장</button>
        <!-- 공유를 권하는 줄은 고정 문구라 따로 둔다. 아래 #collageNote는 "찾는 중",
             "12권까지" 같은 상황별 안내가 덮어쓰는 자리다. -->
        <p class="char-hint" id="collageShareNote">만든 기록을 인스타그램·스레드에 공유해보세요.</p>
        <p class="char-hint" id="collageNote"></p>
      </div>
    </div>
  </div>
</section>
` },
  random: { place: "main", order: 9, root: "randomView", html: `
<section id="randomView" hidden>
  <div class="panel random-panel">
    <h2>랜덤 책 추천</h2>
    <p class="char-hint">등록된 책 중에서 무작위로 한 권을 뽑아드려요.</p>
    <div class="form-actions random-actions random-draw-actions">
      <button type="button" class="btn-primary" id="randomDrawBtn">책 뽑기</button>
    </div>
    <p class="random-streak-msg" id="randomStreakMsg" hidden></p>
    <div class="random-stage">
      <div class="random-card" id="randomCard">
        <div class="random-card-cover" id="randomCardCover"></div>
      </div>
    </div>
    <div class="random-info" id="randomInfo" hidden>
      <h3 id="randomInfoTitle"></h3>
      <p class="detail-author" id="randomInfoAuthor"></p>
      <div class="rating-line" style="justify-content: center;">
        <div class="stars" id="randomInfoStars"></div>
        <span class="rating-meta" id="randomInfoRatingMeta"></span>
      </div>
      <p class="meta-owner" id="randomInfoOwner"></p>
      <blockquote class="random-info-review" id="randomInfoReview" hidden></blockquote>
    </div>
    <div class="form-actions random-actions">
      <button type="button" class="btn-ghost" id="randomGoBtn" hidden>이 책 리뷰 보러가기</button>
    </div>
  </div>
</section>
` },
  feedback: { place: "main", order: 10, root: "feedbackView", html: `
<section id="feedbackView" hidden>
  <div class="panel">
    <h2 class="feedback-title">의견 보내기</h2>
    <p class="feedback-lead">책갈피는 한 사람이 만들고 있어요.<br>불편한 점, 바라는 점 무엇이든 좋아요.</p>
    <form id="feedbackForm">
      <div class="field">
        <label for="feedbackText">내용</label>
        <textarea id="feedbackText" required maxlength="1000" placeholder="예: 이런 기능이 있으면 좋겠어요"></textarea>
      </div>
      <div class="field">
        <label for="feedbackEmail">답장받을 이메일 <span class="label-note">(선택)</span></label>
        <input type="email" id="feedbackEmail" maxlength="100" placeholder="비워두면 답장을 못 받을 수 있어요" autocomplete="off">
      </div>
      <div class="form-actions">
        <button type="button" class="btn-ghost" id="cancelFeedback">취소</button>
        <button type="submit" class="btn-primary">보내기</button>
      </div>
    </form>
  </div>
</section>
` },
  milestone: { place: "body", order: 20, root: "milestoneOverlay", html: `
<div class="milestone-overlay" id="milestoneOverlay" hidden aria-live="polite">
  <div class="milestone-modal">
    <div class="milestone-confetti" aria-hidden="true">
      <span></span><span></span><span></span><span></span><span></span><span></span>
      <span></span><span></span><span></span><span></span><span></span><span></span>
    </div>
    <p class="milestone-message" id="milestoneMessage"></p>
  </div>
</div>
` },
  searchSheet: { place: "body", order: 21, root: "searchSheet", html: `
<!-- 헤더 돋보기 "책 찾기" — 리뷰를 보러 온 사람용. 책장에 등록된 책을 제목·저자로 찾아
     책 상세로 보낸다(예전 홈의 "책 제목으로 검색" 필터를 대신한다). 없는 책이면 그 제목으로
     한 줄 남기기 시트를 연다. 틀은 다른 시트들과 같은 .level-guide. -->
<div class="level-guide search-sheet" id="searchSheet" hidden>
  <div class="level-guide-panel search-sheet-panel" role="dialog" aria-modal="true" aria-labelledby="searchSheetTitle">
    <div class="level-guide-head">
      <h2 class="level-guide-title" id="searchSheetTitle">책 찾기</h2>
      <button type="button" class="level-guide-close" id="searchSheetClose" aria-label="닫기">×</button>
    </div>
    <div class="level-guide-body search-sheet-body">
      <input type="search" class="site-search-input" id="siteSearchInput" placeholder="제목이나 저자로 찾아보세요" autocomplete="off" aria-label="책 제목이나 저자">
      <ul class="book-results" id="siteSearchResults" hidden></ul>
    </div>
  </div>
</div>
` },
  writeSheet: { place: "body", order: 22, root: "writeSheet", html: `
<!-- "한 줄 남기기" 시트 — 리뷰를 남기는 단 하나의 입구(헤더 버튼, 홈 검색이 비었을 때의
     "등록하러 가기", 추천 화면의 "직접 등록하기"가 모두 여기로 온다). 책을 검색하면 이미
     책장에 있는 책과 아직 없는 책(카카오)이 함께 나오고, 고른 책이 이미 있으면 그 책에
     한줄평을 붙이고, 없으면 책 등록과 첫 한줄평을 한 번에 저장한다(js/main.js).
     예전엔 별도 화면(#formView)이었는데, 페이지를 옮겨 다니지 않도록 PC는 가운데 창,
     모바일은 아래에서 올라오는 시트로 바꿨다. 겉모양은 등급 안내(.level-guide)와 같은
     틀을 그대로 쓴다 — 시트 모양이 두 벌이 되지 않게. -->
<div class="level-guide write-sheet" id="writeSheet" hidden>
  <div class="level-guide-panel write-sheet-panel" role="dialog" aria-modal="true" aria-labelledby="writeSheetTitle">
    <div class="level-guide-head">
      <h2 class="level-guide-title" id="writeSheetTitle">한 줄 남기기</h2>
      <button type="button" class="level-guide-close" id="writeSheetClose" aria-label="닫기">×</button>
    </div>
    <!-- 쓰던 게 있을 때 닫기를 누르면 묻는 칸. 브라우저 confirm()은 카카오톡 같은 앱 안 브라우저나
         홈 화면에 추가한 앱에서 창을 안 띄우고 "취소"로 답해 버려, 시트가 영영 안 닫혔다(js/main.js). -->
    <div class="write-discard" id="writeDiscard" hidden role="alertdialog" aria-labelledby="writeDiscardText">
      <div class="write-discard-box">
        <p id="writeDiscardText">쓰던 한 줄이 사라져요. 닫을까요?</p>
        <div class="write-discard-btns">
          <button type="button" class="btn-ghost" id="writeDiscardKeep">계속 쓰기</button>
          <button type="button" class="btn-primary" id="writeDiscardClose">닫기</button>
        </div>
      </div>
    </div>
    <div class="level-guide-body write-sheet-body">
            <form id="reviewForm">
              <div class="field" id="bookSearchField">
                <label for="bookSearchInput">책 검색</label>
                <div class="book-search-row">
                  <!-- 자리표시자는 줄바꿈이 안 돼서 좁은 화면에선 그냥 잘린다(모바일에서
                       "책 제목으로 검색 (예전에 읽은 책…"으로 끊겼다). 그래서 여기는 짧게
                       두고, "지금 읽는 책이 아니어도 된다"는 안내는 줄바꿈이 되는 아래
                       힌트 문장으로 옮겼다. 무엇을 검색하는 칸인지는 위 label("책 검색")과
                       옆 버튼("검색")이 이미 말해준다. -->
                  <input type="search" id="bookSearchInput" placeholder="어떤 책이든 검색해보세요" autocomplete="off">
                  <button type="button" class="btn-ghost" id="bookSearchBtn">검색</button>
                </div>
                <p class="char-hint">예전에 읽은 책도 좋아요. 도서 검색에서 골라야 제목·저자·표지가 정확하게 들어가요</p>
                <ul class="book-results" id="bookResults" hidden></ul>
              </div>
              <!-- 고른 책은 작은 썸네일 한 줄로만 — 여기서 할 일은 책을 다시 보는 게 아니라
                   별점을 누르는 것이라, 표지가 크면 별점이 화면 아래로 밀린다. 둘째 줄은
                   "3명이 남긴 책이에요" / "첫 한 줄의 주인공이 돼보세요"로, 저장하면 어디에
                   쌓이는지(기존 책 vs 새 책)를 미리 알려준다. -->
              <div class="field" id="selectedBookField" hidden>
                <div class="selected-book">
                  <div class="selected-book-cover" id="selectedBookCover"></div>
                  <div class="selected-book-info">
                    <div class="selected-book-title"><span id="selectedBookTitle"></span><span class="selected-book-author" id="selectedBookAuthor"></span></div>
                    <p class="selected-book-note" id="selectedBookNote"></p>
                  </div>
                  <button type="button" class="link-btn" id="clearSelectedBook">다시 검색</button>
                </div>
              </div>
              <!-- 책을 고르기 전에는 숨긴다. 고른 뒤에도 처음엔 별점만 — 별점을 누르면
                   태그·한 줄·닉네임이 펼쳐진다(js/main.js selectFormRating). 할 일을 한 번에
                   하나씩 보여줘야 "무엇부터 해야 하는지"가 흐려지지 않는다. -->
              <div id="writeFields" hidden>
                <div class="field write-stars">
                  <label>이 책, 몇 점인가요?</label>
                  <div class="star-picker" id="fStars" role="radiogroup" aria-label="리뷰 별점"></div>
                </div>
                <div id="writeMore" hidden>
                  <!-- 태그와 한 줄은 한 묶음이다 — 둘 중 하나만 있어도 저장된다. 태그를 위에
                       두는 건, 한 줄이 막막한 사람이 누르기만 하고 끝낼 수 있게 하려는 것.
                       버튼은 js/render.js renderMoodPicker가 js/moodTags.js 목록으로 그린다. -->
                  <fieldset class="field write-line">
                    <legend><strong>한 줄 남기기</strong> · 태그만 골라도 OK</legend>
                    <div class="mood-picker" id="fMoods" role="radiogroup" aria-label="감정 태그"></div>
                    <input type="text" id="fText" maxlength="80" placeholder="이 책을 한 줄로 표현한다면?" autocomplete="off" aria-label="한 줄">
                    <p class="char-hint" id="fTextHint">최대 80자, 한 줄로 남겨주세요</p>
                  </fieldset>
                  <!-- 책갈피 색(리디자인 B안). 열 때마다 넷 중 하나가 미리 골라져 있다(js/main.js). -->
                  <div class="field bm-color-row">
                    <span class="bm-color-label" id="fColorsLabel">책갈피 색</span>
                    <div class="bm-color-picker" id="fColors" role="radiogroup" aria-labelledby="fColorsLabel"></div>
                  </div>
                  <!-- 닉네임은 이 브라우저에 한 번 저장되면 입력칸 대신 한 줄로만 보여준다.
                       매번 같은 이름을 다시 확인하게 할 이유가 없다. -->
                  <div class="field write-nickname">
                    <p class="nickname-line" id="nicknameLine" hidden><strong id="nicknameLineName"></strong> 님으로 남겨요 · <button type="button" class="link-btn" id="nicknameChange">변경</button></p>
                    <div id="nicknameInputWrap">
                      <label for="fNickname">닉네임</label>
                      <input type="text" id="fNickname" maxlength="10" placeholder="예: 책벌레" autocomplete="off">
                    </div>
                  </div>
                </div>
                <!-- 모바일에서는 시트 아래에 붙어 있고(css .write-actions), 별점을 고르기
                     전에는 꺼둔다 — 별점이 유일한 필수 항목이다. PC는 켜둔다(js syncWriteSubmit). -->
                <div class="form-actions write-actions">
                  <button type="button" class="btn-ghost" id="cancelForm">취소</button>
                  <button type="submit" class="btn-primary" id="writeSubmit">책갈피 꽂기</button>
                </div>
              </div>
            </form>
    </div>
  </div>
</div>
` },
  levelGuide: { place: "body", order: 23, root: "levelGuide", html: `
<!-- 등급 안내 팝업. 헤더의 등급 뱃지와 홈의 "기록할수록 등급이 올라가요" 줄에서 열린다.
     내용(진행 바·배점·20단계 표)은 js/render.js의 renderLevelGuide가 열 때마다 새로 그린다.
     모바일에서는 화면을 다 덮지 않도록 아래쪽 시트로 뜨고, 안에서만 스크롤된다. -->
<div class="level-guide" id="levelGuide" hidden>
  <div class="level-guide-panel" role="dialog" aria-modal="true" aria-labelledby="levelGuideTitle">
    <div class="level-guide-head">
      <!-- 전체 순위로 넘어갔을 때만 나오는 뒤로가기. 팝업 위에 팝업을 쌓지 않고 같은
           시트 안에서 화면만 바꾸므로, 돌아올 길을 여기 하나 둔다. -->
      <button type="button" class="level-guide-back" id="levelGuideBack" hidden aria-label="등급 안내로 돌아가기">‹</button>
      <h2 class="level-guide-title" id="levelGuideTitle">등급 안내</h2>
      <button type="button" class="level-guide-close" id="levelGuideClose" aria-label="등급 안내 닫기">×</button>
    </div>
    <div class="level-guide-body" id="levelGuideBody">
      <div class="level-progress" id="levelProgress"></div>
      <h3 class="level-guide-sub">점수는 이렇게 쌓여요</h3>
      <ul class="level-rules" id="levelRuleList"></ul>
      <h3 class="level-guide-sub">등급표</h3>
      <ol class="level-table" id="levelTable"></ol>
      <button type="button" class="text-link level-table-more" id="levelTableMore" aria-controls="levelTable">20등급 모두 보기</button>
    </div>
    <div class="level-guide-body" id="levelRankingBody" hidden></div>
  </div>
</div>
` },
  lineSheet: { place: "body", order: 24, root: "lineSheet", html: `
<!-- 별을 누른 뒤 올라오는 "한 줄도 남겨볼래요?" 시트. 건너뛰어도 별점은 이미 저장돼 있다.
     남기면 같은 평가 행에 태그·한 줄·닉네임이 합쳐진다(새 한줄평을 따로 만들지 않음).
     휴대폰은 아래에서 올라오고 PC는 가운데. 키보드가 올라오면 --vv-height/--vv-top(js/main.js
     trackVisualViewport)으로 보이는 화면 바닥에 붙는다. -->
<dialog class="line-sheet" id="lineSheet" aria-labelledby="lineSheetTitle">
  <form class="line-sheet-panel" id="lineForm" method="dialog">
    <span class="line-sheet-grip" aria-hidden="true"></span>
    <h2 class="line-sheet-title" id="lineSheetTitle">책갈피도 꽂아볼래요?</h2>
    <p class="line-sheet-sub" id="lineSheetSub">태그만 골라도 OK</p>
    <div class="mood-picker line-moods" id="lineMoods" role="radiogroup" aria-label="감정 태그"></div>
    <!-- 입력칸 자체가 책갈피 한 장(고른 색, 왼쪽 펀칭 구멍). -->
    <div class="line-bookmark bm-tomato" id="lineBookmark">
      <input type="text" class="line-input" id="lineText" maxlength="60" placeholder="한 줄로 남겨보세요" autocomplete="off" aria-label="한 줄">
    </div>
    <div class="bm-color-row">
      <span class="bm-color-label" id="lineColorsLabel">책갈피 색</span>
      <div class="bm-color-picker" id="lineColors" role="radiogroup" aria-labelledby="lineColorsLabel"></div>
    </div>
    <div class="line-nickname">
      <p class="nickname-line" id="lineNickLine" hidden><strong id="lineNickName"></strong> 님으로 남겨요 · <button type="button" class="link-btn" id="lineNickChange">변경</button></p>
      <label class="line-nick-input" id="lineNickInputWrap">
        <span>처음이라면 닉네임만 정해주세요</span>
        <input type="text" id="lineNickInput" maxlength="10" placeholder="예: 책벌레" autocomplete="off">
      </label>
    </div>
    <button type="submit" class="btn-primary line-submit" id="lineSubmit" value="save">책갈피 꽂기</button>
    <button type="button" class="link-btn line-skip" id="lineSkip">별점만 남길게요</button>
  </form>
</dialog>
` },
  pinSheet: { place: "body", order: 25, root: "pinSheet", html: `
<!-- 닉네임 비밀번호(4자리 PIN) 시트(js/nickAuth.js). 글을 남길 때 닉네임이 처음 보는 것이면
     PIN을 정하고, 이미 PIN이 걸린 닉네임이면 PIN을 묻는다. 한 번 맞추면 이 기기에는 다시 묻지
     않는다. "닉네임 정하기"(내 책장 안내)에서는 닉네임 칸부터 보인다. 한 줄 시트·한 줄 남기기
     시트 위에 겹쳐 뜰 수 있어서 같은 시트 틀(.line-sheet)을 쓰는 별도 <dialog>다. -->
<dialog class="line-sheet pin-sheet" id="pinSheet" aria-labelledby="pinSheetTitle">
  <form class="line-sheet-panel" id="pinForm" method="dialog" novalidate>
    <span class="line-sheet-grip" aria-hidden="true"></span>
    <span class="pin-mark" aria-hidden="true"></span>
    <h2 class="line-sheet-title" id="pinSheetTitle">이 닉네임을 지킬 4자리 비밀번호</h2>
    <p class="line-sheet-sub" id="pinSheetSub">다른 곳에서 쓰는 비밀번호는 쓰지 마세요</p>
    <label class="line-nick-input" id="pinNickWrap" hidden>
      <span>닉네임</span>
      <input type="text" id="pinNickInput" maxlength="10" placeholder="예: 책벌레" autocomplete="off">
    </label>
    <p class="pin-for" id="pinFor"><strong id="pinForName"></strong> 님</p>
    <!-- 네 칸(리디자인 B안). 실제 입력은 그 위에 투명하게 겹친 칸 하나가 받고, 칸 넷은 그림이다. -->
    <div class="pin-boxes" id="pinBoxes">
      <div class="pin-box-row" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
      <input type="password" class="pin-input" id="pinInput" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" aria-label="숫자 4자리 비밀번호">
    </div>
    <p class="pin-msg" id="pinMsg" role="alert"></p>
    <button type="submit" class="btn-primary line-submit" id="pinSubmit">정하기</button>
    <p class="pin-help">비밀번호를 잊었다면 <button type="button" class="link-btn" id="pinHelp">의견 보내기</button>로 알려주세요</p>
    <button type="button" class="link-btn line-skip" id="pinCancel">취소</button>
  </form>
</dialog>
` },
  adminZone: { place: "detailCard", order: 30, root: "adminZone", html: `
<!-- 관리자만 보이는 영역(페이지 맨 아래). -->
<div class="admin-zone" id="adminZone">
  <p class="admin-zone-label">관리자만 보여요</p>
  <div class="admin-zone-btns">
    <button class="btn-ghost-danger" id="bomSetBtn" type="button" hidden>이달의 책으로 지정</button>
    <button class="btn-ghost-danger is-delete" id="deleteBtn" type="button" hidden>이 책 리뷰 삭제하기</button>
  </div>
</div>
` },
  adminLinks: { place: "footerLinks", order: 31, root: "adminNickLink", html: `
<span aria-hidden="true" id="adminNickSep"></span>
<button class="text-link" id="adminNickLink" type="button">닉네임 관리</button>
` }
};

// showView(이름)가 붙이는 조각들.
export var VIEW_FRAGMENTS = {
  library: ["intro", "library"],
  detail: ["detail"],
  profile: ["profile"],
  recommend: ["recommend"],
  myShelf: ["myShelf"],
  bomPast: ["bomPast"],
  adminNick: ["adminNick"],
  collage: ["collage"],
  random: ["random"],
  feedback: ["feedback"]
};

export function viewHtml(name) {
  return VIEWS[name].html.replace(/[ \t]*<!--[\s\S]*?-->\n?/g, "").trim();
}
