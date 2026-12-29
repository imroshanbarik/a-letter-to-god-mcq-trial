/* ==========================================================================
   Roshan Barik — Reusable Chapter MCQ Exam Engine
   Works offline on GitHub Pages with zero build step.
   Sends student results to Google Sheets via Apps Script Web App.
   ========================================================================== */

(function () {
  "use strict";

  const CFG = window.EXAM_CONFIG;
  const RAW_QUESTIONS = Array.isArray(window.EXAM_QUESTIONS) ? window.EXAM_QUESTIONS : [];
  const LETTERS = ["A", "B", "C", "D"];
  const RING_CIRCUMFERENCE = 2 * Math.PI * 52; // 326.73

  // Application state
  const state = {
    student: { name: "", school: "", district: "" },
    questions: [], // Prepared copy (supports optional shuffling)
    answers: {}, // { [questionId]: selectedOptionIndex }
    flagged: {}, // { [questionId]: true }
    currentIndex: 0,
    startedAt: null,
    remainingSeconds: CFG.TIMER_MINUTES * 60,
    timerId: null,
    subscribeClicked: false,
    subscribeCountdownId: null,
    lastResultPayload: null,
    currentFilter: "all",
    toastTimerId: null
  };

  // DOM helper
  const $ = (id) => document.getElementById(id);

  // Safe HTML escaping to prevent injection in student names/schools
  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeStorageGet(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }

  function safeStorageRemove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore
    }
  }

  function showToast(msg) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(state.toastTimerId);
    state.toastTimerId = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function formatTimeMMSS(totalSeconds) {
    const secs = Math.max(0, Math.floor(totalSeconds));
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function formatDurationHuman(totalSeconds) {
    const secs = Math.max(1, Math.floor(totalSeconds));
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    if (m === 0) return `${s}s`;
    return `${m}m ${String(s).padStart(2, "0")}s`;
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function prepareQuestions() {
    let list = RAW_QUESTIONS.map((q) => {
      if (!CFG.SHUFFLE_OPTIONS) {
        return {
          id: q.id,
          question: q.question,
          options: q.options.slice(),
          answerIndex: q.answerIndex,
          explanation: q.explanation || ""
        };
      }
      const indexed = q.options.map((text, idx) => ({
        text,
        isCorrect: idx === q.answerIndex
      }));
      const shuffled = shuffleArray(indexed);
      return {
        id: q.id,
        question: q.question,
        options: shuffled.map((item) => item.text),
        answerIndex: shuffled.findIndex((item) => item.isCorrect),
        explanation: q.explanation || ""
      };
    });

    if (CFG.SHUFFLE_QUESTIONS) {
      list = shuffleArray(list);
    }
    return list;
  }

  function generateAttemptId() {
    const d = new Date();
    const datePart =
      String(d.getFullYear()).slice(-2) +
      String(d.getMonth() + 1).padStart(2, "0") +
      String(d.getDate()).padStart(2, "0");
    const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
    return `RB-${datePart}-${rand}`;
  }

  // BSE Odisha-inspired grading bands
  function computeGrade(pct) {
    if (pct >= 90) return { code: "A1", label: "Outstanding" };
    if (pct >= 80) return { code: "A2", label: "Excellent" };
    if (pct >= 70) return { code: "B1", label: "Very Good" };
    if (pct >= 60) return { code: "B2", label: "Good" };
    if (pct >= 50) return { code: "C", label: "Above Average" };
    if (pct >= 33) return { code: "D", label: "Passed" };
    return { code: "F", label: "Needs Practice" };
  }

  // ==========================================================================
  // Populate Config-driven Text & Links
  // ==========================================================================

  function hydrateBranding() {
    document.title = `${CFG.CHAPTER_TITLE} — Class 10 ${CFG.SUBJECT} MCQ Test | ${CFG.BRAND_NAME}`;
    $("header-brand-name").textContent = CFG.BRAND_NAME;
    $("header-chapter-sub").textContent = `Class 10 ${CFG.SUBJECT} · ${CFG.CHAPTER_TITLE}`;
    $("header-yt-link").href = CFG.CHANNEL_SUBSCRIBE_URL;

    $("hero-eyebrow").textContent = `${CFG.BOARD_LABEL} · ${CFG.CHAPTER_LABEL}`;
    $("hero-title").textContent = CFG.CHAPTER_TITLE;
    $("hero-subtitle").textContent = CFG.CHAPTER_SUBTITLE;
    $("meta-q-count").textContent = `${RAW_QUESTIONS.length} MCQs`;
    $("meta-timer").textContent = `${CFG.TIMER_MINUTES} Minutes`;

    $("sub-channel-handle").textContent = CFG.CHANNEL_HANDLE;
    $("sub-channel-name").textContent = CFG.BRAND_NAME;
    $("sub-channel-handle-2").textContent = `${CFG.CHANNEL_HANDLE} · Class 10 Odia & English`;
    $("btn-youtube-subscribe").href = CFG.CHANNEL_SUBSCRIBE_URL;

    $("exam-chapter-title").textContent = CFG.CHAPTER_TITLE;

    $("print-brand-line").textContent = `${CFG.BRAND_NAME} · ${CFG.BOARD_LABEL} ${CFG.SUBJECT} Scorecard`;
    $("res-chapter-eyebrow").textContent = `Class 10 ${CFG.SUBJECT} · ${CFG.CHAPTER_LABEL}`;
    $("res-chapter-title").textContent = CFG.CHAPTER_TITLE;

    $("res-video-title").textContent = CFG.YOUTUBE_VIDEO_TITLE;
    $("video-thumb-link").href = CFG.YOUTUBE_VIDEO_URL;
    $("btn-watch-video").href = CFG.YOUTUBE_VIDEO_URL;
    $("btn-result-subscribe").href = CFG.CHANNEL_SUBSCRIBE_URL;
    $("btn-result-subscribe").textContent = `Subscribe ${CFG.CHANNEL_HANDLE}`;
    $("video-thumb-img").src = `https://i.ytimg.com/vi/${encodeURIComponent(CFG.YOUTUBE_VIDEO_ID)}/hqdefault.jpg`;

    $("print-video-url").textContent = CFG.YOUTUBE_VIDEO_URL;
    $("print-channel-url").textContent = CFG.CHANNEL_URL;
    $("print-qr-img").src = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(CFG.YOUTUBE_VIDEO_URL)}`;

    $("footer-copy").textContent = `© ${new Date().getFullYear()} ${CFG.BRAND_NAME} · Free Class 10 Practice Tests`;
    $("footer-video-link").href = CFG.YOUTUBE_VIDEO_URL;
    $("footer-channel-link").href = CFG.CHANNEL_SUBSCRIBE_URL;

    // Populate all 30 Odisha districts
    const select = $("district-name");
    CFG.ODISHA_DISTRICTS.forEach((dist) => {
      const opt = document.createElement("option");
      opt.value = dist;
      opt.textContent = dist;
      select.appendChild(opt);
    });

    // Prefill saved student profile
    const savedProfile = safeStorageGet(CFG.STORAGE_KEY_STUDENT);
    if (savedProfile) {
      if (savedProfile.name) $("student-name").value = savedProfile.name;
      if (savedProfile.school) $("school-name").value = savedProfile.school;
      if (savedProfile.district) $("district-name").value = savedProfile.district;
    }

    // Check for unfinished draft attempt
    const draft = safeStorageGet(CFG.STORAGE_KEY_DRAFT);
    if (draft && draft.student && Array.isArray(draft.questions) && draft.questions.length === RAW_QUESTIONS.length) {
      $("resume-banner").classList.remove("hidden");
    }
  }

  // ==========================================================================
  // View Navigation
  // ==========================================================================

  function showView(name) {
    const map = {
      register: { el: $("view-register"), step: 1 },
      subscribe: { el: $("view-subscribe"), step: 2 },
      exam: { el: $("view-exam"), step: 3 },
      result: { el: $("view-result"), step: 4 }
    };

    Object.entries(map).forEach(([key, cfg]) => {
      cfg.el.classList.toggle("hidden", key !== name);
    });

    const activeStep = map[name].step;
    for (let i = 1; i <= 4; i++) {
      const pill = $(`step-${i}`);
      pill.classList.toggle("active", i === activeStep);
      pill.classList.toggle("done", i < activeStep);
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ==========================================================================
  // View 1: Registration Validation
  // ==========================================================================

  function validateRegistration() {
    const nameEl = $("student-name");
    const schoolEl = $("school-name");
    const distEl = $("district-name");

    const name = nameEl.value.trim();
    const school = schoolEl.value.trim();
    const district = distEl.value.trim();

    let valid = true;

    if (name.length < 2) {
      $("err-name").textContent = "Please enter your full name.";
      nameEl.classList.add("is-invalid");
      valid = false;
    } else {
      $("err-name").textContent = "";
      nameEl.classList.remove("is-invalid");
    }

    if (school.length < 2) {
      $("err-school").textContent = "Please enter your school name.";
      schoolEl.classList.add("is-invalid");
      valid = false;
    } else {
      $("err-school").textContent = "";
      schoolEl.classList.remove("is-invalid");
    }

    if (!district) {
      $("err-district").textContent = "Please select your district.";
      distEl.classList.add("is-invalid");
      valid = false;
    } else {
      $("err-district").textContent = "";
      distEl.classList.remove("is-invalid");
    }

    if (!valid) return null;
    return { name, school, district };
  }

  // ==========================================================================
  // View 2: YouTube Subscribe Soft Gate
  // ==========================================================================

  function openSubscribeStep() {
    const s = state.student;
    $("sub-student-summary").innerHTML =
      `<strong>${escapeHtml(s.name)}</strong> · ${escapeHtml(s.school)} · <strong>${escapeHtml(s.district)}</strong>`;
    showView("subscribe");
  }

  function handleSubscribeClick() {
    if (state.subscribeClicked) return;
    state.subscribeClicked = true;

    let left = Number(CFG.SUBSCRIBE_UNLOCK_SECONDS) || 4;
    const msgEl = $("sub-status-msg");
    msgEl.textContent = `Thank you! You can start in ${left}s…`;

    clearInterval(state.subscribeCountdownId);
    state.subscribeCountdownId = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(state.subscribeCountdownId);
        $("chk-subscribed").checked = true;
        $("btn-start-exam").disabled = false;
        msgEl.textContent = "Ready! Click Start MCQ Exam below.";
      } else {
        msgEl.textContent = `Thank you! You can start in ${left}s…`;
      }
    }, 1000);
  }

  // ==========================================================================
  // View 3: Exam Engine
  // ==========================================================================

  function saveDraft() {
    safeStorageSet(CFG.STORAGE_KEY_DRAFT, {
      student: state.student,
      questions: state.questions,
      answers: state.answers,
      flagged: state.flagged,
      currentIndex: state.currentIndex,
      startedAt: state.startedAt,
      remainingSeconds: state.remainingSeconds
    });
  }

  function startNewExam() {
    state.questions = prepareQuestions();
    state.answers = {};
    state.flagged = {};
    state.currentIndex = 0;
    state.startedAt = new Date().toISOString();
    state.remainingSeconds = CFG.TIMER_MINUTES * 60;
    saveDraft();
    renderPalette();
    renderCurrentQuestion();
    startTimer();
    showView("exam");
  }

  function resumeDraftExam() {
    const draft = safeStorageGet(CFG.STORAGE_KEY_DRAFT);
    if (!draft) return;
    state.student = draft.student;
    state.questions = draft.questions;
    state.answers = draft.answers || {};
    state.flagged = draft.flagged || {};
    state.currentIndex = Math.min(Math.max(0, draft.currentIndex || 0), state.questions.length - 1);
    state.startedAt = draft.startedAt || new Date().toISOString();
    state.remainingSeconds = Math.max(10, Number(draft.remainingSeconds) || CFG.TIMER_MINUTES * 60);
    renderPalette();
    renderCurrentQuestion();
    startTimer();
    showView("exam");
    showToast("Resumed your saved attempt.");
  }

  function stopTimer() {
    clearInterval(state.timerId);
    state.timerId = null;
  }

  function updateTimerUI() {
    const disp = $("timer-display");
    const badge = $("timer-badge");
    disp.textContent = formatTimeMMSS(state.remainingSeconds);
    badge.classList.remove("warning", "danger");
    if (state.remainingSeconds <= 60) {
      badge.classList.add("danger");
    } else if (state.remainingSeconds <= 300) {
      badge.classList.add("warning");
    }
  }

  function startTimer() {
    stopTimer();
    updateTimerUI();
    state.timerId = setInterval(() => {
      state.remainingSeconds -= 1;
      updateTimerUI();
      if (state.remainingSeconds % 5 === 0) {
        saveDraft();
      }
      if (state.remainingSeconds <= 0) {
        stopTimer();
        showToast("Time is up! Submitting your test…");
        finalizeExam();
      }
    }, 1000);
  }

  function countAnswered() {
    return Object.keys(state.answers).length;
  }

  function countFlagged() {
    return Object.values(state.flagged).filter(Boolean).length;
  }

  function renderPalette() {
    const grid = $("palette-grid");
    grid.innerHTML = "";
    state.questions.forEach((q, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pal-btn";
      btn.textContent = String(idx + 1);
      btn.setAttribute("aria-label", `Go to question ${idx + 1}`);
      if (state.answers[q.id] !== undefined) btn.classList.add("answered");
      if (state.flagged[q.id]) btn.classList.add("flagged");
      if (idx === state.currentIndex) btn.classList.add("current");
      btn.addEventListener("click", () => {
        state.currentIndex = idx;
        renderCurrentQuestion();
        saveDraft();
      });
      grid.appendChild(btn);
    });
  }

  function updateHudProgress() {
    const total = state.questions.length;
    const answered = countAnswered();
    const pct = total ? Math.round((answered / total) * 100) : 0;
    $("exam-progress-text").textContent =
      `Question ${state.currentIndex + 1} of ${total} · ${answered} answered`;
    $("progress-fill").style.width = `${pct}%`;
    $("progress-bar-wrap").setAttribute("aria-valuenow", String(pct));
  }

  function renderCurrentQuestion() {
    const q = state.questions[state.currentIndex];
    const total = state.questions.length;
    const selected = state.answers[q.id];
    const isFlagged = Boolean(state.flagged[q.id]);

    $("q-number-badge").textContent = `Q${state.currentIndex + 1} / ${total}`;
    $("question-text").textContent = q.question;

    const flagBtn = $("btn-flag-question");
    flagBtn.classList.toggle("flagged", isFlagged);
    flagBtn.setAttribute("aria-pressed", String(isFlagged));
    $("flag-btn-label").textContent = isFlagged ? "Flagged" : "Mark for review";

    const list = $("options-list");
    list.innerHTML = "";
    q.options.forEach((optText, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option-btn" + (selected === idx ? " selected" : "");
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(selected === idx));
      btn.innerHTML = `
        <span class="option-letter">${LETTERS[idx]}</span>
        <span class="option-label">${escapeHtml(optText)}</span>
      `;
      btn.addEventListener("click", () => selectOption(idx));
      list.appendChild(btn);
    });

    $("btn-prev-q").disabled = state.currentIndex === 0;
    $("btn-clear-q").disabled = selected === undefined;

    const isLast = state.currentIndex === total - 1;
    $("btn-next-q").classList.toggle("hidden", isLast);
    $("btn-submit-exam").classList.toggle("hidden", !isLast);

    // Sync palette active styles without rebuilding all nodes unnecessarily
    const palButtons = $("palette-grid").children;
    for (let i = 0; i < palButtons.length; i++) {
      const pq = state.questions[i];
      palButtons[i].classList.toggle("answered", state.answers[pq.id] !== undefined);
      palButtons[i].classList.toggle("flagged", Boolean(state.flagged[pq.id]));
      palButtons[i].classList.toggle("current", i === state.currentIndex);
    }

    updateHudProgress();
  }

  function selectOption(optIndex) {
    const q = state.questions[state.currentIndex];
    state.answers[q.id] = optIndex;
    saveDraft();
    renderCurrentQuestion();
  }

  function clearCurrentOption() {
    const q = state.questions[state.currentIndex];
    if (state.answers[q.id] === undefined) return;
    delete state.answers[q.id];
    saveDraft();
    renderCurrentQuestion();
  }

  function toggleCurrentFlag() {
    const q = state.questions[state.currentIndex];
    if (state.flagged[q.id]) {
      delete state.flagged[q.id];
    } else {
      state.flagged[q.id] = true;
    }
    saveDraft();
    renderCurrentQuestion();
  }

  function openSubmitModal() {
    const total = state.questions.length;
    const answered = countAnswered();
    $("mod-answered").textContent = String(answered);
    $("mod-unanswered").textContent = String(total - answered);
    $("mod-flagged").textContent = String(countFlagged());
    $("submit-modal").classList.remove("hidden");
  }

  function closeSubmitModal() {
    $("submit-modal").classList.add("hidden");
  }

  // ==========================================================================
  // View 4: Scoring, Google Sheets Delivery, Print & Review
  // ==========================================================================

  function finalizeExam() {
    closeSubmitModal();
    stopTimer();
    safeStorageRemove(CFG.STORAGE_KEY_DRAFT);
    $("resume-banner").classList.add("hidden");

    const total = state.questions.length;
    let correct = 0;
    let wrong = 0;
    let skipped = 0;

    const answerSummary = {};

    state.questions.forEach((q) => {
      const sel = state.answers[q.id];
      if (sel === undefined) {
        skipped += 1;
        answerSummary[q.id] = null;
      } else if (sel === q.answerIndex) {
        correct += 1;
        answerSummary[q.id] = LETTERS[sel];
      } else {
        wrong += 1;
        answerSummary[q.id] = LETTERS[sel];
      }
    });

    const percentage = total ? Math.round((correct / total) * 100) : 0;
    const grade = computeGrade(percentage);
    const passed = percentage >= CFG.PASS_PERCENTAGE;
    const durationSeconds = Math.max(
      1,
      CFG.TIMER_MINUTES * 60 - Math.max(0, state.remainingSeconds)
    );
    const now = new Date();
    const attemptId = generateAttemptId();

    const payload = {
      attemptId,
      submittedAt: now.toISOString(),
      submittedLocal: now.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      }),
      sheetTab: CFG.SHEET_TAB_NAME || CFG.CHAPTER_TITLE,
      subject: CFG.SUBJECT,
      chapter: CFG.CHAPTER_TITLE,
      name: state.student.name,
      school: state.student.school,
      district: state.student.district,
      score: correct,
      total,
      percentage,
      grade: grade.code,
      gradeLabel: grade.label,
      passed,
      correct,
      wrong,
      unanswered: skipped,
      durationSeconds,
      timeTaken: formatDurationHuman(durationSeconds),
      answers: answerSummary
    };

    state.lastResultPayload = payload;
    state.currentFilter = "all";

    // Save locally to device history
    const history = safeStorageGet(CFG.STORAGE_KEY_HISTORY) || [];
    history.unshift(payload);
    safeStorageSet(CFG.STORAGE_KEY_HISTORY, history.slice(0, 20));

    renderResults(payload);
    showView("result");
    sendResultToGoogleSheets(payload);
  }

  function renderResults(p) {
    $("res-student-name").textContent = p.name;
    $("res-school-name").textContent = p.school;
    $("res-district-name").textContent = p.district;
    $("res-date").textContent = p.submittedLocal;
    $("res-time-taken").textContent = p.timeTaken;
    $("res-attempt-id").textContent = p.attemptId;

    $("res-score-ratio").textContent = `${p.score}/${p.total}`;
    $("res-score-pct").textContent = `${p.percentage}%`;
    $("res-grade-pill").textContent = `Grade ${p.grade} · ${p.gradeLabel}`;

    const headline =
      p.percentage >= 85
        ? `Brilliant work, ${p.name}! Keep shining for the board exam.`
        : p.percentage >= 60
          ? `Good effort, ${p.name}! Watch the video below to master the rest.`
          : `Keep practicing, ${p.name}! Watch the explanation video and try again.`;
    $("res-headline-msg").textContent = headline;

    $("stat-correct").textContent = String(p.correct);
    $("stat-wrong").textContent = String(p.wrong);
    $("stat-skipped").textContent = String(p.unanswered);
    const statusEl = $("stat-status");
    statusEl.textContent = p.passed ? "PASS" : "RETRY";
    statusEl.style.color = p.passed ? "var(--success)" : "var(--danger)";

    // Animate score ring
    const ring = $("score-ring-fill");
    ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const offset = RING_CIRCUMFERENCE * (1 - p.percentage / 100);
        ring.style.strokeDashoffset = String(offset);
      });
    });

    // WhatsApp pre-filled share message
    const pageUrl = window.location.href.split("#")[0];
    const waText = [
      `*${CFG.CHAPTER_TITLE}* — Class 10 ${CFG.SUBJECT} MCQ Result`,
      `Student: ${p.name}`,
      `School: ${p.school}`,
      `District: ${p.district}`,
      `Score: *${p.score}/${p.total} (${p.percentage}%)* · Grade ${p.grade}`,
      `Time Taken: ${p.timeTaken}`,
      ``,
      `Watch Chapter Video: ${CFG.YOUTUBE_VIDEO_URL}`,
      `Take This Test: ${pageUrl}`
    ].join("\n");
    $("btn-share-whatsapp").href = `https://wa.me/?text=${encodeURIComponent(waText)}`;

    // Filter pill counts
    $("flt-all").textContent = `All (${p.total})`;
    $("flt-correct").textContent = `Correct (${p.correct})`;
    $("flt-wrong").textContent = `Wrong (${p.wrong})`;
    $("flt-skipped").textContent = `Skipped (${p.unanswered})`;

    document.querySelectorAll(".filter-pill").forEach((pill) => {
      pill.classList.toggle("active", pill.dataset.filter === "all");
    });

    renderReviewList("all");
  }

  function renderReviewList(filter) {
    state.currentFilter = filter;
    const container = $("review-list");
    container.innerHTML = "";

    const items = state.questions
      .map((q, idx) => {
        const sel = state.answers[q.id];
        const status =
          sel === undefined ? "skipped" : sel === q.answerIndex ? "correct" : "wrong";
        return { q, idx, sel, status };
      })
      .filter((item) => filter === "all" || item.status === filter);

    if (items.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-review";
      empty.textContent = `No ${filter} questions in this attempt.`;
      container.appendChild(empty);
      return;
    }

    items.forEach(({ q, idx, sel, status }) => {
      const card = document.createElement("div");
      card.className = "review-item";
      const chipLabel =
        status === "correct" ? "Correct" : status === "wrong" ? "Wrong" : "Skipped";
      const yourAnsText =
        sel === undefined
          ? "Not answered"
          : `${LETTERS[sel]}. ${q.options[sel]}`;
      const rightAnsText = `${LETTERS[q.answerIndex]}. ${q.options[q.answerIndex]}`;

      card.innerHTML = `
        <div class="review-item-head">
          <h4 class="review-q">Q${idx + 1}. ${escapeHtml(q.question)}</h4>
          <span class="status-chip ${status}">${chipLabel}</span>
        </div>
        <div class="review-answers">
          <div class="rev-line">
            <span class="rev-lbl">Your Answer:</span>
            <span class="rev-val ${status === "correct" ? "correct" : status === "wrong" ? "wrong" : ""}">${escapeHtml(yourAnsText)}</span>
          </div>
          ${
            status !== "correct"
              ? `<div class="rev-line">
                   <span class="rev-lbl">Right Answer:</span>
                   <span class="rev-val correct">${escapeHtml(rightAnsText)}</span>
                 </div>`
              : ""
          }
        </div>
        ${
          CFG.SHOW_EXPLANATIONS && q.explanation
            ? `<div class="rev-exp"><strong>Explanation:</strong> ${escapeHtml(q.explanation)}</div>`
            : ""
        }
      `;
      container.appendChild(card);
    });
  }

  // Send result to Google Apps Script Web App
  async function sendResultToGoogleSheets(payload) {
    const banner = $("sync-banner");
    const icon = $("sync-icon");
    const msg = $("sync-message");
    const retryBtn = $("btn-retry-sync");

    banner.className = "sync-banner";
    retryBtn.classList.add("hidden");

    const url = (CFG.SHEETS_WEB_APP_URL || "").trim();
    if (!url) {
      icon.textContent = "ℹ";
      msg.textContent =
        "Trial preview: Add your Google Apps Script Web App URL in config.js to auto-save results to Google Sheets.";
      return;
    }

    banner.classList.add("saving");
    icon.textContent = "⏳";
    msg.textContent = `Sending result to ${CFG.BRAND_NAME}…`;

    try {
      // Using text/plain with no-cors avoids CORS preflight issues on Apps Script Web Apps
      await fetch(url, {
        method: "POST",
        mode: "no-cors",
        headers: {
          "Content-Type": "text/plain;charset=utf-8"
        },
        body: JSON.stringify(payload)
      });

      banner.className = "sync-banner saved";
      icon.textContent = "✓";
      msg.textContent = `Result submitted to ${CFG.BRAND_NAME}'s Google Sheet successfully.`;
    } catch (err) {
      console.error("Google Sheets sync failed:", err);
      banner.className = "sync-banner error";
      icon.textContent = "!";
      msg.textContent = "Could not send result right now. Check internet or download your CSV copy.";
      retryBtn.classList.remove("hidden");
    }
  }

  function downloadResultCSV() {
    const p = state.lastResultPayload;
    if (!p) return;

    const headers = [
      "Attempt ID",
      "Submitted At",
      "Subject",
      "Chapter",
      "Student Name",
      "School Name",
      "District",
      "Score",
      "Total",
      "Percentage",
      "Grade",
      "Correct",
      "Wrong",
      "Unanswered",
      "Time Taken"
    ];

    const values = [
      p.attemptId,
      p.submittedLocal,
      p.subject,
      p.chapter,
      p.name,
      p.school,
      p.district,
      p.score,
      p.total,
      `${p.percentage}%`,
      p.grade,
      p.correct,
      p.wrong,
      p.unanswered,
      p.timeTaken
    ].map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`);

    // UTF-8 BOM ensures Odia script opens cleanly in Excel
    const csv = "\uFEFF" + headers.join(",") + "\n" + values.join(",") + "\n";
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${p.attemptId}-${CFG.CHAPTER_TITLE.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Scorecard CSV downloaded.");
  }

  // ==========================================================================
  // Event Binding
  // ==========================================================================

  function bindEvents() {
    // Registration form submit
    $("student-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const student = validateRegistration();
      if (!student) return;
      state.student = student;
      safeStorageSet(CFG.STORAGE_KEY_STUDENT, student);
      openSubscribeStep();
    });

    // Clear inline field error on input
    ["student-name", "school-name", "district-name"].forEach((id) => {
      $(id).addEventListener("input", () => $(id).classList.remove("is-invalid"));
      $(id).addEventListener("change", () => $(id).classList.remove("is-invalid"));
    });

    $("btn-resume-exam").addEventListener("click", resumeDraftExam);
    $("btn-discard-draft").addEventListener("click", () => {
      safeStorageRemove(CFG.STORAGE_KEY_DRAFT);
      $("resume-banner").classList.add("hidden");
      showToast("Saved draft cleared.");
    });

    // Subscribe gate
    $("btn-youtube-subscribe").addEventListener("click", handleSubscribeClick);
    $("chk-subscribed").addEventListener("change", (e) => {
      $("btn-start-exam").disabled = !e.target.checked;
    });
    $("btn-back-to-register").addEventListener("click", () => showView("register"));
    $("btn-start-exam").addEventListener("click", () => {
      if (!$("chk-subscribed").checked) return;
      clearInterval(state.subscribeCountdownId);
      startNewExam();
    });

    // Exam navigation
    $("btn-prev-q").addEventListener("click", () => {
      if (state.currentIndex > 0) {
        state.currentIndex -= 1;
        renderCurrentQuestion();
        saveDraft();
      }
    });

    $("btn-next-q").addEventListener("click", () => {
      if (state.currentIndex < state.questions.length - 1) {
        state.currentIndex += 1;
        renderCurrentQuestion();
        saveDraft();
      }
    });

    $("btn-clear-q").addEventListener("click", clearCurrentOption);
    $("btn-flag-question").addEventListener("click", toggleCurrentFlag);
    $("btn-submit-exam").addEventListener("click", openSubmitModal);
    $("btn-submit-palette").addEventListener("click", openSubmitModal);

    // Modal
    $("btn-cancel-submit").addEventListener("click", closeSubmitModal);
    $("btn-confirm-submit").addEventListener("click", finalizeExam);
    $("submit-modal").addEventListener("click", (e) => {
      if (e.target === $("submit-modal")) closeSubmitModal();
    });

    // Keyboard navigation during exam
    document.addEventListener("keydown", (e) => {
      if ($("view-exam").classList.contains("hidden")) return;
      if (!$("submit-modal").classList.contains("hidden")) {
        if (e.key === "Escape") closeSubmitModal();
        return;
      }
      if (["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;

      const key = e.key.toLowerCase();
      if (["a", "b", "c", "d"].includes(key)) {
        selectOption(LETTERS.indexOf(key.toUpperCase()));
      } else if (["1", "2", "3", "4"].includes(key)) {
        selectOption(Number(key) - 1);
      } else if (e.key === "ArrowRight" && state.currentIndex < state.questions.length - 1) {
        state.currentIndex += 1;
        renderCurrentQuestion();
        saveDraft();
      } else if (e.key === "ArrowLeft" && state.currentIndex > 0) {
        state.currentIndex -= 1;
        renderCurrentQuestion();
        saveDraft();
      }
    });

    // Result actions
    $("btn-print-scorecard").addEventListener("click", () => {
      // Ensure full answer key is shown when printing
      const prevFilter = state.currentFilter;
      if (prevFilter !== "all") {
        renderReviewList("all");
      }
      window.print();
      if (prevFilter !== "all") {
        renderReviewList(prevFilter);
      }
    });

    $("btn-download-csv").addEventListener("click", downloadResultCSV);
    $("btn-retry-sync").addEventListener("click", () => {
      if (state.lastResultPayload) sendResultToGoogleSheets(state.lastResultPayload);
    });
    $("btn-retake").addEventListener("click", () => {
      startNewExam();
    });

    // Review filter pills
    document.querySelectorAll(".filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        document.querySelectorAll(".filter-pill").forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        renderReviewList(pill.dataset.filter);
      });
    });

    // Confirm before accidental reload mid-exam
    window.addEventListener("beforeunload", (e) => {
      if (!$("view-exam").classList.contains("hidden")) {
        saveDraft();
        e.preventDefault();
        e.returnValue = "";
      }
    });

    // Brand home link guard during exam
    $("brand-home-link").addEventListener("click", (e) => {
      e.preventDefault();
      if (!$("view-exam").classList.contains("hidden")) {
        showToast("Finish & submit your test, or press Retake after submitting.");
      } else {
        showView("register");
      }
    });
  }

  // Boot
  hydrateBranding();
  bindEvents();
})();
