const socket = io();
const $ = (id) => document.getElementById(id);

let role = null;
let localStream = null;
let userPc = null;
let adminPc = null;
let selectedUserId = null;

const rtcConfig = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
};

function showTab(which) {
  $("userPanel").classList.toggle("hidden", which !== "user");
  $("adminPanel").classList.toggle("hidden", which !== "admin");
  $("userTab").classList.toggle("active", which === "user");
  $("adminTab").classList.toggle("active", which === "admin");
}
$("userTab").onclick = () => showTab("user");
$("adminTab").onclick = () => showTab("admin");

$("joinUser").onclick = () => {
  const name = $("displayName").value.trim();
  if (!name) return $("userStatus").textContent = "Masukkan nama panggilan.";
  if (!$("consent").checked) return $("userStatus").textContent = "Centang persetujuan terlebih dahulu.";
  socket.emit("join-user", { name, consent: true });
  $("joinUser").disabled = true;
  $("userStatus").textContent = "Menghubungkan ke ruang siaran...";
};

$("joinAdmin").onclick = () => {
  const password = $("adminPassword").value;
  if (!password) return $("adminStatus").textContent = "Masukkan kata sandi admin.";
  socket.emit("join-admin", { password });
  $("joinAdmin").disabled = true;
  $("adminStatus").textContent = "Memeriksa akses administrator...";
};

socket.on("joined-user", () => {
  role = "user";
  $("userStatus").textContent = "Terhubung. Kamera belum aktif. Tunggu permintaan admin.";
});
socket.on("joined-admin", () => {
  role = "admin";
  $("adminStatus").textContent = "Administrator terhubung.";
  $("adminArea").classList.remove("hidden");
});
socket.on("join-error", (msg) => {
  $("joinUser").disabled = false;
  $("userStatus").textContent = msg;
});
socket.on("admin-error", (msg) => {
  $("joinAdmin").disabled = false;
  $("adminStatus").textContent = msg;
});
socket.on("notice", (msg) => $("userStatus").textContent = msg);

socket.on("watch-request", ({ adminLabel }) => {
  $("watchPrompt").classList.remove("hidden");
  $("userStatus").textContent = `${adminLabel} meminta izin melihat kamera Anda.`;
});

$("acceptWatch").onclick = async () => {
  $("watchPrompt").classList.add("hidden");
  $("acceptWatch").disabled = true;
  try {
    // Camera permission is requested only after the user explicitly accepts.
    localStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    });
    $("localVideo").srcObject = localStream;
    $("liveUser").classList.remove("hidden");
    $("userStatus").textContent = "Siaran aktif. Admin dapat melihat video Anda.";
    socket.emit("watch-response", { accepted: true });

    userPc = new RTCPeerConnection(rtcConfig);
    localStream.getTracks().forEach(track => userPc.addTrack(track, localStream));
    userPc.onicecandidate = (event) => {
      if (event.candidate) socket.emit("signal-to-admin", { type: "ice", data: event.candidate });
    };
    const offer = await userPc.createOffer();
    await userPc.setLocalDescription(offer);
    socket.emit("signal-to-admin", { type: "offer", data: offer });
  } catch (err) {
    stopLocal(false);
    socket.emit("watch-response", { accepted: false });
    $("userStatus").textContent = "Kamera tidak aktif. Periksa izin kamera dan gunakan HTTPS.";
  } finally {
    $("acceptWatch").disabled = false;
  }
};

$("declineWatch").onclick = () => {
  $("watchPrompt").classList.add("hidden");
  socket.emit("watch-response", { accepted: false });
  $("userStatus").textContent = "Permintaan siaran ditolak.";
};

function stopLocal(notify = true) {
  if (localStream) localStream.getTracks().forEach(t => t.stop());
  localStream = null;
  if (userPc) userPc.close();
  userPc = null;
  $("localVideo").srcObject = null;
  $("liveUser").classList.add("hidden");
  if (notify) socket.emit("user-stopped");
}
$("stopUser").onclick = () => {
  stopLocal(true);
  $("userStatus").textContent = "Siaran dihentikan.";
};

socket.on("admin-signal", async ({ type, data }) => {
  if (type === "stop") {
    stopLocal(false);
    $("userStatus").textContent = "Administrator menghentikan tayangan.";
  } else if (type === "answer" && userPc) {
    await userPc.setRemoteDescription(data);
  } else if (type === "ice" && userPc) {
    try { await userPc.addIceCandidate(data); } catch {}
  }
});

socket.on("admin-offline", () => {
  stopLocal(false);
  $("userStatus").textContent = "Admin terputus. Siaran dihentikan.";
});

socket.on("participant-list", (list) => {
  if (role !== "admin") return;
  const host = $("people");
  host.innerHTML = "";
  if (!list.length) {
    host.innerHTML = '<p class="muted">Belum ada pengguna.</p>';
    return;
  }
  for (const person of list) {
    const row = document.createElement("div");
    row.className = "person";
    const meta = document.createElement("div");
    meta.className = "meta";
    const name = document.createElement("strong");
    name.textContent = person.name;
    const status = document.createElement("small");
    status.textContent = person.status;
    meta.append(name, status);
    const btn = document.createElement("button");
    btn.className = "primary";
    btn.textContent = "Minta akses";
    btn.disabled = person.status === "Sedang disiarkan" || person.status === "Menunggu persetujuan pengguna";
    btn.onclick = () => {
      socket.emit("request-watch", { userId: person.id });
      $("viewerState").textContent = `Permintaan dikirim ke ${person.name}`;
    };
    row.append(meta, btn);
    host.append(row);
  }
});

socket.on("watch-accepted", ({ userId }) => {
  selectedUserId = userId;
  $("viewerState").textContent = "Pengguna menyetujui. Menghubungkan video...";
});
socket.on("watch-denied", ({ userId }) => {
  if (selectedUserId === userId) $("viewerState").textContent = "Pengguna menolak permintaan.";
});
socket.on("user-signal", async ({ userId, type, data }) => {
  if (type === "offer") {
    if (adminPc) adminPc.close();
    selectedUserId = userId;
    adminPc = new RTCPeerConnection(rtcConfig);
    adminPc.ontrack = (event) => {
      $("remoteVideo").srcObject = event.streams[0];
      $("viewerState").textContent = "Siaran langsung aktif";
      $("stopAdmin").disabled = false;
    };
    adminPc.onicecandidate = (event) => {
      if (event.candidate) socket.emit("signal-to-user", {
        userId, type: "ice", data: event.candidate
      });
    };
    await adminPc.setRemoteDescription(data);
    const answer = await adminPc.createAnswer();
    await adminPc.setLocalDescription(answer);
    socket.emit("signal-to-user", { userId, type: "answer", data: answer });
  } else if (type === "ice" && adminPc && selectedUserId === userId) {
    try { await adminPc.addIceCandidate(data); } catch {}
  }
});
socket.on("user-stopped", ({ userId }) => {
  if (selectedUserId === userId) clearViewer("Pengguna menghentikan siaran.");
});
socket.on("disconnect", () => {
  if (role === "user") {
    stopLocal(false);
    $("userStatus").textContent = "Koneksi terputus. Kamera dihentikan.";
  }
});

function clearViewer(message) {
  if (adminPc) adminPc.close();
  adminPc = null;
  selectedUserId = null;
  $("remoteVideo").srcObject = null;
  $("viewerState").textContent = message;
  $("stopAdmin").disabled = true;
}
$("stopAdmin").onclick = () => {
  if (selectedUserId) socket.emit("signal-to-user", {
    userId: selectedUserId, type: "stop", data: {}
  });
  clearViewer("Tayangan dihentikan oleh admin.");
};
