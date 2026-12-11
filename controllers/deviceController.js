const db = require("../config/db");
const crypto = require("crypto");
const ExcelJS = require("exceljs");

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

const ownsDevice = async (deviceId, userId) => {
    const rows = await query(
        `
        SELECT id, device_name, location, device_type, device_token, status
        FROM devices
        WHERE id = ?
        AND user_id = ?
        LIMIT 1
        `,
        [deviceId, userId]
    );

    return rows[0] || null;
};

const parseBoolean = (value) => {
    return value === "1" || value === "true" || value === "on";
};

const safeInteger = (value, fallback = null) => {
    if (value === "" || value === undefined || value === null) {
        return fallback;
    }

    const number = Number(value);
    return Number.isInteger(number) ? number : fallback;
};

// ========================================================
// DASHBOARD DINAMIS
// ========================================================
exports.dashboard = async (req, res) => {
    try {
        const devices = await query(
            `
            SELECT
                d.*,
                s.gas,
                s.temperature,
                s.humidity,
                s.created_at AS sensor_created_at
            FROM devices d
            LEFT JOIN sensor_data s
                ON s.id = (
                    SELECT id
                    FROM sensor_data
                    WHERE device_id = d.id
                    ORDER BY id DESC
                    LIMIT 1
                )
            WHERE d.user_id = ?
            ORDER BY d.id DESC
            `,
            [req.session.user.id]
        );

        if (devices.length > 0) {
            const ids = devices.map((device) => device.id);
            const placeholders = ids.map(() => "?").join(",");

            const [relays, servos, sensors] = await Promise.all([
                query(
                    `
                    SELECT *
                    FROM device_relays
                    WHERE device_id IN (${placeholders})
                    ORDER BY sort_order ASC, id ASC
                    `,
                    ids
                ),
                query(
                    `
                    SELECT *
                    FROM device_servos
                    WHERE device_id IN (${placeholders})
                    ORDER BY sort_order ASC, id ASC
                    `,
                    ids
                ),
                query(
                    `
                    SELECT *
                    FROM device_sensors
                    WHERE device_id IN (${placeholders})
                    ORDER BY sort_order ASC, id ASC
                    `,
                    ids
                )
            ]);

            devices.forEach((device) => {
                device.relays = relays.filter(
                    (relay) => relay.device_id === device.id
                );

                device.servos = servos.filter(
                    (servo) => servo.device_id === device.id
                );

                device.sensors = sensors.filter(
                    (sensor) =>
                        sensor.device_id === device.id &&
                        Number(sensor.show_dashboard) === 1
                );
            });
        }

        res.render("dashboard", {
            user: req.session.user,
            devices
        });
    } catch (err) {
        console.error(err);
        res.status(500).send(
            "Database Error. Pastikan SQL migrasi V2.0 sudah dijalankan."
        );
    }
};

// ========================================================
// TAMBAH DEVICE
// ========================================================
exports.showAddDevice = (req, res) => {
    res.render("addDevice");
};

exports.addDevice = async (req, res) => {
    try {
        const {
            device_name,
            location,
            device_type,
            relay_name,
            relay_gpio,
            servo_name,
            servo_gpio,
            servo_min,
            servo_max,
            sensor_gas,
            sensor_temperature,
            sensor_humidity
        } = req.body;

        if (!device_name || !location || !device_type) {
            return res.status(400).send("Data utama device wajib diisi.");
        }

        const token =
            "XFIOT_" +
            crypto.randomBytes(12).toString("hex").toUpperCase();

        const result = await query(
            `
            INSERT INTO devices
            (
                user_id,
                device_name,
                location,
                device_type,
                device_token,
                status
            )
            VALUES (?, ?, ?, ?, ?, 'OFFLINE')
            `,
            [
                req.session.user.id,
                device_name.trim(),
                location.trim(),
                device_type.trim(),
                token
            ]
        );

        const deviceId = result.insertId;

        const relayNames = Array.isArray(relay_name)
            ? relay_name
            : relay_name
                ? [relay_name]
                : [];

        const relayGpios = Array.isArray(relay_gpio)
            ? relay_gpio
            : relay_gpio !== undefined
                ? [relay_gpio]
                : [];

        for (let index = 0; index < relayNames.length; index++) {
            const name = String(relayNames[index] || "").trim();

            if (!name) {
                continue;
            }

            await query(
                `
                INSERT INTO device_relays
                (
                    device_id,
                    relay_name,
                    gpio_pin,
                    relay_status,
                    sort_order
                )
                VALUES (?, ?, ?, 'OFF', ?)
                `,
                [
                    deviceId,
                    name,
                    safeInteger(relayGpios[index]),
                    index + 1
                ]
            );
        }

        const servoNames = Array.isArray(servo_name)
            ? servo_name
            : servo_name
                ? [servo_name]
                : [];

        const servoGpios = Array.isArray(servo_gpio)
            ? servo_gpio
            : servo_gpio !== undefined
                ? [servo_gpio]
                : [];

        const servoMins = Array.isArray(servo_min)
            ? servo_min
            : servo_min !== undefined
                ? [servo_min]
                : [];

        const servoMaxs = Array.isArray(servo_max)
            ? servo_max
            : servo_max !== undefined
                ? [servo_max]
                : [];

        for (let index = 0; index < servoNames.length; index++) {
            const name = String(servoNames[index] || "").trim();

            if (!name) {
                continue;
            }

            const minAngle = safeInteger(servoMins[index], 0);
            const maxAngle = safeInteger(servoMaxs[index], 180);

            await query(
                `
                INSERT INTO device_servos
                (
                    device_id,
                    servo_name,
                    gpio_pin,
                    angle,
                    min_angle,
                    max_angle,
                    sort_order
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                `,
                [
                    deviceId,
                    name,
                    safeInteger(servoGpios[index]),
                    Math.round((minAngle + maxAngle) / 2),
                    minAngle,
                    maxAngle,
                    index + 1
                ]
            );
        }

        const sensorRows = [];

        if (parseBoolean(sensor_gas)) {
            sensorRows.push([
                deviceId,
                "gas",
                "Nilai Gas",
                "ADC",
                "🔥",
                1,
                1,
                1
            ]);
        }

        if (parseBoolean(sensor_temperature)) {
            sensorRows.push([
                deviceId,
                "temperature",
                "Temperatur",
                "°C",
                "🌡️",
                1,
                1,
                2
            ]);
        }

        if (parseBoolean(sensor_humidity)) {
            sensorRows.push([
                deviceId,
                "humidity",
                "Kelembapan",
                "%",
                "💧",
                1,
                1,
                3
            ]);
        }

        for (const sensor of sensorRows) {
            await query(
                `
                INSERT INTO device_sensors
                (
                    device_id,
                    sensor_key,
                    sensor_name,
                    unit,
                    icon,
                    show_dashboard,
                    show_chart,
                    sort_order
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                `,
                sensor
            );
        }

        res.redirect("/dashboard");
    } catch (err) {
        console.error(err);
        res.status(500).send(
            "Gagal menambah device. Pastikan SQL migrasi V2.0 sudah dijalankan."
        );
    }
};

// ========================================================
// PENGATURAN DEVICE
// ========================================================
exports.showDeviceSettings = async (req, res) => {
    try {
        const device = await ownsDevice(
            Number(req.params.id),
            req.session.user.id
        );

        if (!device) {
            return res.status(404).send("Device tidak ditemukan.");
        }

        const [relays, servos, sensors] = await Promise.all([
            query(
                `
                SELECT *
                FROM device_relays
                WHERE device_id = ?
                ORDER BY sort_order ASC, id ASC
                `,
                [device.id]
            ),
            query(
                `
                SELECT *
                FROM device_servos
                WHERE device_id = ?
                ORDER BY sort_order ASC, id ASC
                `,
                [device.id]
            ),
            query(
                `
                SELECT *
                FROM device_sensors
                WHERE device_id = ?
                ORDER BY sort_order ASC, id ASC
                `,
                [device.id]
            )
        ]);

        res.render("deviceSettings", {
            device,
            relays,
            servos,
            sensors
        });
    } catch (err) {
        console.error(err);
        res.status(500).send("Gagal membuka pengaturan device.");
    }
};

exports.updateSensors = async (req, res) => {
    try {
        const device = await ownsDevice(
            Number(req.params.id),
            req.session.user.id
        );

        if (!device) {
            return res.status(404).send("Device tidak ditemukan.");
        }

        const definitions = [
            {
                key: "gas",
                field: "sensor_gas",
                chartField: "chart_gas",
                name: "Nilai Gas",
                unit: "ADC",
                icon: "🔥",
                order: 1
            },
            {
                key: "temperature",
                field: "sensor_temperature",
                chartField: "chart_temperature",
                name: "Temperatur",
                unit: "°C",
                icon: "🌡️",
                order: 2
            },
            {
                key: "humidity",
                field: "sensor_humidity",
                chartField: "chart_humidity",
                name: "Kelembapan",
                unit: "%",
                icon: "💧",
                order: 3
            }
        ];

        for (const sensor of definitions) {
            const enabled = parseBoolean(req.body[sensor.field]);

            if (enabled) {
                await query(
                    `
                    INSERT INTO device_sensors
                    (
                        device_id,
                        sensor_key,
                        sensor_name,
                        unit,
                        icon,
                        show_dashboard,
                        show_chart,
                        sort_order
                    )
                    VALUES (?, ?, ?, ?, ?, 1, ?, ?)
                    ON DUPLICATE KEY UPDATE
                        sensor_name = VALUES(sensor_name),
                        unit = VALUES(unit),
                        icon = VALUES(icon),
                        show_dashboard = 1,
                        show_chart = VALUES(show_chart),
                        sort_order = VALUES(sort_order)
                    `,
                    [
                        device.id,
                        sensor.key,
                        sensor.name,
                        sensor.unit,
                        sensor.icon,
                        parseBoolean(req.body[sensor.chartField]) ? 1 : 0,
                        sensor.order
                    ]
                );
            } else {
                await query(
                    `
                    DELETE FROM device_sensors
                    WHERE device_id = ?
                    AND sensor_key = ?
                    `,
                    [device.id, sensor.key]
                );
            }
        }

        res.redirect(`/device/${device.id}/settings`);
    } catch (err) {
        console.error(err);
        res.status(500).send("Gagal menyimpan pengaturan sensor.");
    }
};

// ========================================================
// RELAY DINAMIS
// ========================================================
exports.addRelay = async (req, res) => {
    try {
        const device = await ownsDevice(
            Number(req.params.id),
            req.session.user.id
        );

        if (!device) {
            return res.status(404).send("Device tidak ditemukan.");
        }

        const relayName = String(req.body.relay_name || "").trim();

        if (!relayName) {
            return res.status(400).send("Nama relay wajib diisi.");
        }

        const orderRows = await query(
            `
            SELECT COALESCE(MAX(sort_order), 0) AS max_order
            FROM device_relays
            WHERE device_id = ?
            `,
            [device.id]
        );

        await query(
            `
            INSERT INTO device_relays
            (
                device_id,
                relay_name,
                gpio_pin,
                relay_status,
                active_low,
                sort_order
            )
            VALUES (?, ?, ?, 'OFF', ?, ?)
            `,
            [
                device.id,
                relayName,
                safeInteger(req.body.gpio_pin),
                parseBoolean(req.body.active_low) ? 1 : 0,
                Number(orderRows[0].max_order) + 1
            ]
        );

        res.redirect(`/device/${device.id}/settings`);
    } catch (err) {
        console.error(err);
        res.status(500).send("Gagal menambah relay.");
    }
};

exports.updateRelay = async (req, res) => {
    try {
        const device = await ownsDevice(
            Number(req.params.id),
            req.session.user.id
        );

        if (!device) {
            return res.status(404).send("Device tidak ditemukan.");
        }

        await query(
            `
            UPDATE device_relays
            SET
                relay_name = ?,
                gpio_pin = ?,
                active_low = ?,
                sort_order = ?
            WHERE id = ?
            AND device_id = ?
            `,
            [
                String(req.body.relay_name || "Relay").trim(),
                safeInteger(req.body.gpio_pin),
                parseBoolean(req.body.active_low) ? 1 : 0,
                safeInteger(req.body.sort_order, 0),
                Number(req.params.relayId),
                device.id
            ]
        );

        res.redirect(`/device/${device.id}/settings`);
    } catch (err) {
        console.error(err);
        res.status(500).send("Gagal memperbarui relay.");
    }
};

exports.deleteRelay = async (req, res) => {
    try {
        const device = await ownsDevice(
            Number(req.params.id),
            req.session.user.id
        );

        if (!device) {
            return res.status(404).send("Device tidak ditemukan.");
        }

        await query(
            `
            DELETE FROM device_relays
            WHERE id = ?
            AND device_id = ?
            `,
            [Number(req.params.relayId), device.id]
        );

        res.redirect(`/device/${device.id}/settings`);
    } catch (err) {
        console.error(err);
        res.status(500).send("Gagal menghapus relay.");
    }
};

exports.controlRelay = async (req, res) => {
    try {
        const deviceId = Number(req.params.id);
        const relayId = Number(req.params.relayId);
        const status = String(req.params.status || "").toUpperCase();

        if (!["ON", "OFF"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Status relay tidak valid."
            });
        }

        const device = await ownsDevice(
            deviceId,
            req.session.user.id
        );

        if (!device) {
            return res.status(404).json({
                success: false,
                message: "Device tidak ditemukan."
            });
        }

        const result = await query(
            `
            UPDATE device_relays
            SET relay_status = ?
            WHERE id = ?
            AND device_id = ?
            `,
            [status, relayId, device.id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Relay tidak ditemukan."
            });
        }

        const io = req.app.get("io");

        if (io) {
            io.emit("relay_update", {
                device_id: device.id,
                relay_id: relayId,
                status
            });
        }

        res.json({
            success: true,
            device_id: device.id,
            relay_id: relayId,
            status
        });
    } catch (err) {
        console.error(err);

        res.status(500).json({
            success: false,
            message: "Gagal mengubah relay."
        });
    }
};

// ========================================================
// SERVO DINAMIS
// ========================================================
exports.addServo = async (req, res) => {
    try {
        const device = await ownsDevice(
            Number(req.params.id),
            req.session.user.id
        );

        if (!device) {
            return res.status(404).send("Device tidak ditemukan.");
        }

        const servoName = String(req.body.servo_name || "").trim();

        if (!servoName) {
            return res.status(400).send("Nama servo wajib diisi.");
        }

        const minAngle = safeInteger(req.body.min_angle, 0);
        const maxAngle = safeInteger(req.body.max_angle, 180);

        const orderRows = await query(
            `
            SELECT COALESCE(MAX(sort_order), 0) AS max_order
            FROM device_servos
            WHERE device_id = ?
            `,
            [device.id]
        );

        await query(
            `
            INSERT INTO device_servos
            (
                device_id,
                servo_name,
                gpio_pin,
                angle,
                min_angle,
                max_angle,
                sort_order
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            `,
            [
                device.id,
                servoName,
                safeInteger(req.body.gpio_pin),
                Math.round((minAngle + maxAngle) / 2),
                minAngle,
                maxAngle,
                Number(orderRows[0].max_order) + 1
            ]
        );

        res.redirect(`/device/${device.id}/settings`);
    } catch (err) {
        console.error(err);
        res.status(500).send("Gagal menambah servo.");
    }
};

exports.updateServo = async (req, res) => {
    try {
        const device = await ownsDevice(
            Number(req.params.id),
            req.session.user.id
        );

        if (!device) {
            return res.status(404).send("Device tidak ditemukan.");
        }

        const minAngle = safeInteger(req.body.min_angle, 0);
        const maxAngle = safeInteger(req.body.max_angle, 180);

        await query(
            `
            UPDATE device_servos
            SET
                servo_name = ?,
                gpio_pin = ?,
                min_angle = ?,
                max_angle = ?,
                angle = LEAST(GREATEST(angle, ?), ?),
                sort_order = ?
            WHERE id = ?
            AND device_id = ?
            `,
            [
                String(req.body.servo_name || "Servo").trim(),
                safeInteger(req.body.gpio_pin),
                minAngle,
                maxAngle,
                minAngle,
                maxAngle,
                safeInteger(req.body.sort_order, 0),
                Number(req.params.servoId),
                device.id
            ]
        );

        res.redirect(`/device/${device.id}/settings`);
    } catch (err) {
        console.error(err);
        res.status(500).send("Gagal memperbarui servo.");
    }
};

exports.deleteServo = async (req, res) => {
    try {
        const device = await ownsDevice(
            Number(req.params.id),
            req.session.user.id
        );

        if (!device) {
            return res.status(404).send("Device tidak ditemukan.");
        }

        await query(
            `
            DELETE FROM device_servos
            WHERE id = ?
            AND device_id = ?
            `,
            [Number(req.params.servoId), device.id]
        );

        res.redirect(`/device/${device.id}/settings`);
    } catch (err) {
        console.error(err);
        res.status(500).send("Gagal menghapus servo.");
    }
};

exports.controlServo = async (req, res) => {
    try {
        const deviceId = Number(req.params.id);
        const servoId = Number(req.params.servoId);
        const requestedAngle = safeInteger(req.params.angle);

        if (requestedAngle === null) {
            return res.status(400).json({
                success: false,
                message: "Sudut servo tidak valid."
            });
        }

        const device = await ownsDevice(
            deviceId,
            req.session.user.id
        );

        if (!device) {
            return res.status(404).json({
                success: false,
                message: "Device tidak ditemukan."
            });
        }

        const rows = await query(
            `
            SELECT min_angle, max_angle
            FROM device_servos
            WHERE id = ?
            AND device_id = ?
            LIMIT 1
            `,
            [servoId, device.id]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Servo tidak ditemukan."
            });
        }

        const angle = Math.min(
            Math.max(requestedAngle, rows[0].min_angle),
            rows[0].max_angle
        );

        await query(
            `
            UPDATE device_servos
            SET angle = ?
            WHERE id = ?
            AND device_id = ?
            `,
            [angle, servoId, device.id]
        );

        const io = req.app.get("io");

        if (io) {
            io.emit("servo_update", {
                device_id: device.id,
                servo_id: servoId,
                angle
            });
        }

        res.json({
            success: true,
            device_id: device.id,
            servo_id: servoId,
            angle
        });
    } catch (err) {
        console.error(err);

        res.status(500).json({
            success: false,
            message: "Gagal mengubah sudut servo."
        });
    }
};

// ========================================================
// HISTORY SENSOR
// ========================================================
exports.history = async (req, res) => {
    try {
        const deviceId = Number(req.params.id);
        const device = await ownsDevice(
            deviceId,
            req.session.user.id
        );

        if (!device) {
            return res.status(404).send("Device tidak ditemukan.");
        }

        const allowedLimits = [20, 50, 100, 200, 500];
        const requestedLimit = Number(req.query.limit);
        const limit = allowedLimits.includes(requestedLimit)
            ? requestedLimit
            : 50;

        const startDate = String(req.query.start_date || "").trim();
        const endDate = String(req.query.end_date || "").trim();

        const where = ["device_id = ?"];
        const params = [deviceId];

        if (startDate) {
            where.push("created_at >= ?");
            params.push(`${startDate} 00:00:00`);
        }

        if (endDate) {
            where.push("created_at <= ?");
            params.push(`${endDate} 23:59:59`);
        }

        params.push(limit);

        const rows = await query(
            `
            SELECT id, gas, temperature, humidity, created_at
            FROM sensor_data
            WHERE ${where.join(" AND ")}
            ORDER BY id DESC
            LIMIT ?
            `,
            params
        );

        const sensorData = [...rows].reverse();

        const calculateStats = (key) => {
            const values = sensorData
                .map((row) => Number(row[key]))
                .filter(Number.isFinite);

            if (values.length === 0) {
                return { min: "-", max: "-", average: "-" };
            }

            return {
                min: Math.min(...values),
                max: Math.max(...values),
                average: Number(
                    (
                        values.reduce((sum, value) => sum + value, 0) /
                        values.length
                    ).toFixed(2)
                )
            };
        };

        res.render("history", {
            user: req.session.user,
            device,
            sensorData,
            limit,
            startDate,
            endDate,
            stats: {
                gas: calculateStats("gas"),
                temperature: calculateStats("temperature"),
                humidity: calculateStats("humidity")
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).send("Gagal mengambil riwayat.");
    }
};

exports.exportHistoryCsv = async (req, res) => {
    try {
        const deviceId = Number(req.params.id);
        const device = await ownsDevice(
            deviceId,
            req.session.user.id
        );

        if (!device) {
            return res.status(404).send("Device tidak ditemukan.");
        }

        const rows = await query(
            `
            SELECT gas, temperature, humidity, created_at
            FROM sensor_data
            WHERE device_id = ?
            ORDER BY id ASC
            `,
            [deviceId]
        );

        const escapeCsv = (value) =>
            `"${String(value ?? "").replace(/"/g, '""')}"`;

        const lines = [
            ["No", "Waktu", "Gas", "Suhu", "Kelembapan"]
                .map(escapeCsv)
                .join(",")
        ];

        rows.forEach((row, index) => {
            lines.push(
                [
                    index + 1,
                    new Date(row.created_at).toLocaleString("id-ID"),
                    row.gas,
                    row.temperature,
                    row.humidity
                ]
                    .map(escapeCsv)
                    .join(",")
            );
        });

        const safeName = device.device_name.replace(
            /[^a-zA-Z0-9_-]/g,
            "_"
        );

        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader(
            "Content-Disposition",
            `attachment; filename="history_${safeName}.csv"`
        );

        res.send("\uFEFF" + lines.join("\n"));
    } catch (err) {
        console.error(err);
        res.status(500).send("Gagal membuat CSV.");
    }
};

exports.exportHistoryExcel = async (req, res) => {
    try {
        const deviceId = Number(req.params.id);
        const device = await ownsDevice(
            deviceId,
            req.session.user.id
        );

        if (!device) {
            return res.status(404).send("Device tidak ditemukan.");
        }

        const rows = await query(
            `
            SELECT gas, temperature, humidity, created_at
            FROM sensor_data
            WHERE device_id = ?
            ORDER BY id ASC
            `,
            [deviceId]
        );

        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet("Riwayat Sensor");

        sheet.columns = [
            { header: "No.", key: "number", width: 8 },
            { header: "Waktu", key: "time", width: 24 },
            { header: "Gas", key: "gas", width: 15 },
            { header: "Suhu", key: "temperature", width: 15 },
            { header: "Kelembapan", key: "humidity", width: 18 }
        ];

        rows.forEach((row, index) => {
            sheet.addRow({
                number: index + 1,
                time: new Date(row.created_at),
                gas: row.gas,
                temperature: row.temperature,
                humidity: row.humidity
            });
        });

        sheet.getRow(1).font = { bold: true };
        sheet.getColumn("time").numFmt = "dd/mm/yyyy hh:mm:ss";

        const safeName = device.device_name.replace(
            /[^a-zA-Z0-9_-]/g,
            "_"
        );

        res.setHeader(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        );

        res.setHeader(
            "Content-Disposition",
            `attachment; filename="history_${safeName}.xlsx"`
        );

        await workbook.xlsx.write(res);
        res.end();
    } catch (err) {
        console.error(err);

        if (!res.headersSent) {
            res.status(500).send("Gagal membuat Excel.");
        }
    }
};

// ========================================================
// HAPUS DEVICE
// ========================================================
exports.deleteDevice = async (req, res) => {
    try {
        const deviceId = Number(req.params.id);
        const device = await ownsDevice(
            deviceId,
            req.session.user.id
        );

        if (!device) {
            return res.status(404).send("Device tidak ditemukan.");
        }

        await query(
            `
            DELETE FROM sensor_data
            WHERE device_id = ?
            `,
            [deviceId]
        );

        await query(
            `
            DELETE FROM device_control
            WHERE device_id = ?
            `,
            [deviceId]
        );

        await query(
            `
            DELETE FROM devices
            WHERE id = ?
            AND user_id = ?
            `,
            [deviceId, req.session.user.id]
        );

        res.redirect("/dashboard");
    } catch (err) {
        console.error(err);
        res.status(500).send("Gagal menghapus device.");
    }
};
