const express = require("express");
const router = express.Router();

const apiController = require("../controllers/apiController");

router.get("/api", (req, res) => {
    res.json({
        status: "OK",
        platform: "XyronForge IoT",
        version: "2.0.0"
    });
});

router.post("/api/device/connect", apiController.connectDevice);
router.post("/api/device/status", apiController.updateStatus);
router.post("/api/device/data", apiController.sendData);
router.get("/api/device/control", apiController.getControl);

module.exports = router;
