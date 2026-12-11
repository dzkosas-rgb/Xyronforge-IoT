#include "wifi_manager.h"
#include "config.h"

void wifiBegin() {
  WiFi.mode(WIFI_STA);

  Serial.println("Mencoba koneksi WiFi tersimpan...");

  WiFi.begin();

  unsigned long startTime = millis();

  while (
    WiFi.status() != WL_CONNECTED &&
    millis() - startTime < 15000
  ) {
    delay(500);
    Serial.print(".");
  }

  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("WiFi berhasil terhubung.");
    Serial.print("IP ESP32: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("WiFi belum terhubung.");
  }
}

void wifiLoop() {
  static unsigned long lastReconnect = 0;

  if (
    WiFi.status() != WL_CONNECTED &&
    millis() - lastReconnect > 10000
  ) {
    lastReconnect = millis();

    Serial.println("Mencoba reconnect WiFi...");
    WiFi.reconnect();
  }
}

bool wifiIsConnected() {
  return WiFi.status() == WL_CONNECTED;
}