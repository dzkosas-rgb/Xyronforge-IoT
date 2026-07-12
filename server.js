const express = require("express");
const path = require("path");

const app = express();

const PORT = 3000;


// Membuka website XyronForge dari folder public
app.use(express.static(path.join(__dirname, "public")));


// Membaca data JSON
app.use(express.json());


// Data sensor dari ESP32
let sensorData = {

    gas: 0,
    temp: 0,
    hum: 0

};


// Status relay
let relayCommand = "OFF";



// ESP32 mengirim data sensor ke server
app.post("/sensor", (req, res) => {


    sensorData = req.body;


    console.log("Data ESP32:", sensorData);


    res.send("Data diterima");


});



// Dashboard mengambil data sensor
app.get("/sensor", (req, res) => {


    res.json(sensorData);


});



// Dashboard mengirim perintah relay
app.post("/relay", (req, res) => {


    relayCommand = req.body.status;


    console.log("Relay:", relayCommand);


    res.send("Relay berubah");


});



// ESP32 mengambil status relay
app.get("/relay", (req, res) => {


    res.json({

        status: relayCommand

    });


});



// Jalankan server
app.listen(PORT, () => {


    console.log(`XyronForge IoT berjalan di http://localhost:${PORT}`);


});