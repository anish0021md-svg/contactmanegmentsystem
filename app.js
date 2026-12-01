class Contact {
  constructor({ id, name, phone, email, group = "Friends", favorite = false, createdAt = Date.now() }) {
    Object.assign(this, { id, name, phone, email, group, favorite, createdAt });
  }

  matches(query) {
    return [this.name, this.phone, this.email, this.group]
      .some((value) => value.toLowerCase().includes(query));
  }
}

class Backend {
  constructor() {
    this.contacts = [];
    this.storageKey = "contact-management-system";
    this.ready = this.load();
  }

  async load() {
    try {
      const response = await fetch("/api/contacts");
      if (!response.ok) throw new Error();
      const saved = await response.json();
      this.contacts = Array.isArray(saved) ? saved.map((contact) => new Contact(contact)) : [];
      localStorage.setItem(this.storageKey, JSON.stringify(saved));
    } catch {
      try {
        const saved = JSON.parse(localStorage.getItem(this.storageKey));
        this.contacts = Array.isArray(saved) ? saved.map((contact) => new Contact(contact)) : [];
      } catch {
        this.contacts = [];
      }
    }
  }

  persistLocally() {
    localStorage.setItem(this.storageKey, JSON.stringify(this.contacts));
  }

  async saveContact(contact) {
    let saved = null;
    try {
      const response = await fetch("/api/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(contact),
      });
      if (response.ok) saved = await response.json();
    } catch {
      saved = null;
    }
    if (!saved) {
      saved = {
        ...contact,
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        favorite: false,
        createdAt: Date.now(),
      };
    }
    this.contacts.unshift(new Contact(saved));
    this.persistLocally();
  }

  async updateContact(id, updates) {
    const contact = this.contacts.find((item) => item.id === id);
    if (!contact) return;
    Object.assign(contact, updates);
    try {
      await fetch(`/api/contacts/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
    } catch {
      // The browser copy is still saved locally.
    }
    this.persistLocally();
  }

  async toggleFavorite(id) {
    const contact = this.contacts.find((item) => item.id === id);
    if (!contact) return;
    await this.updateContact(id, { favorite: !contact.favorite });
  }

  async deleteContact(id) {
    const index = this.contacts.findIndex((contact) => contact.id === id);
    if (index === -1) return;
    this.contacts.splice(index, 1);
    try {
      await fetch(`/api/contacts/${encodeURIComponent(id)}`, { method: "DELETE" });
    } catch {
      // The browser copy is still saved locally.
    }
    this.persistLocally();
  }

  getContacts() {
    return [...this.contacts];
  }
}

const backend = new Backend();
const contactRows = document.querySelector("#contactRows");
const emptyState = document.querySelector("#emptyState");
const emptyMessage = document.querySelector("#emptyMessage");
const searchInput = document.querySelector("#searchInput");
const dialog = document.querySelector("#contactDialog");
const form = document.querySelector("#contactForm");
const formError = document.querySelector("#formError");
const pageTitle = document.querySelector("#pageTitle");
const groupFilter = document.querySelector("#groupFilter");
const resultCount = document.querySelector("#resultCount");
let activeView = "all";
let editingId = null;

function refreshTable(contacts) {
  contactRows.replaceChildren();

  contacts.forEach((contact) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>
        <div class="contact-name">
          <div class="avatar"></div>
          <div><strong></strong><span class="group-badge"></span></div>
        </div>
      </td>
      <td></td>
      <td></td>
      <td class="row-actions">
        <button class="favorite-button" type="button" title="Favorite contact" aria-label="Favorite ${contact.name}">
          <svg viewBox="0 0 24 24"><path d="m12 2.8 2.8 5.7 6.3.9-4.5 4.4 1.1 6.2-5.7-3-5.7 3 1.1-6.2-4.5-4.4 6.3-.9Z"></path></svg>
        </button>
        <button class="edit-button" type="button" title="Edit contact" aria-label="Edit ${contact.name}">
          <svg viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"></path></svg>
        </button>
        <button class="delete-button" type="button" title="Delete contact" aria-label="Delete ${contact.name}">
          <svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V3h8v3m3 0-1 15H6L5 6m5 4v7m4-7v7"></path></svg>
        </button>
      </td>
    `;
    const cells = row.querySelectorAll("td");
    const initials = contact.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
    cells[0].querySelector(".avatar").textContent = initials;
    cells[0].querySelector("strong").textContent = contact.name;
    cells[0].querySelector(".group-badge").textContent = contact.group;
    cells[1].textContent = contact.phone;
    cells[2].textContent = contact.email;
    const favoriteButton = row.querySelector(".favorite-button");
    favoriteButton.classList.toggle("active", contact.favorite);
    favoriteButton.addEventListener("click", async () => {
      try {
        await backend.toggleFavorite(contact.id);
        applyFilters();
      } catch (error) {
        formError.textContent = error.message;
      }
    });
    row.querySelector(".edit-button").addEventListener("click", () => openDialog(contact));
    row.querySelector(".delete-button").addEventListener("click", async () => {
      if (window.confirm(`Delete ${contact.name}?`)) {
        try {
          await backend.deleteContact(contact.id);
          applyFilters();
        } catch (error) {
          formError.textContent = error.message;
        }
      }
    });
    contactRows.appendChild(row);
  });

  emptyState.hidden = contacts.length !== 0;
  resultCount.textContent = `${contacts.length} contact${contacts.length === 1 ? "" : "s"}`;
  document.querySelector("#allCount").textContent = backend.getContacts().length;
  document.querySelector("#favoriteCount").textContent = backend.getContacts().filter((contact) => contact.favorite).length;
  if (contacts.length === 0) {
    emptyMessage.textContent = searchInput.value.trim()
      ? "Try a different name."
      : "Add your first contact to get started.";
  }
}

function applyFilters() {
  const query = searchInput.value.trim().toLowerCase();
  let contacts = backend.getContacts();
  if (activeView === "favorites") contacts = contacts.filter((contact) => contact.favorite);
  if (activeView === "recent") contacts = contacts.slice(0, 10);
  if (groupFilter.value) contacts = contacts.filter((contact) => contact.group === groupFilter.value);
  if (query) contacts = contacts.filter((contact) => contact.matches(query));
  refreshTable(contacts);
}

function openDialog(contact = null) {
  editingId = contact?.id || null;
  form.reset();
  document.querySelector("#dialogEyebrow").textContent = contact ? "Contact details" : "New contact";
  document.querySelector("#dialogTitle").textContent = contact ? "Edit contact" : "Add contact";
  document.querySelector("#contactForm button[type='submit']").textContent = contact ? "Save changes" : "Save contact";
  if (contact) {
    document.querySelector("#nameInput").value = contact.name;
    document.querySelector("#phoneInput").value = contact.phone;
    document.querySelector("#emailInput").value = contact.email;
    document.querySelector("#groupInput").value = contact.group;
  }
  formError.textContent = "";
  dialog.showModal();
  document.querySelector("#nameInput").focus();
}

function closeDialog() {
  dialog.close();
}

document.querySelector("#openAddDialog").addEventListener("click", () => openDialog());
document.querySelector("#closeDialog").addEventListener("click", closeDialog);
document.querySelector("#cancelDialog").addEventListener("click", closeDialog);
searchInput.addEventListener("input", applyFilters);
groupFilter.addEventListener("change", applyFilters);

document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-view]").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    activeView = button.dataset.view;
    pageTitle.textContent = button.textContent.trim().replace(/\d+$/, "").trim();
    applyFilters();
  });
});

document.querySelectorAll("[data-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    groupFilter.value = button.dataset.filter;
    activeView = "all";
    document.querySelectorAll("[data-view]").forEach((item) => item.classList.toggle("active", item.dataset.view === "all"));
    pageTitle.textContent = `${button.dataset.filter} contacts`;
    applyFilters();
  });
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = document.querySelector("#nameInput").value.trim();
  const phone = document.querySelector("#phoneInput").value.trim();
  const email = document.querySelector("#emailInput").value.trim();
  const group = document.querySelector("#groupInput").value;

  if (!name || !phone || !email) {
    formError.textContent = "Please fill in all fields.";
    return;
  }

  try {
    if (editingId) {
      await backend.updateContact(editingId, { name, phone, email, group });
    } else {
      await backend.saveContact({ name, phone, email, group });
    }
    closeDialog();
    applyFilters();
  } catch (error) {
    formError.textContent = error.message;
  }
});

dialog.addEventListener("click", (event) => {
  if (event.target === dialog) closeDialog();
});

backend.ready
  .then(() => applyFilters())
  .catch((error) => {
    emptyState.hidden = false;
    emptyMessage.textContent = error.message;
  });
