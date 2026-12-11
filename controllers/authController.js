const db = require("../config/db");
const bcrypt = require("bcrypt");

// ===============================
// HALAMAN REGISTER
// ===============================
exports.showRegister = (req, res) => {
    res.render("register");
};

// ===============================
// HALAMAN LOGIN
// ===============================
exports.showLogin = (req, res) => {
    res.render("login");
};

// ===============================
// REGISTER
// ===============================
exports.register = async (req, res) => {

    const { fullname, email, password } = req.body;

    if (!fullname || !email || !password) {
        return res.send("Semua data wajib diisi.");
    }

    db.query(
        "SELECT * FROM users WHERE email=?",
        [email],
        async (err, result) => {

            if (err) {
                console.log(err);
                return res.send("Database Error");
            }

            if (result.length > 0) {
                return res.send("Email sudah digunakan.");
            }

            const hashPassword = await bcrypt.hash(password, 10);

            db.query(
                "INSERT INTO users(fullname,email,password) VALUES(?,?,?)",
                [fullname, email, hashPassword],
                (err) => {

                    if (err) {
                        console.log(err);
                        return res.send("Gagal Register");
                    }

                    res.redirect("/login");

                }
            );

        }
    );

};

// ===============================
// LOGIN
// ===============================
exports.login = (req, res) => {

    const { email, password } = req.body;

    db.query(
        "SELECT * FROM users WHERE email=?",
        [email],
        async (err, result) => {

            if (err) {
                return res.send("Database Error");
            }

            if (result.length == 0) {
                return res.send("Email tidak ditemukan");
            }

            const user = result[0];

            const cocok = await bcrypt.compare(
                password,
                user.password
            );

            if (!cocok) {
                return res.send("Password salah");
            }

            req.session.user = {
                id: user.id,
                fullname: user.fullname,
                email: user.email
            };

            res.redirect("/dashboard");

        }
    );

};

// ===============================
// LOGOUT
// ===============================
exports.logout = (req, res) => {

    req.session.destroy(() => {

        res.redirect("/login");

    });

};