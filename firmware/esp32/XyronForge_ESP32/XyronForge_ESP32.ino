#include "config.h"
#include "wifi_manager.h"
#include "storage.h"
#include "api.h"
#include "relay.h"
#include "servo.h"
#include "sensor.h"

void setup() {
  Serial.begin(SERIAL_BAUD);
  delay(500);

  Serial.println();
  Serial.println("XyronForge ESP32 mulai...");

  storageBegin();
  sensorBegin();
  relayBegin();
  servoBegin();

  wifiBegin();

  if (WiFi.status() == WL_CONNECTED) {
    apiConnectDevice();
  }
}

void loop() {
  wifiLoop();
  apiLoop();
  sensorLoop();
  relayLoop();
  servoLoop();

  delay(10);
}