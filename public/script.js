console.log("XyronForge IoT Connected");


// Grafik
const ctx = document.getElementById('chart');


const chart = new Chart(ctx, {

    type: 'line',

    data: {

        labels: [],

        datasets: [{

            label: "Gas MQ-2 (PPM)",

            data: []

        }]

    },


    options: {

        animation: false

    }


});





// Ambil data sensor ESP32

setInterval(() => {


fetch("/sensor")


.then(response => response.json())


.then(data => {


    document.getElementById("gas").innerHTML = data.gas;

    document.getElementById("temp").innerHTML = data.temp;

    document.getElementById("hum").innerHTML = data.hum;



    // Grafik update

    chart.data.labels.push(
        new Date().toLocaleTimeString()
    );


    chart.data.datasets[0].data.push(
        data.gas
    );



    if(chart.data.labels.length > 10){

        chart.data.labels.shift();

        chart.data.datasets[0].data.shift();

    }


    chart.update();



})



.catch(error => {

    console.log("ESP32 tidak terhubung");

});


},1000);






// Tombol Relay ON

function relayOn(){


fetch("/relay", {


    method:"POST",


    headers:{


        "Content-Type":"application/json"


    },


    body:JSON.stringify({


        status:"ON"


    })


});



document.getElementById("relay").innerHTML="ON";


}





// Tombol Relay OFF

function relayOff(){


fetch("/relay", {


    method:"POST",


    headers:{


        "Content-Type":"application/json"


    },


    body:JSON.stringify({


        status:"OFF"


    })


});



document.getElementById("relay").innerHTML="OFF";


}