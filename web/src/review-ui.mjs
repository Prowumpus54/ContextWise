import { entry, labels, merge, assess, encode, handoff } from "./review.mjs";
import { MAX_IMPORT_BYTES } from "./validate.mjs";

export function initReview(getProject) {
  const el = id => document.getElementById("review-" + id);
  const field = id => el(id).value;
  const status = message => { el("status").textContent = message; };
  const reviews = new WeakMap();
  const dirty = new Set();
  let project;
  let pending = false;
  const rows = () => reviews.get(project) || [];
  const selected = () => project.events.find(event => event.id === field("event"));
  const describe = e => e.summary + "\nSources: " + (e.sourceRefs.join(" · ") || "None recorded");
  function inspect() {
    el("original").textContent = selected() ? describe(selected()) : "No events";
  }
  for (const [key,label] of labels) el("kind").add(new Option(label,key));
  el("event").onchange = inspect;
  function draw() {
    const results = assess(project,rows());
    const count = results.filter(r => r.status === "Current").length;
    el("count").textContent = count + " current · " + (results.length-count) + " excluded";
    el("save").disabled = !results.length;
    el("export").disabled = !count;
    el("open").disabled = !!results.length;
    el("add").disabled = !project.events.length;
    el("list").replaceChildren();
    for (const r of results) {
      const card = document.createElement("article");
      if (r.status !== "Current") card.dataset.muted = "";
      const title = document.createElement("strong");
      title.textContent = r.status + " · " + labels.get(r.kind) + " · " + r.snapshot.title;
      const by = document.createElement("small");
      by.textContent = r.reviewer + " · " + r.at + " · " + r.snapshot.id;
      const body = document.createElement("p");
      body.textContent = r.note + (r.source ? "\nReference: " + r.source : "");
      const original = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = "Original record · " + r.snapshot.date;
      const text = document.createElement("p");
      text.textContent = describe(r.snapshot);
      original.append(summary,text);
      card.append(title,by,body,original);
      el("list").append(card);
    }
  }
  el("form").onsubmit = event => {
    event.preventDefault();
    try {
      const next = entry(selected(),field("kind"),field("note"),field("author"),field("source"));
      const updated = [...rows(),next];
      encode(project,updated);
      reviews.set(project,updated);
      dirty.add(project);
      el("note").value = el("source").value = "";
      draw();
      status("Added in this tab. Only the last review of each matching event enters the reviewed handoff.");
    } catch (err) { status(err.message); }
  };
  el("open").onclick = () => el("file").click();
  el("file").onchange = async () => {
    const file = el("file").files[0];
    el("file").value = "";
    if (!file || pending) return;
    const target = project;
    pending = true;
    try {
      if (file.size > MAX_IMPORT_BYTES) throw Error();
      const raw = JSON.parse(await file.text());
      if (target !== project || rows().length) return;
      reviews.set(project,merge(project,[],raw));
      draw();
      status("Review restored. Check excluded notes and all source references before sharing.");
    } catch { if (target === project) status("Cannot restore. Check the project, review format and 2 MB limit."); }
    finally { pending = false; }
  };
  function download(review) {
    const link = document.createElement("a");
    const data = review ? encode(project,rows()) : handoff(project,rows());
    link.href = URL.createObjectURL(new Blob([data],{type:review?"application/json":"text/plain"}));
    link.download = "contextwise-" + project.id + (review?"-review.json":"-reviewed.txt");
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),3000);
    if (review) dirty.delete(project);
    status("Download requested. Check the file before leaving or sharing.");
  }
  el("save").onclick = () => download(true);
  el("export").onclick = () => download(false);
  window.addEventListener("beforeunload",event=>{
    if (dirty.size) { event.preventDefault(); event.returnValue = true; }
  });
  return {
    replaceWorkspace() {
      if (dirty.size && !window.confirm("Discard unsaved reviews for all projects? Cancel to save each project first.")) return false;
      dirty.clear();
      return true;
    },
    refresh(active) {
      const next = getProject();
      if (project !== next) {
        project = next;
        el("form").reset();
        el("project").textContent = project.title + " · " + project.id;
        el("event").replaceChildren(...project.events.map(e=>new Option(e.date+" · "+e.title+" ["+e.id+"]",e.id)));
        status("Restore a saved review before adding new notes. Reviewer names are unverified.");
        draw();
      }
      if (active && !field("note") && !field("source")) el("event").value = active.id;
      inspect();
    }
  };
}
