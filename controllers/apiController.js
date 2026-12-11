const db = require("../config/db");

const query = (sql, params = []) => {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, rows) => {
            if (err) {
                reject(err);
                return;
            }

            resolve(rows);
        });
    });
};

const findDevice = async (token) => {
    const cleanToken = String(token || "").trim();

    if (!cleanToken) {
        return null;
    }

    const rows = await query(
        `
        SELECT *
        FROM devices
        WHERE device_token = ?
        LIMIT 1
        `,
        [cleanToken]
    );

    return rows[0] || null;
};

const emitStatus = (req, deviceId, status, lastSeen = null) => {
    const io = req.app.get("io");

    if (!io) {
        return;
    }

    io.emit("status_update", {
        device_id: deviceId,
        status,
        last_seen: lastSeen
    });
};

const markDeviceOnline = async (req, deviceId) => {
    await query(
        `
        UPDATE devices
        SET
            status = 'ONLINE',
            last_seen = NOW()
        WHERE id = ?
        `,
        [deviceId]
    );

    emitStatus(req, deviceId, "ONLINE", new Date().toISOString());
};

// ========================================================
// ESP32 CONNECT
// ========================================================
exports.connectDevice = async (req, res) => {
    try {
        const { device_token } = req.body;
        const device = await findDevice(device_token);

        if (!device) {
            return res.status(404).json({
                success: false,
                message: "Device token tidak valid."
            });
        }

        await markDeviceOnline(req, device.id);

        res.json({
            success: true,
            device_id: device.id,
            device_name: device.device_name,
            status: "ONLINE",
            message: "Device berhasil terhubung."
        });
    } catch (err) {
        console.error("CONNECT DEVICE ERROR:", err);

        res.status(500).json({
            success: false,
            message: "Database Error"
        });
    }
};

// ========================================================
// HEARTBEAT / UPDATE STATUS
// ========================================================
exports.updateStatus = async (req, res) => {
    try {
        const { device_token } = req.body;
        const requestedStatus = String(
            req.body.status || "ONLINE"
        ).toUpperCase();

        if (!["ONLINE", "OFFLINE"].includes(requestedStatus)) {
            return res.status(400).json({
                success: false,
                message: "Status tidak valid."
            });
        }

        const device = await findDevice(device_token);

        if (!device) {
            return res.status(404).json({
                success: false,
                message: "Device tidak ditemukan."
            });
        }

        if (requestedStatus === "ONLINE") {
            await markDeviceOnline(req, device.id);
        } else {
            await query(
                `
                UPDATE devices
                SET status = 'OFFLINE'
                WHERE id = ?
                `,
                [device.id]
            );

            emitStatus(req, device.id, "OFFLINE", device.last_seen);
        }

        res.json({
            success: true,
            device_id: device.id,
            status: requestedStatus,
            message:
                requestedStatus === "ONLINE"
                    ? "Heartbeat diterima."
                    : "Device menjadi offline."
        });
    } catch (err) {
        console.error("UPDATE STATUS ERROR:", err);

        res.status(500).json({
            success: false,
            message: "Database Error"
        });
    }
};

// ========================================================
// DATA SENSOR
// ========================================================
exports.sendData = async (req, res) => {
    try {
        const {
            device_token,
            gas,
            temperature,
            humidity
        } = req.body;

        const device = await findDevice(device_token);

        if (!device) {
            return res.status(404).json({
                success: false,
                message: "Device tidak ditemukan."
            });
        }

        await markDeviceOnline(req, device.id);

        const enabledSensors = await query(
            `
            SELECT sensor_key
            FROM device_sensors
            WHERE device_id = ?
            AND show_dashboard = 1
            `,
            [device.id]
        );

        const enabledKeys = new Set(
            enabledSensors.map((sensor) => sensor.sensor_key)
        );

        const gasValue =
            enabledKeys.has("gas") &&
            gas !== undefined &&
            gas !== null &&
            gas !== ""
                ? Number(gas)
                : null;

        const temperatureValue =
            enabledKeys.has("temperature") &&
            temperature !== undefined &&
            temperature !== null &&
            temperature !== ""
                ? Number(temperature)
                : null;

        const humidityValue =
            enabledKeys.has("humidity") &&
            humidity !== undefined &&
            humidity !== null &&
            humidity !== ""
                ? Number(humidity)
                : null;

        const safeGas = Number.isFinite(gasValue)
            ? gasValue
            : null;

        const safeTemperature = Number.isFinite(temperatureValue)
            ? temperatureValue
            : null;

        const safeHumidity = Number.isFinite(humidityValue)
            ? humidityValue
            : null;

        if (
            safeGas === null &&
            safeTemperature === null &&
            safeHumidity === null
        ) {
            return res.status(400).json({
                success: false,
                message: "Tidak ada data sensor aktif yang dikirim."
            });
        }

        await query(
            `
            INSERT INTO sensor_data
            (
                device_id,
                gas,
                temperature,
                humidity
            )
            VALUES (?, ?, ?, ?)
            `,
            [
                device.id,
                safeGas,
                safeTemperature,
                safeHumidity
            ]
        );

        const io = req.app.get("io");

        if (io) {
            io.emit("sensor_update", {
                device_id: device.id,
                gas: safeGas,
                temperature: safeTemperature,
                humidity: safeHumidity,
                created_at: new Date().toISOString()
            });
        }

        res.json({
            success: true,
            device_id: device.id,
            message: "Data sensor berhasil disimpan."
        });
    } catch (err) {
        console.error("SEND DATA ERROR:", err);

        res.status(500).json({
            success: false,
            message: "Database Error"
        });
    }
};

// ========================================================
// AMBIL KONTROL RELAY, SERVO, DAN SENSOR
// ========================================================
exports.getControl = async (req, res) => {
    try {
        const token =
            req.query.token ||
            req.headers["x-device-token"];

        const device = await findDevice(token);

        if (!device) {
            return res.status(404).json({
                success: false,
                message: "Device tidak ditemukan."
            });
        }

        /*
         * Saat ESP32 mengambil kontrol, berarti perangkat masih hidup.
         * Endpoint ini juga dianggap sebagai heartbeat.
         */
        await markDeviceOnline(req, device.id);

        const [relays, servos, sensors] = await Promise.all([
            query(
                `
                SELECT
                    id,
                    relay_name AS name,
                    gpio_pin AS gpio,
                    relay_status AS status,
                    active_low
                FROM device_relays
                WHERE device_id = ?
                ORDER BY sort_order ASC, id ASC
                `,
                [device.id]
            ),

            query(
                `
                SELECT
                    id,
                    servo_name AS name,
                    gpio_pin AS gpio,
                    angle,
                    min_angle,
                    max_angle
                FROM device_servos
                WHERE device_id = ?
                ORDER BY sort_order ASC, id ASC
                `,
                [device.id]
            ),

            query(
                `
                SELECT
                    sensor_key,
                    sensor_name AS name,
                    unit,
                    show_chart
                FROM device_sensors
                WHERE device_id = ?
                AND show_dashboard = 1
                ORDER BY sort_order ASC, id ASC
                `,
                [device.id]
            )
        ]);

        res.json({
            success: true,
            device_id: device.id,
            device_name: device.device_name,
            status: "ONLINE",
            relays,
            servos,
            sensors
        });
    } catch (err) {
        console.error("GET CONTROL ERROR:", err);

        res.status(500).json({
            success: false,
            message: "Database Error"
        });
    }
};