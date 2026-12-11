#include "sensor.h"
#include "config.h"
#include <Arduino.h>

void sensorBegin() {
  pinMode(MQ2_PIN, INPUT);

  Serial.println("Sensor module siap.");
}

void sensorLoop() {
}