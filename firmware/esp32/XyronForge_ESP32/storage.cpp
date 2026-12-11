#include "storage.h"
#include <Preferences.h>

Preferences preferences;

void storageBegin() {
  preferences.begin("xyronforge", false);
}

String getServerUrl() {
  return preferences.getString("server_url", "");
}

String getDeviceToken() {
  return preferences.getString("device_token", "");
}

void saveServerUrl(const String &url) {
  preferences.putString("server_url", url);
}

void saveDeviceToken(const String &token) {
  preferences.putString("device_token", token);
}

void clearStorage() {
  preferences.clear();
}