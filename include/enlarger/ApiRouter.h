#pragma once

#include "enlarger/EnlargerController.h"

#include <cstddef>
#include <string>

namespace enlarger {

struct HttpRequest {
  std::string method;
  std::string path;
  std::string body;
  bool trustedClient = false;
};

struct HttpResponse {
  int status = 200;
  std::string contentType = "application/json; charset=utf-8";
  std::string body;
  const char* staticBody = nullptr;
  std::size_t staticBodySize = 0;
  bool gzip = false;

  const char* data() const { return staticBody != nullptr ? staticBody : body.data(); }
  std::size_t size() const { return staticBody != nullptr ? staticBodySize : body.size(); }
};

class ApiRouter {
 public:
  explicit ApiRouter(EnlargerController& controller) : controller_(controller) {}
  HttpResponse handle(const HttpRequest& request);

 private:
  HttpResponse stateResponse() const;
  HttpResponse error(int status, const std::string& message) const;

  EnlargerController& controller_;
};

}  // namespace enlarger
