#pragma once

#include "enlarger/ApiRouter.h"

#include <WiFiS3.h>

namespace enlarger::arduino {

class ArduinoHttpServer {
 public:
  ArduinoHttpServer(WiFiServer& server, ApiRouter& router,
                    EnlargerController& controller)
      : server_(server), router_(router), controller_(controller) {}

  void poll();

 private:
  void handle(WiFiClient& client);
  void writeAll(WiFiClient& client, const char* data, std::size_t size);

  WiFiServer& server_;
  ApiRouter& router_;
  EnlargerController& controller_;
};

}  // namespace enlarger::arduino
