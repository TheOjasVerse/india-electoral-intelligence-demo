/* India Electoral Intelligence — multilingual demo (static, client-side only).
 * All user-visible interface text comes from i18n.js via window.ieiT().
 * Official record names (states, constituencies, districts, candidates,
 * parties, dataset/source names) stay in English in every language. */
(function () {
  "use strict";
  var D = ELECTION_DATA;
  var t = function (key, params) { return window.ieiT(key, params); };
  var fmt = function (n) { return n == null ? "—" : n.toLocaleString("en-IN"); };
  var track = function (eventName, params) {
    if (typeof window.ieiTrack === "function") window.ieiTrack(eventName, params || {});
  };
  var crore = function (n) { return t("croreValue", { v: (n / 1e7).toFixed(2) }); };

  function statCard(value, label) {
    return '<div class="stat"><span class="value">' + value + '</span><span class="label">' + label + "</span></div>";
  }

  /* Header totals (from getindiaindex totals) */
  var totals = D.totals;
  function renderTotals() {
    document.getElementById("totalsGrid").innerHTML =
      statCard(fmt(totals.states), t("totalsStates")) +
      statCard(fmt(totals.acs), t("totalsAcs")) +
      statCard(crore(totals.electors), t("totalsElectors", { n: fmt(totals.electors) })) +
      statCard(fmt(totals.pollingStations), t("totalsPollingStations")) +
      statCard(crore(totals.votesPolled), t("totalsVotesPolled"));
  }
  renderTotals();

  /* State selector — starts on a "Select a state" placeholder; nothing is
     pre-selected, so a new visitor chooses their own state first. */
  var select = document.getElementById("stateSelect");
  var statePlaceholder = document.createElement("option");
  statePlaceholder.value = "";
  statePlaceholder.textContent = t("selectState");
  select.appendChild(statePlaceholder);
  D.states.forEach(function (s) {
    var opt = document.createElement("option");
    opt.value = s.code;
    opt.textContent = s.name + " (" + s.year + ")";
    select.appendChild(opt);
  });
  select.value = "";

  var summaryEl = document.getElementById("stateSummary");
  var acPanel = document.getElementById("acPanel");
  var acBody = document.getElementById("acBody");
  var acMeta = document.getElementById("acMeta");
  var acSource = document.getElementById("acSource");
  var searchEl = document.getElementById("acSearch");
  var acSelect = document.getElementById("acSelect");
  var acDetailHeading = document.getElementById("acDetailHeading");
  var acDetailGrid = document.getElementById("acDetailGrid");
  var acBoothInfo = document.getElementById("acBoothInfo");
  var acBoothGrid = document.getElementById("acBoothGrid");
  var acBoothVotesNote = document.getElementById("acBoothVotesNote");
  var acPagePrev = document.getElementById("acPagePrev");
  var acPageNext = document.getElementById("acPageNext");
  var acPageInfo = document.getElementById("acPageInfo");
  var current = null;
  var selectedAcNo = null;
  /* Constituency table pagination: 10 rows per page. */
  var PAGE_SIZE = 10;
  var acPage = 1;
  var acFiltered = [];

  var acDetailPrompt = document.getElementById("acDetailPrompt");
  var acDetailContent = document.getElementById("acDetailContent");
  var boothPanelEl = document.getElementById("boothPanel");

  function clearState() {
    current = null;
    selectedAcNo = null;
    summaryEl.innerHTML = '<p class="panel-sub">' + t("selectStatePrompt") + "</p>";
    acPanel.hidden = true;
    if (boothPanelEl) boothPanelEl.hidden = true;
  }

  /* preserve=true re-renders after a language switch, keeping the current
     state, search text, table page and selected constituency. */
  function renderState(preserve) {
    var s = D.states.find(function (x) { return x.code === select.value; });
    if (!s) { clearState(); return; }
    current = s;
    var detail = t("stateDetailNote", { count: fmt(s.acCount) });
    summaryEl.innerHTML =
      "<h3>" + t("stateSummaryTitle", { name: s.name, year: s.year }) + "</h3>" +
      '<div class="summary-grid">' +
      statCard(fmt(s.acCount), t("lblConstituencies")) +
      statCard(fmt(s.districtCount), t("lblDistricts")) +
      statCard(fmt(s.totalElectors), t("lblElectors")) +
      statCard(fmt(s.votesPolled), t("lblVotesPolled")) +
      statCard(s.pollPercent.toFixed(2) + "%", t("lblPollPct")) +
      statCard(fmt(s.notaVotes), t("lblNotaVotes")) +
      statCard(fmt(s.pollingStations), t("lblPollingStations")) +
      "</div>" +
      "<p>" + detail + "</p>" +
      '<p class="source-note">' + t("sourceEciReport", { name: s.name, year: s.year }) +
      (s.pollDateRange ? " (" + t("pollWord") + ": " + s.pollDateRange + ")" : "") +
      ' — <a href="' + s.indexUrl + '" rel="noopener">' + t("officialReportIndex") + "</a>." +
      (s.coverageNote ? " " + s.coverageNote : "") +
      (s.pollingStationsNote ? " " + s.pollingStationsNote : "") + "</p>";

    acPanel.hidden = false;
    if (!preserve) {
      searchEl.value = "";
      acPage = 1; /* New state starts on page 1. */
    }
    var prevAcNo = preserve ? selectedAcNo : null;
    /* Populate the constituency selector, starting from a "Select a
       constituency" placeholder — no constituency is pre-selected. */
    acSelect.innerHTML = '<option value="">' + t("selectConstituency") + "</option>" + s.constituencies.map(function (ac) {
      return '<option value="' + ac.acNo + '">' + ac.acNo + ". " + ac.name + " (" + ac.district + ")</option>";
    }).join("");
    var prevAc = prevAcNo != null
      ? s.constituencies.find(function (x) { return x.acNo === prevAcNo; })
      : null;
    if (prevAc) {
      selectedAcNo = prevAc.acNo;
      acSelect.value = String(prevAc.acNo);
      renderAcs(searchEl.value);
      renderAcDetail(prevAc);
    } else {
      selectedAcNo = null;
      acSelect.value = "";
      acDetailHeading.textContent = t("acDetailHeading");
      acDetailPrompt.hidden = false;
      acDetailContent.hidden = true;
      if (boothPanelEl) boothPanelEl.hidden = true;
      renderAcs(searchEl.value);
    }
    if (!preserve) {
      track("state_selected", { state_code: s.code, state_name: s.name, election_year: s.year });
    }
  }

  function renderAcs(query) {
    var s = current;
    var q = query.trim().toLowerCase();
    /* Search filters the FULL constituency list first; pagination then
       applies to the filtered results. */
    acFiltered = s.constituencies.filter(function (ac) {
      return !q || ac.name.toLowerCase().indexOf(q) !== -1 || ac.district.toLowerCase().indexOf(q) !== -1;
    });
    var totalPages = Math.max(1, Math.ceil(acFiltered.length / PAGE_SIZE));
    if (acPage > totalPages) acPage = totalPages;
    if (acPage < 1) acPage = 1;
    var start = (acPage - 1) * PAGE_SIZE;
    var rows = acFiltered.slice(start, start + PAGE_SIZE);
    acBody.innerHTML = rows.map(function (ac) {
      return '<tr class="ac-row' + (ac.acNo === selectedAcNo ? " selected-row" : "") + '" data-acno="' + ac.acNo + '"><td>' + ac.acNo + "</td><td>" + ac.name + "</td><td>" + ac.district + "</td><td>" + ac.category +
        '</td><td class="num">' + fmt(ac.totalElectors) + '</td><td class="num">' + fmt(ac.votesPolled) +
        '</td><td class="num">' + ac.pollPercent.toFixed(2) + '</td><td class="num">' + fmt(ac.notaVotes) +
        '</td><td class="num">' + fmt(ac.pollingStations) + "</td><td>" + (ac.winnerParty || "—") + "</td></tr>";
    }).join("");
    acMeta.textContent = acFiltered.length === 0
      ? t("acMetaNone", { name: s.name, year: s.year })
      : t("acMetaShowing", {
          a: start + 1, b: start + rows.length, total: acFiltered.length,
          matching: acFiltered.length !== s.constituencies.length ? t("matchingWord") : "",
          name: s.name, year: s.year
        });
    acPageInfo.textContent = t("pageOf", { x: acPage, y: totalPages });
    acPagePrev.disabled = acPage <= 1;
    acPageNext.disabled = acPage >= totalPages;
    acSource.innerHTML = t("acSourceText", { name: s.name, year: s.year }) +
      (s.code === "S29" ? t("acSourceTelangana") : "") +
      t("acSourceBoothNote") +
      '<a href="https://voters.eci.gov.in/download-eroll?stateCode=' +
      s.code + '" rel="noopener">' + t("rollDownloadLink", { name: s.name }) + "</a>.";
  }

  /* Constituency detail panel: district, category, electors, turnout, NOTA,
     polling stations, winning party, plus the polling-booth block. */
  function renderAcDetail(ac) {
    var s = current;
    selectedAcNo = ac.acNo;
    acDetailPrompt.hidden = true;
    acDetailContent.hidden = false;
    track("constituency_selected", {
      state_code: s.code, state_name: s.name, election_year: s.year,
      constituency_name: ac.name, ac_no: ac.acNo, district: ac.district
    });
    acDetailHeading.textContent = t("acDetailTitle", { name: ac.name, acNo: ac.acNo, state: s.name, year: s.year });
    acDetailGrid.innerHTML =
      statCard(ac.district, t("lblDistrict")) +
      statCard(ac.category || "—", t("lblCategory")) +
      statCard(fmt(ac.totalElectors), t("lblElectors")) +
      statCard(fmt(ac.votesPolled), t("lblVotesPolled")) +
      statCard(ac.pollPercent.toFixed(2) + "%", t("lblPollPct")) +
      statCard(fmt(ac.notaVotes), t("lblNotaVotes")) +
      statCard(fmt(ac.pollingStations), t("lblPollingStations")) +
      statCard(ac.winnerParty || "—", t("lblWinningParty")) +
      /* Winner & runner-up (ECI Detailed Results for this election) */
      statCard(ac.winnerName || "—", t("lblWinner") + (ac.winnerParty ? " — " + ac.winnerParty : "")) +
      statCard(ac.unopposed ? t("unopposed") : fmt(ac.winnerVotes), t("lblWinnerVotes")) +
      statCard(ac.runnerUpName || "—", t("lblRunnerUp") + (ac.runnerUpParty ? " — " + ac.runnerUpParty : "")) +
      statCard(ac.unopposed ? "—" : fmt(ac.runnerUpVotes), t("lblRunnerUpVotes")) +
      statCard(
        ac.unopposed || ac.margin == null
          ? t("unopposed")
          : fmt(ac.margin) + " (" + (ac.votesPolled ? (ac.margin / ac.votesPolled * 100).toFixed(2) : "0.00") + "%)",
        t("lblVictoryMargin"));
    /* Polling booths & votes polled by booth */
    acBoothGrid.innerHTML =
      statCard(fmt(ac.pollingStations), s.code === "S29" ? t("lblBoothStationsSSR") : t("lblBoothStations")) +
      statCard(fmt(ac.votesPolled), t("lblVotesConstTotal", { year: s.year }));
    var booth = "";
    if (s.code === "S29") {
      booth += t("boothInfoTelangana1", { n: fmt(ac.pollingStations) }) +
        t("boothInfoTelangana2", { booths: fmt(B ? B.meta.totalBooths : 36353) });
    } else {
      booth += t("boothInfoOther", { n: fmt(ac.pollingStations), name: s.name, year: s.year });
    }
    booth += t("boothInfoCommon") +
      t("boothInfoSelector", { name: s.name }) +
      '<a href="https://voters.eci.gov.in/download-eroll?stateCode=' + s.code + '" rel="noopener">' +
      t("rollDownloadLink", { name: s.name }) + "</a>." +
      t("boothInfoNoVoter");
    acBoothInfo.innerHTML = booth;
    acBoothVotesNote.textContent =
      t("acBoothVotesNote", { votes: fmt(ac.votesPolled), name: ac.name, state: s.name, year: s.year });
    /* Keep the table highlight in step. */
    var trs = acBody.querySelectorAll("tr.ac-row");
    for (var i = 0; i < trs.length; i++) {
      trs[i].classList.toggle("selected-row", Number(trs[i].getAttribute("data-acno")) === ac.acNo);
    }
    renderBooths(ac);
  }

  /* Polling booths section — mirrors the main dashboard's Polling booths page.
     Telangana: the full named booth (part) list per AC (SIR 2026 final roll,
     from BOOTH_DATA in booths.js). Other states: polling-station count, votes
     polled total and the official ECI selector link only — no open aggregate
     booth list exists for them, so no booth names are shown or invented.
     Electors per booth and votes polled per booth are not published in
     aggregate form for ANY state (roll-PDF covers / Form 20 sheets only), so
     those two columns read "Not published per booth" (translated). */
  var B = (typeof BOOTH_DATA !== "undefined") ? BOOTH_DATA : null;
  var boothPanel = document.getElementById("boothPanel");
  var boothHeading = document.getElementById("boothHeading");
  var boothSub = document.getElementById("boothSub");
  var boothTelangana = document.getElementById("boothTelangana");
  var boothCards = document.getElementById("boothCards");
  var boothElectorsNote = document.getElementById("boothElectorsNote");
  var boothVotesHeading = document.getElementById("boothVotesHeading");
  var boothVotesSub = document.getElementById("boothVotesSub");
  var boothVotesGrid = document.getElementById("boothVotesGrid");
  var boothVotesNote = document.getElementById("boothVotesNote");
  var boothSearch = document.getElementById("boothSearch");
  var boothSort = document.getElementById("boothSort");
  var boothLinks = document.getElementById("boothLinks");
  var boothMeta = document.getElementById("boothMeta");
  var boothBody = document.getElementById("boothBody");
  var boothPagePrev = document.getElementById("boothPagePrev");
  var boothPageNext = document.getElementById("boothPageNext");
  var boothPageInfo = document.getElementById("boothPageInfo");
  var boothOther = document.getElementById("boothOther");
  var boothOtherGrid = document.getElementById("boothOtherGrid");
  var boothOtherInfo = document.getElementById("boothOtherInfo");
  var BOOTH_PAGE_SIZE = 10;
  var boothPage = 1;
  var boothList = []; /* [{part, name}] for the selected Telangana AC */
  var boothAc = null;

  function renderBooths(ac) {
    var s = current;
    boothAc = ac;
    boothPanel.hidden = false;
    boothHeading.textContent = t("boothHeadingTpl", { acNo: ac.acNo, name: ac.name });
    if (s.code === "S29" && B && B.boothsByAc[ac.acNo]) {
      var names = B.boothsByAc[ac.acNo];
      boothTelangana.hidden = false;
      boothOther.hidden = true;
      boothSub.textContent = t("boothSubTelangana", { district: ac.district, category: ac.category || "GEN" });
      var distinct = new Set(names).size;
      boothCards.innerHTML =
        statCard(fmt(names.length), t("boothCardBoothsIn", { name: ac.name })) +
        statCard(fmt(B.meta.stateAvgElectorsPerBooth), t("boothCardAvg", { electors: fmt(B.meta.stateElectors), booths: fmt(B.meta.totalBooths) })) +
        statCard(fmt(distinct), t("boothCardDistinct")) +
        statCard(B.meta.coverageAcs + " / " + B.meta.coverageAcs + " ACs", t("boothCardCoverage", { total: fmt(B.meta.totalBooths), date: B.meta.retrievedDate }));
      boothElectorsNote.textContent = t("boothElectorsNote");
      boothVotesHeading.textContent = t("boothVotesHeadingTpl", { acNo: ac.acNo, name: ac.name });
      boothVotesSub.textContent = t("boothVotesSub", { district: ac.district });
      boothVotesGrid.innerHTML =
        statCard(fmt(names.length), t("boothCardPollingSIR")) +
        statCard(fmt(ac.votesPolled), t("boothCardVotesIn", { pct: ac.pollPercent.toFixed(2) })) +
        statCard(fmt(ac.totalElectors), t("boothCardElectors2023")) +
        statCard(fmt(ac.notaVotes), t("boothCardNota2023"));
      boothVotesNote.textContent = t("boothVotesNote");
      boothLinks.innerHTML =
        '<a href="' + B.meta.selectorUrl + '" rel="noopener">' + t("boothLinkSelector") + "</a> · " +
        '<a href="' + B.meta.ceoUrl + '" rel="noopener">CEO Telangana</a>';
      boothSearch.value = "";
      boothSort.value = "asc";
      boothPage = 1;
      boothList = names.map(function (nm, i) { return { part: i + 1, name: nm }; });
      renderBoothTable();
    } else {
      boothTelangana.hidden = true;
      boothOther.hidden = false;
      boothSub.textContent = t("boothSubOther", { district: ac.district, name: s.name, year: s.year });
      boothOtherGrid.innerHTML =
        statCard(fmt(ac.pollingStations), t("boothOtherStations", { year: s.year })) +
        statCard(fmt(ac.votesPolled), t("lblVotesConstTotal", { year: s.year }));
      boothOtherInfo.innerHTML =
        t("boothOtherInfo1", { name: s.name }) +
        '<a href="https://voters.eci.gov.in/download-eroll?stateCode=' + s.code + '" rel="noopener">' +
        t("rollDownloadLink", { name: s.name }) + "</a>." +
        t("boothOtherInfo2");
    }
  }

  function renderBoothTable() {
    var q = boothSearch.value.trim().toLowerCase();
    var rows = boothList.filter(function (b) {
      return !q || b.name.toLowerCase().indexOf(q) !== -1 || String(b.part).indexOf(q) !== -1;
    });
    if (boothSort.value === "desc") rows = rows.slice().reverse();
    var totalPages = Math.max(1, Math.ceil(rows.length / BOOTH_PAGE_SIZE));
    if (boothPage > totalPages) boothPage = totalPages;
    if (boothPage < 1) boothPage = 1;
    var start = (boothPage - 1) * BOOTH_PAGE_SIZE;
    var pageRows = rows.slice(start, start + BOOTH_PAGE_SIZE);
    boothBody.innerHTML = pageRows.map(function (b) {
      return "<tr><td>" + b.part + "</td><td>" + b.name + "</td><td>" + t("notPublishedPerBooth") + "</td><td>" + t("notPublishedPerBooth") + "</td></tr>";
    }).join("");
    var diff = boothList.length - (boothAc ? boothAc.pollingStations : boothList.length);
    boothMeta.textContent = rows.length === 0
      ? t("boothMetaNone", { acNo: boothAc.acNo, name: boothAc.name })
      : t("boothMetaShowing", {
          a: start + 1, b: start + pageRows.length, total: rows.length,
          matching: rows.length !== boothList.length ? t("matchingWord") : "",
          acNo: boothAc.acNo, name: boothAc.name, perPage: BOOTH_PAGE_SIZE,
          stations: fmt(boothAc.pollingStations),
          diff: (diff >= 0 ? "+" + diff : "−" + Math.abs(diff))
        });
    boothPageInfo.textContent = t("pageOf", { x: boothPage, y: totalPages });
    boothPagePrev.disabled = boothPage <= 1;
    boothPageNext.disabled = boothPage >= totalPages;
  }

  var boothSearchTimer = null;
  boothSearch.addEventListener("input", function () {
    boothPage = 1; renderBoothTable();
    if (boothSearchTimer) window.clearTimeout(boothSearchTimer);
    var term = boothSearch.value.trim();
    if (term.length < 2 || !boothAc || !current) return;
    boothSearchTimer = window.setTimeout(function () {
      track("booth_search", {
        state_code: current.code, state_name: current.name,
        constituency_name: boothAc.name, ac_no: boothAc.acNo, search_term: term
      });
    }, 800);
  });
  boothSort.addEventListener("change", function () { boothPage = 1; renderBoothTable(); });
  boothPagePrev.addEventListener("click", function () { if (boothPage > 1) { boothPage--; renderBoothTable(); } });
  boothPageNext.addEventListener("click", function () {
    if (boothPage * BOOTH_PAGE_SIZE < boothList.length) { boothPage++; renderBoothTable(); }
  });

  acBody.addEventListener("click", function (ev) {
    var tr = ev.target.closest ? ev.target.closest("tr.ac-row") : null;
    if (!tr || !current) return;
    var ac = current.constituencies.find(function (x) { return x.acNo === Number(tr.getAttribute("data-acno")); });
    if (ac) { acSelect.value = String(ac.acNo); renderAcDetail(ac); }
  });
  acSelect.addEventListener("change", function () {
    if (!current) return;
    if (!acSelect.value) {
      selectedAcNo = null;
      acDetailHeading.textContent = t("acDetailHeading");
      acDetailPrompt.hidden = false;
      acDetailContent.hidden = true;
      if (boothPanelEl) boothPanelEl.hidden = true;
      renderAcs(searchEl.value);
      return;
    }
    var ac = current.constituencies.find(function (x) { return x.acNo === Number(acSelect.value); });
    if (ac) renderAcDetail(ac);
  });

  acPagePrev.addEventListener("click", function () {
    if (acPage > 1) { acPage--; renderAcs(searchEl.value); }
  });
  acPageNext.addEventListener("click", function () {
    var totalPages = Math.max(1, Math.ceil(acFiltered.length / PAGE_SIZE));
    if (acPage < totalPages) { acPage++; renderAcs(searchEl.value); }
  });

  select.addEventListener("change", function () { renderState(false); });
  var acSearchTimer = null;
  searchEl.addEventListener("input", function () {
    if (current && current.constituencies) { acPage = 1; renderAcs(searchEl.value); }
    if (acSearchTimer) window.clearTimeout(acSearchTimer);
    var term = searchEl.value.trim();
    if (term.length < 2 || !current) return;
    acSearchTimer = window.setTimeout(function () {
      track("constituency_search", {
        state_code: current.code, state_name: current.name, election_year: current.year,
        search_term: term, result_count: acFiltered.length
      });
    }, 800);
  });
  renderState(false);

  /* State-aware SIR 2025-26 panel (data: getsirdata records, retrieved 28 December 2026) */
  var sirSelect = document.getElementById("sirSelect");
  var sirPlaceholder = document.createElement("option");
  sirPlaceholder.value = "";
  sirPlaceholder.textContent = t("selectStateUt");
  sirSelect.appendChild(sirPlaceholder);
  Object.keys(D.sirByState).forEach(function (code) {
    var r = D.sirByState[code];
    var opt = document.createElement("option");
    opt.value = code;
    opt.textContent = r.name;
    sirSelect.appendChild(opt);
  });
  /* Keep the SIR panel in step with the main state selector when it changes. */
  select.addEventListener("change", function () {
    if (D.sirByState[select.value]) { sirSelect.value = select.value; renderSir(); }
  });
  sirSelect.addEventListener("change", renderSir);

  var STATUS_KEYS = {
    final: "statusFinal",
    draft: "statusDraft",
    special: "statusSpecial",
    pending: "statusPending"
  };

  function renderSirRanking(highlightCode) {
    document.getElementById("rankBody").innerHTML = D.sirRanking.map(function (x, i) {
      return "<tr" + (highlightCode && x.code === highlightCode ? ' class="selected-row"' : "") + "><td>" + (i + 1) + "</td><td>" + x.name +
        (x.approximate ? " ≈" : "") + '</td><td class="num">' + fmt(x.fall) + '</td><td class="num">−' + x.fallPercent + "%</td></tr>";
    }).join("");
    var la = D.sirLargestAbsoluteFall;
    document.getElementById("rankMeta").textContent =
      t("rankMetaTpl", {
        name1: D.sirRanking[0].name, pct1: D.sirRanking[0].fallPercent,
        name2: la.name, fall2: fmt(la.fall), pct2: la.fallPercent
      });
  }

  function renderSir() {
    var r = D.sirByState[sirSelect.value];
    if (!r) {
      /* Placeholder state: no state chosen yet — prompt, no pre-selection. */
      document.getElementById("sirHeading").textContent = t("sirHeadingDefault");
      document.getElementById("sirStatus").textContent = "";
      document.getElementById("sirPhase").textContent = "";
      document.getElementById("sirGrid").innerHTML =
        '<p class="panel-sub">' + t("sirPlaceholderGrid") + "</p>";
      document.getElementById("sirNote").textContent = "";
      document.getElementById("tgSirDetail").hidden = true;
      renderSirRanking(null);
      document.getElementById("rankNote").textContent = "";
      document.getElementById("sirSource").innerHTML = "";
      return;
    }
    track("sir_state_selected", { state_code: r.code, state_name: r.name, sir_status: r.status });
    document.getElementById("sirHeading").textContent = t("sirHeadingTpl", { name: r.name });
    document.getElementById("sirStatus").textContent = STATUS_KEYS[r.status] ? t(STATUS_KEYS[r.status]) : r.status;
    document.getElementById("sirPhase").textContent = r.phase ? "(" + r.phase + ")" : "";
    var approx = r.approximate ? "≈ " : "";
    var cards = "";
    if (r.preSirElectors != null) cards += statCard(approx + fmt(r.preSirElectors), t("sirPreElectors") + (r.preSirDate ? " (" + r.preSirDate + ")" : ""));
    if (r.draftElectors != null) cards += statCard(approx + fmt(r.draftElectors), t("sirDraftElectors") + (r.draftDate ? " (" + r.draftDate + ")" : ""));
    if (r.finalElectors != null) cards += statCard(approx + fmt(r.finalElectors), t("sirFinalElectors") + (r.finalDate ? " (" + r.finalDate + ")" : ""));
    /* Net fall: pre-SIR -> final for final rolls; pre-SIR -> draft at draft stage. */
    var fallTarget = r.status === "draft" ? r.draftElectors : r.finalElectors;
    if (r.preSirElectors != null && fallTarget != null) {
      var fall = r.preSirElectors - fallTarget;
      var pct = r.reportedFallPercent != null ? r.reportedFallPercent : Math.round(fall / r.preSirElectors * 10000) / 100;
      cards += statCard("−" + approx + fmt(fall) + " (−" + pct + "%)",
        r.status === "draft" ? t("sirFallDraft") : t("sirFallFinal"));
    }
    if (r.femaleElectors != null) cards += statCard(fmt(r.femaleElectors), t("sirWomen"));
    if (r.maleElectors != null) cards += statCard(fmt(r.maleElectors), t("sirMen"));
    if (r.otherElectors != null) cards += statCard(fmt(r.otherElectors), t("sirOtherGender"));
    if (r.pollingStations != null) cards += statCard(fmt(r.pollingStations), t("sirStationsSIR"));
    if (!cards) cards = '<p class="panel-sub">' + t("sirNone", { name: r.name }) + "</p>";
    document.getElementById("sirGrid").innerHTML = cards;
    var note = "";
    if (r.approximate) note += t("sirNoteApprox");
    if (r.code === "U03") note += t("sirNoteLowConf");
    if (r.note) note += r.note;
    document.getElementById("sirNote").textContent = note;
    document.getElementById("tgSirDetail").hidden = r.code !== "S29";
    /* Falls ranking, selected state highlighted */
    renderSirRanking(r.code);
    document.getElementById("rankNote").textContent = t("rankNote");
    document.getElementById("sirSource").innerHTML = t("sirSourcesPrefix", { name: r.name }) + r.sources.map(function (src) {
      return '<a href="' + src.url + '" rel="noopener">' + src.name + "</a> — " + src.scope;
    }).join("; ") + t("sirSourcesSuffix", { date: D.sirRetrievedDate });
  }
  sirSelect.value = "";
  renderSir();

  /* Telangana SIR 2026 detail (ASDD / Greater Hyderabad) — shown when Telangana is selected */
  var sir = D.telanganaSir2026;

  function renderTgStatic() {
    var a = sir.asdd;
    var asddRows = [
      [t("asddShifted"), a.shifted], [t("asddAbsent"), a.absent], [t("asddDead"), a.dead],
      [t("asddDuplicate"), a.duplicate], [t("asddOthers"), a.others], [t("asddTotal"), a.total],
      [t("asddRestored"), a.restored]
    ];
    document.getElementById("asddBody").innerHTML = asddRows.map(function (r) {
      return "<tr><td>" + r[0] + '</td><td class="num">' + fmt(r[1]) + "</td></tr>";
    }).join("");

    var gh = sir.greaterHyderabad;
    var ghRows = gh.districts.map(function (d) {
      return "<tr><td>" + d.name + '</td><td class="num">' + fmt(d.preSirElectors) + '</td><td class="num">' +
        fmt(d.finalElectors) + '</td><td class="num">−' + fmt(d.fall) + '</td><td class="num">−' + d.fallPercent + "%</td></tr>";
    });
    ghRows.push("<tr><td><strong>" + t("ghTotalRow") + '</strong></td><td class="num"><strong>' + fmt(gh.preSirElectors) +
      '</strong></td><td class="num"><strong>' + fmt(gh.finalElectors) + '</strong></td><td class="num"><strong>−' + fmt(gh.fall) +
      '</strong></td><td class="num"><strong>−' + gh.fallPercent + "%</strong></td></tr>");
    var otherPre = sir.preSirElectors - gh.preSirElectors;
    var otherFinal = sir.generalElectors - gh.finalElectors;
    var otherFall = otherPre - otherFinal;
    ghRows.push("<tr><td>" + t("ghOtherDistricts") + '</td><td class="num">' + fmt(otherPre) +
      '</td><td class="num">' + fmt(otherFinal) +
      '</td><td class="num">−' + fmt(otherFall) + '</td><td class="num">−' +
      (otherFall / otherPre * 100).toFixed(2) + "%</td></tr>");
    document.getElementById("ghBody").innerHTML = ghRows.join("");

    document.getElementById("topAsddBody").innerHTML = gh.topAsddConstituencies.map(function (c) {
      return "<tr><td>" + c.name + "</td><td>" + c.district + '</td><td class="num">' + fmt(c.asdd) + "</td></tr>";
    }).join("");

    document.getElementById("tgSirSource").textContent =
      t("tgSirSourceTpl", {
        pub: sir.publicationDate, draft: sir.draftDate, pre: sir.preSirDate,
        district: gh.smallestFallDistrict.name, pct: gh.smallestFallDistrict.fallPercent,
        add: fmt(sir.claims.additions), del: fmt(sir.claims.deletions), cor: fmt(sir.claims.corrections)
      });
  }
  renderTgStatic();

  /* UTs without assemblies (names are official record names — not translated) */
  document.getElementById("noAssemblyList").innerHTML = D.noAssembly.map(function (u) {
    return "<li>" + u.name + "</li>";
  }).join("");

  /* Telangana source list (source names/publishers/scopes are dataset
     content in English — not translated) */
  document.getElementById("sourceList").innerHTML = sir.sources.map(function (src) {
    return '<li><a href="' + src.url + '" rel="noopener">' + src.name + "</a> — " + src.publisher + ", " + src.publicationDate + ". " + src.scope + "</li>";
  }).join("");

  /* Language switch: i18n.js has already applied the static (data-i18n)
     texts; re-render every dynamic section in the new language while
     preserving the visitor's current selections. */
  window.addEventListener("iei:langchange", function () {
    renderTotals();
    statePlaceholder.textContent = t("selectState");
    sirPlaceholder.textContent = t("selectStateUt");
    if (current) {
      renderState(true);
    } else {
      clearState();
    }
    renderSir();
    renderTgStatic();
  });
})();
