// QuickSplit by SWC logic
(function(){
  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));

  const literal = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const state = {
    people: ["You", "Friend 1", "Friend 2"],
    items: [], // {name, price, assignees: [index]}
    gst: 9,
    svc: 10,
    roundToFiveCents: true
  };

  const peopleList = $("#peopleList");
  const personName = $("#personName");
  const addPersonBtn = $("#addPersonBtn");
  const resetPeopleBtn = $("#resetPeopleBtn");

  const gstInput = $("#gstInput");
  const svcInput = $("#svcInput");
  const roundToggle = $("#roundToggle");

  const itemForm = $("#itemForm");
  const itemName = $("#itemName");
  const itemPrice = $("#itemPrice");
  const assigneesWrap = $("#assignees");
  const itemsTableBody = $("#itemsTable tbody");

  const totalsGrid = $("#totalsGrid");
  const exportCsvBtn = $("#exportCsvBtn");
  const copyLinkBtn = $("#copyLinkBtn");
  const resetAllBtn = $("#resetAllBtn");

  // Helpers
  const fmt = n => "SGD " + n.toFixed(2);
  const toCents = n => Math.round(n * 100);
  const fromCents = c => c / 100;

  function roundToNearest5Cents(amount){
    const cents = toCents(amount);
    const rounded = Math.round(cents / 5) * 5;
    return fromCents(rounded);
  }

  function saveToUrl(){
    const payload = {
      p: state.people,
      it: state.items,
      g: state.gst,
      s: state.svc,
      r: state.roundToFiveCents
    };
    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
    const url = new URL(window.location.href);
    url.searchParams.set("q", encoded);
    history.replaceState(null, "", url.toString());
  }

  function loadFromUrl(){
    const url = new URL(window.location.href);
    const q = url.searchParams.get("q");
    if(!q) return;
    try {
      const payload = JSON.parse(decodeURIComponent(escape(atob(q))));
      state.people = payload.p || state.people;
      state.items = payload.it || state.items;
      state.gst = payload.g ?? state.gst;
      state.svc = payload.s ?? state.svc;
      state.roundToFiveCents = payload.r ?? state.roundToFiveCents;
    } catch(e){
      console.warn("Failed to load state from URL", e);
    }
  }

  function renderPeople(){
    peopleList.innerHTML = "";
    state.people.forEach((name, idx) => {
      const el = document.createElement("div");
      el.className = "pill";
      el.innerHTML = `<span>${literal(name)}</span> <span class="remove" title="Remove">×</span>`;
      el.querySelector(".remove").addEventListener("click", () => {
        // clean up assignments in items
        state.items.forEach(it => {
          it.assignees = it.assignees.filter(i => i !== idx).map(i => i > idx ? i - 1 : i);
        });
        state.people.splice(idx, 1);
        renderAll();
      });
      peopleList.appendChild(el);
    });
    renderAssigneePills();
  }

  function renderAssigneePills(){
    assigneesWrap.innerHTML = "";
    state.people.forEach((name, idx) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "assignee";
      b.textContent = name;
      b.dataset.idx = idx;
      b.addEventListener("click", () => {
        b.classList.toggle("active");
      });
      assigneesWrap.appendChild(b);
    });
  }

  function renderItems(){
    itemsTableBody.innerHTML = "";
    state.items.forEach((it, idx) => {
      const tr = document.createElement("tr");
      const shareNames = it.assignees.map(i => state.people[i]).join(", ");
      tr.innerHTML = `
        <td>${literal(it.name)}</td>
        <td>${fmt(it.price)}</td>
        <td>${literal(shareNames || "None set")}</td>
        <td class="actions"><button class="btn btn-ghost small" data-remove="${idx}">Remove</button></td>
      `;
      itemsTableBody.appendChild(tr);
    });
    // wire remove buttons
    $$("button[data-remove]").forEach(btn => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.remove, 10);
        state.items.splice(idx, 1);
        renderAll();
      });
    });
  }

  function computeTotals(){
    const n = state.people.length;
    const perPerson = Array.from({length:n}, () => ({
      name: "", base:0, gst:0, svc:0, total:0
    }));
    state.people.forEach((name,i)=> perPerson[i].name = name);

    // sum base by splitting each item over its assignees
    state.items.forEach(it => {
      const shareCount = it.assignees.length || n; // if no assignees, split among all
      const shareValue = it.price / shareCount;
      if(shareCount === 0){
        for(let i=0;i<n;i++) perPerson[i].base += shareValue;
      }else{
        it.assignees.forEach(i => perPerson[i].base += shareValue);
      }
    });

    // compute charges proportionally
    const totalBase = perPerson.reduce((s,p)=> s + p.base, 0);
    if(totalBase > 0){
      perPerson.forEach(p => {
        const gstAmt = p.base * state.gst / 100;
        const svcAmt = p.base * state.svc / 100;
        let sum = p.base + gstAmt + svcAmt;
        if(state.roundToFiveCents) sum = roundToNearest5Cents(sum);
        p.gst = gstAmt;
        p.svc = svcAmt;
        p.total = sum;
      });
    }

    return perPerson;
  }

  function renderTotals(){
    const data = computeTotals();
    totalsGrid.innerHTML = "";
    data.forEach(p => {
      const card = document.createElement("div");
      card.className = "total-card";
      card.innerHTML = `
        <h3>${literal(p.name)}</h3>
        <div class="total-row"><span>Base</span><span>${fmt(p.base)}</span></div>
        <div class="total-row"><span>GST</span><span>${fmt(p.gst)}</span></div>
        <div class="total-row"><span>Service</span><span>${fmt(p.svc)}</span></div>
        <div class="total-row"><span class="total-amt">Total</span><span class="total-amt">${fmt(p.total)}</span></div>
      `;
      totalsGrid.appendChild(card);
    });
  }

  function renderCharges(){
    gstInput.value = state.gst;
    svcInput.value = state.svc;
    roundToggle.checked = state.roundToFiveCents;
  }

  function renderAll(){
    renderPeople();
    renderItems();
    renderCharges();
    renderTotals();
    saveToUrl();
  }

  // Events
  addPersonBtn.addEventListener("click", () => {
    const name = personName.value.trim();
    if(!name) return;
    state.people.push(name);
    personName.value = "";
    renderAll();
  });

  resetPeopleBtn.addEventListener("click", () => {
    state.people = ["You", "Friend 1", "Friend 2"];
    renderAll();
  });

  gstInput.addEventListener("input", () => { state.gst = Math.max(0, parseFloat(gstInput.value||"0")); renderTotals(); saveToUrl(); });
  svcInput.addEventListener("input", () => { state.svc = Math.max(0, parseFloat(svcInput.value||"0")); renderTotals(); saveToUrl(); });
  roundToggle.addEventListener("change", () => { state.roundToFiveCents = roundToggle.checked; renderTotals(); saveToUrl(); });

  itemForm.addEventListener("submit", e => {
    e.preventDefault();
    const name = itemName.value.trim();
    const price = parseFloat(itemPrice.value||"0");
    if(!name || isNaN(price) || price <= 0) return;
    const selected = $$(".assignee.active").map(b => parseInt(b.dataset.idx,10));
    const item = { name, price, assignees: selected };
    state.items.push(item);
    itemForm.reset();
    renderAssigneePills();
    renderAll();
  });

  exportCsvBtn.addEventListener("click", () => {
    const totals = computeTotals();
    const lines = [["Name","Base","GST","Service","Total"]]
      .concat(totals.map(p => [p.name, p.base.toFixed(2), p.gst.toFixed(2), p.svc.toFixed(2), p.total.toFixed(2)]));
    const csv = lines.map(r => r.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(",")).join("\n");
    const blob = new Blob([csv], {type:"text/csv"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "quicksplit_totals.csv";
    a.click();
    URL.revokeObjectURL(url);
  });

  copyLinkBtn.addEventListener("click", async () => {
    saveToUrl();
    try{
      await navigator.clipboard.writeText(location.href);
      copyLinkBtn.textContent = "Link copied";
      setTimeout(()=> copyLinkBtn.textContent = "Copy sharable link", 1200);
    }catch{
      alert("Copy failed. You can manually copy the address bar.");
    }
  });

  resetAllBtn.addEventListener("click", () => {
    if(!confirm("Clear everything and start again?")) return;
    state.people = ["You", "Friend 1", "Friend 2"];
    state.items = [];
    state.gst = 9;
    state.svc = 10;
    state.roundToFiveCents = true;
    const url = new URL(window.location.href);
    url.searchParams.delete("q");
    history.replaceState(null, "", url.toString());
    renderAll();
  });

  // boot
  loadFromUrl();
  renderAll();
})();
