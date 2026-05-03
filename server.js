const WebSocket = require("ws");
const express = require("express");

const app = express();
const server = app.listen(3000, () => {
  console.log("Server running on http://localhost:3000");
});

app.use(express.static("public"));

const wss = new WebSocket.Server({ server });

let device = null;
let uiClients = [];
let systemLocked = false;

wss.on("connection", (ws, req) => {
  console.log("New connection");

  ws.on("message", (msg) => {
    try {
      const data = JSON.parse(msg);

      // DEVICE CONNECT
      if (data.type === "register" && data.role === "device") {
        device = ws;
        console.log("Device connected");
        return;
      }

      // UI CONNECT
      if (data.type === "register" && data.role === "ui") {
        uiClients.push(ws);
        ws.send(JSON.stringify({ type: "status", locked: systemLocked }));
        return;
      }

      // RFID EVENT FROM ESP
      if (data.type === "rfid") {
        console.log("RFID:", data.uid);

        systemLocked = true;

        broadcastUI({
          type: "rfid",
          uid: data.uid,
        });

        broadcastUI({
          type: "status",
          locked: true,
        });

        return;
      }

      // CONTROL FROM UI → DEVICE
      if (data.type === "control") {
        if (systemLocked) {
          console.log("Blocked: system locked");
          return;
        }

        if (device) {
          device.send(JSON.stringify(data));
        }
      }

      // RESET (unlock)
      if (data.type === "reset") {
        systemLocked = false;
        broadcastUI({ type: "status", locked: false });
      }
    } catch (e) {
      console.log("Invalid message");
    }
  });

  ws.on("close", () => {
    uiClients = uiClients.filter((c) => c !== ws);
    if (ws === device) device = null;
  });
});

function broadcastUI(data) {
  uiClients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(data));
    }
  });
}
