const list = document.getElementById("list");
const status = document.getElementById("status");
const blank = () => ({ name: "", age: "", gender: "", idType: "Aadhaar", aadhaar: "" });
let pilgrims = [];

const save = () => chrome.storage.session.set({ pilgrims });

function render() {
  list.innerHTML = "";
  pilgrims.forEach((p) => {
    const box = document.createElement("fieldset");
    box.innerHTML = `
      <input data-k="name" placeholder="Name" aria-label="Name">
      <input data-k="age" placeholder="Age" aria-label="Age" inputmode="numeric" maxlength="3">
      <select data-k="gender" class="wide" aria-label="Gender">
        <option value="">Gender</option><option>Male</option><option>Female</option>
      </select>
      <select data-k="idType" class="wide" aria-label="ID proof"><option>Aadhaar</option><option>Passport</option></select>
      <input data-k="aadhaar" class="wide" type="password" placeholder="ID number" aria-label="ID number" maxlength="12" autocomplete="off">`;
    box.querySelectorAll("[data-k]").forEach((el) => {
      el.value = p[el.dataset.k] ?? "Aadhaar";
      el.oninput = () => { p[el.dataset.k] = el.value.trim(); save(); };
    });
    const id = box.querySelector('[data-k="aadhaar"]');
    id.onfocus = () => (id.type = "text");
    id.onblur = () => (id.type = "password");
    list.appendChild(box);
  });
}

document.getElementById("add").onclick = () => { pilgrims.push(blank()); render(); save(); };

document.getElementById("clear").onclick = async () => {
  await chrome.storage.session.remove("pilgrims");
  pilgrims = [blank()];
  render();
  status.textContent = "Details cleared.";
};

document.getElementById("fill").onclick = async () => {
  const filled = pilgrims.filter((p) => p.name || p.age || p.gender || p.aadhaar); // skip empty rows
  if (!filled.length) { status.textContent = "Enter at least one pilgrim."; return; }
  for (const [i, p] of filled.entries()) {
    const passport = p.idType === "Passport";
    const idOk = passport ? /^[a-z0-9]{6,12}$/i.test(p.aadhaar) : /^\d{12}$/.test(p.aadhaar);
    const problem = !p.name || !p.age || !p.gender ? "enter name, age and gender"
      : !idOk ? (passport ? "check the passport number" : "Aadhaar must be 12 digits") : "";
    if (problem) { status.textContent = `Pilgrim ${i + 1}: ${problem}.`; return; }
  }
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id }, func: fillForm, args: [filled]
    });
    status.textContent = `Filled ${result} of ${filled.length * 5} fields. Please check them.`;
  } catch {
    status.textContent = "Open the TTD booking form in this tab, then try again.";
  }
};

// Runs inside the TTD page.
async function fillForm(pilgrims) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const describe = (el) => [el.name, el.id, el.placeholder, el.getAttribute("aria-label"),
    el.labels?.[0]?.textContent, el.parentElement?.textContent].join(" ").toLowerCase();
  // Adjust these patterns to match the real form.
  const find = (re) => [...document.querySelectorAll("input, select")]
    .filter((el) => el.offsetParent && re.test(describe(el)));
  const fields = {
    name: find(/\bname\b/),
    age: find(/\bage\b/),
    gender: find(/gender/),
    idType: find(/(id proof|photo id)(?!.*number)/),
    aadhaar: find(/id (proof )?number|aadhaa?r number|photo id number/)
  };
  const set = (el, value) => {
    const proto = el.tagName === "SELECT" ? HTMLSelectElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(proto.prototype, "value").set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  let count = 0;
  for (let i = 0; i < pilgrims.length; i++) {
    for (const key of ["name", "age", "gender", "idType", "aadhaar"]) {
      const el = fields[key][i];
      if (!el) continue;
      const value = pilgrims[i][key] ?? "Aadhaar";
      if (key === "gender" || key === "idType") {
        // "Aadhaar" also matches "Aadhaar Card" or "Aadhar".
        const wanted = value === "Aadhaar" ? /^aadh?a+r/i : new RegExp(`^${value}`, "i");
        const matches = (o) => wanted.test(o.textContent.trim());
        if (el.tagName === "SELECT") {
          const option = [...el.options].find(matches);
          if (!option) continue;
          set(el, option.value);
        } else {
          el.click(); // custom dropdown
          await wait(200);
          const option = [...document.querySelectorAll("li, [role='option'], div, span")]
            .find((o) => o.offsetParent && !o.children.length && matches(o));
          if (!option) continue;
          option.click();
          await wait(200);
        }
      } else {
        set(el, value);
      }
      count++;
    }
  }
  return count;
}

chrome.storage.session.get("pilgrims").then((d) => {
  pilgrims = d.pilgrims?.length ? d.pilgrims : [blank()];
  render();
});