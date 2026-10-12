#include "NativeAdapters.h"
#include "NativeHttpServer.h"

#include "enlarger/ApiRouter.h"
#include "enlarger/EnlargerController.h"
#include "enlarger/InMemoryStore.h"

#include <atomic>
#include <csignal>
#include <cstdlib>
#include <iostream>

namespace {
std::atomic<bool> running{true};
void stop(int) { running = false; }
}  // namespace

int main(int argc, char** argv) {
  const int port = argc > 1 ? std::atoi(argv[1]) : 8080;
  if (port < 1 || port > 65535) {
    std::cerr << "Port must be between 1 and 65535\n";
    return EXIT_FAILURE;
  }

  enlarger::native::SteadyClock clock;
  enlarger::native::ConsoleLightOutput light;
  enlarger::InMemoryStore store;
  enlarger::EnlargerController controller(light, store, clock);
  enlarger::ApiRouter router(controller);
  enlarger::native::NativeHttpServer server(router, controller);
  if (!server.begin(static_cast<std::uint16_t>(port))) {
    std::cerr << "Could not listen on http://127.0.0.1:" << port << "\n";
    return EXIT_FAILURE;
  }

  std::signal(SIGINT, stop);
  std::signal(SIGTERM, stop);
  std::cout << "Enlarger preview: http://127.0.0.1:" << port << "\n"
            << "Press Ctrl-C to stop. Hardware writes appear below.\n";
  while (running) {
    controller.tick();
    server.poll();
  }
  controller.cancel();
  return EXIT_SUCCESS;
}
