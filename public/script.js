
"use strict";

/* =====================================================
   SAINT RITA'S HIGH SCHOOL PORTAL
   Authentication | Student | Teacher | Admin
   Mentor Connection | Attendance | Results
   Routine | Assignments | School Notices
===================================================== */

const $ = (id) => document.getElementById(id);

let currentUser = null;
let sectionRequestId = 0;
const ROLE_MENUS = {
  student: [
    "Overview",
    "My Profile",
    "My Mentor",
    "My Attendance",
    "Results",
    "Class Routine",
    "School Notices",
    "Questions",
    "Edit Information",
    "Delete Account"
  ],

  teacher: [
    "Overview",
    "My Profile",
    "My Join Code",
    "My Students",
    "Take Attendance",
    "Exams",
    "Class Routine",
    "School Notices",
    "Questions",
    "Edit Information",
    "Delete Account"
  ],

  admin: [
    "Overview",
    "My Profile",
    "Exams and Results",
    "Class Routine",
    "School Notices",
    "Questions",
    "Delete Students & Teachers",
    "Promote Students",
    "Students And Teachers Information",
    "Edit Information",
    "Delete Account"
  ]
};
/* ---------------- Utilities ---------------- */

function getElement(...ids) {
  for (const id of ids) {
    const element = $(id);
    if (element) return element;
  }
  return null;
}

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value ?? "";
}

function setVisible(element, visible) {
  if (!element) return;
  element.hidden = !visible;
  element.classList.toggle("hidden", !visible);
}

function makeElement(tag, text = "", className = "") {
  const element = document.createElement(tag);

  if (text !== "" && text !== null && text !== undefined) {
    element.textContent = String(text);
  }

  if (className) element.className = className;
  return element;
}
function getUserName() {
  return (
    currentUser?.fullName ||
    currentUser?.full_name ||
    currentUser?.name ||
    "User"
  );
}
function getStudentClass(user = currentUser) {
  return user?.studentClass || user?.student_class || "";
}

function getUserRole() {
  return String(currentUser?.role || "").toLowerCase();
}

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function fieldValue(...ids) {
  const field = getElement(...ids);
  return field ? field.value.trim() : "";
}

function setDashboardMessage(message) {
  setText("dashboardMessage", message);
}

function clearPanel() {
  const profile = $("dashboardProfile");
  const cards = $("dashboardCards");

  if (profile) profile.replaceChildren();
  if (cards) cards.replaceChildren();
}

function createButton(text, className = "primary-btn") {
  const button = makeElement("button", text, className);
  button.type = "button";
  return button;
}

function createLabelledInput(labelText, type = "text", value = "") {
  const label = makeElement("label", labelText);
  const input = document.createElement("input");

  input.type = type;
  input.value = value;
  input.required = false;

  label.appendChild(input);
  return { label, input };
}

function addOptions(select, values, placeholder) {
  select.replaceChildren();

  const first = makeElement("option", placeholder);
  first.value = "";
  select.appendChild(first);

  values.forEach((value) => {
    const option = makeElement("option", value);
    option.value = value;
    select.appendChild(option);
  });
}

function formatDate(value) {
  const raw = String(value || "");

  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [year, month, day] = raw.split("-");
    return `${day}/${month}/${year}`;
  }

  return raw || "—";
}

function safeNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function setBusy(button, busy, busyText = "Please wait...") {
  if (!button) return;

  if (busy) {
    button.dataset.originalText = button.textContent;
    button.textContent = busyText;
    button.disabled = true;
  } else {
    button.textContent = button.dataset.originalText || button.textContent;
    button.disabled = false;
  }
}

/* ---------------- Messages ---------------- */

function showMessage(message, type = "error", formType = "") {
  const notice = getElement("notice");

  const formMessage = formType === "register"
    ? getElement("registerMessage")
    : getElement("loginMessage");

  if (formMessage) {
    formMessage.textContent = message;
    formMessage.className = `message ${type}`;
    formMessage.hidden = false;
    return;
  }

  if (notice) {
    notice.textContent = message;
    notice.className = `notice ${type}`;
    notice.hidden = false;
    return;
  }

  alert(message);
}

function clearMessages() {
  [
    "notice",
    "loginMessage",
    "registerMessage"
  ].forEach((id) => {
    const element = $(id);

    if (element) {
      element.textContent = "";
      element.hidden = true;
    }
  });
}

/* ---------------- API ---------------- */
async function apiRequest(url, options = {}) {
  let response;

  const token = sessionStorage.getItem("authToken");

  try {
    response = await fetch(url, {
      ...options,
      headers: {
        ...(options.body instanceof FormData
          ? {}
          : { "Content-Type": "application/json" }),

        ...(options.headers || {}),

        ...(token
          ? { Authorization: `Bearer ${token}` }
          : {})
      }
    });
  } catch {
    throw new Error(
      "Server-এর সঙ্গে সংযোগ হচ্ছে না। Terminal-এ npm start চালু আছে কি না দেখো।"
    );
  }

  let data;

  try {
    data = await response.json();
  } catch {
    if (!response.ok) {
      throw new Error(`Server error: HTTP ${response.status}`);
    }

    throw new Error("Server সঠিক JSON response পাঠায়নি।");
  }

  if (!response.ok) {
    throw new Error(
      data.message || data.error || `Request ব্যর্থ হয়েছে (${response.status})।`
    );
  }

  return data;
}
/* ---------------- Authentication elements ---------------- */

const loginForm = $("loginForm");
const registerForm = $("registerForm");
const authArea = getElement("authArea", "authLayout");
const dashboard = $("dashboard");

/* ---------------- Login / Register Views ---------------- */

function showLogin() {
  clearMessages();

  setVisible(loginForm, true);
  setVisible(registerForm, false);

  $("loginTab")?.classList.add("active");
  $("registerTab")?.classList.remove("active");
}

function showRegister() {
  clearMessages();

  setVisible(loginForm, false);
  setVisible(registerForm, true);

  $("loginTab")?.classList.remove("active");
  $("registerTab")?.classList.add("active");

  updateRoleFields();
}

[
  "showRegister",
  "goRegister"
].forEach((id) => {
  $(id)?.addEventListener("click", (event) => {
    event.preventDefault();
    showRegister();
  });
});

[
  "showLogin",
  "goLogin"
].forEach((id) => {
  $(id)?.addEventListener("click", (event) => {
    event.preventDefault();
    showLogin();
  });
});

$("loginTab")?.addEventListener("click", showLogin);
$("registerTab")?.addEventListener("click", showRegister);

/* ---------------- Registration role fields ---------------- */

const roleSelect = $("role");

function setFieldRequired(id, required) {
  const field = $(id);
  if (field) field.required = required;
}

function updateRoleFields() {
  const role = roleSelect?.value || "student";

  setVisible($("studentFields"), role === "student");
  setVisible($("teacherFields"), role === "teacher");
  setVisible($("adminFields"), role === "admin");

  [
    "studentClass",
    "className",
    "section",
    "sectionGroup",
    "rollNumber",
    "mentor",
    "mentorTeacher"
  ].forEach((id) => {
    setFieldRequired(id, role === "student");
  });

  // Parent Gmail: Student only
  setFieldRequired("parentEmail", role === "student");

  const parentEmail = $("parentEmail");

  if (parentEmail) {
    parentEmail.disabled = role !== "student";
  }

  setFieldRequired("subject", role === "teacher");
  setFieldRequired("adminCode", role === "admin");
  setFieldRequired("adminKey", role === "admin");

  const subject = $("subject");

  if (subject) {
    subject.disabled = false;
    subject.readOnly = false;
  }
}

roleSelect?.addEventListener("change", updateRoleFields);

/* ---------------- Show password ---------------- */

document.querySelectorAll("[data-toggle]").forEach((checkbox) => {
  checkbox.addEventListener("change", () => {
    const input = $(checkbox.dataset.toggle);

    if (input) {
      input.type = checkbox.checked ? "text" : "password";
    }
  });
});

$("showPassword")?.addEventListener("change", (event) => {
  const password = getElement("registerPassword", "password");

  if (password) {
    password.type = event.target.checked ? "text" : "password";
  }
});

/* ---------------- Registration ---------------- */

registerForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessages();

  const role = fieldValue("role") || "student";
  const fullName = fieldValue("fullName", "name");
  const email = fieldValue("registerEmail", "email");
  const password = getElement("registerPassword", "password")?.value || "";
  const parentEmail = fieldValue("parentEmail");

  if (!fullName || !email || !password) {
    showMessage(
      "Name, email ও password পূরণ করো।",
      "error",
      "register"
    );
    return;
  }

 if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showMessage("সঠিক email address লিখো।", "error", "register");
    return;
  }

  if (password.length < 10) {
    showMessage(
      "Password কমপক্ষে 10 characters হতে হবে।",
      "error",
      "register"
    );
    return;
  }

  const payload = {
    fullName,
    email,
    password,
    role,
    studentClass: fieldValue("studentClass", "className"),
    section: fieldValue("section", "sectionGroup"),
    rollNumber: fieldValue("rollNumber"),
    mentor: fieldValue("mentor", "mentorTeacher"),
    parentEmail: fieldValue("parentEmail"),
    subject: fieldValue("subject"),
    adminCode: fieldValue("adminCode", "adminKey")
  };

  if (role === "student") {
    if (
      !payload.studentClass ||
      !payload.section ||
      !payload.rollNumber ||
      !payload.mentor ||
      !payload.parentEmail
    ) {
      showMessage(
        "Student-এর Class, Section, Roll Number ও Mentor পূরণ করো।",
        "error",
        "register"
      );
      return;
    }
  }

  if (role === "teacher" && !payload.subject) {
    showMessage("Teaching Subject লিখো।", "error", "register");
    return;
  }

  if (role === "admin" && !payload.adminCode) {
    showMessage("Admin registration code লিখো।", "error", "register");
    return;
  }

  const submitButton = registerForm.querySelector(
    'button[type="submit"], input[type="submit"]'
  );

  setBusy(submitButton, true, "Registering...");

  try {
    const result = await apiRequest("/api/register", {
      method: "POST",
      body: JSON.stringify(payload)
    });

    registerForm.reset();
    updateRoleFields();
    showLogin();

    const loginEmail = $("loginEmail");
    if (loginEmail) loginEmail.value = email;

    showMessage(
      result.message || "Registration successful! এখন Login করো।",
      "success",
      "login"
    );
  } catch (error) {
    showMessage(error.message, "error", "register");
  } finally {
    setBusy(submitButton, false);
  }
});

/* ---------------- Login ---------------- */
loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessages();

  const email = fieldValue("loginEmail");
  const password = getElement("loginPassword")?.value || "";

  if (!email || !password) {
    showMessage("Email ও password লিখো।", "error", "login");
    return;
  }

  const submitButton = loginForm.querySelector(
    'button[type="submit"], input[type="submit"]'
  );

  setBusy(submitButton, true, "Signing in...");

  try {
    const result = await apiRequest("/api/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    });

    if (!result.user || !result.token) {
      throw new Error(
        "Login response-এ user অথবা authentication token পাওয়া যায়নি।"
      );
    }

    sessionStorage.setItem("authToken", result.token);

    showDashboard(result.user);

  } catch (error) {
    showMessage(error.message, "error", "login");
  } finally {
    setBusy(submitButton, false);
  }
});

/* ---------- Forgot Password ---------- */

const forgotPasswordLink = getElement("showForgotPassword");

forgotPasswordLink?.addEventListener("click", async (event) => {
  event.preventDefault();
  clearMessages();

  const email = fieldValue("loginEmail").toLowerCase();

  if (!email) {
    showMessage(
      "প্রথমে তোমার registered email address লিখো।",
      "error",
      "login"
    );

    getElement("loginEmail")?.focus();
    return;
  }

  const confirmed = window.confirm(
    `এই email address-এ Password Reset Link পাঠাতে চাও?\n\n${email}`
  );

  if (!confirmed) return;

  try {
    const result = await apiRequest("/api/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email })
    });

    showMessage(
      result.message ||
        "যদি এই Email দিয়ে Account থাকে, তাহলে Reset Link পাঠানো হয়েছে।",
      "success",
      "login"
    );

} catch (error) {
  if (error.message.includes("429")) {
    showMessage(
      "অনেকবার Password Reset Request করা হয়েছে। ১৫ মিনিট পর আবার চেষ্টা করো।",
      "error",
      "login"
    );
  } else {
    showMessage(
      error.message || "Password Reset Request পাঠানো যায়নি।",
      "error",
      "login"
    );
  }
}
});


/* ---------------- Dashboard ---------------- */

function setActiveNav(label) {
  const nav = $("dashboardNav");
  if (!nav) return;

  nav.querySelectorAll("button").forEach((button) => {
    const active = button.dataset.section === label;

    button.classList.toggle("active", active);
    button.setAttribute("aria-current", active ? "page" : "false");
  });
}

function showDashboard(user) {
  currentUser = user;

  const role = String(user.role || "student").toLowerCase();

  if (!ROLE_MENUS[role]) {
    setVisible(dashboard, false);
    setVisible(authArea, true);
    showMessage("এই account-এর role সঠিক নয়।", "error", "login");
    return;
  }

  setVisible(authArea, false);
  setVisible(dashboard, true);

  document.querySelectorAll(".auth-layout").forEach((element) => {
    setVisible(element, false);
  });

  const name =
  user?.fullName ||
  user?.full_name ||
  user?.name ||
  currentUser?.fullName ||
  currentUser?.full_name ||
  currentUser?.name ||
  "User";

  setText("userName", name);
  setText("userRole", role);
  setText("userAvatar", name.charAt(0).toUpperCase());
  setText(
    "dashboardTitle",
    `${role.charAt(0).toUpperCase()}${role.slice(1)} Dashboard`
  );
  setText("dashboardSubtitle", "Your school information in one place.");
  setText("dashboardDate", new Date().toLocaleDateString());

  const nav = $("dashboardNav");

  if (nav) {
    nav.replaceChildren();

    ROLE_MENUS[role].forEach((label) => {
      const button = createButton(label, "dashboard-nav-button");
      button.dataset.section = label;
      button.setAttribute("aria-current", "false");

      button.addEventListener("click", () => {
        setActiveNav(label);
        showDashboardSection(label);
      });

      nav.appendChild(button);
    });
  }

  setActiveNav("Overview");
  showDashboardSection("Overview");
}

/* ---------------- Profile ---------------- */

function showEditInformation() {
  const profile = $("dashboardProfile");
  const cards = $("dashboardCards");

  if (!profile || !currentUser) return;

  profile.replaceChildren();
  if (cards) cards.replaceChildren();

  profile.appendChild(makeElement("h2", "Edit Information"));

  const form = document.createElement("form");
  form.className = "edit-information-form";

  const fields = {};

  function addInput(labelText, name, value = "") {
    const wrapper = makeElement("div", "", "detail-card");
    const label = makeElement("label", labelText);
    const input = document.createElement("input");

    input.name = name;
    input.value = value || "";
    input.autocomplete = "off";
    input.required = true;

    label.htmlFor = `edit-${name}`;
    input.id = `edit-${name}`;

    wrapper.append(label, input);
    form.appendChild(wrapper);
    fields[name] = input;
  }

  function addSelect(labelText, name, options, value) {
    const wrapper = makeElement("div", "", "detail-card");
    const label = makeElement("label", labelText);
    const select = document.createElement("select");

    select.id = `edit-${name}`;
    select.name = name;
    select.required = true;

    options.forEach(optionText => {
      const option = document.createElement("option");
      option.value = optionText;
      option.textContent = optionText;
      select.appendChild(option);
    });

    select.value = value || "";
    if (!select.value) {
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "Choose an option";
      placeholder.disabled = true;
      placeholder.selected = true;
      select.insertBefore(placeholder, select.firstChild);
    }

    label.htmlFor = select.id;
    wrapper.append(label, select);
    form.appendChild(wrapper);
    fields[name] = select;
  }

  addInput("Full Name", "fullName", getUserName());
if (getUserRole() === "student") {
  addInput(
    "Roll Number",
    "rollNumber",
    currentUser.rollNumber || currentUser.roll_number
  );
}

  if (getUserRole() === "teacher") {
    addInput("Teaching Subject", "subject", currentUser.subject);
  }

  const saveButton = createButton("Save Changes");
  saveButton.type = "submit";
  form.appendChild(saveButton);

  form.addEventListener("submit", async event => {
    event.preventDefault();
    saveButton.disabled = true;
    setDashboardMessage("Saving your information...");

    const payload = {};
    Object.entries(fields).forEach(([name, input]) => {
      payload[name] = input.value.trim();
    });

    try {
      const result = await apiRequest("/api/profile", {
        method: "PUT",
        body: JSON.stringify(payload)
      });

      currentUser = result.user;
      window.currentUser = currentUser;

      setDashboardMessage(result.message || "Information updated successfully!");
      renderProfile();
    } catch (error) {
      setDashboardMessage(error.message || "Could not update your information.");
      saveButton.disabled = false;
    }
  });

  profile.appendChild(form);
  setDashboardMessage("Update your information and select Save Changes.");
}


function showDashboardSection(section) {
  setVisible($("manageUsersSection"), false);
  setVisible($("promoteStudentsSection"), false);

  const requestId = ++sectionRequestId;

  setText("dashboardSubtitle", section);
  clearPanel();

  if (section === "Overview") {
    if (getUserRole() === "student") {
      showStudentOverview();
    } else {
      renderProfile();
      setDashboardMessage(`Welcome, ${getUserName()}!`);
    }
    return;
  }

  if (section === "My Profile") {
    renderProfile();
    return;
  }

  if (section === "My Join Code" && getUserRole() === "teacher") {
    loadTeacherJoinCode();
    return;
  }

  if (section === "My Mentor" && getUserRole() === "student") {
    showStudentMentor($("dashboardProfile"));
    return;
  }

  if (section === "My Students" && getUserRole() === "teacher") {
    showTeacherStudents();
    return;
  }

  if (section === "Take Attendance" && getUserRole() === "teacher") {
    showTakeAttendance();
    return;
  }

  if (section === "My Attendance" && getUserRole() === "student") {
    showMyAttendance();
    return;
  }

  if (section === "Results" && getUserRole() === "student") {
    showResultsSection(requestId);
    return;
  }

  if (section === "Exams" && getUserRole() === "teacher") {
    showTeacherExamsSection(requestId);
    return;
  }

  if (
    section === "Exams and Results" &&
    getUserRole() === "admin"
  ) {
    showAdminExamsResultsSection(requestId);
    return;
  }

  if (section === "Class Routine") {
    showRoutineSection(requestId);
    return;
  }

  if (section === "School Notices") {
    showNoticesSection(requestId);
    return;
  }

  if (section === "Questions") {
    showQuestionsSection(requestId);
    return;
  }

  if (
    section === "Delete Students & Teachers" &&
    getUserRole() === "admin"
  ) {
    showManageUsersSection();
    return;
  }

  if (
    section === "Promote Students" &&
    getUserRole() === "admin"
  ) {
    showPromoteStudentsSection();
    return;
  }

  if (
    section === "Students And Teachers Information" &&
    getUserRole() === "admin"
  ) {
    showStudentsTeachersInformationSection();
    return;
  }

  if (section === "Edit Information") {
    showEditInformation();
    return;
  }

  if (section === "Delete Account") {
    showDeleteAccountSection();
    return;
  }

  renderProfile();
}

/* ---------------- Student Overview ---------------- */

async function showStudentOverview() {
  const profile = $("dashboardProfile");
  const cards = $("dashboardCards");

  if (!profile) return;

  profile.replaceChildren();
  if (cards) cards.replaceChildren();

  const welcome = makeElement("section", "", "profile-card");

  welcome.append(
    makeElement("h2", `Welcome, ${getUserName()}!`),
    makeElement(
      "p",
      "Your school dashboard gives you quick access to your learning information."
    )
  );

  const details = makeElement("div", "", "profile-details");

 
[
  [
    "Class",
    currentUser?.graduationStatus === "Graduated"
      ? "Graduated"
      : getStudentClass() || "Not provided"
  ],
  [
    "Section",
    currentUser?.graduationStatus === "Graduated"
      ? "—"
      : currentUser?.section || "Not provided"
  ],
  [
    "Roll Number",
    currentUser?.graduationStatus === "Graduated"
      ? "—"
      : currentUser?.rollNumber || currentUser?.roll_number || "Not provided"
  ],
  [
    "Mentor",
    currentUser?.graduationStatus === "Graduated"
      ? "—"
      : currentUser?.mentor || "Not connected"
  ]
].forEach(([label, value]) => {
    const item = makeElement("div", "", "profile-detail");

    item.append(
      makeElement("small", label),
      makeElement("strong", value)
    );

    details.appendChild(item);
  });

  welcome.appendChild(details);
  profile.appendChild(welcome);

const features = [
  ["My Profile", "View your personal information.", "👤"],
  ["My Mentor", "Connect to your teacher mentor.", "👨‍🏫"],
  ["My Attendance", "View attendance history.", "📅"],
  ["Results", "View your exam results and grades.", "📊"],
  ["Class Routine", "View your class timetable.", "📚"],
  ["School Notices", "Read school announcements.", "📢"],
  ["Questions", "Ask Admin questions and read replies.", "❓"]
];

  features.forEach(([title, description, icon]) => {
    const card = makeElement("article", "", "workspace-card");

    card.append(
      makeElement("div", icon, "workspace-icon"),
      makeElement("h3", title),
      makeElement("p", description)
    );

    const button = createButton("Open Section", "primary-btn");

    button.addEventListener("click", () => {
      const navButton = $("dashboardNav")?.querySelector(
        `[data-section="${title}"]`
      );

      if (navButton) navButton.click();
      else showDashboardSection(title);
    });

    card.appendChild(button);
    if (cards) cards.appendChild(card);
  });

  const summary = makeElement("section", "", "profile-card");
  summary.appendChild(makeElement("h2", "Attendance Summary"));

  const summaryContent = makeElement("div", "", "profile-details");
  summaryContent.appendChild(makeElement("p", "Loading attendance..."));

  summary.appendChild(summaryContent);
  profile.appendChild(summary);

  const mentorCard = makeElement("section", "", "profile-card");
  mentorCard.append(
    makeElement("h2", "Mentor Connection"),
    makeElement("p", "Checking connection...")
  );

  profile.appendChild(mentorCard);

  setDashboardMessage("Loading your student overview...");

  const attendanceTask = apiRequest("/api/student/attendance")
    .then((result) => {
      const stats = result.summary || {};
      const records = Array.isArray(result.records) ? result.records : [];

      const total = safeNumber(stats.total, records.length);
      const present = safeNumber(stats.present);
      const absent = safeNumber(stats.absent);
      const late = safeNumber(stats.late);

      const percentage = safeNumber(
        stats.attendancePercentage ??
        stats.percentage,
        total ? ((present + late) / total) * 100 : 0
      );

      summaryContent.replaceChildren();

      [
        ["Total Classes", total],
        ["Present", present],
        ["Absent", absent],
        ["Late", late],
        ["Attendance Rate", `${percentage.toFixed(1)}%`]
      ].forEach(([label, value]) => {
        const item = makeElement("div", "", "profile-detail");

        item.append(
          makeElement("small", label),
          makeElement("strong", value)
        );

        summaryContent.appendChild(item);
      });

      const progress = document.createElement("progress");
      progress.max = 100;
      progress.value = Math.min(100, Math.max(0, percentage));
      progress.style.width = "100%";
      progress.setAttribute("aria-label", "Attendance percentage");

      summary.appendChild(progress);
    })
    .catch(() => {
      summaryContent.replaceChildren(
        makeElement("p", "Attendance summary is not available right now.")
      );
    });

  const mentorTask = apiRequest("/api/student/mentor")
    .then((result) => {
      const text = mentorCard.querySelector("p");

      if (!text) return;

      text.textContent = result.mentor
        ? `Connected Mentor: ${result.mentor.full_name}${
            result.mentor.subject
              ? " — " + result.mentor.subject
              : ""
          }`
        : "No mentor connected yet. Open My Mentor to connect.";
    })
    .catch(() => {
      const text = mentorCard.querySelector("p");

      if (text) {
        text.textContent = "Mentor connection status is unavailable.";
      }
    });

  await Promise.all([attendanceTask, mentorTask]);
  setDashboardMessage(`Welcome back, ${getUserName()}!`);
}

/* ---------------- Section routing ---------------- */

async function showQuestionsSection(requestId) {
  const role = getUserRole();
  const panel = $("dashboardCards");

  if (!panel) return;

  panel.replaceChildren();

  const heading = makeElement("h2", "Questions");
  panel.appendChild(heading);

  const message = makeElement("p", "");
  message.className = "message";
  panel.appendChild(message);

  // STUDENT AND TEACHER: Ask Admin a question
  if (role === "student" || role === "teacher") {
    const form = document.createElement("form");
    form.className = "notice-form";

    const label = makeElement("label", "Write your question");
    label.htmlFor = "questionText";

    const textarea = document.createElement("textarea");
    textarea.id = "questionText";
    textarea.name = "question";
    textarea.maxLength = 2000;
    textarea.required = true;
    textarea.rows = 5;
    textarea.placeholder = "Write your question to Admin...";

    const submit = createButton("Send Question", "primary-btn");
    submit.type = "submit";

    form.append(label, textarea, submit);
    panel.appendChild(form);

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      submit.disabled = true;
      message.textContent = "Sending question...";

      try {
        const result = await apiRequest("/api/questions", {
          method: "POST",
          body: JSON.stringify({ question: textarea.value.trim() })
        });

        message.textContent =
          result.message || "Question sent successfully.";

        form.reset();
        await loadMyQuestions();
      } catch (error) {
        message.textContent = error.message || "Could not send question.";
      } finally {
        submit.disabled = false;
      }
    });

    await loadMyQuestions();
    return;
  }

  // ADMIN: View all questions
  if (role === "admin") {
    await loadAllQuestions();
  }

  async function loadMyQuestions() {
    if (requestId !== sectionRequestId) return;
    panel.querySelector(".school-notice-list")?.remove();

    try {
      const result = await apiRequest("/api/questions/mine");
      if (requestId !== sectionRequestId) return;

      const list = makeElement("div", "");
      list.className = "school-notice-list";

      (result.questions || []).forEach((question) => {
        const card = makeElement("article", "");
        card.className = "notice-card";

        card.appendChild(makeElement("p", question.question));
       const statusBadge = makeElement("span", question.status);
statusBadge.className =
  question.status === "Answered"
    ? "question-status answered"
    : "question-status pending";

card.appendChild(statusBadge);
// Edit and Delete buttons for Pending questions
if (question.status === "Pending") {
  const actions = makeElement("div", "");
  actions.className = "question-actions";

  const editButton = createButton("Edit", "question-edit-btn");
  const deleteButton = createButton("Delete", "question-delete-btn");

  editButton.type = "button";
  deleteButton.type = "button";

  editButton.addEventListener("click", async () => {
    const updatedQuestion = prompt(
      "Edit your question:",
      question.question
    );

    if (updatedQuestion === null) return;

    if (!updatedQuestion.trim()) {
      message.textContent = "Question cannot be empty.";
      return;
    }

    try {
      await apiRequest(`/api/questions/${question.id}/edit`, {
        method: "PATCH",
        body: JSON.stringify({
          question: updatedQuestion.trim()
        })
      });

      message.textContent = "Question updated successfully.";
      await loadMyQuestions();
    } catch (error) {
      message.textContent = error.message;
    }
  });

deleteButton.addEventListener("click", async () => {
  if (!confirm("Are you sure you want to delete this question?")) {
    return;
  }

  try {
    const result = await apiRequest(`/api/questions/${question.id}`, {
      method: "DELETE"
    });

    message.textContent =
      result.message || "Question deleted successfully.";

    await loadMyQuestions();
  } catch (error) {
    message.textContent =
      error.message || "Could not delete question.";
  }
});

  actions.append(editButton, deleteButton);
  card.appendChild(actions);
}

       if (question.answer) {
  const reply = makeElement("div", "");
  reply.className = "question-reply";

  reply.appendChild(makeElement("strong", "✦ Admin's Reply"));

  const replyText = makeElement("p", question.answer);
  reply.appendChild(replyText);

  card.appendChild(reply);
}

        list.appendChild(card);
      });

      panel.appendChild(list);
    } catch (error) {
      message.textContent = error.message || "Could not load your questions.";
    }
  }

  async function loadAllQuestions() {
    if (requestId !== sectionRequestId) return;

    try {
      const result = await apiRequest("/api/questions");
      if (requestId !== sectionRequestId) return;

      const list = makeElement("div", "");
      list.className = "school-notice-list";

      (result.questions || []).forEach((question) => {
        const card = makeElement("article", "");
        card.className = "notice-card";

        card.appendChild(
          makeElement("h3", `${question.userName} (${question.userRole})`)
        );
        card.appendChild(makeElement("p", question.question));
        const statusBadge = makeElement("span", question.status);
statusBadge.className =
  question.status === "Answered"
    ? "question-status answered"
    : "question-status pending";

card.appendChild(statusBadge);

       if (question.answer) {
  const reply = makeElement("div", "");
  reply.className = "question-reply";

  reply.appendChild(makeElement("strong", "✦ Your Previous Reply"));
  reply.appendChild(makeElement("p", question.answer));

  card.appendChild(reply);
}

        if (question.status !== "Answered") {
          const form = document.createElement("form");
          const textarea = document.createElement("textarea");
          textarea.required = true;
          textarea.maxLength = 2000;
          textarea.rows = 3;
          textarea.placeholder = "Write your answer...";

          const button = createButton("Send Answer", "primary-btn");
          button.type = "submit";

          form.append(textarea, button);

          form.addEventListener("submit", async (event) => {
            event.preventDefault();
            button.disabled = true;

            try {
              const answerResult = await apiRequest(
                `/api/questions/${question.id}`,
                {
                  method: "PATCH",
                  body: JSON.stringify({ answer: textarea.value.trim() })
                }
              );

              message.textContent =
                answerResult.message || "Answer submitted.";

              await loadAllQuestions();
            } catch (error) {
              message.textContent = error.message || "Could not submit answer.";
              button.disabled = false;
            }
          });

          card.appendChild(form);
        }

        list.appendChild(card);
      });

      panel.appendChild(list);
    } catch (error) {
      message.textContent = error.message || "Could not load questions.";
    }
  }
}


/* ---------------- Teacher Join Code ---------------- */

async function loadTeacherJoinCode() {
  const panel = $("dashboardProfile");
  if (!panel) return;

  panel.replaceChildren(makeElement("h2", "Your Teacher Join Code"));
  setDashboardMessage("Loading Teacher Join Code...");

  try {
    const result = await apiRequest("/api/teacher/join-code");

    const codeValue = result.joinCode || result.join_code || "";

    panel.appendChild(
      makeElement(
        "p",
        "এই code students-দের দাও, যাতে তারা সঠিক Mentor-এর সঙ্গে connect করতে পারে।"
      )
    );

    const code = makeElement(
      "div",
      codeValue || "Join Code পাওয়া যায়নি",
      "detail-card"
    );

    code.style.fontSize = "1.5rem";
    code.style.fontWeight = "700";
    code.style.letterSpacing = "2px";

    panel.appendChild(code);

    if (codeValue) {
      const copyButton = createButton("Copy Join Code");

      copyButton.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(codeValue);
          setDashboardMessage("Join Code copied!");
        } catch {
          setDashboardMessage(`Manually copy this code: ${codeValue}`);
        }
      });

      panel.appendChild(copyButton);
    }

    setDashboardMessage("Your Teacher Join Code is ready.");
  } catch (error) {
    panel.appendChild(makeElement("p", error.message));
    setDashboardMessage(error.message);
  }
}

/* ---------------- Student Mentor Connection ---------------- */

async function showStudentMentor(panel) {
  if (!panel) return;

  panel.replaceChildren(makeElement("h2", "My Mentor"));

  panel.appendChild(
    makeElement(
      "p",
      "Teacher-এর সম্পূর্ণ নাম এবং তাঁর দেওয়া Join Code দিয়ে connect করো।"
    )
  );

  const nameField = createLabelledInput("Mentor Teacher's Full Name");
  nameField.input.placeholder = "Teacher-এর পুরো নাম";
  nameField.input.autocomplete = "name";

  const codeField = createLabelledInput("Teacher Join Code");
  codeField.input.placeholder = "Teacher-এর Join Code";
  codeField.input.autocomplete = "off";

  const connectButton = createButton("Connect to Mentor");
  const feedback = makeElement("p");

  feedback.setAttribute("aria-live", "polite");

  panel.append(
    nameField.label,
    codeField.label,
    connectButton,
    feedback
  );

  connectButton.addEventListener("click", async () => {
    const mentorName = nameField.input.value.trim();
    const joinCode = codeField.input.value.trim().toUpperCase();

    if (!mentorName || !joinCode) {
      feedback.textContent = "Teacher-এর নাম ও Join Code দুটোই লিখতে হবে।";
      return;
    }

    setBusy(connectButton, true, "Connecting...");
    feedback.textContent = "";

    try {
      const result = await apiRequest("/api/student/connect-mentor", {
        method: "POST",
        body: JSON.stringify({ mentorName, joinCode })
      });

      feedback.textContent =
        result.message || "Mentor-এর সঙ্গে সফলভাবে connect হয়েছে!";

      nameField.input.value = "";
      codeField.input.value = "";

      nameField.input.disabled = true;
      codeField.input.disabled = true;
      connectButton.disabled = true;
      connectButton.textContent = "Connected";
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      if (!connectButton.disabled) {
        setBusy(connectButton, false);
      }
    }
  });

  try {
    const result = await apiRequest("/api/student/mentor");

    if (result.mentor) {
      const connected = makeElement("section", "", "detail-card");

      connected.append(
        makeElement("h3", "Connected Mentor"),
        makeElement("p", `Teacher: ${result.mentor.full_name}`),
        makeElement(
          "p",
          `Subject: ${result.mentor.subject || "Not provided"}`
        )
      );

      panel.prepend(connected);

      feedback.textContent = "তুমি ইতিমধ্যে Mentor-এর সঙ্গে connected।";
      nameField.input.disabled = true;
      codeField.input.disabled = true;
      connectButton.disabled = true;
      connectButton.textContent = "Already Connected";
    }
  } catch {
    // Connection form remains available.
  }
}

/* ---------------- Sorting helpers ---------------- */

function sortStudentsByClassSectionRoll(students) {
  const classNumber = (student) => {
    const match = String(
      student.student_class || student.studentClass || ""
    ).match(/\d+/);

    return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER;
  };

  const rollNumber = (student) => {
    const roll = String(
      student.roll_number ?? student.rollNumber ?? ""
    ).trim();

    return /^\d+$/.test(roll)
      ? Number(roll)
      : Number.MAX_SAFE_INTEGER;
  };

  return [...students].sort((a, b) => {
    const classDiff = classNumber(a) - classNumber(b);
    if (classDiff) return classDiff;

    const sectionDiff = String(a.section || "").localeCompare(
      String(b.section || ""),
      undefined,
      { numeric: true, sensitivity: "base" }
    );

    if (sectionDiff) return sectionDiff;

    const rollDiff = rollNumber(a) - rollNumber(b);
    if (rollDiff) return rollDiff;

    return String(a.full_name || a.fullName || "").localeCompare(
      String(b.full_name || b.fullName || "")
    );
  });
}

function sortStudentsByRoll(students) {
  return [...students].sort((a, b) => {
    const first = String(a.roll_number ?? a.rollNumber ?? "").trim();
    const second = String(b.roll_number ?? b.rollNumber ?? "").trim();

    const n1 = /^\d+$/.test(first)
      ? Number(first)
      : Number.MAX_SAFE_INTEGER;

    const n2 = /^\d+$/.test(second)
      ? Number(second)
      : Number.MAX_SAFE_INTEGER;

    return n1 - n2 ||
      first.localeCompare(second, undefined, { numeric: true });
  });
}

/* ---------------- Teacher: My Students ---------------- */

async function showTeacherStudents() {
  const panel = $("dashboardProfile");
  if (!panel) return;

  panel.replaceChildren(makeElement("h2", "My Connected Students"));
  setDashboardMessage("Loading students...");

  try {
    const result = await apiRequest("/api/teacher/students");

    const students = sortStudentsByClassSectionRoll(
      Array.isArray(result.students) ? result.students : []
    );

    if (!students.length) {
      panel.appendChild(
        makeElement(
          "p",
          "এখনো কোনো student তোমার সঙ্গে Mentor হিসেবে connect করেনি।"
        )
      );

      setDashboardMessage("No connected students.");
      return;
    }

    const groups = new Map();

    students.forEach((student) => {
      const className = String(
        student.student_class || student.studentClass || "Class not set"
      );

      const section = String(student.section || "Section not set");
      const key = `${className}|||${section}`;

      if (!groups.has(key)) {
        groups.set(key, { className, section, students: [] });
      }

      groups.get(key).students.push(student);
    });

    groups.forEach((group) => {
      const sectionPanel = makeElement("section", "", "student-group");

      sectionPanel.appendChild(
        makeElement("h3", `${group.className} — Section ${group.section}`)
      );

      const table = document.createElement("table");
      const thead = document.createElement("thead");
      const header = document.createElement("tr");

      ["Roll Number", "Student Name", "Email"].forEach((label) => {
        header.appendChild(makeElement("th", label));
      });

      thead.appendChild(header);
      table.appendChild(thead);

      const tbody = document.createElement("tbody");

      group.students.forEach((student) => {
        const row = document.createElement("tr");

        row.append(
          makeElement(
            "td",
            student.roll_number ?? student.rollNumber ?? "—"
          ),
          makeElement(
            "td",
            student.full_name || student.fullName || "—"
          ),
          makeElement("td", student.email || "—")
        );

        tbody.appendChild(row);
      });

      table.appendChild(tbody);
      sectionPanel.appendChild(table);
      panel.appendChild(sectionPanel);
    });

    setDashboardMessage(`Connected students: ${students.length}`);
  } catch (error) {
    panel.appendChild(makeElement("p", error.message));
    setDashboardMessage(error.message);
  }
}

/* ---------------- Teacher: Take Attendance ---------------- */

async function showTakeAttendance() {
  const panel = $("dashboardProfile");
  if (!panel) return;

  panel.replaceChildren(makeElement("h2", "Take Attendance"));

  const dateLabel = makeElement("label", "Attendance Date");
  const dateInput = document.createElement("input");

  dateInput.type = "date";
  dateInput.value = localDateString();
  dateInput.required = true;

  dateLabel.appendChild(dateInput);

  const classLabel = makeElement("label", "Select Class");
  const classSelect = document.createElement("select");

  addOptions(classSelect, [], "Choose Class");
  classLabel.appendChild(classSelect);

  const sectionLabel = makeElement("label", "Select Section");
  const sectionSelect = document.createElement("select");

  addOptions(sectionSelect, [], "Choose Section");
  sectionSelect.disabled = true;
  sectionLabel.appendChild(sectionSelect);

  const loadButton = createButton("Load Students");
  const saveButton = createButton("Save Attendance");
  saveButton.disabled = true;

  const feedback = makeElement("p");
  feedback.setAttribute("aria-live", "polite");

  const list = makeElement("div", "", "attendance-list");

  panel.append(
    dateLabel,
    classLabel,
    sectionLabel,
    loadButton,
    saveButton,
    feedback,
    list
  );

  let allStudents = [];
  let loadVersion = 0;

  const studentClass = (student) =>
    String(student.student_class ?? student.studentClass ?? "").trim();

  const studentSection = (student) =>
    String(student.section ?? "").trim();

  const studentRoll = (student) =>
    student.roll_number ?? student.rollNumber ?? "";

  const studentName = (student) =>
    student.full_name ?? student.fullName ?? "Student";

  function populateClasses() {
    const classes = [
      ...new Set(allStudents.map(studentClass).filter(Boolean))
    ].sort((a, b) => {
      const n1 = Number(a.match(/\d+/)?.[0] || 0);
      const n2 = Number(b.match(/\d+/)?.[0] || 0);

      return n1 - n2 || a.localeCompare(b);
    });

    addOptions(classSelect, classes, "Choose Class");
    populateSections();
  }

  function populateSections() {
    const sections = [
      ...new Set(
        allStudents
          .filter((student) => studentClass(student) === classSelect.value)
          .map(studentSection)
          .filter(Boolean)
      )
    ].sort((a, b) =>
      a.localeCompare(b, undefined, {
        numeric: true,
        sensitivity: "base"
      })
    );

    addOptions(sectionSelect, sections, "Choose Section");
    sectionSelect.disabled = !classSelect.value || sections.length === 0;
  }

  async function loadAttendance() {
    const version = ++loadVersion;

    list.replaceChildren();
    saveButton.disabled = true;

    if (!dateInput.value || !classSelect.value || !sectionSelect.value) {
      feedback.textContent = "Date, Class ও Section নির্বাচন করো।";
      return;
    }

    setBusy(loadButton, true, "Loading...");

    try {
      const students = sortStudentsByRoll(
        allStudents.filter((student) =>
          studentClass(student) === classSelect.value &&
          studentSection(student) === sectionSelect.value
        )
      );

      if (!students.length) {
        feedback.textContent = "এই Class ও Section-এ কোনো student নেই।";
        return;
      }

      const result = await apiRequest(
        "/api/teacher/attendance?date=" +
        encodeURIComponent(dateInput.value)
      );

      if (version !== loadVersion) return;

      const existingRecords = Array.isArray(result.records)
        ? result.records
        : Array.isArray(result.attendance)
          ? result.attendance
          : [];

      const existingByStudent = new Map(
        existingRecords.map((record) => [
          Number(record.studentId ?? record.student_id),
          record.status
        ])
      );

      list.replaceChildren(
        makeElement(
          "h3",
          `${classSelect.value} — Section ${sectionSelect.value}`
        )
      );

      students.forEach((student) => {
        const studentId = Number(student.id);

        if (!Number.isSafeInteger(studentId) || studentId <= 0) return;

        const row = makeElement("div", "", "detail-card");

        row.appendChild(
          makeElement(
            "strong",
            `Roll ${studentRoll(student) || "—"} — ${studentName(student)}`
          )
        );

        const label = makeElement("label", "Attendance Status");
        const select = document.createElement("select");

        select.dataset.studentId = String(studentId);

        ["Present", "Absent", "Late"].forEach((status) => {
          const option = makeElement("option", status);
          option.value = status;
          select.appendChild(option);
        });

        const saved = existingByStudent.get(studentId);

        select.value = ["Present", "Absent", "Late"].includes(saved)
          ? saved
          : "Present";

        label.appendChild(select);
        row.appendChild(label);
        list.appendChild(row);
      });

      const count = list.querySelectorAll(
        "select[data-student-id]"
      ).length;

      saveButton.disabled = count === 0;
      feedback.textContent = `${count} জন student-এর attendance প্রস্তুত।`;
    } catch (error) {
      if (version === loadVersion) {
        feedback.textContent = error.message;
      }
    } finally {
      if (version === loadVersion) {
        setBusy(loadButton, false);
      }
    }
  }

  try {
    setBusy(loadButton, true, "Loading students...");

    const result = await apiRequest("/api/teacher/students");

    allStudents = Array.isArray(result.students)
      ? result.students
      : [];

    populateClasses();

    feedback.textContent = allStudents.length
      ? "Class ও Section নির্বাচন করে Load Students চাপো।"
      : "কোনো connected student পাওয়া যায়নি।";

  } catch (error) {
    feedback.textContent = error.message;
  } finally {
    setBusy(loadButton, false);
  }

  classSelect.addEventListener("change", () => {
    loadVersion++;
    populateSections();
    list.replaceChildren();
    saveButton.disabled = true;
    feedback.textContent = "Section নির্বাচন করো।";
  });

  sectionSelect.addEventListener("change", () => {
    loadVersion++;
    list.replaceChildren();
    saveButton.disabled = true;
    feedback.textContent = "Load Students চাপো।";
  });

  dateInput.addEventListener("change", () => {
    loadVersion++;
    list.replaceChildren();
    saveButton.disabled = true;
    feedback.textContent = "নতুন date-এর জন্য Load Students চাপো।";
  });

  loadButton.addEventListener("click", loadAttendance);

  saveButton.addEventListener("click", async () => {
    if (!dateInput.value || !classSelect.value || !sectionSelect.value) {
      feedback.textContent = "Date, Class ও Section নির্বাচন করো।";
      return;
    }

    const records = Array.from(
      list.querySelectorAll("select[data-student-id]")
    ).map((select) => ({
      studentId: Number(select.dataset.studentId),
      status: select.value
    }));

    if (!records.length) {
      feedback.textContent = "Save করার মতো student পাওয়া যায়নি।";
      return;
    }

    if (records.some((record) =>
      !Number.isSafeInteger(record.studentId) ||
      record.studentId <= 0 ||
      !["Present", "Absent", "Late"].includes(record.status)
    )) {
      feedback.textContent = "Attendance data সঠিক নয়।";
      return;
    }

    setBusy(saveButton, true, "Saving...");
    loadButton.disabled = true;

    try {
      const result = await apiRequest("/api/attendance", {
        method: "POST",
        body: JSON.stringify({
          attendanceDate: dateInput.value,
          className: classSelect.value,
          section: sectionSelect.value,
          records
        })
      });

      feedback.textContent =
        result.message || "Attendance সফলভাবে save হয়েছে!";
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      setBusy(saveButton, false);
      loadButton.disabled = false;
    }
  });
}

async function showTeacherExamsSection(requestId) {
  const panel = $("dashboardProfile");
  if (!panel) return;

  panel.replaceChildren(makeElement("h2", "Exams"));

  const description = makeElement(
    "p",
    "Create an exam and enter marks for all students in the selected class and section."
  );

  const examNameLabel = makeElement("label", "Exam Name");
  const examNameInput = document.createElement("input");
  examNameInput.type = "text";
  examNameInput.placeholder = "Enter exam name";
  examNameInput.required = true;
  examNameLabel.appendChild(examNameInput);

  const examTypeLabel = makeElement("label", "Exam Type");
  const examTypeSelect = document.createElement("select");

  addOptions(
    examTypeSelect,
    [
      "C.T",
      "S.T",
      "Half Yearly Examination",
      "Annual Examination"
    ],
    "Choose Exam Type"
  );

  examTypeLabel.appendChild(examTypeSelect);

  const totalMarksLabel = makeElement("label", "Total Marks");
  const totalMarksInput = document.createElement("input");
  totalMarksInput.type = "number";
  totalMarksInput.min = "0.01";
  totalMarksInput.step = "0.01";
  totalMarksInput.placeholder = "Example: 20";
  totalMarksInput.required = true;
  totalMarksLabel.appendChild(totalMarksInput);

  const subjectLabel = makeElement("label", "Subject");
  const subjectInput = document.createElement("input");
  subjectInput.type = "text";
  subjectInput.placeholder = "Enter subject";
  subjectInput.required = true;
  subjectLabel.appendChild(subjectInput);

  const classLabel = makeElement("label", "Select Class");
  const classSelect = document.createElement("select");
  addOptions(classSelect, [], "Choose Class");
  classLabel.appendChild(classSelect);

  const sectionLabel = makeElement("label", "Select Section");
  const sectionSelect = document.createElement("select");
  addOptions(sectionSelect, [], "Choose Section");
  sectionSelect.disabled = true;
  sectionLabel.appendChild(sectionSelect);

  const createButtonElement = createButton("Create Exam");
  createButtonElement.type = "submit";
  const feedback = makeElement("p");
  feedback.setAttribute("aria-live", "polite");

  const form = document.createElement("form");

  form.append(
    examNameLabel,
    examTypeLabel,
    totalMarksLabel,
    subjectLabel,
    classLabel,
    sectionLabel,
    createButtonElement
  );

  const marksArea = makeElement("div", "", "attendance-list");

  panel.append(
    description,
    form,
    feedback,
    marksArea
  );

  let allStudents = [];

  const studentClass = (student) =>
    String(student.student_class ?? "").trim();

  const studentSection = (student) =>
    String(student.section ?? "").trim();

  try {
    const result = await apiRequest("/api/teacher/exam-students");

    if (requestId !== sectionRequestId) return;

    allStudents = Array.isArray(result.students)
      ? result.students
      : [];

    const classes = [
      ...new Set(allStudents.map(studentClass).filter(Boolean))
    ].sort((a, b) => {
      const n1 = Number(a.match(/\d+/)?.[0] || 0);
      const n2 = Number(b.match(/\d+/)?.[0] || 0);
      return n1 - n2 || a.localeCompare(b);
    });

    addOptions(classSelect, classes, "Choose Class");

    feedback.textContent = allStudents.length
      ? "Exam information পূরণ করো।"
      : "কোনো active student পাওয়া যায়নি।";

  } catch (error) {
    feedback.textContent = error.message;
    createButtonElement.disabled = true;
    return;
  }

  classSelect.addEventListener("change", () => {
    const sections = [
      ...new Set(
        allStudents
          .filter(student =>
            studentClass(student) === classSelect.value
          )
          .map(studentSection)
          .filter(Boolean)
      )
    ].sort((a, b) => a.localeCompare(b));

    addOptions(sectionSelect, sections, "Choose Section");
    sectionSelect.disabled = sections.length === 0;

    marksArea.replaceChildren();
  });

  sectionSelect.addEventListener("change", () => {
    marksArea.replaceChildren();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (
      !examNameInput.value.trim() ||
      !examTypeSelect.value ||
      !totalMarksInput.value ||
      !subjectInput.value.trim() ||
      !classSelect.value ||
      !sectionSelect.value
    ) {
      feedback.textContent = "সব Exam information পূরণ করো।";
      return;
    }

    const totalMarks = Number(totalMarksInput.value);

    if (!Number.isFinite(totalMarks) || totalMarks <= 0) {
      feedback.textContent = "Total Marks সঠিকভাবে দাও।";
      return;
    }

    setBusy(createButtonElement, true, "Creating...");

    try {
      const result = await apiRequest("/api/teacher/exams", {
        method: "POST",
        body: JSON.stringify({
          examName: examNameInput.value.trim(),
          examType: examTypeSelect.value,
          totalMarks,
          subject: subjectInput.value.trim(),
          className: classSelect.value,
          section: sectionSelect.value
        })
      });

      feedback.textContent =
        result.message || "Exam তৈরি হয়েছে।";

      // Load every active student in the selected class and section.
      const studentResult = await apiRequest(
        `/api/teacher/exams/${result.examId}/students`
      );

      if (requestId !== sectionRequestId) return;

      const students = Array.isArray(studentResult.students)
        ? sortStudentsByRoll(studentResult.students)
        : [];

      marksArea.replaceChildren(
        makeElement(
          "h3",
          `${classSelect.value} — Section ${sectionSelect.value}`
        )
      );

      if (!students.length) {
        feedback.textContent = "এই Exam-এর জন্য কোনো student পাওয়া যায়নি।";
        return;
      }

      const marksForm = document.createElement("form");
      const marksInputs = [];

      students.forEach((student) => {
        const row = makeElement("div", "", "detail-card");

        const name = makeElement(
          "strong",
          `Roll ${student.roll_number || "—"} — ${student.full_name}`
        );

        const label = makeElement("label", "Marks Obtained");

        const input = document.createElement("input");
        input.type = "number";
        input.min = "0";
        input.max = String(totalMarks);
        input.step = "0.01";
        input.required = true;
        input.placeholder = `Out of ${totalMarks}`;
        input.dataset.studentId = String(student.id);

        if (student.marks_obtained !== null &&
            student.marks_obtained !== undefined) {
          input.value = student.marks_obtained;
        }

        label.appendChild(input);
        row.append(name, label);
        marksForm.appendChild(row);
        marksInputs.push(input);
      });

      const saveMarksButton = createButton("Save All Marks");
      saveMarksButton.type = "submit";
      marksForm.appendChild(saveMarksButton);
      marksArea.appendChild(marksForm);

      marksForm.addEventListener("submit", async (marksEvent) => {
        marksEvent.preventDefault();

        const marks = marksInputs.map((input) => ({
          studentId: Number(input.dataset.studentId),
          marksObtained: input.value
        }));

        if (marks.some(item =>
          item.marksObtained === "" ||
          !Number.isFinite(Number(item.marksObtained)) ||
          Number(item.marksObtained) < 0 ||
          Number(item.marksObtained) > totalMarks
        )) {
          feedback.textContent =
            `প্রত্যেক Student-এর Marks 0 থেকে ${totalMarks}-এর মধ্যে দাও।`;
          return;
        }

        setBusy(saveMarksButton, true, "Saving...");

        try {
          const saved = await apiRequest(
            `/api/teacher/exams/${result.examId}/marks`,
            {
              method: "POST",
              body: JSON.stringify({ marks })
            }
          );

          feedback.textContent =
            saved.message || "সব Marks সফলভাবে Save হয়েছে।";

        } catch (error) {
          feedback.textContent = error.message;
        } finally {
          setBusy(saveMarksButton, false);
        }
      });

    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      setBusy(createButtonElement, false);
    }
  });
}

/* ---------------- Student: My Attendance ---------------- */

async function showMyAttendance() {
  const panel = $("dashboardProfile");
  if (!panel) return;

  panel.replaceChildren(makeElement("h2", "My Attendance"));
  setDashboardMessage("Loading attendance...");

  try {
    const result = await apiRequest("/api/student/attendance");

    const records = Array.isArray(result.records)
      ? result.records
      : [];

    const summary = result.summary || {};
    
    console.log("Attendance API result:", result);
console.log("Attendance summary:", summary);
console.log("Attendance values:", {
  total: summary.total,
  present: summary.present,
  absent: summary.absent,
  late: summary.late,
  attendancePercentage: summary.attendancePercentage
});

    const total = safeNumber(summary.total, records.length);
    const present = safeNumber(summary.present);
    const absent = safeNumber(summary.absent);
    const late = safeNumber(summary.late);

    const percentage = safeNumber(
      summary.attendancePercentage ?? summary.percentage,
      total ? ((present + late) / total) * 100 : 0
    );

    const stats = makeElement("div", "", "attendance-summary");

    [
      ["Total Classes", total],
      ["Present", present],
      ["Absent", absent],
      ["Late", late],
      ["Attendance Rate", `${percentage.toFixed(1)}%`]
    ].forEach(([label, value]) => {
      const card = makeElement("div", "", "detail-card");

      card.append(
        makeElement("strong", label),
        makeElement("p", value)
      );

      stats.appendChild(card);
    });

    panel.appendChild(stats);

    const progress = document.createElement("progress");
    progress.max = 100;
    progress.value = Math.min(100, Math.max(0, percentage));
    progress.style.width = "100%";

    panel.appendChild(progress);

    if (!records.length) {
      panel.appendChild(
        makeElement("p", "এখনো কোনো attendance record পাওয়া যায়নি।")
      );

      setDashboardMessage("No attendance records yet.");
      return;
    }

    panel.appendChild(makeElement("h3", "Attendance History"));

    const table = document.createElement("table");
    const thead = document.createElement("thead");
    const header = document.createElement("tr");

    ["Date", "Status"].forEach((label) => {
      header.appendChild(makeElement("th", label));
    });

    thead.appendChild(header);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");

    records.forEach((record) => {
      const row = document.createElement("tr");

      const date = record.attendanceDate ??
        record.attendance_date ??
        "";

      const status = record.status || "Unknown";

      const dateCell = makeElement("td", formatDate(date));
      const statusCell = makeElement("td", status);

      statusCell.classList.add(
        "attendance-status",
        `status-${status.toLowerCase()}`
      );

      row.append(dateCell, statusCell);
      tbody.appendChild(row);
    });

    table.appendChild(tbody);
    panel.appendChild(table);

    setDashboardMessage(`Attendance records: ${records.length}`);
  } catch (error) {
    panel.appendChild(makeElement("p", error.message));
    setDashboardMessage("Attendance could not be loaded.");
  }
}

/* ---------------- Feature section rendering ---------------- */

function renderDataCards(panel, items, emptyMessage) {
  if (!items.length) {
    panel.appendChild(makeElement("p", emptyMessage));
    return 0;
  }

  const container = makeElement("div", "", "feature-list");

  items.forEach((item) => {
    const card = makeElement("article", "", "detail-card");

    const title =
      item.title ||
      item.subject ||
      item.exam_name ||
      item.examName ||
      item.name ||
      item.assignment_title ||
      item.assignmentTitle ||
      item.notice_title ||
      item.noticeTitle ||
      item.day ||
      "Details";

    card.appendChild(makeElement("h3", title));

    Object.entries(item).forEach(([key, value]) => {
      if (
        value === null ||
        value === undefined ||
        typeof value === "object" ||
        [
          "title",
          "subject",
          "exam_name",
          "examName",
          "name",
          "assignment_title",
          "assignmentTitle",
          "notice_title",
          "noticeTitle"
        ].includes(key)
      ) {
        return;
      }

      const label = key
        .replace(/([A-Z])/g, " $1")
        .replace(/_/g, " ")
        .replace(/^./, (char) => char.toUpperCase());

      const row = makeElement("p");
      row.append(
        makeElement("strong", `${label}: `),
        document.createTextNode(String(value))
      );

      card.appendChild(row);
    });

    container.appendChild(card);
  });

  panel.appendChild(container);
  return items.length;
}

async function loadFeatureData({
  endpoint,
  title,
  emptyMessage,
  requestId
}) {
  const panel = $("dashboardProfile");
  if (!panel) return;

  panel.replaceChildren(makeElement("h2", title));
  setDashboardMessage(`${title} loading...`);

  try {
    const result = await apiRequest(endpoint);

    if (requestId !== sectionRequestId) return;

    const possibleArrays = [
      result.items,
      result.results,
      result.assignments,
      result.routine,
      result.notices,
      result.records
    ];

    const items = possibleArrays.find(Array.isArray) || [];

    const count = renderDataCards(panel, items, emptyMessage);

    setDashboardMessage(
      count ? `${title}: ${count} record(s).` : `${title}: no records yet.`
    );
  } catch (error) {
    if (requestId !== sectionRequestId) return;

    panel.appendChild(
      makeElement(
        "p",
        `${title} load করা যায়নি। Backend API চালু আছে কি না পরীক্ষা করো।`
      )
    );

    panel.appendChild(makeElement("small", error.message));
    setDashboardMessage(`${title} is currently unavailable.`);
  }
}

/* ---------------- Results & Grades ---------------- */

function showResultsSection(requestId = sectionRequestId) {
  const role = getUserRole();

  const endpoint = role === "teacher"
    ? "/api/teacher/results"
    : role === "admin"
      ? "/api/admin/results"
      : "/api/student/results";

  const panel = $("dashboardProfile");
  if (!panel) return;

  panel.replaceChildren(makeElement("h2", "Results & Grades"));

  if (role === "teacher") {
    panel.appendChild(
      makeElement(
        "p",
        "এই section থেকে examination result পরিচালনার ব্যবস্থা থাকবে।"
      )
    );

    const info = makeElement(
      "p",
      "Result save করতে server.js-এ Results API এবং database table থাকতে হবে।"
    );

    panel.appendChild(info);
  }

  loadFeatureData({
    endpoint,
    title: role === "student" ? "My Results & Grades" : "Results & Grades",
    emptyMessage: role === "student"
      ? "তোমার examination result এখনো প্রকাশ করা হয়নি।"
      : "এখনো কোনো examination result পাওয়া যায়নি।",
    requestId
  });
}


async function showStudentsTeachersInformationSection(
  requestId = sectionRequestId
) {
  if (getUserRole() !== "admin") return;

  const panel = $("dashboardProfile");
  if (!panel) return;

  panel.replaceChildren(
    makeElement("h2", "Students And Teachers Information")
  );

  const message = makeElement("p", "Choose Teacher or Student.");
  message.className = "message";

  panel.appendChild(message);

  const choice = document.createElement("select");
  addOptions(
    choice,
    ["Teacher", "Student"],
    "Choose Information Type"
  );

  panel.appendChild(choice);

  const content = makeElement("div", "");
  panel.appendChild(content);

  function feedback(text, type = "info") {
    message.textContent = text;
    message.className = `message ${type}`;
  }

  function isCurrentRequest() {
    return requestId === sectionRequestId &&
      $("dashboardProfile") === panel;
  }

  choice.onchange = async () => {
    content.replaceChildren();

    if (choice.value === "Teacher") {
      try {
        feedback("Teacher list loading...");

        const result = await apiRequest(
          "/api/admin/manage-users/teachers"
        );

        if (!isCurrentRequest()) return;

        const teachers = result.teachers || [];

        if (!teachers.length) {
          feedback("কোনো Teacher পাওয়া যায়নি।");
          return;
        }

        teachers.forEach((teacher) => {
          const card = makeElement("div", "");
          card.className = "detail-card";

          card.appendChild(
            makeElement("h3", teacher.fullName)
          );

          card.appendChild(
            makeElement("p", `Email: ${teacher.email || "—"}`)
          );

          card.appendChild(
            makeElement("p", `Subject: ${teacher.subject || "Not provided"}`)
          );

          content.appendChild(card);
        });

        feedback(`মোট ${teachers.length} জন Teacher পাওয়া গেছে।`, "success");

      } catch (error) {
        feedback(error.message || "Teacher list লোড করা যায়নি।", "error");
      }

      return;
    }

    if (choice.value === "Student") {
      const classSelect = document.createElement("select");
      const sectionSelect = document.createElement("select");

      addOptions(classSelect, [], "Choose Class");
      addOptions(sectionSelect, [], "Choose Section");

      sectionSelect.disabled = true;

      content.appendChild(classSelect);
      content.appendChild(sectionSelect);

      const studentList = makeElement("div", "");
      content.appendChild(studentList);

      try {
        feedback("Class list loading...");

        const result = await apiRequest(
          "/api/admin/manage-users/classes"
        );

        if (!isCurrentRequest()) return;

        const classes = (result.classes || [])
          .map(item => item.className)
          .filter(Boolean);

        addOptions(classSelect, classes, "Choose Class");

        feedback("প্রথমে Class নির্বাচন করো।");

      } catch (error) {
        feedback(error.message || "Class list লোড করা যায়নি।", "error");
        return;
      }

      classSelect.onchange = async () => {
        studentList.replaceChildren();
        sectionSelect.replaceChildren();

        addOptions(sectionSelect, [], "Choose Section");
        sectionSelect.disabled = true;

        if (!classSelect.value) return;

        try {
          feedback("Section list loading...");

          const result = await apiRequest(
            `/api/admin/manage-users/sections?className=${encodeURIComponent(classSelect.value)}`
          );

          if (!isCurrentRequest()) return;

          const sections = (result.sections || [])
            .map(item => item.section)
            .filter(Boolean);

          addOptions(sectionSelect, sections, "Choose Section");
          sectionSelect.disabled = false;

          feedback("এবার Section নির্বাচন করো।");

        } catch (error) {
          feedback(error.message || "Section লোড করা যায়নি।", "error");
        }
      };

      sectionSelect.onchange = async () => {
        studentList.replaceChildren();

        if (!classSelect.value || !sectionSelect.value) return;

        try {
          feedback("Student list loading...");

          const params = new URLSearchParams({
            className: classSelect.value,
            section: sectionSelect.value
          });

          const result = await apiRequest(
            `/api/admin/manage-users/students?${params.toString()}`
          );

          if (!isCurrentRequest()) return;

          const students = result.students || [];

          if (!students.length) {
            feedback("এই Class ও Section-এ কোনো Student নেই।");
            return;
          }

          students.forEach((student) => {
            const card = makeElement("div", "");
            card.className = "detail-card";

            const heading = makeElement(
              "h3",
              `${student.fullName} — Roll: ${student.rollNumber || "—"}`
            );

            const parent = makeElement(
              "p",
              `Parent Gmail: ${student.parentEmail || "Not provided"}`
            );

            const present = makeElement(
              "p",
              `Present: ${student.presentCount}`
            );

            const absent = makeElement(
              "p",
              `Absent: ${student.absentCount}`
            );

            const late = makeElement(
              "p",
              `Late: ${student.lateCount}`
            );

            const monthInput = document.createElement("input");
            monthInput.type = "month";

            const viewButton = createButton("View Monthly Attendance");

            const details = makeElement("div", "");

            viewButton.onclick = async () => {
              if (!monthInput.value) {
                feedback("একটি Month নির্বাচন করো।");
                return;
              }

              try {
                feedback("Monthly Attendance loading...");

                const attendance = await apiRequest(
                  `/api/admin/students/${student.id}/attendance?month=${encodeURIComponent(monthInput.value)}`
                );

                if (!isCurrentRequest()) return;

                details.replaceChildren();

                const summary = attendance.summary;

                details.appendChild(
                  makeElement("h4", `Attendance: ${attendance.month}`)
                );

                details.appendChild(
                  makeElement("p", `Total: ${summary.totalDays}`)
                );

                details.appendChild(
                  makeElement("p", `Present: ${summary.present}`)
                );

                details.appendChild(
                  makeElement("p", `Absent: ${summary.absent}`)
                );

                details.appendChild(
                  makeElement("p", `Late: ${summary.late}`)
                );

                if (!attendance.records.length) {
                  details.appendChild(
                    makeElement("p", "এই মাসে কোনো Attendance record নেই।")
                  );
                }

                attendance.records.forEach((record) => {
                  details.appendChild(
                    makeElement(
                      "p",
                      `${record.attendanceDate} — ${record.status}`
                    )
                  );
                });

                feedback("Monthly Attendance loaded successfully.", "success");

              } catch (error) {
                feedback(
                  error.message || "Monthly Attendance লোড করা যায়নি।",
                  "error"
                );
              }
            };

            card.appendChild(heading);
            card.appendChild(parent);
            card.appendChild(present);
            card.appendChild(absent);
            card.appendChild(late);
            card.appendChild(monthInput);
            card.appendChild(viewButton);
            card.appendChild(details);

            studentList.appendChild(card);
          });

          feedback(
            `মোট ${students.length} জন Student পাওয়া গেছে।`,
            "success"
          );

        } catch (error) {
          feedback(error.message || "Student list লোড করা যায়নি।", "error");
        }
      };
    }
  };

  setDashboardMessage("View Students And Teachers Information.");
}


async function showAdminExamsResultsSection(
  requestId = sectionRequestId
) {
  if (getUserRole() !== "admin") return;

  const panel = $("dashboardProfile");
  if (!panel) return;

  panel.replaceChildren(
    makeElement("h2", "Exams and Results")
  );

  const message = makeElement(
    "p",
    "প্রথমে Class নির্বাচন করো।"
  );
  message.className = "message";
  panel.appendChild(message);

  const classSelect = document.createElement("select");
  const sectionSelect = document.createElement("select");
  const studentSelect = document.createElement("select");

  addOptions(classSelect, [], "Choose Class");
  addOptions(sectionSelect, [], "Choose Section");
  addOptions(studentSelect, [], "Choose Student");

  sectionSelect.disabled = true;
  studentSelect.disabled = true;

  panel.appendChild(classSelect);
  panel.appendChild(sectionSelect);
  panel.appendChild(studentSelect);

  const resultsContainer = makeElement("div", "");
  panel.appendChild(resultsContainer);

  function feedback(text, type = "info") {
    message.textContent = text;
    message.className = `message ${type}`;
  }

  function isCurrentRequest() {
    return requestId === sectionRequestId &&
      $("dashboardProfile") === panel;
  }

  try {
    const result = await apiRequest(
      "/api/admin/manage-users/classes"
    );

    if (!isCurrentRequest()) return;

    const classes = (result.classes || [])
      .map(item => item.className)
      .filter(Boolean);

    addOptions(classSelect, classes, "Choose Class");

    feedback("প্রথমে Class নির্বাচন করো।");

  } catch (error) {
    feedback(error.message || "Class list লোড করা যায়নি।", "error");
    return;
  }

  classSelect.onchange = async () => {
    resultsContainer.replaceChildren();
    sectionSelect.replaceChildren();
    studentSelect.replaceChildren();

    addOptions(sectionSelect, [], "Choose Section");
    addOptions(studentSelect, [], "Choose Student");

    sectionSelect.disabled = true;
    studentSelect.disabled = true;

    if (!classSelect.value) return;

    try {
      feedback("Section loading...");

      const result = await apiRequest(
        `/api/admin/manage-users/sections?className=${encodeURIComponent(classSelect.value)}`
      );

      if (!isCurrentRequest()) return;

      const sections = (result.sections || [])
        .map(item => item.section)
        .filter(Boolean);

      addOptions(sectionSelect, sections, "Choose Section");
      sectionSelect.disabled = false;

      feedback("এবার Section নির্বাচন করো।");

    } catch (error) {
      feedback(error.message || "Section লোড করা যায়নি।", "error");
    }
  };

  sectionSelect.onchange = async () => {
    resultsContainer.replaceChildren();
    studentSelect.replaceChildren();

    addOptions(studentSelect, [], "Choose Student");
    studentSelect.disabled = true;

    if (!classSelect.value || !sectionSelect.value) return;

    try {
      feedback("Student list loading...");

      const params = new URLSearchParams({
        className: classSelect.value,
        section: sectionSelect.value
      });

      const result = await apiRequest(
        `/api/admin/manage-users/students?${params.toString()}`
      );

      if (!isCurrentRequest()) return;

      const students = result.students || [];

      students.forEach(student => {
        const option = document.createElement("option");
        option.value = student.id;
        option.textContent =
          `${student.fullName} — Roll: ${student.rollNumber || "—"}`;
        studentSelect.appendChild(option);
      });

      studentSelect.disabled = false;

      feedback(
        students.length
          ? `${students.length} জন Student পাওয়া গেছে। Student নির্বাচন করো।`
          : "এই Section-এ কোনো Student পাওয়া যায়নি।"
      );

    } catch (error) {
      feedback(error.message || "Student list লোড করা যায়নি।", "error");
    }
  };

  studentSelect.onchange = async () => {
    resultsContainer.replaceChildren();

    if (!studentSelect.value) return;

    try {
      feedback("Student results loading...");

      const result = await apiRequest(
        `/api/admin/students/${studentSelect.value}/results`
      );

      if (!isCurrentRequest()) return;

      const results = result.results || [];

      resultsContainer.appendChild(
        makeElement("h3", result.student.full_name + "'s Results")
      );

      if (!results.length) {
        resultsContainer.appendChild(
          makeElement("p", "এই Student-এর কোনো Result পাওয়া যায়নি।")
        );
        feedback("Results loaded successfully.", "success");
        return;
      }

      // Group results separately by exam
      const examGroups = new Map();

      results.forEach(item => {
        const key = item.examId
          ? `exam-${item.examId}`
          : `previous-${item.examName}`;

        if (!examGroups.has(key)) {
          examGroups.set(key, []);
        }

        examGroups.get(key).push(item);
      });

      examGroups.forEach((examResults) => {
        const first = examResults[0];

        const card = makeElement("div", "");
        card.className = "detail-card";

        card.appendChild(
          makeElement("h3", first.examName)
        );

        card.appendChild(
          makeElement("p", `Exam Type: ${first.examType}`)
        );

        const table = document.createElement("table");
        const header = document.createElement("tr");

        ["Subject", "Obtained", "Total", "Grade"].forEach(label => {
          const th = makeElement("th", label);
          header.appendChild(th);
        });

        table.appendChild(header);

        examResults.forEach(item => {
          const row = document.createElement("tr");

          [
            item.subject,
            item.marksObtained,
            item.totalMarks,
            item.grade || "—"
          ].forEach(value => {
            row.appendChild(makeElement("td", String(value)));
          });

          table.appendChild(row);

          if (item.remarks) {
            card.appendChild(
              makeElement("p", `Remarks (${item.subject}): ${item.remarks}`)
            );
          }
        });

        card.appendChild(table);
        resultsContainer.appendChild(card);
      });

      feedback("সব Results সফলভাবে লোড হয়েছে।", "success");

    } catch (error) {
      feedback(error.message || "Results লোড করা যায়নি।", "error");
    }
  };

  setDashboardMessage("View all students' exam results.");
}

/* ---------------- Class Routine ---------------- */

function showRoutineSection(requestId = sectionRequestId) {
  const role = getUserRole();

  // Admin can add and delete class routines.
  if (role === "admin") {
    showAdminRoutineManager(requestId);
    return;
  }

  // Student and Teacher can view their routines.
  const endpoint = role === "teacher"
    ? "/api/teacher/routine"
    : "/api/student/routine";

  loadFeatureData({
    endpoint,
    title: "Class Routine",
    emptyMessage: "এখনো কোনো class routine প্রকাশ করা হয়নি।",
    requestId
  });
}
async function showAdminRoutineManager(requestId) {
  const panel = $("dashboardProfile");
  const cards = $("dashboardCards");

  if (!panel) return;

  panel.replaceChildren();
  if (cards) cards.replaceChildren();

  panel.appendChild(makeElement("h2", "Class Routine Management"));

  const form = makeElement("form", "", "detail-card");
  const feedback = makeElement("p");

  function addField(labelText, name, type = "text", value = "") {
    const label = makeElement("label", labelText);
    const input = document.createElement("input");

    input.name = name;
    input.type = type;
    input.required = true;
    input.value = value;

    label.appendChild(input);
    form.appendChild(label);

    return input;
  }

  const classInput = addField("Class (e.g. Class 8)", "className");
  const sectionInput = addField("Section", "section");

  const groupLabel = makeElement("label", "Routine Group");
  const groupSelect = document.createElement("select");
  groupSelect.name = "routineGroup";
  groupSelect.required = true;

  addOptions(
    groupSelect,
    ["Monday-Wednesday", "Saturday And Thursday"],
    "Choose Routine Group"
  );

  groupLabel.appendChild(groupSelect);
  form.appendChild(groupLabel);

  const defaults = [
    ["Bangla", "09:00", "09:40"],
    ["English", "09:45", "10:25"],
    ["Mathematics", "10:30", "11:10"],
    ["Science", "11:15", "11:55"],
    ["ICT", "12:00", "12:40"],
    ["Religion", "13:00", "13:40"],
    ["Social Science", "13:45", "14:25"],
    ["Physical Education", "14:30", "15:10"]
  ];

  const periods = [];

  const heading = makeElement("h3", "Enter 8 Periods");
  form.appendChild(heading);

  defaults.forEach((item, index) => {
    const card = makeElement("div", "", "detail-card");

    card.appendChild(
      makeElement("h4", `Period ${index + 1}`)
    );

    const subjectLabel = makeElement("label", "Subject");
    const subject = document.createElement("input");
    subject.type = "text";
    subject.required = true;
    subject.value = item[0];
    subjectLabel.appendChild(subject);
    card.appendChild(subjectLabel);

    const startLabel = makeElement("label", "Start Time");
    const start = document.createElement("input");
    start.type = "time";
    start.required = true;
    start.value = item[1];
    startLabel.appendChild(start);
    card.appendChild(startLabel);

    const endLabel = makeElement("label", "End Time");
    const end = document.createElement("input");
    end.type = "time";
    end.required = true;
    end.value = item[2];
    endLabel.appendChild(end);
    card.appendChild(endLabel);

    periods.push({ subject, start, end });
    form.appendChild(card);
  });

  const saveButton = createButton("Save 8 Periods");
  saveButton.type = "submit";

  form.appendChild(saveButton);
  form.appendChild(feedback);
  panel.appendChild(form);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    feedback.textContent = "";

    const className = classInput.value.trim();
    const section = sectionInput.value.trim();
    const group = groupSelect.value;

    if (!className || !section || !group) {
      feedback.textContent = "Class, Section ও Routine Group নির্বাচন করো।";
      return;
    }

    for (let i = 0; i < periods.length; i++) {
      const p = periods[i];

      if (!p.subject.value.trim()) {
        feedback.textContent = `Period ${i + 1}-এর Subject লিখো।`;
        return;
      }

      if (p.start.value >= p.end.value) {
        feedback.textContent =
          `Period ${i + 1}: End Time অবশ্যই Start Time-এর পরে হতে হবে।`;
        return;
      }

      if (i > 0 && p.start.value < periods[i - 1].end.value) {
        feedback.textContent =
          `Period ${i + 1}-এর সময় আগের Period-এর সঙ্গে মিলে যাচ্ছে।`;
        return;
      }
    }

    const days = group === "Monday-Wednesday"
      ? ["Monday", "Tuesday", "Wednesday"]
      : ["Saturday", "Thursday"];

    setBusy(saveButton, true, "Saving...");

    try {
      // একই Class, Section ও Group-এর পুরোনো records মুছে
      // নতুন 8-period routine তৈরি করা হবে।
      const existingResult = await apiRequest("/api/admin/routine");

      const existing = Array.isArray(existingResult.routines)
        ? existingResult.routines
        : Array.isArray(existingResult.records)
          ? existingResult.records
          : [];

      const targetDays = new Set(days);

      const oldRecords = existing.filter((r) => {
        const rClass = r.className || r.class_name || r.studentClass;
        const rSection = r.section;
        const rDay = r.dayOfWeek || r.day || r.day_of_week;

        return rClass === className &&
          rSection === section &&
          targetDays.has(rDay);
      });

      for (const r of oldRecords) {
        await apiRequest(`/api/routine/${r.id}`, {
          method: "DELETE",
          body: JSON.stringify({})
        });
      }

      for (const day of days) {
        for (const p of periods) {
          await apiRequest("/api/routine", {
            method: "POST",
            body: JSON.stringify({
              className,
              section,
              dayOfWeek: day,
              startTime: p.start.value,
              endTime: p.end.value,
              subject: p.subject.value.trim(),
              room: "",
              teacherId: null
            })
          });
        }
      }

      feedback.textContent =
        `Routine saved! ${group} group-এর ${days.length} দিনের জন্য 8টি Period তৈরি হয়েছে।`;

      await refreshList();
    } catch (error) {
      feedback.textContent =
        `Save করা যায়নি: ${error.message}. Routine API ও server.js পরীক্ষা করতে হবে।`;
    } finally {
      setBusy(saveButton, false);
    }
  });

  async function refreshList() {
    const result = await apiRequest("/api/admin/routine");

    if (requestId !== sectionRequestId) return;

    const routines = Array.isArray(result.routines)
      ? result.routines
      : Array.isArray(result.records)
        ? result.records
        : [];

    const oldList = panel.querySelector(".routine-published-list");
    if (oldList) oldList.remove();

    const list = makeElement("div", "", "routine-published-list");
    list.appendChild(makeElement("h3", "Published Routines"));
const completeDeleteArea = makeElement("div", "", "detail-card");
completeDeleteArea.appendChild(
  makeElement("h4", "Delete Complete Class Routine")
);

const deleteClassInput = document.createElement("input");
deleteClassInput.placeholder = "Class (e.g. Class 8)";
deleteClassInput.required = true;
completeDeleteArea.appendChild(deleteClassInput);

const deleteSectionInput = document.createElement("input");
deleteSectionInput.placeholder = "Section (e.g. A)";
deleteSectionInput.required = true;
completeDeleteArea.appendChild(deleteSectionInput);

const deleteAllButton = createButton("Delete Complete Routine");

deleteAllButton.addEventListener("click", async () => {
  const className = deleteClassInput.value.trim();
  const section = deleteSectionInput.value.trim();

  if (!className || !section) {
    feedback.textContent = "Class ও Section দুটোই লিখতে হবে।";
    return;
  }

  const confirmed = confirm(
    `Class: ${className}\nSection: ${section}\n\nএই Class ও Section-এর সব Routine মুছে ফেলবে। নিশ্চিত?`
  );

  if (!confirmed) return;

  try {
    setBusy(deleteAllButton, true, "Deleting...");

    const result = await apiRequest("/api/routine/class-section", {
      method: "DELETE",
      body: JSON.stringify({ className, section })
    });

    feedback.textContent = result.message;
    await refreshList();
  } catch (error) {
    feedback.textContent = `Delete করা যায়নি: ${error.message}`;
  } finally {
    setBusy(deleteAllButton, false);
  }
});

completeDeleteArea.appendChild(deleteAllButton);
list.appendChild(completeDeleteArea);
    if (!routines.length) {
      list.appendChild(makeElement("p", "এখনো কোনো Routine নেই।"));
    } else {
      routines.forEach((r) => {
        const card = makeElement("article", "", "detail-card");
        const className = r.className || r.class_name || r.studentClass || "Class";
        const day = r.dayOfWeek || r.day || r.day_of_week || "";
        const start = r.startTime || r.start_time || "";
        const end = r.endTime || r.end_time || "";

        card.appendChild(
          makeElement("h4", `${className} — ${r.subject || "Subject"}`)
        );
        card.appendChild(
          makeElement("p", `${r.section || ""} | ${day} | ${start}–${end}`)
        );

        const deleteButton = createButton("Delete Period");
        deleteButton.addEventListener("click", async () => {
          if (!confirm("এই Period মুছে ফেলতে চাও?")) return;

          try {
            await apiRequest(`/api/routine/${r.id}`, {
              method: "DELETE",
              body: JSON.stringify({})
            });

            await refreshList();
          } catch (error) {
            feedback.textContent = error.message;
          }
        });


        card.appendChild(deleteButton);
        list.appendChild(card);
      });
    }

    panel.appendChild(list);
  }

  try {
    await refreshList();
    setDashboardMessage("Manage your school's class routines.");
  } catch (error) {
    feedback.textContent = error.message;
  }
}

/* ---------------- Assignments ---------------- */

function showAssignmentsSection(requestId = sectionRequestId) {
  const role = getUserRole();

  const endpoint = role === "teacher"
    ? "/api/teacher/assignments"
    : role === "admin"
      ? "/api/admin/assignments"
      : "/api/student/assignments";

  const panel = $("dashboardProfile");

  if (panel && role === "teacher") {
    panel.replaceChildren(
      makeElement("h2", "Assignments"),
      makeElement(
        "p",
        "Teacher assignments পরিচালনা করতে backend-এ assignment API থাকতে হবে।"
      )
    );
  }

  loadFeatureData({
    endpoint,
    title: "Assignments",
    emptyMessage: "এখনো কোনো assignment প্রকাশ করা হয়নি।",
    requestId
  });
}



/* ---------------- School Notices ---------------- */

async function showNoticesSection(requestId = sectionRequestId) {
  const panel = $("dashboardProfile");
  if (!panel) return;

  panel.replaceChildren(makeElement("h2", "School Notices"));

const isAdmin = getUserRole() === "admin";

  // Admin-only notice publishing form
  if (isAdmin) {
    const form = document.createElement("form");
    form.className = "notice-form";

    
    const titleLabel = makeElement("label", "Notice Title");
    const titleInput = document.createElement("input");
    titleInput.type = "text";
    titleInput.name = "title";
    titleInput.placeholder = "Enter notice title";
    titleInput.maxLength = 150;
    titleInput.required = true;

    const imageLabel = makeElement("label", "Upload Notice Picture");
    const imageInput = document.createElement("input");
    imageInput.type = "file";
    imageInput.name = "noticeImage";
    imageInput.accept = "image/jpeg,image/png,image/webp";
    imageInput.required = true;

    const audienceLabel = makeElement(
      "label",
      "Who can see this notice?"
    );

    const audienceSelect = document.createElement("select");
    audienceSelect.name = "audience";

    [
      { value: "all", text: "Everyone" },
      { value: "student", text: "Students only" },
      { value: "teacher", text: "Teachers only" }
    ].forEach(optionData => {
      const option = document.createElement("option");
      option.value = optionData.value;
      option.textContent = optionData.text;
      audienceSelect.appendChild(option);
    });

    const publishButton = makeElement("button", "Publish Notice");
    publishButton.type = "submit";

    form.append(
      titleLabel,
      titleInput,
      imageLabel,
      imageInput,
      audienceLabel,
      audienceSelect,
      publishButton
    );

    form.addEventListener("submit", async event => {
      event.preventDefault();

      if (requestId !== sectionRequestId) return;

      publishButton.disabled = true;
      publishButton.textContent = "Publishing...";

      try {
 const noticeFormData = new FormData();

noticeFormData.append("title", titleInput.value.trim());
noticeFormData.append("audience", audienceSelect.value);

if (!imageInput.files || imageInput.files.length === 0) {
  setDashboardMessage("প্রথমে Notice-এর ছবি নির্বাচন করো।");
  publishButton.disabled = false;
  publishButton.textContent = "Publish Notice";
  return;
}

noticeFormData.append("noticeImage", imageInput.files[0]);

const response = await apiRequest("/api/notices", {
  method: "POST",
  body: noticeFormData
});

        if (requestId !== sectionRequestId) return;

        setDashboardMessage(
          response.message || "Notice published successfully."
        );

        await showNoticesSection(requestId);
      } catch (error) {
        setDashboardMessage(error.message || "Notice publish করা যায়নি।");
        publishButton.disabled = false;
        publishButton.textContent = "Publish Notice";
      }
    });

    panel.appendChild(form);
  }

  const listHeading = makeElement("h3", "Published Notices");
  panel.appendChild(listHeading);

  try {
    const result = await apiRequest("/api/notices");

    if (requestId !== sectionRequestId) return;

    const notices = Array.isArray(result.notices) ? result.notices : [];

    if (!notices.length) {
      panel.appendChild(
        makeElement("p", "এখনো কোনো school notice প্রকাশ করা হয়নি।")
      );
      setDashboardMessage("School Notices: no notices yet.");
      return;
    }

    notices.forEach(notice => {
      const card = makeElement("article", "");
      card.className = "notice-card";

      card.appendChild(makeElement("h3", notice.title));

if (notice.imageFilename) {
  const noticeImage = document.createElement("img");

  noticeImage.alt = notice.title || "School Notice";
  noticeImage.loading = "lazy";
  noticeImage.style.maxWidth = "100%";
  noticeImage.style.height = "auto";
  noticeImage.style.display = "block";
  noticeImage.style.marginTop = "12px";
  noticeImage.style.borderRadius = "8px";

  (async () => {
    try {
      const token = sessionStorage.getItem("authToken");

      const imageResponse = await fetch(
        `/api/notice-images/${encodeURIComponent(notice.imageFilename)}`,
        {
          headers: token
            ? { Authorization: `Bearer ${token}` }
            : {}
        }
      );

      if (!imageResponse.ok) {
       throw new Error(
  `Notice image request failed: ${imageResponse.status}`
      );
      }
      const imageBlob = await imageResponse.blob();
      const imageUrl = URL.createObjectURL(imageBlob);

      noticeImage.addEventListener("load", () => {
        URL.revokeObjectURL(imageUrl);
      }, { once: true });

      noticeImage.addEventListener("error", () => {
        URL.revokeObjectURL(imageUrl);
        noticeImage.alt = "Notice image could not be displayed.";
      }, { once: true });

      noticeImage.src = imageUrl;

    } catch (error) {
      console.error("Notice image error:", error);
      noticeImage.alt = "Notice image could not be loaded.";
    }
  })();

  card.appendChild(noticeImage);
}


      if (notice.createdBy) {
        card.appendChild(
          makeElement("small", `Published by: ${notice.createdBy}`)
        );
      } else if (notice.author) {
        card.appendChild(
          makeElement("small", `Published by: ${notice.author}`)
        );
      }

      if (notice.createdAt) {
        card.appendChild(
          makeElement("small", ` Published: ${notice.createdAt}`)
        );
      }

      if (isAdmin) {
        const deleteButton = makeElement("button", "Delete Notice");
        deleteButton.type = "button";

        deleteButton.addEventListener("click", async () => {
          if (!window.confirm("এই notice-টি মুছে ফেলতে চাও?")) return;

          deleteButton.disabled = true;

          try {
            const response = await apiRequest(
              `/api/notices/${notice.id}`,
              { method: "DELETE" }
            );

            if (requestId !== sectionRequestId) return;

            setDashboardMessage(
              response.message || "Notice deleted successfully."
            );

            await showNoticesSection(requestId);
          } catch (error) {
            setDashboardMessage(error.message || "Notice মুছতে সমস্যা হয়েছে।");
            deleteButton.disabled = false;
          }
        });

        card.appendChild(deleteButton);
      }
 

      panel.appendChild(card);
    });

    setDashboardMessage(`School Notices: ${notices.length} notice(s).`);
  } catch (error) {
    if (requestId !== sectionRequestId) return;

    panel.appendChild(
      makeElement("p", "School Notices লোড করা যায়নি।")
    );
    panel.appendChild(makeElement("small", error.message));
    setDashboardMessage("School Notices is currently unavailable.");
  }
}

async function showRoutineSection(requestId = sectionRequestId) {
  const panel = $("dashboardProfile");
  if (!panel) return;

  panel.replaceChildren(makeElement("h2", "Class Routine"));

  const isAdmin = getUserRole() === "admin";

  // Admin-only routine upload form
  if (isAdmin) {
    const form = document.createElement("form");
    form.className = "notice-form";

    const classLabel = makeElement("label", "Select Class");
    const classSelect = document.createElement("select");
    classSelect.name = "className";
    classSelect.required = true;

    const classPlaceholder = document.createElement("option");
    classPlaceholder.value = "";
    classPlaceholder.textContent = "Choose Class";
    classPlaceholder.disabled = true;
    classPlaceholder.selected = true;
    classSelect.appendChild(classPlaceholder);

    [
      "Class 5",
      "Class 6",
      "Class 7",
      "Class 8",
      "Class 9",
      "Class 10"
    ].forEach(className => {
      const option = document.createElement("option");
      option.value = className;
      option.textContent = className;
      classSelect.appendChild(option);
    });

    const sectionLabel = makeElement("label", "Select Section");
    const sectionSelect = document.createElement("select");
    sectionSelect.name = "section";
    sectionSelect.required = true;

    const sectionPlaceholder = document.createElement("option");
    sectionPlaceholder.value = "";
    sectionPlaceholder.textContent = "Choose Section";
    sectionPlaceholder.disabled = true;
    sectionPlaceholder.selected = true;
    sectionSelect.appendChild(sectionPlaceholder);

    ["A", "B", "C", "D"].forEach(sectionName => {
      const option = document.createElement("option");
      option.value = sectionName;
      option.textContent = `Section ${sectionName}`;
      sectionSelect.appendChild(option);
    });

    const imageLabel = makeElement("label", "Upload Routine Picture");
    const imageInput = document.createElement("input");
    imageInput.type = "file";
    imageInput.name = "routineImage";
    imageInput.accept = "image/jpeg,image/png";
    imageInput.required = true;

    const publishButton = makeElement("button", "Publish Routine");
    publishButton.type = "submit";

    form.append(
      classLabel,
      classSelect,
      sectionLabel,
      sectionSelect,
      imageLabel,
      imageInput,
      publishButton
    );

    form.addEventListener("submit", async event => {
      event.preventDefault();

      if (requestId !== sectionRequestId) return;

      if (!imageInput.files || imageInput.files.length === 0) {
        setDashboardMessage("প্রথমে Routine-এর ছবি নির্বাচন করো।");
        return;
      }

      publishButton.disabled = true;
      publishButton.textContent = "Publishing...";

      try {
        const routineFormData = new FormData();

        routineFormData.append("className", classSelect.value);
        routineFormData.append("section", sectionSelect.value);
        routineFormData.append("routineImage", imageInput.files[0]);

        const response = await apiRequest("/api/routines", {
          method: "POST",
          body: routineFormData
        });

        if (requestId !== sectionRequestId) return;

        setDashboardMessage(
          response.message || "Routine published successfully."
        );

        await showRoutineSection(requestId);
      } catch (error) {
        setDashboardMessage(
          error.message || "Routine publish করা যায়নি।"
        );

        publishButton.disabled = false;
        publishButton.textContent = "Publish Routine";
      }
    });

    panel.appendChild(form);
  }

  panel.appendChild(makeElement("h3", "Published Class Routines"));

  try {
    const result = await apiRequest("/api/routines");

    if (requestId !== sectionRequestId) return;

    const routines = Array.isArray(result.routines)
      ? result.routines
      : [];

    if (!routines.length) {
      panel.appendChild(
        makeElement("p", "এখনো কোনো Class Routine প্রকাশ করা হয়নি।")
      );

      setDashboardMessage("No class routines available.");
      return;
    }

  
routines.forEach(routine => {
  const card = makeElement("article", "");
  card.className = "notice-card";

  card.appendChild(
    makeElement(
      "h3",
      `${routine.className} - Section ${routine.section}`
    )
  );

  if (routine.imageFilename) {
    const routineImage = document.createElement("img");

   (async () => {
  try {
    const token = sessionStorage.getItem("authToken");

    const imageResponse = await fetch(
      `/api/routine-images/${encodeURIComponent(
        routine.imageFilename
      )}`,
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {}
      }
    );

    if (!imageResponse.ok) {
      throw new Error("Routine image could not be loaded.");
    }

    const imageBlob = await imageResponse.blob();
    const imageUrl = URL.createObjectURL(imageBlob);

    routineImage.src = imageUrl;

    routineImage.addEventListener("load", () => {
      URL.revokeObjectURL(imageUrl);
    }, { once: true });

  } catch (error) {
    console.error("Routine image error:", error);
    routineImage.alt = "Routine image could not be loaded.";
  }
})();

    routineImage.alt =
      `${routine.className} Section ${routine.section} Routine`;

    routineImage.loading = "lazy";
    routineImage.style.maxWidth = "100%";
    routineImage.style.height = "auto";
    routineImage.style.display = "block";
    routineImage.style.marginTop = "12px";
    routineImage.style.borderRadius = "8px";

    card.appendChild(routineImage);
  }

  if (routine.createdAt) {
    card.appendChild(
      makeElement("small", `Published: ${routine.createdAt}`)
    );
  }

  // Admin-only Delete Button
  if (isAdmin) {
    const deleteButton = makeElement("button", "Delete Routine");
    deleteButton.type = "button";

    deleteButton.addEventListener("click", async () => {
      if (!window.confirm(
        `${routine.className} - Section ${routine.section} এর Routine মুছে ফেলতে চাও?`
      )) {
        return;
      }

      deleteButton.disabled = true;
      deleteButton.textContent = "Deleting...";

      try {
        const response = await apiRequest(
          `/api/routines/${routine.id}`,
          { method: "DELETE" }
        );

        if (requestId !== sectionRequestId) return;

        setDashboardMessage(
          response.message || "Routine deleted successfully."
        );

        await showRoutineSection(requestId);
      } catch (error) {
        setDashboardMessage(
          error.message || "Routine delete করা যায়নি।"
        );

        deleteButton.disabled = false;
        deleteButton.textContent = "Delete Routine";
      }
    });

    card.appendChild(deleteButton);
  }

  panel.appendChild(card);
});

    setDashboardMessage(
      `Class Routine: ${routines.length} routine(s).`
    );
  } catch (error) {
    if (requestId !== sectionRequestId) return;

    panel.appendChild(
      makeElement("p", "Class Routine লোড করা যায়নি।")
    );

    panel.appendChild(makeElement("small", error.message));

    setDashboardMessage("Class Routine is currently unavailable.");
  }
}


/* ---------------- Logout ---------------- */
async function logoutUser() {
  const buttons = [
    $("logoutButton"),
    $("logoutBtn"),
    $("topLogoutBtn")
  ].filter(Boolean);

  buttons.forEach((button) => {
    button.disabled = true;
  });

  try {
    await apiRequest("/api/logout", {
      method: "POST",
      body: JSON.stringify({})
    });

    sessionStorage.removeItem("authToken");

    currentUser = null;
    sectionRequestId++;

    setVisible(dashboard, false);
    setVisible(authArea, true);

    document.querySelectorAll(".auth-layout").forEach((element) => {
      setVisible(element, true);
    });

    loginForm?.reset();
    registerForm?.reset();

    clearPanel();
    updateRoleFields();
    showLogin();

    showMessage("Logout successful.", "success", "login");

  } catch (error) {
    showMessage(error.message, "error", "login");

  } finally {
    buttons.forEach((button) => {
      button.disabled = false;
    });
  }
}

$("logoutButton")?.addEventListener("click", logoutUser);
$("logoutBtn")?.addEventListener("click", logoutUser);
$("topLogoutBtn")?.addEventListener("click", logoutUser);
/* ---------------- Footer year ---------------- */

setText("year", new Date().getFullYear());
setText("authYear", new Date().getFullYear());

/* ---------------- Restore existing session ---------------- */

async function restoreSession() {
  updateRoleFields();
  showLogin();

  try {
    const result = await apiRequest("/api/me");

    if (result.user) {
      showDashboard(result.user);
    }
  } catch {
    // No active session; keep login visible.
  }
}

restoreSession();

/* ---------- Teacher Assignment Form ---------- */

function renderProfile() {
  const profile = $("dashboardProfile");
  const cards = $("dashboardCards");

  if (!profile || !currentUser) return;

  profile.replaceChildren();

  if (cards) {
    cards.replaceChildren();
  }

  profile.appendChild(makeElement("h2", "My Profile"));

  const details = [
    ["Full Name", getUserName()],
    ["Email", currentUser.email],
    ["Role", currentUser.role]
  ];

if (getUserRole() === "student") {
  if (currentUser.graduationStatus === "Graduated") {
    details.push(["Status", "Graduated"]);
  } else {
    details.push(
      ["Class", currentUser.studentClass || currentUser.student_class],
      ["Section", currentUser.section],
      ["Roll Number", currentUser.rollNumber || currentUser.roll_number],
      ["Mentor", currentUser.mentor],
      ["Parent / Guardian Gmail", currentUser.parentEmail || currentUser.parent_email]
    );
  }
}

  if (getUserRole() === "teacher") {
    details.push(["Subject", currentUser.subject]);
  }

  details.forEach(([label, value]) => {
    const item = makeElement("div", "", "detail-card");

    item.append(
      makeElement("strong", label),
      makeElement("p", value || "Not provided")
    );

    profile.appendChild(item);
  });

  setDashboardMessage("Here is your profile information.");
}

function showDeleteAccountSection() {
  const profile = $("dashboardProfile");
  const cards = $("dashboardCards");

  if (!profile || !currentUser) return;

  profile.replaceChildren();
  if (cards) cards.replaceChildren();

  profile.appendChild(makeElement("h2", "Delete Account"));

  profile.appendChild(
    makeElement(
      "p",
      "Warning: Deleting your account may permanently remove access to your school portal."
    )
  );

  const form = document.createElement("form");
  form.className = "edit-information-form";

  const passwordLabel = makeElement("label", "Enter your current password");
  const passwordInput = document.createElement("input");

  passwordInput.type = "password";
  passwordInput.name = "password";
  passwordInput.autocomplete = "current-password";
  passwordInput.required = true;
  passwordInput.id = "deleteAccountPassword";

  passwordLabel.htmlFor = passwordInput.id;

  const confirmLabel = document.createElement("label");
  const confirmCheckbox = document.createElement("input");

  confirmCheckbox.type = "checkbox";
  confirmCheckbox.required = true;

  confirmLabel.append(
    confirmCheckbox,
    document.createTextNode(" I understand that this action cannot be undone.")
  );

  const deleteButton = createButton("Permanently Delete Account");
  deleteButton.type = "submit";

  form.append(passwordLabel, passwordInput, confirmLabel, deleteButton);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!confirmCheckbox.checked) return;

    const confirmed = window.confirm(
      "Are you absolutely sure you want to delete your account?"
    );

    if (!confirmed) return;

    deleteButton.disabled = true;
    setDashboardMessage("Deleting account...");

    try {
      await apiRequest("/api/delete-account", {
        method: "POST",
        body: JSON.stringify({
          password: passwordInput.value
        })
      });
                 sessionStorage.removeItem("authToken");

      currentUser = null;
      window.currentUser = null;

      window.location.reload();

      window.location.reload();
    } catch (error) {
      setDashboardMessage(
        error.message || "Could not delete your account."
      );
      deleteButton.disabled = false;
    }
  });

  profile.appendChild(form);
  setDashboardMessage("Confirm your password before deleting your account.");
}

async function renderAssignments() {
  const profile = $("dashboardProfile");
  const cards = $("dashboardCards");

  if (!profile) {
    console.error("dashboardProfile element not found.");
    return;
  }

  profile.replaceChildren();
  if (cards) cards.replaceChildren();

  profile.appendChild(makeElement("h2", "My Assignments"));

  profile.appendChild(
    makeElement("p", "Loading assignments...")
  );

  try {
    const result = await apiRequest("/api/assignments", {
      method: "GET"
    });

    profile.replaceChildren();
    profile.appendChild(makeElement("h2", "My Assignments"));

    const assignments = Array.isArray(result)
      ? result
      : result.assignments || result.data || [];

    if (assignments.length === 0) {
      profile.appendChild(
        makeElement("p", "No assignments available yet.")
      );
      return;
    }

    assignments.forEach((assignment) => {
      const card = makeElement("div", "", "detail-card");

      card.appendChild(
        makeElement("h3", assignment.title || "Untitled Assignment")
      );

      if (assignment.subject) {
        card.appendChild(
          makeElement("p", `Subject: ${assignment.subject}`)
        );
      }

      if (assignment.className || assignment.class_name) {
        card.appendChild(
          makeElement(
            "p",
            `Class: ${assignment.className || assignment.class_name}`
          )
        );
      }

      if (assignment.section) {
        card.appendChild(
          makeElement("p", `Section: ${assignment.section}`)
        );
      }

      if (assignment.description) {
        card.appendChild(
          makeElement("p", assignment.description)
        );
      }

      if (assignment.dueDate || assignment.due_date) {
        card.appendChild(
          makeElement(
            "p",
            `Due date: ${assignment.dueDate || assignment.due_date}`
          )
        );
      }

      profile.appendChild(card);
    });

    setDashboardMessage("Assignments loaded successfully.");
  } catch (error) {
    console.error("Assignments loading error:", error);

    profile.replaceChildren();
    profile.appendChild(makeElement("h2", "My Assignments"));
    profile.appendChild(
      makeElement(
        "p",
        error.message || "Could not load assignments. Please try again."
      )
    );
  }
}


/* =====================================================
   ADMIN: DELETE STUDENTS & TEACHERS
===================================================== */

async function showManageUsersSection() {
  // Admin ছাড়া কেউ এই section ব্যবহার করতে পারবে না।
  if (getUserRole() !== "admin") return;

  const section = $("manageUsersSection");
  const typeSelect = $("manageUserType");
  const classSelect = $("manageStudentClass");
  const sectionSelect = $("manageStudentSection");
  const filterFields = $("studentFilterFields");
  const list = $("manageUsersList");
  const message = $("manageUsersMessage");

  if (
    !section ||
    !typeSelect ||
    !classSelect ||
    !sectionSelect ||
    !filterFields ||
    !list ||
    !message
  ) {
    setDashboardMessage(
      "Manage Users HTML পাওয়া যায়নি। index.html পরীক্ষা করো।"
    );
    return;
  }

  setVisible(section, true);
  typeSelect.value = "";
  classSelect.replaceChildren();
  sectionSelect.replaceChildren();
  list.replaceChildren();
  message.textContent = "";

  addOptions(classSelect, [], "Choose class");
  addOptions(sectionSelect, [], "Choose section");
  sectionSelect.disabled = true;

  function showFeedback(text, type = "info") {
    message.textContent = text;
    message.className = `message ${type}`;
  }

  function clearList() {
    list.replaceChildren();
  }

  function createTable(headers, records, onDelete) {
    const table = document.createElement("table");
    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");

    headers.forEach((header) => {
      headerRow.appendChild(makeElement("th", header));
    });

    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");

    records.forEach((record) => {
      const row = document.createElement("tr");

      record.cells.forEach((value) => {
        row.appendChild(makeElement("td", value || "—"));
      });

      const actionCell = document.createElement("td");
      const deleteButton = createButton(
        "Delete",
        "danger-btn"
      );

      deleteButton.addEventListener("click", async () => {
        const confirmed = window.confirm(
          `সতর্কতা: "${record.name}" account এবং এর সঙ্গে সম্পর্কিত records স্থায়ীভাবে মুছে যাবে।\n\nতুমি কি নিশ্চিত?`
        );

        if (!confirmed) return;

        setBusy(deleteButton, true, "Deleting...");
        showFeedback("Account মুছে ফেলা হচ্ছে...", "info");

        try {
          const result = await apiRequest(
            `/api/admin/manage-users/${encodeURIComponent(record.id)}`,
            { method: "DELETE" }
          );

          showFeedback(
            result.message || "Account সফলভাবে মুছে ফেলা হয়েছে।",
            "success"
          );

          await loadUsers();
        } catch (error) {
          showFeedback(error.message, "error");
        } finally {
          setBusy(deleteButton, false);
        }
      });

      actionCell.appendChild(deleteButton);
      row.appendChild(actionCell);
      tbody.appendChild(row);
    });

    table.appendChild(tbody);
    list.appendChild(table);
  }

  async function loadClasses() {
    const result = await apiRequest(
      "/api/admin/manage-users/classes"
    );

    const classes = (result.classes || [])
      .map((item) => item.className)
      .filter(Boolean);

    addOptions(classSelect, classes, "Choose class");
  }

  async function loadSections() {
    const className = classSelect.value;

    clearList();
    addOptions(sectionSelect, [], "Choose section");
    sectionSelect.disabled = true;

    if (!className) return;

    const result = await apiRequest(
      `/api/admin/manage-users/sections?className=${encodeURIComponent(className)}`
    );

    const sections = (result.sections || [])
      .map((item) => item.section)
      .filter(Boolean);

    addOptions(sectionSelect, sections, "Choose section");
    sectionSelect.disabled = false;
  }

  async function loadUsers() {
    clearList();

    const type = typeSelect.value;

    if (!type) {
      showFeedback("প্রথমে account type নির্বাচন করো।");
      return;
    }

    try {
      if (type === "teacher") {
        showFeedback("Teacher list লোড হচ্ছে...");

        const result = await apiRequest(
          "/api/admin/manage-users/teachers"
        );

        const teachers = result.teachers || [];

        if (!teachers.length) {
          showFeedback("কোনো teacher account পাওয়া যায়নি।");
          return;
        }

        createTable(
          ["Name", "Email", "Subject", "Action"],
          teachers.map((teacher) => ({
            id: teacher.id,
            name: teacher.fullName,
            cells: [
              teacher.fullName,
              teacher.email,
              teacher.subject
            ]
          }))
        );

        showFeedback(
          `মোট ${teachers.length} জন teacher পাওয়া গেছে।`,
          "success"
        );

        return;
      }

      if (type === "student") {
        if (!classSelect.value || !sectionSelect.value) {
          showFeedback("Class ও Section নির্বাচন করো।");
          return;
        }

        showFeedback("Student list লোড হচ্ছে...");

        const params = new URLSearchParams({
          className: classSelect.value,
          section: sectionSelect.value
        });

        const result = await apiRequest(
          `/api/admin/manage-users/students?${params.toString()}`
        );

        const students = result.students || [];

        if (!students.length) {
          showFeedback("এই Class ও Section-এ কোনো student নেই।");
          return;
        }

        createTable(
          ["Name", "Email", "Class", "Section", "Roll", "Action"],
          students.map((student) => ({
            id: student.id,
            name: student.fullName,
            cells: [
              student.fullName,
              student.email,
              student.studentClass,
              student.section,
              student.rollNumber
            ]
          }))
        );

        showFeedback(
          `মোট ${students.length} জন student পাওয়া গেছে।`,
          "success"
        );
      }
    } catch (error) {
      showFeedback(error.message, "error");
    }
  }

  typeSelect.onchange = async () => {
    clearList();
    message.textContent = "";

    const isStudent = typeSelect.value === "student";

    setVisible(filterFields, isStudent);

    if (isStudent) {
      try {
        await loadClasses();
        showFeedback("Class ও Section নির্বাচন করো।");
      } catch (error) {
        showFeedback(error.message, "error");
      }
    } else if (typeSelect.value === "teacher") {
      await loadUsers();
    }
  };

  classSelect.onchange = async () => {
    try {
      await loadSections();
      clearList();
      showFeedback("Section নির্বাচন করো।");
    } catch (error) {
      showFeedback(error.message, "error");
    }
  };

  sectionSelect.onchange = loadUsers;

  setDashboardMessage("Manage student and teacher accounts.");
}

function fillSelect(select, items, placeholder) {
  if (!select) return;

  select.innerHTML = "";

  const firstOption = document.createElement("option");
  firstOption.value = "";
  firstOption.textContent = placeholder;
  select.appendChild(firstOption);

  items.forEach((item) => {
    const option = document.createElement("option");

    if (typeof item === "string") {
      option.value = item;
      option.textContent = item;
    } else {
      option.value = item.value;
      option.textContent = item.label;
    }

    select.appendChild(option);
  });
}
/* =====================================================
   ADMIN: PROMOTE STUDENTS
===================================================== */
async function showPromoteStudentsSection() {
  if (getUserRole() !== "admin") return;

  const section = $("promoteStudentsSection");
  const fromClass = $("promoteFromClass");
  const sectionSelect = $("promoteSection");
  const toClass = $("promoteToClass");
  const message = $("promoteStudentsMessage");
  const list = $("promoteStudentsList");
  const promoteButton = $("promoteStudentsButton");

  if (
    !section ||
    !fromClass ||
    !sectionSelect ||
    !toClass ||
    !message ||
    !list ||
    !promoteButton
  ) {
    setDashboardMessage("Promotion HTML পাওয়া যায়নি।");
    return;
  }

  setVisible(section, true);

  fromClass.replaceChildren();
  sectionSelect.replaceChildren();
  toClass.replaceChildren();
  list.replaceChildren();

  sectionSelect.disabled = true;
  toClass.disabled = true;
  promoteButton.disabled = true;

  function feedback(text, type = "info") {
    message.textContent = text;
    message.className = `message ${type}`;
  }

  function clearStudents() {
    list.replaceChildren();
    promoteButton.disabled = true;
  }

  // Load available classes.
  try {
    feedback("Class list লোড হচ্ছে...");

    const result = await apiRequest(
      "/api/admin/manage-users/classes"
    );

    const classes = (result.classes || [])
      .map((item) => item.className)
      .filter(Boolean)
      .filter((name) => {
        const number = Number(name.replace(/\D/g, ""));
        return number >= 5 && number <= 10;
      });

    fillSelect(fromClass, classes, "Choose current class");

    feedback("Current class নির্বাচন করো।");
  } catch (error) {
    feedback(error.message || "Class list লোড করা যায়নি।", "error");
    return;
  }

  // When current class changes.
  fromClass.onchange = async () => {
    clearStudents();

    const currentNumber = Number(
      fromClass.value.replace(/\D/g, "")
    );

    fillSelect(sectionSelect, [], "Choose section");
    sectionSelect.disabled = true;

    const nextClass =
      currentNumber >= 5 && currentNumber < 10
        ? `Class ${currentNumber + 1}`
        : "";

    if (currentNumber === 10) {
      fillSelect(
        toClass,
        [],
        "Class 10 students will graduate"
      );

      toClass.disabled = true;
    } else {
      fillSelect(
        toClass,
        [nextClass],
        "Choose destination class"
      );

      toClass.value = nextClass;
      toClass.disabled = false;
    }

    if (!fromClass.value) {
      feedback("Current class নির্বাচন করো।");
      return;
    }

    try {
      feedback("Section list লোড হচ্ছে...");

      const result = await apiRequest(
        `/api/admin/manage-users/sections?className=${encodeURIComponent(fromClass.value)}`
      );

      const sections = (result.sections || [])
        .map((item) => item.section)
        .filter(Boolean);

      fillSelect(sectionSelect, sections, "Choose section");
      sectionSelect.disabled = false;

      feedback(
        currentNumber === 10
          ? "Section নির্বাচন করো। Class 10 students Graduated হবে।"
          : "Section নির্বাচন করো।"
      );
    } catch (error) {
      feedback(error.message || "Section লোড করা যায়নি।", "error");
    }
  };

  // When section changes, load students.
  sectionSelect.onchange = async () => {
    clearStudents();

    if (!fromClass.value || !sectionSelect.value) {
      feedback("Class ও Section নির্বাচন করো।");
      return;
    }

    try {
      feedback("Student list লোড হচ্ছে...");

      const params = new URLSearchParams({
        className: fromClass.value,
        section: sectionSelect.value
      });

      const result = await apiRequest(
        `/api/admin/manage-users/students?${params.toString()}`
      );

      const students = result.students || [];

      if (!students.length) {
        feedback("এই Class ও Section-এ কোনো student নেই।");
        return;
      }

      students.forEach((student) => {
        const label = document.createElement("label");
        label.className = "promote-student-item";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "promote-student-checkbox";
        checkbox.value = student.id;

        const studentName = document.createElement("span");
        studentName.textContent =
          `${student.fullName} — Roll: ${student.rollNumber || "—"}`;

        checkbox.addEventListener("change", () => {
          promoteButton.disabled =
            !list.querySelector(".promote-student-checkbox:checked");
        });

        label.appendChild(checkbox);
        label.appendChild(studentName);
        list.appendChild(label);
      });

      feedback(
        `মোট ${students.length} জন student পাওয়া গেছে।`,
        "success"
      );
    } catch (error) {
      feedback(error.message || "Student list লোড করা যায়নি।", "error");
    }
  };

  // Promote selected students.
  promoteButton.onclick = async () => {
    const selectedIds = Array.from(
      list.querySelectorAll(".promote-student-checkbox:checked")
    ).map((checkbox) => Number(checkbox.value));

    if (selectedIds.length === 0) {
      feedback("কমপক্ষে একজন student নির্বাচন করো।");
      return;
    }

    const isGraduation = fromClass.value === "Class 10";

    if (
      !fromClass.value ||
      !sectionSelect.value ||
      (!isGraduation && !toClass.value)
    ) {
      feedback("Current class এবং section নির্বাচন করো।");
      return;
    }

    const destination = isGraduation
      ? "Graduated"
      : toClass.value;

    const confirmed = window.confirm(
      `${selectedIds.length} জন student-কে ${fromClass.value} থেকে ${destination}-এ ${isGraduation ? "graduate" : "promote"} করবে?`
    );

    if (!confirmed) return;

    promoteButton.disabled = true;
    feedback("Students promote করা হচ্ছে...");

    try {
      const result = await apiRequest(
        
        "/api/admin/promote-students",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            studentIds: selectedIds,
            fromClass: fromClass.value,
            section: sectionSelect.value,
            toClass: isGraduation ? "" : toClass.value
          })
        }
      );

      feedback(
        result.message || "Students সফলভাবে promote হয়েছে।",
        "success"
      );

      list.replaceChildren();
      promoteButton.disabled = true;

      sectionSelect.dispatchEvent(new Event("change"));
    } catch (error) {
      feedback(
        error.message || "Students promote করা যায়নি।",
        "error"
      );

      promoteButton.disabled = false;
    }
  };

  setDashboardMessage("Promote students to the next class.");
}


// ---------------- RESET PASSWORD ----------------

const resetPasswordForm = getElement("resetPasswordForm");
const backToLogin = getElement("backToLogin");

const resetToken = new URLSearchParams(
  window.location.search
).get("token") || "";

// Show reset form when opening the reset link
if (window.location.pathname === "/reset-password") {
  loginForm?.classList.add("hidden");
  getElement("registerForm")?.classList.add("hidden");
  resetPasswordForm?.classList.remove("hidden");

  if (!resetToken) {
    const message = getElement("resetPasswordMessage");

    if (message) {
      message.textContent = "Invalid password reset link.";
      message.className = "message error";
    }

    const submitButton = resetPasswordForm?.querySelector(
      'button[type="submit"]'
    );

    if (submitButton) submitButton.disabled = true;
  }
}

// Submit new password
resetPasswordForm?.addEventListener("submit", async (event) => {
  event.preventDefault();

  const message = getElement("resetPasswordMessage");
  const password = getElement("newPassword")?.value || "";
  const confirmPassword =
    getElement("confirmNewPassword")?.value || "";

  if (!resetToken) {
    if (message) {
      message.textContent = "Invalid password reset link.";
      message.className = "message error";
    }
    return;
  }

  if (password.length < 8 || password.length > 128) {
    if (message) {
      message.textContent =
        "Password must be between 8 and 128 characters.";
      message.className = "message error";
    }
    return;
  }

  if (password !== confirmPassword) {
    if (message) {
      message.textContent = "Passwords do not match.";
      message.className = "message error";
    }
    return;
  }

  const submitButton = resetPasswordForm.querySelector(
    'button[type="submit"]'
  );

  setBusy(submitButton, true, "Resetting Password...");

  try {
    const result = await apiRequest("/api/reset-password", {
      method: "POST",
      body: JSON.stringify({
        token: resetToken,
        password
      })
    });

    if (message) {
      message.textContent =
        result.message || "Password reset successful.";
      message.className = "message success";
    }

    resetPasswordForm.reset();

  } catch (error) {
    if (message) {
      message.textContent = error.message;
      message.className = "message error";
    }
  } finally {
    setBusy(submitButton, false);
  }
});

// Back to Login
backToLogin?.addEventListener("click", (event) => {
  event.preventDefault();

  resetPasswordForm?.classList.add("hidden");
  loginForm?.classList.remove("hidden");

  window.history.replaceState(null, "", "/");
});

// SHOW / HIDE RESET PASSWORDS

const showResetPasswords = getElement("showResetPasswords");

showResetPasswords?.addEventListener("change", () => {
  const inputType = showResetPasswords.checked
    ? "text"
    : "password";

  getElement("newPassword").type = inputType;
  getElement("confirmNewPassword").type = inputType;
});
