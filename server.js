const http = require("http");
const fs = require("fs");
const path = require("path");

const root = __dirname;
const port = Number(process.env.PORT || 3000);
const mimeTypes = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
};
const dataFile = path.join(root, "contacts.json");

function readContacts() {
  try {
    const data = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError) return [];
    throw error;
  }
}

function writeContacts(contacts) {
  fs.writeFileSync(dataFile, JSON.stringify(contacts, null, 2), "utf8");
}

function sendJson(response, statusCode, value) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(value));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) request.destroy();
    });
    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
  });
}

const server = http.createServer((request, response) => {
  const urlPath = decodeURIComponent(request.url.split("?")[0]);
  if (urlPath === "/api/contacts") {
    if (request.method === "GET") {
      try {
        sendJson(response, 200, readContacts());
      } catch {
        sendJson(response, 500, { error: "Could not read contacts" });
      }
      return;
    }

    if (request.method === "POST") {
      readJson(request).then((contact) => {
        if (!contact.name || !contact.phone || !contact.email) {
          sendJson(response, 400, { error: "Name, phone, and email are required" });
          return;
        }
        const contacts = readContacts();
        contact.id = contact.id || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
        contact.createdAt = Date.now();
        contact.favorite = Boolean(contact.favorite);
        contacts.unshift(contact);
        writeContacts(contacts);
        sendJson(response, 201, contact);
      }).catch(() => sendJson(response, 400, { error: "Invalid request" }));
      return;
    }

    sendJson(response, 405, { error: "Method not allowed" });
    return;
  }

  if (urlPath.startsWith("/api/contacts/")) {
    const id = decodeURIComponent(urlPath.slice("/api/contacts/".length));

    if (request.method === "PUT") {
      readJson(request).then((updates) => {
        const contacts = readContacts();
        const index = contacts.findIndex((contact) => contact.id === id);
        if (index === -1) {
          sendJson(response, 404, { error: "Contact not found" });
          return;
        }
        contacts[index] = { ...contacts[index], ...updates, id };
        writeContacts(contacts);
        sendJson(response, 200, contacts[index]);
      }).catch(() => sendJson(response, 400, { error: "Invalid request" }));
      return;
    }

    if (request.method === "DELETE") {
      const contacts = readContacts();
      const remaining = contacts.filter((contact) => contact.id !== id);
      if (remaining.length === contacts.length) {
        sendJson(response, 404, { error: "Contact not found" });
        return;
      }
      writeContacts(remaining);
      sendJson(response, 200, { deleted: true });
      return;
    }
  }

  const relativePath = urlPath === "/contactmanagement" || urlPath.startsWith("/contactmanagement/")
    ? urlPath.slice("/contactmanagement".length) || "/index.html"
    : urlPath;
  const requestedPath = relativePath === "/" ? "/index.html" : relativePath;
  const filePath = path.normalize(path.join(root, requestedPath));

  if (!filePath.startsWith(root + path.sep)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500);
      response.end(error.code === "ENOENT" ? "Not found" : "Server error");
      return;
    }

    response.writeHead(200, {
      "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream",
    });
    response.end(content);
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Contact Management running at http://localhost:${port}/contactmanagement`);
});
