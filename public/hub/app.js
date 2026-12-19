"use strict";
const $ = (s) => document.querySelector(s);
const app = $("#app");
// Express matches page routes case-insensitively, with an optional trailing slash.
const route = location.pathname.replace(/\/$/, "").toLowerCase();
const path =
  route === "/admindashboard" ? "/adminDashboard" : route === "/contactus" ? "/contactUs" : route;
const escapeText = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch],
  );
const formatDate = (value) =>
  new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
let user, timer;
function notice(msg) {
  clearTimeout(timer);
  $("#status").textContent = msg;
  timer = setTimeout(() => ($("#status").textContent = ""), 4500);
}
async function api(url, body, method = body ? "POST" : "GET") {
  const response = await fetch("/api/" + url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.status === 401) {
    location.replace("/registration");
    throw Error("Please sign in again.");
  }
  const result = await response.json();
  if (!response.ok) throw Error(result.message || "Please try again.");
  return result;
}
function action(element, handler, event = "click") {
  element.addEventListener(event, async (e) => {
    e.preventDefault();
    const btn = element.querySelector("button") || element;
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      await handler(e);
    } catch (error) {
      notice(error.message);
    } finally {
      btn.disabled = false;
    }
  });
}
action($("#logout"), async () => {
  await api("logout", {});
  try {
    sessionStorage.removeItem("plan:" + user.user_id);
  } catch {}
  location.replace("/registration");
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});

const moods = ["Happy", "Calm", "Stressed", "Sad", "Angry"];
function face(mood) {
  const i = moods.indexOf(mood);
  if (i < 0) return "";
  const fill = ["#ffcf75", "#83d5bd", "#c9bbed", "#a9cfee", "#ffa58e"][i];
  const eyes = i === 1 ? "M13 21q4 5 8 0m6 0q4 5 8 0" : "M17 20v2m14-2v2";
  const mouth = [
    "M15 28q9 13 18 0",
    "M18 30q6 6 12 0",
    "M16 31q4-5 8 0t8 0",
    "M17 33q7-10 14 0",
    "M16 33q8-8 16 0M13 14l7 3m8 0 7-3",
  ][i];
  return `<svg class="face" aria-hidden="true" viewBox="0 0 48 48"><circle cx="24" cy="24" r="24" fill="${fill}"/><path d="${eyes} ${mouth}" fill="none" stroke="#183d3c" stroke-width="2.5" stroke-linecap="round"/></svg>`;
}
function heading(title, sub = "") {
  document.title = title + " · MindWell Hub";
  return `<h1>${title}</h1><p>${sub}</p>`;
}
const tools = [
  ["mental/mood", "Mood tracker", "Log a feeling and add a note.", "☼"],
  ["journal", "Journal", "Write down a moment from today.", "✎"],
  ["breathing", "Breathing", "Follow a guided breathing timer.", "◎"],
  ["goals", "Daily goals", "Tick off small steps for today.", "✓"],
  ["practice", "Self-care studio", "Ground yourself, rethink a worry or plan a step.", "◌"],
  ["mental/assessments", "Self-assessment", "Reflect on the past two weeks.", "▥"],
  ["sounds", "Soundscapes", "Play a background sound.", "♫"],
  ["articles", "Reading corner", "Explore short reflections.", "≡"],
  ["courses", "Courses", "Choose a topic and a daily prompt.", "◫"],
  ["appointment", "Appointment planner", "Try a sample booking.", "◷"],
  ["chatbot", "Chat guide", "Find a tool with a scripted guide.", "…"],
  ["support", "Support practice", "Rehearse a message to a friend.", "♡"],
  ["profile", "Your profile", "View your account details.", "◯"],
  ["settings", "Settings", "Adjust playback and export entries.", "⚙"],
  ["contactUs", "Contact us", "Send feedback about the app.", "✉"],
  ["crisis", "Urgent help", "Find immediate support.", "+"],
];
const cards = (items) =>
  '<div class="grid">' +
  items
    .map(
      ([url, title, desc, icon]) =>
        `<a href="/${url}" class="card"><span class="tile" aria-hidden="true">${icon}</span><h3>${title} ↗</h3><p>${desc}</p></a>`,
    )
    .join("") +
  "</div>";
function renderMoods(target, rows, staff = false) {
  target.replaceChildren();
  if (!rows.length) target.textContent = "Your first mood will appear here.";
  for (const row of rows) {
    const entry = document.createElement("div");
    entry.className = "entry";
    const line = document.createElement("div");
    line.className = "row";
    const icon = moods.find((name) => name === row.mood);
    if (icon) line.innerHTML = face(icon);
    const label = document.createElement("strong");
    label.textContent = row.mood + (row.mood_score == null ? "" : " · " + row.mood_score + "/10");
    const time = document.createElement("time");
    time.textContent = formatDate(row.created_at);
    const note = document.createElement("p");
    note.textContent = row.note || "";
    line.append(label, time);
    entry.append(line, note);
    if (staff) entry.append(document.createTextNode(row.user_email));
    target.append(entry);
  }
}
async function dashboard(staff = false) {
  const [rows, latest] = await Promise.all([
    api("mental/mood?mine=true"),
    api("mental/assessments/latest?mine=true"),
  ]);
  if (staff) {
    const [all, tests] = await Promise.all([
      api("mental/mood?all=true"),
      api("mental/assessments/latest?all=true"),
    ]);
    app.innerHTML =
      heading("Staff overview", "Recent activity · Approved staff only") +
      '<a href="/dashboard">My dashboard →</a><div class="split"><section class="card"><h2>Recent moods</h2>' +
      '<div id="staffMoods"></div>' +
      '</section><section class="card"><h2>Recent screenings</h2>' +
      '<div id="screenings"></div></section></div>';
    const list = $("#screenings");
    if (!tests.length) list.textContent = "No check-ins yet.";
    for (const row of tests) {
      const item = document.createElement("p");
      item.textContent = [row.user_email, row.score + "/27", row.severity].join(" · ");
      item.append(document.createElement("br"), formatDate(row.created_at));
      list.append(item);
    }
    renderMoods($("#staffMoods"), all, true);
    return;
  }
  app.innerHTML =
    `<section class="hero"><small>Your daily check-in</small><h1 id="greeting"></h1>
 <p>How are you feeling today?</p><a class="button" href="/mental/mood">Log a mood &nbsp; →</a></section>
 <div class="row pw-invite"><a href="/practice">Try a guided activity →</a><a href="/practice#history">My steps & reflections →</a></div>
 <div class="row"><h2>My tools</h2><a href="/resources">All tools →</a>
 ${user.role === "User" ? "" : '<a href="/adminDashboard">Staff overview →</a>'}</div>` +
    cards(tools.slice(1, 4)) +
    `<div class="split"><section class="card"><h2>Recent moods</h2><div id="mine"></div></section>
 <section class="card"><h2>Self-assessment</h2><p id="lastScore">A nine-question check-in about the last two weeks.</p>
 <a href="/mental/assessments">View check-in →</a></section></div>`;
  renderMoods($("#mine"), rows.slice(0, 3));
  if (latest.length) $("#lastScore").textContent = "Latest score · " + latest[0].score + "/27";
  $("#greeting").textContent = "Hello, " + user.username.split(/\s+/)[0] + ".";
}
async function mood() {
  app.innerHTML =
    heading("Mood tracker", "How are you feeling right now? Approved staff can read mood notes.") +
    `<div class="split"><form id="moodForm" class="card"><fieldset><legend>Choose a mood</legend><div class="moods">
 ${moods.map((m) => `<label><input type="radio" required name="mood" value="${m}"><span>${face(m)}${m}</span></label>`).join("")}
 </div></fieldset><label>Score from 0 to 10 (optional)<input type="number" min="0" max="10" name="score" id="score" placeholder="0 = lowest, 10 = highest"></label>
 <label>Note (optional)<textarea id="note" rows="3" maxlength="2000" placeholder="What shaped your day?"></textarea></label>
 <button>Save mood</button></form><section class="card"><div id="afterMood" hidden class="pw-invite"></div><h2>Recent moods</h2><div id="week"></div><div id="entries"></div></section></div>`;
  const refresh = async () => {
    const rows = await api("mental/mood?mine=true");
    renderMoods($("#entries"), rows);
    $("#week").innerHTML = !rows.length ? "" : `<details>
      <summary>My last 7 days</summary>
      <p>Daily mean out of 10, using the latest 100 entries. Unscored moods count as check-ins only.</p>
      ${moodWeek(rows).map(({ date, count, average }) => {
        const label = date.toLocaleDateString("en-GB", {weekday:"short", day:"numeric",month:"short"});
        return `<div class="week-day"><b>${label}</b>
          <meter min="0" max="10" value="${average ?? 0}" aria-label="${label}" ${average == null ? "hidden" : ""}></meter>
          <span>${average ?? "—"} · ${count} ${count === 1 ? "entry" : "entries"}</span></div>`;
      }).join("")}
    </details>`;
  };
  await refresh();
  action(
    $("#moodForm"),
    async (e) => {
      await api("mental/mood", {
        mood: new FormData(e.target).get("mood"),
        mood_score: $("#score").value === "" ? null : $("#score").valueAsNumber,
        note: $("#note").value,
      });
      const choice = new FormData(e.target).get("mood");
      const suggest = ["Stressed","Angry"].includes(choice)
        ? '<a href="/practice#ground">Try five senses →</a>'
        : choice==="Sad" ? '<a href="/practice#reflect">Explore a thought →</a>' : '<a href="/practice#plan">Plan one small step →</a>';
      $("#afterMood").hidden=false;
      $("#afterMood").innerHTML="<b>Mood saved.</b><p>Would you like to do something next?</p>"+suggest+'<br><a href="/practice">All activities →</a>';
      e.target.reset();
      $("#afterMood a").focus();
      notice("Mood saved");
      await refresh();
    },
    "submit",
  );
}
const questions = [
  "Little interest or pleasure in doing things",
  "Feeling down, depressed, or hopeless",
  "Trouble falling or staying asleep, or sleeping too much",
  "Feeling tired or having little energy",
  "Poor appetite or overeating",
  "Feeling bad about yourself or that you are a failure",
  "Trouble concentrating on things",
  "Moving or speaking slowly or being fidgety/restless",
  "Thoughts that you would be better off dead or of hurting yourself",
];
async function assessment() {
  const latest = await api("mental/assessments/latest?mine=true");
  const summary = (r) => `Latest score · ${r.score}/27 (${r.severity})`;
  app.innerHTML = `<div class="narrow">${heading("Self-assessment", "Over the last two weeks, how often have you been bothered by the following? This PHQ-9 screening is for reflection only and cannot diagnose a condition.")}
 <div class="card"><strong id="latest" role="status">No check-in yet</strong>
 <p class="fine">Approved staff can view scores and mood notes. Use fictional data only.</p>
 <p id="support" hidden>If you might hurt yourself or cannot stay safe, contact local emergency services now and reach out to someone you trust. <a href="/crisis">Urgent help</a></p>
 <form id="assessmentForm">${questions
   .map(
     (q, i) => `<label>${i + 1}. ${q}
 <select required data-q="${i + 1}"><option value="">Choose an answer</option>
 ${["Not at all", "Several days", "More than half the days", "Nearly every day"].map((o, n) => `<option value="${n}">${o}</option>`).join("")}</select></label>`,
   )
   .join("")}
 <button>Save assessment</button></form></div></div>`;
  if (latest.length) $("#latest").textContent = summary(latest[0]);
  $('select[data-q="9"]').onchange = (e) => {
    $("#support").hidden = !(Number(e.target.value) > 0);
    if (!$("#support").hidden) e.target.closest("label").after($("#support"));
  };
  action(
    $("#assessmentForm"),
    async (e) => {
      const answers = [...e.target.querySelectorAll("select")].map((s) => Number(s.value));
      const result = await api("mental/assessments", { answers });
      $("#latest").textContent = summary(result);
      $("#latest").after($("#support"));
      e.target.reset();
      window.scrollTo(0, 0);
      notice("Assessment saved");
    },
    "submit",
  );
}
async function journal() {
  app.innerHTML =
    heading("Journal", "What would you like to remember about today?") +
    `<div class="split"><form class="card"><label>Writing prompt<select id="prompt"><option>What took most of my attention today?</option><option>What made a hard moment easier?</option><option>What support could I ask for?</option><option>What can wait until tomorrow?</option></select></label><label>Today’s reflection<textarea rows="6" maxlength="5000" required placeholder="A moment I noticed…"></textarea></label>
 <button>Save entry</button></form><section class="card"><h2>Past entries</h2><div id="past"></div></section></div>`;
  async function refresh() {
    const rows = await api("mental/journal");
    const past = $("#past");
    past.replaceChildren();
    if (!rows.length) past.textContent = "Saved reflections appear here.";
    for (const row of rows) {
      const entry = document.createElement("div");
      entry.className = "entry";
      const time = document.createElement("time");
      time.textContent = formatDate(row.created_at);
      const body = document.createElement("p");
      body.textContent = row.body;
      const remove = document.createElement("button");
      remove.className = "link";
      remove.textContent = "Delete";
      remove.dataset.id = String(row.id);
      entry.append(time, body, remove);
      past.append(entry);
    }
    document.querySelectorAll("[data-id]").forEach((b) =>
      action(b, async () => {
        if (confirm("Delete this entry?")) {
          await api("mental/journal/" + b.dataset.id, {}, "DELETE");
          await refresh();
        }
      }),
    );
  }
  await refresh();
  action(
    $("form"),
    async (e) => {
      await api("mental/journal", { body: $("textarea").value });
      e.target.reset();
      notice("Entry saved");
      await refresh();
    },
    "submit",
  );
}
async function goals() {
  const day = today();
  const list = [
    "Drink water",
    "Take a quiet break",
    "Go for a walk",
    "Put the phone away before bed",
    "Write a gratitude note",
    "Enjoy a meal",
    "Message a loved one",
    "Read a few pages",
  ];
  const done = await api("mental/goals?day=" + day);
  app.innerHTML = `<div class="narrow">${heading("Daily goals", "Choose small steps for today.")}<section class="card">
 <p><a href="/practice#plan">Add a personal step →</a> &nbsp; <a href="/practice#history">Review my steps →</a></p><h2 id="count"></h2><progress aria-label="Daily goals" max="8"></progress>
 ${list.map((g, i) => `<label class="goal"><input type="checkbox" value="${i}" ${done.includes(i) ? "checked" : ""}>${g}</label>`).join("")}</section></div>`;
  function update() {
    const n = document.querySelectorAll("input:checked").length;
    $("#count").textContent = n + " of 8 complete";
    $("progress").value = n;
  }
  update();
  document.querySelectorAll(".goal input").forEach(
    (input) =>
      (input.onchange = async () => {
        if (today() !== day) return location.reload();
        input.disabled = true;
        update();
        try {
          await api("mental/goals", { day, goal: Number(input.value), done: input.checked }, "PUT");
        } catch (err) {
          input.checked = !input.checked;
          update();
          notice(err.message);
        } finally {
          input.disabled = false;
        }
      }),
  );
  const midnight = new Date();
  midnight.setHours(24, 0, 0, 0);
  setTimeout(() => location.reload(), midnight - Date.now() + 100);
}
function breathing() {
  const patterns = {
    "Even breathing": [4, 0, 4, 0],
    "Box breathing": [4, 4, 4, 4],
    "4-7-8 breathing": [4, 7, 8, 0],
    "Deep calm": [5, 0, 7, 2],
    Resonant: [5, 0, 5, 0],
    "Quick reset": [3, 0, 4, 1],
  };
  app.innerHTML = `<div class="narrow">${heading("Breathing", "Choose a comfortable pace. You can stop at any time.")}
 <section class="card calm"><select aria-label="Pace">${Object.keys(patterns)
   .map((t) => "<option>" + t + "</option>")
   .join("")}</select>
 <div class="orbit"><div class="orb">Ready</div></div><button>Start timer</button></section></div>`;
  const btn = $(".calm button"),
    orb = $(".orb"),
    select = $("select");
  let timeout,
    running = false;
  function step(i) {
    const seconds = patterns[select.value][i];
    if (!seconds) return step((i + 1) % 4);
    orb.textContent = ["Breathe in", "Hold", "Breathe out", "Hold"][i];
    orb.style.transition = "transform " + seconds + "s ease-in-out";
    orb.style.transform = i < 2 ? "scale(1)" : "scale(.68)";
    timeout = setTimeout(() => step((i + 1) % 4), seconds * 1000);
  }
  function stop() {
    clearTimeout(timeout);
    running = false;
    select.disabled = false;
    orb.style.transition = "none";
    orb.style.transform = "scale(.68)";
    orb.textContent = "Ready";
    btn.textContent = "Start timer";
  }
  btn.onclick = () => {
    if (running) return stop();
    running = true;
    select.disabled = true;
    btn.textContent = "Stop timer";
    step(0);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });
}
const courseDays = {
  Anxiety: 2,
  "Deep Sleep": 4,
  Stress: 1,
  "Mindful Eating": 3,
  "Health & Wellness": 4,
  "Childhood Trauma": 1,
  "Self Reflection": 3,
  Balance: 5,
  Focus: 2,
  "Empathy 101": 2,
  Motivation: 4,
  Creativity: 1,
  "Self Esteem": 3,
  "Deep Sadness": 4,
  Relationship: 2,
  Happiness: 1,
  "Self Love": 1,
  "Self Acceptance": 4,
  "Quit Coffee": 5,
  "Black Heritage": 1,
  "LGBTQ+ ME": 1,
};
function soundscapes() {
  app.innerHTML = `<div class="narrow">${heading("Soundscapes", "Choose a sound, then press play.")}
 <div class="card calm"><select aria-label="Sound"><option>Soft rain</option><option>Low wind</option><option>Ocean swells</option></select>
 <label>Volume<input type="range" min="0" max="100" value="20"></label><button>Play sound</button></div></div>`;
  let ctx, gain;
  const slider = $("input"),
    btn = $(".calm button");
  slider.value = localStorage.getItem("hubVolume") || "20";
  slider.oninput = () => {
    if (gain) gain.gain.value = slider.value / 500;
    localStorage.setItem("hubVolume", slider.value);
  };
  function stop() {
    if (ctx) ctx.close();
    ctx = gain = null;
    btn.textContent = "Play sound";
  }
  btn.onclick = () => {
    if (ctx) return stop();
    ctx = new AudioContext();
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++)
      data[i] =
        (Math.random() * 2 - 1) *
        ($("select").selectedIndex === 2 ? 0.65 - 0.35 * Math.cos((2 * Math.PI * i) / data.length) : 1);
    const src = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter();
    src.buffer = buffer;
    src.loop = true;
    filter.type = "lowpass";
    filter.frequency.value = [4200, 450, 1100][$("select").selectedIndex];
    gain = ctx.createGain();
    slider.oninput();
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
    btn.textContent = "Stop sound";
  };
  $("select").onchange = stop;
  window.addEventListener("pagehide", stop);
}
function appointment() {
  const people = ["Dr. Imran Saeed", "Dr. Ayesha Khan", "Ahmed Raza", "Dr. Sarah Ahmed"];
  const slots = ["9:30 AM", "11:30 AM", "2:30 PM", "4:00 PM"];
  app.innerHTML =
    heading(
      "Appointment planner",
      "Practice only. This does not contact a therapist or reserve a real appointment.",
    ) +
    `<div class="split"><form class="card"><label>Sample therapist<select id="person">${people.map((n) => "<option>" + n + "</option>").join("")}</select></label>
 <label>Future date<input required type="date" min="${tomorrow()}"></label>
 <label>Time<select id="slot">${slots.map((n) => "<option>" + n + "</option>").join("")}</select></label>
 <button>Add to plan</button></form><div class="card"><h2>Practice plan</h2><p id="plan"></p><button hidden id="cancel">Remove</button></div></div>`;
  function tomorrow() {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-");
  }
  const key = "plan:" + user.user_id;
  function render() {
    $("#plan").textContent = sessionStorage.getItem(key) || "Plans last for this tab only.";
    $("#cancel").hidden = !sessionStorage.getItem(key);
  }
  render();
  $("form").onsubmit = (e) => {
    e.preventDefault();
    if ($("input").value < tomorrow()) return notice("Choose a future date.");
    sessionStorage.setItem(key, [$("#person").value, $("input").value, $("#slot").value].join(" · "));
    render();
  };
  $("#cancel").onclick = () => {
    sessionStorage.removeItem(key);
    render();
  };
}
async function extra() {
  const screen = (title, sub, html) => {
    app.innerHTML =
      '<div class="narrow">' +
      heading(title, sub) +
      '<section class="card">' +
      html +
      "</section></div>";
  };
  switch (path) {
    case "/contactUs":
      screen(
        "Contact us",
        "For project feedback only. This inbox cannot provide urgent support.",
        `<form><label>Name<input name="name" maxlength="120" required></label>
   <label>Email<input type="email" name="email" maxlength="254" required></label>
   <label>Feedback<textarea name="message" rows="5" maxlength="3000" required></textarea></label>
   <button>Send feedback</button></form>`,
      );
      $("form").elements.name.value = user.username;
      $("form").elements.email.value = user.email;
      action(
        $("form"),
        async (e) => {
          const result = await api("contact", Object.fromEntries(new FormData(e.target)));
          notice(result.message);
          $("textarea").value = "";
        },
        "submit",
      );
      break;
    case "/profile":
      screen(
        "Your profile",
        "Account details",
        '<h2 id="profileName"></h2><p id="profileDetails"></p><a href="/settings">Settings →</a>',
      );
      $("#profileName").textContent = user.username;
      $("#profileDetails").textContent = user.email + " · " + user.role;
      break;
    case "/settings":
      screen(
        "Settings",
        "Playback volume is saved in this browser.",
        '<label>Sound volume<input type="range" min="0" max="100" value="20"></label><a href="/sounds">Soundscapes →</a><h3>Save a personal copy</h3><p>Includes up to 100 moods and journal entries, 50 latest self-care entries, today’s goals and your latest screening. The file contains personal information.</p><label class="goal"><input type="checkbox" id="omitText"> Leave out notes, journal text and written steps</label><button>Export JSON</button>',
      );
      $("input").value = localStorage.getItem("hubVolume") || "20";
      $("input").oninput = (e) => localStorage.setItem("hubVolume", e.target.value);
      action($(".card button"), async () => {
        const [moods, journal, assessment, goals, practicePage] = await Promise.all(
          ["mood", "journal", "assessments/latest", "goals?day=" + today(), "practice"].map((s) =>
            api("mental/" + s),
          ),
        );
        if ($("#omitText").checked) {
          for (const row of moods) delete row.note;
          for (const row of journal) delete row.body;
          for (const row of practicePage.items) {
            delete row.notes;
            delete row.next_step;
          }
        }
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([JSON.stringify({ moods, journal, assessment, goals, practicePage }, null, 2)], {
            type: "application/json",
          }),
        );
        a.download = "mindwell-" + today() + ".json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      });
      break;
    case "/sounds":
      soundscapes();
      break;
    case "/appointment":
      appointment();
      break;
    case "/support":
      screen(
        "Support practice",
        "Draft a message to someone you trust. Nothing is sent or saved.",
        '<label>What would you like to say?<textarea rows="5" placeholder="Do you have a moment to talk?"></textarea></label><button>Preview message</button><p id="draft"></p>',
      );
      $(".card button").onclick = () =>
        ($("#draft").textContent = $("textarea").value.trim() || "Write a message first.");
      break;
    case "/chatbot":
      screen(
        "Chat guide",
        "A scripted navigation guide. Messages are not monitored or saved.",
        '<form><label>Which tool are you looking for?<input required placeholder="Try mood, journal, or breathing"></label><button>Find a tool</button></form><p id="reply" role="status"></p><a href="/crisis">Urgent help →</a>',
      );
      $("form").onsubmit = (e) => {
        e.preventDefault();
        const input = $("input").value.toLowerCase();
        const match = tools.find(
          ([url, title]) =>
            input.includes(title.split(" ")[0].toLowerCase()) || input.includes(url.split("/").pop()),
        );
        $("#reply").innerHTML = match
          ? `<a href="/${match[0]}">Open ${match[1]} →</a>`
          : '<a href="/resources">Browse all tools →</a>';
      };
      break;
    case "/crisis":
      screen(
        "Urgent help",
        "This student project is not monitored.",
        "<h2>In immediate danger?</h2><p>Contact local emergency services now or go to the nearest emergency department. Ask someone you trust to stay with you.</p>",
      );
      break;
    case "/courses":
      screen(
        "Courses",
        "Choose a topic to see daily writing prompts.",
        "<label>Topic<select>" +
          Object.keys(courseDays)
            .map((n) => "<option>" + escapeText(n) + "</option>")
            .join("") +
          '</select></label><div id="days"></div><a href="/journal">Open journal →</a>',
      );
      $("select").onchange = () => {
        const topic = $("select").value;
        const prompts = [
          "What comes to mind when you think about " + topic + "?",
          "Describe one moment connected to this topic.",
          "What would you like to understand better?",
          "Who could you talk to about this?",
          "What is one step you want to try?",
        ];
        $("#days").innerHTML = prompts
          .slice(0, courseDays[topic])
          .map((s, i) => `<p><b>Day ${i + 1}</b> · ${escapeText(s)}</p>`)
          .join("");
      };
      $("select").onchange();
      break;
    case "/articles":
      screen(
        "Reading corner",
        "Short reflections",
        `<div class="stack">
   <details><summary>Noticing a pattern</summary><p>Look back at your notes for the week. Which places or activities show up more than once? Write one question you want to explore next week.</p></details>
   <details><summary>Making space between tasks</summary><p>Think about the gap between finishing one task and starting the next. What would you like to do with one free minute?</p></details>
   <details><summary>A small win</summary><p>A finished assignment is easy to remember. A first draft or a question you asked in class counts too. Which small step made today different?</p></details>
   </div>`,
      );
      break;
    default:
      location.replace("/dashboard");
  }
}
async function init() {
  user = await api("me");
  const active = document.querySelector('nav a[href="' + path + '"]') || $('nav a[href="/resources"]');
  active.setAttribute("aria-current", "page");
  const pages = {
    "/practice": practice,
    "/dashboard": dashboard,
    "/adminDashboard": () => dashboard(true),
    "/mental/mood": mood,
    "/mental/assessments": assessment,
    "/journal": journal,
    "/goals": goals,
    "/breathing": breathing,
    "/resources": () => {
      app.innerHTML = heading("All tools", "Choose where to start.") + cards(tools);
    },
  };
  if (pages[path]) await pages[path]();
  else await extra();
  app.setAttribute("aria-busy", "false");
}
init().catch((error) => {
  app.textContent = error.message + " ";
  const link = document.createElement("a");
  link.href = path;
  link.textContent = "Retry";
  app.append(link);
  app.setAttribute("aria-busy", "false");
});
