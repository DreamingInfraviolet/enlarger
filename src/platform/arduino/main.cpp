#include "ArduinoAdapters.h"
#include "ArduinoHttpServer.h"

#include "enlarger/ApiRouter.h"
#include "enlarger/ArduinoConfig.h"
#include "enlarger/EnlargerController.h"

#include <Arduino.h>
#include <WiFiS3.h>

namespace {

using namespace enlarger;

enlarger::arduino::MillisClock clockSource;
enlarger::arduino::PwmLightOutput light(config::kRedPin, config::kGreenPin,
                                        config::kBluePin);
WiFiServer wifiServer(80);
EnlargerController* controller = nullptr;
enlarger::arduino::ArduinoHttpServer* httpServer = nullptr;
bool webReady = false;

void printAddress() {
  Serial.print("Connect to Wi-Fi: ");
  Serial.println(config::kWifiSsid);
  Serial.print("Then open: http://");
  Serial.println(WiFi.localIP());
}

}  // namespace

void setup() {
  Serial.begin(115200);
  light.begin();

  static enlarger::arduino::EepromSettingsStore settingsStore;
  static EnlargerController deviceController(light, settingsStore, clockSource);
  static ApiRouter apiRouter(deviceController);
  static enlarger::arduino::ArduinoHttpServer deviceServer(wifiServer, apiRouter,
                                                            deviceController);
  controller = &deviceController;
  httpServer = &deviceServer;

  if (WiFi.status() == WL_NO_MODULE) {
    Serial.println("Wi-Fi module not found; outputs remain off.");
    return;
  }
  Serial.print("Starting access point… ");
  const int status = WiFi.beginAP(config::kWifiSsid, config::kWifiPassword);
  if (status != WL_AP_LISTENING) {
    Serial.println("failed; outputs remain off.");
    return;
  }
  wifiServer.begin();
  webReady = true;
  Serial.println("ready.");
  printAddress();
}

void loop() {
  if (controller != nullptr) controller->tick();
  if (webReady && httpServer != nullptr) httpServer->poll();
}
