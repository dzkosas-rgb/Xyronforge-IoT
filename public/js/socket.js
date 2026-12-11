// =====================================
// XyronForge IoT Socket Client
// =====================================

const socket = io();

socket.on("connect", () => {

    console.log("🟢 Connected :", socket.id);

});

socket.on("disconnect", () => {

    console.log("🔴 Disconnected");

});

// =====================================
// Update Sensor Realtime
// =====================================

socket.on("sensor_update", (data) => {

    console.log("Realtime Sensor :", data);

});

// =====================================
// Update Relay Realtime
// =====================================

socket.on("relay_update", (data) => {

    console.log("Realtime Relay :", data);

});

// =====================================
// Update Status Device
// =====================================

socket.on("status_update", (data) => {

    console.log("Realtime Status :", data);

});