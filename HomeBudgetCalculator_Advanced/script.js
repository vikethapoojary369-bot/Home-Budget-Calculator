const STORAGE_KEY = "homeBudgetCalculatorPro_v1";
const money = value => "₹" + Number(value || 0).toLocaleString("en-IN", {maximumFractionDigits: 2});
let state = {months: {}, expenses: []};
const $ = id => document.getElementById(id);
const today = new Date();
const todayString = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}-${String(today.getDate()).padStart(2,"0")}`;
const currentMonth = todayString.slice(0,7);
const chartColors = ["#286b83","#16856b","#d18b35","#7962b5","#d36b6b","#4f8fbd","#7d9b55","#ad7c59","#65758b","#bd75a5"];

function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.expenses)) {
      state = saved;
      if (!state.months || typeof state.months !== "object") state.months = {};
    }
  } catch (error) { console.warn("Saved data could not be read.", error); }
}
function saveData() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function selectedMonth() { return $("monthFilter").value || currentMonth; }
function monthSettings(month) { return state.months[month] || {income:0,budget:0,goal:0}; }
function monthExpenses(month) { return state.expenses.filter(item => item.date && item.date.slice(0,7) === month); }
function previousMonth(month) {
  const [year, mon] = month.split("-").map(Number);
  const date = new Date(year, mon - 2, 1);
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}`;
}
function percent(part, whole) { return whole > 0 ? part / whole * 100 : 0; }
function setRing(id, value, color) {
  const safe = Math.max(0, Math.min(value, 100));
  $(id).style.background = `conic-gradient(${color} ${safe}%, #edf1f5 ${safe}% 100%)`;
}

function updateDashboard() {
  const month = selectedMonth();
  const settings = monthSettings(month);
  const records = monthExpenses(month);
  const total = records.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const balance = settings.income - total;
  const spentPercent = percent(total, settings.income);
  const remainingPercent = Math.max(0, percent(balance, settings.income));
  const savingsRate = Math.max(0, remainingPercent);

  $("income").textContent = money(settings.income);
  $("expenses").textContent = money(total);
  $("balance").textContent = money(balance);
  $("balance").style.color = balance < 0 ? "#c94c4c" : "#16856b";
  $("savingsRate").textContent = `${savingsRate.toFixed(1)}%`;
  $("incomeSpentPercent").textContent = `${spentPercent.toFixed(1)}%`;
  $("remainingPercent").textContent = `${remainingPercent.toFixed(1)}%`;

  $("incomeInput").value = settings.income || "";
  $("budgetInput").value = settings.budget || "";
  $("goalInput").value = settings.goal || "";

  const budgetPercent = percent(total, settings.budget);
  $("budgetPercent").textContent = settings.budget > 0 ? `${budgetPercent.toFixed(0)}%` : "—";
  setRing("budgetRing", budgetPercent, budgetPercent >= 100 ? "#c94c4c" : "#16856b");
  $("budgetMessage").textContent = settings.budget > 0
    ? (budgetPercent >= 100 ? `Over limit by ${money(total-settings.budget)}.` : `${money(settings.budget-total)} left in your spending limit.`)
    : "Set a spending limit to track your budget.";

  const savedAmount = Math.max(0, balance);
  const goalPercent = percent(savedAmount, settings.goal);
  $("goalPercent").textContent = settings.goal > 0 ? `${Math.min(goalPercent,100).toFixed(0)}%` : "—";
  setRing("goalRing", goalPercent, "#7962b5");
  $("goalMessage").textContent = settings.goal > 0
    ? (goalPercent >= 100 ? "Your savings goal has been reached!" : `${money(settings.goal-savedAmount)} more to reach your goal.`)
    : "Set a savings goal to track your progress.";

  $("incomeProgressLabel").textContent = `${spentPercent.toFixed(1)}%`;
  $("incomeProgressBar").style.width = `${Math.min(spentPercent,100)}%`;
  $("incomeProgressBar").style.background = spentPercent > 100 ? "#c94c4c" : "#286b83";

  const categories = {};
  records.forEach(item => { categories[item.category] = (categories[item.category] || 0) + Number(item.amount); });
  const top = Object.entries(categories).sort((a,b) => b[1]-a[1])[0];
  $("topCategory").textContent = top ? `${top[0]} (${money(top[1])})` : "—";
  $("transactionCount").textContent = records.length;
  $("averageExpense").textContent = money(records.length ? total / records.length : 0);
  $("insightText").textContent = makeInsight(settings,total,records,top,budgetPercent,spentPercent);
  $("alertText").textContent = makeAlert(settings,total,budgetPercent);
  renderHistory();
  renderChart(categories,total);
  renderCategoryBars(categories,total);
  renderComparison(month,total);
}

function makeAlert(settings,total,budgetPercent) {
  if (settings.budget <= 0) return "Set a monthly spending limit to activate budget alerts.";
  if (budgetPercent >= 100) return `You have crossed your spending limit by ${money(total-settings.budget)}. Review your expenses.`;
  if (budgetPercent >= 80) return `Careful! You have used ${budgetPercent.toFixed(0)}% of your monthly spending limit.`;
  return `You have used ${budgetPercent.toFixed(0)}% of your spending limit. You are within budget.`;
}
function makeInsight(settings,total,records,top,budgetPercent,spentPercent) {
  if (!records.length) return "Add your first expense to receive a simple spending insight.";
  if (settings.budget > 0 && budgetPercent >= 100) return "Your expenses have crossed the monthly spending limit. Review your category breakdown and adjust your plan.";
  if (settings.income > 0 && total > settings.income) return "Your expenses are higher than your income. Your current balance is negative.";
  if (settings.budget > 0 && budgetPercent >= 80) return `You have used ${budgetPercent.toFixed(0)}% of your budget. Keep an eye on new expenses.`;
  return `${top[0]} is your highest spending category. ${spentPercent.toFixed(1)}% of your income has been spent across ${records.length} transaction(s).`;
}

$("settingsForm").addEventListener("submit", event => {
  event.preventDefault();
  const income = Number($("incomeInput").value);
  const budget = Number($("budgetInput").value || 0);
  const goal = Number($("goalInput").value || 0);
  if (![income,budget,goal].every(Number.isFinite) || income < 0 || budget < 0 || goal < 0) {
    alert("Please enter valid non-negative amounts."); return;
  }
  state.months[selectedMonth()] = {income,budget,goal};
  saveData(); updateDashboard(); alert("Monthly settings saved!");
});

$("expenseForm").addEventListener("submit", event => {
  event.preventDefault();
  const name = $("expenseName").value.trim();
  const category = $("category").value;
  const amount = Number($("amount").value);
  const date = $("expenseDate").value;
  if (!name || !category || !date || !Number.isFinite(amount) || amount <= 0) {
    alert("Please complete all expense fields with a valid amount."); return;
  }
  state.expenses.push({id:`${Date.now()}_${Math.random().toString(16).slice(2)}`,name,category,amount,date});
  saveData();
  $("expenseForm").reset();
  $("expenseDate").value = todayString;
  updateDashboard();
});

function renderHistory() {
  const month = selectedMonth();
  const filter = $("categoryFilter").value;
  const query = $("searchInput").value.trim().toLowerCase();
  const records = monthExpenses(month)
    .filter(item => filter === "All" || item.category === filter)
    .filter(item => item.name.toLowerCase().includes(query) || item.category.toLowerCase().includes(query))
    .sort((a,b) => b.date.localeCompare(a.date));
  const list = $("expenseList");
  list.innerHTML = "";
  $("historyCount").textContent = `${records.length} record(s)`;
  if (!records.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 5; cell.className = "empty-row";
    cell.textContent = "No expenses found for this month and search.";
    row.appendChild(cell); list.appendChild(row); return;
  }
  records.forEach(item => {
    const row = document.createElement("tr");
    [item.date,item.name,item.category,money(item.amount)].forEach((value,index) => {
      const cell = document.createElement("td");
      cell.textContent = value;
      if (index === 3) cell.className = "amount";
      row.appendChild(cell);
    });
    const action = document.createElement("td");
    const button = document.createElement("button");
    button.textContent = "Delete"; button.className = "delete-btn";
    button.addEventListener("click", () => {
      if (!confirm(`Delete "${item.name}"?`)) return;
      state.expenses = state.expenses.filter(expense => expense.id !== item.id);
      saveData(); updateDashboard();
    });
    action.appendChild(button); row.appendChild(action); list.appendChild(row);
  });
}

function renderChart(categories,total) {
  const canvas = $("expenseChart");
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0,0,canvas.width,canvas.height);
  const entries = Object.entries(categories).sort((a,b) => b[1]-a[1]);
  $("chartLegend").innerHTML = "";
  $("chartEmpty").style.display = entries.length ? "none" : "block";
  if (!entries.length) return;
  let start = -Math.PI/2;
  const cx=210, cy=135, radius=92;
  entries.forEach(([name,value],index) => {
    const end = start + value/total*Math.PI*2;
    ctx.beginPath(); ctx.moveTo(cx,cy); ctx.arc(cx,cy,radius,start,end); ctx.closePath();
    ctx.fillStyle = chartColors[index%chartColors.length]; ctx.fill(); start=end;
    const item=document.createElement("span"); item.className="legend-item";
    const dot=document.createElement("i"); dot.className="legend-dot"; dot.style.background=chartColors[index%chartColors.length];
    const label=document.createElement("span"); label.textContent=name;
    item.append(dot,label); $("chartLegend").appendChild(item);
  });
  ctx.beginPath(); ctx.arc(cx,cy,53,0,Math.PI*2); ctx.fillStyle="#fff"; ctx.fill();
  ctx.textAlign="center"; ctx.fillStyle="#203044"; ctx.font="bold 15px Arial"; ctx.fillText(money(total),cx,cy+5);
  ctx.font="11px Arial"; ctx.fillStyle="#718096"; ctx.fillText("Total spent",cx,cy+23);
}

function renderCategoryBars(categories,total) {
  const holder = $("categoryBars");
  holder.innerHTML = "";
  const entries = Object.entries(categories).sort((a,b) => b[1]-a[1]);
  if (!entries.length) {
    holder.innerHTML = '<p class="muted">Category percentages will appear here.</p>'; return;
  }
  entries.forEach(([name,value],index) => {
    const valuePercent = percent(value,total);
    const row = document.createElement("div"); row.className = "category-row";
    const head = document.createElement("div"); head.className = "category-row-head";
    const label = document.createElement("span"); label.textContent = name;
    const number = document.createElement("strong"); number.textContent = `${valuePercent.toFixed(1)}% · ${money(value)}`;
    head.append(label,number);
    const track = document.createElement("div"); track.className = "category-track";
    const fill = document.createElement("div"); fill.className = "category-fill";
    fill.style.width = `${valuePercent}%`; fill.style.background = chartColors[index%chartColors.length];
    track.appendChild(fill); row.append(head,track); holder.appendChild(row);
  });
}

function renderComparison(month,total) {
  const prevMonth = previousMonth(month);
  const previousTotal = monthExpenses(prevMonth).reduce((sum,item) => sum + Number(item.amount||0),0);
  const output = $("comparisonText");
  if (previousTotal === 0 && total === 0) {
    output.textContent = "Add expenses to compare this month with the previous month."; return;
  }
  if (previousTotal === 0) {
    output.textContent = `Previous month has no recorded expenses. This month: ${money(total)}.`; return;
  }
  const difference = total - previousTotal;
  const change = Math.abs(difference / previousTotal * 100);
  output.textContent = difference > 0
    ? `Spending increased by ${change.toFixed(1)}% (${money(difference)}) compared with last month.`
    : difference < 0
      ? `Spending decreased by ${change.toFixed(1)}% (${money(Math.abs(difference))}) compared with last month.`
      : "Your spending is the same as last month.";
}

$("monthFilter").addEventListener("change",updateDashboard);
$("categoryFilter").addEventListener("change",renderHistory);
$("searchInput").addEventListener("input",renderHistory);
$("clearBtn").addEventListener("click",() => {
  const month=selectedMonth();
  if (!confirm("Delete all expense records for the selected month?")) return;
  state.expenses=state.expenses.filter(item=>!item.date || item.date.slice(0,7)!==month);
  saveData(); updateDashboard();
});
$("exportBtn").addEventListener("click",() => {
  const records=monthExpenses(selectedMonth());
  if (!records.length) { alert("There are no records to export for this month."); return; }
  const rows=[["Date","Expense","Category","Amount (INR)"],...records.map(item=>[item.date,item.name,item.category,item.amount])];
  const csv=rows.map(row=>row.map(value=>`"${String(value).replaceAll('"','""')}"`).join(",")).join("\n");
  const blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8;"});
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a"); link.href=url; link.download=`budget-expenses-${selectedMonth()}.csv`;
  link.click(); URL.revokeObjectURL(url);
});

loadData();
$("monthFilter").value=currentMonth;
$("expenseDate").value=todayString;
updateDashboard();
