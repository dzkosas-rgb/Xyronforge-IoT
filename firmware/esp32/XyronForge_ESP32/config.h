#ifndef CONFIG_H
#define CONFIG_H

#define SERIAL_BAUD 9600

#define STATUS_LED_PIN 2
#define CONFIG_BUTTON_PIN 0

#define MQ2_PIN 34
#define DHT_PIN 27
#define DHT_TYPE DHT22

#define MAX_RELAYS 16
#define MAX_SERVOS 8

#define CONTROL_INTERVAL 2000
#define SENSOR_INTERVAL 5000
#define STATUS_INTERVAL 30000

#define WIFI_AP_NAME "XyronForge-Setup"
#define WIFI_AP_PASSWORD "12345678"

#endif