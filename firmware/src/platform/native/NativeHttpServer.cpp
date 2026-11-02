#include "NativeHttpServer.h"

#include "enlarger/HttpProtocol.h"

#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/select.h>
#include <sys/socket.h>
#include <unistd.h>

#include <array>
#include <chrono>
#include <iostream>
#include <string>

namespace enlarger::native {
namespace {

constexpr std::size_t kMaxRequestBytes = 64 * 1024;

bool sendAll(int socket, const char* data, std::size_t size) {
  std::size_t sent = 0;
  while (sent < size) {
    const ssize_t result = ::send(socket, data + sent, size - sent, 0);
    if (result <= 0) return false;
    sent += static_cast<std::size_t>(result);
  }
  return true;
}

bool sendAll(int socket, const std::string& data) {
  return sendAll(socket, data.data(), data.size());
}

}  // namespace

NativeHttpServer::~NativeHttpServer() {
  if (socket_ >= 0) ::close(socket_);
}

bool NativeHttpServer::begin(std::uint16_t port) {
  socket_ = ::socket(AF_INET, SOCK_STREAM, 0);
  if (socket_ < 0) return false;
  int reuse = 1;
  ::setsockopt(socket_, SOL_SOCKET, SO_REUSEADDR, &reuse, sizeof(reuse));
  sockaddr_in address{};
  address.sin_family = AF_INET;
  address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
  address.sin_port = htons(port);
  if (::bind(socket_, reinterpret_cast<sockaddr*>(&address), sizeof(address)) < 0 ||
      ::listen(socket_, 4) < 0) {
    return false;
  }
  return true;
}

void NativeHttpServer::poll() {
  fd_set sockets;
  FD_ZERO(&sockets);
  FD_SET(socket_, &sockets);
  timeval timeout{0, 20'000};
  if (::select(socket_ + 1, &sockets, nullptr, nullptr, &timeout) <= 0) return;
  const int client = ::accept(socket_, nullptr, nullptr);
  if (client >= 0) {
    handleClient(client);
    ::close(client);
  }
}

void NativeHttpServer::handleClient(int clientSocket) {
  std::string raw;
  std::array<char, 2048> buffer{};
  HttpRequest request;
  HttpParseStatus parseStatus = HttpParseStatus::Incomplete;
  const auto deadline = std::chrono::steady_clock::now() + std::chrono::milliseconds(500);
  while (raw.size() < kMaxRequestBytes &&
         std::chrono::steady_clock::now() < deadline) {
    fd_set sockets;
    FD_ZERO(&sockets);
    FD_SET(clientSocket, &sockets);
    timeval timeout{0, 20'000};
    const int ready = ::select(clientSocket + 1, &sockets, nullptr, nullptr, &timeout);
    controller_.tick();
    if (ready < 0) break;
    if (ready == 0) continue;
    const ssize_t count = ::recv(clientSocket, buffer.data(), buffer.size(), 0);
    if (count <= 0) break;
    raw.append(buffer.data(), static_cast<std::size_t>(count));
    parseStatus = parseHttpRequest(raw, kMaxRequestBytes, request);
    if (parseStatus != HttpParseStatus::Incomplete) break;
  }

  HttpResponse response;
  if (parseStatus != HttpParseStatus::Complete) {
    response = {400, "application/json; charset=utf-8", "{\"error\":\"Bad request\"}"};
  } else {
    response = router_.handle(request);
  }

  sendAll(clientSocket, formatHttpResponseHeaders(response));
  sendAll(clientSocket, response.data(), response.size());
}

}  // namespace enlarger::native
