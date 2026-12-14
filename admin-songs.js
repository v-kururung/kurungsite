/* ═══════════════════════════════════════════════════════════
   노래책 관리 — admin.html 의 🎤 노래책 탭에 붙습니다.

   · 가수 · 제목 · 태그는 방문자 페이지(songs.html)에 공개됩니다.
   · MR 주소 · 가사 · 키 메모는 이 화면에서만 보이고, 공개 API 에는 내려가지 않습니다.
   · 표(songs)는 API 가 처음 호출될 때 알아서 만듭니다. 따로 SQL 은 없어요.

   admin.html 쪽에 필요한 것:
     · 탭 버튼  <button data-t="songs" onclick="tab('songs')">🎤 노래책</button>
     · 패널 자리 <div class="panel" id="p-songs"></div>
     · <script src="admin-songs.js"></script>
   ═══════════════════════════════════════════════════════════ */

(function () {
  var say = function (m) { if (typeof toast === 'function') toast(m); else console.log(m); };
  var esc2 = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  var SONGS = [];         /* 서버에서 받은 전체 목록 */
  var editId = null;      /* 수정 중인 id */
  var tags = [];          /* 작성 중인 태그 */
  var openLyrics = {};    /* 목록에서 가사를 펼친 id */
  var ready = false;

  /* ───── 화면 뼈대 ───── */

  function shell() {
    return [
      '<div class="box">',
      '  <h3 id="sgHead">노래 등록</h3>',
      '  <div class="sg-grid">',
      '    <div class="frow"><label>가수</label><input id="sgArtist" autocomplete="off" placeholder="가수 이름"></div>',
      '    <div class="frow"><label>노래 제목</label><input id="sgTitle" autocomplete="off" placeholder="노래 제목"></div>',
      '  </div>',
      '  <div class="frow ftop"><label>태그</label>',
      '    <div>',
      '      <input id="sgTagInput" autocomplete="off" placeholder="태그 입력 후 엔터 (예: 발라드, 애니, 일본어, 듀엣)">',
      '      <div class="chips" id="sgChips"></div>',
      '      <div class="sg-recent" id="sgRecent"></div>',
      '    </div>',
      '  </div>',
      '  <div class="sg-private">',
      '    <div class="sg-private-cap">🔒 아래 칸들은 관리자 화면에서만 보여요</div>',
      '    <div class="frow"><label>MR 주소</label>',
      '      <div class="sg-mrrow">',
      '        <input id="sgMr" autocomplete="off" placeholder="유튜브 등 MR 링크">',
      '        <button type="button" class="btn sub" id="sgMrOpen" title="새 탭에서 열기">열기</button>',
      '      </div>',
      '    </div>',
      '    <div class="frow"><label>키 메모</label>',
      '      <input id="sgKey" autocomplete="off" placeholder="예: +2, -1, 원키, 여자키 -3 … 자유롭게">',
      '    </div>',
      '    <div class="frow ftop"><label>가사</label>',
      '      <textarea id="sgLyrics" rows="10" placeholder="가사를 붙여 넣으세요 (줄바꿈 그대로 저장돼요)"></textarea>',
      '    </div>',
      '  </div>',
      '  <div class="actions">',
      '    <span class="stat" id="sgStat"></span>',
      '    <button class="btn sub" id="sgCancel" style="display:none">취소</button>',
      '    <button class="btn" id="sgSubmit">등록하기</button>',
      '  </div>',
      '</div>',

      '<div class="sg-listhead">',
      '  <div class="lhead" style="margin:0">노래 목록 <span class="sg-count" id="sgCount"></span></div>',
      '  <div class="isearch" style="margin:0;flex:1;max-width:360px">',
      '    <span class="si">&#128269;</span>',
      '    <input id="sgQ" autocomplete="off" placeholder="가수 · 제목 · 태그 검색">',
      '  </div>',
      '</div>',
      '<div class="sg-tagbar" id="sgTagbar"></div>',
      '<div class="list" id="sgList"></div>',
    ].join('');
  }

  /* ───── 태그 칩 ───── */

  function renderChips() {
    document.getElementById('sgChips').innerHTML = tags.map(function (t, i) {
      return '<span class="chip"><b>#' + esc2(t) + '</b><button type="button" data-rm="' + i + '">×</button></span>';
    }).join('');
    renderRecent();
  }
  function addTag(v) {
    String(v || '').split(',').forEach(function (x) {
      x = x.trim().replace(/^#/, '');
      if (x && tags.indexOf(x) < 0) tags.push(x);
    });
    renderChips();
  }

  /* 이미 등록된 노래에 쓰인 태그를 자주 쓰는 순으로 — 눌러서 바로 넣습니다 */
  function allTags() {
    var count = {};
    SONGS.forEach(function (s) {
      splitTags(s.tags).forEach(function (t) { count[t] = (count[t] || 0) + 1; });
    });
    return Object.keys(count).sort(function (a, b) { return count[b] - count[a] || a.localeCompare(b); });
  }
  function renderRecent() {
    var box = document.getElementById('sgRecent');
    var list = allTags().filter(function (t) { return tags.indexOf(t) < 0; }).slice(0, 14);
    box.innerHTML = list.length
      ? '<span class="sg-recent-cap">자주 쓴 태그</span>' + list.map(function (t) {
          return '<button type="button" class="sg-tagbtn" data-add="' + esc2(t) + '">#' + esc2(t) + '</button>';
        }).join('')
      : '';
  }
  function splitTags(s) {
    return String(s || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  }

  /* ───── 폼 ───── */

  function resetForm() {
    editId = null; tags = [];
    ['sgArtist', 'sgTitle', 'sgTagInput', 'sgMr', 'sgKey', 'sgLyrics'].forEach(function (id) {
      document.getElementById(id).value = '';
    });
    renderChips();
    document.getElementById('sgHead').textContent = '노래 등록';
    document.getElementById('sgSubmit').textContent = '등록하기';
    document.getElementById('sgCancel').style.display = 'none';
    document.getElementById('sgStat').textContent = '';
    renderList();
  }

  function editSong(id) {
    var s = SONGS.filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    editId = id;
    document.getElementById('sgArtist').value = s.artist || '';
    document.getElementById('sgTitle').value = s.title || '';
    document.getElementById('sgMr').value = s.mr_url || '';
    document.getElementById('sgKey').value = s.key_note || '';
    document.getElementById('sgLyrics').value = s.lyrics || '';
    tags = splitTags(s.tags); renderChips();
    document.getElementById('sgHead').textContent = '노래 수정';
    document.getElementById('sgSubmit').textContent = '수정 완료';
    document.getElementById('sgCancel').style.display = 'inline-block';
    renderList();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.getElementById('sgTitle').focus();
  }

  async function saveSong() {
    var st = document.getElementById('sgStat');
    var title = document.getElementById('sgTitle').value.trim();
    if (!title) { st.textContent = '노래 제목을 입력해 주세요'; document.getElementById('sgTitle').focus(); return; }
    /* 입력칸에 남아 있는 태그도 같이 */
    var pending = document.getElementById('sgTagInput').value.trim();
    if (pending) { addTag(pending); document.getElementById('sgTagInput').value = ''; }

    var row = {
      artist: document.getElementById('sgArtist').value.trim(),
      title: title,
      tags: tags.join(', '),
      mr_url: document.getElementById('sgMr').value.trim(),
      key_note: document.getElementById('sgKey').value.trim(),
      lyrics: document.getElementById('sgLyrics').value.replace(/\r\n/g, '\n').trim(),
      sort_order: 0,
    };
    st.textContent = '저장 중…';
    try {
      if (editId) {
        var cur = SONGS.filter(function (x) { return x.id === editId; })[0];
        row.sort_order = cur ? (cur.sort_order || 0) : 0;
        await DB.update('songs', editId, row);
        say('수정됐어요 ✏️');
      } else {
        /* 새 노래는 맨 뒤에 */
        row.sort_order = SONGS.length ? Math.max.apply(null, SONGS.map(function (x) { return x.sort_order || 0; })) + 1 : 0;
        await DB.insert('songs', row);
        say('등록됐어요 🎤');
      }
      await load();
      resetForm();
    } catch (e) {
      st.textContent = '저장 실패: ' + (e.message || '알 수 없는 오류');
      console.error(e);
    }
  }

  async function delSong(id) {
    var s = SONGS.filter(function (x) { return x.id === id; })[0];
    if (!confirm('"' + (s ? s.title : '') + '" 을(를) 삭제할까요?')) return;
    try {
      await DB.remove('songs', id);
      say('삭제됐어요');
      if (editId === id) resetForm();
      await load();
    } catch (e) { say('삭제 실패: ' + (e.message || '')); }
  }

  /* ───── 목록 ───── */

  var filterTag = '';

  function visibleSongs() {
    var q = (document.getElementById('sgQ').value || '').trim().toLowerCase();
    return SONGS.filter(function (s) {
      if (filterTag && splitTags(s.tags).indexOf(filterTag) < 0) return false;
      if (!q) return true;
      return ((s.artist || '') + ' ' + (s.title || '') + ' ' + (s.tags || '')).toLowerCase().indexOf(q) >= 0;
    });
  }

  function renderTagbar() {
    var box = document.getElementById('sgTagbar');
    var list = allTags();
    if (!list.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<button type="button" class="sg-tagbtn' + (filterTag ? '' : ' on') + '" data-filter="">전체</button>' +
      list.map(function (t) {
        return '<button type="button" class="sg-tagbtn' + (filterTag === t ? ' on' : '') + '" data-filter="' + esc2(t) + '">#' + esc2(t) + '</button>';
      }).join('');
  }

  function renderList() {
    var box = document.getElementById('sgList');
    var rows = visibleSongs();
    var q = (document.getElementById('sgQ').value || '').trim();
    document.getElementById('sgCount').textContent = SONGS.length ? '총 ' + SONGS.length + '곡' : '';
    renderTagbar();

    if (!SONGS.length) { box.innerHTML = '<div class="empty2">아직 등록된 노래가 없어요</div>'; return; }
    if (!rows.length) { box.innerHTML = '<div class="empty2">검색 결과가 없어요</div>'; return; }

    var filtering = !!(q || filterTag);
    box.innerHTML = rows.map(function (s, i) {
      var tagHtml = splitTags(s.tags).map(function (t) { return '<span class="tag">#' + esc2(t) + '</span>'; }).join('');
      var mr = s.mr_url
        ? '<a class="sg-mr" href="' + esc2(s.mr_url) + '" target="_blank" rel="noopener">▶ MR 열기</a>'
        : '<span class="sg-mr none">MR 없음</span>';
      var keyBadge = (s.key_note && s.key_note.trim())
        ? '<span class="sg-key">🎹 키 ' + esc2(s.key_note.trim()) + '</span>'
        : '';
      var hasLy = !!(s.lyrics && s.lyrics.trim());
      var lyBtn = hasLy
        ? '<button type="button" class="sg-ly" data-ly="' + s.id + '">' + (openLyrics[s.id] ? '가사 접기' : '가사 보기') + '</button>'
        : '<span class="sg-mr none">가사 없음</span>';
      var lyBox = (hasLy && openLyrics[s.id])
        ? '<pre class="sg-lyrics">' + esc2(s.lyrics) + '</pre>'
        : '';
      return '<div class="item' + (editId === s.id ? ' editing' : '') + '"' +
        (filtering ? '' : ' draggable="true" data-i="' + i + '"') + '>' +
        (filtering ? '' : '<span class="grip" title="끌어서 순서 바꾸기"><i></i><i></i><i></i><i></i><i></i><i></i></span>') +
        '<div class="body">' +
        '  <div class="t">' + esc2(s.title) + (s.artist ? '<span class="sg-artist">' + esc2(s.artist) + '</span>' : '') + '</div>' +
        (tagHtml ? '<div style="margin-top:6px">' + tagHtml + '</div>' : '') +
        '  <div class="sg-tools">' + keyBadge + mr + lyBtn + '</div>' +
        lyBox +
        '</div>' +
        '<div class="itembtns">' +
        '  <button class="btn edit" data-edit="' + s.id + '">수정</button>' +
        '  <button class="btn del" data-del="' + s.id + '">삭제</button>' +
        '</div></div>';
    }).join('');

    if (!filtering && typeof bindDrag === 'function') bindDrag('#sgList', SONGS, saveOrder);
  }

  async function saveOrder() {
    say('순서 저장 중…');
    try {
      for (var i = 0; i < SONGS.length; i++) {
        var s = SONGS[i];
        if (s.sort_order !== i) {
          await DB.update('songs', s.id, {
            artist: s.artist, title: s.title, tags: s.tags,
            mr_url: s.mr_url, lyrics: s.lyrics, key_note: s.key_note || '', sort_order: i,
          });
          s.sort_order = i;
        }
      }
      say('순서가 바뀌었어요');
      renderList();
    } catch (e) { say('순서 저장 실패: ' + (e.message || '')); console.error(e); }
  }

  async function load() {
    try {
      SONGS = await DB.list('songs');
    } catch (e) {
      SONGS = [];
      document.getElementById('sgList').innerHTML = '<div class="empty2">불러오기 실패 — ' + esc2(e.message || '') + '</div>';
      return;
    }
    renderList();
    renderRecent();
  }

  /* ───── 초기화 ───── */

  function ensure() {
    if (ready) { load(); return; }
    var panel = document.getElementById('p-songs');
    if (!panel) return;
    panel.innerHTML = shell();
    ready = true;

    /* 태그 입력 */
    var tagEl = document.getElementById('sgTagInput');
    tagEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(tagEl.value); tagEl.value = ''; }
      else if (e.key === 'Backspace' && !tagEl.value && tags.length) { tags.pop(); renderChips(); }
    });
    tagEl.addEventListener('blur', function () { if (tagEl.value.trim()) { addTag(tagEl.value); tagEl.value = ''; } });
    document.getElementById('sgChips').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-rm]'); if (!b) return;
      tags.splice(Number(b.dataset.rm), 1); renderChips();
    });
    document.getElementById('sgRecent').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-add]'); if (!b) return;
      addTag(b.dataset.add);
    });

    /* 제목에서 엔터 → 저장 */
    ['sgArtist', 'sgTitle', 'sgMr', 'sgKey'].forEach(function (id) {
      document.getElementById(id).addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); saveSong(); }
      });
    });
    document.getElementById('sgMrOpen').addEventListener('click', function () {
      var u = document.getElementById('sgMr').value.trim();
      if (!u) { say('MR 주소가 비어 있어요'); return; }
      if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
      window.open(u, '_blank', 'noopener');
    });

    document.getElementById('sgSubmit').addEventListener('click', saveSong);
    document.getElementById('sgCancel').addEventListener('click', resetForm);

    /* 검색 · 태그 필터 */
    var qEl = document.getElementById('sgQ'), timer;
    qEl.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(renderList, 150); });
    document.getElementById('sgTagbar').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-filter]'); if (!b) return;
      filterTag = b.dataset.filter; renderList();
    });

    /* 목록 버튼 */
    document.getElementById('sgList').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.edit) editSong(Number(b.dataset.edit));
      else if (b.dataset.del) delSong(Number(b.dataset.del));
      else if (b.dataset.ly) { var id = Number(b.dataset.ly); openLyrics[id] = !openLyrics[id]; renderList(); }
    });

    load();
  }

  /* 탭을 처음 열 때 불러옵니다 */
  var origTab = window.tab;
  window.tab = function (n) {
    if (typeof origTab === 'function') origTab(n);
    if (n === 'songs') ensure();
  };

  /* ───── 스타일 ───── */
  var css = document.createElement('style');
  css.textContent = [
    '.sg-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 18px}',
    '@media(max-width:720px){.sg-grid{grid-template-columns:1fr}}',
    '.sg-private{margin-top:14px;padding:14px 16px 6px;border-radius:12px;background:#f9fafb;border:1px dashed #d1d6db}',
    '.sg-private-cap{font-size:12.5px;font-weight:600;color:#6b7684;margin-bottom:10px}',
    '.sg-mrrow{display:flex;gap:8px}',
    '.sg-mrrow input{flex:1}',
    '.sg-mrrow .btn{padding:0 14px;font-size:12.5px;white-space:nowrap}',
    '.sg-recent{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin-top:8px}',
    '.sg-recent:empty{margin-top:0}',
    '.sg-recent-cap{font-size:11.5px;color:#b0b8c1;margin-right:3px}',
    '.sg-tagbtn{border:1px solid #e5e8eb;background:#fff;color:#6b7684;font:inherit;font-size:12px;',
    'font-weight:600;padding:4px 10px;border-radius:999px;cursor:pointer;transition:.15s}',
    '.sg-tagbtn:hover{background:#f2f4f6;color:#333d4b}',
    '.sg-tagbtn.on{background:#e8f3ff;border-color:#c9deff;color:#1b64da}',
    '.sg-listhead{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:30px 4px 12px;flex-wrap:wrap}',
    '.sg-count{font-size:13px;font-weight:500;color:#8b95a1;margin-left:6px}',
    '.sg-tagbar{display:flex;flex-wrap:wrap;gap:6px;margin:0 4px 12px}',
    '.sg-tagbar:empty{display:none}',
    '.sg-artist{font-weight:500;color:#8b95a1;margin-left:8px;font-size:13.5px}',
    '.sg-tools{display:flex;gap:10px;align-items:center;margin-top:8px;flex-wrap:wrap}',
    '.sg-mr{font-size:12.5px;font-weight:600;color:#1b64da;background:#e8f3ff;padding:4px 10px;border-radius:8px;text-decoration:none}',
    '.sg-mr:hover{background:#d3e7fd}',
    '.sg-mr.none{background:#f2f4f6;color:#b0b8c1;font-weight:500}',
    '.sg-key{font-size:12.5px;font-weight:700;color:#7a4fd6;background:#f3edff;padding:4px 10px;border-radius:8px}',
    '.sg-ly{border:1px solid #e5e8eb;background:#fff;color:#4e5968;font:inherit;font-size:12.5px;font-weight:600;',
    'padding:3px 10px;border-radius:8px;cursor:pointer}',
    '.sg-ly:hover{background:#f2f4f6}',
    '.sg-lyrics{margin-top:10px;padding:12px 14px;border-radius:10px;background:#f9fafb;border:1px solid #e5e8eb;',
    'font:inherit;font-size:13.5px;line-height:1.7;color:#333d4b;white-space:pre-wrap;word-break:break-word;max-height:420px;overflow:auto}',
  ].join('\n');
  document.head.appendChild(css);
})();
