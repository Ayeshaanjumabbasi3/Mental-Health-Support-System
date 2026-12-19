"use strict";

// Uses the hub's existing signed-in API, date and escaping helpers.
// Drafts live only in this page. The final Save button is the sole write.
function practice() {
  const names = { ground: "Five senses", reflect: "Thought record", plan: "One small step" };
  const questions = {
    situation: "What happened, and how did you feel?",
    thought: "Which thought keeps coming back?",
    support: "What seems to support that thought?",
    counter: "What might you be overlooking?",
    balance: "What would be a fairer way to put it?",
  };
  const prompts = [
    ["see", "Look for a shape, a shadow or a colour."],
    ["feel", "Notice a texture, the chair or the floor beneath you."],
    ["hear", "Listen for a nearby sound, then a distant one."],
    ["smell", "Notice a familiar scent or recall one you like."],
    ["taste", "Notice a taste already there, or think of a favourite flavour."],
  ];
  const url = "mental/practice";
  let kind, draft, stage, count;
  const button = (id, text, cls = "") =>
    '<button type="button" class="' + cls + '" id="' + id + '">' + text + "</button>";
  const link = (hash, text) => '<a href="/practice#' + hash + '">' + text + "</a>";
  const help =
    '<p class="pw-foot">Use fictional examples. This student app is not monitored. <a href="/crisis">Urgent help →</a></p>';
  function draw(title, body) {
    document.title = title + " · MindWell Hub";
    app.innerHTML = '<div class="pw">' + body + help + "</div>";
    const h = app.querySelector("h1");
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function home() {
    draw(
      "Self-care",
      `<section class="hero"><small>Self-care studio</small><h1>What do you need right now?</h1><p>Choose one activity. Take it at your pace.</p>${link("history", "My steps & reflections →")}</section>
  <div class="grid">${[
    ["ground", "01", "Feel more present", "Notice your surroundings, one sense at a time."],
    ["reflect", "02", "Rethink a worry", "Weigh the evidence and write a more balanced thought."],
    ["plan", "03", "Make a small plan", "Choose one specific action you can come back to."],
  ]
    .map(
      ([key, num, title, sub]) =>
        `<a class="card pw-choice" href="/practice#${key}"><small>${num} &nbsp; / &nbsp; ${names[key]}</small><h2>${title}</h2><p>${sub}</p><b>Start →</b></a>`,
    )
    .join("")}</div>
   <p>Prefer something quieter? <a href="/breathing">Breathe with the timer</a> or <a href="/sounds">play a soundscape</a>.</p>`,
    );
  }
  function rating(key) {
    return `<fieldset><legend>Tension ${key === "before" ? "before you start" : "right now"} (optional)</legend>
  <div class="pw-score">${Array.from({ length: 11 }, (_, n) => `<label><input type="radio" name="${key}" value="${n}" ${draft[key] === n ? "checked" : ""}><span>${n}</span></label>`).join("")}</div>
  <div class="pw-label"><span>None</span>${button("clearRating", "Clear", "link")}<span>Very high</span></div></fieldset>`;
  }
  function fields(keys) {
    return keys
      .map(
        (k) =>
          `<label>${questions[k]}<textarea required rows="2" maxlength="600" name="${k}">${escapeText(draft.notes[k])}</textarea></label>`,
      )
      .join("");
  }
  function frame(title, intro, inner, cta, onSubmit, extra = "") {
    draw(
      title,
      `<div class="row pw-nav">${link("", "← All activities")}${link("history", "My steps & reflections →")}</div>
   <div class="pw-layout"><aside class="pw-cover"><small>${names[kind]}</small><h1>${title}</h1><p>${intro}</p></aside>
   <form id="exercise" class="card" autocomplete="off">${inner}
   <div class="row">${stage > 0 ? button("back", "Back", "link") : ""}<button type="submit" id="advance">${cta}</button>${extra}</div></form></div>`,
    );
    const form = $("#exercise");
    function remember() {
      for (const el of form.elements) {
        if (el.tagName === "TEXTAREA") {
          if (el.name === "step") draft.step = el.value.trim() || null;
          else draft.notes[el.name] = el.value.trim();
        } else if (el.type === "radio" && el.checked) draft[el.name] = Number(el.value);
      }
    }
    if ($("#clearRating"))
      $("#clearRating").onclick = () => {
        form.querySelectorAll("input").forEach((el) => {
          el.checked = false;
          draft[el.name] = null;
        });
      };
    if ($("#back"))
      $("#back").onclick = () => {
        remember();
        stage--;
        render();
      };
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (form.getAttribute("aria-busy") === "true") return;
      for (const el of form.querySelectorAll("textarea[required]")) {
        if (!el.value.trim()) {
          el.focus();
          notice("Add a few words to continue.");
          return;
        }
      }
      remember();
      form.setAttribute("aria-busy", "true");
      const buttons = form.querySelectorAll("button");
      buttons.forEach((b) => (b.disabled = true));
      try {
        await onSubmit();
      } catch (err) {
        notice(err.message);
      } finally {
        form.removeAttribute("aria-busy");
        buttons.forEach((b) => (b.disabled = false));
      }
    };
  }
  function next() {
    stage++;
    render();
  }
  function senses() {
    const index = stage - 1,
      [sense, hint] = prompts[index],
      target = 5 - index;
    const dots = Array.from(
      { length: target },
      (_, i) => `<i class="${i < count[index] ? "filled" : ""}"></i>`,
    ).join("");
    frame(
      "Notice " + target + (target === 1 ? " thing" : " things") + " you can " + sense + ".",
      hint,
      `<small>Sense ${stage} of 5</small><progress aria-label="Current sense" max="5" value="${stage}"></progress>
    <div class="pw-dots" aria-hidden="true">${dots}</div><h2 id="counter" role="status">${count[index]} of ${target} noticed</h2>
    <p>Tap once for each thing. Skip any sense that feels uncomfortable or inaccessible.</p>`,
      count[index] === target ? "Continue →" : "I noticed one",
      () => {
        if (count[index] === target) {
          next();
          return;
        }
        count[index]++;
        $("#undoTap").hidden = false;
        document.querySelectorAll(".pw-dots i")[count[index] - 1].classList.add("filled");
        $("#counter").textContent = count[index] + " of " + target + " noticed";
        if (count[index] === target) $("#advance").textContent = "Continue →";
      },
      button("undoTap", "Undo tap", "link") + button("skip", "Skip this sense", "link"),
    );
    $("#undoTap").hidden = !count[index];
    $("#undoTap").onclick = () => {
      if (count[index] > 0) {
        count[index]--;
        senses();
      }
    };
    $("#skip").onclick = () => {
      next();
    };
  }
  function render() {
    if (stage === 0) {
      const start = {
        ground: [
          "Pause for a moment.",
          "Try the 5–4–3–2–1 exercise. There is no timer. Stop whenever you want.",
        ],
        reflect: [
          "Take a second look.",
          "Try a CBT-inspired writing exercise. Pick an everyday worry you feel comfortable exploring.",
        ],
        plan: ["Start small.", "Choose something within reach. Think about what, where and when."],
      }[kind];
      frame(
        ...start,
        rating("before") +
          "<p>This exercise is only saved when you choose Save. Leaving this activity discards your draft.</p>",
        "Begin →",
        next,
      );
    } else if (kind === "ground" && stage <= 5) senses();
    else if (kind === "reflect" && stage <= 3) {
      const [title, intro, keys] = [
        [
          "Name the worry.",
          "Describe one moment. What went through your mind?",
          ["situation", "thought"],
        ],
        [
          "Check the evidence.",
          "Look at both sides. Try to separate facts from guesses.",
          ["support", "counter"],
        ],
        [
          "Find a fairer thought.",
          "What would you say to a friend in this situation?",
          ["balance"],
        ],
      ][stage - 1];
      const examples = [
        "I missed one answer and felt embarrassed. I thought the whole interview went badly.",
        "I did miss one question. I also finished the task and explained my approach.",
        "One missed question does not tell me the outcome. I can prepare it for next time.",
      ];
      const evidence = stage === 3
        ? `<details><summary>Review both sides</summary><p>${escapeText(draft.notes.support)}</p><p>${escapeText(draft.notes.counter)}</p></details>`
        : "";
      const context =
        stage === 1 ? "" : `<blockquote>${escapeText(draft.notes.thought)}</blockquote>`;
      frame(
        title,
        intro,
        `<small>Reflection ${stage} of 3</small>${context}${evidence}${fields(keys)}<details><summary>See an example</summary><p>${examples[stage - 1]}</p></details>`,
        "Continue →",
        next,
      );
    } else {
      const plan = kind === "plan";
      const starters = ["Review one page after lunch", "Take a short screen break", "Check in with a friend"];
      const suggestions = plan
        ? '<details><summary>Need a starting point?</summary>' +
          starters.map((label, i) => button("idea" + i, label, "link")).join("<br>") + "</details>"
        : "";
      const reminder =
        kind === "reflect" ? `<blockquote>${escapeText(draft.notes.balance)}</blockquote>` : "";
      frame(
        plan ? "What will you try?" : "Check in again.",
        plan
          ? "For example, review one page after lunch. You can mark it done later."
          : "A change in tension is not required. Keep what feels useful.",
        reminder +
          (plan ? "" : rating("after")) +
          `${suggestions}<label>My next step${plan ? "" : " (optional)"}<textarea name="step" maxlength="240" ${plan ? "required" : ""} rows="2" placeholder="One thing, at one time…">${escapeText(draft.step)}</textarea></label>
     <p>Save to your account? Database administrators can read saved entries.</p>`,
        plan ? "Save step" : "Save reflection",
        async () => {
          const submitted = draft;
          await api(url, submitted);
          if (draft !== submitted) return;
          draft = null;
          draw(
            "Saved",
            `<section class="hero"><small>Saved to your account</small><h1>${plan ? "Step saved." : "Reflection saved."}</h1>
        <p>You can revisit or remove this entry at any time.</p><a class="button" href="/practice#history">Review my steps →</a></section>
        ${kind === "ground" ? link("reflect", "Work through a thought →") : link("", "Choose another activity →")}`,
          );
        },
        button("discard", "Finish without saving", "link"),
      );
      if (plan) starters.forEach((text, i) => {
        $("#idea" + i).onclick = () => {
          const input = $('textarea[name="step"]');
          if (!input.value.trim() || confirm("Replace the current draft step?")) input.value = text;
          input.focus();
        };
      });
      $("#discard").onclick = () => {
        location.hash = "";
        notice("Finished without saving.");
      };
    }
  }
  async function history() {
    let filter = "all";
    let concealed = false;
    const filters = {all:"All entries", open:"Open steps", done:"Completed steps", ...names};
    let rows = [],
      cursor = null;
    draw("My steps", '<h1>My steps & reflections</h1><p role="status">Loading…</p>');
    const historyRoot = app.firstChild;
    function ratings(row) {
      const {before_score: before, after_score: after} = row;
      if (before == null && after == null) return "";
      if (before == null) return `<p>Tension after practice · ${after}/10</p>`;
      if (after == null) return `<p>Starting tension · ${before}/10</p>`;
      return `<p>Tension before and after · ${before} → ${after} / 10</p>`;
    }
    function display() {
      if (app.firstChild !== historyRoot) return;
      const shown = rows.filter((r) => {
        if (filter === "open") return r.next_step && !r.done;
        if (filter === "done") return r.done;
        return filter === "all" || r.kind === filter;
      });
      const rated = shown.filter((r) => r.before_score != null && r.after_score != null);
      const less = rated.filter((r) => r.after_score < r.before_score).length;
      const same = rated.filter((r) => r.after_score === r.before_score).length;
      const steps = shown.filter((r) => r.next_step);
      const done = steps.filter((r) => r.done).length;
      historyRoot.innerHTML = `<div class="row pw-nav">${link("", "← All activities")}${link("plan", "+ Plan a step")}</div>
    <h1>My steps & reflections</h1>
    <div class="pw-controls">${button("privacy", concealed ? "Show writing" : "Hide writing", "link")}<label>Show <select id="historyFilter">${Object.entries(filters).map(([id,name]) =>
      `<option value="${id}" ${filter === id ? "selected" : ""}>${name}</option>`).join("")}</select></label></div>
    <div class="pw-summary"><div><small>Steps completed</small><h2>${done} of ${steps.length}</h2></div>
    <div><small>Tension after practice</small><h2>${rated.length ? less + " lower · " + same + " unchanged · " + (rated.length - less - same) + " higher" : "No paired ratings yet"}</h2>
    <span>Self-ratings only. Showing ${shown.length} ${shown.length === 1 ? "entry" : "entries"}.</span></div></div>
    <div id="records">${
      shown
        .map(
          (
            r,
          ) => `<section class="card" data-id="${r.id}"><div class="row pw-nav"><b>${names[r.kind]}</b><time>${formatDate(r.created_at)}</time></div>
      ${ratings(r)}
      ${
        r.notes && !concealed
          ? `<blockquote>${escapeText(r.notes.balance)}</blockquote><details><summary>Read thought record</summary>${Object.keys(
              questions,
            )
              .map((k) => `<b>${questions[k]}</b><p>${escapeText(r.notes[k])}</p>`)
              .join("")}</details>`
          : ""
      }
      ${r.next_step ? `<div class="pw-task"><strong>${r.done ? "✓ " : ""}${concealed ? "Personal step" : escapeText(r.next_step)}</strong><button class="toggle">${r.done ? "Undo completion" : "Mark done"}</button></div>` : ""}
      <button class="link remove">Delete entry</button></section>`,
        )
        .join("") || (rows.length ? "<p>No matching entries on the loaded pages.</p>" : "<p>Nothing saved yet. " + link("", "Try an activity →") + "</p>")
    }</div>
    ${cursor ? button("more", "Load older entries") : ""}${help}`;
      $("#privacy").onclick = () => {
        concealed = !concealed;
        display();
        $("#privacy").focus();
      };
      $("#historyFilter").onchange = (e) => {
        filter = e.target.value;
        display();
        $("#historyFilter").focus();
      };
      if (cursor) action($("#more"), read);
      for (const card of historyRoot.querySelectorAll("[data-id]")) {
        const id = Number(card.dataset.id),
          entry = rows.find((r) => r.id === id);
        function bind(selector, update) {
          const b = card.querySelector(selector);
          if (b)
            action(b, async () => {
              if (historyRoot.getAttribute("aria-busy") === "true") return;
              historyRoot.setAttribute("aria-busy", "true");
              try {
                const message = await update();
                if (!message) return;
                display();
                notice(message);
                const target = historyRoot.querySelector('[data-id="' + id + '"] .toggle');
                (target || $("#historyFilter")).focus();
              } finally {
                historyRoot.removeAttribute("aria-busy");
              }
            });
        }
        bind(".toggle", async () => {
          entry.done = (await api(url + "/" + id, { done: !entry.done }, "PATCH")).done;
          return entry.done ? "Step completed." : "Step reopened.";
        });
        bind(".remove", async () => {
          if (!confirm("Permanently delete this reflection and its step?")) return;
          await api(url + "/" + id, {}, "DELETE");
          rows = rows.filter((r) => r.id !== id);
          return "Entry deleted.";
        });
      }
    }
    async function read() {
      if (historyRoot.getAttribute("aria-busy") === "true") return;
      historyRoot.setAttribute("aria-busy", "true");
      try {
        const page = await api(url + (cursor ? "?cursor=" + cursor : ""));
        rows.push(...page.items);
        cursor = page.cursor;
        display();
      } catch (error) {
        if (app.firstChild !== historyRoot) return;
        if (cursor) throw error;
        historyRoot.innerHTML = '<h1>My steps & reflections</h1><p role="alert">' +
          escapeText(error.message) + '</p>' + button("retryHistory", "Retry") + help;
        action($("#retryHistory"), read);
      } finally {
        historyRoot.removeAttribute("aria-busy");
      }
    }
    await read();
  }
  async function routePractice() {
    kind = location.hash.slice(1);
    draft = null;
    if (kind === "history") return history();
    if (!Object.hasOwn(names, kind)) return home();
    stage = 0;
    count = [0, 0, 0, 0, 0];
    draft = { kind, before: null, after: null, step: null, notes: kind === "reflect" ? {} : null };
    render();
  }
  window.addEventListener("hashchange", () =>
    routePractice().catch((err) => {
      draw(
        "Unable to load",
        "<h1>Unable to load</h1><p>" +
          escapeText(err.message) +
          "</p>" +
          link("", "Back to self-care"),
      );
    }),
  );
  return routePractice();
}
