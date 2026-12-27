(function () {
  "use strict";

  const root = document.documentElement;
  const ownerName = document.body.dataset.owner || "Rajat";
  const dailyData = window.WEEKFLOW_DAILY || [];

  // ---------- Restore scroll position after task status / delete POST ----------
  const SCROLL_KEY = "weekflow_scroll_y";
  try {
    const savedY = sessionStorage.getItem(SCROLL_KEY);
    if (savedY !== null) {
      sessionStorage.removeItem(SCROLL_KEY);
      window.scrollTo({ top: parseInt(savedY, 10) || 0, behavior: "instant" });
    }
  } catch (_) {}

  function saveScroll() {
    try {
      sessionStorage.setItem(SCROLL_KEY, String(window.scrollY));
    } catch (_) {}
  }

  document.querySelectorAll("form[data-preserve-scroll]").forEach((form) => {
    form.addEventListener("submit", saveScroll);
  });

  document.querySelectorAll("select[data-auto-submit]").forEach((select) => {
    select.addEventListener("change", () => {
      saveScroll();
      if (select.form) select.form.submit();
    });
  });

  // ---------- Time-aware greeting in user's local timezone ----------
  const greetingEl = document.getElementById("greetingHeading");
  if (greetingEl) {
    const hour = new Date().getHours();
    const prefix = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
    greetingEl.textContent = `${prefix}, ${ownerName}`;
  }

  // ---------- Chart.js theme-aware bar chart + offline fallback ----------
  let weeklyChart = null;

  function cssVar(name) {
    return getComputedStyle(root).getPropertyValue(name).trim();
  }

  function renderFallbackChart() {
    const wrap = document.getElementById("chartWrap");
    if (!wrap) return;
    const maxVal = Math.max(1, ...dailyData.map((d) => d.total));
    const cols = dailyData
      .map((d) => {
        const totalH = d.total ? Math.max(10, Math.round((d.total / maxVal) * 84)) : 4;
        const doneH = d.completed ? Math.max(10, Math.round((d.completed / maxVal) * 84)) : 4;
        const todayClass = d.is_today ? " is-today" : "";
        const label = d.is_today ? `${d.label} •` : d.label;
        return `
          <div class="fb-col${todayClass}" title="${d.full_label}: ${d.completed} of ${d.total} completed">
            <div class="fb-bars">
              <div class="fb-bar-wrap">
                ${d.completed ? `<span class="fb-val tabular">${d.completed}</span>` : ""}
                <div class="fb-bar done" style="height:${doneH}%;opacity:${d.completed ? 1 : 0.22}"></div>
              </div>
              <div class="fb-bar-wrap">
                ${d.total ? `<span class="fb-val tabular">${d.total}</span>` : ""}
                <div class="fb-bar total" style="height:${totalH}%;opacity:${d.total ? 1 : 0.35}"></div>
              </div>
            </div>
            <span class="fb-label">${label}</span>
          </div>`;
      })
      .join("");
    wrap.innerHTML = `<div class="chart-fallback">${cols}</div>`;
  }

  function buildChart() {
    const canvas = document.getElementById("weeklyChart");
    if (!canvas) return;
    if (typeof window.Chart === "undefined") {
      renderFallbackChart();
      return;
    }

    const doneColor = cssVar("--chart-done") || "#4f46e5";
    const totalColor = cssVar("--chart-total") || "#e2e8f4";
    const gridColor = cssVar("--chart-grid") || "#edf1f7";
    const tickColor = cssVar("--chart-tick") || "#64748b";
    const isDark = root.getAttribute("data-theme") === "dark";

    if (weeklyChart) {
      weeklyChart.destroy();
    }

    weeklyChart = new window.Chart(canvas, {
      type: "bar",
      data: {
        labels: dailyData.map((d) => (d.is_today ? `${d.label} •` : d.label)),
        datasets: [
          {
            label: "Completed",
            data: dailyData.map((d) => d.completed),
            backgroundColor: doneColor,
            hoverBackgroundColor: isDark ? "#a5b4fc" : "#4338ca",
            borderRadius: 7,
            borderSkipped: false,
            barPercentage: 0.62,
            categoryPercentage: 0.66,
          },
          {
            label: "Total tasks",
            data: dailyData.map((d) => d.total),
            backgroundColor: totalColor,
            hoverBackgroundColor: isDark ? "#334155" : "#cfd8e8",
            borderRadius: 7,
            borderSkipped: false,
            barPercentage: 0.62,
            categoryPercentage: 0.66,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        animation: { duration: 550 },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: isDark ? "#0f172a" : "#1e293b",
            titleColor: "#f8fafc",
            bodyColor: "#e2e8f0",
            padding: 11,
            cornerRadius: 10,
            displayColors: true,
            boxPadding: 5,
            callbacks: {
              title: (items) => {
                const idx = items[0] ? items[0].dataIndex : 0;
                const d = dailyData[idx];
                return d ? d.full_label : "";
              },
              afterBody: (items) => {
                const idx = items[0] ? items[0].dataIndex : 0;
                const d = dailyData[idx];
                if (!d || d.total === 0) return "";
                return `Completion: ${Math.round((d.completed / d.total) * 100)}%`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: (ctx) => {
                const d = dailyData[ctx.index];
                return d && d.is_today ? doneColor : tickColor;
              },
              font: (ctx) => {
                const d = dailyData[ctx.index];
                return { size: 12, weight: d && d.is_today ? "700" : "500" };
              },
            },
          },
          y: {
            beginAtZero: true,
            border: { display: false },
            suggestedMax: 3,
            ticks: { precision: 0, color: tickColor, font: { size: 11.5 } },
            grid: { color: gridColor },
          },
        },
      },
    });
  }

  buildChart();

  // ---------- Theme Toggle ----------
  function setTheme(theme) {
    root.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("weekflow_theme", theme);
    } catch (_) {}
    buildChart();
  }

  document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const current = root.getAttribute("data-theme") === "dark" ? "dark" : "light";
      setTheme(current === "dark" ? "light" : "dark");
    });
  });

  // ---------- Animate Progress Ring on Load ----------
  const ring = document.getElementById("progressRingFg");
  if (ring) {
    const target = ring.getAttribute("data-target-offset");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        ring.style.strokeDashoffset = target;
      });
    });
  }

  // ---------- Quick-add focus & per-day pre-selection ----------
  const taskInput = document.getElementById("taskTitleInput");
  const taskDateSelect = document.getElementById("taskDateSelect");
  const tasksSection = document.getElementById("tasks");

  function focusTaskForm(isoDate) {
    if (isoDate && taskDateSelect) {
      taskDateSelect.value = isoDate;
    }
    if (tasksSection) {
      tasksSection.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    window.setTimeout(() => {
      if (taskInput) taskInput.focus({ preventScroll: true });
    }, 220);
  }

  document.querySelectorAll("[data-focus-add]").forEach((btn) => {
    btn.addEventListener("click", () => focusTaskForm(btn.getAttribute("data-date")));
  });

  // ---------- Client-side Status, Day & Search Filtering ----------
  const filterButtons = document.querySelectorAll("[data-status-filter]");
  const searchInput = document.getElementById("taskSearchInput");
  const todayToggle = document.getElementById("todayOnlyToggle");
  const dayCards = document.querySelectorAll(".day-card");
  const emptyFilterState = document.getElementById("emptyFilterState");
  const resetFiltersBtn = document.getElementById("resetFiltersBtn");

  let activeStatus = "all";
  let onlyToday = false;
  let searchQuery = "";

  function applyFilters() {
    let visibleDays = 0;

    dayCards.forEach((card) => {
      const isToday = card.getAttribute("data-is-today") === "true";
      if (onlyToday && !isToday) {
        card.classList.add("is-hidden");
        return;
      }

      const rows = card.querySelectorAll(".task-row");
      const emptyDay = card.querySelector(".empty-day");
      let visibleRows = 0;

      rows.forEach((row) => {
        const status = row.getAttribute("data-status");
        const title = (row.getAttribute("data-title") || "").toLowerCase();
        const matchesStatus = activeStatus === "all" || status === activeStatus;
        const matchesSearch = !searchQuery || title.includes(searchQuery);

        if (matchesStatus && matchesSearch) {
          row.classList.remove("is-hidden");
          visibleRows += 1;
        } else {
          row.classList.add("is-hidden");
        }
      });

      const filteringActive = activeStatus !== "all" || searchQuery.length > 0;
      if (filteringActive && visibleRows === 0) {
        card.classList.add("is-hidden");
      } else {
        card.classList.remove("is-hidden");
        visibleDays += 1;
        if (emptyDay) {
          emptyDay.style.display = rows.length === 0 ? "flex" : "none";
        }
      }
    });

    if (emptyFilterState) {
      emptyFilterState.classList.toggle("visible", visibleDays === 0);
    }
  }

  filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeStatus = btn.getAttribute("data-status-filter") || "all";
      filterButtons.forEach((b) => b.classList.toggle("active", b === btn));
      applyFilters();
    });
  });

  if (searchInput) {
    searchInput.addEventListener("input", () => {
      searchQuery = searchInput.value.trim().toLowerCase();
      applyFilters();
    });
  }

  if (todayToggle) {
    todayToggle.addEventListener("click", () => {
      onlyToday = !onlyToday;
      todayToggle.classList.toggle("active", onlyToday);
      todayToggle.setAttribute("aria-pressed", String(onlyToday));
      applyFilters();
    });
  }

  if (resetFiltersBtn) {
    resetFiltersBtn.addEventListener("click", () => {
      activeStatus = "all";
      onlyToday = false;
      searchQuery = "";
      if (searchInput) searchInput.value = "";
      if (todayToggle) {
        todayToggle.classList.remove("active");
        todayToggle.setAttribute("aria-pressed", "false");
      }
      filterButtons.forEach((b) =>
        b.classList.toggle("active", b.getAttribute("data-status-filter") === "all")
      );
      applyFilters();
    });
  }

  // ---------- Toast Auto-dismiss ----------
  document.querySelectorAll(".toast").forEach((toast) => {
    const closeBtn = toast.querySelector(".toast-close");
    function dismiss() {
      toast.classList.add("is-hiding");
      window.setTimeout(() => toast.remove(), 240);
    }
    if (closeBtn) closeBtn.addEventListener("click", dismiss);
    window.setTimeout(dismiss, 4200);
  });

  // ---------- Custom Delete Confirmation Modal ----------
  const modal = document.getElementById("deleteModal");
  const modalTaskName = document.getElementById("deleteModalTaskName");
  const confirmDeleteBtn = document.getElementById("confirmDeleteBtn");
  const cancelDeleteBtn = document.getElementById("cancelDeleteBtn");
  let pendingDeleteForm = null;

  function openDeleteModal(form, title) {
    pendingDeleteForm = form;
    if (modalTaskName) modalTaskName.textContent = title || "this task";
    if (modal) modal.classList.add("open");
    if (confirmDeleteBtn) confirmDeleteBtn.focus();
  }

  function closeDeleteModal() {
    if (modal) modal.classList.remove("open");
    pendingDeleteForm = null;
  }

  document.querySelectorAll("[data-delete-trigger]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const form = btn.closest("form");
      const title = btn.getAttribute("data-task-title");
      openDeleteModal(form, title);
    });
  });

  if (confirmDeleteBtn) {
    confirmDeleteBtn.addEventListener("click", () => {
      if (pendingDeleteForm) {
        saveScroll();
        pendingDeleteForm.submit();
      }
    });
  }

  if (cancelDeleteBtn) {
    cancelDeleteBtn.addEventListener("click", closeDeleteModal);
  }

  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeDeleteModal();
    });
  }

  // ---------- Sidebar Active Nav Tracking ----------
  const navLinks = document.querySelectorAll(".side-nav .nav-link");
  navLinks.forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.forEach((l) => l.classList.remove("active"));
      link.classList.add("active");
    });
  });

  // ---------- Keyboard Shortcuts ----------
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeDeleteModal();
      if (document.activeElement === taskInput || document.activeElement === searchInput) {
        document.activeElement.blur();
      }
      return;
    }

    const tag = (e.target && e.target.tagName) || "";
    const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target.isContentEditable;
    if (!typing && (e.key === "n" || e.key === "N") && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      focusTaskForm();
    }
  });
})();
