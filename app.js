/* Cloud Phone Weather widget
 * Keys: D-pad + Enter, LSK = Escape (Options), RSK = "back" event (Back/Exit),
 * digits 1-9 jump to saved city. Data: Open-Meteo (no API key).
 */
(function () {
  "use strict";

  var STORE_KEY = "cpw.v1";
  var STALE_MS = 15 * 60 * 1000;

  var $main = document.getElementById("main");
  var $title = document.getElementById("title");
  var $pager = document.getElementById("pager");
  var $lsk = document.getElementById("lsk");
  var $csk = document.getElementById("csk");
  var $rsk = document.getElementById("rsk");

  // ---------- persistent state ----------
  var store = load();
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(STORE_KEY));
      if (s && Array.isArray(s.cities)) return s;
    } catch (e) {}
    return { cities: [], idx: 0, unit: "c", cache: {} };
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) {}
  }

  // ---------- view state ----------
  var view = "home";      // home | menu | search | units | confirm
  var focus = 0;          // focused list index for list views
  var items = [];         // current list items (menu/search results)
  var searchSeq = 0;
  var loading = false;

  // ---------- weather codes ----------
  function wx(code, isDay) {
    var sun = isDay === 0 ? "\u263E" : "\u2600"; // moon / sun
    if (code === 0) return [sun, isDay === 0 ? "Clear" : "Sunny"];
    if (code <= 2) return [sun, "Partly cloudy"];
    if (code === 3) return ["\u2601", "Overcast"];
    if (code === 45 || code === 48) return ["\u2261", "Fog"];
    if (code >= 51 && code <= 57) return ["\u2602", "Drizzle"];
    if (code >= 61 && code <= 67) return ["\u2602", code >= 65 ? "Heavy rain" : "Rain"];
    if (code >= 71 && code <= 77) return ["\u2744", "Snow"];
    if (code >= 80 && code <= 82) return ["\u2602", "Showers"];
    if (code === 85 || code === 86) return ["\u2744", "Snow showers"];
    if (code >= 95) return ["\u26A1", "Thunderstorm"];
    return ["?", "Unknown"];
  }

  // ---------- helpers ----------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function r(n) { return Math.round(n); }
  function deg() { return store.unit === "f" ? "\u00B0F" : "\u00B0C"; }
  function softkeys(l, c, rr) { $lsk.textContent = l || ""; $csk.textContent = c || ""; $rsk.textContent = rr || ""; }
  function cityKey(c) { return c.lat.toFixed(3) + "," + c.lon.toFixed(3) + "," + store.unit; }
  function hhmm(iso) { return iso.slice(11, 16); }
  var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function dayName(iso, i) {
    if (i === 0) return "Today";
    var p = iso.split("-");
    return DAYS[new Date(+p[0], +p[1] - 1, +p[2]).getDay()];
  }

  function getJSON(url) {
    return fetch(url).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    });
  }

  // ---------- data ----------
  function fetchForecast(city) {
    var u = "https://api.open-meteo.com/v1/forecast" +
      "?latitude=" + city.lat + "&longitude=" + city.lon +
      "&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day" +
      "&hourly=temperature_2m,weather_code,precipitation_probability,is_day" +
      "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset" +
      "&timezone=auto&forecast_days=7&forecast_hours=24" +
      (store.unit === "f" ? "&temperature_unit=fahrenheit&wind_speed_unit=mph" : "");
    return getJSON(u);
  }

  function refresh(force) {
    var city = store.cities[store.idx];
    if (!city) return;
    var key = cityKey(city);
    var cached = store.cache[key];
    if (!force && cached && Date.now() - cached.t < STALE_MS) return;
    loading = true;
    if (view === "home") renderHome();
    fetchForecast(city).then(function (data) {
      store.cache = {}; // keep storage tiny: only the city we're looking at
      store.cache[key] = { t: Date.now(), d: data };
      save();
    }).catch(function () {
      if (!cached) store.lastError = "Could not load weather. Check connection and press Options \u203A Refresh.";
    }).then(function () {
      loading = false;
      if (view === "home") renderHome();
    });
  }

  // ---------- views ----------
  function renderHome() {
    view = "home";
    var city = store.cities[store.idx];
    if (!city) {
      $title.textContent = "Weather";
      $pager.textContent = "";
      $main.innerHTML = '<div class="msg"><b>No city yet</b>Press OK to search for your city.</div>';
      softkeys("Options", "Add", "Exit");
      return;
    }
    $title.textContent = city.name;
    $pager.textContent = store.cities.length > 1 ? (store.idx + 1) + "/" + store.cities.length : "";
    softkeys("Options", store.cities.length > 1 ? "\u25C0 \u25B6" : "", "Exit");

    var cached = store.cache[cityKey(city)];
    if (!cached) {
      $main.innerHTML = '<div class="msg">' + (loading ? "Loading\u2026" : esc(store.lastError || "No data")) + "</div>";
      return;
    }
    var d = cached.d, c = d.current, dl = d.daily, h = d.hourly;
    var w = wx(c.weather_code, c.is_day);
    var html = "";
    html += '<div class="now">' +
      '<div class="icon">' + w[0] + "</div>" +
      '<div class="temp">' + r(c.temperature_2m) + "\u00B0</div>" +
      '<div class="cond">' + w[1] + "</div>" +
      '<div class="hilo">H ' + r(dl.temperature_2m_max[0]) + "\u00B0  L " + r(dl.temperature_2m_min[0]) + "\u00B0</div>" +
      "</div>";
    html += '<div class="stats">' +
      "<div><span>Feels</span> <b>" + r(c.apparent_temperature) + "\u00B0</b></div>" +
      "<div><span>Hum</span> <b>" + r(c.relative_humidity_2m) + "%</b></div>" +
      "<div><span>Wind</span> <b>" + r(c.wind_speed_10m) + "</b> " + (store.unit === "f" ? "mph" : "km/h") + "</div>" +
      "<div><span>Rain</span> <b>" + (dl.precipitation_probability_max[0] == null ? "-" : dl.precipitation_probability_max[0]) + "%</b></div>" +
      "<div><span>Rise</span> <b>" + hhmm(dl.sunrise[0]) + "</b></div>" +
      "<div><span>Set</span> <b>" + hhmm(dl.sunset[0]) + "</b></div>" +
      "</div>";

    html += "<h2>Next hours</h2>";
    for (var i = 0; i < Math.min(12, h.time.length); i += 2) {
      var hw = wx(h.weather_code[i], h.is_day[i]);
      html += '<div class="row"><span class="d">' + (i === 0 ? "Now" : hhmm(h.time[i])) + "</span>" +
        '<span class="i">' + hw[0] + "</span>" +
        '<span class="p">' + (h.precipitation_probability[i] == null ? "" : h.precipitation_probability[i] + "%") + "</span>" +
        '<span class="t">' + r(h.temperature_2m[i]) + "\u00B0</span></div>";
    }

    html += "<h2>7 days</h2>";
    for (var j = 0; j < dl.time.length; j++) {
      var dw = wx(dl.weather_code[j], 1);
      html += '<div class="row"><span class="d">' + dayName(dl.time[j], j) + "</span>" +
        '<span class="i">' + dw[0] + "</span>" +
        '<span class="p">' + (dl.precipitation_probability_max[j] == null ? "" : dl.precipitation_probability_max[j] + "%") + "</span>" +
        '<span class="t">' + r(dl.temperature_2m_max[j]) + "\u00B0 <span>" + r(dl.temperature_2m_min[j]) + "\u00B0</span></span></div>";
    }

    var t = new Date(cached.t);
    html += '<div class="updated">' + (loading ? "Updating\u2026" : "Updated " + ("0" + t.getHours()).slice(-2) + ":" + ("0" + t.getMinutes()).slice(-2)) + " \u00B7 " + deg() + "</div>";

    var keepScroll = $main.scrollTop;
    $main.innerHTML = html;
    $main.scrollTop = keepScroll;
  }

  function renderList(titleText, lsk, csk, rsk, prefixHTML) {
    $title.textContent = titleText;
    $pager.textContent = "";
    softkeys(lsk, csk, rsk);
    var html = prefixHTML || "";
    html += '<ul class="list">';
    items.forEach(function (it, i) {
      html += '<li class="' + (i === focus ? "focus" : "") + '">' + esc(it.label) +
        (it.sub ? " <small>" + esc(it.sub) + "</small>" : "") + "</li>";
    });
    html += "</ul>";
    $main.innerHTML = html;
    var el = $main.querySelector("li.focus");
    if (el) el.scrollIntoView({ block: "nearest" });
  }

  function openMenu() {
    view = "menu";
    focus = 0;
    items = [{ label: "Add city", act: openSearch }];
    if (store.cities.length) {
      items.push({ label: "Refresh", act: function () { renderHome(); refresh(true); } });
      items.push({ label: "Remove " + store.cities[store.idx].name, act: removeCity });
    }
    items.push({ label: "Units: " + (store.unit === "c" ? "\u00B0C" : "\u00B0F"), sub: "switch", act: toggleUnits });
    if (store.cities.length > 1) {
      store.cities.forEach(function (c, i) {
        items.push({ label: (i + 1) + ". " + c.name, sub: c.region, act: function () { goCity(i); } });
      });
    }
    renderMenu();
  }
  function renderMenu() { renderList("Options", "", "Select", "Back"); }

  // ---- search ----
  // Cloud Phone opens a native text editor whenever the <input> has focus,
  // so we never re-focus it automatically. Search runs when the editor
  // commits text (change/input events), then focus jumps to the results.
  var searchText = "";
  var lastQuery = "";
  var inSearchInput = true;
  var searchTimer = 0;
  function $q() { return document.getElementById("q"); }
  function openSearch() {
    view = "search";
    items = [];
    focus = -1;
    inSearchInput = true;
    searchText = "";
    lastQuery = "";
    $title.textContent = "Add city";
    $pager.textContent = "";
    $main.innerHTML = '<input type="text" id="q" autocomplete="off" placeholder="City name" class="focus">' +
      '<div class="msg" id="status">Type a city name</div><ul class="list" id="results"></ul>';
    var q = $q();
    q.addEventListener("input", function () {
      searchText = q.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(doSearch, 1000);
    });
    q.addEventListener("change", function () { searchText = q.value; doSearch(); });
    searchSoftkeys();
    q.focus();
  }
  function searchSoftkeys() { softkeys("", inSearchInput ? "Type" : "Add", "Back"); }
  function setStatus(t) {
    var el = document.getElementById("status");
    if (el) { el.textContent = t; el.style.display = t ? "" : "none"; }
  }
  function renderResults() {
    var ul = document.getElementById("results");
    if (!ul) return;
    ul.innerHTML = items.map(function (it, i) {
      return '<li class="' + (i === focus && !inSearchInput ? "focus" : "") + '">' + esc(it.label) +
        (it.sub ? " <small>" + esc(it.sub) + "</small>" : "") + "</li>";
    }).join("");
    var q = $q();
    if (q) q.className = inSearchInput ? "focus" : "";
    searchSoftkeys();
    var el = ul.querySelector("li.focus");
    if (el) el.scrollIntoView({ block: "nearest" }); else $main.scrollTop = 0;
  }
  function editInput() {
    inSearchInput = true;
    focus = -1;
    renderResults();
    var q = $q();
    if (q) q.focus();
  }
  function leaveInput() {
    inSearchInput = false;
    focus = 0;
    var q = $q();
    if (q && document.activeElement === q) q.blur();
    renderResults();
  }
  function doSearch() {
    clearTimeout(searchTimer);
    if (view !== "search") return;
    var q = searchText.trim();
    if (q.length < 2) { setStatus("Type at least 2 letters"); return; }
    if (q === lastQuery) return;
    lastQuery = q;
    var seq = ++searchSeq;
    setStatus("Searching\u2026");
    getJSON("https://geocoding-api.open-meteo.com/v1/search?count=8&language=en&format=json&name=" + encodeURIComponent(q))
      .then(function (res) {
        if (seq !== searchSeq || view !== "search") return;
        items = (res.results || []).map(function (g) {
          return {
            label: g.name,
            sub: [g.admin1, g.country_code].filter(Boolean).join(", "),
            city: { name: g.name, region: [g.admin1, g.country].filter(Boolean).join(", "), lat: g.latitude, lon: g.longitude }
          };
        });
        if (!items.length) {
          setStatus('No matches for "' + q + '". Press OK to edit.');
          var el = $q(); if (el && document.activeElement === el) el.blur();
          renderResults();
          return;
        }
        setStatus("");
        leaveInput();
      })
      .catch(function () {
        if (seq !== searchSeq) return;
        lastQuery = "";
        setStatus("Search failed. Press OK to retry.");
      });
  }
  function addCity(c) {
    var existing = -1;
    store.cities.forEach(function (x, i) {
      if (Math.abs(x.lat - c.lat) < 0.01 && Math.abs(x.lon - c.lon) < 0.01) existing = i;
    });
    if (existing === -1) {
      if (store.cities.length >= 9) store.cities.shift();
      store.cities.push(c);
      existing = store.cities.length - 1;
    }
    goCity(existing);
  }

  function goCity(i) {
    store.idx = i;
    store.lastError = "";
    save();
    $main.scrollTop = 0;
    renderHome();
    refresh(false);
  }
  function removeCity() {
    store.cities.splice(store.idx, 1);
    store.idx = Math.max(0, Math.min(store.idx, store.cities.length - 1));
    save();
    goCity(store.idx);
  }
  function toggleUnits() {
    store.unit = store.unit === "c" ? "f" : "c";
    save();
    goCity(store.idx);
  }

  // ---------- navigation ----------
  function back() {
    // returns true if handled (i.e. don't exit)
    if (view !== "home") { renderHome(); return true; }
    return false;
  }

  function moveFocus(delta) {
    if (!items.length) return;
    focus = Math.max(0, Math.min(items.length - 1, focus + delta));
    if (view === "menu") renderMenu(); else renderResults();
  }

  window.addEventListener("back", function (e) {
    if (back()) e.preventDefault();
  });

  document.addEventListener("keydown", function (e) {
    var k = e.key;
    var typing = !!document.activeElement && document.activeElement.tagName === "INPUT";

    // Desktop testing: Backspace on non-input acts as RSK
    if (k === "Backspace" && !typing) { e.preventDefault(); if (!back()) window.close(); return; }

    if (k === "Escape" || k === "SoftLeft") { // LSK
      e.preventDefault();
      if (view === "home") openMenu(); else renderHome();
      return;
    }

    if (view === "home") {
      if (k === "Enter") { if (!store.cities.length) openSearch(); return; }
      if (k === "ArrowDown") { $main.scrollTop += 40; e.preventDefault(); return; }
      if (k === "ArrowUp") { $main.scrollTop -= 40; e.preventDefault(); return; }
      if (store.cities.length > 1 && (k === "ArrowRight" || k === "ArrowLeft")) {
        var n = store.cities.length;
        goCity((store.idx + (k === "ArrowRight" ? 1 : n - 1)) % n);
        e.preventDefault();
        return;
      }
      if (/^[1-9]$/.test(k) && +k <= store.cities.length) { goCity(+k - 1); return; }
      return;
    }

    if (view === "menu") {
      if (k === "ArrowDown") { moveFocus(1); e.preventDefault(); }
      else if (k === "ArrowUp") { moveFocus(-1); e.preventDefault(); }
      else if (k === "Enter") { e.preventDefault(); items[focus].act(); }
      return;
    }

    if (view === "search") {
      if (inSearchInput) {
        if (k === "Enter") {
          var q = $q();
          if (items.length && searchText.trim() === lastQuery) { e.preventDefault(); leaveInput(); return; }
          if (searchText.trim().length >= 2 && searchText.trim() !== lastQuery) { e.preventDefault(); doSearch(); return; }
          if (q && document.activeElement !== q) { e.preventDefault(); q.focus(); } // open editor again
        } else if (k === "ArrowDown" && items.length) { e.preventDefault(); leaveInput(); }
        return;
      }
      if (k === "ArrowDown") { moveFocus(1); e.preventDefault(); }
      else if (k === "ArrowUp") {
        e.preventDefault();
        if (focus <= 0) editInput(); else moveFocus(-1);
      } else if (k === "Enter") { e.preventDefault(); if (items[focus]) addCity(items[focus].city); }
    }
  });

  // ---------- boot ----------
  renderHome();
  refresh(false);
  // Keep it fresh if the widget stays open
  setInterval(function () { if (view === "home") refresh(false); }, 5 * 60 * 1000);
})();
