#include "ArduinoHttpServer.h"

#include "enlarger/HttpProtocol.h"

#include <algorithm>

namespace enlarger::arduino {
namespace {
constexpr std::size_t kMaxRequestBytes = 2048;
constexpr std::uint32_t kRequestTimeoutMs = 300;

}  // namespace

void ArduinoHttpServer::poll() {
  WiFiClient client = server_.available();
  if (client) {
    handle(client);
    client.stop();
  }
}

void ArduinoHttpServer::handle(WiFiClient& client) {
  std::string raw;
  raw.reserve(512);
  HttpRequest request;
  HttpParseStatus parseStatus = HttpParseStatus::Incomplete;
  const std::uint32_t startedAt = millis();
  while (client.connected() && raw.size() < kMaxRequestBytes &&
         millis() - startedAt < kRequestTimeoutMs) {
    controller_.tick();
    while (client.available() && raw.size() < kMaxRequestBytes) {
      raw += static_cast<char>(client.read());
    }
    parseStatus = parseHttpRequest(raw, kMaxRequestBytes, request);
    if (parseStatus != HttpParseStatus::Incomplete) break;
    delay(1);
  }

  const bool logged = parseStatus != HttpParseStatus::Complete || request.method != "GET";
  if (logged) {
    Serial.print("[HTTP] ");
    Serial.print(parseStatus == HttpParseStatus::Complete ? request.method.c_str() : "unparsed");
    Serial.print(' ');
    Serial.print(request.path.c_str());
    Serial.print(' ');
    Serial.print(request.body.c_str());
    Serial.print(" (");
    Serial.print(raw.size());
    Serial.println(" bytes received)");
  }

  HttpResponse response;
  if (parseStatus != HttpParseStatus::Complete) {
    response = {400, "application/json; charset=utf-8", "{\"error\":\"Bad request\"}"};
  } else {
    response = router_.handle(request);
  }
  if (logged) {
    Serial.print("[HTTP] -> ");
    Serial.println(response.status);
    if (response.status != 200) Serial.println(std::string(response.data(), response.size()).c_str());
  }

  const std::string headerText = formatHttpResponseHeaders(response);
  writeAll(client, headerText.data(), headerText.size());
  writeAll(client, response.data(), response.size());
}

void ArduinoHttpServer::writeAll(WiFiClient& client, const char* data,
                                 std::size_t size) {
  constexpr std::size_t chunkSize = 512;
  std::size_t offset = 0;
  while (offset < size && client.connected()) {
    const std::size_t count = std::min(chunkSize, size - offset);
    const std::size_t written =
        client.write(reinterpret_cast<const std::uint8_t*>(data + offset), count);
    if (written == 0) return;
    offset += written;
    controller_.tick();
  }
}

}  // namespace enlarger::arduino
