require("dotenv").config();
const mysql = require("mysql2");

const db = mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
});

db.connect((err) => {
    if (err) {
        console.log("❌ Gagal terhubung ke database");
        console.log(err);
        return;
    }

    console.log("✅ Database MySQL berhasil terhubung");
});

module.exports = db;