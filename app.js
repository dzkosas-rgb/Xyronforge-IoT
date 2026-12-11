require("dotenv").config();

const express = require("express");
const path = require("path");
const session = require("express-session");
const http = require("http");
const { Server } = require("socket.io");

const db = require("./config/db");

const authRoutes = require("./routes/auth");
const deviceRoutes = require("./routes/device");
const apiRoutes = require("./routes/api");

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

app.set("io", io);

io.on("connection", (socket) => {
    console.log("🟢 Browser Connected:", socket.id);

    socket.on("disconnect", () => {
        console.log("🔴 Browser Disconnected:", socket.id);
    });
});

app.use(
    express.urlencoded({
        extended: true
    })
);

app.use(express.json());

app.use(
    session({
        secret:
            process.env.SESSION_SECRET ||
            "xyronforge_secret_key",

        resave: false,
        saveUninitialized: false,

        cookie: {
            maxAge: 24 * 60 * 60 * 1000
        }
    })
);

app.use(express.static(path.join(__dirname, "public")));

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use("/", authRoutes);
app.use("/", deviceRoutes);
app.use("/", apiRoutes);

// ========================================================
// PEMERIKSAAN DEVICE OFFLINE OTOMATIS
// ========================================================
const checkOfflineDevices = () => {
    const findSql = `
        SELECT id
        FROM devices
        WHERE status = 'ONLINE'
        AND (
            last_seen IS NULL
            OR last_seen < DATE_SUB(NOW(), INTERVAL 30 SECOND)
        )
    `;

    db.query(findSql, (findError, devices) => {
        if (findError) {
            console.error(
                "Gagal memeriksa device offline:",
                findError
            );
            return;
        }

        if (!devices || devices.length === 0) {
            return;
        }

        const deviceIds = devices.map((device) => device.id);
        const placeholders = deviceIds.map(() => "?").join(",");

        const updateSql = `
            UPDATE devices
            SET status = 'OFFLINE'
            WHERE id IN (${placeholders})
        `;

        db.query(updateSql, deviceIds, (updateError) => {
            if (updateError) {
                console.error(
                    "Gagal mengubah status offline:",
                    updateError
                );
                return;
            }

            deviceIds.forEach((deviceId) => {
                io.emit("status_update", {
                    device_id: deviceId,
                    status: "OFFLINE"
                });

                console.log(
                    `🔴 Device ${deviceId} otomatis OFFLINE`
                );
            });
        });
    });
};

setInterval(checkOfflineDevices, 10000);

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
    console.log("====================================");
    console.log("🚀 XyronForge IoT Started");
    console.log(`🌐 http://localhost:${PORT}`);
    console.log("⏱️ Heartbeat timeout: 30 detik");
    console.log("====================================");
});