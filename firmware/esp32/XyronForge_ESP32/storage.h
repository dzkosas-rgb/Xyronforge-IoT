#ifndef STORAGE_H
#define STORAGE_H

#include <Arduino.h>

void storageBegin();

String getServerUrl();
String getDeviceToken();

void saveServerUrl(const String &url);
void saveDeviceToken(const String &token);

void clearStorage();

#endif