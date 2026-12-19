/* PMUI — shared shell + helpers for the Prize Money (Policy 2027) pages. Renders the same
   sidebar / header chrome as the existing LOS pages so ui-common.js (LOSApp.boot) wires it. */
(function (global) {
  var E = global.PolicyEngine;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var STATUS_CHIP = { DRAFT: 'chip-slate', RETURNED: 'chip-orange', IN_APPROVAL: 'chip-blue', APPROVED: 'chip-green', REJECTED: 'chip-red', DISBURSED: 'chip-teal',
    PENDING: 'chip-yellow', VERIFIED: 'chip-green', UPLOADED: 'chip-cyan', ACTIVE: 'chip-green', DRAFT_PENDING_CONFIRMATION: 'chip-orange', PENDING_CLARIFICATION: 'chip-purple',
    COVERED: 'chip-green', SHORTFALL: 'chip-red', CLEAN_LIABILITY_DEVIATION: 'chip-orange', ELIGIBLE: 'chip-green', ELIGIBLE_WITH_DEVIATION: 'chip-orange', NOT_ELIGIBLE: 'chip-red',
    IN_CUSTODY: 'chip-green', RELEASED: 'chip-slate', OUT_TEMP: 'chip-orange', CLEARED: 'chip-green', IN_PROGRESS: 'chip-yellow', NOT_PERMITTED: 'chip-red', NOT_DEFINED: 'chip-purple' };

  function chip(text, cls) { return '<span class="chip ' + (cls || STATUS_CHIP[text] || 'chip-slate') + '">' + esc(String(text).replace(/_/g, ' ')) + '</span>'; }
  function bandChip(b) { return b ? chip('Band ' + b, b === 'A' ? 'chip-green' : b === 'B' ? 'chip-yellow' : 'chip-red') : chip('—'); }

  function shell(title, crumbs) {
    var root = document.getElementById('pm-root');
    root.innerHTML =
      '<div class="flex h-screen overflow-hidden">' +
      '<aside id="sidebar" class="w-64 bg-slate-900 flex flex-col h-screen sticky top-0 flex-shrink-0 -translate-x-full md:translate-x-0 transition-transform duration-300 z-50 fixed md:static">' +
      '<div class="h-16 flex items-center px-6 border-b border-slate-800 flex-shrink-0"><div class="flex items-center gap-3"><div class="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold text-sm">M</div>' +
      '<div><div class="text-white font-semibold text-sm leading-none">MCF LOS</div><div class="text-slate-500 text-xs mt-0.5">Muthoot Pappachan</div></div></div></div>' +
      '<nav id="sidebarNav" class="flex-1 overflow-y-auto py-3 px-3 space-y-0.5"></nav>' +
      '<div class="px-4 py-4 border-t border-slate-800 flex-shrink-0"><div class="flex items-center gap-3"><div id="profileInitials" class="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center text-white text-xs font-bold">U</div>' +
      '<div class="min-w-0"><div id="profileName" class="text-slate-200 text-xs font-semibold truncate">User</div><div id="sidebarRoleLabel" class="text-slate-500 text-xs truncate">Role</div></div>' +
      '<a href="index.html" class="text-slate-500 hover:text-slate-300 text-sm ml-auto" title="Logout">⏻</a></div></div></aside>' +
      '<div class="flex-1 flex flex-col min-w-0 overflow-hidden">' +
      '<header class="h-16 bg-white border-b border-slate-200 flex items-center px-4 md:px-6 gap-4 sticky top-0 z-40 flex-shrink-0">' +
      '<button id="menuToggle" class="md:hidden text-slate-500 hover:text-slate-700 text-xl">☰</button>' +
      '<div class="flex-1 min-w-0"><h1 class="text-slate-800 font-semibold text-base leading-none truncate">' + esc(title) + '</h1><nav class="text-xs text-slate-400 mt-0.5 truncate">' + esc(crumbs || ('Home › Prize Money (Policy 2027) › ' + title)) + '</nav></div>' +
      '<span class="hidden sm:inline-flex chip chip-orange" title="All application records are fictitious demonstration data">DEMO DATA</span>' +
      '<div class="relative"><button id="notifBtn" class="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200 relative"><span>🔔</span><span id="notifBadge" class="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full"></span></button>' +
      '<div id="notifPanel" class="hidden absolute right-0 top-11 w-72 bg-white rounded-xl shadow-xl border border-slate-200 z-50"><div class="px-4 py-3 border-b border-slate-100 font-semibold text-slate-800 text-sm">Notifications</div><div id="notifList" class="divide-y divide-slate-100 max-h-56 overflow-y-auto"></div></div></div>' +
      '<div class="relative"><button id="profileBtn" class="flex items-center gap-2 hover:bg-slate-100 rounded-lg px-2 py-1.5"><span id="hdrRole" class="text-xs font-semibold text-slate-700 hidden sm:inline"></span><span class="text-slate-400 text-xs">▾</span></button>' +
      '<div id="profilePanel" class="hidden absolute right-0 top-11 w-52 bg-white rounded-xl shadow-xl border border-slate-200 z-50 py-1"><div class="px-4 py-2 text-xs text-slate-500">Switch demo role</div><div id="roleSwitch" class="max-h-72 overflow-y-auto"></div><div class="border-t border-slate-100 my-1"></div><a href="index.html" class="flex items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50">⏻ Logout</a></div></div>' +
      '</header><main id="pm-main" class="flex-1 overflow-y-auto p-3 md:p-6"></main></div></div>' +
      '<div id="pmModal" class="modal-overlay"><div class="modal-box p-6" id="pmModalBox"></div></div>' +
      '<div id="pmToast" class="fixed bottom-4 right-4 z-[2000] space-y-2"></div>';
    PMStore.init();
    var session = LOSApp.boot('ADMIN');
    document.getElementById('hdrRole').textContent = session.roleLabel;
    document.getElementById('roleSwitch').innerHTML = Object.keys(LOS_CONFIG.workflowStates.roles).map(function (r) {
      return '<a href="#" data-role="' + r + '" class="block px-4 py-1.5 text-xs hover:bg-slate-50 ' + (r === session.role ? 'font-bold text-blue-700' : 'text-slate-700') + '">' + esc(LOS_CONFIG.workflowStates.roles[r].label) + '</a>';
    }).join('');
    document.querySelectorAll('#roleSwitch a').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); Session.login(a.getAttribute('data-role')); location.reload(); }); });
    var mt = document.getElementById('menuToggle'); var sb = document.getElementById('sidebar');
    if (mt) mt.onclick = function () { sb.classList.toggle('-translate-x-full'); };
    return { main: document.getElementById('pm-main'), session: session };
  }

  function toast(msg, kind) {
    var t = document.createElement('div');
    t.className = 'px-4 py-3 rounded-lg shadow-lg text-sm text-white whitespace-pre-line max-w-md ' + (kind === 'error' ? 'bg-red-600' : kind === 'warn' ? 'bg-amber-600' : 'bg-emerald-600');
    t.textContent = msg;
    document.getElementById('pmToast').appendChild(t);
    setTimeout(function () { t.remove(); }, kind === 'error' ? 9000 : 4000);
  }
  function modal(html) { document.getElementById('pmModalBox').innerHTML = html; document.getElementById('pmModal').classList.add('open'); }
  function closeModal() { document.getElementById('pmModal').classList.remove('open'); }
  function result(r, okMsg) {
    if (!r.ok) { modal('<div class="font-semibold text-red-700 mb-2">⚠️ Action blocked by policy / role control</div><pre class="text-xs whitespace-pre-wrap text-slate-700 bg-red-50 p-3 rounded-lg">' + esc(r.error) + '</pre><div class="text-right mt-4"><button class="btn-outline" onclick="PMUI.closeModal()">Close</button></div>'); return false; }
    toast(okMsg || 'Done'); return true;
  }

  /* --------------------------------------------- generic data table with search/sort/page/export */
  function table(el, cfg) {
    var state = { q: '', sort: cfg.defaultSort || null, dir: cfg.defaultDir || 1, page: 0, size: cfg.pageSize || 10 };
    function rows() {
      var r = cfg.rows().filter(function (x) {
        if (!state.q) return true;
        var s = state.q.toLowerCase();
        return cfg.cols.some(function (c) { var v = c.text ? c.text(x) : x[c.key]; return String(v == null ? '' : v).toLowerCase().indexOf(s) !== -1; });
      });
      if (state.sort) {
        var c = cfg.cols.find(function (k) { return k.key === state.sort; });
        r.sort(function (a, b) { var va = c.sortVal ? c.sortVal(a) : (c.text ? c.text(a) : a[c.key]); var vb = c.sortVal ? c.sortVal(b) : (c.text ? c.text(b) : b[c.key]); return (va > vb ? 1 : va < vb ? -1 : 0) * state.dir; });
      }
      return r;
    }
    function render() {
      var all = rows(); var pages = Math.max(1, Math.ceil(all.length / state.size)); if (state.page >= pages) state.page = pages - 1;
      var slice = all.slice(state.page * state.size, (state.page + 1) * state.size);
      el.innerHTML = '<div class="flex flex-wrap items-center gap-2 mb-3"><input class="form-input max-w-xs" placeholder="Search…" value="' + esc(state.q) + '" data-q>' +
        '<span class="text-xs text-slate-500">' + all.length + ' record(s)</span><div class="flex-1"></div>' +
        (cfg.exportName ? '<button class="btn-outline btn-sm" data-export>⬇ Excel</button>' : '') + '</div>' +
        '<div class="overflow-x-auto"><table class="los-table"><thead><tr>' + cfg.cols.map(function (c) {
          return '<th data-sort="' + c.key + '" class="cursor-pointer select-none">' + esc(c.label) + (state.sort === c.key ? (state.dir > 0 ? ' ▲' : ' ▼') : '') + '</th>';
        }).join('') + '</tr></thead><tbody>' + (slice.length ? slice.map(function (x) {
          return '<tr' + (cfg.onRow ? ' data-id="' + esc(cfg.rowId(x)) + '"' : '') + '>' + cfg.cols.map(function (c) { return '<td>' + (c.html ? c.html(x) : esc(c.text ? c.text(x) : x[c.key])) + '</td>'; }).join('') + '</tr>';
        }).join('') : '<tr><td colspan="' + cfg.cols.length + '" class="text-center text-slate-400 py-6">No records</td></tr>') + '</tbody></table></div>' +
        '<div class="flex items-center justify-end gap-2 mt-3 text-xs"><button class="btn-outline btn-sm" data-prev ' + (state.page === 0 ? 'disabled' : '') + '>‹ Prev</button><span>Page ' + (state.page + 1) + ' / ' + pages + '</span><button class="btn-outline btn-sm" data-next ' + (state.page >= pages - 1 ? 'disabled' : '') + '>Next ›</button></div>';
      var qi = el.querySelector('[data-q]'); qi.oninput = function () { state.q = qi.value; state.page = 0; render(); var n = el.querySelector('[data-q]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
      el.querySelectorAll('[data-sort]').forEach(function (th) { th.onclick = function () { var k = th.getAttribute('data-sort'); if (state.sort === k) state.dir *= -1; else { state.sort = k; state.dir = 1; } render(); }; });
      el.querySelector('[data-prev]').onclick = function () { state.page--; render(); };
      el.querySelector('[data-next]').onclick = function () { state.page++; render(); };
      var ex = el.querySelector('[data-export]'); if (ex) ex.onclick = function () { exportExcel(cfg.exportName, cfg.cols, rows()); };
      if (cfg.onRow) el.querySelectorAll('tbody tr[data-id]').forEach(function (tr) { tr.onclick = function (e) { if (e.target.closest('button,a,input,select')) return; cfg.onRow(tr.getAttribute('data-id')); }; });
    }
    render();
    return { render: render };
  }
  function exportExcel(name, cols, rows) {
    var aoa = [cols.map(function (c) { return c.label; })].concat(rows.map(function (x) { return cols.map(function (c) { var v = c.exportVal ? c.exportVal(x) : (c.text ? c.text(x) : x[c.key]); return v == null ? '' : v; }); }));
    if (global.XLSX) {
      var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Data');
      XLSX.writeFile(wb, name + '_DEMO_' + new Date().toISOString().slice(0, 10) + '.xlsx');
    } else {
      var csv = aoa.map(function (r) { return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = name + '_DEMO.csv'; a.click();
    }
  }
  function qs(k) { return new URLSearchParams(location.search).get(k); }
  function draftBanner(text) {
    return '<div class="mb-4 p-3 rounded-lg border border-orange-300 bg-orange-50 text-xs text-orange-900"><b>⚠ Proposed DOA – DRAFT, pending formal approval.</b> ' + esc(text || 'The Credit / Prize Money DOA Matrix (15/12/2026) states its thresholds are proposals, not effective until formally approved. Routing below is shown for demonstration and is not presented as approved company policy.') + '</div>';
  }

  global.PMUI = { esc: esc, chip: chip, bandChip: bandChip, shell: shell, toast: toast, modal: modal, closeModal: closeModal, result: result, table: table, exportExcel: exportExcel, qs: qs, draftBanner: draftBanner, inr: E.inr };
})(window);
