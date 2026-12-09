const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: false },
  maxHttpBufferSize: 1e6
});

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 16) {
  console.error("Set ADMIN_PASSWORD to a secret with at least 16 characters.");
  process.exit(1);
}

app.use(express.static("public", {
  setHeaders(res) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Permissions-Policy", "camera=(self), microphone=()");
    res.setHeader("Cache-Control", "no-store");
  }
}));

let adminId = null;
const participants = new Map(); // socket.id -> { name, status }

function sendParticipantList() {
  if (!adminId) return;
  const list = [...participants.entries()].map(([id, p]) => ({
    id, name: p.name, status: p.status
  }));
  io.to(adminId).emit("participant-list", list);
}

io.on("connection", (socket) => {
  socket.on("join-user", ({ name, consent }) => {
    if (socket.data.role) return;
    if (consent !== true || typeof name !== "string") {
      socket.emit("join-error", "Persetujuan siaran wajib diberikan.");
      return;
    }
    const safeName = name.trim().slice(0, 32);
    if (!safeName) {
      socket.emit("join-error", "Masukkan nama panggilan.");
      return;
    }
    socket.data.role = "user";
    participants.set(socket.id, { name: safeName, status: "Menunggu admin" });
    socket.emit("joined-user");
    sendParticipantList();
  });

  socket.on("join-admin", ({ password }) => {
    if (socket.data.role || adminId) {
      socket.emit("admin-error", "Dashboard admin sedang digunakan atau sesi sudah aktif.");
      return;
    }
    if (typeof password !== "string" || password !== ADMIN_PASSWORD) {
      socket.emit("admin-error", "Kata sandi admin salah.");
      return;
    }
    adminId = socket.id;
    socket.data.role = "admin";
    socket.emit("joined-admin");
    sendParticipantList();
  });

  socket.on("request-watch", ({ userId }) => {
    if (socket.id !== adminId || !participants.has(userId)) return;
    const p = participants.get(userId);
    p.status = "Menunggu persetujuan pengguna";
    io.to(userId).emit("watch-request", { adminLabel: "Administrator web" });
    sendParticipantList();
  });

  socket.on("watch-response", ({ accepted }) => {
    if (socket.data.role !== "user" || !participants.has(socket.id)) return;
    if (!adminId) {
      socket.emit("notice", "Admin sedang tidak terhubung.");
      return;
    }
    if (accepted !== true) {
      participants.get(socket.id).status = "Menolak permintaan";
      io.to(adminId).emit("watch-denied", { userId: socket.id });
      sendParticipantList();
      return;
    }
    participants.get(socket.id).status = "Sedang disiarkan";
    io.to(adminId).emit("watch-accepted", { userId: socket.id });
    sendParticipantList();
  });

  socket.on("signal-to-admin", ({ type, data }) => {
    if (socket.data.role !== "user" || !participants.has(socket.id) || !adminId) return;
    if (!["offer", "ice"].includes(type)) return;
    io.to(adminId).emit("user-signal", { userId: socket.id, type, data });
  });

  socket.on("signal-to-user", ({ userId, type, data }) => {
    if (socket.id !== adminId || !participants.has(userId)) return;
    if (!["answer", "ice", "stop"].includes(type)) return;
    io.to(userId).emit("admin-signal", { type, data });
  });

  socket.on("user-stopped", () => {
    if (socket.data.role !== "user") return;
    const p = participants.get(socket.id);
    if (p) p.status = "Siaran dihentikan";
    if (adminId) io.to(adminId).emit("user-stopped", { userId: socket.id });
    sendParticipantList();
  });

  socket.on("disconnect", () => {
    if (socket.id === adminId) {
      adminId = null;
      for (const id of participants.keys()) {
        io.to(id).emit("admin-offline");
      }
    }
    if (participants.delete(socket.id)) sendParticipantList();
  });
});

app.get("/health", (_req, res) => res.json({ ok: true }));
server.listen(PORT, () => console.log(`Cermin Kamera Live listening on ${PORT}`));
