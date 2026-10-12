#pragma once

#include "enlarger/ApiRouter.h"

#include <cstdint>

namespace enlarger::native {

class NativeHttpServer {
 public:
  NativeHttpServer(ApiRouter& router, EnlargerController& controller)
      : router_(router), controller_(controller) {}
  ~NativeHttpServer();

  bool begin(std::uint16_t port);
  void poll();

 private:
  void handleClient(int clientSocket);

  ApiRouter& router_;
  EnlargerController& controller_;
  int socket_ = -1;
};

}  // namespace enlarger::native
