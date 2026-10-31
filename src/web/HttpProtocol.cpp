#include "enlarger/HttpProtocol.h"

#include <algorithm>
#include <cctype>
#include <limits>
#include <sstream>

namespace enlarger {
namespace {

const char* reasonPhrase(int status) {
  switch (status) {
    case 200: return "OK";
    case 400: return "Bad Request";
    case 403: return "Forbidden";
    case 404: return "Not Found";
    case 409: return "Conflict";
    default: return "Error";
  }
}

std::string trim(std::string value) {
  const auto whitespace = [](unsigned char character) {
    return std::isspace(character) != 0;
  };
  value.erase(value.begin(), std::find_if_not(value.begin(), value.end(), whitespace));
  value.erase(std::find_if_not(value.rbegin(), value.rend(), whitespace).base(),
              value.end());
  return value;
}

std::string lowercase(std::string value) {
  std::transform(value.begin(), value.end(), value.begin(), [](unsigned char character) {
    return static_cast<char>(std::tolower(character));
  });
  return value;
}

}  // namespace

HttpParseStatus parseHttpRequest(const std::string& raw,
                                 std::size_t maxRequestBytes,
                                 HttpRequest& request) {
  if (raw.size() > maxRequestBytes) return HttpParseStatus::Invalid;
  const std::size_t headerEnd = raw.find("\r\n\r\n");
  if (headerEnd == std::string::npos) {
    return raw.size() == maxRequestBytes ? HttpParseStatus::Invalid
                                        : HttpParseStatus::Incomplete;
  }
  const std::size_t requestLineEnd = raw.find("\r\n");
  if (requestLineEnd == std::string::npos || requestLineEnd >= headerEnd) {
    return HttpParseStatus::Invalid;
  }

  std::size_t contentLength = 0;
  bool hasContentLength = false;
  bool trustedClient = false;
  std::size_t lineStart = requestLineEnd + 2;
  while (lineStart < headerEnd) {
    const std::size_t lineEnd = raw.find("\r\n", lineStart);
    if (lineEnd == std::string::npos || lineEnd > headerEnd) {
      return HttpParseStatus::Invalid;
    }
    const std::string line = raw.substr(lineStart, lineEnd - lineStart);
    const std::size_t separator = line.find(':');
    if (separator == std::string::npos) return HttpParseStatus::Invalid;
    const std::string name = lowercase(trim(line.substr(0, separator)));
    const std::string value = trim(line.substr(separator + 1));
    if (name == "content-length") {
      if (hasContentLength || value.empty()) return HttpParseStatus::Invalid;
      hasContentLength = true;
      for (const char character : value) {
        if (!std::isdigit(static_cast<unsigned char>(character))) {
          return HttpParseStatus::Invalid;
        }
        const std::size_t digit = static_cast<std::size_t>(character - '0');
        if (contentLength > (std::numeric_limits<std::size_t>::max() - digit) / 10) {
          return HttpParseStatus::Invalid;
        }
        contentLength = contentLength * 10 + digit;
      }
    } else if (name == "x-enlarger-request") {
      trustedClient = value == "1";
    }
    lineStart = lineEnd + 2;
  }

  const std::size_t bodyStart = headerEnd + 4;
  if (bodyStart > maxRequestBytes) return HttpParseStatus::Invalid;
  if (contentLength > maxRequestBytes - bodyStart) return HttpParseStatus::Invalid;
  if (raw.size() < bodyStart + contentLength) return HttpParseStatus::Incomplete;

  std::istringstream requestLine(raw.substr(0, requestLineEnd));
  std::string protocol;
  if (!(requestLine >> request.method >> request.path >> protocol) ||
      protocol.rfind("HTTP/", 0) != 0) {
    return HttpParseStatus::Invalid;
  }
  const std::size_t query = request.path.find('?');
  if (query != std::string::npos) request.path.erase(query);
  request.body = raw.substr(bodyStart, contentLength);
  request.trustedClient = trustedClient;
  return HttpParseStatus::Complete;
}

std::string formatHttpResponseHeaders(const HttpResponse& response) {
  std::ostringstream headers;
  headers << "HTTP/1.1 " << response.status << ' ' << reasonPhrase(response.status)
          << "\r\nContent-Type: " << response.contentType
          << "\r\nContent-Length: " << response.size()
          << (response.gzip ? "\r\nContent-Encoding: gzip" : "")
          << "\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n";
  return headers.str();
}

}  // namespace enlarger
