const STORAGE_KEY = "pennywise-expenses";
const AUTH_DB_NAME = "pennywise-auth";
const AUTH_DB_VERSION = 1;
const SESSION_KEY = "pennywise-session";
const BUDGET = 5000;
const categoryColors = {
  "Food & Dining": "#456b5a",
  "Transport": "#65777c",
  "Shopping": "#a87935",
  "Housing": "#6f8475",
  "Entertainment": "#a65e54",
  "Health": "#477a62",
  "Education": "#7a7157",
  "Other": "#737373"
};
const categoryIcons = {
  "Food & Dining": `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Z"/><path d="M16 11h2a3 3 0 0 1 0 6h-3M7 4v2M11 4v2"/></svg>`,
  "Transport": `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="15" rx="3"/><path d="M7 8h10M7 12h10M8 18v3M16 18v3M8 15h.01M16 15h.01"/></svg>`,
  "Shopping": `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1 13H6L5 8Z"/><path d="M9 8a3 3 0 0 1 6 0"/></svg>`,
  "Housing": `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 11 9-8 9 8"/><path d="M5 10v11h14V10M9 21v-6h6v6"/></svg>`,
  "Entertainment": `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3V9Z"/></svg>`,
  "Health": `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-4.7-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.3-8 11-8 11Z"/><path d="M9 12h6M12 9v6"/></svg>`,
  "Education": `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 9 10-5 10 5-10 5L2 9Z"/><path d="M6 11.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5M22 9v6"/></svg>`,
  "Other": `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>`
};

const seedExpenses = [
  { id: "seed-1", description: "Morning coffee", amount: 5.75, category: "Food & Dining", date: todayOffset(0), method: "Credit card", notes: "" },
  { id: "seed-2", description: "Metro pass", amount: 42.00, category: "Transport", date: todayOffset(1), method: "Debit card", notes: "" },
  { id: "seed-3", description: "Groceries", amount: 86.42, category: "Food & Dining", date: todayOffset(2), method: "Credit card", notes: "" },
  { id: "seed-4", description: "Movie night", amount: 28.50, category: "Entertainment", date: todayOffset(4), method: "Credit card", notes: "" },
  { id: "seed-5", description: "Running shoes", amount: 94.99, category: "Shopping", date: todayOffset(7), method: "Debit card", notes: "" },
  { id: "seed-6", description: "Pharmacy", amount: 21.35, category: "Health", date: todayOffset(9), method: "Cash", notes: "" },
  { id: "seed-7", description: "Apartment rent", amount: 1250.00, category: "Housing", date: todayOffset(11), method: "Bank transfer", notes: "" },
  { id: "seed-8", description: "Dinner with friends", amount: 68.20, category: "Food & Dining", date: todayOffset(14), method: "Credit card", notes: "" }
];

function openAuthDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(AUTH_DB_NAME, AUTH_DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("users")) {
        database.createObjectStore("users", { keyPath: "email" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function authTransaction(mode, operation) {
  return openAuthDatabase().then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction("users", mode);
    const store = transaction.objectStore("users");
    const request = operation(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    transaction.oncomplete = () => database.close();
  }));
}

function getUser(email) {
  return authTransaction("readonly", (store) => store.get(email));
}

function createUser(user) {
  return authTransaction("readwrite", (store) => store.add(user));
}

function bytesToHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
  return new Uint8Array(hex.match(/.{2}/g).map((byte) => parseInt(byte, 16)));
}

async function hashPassword(password, saltHex) {
  const salt = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt,
    iterations: 100000,
    hash: "SHA-256"
  }, keyMaterial, 256);
  return {
    hash: bytesToHex(new Uint8Array(bits)),
    salt: bytesToHex(salt)
  };
}

function setSession(user) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({
    name: user.name,
    email: user.email
  }));
}

function getSession() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY));
  } catch (_) {
    return null;
  }
}

function requireAuth() {
  if (!getSession()) {
    window.location.replace("auth.html");
    return false;
  }
  return true;
}

function renderUser() {
  const session = getSession();
  if (!session) return;
  const name = document.querySelector("#user-name");
  const logout = document.querySelector("#logout-button");
  if (name) name.textContent = session.name;
  if (logout) {
    logout.addEventListener("click", () => {
      sessionStorage.removeItem(SESSION_KEY);
      window.location.replace("auth.html");
    });
  }
}

function setAuthError(id, message) {
  document.querySelector(id).textContent = message;
}

async function renderAuthPage() {
  if (getSession()) {
    window.location.replace("index.html");
    return;
  }

  const tabs = document.querySelectorAll("[data-auth-tab]");
  const panels = document.querySelectorAll("[data-auth-panel]");
  tabs.forEach((tab) => tab.addEventListener("click", () => {
    const mode = tab.dataset.authTab;
    tabs.forEach((item) => {
      const active = item === tab;
      item.classList.toggle("active", active);
      item.setAttribute("aria-selected", String(active));
    });
    panels.forEach((panel) => {
      panel.hidden = panel.dataset.authPanel !== mode;
    });
    setAuthError("#login-error", "");
    setAuthError("#signup-error", "");
  }));

  document.querySelector("#login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = data.get("email").trim().toLowerCase();
    setAuthError("#login-error", "");
    try {
      const user = await getUser(email);
      if (!user) throw new Error("No account found for this email.");
      const result = await hashPassword(data.get("password"), user.salt);
      if (result.hash !== user.passwordHash) throw new Error("Incorrect email or password.");
      setSession(user);
      window.location.replace("index.html");
    } catch (error) {
      setAuthError("#login-error", error.message || "Unable to log in.");
    }
  });

  document.querySelector("#signup-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = data.get("email").trim().toLowerCase();
    const name = data.get("name").trim();
    setAuthError("#signup-error", "");
    try {
      if (!name) throw new Error("Please enter your full name.");
      if (await getUser(email)) throw new Error("An account already exists for this email.");
      const result = await hashPassword(data.get("password"));
      await createUser({
        email,
        name,
        passwordHash: result.hash,
        salt: result.salt,
        createdAt: new Date().toISOString()
      });
      setSession({ email, name });
      window.location.replace("index.html");
    } catch (error) {
      setAuthError("#signup-error", error.message || "Unable to create your account.");
    }
  });
}

function todayOffset(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
}

function loadExpenses() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (Array.isArray(stored)) return stored;
  } catch (_) {
    // A malformed saved value should not prevent the app from loading.
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seedExpenses));
  return seedExpenses;
}

function saveExpenses(expenses) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
}

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(value);
}

function formatDate(dateString) {
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(`${dateString}T12:00:00`));
}

function formatCompactCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    notation: "compact",
    maximumFractionDigits: 0
  }).format(value);
}

function isCurrentMonth(dateString) {
  const date = new Date(`${dateString}T12:00:00`);
  const now = new Date();
  return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
}

function getCategoryTotals(expenses) {
  return expenses.reduce((totals, expense) => {
    totals[expense.category] = (totals[expense.category] || 0) + Number(expense.amount);
    return totals;
  }, {});
}

function getMonthlyExpenses(expenses) {
  return expenses.filter((expense) => isCurrentMonth(expense.date));
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[character]);
}

function transactionMarkup(expense, includeDelete = false) {
  return `
    <article class="transaction-row">
      <span class="transaction-icon" style="color:${categoryColors[expense.category]}">${categoryIcons[expense.category] || "•"}</span>
      <div><span class="transaction-title">${escapeHtml(expense.description)}</span><span class="transaction-meta">${escapeHtml(expense.method)}</span></div>
      <span class="transaction-category">${escapeHtml(expense.category)}</span>
      <span class="transaction-date">${formatDate(expense.date)}</span>
      <strong class="transaction-amount">-${formatCurrency(expense.amount)}</strong>
      ${includeDelete ? `<button class="delete-button" type="button" data-delete="${expense.id}" aria-label="Delete ${escapeHtml(expense.description)}">×</button>` : ""}
    </article>`;
}

function renderDashboard(expenses) {
  const monthly = getMonthlyExpenses(expenses);
  const total = monthly.reduce((sum, expense) => sum + Number(expense.amount), 0);
  const remaining = BUDGET - total;
  const now = new Date();
  const day = now.getDate();
  document.querySelector("#current-month").textContent = new Intl.DateTimeFormat("en-IN", {
    month: "short",
    year: "numeric"
  }).format(now);
  document.querySelector("#total-spent").textContent = formatCurrency(total);
  document.querySelector("#expense-count").textContent = `${monthly.length} transaction${monthly.length === 1 ? "" : "s"}`;
  document.querySelector("#daily-average").textContent = formatCurrency(total / Math.max(day, 1));
  document.querySelector("#budget-remaining").textContent = formatCurrency(Math.max(remaining, 0));
  document.querySelector("#budget-status").textContent = remaining >= 0 ? `${Math.round((remaining / BUDGET) * 100)}% of budget left` : "Budget exceeded";
  const budgetUsed = Math.min((total / BUDGET) * 100, 100);
  document.querySelector("#budget-progress").style.width = `${budgetUsed}%`;
  document.querySelector("#budget-meter-fill").style.width = `${budgetUsed}%`;
  document.querySelector("#budget-percent").textContent = `${Math.round(budgetUsed)}%`;
  document.querySelector("#budget-caption").textContent = `${formatCurrency(total)} of ${formatCurrency(BUDGET)}`;

  const chart = document.querySelector("#monthly-chart");
  const dailyTotals = [];
  for (let index = 6; index >= 0; index -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - index);
    const key = date.toISOString().slice(0, 10);
    const amount = expenses
      .filter((expense) => expense.date === key)
      .reduce((sum, expense) => sum + Number(expense.amount), 0);
    dailyTotals.push({
      amount,
      label: new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(date)
    });
  }
  const maxDaily = Math.max(...dailyTotals.map((item) => item.amount), 1);
  const axisValues = [1, .75, .5, .25, 0];
  chart.innerHTML = `
    <div class="chart-shell">
      <div class="chart-axis" aria-hidden="true">
        ${axisValues.map((ratio) => `<span>${formatCompactCurrency(maxDaily * ratio)}</span>`).join("")}
      </div>
      <div class="chart-bars" role="img" aria-label="Daily spending for the last seven days">
        ${dailyTotals.map((item) => `
          <div class="bar-item">
            <div class="bar-space">
              <div class="bar" style="height:${Math.max((item.amount / maxDaily) * 100, item.amount ? 2 : 0)}%" data-tooltip="${formatCurrency(item.amount)}" title="${formatCurrency(item.amount)}"></div>
            </div>
            <span>${item.label}</span>
          </div>`).join("")}
      </div>
    </div>`;

  const categoryTotals = getCategoryTotals(monthly);
  const sortedCategories = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const maxCategory = sortedCategories[0]?.[1] || 1;
  document.querySelector("#category-list").innerHTML = sortedCategories.length ? sortedCategories.map(([category, amount]) => `
    <div class="category-row">
      <span class="category-icon" style="color:${categoryColors[category]}">${categoryIcons[category]}</span>
      <div class="category-main"><span class="category-name">${category}</span><div class="category-track"><span style="width:${(amount / maxCategory) * 100}%;background:${categoryColors[category]}"></span></div></div>
      <div class="category-amount"><strong>${formatCurrency(amount)}</strong><span>${Math.round((amount / total) * 100)}%</span></div>
    </div>`).join("") : `<div class="empty-list">No expenses this month yet.</div>`;

  const recent = [...expenses].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  document.querySelector("#recent-transactions").innerHTML = recent.length
    ? recent.map((expense) => transactionMarkup(expense)).join("")
    : `<div class="empty-list">No transactions yet. <a class="text-link" href="add-expense.html">Add one now.</a></div>`;
}

function renderAddPage(expenses) {
  const form = document.querySelector("#expense-form");
  const dateInput = form.elements.date;
  dateInput.value = todayOffset(0);
  const monthlyTotal = getMonthlyExpenses(expenses).reduce((sum, expense) => sum + Number(expense.amount), 0);
  document.querySelector("#form-month-total").textContent = formatCurrency(monthlyTotal);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const newExpense = {
      id: `expense-${Date.now()}`,
      description: data.get("description").trim(),
      amount: Number(data.get("amount")),
      category: data.get("category"),
      date: data.get("date"),
      method: data.get("method"),
      notes: data.get("notes").trim()
    };
    if (!newExpense.description || !newExpense.category || newExpense.amount <= 0) return;
    expenses.unshift(newExpense);
    saveExpenses(expenses);
    const toast = document.querySelector("#toast");
    toast.classList.add("show");
    form.reset();
    dateInput.value = todayOffset(0);
    setTimeout(() => toast.classList.remove("show"), 2200);
  });
}

function renderTransactions(expenses) {
  const list = document.querySelector("#all-transactions");
  const search = document.querySelector("#search-input");
  const category = document.querySelector("#category-filter");
  const period = document.querySelector("#period-filter");
  const empty = document.querySelector("#empty-state");

  function filteredExpenses() {
    const query = search.value.toLowerCase().trim();
    const now = new Date();
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 7);
    return [...expenses].filter((expense) => {
      const matchesSearch = `${expense.description} ${expense.notes}`.toLowerCase().includes(query);
      const matchesCategory = category.value === "all" || expense.category === category.value;
      const expenseDate = new Date(`${expense.date}T12:00:00`);
      const matchesPeriod = period.value === "all"
        || (period.value === "month" && isCurrentMonth(expense.date))
        || (period.value === "week" && expenseDate >= weekAgo);
      return matchesSearch && matchesCategory && matchesPeriod;
    }).sort((a, b) => b.date.localeCompare(a.date));
  }

  function update() {
    const filtered = filteredExpenses();
    list.innerHTML = filtered.map((expense) => transactionMarkup(expense, true)).join("");
    document.querySelector("#transaction-count").textContent = `${filtered.length} expense${filtered.length === 1 ? "" : "s"}`;
    document.querySelector("#filtered-total").textContent = `${formatCurrency(filtered.reduce((sum, item) => sum + Number(item.amount), 0))} total`;
    empty.hidden = filtered.length > 0;
  }

  [search, category, period].forEach((control) => control.addEventListener("input", update));
  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-delete]");
    if (!button) return;
    const index = expenses.findIndex((expense) => expense.id === button.dataset.delete);
    if (index < 0) return;
    expenses.splice(index, 1);
    saveExpenses(expenses);
    update();
  });
  update();
}

function renderReports(expenses) {
  const monthly = getMonthlyExpenses(expenses);
  const total = monthly.reduce((sum, expense) => sum + Number(expense.amount), 0);
  const totals = getCategoryTotals(monthly);
  const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  document.querySelector("#report-month").textContent = formatCurrency(total);
  document.querySelector("#average-transaction").textContent = formatCurrency(monthly.length ? total / monthly.length : 0);
  document.querySelector("#highest-category").textContent = entries[0]?.[0] || "—";
  document.querySelector("#highest-amount").textContent = `${formatCurrency(entries[0]?.[1] || 0)} spent`;
  document.querySelector("#donut-total").textContent = formatCurrency(total).replace(".00", "");

  let current = 0;
  const gradient = entries.map(([category, amount]) => {
    const start = current;
    current += total ? (amount / total) * 100 : 0;
    return `${categoryColors[category]} ${start}% ${current}%`;
  }).join(", ");
  document.querySelector("#category-donut").style.background = entries.length ? `conic-gradient(${gradient})` : "conic-gradient(#dfe3e9 0 100%)";
  document.querySelector("#donut-legend").innerHTML = entries.length ? entries.map(([category, amount]) => `
    <div class="legend-row"><span class="legend-dot" style="background:${categoryColors[category]}"></span><span>${category}</span><strong>${Math.round((amount / total) * 100)}%</strong></div>`).join("") : `<div class="empty-list">No data yet</div>`;

  const maxTotal = entries[0]?.[1] || 1;
  document.querySelector("#category-table").innerHTML = entries.length ? entries.map(([category, amount]) => `
    <div class="category-table-row"><span>${category}</span><div class="table-track"><span style="width:${(amount / maxTotal) * 100}%;background:${categoryColors[category]}"></span></div><strong>${formatCurrency(amount)}</strong></div>`).join("") : `<div class="empty-list">No category data yet.</div>`;

  const daily = Array(7).fill(0);
  const labels = [];
  for (let index = 6; index >= 0; index -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - index);
    labels.push(date.toLocaleDateString("en-IN", { weekday: "short" }));
    const key = date.toISOString().slice(0, 10);
    daily[6 - index] = expenses.filter((expense) => expense.date === key).reduce((sum, expense) => sum + Number(expense.amount), 0);
  }
  const maxDay = Math.max(...daily, 1);
  document.querySelector("#line-chart").innerHTML = daily.map((amount, index) =>
    `<div class="line-day" title="${formatCurrency(amount)}"><i style="height:${Math.max((amount / maxDay) * 155, 3)}px"></i><span>${labels[index]}</span></div>`
  ).join("");

  document.querySelector("#export-button").addEventListener("click", () => {
    const rows = [["Description", "Amount", "Category", "Date", "Method", "Notes"], ...expenses.map((expense) => [
      expense.description, expense.amount, expense.category, expense.date, expense.method, expense.notes
    ])];
    const csv = rows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "pennywise-expenses.csv";
    link.click();
    URL.revokeObjectURL(url);
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  const page = document.body.dataset.page;
  if (page === "auth") {
    await renderAuthPage();
    return;
  }
  if (!requireAuth()) return;
  renderUser();
  const expenses = loadExpenses();
  if (page === "dashboard") renderDashboard(expenses);
  if (page === "add") renderAddPage(expenses);
  if (page === "transactions") renderTransactions(expenses);
  if (page === "reports") renderReports(expenses);
});
