(function () {
  "use strict";

  // Theme management
  function initThemeToggle() {
    var toggle = document.getElementById("theme-toggle");
    if (!toggle) return;

    var sunIcon = document.getElementById("theme-icon-sun");
    var moonIcon = document.getElementById("theme-icon-moon");

    function syncIcons() {
      var isDark = document.documentElement.classList.contains("dark");
      toggle.setAttribute("aria-pressed", isDark ? "true" : "false");
      if (sunIcon && moonIcon) {
        sunIcon.classList.toggle("hidden", !isDark);
        moonIcon.classList.toggle("hidden", isDark);
      }
    }

    syncIcons();

    toggle.addEventListener("click", function () {
      var isDark = document.documentElement.classList.toggle("dark");
      try {
        localStorage.setItem("toolvane-theme", isDark ? "dark" : "light");
      } catch (e) {
        // Ignore storage errors in restricted browsing contexts
      }
      syncIcons();
    });
  }

  // Copy-to-clipboard buttons (supports data-copy-target or data-copy-value)
  function fallbackCopy(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(area);
    return ok;
  }

  function showCopiedFeedback(btn) {
    var label = btn.querySelector("[data-copy-label]") || btn;
    var original = btn.getAttribute("data-original-label") || label.textContent;
    btn.setAttribute("data-original-label", original);
    label.textContent = "Copied!";
    btn.classList.add("ring-2", "ring-emerald-500");

    if (btn._copyTimer) {
      clearTimeout(btn._copyTimer);
    }
    btn._copyTimer = setTimeout(function () {
      label.textContent = original;
      btn.classList.remove("ring-2", "ring-emerald-500");
    }, 2000);
  }

  function initCopyButtons() {
    var buttons = document.querySelectorAll("[data-copy-target], [data-copy-value]");
    if (!buttons.length) return;

    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var text = btn.getAttribute("data-copy-value");
        if (!text) {
          var targetId = btn.getAttribute("data-copy-target");
          var target = targetId ? document.getElementById(targetId) : null;
          text = target ? target.textContent : "";
        }
        text = (text || "").trim();
        if (!text) return;

        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText(text).then(
            function () {
              showCopiedFeedback(btn);
            },
            function () {
              if (fallbackCopy(text)) {
                showCopiedFeedback(btn);
              }
            }
          );
        } else if (fallbackCopy(text)) {
          showCopiedFeedback(btn);
        }
      });
    });
  }

  // Homepage instant search, multi-facet filtering & real-time sorting
  function initDirectoryFilter() {
    var grid = document.getElementById("tools-grid");
    if (!grid) return;

    var searchInput = document.getElementById("search-input");
    var clearBtn = document.getElementById("search-clear");
    var pricingFilter = document.getElementById("pricing-filter");
    var ossFilter = document.getElementById("oss-filter");
    var sortSelect = document.getElementById("sort-select");
    var categoryButtons = document.querySelectorAll("button[data-category]");
    var featuredSection = document.getElementById("featured-section");
    var resultsCount = document.getElementById("results-count");
    var emptyState = document.getElementById("empty-state");
    var resetBtn = document.getElementById("reset-filters");

    var cards = Array.prototype.slice.call(grid.querySelectorAll("[data-slug]"));
    var totalTools = cards.length;
    var indexBySlug = new Map();

    // Seed immediately from server-rendered card data attributes
    cards.forEach(function (card, idx) {
      var slug = card.getAttribute("data-slug") || "";
      indexBySlug.set(slug, {
        slug: slug,
        name: (card.getAttribute("data-name") || "").toLowerCase(),
        category: card.getAttribute("data-category") || "",
        pricing: card.getAttribute("data-pricing") || "",
        openSource: card.getAttribute("data-oss") === "true",
        featured: card.getAttribute("data-featured") === "1",
        submittedAt: card.getAttribute("data-submitted") || "",
        defaultOrder: idx,
        searchText: (card.getAttribute("data-search") || "").toLowerCase(),
      });
    });

    // Hydrate richer search index asynchronously when available
    if (typeof window.fetch === "function") {
      fetch("/search-index.json")
        .then(function (res) {
          if (!res.ok) throw new Error("Failed to load search index");
          return res.json();
        })
        .then(function (entries) {
          if (!Array.isArray(entries)) return;
          entries.forEach(function (entry) {
            if (!entry || !entry.slug) return;
            var existing = indexBySlug.get(entry.slug) || {};
            var tags = Array.isArray(entry.tags) ? entry.tags.join(" ") : "";
            var haystack = [
              entry.name || "",
              entry.tagline || "",
              entry.category || "",
              entry.domain || "",
              entry.pricing || "",
              tags,
            ]
              .join(" ")
              .toLowerCase();

            indexBySlug.set(entry.slug, {
              slug: entry.slug,
              name: (entry.name || existing.name || "").toLowerCase(),
              category: entry.category_slug || "",
              pricing: entry.pricing || "",
              openSource: Boolean(entry.open_source),
              featured: Boolean(entry.featured),
              submittedAt: existing.submittedAt || "",
              defaultOrder: typeof existing.defaultOrder === "number" ? existing.defaultOrder : 9999,
              searchText: haystack,
            });
          });
          applyFilters(false);
        })
        .catch(function () {
          // Graceful fallback to DOM data attributes already seeded above
        });
    }

    var state = {
      q: "",
      category: "all",
      pricing: "all",
      oss: false,
      sort: "newest",
    };

    // Restore initial state from URL query parameters
    try {
      var params = new URLSearchParams(window.location.search);
      if (params.has("q")) {
        state.q = (params.get("q") || "").trim();
        if (searchInput) searchInput.value = state.q;
      }
      if (params.has("category")) {
        var catParam = (params.get("category") || "").trim().toLowerCase();
        if (catParam) state.category = catParam;
      }
      if (params.has("pricing")) {
        var pricingParam = (params.get("pricing") || "").trim();
        if (pricingParam) {
          state.pricing = pricingParam;
          if (pricingFilter) pricingFilter.value = pricingParam;
        }
      }
      if (params.get("oss") === "1" || params.get("oss") === "true") {
        state.oss = true;
      }
      if (params.has("sort")) {
        var sortParam = (params.get("sort") || "").trim();
        if (sortParam === "featured" || sortParam === "newest" || sortParam === "name") {
          state.sort = sortParam;
          if (sortSelect) sortSelect.value = sortParam;
        }
      }
    } catch (e) {
      // Ignore malformed URLs
    }

    function syncCategoryButtons() {
      categoryButtons.forEach(function (btn) {
        var cat = btn.getAttribute("data-category") || "all";
        var active = cat === state.category;
        btn.setAttribute("aria-pressed", active ? "true" : "false");
        if (active) {
          btn.classList.add(
            "bg-indigo-600",
            "text-white",
            "border-indigo-600",
            "dark:bg-indigo-500",
            "dark:border-indigo-500"
          );
          btn.classList.remove(
            "bg-white",
            "text-slate-700",
            "border-slate-200",
            "hover:border-indigo-300",
            "dark:bg-slate-900",
            "dark:text-slate-300",
            "dark:border-slate-700"
          );
        } else {
          btn.classList.remove(
            "bg-indigo-600",
            "text-white",
            "border-indigo-600",
            "dark:bg-indigo-500",
            "dark:border-indigo-500"
          );
          btn.classList.add(
            "bg-white",
            "text-slate-700",
            "border-slate-200",
            "hover:border-indigo-300",
            "dark:bg-slate-900",
            "dark:text-slate-300",
            "dark:border-slate-700"
          );
        }
      });
    }

    function syncOssButton() {
      if (!ossFilter) return;
      ossFilter.setAttribute("aria-pressed", state.oss ? "true" : "false");
      if (state.oss) {
        ossFilter.classList.add(
          "bg-emerald-600",
          "text-white",
          "border-emerald-600",
          "dark:bg-emerald-500",
          "dark:border-emerald-500"
        );
        ossFilter.classList.remove(
          "bg-white",
          "text-slate-700",
          "border-slate-200",
          "dark:bg-slate-900",
          "dark:text-slate-300",
          "dark:border-slate-700"
        );
      } else {
        ossFilter.classList.remove(
          "bg-emerald-600",
          "text-white",
          "border-emerald-600",
          "dark:bg-emerald-500",
          "dark:border-emerald-500"
        );
        ossFilter.classList.add(
          "bg-white",
          "text-slate-700",
          "border-slate-200",
          "dark:bg-slate-900",
          "dark:text-slate-300",
          "dark:border-slate-700"
        );
      }
    }

    function sortCards() {
      var sorted = cards.slice().sort(function (a, b) {
        var metaA = indexBySlug.get(a.getAttribute("data-slug") || "") || {};
        var metaB = indexBySlug.get(b.getAttribute("data-slug") || "") || {};

        if (state.sort === "name") {
          return (metaA.name || "").localeCompare(metaB.name || "");
        }
        if (state.sort === "featured") {
          if (Boolean(metaA.featured) !== Boolean(metaB.featured)) {
            return metaB.featured ? 1 : -1;
          }
          if (metaA.submittedAt !== metaB.submittedAt) {
            return (metaB.submittedAt || "").localeCompare(metaA.submittedAt || "");
          }
          return (metaA.name || "").localeCompare(metaB.name || "");
        }
        // "newest": restore default server order (submitted desc, name asc)
        if (metaA.submittedAt !== metaB.submittedAt) {
          return (metaB.submittedAt || "").localeCompare(metaA.submittedAt || "");
        }
        return (metaA.defaultOrder || 0) - (metaB.defaultOrder || 0);
      });

      var frag = document.createDocumentFragment();
      sorted.forEach(function (card) {
        frag.appendChild(card);
      });
      grid.appendChild(frag);
    }

    function syncUrl() {
      if (!window.history || typeof window.history.replaceState !== "function") return;
      var params = new URLSearchParams();
      if (state.q) params.set("q", state.q);
      if (state.category && state.category !== "all") params.set("category", state.category);
      if (state.pricing && state.pricing !== "all") params.set("pricing", state.pricing);
      if (state.oss) params.set("oss", "1");
      if (state.sort && state.sort !== "newest") params.set("sort", state.sort);

      var query = params.toString();
      var nextUrl = window.location.pathname + (query ? "?" + query : "") + window.location.hash;
      window.history.replaceState(null, "", nextUrl);
    }

    function applyFilters(updateUrl) {
      sortCards();

      var tokens = state.q
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean);

      var visibleCount = 0;

      cards.forEach(function (card) {
        var slug = card.getAttribute("data-slug") || "";
        var meta = indexBySlug.get(slug);
        if (!meta) return;

        var matchesCategory = state.category === "all" || meta.category === state.category;
        var matchesPricing = state.pricing === "all" || meta.pricing === state.pricing;
        var matchesOss = !state.oss || meta.openSource;
        var matchesQuery = true;

        if (tokens.length > 0) {
          for (var i = 0; i < tokens.length; i++) {
            if (meta.searchText.indexOf(tokens[i]) === -1) {
              matchesQuery = false;
              break;
            }
          }
        }

        var visible = matchesCategory && matchesPricing && matchesOss && matchesQuery;
        card.classList.toggle("hidden", !visible);
        if (visible) visibleCount++;
      });

      var hasActiveFilter =
        Boolean(state.q) || state.category !== "all" || state.pricing !== "all" || state.oss;

      if (featuredSection) {
        featuredSection.classList.toggle("hidden", hasActiveFilter);
      }

      if (clearBtn) {
        clearBtn.classList.toggle("hidden", !state.q);
      }

      if (emptyState) {
        emptyState.classList.toggle("hidden", visibleCount > 0);
      }

      if (resultsCount) {
        if (hasActiveFilter) {
          resultsCount.textContent =
            "Showing " + visibleCount + " of " + totalTools + (totalTools === 1 ? " tool" : " tools");
        } else {
          resultsCount.textContent =
            "Showing all " + totalTools + (totalTools === 1 ? " tool" : " tools");
        }
      }

      syncCategoryButtons();
      syncOssButton();

      if (updateUrl) {
        syncUrl();
      }
    }

    function resetAll() {
      state.q = "";
      state.category = "all";
      state.pricing = "all";
      state.oss = false;
      state.sort = "newest";
      if (searchInput) searchInput.value = "";
      if (pricingFilter) pricingFilter.value = "all";
      if (sortSelect) sortSelect.value = "newest";
      applyFilters(true);
    }

    if (searchInput) {
      searchInput.addEventListener("input", function () {
        state.q = searchInput.value.trim();
        applyFilters(true);
      });
    }

    if (pricingFilter) {
      pricingFilter.addEventListener("change", function () {
        state.pricing = pricingFilter.value || "all";
        applyFilters(true);
      });
    }

    if (sortSelect) {
      sortSelect.addEventListener("change", function () {
        state.sort = sortSelect.value || "featured";
        applyFilters(true);
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener("click", function () {
        state.q = "";
        if (searchInput) {
          searchInput.value = "";
          searchInput.focus();
        }
        applyFilters(true);
      });
    }

    if (ossFilter) {
      ossFilter.addEventListener("click", function () {
        state.oss = !state.oss;
        applyFilters(true);
      });
    }

    categoryButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.category = btn.getAttribute("data-category") || "all";
        applyFilters(true);
      });
    });

    if (resetBtn) {
      resetBtn.addEventListener("click", resetAll);
    }

    document.addEventListener("keydown", function (event) {
      if (!searchInput) return;
      var tag = event.target && event.target.tagName ? event.target.tagName.toLowerCase() : "";
      var isEditable =
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        (event.target && event.target.isContentEditable);

      if (event.key === "/" && !isEditable && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        searchInput.focus();
      } else if (event.key === "Escape" && document.activeElement === searchInput) {
        if (state.q) {
          state.q = "";
          searchInput.value = "";
          applyFilters(true);
        } else {
          searchInput.blur();
        }
      }
    });

    applyFilters(false);
  }

  // Category page instant search filter
  function initCategoryPageFilter() {
    var input = document.getElementById("category-search-input");
    var grid = document.getElementById("category-tools-grid");
    if (!input || !grid) return;

    var cards = Array.prototype.slice.call(grid.querySelectorAll("[data-search]"));
    var emptyState = document.getElementById("category-empty-state");
    var countEl = document.getElementById("category-results-count");
    var total = cards.length;

    input.addEventListener("input", function () {
      var tokens = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      var visible = 0;

      cards.forEach(function (card) {
        var haystack = (card.getAttribute("data-search") || "").toLowerCase();
        var match = true;
        for (var i = 0; i < tokens.length; i++) {
          if (haystack.indexOf(tokens[i]) === -1) {
            match = false;
            break;
          }
        }
        card.classList.toggle("hidden", !match);
        if (match) visible++;
      });

      if (emptyState) {
        emptyState.classList.toggle("hidden", visible > 0);
      }
      if (countEl) {
        countEl.textContent =
          "Showing " + visible + " of " + total + (total === 1 ? " tool" : " tools");
      }
    });
  }

  // Mobile navigation drawer
  function initMobileMenu() {
    var toggle = document.getElementById("mobile-menu-toggle");
    var menu = document.getElementById("mobile-menu");
    if (!toggle || !menu) return;

    var openIcon = document.getElementById("mobile-icon-open");
    var closeIcon = document.getElementById("mobile-icon-close");

    function setOpen(isOpen) {
      menu.classList.toggle("hidden", !isOpen);
      toggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
      toggle.setAttribute("aria-label", isOpen ? "Close navigation menu" : "Open navigation menu");
      if (openIcon && closeIcon) {
        openIcon.classList.toggle("hidden", isOpen);
        closeIcon.classList.toggle("hidden", !isOpen);
      }
    }

    toggle.addEventListener("click", function (event) {
      event.stopPropagation();
      var isOpen = menu.classList.contains("hidden");
      setOpen(isOpen);
    });

    menu.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        setOpen(false);
      });
    });

    document.addEventListener("click", function (event) {
      if (!menu.classList.contains("hidden") && !menu.contains(event.target) && !toggle.contains(event.target)) {
        setOpen(false);
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !menu.classList.contains("hidden")) {
        setOpen(false);
        toggle.focus();
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth >= 768 && !menu.classList.contains("hidden")) {
        setOpen(false);
      }
    });
  }

  var booted = false;
  function boot() {
    if (booted) return;
    booted = true;
    initThemeToggle();
    initMobileMenu();
    initCopyButtons();
    initDirectoryFilter();
    initCategoryPageFilter();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
