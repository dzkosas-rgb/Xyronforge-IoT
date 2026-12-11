const express = require("express");
const router = express.Router();

const deviceController = require("../controllers/deviceController");
const auth = require("../middleware/authMiddleware");

router.get("/dashboard", auth.isLogin, deviceController.dashboard);

router.get("/device/add", auth.isLogin, deviceController.showAddDevice);
router.post("/device/add", auth.isLogin, deviceController.addDevice);

router.get(
    "/device/:id/settings",
    auth.isLogin,
    deviceController.showDeviceSettings
);

router.post(
    "/device/:id/sensors",
    auth.isLogin,
    deviceController.updateSensors
);

router.post(
    "/device/:id/relay/add",
    auth.isLogin,
    deviceController.addRelay
);

router.post(
    "/device/:id/relay/:relayId/update",
    auth.isLogin,
    deviceController.updateRelay
);

router.post(
    "/device/:id/relay/:relayId/delete",
    auth.isLogin,
    deviceController.deleteRelay
);

router.get(
    "/device/:id/relay/:relayId/:status",
    auth.isLogin,
    deviceController.controlRelay
);

router.post(
    "/device/:id/servo/add",
    auth.isLogin,
    deviceController.addServo
);

router.post(
    "/device/:id/servo/:servoId/update",
    auth.isLogin,
    deviceController.updateServo
);

router.post(
    "/device/:id/servo/:servoId/delete",
    auth.isLogin,
    deviceController.deleteServo
);

router.get(
    "/device/:id/servo/:servoId/:angle",
    auth.isLogin,
    deviceController.controlServo
);

router.get(
    "/device/:id/history",
    auth.isLogin,
    deviceController.history
);

router.get(
    "/device/:id/history/export",
    auth.isLogin,
    deviceController.exportHistoryCsv
);

router.get(
    "/device/:id/history/export-excel",
    auth.isLogin,
    deviceController.exportHistoryExcel
);

router.get(
    "/device/delete/:id",
    auth.isLogin,
    deviceController.deleteDevice
);

module.exports = router;
